import { Tool, ToolContext, ToolResult } from './types';
import { runAITool } from '@/lib/firecrawl';

export const webSearchTool: Tool = {
  name: 'web_search',
  description: 'Search the live web for current information via Firecrawl (or built-in keyless discovery)',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query' },
      numResults: { type: 'number', description: 'Number of results to return', default: 5 },
      recencyDays: { type: 'number', description: 'Limit results to last N days' },
    },
    required: ['query'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const { query, numResults = 5 } = input;
    try {
      const result = await runAITool('search', { query, limit: Number(numResults) || 5 }, context.userId);
      return {
        success: result.success,
        data: result.success ? result.data : undefined,
        error: result.error,
        metadata: { provider: result.provider, durationMs: result.durationMs },
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Search failed' };
    }
  },
};

export const webSearchDeepTool: Tool = {
  name: 'web_search_deep',
  description: 'Perform deep web research with multiple queries and synthesis',
  parameters: {
    type: 'object',
    properties: {
      topic: { type: 'string', description: 'Research topic' },
      subQueries: { type: 'array', items: { type: 'string' }, description: 'Sub-questions to research' },
      maxPages: { type: 'number', description: 'Maximum pages to visit per query', default: 3 },
    },
    required: ['topic'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const topic = String(input.topic);
    const subQueries = Array.isArray(input.subQueries) ? (input.subQueries as string[]) : [];
    const maxPages = Number(input.maxPages ?? 3);
    
    const queries = subQueries.length ? subQueries.slice(0, maxPages) : [topic];
    const searches = await Promise.all(
      queries.map(q => runAITool('search', { query: q, limit: 3 }, context.userId))
    );
    return {
      success: searches.some(s => s.success),
      data: {
        topic,
        maxPages,
        findings: queries.map((q, i) => ({
          query: q,
          results: searches[i].success ? (searches[i].data?.results || searches[i].data?.data || []) : [],
          error: searches[i].error,
        })),
        timestamp: new Date().toISOString(),
      },
      metadata: { provider: searches[0]?.provider },
    };
  },
};