import { Tool, ToolContext, ToolResult } from './types';

const FIGMA_API = 'https://api.figma.com/v1';
const FIGMA_TOKEN = process.env.FIGMA_API_TOKEN;

async function figmaRequest(endpoint: string) {
  const response = await fetch(`${FIGMA_API}${endpoint}`, {
    headers: {
      'X-Figma-Token': FIGMA_TOKEN || '',
    },
  });
  
  if (!response.ok) {
    throw new Error(`Figma API error: ${response.status}`);
  }
  
  return response.json();
}

export const figmaTool: Tool = {
  name: 'figma_get_file',
  description: 'Get a Figma file',
  parameters: {
    type: 'object',
    properties: {
      fileKey: { type: 'string', description: 'Figma file key' },
      version: { type: 'string', description: 'Version ID' },
      geometry: { type: 'string', enum: ['paths'], description: 'Include geometry' },
    },
    required: ['fileKey'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const fileKey = String(input.fileKey);
      const version = typeof input.version === 'string' ? input.version : undefined;
      const geometry = typeof input.geometry === 'string' ? input.geometry : undefined;
      let endpoint = `/files/${fileKey}`;
      const params = new URLSearchParams();
      if (version) params.append('version', version);
      if (geometry) params.append('geometry', geometry);
      if (params.toString()) endpoint += `?${params}`;
      
      const data = await figmaRequest(endpoint);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Figma get file failed' };
    }
  },
};

export const figmaGetComponentsTool: Tool = {
  name: 'figma_get_components',
  description: 'Get components from a Figma file',
  parameters: {
    type: 'object',
    properties: {
      fileKey: { type: 'string', description: 'Figma file key' },
    },
    required: ['fileKey'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { fileKey } = input;
      const data = await figmaRequest(`/files/${fileKey}/components`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Figma get components failed' };
    }
  },
};

export const figmaGetStylesTool: Tool = {
  name: 'figma_get_styles',
  description: 'Get styles from a Figma file',
  parameters: {
    type: 'object',
    properties: {
      fileKey: { type: 'string', description: 'Figma file key' },
    },
    required: ['fileKey'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { fileKey } = input;
      const data = await figmaRequest(`/files/${fileKey}/styles`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Figma get styles failed' };
    }
  },
};

export const figmaGetCommentsTool: Tool = {
  name: 'figma_get_comments',
  description: 'Get comments on a Figma file',
  parameters: {
    type: 'object',
    properties: {
      fileKey: { type: 'string', description: 'Figma file key' },
    },
    required: ['fileKey'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { fileKey } = input;
      const data = await figmaRequest(`/files/${fileKey}/comments`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Figma get comments failed' };
    }
  },
};

export const figmaPostCommentTool: Tool = {
  name: 'figma_post_comment',
  description: 'Post a comment on a Figma file',
  parameters: {
    type: 'object',
    properties: {
      fileKey: { type: 'string', description: 'Figma file key' },
      message: { type: 'string', description: 'Comment message' },
      clientMeta: { type: 'object', description: 'Position metadata' },
    },
    required: ['fileKey', 'message'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { fileKey, message, clientMeta } = input;
      const response = await fetch(`${FIGMA_API}/files/${fileKey}/comments`, {
        method: 'POST',
        headers: {
          'X-Figma-Token': FIGMA_TOKEN || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message, client_meta: clientMeta }),
      });
      
      const data = await response.json();
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Figma post comment failed' };
    }
  },
};