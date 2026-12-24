export type ParamType = 'text' | 'url' | 'textarea' | 'number' | 'boolean' | 'select' | 'json' | 'file';

export interface AIToolParam {
  name: string;
  label: string;
  type: ParamType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  defaultValue?: any;
  options?: Array<{ label: string; value: string }>;
}

export interface AIToolDefinition {
  id: string;
  label: string;
  group: 'Discovery' | 'Extraction' | 'Crawl & Map' | 'Autonomous' | 'Browser' | 'Monitoring';
  description: string;
  endpoint: string;
  needsFirecrawlKey?: boolean;
  params: AIToolParam[];
  presets?: Array<{ label: string; input: Record<string, any> }>;
}

export const AI_TOOL_CATALOG: AIToolDefinition[] = [
  {
    id: 'search',
    label: 'Web Search',
    group: 'Discovery',
    description: 'Discover live web pages by query. Firecrawl Cloud returns ranked results with optional markdown hydration; without a key it uses built-in Hacker News + Wikipedia discovery.',
    endpoint: 'POST /v2/search',
    params: [
      { name: 'query', label: 'Search query', type: 'text', required: true, placeholder: 'e.g. Firecrawl API v2 features' },
      { name: 'limit', label: 'Results', type: 'number', defaultValue: 5, help: '1–20' },
      { name: 'hydrate', label: 'Hydrate result content (markdown)', type: 'boolean', defaultValue: false, help: 'Firecrawl Cloud only' },
    ],
    presets: [
      { label: 'AI agent frameworks', input: { query: 'AI agent frameworks 2026', limit: 5 } },
      { label: 'Firecrawl docs', input: { query: 'site:docs.firecrawl.dev scrape', limit: 5 } },
    ],
  },
  {
    id: 'scrape',
    label: 'Scrape Page',
    group: 'Extraction',
    description: 'Convert any public URL into clean LLM-ready markdown, HTML, or links. Uses Firecrawl rendering when configured, otherwise direct HTTP extraction.',
    endpoint: 'POST /v2/scrape',
    params: [
      { name: 'url', label: 'URL', type: 'url', required: true, placeholder: 'https://example.com' },
      {
        name: 'formats',
        label: 'Formats',
        type: 'select',
        defaultValue: 'markdown',
        options: [
          { label: 'Markdown (recommended)', value: 'markdown' },
          { label: 'Markdown + Links', value: 'markdown,links' },
          { label: 'HTML', value: 'html' },
          { label: 'Raw HTML', value: 'rawHtml' },
        ],
      },
      { name: 'onlyMainContent', label: 'Only main content', type: 'boolean', defaultValue: true },
      { name: 'maxAge', label: 'Max cache age (ms)', type: 'number', placeholder: '0 for fresh', help: 'Firecrawl Cloud only' },
    ],
    presets: [
      { label: 'Firecrawl README', input: { url: 'https://raw.githubusercontent.com/firecrawl/firecrawl/main/README.md', formats: 'markdown' } },
      { label: 'Example.com', input: { url: 'https://example.com', formats: 'markdown' } },
    ],
  },
  {
    id: 'map',
    label: 'Map Website',
    group: 'Crawl & Map',
    description: 'Instantly discover URLs on a site, optionally ranked by a search phrase.',
    endpoint: 'POST /v2/map',
    params: [
      { name: 'url', label: 'Website URL', type: 'url', required: true, placeholder: 'https://docs.firecrawl.dev' },
      { name: 'search', label: 'Filter by keyword', type: 'text', placeholder: 'optional' },
      { name: 'limit', label: 'Max URLs', type: 'number', defaultValue: 50 },
    ],
  },
  {
    id: 'crawl',
    label: 'Crawl Site',
    group: 'Crawl & Map',
    description: 'Crawl a website and collect markdown from many pages in one job.',
    endpoint: 'POST /v2/crawl',
    needsFirecrawlKey: true,
    params: [
      { name: 'url', label: 'Start URL', type: 'url', required: true, placeholder: 'https://docs.firecrawl.dev' },
      { name: 'limit', label: 'Max pages', type: 'number', defaultValue: 10 },
      { name: 'maxDepth', label: 'Max depth', type: 'number', defaultValue: 2 },
    ],
  },
  {
    id: 'agent',
    label: 'Firecrawl Agent',
    group: 'Autonomous',
    description: 'Describe what you need; Firecrawl autonomously searches, navigates and returns a grounded answer with sources (optional JSON schema).',
    endpoint: 'POST /v2/agent',
    needsFirecrawlKey: true,
    params: [
      { name: 'prompt', label: 'Research goal', type: 'textarea', required: true, placeholder: 'Find the pricing plans for Notion' },
      { name: 'schema', label: 'JSON schema (optional)', type: 'json', placeholder: '{"type":"object","properties":{...}}' },
    ],
  },
  {
    id: 'extract',
    label: 'Structured Extract',
    group: 'Autonomous',
    description: 'Extract structured JSON fields from one or more URLs using a prompt or schema.',
    endpoint: 'POST /v2/extract',
    needsFirecrawlKey: true,
    params: [
      { name: 'urls', label: 'URLs (comma-separated)', type: 'textarea', required: true, placeholder: 'https://site.com/a, https://site.com/b' },
      { name: 'prompt', label: 'Extraction prompt', type: 'textarea', placeholder: 'Extract title, price, and release date' },
      { name: 'schema', label: 'JSON schema (optional)', type: 'json', placeholder: '{"type":"object","properties":{...}}' },
    ],
  },
  {
    id: 'interact',
    label: 'Browser Interact',
    group: 'Browser',
    description: 'Click, type, and navigate a live browser session after a scrape to unlock JS-only or gated content.',
    endpoint: 'POST /v2/scrape/{id}/interact',
    needsFirecrawlKey: true,
    params: [
      { name: 'scrapeId', label: 'Scrape ID (optional)', type: 'text', placeholder: 'Continue an existing scrape session' },
      { name: 'url', label: 'Start URL (new session)', type: 'url', placeholder: 'https://example.com' },
      { name: 'prompt', label: 'Action prompt', type: 'textarea', placeholder: 'Search for "mechanical keyboard" and click the first result' },
    ],
  },
  {
    id: 'parse',
    label: 'Parse Document',
    group: 'Extraction',
    description: 'Upload a local PDF, DOCX, XLSX, RTF, ODT or HTML file and convert it to clean markdown.',
    endpoint: 'POST /v2/parse (multipart)',
    needsFirecrawlKey: true,
    params: [
      { name: 'file', label: 'Document file', type: 'file', required: true, help: 'PDF, DOCX, XLSX, HTML up to 50 MB' },
    ],
  },
  {
    id: 'papers',
    label: 'Research Papers',
    group: 'Discovery',
    description: 'Search the purpose-built scientific paper index (PubMed, bioRxiv, medRxiv, arXiv) for metadata and full-text passages.',
    endpoint: 'GET /v2/search/research/papers',
    needsFirecrawlKey: true,
    params: [
      { name: 'query', label: 'Paper query', type: 'text', required: true, placeholder: 'retrieval augmented generation' },
      { name: 'limit', label: 'Results', type: 'number', defaultValue: 5 },
    ],
  },
  {
    id: 'developer',
    label: 'Developer Index',
    group: 'Discovery',
    description: 'Search GitHub issues, merged PRs, READMEs, and documentation sites for coding answers.',
    endpoint: 'GET /v2/search/developer',
    needsFirecrawlKey: true,
    params: [
      { name: 'query', label: 'Developer question', type: 'text', required: true, placeholder: 'How to use Firecrawl map API' },
      { name: 'limit', label: 'Results', type: 'number', defaultValue: 5 },
    ],
  },
  {
    id: 'monitor_list',
    label: 'List Monitors',
    group: 'Monitoring',
    description: 'List recurring page monitors configured on your Firecrawl account.',
    endpoint: 'GET /v2/monitor',
    needsFirecrawlKey: true,
    params: [],
  },
  {
    id: 'monitor_create',
    label: 'Create Monitor',
    group: 'Monitoring',
    description: 'Watch a URL on a recurring schedule and get notified when meaningful changes occur.',
    endpoint: 'POST /v2/monitor',
    needsFirecrawlKey: true,
    params: [
      { name: 'url', label: 'URL to watch', type: 'url', required: true, placeholder: 'https://example.com/pricing' },
      { name: 'goal', label: 'Change goal', type: 'text', placeholder: 'Alert when pricing changes' },
      { name: 'cron', label: 'Schedule (cron)', type: 'text', placeholder: '0 */6 * * *' },
    ],
  },
];

export const FUTURES_ROADMAP = [
  { title: 'Live Firecrawl v2 integration', status: 'LIVE', area: 'Web Data', detail: 'Search, scrape, map, crawl, agent, extract, interact, parse, research & developer indexes, monitors.' },
  { title: 'Built-in keyless web fallback', status: 'LIVE', area: 'Resilience', detail: 'Real search and scraping work even before a Firecrawl key is added, with SSRF-safe direct HTTP.' },
  { title: 'Agent + Jarvis tool calling', status: 'LIVE', area: 'Orchestration', detail: 'Firecrawl tools and build skills assigned to agents, callable by Jarvis, with grounded AI analysis.' },
  { title: 'Persistent run history & artifacts', status: 'LIVE', area: 'Persistence', detail: 'Every run is stored in tool_runs; results can be saved to Artifact Studio or Second Brain.' },
  { title: 'One-click Firecrawl skill install', status: 'LIVE', area: 'Skills', detail: 'Import the 5 build skills from github.com/firecrawl/firecrawl onto any agent.' },
  { title: 'Autonomous multi-step research pipelines', status: 'NEXT', area: 'Workflows', detail: 'Chain search → scrape → agent → artifact into repeatable scheduled workflows.' },
  { title: 'Change monitoring with webhook alerts', status: 'NEXT', area: 'Proactive', detail: 'Route Firecrawl monitor diffs into chats, emails, and Jarvis proactive briefings.' },
  { title: 'Knowledge base ingestion', status: 'NEXT', area: 'Memory', detail: 'Embed scraped markdown into pgvector and cite sources in agent answers.' },
];

export const EXPERIMENTAL_FLAGS = [
  { id: 'auto_hydrate', label: 'Auto-hydrate search results', detail: 'Fetch readable markdown for search results when using Firecrawl Cloud.' },
  { id: 'save_to_memory', label: 'Auto-remember key findings', detail: 'After an AI analysis, store a short summary in Second Brain.' },
  { id: 'agent_web_context', label: 'Ground agent tasks with tool output', detail: 'Include the latest tool result in the agent prompt automatically.' },
];
