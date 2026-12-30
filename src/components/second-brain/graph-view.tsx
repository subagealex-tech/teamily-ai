'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCw, Maximize2, ZoomIn, ZoomOut, Link2, X, Tag, Sparkles, Filter,
  MousePointer2, Crosshair, Loader2, Check, Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { type Concept, type SourceCard, type SBLink, type NotifyFn, getDomainColor } from './types';

interface SimNode {
  key: string;
  id: string;
  kind: 'concept' | 'source';
  title: string;
  domain: string;
  status: string;
  type: string;
  definition: string;
  tags: string[];
  importance: number;
  degree: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  dragging: boolean;
}

interface SimEdge {
  link: SBLink;
  source: SimNode;
  target: SimNode;
}

interface ScreenPos {
  sx: number;
  sy: number;
  r: number;
  persp: number;
}

interface GraphViewProps {
  concepts: Concept[];
  sources: SourceCard[];
  links: SBLink[];
  active: boolean;
  selectedNode?: { kind: 'concept' | 'source'; id: string } | null;
  onSelectNode: (kind: 'concept' | 'source', id: string) => void;
  onCreateLink: (sourceType: string, sourceId: string, targetType: string, targetId: string, relation: string) => Promise<void>;
  onUpdateLink: (linkId: string, relation: string) => Promise<void>;
  onDeleteLink: (linkId: string) => Promise<void>;
  onNotify: NotifyFn;
  onSeedSample?: () => Promise<void>;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function rotatePoint3D(x: number, y: number, z: number, az: number, el: number) {
  // Around Y by az
  const x1 = x * Math.cos(az) + z * Math.sin(az);
  const z1 = -x * Math.sin(az) + z * Math.cos(az);
  // Around X by el
  const y2 = y * Math.cos(el) - z1 * Math.sin(el);
  const z2 = y * Math.sin(el) + z1 * Math.cos(el);
  return { x: x1, y: y2, z: z2 };
}

function unrotate3D(x: number, y: number, z: number, az: number, el: number) {
  // Inverse around X by -el
  const y1 = y * Math.cos(-el) - z * Math.sin(-el);
  const z1 = y * Math.sin(-el) + z * Math.cos(-el);
  // Inverse around Y by -az
  const x2 = x * Math.cos(-az) + z1 * Math.sin(-az);
  return { x: x2, y: y1, z: z1 };
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function GraphView({
  concepts,
  sources,
  links,
  active,
  selectedNode,
  onSelectNode,
  onCreateLink,
  onUpdateLink,
  onDeleteLink,
  onNotify,
  onSeedSample,
}: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [kindFilter, setKindFilter] = useState<'all' | 'concept' | 'source'>('all');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [rotate3D, setRotate3D] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromKey, setConnectFromKey] = useState<string | null>(null);
  const [pendingLink, setPendingLink] = useState<{ source: SimNode; target: SimNode } | null>(null);
  const [relationDraft, setRelationDraft] = useState('related');
  const [selectedEdge, setSelectedEdge] = useState<{ link: SBLink; sourceTitle: string; targetTitle: string } | null>(null);
  const [edgeRelationEdit, setEdgeRelationEdit] = useState('');
  const [savingEdge, setSavingEdge] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{ node: SimNode; sx: number; sy: number } | null>(null);
  const [nodeCount, setNodeCount] = useState(0);
  const [zoomPct, setZoomPct] = useState(100);
  const [seedLoading, setSeedLoading] = useState(false);

  const nodesMapRef = useRef<Map<string, SimNode>>(new Map());
  const simNodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<SimEdge[]>([]);
  const neighborsRef = useRef<Map<string, Set<string>>>(new Map());
  const screenPosRef = useRef<Map<string, ScreenPos>>(new Map());
  const viewRef = useRef({ x: 0, y: 0, scale: 1 });
  const camRef = useRef({ az: 0.45, el: -0.5 });
  const alphaRef = useRef(0.8);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);

  // Refs mirrored for RAF & event handlers
  const activeRef = useRef(active);
  const rotate3DRef = useRef(rotate3D);
  const autoRotateRef = useRef(autoRotate);
  const showLabelsRef = useRef(showLabels);
  const connectModeRef = useRef(connectMode);
  const connectFromKeyRef = useRef(connectFromKey);
  const searchRef = useRef(search);
  const selectedNodeRef = useRef(selectedNode);
  const hoverKeyRef = useRef<string | null>(null);
  const selectedEdgeIdRef = useRef<string | null>(null);
  const sizeRef = useRef({ width: 900, height: 600 });

  activeRef.current = active;
  rotate3DRef.current = rotate3D;
  autoRotateRef.current = autoRotate;
  showLabelsRef.current = showLabels;
  connectModeRef.current = connectMode;
  connectFromKeyRef.current = connectFromKey;
  searchRef.current = search;
  selectedNodeRef.current = selectedNode;
  selectedEdgeIdRef.current = selectedEdge?.link.id || null;

  const domains = useMemo(() => {
    const s = new Set<string>();
    concepts.forEach((c) => c.domain && s.add(c.domain));
    sources.forEach((src) => (src.domains || []).forEach((d) => s.add(d)));
    return [...s].sort();
  }, [concepts, sources]);

  const projectNode = useCallback((n: SimNode, width: number, height: number): ScreenPos => {
    const view = viewRef.current;
    if (rotate3DRef.current) {
      const r = rotatePoint3D(n.x, n.y, n.z, camRef.current.az, camRef.current.el);
      const persp = 850 / Math.max(200, 850 + r.z);
      return {
        sx: width / 2 + view.x + r.x * view.scale * persp,
        sy: height / 2 + view.y + r.y * view.scale * persp,
        r: n.radius * persp * view.scale,
        persp,
      };
    }
    return {
      sx: width / 2 + view.x + n.x * view.scale,
      sy: height / 2 + view.y + n.y * view.scale,
      r: n.radius * view.scale,
      persp: 1,
    };
  }, []);

  const projectEdgePoint = useCallback((x: number, y: number, width: number, height: number) => {
    const view = viewRef.current;
    if (rotate3DRef.current) {
      const r = rotatePoint3D(x, y, 0, camRef.current.az, camRef.current.el);
      const persp = 850 / Math.max(200, 850 + r.z);
      return { sx: width / 2 + view.x + r.x * view.scale * persp, sy: height / 2 + view.y + r.y * view.scale * persp };
    }
    return { sx: width / 2 + view.x + x * view.scale, sy: height / 2 + view.y + y * view.scale };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = sizeRef.current;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const isDark = document.documentElement.classList.contains('dark');

    // Subtle dot grid background that pans & zooms with camera
    const view = viewRef.current;
    const gridStep = Math.max(18, 36 * view.scale);
    const startX = ((width / 2 + view.x) % gridStep + gridStep) % gridStep;
    const startY = ((height / 2 + view.y) % gridStep + gridStep) % gridStep;
    ctx.fillStyle = isDark ? 'rgba(148,163,184,0.13)' : 'rgba(100,116,139,0.14)';
    for (let gx = startX; gx < width; gx += gridStep) {
      for (let gy = startY; gy < height; gy += gridStep) {
        ctx.fillRect(gx - 0.7, gy - 0.7, 1.4, 1.4);
      }
    }

    const nodes = simNodesRef.current;
    const nodeMap = nodesMapRef.current;
    const screenPos = new Map<string, ScreenPos>();
    for (const n of nodes) screenPos.set(n.key, projectNode(n, width, height));
    screenPosRef.current = screenPos;

    // Sort by depth in 3D so nearer nodes paint over farther ones
    const drawOrder = [...nodes];
    if (rotate3DRef.current) {
      drawOrder.sort((a, b) => {
        const pa = projectNode(a, width, height).persp;
        const pb = projectNode(b, width, height).persp;
        return pa - pb;
      });
    }

    const hoverKey = hoverKeyRef.current;
    const selNode = selectedNodeRef.current;
    const selNodeKey = selNode ? `${selNode.kind === 'source' ? 'SOURCE' : 'CONCEPT'}:${selNode.id}` : null;
    const focusKey = hoverKey || selNodeKey || connectFromKeyRef.current;
    const neighborSet = focusKey ? neighborsRef.current.get(focusKey) || new Set<string>() : null;
    const q = searchRef.current.trim().toLowerCase();

    const matchesSearch = (n: SimNode) => {
      if (!q) return true;
      return `${n.title} ${n.domain} ${n.tags.join(' ')}`.toLowerCase().includes(q);
    };

    // Draw edges
    for (const e of edgesRef.current) {
      const p1 = screenPos.get(e.source.key);
      const p2 = screenPos.get(e.target.key);
      if (!p1 || !p2) continue;
      const isSelEdge = e.link.id === selectedEdgeIdRef.current;
      const touchesFocus = focusKey && (e.source.key === focusKey || e.target.key === focusKey);
      const dimmed = (focusKey && !touchesFocus) || (q && !matchesSearch(e.source) && !matchesSearch(e.target));

      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      if (isSelEdge) {
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 1;
      } else if (touchesFocus) {
        ctx.strokeStyle = e.source.kind === e.target.kind ? '#6366f1' : '#0ea5e9';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.85;
      } else {
        ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.5)' : 'rgba(100,116,139,0.42)';
        ctx.lineWidth = 1;
        ctx.globalAlpha = dimmed ? 0.12 : 0.55;
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Subtle direction arrowhead for non-wikilink concept links
      if (touchesFocus || isSelEdge) {
        const angle = Math.atan2(p2.sy - p1.sy, p2.sx - p1.sx);
        const ax = p2.sx - Math.cos(angle) * (p2.r + 4);
        const ay = p2.sy - Math.sin(angle) * (p2.r + 4);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - 6 * Math.cos(angle - 0.42), ay - 6 * Math.sin(angle - 0.42));
        ctx.lineTo(ax - 6 * Math.cos(angle + 0.42), ay - 6 * Math.sin(angle + 0.42));
        ctx.closePath();
        ctx.fillStyle = isSelEdge ? '#6366f1' : '#64748b';
        ctx.fill();
      }

      if (isSelEdge) {
        const mx = (p1.sx + p2.sx) / 2;
        const my = (p1.sy + p2.sy) / 2;
        ctx.font = '600 11px system-ui, sans-serif';
        const label = e.link.relation;
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = isDark ? 'rgba(30,27,75,0.95)' : 'rgba(238,242,255,0.96)';
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(mx - tw / 2 - 7, my - 10, tw + 14, 20, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isDark ? '#c7d2fe' : '#4338ca';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my + 0.5);
      }
    }

    // Draw nodes
    for (const n of drawOrder) {
      const pos = screenPos.get(n.key)!;
      const isHovered = hoverKey === n.key;
      const isSelected = selNodeKey === n.key;
      const isConnectFrom = connectFromKeyRef.current === n.key;
      const isNeighbor = neighborSet?.has(n.key);
      const searchMatch = matchesSearch(n);

      let alpha = 1;
      if (focusKey && !isHovered && !isSelected && !isConnectFrom && !isNeighbor) alpha = 0.28;
      if (q && !searchMatch) alpha = 0.2;

      ctx.globalAlpha = alpha;
      const r = Math.max(3, pos.r);

      // Outer glow for active nodes
      if (isHovered || isSelected || isConnectFrom) {
        ctx.beginPath();
        ctx.arc(pos.sx, pos.sy, r + 8, 0, Math.PI * 2);
        ctx.fillStyle = isConnectFrom ? 'rgba(16,185,129,0.2)' : 'rgba(99,102,241,0.2)';
        ctx.fill();
      }

      // Inbox source dashed ring
      if (n.kind === 'source' && n.status !== 'ready') {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(pos.sx, pos.sy, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = n.status === 'error' ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.beginPath();
      if (n.kind === 'source') {
        // Diamond for sources
        ctx.moveTo(pos.sx, pos.sy - r * 1.12);
        ctx.lineTo(pos.sx + r * 1.12, pos.sy);
        ctx.lineTo(pos.sx, pos.sy + r * 1.12);
        ctx.lineTo(pos.sx - r * 1.12, pos.sy);
        ctx.closePath();
      } else {
        ctx.arc(pos.sx, pos.sy, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = n.color;
      ctx.fill();
      ctx.lineWidth = isSelected || isHovered ? 2.5 : 1.5;
      ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.stroke();

      if (isConnectFrom) {
        ctx.beginPath();
        ctx.arc(pos.sx, pos.sy, r + 8, 0, Math.PI * 2);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.globalAlpha = 1;
    }

    // Rubber band when linking from a node
    if (connectFromKeyRef.current && mouseRef.current) {
      const fromPos = screenPos.get(connectFromKeyRef.current);
      if (fromPos) {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fromPos.sx, fromPos.sy);
        ctx.lineTo(mouseRef.current.x, mouseRef.current.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Labels pass (on top of circles)
    if (showLabelsRef.current || focusKey) {
      const labelNodes = [...drawOrder].sort((a, b) => b.degree - a.degree || b.importance - a.importance);
      const drawnLabelBoxes: { x: number; y: number; w: number; h: number }[] = [];

      for (const n of labelNodes) {
        const isImportant =
          n.key === hoverKey ||
          n.key === selNodeKey ||
          n.key === connectFromKeyRef.current ||
          (neighborSet && neighborSet.has(n.key) && view.scale >= 0.65) ||
          (showLabelsRef.current && (view.scale >= 0.55 || n.degree >= 2 || n.importance >= 0.75));

        if (!isImportant) continue;
        if (q && !matchesSearch(n) && n.key !== hoverKey) continue;

        const pos = screenPos.get(n.key)!;
        const text = n.title.length > 26 ? `${n.title.slice(0, 25)}…` : n.title;
        ctx.font = n.key === hoverKey || n.key === selNodeKey ? '600 11.5px system-ui, sans-serif' : '500 11px system-ui, sans-serif';
        const tw = ctx.measureText(text).width;
        const lx = pos.sx - tw / 2 - 5;
        const ly = pos.sy + pos.r + 5;
        const lh = 18;
        const lw = tw + 10;

        // Avoid label-on-label overlap for non-priority nodes
        const isPriority = n.key === hoverKey || n.key === selNodeKey || n.key === connectFromKeyRef.current;
        if (!isPriority) {
          const overlaps = drawnLabelBoxes.some((b) => lx < b.x + b.w && lx + lw > b.x && ly < b.y + b.h && ly + lh > b.y);
          if (overlaps) continue;
        }
        drawnLabelBoxes.push({ x: lx, y: ly, w: lw, h: lh });

        ctx.fillStyle = isDark ? 'rgba(15,23,42,0.86)' : 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.roundRect(lx, ly, lw, lh, 5);
        ctx.fill();

        ctx.fillStyle = n.key === hoverKey || n.key === selNodeKey
          ? (isDark ? '#a5b4fc' : '#4338ca')
          : (isDark ? '#e2e8f0' : '#1e293b');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(text, lx + 5, ly + 3);
      }
    }

    ctx.restore();
  }, [projectNode]);

  // Sync data into simulation preserving positions
  useEffect(() => {
    const oldMap = nodesMapRef.current;
    const nextMap = new Map<string, SimNode>();

    const visibleConcepts = concepts.filter((c) => {
      if (kindFilter === 'source') return false;
      if (domainFilter !== 'all' && (c.domain || 'general') !== domainFilter) return false;
      return true;
    });
    const visibleSources = sources.filter((s) => {
      if (kindFilter === 'concept') return false;
      if (domainFilter !== 'all' && !(s.domains || []).includes(domainFilter)) return false;
      return true;
    });

    const domainOrder = new Map<string, number>(domains.map((d, i) => [d, i]));

    visibleConcepts.forEach((c, i) => {
      const key = `CONCEPT:${c.id}`;
      const existing = oldMap.get(key);
      const domainIdx = domainOrder.get(c.domain || 'general') ?? 0;
      const angle = domainIdx * GOLDEN_ANGLE * 3 + i * 0.55;
      const radius = 80 + (domainIdx % 5) * 65 + Math.sqrt(i) * 40;
      const z = (domainIdx - domains.length / 2) * 18 + ((i % 7) - 3) * 12;
      nextMap.set(key, {
        key,
        id: c.id,
        kind: 'concept',
        title: c.title,
        domain: c.domain || 'general',
        status: 'concept',
        type: c.type,
        definition: c.definition || c.summary || '',
        tags: c.tags || [],
        importance: c.importance ?? 0.6,
        degree: 0,
        x: existing ? existing.x : Math.cos(angle) * radius,
        y: existing ? existing.y : Math.sin(angle) * radius,
        z: existing ? existing.z : z,
        vx: existing ? existing.vx : 0,
        vy: existing ? existing.vy : 0,
        radius: 8 + (c.importance || 0.5) * 8,
        color: getDomainColor(c.domain),
        dragging: false,
      });
    });

    visibleSources.forEach((s, i) => {
      const key = `SOURCE:${s.id}`;
      const existing = oldMap.get(key);
      const dom = (s.domains && s.domains[0]) || 'sources';
      const domainIdx = domainOrder.get(dom) ?? 0;
      const angle = i * GOLDEN_ANGLE + 1.2;
      const radius = 60 + Math.sqrt(i + 1) * 55;
      nextMap.set(key, {
        key,
        id: s.id,
        kind: 'source',
        title: s.title,
        domain: dom,
        status: s.status || 'inbox',
        type: s.type,
        definition: s.summary || '',
        tags: s.tags || [],
        importance: s.status === 'ready' ? 0.5 : 0.75,
        degree: 0,
        x: existing ? existing.x : Math.cos(angle) * radius,
        y: existing ? existing.y : Math.sin(angle) * radius,
        z: existing ? existing.z : -120 + (i % 9) * 28,
        vx: existing ? existing.vx : 0,
        vy: existing ? existing.vy : 0,
        radius: 9,
        color: getDomainColor(dom),
        dragging: false,
      });
    });

    const edges: SimEdge[] = [];
    const neighbors = new Map<string, Set<string>>();
    const ensureN = (k: string) => {
      if (!neighbors.has(k)) neighbors.set(k, new Set());
      return neighbors.get(k)!;
    };

    const linkKeys = new Set<string>();
    for (const l of links) {
      const sKey = `${l.sourceType}:${l.sourceId}`;
      const tKey = `${l.targetType}:${l.targetId}`;
      const sNode = nextMap.get(sKey);
      const tNode = nextMap.get(tKey);
      if (!sNode || !tNode || sNode.key === tNode.key) continue;
      // Guard against parallel duplicate edges in render
      const pk = sKey < tKey ? `${sKey}|${tKey}` : `${tKey}|${sKey}`;
      if (linkKeys.has(pk)) continue;
      linkKeys.add(pk);
      edges.push({ link: l, source: sNode, target: tNode });
      sNode.degree++;
      tNode.degree++;
      ensureN(sKey).add(tKey);
      ensureN(tKey).add(sKey);
    }

    for (const n of nextMap.values()) {
      n.radius = n.kind === 'source' ? 10 + Math.min(n.degree, 10) * 0.6 : 8 + n.importance * 8 + Math.min(n.degree, 14) * 0.7;
    }

    nodesMapRef.current = nextMap;
    simNodesRef.current = [...nextMap.values()];
    edgesRef.current = edges;
    neighborsRef.current = neighbors;
    setNodeCount(nextMap.size);
    setSelectedEdge((prev) => (prev && !nextMap.has(`${prev.link.sourceType}:${prev.link.sourceId}`) ? null : prev));

    // Pre-relax fresh layouts synchronously so graph is tidy on first paint
    if (alphaRef.current > 0.5 && nextMap.size > 0) {
      alphaRef.current = 0.95;
      for (let i = 0; i < 55; i++) {
        stepPhysics(0.9);
      }
      alphaRef.current = 0.25;
    }
    draw();
  }, [concepts, sources, links, kindFilter, domainFilter, domains, draw]);

  // Fit to view helper
  const fitToView = useCallback(() => {
    const nodes = simNodesRef.current;
    if (!nodes.length) {
      viewRef.current = { x: 0, y: 0, scale: 1 };
      return;
    }
    const { width, height } = sizeRef.current;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x);
      maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y);
      maxY = Math.max(maxY, n.y);
    }
    const spanX = Math.max(120, maxX - minX + 120);
    const spanY = Math.max(120, maxY - minY + 120);
    const scale = Math.min(2.0, Math.max(0.25, Math.min(width / spanX, height / spanY)));
    viewRef.current = {
      x: -((minX + maxX) / 2) * scale,
      y: -((minY + maxY) / 2) * scale,
      scale,
    };
    setZoomPct(Math.round(scale * 100));
    draw();
  }, [draw]);

  // Physics simulation
  function stepPhysics(alpha: number) {
    const nodes = simNodesRef.current;
    const edges = edgesRef.current;
    const fx = new Float64Array(nodes.length);
    const fy = new Float64Array(nodes.length);
    const indexMap = new Map<string, number>();
    nodes.forEach((n, i) => indexMap.set(n.key, i));

    // Pairwise repulsion
    const maxNeighbors = nodes.length > 500 ? 150 : nodes.length;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const count = maxNeighbors === nodes.length ? nodes.length : Math.min(nodes.length, i + maxNeighbors);
      for (let j = i + 1; j < count; j++) {
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (Math.random() - 0.5) * 4;
          dy = (Math.random() - 0.5) * 4;
          distSq = dx * dx + dy * dy + 1;
        }
        const dist = Math.sqrt(distSq);
        const force = 3400 / distSq;
        const ux = dx / dist;
        const uy = dy / dist;
        fx[i] += ux * force;
        fy[i] += uy * force;
        fx[j] -= ux * force;
        fy[j] -= uy * force;
      }
    }

    // Spring attraction on links
    for (const e of edges) {
      const si = indexMap.get(e.source.key);
      const ti = indexMap.get(e.target.key);
      if (si === undefined || ti === undefined) continue;
      const s = nodes[si];
      const t = nodes[ti];
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const desired = s.kind === t.kind ? 115 : 92;
      const force = (dist - desired) * 0.014;
      const ux = (dx / dist) * force;
      const uy = (dy / dist) * force;
      fx[si] += ux;
      fy[si] += uy;
      fx[ti] -= ux;
      fy[ti] -= uy;
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.dragging) continue;
      // Gentle centering gravity
      fx[i] += -n.x * 0.0075;
      fy[i] += -n.y * 0.0075;

      n.vx = (n.vx + fx[i] * alpha) * 0.82;
      n.vy = (n.vy + fy[i] * alpha) * 0.82;
      const speed = Math.hypot(n.vx, n.vy);
      const maxSpeed = 22 * alpha + 1.5;
      if (speed > maxSpeed) {
        n.vx = (n.vx / speed) * maxSpeed;
        n.vy = (n.vy / speed) * maxSpeed;
      }
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  // RAF loop
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!activeRef.current) return;
      if (autoRotateRef.current && rotate3DRef.current) {
        camRef.current.az += 0.0035;
      }
      if (alphaRef.current > 0.004) {
        stepPhysics(alphaRef.current);
        alphaRef.current *= 0.975;
      }
      draw();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  // Resize observer for crisp HiDPI canvas
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const applySize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(100, rect.width);
      const height = Math.max(100, rect.height);
      sizeRef.current = { width, height };
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      draw();
    };

    applySize();
    const ro = new ResizeObserver(applySize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  // Non-passive wheel zoom around cursor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const view = viewRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextScale = Math.min(3.2, Math.max(0.2, view.scale * factor));
      // Keep world point under cursor stationary
      const { width, height } = sizeRef.current;
      const worldX = (mx - width / 2 - view.x) / view.scale;
      const worldY = (my - height / 2 - view.y) / view.scale;
      view.scale = nextScale;
      if (!rotate3DRef.current) {
        view.x = mx - width / 2 - worldX * nextScale;
        view.y = my - height / 2 - worldY * nextScale;
      }
      setZoomPct(Math.round(nextScale * 100));
      draw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [draw]);

  // Redraw when toggles change
  useEffect(() => {
    draw();
  }, [rotate3D, showLabels, search, connectMode, connectFromKey, selectedNode, selectedEdge, draw]);

  // Escape closes transient graph overlays when visible
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingLink) setPendingLink(null);
      else if (connectFromKey) setConnectFromKey(null);
      else if (connectMode) setConnectMode(false);
      else if (selectedEdge) setSelectedEdge(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, pendingLink, connectFromKey, connectMode, selectedEdge]);

  // Pointer interaction state
  const gestureRef = useRef<{
    type: 'none' | 'node' | 'pan' | 'orbit';
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    node?: SimNode;
  }>({ type: 'none', pointerId: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false });

  const localCoords = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const hitTestNode = (sx: number, sy: number): SimNode | null => {
    const nodes = simNodesRef.current;
    const screenPos = screenPosRef.current;
    // Iterate reverse draw order so topmost nodes win
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const p = screenPos.get(n.key);
      if (!p) continue;
      if (Math.hypot(sx - p.sx, sy - p.sy) <= Math.max(10, p.r + 4)) return n;
    }
    return null;
  };

  const hitTestEdge = (sx: number, sy: number) => {
    let best: SimEdge | null = null;
    let bestDist = 7;
    for (const e of edgesRef.current) {
      const p1 = screenPosRef.current.get(e.source.key);
      const p2 = screenPosRef.current.get(e.target.key);
      if (!p1 || !p2) continue;
      const d = distToSegment(sx, sy, p1.sx, p1.sy, p2.sx, p2.sy);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = localCoords(e);

    if (connectModeRef.current) {
      mouseRef.current = { x, y };
      const hit = hitTestNode(x, y);
      if (!hit) return;
      const fromKey = connectFromKeyRef.current;
      if (!fromKey) {
        setConnectFromKey(hit.key);
        return;
      }
      if (fromKey === hit.key) {
        setConnectFromKey(null);
        return;
      }
      // Find source node
      let fromNode: SimNode | undefined;
      for (const n of simNodesRef.current) {
        if (n.key === fromKey) { fromNode = n; break; }
      }
      if (fromNode) {
        setPendingLink({ source: fromNode, target: hit });
        setRelationDraft(fromNode.kind !== hit.kind ? 'source' : 'related');
      }
      setConnectFromKey(null);
      return;
    }

    const hit = hitTestNode(x, y);
    if (hit) {
      gestureRef.current = { type: 'node', pointerId: e.pointerId, startX: x, startY: y, lastX: x, lastY: y, moved: false, node: hit };
      hit.dragging = true;
      return;
    }

    setSelectedEdge(null);
    const orbit = rotate3DRef.current || e.shiftKey;
    gestureRef.current = {
      type: orbit ? 'orbit' : 'pan',
      pointerId: e.pointerId,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localCoords(e);
    mouseRef.current = { x, y };
    const g = gestureRef.current;

    if (g.type === 'none') {
      const hit = hitTestNode(x, y);
      const nextHoverKey = hit?.key || null;
      if (nextHoverKey !== hoverKeyRef.current) {
        hoverKeyRef.current = nextHoverKey;
        if (hit) setHoverInfo({ node: hit, sx: x, sy: y });
        else setHoverInfo(null);
        canvasRef.current?.style.setProperty('cursor', connectModeRef.current ? 'crosshair' : hit ? 'pointer' : 'grab');
        draw();
      } else if (hit) {
        setHoverInfo({ node: hit, sx: x, sy: y });
      } else if (connectModeRef.current) {
        canvasRef.current?.style.setProperty('cursor', 'crosshair');
      }
      return;
    }

    const dx = x - g.lastX;
    const dy = y - g.lastY;
    g.lastX = x;
    g.lastY = y;
    if (Math.hypot(x - g.startX, y - g.startY) > 5) g.moved = true;

    if (g.type === 'node' && g.node) {
      if (rotate3DRef.current) {
        const view = viewRef.current;
        const p = projectNode(g.node, sizeRef.current.width, sizeRef.current.height);
        const worldDx = dx / (view.scale * p.persp);
        const worldDy = dy / (view.scale * p.persp);
        const unrot = unrotate3D(worldDx, worldDy, 0, camRef.current.az, camRef.current.el);
        g.node.x += unrot.x;
        g.node.y += unrot.y;
        g.node.z += unrot.z;
      } else {
        g.node.x += dx / viewRef.current.scale;
        g.node.y += dy / viewRef.current.scale;
      }
      g.node.vx = 0;
      g.node.vy = 0;
      alphaRef.current = Math.max(alphaRef.current, 0.22);
    } else if (g.type === 'pan') {
      viewRef.current.x += dx;
      viewRef.current.y += dy;
      canvasRef.current?.style.setProperty('cursor', 'grabbing');
    } else if (g.type === 'orbit') {
      camRef.current.az += dx * 0.007;
      camRef.current.el = Math.max(-1.45, Math.min(1.45, camRef.current.el + dy * 0.007));
      canvasRef.current?.style.setProperty('cursor', 'grabbing');
    }
    draw();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    const g = gestureRef.current;
    const { x, y } = localCoords(e);

    if (g.type === 'node' && g.node) {
      g.node.dragging = false;
      if (!g.moved) {
        onSelectNode(g.node.kind, g.node.id);
      }
    } else if (g.type === 'pan' && !g.moved && !connectModeRef.current) {
      const edge = hitTestEdge(x, y);
      if (edge) {
        setSelectedEdge({ link: edge.link, sourceTitle: edge.source.title, targetTitle: edge.target.title });
        setEdgeRelationEdit(edge.link.relation);
      }
    }

    gestureRef.current = { type: 'none', pointerId: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false };
    if (canvas) canvas.style.cursor = connectModeRef.current ? 'crosshair' : 'grab';
  };

  const handleConfirmPendingLink = async () => {
    if (!pendingLink) return;
    const { source, target } = pendingLink;
    try {
      await onCreateLink(source.kind.toUpperCase(), source.id, target.kind.toUpperCase(), target.id, relationDraft.trim() || 'related');
      setPendingLink(null);
      alphaRef.current = Math.max(alphaRef.current, 0.3);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not create link', 'error');
    }
  };

  const handleSaveSelectedEdge = async () => {
    if (!selectedEdge || !edgeRelationEdit.trim()) return;
    setSavingEdge(true);
    try {
      await onUpdateLink(selectedEdge.link.id, edgeRelationEdit.trim());
      setSelectedEdge({ ...selectedEdge, link: { ...selectedEdge.link, relation: edgeRelationEdit.trim() } });
      onNotify('Relation updated', 'success');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not update relation', 'error');
    } finally {
      setSavingEdge(false);
    }
  };

  const neighborCountForSelected = null;
  void neighborCountForSelected;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card">
      {/* Floating toolbar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-card/95 p-2 shadow-sm backdrop-blur max-w-[calc(100%-8rem)]">
          <div className="relative">
            <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter graph…"
              className="w-36 rounded-lg border border-border bg-background py-1.5 pl-7 pr-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary sm:w-44"
            />
          </div>
          <div className="flex items-center rounded-lg border border-border bg-background p-0.5 text-xs">
            {(['all', 'concept', 'source'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={cn(
                  'rounded-md px-2 py-1 font-medium capitalize transition-colors',
                  kindFilter === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {k === 'all' ? 'All' : k === 'concept' ? 'Concepts' : 'Sources'}
              </button>
            ))}
          </div>
          {domains.length > 0 && (
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="max-w-[130px] rounded-lg border border-border bg-background px-2 py-1.5 text-xs focus:outline-none"
            >
              <option value="all">All domains</option>
              {domains.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
          <button
            onClick={() => setShowLabels(!showLabels)}
            className={cn('rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors', showLabels ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted')}
          >
            Labels
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-border/80 bg-card/95 p-1.5 shadow-sm backdrop-blur">
          <button
            onClick={() => {
              const next = !connectMode;
              setConnectMode(next);
              if (!next) setConnectFromKey(null);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
              connectMode ? 'bg-emerald-600 text-white' : 'text-foreground hover:bg-muted',
            )}
            title="Connect mode: click two nodes to draw a connection"
          >
            <Link2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{connectMode ? 'Linking…' : 'Connect'}</span>
          </button>
          <button
            onClick={() => {
              const next = !rotate3D;
              setRotate3D(next);
              if (!next) {
                setAutoRotate(false);
                fitToView();
              }
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
              rotate3D ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-muted',
            )}
            title="Toggle 3D tilt view (drag background to orbit, or Shift+drag anytime)"
          >
            <RotateCw className="h-3.5 w-3.5" /> <span className="hidden sm:inline">3D</span>
          </button>
          {rotate3D && (
            <button
              onClick={() => setAutoRotate(!autoRotate)}
              className={cn('rounded-lg px-2 py-1.5 text-xs font-medium', autoRotate ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
              title="Auto-rotate 3D"
            >
              Spin
            </button>
          )}
          <button
            onClick={() => { alphaRef.current = 0.95; }}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
            title="Re-run force layout"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          <div className="mx-0.5 h-4 w-px bg-border" />
          <button onClick={() => { viewRef.current.scale = Math.min(3.2, viewRef.current.scale * 1.2); setZoomPct(Math.round(viewRef.current.scale * 100)); draw(); }} className="rounded-lg p-1.5 hover:bg-muted" title="Zoom in">
            <ZoomIn className="h-4 w-4" />
          </button>
          <button onClick={() => { viewRef.current.scale = Math.max(0.2, viewRef.current.scale / 1.2); setZoomPct(Math.round(viewRef.current.scale * 100)); draw(); }} className="rounded-lg p-1.5 hover:bg-muted" title="Zoom out">
            <ZoomOut className="h-4 w-4" />
          </button>
          <button onClick={fitToView} className="rounded-lg p-1.5 hover:bg-muted" title="Fit graph to screen">
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Canvas container */}
      <div ref={containerRef} className="relative flex-1 min-h-0 bg-gradient-to-br from-background via-card to-primary/[0.03]">
        <canvas
          ref={canvasRef}
          className="block touch-none"
          style={{ cursor: connectMode ? 'crosshair' : 'grab' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (gestureRef.current.type === 'none') {
              hoverKeyRef.current = null;
              setHoverInfo(null);
            }
          }}
        />

        {/* Connect mode banner */}
        {connectMode && (
          <div className="absolute left-1/2 top-16 z-20 -translate-x-1/2 flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 shadow-sm backdrop-blur">
            <Crosshair className="h-3.5 w-3.5" />
            {connectFromKey ? 'Now click the second node to link (Esc to cancel)' : 'Click the first node to start a connection'}
            <button onClick={() => { setConnectMode(false); setConnectFromKey(null); }} className="ml-1 rounded-full p-0.5 hover:bg-emerald-500/20">
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Hover tooltip */}
        {hoverInfo && !connectMode && gestureRef.current.type === 'none' && (
          <div
            className="pointer-events-none absolute z-30 w-64 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur"
            style={{
              left: Math.min(hoverInfo.sx + 16, sizeRef.current.width - 270),
              top: Math.max(12, hoverInfo.sy - 90),
            }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: hoverInfo.node.color }}>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hoverInfo.node.color }} />
              {hoverInfo.node.kind === 'source' ? `Source · ${hoverInfo.node.type}` : `${hoverInfo.node.domain} · ${hoverInfo.node.type}`}
            </div>
            <div className="mt-1 text-sm font-semibold leading-snug text-foreground">{hoverInfo.node.title}</div>
            {hoverInfo.node.definition && (
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{hoverInfo.node.definition}</p>
            )}
            <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{hoverInfo.node.degree} connection{hoverInfo.node.degree === 1 ? '' : 's'}</span>
              <span className="text-primary">Click to open →</span>
            </div>
          </div>
        )}

        {/* Pending link modal */}
        {pendingLink && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[2px]">
            <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Connect two notes</h3>
                <button onClick={() => setPendingLink(null)} className="rounded-md p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
              </div>
              <div className="mt-3 rounded-xl bg-muted/50 p-3 text-xs space-y-1.5">
                <div className="font-semibold text-foreground truncate">{pendingLink.source.title}</div>
                <div className="text-center text-primary font-bold">↓ {relationDraft || 'related'} ↓</div>
                <div className="font-semibold text-foreground truncate">{pendingLink.target.title}</div>
              </div>
              <label className="mt-3 block text-xs font-medium text-muted-foreground">Relationship</label>
              <input
                value={relationDraft}
                onChange={(e) => setRelationDraft(e.target.value)}
                autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') void handleConfirmPendingLink(); }}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['related', 'builds on', 'supports', 'part of', 'contrasts with', 'example of'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRelationDraft(r)}
                    className={cn('rounded-full border px-2 py-0.5 text-[11px]', relationDraft === r ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:bg-muted')}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setPendingLink(null)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">Cancel</button>
                <button onClick={() => void handleConfirmPendingLink()} className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">Create link</button>
              </div>
            </div>
          </div>
        )}

        {/* Selected edge card */}
        {selectedEdge && (
          <div className="absolute bottom-12 left-1/2 z-30 w-full max-w-md -translate-x-1/2 rounded-xl border border-primary/30 bg-card/95 p-3 shadow-lg backdrop-blur">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-xs">
                <div className="truncate font-semibold text-foreground">{selectedEdge.sourceTitle}</div>
                <div className="my-0.5 flex items-center gap-1 text-[10px] text-primary">
                  <Link2 className="h-3 w-3" /> {selectedEdge.link.relation}
                </div>
                <div className="truncate font-semibold text-foreground">{selectedEdge.targetTitle}</div>
              </div>
              <button onClick={() => setSelectedEdge(null)} className="rounded p-1 hover:bg-muted"><X className="h-3.5 w-3.5" /></button>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <input
                value={edgeRelationEdit}
                onChange={(e) => setEdgeRelationEdit(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleSaveSelectedEdge(); }}
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                placeholder="Relation label"
              />
              <button
                onClick={() => void handleSaveSelectedEdge()}
                disabled={savingEdge || !edgeRelationEdit.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
              >
                {savingEdge ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} Save
              </button>
              <button
                onClick={async () => {
                  await onDeleteLink(selectedEdge.link.id);
                  setSelectedEdge(null);
                }}
                className="rounded-lg border border-destructive/30 p-1.5 text-destructive hover:bg-destructive/10"
                title="Delete link"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Empty state */}
        {nodeCount === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="pointer-events-auto max-w-sm rounded-2xl border border-border bg-card/95 p-6 text-center shadow-lg backdrop-blur">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold">Your knowledge graph is ready to grow</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {concepts.length || sources.length
                  ? 'Current filters hide every node. Reset filters to see your vault.'
                  : 'Ingest an article, note, or URL to extract atomic concepts — or load our curated mental-models starter pack to explore right away.'}
              </p>
              {concepts.length || sources.length ? (
                <button
                  onClick={() => { setKindFilter('all'); setDomainFilter('all'); setSearch(''); }}
                  className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Reset filters
                </button>
              ) : onSeedSample && (
                <button
                  onClick={async () => {
                    setSeedLoading(true);
                    try { await onSeedSample(); } finally { setSeedLoading(false); }
                  }}
                  disabled={seedLoading}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {seedLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Load sample knowledge pack
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom status & legend bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-card/90 to-transparent px-3 pb-2.5 pt-6 text-[11px] text-muted-foreground">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg bg-card/80 px-2.5 py-1 backdrop-blur">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-indigo-500" /> Concept
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rotate-45 bg-sky-500" /> Source
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-amber-500" /> Unprocessed inbox
            </span>
            <span className="font-medium text-foreground">{nodeCount} nodes · {edgesRef.current.length} links · {zoomPct}%</span>
          </div>
          <div className="hidden items-center gap-1 rounded-lg bg-card/80 px-2.5 py-1 backdrop-blur sm:flex">
            {connectMode ? <Link2 className="h-3 w-3" /> : <MousePointer2 className="h-3 w-3" />}
            {connectMode
              ? 'Click two nodes to link'
              : rotate3D
                ? 'Drag background to orbit · Drag nodes · Scroll to zoom'
                : 'Drag background to pan · Shift+drag to rotate · Scroll to zoom'}
          </div>
        </div>
      </div>

    </div>
  );
}
