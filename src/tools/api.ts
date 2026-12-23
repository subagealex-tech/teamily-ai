import { Tool, ToolContext, ToolResult } from './types';

export const apiTool: Tool = {
  name: 'api_request',
  description: 'Make an HTTP request to any API',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'API endpoint URL' },
      method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'], default: 'GET' },
      headers: { type: 'object', description: 'Request headers', additionalProperties: { type: 'string' } },
      body: { type: 'object', description: 'Request body' },
      query: { type: 'object', description: 'Query parameters', additionalProperties: { type: 'string' } },
      timeout: { type: 'number', default: 30000 },
    },
    required: ['url'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const url = String(input.url);
    const method = String(input.method ?? 'GET');
    const headers = (input.headers as Record<string, string>) || {};
    const body = input.body;
    const query = input.query as Record<string, string> | undefined;
    const timeout = Number(input.timeout ?? 30000);
    
    try {
      const urlObj = new URL(url);
      if (query) {
        Object.entries(query).forEach(([key, value]) => {
          urlObj.searchParams.append(key, String(value));
        });
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(urlObj.toString(), {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type');
      let data;
      if (contentType?.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      return {
        success: response.ok,
        data: {
          status: response.status,
          statusText: response.statusText,
          headers: Object.fromEntries(response.headers.entries()),
          body: data,
        },
        error: response.ok ? undefined : `HTTP ${response.status}: ${response.statusText}`,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return { success: false, error: 'Request timeout' };
      }
      return { success: false, error: error instanceof Error ? error.message : 'API request failed' };
    }
  },
};

export const graphqlTool: Tool = {
  name: 'graphql_request',
  description: 'Execute a GraphQL query/mutation',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'GraphQL endpoint URL' },
      query: { type: 'string', description: 'GraphQL query' },
      variables: { type: 'object', description: 'Query variables' },
      headers: { type: 'object', additionalProperties: { type: 'string' } },
    },
    required: ['url', 'query'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const url = String(input.url);
    const query = String(input.query);
    const variables = (input.variables as Record<string, unknown>) || {};
    const headers = (input.headers as Record<string, string>) || {};
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({ query, variables }),
      });

      const data = await response.json();
      
      return {
        success: !data.errors,
        data: data.data,
        error: data.errors?.[0]?.message,
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GraphQL request failed' };
    }
  },
};