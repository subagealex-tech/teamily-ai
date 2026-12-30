import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent, syncWikilinksBatch } from '@/lib/second-brain/service';
import { parseVaultArchive, readZip, type VaultManifest } from '@/lib/second-brain/vault';
import { markdownFilesToVault } from '@/lib/second-brain/markdown-import';
import { normalizeDomain, normalizeSourceType, normalizeTags, slugifyTitle, PARA_CATEGORIES } from '@/lib/second-brain/text-utils';
import { normalizeTitle } from '@/lib/second-brain/ai';
import { embedTexts, conceptEmbedText, sourceEmbedText } from '@/lib/second-brain/embeddings';

export const maxDuration = 300;

function emptyFragment(): VaultManifest {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    sources: [],
    concepts: [],
    links: [],
    events: [],
    paraNotes: [],
  };
}

function mergeFragment(target: VaultManifest, part: Partial<VaultManifest>) {
  if (Array.isArray(part.sources)) target.sources.push(...part.sources);
  if (Array.isArray(part.concepts)) target.concepts.push(...part.concepts);
  if (Array.isArray(part.links)) target.links.push(...part.links);
  if (Array.isArray(part.events)) target.events.push(...part.events);
  if (Array.isArray(part.paraNotes)) target.paraNotes!.push(...part.paraNotes!);
}

function safeDate(value: unknown): Date {
  if (!value) return new Date();
  const d = new Date(String(value));
  return isNaN(d.getTime()) ? new Date() : d;
}

function cleanStatus(value: unknown): string {
  const s = String(value || 'inbox').toLowerCase();
  return ['inbox', 'ready', 'processing', 'error'].includes(s) ? s : 'inbox';
}

async function parseUploadedFile(name: string, buffer: Buffer): Promise<Partial<VaultManifest>> {
  const lower = name.toLowerCase();
  const isZip = (buffer.length > 4 && buffer.readUInt32LE(0) === 0x04034b50) || lower.endsWith('.zip');

  if (isZip) {
    const entries = readZip(buffer);
    if (entries.has('manifest.json')) {
      return parseVaultArchive(buffer);
    }
    const mdFiles: { path: string; content: string }[] = [];
    for (const [path, content] of entries.entries()) {
      if (path.endsWith('/') || path.includes('__MACOSX/') || path.split('/').some((seg) => seg.startsWith('.'))) continue;
      if (/\.(md|markdown|txt)$/i.test(path)) {
        mdFiles.push({ path, content: content.toString('utf8') });
      }
    }
    return markdownFilesToVault(mdFiles) as unknown as Partial<VaultManifest>;
  }

  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(buffer.toString('utf8')) as VaultManifest;
    if (!Array.isArray(parsed.sources) && !Array.isArray(parsed.concepts)) {
      throw new Error('JSON file is not a Second Brain export (missing sources/concepts arrays)');
    }
    return parseVaultArchive(buffer);
  }

  if (/\.(md|markdown|txt)$/i.test(lower)) {
    return markdownFilesToVault([{ path: name, content: buffer.toString('utf8') }]) as unknown as Partial<VaultManifest>;
  }

  throw new Error(`Unsupported file type: ${name}. Upload a .zip vault, .json export, or .md markdown files.`);
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let mode: 'merge' | 'replace' = 'merge';
    let manifest = emptyFragment();
    const errors: string[] = [];
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      if (formData.get('mode') === 'replace') mode = 'replace';
      const rawFiles = [...formData.getAll('files'), ...formData.getAll('file')].filter(
        (entry): entry is File => typeof entry !== 'string' && entry !== null,
      );
      if (!rawFiles.length) return NextResponse.json({ error: 'Upload at least one .zip, .json, or .md file' }, { status: 400 });

      for (const file of rawFiles.slice(0, 30)) {
        try {
          const buf = Buffer.from(await file.arrayBuffer());
          if (buf.length > 60 * 1024 * 1024) {
            errors.push(`${file.name}: file exceeds 60 MB limit`);
            continue;
          }
          const part = await parseUploadedFile(file.name, buf);
          mergeFragment(manifest, part);
        } catch (err) {
          errors.push(`${file.name}: ${err instanceof Error ? err.message : 'could not parse file'}`);
        }
      }
    } else {
      const rawText = await request.text();
      if (!rawText.trim()) return NextResponse.json({ error: 'Empty import payload' }, { status: 400 });
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
      }
      if (parsedBody && typeof parsedBody === 'object' && 'manifest' in (parsedBody as Record<string, unknown>)) {
        const wrapper = parsedBody as { mode?: string; manifest: VaultManifest };
        if (wrapper.mode === 'replace') mode = 'replace';
        manifest = wrapper.manifest;
      } else {
        manifest = parsedBody as VaultManifest;
      }
      if (!manifest || (!Array.isArray(manifest.sources) && !Array.isArray(manifest.concepts))) {
        return NextResponse.json({ error: 'Invalid vault manifest format' }, { status: 400 });
      }
      manifest = {
        version: manifest.version || 1,
        exportedAt: manifest.exportedAt || new Date().toISOString(),
        sources: Array.isArray(manifest.sources) ? manifest.sources : [],
        concepts: Array.isArray(manifest.concepts) ? manifest.concepts : [],
        links: Array.isArray(manifest.links) ? manifest.links : [],
        events: Array.isArray(manifest.events) ? manifest.events : [],
        paraNotes: Array.isArray(manifest.paraNotes) ? manifest.paraNotes : [],
      };
    }

    if (!manifest.sources.length && !manifest.concepts.length && !(manifest.paraNotes || []).length) {
      return NextResponse.json(
        { error: errors[0] || 'No importable notes, concepts, or sources found in the uploaded file(s).' },
        { status: 400 },
      );
    }

    const summary = {
      mode,
      conceptsCreated: 0,
      conceptsMerged: 0,
      sourcesCreated: 0,
      sourcesMerged: 0,
      paraCreated: 0,
      paraMerged: 0,
      linksCreated: 0,
      linksSkipped: 0,
      warnings: errors,
    };

    const [existingConcepts, existingSources, existingPara, existingLinks] = await Promise.all([
      prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
      prisma.secondBrainSource.findMany({ where: { userId: user.id }, select: { id: true, title: true, content: true } }),
      prisma.paraNote.findMany({ where: { userId: user.id }, select: { id: true, title: true, category: true, related: true } }),
      prisma.secondBrainLink.findMany({ where: { userId: user.id }, select: { sourceType: true, sourceId: true, targetType: true, targetId: true } }),
    ]);

    const nodeIdMap = new Map<string, string>(); // old id -> target id (concepts & sources)
    const paraIdMap = new Map<string, string>(); // old para id -> target para id
    const usedSlugs = new Set(existingConcepts.map((c) => c.slug));
    const newConceptRows: Prisma.SecondBrainConceptCreateManyInput[] = [];
    const newSourceRows: Prisma.SecondBrainSourceCreateManyInput[] = [];
    const newParaRows: Prisma.ParaNoteCreateManyInput[] = [];

    // Clear in replace mode AFTER computing nothing from old rows
    if (mode === 'replace') {
      await prisma.$transaction([
        prisma.secondBrainLink.deleteMany({ where: { userId: user.id } }),
        prisma.secondBrainConcept.deleteMany({ where: { userId: user.id } }),
        prisma.secondBrainSource.deleteMany({ where: { userId: user.id } }),
        prisma.paraNote.deleteMany({ where: { userId: user.id } }),
      ]);
      existingConcepts.length = 0;
      existingSources.length = 0;
      existingPara.length = 0;
      existingLinks.length = 0;
      usedSlugs.clear();
    }

    const conceptByNorm = new Map(existingConcepts.map((c) => [normalizeTitle(c.title), c]));
    const conceptBySlug = new Map(existingConcepts.map((c) => [c.slug, c]));
    const sourceByTitle = new Map(existingSources.map((s) => [s.title.trim().toLowerCase(), s]));
    const paraByKey = new Map(existingPara.map((p) => [`${p.category}::${p.title.trim().toLowerCase()}`, p]));

    const nextUniqueSlug = (title: string) => {
      const base = slugifyTitle(title, 'concept');
      let slug = base;
      let counter = 2;
      while (usedSlugs.has(slug)) slug = `${base.slice(0, 100)}-${counter++}`;
      usedSlugs.add(slug);
      return slug;
    };

    for (const raw of manifest.concepts) {
      const item = raw as unknown as Record<string, unknown>;
      const title = String(item.title || '').trim().slice(0, 160);
      if (!title) continue;
      const oldId = String(item.id || '');
      const existing = mode === 'merge'
        ? conceptByNorm.get(normalizeTitle(title)) || (item.slug ? conceptBySlug.get(String(item.slug)) : undefined)
        : undefined;

      if (existing) {
        if (oldId) nodeIdMap.set(oldId, existing.id);
        summary.conceptsMerged++;
        continue;
      }

      const newId = randomUUID();
      if (oldId) nodeIdMap.set(oldId, newId);
      const tags = normalizeTags(item.tags);
      const definition = String(item.definition || '').slice(0, 2000);
      const bodyText = String(item.body || item.content || '').slice(0, 30000);
      const imp = typeof item.importance === 'number' ? item.importance : parseFloat(String(item.importance || '0.6'));
      const row: Prisma.SecondBrainConceptCreateManyInput = {
        id: newId,
        userId: user.id,
        title,
        slug: nextUniqueSlug(title),
        definition,
        body: bodyText,
        summary: String(item.summary || definition || '').slice(0, 1000),
        type: String(item.type || 'concept').slice(0, 40),
        domain: normalizeDomain(item.domain),
        tags,
        importance: Number.isFinite(imp) ? Math.min(1, Math.max(0, imp)) : 0.6,
        createdAt: safeDate(item.createdAt),
        updatedAt: safeDate(item.updatedAt),
      };
      newConceptRows.push(row);
      conceptByNorm.set(normalizeTitle(title), { ...row, createdAt: row.createdAt as Date, updatedAt: row.updatedAt as Date, embedding: null } as never);
      summary.conceptsCreated++;
    }

    const seenSourceTitles = new Set(sourceByTitle.keys());
    for (const raw of manifest.sources) {
      const item = raw as unknown as Record<string, unknown>;
      const title = String(item.title || '').trim().slice(0, 160) || 'Untitled source';
      const content = String(item.content || '').slice(0, 200000);
      const oldId = String(item.id || '');
      const existing = mode === 'merge' ? sourceByTitle.get(title.toLowerCase()) : undefined;

      if (existing) {
        if (oldId) nodeIdMap.set(oldId, existing.id);
        summary.sourcesMerged++;
        continue;
      }
      // Dedupe repeated sources inside the same import file
      if (seenSourceTitles.has(title.toLowerCase())) {
        if (oldId) {
          const already = existingSources.find((s) => s.title.toLowerCase() === title.toLowerCase());
          if (already) nodeIdMap.set(oldId, already.id);
        }
        summary.sourcesMerged++;
        continue;
      }

      const newId = randomUUID();
      if (oldId) nodeIdMap.set(oldId, newId);
      const row: Prisma.SecondBrainSourceCreateManyInput = {
        id: newId,
        userId: user.id,
        title,
        type: normalizeSourceType(item.type, 'note'),
        author: item.author ? String(item.author).slice(0, 200) : null,
        url: item.url ? String(item.url).slice(0, 1000) : null,
        summary: item.summary ? String(item.summary).slice(0, 4000) : null,
        keyTakeaways: item.keyTakeaways ? String(item.keyTakeaways).slice(0, 8000) : null,
        content,
        tags: normalizeTags(item.tags),
        domains: normalizeTags(item.domains, [], 15),
        status: cleanStatus(item.status),
        error: item.error ? String(item.error).slice(0, 1000) : null,
        createdAt: safeDate(item.createdAt),
        processedAt: item.processedAt ? safeDate(item.processedAt) : null,
      };
      newSourceRows.push(row);
      const pseudoSource = { id: newId, title, content };
      existingSources.push(pseudoSource);
      sourceByTitle.set(title.toLowerCase(), pseudoSource);
      seenSourceTitles.add(title.toLowerCase());
      summary.sourcesCreated++;
    }

    for (const raw of manifest.paraNotes || []) {
      const item = raw as unknown as Record<string, unknown>;
      const title = String(item.title || '').trim().slice(0, 200);
      if (!title) continue;
      const rawCat = String(item.category || 'resource').toLowerCase();
      const category = (PARA_CATEGORIES as readonly string[]).includes(rawCat) ? rawCat : 'resource';
      const oldId = String(item.id || '');
      const key = `${category}::${title.toLowerCase()}`;
      const existing = mode === 'merge' ? paraByKey.get(key) : undefined;
      if (existing) {
        if (oldId) paraIdMap.set(oldId, existing.id);
        summary.paraMerged++;
        continue;
      }
      const newId = randomUUID();
      if (oldId) paraIdMap.set(oldId, newId);
      newParaRows.push({
        id: newId,
        userId: user.id,
        title,
        category,
        type: String(item.type || (category === 'template' ? 'template' : 'note')).slice(0, 40),
        status: String(item.status || 'active').slice(0, 40),
        content: String(item.content || '').slice(0, 60000),
        summary: item.summary ? String(item.summary).slice(0, 1000) : null,
        tags: normalizeTags(item.tags),
        related: [],
        conceptLinks: [],
        pinned: Boolean(item.pinned),
        createdAt: safeDate(item.createdAt),
        updatedAt: safeDate(item.updatedAt),
      });
      // Temporarily store un-remapped related on row for second pass below
      (newParaRows[newParaRows.length - 1] as unknown as { __rawRelated: unknown; __rawConceptLinks: unknown }).__rawRelated = item.related;
      (newParaRows[newParaRows.length - 1] as unknown as { __rawRelated: unknown; __rawConceptLinks: unknown }).__rawConceptLinks = item.conceptLinks;
      paraByKey.set(key, { id: newId, title, category, related: [] });
      summary.paraCreated++;
    }

    if (newConceptRows.length) {
      for (let i = 0; i < newConceptRows.length; i += 300) {
        await prisma.secondBrainConcept.createMany({ data: newConceptRows.slice(i, i + 300), skipDuplicates: true });
      }
    }
    if (newSourceRows.length) {
      for (let i = 0; i < newSourceRows.length; i += 200) {
        await prisma.secondBrainSource.createMany({ data: newSourceRows.slice(i, i + 200), skipDuplicates: true });
      }
    }

    // Remap PARA related/conceptLinks now that paraIdMap is complete
    const paraRowsToInsert: Prisma.ParaNoteCreateManyInput[] = newParaRows.map((row) => {
      const ext = row as unknown as { __rawRelated?: unknown; __rawConceptLinks?: unknown };
      const rawRelated = Array.isArray(ext.__rawRelated) ? (ext.__rawRelated as unknown[]) : [];
      const rawConceptLinks = Array.isArray(ext.__rawConceptLinks) ? (ext.__rawConceptLinks as unknown[]) : [];
      const related = [...new Set(rawRelated.map((r) => paraIdMap.get(String(r)) || String(r)).filter((id) => id !== row.id))].slice(0, 100);
      const conceptLinks = [...new Set(rawConceptLinks.map((r) => nodeIdMap.get(String(r)) || '').filter(Boolean))].slice(0, 100);
      const cleanRow = { ...row };
      delete (cleanRow as Record<string, unknown>).__rawRelated;
      delete (cleanRow as Record<string, unknown>).__rawConceptLinks;
      return { ...cleanRow, related, conceptLinks };
    });
    if (paraRowsToInsert.length) {
      for (let i = 0; i < paraRowsToInsert.length; i += 300) {
        await prisma.paraNote.createMany({ data: paraRowsToInsert.slice(i, i + 300), skipDuplicates: true });
      }
      // Make PARA related links symmetric for imported notes
      for (const row of paraRowsToInsert) {
        const rowRelated = Array.isArray(row.related) ? (row.related as string[]) : [];
        for (const targetId of rowRelated) {
          const target = await prisma.paraNote.findFirst({ where: { id: targetId, userId: user.id }, select: { id: true, related: true } });
          if (target && !target.related.includes(row.id!)) {
            await prisma.paraNote.update({ where: { id: target.id }, data: { related: [...target.related, row.id!] } });
          }
        }
      }
    }

    // Links: remap IDs, drop dangling/self edges, dedupe against existing links
    const linkKeys = new Set<string>();
    for (const l of existingLinks) {
      const a = `${l.sourceType}:${l.sourceId}`;
      const b = `${l.targetType}:${l.targetId}`;
      linkKeys.add(a < b ? `${a}|${b}` : `${b}|${a}`);
    }

    const linkRows: Prisma.SecondBrainLinkCreateManyInput[] = [];
    for (const rawLink of manifest.links) {
      const item = rawLink as unknown as Record<string, unknown>;
      const sourceType = String(item.sourceType || 'CONCEPT').toUpperCase();
      const targetType = String(item.targetType || 'CONCEPT').toUpperCase();
      const sourceId = nodeIdMap.get(String(item.sourceId || '')) || '';
      const targetId = nodeIdMap.get(String(item.targetId || '')) || '';
      if (!sourceId || !targetId || !['SOURCE', 'CONCEPT'].includes(sourceType) || !['SOURCE', 'CONCEPT'].includes(targetType)) {
        summary.linksSkipped++;
        continue;
      }
      if (sourceType === targetType && sourceId === targetId) {
        summary.linksSkipped++;
        continue;
      }
      const a = `${sourceType}:${sourceId}`;
      const b = `${targetType}:${targetId}`;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (linkKeys.has(key)) {
        summary.linksSkipped++;
        continue;
      }
      linkKeys.add(key);
      linkRows.push({
        id: randomUUID(),
        userId: user.id,
        sourceType,
        sourceId,
        targetType,
        targetId,
        relation: String(item.relation || 'related').slice(0, 60) || 'related',
        weight: typeof item.weight === 'number' ? item.weight : 1,
        createdAt: safeDate(item.createdAt),
      });
    }

    if (linkRows.length) {
      for (let i = 0; i < linkRows.length; i += 400) {
        await prisma.secondBrainLink.createMany({ data: linkRows.slice(i, i + 400), skipDuplicates: true });
      }
      summary.linksCreated = linkRows.length;
    }

    // Wikilinks in imported markdown bodies -> real graph edges (batch, fast)
    await syncWikilinksBatch(user.id);

    // Compute embeddings for newly created items in batches
    try {
      const newIds = newConceptRows.map((r) => r.id!);
      if (newIds.length) {
        const createdConcepts = await prisma.secondBrainConcept.findMany({ where: { id: { in: newIds } } });
        const conceptVecs = await embedTexts(createdConcepts.map((c) => conceptEmbedText(c)));
        const updates: Prisma.PrismaPromise<unknown>[] = [];
        createdConcepts.forEach((c, idx) => {
          if (conceptVecs[idx]) updates.push(prisma.secondBrainConcept.update({ where: { id: c.id }, data: { embedding: conceptVecs[idx]! } }));
        });
        if (updates.length) await prisma.$transaction(updates);
      }
      const sourceIds = newSourceRows.map((r) => r.id!);
      if (sourceIds.length) {
        const createdSources = await prisma.secondBrainSource.findMany({ where: { id: { in: sourceIds } } });
        for (let start = 0; start < createdSources.length; start += 100) {
          const batch = createdSources.slice(start, start + 100);
          const vecs = await embedTexts(batch.map((s) => sourceEmbedText(s)));
          const updates: Prisma.PrismaPromise<unknown>[] = [];
          batch.forEach((s, idx) => {
            if (vecs[idx]) updates.push(prisma.secondBrainSource.update({ where: { id: s.id }, data: { embedding: vecs[idx]! } }));
          });
          if (updates.length) await prisma.$transaction(updates);
        }
      }
    } catch (err) {
      console.warn('Import embedding step skipped:', err);
    }

    await logEvent(
      user.id,
      'import',
      `Imported vault (${mode})`,
      `${summary.conceptsCreated} new concepts (${summary.conceptsMerged} merged) · ${summary.sourcesCreated} new sources · ${summary.linksCreated} links`,
    );

    return NextResponse.json({ ...summary, imported: summary });
  } catch (error) {
    console.error('Second brain import error:', error);
    const message = error instanceof Error ? error.message : 'Import failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
