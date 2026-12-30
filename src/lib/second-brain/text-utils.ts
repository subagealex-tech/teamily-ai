export const PARA_CATEGORIES = ['inbox', 'project', 'area', 'resource', 'archive', 'template'] as const;
export type ParaCategoryName = (typeof PARA_CATEGORIES)[number];

export function slugifyTitle(title: string, fallback = 'note'): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || fallback
  );
}

export function normalizeTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9\-\u00c0-\u024f]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function normalizeTags(value: unknown, fallback: string[] = [], max = 30): string[] {
  let raw: string[] = [];
  if (Array.isArray(value)) {
    raw = value
      .filter((item): item is string => typeof item === 'string')
      .flatMap((item) => item.split(/[,;\n]/));
  } else if (typeof value === 'string') {
    raw = value.split(/[,;\n]/);
  } else {
    return [...fallback].slice(0, max);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const tag = normalizeTag(item);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= max) break;
  }
  return result;
}

const SOURCE_TYPE_ALIASES: Record<string, string> = {
  book: 'book', books: 'book',
  article: 'article', articles: 'article', blog: 'article',
  post: 'post', posts: 'post', tweet: 'post',
  note: 'note', notes: 'note', memo: 'note',
  video: 'video', youtube: 'video', lecture: 'video',
  podcast: 'podcast', audio: 'podcast',
  pdf: 'pdf', paper: 'pdf', document: 'document', doc: 'document',
};

export function normalizeSourceType(value: unknown, fallback = 'note'): string {
  if (typeof value !== 'string') return fallback;
  const key = value.trim().toLowerCase();
  return SOURCE_TYPE_ALIASES[key] || (key && key.length <= 30 ? key : fallback);
}

export function normalizeDomain(value: unknown, fallback = 'general'): string {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  return value.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 80) || fallback;
}

/** Extract unique target titles from [[Title]] or [[Title|alias]] wikilinks. */
export function extractWikilinks(text: string | null | undefined): string[] {
  if (!text) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  const regex = /\[\[([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const inner = match[1].split('|')[0].split('#')[0].trim();
    if (!inner) continue;
    const key = inner.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(inner);
  }
  return result;
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^---[\s\S]*?---/, ' ')
    .replace(/[#>*_`~-]/g, ' ')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleCasePhrase(value: string): string {
  const small = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
  return value
    .trim()
    .split(/\s+/)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && small.has(lower)) return lower;
      if (word.length <= 4 && word === word.toUpperCase() && /[A-Z]{2,}/.test(word)) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ')
    .slice(0, 120);
}
