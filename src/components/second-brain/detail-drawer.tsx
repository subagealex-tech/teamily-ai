'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  X, Pencil, Trash2, Check, Loader2, Sparkles, Zap, ExternalLink, Link2,
  FileText, Layers, ArrowUpRight, ArrowDownLeft, Plus, Unlink, Wand2, BookOpen,
  Tag, MessageSquare, AlertCircle, ChevronRight, ListChecks, Heading2, Bold, Code,
} from 'lucide-react';
import { renderMarkdown } from '@/lib/markdown-lite';
import { cn } from '@/lib/utils';
import {
  type Concept, type SourceCard, type SBLink, type EnrichedLink, type AIStatus, type LinkSuggestion,
  type NotifyFn, apiJson, domainBadgeStyle, parseTakeaways, timeAgo, CONCEPT_TYPES, SOURCE_TYPES,
} from './types';

interface DetailDrawerProps {
  target: { kind: 'concept' | 'source'; id: string } | null;
  onClose: () => void;
  allConcepts: Concept[];
  allSources: SourceCard[];
  allLinks: SBLink[];
  aiStatus: AIStatus | null;
  onRefresh: () => Promise<void> | void;
  onOpenConcept: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenByTitle: (title: string) => void;
  onAskQuestion?: (question: string) => void;
  onOpenInIngest?: (sourceId: string) => void;
  onNotify: NotifyFn;
}

const RELATION_SUGGESTIONS = [
  'related', 'supports', 'builds on', 'contradicts', 'part of', 'example of',
  'causes', 'contrasts with', 'applies', 'inspired by', 'source',
];

function InsertToolbar({ onInsert, disabled }: { onInsert: (before: string, after?: string, placeholder?: string) => void; disabled?: boolean }) {
  const btn = 'p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors';
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border/70 bg-muted/40 px-2 py-1 rounded-t-lg">
      <button type="button" disabled={disabled} onClick={() => onInsert('**', '**', 'bold text')} className={btn} title="Bold"><Bold className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('## ', '', 'Section heading')} className={btn} title="Heading"><Heading2 className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('- ', '', 'List item')} className={btn} title="Bullet list"><ListChecks className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('- [ ] ', '', 'Task')} className={btn} title="Task checkbox"><Check className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('[[', ']]', 'Concept Title')} className={btn} title="Wikilink"><Link2 className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('`', '`', 'code')} className={btn} title="Inline code"><Code className="h-3.5 w-3.5" /></button>
      <button type="button" disabled={disabled} onClick={() => onInsert('\n> ', '', 'Quote')} className={`${btn} text-[11px] font-semibold px-2`} title="Quote">Quote</button>
      <span className="ml-auto pr-1 text-[10px] text-muted-foreground hidden sm:inline">Markdown + [[wikilinks]]</span>
    </div>
  );
}

export function DetailDrawer({
  target,
  onClose,
  allConcepts,
  allSources,
  aiStatus,
  onRefresh,
  onOpenConcept,
  onOpenSource,
  onOpenByTitle,
  onAskQuestion,
  onOpenInIngest,
  onNotify,
}: DetailDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [concept, setConcept] = useState<Concept | null>(null);
  const [source, setSource] = useState<(SourceCard & { content?: string }) | null>(null);
  const [links, setLinks] = useState<EnrichedLink[]>([]);
  const [unresolved, setUnresolved] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creatingLinkFor, setCreatingLinkFor] = useState<string | null>(null);

  // Concept form state
  const [fTitle, setFTitle] = useState('');
  const [fDefinition, setFDefinition] = useState('');
  const [fBody, setFBody] = useState('');
  const [fDomain, setFDomain] = useState('');
  const [fType, setFType] = useState('concept');
  const [fImportance, setFImportance] = useState(60);
  const [fTags, setFTags] = useState('');
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Source form state
  const [sTitle, setSTitle] = useState('');
  const [sType, setSType] = useState('note');
  const [sAuthor, setSAuthor] = useState('');
  const [sUrl, setSUrl] = useState('');
  const [sSummary, setSSummary] = useState('');
  const [sContent, setSContent] = useState('');
  const [sTags, setSTags] = useState('');
  const [sDomains, setSDomains] = useState('');

  // Connection form
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkTargetKind, setLinkTargetKind] = useState<'concept' | 'source'>('concept');
  const [linkRelation, setLinkRelation] = useState('related');

  // Suggestions
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<(LinkSuggestion & { kind: 'concept' | 'source' })[]>([]);

  // Source processing
  const [processing, setProcessing] = useState(false);
  const [processMode, setProcessMode] = useState<'ai' | 'instant'>('ai');
  const [elapsedSec, setElapsedSec] = useState(0);
  const processAbortRef = useRef<AbortController | null>(null);

  const [showRawContent, setShowRawContent] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [editingRelationValue, setEditingRelationValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const reload = useCallback(async () => {
    if (!target) return;
    setLoading(true);
    try {
      if (target.kind === 'concept') {
        const data = await apiJson<{
          concept: Concept;
          links: EnrichedLink[];
          unresolvedLinks: string[];
        }>(`/api/second-brain/concepts/${target.id}`);
        setConcept(data.concept);
        setSource(null);
        setLinks(data.links || []);
        setUnresolved(data.unresolvedLinks || []);
      } else {
        const data = await apiJson<SourceCard & { content?: string; links: EnrichedLink[] }>(
          `/api/second-brain/sources/${target.id}`,
        );
        setSource(data);
        setConcept(null);
        setLinks(data.links || []);
        setUnresolved([]);
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not load details', 'error');
    } finally {
      setLoading(false);
    }
  }, [target, onNotify]);

  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
    setShowLinkForm(false);
    setShowSuggestions(false);
    setSuggestions([]);
    setShowRawContent(false);
    setEditingLinkId(null);
    setConcept(null);
    setSource(null);
    setLinks([]);
    setUnresolved([]);
    if (target) void reload();
  }, [target, reload]);

  useEffect(() => {
    if (!processing) return;
    setElapsedSec(0);
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [processing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && target) {
        if (editing) setEditing(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, editing, onClose]);

  if (!target) return null;

  const startEditConcept = () => {
    if (!concept) return;
    setFTitle(concept.title);
    setFDefinition(concept.definition || '');
    setFBody(concept.body || '');
    setFDomain(concept.domain || 'general');
    setFType(concept.type || 'concept');
    setFImportance(Math.round((concept.importance || 0.6) * 100));
    setFTags((concept.tags || []).join(', '));
    setEditing(true);
  };

  const startEditSource = () => {
    if (!source) return;
    setSTitle(source.title);
    setSType(source.type || 'note');
    setSAuthor(source.author || '');
    setSUrl(source.url || '');
    setSSummary(source.summary || '');
    setSContent(source.content || '');
    setSTags((source.tags || []).join(', '));
    setSDomains((source.domains || []).join(', '));
    setEditing(true);
  };

  const saveConcept = async () => {
    if (!concept || !fTitle.trim()) return;
    setSaving(true);
    try {
      await apiJson(`/api/second-brain/concepts/${concept.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: fTitle,
          definition: fDefinition,
          body: fBody,
          domain: fDomain || 'general',
          type: fType,
          importance: fImportance / 100,
          tags: fTags.split(',').map((t) => t.trim()).filter(Boolean),
        }),
      });
      onNotify('Concept saved', 'success');
      setEditing(false);
      await reload();
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveSource = async () => {
    if (!source || !sTitle.trim()) return;
    setSaving(true);
    try {
      await apiJson(`/api/second-brain/sources/${source.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: sTitle,
          type: sType,
          author: sAuthor || null,
          url: sUrl || null,
          summary: sSummary,
          content: sContent,
          tags: sTags.split(',').map((t) => t.trim()).filter(Boolean),
          domains: sDomains.split(',').map((t) => t.trim()).filter(Boolean),
        }),
      });
      onNotify('Source saved', 'success');
      setEditing(false);
      await reload();
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const id = target.id;
    const kind = target.kind;
    try {
      await apiJson(kind === 'concept' ? `/api/second-brain/concepts/${id}` : `/api/second-brain/sources/${id}`, {
        method: 'DELETE',
      });
      onNotify(kind === 'concept' ? 'Concept deleted' : 'Source deleted', 'success');
      onClose();
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Delete failed', 'error');
    }
  };

  const handleAddLink = async (otherKind: 'concept' | 'source', otherId: string, relation: string) => {
    if (!target) return;
    setCreatingLinkFor(`${otherKind}:${otherId}`);
    try {
      await apiJson('/api/second-brain/links', {
        method: 'POST',
        body: JSON.stringify({
          sourceType: target.kind.toUpperCase(),
          sourceId: target.id,
          targetType: otherKind.toUpperCase(),
          targetId: otherId,
          relation: relation.trim() || 'related',
        }),
      });
      onNotify('Connection added', 'success');
      await reload();
      await onRefresh();
      if (showSuggestions) void loadSuggestions();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not add link', 'error');
    } finally {
      setCreatingLinkFor(null);
    }
  };

  const handleRemoveLink = async (linkId: string) => {
    try {
      await apiJson(`/api/second-brain/links?id=${encodeURIComponent(linkId)}`, { method: 'DELETE' });
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      onNotify('Connection removed', 'info');
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not remove link', 'error');
    }
  };

  const handleSaveRelation = async (linkId: string) => {
    if (!editingRelationValue.trim()) {
      setEditingLinkId(null);
      return;
    }
    try {
      await apiJson('/api/second-brain/links', {
        method: 'PATCH',
        body: JSON.stringify({ id: linkId, relation: editingRelationValue.trim() }),
      });
      setLinks((prev) => prev.map((l) => (l.id === linkId ? { ...l, relation: editingRelationValue.trim() } : l)));
      setEditingLinkId(null);
      onNotify('Relation updated', 'success');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not update relation', 'error');
    }
  };

  const loadSuggestions = async () => {
    if (!target) return;
    setSuggestionsLoading(true);
    setShowSuggestions(true);
    try {
      const data = await apiJson<{ concepts: LinkSuggestion[]; sources: LinkSuggestion[] }>(
        '/api/second-brain/suggestions',
        {
          method: 'POST',
          body: JSON.stringify({ kind: target.kind, id: target.id, limit: 8 }),
        },
      );
      const combined = [
        ...(data.concepts || []),
        ...(data.sources || []),
      ]
        .filter((s): s is LinkSuggestion & { kind: 'concept' | 'source' } => (s.kind === 'concept' || s.kind === 'source') && !s.alreadyLinked)
        .sort((a, b) => b.percent - a.percent);
      setSuggestions(combined);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not load suggestions', 'error');
    } finally {
      setSuggestionsLoading(false);
    }
  };

  const createFromUnresolved = async (title: string) => {
    try {
      const created = await apiJson<Concept>('/api/second-brain/concepts', {
        method: 'POST',
        body: JSON.stringify({ title, body: `Linked from [[${concept?.title || 'Notes'}]].\n\n`, definition: '' }),
      });
      if (concept) {
        await apiJson('/api/second-brain/links', {
          method: 'POST',
          body: JSON.stringify({
            sourceType: 'CONCEPT',
            sourceId: concept.id,
            targetType: 'CONCEPT',
            targetId: created.id,
            relation: 'wikilink',
          }),
        });
      }
      onNotify(`Created concept "${created.title}"`, 'success');
      await reload();
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not create note', 'error');
    }
  };

  const processSourceInDrawer = async (modeOverride?: 'ai' | 'instant') => {
    if (!source) return;
    const mode = modeOverride || processMode;
    setProcessing(true);
    const controller = new AbortController();
    processAbortRef.current = controller;
    try {
      const res = await apiJson<{
        meta?: { modeUsed: string; model: string; createdCount: number; linkedCount: number; notice?: string | null };
      }>('/api/second-brain/ingest', {
        method: 'POST',
        body: JSON.stringify({
          sourceId: source.id,
          mode,
          model: mode === 'ai' ? aiStatus?.defaults.extractModel || undefined : undefined,
          depth: 'standard',
        }),
        signal: controller.signal,
      });
      const m = res.meta;
      onNotify(
        m?.notice
          ? `Processed with instant fallback: ${m.createdCount} new, ${m.linkedCount} linked`
          : `Processed (${m?.modeUsed === 'ai' ? m.model : 'Instant'}): ${m?.createdCount || 0} new, ${m?.linkedCount || 0} linked concepts`,
        'success',
      );
      await reload();
      await onRefresh();
    } catch (error) {
      if (!controller.signal.aborted) {
        onNotify(error instanceof Error ? error.message : 'Processing failed', 'error');
        await reload();
        await onRefresh();
      } else {
        setTimeout(() => {
          void reload();
          void onRefresh();
        }, 8000);
      }
    } finally {
      setProcessing(false);
    }
  };

  const toggleTask = async (lineIndex: number, checked: boolean) => {
    if (!concept) return;
    const lines = (concept.body || '').split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return;
    lines[lineIndex] = lines[lineIndex].replace(/^(\s*[-*+]\s*)\[([ xX])\]/, `$1[${checked ? 'x' : ' '}]`);
    const newBody = lines.join('\n');
    setConcept({ ...concept, body: newBody });
    try {
      await apiJson(`/api/second-brain/concepts/${concept.id}`, {
        method: 'PUT',
        body: JSON.stringify({ body: newBody }),
      });
    } catch {
      onNotify('Could not save checkbox state', 'error');
      void reload();
    }
  };

  const resolveWikilink = (title: string) => {
    const lower = title.toLowerCase();
    if (allConcepts.some((c) => c.title.toLowerCase() === lower)) return { exists: true, kind: 'concept' };
    if (allSources.some((s) => s.title.toLowerCase() === lower)) return { exists: true, kind: 'source' };
    return { exists: false };
  };

  const insertMarkdown = (before: string, after = '', placeholder = '') => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setFBody((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = fBody.slice(start, end) || placeholder;
    const next = fBody.slice(0, start) + before + selected + after + fBody.slice(end);
    setFBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + before.length + selected.length + after.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const openLinked = (item: EnrichedLink) => {
    if (item.otherType === 'SOURCE') onOpenSource(item.otherId);
    else onOpenConcept(item.otherId);
  };

  const backlinks = links.filter((l) => l.direction === 'incoming');
  const outgoing = links.filter((l) => l.direction === 'outgoing');

  const availableLinkTargets = (() => {
    const q = linkSearch.trim().toLowerCase();
    const existingOther = new Set(links.map((l) => `${l.otherKind}:${l.otherId}`));
    const list: { kind: 'concept' | 'source'; id: string; title: string; sub: string }[] = [];
    if (target.kind !== 'concept') {
      for (const c of allConcepts) {
        if (existingOther.has(`concept:${c.id}`)) continue;
        if (q && !`${c.title} ${c.domain} ${c.tags.join(' ')}`.toLowerCase().includes(q)) continue;
        list.push({ kind: 'concept', id: c.id, title: c.title, sub: c.domain || 'concept' });
      }
    }
    if (target.kind !== 'source') {
      for (const s of allSources) {
        if (existingOther.has(`source:${s.id}`)) continue;
        if (q && !`${s.title} ${s.type} ${s.tags.join(' ')}`.toLowerCase().includes(q)) continue;
        list.push({ kind: 'source', id: s.id, title: s.title, sub: s.type });
      }
    }
    return list.slice(0, 30);
  })();

  const takeaways = parseTakeaways(source?.keyTakeaways);
  const statusMeta: Record<string, { label: string; cls: string }> = {
    inbox: { label: 'Inbox · Unprocessed', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25' },
    processing: { label: 'Processing…', cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25' },
    ready: { label: 'Processed · Ready', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' },
    error: { label: 'Error', cls: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25' },
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3 bg-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {target.kind === 'concept' ? <Layers className="h-3.5 w-3.5 text-primary" /> : <FileText className="h-3.5 w-3.5 text-primary" />}
            <span>{target.kind === 'concept' ? 'Wiki Concept' : 'Source Material'}</span>
            {(loading || saving) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          </div>
          <div className="flex items-center gap-1.5">
            {!editing && (concept || source) && (
              <>
                <button
                  onClick={() => (target.kind === 'concept' ? startEditConcept() : startEditSource())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors"
                >
                  <Pencil className="h-3 w-3" /> Edit
                </button>
                {confirmDelete ? (
                  <div className="flex items-center gap-1">
                    <button onClick={handleDelete} className="rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90">
                      Confirm
                    </button>
                    <button onClick={() => setConfirmDelete(false)} className="rounded-lg border px-2 py-1.5 text-xs hover:bg-muted">
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-lg border border-transparent p-1.5 text-muted-foreground hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </>
            )}
            <button onClick={onClose} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors" title="Close (Esc)">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {!concept && !source && loading && (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin mb-3" />
              <p className="text-sm">Loading note…</p>
            </div>
          )}

          {/* CONCEPT EDIT */}
          {target.kind === 'concept' && concept && editing && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Title</label>
                <input value={fTitle} onChange={(e) => setFTitle(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Domain</label>
                  <input value={fDomain} onChange={(e) => setFDomain(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" placeholder="general" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Type</label>
                  <select value={fType} onChange={(e) => setFType(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                    {CONCEPT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Importance ({fImportance}%)</label>
                  <input type="range" min={0} max={100} value={fImportance} onChange={(e) => setFImportance(Number(e.target.value))} className="mt-2 w-full accent-primary" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Tags (comma-separated)</label>
                <input value={fTags} onChange={(e) => setFTags(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" placeholder="learning, memory, systems" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Definition</label>
                <textarea value={fDefinition} onChange={(e) => setFDefinition(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed" placeholder="One-paragraph crisp definition..." />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Body</label>
                <div className="rounded-lg border border-border overflow-hidden focus-within:ring-2 focus-within:ring-primary/30">
                  <InsertToolbar onInsert={insertMarkdown} />
                  <textarea
                    ref={bodyTextareaRef}
                    value={fBody}
                    onChange={(e) => setFBody(e.target.value)}
                    rows={14}
                    className="w-full bg-background px-3.5 py-3 font-mono text-xs leading-relaxed focus:outline-none"
                    placeholder="Write in markdown. Link ideas with [[Other Concept]]..."
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button onClick={saveConcept} disabled={saving || !fTitle.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save changes
                </button>
                <button onClick={() => setEditing(false)} disabled={saving} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancel</button>
              </div>
            </div>
          )}

          {/* SOURCE EDIT */}
          {target.kind === 'source' && source && editing && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Title</label>
                <input value={sTitle} onChange={(e) => setSTitle(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-lg font-semibold" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Type</label>
                  <select value={sType} onChange={(e) => setSType(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
                    {SOURCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    {!SOURCE_TYPES.includes(sType) && <option value={sType}>{sType}</option>}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Author</label>
                  <input value={sAuthor} onChange={(e) => setSAuthor(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">URL</label>
                <input value={sUrl} onChange={(e) => setSUrl(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" placeholder="https://..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Tags</label>
                  <input value={sTags} onChange={(e) => setSTags(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Domains</label>
                  <input value={sDomains} onChange={(e) => setSDomains(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Summary</label>
                <textarea value={sSummary} onChange={(e) => setSSummary(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Full text ({sContent.length.toLocaleString()} chars)</label>
                <textarea value={sContent} onChange={(e) => setSContent(e.target.value)} rows={12} className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs leading-relaxed" />
              </div>
              <div className="flex items-center gap-2">
                <button onClick={saveSource} disabled={saving || !sTitle.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save source
                </button>
                <button onClick={() => setEditing(false)} disabled={saving} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">Cancel</button>
              </div>
            </div>
          )}

          {/* CONCEPT VIEW */}
          {target.kind === 'concept' && concept && !editing && (
            <>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                  <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={domainBadgeStyle(concept.domain)}>
                    {concept.domain || 'general'}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{concept.type}</span>
                  <span className="text-[11px] text-muted-foreground">Updated {timeAgo(concept.updatedAt)}</span>
                </div>
                <h2 className="text-2xl font-bold leading-tight tracking-tight text-foreground">{concept.title}</h2>
                <div className="mt-2.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>Importance</span>
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((concept.importance || 0.5) * 100)}%` }} />
                  </div>
                  <span>{Math.round((concept.importance || 0.5) * 100)}%</span>
                </div>
              </div>

              {concept.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {concept.tags.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      <Tag className="h-2.5 w-2.5" />{t}
                    </span>
                  ))}
                </div>
              )}

              {concept.definition && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-primary/80">Definition</div>
                  <p className="text-sm leading-relaxed text-foreground">{concept.definition}</p>
                </div>
              )}

              <div className="rounded-xl border border-border/70 bg-background/50 p-4">
                {renderMarkdown(concept.body || '*No body yet — click Edit to write or link ideas.*', {
                  onWikilink: onOpenByTitle,
                  resolveWikilink,
                  onTaskToggle: toggleTask,
                })}
              </div>

              {unresolved.length > 0 && (
                <div className="rounded-xl border border-dashed border-border p-3.5">
                  <div className="mb-2 text-xs font-semibold text-muted-foreground">Unresolved links — create a note in one click</div>
                  <div className="flex flex-wrap gap-2">
                    {unresolved.map((title) => (
                      <button
                        key={title}
                        onClick={() => createFromUnresolved(title)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium hover:border-primary/40 hover:bg-primary/10 hover:text-primary transition-colors"
                      >
                        <Plus className="h-3 w-3" /> {title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* SOURCE VIEW */}
          {target.kind === 'source' && source && !editing && (
            <>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                  <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', statusMeta[source.status]?.cls || statusMeta.inbox.cls)}>
                    {statusMeta[source.status]?.label || source.status}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{source.type}</span>
                  {source.author && <span className="text-xs text-muted-foreground">by {source.author}</span>}
                  <span className="text-[11px] text-muted-foreground">· {timeAgo(source.createdAt)}</span>
                </div>
                <h2 className="text-2xl font-bold leading-tight tracking-tight text-foreground">{source.title}</h2>
                {source.url && (
                  <a href={source.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline break-all">
                    <ExternalLink className="h-3 w-3 shrink-0" /> <span className="truncate max-w-md">{source.url}</span>
                  </a>
                )}
                {source.error && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> <span>{source.error}</span>
                  </div>
                )}
              </div>

              {/* Processing bar */}
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">Extract concepts into Wiki</span>
                  <div className="flex items-center rounded-lg border border-border bg-background p-0.5 text-xs">
                    <button
                      onClick={() => setProcessMode('ai')}
                      disabled={processing}
                      className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors', processMode === 'ai' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                    >
                      <Sparkles className="h-3 w-3" /> AI
                    </button>
                    <button
                      onClick={() => setProcessMode('instant')}
                      disabled={processing}
                      className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors', processMode === 'instant' ? 'bg-amber-500 text-white' : 'text-muted-foreground hover:text-foreground')}
                    >
                      <Zap className="h-3 w-3" /> Instant
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => processSourceInDrawer()}
                    disabled={processing}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                  >
                    {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : processMode === 'ai' ? <Sparkles className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
                    {source.status === 'ready' ? 'Re-process' : 'Process now'}
                  </button>
                  {source.status !== 'ready' && processMode === 'ai' && (
                    <button
                      onClick={() => processSourceInDrawer('instant')}
                      disabled={processing}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                      title="Instant semantic extraction (<2s, no LLM)"
                    >
                      <Zap className="h-3 w-3" /> Instant now
                    </button>
                  )}
                  {onOpenInIngest && (
                    <button
                      onClick={() => onOpenInIngest(source.id)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
                    >
                      Open in Ingest <ChevronRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
                {processing && (
                  <div className="flex items-center justify-between rounded-lg bg-background/80 px-3 py-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      {processMode === 'ai' ? `Running ${aiStatus?.defaults.extractModel || 'local LLM'}… ${elapsedSec}s elapsed` : 'Running instant semantic extraction…'}
                    </span>
                    {processMode === 'ai' && (
                      <button onClick={() => processAbortRef.current?.abort()} className="font-medium text-destructive hover:underline">Cancel</button>
                    )}
                  </div>
                )}
                {processMode === 'ai' && !processing && (
                  <p className="text-[11px] text-muted-foreground">
                    Model: <span className="font-medium text-foreground">{aiStatus?.defaults.extractModel || 'auto'}</span> · AI automatically falls back to instant extraction if the model is unavailable or times out.
                  </p>
                )}
              </div>

              {source.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {source.tags.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      <Tag className="h-2.5 w-2.5" />{t}
                    </span>
                  ))}
                </div>
              )}

              {source.summary && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-primary/80">Summary</div>
                  <p className="text-sm leading-relaxed text-foreground">{source.summary}</p>
                </div>
              )}

              {takeaways.length > 0 && (
                <div className="rounded-xl border border-border/70 p-4">
                  <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ListChecks className="h-4 w-4 text-primary" /> Key takeaways ({takeaways.length})
                  </div>
                  <ul className="space-y-2">
                    {takeaways.map((t, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm leading-relaxed text-foreground/90">
                        <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <button
                  onClick={() => setShowRawContent(!showRawContent)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  <BookOpen className="h-3.5 w-3.5" /> {showRawContent ? 'Hide full source text' : `Read full source text (${(source.contentLength || source.content?.length || 0).toLocaleString()} chars)`}
                </button>
                {showRawContent && (
                  <div className="mt-2 rounded-xl border border-border/70 bg-muted/20 p-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-wrap max-h-96 overflow-y-auto">
                    {source.content || 'No text content stored.'}
                  </div>
                )}
              </div>
            </>
          )}

          {/* AI Suggestions */}
          {(concept || source) && !editing && (
            <div className="rounded-xl border border-border/80 bg-gradient-to-br from-primary/5 to-transparent p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-primary" />
                  <span className="text-sm font-semibold">Suggested connections</span>
                </div>
                <button
                  onClick={() => (showSuggestions ? setShowSuggestions(false) : void loadSuggestions())}
                  className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"
                >
                  {showSuggestions ? 'Hide' : 'Find links'}
                </button>
              </div>
              {showSuggestions && (
                <div className="mt-3 space-y-2">
                  {suggestionsLoading && (
                    <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Computing semantic similarity with embeddings…
                    </div>
                  )}
                  {!suggestionsLoading && suggestions.length === 0 && (
                    <p className="py-2 text-xs text-muted-foreground">No strong unlinked candidates found. Ingest more related notes to grow the graph.</p>
                  )}
                  {!suggestionsLoading && suggestions.map((s) => (
                    <div key={`${s.kind}-${s.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card p-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => (s.kind === 'source' ? onOpenSource(s.id) : onOpenConcept(s.id))}
                            className="truncate text-xs font-semibold hover:text-primary hover:underline text-left"
                          >
                            {s.title}
                          </button>
                          <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">{s.percent}%</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground truncate">{s.reason}</p>
                      </div>
                      <button
                        onClick={() => handleAddLink(s.kind, s.id, s.relation || 'related')}
                        disabled={creatingLinkFor === `${s.kind}:${s.id}`}
                        className="shrink-0 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20 disabled:opacity-50"
                      >
                        {creatingLinkFor === `${s.kind}:${s.id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : <Link2 className="h-3 w-3" />} Link
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Connections */}
          {(concept || source) && !editing && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <Link2 className="h-4 w-4 text-primary" /> Connections
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{links.length}</span>
                </h3>
                <div className="flex items-center gap-2">
                  {onAskQuestion && concept && (
                    <button
                      onClick={() => { onAskQuestion(`How does ${concept.title} connect to other ideas in my vault, and how can I apply it?`); onClose(); }}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <MessageSquare className="h-3 w-3" /> Ask AI
                    </button>
                  )}
                  <button
                    onClick={() => setShowLinkForm(!showLinkForm)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <Plus className="h-3 w-3" /> Add link
                  </button>
                </div>
              </div>

              {showLinkForm && (
                <div className="space-y-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <input
                    value={linkSearch}
                    onChange={(e) => setLinkSearch(e.target.value)}
                    placeholder="Search concepts & sources to link..."
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <select
                      value={linkTargetId ? `${linkTargetKind}:${linkTargetId}` : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) { setLinkTargetId(''); return; }
                        const [k, id] = val.split(':');
                        setLinkTargetKind(k as 'concept' | 'source');
                        setLinkTargetId(id);
                        setLinkRelation(k === 'source' && target.kind === 'concept' ? 'source' : k === 'concept' && target.kind === 'source' ? 'related' : 'related');
                      }}
                      className="flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">Select a note…</option>
                      {availableLinkTargets.map((t) => (
                        <option key={`${t.kind}:${t.id}`} value={`${t.kind}:${t.id}`}>
                          {t.kind === 'source' ? '[Source]' : '[Concept]'} {t.title}
                        </option>
                      ))}
                    </select>
                    <input
                      value={linkRelation}
                      onChange={(e) => setLinkRelation(e.target.value)}
                      list="sb-relation-datalist"
                      placeholder="relation"
                      className="w-28 rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">{availableLinkTargets.length} candidates</span>
                    <div className="flex gap-1.5">
                      <button onClick={() => setShowLinkForm(false)} className="rounded-lg px-2.5 py-1 text-xs hover:bg-muted">Cancel</button>
                      <button
                        onClick={async () => {
                          if (!linkTargetId) return;
                          await handleAddLink(linkTargetKind, linkTargetId, linkRelation || 'related');
                          setLinkTargetId('');
                          setLinkSearch('');
                          setShowLinkForm(false);
                        }}
                        disabled={!linkTargetId}
                        className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <datalist id="sb-relation-datalist">
                {RELATION_SUGGESTIONS.map((r) => <option key={r} value={r} />)}
              </datalist>

              {links.length === 0 && !showLinkForm && (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No connections yet. Link related concepts or run <span className="font-medium text-foreground">Find links</span> above.
                </p>
              )}

              <div className="space-y-1.5">
                {links.map((l) => {
                  const isEditingThis = editingLinkId === l.id;
                  return (
                    <div
                      key={l.id}
                      className="group flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-card px-3 py-2 hover:border-border transition-colors"
                    >
                      <button onClick={() => openLinked(l)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        {l.direction === 'incoming' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-foreground group-hover:text-primary">{l.otherTitle}</div>
                          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                            {isEditingThis ? (
                              <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <input
                                  value={editingRelationValue}
                                  onChange={(e) => setEditingRelationValue(e.target.value)}
                                  list="sb-relation-datalist"
                                  onKeyDown={(e) => { if (e.key === 'Enter') void handleSaveRelation(l.id); }}
                                  className="w-24 rounded border bg-background px-1 py-0.5 text-[10px]"
                                />
                                <button onClick={() => void handleSaveRelation(l.id)} className="text-primary hover:underline">Save</button>
                              </span>
                            ) : (
                              <>
                                <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/70">{l.relation}</span>
                                <span>· {l.otherType === 'SOURCE' ? 'Source' : l.otherDomain || 'Concept'}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                        {!isEditingThis && (
                          <button
                            onClick={() => { setEditingLinkId(l.id); setEditingRelationValue(l.relation); }}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            title="Edit relation label"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          onClick={() => void handleRemoveLink(l.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          title="Remove link"
                        >
                          <Unlink className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
