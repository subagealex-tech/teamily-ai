'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Code2,
  Copy,
  Cpu,
  Database,
  Eye,
  FileText,
  Globe,
  Info,
  KeyRound,
  Lightbulb,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  Volume2,
  Workflow,
  Zap,
} from 'lucide-react';
import { cn, formatRelativeTime } from '@/lib/utils';

type DocsSnapshot = {
  name: string;
  version: string;
  updatedAt: string;
  pages: string[];
  apiRoutes: string[];
  recentChanges: { path: string; mtime: string }[];
  envKeys: string[];
  stats: { pageCount: number; apiCount: number };
};

type ApiRoute = { method: string; path: string; description: string };

type Section = { id: string; label: string; keywords: string };

const SECTIONS: Section[] = [
  { id: 'overview', label: 'Overview', keywords: 'home intro what is teamily' },
  { id: 'start', label: 'Getting Started', keywords: 'install setup quick start run docker' },
  { id: 'features', label: 'Features', keywords: 'chat agents artifacts memory voice vision teams tools' },
  { id: 'api', label: 'API Reference', keywords: 'api routes endpoints rest' },
  { id: 'agents', label: 'Agents', keywords: 'orchestration agents execute tools' },
  { id: 'artifacts', label: 'Artifacts', keywords: 'documents code studio collaboration yjs' },
  { id: 'brain', label: 'Second Brain', keywords: 'memory search ingest knowledge graph' },
  { id: 'voice', label: 'Voice & Real-time', keywords: 'tts speech websocket realtime transcription' },
  { id: 'deploy', label: 'Deployment', keywords: 'deploy docker env production' },
  { id: 'troubleshooting', label: 'Troubleshooting', keywords: 'help error fix debug' },
  { id: 'roadmap', label: 'Roadmap', keywords: 'planned future roadmap' },
  { id: 'snapshot', label: 'Snapshot', keywords: 'live status routes pages changes' },
];

const VIEW_ROUTES: Record<string, string> = {
  dashboard: '/',
  docs: '/docs',
  chats: '/chats',
  artifacts: '/artifacts',
  agents: '/agents',
  brain: '/brain',
  teams: '/teams',
  skills: '/skills',
  settings: '/settings',
  vision: '/vision',
  orchestrator: '/orchestrator',
  tools: '/tools',
};

const FEATURES = [
  { icon: MessageSquare, title: 'Real-time chat', desc: 'Multi-participant conversations with agents, mentions, reactions, and read receipts.' },
  { icon: Bot, title: 'Multi-agent orchestration', desc: 'Route requests to specialized agents with tool execution, memory, and approvals.' },
  { icon: FileText, title: 'Artifact studio', desc: 'Documents, code, design, boards, and more with versions and granular permissions.' },
  { icon: Brain, title: 'Living memory', desc: 'Semantic memory, knowledge graphs, and privacy-aware retrieval across sessions.' },
  { icon: Volume2, title: 'Natural voice', desc: 'Expressive neural TTS with styles and speeds, plus browser fallback and dictation.' },
  { icon: Eye, title: 'Vision control', desc: 'Camera and gesture controls for interactive, automated experiences.' },
  { icon: Users, title: 'Teams & collaboration', desc: 'Shared workspaces, members, artifacts, and team context.' },
  { icon: Workflow, title: 'Automation & tools', desc: 'AI tools, orchestrator prompts, integrations, and extensible workflows.' },
];

const API_GROUPS: { name: string; icon: typeof Code2; routes: ApiRoute[] }[] = [
  {
    name: 'Chats',
    icon: MessageSquare,
    routes: [
      { method: 'GET', path: '/api/chats', description: 'List your chats' },
      { method: 'POST', path: '/api/chats', description: 'Create a chat' },
      { method: 'GET', path: '/api/chats/[id]', description: 'Get chat details' },
      { method: 'PATCH', path: '/api/chats/[id]', description: 'Update a chat' },
      { method: 'DELETE', path: '/api/chats/[id]', description: 'Delete a chat' },
      { method: 'GET', path: '/api/chats/[id]/messages', description: 'List messages' },
      { method: 'POST', path: '/api/chats/[id]/messages', description: 'Send a message' },
      { method: 'GET', path: '/api/chats/[id]/participants', description: 'List participants' },
      { method: 'POST', path: '/api/chats/[id]/participants', description: 'Add participants' },
    ],
  },
  {
    name: 'Artifacts',
    icon: FileText,
    routes: [
      { method: 'GET', path: '/api/artifacts', description: 'List artifacts' },
      { method: 'POST', path: '/api/artifacts', description: 'Create an artifact' },
      { method: 'GET', path: '/api/artifacts/[id]', description: 'Get an artifact' },
      { method: 'PATCH', path: '/api/artifacts/[id]', description: 'Update an artifact' },
      { method: 'DELETE', path: '/api/artifacts/[id]', description: 'Delete an artifact' },
      { method: 'GET', path: '/api/artifacts/[id]/collaborators', description: 'List collaborators' },
      { method: 'POST', path: '/api/artifacts/[id]/collaborators', description: 'Add a collaborator' },
    ],
  },
  {
    name: 'Agents',
    icon: Bot,
    routes: [
      { method: 'GET', path: '/api/agents', description: 'List agents' },
      { method: 'POST', path: '/api/agents', description: 'Create an agent' },
      { method: 'POST', path: '/api/agents/execute', description: 'Run an agent (SSE)' },
      { method: 'GET', path: '/api/agents/executions', description: 'List executions' },
    ],
  },
  {
    name: 'Memory',
    icon: Brain,
    routes: [
      { method: 'GET', path: '/api/memory', description: 'Search/list memories' },
      { method: 'POST', path: '/api/memory', description: 'Store a memory' },
      { method: 'DELETE', path: '/api/memory', description: 'Delete a memory' },
    ],
  },
  {
    name: 'Second Brain',
    icon: Brain,
    routes: [
      { method: 'POST', path: '/api/second-brain/ingest', description: 'Ingest a source' },
      { method: 'GET', path: '/api/second-brain/ask', description: 'Ask the brain' },
      { method: 'GET', path: '/api/second-brain/search', description: 'Search sources/concepts' },
      { method: 'GET', path: '/api/second-brain/graph', description: 'Get the knowledge graph' },
      { method: 'GET', path: '/api/second-brain/concepts', description: 'List concepts' },
      { method: 'PATCH', path: '/api/second-brain/concepts/[id]', description: 'Update a concept' },
      { method: 'GET', path: '/api/second-brain/sources', description: 'List sources' },
      { method: 'PATCH', path: '/api/second-brain/sources/[id]', description: 'Update a source' },
      { method: 'GET', path: '/api/second-brain/links', description: 'List links' },
      { method: 'GET', path: '/api/second-brain/suggestions', description: 'Get suggestions' },
      { method: 'POST', path: '/api/second-brain/maintenance', description: 'Run maintenance' },
      { method: 'GET', path: '/api/second-brain/ai-status', description: 'Check AI status' },
      { method: 'POST', path: '/api/second-brain/fetch-url', description: 'Fetch and index a URL' },
      { method: 'POST', path: '/api/second-brain/import', description: 'Import a vault' },
      { method: 'GET', path: '/api/second-brain/export', description: 'Export the brain' },
    ],
  },
  {
    name: 'Voice & Vision',
    icon: Volume2,
    routes: [
      { method: 'POST', path: '/api/voice/speak', description: 'Generate speech audio' },
      { method: 'GET', path: '/api/voice/status', description: 'Check voice/TTS status' },
      { method: 'POST', path: '/api/voice/transcribe', description: 'Transcribe audio' },
      { method: 'POST', path: '/api/vision/start', description: 'Start vision mode' },
      { method: 'POST', path: '/api/vision/stop', description: 'Stop vision mode' },
      { method: 'GET', path: '/api/vision/status', description: 'Check vision status' },
      { method: 'POST', path: '/api/vision/gesture', description: 'Record a gesture' },
    ],
  },
  {
    name: 'System & Tools',
    icon: Cpu,
    routes: [
      { method: 'GET', path: '/api/user', description: 'Get your profile' },
      { method: 'PUT', path: '/api/user', description: 'Update profile/preferences' },
      { method: 'GET', path: '/api/api-keys', description: 'List API keys' },
      { method: 'POST', path: '/api/api-keys', description: 'Save an API key' },
      { method: 'DELETE', path: '/api/api-keys', description: 'Delete an API key' },
      { method: 'GET', path: '/api/skills', description: 'List skills' },
      { method: 'GET', path: '/api/ai-tools', description: 'List AI tools' },
      { method: 'GET', path: '/api/docs', description: 'Get the live docs snapshot' },
      { method: 'POST', path: '/api/orchestrator/prompt', description: 'Get orchestrator prompt' },
      { method: 'POST', path: '/api/jarvis', description: 'Ask Jarvis' },
      { method: 'GET', path: '/api/tools', description: 'List tools' },
      { method: 'POST', path: '/api/auth/register', description: 'Register a user' },
    ],
  },
];

const AGENT_TYPES = [
  { type: 'RESEARCHER', desc: 'Web search and data gathering', tools: 'web_search, document_retrieval' },
  { type: 'CODER', desc: 'Code writing, debugging, and execution', tools: 'code_execution, github, file_system' },
  { type: 'DESIGNER', desc: 'UI/UX design and review', tools: 'figma, design_review' },
  { type: 'ANALYST', desc: 'Data analysis and visualization', tools: 'database_query, visualization' },
  { type: 'WRITER', desc: 'Content creation and editing', tools: 'grammar_check, style_guide' },
  { type: 'PLANNER', desc: 'Project planning and task breakdown', tools: 'task_breakdown, timeline_estimation' },
  { type: 'COORDINATOR', desc: 'Multi-agent orchestration', tools: 'task_delegation, progress_tracking' },
  { type: 'CUSTOM', desc: 'Your own prompt and tools', tools: 'configurable' },
];

const ARTIFACT_TYPES = ['Document', 'Code', 'Design', 'Spreadsheet', 'Presentation', 'Kanban', 'Whiteboard', 'Webpage'];

const RT_EVENTS = [
  'chat:message',
  'chat:message:update',
  'chat:message:delete',
  'chat:participant:join',
  'chat:participant:leave',
  'chat:typing',
  'chat:read',
  'artifact:update',
  'artifact:collaborator:join',
  'artifact:version:create',
  'agent:execution:start',
  'agent:execution:complete',
  'agent:thinking',
  'agent:tool:call',
  'agent:tool:result',
];

const ENV_VARS = [
  { key: 'DATABASE_URL', required: true, desc: 'PostgreSQL connection string' },
  { key: 'NEXTAUTH_SECRET', required: true, desc: 'Secret for signing sessions' },
  { key: 'NEXTAUTH_URL', required: true, desc: 'App URL (e.g. http://localhost:3000)' },
  { key: 'OPENAI_API_KEY', required: true, desc: 'OpenAI key for TTS/chat/agents' },
  { key: 'ANTHROPIC_API_KEY', required: false, desc: 'Anthropic key for supported models' },
  { key: 'REDIS_URL', required: false, desc: 'Redis for sessions/pub-sub' },
  { key: 'NEO4J_URI', required: false, desc: 'Neo4j Bolt URL for the knowledge graph' },
  { key: 'NEO4J_USER', required: false, desc: 'Neo4j username' },
  { key: 'NEO4J_PASSWORD', required: false, desc: 'Neo4j password' },
  { key: 'FIRECRAWL_API_KEY', required: false, desc: 'Firecrawl key for web tooling' },
  { key: 'E2B_API_KEY', required: false, desc: 'E2B key for code execution' },
  { key: 'INNGEST_SIGNING_KEY', required: false, desc: 'Inngest signing key for jobs' },
];

const methodStyles: Record<string, string> = {
  GET: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  POST: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  PATCH: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  PUT: 'border-violet-500/20 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  DELETE: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300',
};

const calloutStyles = {
  info: {
    wrapper: 'border-blue-500/25 bg-blue-500/10',
    icon: Info,
    title: 'text-blue-700 dark:text-blue-200',
  },
  tip: {
    wrapper: 'border-emerald-500/25 bg-emerald-500/10',
    icon: Lightbulb,
    title: 'text-emerald-700 dark:text-emerald-200',
  },
  warning: {
    wrapper: 'border-amber-500/25 bg-amber-500/10',
    icon: AlertTriangle,
    title: 'text-amber-700 dark:text-amber-200',
  },
  danger: {
    wrapper: 'border-rose-500/25 bg-rose-500/10',
    icon: AlertTriangle,
    title: 'text-rose-700 dark:text-rose-200',
  },
};

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable; the code remains selectable
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-950 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-1.5">
        <span className="font-mono text-[11px] text-slate-400">{label || 'code'}</span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Callout({ tone = 'info', title, children }: { tone?: keyof typeof calloutStyles; title: string; children: ReactNode }) {
  const style = calloutStyles[tone];
  const Icon = style.icon;
  return (
    <div className={cn('flex gap-3 rounded-xl border p-3.5', style.wrapper)}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.title)} />
      <div className="min-w-0">
        <p className={cn('text-sm font-semibold', style.title)}>{title}</p>
        <div className="mt-1 text-sm text-foreground/80">{children}</div>
      </div>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border/70 pt-8 first:border-t-0 first:pt-0">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {intro && <p className="mt-2 text-sm text-muted-foreground">{intro}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span className={cn('rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold', methodStyles[method])}>
      {method}
    </span>
  );
}

function ApiTable({ group }: { group: { name: string; icon: typeof Code2; routes: ApiRoute[] } }) {
  const Icon = group.icon;
  return (
    <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">{group.name}</h3>
        <span className="ml-auto text-[11px] text-muted-foreground">{group.routes.length} endpoints</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Method</th>
              <th className="py-2 pr-3 font-medium">Endpoint</th>
              <th className="py-2 font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {group.routes.map(route => (
              <tr key={`${route.method}-${route.path}`} className="transition-colors hover:bg-accent/30">
                <td className="py-2 pr-3">
                  <MethodBadge method={route.method} />
                </td>
                <td className="py-2 pr-3 font-mono text-xs">{route.path}</td>
                <td className="py-2 text-muted-foreground">{route.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DocsView({
  embedded = false,
  onNavigate,
}: {
  embedded?: boolean;
  onNavigate?: (view: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('overview');
  const [snapshot, setSnapshot] = useState<DocsSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadSnapshot = useCallback(async () => {
    setSnapshotLoading(true);
    try {
      const res = await fetch('/api/docs', { cache: 'no-store' });
      if (res.ok) setSnapshot(await res.json());
    } catch {
      // Keep the last snapshot available
    } finally {
      setSnapshotLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const elements = SECTIONS.map(section => document.getElementById(section.id)).filter(
      (element): element is HTMLElement => Boolean(element),
    );
    if (!elements.length) return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: 0 },
    );
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return SECTIONS.filter(section => `${section.label} ${section.keywords}`.toLowerCase().includes(q)).slice(0, 6);
  }, [query]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActive(id);
    setQuery('');
  };

  const go = (view: string) => {
    if (onNavigate) onNavigate(view);
    else window.location.href = VIEW_ROUTES[view] || '/';
  };

  const copyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${active}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const apiCount = snapshot?.stats.apiCount ?? snapshot?.apiRoutes.length ?? 0;
  const pageCount = snapshot?.stats.pageCount ?? snapshot?.pages.length ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3 md:px-4">
        {embedded ? (
          <div className="flex items-center gap-2 text-sm">
            <BookOpen className="h-4 w-4 text-primary" />
            <span className="font-medium">Documentation</span>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
            <span className="text-muted-foreground">Teamily AI</span>
          </div>
        ) : (
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm hover:bg-accent">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">App</span>
          </Link>
        )}

        <div className="relative mx-auto w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search documentation…  ( / )"
            className="w-full rounded-xl border border-border/80 bg-card/70 py-2 pl-9 pr-10 text-sm outline-none transition-all placeholder:text-muted-foreground/60 focus:ring-2 focus:ring-primary/30"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            /
          </kbd>

          {query && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border bg-popover shadow-xl">
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Search results
              </p>
              {results.length === 0 ? (
                <p className="px-3 pb-3 text-sm text-muted-foreground">No sections match your search.</p>
              ) : (
                results.map(result => (
                  <button
                    key={result.id}
                    onClick={() => scrollToSection(result.id)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-medium">{result.label}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground sm:inline">
            v{snapshot?.version || '1.0.0'}
          </span>
          {embedded ? (
            <button
              onClick={() => go('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition-colors hover:bg-accent"
            >
              <ArrowLeft className="h-4 w-4" />
              App
            </button>
          ) : (
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Open app
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 flex-col border-r md:flex">
          <div className="flex-1 overflow-y-auto p-3">
            <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sections</p>
            <nav className="space-y-0.5">
              {SECTIONS.map(section => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={event => {
                    event.preventDefault();
                    scrollToSection(section.id);
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                    active === section.id
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <ChevronRight
                    className={cn('h-3.5 w-3.5 transition-transform', active === section.id && 'rotate-90')}
                  />
                  {section.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="space-y-3 border-t p-3">
            <div className="rounded-xl border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Snapshot</p>
                <button
                  onClick={loadSnapshot}
                  aria-label="Refresh snapshot"
                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <RefreshCw className={cn('h-3 w-3', snapshotLoading && 'animate-spin')} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-center">
                <div>
                  <p className="text-lg font-semibold leading-tight">{snapshotLoading ? '—' : pageCount}</p>
                  <p className="text-[10px] text-muted-foreground">Pages</p>
                </div>
                <div>
                  <p className="text-lg font-semibold leading-tight">{snapshotLoading ? '—' : apiCount}</p>
                  <p className="text-[10px] text-muted-foreground">API routes</p>
                </div>
              </div>
              <p className="mt-2 truncate text-[10px] text-muted-foreground">
                {snapshot ? `Updated ${formatRelativeTime(snapshot.updatedAt)}` : 'Loading…'}
              </p>
            </div>

            <div className="rounded-xl bg-muted/40 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Terminal className="h-3 w-3" />
                Tip
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Press <kbd className="rounded border bg-background px-1 py-0.5">/</kbd> to search docs, or use ⌘K for the command palette.
              </p>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-10">
            <div id="overview" className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/15 via-violet-500/10 to-fuchsia-500/10 p-6 shadow-sm md:p-10">
              <div
                className="pointer-events-none absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(100,116,139,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.16) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                  maskImage: 'radial-gradient(ellipse at 25% 20%, black, transparent 70%)',
                  WebkitMaskImage: 'radial-gradient(ellipse at 25% 20%, black, transparent 70%)',
                }}
              />
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/20 blur-3xl" />
              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  Documentation · v{snapshot?.version || '1.0.0'}
                </span>
                <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-4xl lg:text-5xl">
                  Build with{' '}
                  <span className="bg-gradient-to-r from-primary via-violet-500 to-fuchsia-500 bg-clip-text text-transparent">
                    Teamily AI
                  </span>
                </h1>
                <p className="mt-3 max-w-2xl text-sm text-muted-foreground md:text-base">
                  An AI-native workspace for chat, multi-agent orchestration, collaborative artifacts, living memory, and
                  proactive automation. Everything you need to turn ideas into shipped work.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    onClick={() => scrollToSection('start')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    Quick start
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => scrollToSection('api')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
                  >
                    <Code2 className="h-4 w-4" />
                    API reference
                  </button>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    {apiCount} API routes indexed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5" />
                    Real-time ready
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Privacy-aware memory
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: MessageSquare, title: 'Chat', desc: 'Talk to humans and agents' },
                { icon: Bot, title: 'Agents', desc: 'Specialized AI teams' },
                { icon: FileText, title: 'Artifacts', desc: 'Collaborative work' },
                { icon: Brain, title: 'Memory', desc: 'Context that persists' },
              ].map(item => (
                <div key={item.title} className="rounded-2xl border border-border/70 bg-card/60 p-4 backdrop-blur">
                  <item.icon className="h-4 w-4 text-primary" />
                  <p className="mt-2 text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <Callout tone="tip" title="New here?">
                Start with the <button onClick={() => scrollToSection('start')} className="font-medium text-primary underline underline-offset-2">quick start</button>, then try a chat, an artifact, or a question to your second brain.
              </Callout>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-border/70 bg-card/60 p-5">
                <div className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Start in minutes</h2>
                </div>
                <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
                  <li className="flex gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">1</span>
                    Configure an API key in Settings.
                  </li>
                  <li className="flex gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">2</span>
                    Start infrastructure and the app.
                  </li>
                  <li className="flex gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">3</span>
                    Open a chat, create an artifact, or ask.
                  </li>
                </ol>
              </div>
              <div className="rounded-2xl border border-border/70 bg-card/60 p-5">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Built for collaboration</h2>
                </div>
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Real-time messaging and presence.
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Shared artifacts and permissions.
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> Cross-session memory and context.
                  </li>
                </ul>
              </div>
            </div>

            <Section
              id="start"
              title="Getting Started"
              intro="Run the platform locally or deploy it, then configure your AI providers."
            >
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  ['1', 'Prerequisites', 'Node.js 20+, Docker, and an OpenAI or Anthropic API key. PostgreSQL, Redis, and Neo4j run via Docker Compose.'],
                  ['2', 'Configure', 'Copy .env.example to .env, set your keys and database URL, then run prisma generate and prisma db push.'],
                  ['3', 'Run', 'Start the infrastructure and the Next.js dev server. Open the app and sign in or create an account.'],
                  ['4', 'Create', 'Start a chat, create an artifact, or ask Jarvis to see the orchestration and memory in action.'],
                ].map(([step, title, body]) => (
                  <div key={step} className="rounded-2xl border border-border/70 bg-card/50 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{step}</span>
                      <h3 className="text-sm font-semibold">{title}</h3>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{body}</p>
                  </div>
                ))}
              </div>

              <CodeBlock
                label="terminal"
                code={`# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env

# 3. Start infrastructure
docker compose up -d postgres redis neo4j yjs-server

# 4. Database setup
npx prisma generate
npx prisma db push

# 5. Start the app
npm run dev`}
              />

              <div className="grid gap-3 lg:grid-cols-2">
                <Callout tone="info" title="API keys">
                  Add keys in <strong>Settings → AI Providers</strong>. OpenAI powers neural voice and the default agent models;
                  Anthropic can be enabled for supported models.
                </Callout>
                <Callout tone="warning" title="Demo mode">
                  The workspace falls back to a demo user when no session is available, but the UI requires a signed-in
                  account. Use the sign-in page to access your workspace.
                </Callout>
              </div>
            </Section>

            <Section
              id="features"
              title="Features"
              intro="A coordinated workspace: conversation, automation, documents, and memory that work together."
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {FEATURES.map(feature => {
                  const Icon = feature.icon;
                  return (
                    <div
                      key={feature.title}
                      className="group rounded-2xl border border-border/70 bg-card/50 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <p className="mt-3 text-sm font-medium">{feature.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{feature.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-border/70 bg-card/50 p-5">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">What&apos;s different</h2>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-border/60 p-3">
                    <p className="text-xs font-semibold">Agents that act</p>
                    <p className="mt-1 text-xs text-muted-foreground">Agents can call tools, use memory, and coordinate across tasks.</p>
                  </div>
                  <div className="rounded-xl border border-border/60 p-3">
                    <p className="text-xs font-semibold">Memory with context</p>
                    <p className="mt-1 text-xs text-muted-foreground">Semantic recall and a knowledge graph keep sessions connected.</p>
                  </div>
                  <div className="rounded-xl border border-border/60 p-3">
                    <p className="text-xs font-semibold">Voice that sounds human</p>
                    <p className="mt-1 text-xs text-muted-foreground">Neural TTS with expressive styles, speed, and a browser fallback.</p>
                  </div>
                </div>
              </div>
            </Section>

            <Section
              id="api"
              title="API Reference"
              intro="Everything is available through authenticated REST endpoints under /api."
            >
              <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
                <CodeBlock label="base URL" code={'/api'} />
                <Callout tone="tip" title="Auth">
                  Send your session cookie or a bearer token with every request. All routes return JSON and require a user.
                </Callout>
              </div>

              <div className="space-y-4">
                {API_GROUPS.map(group => (
                  <ApiTable key={group.name} group={group} />
                ))}
              </div>

              <Callout tone="info" title="SSE streams">
                Agent execution endpoints can stream Server-Sent Events. Read the stream for agent thinking, tool calls, and final output.
              </Callout>
            </Section>

            <Section
              id="agents"
              title="Agents & Orchestration"
              intro="Classify a request, route it to specialized agents, run tools, and return a grounded response."
            >
              <div className="grid gap-3 md:grid-cols-2">
                {AGENT_TYPES.map(agent => (
                  <div key={agent.type} className="rounded-2xl border border-border/70 bg-card/50 p-4">
                    <p className="font-mono text-xs font-semibold text-primary">{agent.type}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{agent.desc}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground/70">Tools:</span> {agent.tools}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-border/70 bg-card/50 p-5">
                <h3 className="text-sm font-semibold">Execution flow</h3>
                <ol className="mt-3 grid gap-2 md:grid-cols-5">
                  {['Receive', 'Route', 'Plan', 'Execute', 'Respond'].map((step, index) => (
                    <li key={step} className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                        {index + 1}
                      </span>
                      <span className="text-xs text-muted-foreground">{step}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-xs text-muted-foreground">
                  The orchestrator can delegate to sub-agents, invoke tools, persist memory, and ask for human approval before side effects.
                </p>
              </div>

              <CodeBlock
                label="example"
                code={`curl -N -X POST http://localhost:3000/api/agents/execute \\
  -H "Content-Type: application/json" \\
  -d '{"agentId":"<agent-id>","input":"Summarize the latest roadmap"}'`}
              />
            </Section>

            <Section
              id="artifacts"
              title="Artifact Studio"
              intro="Create, share, and collaboratively edit structured artifacts with version history."
            >
              <div className="flex flex-wrap gap-2">
                {ARTIFACT_TYPES.map(type => (
                  <span key={type} className="rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-xs font-medium">
                    {type}
                  </span>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Real-time editing</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Collaborative editing with presence, live cursors, and conflict-safe updates.</p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Versions & restore</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Every meaningful change can be versioned so you can inspect or roll back.</p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Permissions</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Granular access for viewers, commenters, editors, and admins.</p>
                </div>
              </div>

              <CodeBlock
                label="example"
                code={`curl -X POST http://localhost:3000/api/artifacts \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Launch plan","type":"document","content":"# Launch plan\\n\\n- Research\\n- Build\\n- Ship"}'`}
              />
            </Section>

            <Section
              id="brain"
              title="Second Brain & Memory"
              intro="Ingest information, extract meaning, retrieve it contextually, and keep it organized over time."
            >
              <div className="grid gap-3 md:grid-cols-5">
                {['Ingest', 'Extract', 'Embed', 'Retrieve', 'Refine'].map((step, index) => (
                  <div key={step} className="rounded-xl border border-border/70 bg-card/50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Step {index + 1}</p>
                    <p className="mt-1 text-sm font-medium">{step}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Privacy levels</h3>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    <li><span className="font-medium text-foreground/80">Private</span> — only you</li>
                    <li><span className="font-medium text-foreground/80">Team</span> — team members</li>
                    <li><span className="font-medium text-foreground/80">Chat</span> — participants of a chat</li>
                    <li><span className="font-medium text-foreground/80">Public</span> — visible to the workspace</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Common actions</h3>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    <li>Ingest files, URLs, or text</li>
                    <li>Ask a natural-language question</li>
                    <li>Search concepts and sources</li>
                    <li>Explore the knowledge graph</li>
                    <li>Export or import a vault</li>
                  </ul>
                </div>
              </div>

              <CodeBlock
                label="example"
                code={`curl -X POST http://localhost:3000/api/second-brain/ingest \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Product notes","content":"Roadmap and customer insights"}'

curl "http://localhost:3000/api/second-brain/ask?q=what+is+the+roadmap"`}
              />
            </Section>

            <Section
              id="voice"
              title="Voice & Real-time"
              intro="Hear responses in a natural voice and keep multi-user work in sync."
            >
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">Browser voice</h3>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Free and instant, using system voices. No API key required, with rate, pitch, and voice selection.
                  </p>
                </div>
                <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">Neural TTS</h3>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    OpenAI gpt-4o-tts with expressive voices and styles (natural, warm, energetic, calm), speed control,
                    and automatic fallback to a lighter model.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                <h3 className="text-sm font-semibold">Real-time events</h3>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {RT_EVENTS.map(event => (
                    <code key={event} className="rounded-md border bg-muted/40 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                      {event}
                    </code>
                  ))}
                </div>
              </div>

              <Callout tone="tip" title="Speech-to-text">
                Whisper transcription powers voice input and dictation. Pair it with neural TTS for full voice loops.
              </Callout>
            </Section>

            <Section
              id="deploy"
              title="Deployment"
              intro="Run locally with Docker or deploy the Next.js app with your database and services."
            >
              <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Local services</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    <li>PostgreSQL + pgvector</li>
                    <li>Redis (sessions, pub/sub)</li>
                    <li>Neo4j (knowledge graph)</li>
                    <li>Yjs WebSocket server</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <h3 className="text-sm font-semibold">Production</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    <li>Managed Postgres with pgvector</li>
                    <li>Object/secret storage for API keys</li>
                    <li>HTTPS, persistent sessions, backups</li>
                    <li>Replicas for Redis and WebSocket</li>
                  </ul>
                </div>
              </div>

              <CodeBlock
                label="docker-compose.yml"
                code={`services:
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_PASSWORD: teamly_password
    ports:
      - "5433:5432"
  redis:
    image: redis:7-alpine
  neo4j:
    image: neo4j:5
  yjs-server:
    build: ./Dockerfile.yjs`}
              />

              <div className="overflow-x-auto rounded-2xl border border-border/70">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Variable</th>
                      <th className="py-2 pr-3 font-medium">Required</th>
                      <th className="py-2 font-medium">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {ENV_VARS.map(variable => (
                      <tr key={variable.key}>
                        <td className="py-2 pr-3 font-mono text-xs">{variable.key}</td>
                        <td className="py-2 pr-3">
                          <span
                            className={cn(
                              'rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
                              variable.required
                                ? 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                : 'border-muted-foreground/20 bg-muted/40 text-muted-foreground',
                            )}
                          >
                            {variable.required ? 'Yes' : 'Optional'}
                          </span>
                        </td>
                        <td className="py-2 text-muted-foreground">{variable.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section
              id="troubleshooting"
              title="Troubleshooting"
              intro="Quick fixes for the most common issues."
            >
              <div className="space-y-2">
                {[
                  {
                    q: 'I get 401 Unauthorized',
                    a: 'Sign in and confirm your session is active. Check that NEXTAUTH_URL matches the URL you use and that NEXTAUTH_SECRET is consistent across restarts.',
                  },
                  {
                    q: 'Agents fail or return errors',
                    a: 'Configure a provider key in Settings → AI Providers, then verify the model and base URL. Try a different model if a provider is unavailable.',
                  },
                  {
                    q: 'Database errors',
                    a: 'Ensure PostgreSQL is running and DATABASE_URL is correct. Run npx prisma generate and npx prisma db push.',
                  },
                  {
                    q: 'Neural voice is unavailable',
                    a: 'Add an OpenAI or Groq key. Without one, the app falls back to the browser voice automatically.',
                  },
                  {
                    q: 'Real-time updates do not arrive',
                    a: 'Check that Redis and the Yjs server are running, then reload and reconnect. Confirm the socket URL and CORS settings.',
                  },
                  {
                    q: 'Build fails to fetch fonts',
                    a: 'The app uses system fonts so builds work offline. If you switched fonts, ensure the font files are local or cached.',
                  },
                ].map(item => (
                  <details key={item.q} className="group rounded-2xl border border-border/70 bg-card/40 px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium">
                      <CircleHelp className="h-4 w-4 shrink-0 text-muted-foreground" />
                      {item.q}
                      <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
                    </summary>
                    <p className="mt-2 pl-6 text-sm text-muted-foreground">{item.a}</p>
                  </details>
                ))}
              </div>
            </Section>

            <Section
              id="roadmap"
              title="Roadmap"
              intro="What is live now, what comes next, and where the platform is heading."
            >
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {[
                  {
                    title: 'Natural neural voice',
                    desc: 'gpt-4o-tts with expressive voices and styles, plus browser fallback.',
                    status: 'Available',
                    tone: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
                  },
                  {
                    title: 'Second brain & search',
                    desc: 'Ingest, ask, search, graph, and export your knowledge.',
                    status: 'Available',
                    tone: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
                  },
                  {
                    title: 'Agent orchestration',
                    desc: 'Specialized agents, tools, and execution tracking.',
                    status: 'Available',
                    tone: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
                  },
                  {
                    title: 'Live presence & typing',
                    desc: 'See who is online and what others are typing in real time.',
                    status: 'Next',
                    tone: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
                  },
                  {
                    title: 'Full collaborative editing',
                    desc: 'Deeper Yjs-based co-editing with live cursors for every artifact type.',
                    status: 'Next',
                    tone: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
                  },
                  {
                    title: 'DB-backed teams & roles',
                    desc: 'Rich memberships, roles, and workspace permissions.',
                    status: 'Next',
                    tone: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
                  },
                  {
                    title: 'Automation workflows',
                    desc: 'Scheduled tasks, webhooks, and multi-step automations.',
                    status: 'Planned',
                    tone: 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300',
                  },
                  {
                    title: 'Observability',
                    desc: 'Agent traces, tool logs, and performance insights.',
                    status: 'Planned',
                    tone: 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300',
                  },
                  {
                    title: 'Native & mobile clients',
                    desc: 'First-class mobile and desktop experiences.',
                    status: 'Planned',
                    tone: 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300',
                  },
                ].map(item => (
                  <div key={item.title} className="rounded-2xl border border-border/70 bg-card/40 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold">{item.title}</h3>
                      <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold', item.tone)}>
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                ))}
              </div>
            </Section>

            <Section
              id="snapshot"
              title="Project Snapshot"
              intro="A live view of the current codebase: pages, API routes, and recent changes."
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Version</p>
                  <p className="mt-1 text-lg font-semibold">{snapshot?.version || '—'}</p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Pages</p>
                  <p className="mt-1 text-lg font-semibold">{snapshotLoading ? '—' : pageCount}</p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">API routes</p>
                  <p className="mt-1 text-lg font-semibold">{snapshotLoading ? '—' : apiCount}</p>
                </div>
                <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Env keys detected</p>
                  <p className="mt-1 text-lg font-semibold">{snapshot?.envKeys.length ?? '—'}</p>
                </div>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-border/70 bg-card/40">
                  <div className="flex items-center justify-between border-b px-4 py-2.5">
                    <h3 className="text-sm font-semibold">Pages</h3>
                    <span className="text-[11px] text-muted-foreground">{snapshot?.pages.length ?? 0}</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-2">
                    {snapshotLoading ? (
                      <p className="p-2 text-sm text-muted-foreground">Loading…</p>
                    ) : (
                      <div className="space-y-1">
                        {(snapshot?.pages || []).map(page => (
                          <div key={page} className="rounded-lg bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                            {page}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-border/70 bg-card/40">
                  <div className="flex items-center justify-between border-b px-4 py-2.5">
                    <h3 className="text-sm font-semibold">API routes</h3>
                    <span className="text-[11px] text-muted-foreground">{snapshot?.apiRoutes.length ?? 0}</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-2">
                    {snapshotLoading ? (
                      <p className="p-2 text-sm text-muted-foreground">Loading…</p>
                    ) : (
                      <div className="space-y-1">
                        {(snapshot?.apiRoutes || []).map(route => (
                          <div key={route} className="truncate rounded-lg bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                            {route}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border/70 bg-card/40 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Recent changes</h3>
                    <p className="text-xs text-muted-foreground">Detected from the current workspace</p>
                  </div>
                  <button
                    onClick={loadSnapshot}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
                  >
                    <RefreshCw className={cn('h-3 w-3', snapshotLoading && 'animate-spin')} />
                    Refresh
                  </button>
                </div>
                <div className="mt-3 space-y-1.5">
                  {!snapshot || snapshot.recentChanges.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No recent changes detected.</p>
                  ) : (
                    snapshot.recentChanges.slice(0, 10).map(change => (
                      <div
                        key={`${change.path}-${change.mtime}`}
                        className="flex flex-col gap-1 rounded-lg bg-muted/40 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <code className="truncate font-mono text-[11px] text-foreground/80">{change.path}</code>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatRelativeTime(change.mtime)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Section>

            <div className="mt-8 rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 to-violet-500/10 p-6 text-center md:p-10">
              <h2 className="text-2xl font-bold tracking-tight">Ready to build?</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                Open your workspace, start a chat, or create your first artifact. Everything is connected.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  onClick={() => go('chats')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <MessageSquare className="h-4 w-4" />
                  Open chats
                </button>
                <button
                  onClick={() => go('artifacts')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
                >
                  <FileText className="h-4 w-4" />
                  Artifacts
                </button>
                <button
                  onClick={() => go('agents')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
                >
                  <Bot className="h-4 w-4" />
                  Agents
                </button>
              </div>
            </div>

            <footer className="pt-6 text-center text-[11px] text-muted-foreground">
              Teamily AI documentation · Built for AI-native collaboration
            </footer>
          </div>
        </main>

        <aside className="hidden w-56 shrink-0 border-l 2xl:block">
          <div className="sticky top-0 max-h-full overflow-y-auto p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">On this page</p>
            <nav className="mt-2 space-y-0.5">
              {SECTIONS.map(section => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={event => {
                    event.preventDefault();
                    scrollToSection(section.id);
                  }}
                  className={cn(
                    'block rounded-lg px-2 py-1 text-xs transition-colors',
                    active === section.id
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  {section.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 space-y-2">
              <button
                onClick={copyPageLink}
                className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors hover:bg-accent"
              >
                <span className="inline-flex items-center gap-1.5">
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Code2 className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Link copied' : 'Copy link'}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
              </button>
              <button
                onClick={() => scrollToSection('troubleshooting')}
                className="flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors hover:bg-accent"
              >
                <CircleHelp className="h-3.5 w-3.5" />
                Need help?
              </button>
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Docs are generated from the live project. Refresh the snapshot to pick up the latest routes and changes.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <div className="shrink-0 border-t md:hidden">
        <div className="flex gap-1 overflow-x-auto p-2">
          {SECTIONS.map(section => (
            <button
              key={section.id}
              onClick={() => scrollToSection(section.id)}
              className={cn(
                'shrink-0 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                active === section.id
                  ? 'bg-primary/10 font-medium text-primary'
                  : 'text-muted-foreground hover:bg-accent',
              )}
            >
              {section.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}