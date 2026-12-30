'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Brain,
  Check,
  ChevronRight,
  Clock,
  Command,
  Cpu,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { cn, formatRelativeTime } from '@/lib/utils';

type ChatItem = {
  id: string;
  name?: string | null;
  type?: string;
  updatedAt?: string;
  _count?: { messages?: number };
  messages?: { content?: string }[];
};

type ArtifactItem = {
  id: string;
  title?: string | null;
  type?: string;
  updatedAt?: string;
  _count?: { versions?: number };
};

type AgentItem = {
  id: string;
  name: string;
  type?: string;
  isActive?: boolean;
  _count?: { executions?: number; messages?: number };
};

type MemoryItem = {
  id: string;
  content: string;
  type?: string;
  createdAt?: string;
  importance?: number;
};

type VoiceStatus = {
  neuralTts?: boolean;
  provider?: string | null;
  ttsModel?: string;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0))
    .join('')
    .toUpperCase();
}

function formatType(type?: string) {
  return (type || 'General').toLowerCase().replace(/_/g, ' ');
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  color,
  loading,
  delay,
}: {
  icon: typeof Bot;
  label: string;
  value: string | number;
  hint: string;
  color: string;
  loading: boolean;
  delay: number;
}) {
  return (
    <div
      className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card/70 p-4 shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg motion-safe:animate-slide-up"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br from-white/40 to-transparent opacity-60 dark:from-white/10" />
      <div className="flex items-start justify-between">
        <div className={cn('flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm', color)}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Live
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight">{loading ? '—' : value}</p>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground/70">{hint}</p>
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border/70 bg-card/70 p-5 shadow-sm backdrop-blur md:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DashboardHome({
  onNavigate,
  userName,
}: {
  onNavigate: (view: string, targetId?: string) => void;
  userName?: string;
}) {
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<'chats' | 'artifacts'>('chats');
  const [prompt, setPrompt] = useState('');
  const [now, setNow] = useState<Date | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [chatsRes, artifactsRes, agentsRes, memoryRes, voiceRes] = await Promise.all([
        fetch('/api/chats'),
        fetch('/api/artifacts'),
        fetch('/api/agents'),
        fetch('/api/memory?limit=100'),
        fetch('/api/voice/status'),
      ]);
      if (chatsRes.ok) setChats(await chatsRes.json());
      if (artifactsRes.ok) setArtifacts(await artifactsRes.json());
      if (agentsRes.ok) setAgents(await agentsRes.json());
      if (memoryRes.ok) setMemories(await memoryRes.json());
      if (voiceRes.ok) setVoice(await voiceRes.json());
    } catch {
      // Keep the dashboard usable with whatever data loaded
    } finally {
      setLoading(false);
      setLastUpdated(new Date());
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);


  const displayName = userName?.trim() || 'there';
  const hour = now?.getHours() ?? 12;
  const greeting = now
    ? hour < 12
      ? 'Good morning'
      : hour < 18
        ? 'Good afternoon'
        : 'Good evening'
    : 'Hello';
  const today = now
    ? now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    : '\u00a0';

  const createChat = useCallback(async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New chat', type: 'GROUP' }),
      });
      if (res.ok) {
        const chat = (await res.json()) as ChatItem;
        onNavigate('chats', chat.id);
        return;
      }
    } catch {
      // Fall through to the chats view
    } finally {
      setCreating(false);
    }
    onNavigate('chats');
  }, [onNavigate]);

  useEffect(() => {
    const onNewChat = () => void createChat();
    window.addEventListener('teamily:new-chat', onNewChat);
    return () => window.removeEventListener('teamily:new-chat', onNewChat);
  }, [createChat]);

  const askJarvis = useCallback(
    (message?: string) => {
      const text = message?.trim() || prompt.trim();
      if (!text) return;
      window.dispatchEvent(new CustomEvent('teamily:jarvis-ask', { detail: { message: text } }));
      setPrompt('');
    },
    [prompt],
  );

  const askAgent = (agent: AgentItem) => {
    const role = agent.type ? agent.type.charAt(0).toUpperCase() + agent.type.slice(1) : 'Assistant';
    askJarvis(`Acting as ${agent.name} (${role}), help me with my next task.`);
  };

  const recentChats = useMemo(
    () => [...chats].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()).slice(0, 4),
    [chats],
  );

  const recentArtifacts = useMemo(
    () => [...artifacts].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()).slice(0, 4),
    [artifacts],
  );

  const activeAgents = useMemo(() => agents.filter(agent => agent.isActive !== false), [agents]);

  const memoryItems = useMemo(() => memories.slice(0, 3), [memories]);

  const activity = useMemo(() => {
    const items: {
      key: string;
      type: 'chat' | 'artifact' | 'memory';
      title: string;
      timestamp: string;
      id?: string;
    }[] = [
      ...chats.slice(0, 3).map(chat => ({
        key: `chat-${chat.id}`,
        type: 'chat' as const,
        title: chat.name || 'New chat',
        timestamp: chat.updatedAt || '',
        id: chat.id,
      })),
      ...artifacts.slice(0, 3).map(artifact => ({
        key: `artifact-${artifact.id}`,
        type: 'artifact' as const,
        title: artifact.title || 'Untitled artifact',
        timestamp: artifact.updatedAt || '',
        id: artifact.id,
      })),
      ...memories.slice(0, 3).map(memory => ({
        key: `memory-${memory.id}`,
        type: 'memory' as const,
        title: memory.content || 'Memory',
        timestamp: memory.createdAt || '',
        id: memory.id,
      })),
    ];

    return items
      .filter(item => item.timestamp && !Number.isNaN(new Date(item.timestamp).getTime()))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6);
  }, [chats, artifacts, memories]);

  const openChat = (id: string) => onNavigate('chats', id);
  const openArtifact = (id: string) => onNavigate('artifacts', id);

  const chatPreview = (chat: ChatItem) => {
    const content = chat.messages?.[0]?.content;
    if (!content) return 'No messages yet';
    return String(content).replace(/\s+/g, ' ').slice(0, 90);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight md:text-4xl">
            {greeting}, <span className="bg-gradient-to-r from-primary via-violet-500 to-fuchsia-500 bg-clip-text text-transparent">{displayName}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Here&apos;s what&apos;s happening in your workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('teamily:command-palette'))}
            className="hidden items-center gap-2 rounded-xl border border-border/80 bg-card/70 px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent sm:flex"
          >
            <Search className="h-4 w-4" />
            Search
            <kbd className="ml-2 rounded-md border bg-muted px-1.5 py-0.5 text-[10px] font-medium">⌘K</kbd>
          </button>
          <button
            onClick={load}
            aria-label="Refresh dashboard"
            className="rounded-xl border border-border/80 bg-card/70 p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={createChat}
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            New chat
          </button>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-3xl border border-border/70 bg-gradient-to-br from-primary/15 via-violet-500/10 to-fuchsia-500/10 p-5 shadow-sm backdrop-blur md:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(100,116,139,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.16) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(ellipse at 25% 20%, black, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 25% 20%, black, transparent 70%)',
          }}
        />
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -right-10 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl" />

        <div className="relative grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Workspace live
            </span>
            <h2 className="mt-4 text-2xl font-bold tracking-tight md:text-3xl">What should we build next?</h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground md:text-base">
              Ask Jarvis, run an agent, or pick up where you left off. Your team&apos;s chats, artifacts, and memories are right here.
            </p>

            <form
              onSubmit={event => {
                event.preventDefault();
                askJarvis();
              }}
              className="mt-5 flex items-center gap-2 rounded-2xl border border-border/80 bg-background/85 p-1.5 shadow-lg shadow-primary/5 backdrop-blur focus-within:ring-2 focus-within:ring-primary/30"
            >
              <Search className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                ref={inputRef}
                value={prompt}
                onChange={event => setPrompt(event.target.value)}
                placeholder="Ask Jarvis or type a command…"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground/60"
              />
              <kbd className="hidden rounded-md border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">↵</kbd>
              <button
                type="submit"
                disabled={!prompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4" />
                Ask
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {['Summarize my recent work', 'Draft a project plan', 'Review my code'].map(suggestion => (
                <button
                  key={suggestion}
                  onClick={() => askJarvis(suggestion)}
                  className="rounded-full border border-border/80 bg-background/50 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/40 bg-white/60 p-4 shadow-xl shadow-primary/5 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quick actions</p>
              <Command className="h-4 w-4 text-muted-foreground/60" />
            </div>
            <div className="mt-3 space-y-1">
              <button
                onClick={createChat}
                disabled={creating}
                className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-primary/5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">New chat</span>
                  <span className="block text-[11px] text-muted-foreground">With your team or agents</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </button>
              <button
                onClick={() => onNavigate('artifacts')}
                className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-primary/5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">New artifact</span>
                  <span className="block text-[11px] text-muted-foreground">Docs, code, and more</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-500" />
              </button>
              <button
                onClick={() => {
                  setPrompt('');
                  inputRef.current?.focus();
                }}
                className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-primary/5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Ask Jarvis</span>
                  <span className="block text-[11px] text-muted-foreground">Open the assistant prompt</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-fuchsia-500" />
              </button>
              <button
                onClick={() => onNavigate('brain')}
                className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-primary/5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                  <Brain className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">Second Brain</span>
                  <span className="block text-[11px] text-muted-foreground">Explore your memory</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-500" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon={MessageSquare}
          label="Chats"
          value={chats.length}
          hint={`${chats.filter(chat => chat.type === 'DIRECT').length} direct`}
          color="from-blue-500 to-blue-600"
          loading={loading}
          delay={0}
        />
        <StatCard
          icon={FileText}
          label="Artifacts"
          value={artifacts.length}
          hint={`${artifacts.reduce((sum, artifact) => sum + (artifact._count?.versions ?? 0), 0)} versions`}
          color="from-emerald-500 to-emerald-600"
          loading={loading}
          delay={60}
        />
        <StatCard
          icon={Brain}
          label="Memories"
          value={memories.length}
          hint={memories.length >= 100 ? '100+ loaded' : 'stored insights'}
          color="from-violet-500 to-violet-600"
          loading={loading}
          delay={120}
        />
        <StatCard
          icon={Bot}
          label="Agents"
          value={agents.length}
          hint={`${activeAgents.length} active`}
          color="from-orange-500 to-orange-600"
          loading={loading}
          delay={180}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <Section
          title="Continue where you left off"
          subtitle="Jump back into your latest work"
          action={
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-border/70 bg-muted/40 p-0.5">
                {(['chats', 'artifacts'] as const).map(value => (
                  <button
                    key={value}
                    onClick={() => setTab(value)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      tab === value ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {value === 'chats' ? 'Chats' : 'Artifacts'}
                  </button>
                ))}
              </div>
              <button
                onClick={() => onNavigate(tab === 'chats' ? 'chats' : 'artifacts')}
                className="hidden text-xs font-medium text-primary hover:underline sm:block"
              >
                View all
              </button>
            </div>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map(index => (
                <div key={index} className="h-14 animate-pulse rounded-2xl bg-muted/60" />
              ))}
            </div>
          ) : tab === 'chats' ? (
            recentChats.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No chats yet"
                description="Start a conversation with your team or an agent."
                action={
                  <button
                    onClick={createChat}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New chat
                  </button>
                }
              />
            ) : (
              <div className="space-y-1">
                {recentChats.map(chat => (
                  <button
                    key={chat.id}
                    onClick={() => openChat(chat.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors hover:bg-accent/60"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <MessageSquare className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{chat.name || 'Untitled chat'}</span>
                      <span className="block truncate text-xs text-muted-foreground">{chatPreview(chat)}</span>
                    </span>
                    <span className="hidden text-right sm:block">
                      <span className="block text-[11px] text-muted-foreground">
                        {formatRelativeTime(chat.updatedAt || new Date().toISOString())}
                      </span>
                      <span className="block text-[10px] text-muted-foreground/70">
                        {chat._count?.messages ?? chat.messages?.length ?? 0} messages
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </button>
                ))}
              </div>
            )
          ) : recentArtifacts.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No artifacts yet"
              description="Create a document, snippet, or design to keep your work in one place."
              action={
                <button
                  onClick={() => onNavigate('artifacts')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New artifact
                </button>
              }
            />
          ) : (
            <div className="space-y-1">
              {recentArtifacts.map(artifact => (
                <button
                  key={artifact.id}
                  onClick={() => openArtifact(artifact.id)}
                  className="group flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors hover:bg-accent/60"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{artifact.title || 'Untitled artifact'}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatType(artifact.type)}
                      {artifact._count?.versions ? ` · ${artifact._count.versions} ${artifact._count.versions === 1 ? 'version' : 'versions'}` : ''}
                    </span>
                  </span>
                  <span className="hidden text-right sm:block">
                    <span className="block text-[11px] text-muted-foreground">
                      {formatRelativeTime(artifact.updatedAt || new Date().toISOString())}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </button>
              ))}
            </div>
          )}
        </Section>

        <Section
          title="Your AI team"
          subtitle="Agents that run tools, remember context, and coordinate"
          action={
            <button
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Manage
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map(index => (
                <div key={index} className="h-12 animate-pulse rounded-2xl bg-muted/60" />
              ))}
            </div>
          ) : agents.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="No agents yet"
              description="Create a specialized agent to automate part of your workflow."
              action={
                <button
                  onClick={() => onNavigate('agents')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Create agent
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              }
            />
          ) : (
            <div className="space-y-1">
              {activeAgents.slice(0, 4).map(agent => (
                <div key={agent.id} className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-accent/60">
                  <span className="relative shrink-0">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-violet-500/20 text-xs font-semibold text-primary">
                      {initials(agent.name)}
                    </span>
                    <span
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card',
                        agent.isActive === false ? 'bg-zinc-400' : 'bg-emerald-500',
                      )}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{agent.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatType(agent.type)} · {agent._count?.executions ?? 0} runs
                    </span>
                  </span>
                  <button
                    onClick={() => askAgent(agent)}
                    className="rounded-lg border px-2 py-1 text-[11px] font-medium opacity-100 transition-colors hover:bg-primary hover:text-primary-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  >
                    Ask
                  </button>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Section
          title="Recent activity"
          subtitle="The latest updates across your workspace"
          action={
            <button
              onClick={() => onNavigate('brain')}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Open brain
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map(index => (
                <div key={index} className="h-12 animate-pulse rounded-2xl bg-muted/60" />
              ))}
            </div>
          ) : activity.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="Nothing yet"
              description="Chats, artifacts, and memories will show up here as you work."
            />
          ) : (
            <div className="space-y-1">
              {activity.map(item => {
                const Icon = item.type === 'chat' ? MessageSquare : item.type === 'artifact' ? FileText : Brain;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      if (item.type === 'chat' && item.id) openChat(item.id);
                      else if (item.type === 'artifact' && item.id) openArtifact(item.id);
                      else onNavigate('brain');
                    }}
                    className="group flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-accent/60"
                  >
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        item.type === 'chat' && 'bg-primary/10 text-primary',
                        item.type === 'artifact' && 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
                        item.type === 'memory' && 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.type === 'chat' ? 'Chat updated' : item.type === 'artifact' ? 'Artifact updated' : 'Memory saved'}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Section>

        <Section
          title="Memory insights"
          subtitle="What your team has learned"
          action={
            <button
              onClick={() => onNavigate('brain')}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Explore
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map(index => (
                <div key={index} className="h-16 animate-pulse rounded-2xl bg-muted/60" />
              ))}
            </div>
          ) : memoryItems.length === 0 ? (
            <EmptyState
              icon={Brain}
              title="No memories yet"
              description="Chat with your team and important details will be saved here automatically."
            />
          ) : (
            <div className="space-y-3">
              {memoryItems.map(memory => (
                <button
                  key={memory.id}
                  onClick={() => onNavigate('brain')}
                  className="block w-full rounded-2xl border border-border/60 bg-background/40 p-3 text-left transition-colors hover:border-primary/30 hover:bg-accent/40"
                >
                  <span className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Brain className="h-3.5 w-3.5" />
                    {formatType(memory.type)}
                    <span className="ml-auto normal-case">{formatRelativeTime(memory.createdAt || new Date().toISOString())}</span>
                  </span>
                  <span className="mt-1.5 line-clamp-2 block text-sm text-foreground/85">{memory.content}</span>
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-gradient-to-r from-primary to-violet-500"
                      style={{ width: `${Math.round(Math.min(Math.max(Number(memory.importance) || 0, 0), 1) * 100)}%` }}
                    />
                  </span>
                </button>
              ))}
            </div>
          )}
        </Section>
      </div>

      <Section
        title="Workspace status"
        subtitle="Shortcuts, voice, and data freshness"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <Check className="h-3 w-3" />
            All systems operational
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-border/60 bg-background/40 p-3.5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Command className="h-3.5 w-3.5" />
              Shortcuts
            </p>
            <div className="mt-2 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Command palette</span>
                <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px]">⌘K</kbd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Close palette</span>
                <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px]">Esc</kbd>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/40 p-3.5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Radio className="h-3.5 w-3.5" />
              Voice
            </p>
            <p className="mt-2 text-xs text-foreground/80">
              {voice?.neuralTts
                ? `Neural TTS ready${voice.provider ? ` via ${voice.provider}` : ''}`
                : 'Browser voice ready (free, local)'}
            </p>
            <button
              onClick={() => {
                onNavigate('settings');
                window.dispatchEvent(new CustomEvent('teamily:settings-tab', { detail: { tab: 'voice' } }));
              }}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              Voice settings
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="rounded-2xl border border-border/60 bg-background/40 p-3.5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Cpu className="h-3.5 w-3.5" />
              Data freshness
            </p>
            <p className="mt-2 text-xs text-foreground/80">
              {loading ? 'Loading…' : lastUpdated ? `Updated ${formatRelativeTime(lastUpdated.toISOString())}` : 'Not loaded yet'}
            </p>
            <button
              onClick={load}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
              Refresh
            </button>
          </div>
        </div>
      </Section>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Bot;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}