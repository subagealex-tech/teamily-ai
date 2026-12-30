import { PARA_CATEGORIES, normalizeSourceType, normalizeTags } from './text-utils';

export interface ParsedMarkdownVault {
  concepts: Record<string, unknown>[];
  sources: Record<string, unknown>[];
  paraNotes: Record<string, unknown>[];
}

const CONCEPT_TYPES = new Set(['concept', 'mental-model', 'framework', 'person', 'tool']);
const SKIP_FILENAMES = new Set(['index.md', 'readme.md', 'claude.md', 'log.md']);

function unquote(value: string): string {
  const v = value.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1).replace(/\\"/g, '"');
  }
  return v;
}

export function parseFrontmatter(markdown: string): { meta: Record<string, string | string[]>; body: string } {
  const text = markdown.replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return { meta: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { meta: {}, body: text };

  const rawFrontmatter = text.slice(4, end);
  const body = text.slice(end + 4).replace(/^\n+/, '');
  const meta: Record<string, string | string[]> = {};
  const lines = rawFrontmatter.split('\n');
  let currentKey: string | null = null;

  for (const line of lines) {
    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && currentKey) {
      const existing = meta[currentKey];
      const arr = Array.isArray(existing) ? existing : [];
      arr.push(unquote(listMatch[1]));
      meta[currentKey] = arr;
      continue;
    }
    const kv = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (kv) {
      const key = kv[1].toLowerCase();
      const rawVal = kv[2].trim();
      if (!rawVal) {
        meta[key] = '';
        currentKey = key;
      } else if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
        const inner = rawVal.slice(1, -1);
        meta[key] = inner ? inner.split(',').map((s) => unquote(s.trim())).filter(Boolean) : [];
        currentKey = key;
      } else {
        meta[key] = unquote(rawVal);
        currentKey = key;
      }
    }
  }

  return { meta, body };
}

function extractSection(body: string, heading: string): string {
  const regex = new RegExp(`##\\s+${heading}[^\\n]*\\n+([\\s\\S]*?)(?=\\n##\\s+|$)`, 'i');
  const m = body.match(regex);
  return m ? m[1].trim() : '';
}

function metaString(meta: Record<string, string | string[]>, key: string): string {
  const v = meta[key];
  return typeof v === 'string' ? v : '';
}

export function markdownFilesToVault(files: { path: string; content: string }[]): ParsedMarkdownVault {
  const concepts: Record<string, unknown>[] = [];
  const sources: Record<string, unknown>[] = [];
  const paraNotes: Record<string, unknown>[] = [];

  for (const file of files) {
    const cleanPath = file.path.replace(/^\.?\//, '');
    const filename = (cleanPath.split('/').pop() || '').toLowerCase();
    const isMarkdown = /\.(md|markdown|txt)$/i.test(filename);
    if (!isMarkdown) continue;

    const { meta, body: bodyRaw } = parseFrontmatter(file.content);
    const h1Match = bodyRaw.match(/^#\s+(.+)$/m)?.[1]?.trim();
    const bodyWithoutH1 = bodyRaw.replace(/^#\s+.+\n/, '').trim();

    const fallbackName = filename.replace(/\.(md|markdown|txt)$/i, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_]+/g, ' ').trim();
    const title = (metaString(meta, 'title') || h1Match || fallbackName || 'Untitled note').slice(0, 160);
    const lowerPath = cleanPath.toLowerCase();
    const isPara = lowerPath.startsWith('para/') || PARA_CATEGORIES.includes(String(meta.category || '').toLowerCase() as (typeof PARA_CATEGORIES)[number]);
    const metaType = metaString(meta, 'type').toLowerCase();
    const isConceptPath = lowerPath.startsWith('wiki/') || lowerPath.startsWith('concepts/');
    const isConcept = !isPara && (isConceptPath || (CONCEPT_TYPES.has(metaType) && !/^(books|articles|sources|posts)\//.test(lowerPath)));

    const isMetaDoc = SKIP_FILENAMES.has(filename) && !metaString(meta, 'title') && !isConceptPath && !lowerPath.startsWith('wiki/');
    if (isMetaDoc) continue;

    const tagsRaw = meta.tags;
    const tags = normalizeTags(tagsRaw, []);

    if (isPara) {
      const rawCat = metaString(meta, 'category').toLowerCase();
      const category = (PARA_CATEGORIES as readonly string[]).includes(rawCat) ? rawCat : lowerPath.startsWith('para/') ? lowerPath.split('/')[1] || 'resource' : 'resource';
      const relatedRaw = meta.related;
      const relatedTitles: string[] = [];
      if (Array.isArray(relatedRaw)) {
        for (const item of relatedRaw) {
          const m = item.match(/\[\[([^\]]+)\]\]/);
          if (m) relatedTitles.push(m[1].trim());
          else if (item.trim()) relatedTitles.push(item.trim());
        }
      }
      let content = bodyWithoutH1;
      if (relatedTitles.length && !relatedTitles.some((t) => content.includes(`[[${t}]]`))) {
        content += `\n\n## Related\n\n${relatedTitles.map((t) => `- [[${t}]]`).join('\n')}`;
      }
      paraNotes.push({
        title,
        category,
        type: 'note',
        status: 'active',
        content,
        summary: content.replace(/\s+/g, ' ').slice(0, 220) || null,
        tags: tags.filter((t) => t !== 'template'),
        relatedTitles,
      });
      continue;
    }

    if (isConcept) {
      const pathDomain = lowerPath.startsWith('wiki/') ? lowerPath.split('/')[1] : '';
      const domain = metaString(meta, 'domain') || pathDomain || 'general';
      const definition = extractSection(bodyRaw, 'Definition')
        || bodyWithoutH1.split(/\n{2,}/).find((p) => p.trim() && !p.startsWith('#'))?.replace(/\s+/g, ' ').trim().slice(0, 600)
        || '';

      let body = bodyWithoutH1;
      // Append frontmatter related/sources wikilinks so graph sync picks them up
      const extraLinks: string[] = [];
      for (const key of ['related', 'sources']) {
        const val = meta[key];
        const list = Array.isArray(val) ? val : val ? [val] : [];
        for (const item of list) {
          const inner = item.match(/\[\[([^\]]+)\]\]/)?.[1] || item.trim();
          if (inner && !body.includes(`[[${inner}]]`)) extraLinks.push(inner);
        }
      }
      if (extraLinks.length) {
        body += `\n\n## Related\n\n${extraLinks.map((t) => `- [[${t}]]`).join('\n')}`;
      }

      const importanceNum = parseFloat(metaString(meta, 'importance'));
      concepts.push({
        title,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120),
        definition: definition.slice(0, 2000),
        body: body.slice(0, 30000),
        summary: definition.slice(0, 1000),
        type: metaType || 'concept',
        domain: domain.toLowerCase().slice(0, 80),
        tags,
        importance: Number.isFinite(importanceNum) ? Math.min(1, Math.max(0.1, importanceNum)) : 0.6,
      });
    } else {
      const folder = lowerPath.split('/')[0];
      const inferredType = folder === 'books' ? 'book' : folder === 'articles' ? 'article' : folder === 'posts' ? 'post' : 'note';
      const summary = extractSection(bodyRaw, 'Summary') || extractSection(bodyRaw, 'Overview') || '';
      sources.push({
        title,
        type: normalizeSourceType(metaType, inferredType),
        author: metaString(meta, 'author') || null,
        url: metaString(meta, 'url') || null,
        summary: summary ? summary.slice(0, 4000) : null,
        content: bodyRaw.slice(0, 200000),
        tags,
        domains: normalizeTags(meta.domains, [], 15),
        status: metaString(meta, 'status') || 'ready',
      });
    }
  }

  return { concepts, sources, paraNotes };
}
