import { Tool, ToolContext, ToolResult, ToolRegistry } from './types';
import { webSearchTool } from './web-search';
import { codeExecutionTool } from './code-execution';
import { githubTool } from './github';
import { fileSystemTool } from './filesystem';
import { emailTool } from './email';
import { calendarTool } from './calendar';
import { slackTool } from './slack';
import { notionTool } from './notion';
import { linearTool } from './linear';
import { figmaTool } from './figma';
import { databaseTool } from './database';
import { apiTool } from './api';
import { FIRECRAWL_TOOLS } from './firecrawl';

class ToolRegistryImpl implements ToolRegistry {
  private tools = new Map<string, Tool>();
  private agentTools = new Map<string, Set<string>>();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  unregister(name: string): void {
    this.tools.delete(name);
    for (const [agentId, toolNames] of this.agentTools.entries()) {
      toolNames.delete(name);
    }
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  getByAgent(agentId: string): Tool[] {
    const toolNames = this.agentTools.get(agentId);
    if (!toolNames) return [];
    return Array.from(toolNames)
      .map(name => this.tools.get(name))
      .filter((t): t is Tool => t !== undefined);
  }

  async execute(name: string, input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, error: `Tool '${name}' not found` };
    }

    try {
      const result = await tool.execute(input, context);
      return result;
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  assignToAgent(agentId: string, toolNames: string[]): void {
    if (!this.agentTools.has(agentId)) {
      this.agentTools.set(agentId, new Set());
    }
    const agentToolSet = this.agentTools.get(agentId)!;
    for (const name of toolNames) {
      if (this.tools.has(name)) {
        agentToolSet.add(name);
      }
    }
  }

  removeFromAgent(agentId: string, toolNames: string[]): void {
    const agentToolSet = this.agentTools.get(agentId);
    if (agentToolSet) {
      for (const name of toolNames) {
        agentToolSet.delete(name);
      }
    }
  }

  getAgentTools(agentId: string): string[] {
    return Array.from(this.agentTools.get(agentId) || []);
  }
}

export const toolRegistry = new ToolRegistryImpl();

// Register built-in tools
toolRegistry.register(webSearchTool);
toolRegistry.register(codeExecutionTool);
toolRegistry.register(githubTool);
toolRegistry.register(fileSystemTool);
toolRegistry.register(emailTool);
toolRegistry.register(calendarTool);
toolRegistry.register(slackTool);
toolRegistry.register(notionTool);
toolRegistry.register(linearTool);
toolRegistry.register(figmaTool);
toolRegistry.register(databaseTool);
toolRegistry.register(apiTool);
for (const tool of FIRECRAWL_TOOLS) toolRegistry.register(tool);

// Default tool assignments for agent types
export const DEFAULT_AGENT_TOOLS: Record<string, string[]> = {
  RESEARCHER: ['firecrawl_search', 'firecrawl_scrape', 'firecrawl_map', 'web_search', 'api_request', 'database_query'],
  DESIGNER: ['figma_get_file', 'firecrawl_scrape', 'api_request'],
  CODER: ['code_execution', 'github_get_repo', 'file_read', 'database_query', 'firecrawl_search'],
  ANALYST: ['database_query', 'code_execution', 'api_request', 'firecrawl_search', 'firecrawl_scrape'],
  WRITER: ['firecrawl_search', 'firecrawl_scrape', 'web_search', 'file_read', 'notion_create_page'],
  PLANNER: ['linear_create_issue', 'calendar_create_event', 'firecrawl_search', 'firecrawl_map'],
  COORDINATOR: ['slack_send_message', 'email_send', 'calendar_create_event', 'firecrawl_search'],
};

export function getAvailableTools(agentId: string): Tool[] {
  return toolRegistry.getByAgent(agentId);
}

export async function executeTool(name: string, input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
  return toolRegistry.execute(name, input, context);
}

export function registerTool(tool: Tool): void {
  toolRegistry.register(tool);
}

export function assignToolsToAgent(agentId: string, toolNames: string[]): void {
  toolRegistry.assignToAgent(agentId, toolNames);
}