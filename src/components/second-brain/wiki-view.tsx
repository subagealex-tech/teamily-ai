'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Plus, Search, LayoutGrid, List, Link2, Sparkles, Trash2, Loader2, X,
  CheckSquare, Square, Layers, Tag, ArrowUpDown, Upload, Check, Wand2, FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type Concept, type SourceCard, type SBLink, type AIStatus, type NotifyFn,
  apiJson, domainBadgeStyle, getDomainColor, timeAgo, countNodeLinks, CONCEPT_TYPES,
} from './types';

interface WikiViewProps {
  concepts: Concept[];
  sources: SourceCard[];
  links: SBLink[];
  aiStatus: AIStatus | null;
  onOpenConcept: (id: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
  onSeedSample: () => Promise<void>;
  onGoToVault: () => void;
}

type SortKey = 'updated' | 'importance' | 'title' | 'links' | 'created';

export function WikiView({
  concepts,
  sources,
  links,
  aiStatus,
  onOpenConcept,
  onRefresh,
  onNotify,
  onSeedSample,
  onGoToVault,
}: WikiViewProps) {
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkTag, setBulkTag] = useState('');

  // New concept modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [cDomain, setCDomain] = useState('general');
  const [cType, setCType] = useState('concept');
  const [cTags, setCTags] = useState('');
  const [cDefinition, setCDefinition] = useState('');
  const [cBody, setCBody] = useState('');
  const [creating, setCreating] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftModel, setDraftModel] = useState('');

  // Link concepts modal
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkA, setLinkA] = useState('');
  const [linkB, setLinkB] = useState('');
  const [linkRel, setLinkRel] = useState('related');
  const [linkSaving, setLinkSaving] = useState(false);

  useEffect(() => {
    if (!createOpen && !linkOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (createOpen && !creating && !drafting) setCreateOpen(false);
      if (linkOpen && !linkSaving) setLinkOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [createOpen, linkOpen, creating, drafting, linkSaving]);

  const domains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of concepts) {
      const d = c.domain || 'general';
      counts.set(d, (counts.get(d) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [concepts]);

  const degreeMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of links) {
      if (l.sourceType === 'CONCEPT') m.set(l.sourceId, (m.get(l.sourceId) || 0) + 1);
      if (l.targetType === 'CONCEPT') m.set(l.targetId, (m.get(l.targetId) || 0) + 1);
    }
    return m;
  }, [links]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = concepts.filter((c) => {
      if (domainFilter !== 'all' && (c.domain || 'general') !== domainFilter) return false;
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;
      if (!q) return true;
      return `${c.title} ${c.definition || ''} ${c.body || ''} ${c.domain || ''} ${c.tags.join(' ')}`.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'importance') return (b.importance || 0) - (a.importance || 0);
      if (sortBy === 'links') return (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0);
      if (sortBy === 'created') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return list;
  }, [concepts, search, domainFilter, typeFilter, sortBy, degreeMap]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    setBulkBusy(true);
    try {
      await apiJson(`/api/second-brain/concepts?ids=${encodeURIComponent([...selectedIds].join(','))}`, { method: 'DELETE' });
      onNotify(`Deleted ${selectedIds.size} concept${selectedIds.size === 1 ? '' : 's'}`, 'success');
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
      setBulkMode(false);
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Bulk delete failed', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkTag = async () => {
    const tag = bulkTag.trim().toLowerCase().replace(/^#/, '');
    if (!tag || !selectedIds.size) return;
    setBulkBusy(true);
    try {
      const targets = concepts.filter((c) => selectedIds.has(c.id));
      for (const c of targets) {
        if (c.tags.includes(tag)) continue;
        await apiJson(`/api/second-brain/concepts/${c.id}`, {
          method: 'PUT',
          body: JSON.stringify({ tags: [...c.tags, tag] }),
        });
      }
      onNotify(`Added tag "${tag}" to ${targets.length} concepts`, 'success');
      setBulkTag('');
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not tag concepts', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const openCreate = () => {
    setCTitle('');
    setCDomain(domainFilter !== 'all' ? domainFilter : 'general');
    setCType('concept');
    setCTags('');
    setCDefinition('');
    setCBody('');
    setDraftModel(aiStatus?.defaults.extractModel || aiStatus?.ollama.chatModels[0] || '');
    setCreateOpen(true);
  };

  const handleDraftConcept = async () => {
    if (!cTitle.trim()) {
      onNotify('Enter a concept title first so AI knows what to draft', 'info');
      return;
    }
    setDrafting(true);
    try {
      const res = await apiJson<{
        title: string; definition: string; body: string; tags: string[]; domain: string;
        notice?: string | null; modeUsed: string;
      }>('/api/para/ai', {
        method: 'POST',
        body: JSON.stringify({ action: 'draft-concept', title: cTitle.trim(), model: draftModel || undefined }),
      });
      setCDefinition(res.definition || '');
      setCBody(res.body || '');
      if (res.tags?.length) setCTags(res.tags.join(', '));
      if (res.domain) setCDomain(res.domain);
      if (res.notice) onNotify(res.notice, 'info');
      else onNotify(`Concept drafted with ${res.modeUsed === 'ai' ? 'AI' : 'template'} — review and save`, 'success');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Draft failed', 'error');
    } finally {
      setDrafting(false);
    }
  };

  const handleCreateConcept = async () => {
    if (!cTitle.trim()) return;
    setCreating(true);
    try {
      const created = await apiJson<Concept>('/api/second-brain/concepts', {
        method: 'POST',
        body: JSON.stringify({
          title: cTitle.trim(),
          domain: cDomain || 'general',
          type: cType,
          tags: cTags.split(',').map((t) => t.trim()).filter(Boolean),
          definition: cDefinition,
          body: cBody,
        }),
      });
      onNotify(`Created concept "${created.title}"`, 'success');
      setCreateOpen(false);
      await onRefresh();
      onOpenConcept(created.id);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not create concept', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleCreateLink = async () => {
    if (!linkA || !linkB || linkA === linkB) {
      onNotify('Pick two different concepts to connect', 'info');
      return;
    }
    setLinkSaving(true);
    try {
      await apiJson('/api/second-brain/links', {
        method: 'POST',
        body: JSON.stringify({ sourceType: 'CONCEPT', sourceId: linkA, targetType: 'CONCEPT', targetId: linkB, relation: linkRel || 'related' }),
      });
      onNotify('Concepts linked', 'success');
      setLinkOpen(false);
      await onRefresh();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not link concepts', 'error');
    } finally {
      setLinkSaving(false);
    }
  };

  const allVisibleSelected = filtered.length > 0 && filtered.every((c) => selectedIds.has(c.id));

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Wiki Concepts
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{concepts.length}</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Atomic, evergreen ideas extracted from your sources — linked together with wikilinks and graph edges.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => { setBulkMode(!bulkMode); if (bulkMode) setSelectedIds(new Set()); }}
            className={cn('inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors', bulkMode ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted')}
          >
            {bulkMode ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
            {bulkMode ? 'Exit select' : 'Select'}
          </button>
          <button
            onClick={() => { setLinkA(concepts[0]?.id || ''); setLinkB(concepts[1]?.id || ''); setLinkOpen(true); }}
            disabled={concepts.length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Link2 className="h-3.5 w-3.5" /> Link concepts
          </button>
          <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 shadow-sm">
            <Plus className="h-3.5 w-3.5" /> New concept
          </button>
        </div>
      </div>

      {/* Search & filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, definitions, tags, body…"
            className="w-full rounded-xl border border-border bg-card py-2 pl-9 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:bg-muted">
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          )}
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-xl border border-border bg-card px-2.5 py-2 text-xs focus:outline-none">
          <option value="all">All types</option>
          {CONCEPT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="relative flex items-center">
          <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3 w-3 text-muted-foreground" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className="rounded-xl border border-border bg-card py-2 pl-7 pr-2.5 text-xs focus:outline-none">
            <option value="updated">Recently updated</option>
            <option value="importance">Highest importance</option>
            <option value="links">Most connected</option>
            <option value="title">Title A–Z</option>
            <option value="created">Newest created</option>
          </select>
        </div>
        <div className="flex items-center rounded-xl border border-border bg-card p-0.5">
          <button onClick={() => setViewMode('grid')} className={cn('rounded-lg p-1.5', viewMode === 'grid' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')} title="Grid view">
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setViewMode('list')} className={cn('rounded-lg p-1.5', viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')} title="List view">
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Domain filter pills */}
      {domains.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDomainFilter('all')}
            className={cn('rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors', domainFilter === 'all' ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted')}
          >
            All domains ({concepts.length})
          </button>
          {domains.map(([d, count]) => {
            const active = domainFilter === d;
            return (
              <button
                key={d}
                onClick={() => setDomainFilter(active ? 'all' : d)}
                className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors', active ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card hover:bg-muted')}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: getDomainColor(d) }} />
                {d} <span className="text-muted-foreground">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Bulk action bar */}
      {bulkMode && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-foreground">{selectedIds.size} selected</span>
          <button
            onClick={() => setSelectedIds(allVisibleSelected ? new Set() : new Set(filtered.map((c) => c.id)))}
            className="text-primary hover:underline font-medium"
          >
            {allVisibleSelected ? 'Deselect visible' : `Select all ${filtered.length} visible`}
          </button>
          <div className="flex items-center gap-1.5 ml-auto">
            <input
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Add tag…"
              disabled={!selectedIds.size || bulkBusy}
              className="w-28 rounded-lg border border-border bg-background px-2 py-1 text-xs disabled:opacity-50"
            />
            <button onClick={() => void handleBulkTag()} disabled={!selectedIds.size || !bulkTag.trim() || bulkBusy} className="rounded-lg border border-border bg-background px-2.5 py-1 font-medium hover:bg-muted disabled:opacity-50">
              Tag
            </button>
          </div>
          {confirmBulkDelete ? (
            <div className="flex items-center gap-1.5">
              <button onClick={() => void handleBulkDelete()} disabled={bulkBusy} className="rounded-lg bg-destructive px-2.5 py-1 font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50">
                {bulkBusy ? 'Deleting…' : `Confirm delete ${selectedIds.size}`}
              </button>
              <button onClick={() => setConfirmBulkDelete(false)} className="rounded-lg border border-border bg-background px-2 py-1">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmBulkDelete(true)} disabled={!selectedIds.size || bulkBusy} className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1 font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40">
              <Trash2 className="h-3 w-3" /> Delete
            </button>
          )}
        </div>
      )}

      {/* Results */}
      {concepts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold">Build your concept wiki</h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
            Concepts are the building blocks of your Second Brain. Write one manually, let local AI draft it, load our curated mental-models pack, or import Markdown notes from Obsidian.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
              <Plus className="h-3.5 w-3.5" /> Write a concept
            </button>
            <button onClick={() => void onSeedSample()} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Load sample pack
            </button>
            <button onClick={onGoToVault} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted">
              <Upload className="h-3.5 w-3.5" /> Import notes
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center">
          <p className="text-sm font-medium text-muted-foreground">No concepts match your current filters.</p>
          <button onClick={() => { setSearch(''); setDomainFilter('all'); setTypeFilter('all'); }} className="mt-3 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">
            Clear filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3 pb-6">
          {filtered.map((c) => {
            const stats = countNodeLinks(links, 'CONCEPT', c.id);
            const isSelected = selectedIds.has(c.id);
            return (
              <div
                key={c.id}
                onClick={() => (bulkMode ? toggleSelect(c.id) : onOpenConcept(c.id))}
                className={cn(
                  'group relative flex cursor-pointer flex-col rounded-2xl border bg-card p-4 transition-all hover:shadow-md',
                  isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-border/80 hover:border-primary/40',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold" style={domainBadgeStyle(c.domain)}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: getDomainColor(c.domain) }} />
                      {c.domain || 'general'}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{c.type}</span>
                  </div>
                  {bulkMode ? (
                    <span className={cn('flex h-4 w-4 items-center justify-center rounded border', isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background')}>
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleSelect(c.id); setBulkMode(true); }}
                      className="rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity"
                      title="Select for bulk actions"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <h3 className="mt-2.5 text-sm font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
                  {c.title}
                </h3>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                  {c.definition || c.summary || (c.body ? c.body.replace(/[#*>\[\]`]/g, '').slice(0, 180) : 'No definition yet — click to add one.')}
                </p>

                {c.tags?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {c.tags.slice(0, 3).map((t) => (
                      <span key={t} className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] text-muted-foreground">#{t}</span>
                    ))}
                    {c.tags.length > 3 && <span className="text-[10px] text-muted-foreground">+{c.tags.length - 3}</span>}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between border-t border-border/50 pt-3 text-[11px] text-muted-foreground" style={{ marginTop: 'auto' }}>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1" title="Graph connections">
                      <Link2 className="h-3 w-3" /> {stats.total}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Linked sources">
                      <FileText className="h-3 w-3" /> {stats.sources}
                    </span>
                  </div>
                  <span>{timeAgo(c.updatedAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card mb-6">
          <div className="divide-y divide-border/60">
            {filtered.map((c) => {
              const stats = countNodeLinks(links, 'CONCEPT', c.id);
              const isSelected = selectedIds.has(c.id);
              return (
                <div
                  key={c.id}
                  onClick={() => (bulkMode ? toggleSelect(c.id) : onOpenConcept(c.id))}
                  className={cn('flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40', isSelected && 'bg-primary/5')}
                >
                  {bulkMode && (
                    <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-foreground">{c.title}</span>
                      <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium" style={domainBadgeStyle(c.domain)}>{c.domain || 'general'}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.definition || c.summary || '—'}</p>
                  </div>
                  <div className="hidden sm:flex flex-wrap gap-1 max-w-[200px]">
                    {c.tags.slice(0, 2).map((t) => <span key={t} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">#{t}</span>)}
                  </div>
                  <span className="hidden md:inline-flex items-center gap-1 text-xs text-muted-foreground w-16 justify-end">
                    <Link2 className="h-3 w-3" /> {stats.total}
                  </span>
                  <span className="hidden lg:inline text-xs text-muted-foreground w-20 text-right">{timeAgo(c.updatedAt)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* New Concept Modal */}
      {createOpen && (
        <div onClick={() => !creating && !drafting && setCreateOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-base font-semibold flex items-center gap-2"><Layers className="h-4 w-4 text-primary" /> New Wiki Concept</h3>
              <button onClick={() => !creating && !drafting && setCreateOpen(false)} className="rounded-lg p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-muted-foreground">Title *</label>
                  <div className="flex items-center gap-1.5">
                    {(aiStatus?.ollama.chatModels?.length || 0) > 0 && (
                      <select value={draftModel} onChange={(e) => setDraftModel(e.target.value)} className="rounded-md border border-border bg-background px-1.5 py-1 text-[11px]" title="Model for AI draft">
                        {aiStatus!.ollama.chatModels.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    )}
                    <button
                      onClick={() => void handleDraftConcept()}
                      disabled={drafting || !cTitle.trim()}
                      className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"
                    >
                      {drafting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                      {drafting ? 'Drafting…' : 'Draft with AI'}
                    </button>
                  </div>
                </div>
                <input
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  autoFocus
                  placeholder="e.g. Inversion Principle"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                {drafting && <p className="mt-1 text-[11px] text-muted-foreground">Local model is writing principles, examples, and real wikilinks to your vault…</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Domain</label>
                  <input value={cDomain} onChange={(e) => setCDomain(e.target.value)} list="wiki-domain-list" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs" />
                  <datalist id="wiki-domain-list">
                    {domains.map(([d]) => <option key={d} value={d} />)}
                    {['learning', 'thinking', 'systems', 'finance', 'productivity', 'technology', 'psychology'].map((d) => <option key={d} value={d} />)}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Type</label>
                  <select value={cType} onChange={(e) => setCType(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs">
                    {CONCEPT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Definition (1-2 sentences)</label>
                <textarea value={cDefinition} onChange={(e) => setCDefinition(e.target.value)} rows={3} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs leading-relaxed" placeholder="What is this idea in its purest form?" />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Body (Markdown — link ideas with [[Other Concept]])</label>
                <textarea value={cBody} onChange={(e) => setCBody(e.target.value)} rows={8} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-xs leading-relaxed" placeholder={'## Key principles\n- ...\n\n## Examples\n- ...'} />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground flex items-center gap-1"><Tag className="h-3 w-3" /> Tags (comma-separated)</label>
                <input value={cTags} onChange={(e) => setCTags(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs" placeholder="thinking, decisions, mental-models" />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-border px-5 py-3.5 bg-muted/20">
              <span className="text-[11px] text-muted-foreground">Wikilinks automatically become graph edges.</span>
              <div className="flex items-center gap-2">
                <button onClick={() => setCreateOpen(false)} disabled={creating || drafting} className="rounded-xl border border-border px-3.5 py-2 text-xs font-medium hover:bg-muted">Cancel</button>
                <button onClick={() => void handleCreateConcept()} disabled={creating || !cTitle.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                  {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Create concept
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link Concepts Modal */}
      {linkOpen && (
        <div onClick={() => !linkSaving && setLinkOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2"><Link2 className="h-4 w-4 text-primary" /> Connect two concepts</h3>
              <button onClick={() => setLinkOpen(false)} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">First concept</label>
                <select value={linkA} onChange={(e) => setLinkA(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs">
                  {concepts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Second concept</label>
                <select value={linkB} onChange={(e) => setLinkB(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs">
                  {concepts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Relation</label>
                <input value={linkRel} onChange={(e) => setLinkRel(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs" />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {['related', 'builds on', 'supports', 'contradicts', 'part of', 'applies'].map((r) => (
                    <button key={r} onClick={() => setLinkRel(r)} className={cn('rounded-full border px-2 py-0.5 text-[10px]', linkRel === r ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted')}>{r}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setLinkOpen(false)} className="rounded-xl border border-border px-3.5 py-2 text-xs font-medium hover:bg-muted">Cancel</button>
              <button onClick={() => void handleCreateLink()} disabled={linkSaving || !linkA || !linkB || linkA === linkB} className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                {linkSaving ? 'Linking…' : 'Create link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
