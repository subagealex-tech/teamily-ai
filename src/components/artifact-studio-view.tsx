'use client';

import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface Artifact {
  id: string;
  title: string;
  description?: string;
  type: 'DOCUMENT' | 'CODE' | 'DESIGN' | 'SPREADSHEET' | 'PRESENTATION' | 'KANBAN' | 'WHITEBOARD' | 'WEBPAGE';
  updatedAt: string;
  creator: { name: string; avatar?: string };
  collaborators: number;
  isPublic: boolean;
  isStarred: boolean;
}

const ArtifactIcons = {
  DOCUMENT: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  CODE: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
    </svg>
  ),
  DESIGN: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  SPREADSHEET: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
    </svg>
  ),
  PRESENTATION: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 0l4-4m-4 4l4 4" />
    </svg>
  ),
  KANBAN: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 0l4-4m-4 4l4 4" />
    </svg>
  ),
  WHITEBOARD: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
    </svg>
  ),
  WEBPAGE: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  ),
};

const artifactColors = {
  DOCUMENT: 'bg-blue-100 text-blue-700',
  CODE: 'bg-green-100 text-green-700',
  DESIGN: 'bg-pink-100 text-pink-700',
  SPREADSHEET: 'bg-emerald-100 text-emerald-700',
  PRESENTATION: 'bg-violet-100 text-violet-700',
  KANBAN: 'bg-orange-100 text-orange-700',
  WHITEBOARD: 'bg-cyan-100 text-cyan-700',
  WEBPAGE: 'bg-indigo-100 text-indigo-700',
};

const ToolbarIcons = {
  Search: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  ),
  Layout: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
    </svg>
  ),
  FileText: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Plus: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  X: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  Share2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
    </svg>
  ),
  Download: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  ),
  MoreHorizontal: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
    </svg>
  ),
  Users: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  ),
  Clock: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Bell: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  ),
  Star: (
    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  ),
  Globe: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  ),
  MessageSquare: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
    </svg>
  ),
};

const mockArtifactsSeed: Artifact[] = [
  { id: '1', title: 'Project Alpha Spec', description: 'Technical specification for the new authentication system', type: 'DOCUMENT', updatedAt: '2h ago', creator: { name: 'John' }, collaborators: 3, isPublic: false, isStarred: true },
  { id: '2', title: 'Auth Module', description: 'JWT authentication with refresh tokens', type: 'CODE', updatedAt: '5h ago', creator: { name: 'Sarah' }, collaborators: 2, isPublic: false, isStarred: false },
  { id: '3', title: 'Dashboard Mockups', description: 'UI designs for the new analytics dashboard', type: 'DESIGN', updatedAt: '1d ago', creator: { name: 'Mike' }, collaborators: 4, isPublic: true, isStarred: true },
  { id: '4', title: 'Q4 Metrics', description: 'Quarterly performance metrics and projections', type: 'SPREADSHEET', updatedAt: '2d ago', creator: { name: 'Lisa' }, collaborators: 1, isPublic: false, isStarred: false },
  { id: '5', title: 'Product Launch Deck', description: 'Presentation for the upcoming product launch', type: 'PRESENTATION', updatedAt: '3d ago', creator: { name: 'Alex' }, collaborators: 5, isPublic: false, isStarred: true },
  { id: '6', title: 'Sprint Board', description: 'Current sprint tasks and progress tracking', type: 'KANBAN', updatedAt: '1h ago', creator: { name: 'Team' }, collaborators: 8, isPublic: false, isStarred: false },
];

interface ArtifactStudioViewProps {
  selectedArtifactId: string | null;
  onSelectArtifact: (id: string | null) => void;
}

export function ArtifactStudioView({ selectedArtifactId, onSelectArtifact }: ArtifactStudioViewProps) {
  const [artifacts, setArtifacts] = useState<Artifact[]>(mockArtifactsSeed);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'name'>('updated');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newArtifact, setNewArtifact] = useState({ title: '', description: '', type: 'DOCUMENT', content: '' });
  const [notice, setNotice] = useState<string | null>(null);

  const fetchArtifacts = async () => {
    try {
      const res = await fetch('/api/artifacts');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setArtifacts(data.map((a: any) => ({
          id: a.id,
          title: a.title,
          description: a.description || '',
          type: a.type,
          updatedAt: a.updatedAt ? new Date(a.updatedAt).toLocaleString() : '',
          creator: { name: a.creator?.name || 'You' },
          collaborators: a._count?.collaborators || 0,
          isPublic: !!a.isPublic,
          isStarred: false,
        })));
      }
    } catch {
      // keep mock data
    }
  };

  useEffect(() => { fetchArtifacts(); }, []);

  const createArtifact = async () => {
    if (!newArtifact.title.trim()) { setNotice('Title is required'); return; }
    setCreating(true);
    try {
      const res = await fetch('/api/artifacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newArtifact.title,
          description: newArtifact.description,
          type: newArtifact.type,
          content: newArtifact.content || { text: '' },
          isPublic: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setNotice(data.error || 'Failed to create artifact'); return; }
      setShowCreate(false);
      setNewArtifact({ title: '', description: '', type: 'DOCUMENT', content: '' });
      setNotice('Artifact created');
      await fetchArtifacts();
      onSelectArtifact(data.id);
      setTimeout(() => setNotice(null), 2000);
    } catch {
      setNotice('Failed to create artifact');
    } finally {
      setCreating(false);
    }
  };

  const filteredArtifacts = artifacts.filter(artifact => {
    const matchesSearch = artifact.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      artifact.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || artifact.type === filterType;
    return matchesSearch && matchesType;
  });

  const artifact = selectedArtifactId ? artifacts.find(a => a.id === selectedArtifactId) : null;

  return (
    <div className="flex-1 flex flex-col h-full">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 border-b border-border bg-card">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-bold">Artifacts</h2>
          <span className="px-2 py-0.5 text-xs bg-muted rounded-full text-muted-foreground">
            {filteredArtifacts.length} artifacts
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            {ToolbarIcons.Search}
            <input
              type="text"
              placeholder="Search artifacts..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 border border-input rounded-lg bg-background w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Types</option>
            <option value="DOCUMENT">Documents</option>
            <option value="CODE">Code</option>
            <option value="DESIGN">Designs</option>
            <option value="SPREADSHEET">Spreadsheets</option>
            <option value="PRESENTATION">Presentations</option>
            <option value="KANBAN">Kanban Boards</option>
            <option value="WHITEBOARD">Whiteboards</option>
            <option value="WEBPAGE">Webpages</option>
          </select>
          <div className="flex items-center gap-1 border border-input rounded-lg">
            <button onClick={() => setViewMode('grid')} className={cn('p-2 rounded', viewMode === 'grid' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              {ToolbarIcons.Layout}
            </button>
            <button onClick={() => setViewMode('list')} className={cn('p-2 rounded', viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              {ToolbarIcons.FileText}
            </button>
          </div>
          <button onClick={() => setShowCreate(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg flex items-center gap-2 hover:bg-primary/90 transition-colors">
            {ToolbarIcons.Plus}
            New Artifact
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {viewMode === 'grid' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredArtifacts.map(artifact => (
              <ArtifactCard key={artifact.id} artifact={artifact} isSelected={selectedArtifactId === artifact.id} onClick={() => onSelectArtifact(artifact.id)} />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredArtifacts.map(artifact => (
              <ArtifactRow key={artifact.id} artifact={artifact} isSelected={selectedArtifactId === artifact.id} onClick={() => onSelectArtifact(artifact.id)} />
            ))}
          </div>
        )}
        {filteredArtifacts.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
            {ArtifactIcons.DOCUMENT}
            <h3 className="text-lg font-medium mb-1">No artifacts found</h3>
            <p className="text-sm">Create your first artifact or adjust your filters</p>
          </div>
        )}
      </div>

      {artifact && (
        <ArtifactDetailPanel artifact={artifact} onClose={() => onSelectArtifact(null)} onChanged={fetchArtifacts} />
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-card p-6 rounded-xl w-full max-w-lg border shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Create Artifact</h3>
              <button onClick={() => setShowCreate(false)} className="p-2 hover:bg-accent rounded-lg">✕</button>
            </div>
            {notice && <div className="text-sm text-blue-600">{notice}</div>}
            <input value={newArtifact.title} onChange={e => setNewArtifact(p => ({...p, title: e.target.value}))} placeholder="Title" className="w-full px-3 py-2 border rounded-lg bg-background" />
            <input value={newArtifact.description} onChange={e => setNewArtifact(p => ({...p, description: e.target.value}))} placeholder="Description (optional)" className="w-full px-3 py-2 border rounded-lg bg-background" />
            <select value={newArtifact.type} onChange={e => setNewArtifact(p => ({...p, type: e.target.value}))} className="w-full px-3 py-2 border rounded-lg bg-background">
              {['DOCUMENT','CODE','DESIGN','SPREADSHEET','PRESENTATION','KANBAN','WHITEBOARD','WEBPAGE'].map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <textarea value={newArtifact.content} onChange={e => setNewArtifact(p => ({...p, content: e.target.value}))} placeholder="Initial content (text)" rows={6} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-sm" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg hover:bg-accent">Cancel</button>
              <button onClick={createArtifact} disabled={creating} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg disabled:opacity-50">{creating ? 'Creating...' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ArtifactCard({ artifact, isSelected, onClick }: { artifact: Artifact; isSelected: boolean; onClick: () => void }) {
  const Icon = ArtifactIcons[artifact.type as keyof typeof ArtifactIcons];
  const colorClass = artifactColors[artifact.type as keyof typeof artifactColors];

  return (
    <button
      onClick={onClick}
      className={cn(
        'relative p-4 border rounded-xl transition-all hover:border-primary/50',
        isSelected ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'bg-card hover:shadow-md'
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', colorClass)}>
          {Icon}
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {artifact.isStarred && ToolbarIcons.Star}
          {artifact.isPublic && ToolbarIcons.Globe}
        </div>
      </div>
      <h3 className="font-semibold mb-1 line-clamp-1">{artifact.title}</h3>
      {artifact.description && <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{artifact.description}</p>}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{artifact.updatedAt}</span>
        <div className="flex items-center gap-1">
          {ToolbarIcons.Users}
          <span>{artifact.collaborators}</span>
        </div>
      </div>
    </button>
  );
}

function ArtifactRow({ artifact, isSelected, onClick }: { artifact: Artifact; isSelected: boolean; onClick: () => void }) {
  const Icon = ArtifactIcons[artifact.type as keyof typeof ArtifactIcons];
  const colorClass = artifactColors[artifact.type as keyof typeof artifactColors];

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-4 p-3 border rounded-lg transition-colors',
        isSelected ? 'border-primary bg-primary/5' : 'bg-card hover:bg-accent/50'
      )}
    >
      <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0', colorClass)}>
        {Icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-medium truncate">{artifact.title}</h3>
          {artifact.isStarred && ToolbarIcons.Star}
          {artifact.isPublic && ToolbarIcons.Globe}
        </div>
        {artifact.description && <p className="text-sm text-muted-foreground truncate">{artifact.description}</p>}
      </div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="capitalize">{artifact.type.toLowerCase().replace('_', ' ')}</span>
        <div className="flex items-center gap-1">
          {ToolbarIcons.Users}
          <span>{artifact.collaborators}</span>
        </div>
        <span>{artifact.updatedAt}</span>
      </div>
    </button>
  );
}

function ArtifactDetailPanel({ artifact, onClose, onChanged }: { artifact: Artifact; onClose: () => void; onChanged: () => Promise<void> | void }) {
  const Icon = ArtifactIcons[artifact.type as keyof typeof ArtifactIcons];
  const colorClass = artifactColors[artifact.type as keyof typeof artifactColors];
  const [activeTab, setActiveTab] = useState<'content' | 'collaborators' | 'versions' | 'activity'>('content');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(artifact.title);
  const [description, setDescription] = useState(artifact.description || '');
  const [contentText, setContentText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [collaborators, setCollaborators] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/artifacts/${artifact.id}`);
        if (res.ok) {
          const data = await res.json();
          setTitle(data.title || artifact.title);
          setDescription(data.description || '');
          const c = data.content;
          setContentText(typeof c === 'string' ? c : JSON.stringify(c ?? { text: '' }, null, 2));
          setVersions(Array.isArray(data.versions) ? data.versions : []);
          setCollaborators(Array.isArray(data.collaborators) ? data.collaborators : []);
        } else {
          setContentText('');
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [artifact.id]);

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      let content: any = contentText;
      try { content = JSON.parse(contentText); } catch { content = { text: contentText }; }
      const res = await fetch(`/api/artifacts/${artifact.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, content }),
      });
      const data = await res.json();
      if (!res.ok) { setMessage(data.error || 'Failed to save'); return; }
      setMessage('Saved');
      await onChanged();
      setTimeout(() => setMessage(null), 1500);
    } catch {
      setMessage('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete "${artifact.title}"?`)) return;
    const res = await fetch(`/api/artifacts/${artifact.id}`, { method: 'DELETE' });
    if (res.ok) {
      await onChanged();
      onClose();
    } else {
      const data = await res.json().catch(() => ({}));
      setMessage(data.error || 'Failed to delete');
    }
  };

  const download = () => {
    const blob = new Blob([contentText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title || 'artifact'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-labelledby="artifact-title">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="flex-1 max-w-4xl h-full bg-card flex flex-col shadow-xl ml-auto">
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-accent transition-colors">{ToolbarIcons.X}</button>
            <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', colorClass)}>{Icon}</div>
            <div>
              <h2 id="artifact-title" className="font-semibold">{title}</h2>
              <p className="text-sm text-muted-foreground capitalize">{artifact.type.toLowerCase().replace('_', ' ')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={download} className="p-2 rounded-lg hover:bg-accent transition-colors" title="Download">{ToolbarIcons.Download}</button>
            <button onClick={remove} className="p-2 rounded-lg hover:bg-red-50 text-red-600 transition-colors" title="Delete">🗑️</button>
          </div>
        </div>

        <div className="flex border-b border-border sticky top-14 bg-card z-10">
          {[
            { id: 'content', label: 'Content' },
            { id: 'collaborators', label: 'Collaborators' },
            { id: 'versions', label: 'Versions' },
            { id: 'activity', label: 'Activity' },
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} className={cn('px-4 py-3 text-sm font-medium border-b-2 transition-colors', activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto p-6">
          {message && <div className="mb-3 text-sm text-blue-600">{message}</div>}
          {activeTab === 'content' && (
            <div className="space-y-3">
              <input value={title} onChange={e => setTitle(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-background font-medium" />
              <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Description" className="w-full px-3 py-2 border rounded-lg bg-background" />
              <textarea value={loading ? 'Loading...' : contentText} onChange={e => setContentText(e.target.value)} rows={18} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-sm" />
              <div className="flex justify-end gap-2">
                <button onClick={save} disabled={saving || loading} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
              </div>
              <p className="text-xs text-muted-foreground">Tip: JSON content is preserved; plain text is saved as {"{text: ...}"}.</p>
            </div>
          )}
          {activeTab === 'collaborators' && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Collaborators loaded from artifact record.</p>
              {collaborators.length === 0 && <div className="p-3 border rounded-lg text-sm text-muted-foreground">No collaborators yet.</div>}
              {collaborators.map((c: any, i: number) => (
                <div key={i} className="p-3 border rounded-lg flex justify-between">
                  <span>{c.user?.name || c.user?.email || 'User'}</span>
                  <span className="text-sm text-muted-foreground">{c.permission}</span>
                </div>
              ))}
            </div>
          )}
          {activeTab === 'versions' && (
            <div className="space-y-2">
              {versions.length === 0 && <div className="p-3 border rounded-lg text-sm text-muted-foreground">No versions yet.</div>}
              {versions.map((v: any) => (
                <div key={v.id || v.version} className="p-3 border rounded-lg">
                  <div className="font-medium">v{v.version} - {v.title || title}</div>
                  <div className="text-xs text-muted-foreground">{v.createdAt ? new Date(v.createdAt).toLocaleString() : ''}</div>
                </div>
              ))}
            </div>
          )}
          {activeTab === 'activity' && (
            <div className="p-3 border rounded-lg text-sm text-muted-foreground">
              Activity timeline is not wired yet. Use Versions for change history and Save/Delete actions are live.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
