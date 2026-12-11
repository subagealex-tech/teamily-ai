export interface Participant {
  id: string;
  type: 'human' | 'agent';
  name: string;
  avatar?: string;
  role: ParticipantRole;
  metadata?: Record<string, unknown>;
}

export enum ParticipantRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  BOT = 'BOT',
  VIEWER = 'VIEWER',
}

export interface Message {
  id: string;
  chatId: string;
  senderId?: string;
  agentId?: string;
  role: MessageRole;
  content: string;
  contentType: ContentType;
  metadata: Record<string, unknown>;
  replyToId?: string;
  createdAt: Date;
  updatedAt: Date;
  sender?: Participant;
  agent?: Agent;
  artifacts?: Artifact[];
}

export enum MessageRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
  SYSTEM = 'SYSTEM',
  TOOL = 'TOOL',
}

export enum ContentType {
  TEXT = 'TEXT',
  MARKDOWN = 'MARKDOWN',
  CODE = 'CODE',
  ARTIFACT = 'ARTIFACT',
  IMAGE = 'IMAGE',
  FILE = 'FILE',
  AUDIO = 'AUDIO',
  VIDEO = 'VIDEO',
}

export interface Chat {
  id: string;
  name?: string;
  description?: string;
  type: ChatType;
  teamId?: string;
  participants: ChatParticipant[];
  messages: Message[];
  artifacts: Artifact[];
  createdAt: Date;
  updatedAt: Date;
}

export enum ChatType {
  DIRECT = 'DIRECT',
  GROUP = 'GROUP',
  CHANNEL = 'CHANNEL',
}

export interface ChatParticipant {
  id: string;
  chatId: string;
  userId?: string;
  agentId?: string;
  role: ParticipantRole;
  joinedAt: Date;
  lastReadAt?: Date;
  user?: User;
  agent?: Agent;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  avatar?: string;
  preferences?: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPreferences {
  id: string;
  userId: string;
  theme: 'light' | 'dark' | 'system';
  language: string;
  notificationsEnabled: boolean;
  emailNotifications: boolean;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  avatar?: string;
  memberships: Membership[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Membership {
  id: string;
  userId: string;
  teamId: string;
  role: MemberRole;
  joinedAt: Date;
  user?: User;
  team?: Team;
}

export enum MemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  VIEWER = 'VIEWER',
}

export interface Agent {
  id: string;
  name: string;
  description?: string;
  type: AgentType;
  model: string;
  systemPrompt?: string;
  config: Record<string, unknown>;
  tools: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export enum AgentType {
  RESEARCHER = 'RESEARCHER',
  DESIGNER = 'DESIGNER',
  CODER = 'CODER',
  ANALYST = 'ANALYST',
  WRITER = 'WRITER',
  PLANNER = 'PLANNER',
  COORDINATOR = 'COORDINATOR',
  CUSTOM = 'CUSTOM',
}

export interface Artifact {
  id: string;
  chatId?: string;
  teamId?: string;
  creatorId: string;
  title: string;
  description?: string;
  type: ArtifactType;
  content: ArtifactContent;
  version: number;
  isPublic: boolean;
  collaborators: ArtifactCollaborator[];
  versions: ArtifactVersion[];
  createdAt: Date;
  updatedAt: Date;
}

export enum ArtifactType {
  DOCUMENT = 'DOCUMENT',
  CODE = 'CODE',
  DESIGN = 'DESIGN',
  SPREADSHEET = 'SPREADSHEET',
  PRESENTATION = 'PRESENTATION',
  KANBAN = 'KANBAN',
  WHITEBOARD = 'WHITEBOARD',
  WEBPAGE = 'WEBPAGE',
  NOTE = 'NOTE',
}

export interface ArtifactContent {
  blocks: ContentBlock[];
  metadata: Record<string, unknown>;
}

export interface ContentBlock {
  id: string;
  type: BlockType;
  content: unknown;
  metadata: Record<string, unknown>;
}

export enum BlockType {
  TEXT = 'TEXT',
  HEADING = 'HEADING',
  CODE = 'CODE',
  IMAGE = 'IMAGE',
  TABLE = 'TABLE',
  LIST = 'LIST',
  QUOTE = 'QUOTE',
  DIVIDER = 'DIVIDER',
  EMBED = 'EMBED',
  CALLout = 'CALLOUT',
}

export interface ArtifactVersion {
  id: string;
  artifactId: string;
  version: number;
  content: ArtifactContent;
  title: string;
  description?: string;
  createdBy: string;
  createdAt: Date;
}

export interface ArtifactCollaborator {
  id: string;
  artifactId: string;
  userId: string;
  permission: CollaboratorPermission;
  joinedAt: Date;
  user?: User;
}

export enum CollaboratorPermission {
  VIEW = 'VIEW',
  COMMENT = 'COMMENT',
  EDIT = 'EDIT',
  ADMIN = 'ADMIN',
}

export interface Memory {
  id: string;
  userId?: string;
  teamId?: string;
  agentId?: string;
  chatId?: string;
  messageId?: string;
  type: MemoryType;
  content: string;
  embedding?: number[];
  metadata: Record<string, unknown>;
  importance: number;
  accessLevel: AccessLevel;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
}

export enum MemoryType {
  FACT = 'FACT',
  PREFERENCE = 'PREFERENCE',
  DECISION = 'DECISION',
  SKILL = 'SKILL',
  CONTEXT = 'CONTEXT',
  RELATIONSHIP = 'RELATIONSHIP',
  TASK = 'TASK',
  NOTE = 'NOTE',
}

export enum AccessLevel {
  PRIVATE = 'PRIVATE',
  TEAM = 'TEAM',
  CHAT = 'CHAT',
  PUBLIC = 'PUBLIC',
}

export interface AgentExecution {
  id: string;
  agentId: string;
  chatId?: string;
  triggerType: ExecutionTrigger;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: ExecutionStatus;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
}

export enum ExecutionTrigger {
  MESSAGE = 'MESSAGE',
  SCHEDULE = 'SCHEDULE',
  WEBHOOK = 'WEBHOOK',
  EVENT = 'EVENT',
  MANUAL = 'MANUAL',
  PROACTIVE = 'PROACTIVE',
}

export enum ExecutionStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export interface WebSocketEvent {
  type: string;
  payload: unknown;
  timestamp: Date;
}

export interface ChatEvents {
  'chat:message': Message;
  'chat:message:update': Message;
  'chat:message:delete': { id: string };
  'chat:participant:join': ChatParticipant;
  'chat:participant:leave': { chatId: string; participantId: string };
  'chat:participant:update': ChatParticipant;
  'chat:typing': { chatId: string; participantId: string; isTyping: boolean };
  'chat:read': { chatId: string; participantId: string; messageId: string };
}

export interface ArtifactEvents {
  'artifact:create': Artifact;
  'artifact:update': Artifact;
  'artifact:delete': { id: string };
  'artifact:collaborator:join': ArtifactCollaborator;
  'artifact:collaborator:leave': { artifactId: string; userId: string };
  'artifact:version:create': ArtifactVersion;
}

export interface AgentEvents {
  'agent:execution:start': AgentExecution;
  'agent:execution:complete': AgentExecution;
  'agent:execution:error': AgentExecution;
  'agent:thinking': { agentId: string; chatId: string; thought: string };
  'agent:tool:call': { agentId: string; tool: string; input: unknown };
  'agent:tool:result': { agentId: string; tool: string; output: unknown };
}

export interface MemoryEvents {
  'memory:create': Memory;
  'memory:update': Memory;
  'memory:delete': { id: string };
}

export type AllEvents = ChatEvents & ArtifactEvents & AgentEvents & MemoryEvents;