import { Tool, ToolContext, ToolResult } from './types';

const SLACK_API = 'https://slack.com/api';
const SLACK_TOKEN = process.env.MCP_SLACK_TOKEN || process.env.SLACK_BOT_TOKEN;

async function slackRequest(method: string, data: Record<string, unknown>) {
  const response = await fetch(`${SLACK_API}/${method}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SLACK_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });
  
  const result = await response.json();
  if (!result.ok) {
    throw new Error(`Slack API error: ${result.error}`);
  }
  return result;
}

export const slackTool: Tool = {
  name: 'slack_send_message',
  description: 'Send a message to a Slack channel or user',
  parameters: {
    type: 'object',
    properties: {
      channel: { type: 'string', description: 'Channel ID or user ID' },
      text: { type: 'string', description: 'Message text' },
      blocks: { type: 'array', description: 'Block kit blocks' },
      threadTs: { type: 'string', description: 'Thread timestamp for replies' },
    },
    required: ['channel', 'text'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { channel, text, blocks, threadTs } = input;
      const result = await slackRequest('chat.postMessage', { channel, text, blocks, thread_ts: threadTs });
      return { success: true, data: { ts: result.ts, channel: result.channel } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Slack message failed' };
    }
  },
};

export const slackListChannelsTool: Tool = {
  name: 'slack_list_channels',
  description: 'List Slack channels',
  parameters: {
    type: 'object',
    properties: {
      types: { type: 'string', default: 'public_channel,private_channel' },
      limit: { type: 'number', default: 100 },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { types = 'public_channel,private_channel', limit = 100 } = input;
      const result = await slackRequest('conversations.list', { types, limit });
      return { success: true, data: { channels: result.channels } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Slack list failed' };
    }
  },
};

export const slackGetMessagesTool: Tool = {
  name: 'slack_get_messages',
  description: 'Get messages from a channel',
  parameters: {
    type: 'object',
    properties: {
      channel: { type: 'string', description: 'Channel ID' },
      limit: { type: 'number', default: 50 },
      oldest: { type: 'string', description: 'Start timestamp' },
      latest: { type: 'string', description: 'End timestamp' },
    },
    required: ['channel'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    try {
      const { channel, limit = 50, oldest, latest } = input;
      const result = await slackRequest('conversations.history', { channel, limit, oldest, latest });
      return { success: true, data: { messages: result.messages } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Slack get messages failed' };
    }
  },
};