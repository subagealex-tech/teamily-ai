'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';

interface MemoryNode {
  id: string;
  label: string;
  type: 'fact' | 'decision' | 'preference' | 'note' | 'task' | 'person';
  content: string;
  connections: string[];
  x: number;
  y: number;
  z: number;
  importance: number;
  createdAt: string;
  tags: string[];
  color?: string;
}

const TYPE_COLORS: Record<string, { bg: string; border: string; text: string; fill: string; glow: string }> = {
  fact: { bg: 'bg-blue-500/20', border: 'border-blue-500', text: 'text-blue-600', fill: '#3b82f6', glow: 'rgba(59,130,246,0.4)' },
  decision: { bg: 'bg-purple-500/20', border: 'border-purple-500', text: 'text-purple-600', fill: '#a855f7', glow: 'rgba(168,85,247,0.4)' },
  preference: { bg: 'bg-green-500/20', border: 'border-green-500', text: 'text-green-600', fill: '#22c55e', glow: 'rgba(34,197,94,0.4)' },
  note: { bg: 'bg-amber-500/20', border: 'border-amber-500', text: 'text-amber-600', fill: '#f59e0b', glow: 'rgba(245,158,11,0.4)' },
  task: { bg: 'bg-red-500/20', border: 'border-red-500', text: 'text-red-600', fill: '#ef4444', glow: 'rgba(239,68,68,0.4)' },
  person: { bg: 'bg-pink-500/20', border: 'border-pink-500', text: 'text-pink-600', fill: '#ec4899', glow: 'rgba(236,72,153,0.4)' },
};

const INITIAL_NODES: MemoryNode[] = [
  { id: '1', label: 'Project Alpha', type: 'fact', content: 'Main project workspace for authentication feature', connections: ['2', '3', '5'], x: 400, y: 200, z: 0, importance: 0.9, createdAt: new Date().toISOString().split('T')[0], tags: ['project', 'auth'] },
  { id: '2', label: 'JWT Auth Decision', type: 'decision', content: 'Use JWT with refresh tokens for security', connections: ['1', '4'], x: 250, y: 150, z: 30, importance: 0.85, createdAt: new Date().toISOString().split('T')[0], tags: ['security', 'auth'] },
  { id: '3', label: 'Sarah Johnson', type: 'person', content: 'Lead developer, prefers TypeScript', connections: ['1', '6'], x: 550, y: 150, z: -20, importance: 0.7, createdAt: new Date().toISOString().split('T')[0], tags: ['team'] },
  { id: '4', label: 'Refresh Token Rotation', type: 'fact', content: 'Implement token rotation on each refresh', connections: ['2'], x: 180, y: 280, z: 50, importance: 0.75, createdAt: new Date().toISOString().split('T')[0], tags: ['security'] },
  { id: '5', label: 'API Design', type: 'note', content: 'RESTful API with proper error handling', connections: ['1', '7'], x: 500, y: 300, z: 20, importance: 0.6, createdAt: new Date().toISOString().split('T')[0], tags: ['api', 'design'] },
  { id: '6', label: 'TypeScript Preference', type: 'preference', content: 'Team prefers TypeScript over JavaScript', connections: ['3'], x: 650, y: 280, z: -30, importance: 0.5, createdAt: new Date().toISOString().split('T')[0], tags: ['coding'] },
  { id: '7', label: 'Deadline: Feb 15', type: 'task', content: 'Authentication feature must ship by Feb 15', connections: ['5'], x: 620, y: 350, z: 10, importance: 0.95, createdAt: new Date().toISOString().split('T')[0], tags: ['deadline'] },
  { id: '8', label: 'Design Review', type: 'note', content: 'UI mockups need review by design team', connections: ['9'], x: 300, y: 380, z: -40, importance: 0.65, createdAt: new Date().toISOString().split('T')[0], tags: ['design'] },
  { id: '9', label: 'Figma File', type: 'fact', content: 'Designs stored in Figma project Alpha', connections: ['8'], x: 400, y: 450, z: 0, importance: 0.55, createdAt: new Date().toISOString().split('T')[0], tags: ['design', 'figma'] },
];

export function SecondBrain() {
  const [nodes, setNodes] = useState<MemoryNode[]>(INITIAL_NODES);
  const [selectedNode, setSelectedNode] = useState<MemoryNode | null>(null);
  const [rotation, setRotation] = useState({ x: 0.3, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newNode, setNewNode] = useState({ label: '', type: 'fact' as MemoryNode['type'], content: '', tags: '' });
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');
  const [editNodeId, setEditNodeId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSource, setConnectSource] = useState<string | null>(null);
  const [showStats, setShowStats] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  // Physics simulation
  useEffect(() => {
    const interval = setInterval(() => {
      setNodes(prev => {
        const newNodes = [...prev];
        let moved = false;
        for (let i = 0; i < newNodes.length; i++) {
          for (let j = i + 1; j < newNodes.length; j++) {
            const a = newNodes[i];
            const b = newNodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dz = b.z - a.z;
            const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
            const minDist = 100;
            if (dist < minDist && dist > 0) {
              const force = (minDist - dist) / minDist * 0.3;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              const fz = (dz / dist) * force;
              if (!draggingNode || draggingNode !== a.id) { a.x -= fx; a.y -= fy; a.z -= fz; moved = true; }
              if (!draggingNode || draggingNode !== b.id) { b.x += fx; b.y += fy; b.z += fz; moved = true; }
            }
          }
        }
        return moved ? newNodes : prev;
      });
    }, 50);
    return () => clearInterval(interval);
  }, [draggingNode]);

  useEffect(() => {
    if (!autoRotate) return;
    const interval = setInterval(() => {
      setRotation(prev => ({ ...prev, y: prev.y + 0.003 }));
    }, 16);
    return () => clearInterval(interval);
  }, [autoRotate]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/memory?limit=50');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const mapped: MemoryNode[] = data.map((m: any, i: number) => ({
            id: m.id,
            label: (m.content || 'Memory').slice(0, 28),
            type: (String(m.type || 'note').toLowerCase() as any),
            content: m.content || '',
            connections: [],
            x: 200 + (i % 6) * 90 + Math.random() * 40,
            y: 120 + Math.floor(i / 6) * 80 + Math.random() * 30,
            z: ((i % 5) - 2) * 25,
            importance: typeof m.importance === 'number' ? m.importance : 0.5,
            createdAt: (m.createdAt || new Date().toISOString()).split('T')[0],
            tags: Array.isArray(m.tags) ? m.tags : [],
          }));
          setNodes(mapped);
        }
      } catch {
        // keep initial nodes
      }
    })();
  }, []);

  const project3D = useCallback((node: MemoryNode) => {
    const cx = 400;
    const cy = 250;
    const scale = 0.9;
    const cosX = Math.cos(rotation.x);
    const sinX = Math.sin(rotation.x);
    const cosY = Math.cos(rotation.y);
    const sinY = Math.sin(rotation.y);

    let x = node.x - cx;
    let y = node.y - cy;
    let z = node.z;

    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;
    const y2 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;

    const perspective = (900 / (900 - z2)) * zoom;

    return {
      x: cx + x1 * scale * perspective,
      y: cy + y2 * scale * perspective,
      scale: perspective,
      z: z2,
    };
  }, [rotation, zoom]);

  const filteredNodes = useMemo(() => {
    return nodes.filter(node => {
      if (filterType !== 'all' && node.type !== filterType) return false;
      if (searchQuery && !node.label.toLowerCase().includes(searchQuery.toLowerCase()) && !node.content.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [nodes, filterType, searchQuery]);

  const connections = useMemo(() => {
    return nodes.flatMap(node =>
      node.connections
        .filter(connId => nodes.find(n => n.id === connId))
        .map(connId => {
          const target = nodes.find(n => n.id === connId)!;
          const p1 = project3D(node);
          const p2 = project3D(target);
          return { source: node, target, p1, p2, id: `${node.id}-${connId}` };
        })
    );
  }, [nodes, project3D]);

  const stats = useMemo(() => {
    const counts: Record<string, number> = {};
    nodes.forEach(n => { counts[n.type] = (counts[n.type] || 0) + 1; });
    return counts;
  }, [nodes]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    setRotation(prev => ({
      x: Math.max(-1.5, Math.min(1.5, prev.x + dy * 0.004)),
      y: prev.y + dx * 0.004,
    }));
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleNodeClick = (node: MemoryNode, e: React.MouseEvent) => {
    e.stopPropagation();
    if (connectMode && connectSource && connectSource !== node.id) {
      addConnection(connectSource, node.id);
      setConnectMode(false);
      setConnectSource(null);
      return;
    }
    setSelectedNode(node);
  };

  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setDraggingNode(nodeId);
    setIsDragging(false);
  };

  const handleSvgMouseMove = (e: React.MouseEvent) => {
    if (draggingNode && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 800;
      const y = ((e.clientY - rect.top) / rect.height) * 500;
      setNodes(prev => prev.map(n => n.id === draggingNode ? { ...n, x, y } : n));
    } else {
      handleMouseMove(e);
    }
  };

  const handleSvgMouseUp = () => {
    setDraggingNode(null);
    handleMouseUp();
  };

  const addConnection = (sourceId: string, targetId: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === sourceId && !n.connections.includes(targetId)) {
        return { ...n, connections: [...n.connections, targetId] };
      }
      if (n.id === targetId && !n.connections.includes(sourceId)) {
        return { ...n, connections: [...n.connections, sourceId] };
      }
      return n;
    }));
  };

  const removeConnection = (sourceId: string, targetId: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === sourceId) {
        return { ...n, connections: n.connections.filter(c => c !== targetId) };
      }
      if (n.id === targetId) {
        return { ...n, connections: n.connections.filter(c => c !== sourceId) };
      }
      return n;
    }));
  };

  const addNode = async () => {
    if (!newNode.label.trim() || !newNode.content.trim()) return;
    const payload = {
      content: newNode.content,
      type: newNode.type.toUpperCase(),
      tags: newNode.tags.split(',').map(t => t.trim()).filter(Boolean),
      importance: 0.5,
      accessLevel: 'PRIVATE',
      metadata: { label: newNode.label },
    };
    try {
      const res = await fetch('/api/memory', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (res.ok) {
        const m = await res.json();
        const node: MemoryNode = {
          id: m.id,
          label: newNode.label,
          type: newNode.type,
          content: newNode.content,
          connections: [],
          x: 200 + Math.random() * 400,
          y: 100 + Math.random() * 300,
          z: (Math.random() - 0.5) * 150,
          importance: 0.5,
          createdAt: new Date().toISOString().split('T')[0],
          tags: payload.tags,
        };
        setNodes(prev => [...prev, node]);
        setNewNode({ label: '', type: 'fact', content: '', tags: '' });
        setShowAddForm(false);
        return;
      }
    } catch {}
    // local fallback
    const node: MemoryNode = {
      id: Date.now().toString(),
      label: newNode.label,
      type: newNode.type,
      content: newNode.content,
      connections: [],
      x: 200 + Math.random() * 400,
      y: 100 + Math.random() * 300,
      z: (Math.random() - 0.5) * 150,
      importance: 0.5,
      createdAt: new Date().toISOString().split('T')[0],
      tags: newNode.tags.split(',').map(t => t.trim()).filter(Boolean),
    };
    setNodes(prev => [...prev, node]);
    setNewNode({ label: '', type: 'fact', content: '', tags: '' });
    setShowAddForm(false);
  };

  const deleteNode = async (id: string) => {
    setNodes(prev => prev.filter(n => n.id !== id).map(n => ({
      ...n,
      connections: n.connections.filter(c => c !== id),
    })));
    setSelectedNode(null);
    setEditNodeId(null);
    try { await fetch(`/api/memory?id=${encodeURIComponent(id)}`, { method: 'DELETE' }); } catch {}
  };

  const updateNode = (id: string, updates: Partial<MemoryNode>) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, ...updates } : n));
    setEditNodeId(null);
  };

  const toggleConnection = (sourceId: string, targetId: string) => {
    setNodes(prev => prev.map(n => {
      if (n.id === sourceId) {
        const hasConn = n.connections.includes(targetId);
        return { ...n, connections: hasConn ? n.connections.filter(c => c !== targetId) : [...n.connections, targetId] };
      }
      if (n.id === targetId) {
        const hasConn = n.connections.includes(sourceId);
        return { ...n, connections: hasConn ? n.connections.filter(c => c !== sourceId) : [...n.connections, sourceId] };
      }
      return n;
    }));
  };

  const exportMemories = () => {
    const data = JSON.stringify({ nodes, connections: connections.map(c => ({ source: c.source.id, target: c.target.id })) }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `second-brain-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importMemories = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev: any) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.nodes) {
          setNodes(data.nodes);
        }
      } catch {
        alert('Invalid file format');
      }
    };
    reader.readAsText(file);
  };

  const project3DEdited = useCallback((node: MemoryNode) => project3D(node), [project3D]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border bg-gradient-to-b from-card to-muted/20 sticky top-0 z-20">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2 text-foreground">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/40">🧠</span>
              Second Brain
            </h2>
            <p className="text-sm text-muted-foreground">Knowledge graph • Drag nodes to move • Drag background to rotate • Connect ideas</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setConnectMode(!connectMode)}
              className={cn('px-3 py-2 rounded-lg text-sm font-medium transition-all', connectMode ? 'bg-primary text-primary-foreground border-primary' : 'border border-border hover:bg-accent')}
            >
              {connectMode ? '✓ Connect Mode' : '🔗 Connect Mode'}
            </button>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
            >
              + Add Memory
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="flex gap-2 flex-wrap items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search memories..."
            className="flex-1 min-w-[200px] px-3 py-2 border rounded-lg bg-background text-sm focus:ring-2 focus:ring-ring"
          />
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="px-3 py-2 border rounded-lg bg-background text-sm focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Types</option>
            {Object.entries(TYPE_COLORS).map(([type]) => (
              <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>
            ))}
          </select>
          <button
            onClick={() => setViewMode(viewMode === 'graph' ? 'list' : 'graph')}
            className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
          >
            {viewMode === 'graph' ? '📋 List View' : '🕸️ Graph View'}
          </button>
          <button
            onClick={() => setRotation({ x: 0.3, y: 0 })}
            className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
          >
            Reset View
          </button>
          <div className="flex items-center gap-1 border rounded-lg">
            <button onClick={() => setZoom(z => Math.max(0.4, z - 0.1))} className="px-2 py-2 hover:bg-accent rounded-l-lg text-sm">−</button>
            <span className="px-2 text-xs font-mono text-muted-foreground">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(3, z + 0.1))} className="px-2 py-2 hover:bg-accent rounded-r-lg text-sm">+</button>
          </div>
          <button
            onClick={() => setShowLabels(!showLabels)}
            className={cn('px-3 py-2 border rounded-lg text-sm transition-colors', showLabels ? 'bg-primary/10 border-primary/30' : 'hover:bg-accent')}
          >
            {showLabels ? '🏷️ Labels' : '🏷️ No Labels'}
          </button>
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={cn('px-3 py-2 border rounded-lg text-sm transition-colors', autoRotate ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent')}
          >
            {autoRotate ? '⏸ Auto-Rotate' : '▶ Auto-Rotate'}
          </button>
          <button
            onClick={() => setShowStats(!showStats)}
            className={cn('px-3 py-2 border rounded-lg text-sm transition-colors', showStats ? 'bg-primary/10 border-primary/30' : 'hover:bg-accent')}
          >
            📊 Stats
          </button>
          <button
            onClick={exportMemories}
            className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
            title="Export"
          >
            📤
          </button>
          <input
            type="file"
            accept=".json"
            onChange={importMemories}
            className="hidden"
          />
          <button
            onClick={() => (document.querySelector('input[accept=".json"]') as HTMLElement | null)?.click()}
            className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
            title="Import"
          >
            📥
          </button>
        </div>

        {/* Add Form */}
        {showAddForm && (
          <div className="mt-4 p-5 bg-card border rounded-2xl shadow-lg animate-in fade-in slide-in-from-top-4 duration-300">
            <h3 className="text-lg font-semibold mb-3">Add New Memory</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={newNode.label}
                onChange={e => setNewNode(prev => ({ ...prev, label: e.target.value }))}
                placeholder="Memory title..."
                className="px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
              />
              <select
                value={newNode.type}
                onChange={e => setNewNode(prev => ({ ...prev, type: e.target.value as MemoryNode['type'] }))}
                className="px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
              >
                <option value="fact">Fact</option>
                <option value="decision">Decision</option>
                <option value="preference">Preference</option>
                <option value="note">Note</option>
                <option value="task">Task</option>
                <option value="person">Person</option>
              </select>
            </div>
            <textarea
              value={newNode.content}
              onChange={e => setNewNode(prev => ({ ...prev, content: e.target.value }))}
              placeholder="Memory content..."
              className="w-full mt-3 px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
              rows={2}
            />
            <input
              type="text"
              value={newNode.tags}
              onChange={e => setNewNode(prev => ({ ...prev, tags: e.target.value }))}
              placeholder="Tags (comma separated)..."
              className="w-full mt-3 px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
            />
            <div className="flex gap-2 mt-4 justify-end pt-3 border-t">
              <button onClick={() => setShowAddForm(false)} className="px-4 py-2 rounded-lg hover:bg-accent text-sm">Cancel</button>
              <button onClick={addNode} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors text-sm">
                Add Memory
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Graph View */}
      {viewMode === 'graph' && (
        <div className="flex-1 relative bg-slate-950 overflow-hidden">
          <div className="absolute inset-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.15),transparent_50%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,rgba(59,130,246,0.15),transparent_50%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(236,72,153,0.08),transparent_60%)]" />
          </div>
          <div className="absolute inset-0 opacity-15 pointer-events-none" style={{ backgroundImage: 'linear-gradient(rgba(148,163,184,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
          <svg
            ref={svgRef}
            viewBox="0 0 800 500"
            className="w-full h-full cursor-grab active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onMouseMove={handleSvgMouseMove}
            onMouseUp={handleSvgMouseUp}
            onMouseLeave={handleSvgMouseUp}
            onWheel={(e) => {
              e.preventDefault();
              setZoom(z => Math.max(0.4, Math.min(3, z - e.deltaY * 0.001)));
            }}
          >
            <defs>
              <radialGradient id="nodeGlow">
                <stop offset="0%" stopColor="white" stopOpacity="0.8" />
                <stop offset="100%" stopColor="white" stopOpacity="0" />
              </radialGradient>
              <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
              </marker>
            </defs>

            {/* Connections */}
            {connections.map(conn => {
              const isHighlighted = selectedNode && (conn.source.id === selectedNode.id || conn.target.id === selectedNode.id);
              return (
                <line
                  key={conn.id}
                  x1={conn.p1.x} y1={conn.p1.y}
                  x2={conn.p2.x} y2={conn.p2.y}
                  stroke={isHighlighted ? '#a855f7' : '#334155'}
                  strokeWidth={isHighlighted ? 2 : 1}
                  strokeOpacity={isHighlighted ? 0.8 : 0.3}
                  markerEnd={connectMode && connectSource === conn.source.id ? 'url(#arrowhead)' : 'none'}
                />
              );
            })}

            {/* Nodes - sorted by depth for proper 3D rendering */}
            {[...filteredNodes].sort((a, b) => project3D(a).z - project3D(b).z).map(node => {
              const pos = project3DEdited(node);
              const colors = TYPE_COLORS[node.type];
              const isSelected = selectedNode?.id === node.id;
              const isConnecting = connectMode && connectSource === node.id;
              const radius = (12 + node.importance * 14) * pos.scale;

              return (
                <g key={node.id} onClick={(e) => handleNodeClick(node, e)} onMouseDown={(e) => handleNodeMouseDown(e, node.id)} className="cursor-move">
                  {/* Selection glow */}
                  {isSelected && (
                    <circle
                      cx={pos.x} cy={pos.y} r={radius * 3}
                      fill={colors.fill}
                      fillOpacity={0.15}
                      stroke={colors.fill}
                      strokeWidth={1}
                      strokeDasharray="6 6"
                      opacity="0.5"
                    >
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from={`0 ${pos.x} ${pos.y}`}
                        to={`360 ${pos.x} ${pos.y}`}
                        dur="8s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  {/* Glow */}
                  <circle
                    cx={pos.x} cy={pos.y} r={radius * 2.2}
                    fill="url(#nodeGlow)"
                    opacity={isSelected || isConnecting ? 0.6 : 0.3}
                  />
                  {/* Node */}
                  <circle
                    cx={pos.x} cy={pos.y} r={radius}
                    fill={colors.fill}
                    fillOpacity={isSelected ? 0.95 : 0.8}
                    stroke={isSelected ? '#ffffff' : colors.fill}
                    strokeWidth={isSelected ? 3 : 2}
                    cursor="pointer"
                  />
                  <circle
                    cx={pos.x - radius * 0.25} cy={pos.y - radius * 0.25} r={radius * 0.35}
                    fill="white"
                    fillOpacity={0.5}
                  />
                  {/* Importance ring */}
                  <circle
                    cx={pos.x} cy={pos.y} r={radius + 4}
                    fill="none"
                    stroke={colors.fill}
                    strokeOpacity={0.3}
                    strokeWidth={2}
                    strokeDasharray={`${Math.PI * 2 * node.importance * 2} ${Math.PI * 2 * (1 - node.importance) * 2}`}
                  />
                  {/* Label */}
                  {showLabels && (
                    <text
                      x={pos.x} y={pos.y + radius + 16}
                      textAnchor="middle"
                      fill={isSelected ? '#f8fafc' : '#94a3b8'}
                      fontSize={isSelected ? 13 : 11}
                      fontWeight={isSelected ? '700' : '500'}
                      filter="drop-shadow(0 1px 2px rgba(0,0,0,0.5))"
                    >
                      {node.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Legend */}
          <div className="absolute top-4 left-4 bg-card/90 backdrop-blur-md rounded-2xl p-4 border border-border/50 shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-primary">●</span>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Memory Types</p>
            </div>
            <div className="space-y-1.5">
              {Object.entries(TYPE_COLORS).map(([type, colors]) => {
                const count = nodes.filter(n => n.type === type).length;
                return (
                  <button
                    key={type}
                    onClick={() => setFilterType(filterType === type ? 'all' : type)}
                    className={cn(
                      'flex items-center gap-2.5 text-xs w-full px-2.5 py-1.5 rounded-lg transition-all group',
                      filterType === type ? 'bg-primary/10 border border-primary/30' : 'hover:bg-muted/50 hover:border-border'
                    )}
                  >
                    <span className={`w-3 h-3 rounded-full shadow-sm flex-shrink-0`} style={{ backgroundColor: colors.fill, boxShadow: `0 0 8px ${colors.glow}` }} />
                    <span className="capitalize font-medium">{type}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{count}</span>
                  </button>
                );
              })}
              <div className="pt-2 border-t border-border/50 mt-2">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Controls</p>
                <p className="text-xs text-muted-foreground mt-1">• Drag nodes to reposition</p>
                <p className="text-xs text-muted-foreground">• Drag background to rotate 3D</p>
                <p className="text-xs text-muted-foreground">• Scroll to zoom</p>
                <p className="text-xs text-muted-foreground">• Click nodes to view details</p>
              </div>
            </div>
          </div>

          {/* Stats Panel */}
          {showStats && (
            <div className="absolute bottom-4 right-4 bg-card/90 backdrop-blur-md rounded-2xl p-5 border border-border/50 shadow-xl w-64">
              <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500" />Graph Statistics
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                  <span className="text-xs text-muted-foreground">Total Memories</span>
                  <span className="text-sm font-medium">{nodes.length}</span>
                </div>
                <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                  <span className="text-xs text-muted-foreground">Connections</span>
                  <span className="text-sm font-medium">{connections.length}</span>
                </div>
                <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                  <span className="text-xs text-muted-foreground">Avg Importance</span>
                  <span className="text-sm font-medium">
                    {(nodes.reduce((sum, n) => sum + n.importance, 0) / nodes.length).toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 bg-muted/50 rounded-lg">
                  <span className="text-xs text-muted-foreground">Connected Nodes</span>
                  <span className="text-sm font-medium">
                    {nodes.filter(n => n.connections.length > 0).length}
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-xs font-semibold mb-2">Type Breakdown</p>
                <div className="space-y-1">
                  {Object.entries(stats).map(([type, count]) => (
                    <div key={type} className="flex items-center justify-between text-xs">
                      <span className={`capitalize ${TYPE_COLORS[type as keyof typeof TYPE_COLORS]?.text}`}>{type}</span>
                      <span className="text-muted-foreground">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Connect Mode Banner */}
          {connectMode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg shadow-lg text-xs font-medium whitespace-nowrap animate-pulse">
              Connect Mode: Click a source node, then click a target node to create a connection
            </div>
          )}
        </div>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div className="flex-1 overflow-y-auto p-6 bg-background">
          <div className="max-w-4xl mx-auto space-y-4">
            {filteredNodes.map(node => {
              const colors = TYPE_COLORS[node.type];
              return (
                <div key={node.id} className="bg-card border rounded-xl p-4 hover:shadow-md transition-all group cursor-pointer" onClick={() => setSelectedNode(node)}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${colors.bg} ${colors.border}`} />
                      <h4 className="font-semibold">{node.label}</h4>
                      <span className={cn('px-1.5 py-0.5 text-[10px] rounded-full', colors.bg, colors.text)}>{node.type}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">{node.createdAt}</div>
                  </div>
                  <p className="text-sm text-muted-foreground mb-2 line-clamp-2">{node.content}</p>
                  <div className="flex gap-1 flex-wrap mb-2">
                    {node.tags.map(tag => (
                      <span key={tag} className="px-2 py-0.5 text-xs bg-muted rounded-full">#{tag}</span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Importance: {(node.importance * 100).toFixed(0)}%</span>
                    <span>{node.connections.length} connections</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detail Panel */}
      {selectedNode && (
        <div className="border-t border-border bg-card p-5 flex-1 min-h-[200px]">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <h3 className="text-lg font-bold">{selectedNode.label}</h3>
                <span className={cn('px-2 py-0.5 text-xs rounded-full', TYPE_COLORS[selectedNode.type].bg, TYPE_COLORS[selectedNode.type].text)}>
                  {selectedNode.type}
                </span>
                <span className="text-xs text-muted-foreground ml-auto">{selectedNode.createdAt}</span>
              </div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xs font-medium text-muted-foreground">Importance:</span>
                <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${selectedNode.importance * 100}%` }} />
                </div>
                <span className="text-xs font-medium w-8 text-right">{Math.round(selectedNode.importance * 100)}%</span>
              </div>
              <p className="text-sm text-foreground mb-3">{selectedNode.content}</p>
              <div className="flex gap-1 flex-wrap mb-4">
                {selectedNode.tags.map(tag => (
                  <span key={tag} className="px-2 py-0.5 text-xs bg-muted rounded-full">#{tag}</span>
                ))}
              </div>
              <div className="mb-4">
                <p className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">Connections ({selectedNode.connections.length})</p>
                <div className="space-y-1">
                  {selectedNode.connections.map(connId => {
                    const connected = nodes.find(n => n.id === connId);
                    if (!connected) return null;
                    const cColors = TYPE_COLORS[connected.type];
                    return (
                      <div key={connId} className="flex items-center gap-3 p-2 bg-muted/50 rounded-lg hover:bg-muted/100 transition-colors group">
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleConnection(selectedNode.id, connId); }}
                          className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-muted-foreground hover:text-primary transition-colors group-hover:bg-primary/10"
                        >
                          {selectedNode.connections.includes(connId) ? '✓' : '+'}
                        </button>
                        <div className="flex-1">
                          <div className="flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${cColors.bg}`} />
                            <span className="text-sm font-medium capitalize">{connected.label}</span>
                          </div>
                          <div className="text-[10px] text-muted-foreground">{connected.type}</div>
                        </div>
                      </div>
                    );
                  })}
                  {selectedNode.connections.length === 0 && (
                    <p className="text-xs text-muted-foreground italic">No connections yet. Use Connect Mode to link memories.</p>
                  )}
                </div>
              </div>
              {editNodeId === selectedNode.id && (
                <div className="space-y-3 pt-4 border-t">
                  <input
                    type="text"
                    defaultValue={selectedNode.label}
                    onBlur={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
                  />
                  <textarea
                    defaultValue={selectedNode.content}
                    onBlur={(e) => updateNode(selectedNode.id, { content: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-background focus:ring-2 focus:ring-ring"
                    rows={2}
                  />
                  <button onClick={() => setEditNodeId(null)} className="text-xs text-primary underline">Cancel editing</button>
                </div>
              )}
              {!editNodeId && (
                <div className="flex gap-2">
                  <button onClick={() => setEditNodeId(selectedNode.id)} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent text-primary">Edit</button>
                  <button onClick={() => deleteNode(selectedNode.id)} className="px-3 py-2 text-sm border border-destructive text-destructive rounded-lg hover:bg-destructive/10">Delete</button>
                  <button onClick={() => setSelectedNode(null)} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent">Close</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
