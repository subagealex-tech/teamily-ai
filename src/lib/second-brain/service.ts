import { Prisma, type SecondBrainConcept, type SecondBrainLink } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { normalizeTitle, tokenSimilarity, type ExtractionResult } from './ai';
import { extractSourceSmart } from './llm';
import { embedTexts, conceptEmbedText, sourceEmbedText } from './embeddings';
import { extractWikilinks, normalizeDomain, normalizeTags, slugifyTitle } from './text-utils';

export async function logEvent(userId: string, type: string, title: string, body?: string) {
  return prisma.secondBrainEvent.create({ data: { userId, type, title, body: body?.slice(0, 2000) || null } });
}

/**
 * Create a link between two vault nodes. Deduplicates across direction so two nodes
 * never accumulate parallel duplicate edges.
 */
export async function addLink(
  userId: string,
  sourceType: string,
  sourceId: string,
  targetType: string,
  targetId: string,
  relation = 'related',
): Promise<SecondBrainLink | null> {
  if (!sourceId || !targetId) return null;
  if (sourceType === targetType && sourceId === targetId) return null;
  const sType = sourceType.toUpperCase();
  const tType = targetType.toUpperCase();
  const cleanRelation = (relation || 'related').trim().slice(0, 60) || 'related';

  const existing = await prisma.secondBrainLink.findFirst({
    where: {
      userId,
      OR: [
        { sourceType: sType, sourceId, targetType: tType, targetId },
        { sourceType: tType, sourceId: targetId, targetType: sType, targetId: sourceId },
      ],
    },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;

  try {
    return await prisma.secondBrainLink.create({
      data: { userId, sourceType: sType, sourceId, targetType: tType, targetId, relation: cleanRelation, weight: 1 },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return prisma.secondBrainLink.findFirst({ where: { userId, sourceType: sType, sourceId, targetType: tType, targetId } });
    }
    throw error;
  }
}

export function nodeLinkWhere(kind: 'CONCEPT' | 'SOURCE', id: string) {
  return {
    OR: [
      { sourceType: kind, sourceId: id },
      { targetType: kind, targetId: id },
    ],
  };
}

export async function deleteLinksForNode(userId: string, kind: 'CONCEPT' | 'SOURCE', id: string) {
  await prisma.secondBrainLink.deleteMany({ where: { userId, ...nodeLinkWhere(kind, id) } });
}

function matchConceptByTitle(concepts: { id: string; title: string; slug?: string }[], title: string): string | null {
  const normalized = normalizeTitle(title);
  if (!normalized) return null;
  const targetSlug = slugifyTitle(title);
  const exact = concepts.find(
    (c) => normalizeTitle(c.title) === normalized || (c.slug && c.slug === targetSlug),
  );
  if (exact) return exact.id;

  let best: string | null = null;
  let bestScore = 0;
  for (const concept of concepts) {
    const score = tokenSimilarity(concept.title, title);
    if (score > bestScore) {
      best = concept.id;
      bestScore = score;
    }
  }
  return bestScore >= 0.78 ? best : null;
}

/** Parse [[Wikilinks]] in a concept and create CONCEPT->CONCEPT links to matching existing concepts. */
export async function syncWikilinksForConcept(
  userId: string,
  concept: { id: string; title: string; body?: string | null; definition?: string | null },
): Promise<string[]> {
  const titles = [
    ...extractWikilinks(concept.body),
    ...extractWikilinks(concept.definition),
  ];
  const unique = [...new Set(titles.map((t) => t.trim()).filter(Boolean))];
  if (!unique.length) return [];

  const [all, sourceTitles] = await Promise.all([
    prisma.secondBrainConcept.findMany({
      where: { userId },
      select: { id: true, title: true, slug: true },
    }),
    prisma.secondBrainSource.findMany({
      where: { userId },
      select: { id: true, title: true },
    }),
  ]);
  const unresolved: string[] = [];
  for (const title of unique.slice(0, 80)) {
    const targetId = matchConceptByTitle(all, title);
    if (targetId && targetId !== concept.id) {
      await addLink(userId, 'CONCEPT', concept.id, 'CONCEPT', targetId, 'wikilink');
      continue;
    }
    const norm = normalizeTitle(title);
    const srcMatch = sourceTitles.find((s) => normalizeTitle(s.title) === norm);
    if (srcMatch) {
      await addLink(userId, 'CONCEPT', concept.id, 'SOURCE', srcMatch.id, 'wikilink');
    } else if (!targetId) {
      unresolved.push(title);
    }
  }
  return [...new Set(unresolved)];
}

/** Batch wikilink sync for all of a user's concepts — O(N) queries instead of O(N^2). */
export async function syncWikilinksBatch(userId: string): Promise<number> {
  const [concepts, sources, existingLinks] = await Promise.all([
    prisma.secondBrainConcept.findMany({ where: { userId }, select: { id: true, title: true, slug: true, body: true, definition: true } }),
    prisma.secondBrainSource.findMany({ where: { userId }, select: { id: true, title: true } }),
    prisma.secondBrainLink.findMany({ where: { userId }, select: { sourceType: true, sourceId: true, targetType: true, targetId: true } }),
  ]);

  const conceptByKey = new Map<string, string>();
  for (const c of concepts) {
    conceptByKey.set(normalizeTitle(c.title), c.id);
    if (c.slug) conceptByKey.set(c.slug, c.id);
  }
  const sourceByNorm = new Map<string, string>();
  for (const s of sources) sourceByNorm.set(normalizeTitle(s.title), s.id);

  const seenPairs = new Set<string>();
  for (const l of existingLinks) {
    const a = `${l.sourceType}:${l.sourceId}`;
    const b = `${l.targetType}:${l.targetId}`;
    seenPairs.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }

  const toCreate: { userId: string; sourceType: string; sourceId: string; targetType: string; targetId: string; relation: string }[] = [];
  for (const c of concepts) {
    const titles = [...extractWikilinks(c.body), ...extractWikilinks(c.definition)];
    const done = new Set<string>();
    for (const t of titles) {
      const norm = normalizeTitle(t);
      if (!norm || done.has(norm)) continue;
      done.add(norm);

      const targetConceptId = conceptByKey.get(norm) || conceptByKey.get(slugifyTitle(t));
      if (targetConceptId && targetConceptId !== c.id) {
        const a = `CONCEPT:${c.id}`;
        const b = `CONCEPT:${targetConceptId}`;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          toCreate.push({ userId, sourceType: 'CONCEPT', sourceId: c.id, targetType: 'CONCEPT', targetId: targetConceptId, relation: 'wikilink' });
        }
        continue;
      }

      const sourceId = sourceByNorm.get(norm);
      if (sourceId) {
        const a = `CONCEPT:${c.id}`;
        const b = `SOURCE:${sourceId}`;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          toCreate.push({ userId, sourceType: 'CONCEPT', sourceId: c.id, targetType: 'SOURCE', targetId: sourceId, relation: 'wikilink' });
        }
      }
    }
  }

  for (let i = 0; i < toCreate.length; i += 400) {
    await prisma.secondBrainLink.createMany({ data: toCreate.slice(i, i + 400), skipDuplicates: true });
  }
  return toCreate.length;
}

/** Enrich raw links for a single node with direction, other node title/summary, etc. */
export async function enrichNodeLinks(
  userId: string,
  kind: 'CONCEPT' | 'SOURCE',
  id: string,
  links: SecondBrainLink[],
) {
  const conceptIds = new Set<string>();
  const sourceIds = new Set<string>();

  for (const link of links) {
    const isFromThis = link.sourceType === kind && link.sourceId === id;
    const otherId = isFromThis ? link.targetId : link.sourceId;
    const otherType = isFromThis ? link.targetType : link.sourceType;
    if (otherType === 'CONCEPT') conceptIds.add(otherId);
    else if (otherType === 'SOURCE') sourceIds.add(otherId);
  }

  const [concepts, sources] = await Promise.all([
    conceptIds.size
      ? prisma.secondBrainConcept.findMany({
          where: { userId, id: { in: [...conceptIds] } },
          select: { id: true, title: true, definition: true, summary: true, domain: true, tags: true },
        })
      : Promise.resolve([]),
    sourceIds.size
      ? prisma.secondBrainSource.findMany({
          where: { userId, id: { in: [...sourceIds] } },
          select: { id: true, title: true, summary: true, type: true, status: true },
        })
      : Promise.resolve([]),
  ]);

  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  const enriched = links.map((link) => {
    const isOutgoing = link.sourceType === kind && link.sourceId === id;
    const otherId = isOutgoing ? link.targetId : link.sourceId;
    const otherRawType = isOutgoing ? link.targetType : link.sourceType;
    const otherType = otherRawType === 'SOURCE' ? 'SOURCE' : 'CONCEPT';
    const other = otherType === 'CONCEPT' ? conceptMap.get(otherId) : sourceMap.get(otherId);
    return {
      id: link.id,
      relation: link.relation,
      createdAt: link.createdAt,
      sourceType: link.sourceType,
      sourceId: link.sourceId,
      targetType: link.targetType,
      targetId: link.targetId,
      direction: isOutgoing ? 'outgoing' : 'incoming',
      otherId,
      otherType,
      otherKind: otherType === 'SOURCE' ? 'source' : 'concept',
      otherTitle: other?.title || 'Untitled',
      otherSummary: otherType === 'CONCEPT'
        ? ((other as { definition?: string | null })?.definition || (other as { summary?: string | null })?.summary || null)
        : ((other as { summary?: string | null })?.summary || null),
      otherDomain: otherType === 'CONCEPT' ? ((other as { domain?: string | null })?.domain || null) : null,
      otherTags: otherType === 'CONCEPT' ? ((other as { tags?: string[] })?.tags || []) : [],
    };
  });

  const backlinks = enriched.filter((l) => l.direction === 'incoming');
  const outgoing = enriched.filter((l) => l.direction === 'outgoing');
  return { links: enriched, backlinks, outgoing };
}

function findExistingConcept(working: SecondBrainConcept[], title: string): SecondBrainConcept | null {
  const normalized = normalizeTitle(title);
  const exact = working.find((c) => normalizeTitle(c.title) === normalized);
  if (exact) return exact;

  let best: SecondBrainConcept | null = null;
  let bestScore = 0;
  for (const concept of working) {
    const score = tokenSimilarity(concept.title, title);
    if (score > bestScore) {
      best = concept;
      bestScore = score;
    }
  }
  return bestScore >= 0.72 ? best : null;
}

export interface ProcessSourceOptions {
  mode?: 'ai' | 'instant';
  model?: string;
}

export async function processSource(
  userId: string,
  sourceId: string,
  depth: 'standard' | 'detailed' = 'standard',
  options: ProcessSourceOptions = {},
) {
  const source = await prisma.secondBrainSource.findFirst({ where: { id: sourceId, userId } });
  if (!source) throw new Error('Source not found');
  if (!source.content || !source.content.trim()) throw new Error('This source has no text to process');

  const startedAt = Date.now();
  await prisma.secondBrainSource.update({
    where: { id: source.id },
    data: { status: 'processing', error: null },
  });

  try {
    const existing = await prisma.secondBrainConcept.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    const outcome = await extractSourceSmart(userId, {
      title: source.title,
      type: source.type,
      author: source.author,
      url: source.url,
      content: source.content,
      tags: source.tags,
      depth,
      existingConcepts: existing.map((concept) => ({
        title: concept.title,
        domain: concept.domain,
        summary: concept.summary,
      })),
    }, { mode: options.mode, model: options.model, depth });

    const extraction: ExtractionResult = outcome.extraction;
    const working: SecondBrainConcept[] = [...existing];
    const usedSlugs = new Set(existing.map((c) => c.slug).filter(Boolean));
    const resolved = new Map<string, string>(); // lowercase title -> conceptId
    const touchedIds: string[] = [];
    const createdIds: string[] = [];

    const resolveSlug = (title: string) => {
      const base = slugifyTitle(title, 'concept');
      let slug = base;
      let counter = 2;
      while (usedSlugs.has(slug)) {
        slug = `${base.slice(0, 100)}-${counter++}`;
      }
      usedSlugs.add(slug);
      return slug;
    };

    for (const item of extraction.concepts) {
      const matched = findExistingConcept(working, item.title);
      if (matched) {
        resolved.set(normalizeTitle(item.title), matched.id);
        resolved.set(normalizeTitle(matched.title), matched.id);
        if (!touchedIds.includes(matched.id)) touchedIds.push(matched.id);

        const mergedTags = [...new Set([...matched.tags, ...item.tags])].slice(0, 30);
        const nextDomain = (!matched.domain || matched.domain === 'general') && item.domain ? normalizeDomain(item.domain) : matched.domain;
        if (mergedTags.length !== matched.tags.length || nextDomain !== matched.domain) {
          const updatedConcept = await prisma.secondBrainConcept.update({
            where: { id: matched.id },
            data: { tags: mergedTags, domain: nextDomain },
          });
          const idx = working.findIndex((c) => c.id === matched.id);
          if (idx >= 0) working[idx] = updatedConcept;
        }
        continue;
      }

      const concept = await prisma.secondBrainConcept.create({
        data: {
          userId,
          title: item.title.slice(0, 160),
          slug: resolveSlug(item.title),
          definition: item.definition.slice(0, 2000),
          body: item.body.slice(0, 30000),
          summary: item.definition.slice(0, 1000),
          type: (item.type || 'concept').slice(0, 40),
          domain: normalizeDomain(item.domain),
          tags: normalizeTags(item.tags, [], 20),
          importance: Math.min(1, Math.max(0.1, item.importance || 0.5)),
        },
      });
      resolved.set(normalizeTitle(item.title), concept.id);
      working.push(concept);
      touchedIds.push(concept.id);
      createdIds.push(concept.id);

      await logEvent(userId, 'concept_created', `Created ${concept.title}`, concept.domain || 'general');
    }

    // Link source <-> concepts
    for (const conceptId of touchedIds) {
      await addLink(userId, 'SOURCE', source.id, 'CONCEPT', conceptId, 'source');
    }

    // Explicit connections returned by AI + inferred title matches
    for (const item of extraction.concepts) {
      const fromId = resolved.get(normalizeTitle(item.title));
      if (!fromId) continue;
      for (const connection of item.connections || []) {
        const toId = resolved.get(normalizeTitle(connection.to))
          || matchConceptByTitle(working, connection.to);
        if (toId && toId !== fromId) {
          await addLink(userId, 'CONCEPT', fromId, 'CONCEPT', toId, connection.relation || 'related');
        }
      }
    }

    // Auto-resolve [[wikilinks]] in newly created concept bodies into real links
    for (const id of createdIds) {
      const concept = working.find((c) => c.id === id);
      if (concept) await syncWikilinksForConcept(userId, concept);
    }

    // Compute embeddings for new concepts + updated source in one batch
    const touchedRecords = touchedIds.length
      ? await prisma.secondBrainConcept.findMany({ where: { id: { in: touchedIds } } })
      : [];
    const newRecords = touchedRecords.filter((c) => createdIds.includes(c.id));
    const vectors = await embedTexts([
      ...newRecords.map((c) => conceptEmbedText(c)),
      sourceEmbedText({ ...source, summary: extraction.summary }),
    ]);
    newRecords.forEach((rec, idx) => {
      if (vectors[idx]) {
        prisma.secondBrainConcept.update({ where: { id: rec.id }, data: { embedding: vectors[idx]! } }).catch(() => null);
      }
    });
    const sourceVector = vectors[newRecords.length];

    const allTags = [...new Set([...source.tags, ...extraction.tags])].slice(0, 30);
    const allDomains = [...new Set([...source.domains, ...extraction.domains].map((d) => normalizeDomain(d)))].slice(0, 15);
    const takeaways = extraction.keyTakeaways.map((t) => t.replace(/^[-*]\s*/, '').trim()).filter(Boolean);

    const updated = await prisma.secondBrainSource.update({
      where: { id: source.id },
      data: {
        status: 'ready',
        error: null,
        processedAt: new Date(),
        summary: extraction.summary.slice(0, 4000),
        keyTakeaways: takeaways.join('\n').slice(0, 8000),
        tags: allTags,
        domains: allDomains,
        ...(sourceVector ? { embedding: sourceVector } : {}),
      },
    });

    await logEvent(
      userId,
      'ingest',
      `Ingested ${source.title}`,
      `${createdIds.length} new concept${createdIds.length === 1 ? '' : 's'}, ${touchedIds.length - createdIds.length} linked · ${allDomains.join(', ') || 'general'} · ${outcome.modeUsed === 'ai' ? outcome.model : 'instant semantic'}`,
    );

    const linkRecords = await prisma.secondBrainLink.findMany({
      where: { userId, ...nodeLinkWhere('SOURCE', source.id) },
      orderBy: { createdAt: 'asc' },
    });

    const orderedTouched = touchedIds
      .map((id) => touchedRecords.find((c) => c.id === id))
      .filter((c): c is SecondBrainConcept => Boolean(c));

    return {
      source: updated,
      concepts: orderedTouched,
      links: linkRecords,
      extraction: {
        summary: extraction.summary,
        keyTakeaways: takeaways,
        tags: extraction.tags,
        domains: extraction.domains,
      },
      meta: {
        modeUsed: outcome.modeUsed,
        model: outcome.model,
        provider: outcome.provider,
        notice: outcome.notice || null,
        createdCount: createdIds.length,
        linkedCount: touchedIds.length - createdIds.length,
        durationMs: Date.now() - startedAt,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    await prisma.secondBrainSource.update({
      where: { id: sourceId },
      data: { status: 'error', error: message.slice(0, 1000) },
    }).catch(() => undefined);
    await logEvent(userId, 'ingest_failed', `Failed to ingest ${source.title}`, message.slice(0, 1000)).catch(() => undefined);
    throw new Error(`Ingest failed: ${message}`);
  }
}
