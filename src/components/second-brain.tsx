'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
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
}

const INITIAL_NODES: MemoryNode[] = [
  { id: '1', label: 'Project Alpha', type: 'fact', content: 'Main project workspace for authentication feature', connections: ['2', '3', '5'], x: 400, y: 200, z: 0, importance: 0.9, createdAt: '2024-01-15', tags: ['project', 'auth'] },
  { id: '2', label: 'JWT Auth Decision', type: 'decision', content: 'Use JWT with refresh tokens for security', connections: ['1', '4'], x: 250, y: 150, z: 30, importance: 0.85, createdAt: '2024-01-15', tags: ['security', 'auth'] },
  { id: '3', label: 'Sarah Johnson', type: 'person', content: 'Lead developer, prefers TypeScript', connections: ['1', '6'], x: 550, y: 150, z: -20, importance: 0.7, createdAt: '2024-01-10', tags: ['team'] },
  { id: '4', label: 'Refresh Token Rotation', type: 'fact', content: 'Implement token rotation on each refresh', connections: ['2'], x: 180, y: 280, z: 50, importance: 0.75, createdAt: '2024-01-16', tags: ['security'] },
  { id: '5', label: 'API Design', type: 'note', content: 'RESTful API with proper error handling', connections: ['1', '7'], x: 500, y: 300, z: 20, importance: 0.6, createdAt: '2024-01-17', tags: ['api', 'design'] },
  { id: '6', label: 'TypeScript Preference', type: 'preference', content: 'Team prefers TypeScript over JavaScript', connections: ['3'], x: 650, y: 280, z: -30, importance: 0.5, createdAt: '2024-01-12', tags: ['coding'] },
  { id: '7', label: 'Deadline: Feb 15', type: 'task', content: 'Authentication feature must ship by Feb 15', connections: ['5'], x: 620, y: 350, z: 10, importance: 0.95, createdAt: '2024-01-18', tags: ['deadline'] },
  { id: '8', label: 'Design Review', type: 'note', content: 'UI mockups need review by design team', connections: ['9'], x: 300, y: 380, z: -40, importance: 0.65, createdAt: '2024-01-14', tags: ['design'] },
  { id: '9', label: 'Figma File', type: 'fact', content: 'Designs stored in Figma project Alpha', connections: ['8'], x: 400, y: 450, z: 0, importance: 0.55, createdAt: '2024-01-13', tags: ['design', 'figma'] },
];

const TYPE_COLORS: Record<string, { bg: string; border: string; text: string; fill: string }> = {
  fact: { bg: 'bg-blue-500/20', border: 'border-blue-500', text: 'text-blue-600', fill: '#3b82f6' },
  decision: { bg: 'bg-purple-500/20', border: 'border-purple-500', text: 'text-purple-600', fill: '#a855f7' },
  preference: { bg: 'bg-green-500/20', border: 'border-green-500', text: 'text-green-600', fill: '#22c55e' },
  note: { bg: 'bg-amber-500/20', border: 'border-amber-500', text: 'text-amber-600', fill: '#f59e0b' },
  task: { bg: 'bg-red-500/20', border: 'border-red-500', text: 'text-red-600', fill: '#ef4444' },
  person: { bg: 'bg-pink-500/20', border: 'border-pink-500', text: 'text-pink-600', fill: '#ec4899' },
};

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
  const svgRef = useRef<SVGSVGElement>(null);

  // Physics simulation - gentle repulsion between nodes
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
            const minDist = 80;
            if (dist < minDist && dist > 0) {
              const force = (minDist - dist) / minDist * 0.5;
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
      setRotation(prev => ({ ...prev, y: prev.y + 0.005 }));
    }, 16);
    return () => clearInterval(interval);
  }, [autoRotate]);

  const project3D = useCallback((node: MemoryNode) => {
    const cx = 400;
    const cy = 250;
    const scale = 0.8;
    const cosX = Math.cos(rotation.x);
    const sinX = Math.sin(rotation.x);
    const cosY = Math.cos(rotation.y);
    const sinY = Math.sin(rotation.y);
    
    let x = node.x - cx;
    let y = node.y - cy;
    let z = node.z;
    
    // Rotate around Y axis
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;
    
    // Rotate around X axis
    const y2 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;
    
    const perspective = (800 / (800 - z2)) * zoom;
    
    return {
      x: cx + x1 * scale * perspective,
      y: cy + y2 * scale * perspective,
      scale: perspective,
      z: z2,
    };
  }, [rotation]);

  const filteredNodes = nodes.filter(node => {
    if (filterType !== 'all' && node.type !== filterType) return false;
    if (searchQuery && !node.label.toLowerCase().includes(searchQuery.toLowerCase()) && 
        !node.content.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const connections = nodes.flatMap(node => 
    node.connections
      .filter(connId => nodes.find(n => n.id === connId))
      .map(connId => {
        const target = nodes.find(n => n.id === connId)!;
        const p1 = project3D(node);
        const p2 = project3D(target);
        return { source: node, target, p1, p2, id: `${node.id}-${connId}` };
      })
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    setRotation(prev => ({
      x: Math.max(-1.2, Math.min(1.2, prev.x + dy * 0.005)),
      y: prev.y + dx * 0.005,
    }));
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleNodeClick = (node: MemoryNode, e: React.MouseEvent) => {
    e.stopPropagation();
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

  const addNode = () => {
    if (!newNode.label.trim() || !newNode.content.trim()) return;
    const node: MemoryNode = {
      id: Date.now().toString(),
      label: newNode.label,
      type: newNode.type,
      content: newNode.content,
      connections: [],
      x: 300 + Math.random() * 200,
      y: 150 + Math.random() * 200,
      z: (Math.random() - 0.5) * 100,
      importance: 0.5,
      createdAt: new Date().toISOString().split('T')[0],
      tags: newNode.tags.split(',').map(t => t.trim()).filter(Boolean),
    };
    setNodes(prev => [...prev, node]);
    setNewNode({ label: '', type: 'fact', content: '', tags: '' });
    setShowAddForm(false);
  };

  const deleteNode = (id: string) => {
    setNodes(prev => prev.filter(n => n.id !== id).map(n => ({
      ...n,
      connections: n.connections.filter(c => c !== id),
    })));
    setSelectedNode(null);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border bg-gradient-to-r from-card to-muted/30">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/30">🧠</span>
              Second Brain
            </h2>
            <p className="text-sm text-muted-foreground mt-1">Your knowledge graph • <span className="text-primary font-medium">Drag nodes</span> to move • <span className="text-primary font-medium">Drag background</span> to rotate</p>
          </div>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
          >
            + Add Memory
          </button>
        </div>

        {/* Controls */}
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search memories..."
            className="flex-1 min-w-[200px] px-3 py-2 border rounded-lg bg-background text-sm"
          />
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="px-3 py-2 border rounded-lg bg-background text-sm"
          >
            <option value="all">All Types</option>
            <option value="fact">Facts</option>
            <option value="decision">Decisions</option>
            <option value="preference">Preferences</option>
            <option value="note">Notes</option>
            <option value="task">Tasks</option>
            <option value="person">People</option>
          </select>
          <button
            onClick={() => setRotation({ x: 0.3, y: 0 })}
            className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
          >
            Reset View
          </button>
          <div className="flex items-center gap-1 border rounded-lg">
            <button onClick={() => setZoom(z => Math.max(0.5, z - 0.1))} className="px-2 py-2 hover:bg-accent rounded-l-lg text-sm">−</button>
            <span className="px-2 text-xs font-mono">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(2.5, z + 0.1))} className="px-2 py-2 hover:bg-accent rounded-r-lg text-sm">+</button>
          </div>
          <button
            onClick={() => setShowLabels(!showLabels)}
            className={cn('px-3 py-2 border rounded-lg text-sm transition-colors', showLabels ? 'bg-primary/10 border-primary/30' : 'hover:bg-accent')}
          >
            Labels
          </button>
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={cn('px-3 py-2 border rounded-lg text-sm transition-colors', autoRotate ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent')}
          >
            {autoRotate ? '⏸ Pause' : '▶ Rotate'}
          </button>
        </div>

        {/* Add Form */}
        {showAddForm && (
          <div className="mt-4 p-4 bg-muted rounded-xl">
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={newNode.label}
                onChange={e => setNewNode(prev => ({ ...prev, label: e.target.value }))}
                placeholder="Memory title..."
                className="px-3 py-2 border rounded-lg bg-background"
              />
              <select
                value={newNode.type}
                onChange={e => setNewNode(prev => ({ ...prev, type: e.target.value as MemoryNode['type'] }))}
                className="px-3 py-2 border rounded-lg bg-background"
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
              className="w-full mt-3 px-3 py-2 border rounded-lg bg-background"
              rows={2}
            />
            <input
              type="text"
              value={newNode.tags}
              onChange={e => setNewNode(prev => ({ ...prev, tags: e.target.value }))}
              placeholder="Tags (comma separated)..."
              className="w-full mt-3 px-3 py-2 border rounded-lg bg-background"
            />
            <div className="flex gap-2 mt-3 justify-end">
              <button onClick={() => setShowAddForm(false)} className="px-4 py-2 rounded-lg hover:bg-accent">Cancel</button>
              <button onClick={addNode} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Add Memory</button>
            </div>
          </div>
        )}
      </div>

      {/* 3D Graph */}
      <div className="flex-1 relative bg-slate-950 overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.15),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_80%,rgba(59,130,246,0.15),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(236,72,153,0.08),transparent_60%)]" />
        </div>
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'linear-gradient(rgba(148,163,184,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
        <svg
          ref={svgRef}
          viewBox="0 0 800 500"
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={handleSvgMouseUp}
          onWheel={(e) => setZoom(z => Math.max(0.5, Math.min(2.5, z - e.deltaY * 0.001)))}
        >
          <defs>
            <radialGradient id="nodeGlow">
              <stop offset="0%" stopColor="white" stopOpacity="0.8" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>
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
                strokeWidth={isHighlighted ? 2.5 : 1}
                strokeOpacity={isHighlighted ? 0.9 : 0.4}
              />
            );
          })}

          {/* Nodes - sorted by depth for proper 3D rendering */}
          {[...filteredNodes].sort((a, b) => project3D(a).z - project3D(b).z).map(node => {
            const pos = project3D(node);
            const colors = TYPE_COLORS[node.type];
            const isSelected = selectedNode?.id === node.id;
            const radius = (12 + node.importance * 12) * pos.scale;
            
            return (
              <g key={node.id} onClick={(e) => handleNodeClick(node, e)} onMouseDown={(e) => handleNodeMouseDown(e, node.id)} className="cursor-move">
                {/* Glow */}
                <circle
                  cx={pos.x} cy={pos.y} r={radius * 2.5}
                  fill="url(#nodeGlow)"
                  opacity={isSelected ? 0.8 : 0.3}
                />
                {isSelected && (
                  <circle
                    cx={pos.x} cy={pos.y} r={radius * 1.8}
                    fill="none"
                    stroke={colors.fill}
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    opacity="0.6"
                  >
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from={`0 ${pos.x} ${pos.y}`}
                      to={`360 ${pos.x} ${pos.y}`}
                      dur="10s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                {/* Node */}
                <circle
                  cx={pos.x} cy={pos.y} r={radius}
                  fill={colors.fill}
                  fillOpacity={isSelected ? 0.9 : 0.7}
                  stroke={isSelected ? 'white' : colors.fill}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <circle
                  cx={pos.x - radius * 0.3} cy={pos.y - radius * 0.3} r={radius * 0.4}
                  fill="white"
                  fillOpacity={0.4}
                />
                <circle
                  cx={pos.x} cy={pos.y} r={radius * 0.6}
                  fill="white"
                  fillOpacity={0.15}
                />
                {/* Label */}
                {showLabels && <text
                  x={pos.x} y={pos.y + radius + 14}
                  textAnchor="middle"
                  fill={isSelected ? '#f8fafc' : '#94a3b8'}
                  fontSize={isSelected ? 13 : 11}
                  fontWeight={isSelected ? '700' : '500'}
                >
                  {node.label}
                </text>}
              </g>
            );
          })}
        </svg>

        {/* Legend */}
        <div className="absolute top-4 left-4 bg-card/80 backdrop-blur-md rounded-2xl p-4 border border-border/50 shadow-xl">
          <p className="text-xs font-semibold mb-3 uppercase tracking-wide text-muted-foreground">Memory Types</p>
          <div className="space-y-2">
            {Object.entries(TYPE_COLORS).map(([type, colors]) => (
              <button
                key={type}
                onClick={() => setFilterType(filterType === type ? 'all' : type)}
                className={cn(
                  'flex items-center gap-2.5 text-xs w-full px-2 py-1.5 rounded-lg transition-all',
                  filterType === type ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-muted/50'
                )}
              >
                <span className={`w-3.5 h-3.5 rounded-full ${colors.bg} ${colors.border} border-2 shadow-sm`} style={{ backgroundColor: colors.fill + '40' }} />
                <span className="capitalize font-medium">{type}</span>
                <span className="ml-auto text-muted-foreground">{nodes.filter(n => n.type === type).length}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div className="absolute top-4 right-4 bg-card/90 backdrop-blur rounded-xl p-3 border">
          <p className="text-xs font-semibold">{filteredNodes.length} memories</p>
          <p className="text-xs text-muted-foreground">{connections.length} connections</p>
        </div>
      </div>

      {/* Detail Panel */}
      {selectedNode && (
        <div className="border-t border-border bg-card p-4">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-semibold">{selectedNode.label}</h3>
                <span className={cn('px-2 py-0.5 text-xs rounded-full', TYPE_COLORS[selectedNode.type].bg, TYPE_COLORS[selectedNode.type].text)}>
                  {selectedNode.type}
                </span>
                <span className="text-xs text-muted-foreground">{selectedNode.createdAt}</span>
              </div>
              <p className="text-sm text-muted-foreground mb-2">{selectedNode.content}</p>
              <div className="flex gap-1 flex-wrap">
                {selectedNode.tags.map(tag => (
                  <span key={tag} className="px-2 py-0.5 text-xs bg-muted rounded-full">#{tag}</span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Connected to: {selectedNode.connections.map(id => nodes.find(n => n.id === id)?.label).filter(Boolean).join(', ') || 'None'}
              </p>
            </div>
            <div className="flex gap-2 ml-4">
              <button onClick={() => deleteNode(selectedNode.id)} className="px-3 py-1.5 text-sm text-destructive border border-destructive/30 rounded-lg hover:bg-destructive/10">
                Delete
              </button>
              <button onClick={() => setSelectedNode(null)} className="px-3 py-1.5 text-sm border rounded-lg hover:bg-accent">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
