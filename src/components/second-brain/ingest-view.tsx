'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Zap, Sparkles, Link2, FileText, Upload, Loader2, Check, CheckCircle2,
  AlertCircle, Globe, Clock, Tag, ArrowRight, X, RefreshCw, Inbox, Layers,
  ListChecks, ExternalLink, Play, Square, FileUp, Plus, Eye,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type SourceCard, type Concept, type AIStatus, type NotifyFn,
  apiJson, domainBadgeStyle, isSourceUnprocessed, parseTakeaways, timeAgo, SOURCE_TYPES,
} from './types';

interface IngestMeta {
  modeUsed: string;
  model: string;
  provider: string;
  notice: string | null;
  createdCount: number;
  linkedCount: number;
  durationMs: number;
}

interface IngestResponse {
  source: { id: string; title: string; status: string; summary?: string | null };
  concepts: Concept[];
  extraction: {
    summary: string;
    keyTakeaways: string[];
    tags: string[];
    domains: string[];
  };
  meta: IngestMeta;
}

interface IngestViewProps {
  sources: SourceCard[];
  aiStatus: AIStatus | null;
  initialSourceId?: string | null;
  onInitialSourceHandled?: () => void;
  onOpenSource: (id: string) => void;
  onOpenConcept: (id: string) => void;
  onGoToSources: () => void;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}

interface QueuedFile {
  name: string;
  content: string;
}

interface BatchFileResult {
  name: string;
  ok: boolean;
  detail: string;
  sourceId?: string;
}

export function IngestView({
  sources,
  aiStatus,
  initialSourceId,
  onInitialSourceHandled,
  onOpenSource,
  onOpenConcept,
  onGoToSources,
  onRefresh,
  onNotify,
}: IngestViewProps) {
  const [inputTab, setInputTab] = useState<'paste' | 'url' | 'files'>('paste');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState('note');
  const [author, setAuthor] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [domainsInput, setDomainsInput] = useState('');
  const [depth, setDepth] = useState<'standard' | 'detailed'>('standard');
  const [mode, setMode] = useState<'ai' | 'instant'>('ai');
  const [model, setModel] = useState('');

  const [loadedSourceId, setLoadedSourceId] = useState<string | null>(null);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlPreview, setUrlPreview] = useState<{ title: string; chars: number; snippet: string } | null>(null);

  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [readingFiles, setReadingFiles] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [result, setResult] = useState<IngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [batchResults, setBatchResults] = useState<BatchFileResult[]>([]);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [queueBusy, setQueueBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Initialize default model from AI status
  useEffect(() => {
    if (!model && aiStatus?.defaults.extractModel) setModel(aiStatus.defaults.extractModel);
  }, [aiStatus, model]);

  // Elapsed timer during processing
  useEffect(() => {
    if (!processing) return;
    setElapsedSec(0);
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [processing]);

  // Load an existing source when requested from Sources / Drawer
  useEffect(() => {
    if (!initialSourceId) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await apiJson<{
          id: string; title: string; type: string; author: string | null; url: string | null;
          content: string; tags: string[]; domains: string[];
        }>(`/api/second-brain/sources/${initialSourceId}`);
        if (cancelled) return;
        setTitle(s.title);
        setContent(s.content || '');
        setType(s.type || 'note');
        setAuthor(s.author || '');
        setUrl(s.url || '');
        setTagsInput((s.tags || []).join(', '));
        setDomainsInput((s.domains || []).join(', '));
        setLoadedSourceId(s.id);
        setInputTab('paste');
        setResult(null);
        setError(null);
        setUrlPreview(null);
      } catch (err) {
        if (!cancelled) onNotify(err instanceof Error ? err.message : 'Could not load source', 'error');
      } finally {
        if (!cancelled) onInitialSourceHandled?.();
      }
    })();
    return () => { cancelled = true; };
  }, [initialSourceId, onInitialSourceHandled, onNotify]);

  const parseTags = (raw: string) => raw.split(',').map((t) => t.trim()).filter(Boolean);

  const handleFetchUrlPreview = async () => {
    if (!url.trim()) return;
    setFetchingUrl(true);
    setError(null);
    try {
      const res = await apiJson<{ title: string; text: string; chars: number }>('/api/second-brain/fetch-url', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
      });
      setContent(res.text);
      if (!title.trim()) setTitle(res.title);
      setType('article');
      setUrlPreview({
        title: res.title,
        chars: res.chars,
        snippet: res.text.replace(/\s+/g, ' ').slice(0, 320),
      });
      onNotify(`Fetched ${res.chars.toLocaleString()} characters from URL`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch URL');
      onNotify(err instanceof Error ? err.message : 'Could not fetch URL', 'error');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    setReadingFiles(true);
    try {
      const next: QueuedFile[] = [];
      for (const f of Array.from(fileList).slice(0, 20)) {
        if (f.size > 5 * 1024 * 1024) {
          onNotify(`${f.name}: skipped (over 5 MB)`, 'error');
          continue;
        }
        const text = await f.text();
        next.push({ name: f.name, content: text });
      }
      setFiles((prev) => [...prev, ...next]);
      setInputTab('files');
      if (next.length === 1 && !title.trim()) {
        setTitle(next[0].name.replace(/\.(md|markdown|txt)$/i, ''));
      }
      onNotify(`Loaded ${next.length} file${next.length === 1 ? '' : 's'} ready to ingest`, 'success');
    } catch {
      onNotify('Could not read selected file(s)', 'error');
    } finally {
      setReadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runIngest = async (modeOverride?: 'ai' | 'instant') => {
    const effectiveMode = modeOverride || mode;
    if (!content.trim() && !url.trim()) {
      onNotify('Paste some text or enter a URL to ingest', 'info');
      return;
    }
    if (effectiveMode === 'ai' && depth === 'detailed' && !aiStatus?.ollama.available && !aiStatus?.cloudProviders?.length) {
      // Still allowed — server falls back gracefully
    }

    setProcessing(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        content,
        type,
        author: author.trim(),
        tags: parseTags(tagsInput),
        domains: parseTags(domainsInput),
        depth,
        mode: effectiveMode,
        model: effectiveMode === 'ai' ? model || undefined : undefined,
      };
      if (url.trim()) payload.url = url.trim();
      if (loadedSourceId) payload.sourceId = loadedSourceId;

      const res = await apiJson<IngestResponse>('/api/second-brain/ingest', {
        method: 'POST',
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      setResult(res);
      setLoadedSourceId(res.source.id);
      await onRefresh();
      onNotify(
        `Ingest complete: ${res.meta.createdCount} new + ${res.meta.linkedCount} linked concepts`,
        'success',
      );
    } catch (err) {
      if (controller.signal.aborted) {
        onNotify('Cancelled client wait — server may finish processing in background.', 'info');
        setTimeout(() => void onRefresh(), 5000);
      } else {
        const msg = err instanceof Error ? err.message : 'Ingest failed';
        setError(msg);
        onNotify(msg, 'error');
        await onRefresh();
      }
    } finally {
      setProcessing(false);
    }
  };

  const resetForNext = () => {
    setTitle('');
    setContent('');
    setUrl('');
    setTagsInput('');
    setDomainsInput('');
    setAuthor('');
    setType('note');
    setLoadedSourceId(null);
    setUrlPreview(null);
    setResult(null);
    setError(null);
  };

  const runFilesBatch = async (batchMode: 'ai' | 'instant') => {
    if (!files.length || batchRunning) return;
    setBatchRunning(true);
    setBatchResults([]);
    const controller = new AbortController();
    batchAbortRef.current = controller;
    const results: BatchFileResult[] = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setBatchProgress({ done: i, total: files.length, current: f.name });
      try {
        const res = await apiJson<IngestResponse>('/api/second-brain/ingest', {
          method: 'POST',
          body: JSON.stringify({
            title: f.name.replace(/\.(md|markdown|txt)$/i, '').slice(0, 140),
            content: f.content,
            type: f.name.endsWith('.md') ? 'note' : 'note',
            tags: parseTags(tagsInput),
            domains: parseTags(domainsInput),
            mode: batchMode,
            depth,
            model: batchMode === 'ai' ? model || undefined : undefined,
          }),
          signal: controller.signal,
        });
        results.push({
          name: f.name,
          ok: true,
          detail: `${res.meta.createdCount} new + ${res.meta.linkedCount} linked concepts`,
          sourceId: res.source.id,
        });
      } catch (err) {
        results.push({ name: f.name, ok: false, detail: err instanceof Error ? err.message : 'Failed' });
      }
      setBatchResults([...results]);
      await onRefresh();
      if (controller.signal.aborted) break;
    }

    setBatchProgress(null);
    setBatchRunning(false);
    onNotify(`Finished processing ${results.filter((r) => r.ok).length} of ${files.length} files`, 'success');
  };

  const runInboxQueue = async (queueMode: 'ai' | 'instant') => {
    const inboxSources = sources.filter((s) => isSourceUnprocessed(s) && s.status !== 'error');
    if (!inboxSources.length || queueBusy) return;
    setQueueBusy(true);
    const controller = new AbortController();
    batchAbortRef.current = controller;
    let done = 0;
    for (const s of inboxSources.slice(0, 20)) {
      setBatchProgress({ done, total: Math.min(20, inboxSources.length), current: s.title });
      try {
        await apiJson('/api/second-brain/ingest', {
          method: 'POST',
          body: JSON.stringify({ sourceId: s.id, mode: queueMode, model: queueMode === 'ai' ? model || undefined : undefined }),
          signal: controller.signal,
        });
        done++;
      } catch {
        if (controller.signal.aborted) break;
      }
      await onRefresh();
      if (controller.signal.aborted) break;
    }
    setBatchProgress(null);
    setQueueBusy(false);
    await onRefresh();
    onNotify(`Inbox run complete: processed ${done} source${done === 1 ? '' : 's'}`, 'success');
  };

  const inboxSources = sources.filter((s) => isSourceUnprocessed(s));

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" /> Ingest Workbench
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Turn raw text, URLs, and Markdown files into summaries, key takeaways, and interconnected Wiki concepts.
          </p>
        </div>
        {(title || content || url || result) && (
          <button onClick={resetForNext} disabled={processing} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50">
            <Plus className="h-3.5 w-3.5" /> New clean form
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT: Input form */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-4">
            {/* Input method tabs */}
            <div className="flex items-center rounded-xl border border-border bg-muted/40 p-1 text-xs">
              {([
                { id: 'paste', label: 'Paste text', icon: FileText },
                { id: 'url', label: 'Fetch URL', icon: Globe },
                { id: 'files', label: `Files${files.length ? ` (${files.length})` : ''}`, icon: FileUp },
              ] as const).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setInputTab(t.id)}
                    className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition-colors', inputTab === t.id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                  >
                    <Icon className="h-3.5 w-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            {loadedSourceId && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/5 px-3 py-2 text-[11px] text-sky-800 dark:text-sky-200">
                <span className="truncate">Updating existing source: <strong>{title || loadedSourceId}</strong></span>
                <button
                  onClick={() => setLoadedSourceId(null)}
                  className="shrink-0 font-semibold text-sky-700 underline hover:text-sky-900 dark:text-sky-300"
                  title="Save as a brand new source instead of updating"
                >
                  Save as copy
                </button>
              </div>
            )}

            {inputTab === 'url' && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Source URL</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={url}
                      onChange={(e) => { setUrl(e.target.value); setUrlPreview(null); }}
                      placeholder="https://example.com/article"
                      className="w-full rounded-xl border border-border bg-background py-2 pl-8 pr-2.5 text-xs"
                    />
                  </div>
                  <button
                    onClick={() => void handleFetchUrlPreview()}
                    disabled={fetchingUrl || !url.trim()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
                  >
                    {fetchingUrl ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                    Fetch
                  </button>
                </div>
                {urlPreview && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-emerald-700 dark:text-emerald-300">
                      <span className="truncate">{urlPreview.title}</span>
                      <span className="ml-2 shrink-0 text-[10px] font-medium">{urlPreview.chars.toLocaleString()} chars</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{urlPreview.snippet}</p>
                  </div>
                )}
              </div>
            )}

            {inputTab === 'files' && (
              <div className="space-y-3">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); void handleFilesSelected(e.dataTransfer.files); }}
                  className="rounded-xl border-2 border-dashed border-border bg-muted/20 p-5 text-center transition-colors hover:border-primary/40"
                >
                  <FileUp className="mx-auto h-6 w-6 text-muted-foreground" />
                  <p className="mt-2 text-xs font-medium">Drop .md or .txt files here</p>
                  <p className="text-[11px] text-muted-foreground">Each file becomes its own source. Up to 20 at once.</p>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={readingFiles}
                    className="mt-3 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    {readingFiles ? 'Reading…' : 'Choose files'}
                  </button>
                </div>
                {files.length > 0 && (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {files.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="flex items-center justify-between rounded-lg border border-border/70 bg-background px-2.5 py-1.5 text-xs">
                        <div className="min-w-0">
                          <div className="truncate font-medium">{f.name}</div>
                          <div className="text-[10px] text-muted-foreground">{f.content.length.toLocaleString()} chars</div>
                        </div>
                        <button onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))} disabled={batchRunning} className="rounded p-1 text-muted-foreground hover:text-destructive">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {files.length > 0 && !batchRunning && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button onClick={() => void runFilesBatch('instant')} className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-600">
                          <Zap className="h-3 w-3" /> Ingest all (Instant)
                        </button>
                        <button onClick={() => void runFilesBatch('ai')} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90">
                          <Sparkles className="h-3 w-3" /> Ingest all (AI)
                        </button>
                        <button onClick={() => setFiles([])} className="ml-auto text-[11px] text-muted-foreground hover:text-foreground">Clear list</button>
                      </div>
                    )}
                  </div>
                )}
                {batchProgress && batchRunning && (
                  <div className="rounded-lg bg-sky-500/10 p-2 text-[11px] text-sky-800 dark:text-sky-200">
                    <div className="flex justify-between"><span>File {batchProgress.done + 1} of {batchProgress.total}</span>
                      <button onClick={() => batchAbortRef.current?.abort()} className="font-semibold underline">Stop</button>
                    </div>
                    <p className="mt-0.5 truncate font-medium">{batchProgress.current}</p>
                  </div>
                )}
                {batchResults.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-border/70 p-2 text-[11px] max-h-36 overflow-y-auto">
                    {batchResults.map((r, i) => (
                      <div key={i} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{r.name}</span>
                        {r.ok ? (
                          <button onClick={() => r.sourceId && onOpenSource(r.sourceId)} className="shrink-0 text-emerald-600 hover:underline">{r.detail}</button>
                        ) : (
                          <span className="shrink-0 text-destructive">{r.detail}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {inputTab !== 'files' && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Title <span className="font-normal">(auto if blank)</span></label>
                    <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto-detected from first heading" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Type</label>
                    <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-xl border border-border bg-background px-2 py-2 text-xs">
                      {SOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Author (optional)</label>
                  <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author or publication" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs" />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-muted-foreground">
                      {inputTab === 'url' ? 'Fetched content (editable)' : 'Content'}
                    </label>
                    <span className="text-[10px] text-muted-foreground">{content.length.toLocaleString()} chars · ~{Math.max(1, Math.round(content.split(/\s+/).length / 200))} min read</span>
                  </div>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={inputTab === 'url' ? 5 : 9}
                    placeholder={inputTab === 'url' ? 'Click Fetch above to preview URL text, or leave blank and Process directly from URL…' : 'Paste an article, transcript, book notes, or rough thoughts here…'}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Tags</label>
                    <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="tag1, tag2" className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">Domains</label>
                    <input value={domainsInput} onChange={(e) => setDomainsInput(e.target.value)} placeholder="learning, systems" className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs" />
                  </div>
                </div>
              </>
            )}

            <input ref={fileInputRef} type="file" multiple accept=".txt,.md,.markdown,.csv,.json,text/plain" className="hidden" onChange={(e) => void handleFilesSelected(e.target.files)} />

            {/* Extraction settings (for paste/url modes) */}
            {inputTab !== 'files' && (
              <div className="space-y-3 border-t border-border/70 pt-3">
                <div className="text-xs font-semibold text-foreground">Extraction mode</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setMode('instant')}
                    disabled={processing}
                    className={cn('rounded-xl border p-3 text-left transition-all', mode === 'instant' ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30' : 'border-border hover:bg-muted/40')}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground"><Zap className="h-3.5 w-3.5 text-amber-500" /> Instant</div>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">Embeddings + NLP extractive summary. Under 2 seconds, no LLM needed.</p>
                  </button>
                  <button
                    onClick={() => setMode('ai')}
                    disabled={processing}
                    className={cn('rounded-xl border p-3 text-left transition-all', mode === 'ai' ? 'border-primary bg-primary/10 ring-1 ring-primary/30' : 'border-border hover:bg-muted/40')}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground"><Sparkles className="h-3.5 w-3.5 text-primary" /> AI (LLM)</div>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">Richer atomic concepts via local Ollama. Auto-fallback if slow.</p>
                  </button>
                </div>

                {mode === 'ai' && (
                  <div className="space-y-2.5 rounded-xl bg-muted/30 p-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Ollama model</label>
                      <select value={model} onChange={(e) => setModel(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs">
                        {(aiStatus?.ollama.chatModels?.length ? aiStatus.ollama.chatModels : model ? [model] : []).map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                        {!model && <option value="">Server default</option>}
                      </select>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Extraction depth</span>
                      <div className="flex rounded-lg border border-border bg-background p-0.5">
                        {(['standard', 'detailed'] as const).map((d) => (
                          <button key={d} onClick={() => setDepth(d)} className={cn('rounded-md px-2.5 py-1 text-[11px] font-medium capitalize', depth === d ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>
                            {d === 'standard' ? 'Standard' : 'Deep'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      Runs models sequentially and unloads idle chat models automatically so RAM stays safe. Expect ~20–90s on CPU.
                    </p>
                  </div>
                )}
              </div>
            )}

            {inputTab !== 'files' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void runIngest()}
                    disabled={processing || (!content.trim() && !url.trim())}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 shadow-sm"
                  >
                    {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'ai' ? <Sparkles className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
                    {processing ? `Extracting concepts… ${elapsedSec}s` : 'Process into Second Brain'}
                  </button>
                  {processing ? (
                    <button onClick={() => abortRef.current?.abort()} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2.5 text-xs font-medium hover:bg-muted">
                      <Square className="h-3 w-3 fill-current" /> Cancel
                    </button>
                  ) : mode === 'ai' ? (
                    <button
                      onClick={() => void runIngest('instant')}
                      disabled={!content.trim() && !url.trim()}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                      title="Skip LLM and extract instantly"
                    >
                      <Zap className="h-3.5 w-3.5" /> Instant
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{error}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => void runIngest('instant')} disabled={processing} className="inline-flex items-center gap-1 rounded-lg bg-background border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted">
                    <Zap className="h-3 w-3 text-amber-500" /> Retry with Instant mode
                  </button>
                  <button onClick={() => setError(null)} className="text-[11px] underline">Dismiss</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Results & Inbox queue */}
        <div className="lg:col-span-7 space-y-4">
          {processing && (
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <h3 className="text-sm font-semibold">Extracting knowledge into your vault…</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {mode === 'ai'
                  ? `Running ${model || 'local model'} · ${elapsedSec}s elapsed. If the model is slow or unavailable, Instant extraction kicks in automatically.`
                  : 'Computing semantic embeddings, matching existing concepts, and extracting takeaways…'}
              </p>
              <div className="mx-auto mt-4 h-1.5 max-w-xs overflow-hidden rounded-full bg-primary/15">
                <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
              </div>
            </div>
          )}

          {result && !processing && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">Source processed & woven into graph</h3>
                    <p className="text-xs text-muted-foreground">
                      {result.meta.createdCount} new concept{result.meta.createdCount === 1 ? '' : 's'} · {result.meta.linkedCount} linked existing · {(result.meta.durationMs / 1000).toFixed(1)}s
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-bold', result.meta.modeUsed === 'ai' ? 'bg-primary/10 text-primary' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                    {result.meta.modeUsed === 'ai' ? `AI · ${result.meta.model}` : 'Instant NLP'}
                  </span>
                  <button onClick={() => onOpenSource(result.source.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted">
                    View source <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {result.meta.notice && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <Zap className="h-3.5 w-3.5 shrink-0 mt-0.5" /> <span>{result.meta.notice}</span>
                </div>
              )}

              {result.extraction.summary && (
                <div className="rounded-xl border border-primary/15 bg-primary/5 p-4">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-primary">Summary</div>
                  <p className="text-sm leading-relaxed text-foreground">{result.extraction.summary}</p>
                </div>
              )}

              {result.extraction.keyTakeaways?.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold"><ListChecks className="h-4 w-4 text-emerald-500" /> Key takeaways</div>
                  <ul className="space-y-1.5">
                    {result.extraction.keyTakeaways.map((t, i) => (
                      <li key={i} className="flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs leading-relaxed text-foreground/90">
                        <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-500" /> <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(result.extraction.domains || []).map((d) => (
                  <span key={`d-${d}`} className="rounded-full border px-2 py-0.5 text-[10px] font-semibold" style={domainBadgeStyle(d)}>{d}</span>
                ))}
                {(result.extraction.tags || []).map((t) => (
                  <span key={`t-${t}`} className="inline-flex items-center gap-0.5 rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"><Tag className="h-2.5 w-2.5" />{t}</span>
                ))}
              </div>

              {result.concepts.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold"><Layers className="h-4 w-4 text-primary" /> Extracted & linked concepts ({result.concepts.length})</span>
                    <span className="text-[10px] text-muted-foreground">Click to open</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {result.concepts.map((c) => {
                      const isNew = Date.now() - new Date(c.createdAt).getTime() < 5 * 60 * 1000 && c.title && !result.meta.notice ? Date.now() - new Date(c.createdAt).getTime() < 120000 : false;
                      return (
                        <button
                          key={c.id}
                          onClick={() => onOpenConcept(c.id)}
                          className="group flex items-start gap-2.5 rounded-xl border border-border/80 bg-background p-3 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.03]"
                        >
                          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--primary)' }} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold group-hover:text-primary">{c.title}</span>
                              <span className={cn('rounded px-1 py-0.5 text-[9px] font-bold uppercase', isNew ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
                                {isNew ? 'New' : c.domain || 'Wiki'}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{c.definition || c.summary || ''}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Inbox processing queue */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Inbox className="h-4 w-4 text-amber-500" /> Unprocessed Inbox Queue
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">{inboxSources.length}</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Captured sources waiting to be distilled into Wiki concepts.</p>
              </div>
              {inboxSources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => void runInboxQueue('instant')}
                    disabled={queueBusy || Boolean(batchRunning)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                  >
                    <Zap className="h-3 w-3" /> Process inbox (Instant)
                  </button>
                  <button
                    onClick={() => void runInboxQueue('ai')}
                    disabled={queueBusy || Boolean(batchRunning)}
                    className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3" /> Process (AI)
                  </button>
                </div>
              )}
            </div>

            {batchProgress && queueBusy && (
              <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-medium"><Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" /> Processing {batchProgress.done + 1} of {batchProgress.total}</span>
                  <button onClick={() => batchAbortRef.current?.abort()} className="text-destructive font-semibold hover:underline">Stop</button>
                </div>
                <p className="truncate text-[11px] text-muted-foreground">{batchProgress.current}</p>
              </div>
            )}

            {inboxSources.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border py-6 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
                <p className="mt-1.5 text-xs font-medium text-foreground">Inbox zero — every source has been processed</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Capture new material via Quick Capture (Ctrl/Cmd+Shift+N) or the form on the left.</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {inboxSources.slice(0, 12).map((s) => (
                  <InboxQueueRow key={s.id} source={s} onOpen={() => onOpenSource(s.id)} onProcessed={() => void onRefresh()} onNotify={onNotify} model={model} />
                ))}
                {inboxSources.length > 12 && (
                  <button onClick={onGoToSources} className="w-full py-1.5 text-center text-xs font-medium text-primary hover:underline">
                    + {inboxSources.length - 12} more in Sources tab →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function InboxQueueRow({ source, onOpen, onProcessed, onNotify, model }: { source: SourceCard; onOpen: () => void; onProcessed: () => void; onNotify: NotifyFn; model: string }) {
  const [busy, setBusy] = useState(false);

  const run = async (m: 'ai' | 'instant') => {
    setBusy(true);
    try {
      const res = await apiJson<IngestResponse>('/api/second-brain/ingest', {
        method: 'POST',
        body: JSON.stringify({ sourceId: source.id, mode: m, model: m === 'ai' ? model || undefined : undefined }),
      });
      onNotify(`Processed "${source.title}": ${res.meta.createdCount} new concepts`, 'success');
      onProcessed();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Processing failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background px-3 py-2">
      <button onClick={onOpen} className="min-w-0 text-left">
        <div className="truncate text-xs font-medium hover:text-primary">{source.title}</div>
        <div className="text-[10px] text-muted-foreground">{source.type} · {timeAgo(source.createdAt)} · {takeawayLabel(source)}</div>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
        ) : (
          <>
            <button onClick={() => void run('instant')} className="rounded-md bg-amber-500/10 p-1.5 text-amber-600 hover:bg-amber-500/20" title="Instant extract">
              <Zap className="h-3 w-3" />
            </button>
            <button onClick={() => void run('ai')} className="rounded-md bg-primary/10 p-1.5 text-primary hover:bg-primary/20" title="AI extract">
              <Sparkles className="h-3 w-3" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function takeawayLabel(s: SourceCard): string {
  return s.keyTakeaways ? `${parseTakeaways(s.keyTakeaways).length} takeaways` : 'no takeaways yet';
}
