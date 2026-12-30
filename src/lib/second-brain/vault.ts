import type { ParaNote, SecondBrainConcept, SecondBrainEvent, SecondBrainLink, SecondBrainSource } from '@prisma/client';
import { inflateRawSync } from 'node:zlib';
import { slugify } from './ai';

export interface VaultFile {
  path: string;
  content: string;
}

export interface VaultManifest {
  version: number;
  exportedAt: string;
  sources: SecondBrainSource[];
  concepts: SecondBrainConcept[];
  links: SecondBrainLink[];
  events: SecondBrainEvent[];
  paraNotes?: ParaNote[];
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()): { time: number; date: number } {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const value = (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { time, date: value };
}

export function createZip(files: VaultFile[]): Buffer {
  const { time, date } = dosDateTime();
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.path, 'utf8');
    const data = Buffer.from(file.content, 'utf8');
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    chunks.push(local, name, data);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(0, 10);
    dir.writeUInt16LE(time, 12);
    dir.writeUInt16LE(date, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(data.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt16LE(0, 30);
    dir.writeUInt16LE(0, 32);
    dir.writeUInt16LE(0, 34);
    dir.writeUInt16LE(0, 36);
    dir.writeUInt32LE(0, 38);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, name);

    offset += local.length + name.length + data.length;
  }

  const centralBuffer = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, centralBuffer, eocd]);
}

export function readZip(buffer: Buffer): Map<string, Buffer> {
  let eocdIndex = -1;
  const searchEnd = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= searchEnd; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdIndex = i;
      break;
    }
  }
  if (eocdIndex < 0) throw new Error('Not a valid ZIP archive');

  const entryCount = buffer.readUInt16LE(eocdIndex + 10);
  const centralOffset = buffer.readUInt32LE(eocdIndex + 16);
  const entries = new Map<string, Buffer>();

  let pointer = centralOffset;
  for (let index = 0; index < entryCount; index++) {
    if (buffer.readUInt32LE(pointer) !== 0x02014b50) throw new Error('Invalid ZIP central directory');
    const method = buffer.readUInt16LE(pointer + 10);
    const compressedSize = buffer.readUInt32LE(pointer + 20);
    const uncompressedSize = buffer.readUInt32LE(pointer + 24);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    const content = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : (() => { throw new Error(`Unsupported ZIP compression method ${method}`); })();
    if (content.length !== uncompressedSize) throw new Error('Corrupted ZIP entry');

    entries.set(name, content);
    pointer += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

function yamlString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function yamlList(values: string[]): string {
  if (!values.length) return '[]';
  return `[${values.map(yamlString).join(', ')}]`;
}

function sourceFolder(type: string): string {
  switch (type.toLowerCase()) {
    case 'book':
    case 'books':
      return 'books';
    case 'article':
    case 'articles':
      return 'articles';
    case 'post':
    case 'posts':
      return 'posts';
    default:
      return 'notes';
  }
}

function uniqueSlug(used: Set<string>, base: string): string {
  let slug = base;
  let counter = 2;
  while (used.has(slug)) {
    slug = `${base}-${counter}`;
    counter++;
  }
  used.add(slug);
  return slug;
}

function conceptLinksFor(
  conceptId: string,
  links: SecondBrainLink[],
): { related: string[]; sources: string[] } {
  const related = new Set<string>();
  const sources = new Set<string>();
  for (const link of links) {
    if (link.sourceType === 'CONCEPT' && link.targetType === 'CONCEPT') related.add(link.targetId === conceptId ? link.sourceId : link.targetId);
    if (link.sourceType === 'SOURCE' && link.targetType === 'CONCEPT' && link.targetId === conceptId) sources.add(link.sourceId);
    if (link.targetType === 'SOURCE' && link.sourceType === 'CONCEPT' && link.sourceId === conceptId) sources.add(link.targetId);
  }
  return { related: [...related], sources: [...sources] };
}

export function buildVaultFiles(input: {
  sources: SecondBrainSource[];
  concepts: SecondBrainConcept[];
  links: SecondBrainLink[];
  events: SecondBrainEvent[];
  paraNotes?: ParaNote[];
}): { files: VaultFile[]; manifest: VaultManifest } {
  const { sources, concepts, links, events } = input;
  const paraNotes = input.paraNotes || [];
  const files: VaultFile[] = [];
  const usedSourceSlugs = new Set<string>();
  const usedConceptSlugs = new Set<string>();

  for (const source of [...sources].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const slug = uniqueSlug(usedSourceSlugs, slugify(source.title));
    const folder = sourceFolder(source.type);
    const created = new Date(source.createdAt).toISOString().slice(0, 10);
    const ingested = source.processedAt ? new Date(source.processedAt).toISOString().slice(0, 10) : created;
    const path = `${folder}/${created}-${slug}.md`;
    const content = [
      '---',
      `title: ${yamlString(source.title)}`,
      `type: ${yamlString(source.type)}`,
      source.author ? `author: ${yamlString(source.author)}` : null,
      source.url ? `url: ${yamlString(source.url)}` : null,
      `tags: ${yamlList(source.tags || [])}`,
      `domains: ${yamlList(source.domains || [])}`,
      `status: ${yamlString(source.status)}`,
      `created: ${created}`,
      `ingested: ${ingested}`,
      '---',
      '',
      `# ${source.title}`,
      '',
      '## Summary',
      '',
      source.summary || 'No summary available.',
      '',
      '## Key takeaways',
      '',
      source.keyTakeaways
        ? source.keyTakeaways.split('\n').filter(Boolean).map((line) => `- ${line.replace(/^-\s*/, '')}`).join('\n')
        : '- No key takeaways captured.',
      '',
      '## Source',
      '',
      source.content?.trim() || 'Full text was not stored for this source.',
      '',
    ].filter((line) => line !== null).join('\n');

    files.push({ path, content });
  }

  for (const concept of [...concepts].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const domainSlug = slugify(concept.domain || 'general');
    const slug = uniqueSlug(usedConceptSlugs, slugify(concept.title));
    const path = `wiki/${domainSlug}/${slug}.md`;
    const linksFor = conceptLinksFor(concept.id, links);
    const sourceTitles = linksFor.sources
      .map((id) => sources.find((source) => source.id === id)?.title)
      .filter((title): title is string => !!title);
    const relatedTitles = linksFor.related
      .map((id) => concepts.find((item) => item.id === id)?.title)
      .filter((title): title is string => !!title);

    const bodyText = (concept.body || '').trim();
    const bodyContent = bodyText.startsWith('## Definition')
      ? bodyText
      : [
          concept.definition ? `## Definition\n\n${concept.definition}` : null,
          concept.body || '',
        ]
          .filter((line) => !!line)
          .join('\n\n');

    const content = [
      '---',
      `title: ${yamlString(concept.title)}`,
      `type: ${yamlString(concept.type)}`,
      concept.domain ? `domain: ${yamlString(concept.domain)}` : null,
      `tags: ${yamlList(concept.tags || [])}`,
      `importance: ${concept.importance.toFixed(2)}`,
      sourceTitles.length
        ? `sources:\n${sourceTitles.map((title) => `  - ${yamlString(`[[${title}]]`)}`).join('\n')}`
        : 'sources: []',
      relatedTitles.length
        ? `related:\n${relatedTitles.map((title) => `  - ${yamlString(`[[${title}]]`)}`).join('\n')}`
        : 'related: []',
      '---',
      '',
      `# ${concept.title}`,
      '',
      bodyContent || 'No definition captured.',
      '',
    ].filter((line) => line !== null).join('\n');

    files.push({ path, content });
  }

  const domains = [...new Set(concepts.map((concept) => concept.domain).filter(Boolean))] as string[];
  const tags = [...new Set(concepts.flatMap((concept) => concept.tags || []))].sort();
  const conceptByDomain = new Map<string, SecondBrainConcept[]>();
  for (const concept of concepts) {
    const key = concept.domain || 'general';
    conceptByDomain.set(key, [...(conceptByDomain.get(key) || []), concept]);
  }

  const indexLines = [
    '# Second Brain Index',
    '',
    `_Generated ${new Date().toISOString()} · ${sources.length} sources · ${concepts.length} concepts · ${links.length} links_`,
    '',
    '## Sources',
    '',
  ];

  const sourceGroups = new Map<string, SecondBrainSource[]>();
  for (const source of [...sources].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const key = source.type || 'note';
    sourceGroups.set(key, [...(sourceGroups.get(key) || []), source]);
  }
  for (const [type, group] of [...sourceGroups.entries()].sort()) {
    indexLines.push(`### ${type.charAt(0).toUpperCase()}${type.slice(1)} (${group.length})`, '');
    for (const source of group) {
      const meta = [source.author, ...(source.domains || [])].filter(Boolean).join(' · ');
      indexLines.push(`- [[${source.title}]]${meta ? ` — ${meta}` : ''}`);
    }
    indexLines.push('');
  }

  indexLines.push('## Concepts', '');
  for (const [domain, group] of [...conceptByDomain.entries()].sort()) {
    indexLines.push(`### ${domain.charAt(0).toUpperCase()}${domain.slice(1)} (${group.length})`, '');
    for (const concept of group) {
      indexLines.push(`- [[${concept.title}]]${concept.definition ? ` — ${concept.definition.slice(0, 220)}` : ''}`);
    }
    indexLines.push('');
  }

  indexLines.push('## Domains', '');
  indexLines.push(domains.length ? domains.map((domain) => `- ${domain}`).join('\n') : '- No domains yet');
  indexLines.push('', '## Tags', '');
  indexLines.push(tags.length ? tags.map((tag) => `- #${tag}`).join('\n') : '- No tags yet');
  indexLines.push('');

  const logLines = [
    '# Vault Log',
    '',
    '_Chronological record of vault operations._',
    '',
  ];
  for (const event of [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    logLines.push(`## ${new Date(event.createdAt).toISOString()} · ${event.type}`, '', event.title, ...(event.body ? ['', event.body] : []), '');
  }

  const claudeMd = `# Second Brain Vault — Schema

This is an LLM-native Markdown knowledge base. Keep it plain text and portable.

## Structure

- \`books/\`, \`articles/\`, \`posts/\`, \`notes/\` — immutable raw sources, one file per source.
- \`wiki/<domain>/\` — one concept per file, each a standalone note.
- \`index.md\` — master catalog, updated whenever the vault changes.
- \`log.md\` — chronological operations log.
- \`CLAUDE.md\` — this schema.

## Conventions

- Every source and concept file has YAML frontmatter: title, type/domain, tags, dates, and (for concepts) sources and related.
- Use [[Wikilinks]] for every relationship. Link only when the connection changes understanding.
- One idea per concept file. A concept should be rewritable and searchable on its own.
- Tags are lowercase kebab-case. Domains are broad and stable.
- Sources contain a summary and key takeaways plus the full text. Concepts contain a definition, principles, examples, applications, connections, and source.

## Page template

\`\`\`markdown
---
title: "Concept"
type: mental-model
domain: economics
tags: [incentives, decisions]
importance: 0.8
sources:
  - "[[Source Title]]"
related:
  - "[[Related Concept]]"
---

# Concept

## Definition
One to two sentences.

## Key principles
- ...

## Examples
- ...

## Applications
- ...

## Connections
- [[Related Concept]] — relation

## Source
- [[Source Title]]
\`\`\`

## Working rules

1. Ingest a source by reading it, writing the source file, then creating or updating concepts.
2. Link each concept to the source and to the few existing concepts it genuinely relates to.
3. Update \`index.md\` and append to \`log.md\` on every change.
4. When answering, synthesize across concepts and cite [[Concepts]] and [[Sources]].
5. Keep connections tight. Prefer 1-5 strong links per concept over broad, weak ones.
`;

  const readme = `# Second Brain

An AI-native personal knowledge base. Sources are ingested and converted into linked concept notes in plain Markdown.

## Use with Obsidian

Open this folder as a Vault. Browse the graph, follow backlinks, and search everything.

## Use with an LLM

Point Claude Code (or any LLM) at this folder. Read \`CLAUDE.md\` first, then ingest sources and query the wiki. \`index.md\` is the catalog and \`log.md\` is the changelog.

## Files

- \`index.md\` — master catalog
- \`log.md\` — operations log
- \`books/\`, \`articles/\`, \`posts/\`, \`notes/\` — sources
- \`wiki/<domain>/\` — concepts
`;

  if (paraNotes.length) {
    const usedParaSlugs = new Set<string>();
    const paraById = new Map(paraNotes.map((p) => [p.id, p]));
    for (const note of paraNotes) {
      const slug = uniqueSlug(usedParaSlugs, slugify(note.title));
      const path = `para/${note.category || 'resource'}/${slug}.md`;
      const relatedTitles = (note.related || [])
        .map((id) => paraById.get(id)?.title)
        .filter((t): t is string => Boolean(t));
      const content = [
        '---',
        `title: ${yamlString(note.title)}`,
        `category: ${yamlString(note.category || 'resource')}`,
        `tags: ${yamlList(note.tags || [])}`,
        relatedTitles.length ? `related: [${relatedTitles.map((t) => yamlString(`[[${t}]]`)).join(', ')}]` : 'related: []',
        `status: ${yamlString(note.status || 'active')}`,
        '---',
        '',
        `# ${note.title}`,
        '',
        note.content || '',
        '',
      ].join('\n');
      files.push({ path, content });
    }

    indexLines.push('## P.A.R.A. Notes', '');
    const byCat = new Map<string, ParaNote[]>();
    for (const p of paraNotes) {
      const key = p.category || 'resource';
      byCat.set(key, [...(byCat.get(key) || []), p]);
    }
    for (const [cat, group] of [...byCat.entries()].sort()) {
      indexLines.push(`### ${cat} (${group.length})`, '');
      for (const p of group) indexLines.push(`- [[${p.title}]]${p.summary ? ` — ${p.summary.slice(0, 160)}` : ''}`);
      indexLines.push('');
    }
  }

  files.push({ path: 'index.md', content: indexLines.join('\n') });
  files.push({ path: 'log.md', content: logLines.join('\n') });
  files.push({ path: 'CLAUDE.md', content: claudeMd.replace('- `index.md`', '- `para/<category>/` — P.A.R.A. notes (inbox, project, area, resource, archive).\n- `index.md`') });
  files.push({ path: 'README.md', content: readme.replace('- `wiki/<domain>/` — concepts', '- `wiki/<domain>/` — concepts\n- `para/` — P.A.R.A. notes and templates') });

  const manifest: VaultManifest = {
    version: 1,
    exportedAt: new Date().toISOString(),
    sources: sources.map(({ embedding: _e, ...rest }) => rest as SecondBrainSource),
    concepts: concepts.map(({ embedding: _e, ...rest }) => rest as SecondBrainConcept),
    links,
    events,
    paraNotes,
  };
  files.push({ path: 'manifest.json', content: JSON.stringify(manifest, null, 2) });

  return { files, manifest };
}

export async function parseVaultArchive(buffer: Buffer): Promise<VaultManifest> {
  let entries: Map<string, Buffer>;
  const isZip = buffer.length > 4 && buffer.readUInt32LE(0) === 0x04034b50;
  if (isZip) entries = readZip(buffer);
  else entries = new Map([['manifest.json', buffer]]);

  const manifestEntry = entries.get('manifest.json');
  if (!manifestEntry) throw new Error('The archive does not contain a manifest.json');
  const parsed = JSON.parse(manifestEntry.toString('utf8')) as VaultManifest;
  if (!Array.isArray(parsed.sources) && !Array.isArray(parsed.concepts)) {
    throw new Error('The manifest is missing sources and concepts arrays');
  }
  return {
    version: parsed.version || 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    sources: Array.isArray(parsed.sources) ? parsed.sources : [],
    concepts: Array.isArray(parsed.concepts) ? parsed.concepts : [],
    links: Array.isArray(parsed.links) ? parsed.links : [],
    events: Array.isArray(parsed.events) ? parsed.events : [],
    paraNotes: Array.isArray(parsed.paraNotes) ? parsed.paraNotes : [],
  };
}