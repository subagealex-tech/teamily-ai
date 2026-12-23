import { Tool, ToolContext, ToolResult } from './types';

const GITHUB_API = 'https://api.github.com';
const GITHUB_TOKEN = process.env.MCP_GITHUB_TOKEN || process.env.GITHUB_TOKEN;

async function githubRequest(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(`${GITHUB_API}${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  
  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
  }
  
  return response.json();
}

export const githubTool: Tool = {
  name: 'github_get_repo',
  description: 'Get repository information',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
    },
    required: ['owner', 'repo'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { owner, repo } = input;
      const data = await githubRequest(`/repos/${owner}/${repo}`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};

export const githubListIssuesTool: Tool = {
  name: 'github_list_issues',
  description: 'List repository issues',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
      state: { type: 'string', enum: ['open', 'closed', 'all'], default: 'open' },
      labels: { type: 'string', description: 'Comma-separated labels' },
      perPage: { type: 'number', default: 30 },
    },
    required: ['owner', 'repo'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const owner = String(input.owner);
      const repo = String(input.repo);
      const state = String(input.state ?? 'open');
      const labels = typeof input.labels === 'string' ? input.labels : undefined;
      const perPage = Number(input.perPage ?? 30);
      const params = new URLSearchParams({ state, per_page: String(perPage) });
      if (labels) params.append('labels', labels);
      
      const data = await githubRequest(`/repos/${owner}/${repo}/issues?${params}`);
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};

export const githubCreateIssueTool: Tool = {
  name: 'github_create_issue',
  description: 'Create a new issue',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
      title: { type: 'string', description: 'Issue title' },
      body: { type: 'string', description: 'Issue body' },
      labels: { type: 'array', items: { type: 'string' } },
      assignees: { type: 'array', items: { type: 'string' } },
    },
    required: ['owner', 'repo', 'title'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { owner, repo, title, body, labels = [], assignees = [] } = input;
      const data = await githubRequest(`/repos/${owner}/${repo}/issues`, {
        method: 'POST',
        body: JSON.stringify({ title, body, labels, assignees }),
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};

export const githubCreatePRTool: Tool = {
  name: 'github_create_pr',
  description: 'Create a pull request',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
      title: { type: 'string', description: 'PR title' },
      head: { type: 'string', description: 'Head branch' },
      base: { type: 'string', description: 'Base branch', default: 'main' },
      body: { type: 'string', description: 'PR description' },
      draft: { type: 'boolean', default: false },
    },
    required: ['owner', 'repo', 'title', 'head'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { owner, repo, title, head, base = 'main', body, draft = false } = input;
      const data = await githubRequest(`/repos/${owner}/${repo}/pulls`, {
        method: 'POST',
        body: JSON.stringify({ title, head, base, body, draft }),
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};

export const githubGetFileTool: Tool = {
  name: 'github_get_file',
  description: 'Get file contents from repository',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
      path: { type: 'string', description: 'File path' },
      ref: { type: 'string', description: 'Branch/tag/commit', default: 'main' },
    },
    required: ['owner', 'repo', 'path'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { owner, repo, path, ref = 'main' } = input;
      const data = await githubRequest(`/repos/${owner}/${repo}/contents/${path}?ref=${ref}`);
      if (data.content) {
        data.content = Buffer.from(data.content, 'base64').toString('utf-8');
      }
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};

export const githubCreateFileTool: Tool = {
  name: 'github_create_file',
  description: 'Create or update a file in repository',
  parameters: {
    type: 'object',
    properties: {
      owner: { type: 'string', description: 'Repository owner' },
      repo: { type: 'string', description: 'Repository name' },
      path: { type: 'string', description: 'File path' },
      content: { type: 'string', description: 'File content' },
      message: { type: 'string', description: 'Commit message' },
      branch: { type: 'string', description: 'Branch name', default: 'main' },
      sha: { type: 'string', description: 'File SHA for updates' },
    },
    required: ['owner', 'repo', 'path', 'content', 'message'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { owner, repo, path, content, message, branch = 'main', sha } = input;
      const body: Record<string, unknown> = {
        message,
        content: Buffer.from(content as string).toString('base64'),
        branch,
      };
      if (sha) body.sha = sha;
      
      const data = await githubRequest(`/repos/${owner}/${repo}/contents/${path}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'GitHub request failed' };
    }
  },
};