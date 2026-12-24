import { Tool, ToolContext, ToolResult } from './types';
import { runAITool, summarizeToolOutput } from '@/lib/firecrawl';

async function invoke(tool: string, input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
  const result = await runAITool(tool, input, context.userId);
  if (!result.success) {
    return { success: false, error: result.error, metadata: { provider: result.provider, hint: result.hint } };
  }
  return {
    success: true,
    data: result.data,
    metadata: { provider: result.provider, durationMs: result.durationMs, tool },
  };
}

export const firecrawlSearchTool: Tool = {
  name: 'firecrawl_search',
  description: 'Search the live web with Firecrawl (falls back to built-in keyless discovery). Use when you need current information or source URLs.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query' },
      limit: { type: 'number', description: 'Number of results (1-20)', default: 5 },
      hydrate: { type: 'boolean', description: 'Also scrape markdown content of results (Firecrawl Cloud)' },
    },
    required: ['query'],
  },
  execute: (input, context) => invoke('search', input, context),
};

export const firecrawlScrapeTool: Tool = {
  name: 'firecrawl_scrape',
  description: 'Scrape a URL into clean markdown (or HTML/links) with Firecrawl, or direct HTTP fallback when no key is configured.',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'Absolute http(s) URL to scrape' },
      formats: { type: 'array', items: { type: 'string' }, description: 'Output formats: markdown, html, links, rawHtml' },
      onlyMainContent: { type: 'boolean', description: 'Strip navigation and chrome', default: true },
      maxAge: { type: 'number', description: 'Max age of cached content in ms; 0 forces fresh fetch' },
    },
    required: ['url'],
  },
  execute: (input, context) => invoke('scrape', input, context),
};

export const firecrawlMapTool: Tool = {
  name: 'firecrawl_map',
  description: 'Discover URLs on a website with Firecrawl /map (or built-in same-origin link discovery).',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'Website root URL' },
      search: { type: 'string', description: 'Optional relevance filter' },
      limit: { type: 'number', description: 'Max URLs', default: 50 },
    },
    required: ['url'],
  },
  execute: (input, context) => invoke('map', input, context),
};

export const firecrawlCrawlTool: Tool = {
  name: 'firecrawl_crawl',
  description: 'Crawl a website and collect markdown from multiple pages (requires Firecrawl API key).',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'Website root URL' },
      limit: { type: 'number', description: 'Max pages', default: 10 },
      maxDepth: { type: 'number', description: 'Max link depth' },
    },
    required: ['url'],
  },
  execute: (input, context) => invoke('crawl', input, context),
};

export const firecrawlAgentTool: Tool = {
  name: 'firecrawl_agent',
  description: 'Autonomous Firecrawl research agent: describe what you need and it searches, navigates and retrieves structured answers (requires Firecrawl API key).',
  parameters: {
    type: 'object',
    properties: {
      prompt: { type: 'string', description: 'What data to find on the web' },
      schema: { type: 'string', description: 'Optional JSON schema for structured output' },
    },
    required: ['prompt'],
  },
  execute: (input, context) => invoke('agent', input, context),
};

export const FIRECRAWL_TOOLS: Tool[] = [
  firecrawlSearchTool,
  firecrawlScrapeTool,
  firecrawlMapTool,
  firecrawlCrawlTool,
  firecrawlAgentTool,
];

/** Convenience helper for Jarvis / AI route to get a compact text outcome. */
export async function runFirecrawlForContext(tool: string, input: Record<string, unknown>, userId?: string): Promise<string> {
  const result = await runAITool(tool, input, userId);
  return result.success ? summarizeToolOutput(result) : `Error: ${result.error}`;
}
