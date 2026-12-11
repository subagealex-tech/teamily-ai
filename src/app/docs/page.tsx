'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

const sections = [
  {
    id: 'overview',
    title: 'Overview',
    content: `Teamily AI is a collaborative multi-agent platform that combines real-time messaging, AI-powered assistance, and collaborative artifact creation. It enables teams to work together with AI agents that can research, code, design, and analyze.`,
  },
  {
    id: 'features',
    title: 'Features',
    content: `## Core Features

### Multi-Participant Chat
- Real-time messaging with WebSocket support
- Group chats, direct messages, and channels
- @mentions for AI agents
- Typing indicators and read receipts
- File attachments and emoji reactions

### AI Agents
- Researcher - Web search and information gathering
- Coder - Code generation and review
- Designer - UI/UX design assistance
- Analyst - Data analysis and insights
- Writer - Content creation
- Planner - Task planning and scheduling
- Coordinator - Multi-agent orchestration

### Collaborative Artifacts
- Documents, code, designs, spreadsheets
- Presentations, kanban boards, whiteboards
- Real-time collaborative editing with Yjs
- Version control and history
- Public/private sharing

### Living Memory
- Persistent knowledge storage
- Vector-based semantic search
- Automatic memory extraction from conversations
- Team and personal memory scopes
- Importance scoring and tagging

### Jarvis AI Assistant
- Floating chat widget on all pages
- Natural language interaction
- Quick actions and suggestions
- Context-aware responses
- Voice input support

### Settings & Configuration
- Profile management
- Notification preferences
- Theme selection (System/Light/Dark)
- API key management for external services
- Free AI provider configuration (Groq, Hugging Face, OpenRouter, Ollama, Together AI)`,
  },
  {
    id: 'architecture',
    title: 'Architecture',
    content: `## System Architecture

### Frontend
- **Next.js 15** - React framework with App Router
- **Tailwind CSS** - Utility-first styling
- **Radix UI** - Accessible component primitives
- **Socket.io** - Real-time communication

### Backend
- **Next.js API Routes** - RESTful API endpoints
- **Prisma ORM** - Database access layer
- **PostgreSQL + pgvector** - Primary database with vector search
- **Redis** - Caching and session management
- **Neo4j** - Knowledge graph (optional)

### AI Integration
- **OpenAI** - GPT-4, GPT-3.5
- **Anthropic** - Claude 3
- **Groq** - Fast inference (free tier)
- **Hugging Face** - Open source models (free)
- **OpenRouter** - Multiple providers (free tier)
- **Ollama** - Local models (free)

### Real-time
- **Socket.io** - WebSocket server for chat
- **Yjs** - Collaborative editing (CRDT)
- **Background workers** - Async task processing`,
  },
  {
    id: 'api',
    title: 'API Reference',
    content: `## API Endpoints

### Authentication
- POST /api/auth/register - Create new user
- POST /api/auth/[...nextauth] - NextAuth handlers

### Chats
- GET /api/chats - List user's chats
- POST /api/chats - Create new chat
- GET /api/chats/[id] - Get chat details
- PUT /api/chats/[id] - Update chat
- DELETE /api/chats/[id] - Delete chat
- GET /api/chats/[id]/messages - Get messages
- POST /api/chats/[id]/messages - Send message
- GET /api/chats/[id]/participants - Get participants
- POST /api/chats/[id]/participants - Add participant

### Artifacts
- GET /api/artifacts - List artifacts
- POST /api/artifacts - Create artifact
- GET /api/artifacts/[id] - Get artifact
- PUT /api/artifacts/[id] - Update artifact
- DELETE /api/artifacts/[id] - Delete artifact
- GET /api/artifacts/[id]/collaborators - Get collaborators
- POST /api/artifacts/[id]/collaborators - Add collaborator

### Agents
- GET /api/agents - List agents
- POST /api/agents - Create agent

### Memory
- GET /api/memory - Search memories
- POST /api/memory - Create memory

### Jarvis AI
- POST /api/jarvis - Chat with Jarvis assistant`,
  },
  {
    id: 'changelog',
    title: 'Changelog',
    content: `## Recent Updates

### v1.0.0 - Initial Release
- Multi-participant chat with real-time messaging
- AI agent integration (Researcher, Coder, Designer, Analyst, Writer, Planner, Coordinator)
- Collaborative artifact studio with 8 artifact types
- Living memory layer with vector search
- Jarvis AI assistant widget
- Settings with free AI provider configuration
- Modern dashboard with stats and activity feed
- Documentation page

### Upcoming Features
- Voice input and output
- Advanced agent orchestration with LangGraph
- Real-time collaborative editing with Yjs
- Scheduled tasks and proactive execution
- Webhook integrations
- Mobile responsive design`,
  },
  {
    id: 'diagram',
    title: 'System Architecture',
    content: 'INTERACTIVE_DIAGRAM',
  },

  {
    id: 'getting-started',
    title: 'Getting Started',
    content: `## Getting Started

### Prerequisites
- Node.js 18+
- Docker and Docker Compose
- PostgreSQL 16 with pgvector

### Installation

1. Clone the repository
2. Install dependencies: \`npm install\`
3. Copy .env.example to .env and configure
4. Start database services: \`docker compose up -d postgres redis neo4j\`
5. Push database schema: \`npx prisma db push\`
6. Start dev server: \`npm run dev\`

### Default Credentials
- Email: test@example.com
- Password: password123

### Free AI Providers
Configure free AI providers in Settings → AI Providers:
- **Groq** - Get free API key at console.groq.com
- **Hugging Face** - Get free token at huggingface.co/settings/tokens
- **OpenRouter** - Get free credits at openrouter.ai
- **Ollama** - Run models locally, no API key needed
- **Together AI** - Free credits on signup`,
  },
];

export default function DocsPage() {
  const [activeSection, setActiveSection] = useState('overview');

  const currentSection = sections.find(s => s.id === activeSection) || sections[0];

  return (
    <div className="flex h-screen bg-gradient-to-br from-background via-background to-muted/20">
      {/* Sidebar */}
      <aside className="w-72 border-r border-border bg-card/50 backdrop-blur-sm p-6 overflow-y-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold">Documentation</h2>
            <p className="text-xs text-muted-foreground">Teamily AI Platform</p>
          </div>
        </div>
        <nav className="space-y-1">
          {sections.map(section => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={cn(
                'w-full text-left px-4 py-3 rounded-xl text-sm transition-all duration-200',
                activeSection === section.id
                  ? 'bg-gradient-to-r from-primary/20 to-purple-500/10 text-primary font-medium shadow-sm border border-primary/20'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
              )}
            >
              {section.title}
            </button>
          ))}
        </nav>
        <div className="mt-8 p-4 bg-muted/50 rounded-xl">
          <p className="text-xs text-muted-foreground">
            <strong>Version:</strong> 1.0.0<br />
            <strong>Last Updated:</strong> Dec 2026
          </p>
        </div>
      </aside>

      {/* Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto p-8">
          <div className="mb-8">
            <h1 className="text-4xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text mb-2">{currentSection.title}</h1>
            <div className="h-1 w-20 bg-gradient-to-r from-primary to-purple-500 rounded-full" />
          </div>
          {currentSection.id === 'diagram' ? (
          <div className="space-y-8">
            {/* Modern Architecture Diagram */}
            <div className="relative bg-slate-950 rounded-3xl p-8 border border-slate-800 overflow-hidden">
              <div className="absolute inset-0 opacity-30">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.3),transparent_50%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,rgba(59,130,246,0.3),transparent_50%)]" />
              </div>
              <svg viewBox="0 0 1000 700" className="w-full h-auto relative z-10">
                <defs>
                  <linearGradient id="clientGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{stopColor: '#3b82f6', stopOpacity: 0.8}} />
                    <stop offset="100%" style={{stopColor: '#06b6d4', stopOpacity: 0.8}} />
                  </linearGradient>
                  <linearGradient id="apiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{stopColor: '#8b5cf6', stopOpacity: 0.8}} />
                    <stop offset="100%" style={{stopColor: '#a855f7', stopOpacity: 0.8}} />
                  </linearGradient>
                  <linearGradient id="dataGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{stopColor: '#10b981', stopOpacity: 0.8}} />
                    <stop offset="100%" style={{stopColor: '#14b8a6', stopOpacity: 0.8}} />
                  </linearGradient>
                  <linearGradient id="aiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{stopColor: '#f59e0b', stopOpacity: 0.8}} />
                    <stop offset="100%" style={{stopColor: '#f97316', stopOpacity: 0.8}} />
                  </linearGradient>
                  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#000" floodOpacity="0.3"/>
                  </filter>
                </defs>

                {/* Title */}
                <text x="500" y="35" textAnchor="middle" fill="#f8fafc" fontSize="20" fontWeight="700" letterSpacing="2">TEAMILY AI ARCHITECTURE</text>
                <text x="500" y="55" textAnchor="middle" fill="#94a3b8" fontSize="11" letterSpacing="1">COLLABORATIVE MULTI-AGENT PLATFORM</text>

                {/* Client Layer */}
                <g filter="url(#shadow)">
                  <rect x="100" y="75" width="800" height="110" rx="16" fill="url(#clientGrad)" opacity="0.15" stroke="#3b82f6" strokeWidth="2" />
                  <rect x="100" y="75" width="800" height="35" rx="16" fill="url(#clientGrad)" opacity="0.3" />
                  <text x="500" y="97" textAnchor="middle" fill="#e0f2fe" fontSize="13" fontWeight="600" letterSpacing="1">CLIENT LAYER</text>
                  <text x="500" y="112" textAnchor="middle" fill="#7dd3fc" fontSize="10">Browser • Next.js App Router</text>
                </g>
                {[
                  { name: 'Dashboard', sub: 'Home & Stats', x: 130 },
                  { name: 'Chat', sub: 'Real-time Msg', x: 330 },
                  { name: 'Artifacts', sub: 'Collaborative', x: 530 },
                  { name: 'Jarvis AI', sub: 'Assistant', x: 730 },
                ].map(item => (
                  <g key={item.name} filter="url(#shadow)">
                    <rect x={item.x} y="125" width="170" height="45" rx="10" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                    <text x={item.x + 85} y="145" textAnchor="middle" fill="#f1f5f9" fontSize="12" fontWeight="600">{item.name}</text>
                    <text x={item.x + 85} y="160" textAnchor="middle" fill="#94a3b8" fontSize="9">{item.sub}</text>
                  </g>
                ))}

                {/* Arrow 1 */}
                <line x1="500" y1="185" x2="500" y2="215" stroke="#8b5cf6" strokeWidth="3" />
                <polygon points="492,208 500,220 508,208" fill="#8b5cf6" />

                {/* API Layer */}
                <g filter="url(#shadow)">
                  <rect x="100" y="225" width="800" height="110" rx="16" fill="url(#apiGrad)" opacity="0.15" stroke="#8b5cf6" strokeWidth="2" />
                  <rect x="100" y="225" width="800" height="35" rx="16" fill="url(#apiGrad)" opacity="0.3" />
                  <text x="500" y="247" textAnchor="middle" fill="#ede9fe" fontSize="13" fontWeight="600" letterSpacing="1">API LAYER</text>
                  <text x="500" y="262" textAnchor="middle" fill="#c4b5fd" fontSize="10">Next.js API Routes • RESTful</text>
                </g>
                {[
                  { name: 'Auth', sub: 'NextAuth', x: 120 },
                  { name: 'Chats', sub: 'CRUD + WS', x: 290 },
                  { name: 'Artifacts', sub: 'Yjs Sync', x: 460 },
                  { name: 'Memory', sub: 'Vector Search', x: 630 },
                  { name: 'Jarvis', sub: 'AI Chat', x: 800 },
                ].map(item => (
                  <g key={item.name} filter="url(#shadow)">
                    <rect x={item.x} y="275" width="130" height="45" rx="10" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                    <text x={item.x + 65} y="295" textAnchor="middle" fill="#f1f5f9" fontSize="11" fontWeight="600">{item.name}</text>
                    <text x={item.x + 65} y="310" textAnchor="middle" fill="#94a3b8" fontSize="8">{item.sub}</text>
                  </g>
                ))}

                {/* Arrow 2 */}
                <line x1="500" y1="335" x2="500" y2="365" stroke="#10b981" strokeWidth="3" />
                <polygon points="492,358 500,370 508,358" fill="#10b981" />

                {/* Data Layer */}
                <g filter="url(#shadow)">
                  <rect x="100" y="375" width="800" height="110" rx="16" fill="url(#dataGrad)" opacity="0.15" stroke="#10b981" strokeWidth="2" />
                  <rect x="100" y="375" width="800" height="35" rx="16" fill="url(#dataGrad)" opacity="0.3" />
                  <text x="500" y="397" textAnchor="middle" fill="#d1fae5" fontSize="13" fontWeight="600" letterSpacing="1">DATA LAYER</text>
                  <text x="500" y="412" textAnchor="middle" fill="#6ee7b7" fontSize="10">Persistent Storage • Caching • Graph Database</text>
                </g>
                {[
                  { name: 'PostgreSQL', sub: '+ pgvector', x: 130 },
                  { name: 'Redis', sub: 'Cache & Queue', x: 330 },
                  { name: 'Neo4j', sub: 'Knowledge Graph', x: 530 },
                  { name: 'Vector Store', sub: 'Embeddings', x: 730 },
                ].map(item => (
                  <g key={item.name} filter="url(#shadow)">
                    <rect x={item.x} y="425" width="170" height="45" rx="10" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                    <text x={item.x + 85} y="445" textAnchor="middle" fill="#f1f5f9" fontSize="12" fontWeight="600">{item.name}</text>
                    <text x={item.x + 85} y="460" textAnchor="middle" fill="#94a3b8" fontSize="9">{item.sub}</text>
                  </g>
                ))}

                {/* Arrow 3 */}
                <line x1="500" y1="485" x2="500" y2="515" stroke="#f59e0b" strokeWidth="3" />
                <polygon points="492,508 500,520 508,508" fill="#f59e0b" />

                {/* AI Layer */}
                <g filter="url(#shadow)">
                  <rect x="100" y="525" width="800" height="110" rx="16" fill="url(#aiGrad)" opacity="0.15" stroke="#f59e0b" strokeWidth="2" />
                  <rect x="100" y="525" width="800" height="35" rx="16" fill="url(#aiGrad)" opacity="0.3" />
                  <text x="500" y="547" textAnchor="middle" fill="#fef3c7" fontSize="13" fontWeight="600" letterSpacing="1">AI PROVIDERS</text>
                  <text x="500" y="562" textAnchor="middle" fill="#fcd34d" fontSize="10">Free Tier Available • Multiple Models</text>
                </g>
                {[
                  { name: 'Groq', badge: 'FREE', x: 115 },
                  { name: 'HuggingFace', badge: 'FREE', x: 270 },
                  { name: 'OpenRouter', badge: 'FREE', x: 425 },
                  { name: 'Ollama', badge: 'LOCAL', x: 580 },
                  { name: 'OpenAI', badge: 'PAID', x: 735 },
                ].map(item => (
                  <g key={item.name} filter="url(#shadow)">
                    <rect x={item.x} y="575" width="140" height="45" rx="10" fill="#1e293b" stroke="#334155" strokeWidth="1" />
                    <text x={item.x + 70} y="595" textAnchor="middle" fill="#f1f5f9" fontSize="11" fontWeight="600">{item.name}</text>
                    <rect x={item.x + 45} y="602" width="50" height="12" rx="6" fill={item.badge === 'FREE' ? '#10b981' : item.badge === 'LOCAL' ? '#3b82f6' : '#6b7280'} />
                    <text x={item.x + 70} y="611" textAnchor="middle" fill="white" fontSize="7" fontWeight="700">{item.badge}</text>
                  </g>
                ))}

                {/* Real-time footer */}
                <rect x="100" y="650" width="800" height="30" rx="8" fill="#1e1b4b" stroke="#4c1d95" strokeWidth="1" />
                <text x="500" y="669" textAnchor="middle" fill="#c4b5fd" fontSize="11">
                  ⚡ REAL-TIME: Socket.io WebSocket • Yjs CRDT • Background Workers
                </text>
              </svg>
            </div>

            {/* Data Flow Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { step: '01', title: 'User Interaction', desc: 'User sends message, creates artifact, or asks Jarvis', color: 'from-blue-500 to-cyan-500' },
                { step: '02', title: 'API Routing', desc: 'Next.js API routes validate and process request', color: 'from-purple-500 to-pink-500' },
                { step: '03', title: 'AI Generation', desc: 'Selected provider generates intelligent response', color: 'from-amber-500 to-orange-500' },
                { step: '04', title: 'Memory Extract', desc: 'Key facts stored as vector embeddings', color: 'from-green-500 to-teal-500' },
                { step: '05', title: 'Real-time Sync', desc: 'Socket.io broadcasts updates to all clients', color: 'from-pink-500 to-rose-500' },
                { step: '06', title: 'Collaboration', desc: 'Yjs synchronizes collaborative edits', color: 'from-cyan-500 to-blue-500' },
              ].map(item => (
                <div key={item.step} className="group relative bg-card border rounded-2xl p-5 hover:shadow-lg transition-all duration-300 hover:-translate-y-1">
                  <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${item.color} rounded-t-2xl`} />
                  <div className="flex items-start gap-4">
                    <span className="text-2xl font-bold bg-gradient-to-br from-primary to-purple-600 bg-clip-text text-transparent">{item.step}</span>
                    <div>
                      <h4 className="font-semibold mb-1">{item.title}</h4>
                      <p className="text-sm text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Component Grid */}
            <div className="bg-card border rounded-2xl p-6">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-white text-sm">◈</span>
                Core Components
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { name: 'Chat', desc: 'Real-time messaging', icon: '💬', gradient: 'from-blue-500/20 to-cyan-500/20' },
                  { name: 'AI Agents', desc: 'Task automation', icon: '🤖', gradient: 'from-purple-500/20 to-pink-500/20' },
                  { name: 'Memory', desc: 'Vector knowledge', icon: '🧠', gradient: 'from-green-500/20 to-teal-500/20' },
                  { name: 'Artifacts', desc: 'Collaborative docs', icon: '📄', gradient: 'from-amber-500/20 to-orange-500/20' },
                  { name: 'Teams', desc: 'User management', icon: '👥', gradient: 'from-indigo-500/20 to-blue-500/20' },
                  { name: 'Jarvis', desc: 'AI assistant', icon: '⚡', gradient: 'from-yellow-500/20 to-amber-500/20' },
                  { name: 'Settings', desc: 'Configuration', icon: '⚙️', gradient: 'from-gray-500/20 to-slate-500/20' },
                  { name: 'WebSocket', desc: 'Live updates', icon: '🔌', gradient: 'from-rose-500/20 to-pink-500/20' },
                ].map(item => (
                  <div key={item.name} className={`p-4 rounded-xl bg-gradient-to-br ${item.gradient} border border-border hover:border-primary/50 hover:shadow-md transition-all duration-300 group`}>
                    <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">{item.icon}</div>
                    <p className="font-medium text-sm">{item.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
                ) : (
          <div className="space-y-2">
            {currentSection.content.split('\n').map((line, i) => {
              if (line.startsWith('## ')) {
                return <h2 key={i} className="text-2xl font-semibold mt-8 mb-4 text-foreground border-b border-border pb-2">{line.replace('## ', '')}</h2>;
              }
              if (line.startsWith('### ')) {
                return <h3 key={i} className="text-lg font-semibold mt-6 mb-3 text-foreground">{line.replace('### ', '')}</h3>;
              }
              if (line.startsWith('- ')) {
                return (
                  <div key={i} className="flex items-start gap-2 ml-4 mb-1">
                    <span className="text-primary mt-1.5">•</span>
                    <span className="text-muted-foreground">{line.replace('- ', '')}</span>
                  </div>
                );
              }
              if (line.startsWith('`') && line.endsWith('`') && !line.includes(' ')) {
                return <code key={i} className="bg-muted px-2 py-0.5 rounded text-sm font-mono text-primary">{line.replace(/`/g, '')}</code>;
              }
              if (line.trim() === '') {
                return <div key={i} className="h-2" />;
              }
              return <p key={i} className="text-muted-foreground leading-relaxed mb-2">{line}</p>;
            })}
          </div>
        )}
        </div>
      </main>
    </div>
  );
}
