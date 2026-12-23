import { Tool, ToolContext, ToolResult } from './types';

const NOTION_API = 'https://api.notion.com/v1';
const NOTION_TOKEN = process.env.NOTION_TOKEN;

async function notionRequest(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(`${NOTION_API}${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${NOTION_TOKEN}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  
  if (!response.ok) {
    throw new Error(`Notion API error: ${response.status}`);
  }
  
  return response.json();
}

export const notionTool: Tool = {
  name: 'notion_create_page',
  description: 'Create a page in Notion',
  parameters: {
    type: 'object',
    properties: {
      parentId: { type: 'string', description: 'Parent page or database ID' },
      title: { type: 'string', description: 'Page title' },
      properties: { type: 'object', description: 'Page properties' },
      children: { type: 'array', description: 'Block children' },
    },
    required: ['parentId', 'title'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const parentId = String(input.parentId);
      const title = String(input.title);
      const properties = (input.properties as Record<string, unknown>) || {};
      const children = Array.isArray(input.children) ? input.children : [];
      const data = await notionRequest('/pages', {
        method: 'POST',
        body: JSON.stringify({
          parent: { page_id: parentId },
          properties: { title: { title: [{ text: { content: title } }] }, ...properties },
          children,
        }),
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Notion create failed' };
    }
  },
};

export const notionGetPageTool: Tool = {
  name: 'notion_get_page',
  description: 'Get a Notion page',
  parameters: {
    type: 'object',
    properties: {
      pageId: { type: 'string', description: 'Page ID' },
    },
    required: ['pageId'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { pageId } = input;
      const data = await notionRequest(`/pages/${pageId}`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Notion get failed' };
    }
  },
};

export const notionQueryDatabaseTool: Tool = {
  name: 'notion_query_database',
  description: 'Query a Notion database',
  parameters: {
    type: 'object',
    properties: {
      databaseId: { type: 'string', description: 'Database ID' },
      filter: { type: 'object' },
      sorts: { type: 'array' },
      pageSize: { type: 'number', default: 100 },
    },
    required: ['databaseId'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { databaseId, filter, sorts, pageSize = 100 } = input;
      const data = await notionRequest(`/databases/${databaseId}/query`, {
        method: 'POST',
        body: JSON.stringify({ filter, sorts, page_size: pageSize }),
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Notion query failed' };
    }
  },
};