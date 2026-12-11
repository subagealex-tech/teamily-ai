# Teamily AI - Multi-Agent Collaborative Platform

A production-ready platform that replicates the Teamily AI experience: an AI-native group messenger with persistent living memory, multi-agent orchestration, proactive execution, and collaborative artifact studio.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                      Teamily AI Platform                        │
├─────────────────────────────────────────────────────────────────┤
│  Frontend (Next.js 14 + React 18)                              │
│  ├── Real-time Chat (Socket.io)                                │
│  ├── Collaborative Artifacts (Yjs + ProseMirror)               │
│  ├── Agent Dashboard                                           │
│  └── Team Workspace                                            │
├─────────────────────────────────────────────────────────────────┤
│  Backend API (Next.js API Routes)                              │
│  ├── Chat & Messages                                           │
│  ├── Artifacts & Collaboration                                 │
│  ├── Agents & Orchestration                                    │
│  ├── Memory & Knowledge                                        │
│  └── Authentication (NextAuth.js)                              │
├─────────────────────────────────────────────────────────────────┤
│  Multi-Agent Orchestrator (LangGraph)                          │
│  ├── Router Agent (Task Classification)                        │
│  ├── Specialized Agents (Research, Code, Design, etc.)         │
│  ├── Tool Execution Engine (MCP)                               │
│  └── Memory Integration                                        │
├─────────────────────────────────────────────────────────────────┤
│  Living Memory Layer                                           │
│  ├── Vector Store (pgvector)                                   │
│  ├── Knowledge Graph (Neo4j)                                   │
│  ├── Cross-session Persistence                                 │
│  └── Privacy-aware Access Control                              │
├─────────────────────────────────────────────────────────────────┤
│  Proactive Event Loop (Inngest)                                │
│  ├── Scheduled Tasks                                           │
│  ├── Webhook Handlers                                          │
│  ├── Deadline Monitoring                                       │
│  └── Meeting Processing                                        │
├─────────────────────────────────────────────────────────────────┤
│  Infrastructure                                                │
│  ├── PostgreSQL + pgvector                                     │
│  ├── Redis (Sessions, Caching, Pub/Sub)                        │
│  ├── Neo4j (Knowledge Graph)                                   │
│  ├── Yjs WebSocket Server                                      │
│  └── Inngest (Background Jobs)                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Features

### 1. Multi-Participant Chat Engine
- Real-time messaging with Socket.io
- Support for multiple humans and AI agents in one thread
- Message threading, reactions, mentions
- Typing indicators and read receipts
- Agent routing based on message content

### 2. Living Memory System
- Vector embeddings for semantic search (pgvector)
- Knowledge graph for relationships (Neo4j)
- Automatic memory extraction from conversations
- Privacy levels: Private, Team, Chat, Public
- Cross-session context persistence

### 3. Multi-Agent Orchestration
- LangGraph-based workflow engine
- Specialized agents: Researcher, Coder, Designer, Analyst, Writer, Planner, Coordinator
- Dynamic agent routing based on message content
- Human-in-the-loop approvals
- Tool execution with MCP integration

### 4. MCP Tool Integration
- Web Search, Code Execution (E2B)
- GitHub, Slack, Notion, Linear, Figma
- Email, Calendar, File System
- Database queries, Generic API/GraphQL
- Extensible tool registry

### 5. Collaborative Artifact Studio
- Real-time co-editing with Yjs
- Document, Code, Design, Spreadsheet, Presentation, Kanban, Whiteboard, Webpage
- Version history and branching
- Granular permissions (View, Comment, Edit, Admin)
- Live cursors and presence

### 6. Proactive Event Loop
- Scheduled agent tasks (cron)
- Webhook handlers for external events
- Deadline monitoring and notifications
- Meeting transcript processing
- Automatic memory consolidation

## Quick Start

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- API Keys: OpenAI, Anthropic, etc.

### Development Setup

```bash
# Clone and navigate
cd multi-agent

# Copy environment template
cp .env.example .env
# Edit .env with your API keys

# Start infrastructure
docker-compose up -d postgres redis neo4j yjs-server

# Install dependencies
npm install

# Setup database
npm run db:generate
npm run db:push

# Start development servers
npm run dev

# In separate terminals:
npm run agents:dev    # Agent orchestrator
npm run memory:dev    # Memory processor
```

### Production Deployment

```bash
# Build and start all services
docker-compose up -d --build

# Run database migrations
docker-compose exec app npx prisma migrate deploy
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `NEXTAUTH_SECRET` | Auth secret (32+ chars) | Yes |
| `NEXTAUTH_URL` | App URL | Yes |
| `OPENAI_API_KEY` | OpenAI API key | Yes |
| `ANTHROPIC_API_KEY` | Anthropic API key | No |
| `REDIS_URL` | Redis connection | Yes |
| `NEO4J_URI` | Neo4j Bolt URL | Yes |
| `NEO4J_USER` | Neo4j username | Yes |
| `NEO4J_PASSWORD` | Neo4j password | Yes |
| `PINECONE_API_KEY` | Pinecone API key | No |
| `MEM0_API_KEY` | Mem0 API key | No |
| `E2B_API_KEY` | E2B sandbox key | No |
| `INNGEST_SIGNING_KEY` | Inngest signing key | No |
| `MCP_GITHUB_TOKEN` | GitHub PAT | No |
| `MCP_SLACK_TOKEN` | Slack Bot Token | No |

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── api/               # API Routes
│   │   ├── chats/         # Chat management
│   │   ├── messages/      # Messaging
│   │   ├── artifacts/     # Collaborative artifacts
│   │   ├── agents/        # Agent management
│   │   ├── memory/        # Memory operations
│   │   ├── auth/          # Authentication
│   │   └── inngest/       # Background jobs
│   ├── auth/              # Auth pages
│   └── components/        # React components
├── components/            # Shared UI components
├── hooks/                 # Custom React hooks
├── lib/                   # Core libraries
│   ├── auth.ts           # Authentication utilities
│   ├── prisma.ts         # Database client
│   ├── socket.ts         # WebSocket server
│   ├── embeddings.ts     # Vector embeddings
│   └── inngest.ts        # Background jobs
├── orchestrator/         # Multi-agent orchestration
│   ├── index.ts          # LangGraph workflow
│   └── types.ts          # Agent types
├── memory/               # Memory layer
├── tools/                # MCP tool integration
├── studio/               # Artifact studio
│   ├── index.ts          # Yjs collaboration
│   └── schemas.ts        # ProseMirror schemas
└── types/                # TypeScript types
```

## API Endpoints

### Chats
- `GET /api/chats` - List user's chats
- `POST /api/chats` - Create new chat
- `GET /api/chats/[id]` - Get chat details
- `PATCH /api/chats/[id]` - Update chat
- `DELETE /api/chats/[id]` - Delete chat
- `GET /api/chats/[id]/messages` - Get messages
- `POST /api/chats/[id]/messages` - Send message
- `GET /api/chats/[id]/participants` - List participants
- `POST /api/chats/[id]/participants` - Add participants

### Artifacts
- `GET /api/artifacts` - List artifacts
- `POST /api/artifacts` - Create artifact
- `GET /api/artifacts/[id]` - Get artifact
- `PATCH /api/artifacts/[id]` - Update artifact
- `DELETE /api/artifacts/[id]` - Delete artifact
- `GET /api/artifacts/[id]/collaborators` - List collaborators
- `POST /api/artifacts/[id]/collaborators` - Add collaborator

### Agents
- `GET /api/agents` - List agents
- `POST /api/agents` - Create agent

### Memory
- `GET /api/memory` - Search memories
- `POST /api/memory` - Store memory

## Agent Types

| Type | Description | Default Tools |
|------|-------------|---------------|
| RESEARCHER | Web search, data gathering | web_search, document_retrieval |
| CODER | Code writing, debugging | code_execution, github, file_system |
| DESIGNER | UI/UX design, review | figma, design_review |
| ANALYST | Data analysis, visualization | database_query, visualization |
| WRITER | Content creation, editing | grammar_check, style_guide |
| PLANNER | Project planning, tasks | task_breakdown, timeline_estimation |
| COORDINATOR | Multi-agent orchestration | task_delegation, progress_tracking |

## WebSocket Events

### Chat Events
- `chat:message` - New message
- `chat:message:update` - Message updated
- `chat:message:delete` - Message deleted
- `chat:participant:join` - Participant joined
- `chat:participant:leave` - Participant left
- `chat:typing` - Typing indicator
- `chat:read` - Read receipt

### Artifact Events
- `artifact:update` - Collaborative edit
- `artifact:collaborator:join` - Collaborator joined
- `artifact:version:create` - New version

### Agent Events
- `agent:execution:start` - Agent started
- `agent:execution:complete` - Agent completed
- `agent:thinking` - Agent thinking
- `agent:tool:call` - Tool invoked
- `agent:tool:result` - Tool result

## Background Jobs (Inngest)

- `message/received` - Process incoming messages
- `scheduled/task` - Run scheduled agent tasks
- `deadline/approaching` - Check deadlines
- `meeting/ended` - Process meeting transcripts
- `extract/memories` - Extract memories from conversations
- `cleanup/memories` - Remove expired memories

## Development Commands

```bash
# Development
npm run dev              # Next.js dev server
npm run agents:dev       # Agent orchestrator (watch)
npm run memory:dev       # Memory processor (watch)

# Database
npm run db:generate      # Generate Prisma client
npm run db:push          # Push schema changes
npm run db:migrate       # Run migrations
npm run db:studio        # Open Prisma Studio

# Code Quality
npm run lint             # ESLint
npm run typecheck        # TypeScript check

# Testing
npm run test             # Run tests
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report
```

## Adding Custom Agents

1. Define agent in database or via API
2. Assign tools from registry
3. Configure system prompt
4. Set model and parameters
5. Add to chat participants

```typescript
// Example: Custom agent creation
await prisma.agent.create({
  data: {
    name: 'Security Auditor',
    type: 'CUSTOM',
    model: 'gpt-4-turbo',
    systemPrompt: 'You are a security expert...',
    tools: ['code_execution', 'github_get_file', 'web_search'],
  }
});
```

## Adding Custom Tools

```typescript
// src/tools/custom.ts
import { Tool, ToolContext, ToolResult } from './types';

export const myCustomTool: Tool = {
  name: 'my_custom_tool',
  description: 'Description of what this tool does',
  parameters: {
    type: 'object',
    properties: {
      input: { type: 'string', description: 'Input parameter' },
    },
    required: ['input'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    // Implementation
    return { success: true, data: { result: 'done' } };
  },
};

// Register in src/tools/index.ts
toolRegistry.register(myCustomTool);
```

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create feature branch
3. Commit changes
4. Push to branch
5. Open Pull Request

## Support

- Documentation: [docs.teamily.ai](https://docs.teamily.ai)
- Issues: [GitHub Issues](https://github.com/teamily/ai/issues)
- Discord: [Teamily Community](https://discord.gg/teamily)