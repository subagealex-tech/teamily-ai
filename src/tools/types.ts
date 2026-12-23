export interface Tool {
  name: string;
  description: string;
  parameters: ToolParameters;
  execute: (input: Record<string, unknown>, context: ToolContext) => Promise<ToolResult>;
}

export interface ToolParameters {
  type: 'object';
  properties: Record<string, ToolProperty>;
  required?: string[];
}

export interface ToolProperty {
  type: string;
  description?: string;
  enum?: string[];
  items?: ToolProperty;
  default?: unknown;
  additionalProperties?: boolean | ToolProperty;
  properties?: Record<string, ToolProperty>;
}

export interface ToolContext {
  chatId: string;
  agentId: string;
  userId?: string;
  teamId?: string;
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface MCPServer {
  name: string;
  version: string;
  tools: Tool[];
  resources: MCPResource[];
  prompts: MCPPrompt[];
}

export interface MCPResource {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface MCPPrompt {
  name: string;
  description: string;
  arguments: MCPPromptArgument[];
}

export interface MCPPromptArgument {
  name: string;
  description: string;
  required: boolean;
}

export interface ToolRegistry {
  register(tool: Tool): void;
  unregister(name: string): void;
  get(name: string): Tool | undefined;
  getAll(): Tool[];
  getByAgent(agentId: string): Tool[];
  execute(name: string, input: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}