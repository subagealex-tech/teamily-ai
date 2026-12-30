'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Layers, FileText, FolderKanban, Network, Upload, Sparkles, Inbox,
  Database, CornerDownLeft, Loader2, Zap, ArrowRight, Plus, X, MessageSquare,
  BookOpen, Download,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type SearchResultItem, type NotifyFn, type TabId, type SourceCard,
  apiJson, domainBadgeStyle, PARA_META,
} from './types';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenConcept: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenPara: (id: string) => void;
  onGoToTab: (tab: TabId) => void;
  onQuickCapture: () => void;
  onSeedSample: () => Promise<void>;
  onAskQuestion: (question: string) => void;
}

interface PaletteItem {
  key: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void | Promise<void>;
  badge?: string;
}

export function CommandPalette({
  open,
  onClose,
  onOpenConcept,
  onOpenSource,
  onOpenPara,
  onGoToTab,
  onQuickCapture,
  onSeedSample,
  onAskQuestion,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Reset on open & focus
  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      abortRef.current?.abort();
    }
  }, [open]);

  // Debounced search against server (semantic + keyword)
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiJson<{ results: SearchResultItem[] }>(
          `/api/second-brain/search?q=${encodeURIComponent(query.trim())}&limit=24`,
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setResults(data.results || []);
          setSelectedIndex(0);
        }
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 200 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const runAndClose = useCallback((fn: () => void | Promise<void>) => {
    onClose();
    void fn();
  }, [onClose]);

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hasQuery = Boolean(q);

    const resultItems: PaletteItem[] = results.map((r) => ({
      key: `res-${r.kind}-${r.id}`,
      group: hasQuery ? (r.kind === 'concept' ? 'Concepts' : r.kind === 'source' ? 'Sources' : 'PARA Notes') : 'Recent',
      title: r.title,
      subtitle: r.snippet || (r.category ? PARA_META[r.category]?.label || r.category : r.domain || r.type || ''),
      badge: r.kind === 'concept' ? r.domain || undefined : r.kind === 'para' ? PARA_META[r.category || 'inbox']?.shortLabel : r.type,
      icon: r.kind === 'concept'
        ? <Layers className="h-4 w-4 text-indigo-500" />
        : r.kind === 'source'
          ? <FileText className="h-4 w-4 text-sky-500" />
          : <FolderKanban className="h-4 w-4 text-purple-500" />,
      action: () => {
        if (r.kind === 'concept') onOpenConcept(r.id);
        else if (r.kind === 'source') onOpenSource(r.id);
        else onOpenPara(r.id);
      },
    }));

    const commands: { title: string; subtitle: string; keywords: string; icon: React.ReactNode; action: () => void | Promise<void> }[] = [
      { title: 'Quick Capture', subtitle: 'Save a source or PARA note instantly', keywords: 'new capture add create quick', icon: <Plus className="h-4 w-4 text-emerald-500" />, action: onQuickCapture },
      { title: 'New Wiki Concept', subtitle: 'Write or AI-draft an atomic concept', keywords: 'new create concept wiki add', icon: <Layers className="h-4 w-4 text-indigo-500" />, action: () => onGoToTab('wiki') },
      { title: 'Ingest Text or URL', subtitle: 'Open the extraction workbench', keywords: 'ingest import url extract process', icon: <Upload className="h-4 w-4 text-sky-500" />, action: () => onGoToTab('ingest') },
      { title: 'Open Knowledge Graph', subtitle: 'Interactive 2D / 3D graph view', keywords: 'graph map network visualize 3d', icon: <Network className="h-4 w-4 text-indigo-500" />, action: () => onGoToTab('graph') },
      { title: 'Open PARA Workspace', subtitle: 'Projects, Areas, Resources, Archives', keywords: 'para project area resource archive template', icon: <FolderKanban className="h-4 w-4 text-purple-500" />, action: () => onGoToTab('para') },
      { title: 'Open Vault & Export', subtitle: 'Export ZIP/JSON, import, maintenance, activity', keywords: 'vault export backup import maintenance activity', icon: <Database className="h-4 w-4 text-amber-500" />, action: () => onGoToTab('vault') },
      { title: 'Open Sources Library', subtitle: 'Browse and process raw sources', keywords: 'sources library inbox files articles', icon: <BookOpen className="h-4 w-4 text-sky-500" />, action: () => onGoToTab('sources') },
      { title: 'Load Sample Knowledge Pack', subtitle: 'Add curated mental models & articles', keywords: 'sample demo seed pack examples', icon: <Sparkles className="h-4 w-4 text-amber-500" />, action: onSeedSample },
      { title: 'Export Vault ZIP', subtitle: 'Download Obsidian-ready Markdown archive', keywords: 'export zip download obsidian backup', icon: <Download className="h-4 w-4 text-emerald-500" />, action: () => { window.location.href = '/api/second-brain/export'; } },
    ];

    const commandItems: PaletteItem[] = commands
      .filter((c) => !q || `${c.title} ${c.keywords}`.toLowerCase().includes(q))
      .slice(0, hasQuery ? 4 : 6)
      .map((c) => ({
        key: `cmd-${c.title}`,
        group: 'Commands',
        title: c.title,
        subtitle: c.subtitle,
        icon: c.icon,
        action: c.action,
      }));

    const askItems: PaletteItem[] = hasQuery
      ? [{
          key: `ask-${query}`,
          group: 'Actions',
          title: `Ask Second Brain: "${query.trim()}"`,
          subtitle: 'Synthesize an answer from your concepts and sources',
          icon: <MessageSquare className="h-4 w-4 text-primary" />,
          action: () => onAskQuestion(query.trim()),
        }]
      : [];

    return hasQuery
      ? [...resultItems, ...commandItems, ...askItems]
      : [...commandItems, ...resultItems];
  }, [query, results, onAskQuestion, onQuickCapture, onGoToTab, onSeedSample, onOpenConcept, onOpenSource, onOpenPara]);

  useEffect(() => {
    if (selectedIndex >= items.length) setSelectedIndex(Math.max(0, items.length - 1));
  }, [items.length, selectedIndex]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = items[selectedIndex];
      if (!chosen) return;
      if (loading && query.trim() && chosen.key.startsWith('ask-')) return;
      runAndClose(chosen.action);
    }
  };

  if (!open) return null;

  // Group indices for section headers while keeping flat keyboard navigation
  const renderedGroups: { group: string; start: number; items: { item: PaletteItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    const last = renderedGroups[renderedGroups.length - 1];
    if (last && last.group === item.group) last.items.push({ item, index });
    else renderedGroups.push({ group: item.group, start: index, items: [{ item, index }] });
  });

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/40 px-4 pt-[10vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <Search className="h-4 w-4 text-muted-foreground" />}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            placeholder="Search concepts, sources, PARA notes — or type a command…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button onClick={() => { setQuery(''); inputRef.current?.focus(); }} className="rounded p-1 text-muted-foreground hover:bg-muted">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">ESC</kbd>
        </div>

        <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2">
          {loading && query.trim() && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin text-primary" /> Searching your vault…
            </div>
          )}
          {items.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              {loading ? 'Searching your vault…' : `No matches for "${query}". Try different keywords or ingest new notes.`}
            </div>
          ) : (
            renderedGroups.map((g) => (
              <div key={`${g.group}-${g.start}`} className="mb-2 last:mb-0">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{g.group}</div>
                {g.items.map(({ item, index }) => (
                  <button
                    key={item.key}
                    data-index={index}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => runAndClose(item.action)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                      selectedIndex === index ? 'bg-primary/10 text-foreground' : 'hover:bg-muted/60',
                    )}
                  >
                    <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/60', selectedIndex === index && 'bg-primary/10')}>
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={cn('truncate text-xs font-semibold', selectedIndex === index && 'text-primary')}>{item.title}</div>
                      {item.subtitle && <div className="truncate text-[11px] text-muted-foreground">{item.subtitle}</div>}
                    </div>
                    {item.badge && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{item.badge}</span>
                    )}
                    {selectedIndex === index && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-4 py-2 text-[10px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span><kbd className="rounded border px-1 font-mono">↑↓</kbd> navigate</span>
            <span><kbd className="rounded border px-1 font-mono">↵</kbd> open</span>
            <span><kbd className="rounded border px-1 font-mono">esc</kbd> close</span>
          </div>
          <span>Semantic + keyword search across Wiki, Sources & PARA</span>
        </div>
      </div>
    </div>
  );
}

export interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (destination: 'source' | 'para', id: string) => void;
  onNotify: NotifyFn;
  initialDestination?: 'source' | 'para';
  initialContent?: string;
  initialTitle?: string;
}

export function QuickCaptureModal({
  open,
  onClose,
  onSaved,
  onNotify,
  initialDestination = 'source',
  initialContent = '',
  initialTitle = '',
}: QuickCaptureModalProps) {
  const [destination, setDestination] = useState<'source' | 'para'>(initialDestination);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState('note');
  const [category, setCategory] = useState('inbox');
  const [tags, setTags] = useState('');
  const [processMode, setProcessMode] = useState<'none' | 'instant' | 'ai'>('none');
  const [saving, setSaving] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setDestination(initialDestination);
      setTitle(initialTitle);
      setContent(initialContent);
      setUrl('');
      setType('note');
      setCategory('inbox');
      setTags('');
      setProcessMode('none');
      setSaving(false);
      setTimeout(() => contentRef.current?.focus(), 30);
    }
  }, [open, initialDestination, initialTitle, initialContent]);

  const handleSubmit = async () => {
    if (saving) return;
    if (!content.trim() && !title.trim() && !url.trim()) {
      onNotify('Add some text, a title, or a URL first', 'info');
      contentRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean);
      if (destination === 'source') {
        const created = await apiJson<{ id: string }>('/api/second-brain/sources', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            content: content.trim(),
            url: url.trim() || undefined,
            type,
            tags: tagList,
            status: 'inbox',
          }),
        });

        if (processMode !== 'none') {
          await apiJson('/api/second-brain/ingest', {
            method: 'POST',
            body: JSON.stringify({ sourceId: created.id, mode: processMode, depth: 'standard' }),
          });
          onNotify(processMode === 'instant' ? 'Captured and extracted concepts instantly!' : 'Captured and processed with AI!', 'success');
        } else {
          onNotify('Saved to Sources Inbox', 'success');
        }
        onSaved('source', created.id);
      } else {
        const created = await apiJson<{ id: string }>('/api/para', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || undefined,
            content: content.trim(),
            category,
            tags: tagList,
          }),
        });
        onNotify(`Saved to PARA ${PARA_META[category]?.shortLabel || category}`, 'success');
        onSaved('para', created.id);
      }
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Capture failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!saving) onClose();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={() => !saving && onClose()}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">Quick Capture</h3>
            <kbd className="ml-1 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">Ctrl+Shift+N</kbd>
          </div>
          <button onClick={() => !saving && onClose()} className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Destination */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setDestination('source')}
              disabled={saving}
              className={cn('flex items-center gap-2 rounded-xl border p-3 text-left transition-all', destination === 'source' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/40')}
            >
              <FileText className="h-4 w-4 text-sky-500" />
              <div>
                <div className="text-xs font-semibold">Source Inbox</div>
                <div className="text-[10px] text-muted-foreground">For Wiki distillation</div>
              </div>
            </button>
            <button
              onClick={() => setDestination('para')}
              disabled={saving}
              className={cn('flex items-center gap-2 rounded-xl border p-3 text-left transition-all', destination === 'para' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/40')}
            >
              <FolderKanban className="h-4 w-4 text-purple-500" />
              <div>
                <div className="text-xs font-semibold">PARA Workspace</div>
                <div className="text-[10px] text-muted-foreground">For action & projects</div>
              </div>
            </button>
          </div>

          <div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional — auto-detected from text)"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <textarea
              ref={contentRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={6}
              placeholder="Write a thought, paste a quote, meeting note, or idea… Use [[Concept Name]] to link ideas."
              className="w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {destination === 'source' ? (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Source URL (optional)</label>
                  <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Source type</label>
                  <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
                    {['note', 'article', 'book', 'post', 'video', 'podcast', 'paper'].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className="col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">PARA Folder</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
                    {['inbox', 'project', 'area', 'resource', 'archive'].map((c) => (
                      <option key={c} value={c}>{PARA_META[c].label}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Tags (comma-separated)</label>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ideas, research" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs" />
          </div>

          {destination === 'source' && (
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-muted-foreground">After capturing</label>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {([
                  { id: 'none', label: 'Keep in Inbox', icon: Inbox },
                  { id: 'instant', label: 'Instant extract', icon: Zap },
                  { id: 'ai', label: 'AI extract', icon: Sparkles },
                ] as const).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setProcessMode(opt.id)}
                      className={cn(
                        'inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors',
                        processMode === opt.id ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted',
                      )}
                    >
                      <Icon className="h-3 w-3" /> {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/20 px-5 py-3.5">
          <span className="text-[11px] text-muted-foreground">
            Press <kbd className="rounded border px-1 font-mono">Ctrl+↵</kbd> to save
          </span>
          <div className="flex items-center gap-2">
            <button onClick={() => !saving && onClose()} disabled={saving} className="rounded-xl border border-border px-3.5 py-2 text-xs font-medium hover:bg-muted">
              Cancel
            </button>
            <button
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
              {saving ? (processMode !== 'none' && destination === 'source' ? 'Saving & extracting…' : 'Saving…') : 'Capture'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
