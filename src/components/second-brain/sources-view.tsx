'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Plus, Search, Trash2, Loader2, Zap, Sparkles, FileText, CheckCircle2,
  AlertCircle, Clock, Link2, ExternalLink, Upload, Square, CheckSquare,
  Check, ChevronRight, X, ListChecks, SlidersHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type SourceCard, type SBLink, type AIStatus, type NotifyFn,
  apiJson, domainBadgeStyle, parseTakeaways, timeAgo, countNodeLinks, isSourceUnprocessed, SOURCE_TYPES,
} from './types';

interface SourcesViewProps {
  sources: SourceCard[];
  links: SBLink[];
  aiStatus: AIStatus | null;
  onOpenSource: (id: string) => void;
  onOpenInIngest: (sourceId: string) => void;
  onQuickCapture: () => void;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}

type StatusTab = 'all' | 'unprocessed' | 'ready' | 'error';

const STATUS_BADGES: Record<string, { label: string; cls: string; icon: 'clock' | 'check' | 'spin' | 'alert' }> = {
  inbox: { label: 'Inbox', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25', icon: 'clock' },
  processing: { label: 'Processing', cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25', icon: 'spin' },
  ready: { label: 'Ready', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25', icon: 'check' },
  error: { label: 'Error', cls: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25', icon: 'alert' },
};

function StatusIcon({ kind }: { kind: 'clock' | 'check' | 'spin' | 'alert' }) {
  if (kind === 'check') return <CheckCircle2 className="h-3 w-3" />;
  if (kind === 'spin') return <Loader2 className="h-3 w-3 animate-spin" />;
  if (kind === 'alert') return <AlertCircle className="h-3 w-3" />;
  return <Clock className="h-3 w-3" />;
}

export function SourcesView({
  sources,
  links,
  aiStatus,
  onOpenSource,
  onOpenInIngest,
  onQuickCapture,
  onRefresh,
  onNotify,
}: SourcesViewProps) {
  const [tab, setTab] = useState<StatusTab>('all');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title' | 'status'>('newest');
  const [processMode, setProcessMode] = useState<'ai' | 'instant'>('instant');
  const [processModel, setProcessModel] = useState('');
  const [inFlightIds, setInFlightIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [confirmItemDelete, setConfirmItemDelete] = useState<string | null>(null);
  const [bulkJob, setBulkJob] = useState<{ total: number; done: number; current: string; mode: string } | null>(null);
  const stopBulkRef = useRef(false);
  const bulkAbortRef = useRef<AbortController | null>(null);

  const counts = useMemo(() => ({
    all: sources.length,
    unprocessed: sources.filter((s) => isSourceUnprocessed(s)).length,
    ready: sources.filter((s) => s.status === 'ready' && s.keyTakeaways).length,
    error: sources.filter((s) => s.status === 'error').length,
  }), [sources]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sources.filter((s) => {
      if (tab === 'unprocessed' && !isSourceUnprocessed(s)) return false;
      if (tab === 'ready' && !(s.status === 'ready' && s.keyTakeaways)) return false;
      if (tab === 'error' && s.status !== 'error') return false;
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;
      if (!q) return true;
      return `${s.title} ${s.author || ''} ${s.summary || ''} ${s.tags.join(' ')} ${(s.domains || []).join(' ')}`.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'status') return a.status.localeCompare(b.status) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return list;
  }, [sources, tab, typeFilter, search, sortBy]);

  const effectiveModel = processModel || aiStatus?.defaults.extractModel || '';

  const processOne = async (sourceId: string, modeOverride?: 'ai' | 'instant'): Promise<boolean> => {
    const mode = modeOverride || processMode;
    setInFlightIds((prev) => new Set(prev).add(sourceId));
    try {
      const res = await apiJson<{
        meta?: { modeUsed: string; model: string; createdCount: number; linkedCount: number; notice?: string | null };
      }>('/api/second-brain/ingest', {
        method: 'POST',
        body: JSON.stringify({
          sourceId,
          mode,
          model: mode === 'ai' ? effectiveModel || undefined : undefined,
          depth: 'standard',
        }),
      });
      const m = res.meta;
      onNotify(
        `Extracted ${m?.createdCount || 0} new + ${m?.linkedCount || 0} linked concepts (${m?.modeUsed === 'instant' ? 'Instant' : m?.model || 'AI'})${m?.notice ? ' — fallback used' : ''}`,
        'success',
      );
      return true;
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Processing failed', 'error');
      return false;
    } finally {
      setInFlightIds((prev) => {
        const next = new Set(prev);
        next.delete(sourceId);
        return next;
      });
      void onRefresh();
    }
  };

  const processBulk = async (targets: SourceCard[], mode: 'ai' | 'instant') => {
    if (!targets.length || bulkJob) return;
    stopBulkRef.current = false;
    const controller = new AbortController();
    bulkAbortRef.current = controller;
    setBulkJob({ total: targets.length, done: 0, current: targets[0].title, mode });

    let succeeded = 0;
    for (let i = 0; i < targets.length; i++) {
      if (stopBulkRef.current) break;
      const s = targets[i];
      setBulkJob({ total: targets.length, done: i, current: s.title, mode });
      setInFlightIds((prev) => new Set(prev).add(s.id));
      try {
        await apiJson('/api/second-brain/ingest', {
          method: 'POST',
          body: JSON.stringify({
            sourceId: s.id,
            mode,
            model: mode === 'ai' ? effectiveModel || undefined : undefined,
            depth: 'standard',
          }),
          signal: controller.signal,
        });
        succeeded++;
      } catch (error) {
        if (controller.signal.aborted) break;
        console.warn('Bulk ingest item failed:', s.title, error);
      } finally {
        setInFlightIds((prev) => {
          const next = new Set(prev);
          next.delete(s.id);
          return next;
        });
      }
      void onRefresh();
    }

    setBulkJob(null);
    setSelectedIds(new Set());
    await onRefresh();
    onNotify(`Processed ${succeeded} of ${targets.length} sources`, succeeded > 0 ? 'success' : 'info');
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    setDeletingBulk(true);
    try {
      await apiJson(`/api/second-brain/sources?ids=${encodeURIComponent([...selectedIds].join(','))}`, { method: 'DELETE' });
      onNotify(`Deleted ${selectedIds.size} source${selectedIds.size === 1 ? '' : 's'}`, 'success');
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Delete failed', 'error');
    } finally {
      setDeletingBulk(false);
    }
  };

  const selectedUnprocessed = sources.filter((s) => selectedIds.has(s.id) && isSourceUnprocessed(s));
  const allVisibleSelected = filtered.length > 0 && filtered.every((s) => selectedIds.has(s.id));

  const tabs: { id: StatusTab; label: string; count: number; dot?: string }[] = [
    { id: 'all', label: 'All sources', count: counts.all },
    { id: 'unprocessed', label: 'Needs processing', count: counts.unprocessed, dot: 'bg-amber-500' },
    { id: 'ready', label: 'Processed', count: counts.ready, dot: 'bg-emerald-500' },
    { id: 'error', label: 'Errors', count: counts.error, dot: counts.error ? 'bg-red-500' : undefined },
  ];

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" /> Sources
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{sources.length}</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Raw articles, notes, and transcripts. Process them into atomic Wiki concepts or keep them as inbox captures.
          </p>
        </div>
        <button onClick={onQuickCapture} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 shadow-sm">
          <Plus className="h-3.5 w-3.5" /> Add source
        </button>
      </div>

      {/* Status tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                tab === t.id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {t.dot && tab !== t.id && <span className={cn('h-2 w-2 rounded-full', t.dot)} />}
              {t.label}
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold', tab === t.id ? 'bg-white/20 text-white' : 'bg-muted text-foreground')}>{t.count}</span>
            </button>
          ))}
        </div>

        {/* Default quick-process mode */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground hidden sm:inline">Quick process:</span>
          <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
            <button
              onClick={() => setProcessMode('ai')}
              className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium', processMode === 'ai' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              <Sparkles className="h-3 w-3" /> AI
            </button>
            <button
              onClick={() => setProcessMode('instant')}
              className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium', processMode === 'instant' ? 'bg-amber-500 text-white' : 'text-muted-foreground hover:text-foreground')}
            >
              <Zap className="h-3 w-3" /> Instant
            </button>
          </div>
          {processMode === 'ai' && (
            <select
              value={effectiveModel}
              onChange={(e) => setProcessModel(e.target.value)}
              className="max-w-[150px] rounded-lg border border-border bg-card px-2 py-1 text-[11px]"
              title="Ollama model for AI extraction"
            >
              {(aiStatus?.ollama.chatModels?.length ? aiStatus.ollama.chatModels : effectiveModel ? [effectiveModel] : []).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              {!effectiveModel && <option value="">Default model</option>}
            </select>
          )}
        </div>
      </div>

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sources by title, author, tag, summary…"
            className="w-full rounded-xl border border-border bg-card py-2 pl-9 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:bg-muted">
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          )}
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-xl border border-border bg-card px-2.5 py-2 text-xs">
          <option value="all">All types</option>
          {SOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="rounded-xl border border-border bg-card px-2.5 py-2 text-xs">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
            <option value="status">By status</option>
          </select>
        </div>
        <button
          onClick={() => setSelectedIds(allVisibleSelected ? new Set() : new Set(filtered.map((s) => s.id)))}
          disabled={!filtered.length}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
        >
          {allVisibleSelected ? <CheckSquare className="h-3.5 w-3.5 text-primary" /> : <Square className="h-3.5 w-3.5" />}
          {allVisibleSelected ? 'Clear selection' : 'Select visible'}
        </button>
      </div>

      {/* Bulk selection toolbar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-foreground">{selectedIds.size} selected</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {selectedUnprocessed.length > 0 && (
              <>
                <button
                  onClick={() => void processBulk(selectedUnprocessed, 'instant')}
                  disabled={Boolean(bulkJob)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  <Zap className="h-3 w-3" /> Process {selectedUnprocessed.length} (Instant)
                </button>
                <button
                  onClick={() => void processBulk(selectedUnprocessed, 'ai')}
                  disabled={Boolean(bulkJob)}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" /> Process {selectedUnprocessed.length} (AI)
                </button>
              </>
            )}
            {confirmBulkDelete ? (
              <div className="flex items-center gap-1">
                <button onClick={() => void handleBulkDelete()} disabled={deletingBulk} className="rounded-lg bg-destructive px-2.5 py-1.5 font-semibold text-destructive-foreground">
                  Confirm delete
                </button>
                <button onClick={() => setConfirmBulkDelete(false)} className="rounded-lg border border-border bg-background px-2 py-1.5">Keep</button>
              </div>
            ) : (
              <button onClick={() => setConfirmBulkDelete(true)} disabled={Boolean(bulkJob)} className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 bg-background px-2.5 py-1.5 font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50">
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            )}
            <button onClick={() => setSelectedIds(new Set())} className="rounded-lg px-2 py-1.5 text-muted-foreground hover:text-foreground">Clear</button>
          </div>
        </div>
      )}

      {/* Bulk job progress */}
      {bulkJob && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
              Processing {bulkJob.done + 1} of {bulkJob.total} ({bulkJob.mode === 'ai' ? 'AI' : 'Instant'})
            </span>
            <button
              onClick={() => { stopBulkRef.current = true; bulkAbortRef.current?.abort(); }}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
            >
              Stop after current
            </button>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${(bulkJob.done / Math.max(1, bulkJob.total)) * 100}%` }} />
          </div>
          <p className="truncate text-[11px] text-muted-foreground">Current: {bulkJob.current}</p>
        </div>
      )}

      {/* Source list */}
      {sources.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Upload className="h-6 w-6" /></div>
          <h3 className="text-sm font-semibold">No sources captured yet</h3>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">Capture a note or URL to your inbox, or paste text in the Ingest tab to extract concepts right away.</p>
          <div className="mt-4 flex gap-2">
            <button onClick={onQuickCapture} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
              <Plus className="h-3.5 w-3.5" /> Capture first source
            </button>
            <button onClick={() => onOpenInIngest('')} className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted">
              Open Ingest workbench
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center">
          <p className="text-sm font-medium text-muted-foreground">
            {tab === 'unprocessed' ? 'Inbox zero! Every source has been processed into concepts.' : 'No sources match this filter.'}
          </p>
          {(search || typeFilter !== 'all' || tab !== 'all') && (
            <button onClick={() => { setSearch(''); setTypeFilter('all'); setTab('all'); }} className="mt-3 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">
              Show all sources
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 pb-6">
          {filtered.map((s) => {
            const badge = STATUS_BADGES[s.status] || STATUS_BADGES.inbox;
            const busy = inFlightIds.has(s.id);
            const stats = countNodeLinks(links, 'SOURCE', s.id);
            const takeaways = parseTakeaways(s.keyTakeaways);
            const isChecked = selectedIds.has(s.id);

            return (
              <div
                key={s.id}
                className={cn(
                  'flex flex-col rounded-2xl border bg-card p-4 transition-all',
                  isChecked ? 'border-primary ring-2 ring-primary/15' : 'border-border/80 hover:border-primary/30 hover:shadow-sm',
                )}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => {
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(s.id)) next.delete(s.id);
                        else next.add(s.id);
                        return next;
                      });
                    }}
                    className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors', isChecked ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-transparent hover:border-primary')}
                    title={isChecked ? 'Deselect' : 'Select'}
                  >
                    <Check className="h-3 w-3" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold', badge.cls)}>
                        <StatusIcon kind={badge.icon} /> {badge.label}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{s.type}</span>
                      {(s.domains || []).slice(0, 2).map((d) => (
                        <span key={d} className="rounded-full border px-1.5 py-0.5 text-[10px] font-medium" style={domainBadgeStyle(d)}>{d}</span>
                      ))}
                    </div>

                    <button onClick={() => onOpenSource(s.id)} className="mt-2 block w-full text-left text-sm font-semibold leading-snug text-foreground hover:text-primary transition-colors">
                      {s.title}
                    </button>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                      {s.author && <span>by {s.author}</span>}
                      <span>{timeAgo(s.createdAt)}</span>
                      <span>· {(s.contentLength || 0).toLocaleString()} chars</span>
                      {s.processedAt && <span>· processed {timeAgo(s.processedAt)}</span>}
                    </div>

                    {s.summary && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{s.summary}</p>
                    )}

                    {takeaways.length > 0 && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <ListChecks className="h-3.5 w-3.5" /> {takeaways.length} key takeaways extracted
                      </div>
                    )}

                    {s.status === 'error' && s.error && (
                      <p className="mt-2 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive line-clamp-2">{s.error}</p>
                    )}

                    {s.tags?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {s.tags.slice(0, 4).map((t) => (
                          <span key={t} className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">#{t}</span>
                        ))}
                        {s.tags.length > 4 && <span className="text-[10px] text-muted-foreground">+{s.tags.length - 4}</span>}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Link2 className="h-3 w-3" /> {stats.total}</span>
                    {s.url && (
                      <a href={s.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-primary hover:underline">
                        <ExternalLink className="h-3 w-3" /> URL
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {busy ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary">
                        <Loader2 className="h-3 w-3 animate-spin" /> Extracting…
                      </span>
                    ) : (
                      <button
                        onClick={() => void processOne(s.id)}
                        disabled={Boolean(bulkJob)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                          isSourceUnprocessed(s)
                            ? processMode === 'ai' ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-amber-500 text-white hover:bg-amber-600'
                            : 'border border-border text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                        title={processMode === 'ai' ? `Extract concepts with ${effectiveModel || 'local AI'}` : 'Extract concepts instantly with embeddings + NLP (<2s)'}
                      >
                        {processMode === 'ai' ? <Sparkles className="h-3 w-3" /> : <Zap className="h-3 w-3" />}
                        {isSourceUnprocessed(s) ? 'Process' : 'Re-process'}
                      </button>
                    )}
                    {isSourceUnprocessed(s) && !busy && processMode === 'ai' && (
                      <button
                        onClick={() => void processOne(s.id, 'instant')}
                        disabled={Boolean(bulkJob)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-2 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 disabled:opacity-50"
                        title="Instant extraction (<2s, no LLM)"
                      >
                        <Zap className="h-3 w-3" />
                      </button>
                    )}

                    <button
                      onClick={() => onOpenInIngest(s.id)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Open in Ingest workbench"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>

                    {confirmItemDelete === s.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={async () => {
                            try {
                              await apiJson(`/api/second-brain/sources/${s.id}`, { method: 'DELETE' });
                              onNotify('Source deleted', 'success');
                              setConfirmItemDelete(null);
                              await onRefresh();
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
                            }
                          }}
                          className="rounded bg-destructive px-2 py-1 text-[11px] font-semibold text-destructive-foreground"
                        >
                          Delete
                        </button>
                        <button onClick={() => setConfirmItemDelete(null)} className="rounded border px-1.5 py-1 text-[11px]">No</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmItemDelete(s.id)}
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Delete source"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
