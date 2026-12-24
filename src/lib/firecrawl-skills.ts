/**
 * Firecrawl build skills, sourced from https://github.com/firecrawl/firecrawl/tree/main/skills
 * These teach agents how to choose Firecrawl endpoints and wire web data into product code.
 * Merged into SKILL_DETAILS so Jarvis, agents, and the AI Tools page share the same skill library.
 */
export const FIRECRAWL_SKILL_SOURCE = 'https://github.com/firecrawl/firecrawl/tree/main/skills';

export interface FirecrawlSkill {
  name: string;
  title: string;
  description: string;
  path: string;
  sourceUrl: string;
  content: string;
  frontmatter: Record<string, string>;
}

const SKILLS: FirecrawlSkill[] = [
  {
    name: 'firecrawl-build',
    title: 'Firecrawl Build',
    description: 'Integrate Firecrawl into application code whenever a product, agent, or workflow needs web data — search, scrape, interaction, structured extraction.',
    path: 'skills/firecrawl-build/SKILL.md',
    sourceUrl: 'https://github.com/firecrawl/firecrawl/blob/main/skills/firecrawl-build/SKILL.md',
    frontmatter: { category: 'firecrawl', level: 'intermediate', tags: 'firecrawl,web-data,api,build', source: FIRECRAWL_SKILL_SOURCE },
    content: `# Firecrawl Build

Use this skill when the task is "build web-data capabilities into an application with Firecrawl," not "use Firecrawl as a terminal tool right now."

## Use This When
- a project needs live web data, website content, or retrieval from the web inside the product
- a feature needs web search, search results, or discovery before extraction
- a feature needs scraping, extraction, hydration, or structured content from known URLs
- a feature needs browser interaction, clicks, form fills, or navigation after loading a page
- an agent, backend, automation, or workflow should call Firecrawl from application code
- the user mentions Firecrawl or describes app-level web-data needs without naming it

## Route to the Narrowest Endpoint
- \`/scrape\` for one known URL
- \`/search\` when you have a query instead of a URL
- \`/interact\` when \`/scrape\` must continue into clicks, forms, or navigation
- \`/crawl\` and \`/map\` for site-wide extraction and URL discovery
- \`/agent\` for open-ended autonomous multi-page data gathering
- the **research paper index** for published biomedical, clinical, life-science, and arXiv papers
- the **developer index** for issues, pull requests, READMEs, and docs

## Required Intake
1. Decide fresh project vs existing project (Teamily AI is an existing Next.js + Prisma project).
2. Ask what web data the product needs and what Firecrawl should do.
3. Inspect existing repo conventions before choosing SDK, REST, file locations, or env handling.

## Integration Order
1. Get \`FIRECRAWL_API_KEY\` (user key via Settings / AI Tools, or env) or \`FIRECRAWL_API_URL\` for self-hosted.
2. Choose the endpoint that matches the behavior.
3. Call the Firecrawl v2 REST API (or SDK) from server-side code only. Never expose the key in the browser.
4. Run a real smoke test (a single \`/v2/search\` or \`/v2/scrape\`) that proves the integration works.

## Auth
Base URL: \`https://api.firecrawl.dev/v2\` (override with \`FIRECRAWL_API_URL\`).
Header: \`Authorization: Bearer fc-YOUR_API_KEY\`.
Keyless free tier supports search, scrape, interact, parse and research indexes on approved networks, but requires an API key on VPN/proxy networks.

## Boundary With The CLI
Use build skills for application integration; use \`firecrawl/cli\` for one-off live web work during an agent session. Install both with \`npx -y firecrawl-cli@latest init --all --browser\`.

## Docs Are Source of Truth
- Node / TypeScript: https://docs.firecrawl.dev/agent-source-of-truth/node
- cURL / REST: https://docs.firecrawl.dev/agent-source-of-truth/curl
- API reference: https://docs.firecrawl.dev/api-reference/v2-introduction`,
  },
  {
    name: 'firecrawl-build-scrape',
    title: 'Firecrawl Build Scrape',
    description: 'Integrate Firecrawl /scrape into product code for single-page extraction: markdown, HTML, links, metadata, or structured output.',
    path: 'skills/firecrawl-build-scrape/SKILL.md',
    sourceUrl: 'https://github.com/firecrawl/firecrawl/blob/main/skills/firecrawl-build-scrape/SKILL.md',
    frontmatter: { category: 'firecrawl', level: 'intermediate', tags: 'firecrawl,scrape,markdown', source: FIRECRAWL_SKILL_SOURCE },
    content: `# Firecrawl Build Scrape

Use this when the application already has the URL and needs content from one page.

## Use This When
- the feature starts from a known URL
- you need page content for retrieval, summarization, enrichment, or monitoring
- you want the default extraction primitive before considering \`/interact\`

## Default Recommendations
- Return \`markdown\` unless the feature truly needs another format.
- Use \`onlyMainContent: true\` for article-like pages where nav and chrome add noise.
- Add waits or rendering options only when the page needs them.
- Request \`links\`, \`html\`, or \`screenshot\` only when the consumer needs them.

## Freshness and Liveness
- Firecrawl reuses recently indexed content, which makes repeat reads of the same URL fast.
- Set \`maxAge\` (milliseconds) to bound how old a reused copy may be, or \`maxAge: 0\` for a freshness-critical read.
- Read \`metadata.cacheState\` and \`metadata.cachedAt\` to see what you actually got.

## Common Product Patterns
- knowledge ingestion from known URLs
- enrichment from a company, product, or docs page
- pricing, changelog, and documentation extraction
- page-level quality checks or monitoring

## Escalation Rules
- If you do not have the URL yet, start with \`/search\`.
- If content requires clicks, typing, or multi-step navigation, escalate to \`/interact\`.

## API
POST \`https://api.firecrawl.dev/v2/scrape\`
Body: \`{ "url": "...", "formats": ["markdown"], "onlyMainContent": true, "maxAge": 0 }\``,
  },
  {
    name: 'firecrawl-build-search',
    title: 'Firecrawl Build Search',
    description: 'Integrate Firecrawl /search into product code and agent workflows for discovery before extraction, with optional content hydration.',
    path: 'skills/firecrawl-build-search/SKILL.md',
    sourceUrl: 'https://github.com/firecrawl/firecrawl/blob/main/skills/firecrawl-build-search/SKILL.md',
    frontmatter: { category: 'firecrawl', level: 'intermediate', tags: 'firecrawl,search,discovery', source: FIRECRAWL_SKILL_SOURCE },
    content: `# Firecrawl Build Search

Use this when the application starts with a query, not a URL.

## Use This When
- the user asks a question and the product must discover sources first
- the feature needs current web results
- you want to turn a search query into a shortlist of pages for later scraping

## Default Recommendations
- Use \`/search\` first when URL discovery is part of the product behavior.
- Keep search and extraction conceptually separate unless scraping search results is clearly required.
- Prefer selective follow-up extraction over broad hydration when cost or latency matters.

## Common Product Patterns
- answer generation with cited sources
- company, competitor, or topic discovery
- research workflows that produce a shortlist of web pages before deeper extraction
- query-to-URL pipelines for later \`/scrape\` or \`/interact\`

## Escalation Rules
- If you already have the URL, use \`/scrape\`.
- If the result page requires clicks or form interaction, escalate to \`/interact\`.
- For published research papers (PubMed, bioRxiv, medRxiv, arXiv), use \`/search/research/papers\`. Passing \`categories: ["research"]\` to \`/search\` only filters ordinary web results.
- For developer questions from issues, PRs, READMEs, or docs, use \`/search/developer\`.

## API
POST \`https://api.firecrawl.dev/v2/search\`
Body: \`{ "query": "...", "limit": 5, "scrapeOptions": { "formats": ["markdown"] } }\``,
  },
  {
    name: 'firecrawl-build-interact',
    title: 'Firecrawl Build Interact',
    description: 'Integrate Firecrawl /interact for dynamic pages, clicks, form fills, pagination, and multi-step browser workflows after scraping.',
    path: 'skills/firecrawl-build-interact/SKILL.md',
    sourceUrl: 'https://github.com/firecrawl/firecrawl/blob/main/skills/firecrawl-build-interact/SKILL.md',
    frontmatter: { category: 'firecrawl', level: 'advanced', tags: 'firecrawl,interact,browser', source: FIRECRAWL_SKILL_SOURCE },
    content: `# Firecrawl Build Interact

Use this when \`/scrape\` is not enough because the feature needs to act on the page.

## Use This When
- content appears only after clicks, typing, or navigation
- the feature needs forms, pagination, filters, or multi-step flows
- the product must stay in the same browser context after scraping

## Default Recommendations
- Start with \`/scrape\`, then escalate to \`/interact\`.
- Keep \`/interact\` scoped to the smallest browser workflow that unlocks the data.
- Use persistent profiles only when the feature truly needs authenticated state across sessions.

## Implementation Notes
- \`/interact\` is the right tool when the page must be manipulated, not just read.
- Keep prompts or action code specific to the product flow.
- If the use case is fully open-ended browser automation, evaluate whether a browser sandbox is a better product fit.

## API
POST \`https://api.firecrawl.dev/v2/scrape/{scrapeId}/interact\` with \`{ "prompt": "..." }\` or code.
POST \`https://api.firecrawl.dev/v2/interact\` to create a standalone browser session.`,
  },
  {
    name: 'firecrawl-build-onboarding',
    title: 'Firecrawl Build Onboarding',
    description: 'Get FIRECRAWL_API_KEY and SDK setup into a project; choose the REST or SDK path and run a verification smoke test.',
    path: 'skills/firecrawl-build-onboarding/SKILL.md',
    sourceUrl: 'https://github.com/firecrawl/firecrawl/blob/main/skills/firecrawl-build-onboarding/SKILL.md',
    frontmatter: { category: 'firecrawl', level: 'beginner', tags: 'firecrawl,onboarding,api-key', source: FIRECRAWL_SKILL_SOURCE },
    content: `# Firecrawl Build Onboarding

Use this skill for the application-integration path from Firecrawl's onboarding flow.

## Setup Options
1. Paste a Firecrawl API key in **AI Tools → Connection** (stored per user in the app's encrypted-style API key table) or set \`FIRECRAWL_API_KEY=fc-...\` in \`.env\`.
2. Self-hosted: also set \`FIRECRAWL_API_URL=https://your-firecrawl-instance.example.com\`.
3. CLI/browser auth: \`npx -y firecrawl-cli@latest init --all --browser\` installs both CLI tools and build skills.
4. Stripe Projects: \`stripe projects add firecrawl/api --name firecrawl && stripe projects env --pull\`.

## After Setup
1. Decide what web data behavior the product needs.
2. Pick the narrowest endpoint that matches (\`/search\`, \`/scrape\`, \`/interact\`, \`/crawl\`, \`/map\`, \`/agent\`).
3. Read the docs source-of-truth for the project language.
4. Add the REST/SDK call in server-side code only.
5. Run a smoke test that proves a real Firecrawl request succeeds.

Get a key: https://www.firecrawl.dev/signin?view=signup&source=agent-suggested
Docs: https://docs.firecrawl.dev/agent-source-of-truth/node`,
  },
];

export const FIRECRAWL_BUILD_SKILLS: Record<string, { content: string; frontmatter: Record<string, string>; path: string }> =
  Object.fromEntries(SKILLS.map(s => [s.name, { content: s.content, frontmatter: s.frontmatter, path: s.path }]));

export const FIRECRAWL_SKILL_LIST = SKILLS;
