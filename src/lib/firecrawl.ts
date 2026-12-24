import dns from 'dns/promises';
import net from 'net';
import { prisma } from './prisma';

export type AIToolId =
  | 'search'
  | 'scrape'
  | 'crawl'
  | 'map'
  | 'agent'
  | 'interact'
  | 'parse'
  | 'extract'
  | 'papers'
  | 'developer'
  | 'monitor_list'
  | 'monitor_create'
  | 'smoke_test';

export interface AIToolRunResult {
  success: boolean;
  tool: string;
  provider: 'firecrawl-cloud' | 'firecrawl-self-hosted' | 'built-in';
  data: any;
  error?: string;
  hint?: string;
  durationMs: number;
}

export interface FirecrawlStatus {
  connected: boolean;
  mode: 'firecrawl-cloud' | 'firecrawl-self-hosted' | 'built-in';
  keySource: 'user' | 'env' | null;
  apiUrl: string;
  signupUrl: string | null;
}

const DEFAULT_API_URL = 'https://api.firecrawl.dev/v2';
const SIGNUP_URL = 'https://www.firecrawl.dev/signin?view=signup&source=agent-suggested';
const TIMEOUT_MS = 60_000;

export function isUsableKey(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim();
  if (!v || v === '••••••••') return false;
  if (/^your[-_]/i.test(v) || v.includes('example') || v === 'not-required') return false;
  return true;
}

export async function resolveFirecrawlKey(userId?: string): Promise<{ key: string | null; source: 'user' | 'env' | null }> {
  if (userId) {
    try {
      const record = await prisma.apiKey.findUnique({
        where: { userId_provider: { userId, provider: 'firecrawl' } },
      });
      if (record?.isActive && isUsableKey(record.keyValue)) {
        return { key: record.keyValue.trim(), source: 'user' };
      }
    } catch (err) {
      console.warn('Could not load user Firecrawl key:', err instanceof Error ? err.message : err);
    }
  }
  const envKey = process.env.FIRECRAWL_API_KEY;
  if (isUsableKey(envKey)) return { key: envKey!.trim(), source: 'env' };
  return { key: null, source: null };
}

export async function getFirecrawlStatus(userId?: string): Promise<FirecrawlStatus> {
  const { key, source } = await resolveFirecrawlKey(userId);
  const apiUrl = (process.env.FIRECRAWL_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');
  const mode: FirecrawlStatus['mode'] = !key
    ? 'built-in'
    : apiUrl === DEFAULT_API_URL
      ? 'firecrawl-cloud'
      : 'firecrawl-self-hosted';
  return { connected: !!key, mode, keySource: source, apiUrl, signupUrl: key ? null : SIGNUP_URL };
}

async function firecrawlFetch(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; formData?: FormData; userId?: string; timeoutMs?: number } = {}
): Promise<any> {
  const { key, source } = await resolveFirecrawlKey(options.userId);
  const baseUrl = (process.env.FIRECRAWL_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: options.method || (options.body !== undefined || options.formData ? 'POST' : 'GET'),
      headers,
      body: options.formData || (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any;
    try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 2000) }; }
    if (!res.ok) {
      const message = json?.error || json?.message || `Firecrawl HTTP ${res.status}`;
      const err: any = new Error(typeof message === 'string' ? message : JSON.stringify(message));
      err.status = res.status;
      err.signupUrl = json?.signup_url || (res.status === 401 || res.status === 403 ? SIGNUP_URL : null);
      err.keySource = source;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function requiresKey(tool: string): never {
  const err: any = new Error(
    `Firecrawl Cloud is required for "${tool}". Add a free API key in AI Tools → Connection (or set FIRECRAWL_API_KEY). Get one at ${SIGNUP_URL}`
  );
  err.signupUrl = SIGNUP_URL;
  throw err;
}

// ---------------------------------------------------------------------------
// Built-in web primitives (used when no Firecrawl API key is configured)
// ---------------------------------------------------------------------------

const PRIVATE_IPV4 = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^198\.(18|19)\./,
];

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) return PRIVATE_IPV4.some(r => r.test(ip));
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) return isPrivateIp(lower.slice(7));
  return false;
}

async function assertSafeUrl(raw: string): Promise<URL> {
  let parsed: URL;
  try { parsed = new URL(raw.trim()); } catch { throw new Error('Invalid URL. Include https://'); }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === 'metadata.google.internal') {
    throw new Error('Local/private hosts are blocked');
  }
  if (net.isIP(host) && isPrivateIp(host)) throw new Error('Private IP addresses are blocked');
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.some(r => isPrivateIp(r.address))) throw new Error('Host resolves to a private IP address');
  } catch (err) {
    if (err instanceof Error && err.message.includes('private IP')) throw err;
  }
  return parsed;
}

async function fetchSafeHtml(rawUrl: string): Promise<{ url: string; html: string }> {
  let current = rawUrl;
  for (let hop = 0; hop < 4; hop++) {
    await assertSafeUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; TeamilyAI/1.0; +https://teamily.ai)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get('location');
        if (!location) throw new Error('Redirect without Location header');
        current = new URL(location, current).toString();
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${current}`);
      const contentType = res.headers.get('content-type') || '';
      const html = await res.text();
      if (!/html|xml|text|json/i.test(contentType) && !html.includes('<')) {
        throw new Error(`Unsupported content type: ${contentType}`);
      }
      return { url: current, html };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function htmlToMarkdown(html: string): { title: string; markdown: string; links: string[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  const title = stripTags(titleMatch?.[1] || h1Match?.[1] || '') || '(untitled)';

  const links: string[] = [];
  const linkRe = /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) !== null) {
    const href = decodeEntities(m[1]).trim();
    if (href && !href.startsWith('#') && !href.startsWith('javascript:')) links.push(href);
  }

  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  body = body
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, c) => `\n# ${stripTags(c)}\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, c) => `\n## ${stripTags(c)}\n`)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, c) => `\n### ${stripTags(c)}\n`)
    .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, (_, c) => `\n#### ${stripTags(c)}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, c) => `\n- ${stripTags(c)}`)
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, c) => `\n${stripTags(c)}\n`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
      const text = stripTags(label);
      return text ? `[${text}](${decodeEntities(href)})` : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, markdown: body.slice(0, 60_000), links: Array.from(new Set(links)).slice(0, 200) };
}

async function scrapeBuiltIn(url: string, includeLinks = true): Promise<any> {
  const { url: finalUrl, html } = await fetchSafeHtml(url);
  const { title, markdown, links } = htmlToMarkdown(html);
  return {
    url: finalUrl,
    title,
    markdown,
    wordCount: markdown.split(/\s+/).filter(Boolean).length,
    ...(includeLinks ? { links } : {}),
    fetchedAt: new Date().toISOString(),
    source: 'direct-http',
    note: 'Fetched directly without a Firecrawl API key. Add a Firecrawl key for JS-rendered pages, structured JSON, screenshots, crawls and agent mode.',
  };
}

async function searchBuiltIn(query: string, limit = 5): Promise<any> {
  const q = encodeURIComponent(query);
  const [hn, wiki] = await Promise.allSettled([
    fetch(`https://hn.algolia.com/api/v1/search?query=${q}&hitsPerPage=${limit}`, { signal: AbortSignal.timeout(12_000) })
      .then(r => r.json()),
    fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q}&format=json&srlimit=${limit}`, { signal: AbortSignal.timeout(12_000) })
      .then(r => r.json()),
  ]);

  const results: Array<{ title: string; url: string; snippet: string; source: string }> = [];
  if (hn.status === 'fulfilled' && Array.isArray(hn.value?.hits)) {
    for (const hit of hn.value.hits) {
      if (!hit.title) continue;
      results.push({
        title: hit.title,
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        snippet: decodeEntities(String(hit.story_text || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 260),
        source: 'hacker-news',
      });
    }
  }
  if (wiki.status === 'fulfilled' && Array.isArray(wiki.value?.query?.search)) {
    for (const hit of wiki.value.query.search) {
      results.push({
        title: hit.title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
        snippet: decodeEntities(String(hit.snippet || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 260),
        source: 'wikipedia',
      });
    }
  }
  return {
    query,
    results: results.slice(0, limit),
    fetchedAt: new Date().toISOString(),
    source: 'built-in-discovery',
    note: 'Built-in keyless discovery (Hacker News + Wikipedia). Add a Firecrawl API key for full web search with content hydration.',
  };
}

async function mapBuiltIn(url: string, search?: string, limit = 50): Promise<any> {
  const { url: finalUrl, html } = await fetchSafeHtml(url);
  const base = new URL(finalUrl);
  const { links } = htmlToMarkdown(html);
  const sameOrigin = Array.from(new Set(
    links.map(l => {
      try { return new URL(l, finalUrl).toString(); } catch { return null; }
    }).filter((l): l is string => !!l && new URL(l).origin === base.origin)
  ));
  const filtered = search
    ? sameOrigin.filter(l => l.toLowerCase().includes(search.toLowerCase()))
    : sameOrigin;
  return { url: finalUrl, links: filtered.slice(0, limit), total: filtered.length, source: 'direct-http' };
}

// ---------------------------------------------------------------------------
// Unified tool dispatcher
// ---------------------------------------------------------------------------

export async function runAITool(tool: AIToolId | string, input: Record<string, any> = {}, userId?: string): Promise<AIToolRunResult> {
  const started = Date.now();
  const { key } = await resolveFirecrawlKey(userId);
  const status = await getFirecrawlStatus(userId);
  const provider = status.mode;

  try {
    let data: any;
    switch (tool) {
      case 'search': {
        const query = String(input.query || '').trim();
        if (!query) throw new Error('query is required');
        const limit = Math.min(Math.max(Number(input.limit) || 5, 1), 20);
        if (!key) {
          data = await searchBuiltIn(query, limit);
          break;
        }
        const body: Record<string, any> = { query, limit };
        if (input.hydrate) body.scrapeOptions = { formats: ['markdown'], onlyMainContent: true };
        if (Array.isArray(input.sources) && input.sources.length) body.sources = input.sources;
        if (Array.isArray(input.categories) && input.categories.length) body.categories = input.categories;
        if (input.tbs) body.tbs = input.tbs;
        data = await firecrawlFetch('/search', { body, userId });
        break;
      }

      case 'scrape': {
        const url = String(input.url || '').trim();
        if (!url) throw new Error('url is required');
        if (!key) {
          data = await scrapeBuiltIn(url);
          break;
        }
        const body: Record<string, any> = {
          url,
          formats: Array.isArray(input.formats) && input.formats.length ? input.formats : ['markdown'],
          onlyMainContent: input.onlyMainContent !== false,
        };
        if (input.maxAge !== undefined && input.maxAge !== '') body.maxAge = Number(input.maxAge);
        if (input.waitFor !== undefined && input.waitFor !== '') body.waitFor = Number(input.waitFor);
        if (input.includeHtml) body.formats = Array.from(new Set([...body.formats, 'html']));
        data = await firecrawlFetch('/scrape', { body, userId });
        break;
      }

      case 'map': {
        const url = String(input.url || '').trim();
        if (!url) throw new Error('url is required');
        if (!key) {
          data = await mapBuiltIn(url, input.search ? String(input.search) : undefined, Number(input.limit) || 50);
          break;
        }
        const body: Record<string, any> = { url };
        if (input.search) body.search = String(input.search);
        if (input.limit) body.limit = Number(input.limit);
        data = await firecrawlFetch('/map', { body, userId });
        break;
      }

      case 'crawl': {
        if (!key) requiresKey('crawl');
        const url = String(input.url || '').trim();
        if (!url) throw new Error('url is required');
        const body: Record<string, any> = {
          url,
          limit: Math.min(Number(input.limit) || 10, 100),
          scrapeOptions: { formats: ['markdown'], onlyMainContent: true },
        };
        if (input.maxDepth !== undefined && input.maxDepth !== '') body.maxDepth = Number(input.maxDepth);
        const job = await firecrawlFetch('/crawl', { body, userId });
        const jobId = job?.id;
        if (!jobId) { data = job; break; }
        // Poll briefly so quick crawls return completed data immediately.
        let result: any = job;
        for (let i = 0; i < 12; i++) {
          await new Promise(r => setTimeout(r, 1500));
          try {
            const poll = await firecrawlFetch(`/crawl/${encodeURIComponent(jobId)}`, { method: 'GET', userId });
            result = poll;
            if (['completed', 'failed', 'cancelled'].includes(String(poll?.status || '').toLowerCase())) break;
          } catch { break; }
        }
        data = result;
        break;
      }

      case 'agent': {
        if (!key) requiresKey('agent');
        const prompt = String(input.prompt || '').trim();
        if (!prompt) throw new Error('prompt is required');
        const body: Record<string, any> = { prompt };
        if (input.schema) {
          try { body.schema = typeof input.schema === 'string' ? JSON.parse(input.schema) : input.schema; }
          catch { throw new Error('schema must be valid JSON'); }
        }
        if (input.startingUrls) body.startingUrls = input.startingUrls;
        data = await firecrawlFetch('/agent', { body, userId, timeoutMs: 120_000 });
        break;
      }

      case 'interact': {
        if (!key) requiresKey('interact');
        const prompt = String(input.prompt || '').trim();
        const code = String(input.code || '').trim();
        if (!prompt && !code) throw new Error('prompt or code is required');
        const scrapeId = String(input.scrapeId || '').trim();
        const path = scrapeId ? `/scrape/${encodeURIComponent(scrapeId)}/interact` : '/interact';
        const body = scrapeId ? { prompt, code } : { url: input.url, prompt };
        data = await firecrawlFetch(path, { body, userId, timeoutMs: 90_000 });
        break;
      }

      case 'parse': {
        if (!key) requiresKey('parse');
        const fileBase64 = String(input.fileBase64 || '');
        const filename = String(input.filename || 'document.pdf');
        if (!fileBase64) throw new Error('fileBase64 is required');
        const buffer = Buffer.from(fileBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
        const form = new FormData();
        form.append('file', new Blob([buffer]), filename);
        data = await firecrawlFetch('/parse', { formData: form, userId, timeoutMs: 90_000 });
        break;
      }

      case 'extract': {
        if (!key) requiresKey('extract');
        const urls = Array.isArray(input.urls) ? input.urls : (input.url ? [input.url] : []);
        if (!urls.length) throw new Error('urls is required');
        const body: Record<string, any> = { urls };
        if (input.prompt) body.prompt = String(input.prompt);
        if (input.schema) {
          try { body.schema = typeof input.schema === 'string' ? JSON.parse(input.schema) : input.schema; }
          catch { throw new Error('schema must be valid JSON'); }
        }
        data = await firecrawlFetch('/extract', { body, userId, timeoutMs: 120_000 });
        break;
      }

      case 'papers': {
        if (!key) requiresKey('papers');
        const query = encodeURIComponent(String(input.query || '').trim());
        const limit = Math.min(Number(input.limit) || 5, 20);
        data = await firecrawlFetch(`/search/research/papers?query=${query}&limit=${limit}`, { method: 'GET', userId });
        break;
      }

      case 'developer': {
        if (!key) requiresKey('developer');
        const query = encodeURIComponent(String(input.query || '').trim());
        const limit = Math.min(Number(input.limit) || 5, 20);
        data = await firecrawlFetch(`/search/developer?query=${query}&limit=${limit}`, { method: 'GET', userId });
        break;
      }

      case 'monitor_list': {
        if (!key) requiresKey('monitor_list');
        data = await firecrawlFetch('/monitor', { method: 'GET', userId });
        break;
      }

      case 'monitor_create': {
        if (!key) requiresKey('monitor_create');
        const url = String(input.url || '').trim();
        if (!url) throw new Error('url is required');
        data = await firecrawlFetch('/monitor', { body: { url, goal: input.goal, cron: input.cron }, userId });
        break;
      }

      case 'smoke_test': {
        if (!key) requiresKey('smoke_test');
        data = await firecrawlFetch('/search', { body: { query: 'firecrawl', limit: 1 }, userId });
        break;
      }

      default:
        throw new Error(`Unknown AI tool: ${tool}`);
    }

    return { success: true, tool, provider, data, durationMs: Date.now() - started };
  } catch (err: any) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      tool,
      provider,
      data: null,
      error: message,
      hint: err?.signupUrl ? `Get a free Firecrawl key: ${err.signupUrl}` : undefined,
      durationMs: Date.now() - started,
    };
  }
}

/** Compact text summary used to ground an AI agent in real tool output. */
export function summarizeToolOutput(result: AIToolRunResult): string {
  const data = result.data;
  if (!data) return result.error || '(no data)';
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return text.length > 12_000 ? text.slice(0, 12_000) + '\n...[truncated]' : text;
}
