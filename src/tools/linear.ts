import { Tool, ToolContext, ToolResult } from './types';

const LINEAR_API = 'https://api.linear.app/graphql';
const LINEAR_TOKEN = process.env.LINEAR_API_KEY;

async function linearRequest(query: string, variables: Record<string, unknown> = {}) {
  const response = await fetch(LINEAR_API, {
    method: 'POST',
    headers: {
      'Authorization': LINEAR_TOKEN || '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });
  
  const result = await response.json();
  if (result.errors) {
    throw new Error(`Linear API error: ${result.errors[0].message}`);
  }
  return result.data;
}

export const linearTool: Tool = {
  name: 'linear_create_issue',
  description: 'Create a Linear issue',
  parameters: {
    type: 'object',
    properties: {
      teamId: { type: 'string', description: 'Team ID' },
      title: { type: 'string', description: 'Issue title' },
      description: { type: 'string', description: 'Issue description' },
      priority: { type: 'number', description: 'Priority (0-4)', default: 3 },
      assigneeId: { type: 'string' },
      labelIds: { type: 'array', items: { type: 'string' } },
    },
    required: ['teamId', 'title'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { teamId, title, description, priority = 3, assigneeId, labelIds = [] } = input;
      const mutation = `
        mutation IssueCreate($input: IssueCreateInput!) {
          issueCreate(input: $input) {
            issue { id identifier title url }
          }
        }
      `;
      const data = await linearRequest(mutation, {
        input: { teamId, title, description, priority, assigneeId, labelIds },
      });
      return { success: true, data: data.issueCreate.issue };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Linear create failed' };
    }
  },
};

export const linearListIssuesTool: Tool = {
  name: 'linear_list_issues',
  description: 'List Linear issues',
  parameters: {
    type: 'object',
    properties: {
      teamId: { type: 'string' },
      assigneeId: { type: 'string' },
      state: { type: 'string' },
      first: { type: 'number', default: 50 },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { teamId, assigneeId, state, first = 50 } = input;
      const query = `
        query Issues($filter: IssueFilter, $first: Int) {
          issues(filter: $filter, first: $first) {
            nodes { id identifier title description state { name } assignee { name } priority labels { nodes { name } } }
          }
        }
      `;
      const filter: Record<string, unknown> = {};
      if (teamId) filter.team = { id: { eq: teamId } };
      if (assigneeId) filter.assignee = { id: { eq: assigneeId } };
      if (state) filter.state = { name: { eq: state } };
      
      const data = await linearRequest(query, { filter, first });
      return { success: true, data: data.issues.nodes };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Linear list failed' };
    }
  },
};

export const linearUpdateIssueTool: Tool = {
  name: 'linear_update_issue',
  description: 'Update a Linear issue',
  parameters: {
    type: 'object',
    properties: {
      issueId: { type: 'string', description: 'Issue ID' },
      title: { type: 'string' },
      description: { type: 'string' },
      stateId: { type: 'string' },
      priority: { type: 'number' },
      assigneeId: { type: 'string' },
    },
    required: ['issueId'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { issueId, ...updates } = input;
      const mutation = `
        mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
          issueUpdate(id: $id, input: $input) {
            issue { id identifier title }
          }
        }
      `;
      const data = await linearRequest(mutation, { id: issueId, input: updates });
      return { success: true, data: data.issueUpdate.issue };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Linear update failed' };
    }
  },
};