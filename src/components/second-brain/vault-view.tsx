'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database, Download, Upload, Wrench, Sparkles, RefreshCw, Loader2,
  Link2, Layers, FileText, Tag, FolderKanban, Activity, ShieldCheck,
  AlertTriangle, CheckCircle2, X, FileArchive, FileJson, FileCode2,
  Cpu, Zap, ArrowRight, Unlink, Compass,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type Concept, type SourceCard, type SBLink, type SBEvent, type GraphStats, type AIStatus,
  type NotifyFn, type TabId, apiJson, timeAgo, PARA_META,
} from './types';

interface VaultViewProps {
  concepts: Concept[];
  sources: SourceCard[];
  links: SBLink[];
  events: SBEvent[];
  stats: GraphStats;
  aiStatus: AIStatus | null;
  onOpenConcept: (id: string) => void;
  onOpenSource: (id: string) => void;
  onGoToTab: (tab: TabId) => void;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}

interface ImportSummary {
  mode: string;
  conceptsCreated: number;
  conceptsMerged: number;
  sourcesCreated: number;
  sourcesMerged: number;
  paraCreated: number;
  paraMerged: number;
  linksCreated: number;
  linksSkipped: number;
  warnings: string[];
}

type MaintenanceAction = 'seed-sample' | 'rebuild-links' | 'reembed';

export function VaultView({
  concepts,
  sources,
  links,
  events,
  stats,
  aiStatus,
  onOpenConcept,
  onGoToTab,
  onRefresh,
  onNotify,
}: VaultViewProps) {
  const [maintenanceBusy, setMaintenanceBusy] = useState<MaintenanceAction | null>(null);
  const [maintenanceResult, setMaintenanceResult] = useState<{ title: string; lines: string[] } | null>(null);
  const [exporting, setExporting] = useState<'zip' | 'json' | null>(null);

  // Import state
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);

  useEffect(() => {
    if (!replaceConfirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) setReplaceConfirmOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [replaceConfirmOpen, importing]);
  const [replaceTyped, setReplaceTyped] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const orphanConcepts = useMemo(() => {
    const connected = new Set<string>();
    for (const l of links) {
      if (l.sourceType === 'CONCEPT') connected.add(l.sourceId);
      if (l.targetType === 'CONCEPT') connected.add(l.targetId);
    }
    return concepts.filter((c) => !connected.has(c.id));
  }, [concepts, links]);

  const healthScore = (() => {
    if (!concepts.length) return 0;
    const linkedRatio = (concepts.length - orphanConcepts.length) / concepts.length;
    const processedRatio = stats.sources ? Math.max(0, (stats.sources - stats.unprocessed) / stats.sources) : 1;
    return Math.round((linkedRatio * 0.65 + processedRatio * 0.35) * 100);
  })();

  const runMaintenance = async (action: MaintenanceAction) => {
    if (maintenanceBusy) return;
    setMaintenanceBusy(action);
    setMaintenanceResult(null);
    try {
      const res = await apiJson<Record<string, number>>(`/api/second-brain/maintenance`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      if (action === 'seed-sample') {
        setMaintenanceResult({
          title: 'Sample knowledge pack ready',
          lines: [
            `${res.createdConcepts ?? 0} new mental-model & learning concepts added`,
            `${res.createdSources ?? 0} new curated source articles added`,
            'Wikilinks, graph edges, and semantic embeddings generated',
          ],
        });
        onNotify(`Loaded sample pack: ${res.createdConcepts ?? 0} new concepts`, 'success');
      } else if (action === 'rebuild-links') {
        setMaintenanceResult({
          title: 'Graph links rebuilt',
          lines: [
            `${res.addedWikiLinks ?? 0} missing wikilink edges added from [[brackets]]`,
            `${res.removedDuplicates ?? 0} duplicate edges removed`,
            `${res.removedDangling ?? 0} dangling/self links cleaned up`,
          ],
        });
        onNotify('Graph link cleanup complete', 'success');
      } else if (action === 'reembed') {
        const count = (res.embeddedConcepts ?? 0) + (res.embeddedSources ?? 0);
        setMaintenanceResult({
          title: count > 0 ? 'Semantic embeddings recomputed' : 'No embeddings computed',
          lines: [
            `${res.embeddedConcepts ?? 0} concepts embedded`,
            `${res.embeddedSources ?? 0} sources embedded`,
            ...(count === 0 ? ['Make sure Ollama is running with the all-minilm:l6-v2 model pulled.'] : ['Semantic search, Ask, and link suggestions now use fresh vectors.']),
          ],
        });
        onNotify(count > 0 ? `Recomputed embeddings for ${count} items` : 'Embedding model did not return vectors', count > 0 ? 'success' : 'info');
      }
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Maintenance action failed', 'error');
    } finally {
      setMaintenanceBusy(null);
    }
  };

  const triggerDownload = (format: 'zip' | 'json') => {
    setExporting(format);
    const url = format === 'json' ? '/api/second-brain/export?format=json' : '/api/second-brain/export';
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'json' ? 'second-brain-export.json' : 'second-brain-vault.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      setExporting(null);
      onNotify(format === 'zip' ? 'Vault ZIP export downloading (Obsidian-compatible .md + manifest.json)' : 'Vault JSON manifest downloading', 'success');
    }, 800);
  };

  const addImportFiles = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list).filter((f) => /\.(zip|json|md|markdown|txt)$/i.test(f.name));
    const rejected = list.length - incoming.length;
    if (rejected > 0) onNotify(`${rejected} unsupported file(s) skipped — use .zip, .json, or .md`, 'info');
    setImportFiles((prev) => {
      const names = new Set(prev.map((f) => `${f.name}-${f.size}`));
      return [...prev, ...incoming.filter((f) => !names.has(`${f.name}-${f.size}`))].slice(0, 30);
    });
    setImportSummary(null);
  };

  const executeImport = async () => {
    if (!importFiles.length || importing) return;
    if (importMode === 'replace' && replaceTyped.trim() !== 'REPLACE') return;

    setImporting(true);
    try {
      const form = new FormData();
      form.append('mode', importMode);
      for (const f of importFiles) form.append('files', f);
      const res = await apiJson<ImportSummary>('/api/second-brain/import', { method: 'POST', body: form });
      setImportSummary(res);
      setImportFiles([]);
      setReplaceConfirmOpen(false);
      setReplaceTyped('');
      await onRefresh();
      onNotify(`Import complete: ${res.conceptsCreated} new + ${res.conceptsMerged} merged concepts`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleImportClick = () => {
    if (!importFiles.length) return;
    if (importMode === 'replace') {
      setReplaceTyped('');
      setReplaceConfirmOpen(true);
    } else {
      void executeImport();
    }
  };

  const statCards = [
    { label: 'Concepts', value: stats.concepts, icon: Layers, color: 'text-indigo-500 bg-indigo-500/10', tab: 'wiki' as TabId },
    { label: 'Sources', value: stats.sources, icon: FileText, color: 'text-sky-500 bg-sky-500/10', tab: 'sources' as TabId },
    { label: 'Graph links', value: stats.links, icon: Link2, color: 'text-emerald-500 bg-emerald-500/10', tab: 'graph' as TabId },
    { label: 'PARA notes', value: stats.para, icon: FolderKanban, color: 'text-purple-500 bg-purple-500/10', tab: 'para' as TabId },
    { label: 'Domains', value: stats.domains, icon: Compass, color: 'text-amber-500 bg-amber-500/10', tab: 'wiki' as TabId },
    { label: 'Tags', value: stats.tags, icon: Tag, color: 'text-rose-500 bg-rose-500/10', tab: 'wiki' as TabId },
  ];

  const eventIcon = (type: string) => {
    if (type.includes('para')) return <FolderKanban className="h-3.5 w-3.5 text-purple-500" />;
    if (type.includes('delete')) return <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />;
    if (type.includes('import')) return <Upload className="h-3.5 w-3.5 text-sky-500" />;
    if (type === 'query') return <Sparkles className="h-3.5 w-3.5 text-indigo-500" />;
    if (type === 'capture' || type === 'ingest') return <FileText className="h-3.5 w-3.5 text-amber-500" />;
    return <Activity className="h-3.5 w-3.5 text-emerald-500" />;
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto px-4 py-4 sm:px-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" /> Vault & Data
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Everything is persisted in PostgreSQL — export to Obsidian-ready Markdown, import backups, and keep your graph healthy.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => triggerDownload('zip')}
            disabled={Boolean(exporting)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            {exporting === 'zip' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Export ZIP
          </button>
          <button
            onClick={() => triggerDownload('json')}
            disabled={Boolean(exporting)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {exporting === 'json' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Export JSON
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.label}
              onClick={() => onGoToTab(s.tab)}
              className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', s.color)}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xl font-bold leading-none">{s.value}</div>
                <div className="mt-1 text-[11px] text-muted-foreground group-hover:text-foreground">{s.label}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Main column */}
        <div className="xl:col-span-2 space-y-5">
          {/* Graph health & orphans */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-500" /> Knowledge Graph Health</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Connectivity between concepts and processing coverage of sources.</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                  <div className={cn('h-full rounded-full transition-all', healthScore >= 70 ? 'bg-emerald-500' : healthScore >= 40 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${healthScore}%` }} />
                </div>
                <span className="text-sm font-bold">{healthScore}%</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-border/70 bg-background p-3">
                <div className="flex items-center justify-between font-medium"><span>Unprocessed sources</span><span className={cn('font-bold', stats.unprocessed > 0 ? 'text-amber-600' : 'text-emerald-600')}>{stats.unprocessed}</span></div>
                <button onClick={() => onGoToTab(stats.unprocessed > 0 ? 'ingest' : 'sources')} className="mt-2 inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
                  {stats.unprocessed > 0 ? 'Process in Ingest' : 'View sources'} <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="rounded-xl border border-border/70 bg-background p-3">
                <div className="flex items-center justify-between font-medium"><span>Orphan concepts</span><span className={cn('font-bold', orphanConcepts.length > 0 ? 'text-amber-600' : 'text-emerald-600')}>{orphanConcepts.length}</span></div>
                <span className="mt-1.5 block text-[11px] text-muted-foreground">Concepts with zero graph links</span>
              </div>
              <div className="rounded-xl border border-border/70 bg-background p-3">
                <div className="flex items-center justify-between font-medium"><span>Embeddings model</span><Cpu className="h-3.5 w-3.5 text-muted-foreground" /></div>
                <div className="mt-1 truncate text-[11px] text-muted-foreground">{aiStatus?.ollama.embedModel || 'all-minilm:l6-v2'}</div>
                <span className={cn('mt-1 inline-flex items-center gap-1 text-[10px] font-semibold', aiStatus?.ollama.embedAvailable ? 'text-emerald-600' : 'text-amber-600')}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', aiStatus?.ollama.embedAvailable ? 'bg-emerald-500' : 'bg-amber-500')} />
                  {aiStatus?.ollama.embedAvailable ? 'Ollama model ready' : 'Ollama model unavailable'}
                </span>
              </div>
            </div>

            {orphanConcepts.length > 0 && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-800 dark:text-amber-200">Connect orphan concepts into your graph</span>
                  <button onClick={() => onGoToTab('wiki')} className="text-[11px] font-medium text-primary hover:underline">Open Wiki →</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {orphanConcepts.slice(0, 10).map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onOpenConcept(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs hover:border-primary/40 hover:text-primary"
                    >
                      <Unlink className="h-3 w-3 text-muted-foreground" /> {c.title}
                    </button>
                  ))}
                  {orphanConcepts.length > 10 && <span className="text-xs text-muted-foreground self-center">+{orphanConcepts.length - 10} more</span>}
                </div>
                <p className="text-[11px] text-muted-foreground">Tip: open a concept and click <strong>Suggest links</strong> to auto-connect it using embeddings, or add [[Wikilinks]] to its body.</p>
              </div>
            )}
          </div>

          {/* Maintenance actions */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-2"><Wrench className="h-4 w-4 text-primary" /> Vault Maintenance</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Non-destructive tools to bootstrap content, repair links, and refresh vectors.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="flex flex-col rounded-xl border border-border/80 bg-background p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5 text-primary" /> Sample pack</div>
                <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-muted-foreground">Adds curated mental models (Spaced Repetition, First Principles, etc.) and 2 full sources with links.</p>
                <button
                  onClick={() => void runMaintenance('seed-sample')}
                  disabled={Boolean(maintenanceBusy)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {maintenanceBusy === 'seed-sample' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Load sample pack
                </button>
              </div>

              <div className="flex flex-col rounded-xl border border-border/80 bg-background p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold"><Link2 className="h-3.5 w-3.5 text-emerald-500" /> Rebuild links</div>
                <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-muted-foreground">Scans every [[Wikilink]] in concept bodies, adds missing graph edges, and removes duplicates or dead links.</p>
                <button
                  onClick={() => void runMaintenance('rebuild-links')}
                  disabled={Boolean(maintenanceBusy)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  {maintenanceBusy === 'rebuild-links' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Rebuild links
                </button>
              </div>

              <div className="flex flex-col rounded-xl border border-border/80 bg-background p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold"><Cpu className="h-3.5 w-3.5 text-sky-500" /> Re-embed vault</div>
                <p className="mt-1.5 flex-1 text-[11px] leading-relaxed text-muted-foreground">Regenerates semantic vectors for all concepts and sources to power smarter search and retrieval.</p>
                <button
                  onClick={() => void runMaintenance('reembed')}
                  disabled={Boolean(maintenanceBusy)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
                >
                  {maintenanceBusy === 'reembed' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cpu className="h-3.5 w-3.5" />} Recompute embeddings
                </button>
              </div>
            </div>

            {maintenanceResult && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> {maintenanceResult.title}
                </div>
                <ul className="mt-1.5 space-y-0.5 text-muted-foreground pl-6 list-disc">
                  {maintenanceResult.lines.map((l, i) => <li key={i}>{l}</li>)}
                </ul>
              </div>
            )}
          </div>

          {/* Export & Import */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Export */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><Download className="h-4 w-4 text-primary" /> Export Vault</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Back up everything or move it to Obsidian. Your vault belongs to you.
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => triggerDownload('zip')}
                  disabled={Boolean(exporting)}
                  className="flex w-full items-start gap-3 rounded-xl border border-border bg-background p-3.5 text-left hover:border-primary/40 hover:bg-primary/[0.02] transition-all"
                >
                  <div className="rounded-lg bg-primary/10 p-2 text-primary"><FileArchive className="h-5 w-5" /></div>
                  <div className="flex-1">
                    <div className="text-xs font-semibold">Obsidian-compatible Vault (.zip)</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">Individual .md files with YAML frontmatter, folder structure, PARA folders, plus manifest.json.</p>
                  </div>
                </button>

                <button
                  onClick={() => triggerDownload('json')}
                  disabled={Boolean(exporting)}
                  className="flex w-full items-start gap-3 rounded-xl border border-border bg-background p-3.5 text-left hover:border-primary/40 hover:bg-primary/[0.02] transition-all"
                >
                  <div className="rounded-lg bg-sky-500/10 p-2 text-sky-500"><FileJson className="h-5 w-5" /></div>
                  <div className="flex-1">
                    <div className="text-xs font-semibold">Raw Manifest (.json)</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">Full structured JSON of concepts, sources, PARA notes, links, and events — ideal for exact re-import.</p>
                  </div>
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">PARA notes and graph edges are preserved in both formats.</p>
            </div>

            {/* Import */}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3.5">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2"><Upload className="h-4 w-4 text-primary" /> Import into Vault</h3>
                <p className="mt-1 text-xs text-muted-foreground">Accepts Second Brain .zip, .json, plain .md/.txt files, or non-manifest ZIPs of Markdown.</p>
              </div>

              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); addImportFiles(e.dataTransfer.files); }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors',
                  dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40 hover:bg-muted/20',
                )}
              >
                <FileCode2 className="mx-auto h-6 w-6 text-muted-foreground" />
                <p className="mt-1.5 text-xs font-medium">Drop files here or click to browse</p>
                <p className="text-[10px] text-muted-foreground">Frontmatter tags, domains, and [[wikilinks]] are parsed automatically.</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.json,.md,.markdown,.txt"
                  className="hidden"
                  onChange={(e) => { addImportFiles(e.target.files); e.target.value = ''; }}
                />
              </div>

              {importFiles.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {importFiles.map((f, idx) => (
                    <div key={`${f.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1 text-[11px]">
                      <span className="truncate font-medium">{f.name} <span className="text-muted-foreground">({Math.max(1, Math.round(f.size / 1024))} KB)</span></span>
                      <button onClick={() => setImportFiles((prev) => prev.filter((_, i) => i !== idx))} disabled={importing} className="rounded p-0.5 text-muted-foreground hover:text-destructive">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 text-xs">
                <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5', importMode === 'merge' ? 'border-primary bg-primary/5' : 'border-border')}>
                  <input type="radio" name="import-mode" checked={importMode === 'merge'} onChange={() => setImportMode('merge')} className="mt-0.5" />
                  <div>
                    <div className="font-semibold">Merge into vault (recommended)</div>
                    <div className="text-[11px] text-muted-foreground">Existing items with matching titles are merged/updated; new items are added.</div>
                  </div>
                </label>
                <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5', importMode === 'replace' ? 'border-destructive bg-destructive/5' : 'border-border')}>
                  <input type="radio" name="import-mode" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} className="mt-0.5 accent-red-600" />
                  <div>
                    <div className="font-semibold text-destructive">Replace entire vault</div>
                    <div className="text-[11px] text-muted-foreground">Permanently deletes all current concepts, sources, links, and PARA notes before importing.</div>
                  </div>
                </label>
              </div>

              <button
                onClick={handleImportClick}
                disabled={!importFiles.length || importing}
                className={cn(
                  'w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-40',
                  importMode === 'replace' ? 'bg-destructive hover:bg-destructive/90' : 'bg-primary hover:bg-primary/90',
                )}
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {importing ? 'Importing & embedding…' : importMode === 'replace' ? 'Replace vault & import…' : `Import ${importFiles.length || ''} file${importFiles.length === 1 ? '' : 's'} (merge)`}
              </button>

              {importSummary && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs space-y-2">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">Last import summary ({importSummary.mode})</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-muted-foreground">
                    <span>Concepts: <strong className="text-foreground">+{importSummary.conceptsCreated}</strong> new, {importSummary.conceptsMerged} merged</span>
                    <span>Sources: <strong className="text-foreground">+{importSummary.sourcesCreated}</strong> new, {importSummary.sourcesMerged} merged</span>
                    <span>PARA notes: <strong className="text-foreground">+{importSummary.paraCreated}</strong> new, {importSummary.paraMerged} merged</span>
                    <span>Links: <strong className="text-foreground">+{importSummary.linksCreated}</strong> created, {importSummary.linksSkipped} skipped</span>
                  </div>
                  {importSummary.warnings?.length > 0 && (
                    <div className="rounded-lg bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
                      {importSummary.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PARA breakdown */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold flex items-center gap-2"><FolderKanban className="h-4 w-4 text-purple-500" /> P.A.R.A. Workspace</h3>
              <button onClick={() => onGoToTab('para')} className="text-xs font-medium text-primary hover:underline">Open PARA →</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(PARA_META).map(([key, meta]) => (
                <span key={key} className={cn('rounded-full border px-3 py-1 text-xs font-medium', meta.badgeClass)}>
                  {meta.label}
                </span>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {stats.para} total PARA notes stored in Postgres. PARA notes are included in every vault export and import.
            </p>
          </div>
        </div>

        {/* Right column: Activity & local AI status */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Zap className="h-4 w-4 text-amber-500" /> Local AI Engine</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                <span className="text-muted-foreground">Ollama runtime</span>
                <span className={cn('font-semibold', aiStatus?.ollama.available ? 'text-emerald-600' : 'text-rose-600')}>
                  {aiStatus?.ollama.available ? 'Online' : 'Offline'}
                </span>
              </div>
              <div className="rounded-lg bg-muted/40 px-3 py-2">
                <div className="text-muted-foreground mb-1.5">Installed chat models</div>
                <div className="flex flex-wrap gap-1">
                  {(aiStatus?.ollama.chatModels || []).length ? (
                    aiStatus!.ollama.chatModels.map((m) => (
                      <span key={m} className="rounded bg-background border border-border px-2 py-0.5 text-[10px] font-mono">{m}</span>
                    ))
                  ) : (
                    <span className="text-[11px] text-muted-foreground">None detected</span>
                  )}
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Inference runs on your machine via Ollama — prompts and notes never leave your device. Models are serialized one-at-a-time to protect system memory.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold flex items-center gap-2"><Activity className="h-4 w-4 text-primary" /> Recent Activity</h3>
              <span className="text-[11px] text-muted-foreground">{events.length} events</span>
            </div>
            {events.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Activity will appear here as you capture, ingest, ask, and organize.</p>
            ) : (
              <div className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-border/70">
                {events.slice(0, 30).map((ev) => (
                  <div key={ev.id} className="relative flex items-start gap-3">
                    <div className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card shadow-sm">
                      {eventIcon(ev.type)}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="text-xs font-medium leading-snug text-foreground">{ev.title}</div>
                      {ev.body && <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{ev.body}</p>}
                      <div className="mt-0.5 text-[10px] text-muted-foreground">{timeAgo(ev.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Replace confirmation modal */}
      {replaceConfirmOpen && (
        <div onClick={() => !importing && setReplaceConfirmOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-destructive/30 bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Replace your entire vault?</h3>
                <p className="text-xs text-muted-foreground">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-foreground/90">
              All <strong>{stats.concepts}</strong> concepts, <strong>{stats.sources}</strong> sources, and <strong>{stats.para}</strong> PARA notes will be permanently deleted and replaced with the contents of {importFiles.length} selected file(s).
              We strongly recommend exporting a backup first.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => { triggerDownload('zip'); }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <Download className="h-3 w-3" /> Download backup first
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Type <code className="rounded bg-muted px-1 font-bold text-destructive">REPLACE</code> to confirm</label>
              <input
                value={replaceTyped}
                onChange={(e) => setReplaceTyped(e.target.value)}
                autoFocus
                placeholder="REPLACE"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setReplaceConfirmOpen(false)} disabled={importing} className="rounded-xl border border-border px-4 py-2 text-xs font-medium hover:bg-muted">
                Cancel
              </button>
              <button
                onClick={() => void executeImport()}
                disabled={replaceTyped.trim() !== 'REPLACE' || importing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-destructive px-4 py-2 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-40"
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Yes, wipe and import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
