'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Network, Layers, FileText, Upload, MessageSquare, FolderKanban, Database,
  Search, Zap, Loader2, RefreshCw, CheckCircle2, AlertCircle, Info, X, Sparkles, Cpu,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type TabId, type ToastType, type Concept, type SourceCard, type SBLink, type SBEvent,
  type GraphStats, type GraphData, type AIStatus, type NotifyFn, type ParaNoteItem,
  apiJson,
} from './second-brain/types';
import { GraphView } from './second-brain/graph-view';
import { WikiView } from './second-brain/wiki-view';
import { SourcesView } from './second-brain/sources-view';
import { IngestView } from './second-brain/ingest-view';
import { AskView, type AskMessage } from './second-brain/ask-view';
import { VaultView } from './second-brain/vault-view';
import { DetailDrawer } from './second-brain/detail-drawer';
import { CommandPalette, QuickCaptureModal } from './second-brain/command-palette';
import { ParaView } from './para-view';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

const EMPTY_STATS: GraphStats = {
  sources: 0,
  concepts: 0,
  links: 0,
  domains: 0,
  tags: 0,
  processing: 0,
  errors: 0,
  unprocessed: 0,
  para: 0,
};

const TAB_DEFS: { id: TabId; label: string; icon: typeof Network }[] = [
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'wiki', label: 'Wiki', icon: Layers },
  { id: 'sources', label: 'Sources', icon: FileText },
  { id: 'ingest', label: 'Ingest', icon: Upload },
  { id: 'ask', label: 'Ask', icon: MessageSquare },
  { id: 'para', label: 'PARA', icon: FolderKanban },
  { id: 'vault', label: 'Vault', icon: Database },
];

export function SecondBrain() {
  const [tab, setTab] = useState<TabId>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('teamily_sb_tab') as TabId | null;
        if (saved && TAB_DEFS.some((t) => t.id === saved)) return saved;
      } catch { /* ignore */ }
    }
    return 'graph';
  });
  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(() => new Set(['graph', tab]));

  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [sources, setSources] = useState<SourceCard[]>([]);
  const [links, setLinks] = useState<SBLink[]>([]);
  const [events, setEvents] = useState<SBEvent[]>([]);
  const [stats, setStats] = useState<GraphStats>(EMPTY_STATS);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);

  const [loadedOnce, setLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [drawerTarget, setDrawerTarget] = useState<{ kind: 'concept' | 'source'; id: string } | null>(null);
  const [graphSelectedNode, setGraphSelectedNode] = useState<{ kind: 'concept' | 'source'; id: string } | null>(null);

  // Lifted Ask conversation so switching tabs never clears the thread
  const [askMessages, setAskMessages] = useState<AskMessage[]>([]);
  const [askPending, setAskPending] = useState<{ text: string; nonce: number } | null>(null);

  // Cross-tab deep links
  const [ingestSourceId, setIngestSourceId] = useState<string | null>(null);
  const [focusParaId, setFocusParaId] = useState<string | null>(null);

  // Modals
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureDest, setCaptureDest] = useState<'source' | 'para'>('source');

  const resolvingTitlesRef = useRef<Set<string>>(new Set());
  const refreshSeqRef = useRef(0);

  // Memoized notify — stable identity required by DetailDrawer reload & Ingest effects
  const notify = useCallback((message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    const ttl = type === 'error' ? 6500 : type === 'success' ? 3800 : 4200;
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, ttl);
  }, []);

  const refresh = useCallback(async (silent = true) => {
    const seq = ++refreshSeqRef.current;
    if (!silent) setRefreshing(true);
    try {
      const data = await apiJson<GraphData>('/api/second-brain/graph');
      if (seq !== refreshSeqRef.current) return; // ignore stale overlapping responses
      setConcepts(data.concepts || []);
      setSources(data.sources || []);
      setLinks(data.links || []);
      setEvents(data.events || []);
      setStats(data.stats || EMPTY_STATS);
      setLoadedOnce(true);
    } catch (err) {
      if (seq === refreshSeqRef.current) {
        console.warn('Second Brain refresh failed:', err);
        notify(err instanceof Error ? err.message : 'Could not load Second Brain data', 'error');
      }
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoadedOnce(true);
        setRefreshing(false);
      }
    }
  }, [notify]);

  // Stable callback for IngestView prop signature (Promise<void>)
  const refreshIngest = useCallback(async () => {
    await refresh(true);
  }, [refresh]);

  useEffect(() => {
    void refresh(false);
    apiJson<AIStatus>('/api/second-brain/ai-status')
      .then(setAiStatus)
      .catch(() => setAiStatus(null));
  }, [refresh]);

  const switchTab = useCallback((next: TabId) => {
    setTab(next);
    setVisitedTabs((prev) => {
      if (prev.has(next)) return prev;
      const s = new Set(prev);
      s.add(next);
      return s;
    });
    try {
      window.localStorage.setItem('teamily_sb_tab', next);
    } catch { /* ignore */ }
  }, []);

  const openConcept = useCallback((id: string) => {
    setDrawerTarget({ kind: 'concept', id });
  }, []);

  const openSource = useCallback((id: string) => {
    setDrawerTarget({ kind: 'source', id });
  }, []);

  const handleOpenParaById = useCallback((id: string) => {
    setFocusParaId(id);
    switchTab('para');
  }, [switchTab]);

  // Universal [[wikilink]] resolution: concept -> source -> PARA -> create stub concept
  const openByTitle = useCallback((rawTitle: string) => {
    const cleanTitle = rawTitle.split('|')[0].trim();
    if (!cleanTitle) return;

    const lower = cleanTitle.toLowerCase();
    const concept = concepts.find((c) => c.title.toLowerCase() === lower);
    if (concept) {
      openConcept(concept.id);
      return;
    }
    const source = sources.find((s) => s.title.toLowerCase() === lower);
    if (source) {
      openSource(source.id);
      return;
    }

    if (resolvingTitlesRef.current.has(lower)) return;
    resolvingTitlesRef.current.add(lower);

    void (async () => {
      try {
        // Look for a matching PARA note
        try {
          const paraNotes = await apiJson<ParaNoteItem[]>('/api/para');
          const paraMatch = paraNotes.find((n) => n.title.toLowerCase() === lower);
          if (paraMatch) {
            setDrawerTarget(null);
            handleOpenParaById(paraMatch.id);
            return;
          }
        } catch {
          // PARA lookup optional — continue to stub creation
        }

        const created = await apiJson<Concept>('/api/second-brain/concepts', {
          method: 'POST',
          body: JSON.stringify({
            title: cleanTitle.slice(0, 160),
            domain: 'general',
            type: 'concept',
            definition: '',
            body: `> Stub concept created from a [[wikilink]]. Click **Edit** to write its definition and details.`,
          }),
        });
        await refresh(true);
        openConcept(created.id);
        notify(`Created new stub concept "${created.title}"`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not open link target', 'error');
      } finally {
        resolvingTitlesRef.current.delete(lower);
      }
    })();
  }, [concepts, sources, openConcept, openSource, handleOpenParaById, refresh, notify]);

  const handleAskQuestion = useCallback((question: string) => {
    setDrawerTarget(null);
    setAskPending({ text: question, nonce: Date.now() + Math.random() });
    switchTab('ask');
  }, [switchTab]);

  const handleOpenInIngest = useCallback((sourceId: string) => {
    setDrawerTarget(null);
    setIngestSourceId(sourceId || null);
    switchTab('ingest');
  }, [switchTab]);

  const handleOpenConceptFromGraph = useCallback((kind: 'concept' | 'source', id: string) => {
    setGraphSelectedNode({ kind, id });
    if (kind === 'concept') openConcept(id);
    else openSource(id);
  }, [openConcept, openSource]);

  const createLink = useCallback(async (sourceType: string, sourceId: string, targetType: string, targetId: string, relation: string) => {
    await apiJson('/api/second-brain/links', {
      method: 'POST',
      body: JSON.stringify({
        sourceType: sourceType.toUpperCase(),
        sourceId,
        targetType: targetType.toUpperCase(),
        targetId,
        relation: relation || 'related',
      }),
    });
    notify('Connection added to graph', 'success');
    await refresh(true);
  }, [notify, refresh]);

  const updateLink = useCallback(async (linkId: string, relation: string) => {
    await apiJson('/api/second-brain/links', {
      method: 'PATCH',
      body: JSON.stringify({ id: linkId, relation }),
    });
    await refresh(true);
  }, [refresh]);

  const deleteLink = useCallback(async (linkId: string) => {
    await apiJson(`/api/second-brain/links?id=${encodeURIComponent(linkId)}`, { method: 'DELETE' });
    notify('Connection removed', 'info');
    await refresh(true);
  }, [notify, refresh]);

  const seedSample = useCallback(async () => {
    try {
      const res = await apiJson<{ createdConcepts: number; createdSources: number }>('/api/second-brain/maintenance', {
        method: 'POST',
        body: JSON.stringify({ action: 'seed-sample' }),
      });
      await refresh(true);
      notify(`Sample pack loaded: ${res.createdConcepts} new concepts, ${res.createdSources} new sources`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample pack', 'error');
      throw err;
    }
  }, [notify, refresh]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCaptureDest('source');
        setCaptureOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const badgeFor = useMemo<Record<TabId, { text: string; amber?: boolean } | null>>(() => ({
    graph: null,
    wiki: concepts.length ? { text: String(concepts.length) } : null,
    sources: sources.length ? { text: String(sources.length), amber: stats.unprocessed > 0 } : null,
    ingest: stats.unprocessed ? { text: String(stats.unprocessed), amber: true } : null,
    ask: askMessages.length ? { text: String(Math.ceil(askMessages.length / 2)) } : null,
    para: stats.para ? { text: String(stats.para) } : null,
    vault: null,
  }), [concepts.length, sources.length, stats.unprocessed, stats.para, askMessages.length]);

  const openQuickCapture = (dest: 'source' | 'para' = 'source') => {
    setCaptureDest(dest);
    setCaptureOpen(true);
  };

  const handleConsumeParaFocus = useCallback(() => setFocusParaId(null), []);
  const handleConsumeIngestSource = useCallback(() => setIngestSourceId(null), []);
  const handleConsumeAskPending = useCallback(() => setAskPending(null), []);

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
      {/* Top bar */}
      <div className="shrink-0 border-b border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-violet-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">Second Brain</h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Postgres Live
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
                <span>{stats.concepts} concepts · {stats.sources} sources · {stats.links} links</span>
                {refreshing && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* AI status pill */}
            <button
              onClick={() => {
                apiJson<AIStatus>('/api/second-brain/ai-status').then((s) => {
                  setAiStatus(s);
                  notify(
                    s.ollama.available
                      ? `Ollama online: ${s.ollama.chatModels.join(', ') || 'models ready'}`
                      : 'Ollama is offline — Instant extraction and semantic synthesis still work!',
                    s.ollama.available ? 'info' : 'info',
                  );
                }).catch(() => notify('Could not check AI status', 'error'));
              }}
              className={cn(
                'hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                aiStatus?.ollama.available ? 'border-border bg-muted/40 text-foreground hover:bg-muted' : 'border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300',
              )}
              title="Click to re-check local Ollama status"
            >
              <Cpu className="h-3.5 w-3.5" />
              {aiStatus?.ollama.available ? `Ollama · ${aiStatus.defaults.askModel || 'ready'}` : 'Instant / Embeddings mode'}
            </button>

            <button
              onClick={() => void refresh(false)}
              disabled={refreshing}
              className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Refresh vault data"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            </button>

            <button
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search vault…</span>
              <kbd className="hidden lg:inline rounded border border-border bg-muted px-1 py-0.5 text-[10px] font-mono">Ctrl K</kbd>
            </button>

            <button
              onClick={() => openQuickCapture('source')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
              title="Quick Capture (Ctrl+Shift+N)"
            >
              <Zap className="h-3.5 w-3.5" /> Quick Capture
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex items-center gap-1 overflow-x-auto px-3 pb-0 sm:px-4 scrollbar-none">
          {TAB_DEFS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            const badge = badgeFor[t.id];
            return (
              <button
                key={t.id}
                onClick={() => switchTab(t.id)}
                className={cn(
                  'relative flex shrink-0 items-center gap-1.5 rounded-t-xl border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors sm:px-3.5',
                  active
                    ? 'border-primary bg-primary/[0.04] text-primary'
                    : 'border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
                {badge && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-tight',
                      badge.amber
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {badge.text}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content area — lazy-mounted on first visit, kept mounted afterwards so state persists */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {!loadedOnce ? (
          <div className="flex h-full flex-col gap-4 p-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted/50" />)}
            </div>
            <div className="flex-1 animate-pulse rounded-2xl bg-muted/30" />
          </div>
        ) : (
          <>
            {visitedTabs.has('graph') && (
              <div className={cn('absolute inset-0 p-2 sm:p-2.5', tab !== 'graph' && 'hidden')}>
                <GraphView
                  concepts={concepts}
                  sources={sources}
                  links={links}
                  active={tab === 'graph'}
                  selectedNode={graphSelectedNode}
                  onSelectNode={handleOpenConceptFromGraph}
                  onCreateLink={createLink}
                  onUpdateLink={updateLink}
                  onDeleteLink={deleteLink}
                  onNotify={notify}
                  onSeedSample={seedSample}
                />
              </div>
            )}

            {visitedTabs.has('wiki') && (
              <div className={cn('absolute inset-0', tab !== 'wiki' && 'hidden')}>
                <WikiView
                  concepts={concepts}
                  sources={sources}
                  links={links}
                  aiStatus={aiStatus}
                  onOpenConcept={openConcept}
                  onRefresh={refreshIngest}
                  onNotify={notify}
                  onSeedSample={seedSample}
                  onGoToVault={() => switchTab('vault')}
                />
              </div>
            )}

            {visitedTabs.has('sources') && (
              <div className={cn('absolute inset-0', tab !== 'sources' && 'hidden')}>
                <SourcesView
                  sources={sources}
                  links={links}
                  aiStatus={aiStatus}
                  onOpenSource={openSource}
                  onOpenInIngest={handleOpenInIngest}
                  onQuickCapture={() => openQuickCapture('source')}
                  onRefresh={refreshIngest}
                  onNotify={notify}
                />
              </div>
            )}

            {visitedTabs.has('ingest') && (
              <div className={cn('absolute inset-0', tab !== 'ingest' && 'hidden')}>
                <IngestView
                  sources={sources}
                  aiStatus={aiStatus}
                  initialSourceId={ingestSourceId}
                  onInitialSourceHandled={handleConsumeIngestSource}
                  onOpenSource={openSource}
                  onOpenConcept={openConcept}
                  onGoToSources={() => switchTab('sources')}
                  onRefresh={refreshIngest}
                  onNotify={notify}
                />
              </div>
            )}

            {visitedTabs.has('ask') && (
              <div className={cn('absolute inset-0', tab !== 'ask' && 'hidden')}>
                <AskView
                  concepts={concepts}
                  sources={sources}
                  aiStatus={aiStatus}
                  messages={askMessages}
                  setMessages={setAskMessages}
                  pendingQuestion={askPending}
                  onConsumePendingQuestion={handleConsumeAskPending}
                  onOpenConcept={openConcept}
                  onOpenSource={openSource}
                  onOpenByTitle={openByTitle}
                  onRefresh={refreshIngest}
                  onNotify={notify}
                />
              </div>
            )}

            {visitedTabs.has('para') && (
              <div className={cn('absolute inset-0', tab !== 'para' && 'hidden')}>
                <ParaView
                  focusNoteId={focusParaId}
                  onFocusHandled={handleConsumeParaFocus}
                  onOpenConcept={openConcept}
                  onOpenByTitle={openByTitle}
                  onNotesChanged={refreshIngest}
                  onNotify={notify}
                  aiStatus={aiStatus}
                />
              </div>
            )}

            {visitedTabs.has('vault') && (
              <div className={cn('absolute inset-0', tab !== 'vault' && 'hidden')}>
                <VaultView
                  concepts={concepts}
                  sources={sources}
                  links={links}
                  events={events}
                  stats={stats}
                  aiStatus={aiStatus}
                  onOpenConcept={openConcept}
                  onOpenSource={openSource}
                  onGoToTab={switchTab}
                  onRefresh={refreshIngest}
                  onNotify={notify}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Root-mounted overlays — work across every tab */}
      <DetailDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        allConcepts={concepts}
        allSources={sources}
        allLinks={links}
        aiStatus={aiStatus}
        onRefresh={refreshIngest}
        onOpenConcept={openConcept}
        onOpenSource={openSource}
        onOpenByTitle={openByTitle}
        onAskQuestion={handleAskQuestion}
        onOpenInIngest={handleOpenInIngest}
        onNotify={notify}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenConcept={openConcept}
        onOpenSource={openSource}
        onOpenPara={handleOpenParaById}
        onGoToTab={switchTab}
        onQuickCapture={() => openQuickCapture('source')}
        onSeedSample={seedSample}
        onAskQuestion={handleAskQuestion}
      />

      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        initialDestination={captureDest}
        onNotify={notify}
        onSaved={(dest, id) => {
          void refresh(true);
          if (dest === 'para' && tab === 'para') {
            setFocusParaId(id);
          }
        }}
      />

      {/* Toast stack */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2">
        {toasts.map((t) => {
          const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
          return (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs shadow-lg backdrop-blur animate-fade-in',
                t.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-50/95 text-emerald-900 dark:bg-emerald-950/90 dark:text-emerald-100'
                  : t.type === 'error'
                    ? 'border-rose-500/30 bg-rose-50/95 text-rose-900 dark:bg-rose-950/90 dark:text-rose-100'
                    : 'border-border bg-card/95 text-foreground',
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  t.type === 'success' ? 'text-emerald-600' : t.type === 'error' ? 'text-rose-600' : 'text-primary',
                )}
              />
              <p className="flex-1 leading-relaxed">{t.message}</p>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="rounded p-0.5 opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
