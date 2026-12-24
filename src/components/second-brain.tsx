'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, MouseEvent as ReactMouseEvent } from 'react';
import { renderMarkdown } from '@/lib/markdown-lite';
import { cn } from '@/lib/utils';

type Tab = 'graph' | 'wiki' | 'sources' | 'ingest' | 'ask' | 'vault';
type NodeKind = 'concept' | 'source';

interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
  category: string;
  content: string;
  tags: string[];
  domain?: string | null;
  importance: number;
  createdAt: string;
  x: number;
  y: number;
  z: number;
  author?: string | null;
  url?: string | null;
  sourceType?: string | null;
  status?: string | null;
  keyTakeaways?: string | null;
  contentLength?: number;
  summary?: string | null;
  definition?: string | null;
  body?: string | null;
  connections: string[];
}

interface GraphLink {
  id: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relation: string;
  weight?: number;
}

interface GraphData {
  concepts: any[];
  sources: any[];
  links: GraphLink[];
  events: any[];
  stats: {
    sources: number;
    concepts: number;
    links: number;
    domains: number;
    tags: number;
    processing: number;
    errors: number;
  };
}

interface Selection {
  kind: NodeKind;
  id: string;
}

const NODE_STYLES: Record<string, { fill: string; glow: string; text: string }> = {
  'mental-model': { fill: '#a855f7', glow: 'rgba(168,85,247,0.45)', text: 'text-purple-600' },
  framework: { fill: '#3b82f6', glow: 'rgba(59,130,246,0.45)', text: 'text-blue-600' },
  concept: { fill: '#06b6d4', glow: 'rgba(6,182,212,0.45)', text: 'text-cyan-600' },
  person: { fill: '#ec4899', glow: 'rgba(236,72,153,0.45)', text: 'text-pink-600' },
  project: { fill: '#22c55e', glow: 'rgba(34,197,94,0.45)', text: 'text-green-600' },
  tool: { fill: '#f59e0b', glow: 'rgba(245,158,11,0.45)', text: 'text-amber-600' },
  default: { fill: '#64748b', glow: 'rgba(100,116,139,0.4)', text: 'text-slate-600' },
};

const SOURCE_STYLE = { fill: '#f97316', glow: 'rgba(249,115,22,0.5)', text: 'text-orange-600' };

function styleFor(node: GraphNode) {
  if (node.kind === 'source') return SOURCE_STYLE;
  return NODE_STYLES[node.category] || NODE_STYLES.default;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || 'note'
  );
}

function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function needsProcessing(source: any): boolean {
  return source.status !== 'ready' || !source.keyTakeaways;
}

function buildNodes(data: GraphData): GraphNode[] {
  const concepts: GraphNode[] = data.concepts.map((concept: any) => ({
    id: concept.id,
    label: concept.title,
    kind: 'concept',
    category: concept.type || 'concept',
    content: [concept.definition, concept.body, concept.summary].filter(Boolean).join('\n\n').slice(0, 12000),
    tags: concept.tags || [],
    domain: concept.domain,
    importance: typeof concept.importance === 'number' ? concept.importance : 0.5,
    createdAt: concept.createdAt,
    x: 0,
    y: 0,
    z: 0,
    connections: [],
  }));

  const sources: GraphNode[] = data.sources.map((source: any) => ({
    id: source.id,
    label: source.title,
    kind: 'source',
    category: 'source',
    content: [source.summary, source.keyTakeaways].filter(Boolean).join('\n\n').slice(0, 12000),
    tags: source.tags || [],
    domain: source.domains?.[0] || null,
    importance: 0.75,
    createdAt: source.createdAt,
    author: source.author,
    url: source.url,
    sourceType: source.type,
    status: source.status,
    keyTakeaways: source.keyTakeaways,
    contentLength: source.contentLength,
    summary: source.summary,
    x: 0,
    y: 0,
    z: 0,
    connections: [],
  }));

  const all = [...concepts, ...sources];
  const conceptCount = Math.max(1, concepts.length);
  const sourceCount = Math.max(1, sources.length);

  concepts.forEach((node, index) => {
    const angle = (index / conceptCount) * Math.PI * 2;
    const radius = 210 + Math.min(160, concepts.length * 5);
    node.x = 400 + Math.cos(angle) * radius;
    node.y = 250 + Math.sin(angle) * radius * 0.62;
    node.z = ((index % 7) - 3) * 24;
  });

  sources.forEach((node, index) => {
    const angle = (index / sourceCount) * Math.PI * 2 + 0.6;
    const radius = 95;
    node.x = 400 + Math.cos(angle) * radius;
    node.y = 250 + Math.sin(angle) * radius * 0.5;
    node.z = ((index % 5) - 2) * 34;
  });

  for (const link of data.links) {
    const source = all.find((node) => node.id === link.sourceId);
    const target = all.find((node) => node.id === link.targetId);
    if (source && target && !source.connections.includes(target.id)) source.connections.push(target.id);
    if (target && source && !target.connections.includes(source.id)) target.connections.push(source.id);
  }

  return all;
}

function connectionCount(node: GraphNode, links: GraphLink[]): number {
  return links.filter(
    (link) =>
      (link.sourceType === 'CONCEPT' && link.sourceId === node.id && link.targetType === 'CONCEPT') ||
      (link.targetType === 'CONCEPT' && link.targetId === node.id && link.sourceType === 'CONCEPT') ||
      link.sourceId === node.id ||
      link.targetId === node.id,
  ).length;
}

function ConceptSourceDetail({
  selected,
  concepts,
  sources,
  links,
  onClose,
  onSelect,
  onChanged,
  onProcess,
  processingId,
}: {
  selected: Selection | null;
  concepts: any[];
  sources: any[];
  links: GraphLink[];
  onClose: () => void;
  onSelect: (selection: Selection) => void;
  onChanged: () => void | Promise<void>;
  onProcess: (id: string) => Promise<void>;
  processingId: string | null;
}) {
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<any>({});

  const isConcept = selected?.kind === 'concept';
  const item = isConcept ? detail?.concept : detail;

  const load = useCallback(async () => {
    if (!selected) return;
    setLoading(true);
    setError('');
    try {
      const url = isConcept
        ? `/api/second-brain/concepts/${selected.id}`
        : `/api/second-brain/sources/${selected.id}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to load item');
      setDetail(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load item');
    } finally {
      setLoading(false);
    }
  }, [selected, isConcept]);

  useEffect(() => {
    setEditing(false);
    setForm({});
    load();
  }, [load]);

  const startEdit = () => {
    if (!item) return;
    if (isConcept) {
      setForm({
        title: item.title,
        type: item.type,
        domain: item.domain || '',
        definition: item.definition || '',
        body: item.body || '',
        tags: (item.tags || []).join(', '),
        importance: item.importance,
      });
    } else {
      setForm({
        title: item.title,
        type: item.type,
        author: item.author || '',
        url: item.url || '',
        summary: item.summary || '',
        content: item.content || '',
        tags: (item.tags || []).join(', '),
        domains: (item.domains || []).join(', '),
      });
    }
    setEditing(true);
    setError('');
  };

  const save = async () => {
    if (!selected || !item) return;
    setSaving(true);
    setError('');
    try {
      const payload = isConcept
        ? {
            title: form.title,
            type: form.type,
            domain: form.domain,
            definition: form.definition,
            body: form.body,
            tags: String(form.tags || '').split(',').map((tag: string) => tag.trim()).filter(Boolean),
            importance: Number(form.importance) || 0.5,
          }
        : {
            title: form.title,
            type: form.type,
            author: form.author || null,
            url: form.url || null,
            summary: form.summary,
            content: form.content,
            tags: String(form.tags || '').split(',').map((tag: string) => tag.trim()).filter(Boolean),
            domains: String(form.domains || '').split(',').map((tag: string) => tag.trim()).filter(Boolean),
          };
      const response = await fetch(
        selected.kind === 'concept' ? `/api/second-brain/concepts/${selected.id}` : `/api/second-brain/sources/${selected.id}`,
        { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
      );
      if (!response.ok) {
        const payload2 = await response.json().catch(() => null);
        throw new Error(payload2?.error || 'Failed to save');
      }
      setEditing(false);
      await load();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!selected || !item) return;
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    try {
      const response = await fetch(
        selected.kind === 'concept' ? `/api/second-brain/concepts/${selected.id}` : `/api/second-brain/sources/${selected.id}`,
        { method: 'DELETE' },
      );
      if (!response.ok) throw new Error('Failed to delete');
      await onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const removeLink = async (linkId: string) => {
    try {
      const response = await fetch(`/api/second-brain/links?id=${encodeURIComponent(linkId)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to remove link');
      await load();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove link');
    }
  };

  const related = useMemo(() => {
    if (!item) return [];
    const list: GraphLink[] = isConcept ? detail?.links || [] : links.filter((link) => link.sourceId === item.id || link.targetId === item.id);
    return list
      .map((link) => {
        const otherId = link.sourceId === item.id ? link.targetId : link.sourceId;
        const otherType = link.sourceId === item.id ? link.targetType : link.sourceType;
        const other = otherType === 'SOURCE' ? sources.find((source) => source.id === otherId) : concepts.find((concept) => concept.id === otherId);
        return { link, otherId, otherType, other };
      })
      .filter((entry) => entry.other);
  }, [detail, links, item, isConcept, concepts, sources]);

  if (!selected) return null;

  return (
    <div className="absolute inset-y-0 right-0 z-30 flex w-full flex-col border-l border-border bg-card shadow-2xl sm:w-[480px]">
      <div className="flex items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
            <span className={cn('rounded-full px-2 py-0.5 font-medium', isConcept ? 'bg-primary/10 text-primary' : 'bg-orange-500/10 text-orange-600')}>
              {isConcept ? 'Concept' : 'Source'}
            </span>
            {item?.status && <span className="capitalize">{item.status}</span>}
          </div>
          <h2 className="truncate text-lg font-bold">{item?.title || 'Loading...'}</h2>
        </div>
        <button onClick={onClose} className="rounded-lg border p-2 text-muted-foreground hover:bg-accent" aria-label="Close">
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading && !item && <p className="text-sm text-muted-foreground">Loading...</p>}
        {error && <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

        {item && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
              {isConcept ? (
                <>
                  <span className="rounded-md bg-muted px-2 py-1">{item.type}</span>
                  {item.domain && <span className="rounded-md bg-muted px-2 py-1">{item.domain}</span>}
                  <span className="rounded-md bg-muted px-2 py-1">Importance {Math.round(item.importance * 100)}%</span>
                  <span className="rounded-md bg-muted px-2 py-1">{formatDate(item.createdAt)}</span>
                </>
              ) : (
                <>
                  <span className="rounded-md bg-muted px-2 py-1">{item.type}</span>
                  {item.author && <span className="rounded-md bg-muted px-2 py-1">{item.author}</span>}
                  <span className="rounded-md bg-muted px-2 py-1">{formatDate(item.createdAt)}</span>
                  {item.contentLength != null && <span className="rounded-md bg-muted px-2 py-1">{item.contentLength.toLocaleString()} chars</span>}
                </>
              )}
            </div>

            {isConcept ? (
              <>
                {item.definition && (
                  <div className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-3">
                    <p className="text-sm font-medium leading-relaxed">{item.definition}</p>
                  </div>
                )}
                <div className="prose prose-sm max-w-none text-sm">{renderMarkdown(item.body || item.summary)}</div>
              </>
            ) : (
              <div className="space-y-4">
                {item.summary && (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Summary</h3>
                    <p className="text-sm leading-relaxed">{item.summary}</p>
                  </div>
                )}
                {item.keyTakeaways && (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Key takeaways</h3>
                    <ul className="list-disc space-y-1 pl-4 text-sm">
                      {item.keyTakeaways.split('\n').filter(Boolean).map((line: string, index: number) => (
                        <li key={index}>{line.replace(/^-\s*/, '')}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {item.content && (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Source text</h3>
                    <pre className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-xs leading-relaxed">
                      {item.content}
                    </pre>
                  </div>
                )}
                {item.url && (
                  <a href={item.url} target="_blank" rel="noreferrer" className="break-all rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary hover:bg-primary/20">
                    {item.url}
                  </a>
                )}
                {(!item.keyTakeaways || item.status === 'error') && item.status !== 'processing' && (
                  <button
                    onClick={() => onProcess(item.id)}
                    disabled={processingId === item.id}
                    className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    {processingId === item.id ? 'Processing...' : 'Process with AI'}
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-1">
              {(item.tags || []).map((tag: string) => (
                <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-xs">#{tag}</span>
              ))}
              {!isConcept &&
                (item.domains || []).map((domain: string) => (
                  <span key={domain} className="rounded-full bg-muted px-2 py-0.5 text-xs">#{domain}</span>
                ))}
            </div>

            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Connections ({related.length})
              </h3>
              {related.length === 0 ? (
                <p className="text-sm italic text-muted-foreground">No connections yet.</p>
              ) : (
                <div className="space-y-1">
                  {related.map(({ link, other, otherType, otherId }) => (
                    <div key={link.id} className="flex items-center gap-2 rounded-lg bg-muted/50 px-2 py-1.5 text-sm">
                      <button
                        onClick={() => onSelect({ kind: otherType === 'SOURCE' ? 'source' : 'concept', id: otherId })}
                        className="min-w-0 flex-1 truncate text-left hover:text-primary"
                      >
                        <span className="text-[10px] uppercase text-muted-foreground">{otherType === 'SOURCE' ? 'Source' : 'Concept'}</span>
                        <span className="ml-2 font-medium">{other?.title}</span>
                        <span className="ml-2 text-[10px] text-muted-foreground">{link.relation}</span>
                      </button>
                      <button
                        onClick={() => removeLink(link.id)}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Remove connection"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {editing ? (
              <div className="mt-4 space-y-3 rounded-xl border border-border p-3">
                <input
                  value={form.title || ''}
                  onChange={(event) => setForm((prev: any) => ({ ...prev, title: event.target.value }))}
                  placeholder="Title"
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={form.type || ''}
                    onChange={(event) => setForm((prev: any) => ({ ...prev, type: event.target.value }))}
                    placeholder="Type"
                    className="rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                  {isConcept ? (
                    <input
                      value={form.domain || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, domain: event.target.value }))}
                      placeholder="Domain"
                      className="rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  ) : (
                    <input
                      value={form.author || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, author: event.target.value }))}
                      placeholder="Author"
                      className="rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                  )}
                </div>
                {isConcept ? (
                  <>
                    <textarea
                      value={form.definition || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, definition: event.target.value }))}
                      placeholder="Definition"
                      rows={2}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <textarea
                      value={form.body || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, body: event.target.value }))}
                      placeholder="Body (Markdown)"
                      rows={8}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                  </>
                ) : (
                  <>
                    <input
                      value={form.url || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, url: event.target.value }))}
                      placeholder="URL"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <textarea
                      value={form.summary || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, summary: event.target.value }))}
                      placeholder="Summary"
                      rows={2}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                    />
                    <textarea
                      value={form.content || ''}
                      onChange={(event) => setForm((prev: any) => ({ ...prev, content: event.target.value }))}
                      placeholder="Source text"
                      rows={6}
                      className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono"
                    />
                  </>
                )}
                <input
                  value={form.tags || ''}
                  onChange={(event) => setForm((prev: any) => ({ ...prev, tags: event.target.value }))}
                  placeholder="Tags (comma separated)"
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
                {isConcept && (
                  <input
                    type="number"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={form.importance ?? 0.5}
                    onChange={(event) => setForm((prev: any) => ({ ...prev, importance: event.target.value }))}
                    placeholder="Importance 0-1"
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                )}
                <div className="flex gap-2">
                  <button onClick={save} disabled={saving} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                  <button onClick={() => setEditing(false)} className="rounded-lg border px-3 py-2 text-sm">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={startEdit} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">
                  Edit
                </button>
                <button onClick={remove} className="rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive hover:bg-destructive/10">
                  Delete
                </button>
                <button onClick={onClose} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">
                  Close
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function GraphView({
  nodes,
  links,
  selectedId,
  onSelect,
  onConnect,
  busy,
}: {
  nodes: GraphNode[];
  links: GraphLink[];
  selectedId: string | null;
  onSelect: (node: GraphNode) => void;
  onConnect: (sourceId: string, targetId: string) => Promise<void>;
  busy: boolean;
}) {
  const [positions, setPositions] = useState<Record<string, { x: number; y: number; z: number }>>({});
  const [rotation, setRotation] = useState({ x: 0.3, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSource, setConnectSource] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragRef = useRef<any>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const next: Record<string, { x: number; y: number; z: number }> = {};
    for (const node of nodes) next[node.id] = { x: node.x, y: node.y, z: node.z };
    setPositions(next);
  }, [nodes]);

  useEffect(() => {
    if (!autoRotate) return;
    const interval = setInterval(() => {
      setRotation((prev) => ({ ...prev, y: prev.y + 0.003 }));
    }, 16);
    return () => clearInterval(interval);
  }, [autoRotate]);

  useEffect(() => {
    if (draggingId) return;
    const interval = setInterval(() => {
      setPositions((prev) => {
        const ids = Object.keys(prev);
        if (ids.length < 2) return prev;
        const next = { ...prev };
        let moved = false;
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            const a = ids[i];
            const b = ids[j];
            const pa = next[a];
            const pb = next[b];
            const dx = pb.x - pa.x;
            const dy = pb.y - pa.y;
            const dz = pb.z - pa.z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const minDist = 90;
            if (dist < minDist && dist > 0.001) {
              const force = ((minDist - dist) / minDist) * 0.25;
              pa.x -= (dx / dist) * force;
              pa.y -= (dy / dist) * force;
              pa.z -= (dz / dist) * force;
              pb.x += (dx / dist) * force;
              pb.y += (dy / dist) * force;
              pb.z += (dz / dist) * force;
              moved = true;
            }
          }
        }
        return moved ? next : prev;
      });
    }, 90);
    return () => clearInterval(interval);
  }, [draggingId, nodes.length]);

  const project = useCallback(
    (node: GraphNode, pos: { x: number; y: number; z: number }) => {
      const cx = 400;
      const cy = 250;
      const cosX = Math.cos(rotation.x);
      const sinX = Math.sin(rotation.x);
      const cosY = Math.cos(rotation.y);
      const sinY = Math.sin(rotation.y);
      const x = pos.x - cx;
      const y = pos.y - cy;
      const z = pos.z;
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const perspective = (900 / (900 - z2)) * zoom;
      return {
        x: cx + x1 * perspective,
        y: cy + y2 * perspective,
        scale: perspective,
        z: z2,
      };
    },
    [rotation, zoom],
  );

  const projected = useMemo(() => nodes.map((node) => ({ node, pos: project(node, positions[node.id] || { x: node.x, y: node.y, z: node.z }) })), [nodes, positions, project]);
  const sorted = useMemo(() => [...projected].sort((a, b) => a.pos.z - b.pos.z), [projected]);

  const edgeList = useMemo(() => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    return links
      .filter((link) => byId.has(link.sourceId) && byId.has(link.targetId))
      .map((link) => {
        const a = byId.get(link.sourceId)!;
        const b = byId.get(link.targetId)!;
        return {
          link,
          p1: project(a, positions[a.id] || { x: a.x, y: a.y, z: a.z }),
          p2: project(b, positions[b.id] || { x: b.x, y: b.y, z: b.z }),
        };
      });
  }, [links, nodes, positions, project]);

  const connectionPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (const node of nodes) {
      for (const id of node.connections) {
        pairs.add([node.id, id].sort().join(':'));
      }
    }
    return pairs.size;
  }, [nodes]);

  const selectedNode = selectedId ? nodes.find((node) => node.id === selectedId) || null : null;

  const handleMouseDown = (event: ReactMouseEvent, node?: GraphNode) => {
    if (node) {
      event.stopPropagation();
      const pos = positions[node.id] || { x: node.x, y: node.y, z: node.z };
      dragRef.current = { mode: 'node', id: node.id, startX: event.clientX, startY: event.clientY, x: pos.x, y: pos.y };
      setDraggingId(node.id);
    } else {
      dragRef.current = { mode: 'rotate', startX: event.clientX, startY: event.clientY, rotX: rotation.x, rotY: rotation.y };
      setDraggingId(null);
    }
  };

  const handleMouseMove = (event: ReactMouseEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'node' && drag.id) {
      setPositions((prev) => ({
        ...prev,
        [drag.id!]: { x: drag.x + (event.clientX - drag.startX), y: drag.y + (event.clientY - drag.startY), z: prev[drag.id!]?.z || 0 },
      }));
    } else {
      setRotation({
        x: Math.max(-1.5, Math.min(1.5, drag.rotX + (event.clientY - drag.startY) * 0.005)),
        y: drag.rotY + (event.clientX - drag.startX) * 0.005,
      });
    }
  };

  const handleMouseUp = () => {
    dragRef.current = null;
    setDraggingId(null);
  };

  const handleNodeClick = (node: GraphNode) => {
    if (connectMode) {
      if (!connectSource) {
        setConnectSource(node.id);
        return;
      }
      if (connectSource === node.id) {
        setConnectSource(null);
        return;
      }
      const source = nodes.find((item) => item.id === connectSource);
      const target = nodes.find((item) => item.id === node.id);
      setConnectSource(null);
      setConnectMode(false);
      if (source && target) void onConnect(source.id, target.id);
      return;
    }
    onSelect(node);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const node of nodes) {
      if (node.kind !== 'concept') continue;
      counts[node.category] = (counts[node.category] || 0) + 1;
    }
    return counts;
  }, [nodes]);

  const selectedColors = selectedNode ? styleFor(selectedNode) : null;

  return (
    <div className="relative h-full overflow-hidden bg-slate-950">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.16),transparent_50%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,rgba(59,130,246,0.14),transparent_50%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148,163,184,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.1) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div className="absolute left-4 top-4 z-10 max-h-[calc(100%-7rem)] w-56 overflow-y-auto rounded-2xl border border-border/50 bg-card/90 p-3 shadow-xl backdrop-blur-md">
        <div className="mb-2 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Legend</p>
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2 px-2 py-1 text-xs">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: SOURCE_STYLE.fill, boxShadow: `0 0 8px ${SOURCE_STYLE.glow}` }} />
            <span className="font-medium">Sources</span>
            <span className="ml-auto text-muted-foreground">{nodes.filter((node) => node.kind === 'source').length}</span>
          </div>
          {Object.entries(categoryCounts).map(([category, count]) => {
            const style = NODE_STYLES[category] || NODE_STYLES.default;
            return (
              <div key={category} className="flex items-center gap-2 px-2 py-1 text-xs">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: style.fill, boxShadow: `0 0 8px ${style.glow}` }} />
                <span className="capitalize">{category}</span>
                <span className="ml-auto text-muted-foreground">{count}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-2 border-t border-border/60 pt-2 text-[10px] leading-relaxed text-muted-foreground">
          Drag nodes to move · drag background to rotate · scroll to zoom
        </div>
      </div>

      <div className="absolute right-4 top-4 z-10 flex flex-wrap items-center gap-1 rounded-xl border border-border/50 bg-card/90 p-1 shadow-lg backdrop-blur-md">
        <button onClick={() => setZoom((value) => Math.max(0.4, value - 0.1))} className="rounded-lg px-2 py-1 text-sm hover:bg-accent">−</button>
        <span className="w-10 text-center text-xs font-mono text-muted-foreground">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((value) => Math.min(3, value + 0.1))} className="rounded-lg px-2 py-1 text-sm hover:bg-accent">+</button>
        <button onClick={() => { setRotation({ x: 0.3, y: 0 }); setZoom(1); }} className="rounded-lg px-2 py-1 text-sm hover:bg-accent">Reset</button>
        <button
          onClick={() => setShowLabels((value) => !value)}
          className={cn('rounded-lg px-2 py-1 text-sm hover:bg-accent', showLabels && 'bg-primary/10 text-primary')}
        >
          Labels
        </button>
        <button
          onClick={() => setAutoRotate((value) => !value)}
          className={cn('rounded-lg px-2 py-1 text-sm hover:bg-accent', autoRotate && 'bg-primary/10 text-primary')}
        >
          {autoRotate ? 'Pause' : 'Rotate'}
        </button>
        <button
          onClick={() => setShowStats((value) => !value)}
          className={cn('rounded-lg px-2 py-1 text-sm hover:bg-accent', showStats && 'bg-primary/10 text-primary')}
        >
          Stats
        </button>
        <button
          onClick={() => { setConnectMode((value) => !value); setConnectSource(null); }}
          className={cn('rounded-lg px-2 py-1 text-sm hover:bg-accent', connectMode && 'bg-primary text-primary-foreground')}
        >
          {connectMode ? 'Done connecting' : 'Connect'}
        </button>
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 800 500"
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onMouseDown={(event) => handleMouseDown(event)}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <defs>
          <radialGradient id="nodeGlow">
            <stop offset="0%" stopColor="white" stopOpacity="0.8" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill="#a855f7" />
          </marker>
        </defs>

        {edgeList.map(({ link, p1, p2 }) => {
          const highlighted = selectedId && (link.sourceId === selectedId || link.targetId === selectedId);
          return (
            <line
              key={link.id}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={highlighted ? '#a855f7' : '#475569'}
              strokeWidth={highlighted ? 2 : 1}
              strokeOpacity={highlighted ? 0.9 : 0.35}
              markerEnd={connectMode && connectSource === link.sourceId ? 'url(#arrowhead)' : 'none'}
            />
          );
        })}

        {sorted.map(({ node, pos }) => {
          const style = styleFor(node);
          const radius = (node.kind === 'source' ? 18 : 12) + node.importance * (node.kind === 'source' ? 10 : 12);
          const isSelected = selectedId === node.id;
          const isConnecting = connectMode && connectSource === node.id;
          const label = node.label.length > 32 ? `${node.label.slice(0, 30)}...` : node.label;

          return (
            <g key={node.id}>
              {isSelected && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={radius * 3}
                  fill={style.fill}
                  fillOpacity={0.15}
                  stroke={style.fill}
                  strokeWidth={1}
                  strokeDasharray="6 6"
                  opacity={0.5}>
                  <animateTransform attributeName="transform" type="rotate" from={`0 ${pos.x} ${pos.y}`} to={`360 ${pos.x} ${pos.y}`} dur="8s" repeatCount="indefinite" />
                </circle>
              )}
              <circle cx={pos.x} cy={pos.y} r={radius * 2.2} fill="url(#nodeGlow)" opacity={isSelected || isConnecting ? 0.6 : 0.28} />
              <circle
                cx={pos.x}
                cy={pos.y}
                r={radius}
                fill={style.fill}
                fillOpacity={isSelected ? 0.95 : 0.85}
                stroke={isSelected ? '#ffffff' : style.fill}
                strokeWidth={isSelected ? 3 : 2}
                style={{ cursor: 'pointer' }}
                onMouseDown={(event) => handleMouseDown(event, node)}
                onClick={() => handleNodeClick(node)}
              />
              <circle cx={pos.x - radius * 0.25} cy={pos.y - radius * 0.25} r={radius * 0.35} fill="white" fillOpacity={0.45} />
              {showLabels && (
                <text
                  x={pos.x}
                  y={pos.y + radius + 16}
                  textAnchor="middle"
                  fill={isSelected ? '#f8fafc' : '#94a3b8'}
                  fontSize={isSelected ? 13 : 11}
                  fontWeight={isSelected ? '700' : '500'}
                  style={{ pointerEvents: 'none', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.5))' }}
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {showStats && (
        <div className="absolute bottom-4 right-4 w-64 rounded-2xl border border-border/50 bg-card/95 p-4 shadow-xl backdrop-blur-md">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <span className="h-2 w-2 rounded-full bg-green-500" />
            Graph statistics
          </h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">Nodes</span><span className="font-medium">{nodes.length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Connections</span><span className="font-medium">{connectionPairs}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Average importance</span><span className="font-medium">{nodes.length ? (nodes.reduce((sum, node) => sum + node.importance, 0) / nodes.length).toFixed(2) : '0.00'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Connected nodes</span><span className="font-medium">{nodes.filter((node) => node.connections.length > 0).length}</span></div>
          </div>
          <div className="mt-3 border-t border-border/60 pt-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Types</p>
            <div className="space-y-1">
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: SOURCE_STYLE.fill }} />Sources</span><span>{nodes.filter((node) => node.kind === 'source').length}</span></div>
              {Object.entries(categoryCounts).map(([category, count]) => {
                const style = NODE_STYLES[category] || NODE_STYLES.default;
                return (
                  <div key={category} className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 capitalize"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: style.fill }} />{category}</span>
                    <span>{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {connectMode && (
        <div className="absolute left-1/2 top-4 z-20 -translate-x-1/2 animate-pulse rounded-lg bg-primary/90 px-3 py-2 text-xs font-medium text-primary-foreground">
          {connectSource ? 'Click a second node to connect it.' : 'Connect mode: click a source node, then a target node.'}
        </div>
      )}

      {busy && (
        <div className="absolute bottom-4 left-4 z-20 animate-pulse rounded-lg bg-primary/90 px-3 py-2 text-xs font-medium text-primary-foreground">
          Saving connection...
        </div>
      )}

      {selectedColors && selectedNode && (
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg bg-slate-950/80 px-3 py-2 text-[11px] text-slate-300">
          <span className="font-semibold" style={{ color: selectedColors.fill }}>●</span>{' '}
          {selectedNode.kind === 'source' ? 'Source' : selectedNode.category} · {selectedNode.label}
        </div>
      )}
    </div>
  );
}

function WikiView({
  concepts,
  links,
  onSelect,
  onChanged,
  onNotice,
  onNewConcept,
}: {
  concepts: any[];
  links: GraphLink[];
  onSelect: (selection: Selection) => void;
  onChanged: () => void | Promise<void>;
  onNotice: (message: string) => void;
  onNewConcept: () => void;
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');
  const [sort, setSort] = useState<'newest' | 'importance'>('newest');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', type: 'concept', domain: '', definition: '', body: '', tags: '', importance: 0.6 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const types = useMemo(() => [...new Set(concepts.map((concept) => concept.type || 'concept'))].sort(), [concepts]);
  const domains = useMemo(() => [...new Set(concepts.map((concept) => concept.domain).filter(Boolean))] as string[], [concepts]);

  const filtered = useMemo(() => {
    const search = query.toLowerCase().trim();
    return concepts
      .filter((concept) => typeFilter === 'all' || (concept.type || 'concept') === typeFilter)
      .filter((concept) => domainFilter === 'all' || concept.domain === domainFilter)
      .filter((concept) => {
        if (!search) return true;
        return [concept.title, concept.definition, concept.summary, concept.body, concept.domain, ...(concept.tags || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);
      })
      .sort((a, b) => {
        if (sort === 'importance') return (b.importance || 0) - (a.importance || 0);
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [concepts, query, typeFilter, domainFilter, sort]);

  const linkCount = (conceptId: string) =>
    links.filter((link) => (link.sourceId === conceptId && link.sourceType === 'CONCEPT') || (link.targetId === conceptId && link.targetType === 'CONCEPT')).length;

  const createConcept = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setError('Title is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/second-brain/concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          type: form.type,
          domain: form.domain || 'general',
          definition: form.definition,
          body: form.body,
          tags: String(form.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
          importance: Number(form.importance) || 0.5,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Failed to create concept');
      setShowForm(false);
      setForm({ title: '', type: 'concept', domain: '', definition: '', body: '', tags: '', importance: 0.6 });
      await onChanged();
      onNotice('Concept created');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create concept');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Wiki</h2>
          <p className="text-sm text-muted-foreground">{concepts.length} concepts · {links.filter((link) => link.sourceType === 'CONCEPT' && link.targetType === 'CONCEPT').length} concept links</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowForm((value) => !value)} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">New concept</button>
          <button onClick={onNewConcept} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">+ Ingest source</button>
        </div>
      </div>

      <div className="mb-4 grid gap-2 md:grid-cols-4">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search concepts..." className="rounded-lg border bg-background px-3 py-2 text-sm md:col-span-2" />
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="all">All types</option>
          {types.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <select value={domainFilter} onChange={(event) => setDomainFilter(event.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="all">All domains</option>
          {domains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
        </select>
        <select value={sort} onChange={(event) => setSort(event.target.value as 'newest' | 'importance')} className="rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="newest">Newest</option>
          <option value="importance">Importance</option>
        </select>
      </div>

      {showForm && (
        <form onSubmit={createConcept} className="mb-4 space-y-3 rounded-2xl border border-border bg-card p-4">
          <div className="grid gap-2 md:grid-cols-2">
            <input value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} placeholder="Concept title" className="rounded-lg border bg-background px-3 py-2 text-sm" />
            <input value={form.domain} onChange={(event) => setForm((prev) => ({ ...prev, domain: event.target.value }))} placeholder="Domain (e.g. psychology)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
            <input value={form.type} onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))} placeholder="Type (mental-model, framework...)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
            <input value={form.tags} onChange={(event) => setForm((prev) => ({ ...prev, tags: event.target.value }))} placeholder="Tags (comma separated)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
          </div>
          <textarea value={form.definition} onChange={(event) => setForm((prev) => ({ ...prev, definition: event.target.value }))} placeholder="One-sentence definition" rows={2} className="w-full rounded-lg border bg-background px-3 py-2 text-sm" />
          <textarea value={form.body} onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))} placeholder="Body (Markdown)" rows={6} className="w-full rounded-lg border bg-background px-3 py-2 text-sm font-mono" />
          <div className="flex items-center gap-2">
            <label className="text-sm">Importance</label>
            <input type="range" min={0.1} max={1} step={0.05} value={form.importance} onChange={(event) => setForm((prev) => ({ ...prev, importance: Number(event.target.value) }))} className="flex-1" />
            <span className="w-10 text-right text-xs text-muted-foreground">{Math.round(Number(form.importance) * 100)}%</span>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? 'Creating...' : 'Create concept'}</button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border px-3 py-2 text-sm">Cancel</button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="text-lg font-semibold">No concepts yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Ingest a source or create a concept manually to start your wiki.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={onNewConcept} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Ingest source</button>
            <button onClick={() => setShowForm(true)} className="rounded-lg border px-3 py-2 text-sm">New concept</button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((concept) => {
            const style = NODE_STYLES[concept.type] || NODE_STYLES.default;
            return (
              <button
                key={concept.id}
                onClick={() => onSelect({ kind: 'concept', id: concept.id })}
                className="flex flex-col rounded-2xl border border-border bg-card p-4 text-left transition-all hover:border-primary/40 hover:shadow-md"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: style.fill }} />
                  <h3 className="font-semibold">{concept.title}</h3>
                  <span className="ml-auto rounded-md bg-muted px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{concept.type}</span>
                </div>
                <p className="line-clamp-3 text-sm text-muted-foreground">{concept.definition || concept.summary || concept.body?.slice(0, 220) || 'No definition yet.'}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {concept.domain && <span className="rounded-md bg-muted px-2 py-0.5 text-[11px]">{concept.domain}</span>}
                  {(concept.tags || []).slice(0, 4).map((tag: string) => (
                    <span key={tag} className="rounded-md bg-muted px-2 py-0.5 text-[11px]">#{tag}</span>
                  ))}
                </div>
                <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-muted-foreground">
                  <span>Importance {Math.round((concept.importance || 0.5) * 100)}%</span>
                  <span>{linkCount(concept.id)} links</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SourcesView({
  sources,
  links,
  processingId,
  onProcess,
  onSelect,
  onIngest,
}: {
  sources: any[];
  links: GraphLink[];
  processingId: string | null;
  onProcess: (id: string) => Promise<void>;
  onSelect: (selection: Selection) => void;
  onIngest: () => void;
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const types = useMemo(() => [...new Set(sources.map((source) => source.type || 'note'))].sort(), [sources]);

  const filtered = useMemo(() => {
    const search = query.toLowerCase().trim();
    return sources
      .filter((source) => typeFilter === 'all' || source.type === typeFilter)
      .filter((source) => statusFilter === 'all' || source.status === statusFilter)
      .filter((source) => {
        if (!search) return true;
        return [source.title, source.summary, source.keyTakeaways, source.author, source.type, ...(source.tags || []), ...(source.domains || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sources, query, typeFilter, statusFilter]);

  const connectionCount = (sourceId: string) => links.filter((link) => link.sourceId === sourceId && link.sourceType === 'SOURCE').length;

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Sources</h2>
          <p className="text-sm text-muted-foreground">{sources.length} sources · {sources.filter(needsProcessing).length} needing processing</p>
        </div>
        <button onClick={onIngest} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">+ Ingest source</button>
      </div>

      <div className="mb-4 grid gap-2 md:grid-cols-4">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search sources..." className="rounded-lg border bg-background px-3 py-2 text-sm md:col-span-2" />
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="all">All types</option>
          {types.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="all">All statuses</option>
          <option value="ready">Ready</option>
          <option value="processing">Processing</option>
          <option value="error">Error</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="text-lg font-semibold">No sources yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a book, article, note, or URL to start building your second brain.</p>
          <div className="mt-4 flex justify-center gap-2">
            <button onClick={onIngest} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Ingest a source</button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((source) => {
            const processing = source.status === 'processing';
            const failed = source.status === 'error';
            return (
              <div key={source.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button onClick={() => onSelect({ kind: 'source', id: source.id })} className="min-w-0 flex-1 text-left">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{source.title}</h3>
                      <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{source.type}</span>
                      {source.author && <span className="text-xs text-muted-foreground">{source.author}</span>}
                      <span className="text-[11px] text-muted-foreground">{formatDate(source.createdAt)}</span>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{source.summary || source.keyTakeaways?.split('\n')[0] || 'No summary yet.'}</p>
                  </button>
                  <div className="flex flex-wrap items-center gap-1">
                    {source.status === 'error' && (
                      <span className="rounded-md bg-destructive/10 px-2 py-1 text-[10px] text-destructive">error</span>
                    )}
                    {processing && <span className="rounded-md bg-primary/10 px-2 py-1 text-[10px] text-primary">processing</span>}
                    {needsProcessing(source) && !processing && (
                      <button
                        onClick={() => void onProcess(source.id)}
                        disabled={processingId === source.id}
                        className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
                      >
                        {processingId === source.id ? 'Processing...' : failed ? 'Retry' : 'Process with AI'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {(source.tags || []).slice(0, 8).map((tag: string) => (
                    <span key={tag} className="rounded-md bg-muted px-2 py-0.5 text-[11px]">#{tag}</span>
                  ))}
                  {(source.domains || []).slice(0, 4).map((domain: string) => (
                    <span key={domain} className="rounded-md bg-muted px-2 py-0.5 text-[11px]">{domain}</span>
                  ))}
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {source.contentLength != null ? `${source.contentLength.toLocaleString()} chars` : 'No text'} · {connectionCount(source.id)} links
                  </span>
                </div>
                {source.keyTakeaways && (
                  <ul className="mt-2 grid gap-1 text-sm text-muted-foreground md:grid-cols-2">
                    {source.keyTakeaways.split('\n').filter(Boolean).slice(0, 4).map((line: string, index: number) => (
                      <li key={index} className="line-clamp-1">• {line.replace(/^-\s*/, '')}</li>
                    ))}
                  </ul>
                )}
                {failed && source.error && <p className="mt-2 text-xs text-destructive">{source.error}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IngestView({
  sources,
  onChanged,
  onNotice,
  onProcess,
  processingId,
  onSelectSource,
}: {
  sources: any[];
  onChanged: () => void | Promise<void>;
  onNotice: (message: string) => void;
  onProcess: (id: string) => Promise<void>;
  processingId: string | null;
  onSelectSource: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('article');
  const [author, setAuthor] = useState('');
  const [url, setUrl] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [depth, setDepth] = useState<'standard' | 'detailed'>('standard');
  const [busy, setBusy] = useState<'ai' | 'note' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [fileName, setFileName] = useState('');

  const inbox = useMemo(() => sources.filter(needsProcessing).slice(0, 20), [sources]);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!/\.(md|txt|markdown)$/i.test(file.name)) {
      setError('Choose a Markdown or plain-text file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setContent(text);
      setTitle((prev) => prev || file.name.replace(/\.(md|txt|markdown)$/i, ''));
      setError('');
    };
    reader.readAsText(file);
  };

  const ingest = async () => {
    setBusy('ai');
    setError('');
    setResult(null);
    try {
      if (!content.trim() && !url.trim()) throw new Error('Add source text or a URL.');
      const response = await fetch('/api/second-brain/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, type, author, url, content, tags: String(tags || '').split(','), depth }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Ingest failed');
      setResult(payload);
      await onChanged();
      onNotice(`Ingested ${payload.source?.title || 'source'} · ${payload.concepts?.length || 0} concepts`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ingest failed');
    } finally {
      setBusy(null);
    }
  };

  const capture = async () => {
    if (!content.trim()) {
      setError('Add note text first.');
      return;
    }
    setBusy('note');
    setError('');
    try {
      const response = await fetch('/api/second-brain/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, type: 'note', content, tags: String(tags || '').split(',') }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Capture failed');
      setContent('');
      setTitle('');
      setUrl('');
      setAuthor('');
      setTags('');
      setFileName('');
      await onChanged();
      onNotice('Note captured to the inbox');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.9fr)]">
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Ingest</h2>
            <span className="text-xs text-muted-foreground">AI extracts concepts · links them to existing notes · updates the vault</span>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title (optional)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
            <select value={type} onChange={(event) => setType(event.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm">
              <option value="book">Book</option>
              <option value="article">Article</option>
              <option value="post">Post</option>
              <option value="note">Note</option>
              <option value="video">Video</option>
              <option value="podcast">Podcast</option>
              <option value="pdf">PDF / paper</option>
            </select>
            <input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Author (optional)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="URL (optional, fetched server-side)" className="rounded-lg border bg-background px-3 py-2 text-sm" />
          </div>

          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Paste source text here, or upload a .md / .txt file..."
            rows={10}
            className="mt-2 w-full rounded-lg border bg-background px-3 py-2 font-mono text-sm"
          />

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-lg border px-3 py-2 text-sm hover:bg-accent">
              Attach file
              <input type="file" accept=".md,.txt,.markdown,text/markdown,text/plain" onChange={handleFile} className="hidden" />
            </label>
            {fileName && <span className="text-xs text-muted-foreground">{fileName}</span>}
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Tags (comma separated)" className="min-w-[200px] flex-1 rounded-lg border bg-background px-3 py-2 text-sm" />
            <select value={depth} onChange={(event) => setDepth(event.target.value as 'standard' | 'detailed')} className="rounded-lg border bg-background px-3 py-2 text-sm">
              <option value="standard">Standard (4-6 concepts)</option>
              <option value="detailed">Detailed (8-12 concepts)</option>
            </select>
          </div>

          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => void ingest()}
              disabled={busy !== null}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {busy === 'ai' ? 'Processing...' : 'Ingest with AI'}
            </button>
            <button
              onClick={() => void capture()}
              disabled={busy !== null}
              className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
            >
              {busy === 'note' ? 'Saving...' : 'Save as note'}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-2 text-lg font-bold">Inbox</h2>
          <p className="mb-3 text-sm text-muted-foreground">Quick notes and unprocessed sources can be turned into concepts.</p>
          {inbox.length === 0 ? (
            <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">Nothing waiting. Everything is processed.</p>
          ) : (
            <div className="space-y-2">
              {inbox.map((source) => (
                <div key={source.id} className="rounded-xl border border-border p-3">
                  <button onClick={() => onSelectSource(source.id)} className="block w-full text-left">
                    <p className="truncate text-sm font-medium">{source.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {source.type} · {formatDate(source.createdAt)} · {source.contentLength != null ? `${source.contentLength.toLocaleString()} chars` : 'no text'}
                    </p>
                  </button>
                  <button
                    onClick={() => void onProcess(source.id)}
                    disabled={processingId === source.id}
                    className="mt-2 rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {processingId === source.id ? 'Processing...' : source.status === 'error' ? 'Retry processing' : 'Process with AI'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {result && (
        <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">{result.source?.title || 'Source ingested'}</h2>
              <p className="text-sm text-muted-foreground">{result.concepts?.length || 0} concepts · {result.links?.length || 0} links</p>
            </div>
            <button onClick={() => setResult(null)} className="rounded-lg border px-2.5 py-1 text-sm">Dismiss</button>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-card/60 p-3">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Summary</h3>
              <p className="text-sm">{result.source?.summary || 'No summary.'}</p>
              {result.source?.keyTakeaways && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                  {result.source.keyTakeaways.split('\n').filter(Boolean).slice(0, 6).map((line: string, index: number) => (
                    <li key={index}>{line.replace(/^-\s*/, '')}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">New concepts</h3>
              <div className="flex flex-wrap gap-1">
                {(result.concepts || []).map((concept: any) => (
                  <span key={concept.id} className="rounded-full bg-card px-2 py-1 text-xs">{concept.title}</span>
                ))}
                {!result.concepts?.length && <span className="text-sm text-muted-foreground">No new concepts (reused existing notes).</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AskView({
  concepts,
  sources,
  onIngest,
  onNotice,
}: {
  concepts: any[];
  sources: any[];
  onIngest: () => void;
  onNotice: (message: string) => void;
}) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const suggestions = [
    'What mental models relate to organizational change?',
    'Summarize what I know about decision-making under uncertainty.',
    'Which concepts connect incentives to team motivation?',
  ];

  const ask = async () => {
    if (!question.trim()) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/second-brain/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Ask failed');
      setAnswer(payload);
      onNotice('Answer generated from your second brain');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ask failed');
    } finally {
      setBusy(false);
    }
  };

  if (concepts.length === 0 && sources.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h2 className="text-lg font-bold">Ask your second brain</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ingest a source first, then ask cross-domain questions with citations.</p>
          <button onClick={onIngest} className="mt-4 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Ingest a source</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="max-w-4xl">
        <h2 className="text-lg font-bold">Ask your second brain</h2>
        <p className="text-sm text-muted-foreground">Synthesize across sources and concepts, with citations.</p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void ask();
            }}
            placeholder="Ask a question about what you know..."
            className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
          />
          <button onClick={() => void ask()} disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
            {busy ? 'Thinking...' : 'Ask'}
          </button>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions.map((suggestion) => (
            <button key={suggestion} onClick={() => setQuestion(suggestion)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent">
              {suggestion}
            </button>
          ))}
        </div>

        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        {answer && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-md bg-muted px-2 py-0.5">{answer.usedConcepts || 0} concepts</span>
                <span className="rounded-md bg-muted px-2 py-0.5">{answer.usedSources || 0} sources</span>
              </div>
              <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed">{answer.answer}</div>
            </div>
            {answer.concepts?.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Concepts used</h3>
                <div className="flex flex-wrap gap-1.5">
                  {answer.concepts.map((concept: any) => (
                    <span key={concept.id} className="rounded-full bg-muted px-2.5 py-1 text-xs">{concept.title}</span>
                  ))}
                </div>
              </div>
            )}
            {answer.sources?.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sources used</h3>
                <div className="space-y-1">
                  {answer.sources.map((source: any) => (
                    <div key={source.id} className="text-sm">
                      <span className="font-medium">{source.title}</span>
                      {source.author && <span className="text-muted-foreground"> · {source.author}</span>}
                      {source.url && (
                        <a href={source.url} target="_blank" rel="noreferrer" className="ml-2 text-primary underline">
                          link
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function VaultView({
  data,
  onExport,
  onImportFile,
  onNotice,
}: {
  data: GraphData;
  onExport: () => void;
  onImportFile: (file: File) => void;
  onNotice: (message: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const domains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const concept of data.concepts) counts.set(concept.domain || 'general', (counts.get(concept.domain || 'general') || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.concepts]);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const concept of data.concepts) for (const tag of concept.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  }, [data.concepts]);

  const requestImport = (file: File) => {
    if (!window.confirm('Importing replaces your current second brain. Continue?')) return;
    onImportFile(file);
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Vault</h2>
          <p className="text-sm text-muted-foreground">Export Obsidian-compatible Markdown or import a previous vault.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onExport} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Export ZIP</button>
          <button onClick={() => fileRef.current?.click()} className="rounded-lg border px-3 py-2 text-sm">Import</button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,.json,application/zip,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) requestImport(file);
              event.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Sources', data.stats.sources],
          ['Concepts', data.stats.concepts],
          ['Links', data.stats.links],
          ['Domains', data.stats.domains],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-lg font-semibold">Vault structure</h3>
          <pre className="overflow-x-auto rounded-xl bg-muted p-3 text-xs leading-relaxed">
{`books/           # one .md per book
articles/        # one .md per article
posts/           # written output
notes/           # notes and other sources
wiki/<domain>/   # one .md per concept
index.md         # master catalog
log.md           # operations log
CLAUDE.md        # schema for Claude Code
manifest.json    # full data for import`}
          </pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={onExport} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">Download vault</button>
            <button onClick={() => onNotice('Open the exported ZIP in Obsidian as a vault to browse the graph and backlinks.')} className="rounded-lg border px-3 py-2 text-sm hover:bg-accent">How it works</button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-lg font-semibold">Index preview</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Domains</p>
              {domains.length === 0 ? <p className="text-sm text-muted-foreground">No domains yet.</p> : (
                <div className="space-y-1 text-sm">
                  {domains.map(([domain, count]) => (
                    <div key={domain} className="flex items-center justify-between">
                      <span className="capitalize">{domain}</span>
                      <span className="text-muted-foreground">{count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Top tags</p>
              {tags.length === 0 ? <p className="text-sm text-muted-foreground">No tags yet.</p> : (
                <div className="flex flex-wrap gap-1">
                  {tags.map(([tag, count]) => (
                    <span key={tag} className="rounded-md bg-muted px-2 py-0.5 text-xs">#{tag} ({count})</span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Import:</span> upload the exported ZIP (or its manifest.json) to replace this vault. Both ZIP and JSON are accepted.
          </div>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="mb-2 text-lg font-semibold">Activity</h3>
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {data.events.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <div className="divide-y divide-border/70">
              {data.events.slice(0, 50).map((event: any) => (
                <div key={event.id} className="p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-muted px-2 py-0.5 uppercase text-muted-foreground">{event.type}</span>
                    <span className="text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium">{event.title}</p>
                  {event.body && <p className="text-sm text-muted-foreground">{event.body}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SecondBrain() {
  const [tab, setTab] = useState<Tab>('graph');
  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Selection | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/second-brain/graph');
      if (!response.ok) throw new Error('Failed to load second brain');
      setData(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load second brain');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const nodes = useMemo(() => (data ? buildNodes(data) : []), [data]);
  const concepts = useMemo(() => data?.concepts || [], [data]);
  const sources = useMemo(() => data?.sources || [], [data]);
  const inboxCount = useMemo(() => sources.filter(needsProcessing).length, [sources]);

  const openConcept = (id: string) => {
    setSelected({ kind: 'concept', id });
    setTab('wiki');
  };

  const openSource = (id: string) => {
    setSelected({ kind: 'source', id });
    setTab('sources');
  };

  const handleConnect = async (sourceId: string, targetId: string) => {
    setConnecting(true);
    try {
      const source = nodes.find((node) => node.id === sourceId);
      const target = nodes.find((node) => node.id === targetId);
      const relation = source?.kind === 'source' || target?.kind === 'source' ? 'covers' : 'related';
      const response = await fetch('/api/second-brain/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceType: source?.kind === 'source' ? 'SOURCE' : 'CONCEPT', sourceId, targetType: target?.kind === 'source' ? 'SOURCE' : 'CONCEPT', targetId, relation }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'Failed to connect');
      }
      setNotice('Connection added');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect');
    } finally {
      setConnecting(false);
    }
  };

  const handleProcess = async (id: string) => {
    setProcessingId(id);
    setError('');
    try {
      const response = await fetch('/api/second-brain/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: id, depth: 'standard' }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Failed to process source');
      setNotice('Source processed into the wiki');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process source');
    } finally {
      setProcessingId(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    try {
      const response = await fetch('/api/second-brain/export');
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `second-brain-vault-${new Date().toISOString().slice(0, 10)}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice('Vault exported');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setImporting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch('/api/second-brain/import', { method: 'POST', body: formData });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || 'Import failed');
      setNotice(`Vault imported: ${payload.sources || 0} sources, ${payload.concepts || 0} concepts`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'graph', label: 'Graph' },
    { id: 'wiki', label: 'Wiki', count: data?.stats.concepts },
    { id: 'sources', label: 'Sources', count: data?.stats.sources },
    { id: 'ingest', label: 'Ingest', count: inboxCount || undefined },
    { id: 'ask', label: 'Ask' },
    { id: 'vault', label: 'Vault' },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <div className="border-b border-border bg-card/80 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 text-lg shadow-lg shadow-purple-500/30">🧠</span>
            <div>
              <h2 className="text-lg font-bold">Second Brain</h2>
              <p className="text-xs text-muted-foreground">AI-native wiki · ingest sources, generate linked concepts, ask with citations</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void handleExport()} disabled={exporting} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
              {exporting ? 'Exporting...' : 'Export ZIP'}
            </button>
            <button onClick={() => importRef.current?.click()} disabled={importing} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
              {importing ? 'Importing...' : 'Import'}
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  if (window.confirm('Importing replaces your current second brain. Continue?')) void handleImportFile(file);
                }
                event.target.value = '';
              }}
            />
            <button onClick={() => setTab('ingest')} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              + Ingest
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-1 overflow-x-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors',
                tab === item.id ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              {item.label}
              {item.count != null && item.count > 0 && <span className="rounded-full bg-muted px-1.5 text-[10px]">{item.count}</span>}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 border-b border-border bg-primary/5 px-4 py-2 text-sm">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-muted-foreground hover:text-foreground" aria-label="Dismiss">✕</button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 border-b border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <span>{error}</span>
          <button onClick={() => setError('')} className="hover:text-foreground" aria-label="Dismiss">✕</button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        {loading && (
          <div className="flex h-full items-center justify-center">
            <div className="text-sm text-muted-foreground">Loading your second brain...</div>
          </div>
        )}

        {!loading && error && !data && (
          <div className="flex h-full items-center justify-center p-6">
            <div className="max-w-md text-center">
              <p className="text-lg font-semibold">Could not load the second brain</p>
              <p className="mt-1 text-sm text-muted-foreground">{error}</p>
              <button onClick={() => void load()} className="mt-4 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">Try again</button>
            </div>
          </div>
        )}

        {!loading && data && (
          <>
            {tab === 'graph' && (
              <GraphView
                nodes={nodes}
                links={data.links}
                selectedId={selected?.id || null}
                onSelect={(node) => setSelected({ kind: node.kind, id: node.id })}
                onConnect={handleConnect}
                busy={connecting}
              />
            )}
            {tab === 'wiki' && (
              <WikiView
                concepts={concepts}
                links={data.links}
                onSelect={(selection) => openConcept(selection.id)}
                onChanged={load}
                onNotice={setNotice}
                onNewConcept={() => setTab('ingest')}
              />
            )}
            {tab === 'sources' && (
              <SourcesView
                sources={sources}
                links={data.links}
                processingId={processingId}
                onProcess={handleProcess}
                onSelect={(selection) => openSource(selection.id)}
                onIngest={() => setTab('ingest')}
              />
            )}
            {tab === 'ingest' && (
              <IngestView
                sources={sources}
                onChanged={load}
                onNotice={setNotice}
                onProcess={handleProcess}
                processingId={processingId}
                onSelectSource={openSource}
              />
            )}
            {tab === 'ask' && <AskView concepts={concepts} sources={sources} onIngest={() => setTab('ingest')} onNotice={setNotice} />}
            {tab === 'vault' && <VaultView data={data} onExport={() => void handleExport()} onImportFile={handleImportFile} onNotice={setNotice} />}
          </>
        )}
      </div>

      {selected && data && (
        <ConceptSourceDetail
          selected={selected}
          concepts={concepts}
          sources={sources}
          links={data.links}
          onClose={() => setSelected(null)}
          onSelect={setSelected}
          onChanged={load}
          onProcess={handleProcess}
          processingId={processingId}
        />
      )}
    </div>
  );
}