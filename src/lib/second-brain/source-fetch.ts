const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  '#x27': "'",
  nbsp: ' ',
};

function decodeEntities(input: string): string {
  return input.replace(/&#(x?[0-9a-f]+);/gi, (_match, raw: string) => {
    const value = raw.startsWith('x') || raw.startsWith('X')
      ? parseInt(raw.slice(1), 16)
      : parseInt(raw, 10);
    return Number.isFinite(value) ? String.fromCodePoint(value) : ' ';
  }).replace(/&([a-z]+);/gi, (match, name: string) => ENTITIES[name.toLowerCase()] ?? match);
}

export function htmlToText(html: string): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|section|article|header|footer)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\r/g, '\n');

  const text = decodeEntities(cleaned)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text.slice(0, 120000);
}

export async function fetchUrlText(url: string): Promise<string> {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https URLs are supported');
  }
  const host = parsed.hostname.toLowerCase();
  if (host.startsWith('169.254.') || host === '0.0.0.0' || host === '[::]' || host.endsWith('.metadata.google.internal')) {
    throw new Error('This URL host is not allowed');
  }

  const response = await fetch(parsed.toString(), {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; SecondBrainBot/1.0)',
      accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) throw new Error(`Failed to fetch URL (HTTP ${response.status})`);

  const contentType = response.headers.get('content-type') || '';
  if (contentType && !/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
    throw new Error('URL does not point to a readable page');
  }

  const raw = await response.text();
  const isPlain = /text\/plain/i.test(contentType);
  return (isPlain ? raw : htmlToText(raw)).slice(0, 120000);
}