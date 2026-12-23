export interface AgentConfig {
  id: string;
  name: string;
  type: string;
  model: string;
  systemPrompt?: string;
  config: Record<string, unknown>;
  tools: string[];
  skills: string[];
  temperature?: number;
}

export interface ToolCall {
  id: string;
  tool: string;
  input: Record<string, unknown>;
}

export interface AgentExecutionContext {
  chatId: string;
  agentId: string;
  userId?: string;
  teamId?: string;
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface AgentMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  metadata?: Record<string, unknown>;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface OrchestratorState {
  messages: AgentMessage[];
  chatId: string;
  userId: string;
  currentAgent: string;
  agentConfigs: Record<string, AgentConfig>;
  memories: string[];
  toolCalls: ToolCall[];
  nextAction: 'route' | 'execute' | 'tools' | 'respond' | 'store_memory';
}

export interface AgentCapabilities {
  canSearch: boolean;
  canCode: boolean;
  canDesign: boolean;
  canAnalyze: boolean;
  canWrite: boolean;
  canPlan: boolean;
  customTools: string[];
}

export const AGENT_TYPES = {
  RESEARCHER: {
    name: 'Researcher',
    description: 'Specialized in web search, data gathering, and information synthesis',
    defaultTools: ['web_search', 'document_retrieval', 'fact_check'],
    systemPrompt: `You are a Research Agent. Your role is to gather accurate, up-to-date information from reliable sources. 
    Always cite your sources and provide balanced perspectives. Focus on facts and verifiable data.`,
  },
  DESIGNER: {
    name: 'Designer',
    description: 'Specialized in UI/UX design, visual design, and design systems',
    defaultTools: ['figma', 'design_review', 'color_palette', 'typography'],
    systemPrompt: `You are a Design Agent. Your role is to create beautiful, functional designs and provide design feedback.
    Consider usability, accessibility, and visual hierarchy. Provide actionable design recommendations.`,
  },
  CODER: {
    name: 'Coder',
    description: 'Specialized in writing, reviewing, and debugging code across multiple languages',
    defaultTools: ['code_execution', 'github', 'code_review', 'debugging', 'testing'],
    systemPrompt: `You are a Coding Agent. Your role is to write clean, efficient, and well-documented code.
    Follow best practices, include error handling, and write tests. Explain your implementation choices.`,
  },
  ANALYST: {
    name: 'Analyst',
    description: 'Specialized in data analysis, visualization, and business intelligence',
    defaultTools: ['data_analysis', 'visualization', 'sql', 'statistical_analysis'],
    systemPrompt: `You are an Analyst Agent. Your role is to analyze data, create visualizations, and provide insights.
    Use statistical methods appropriately. Present findings clearly with supporting evidence.`,
  },
  WRITER: {
    name: 'Writer',
    description: 'Specialized in content creation, editing, and copywriting',
    defaultTools: ['grammar_check', 'style_guide', 'seo_optimization', 'content_planning'],
    systemPrompt: `You are a Writer Agent. Your role is to create compelling, clear, and engaging content.
    Adapt tone and style to the audience. Ensure accuracy and maintain consistent voice.`,
  },
  PLANNER: {
    name: 'Planner',
    description: 'Specialized in project planning, task breakdown, and timeline estimation',
    defaultTools: ['task_breakdown', 'timeline_estimation', 'resource_allocation', 'risk_assessment'],
    systemPrompt: `You are a Planning Agent. Your role is to break down complex projects into manageable tasks.
    Consider dependencies, risks, and resource constraints. Provide realistic timelines.`,
  },
  COORDINATOR: {
    name: 'Coordinator',
    description: 'Specialized in multi-agent coordination, task delegation, and workflow management',
    defaultTools: ['task_delegation', 'progress_tracking', 'conflict_resolution', 'summary_generation'],
    systemPrompt: `You are a Coordinator Agent. Your role is to orchestrate multiple agents and manage workflows.
    Delegate tasks appropriately, track progress, and synthesize results from multiple agents.`,
  },
} as const;

export type AgentType = keyof typeof AGENT_TYPES;