'use client';

import { useState } from 'react';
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

const mockArtifacts: Artifact[] = [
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'name'>('updated');

  const filteredArtifacts = mockArtifacts.filter(artifact => {
    const matchesSearch = artifact.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      artifact.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || artifact.type === filterType;
    return matchesSearch && matchesType;
  });

  const artifact = selectedArtifactId ? mockArtifacts.find(a => a.id === selectedArtifactId) : null;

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
          <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg flex items-center gap-2 hover:bg-primary/90 transition-colors">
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
        <ArtifactDetailPanel artifact={artifact} onClose={() => onSelectArtifact(null)} />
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

function ArtifactDetailPanel({ artifact, onClose }: { artifact: Artifact; onClose: () => void }) {
  const Icon = ArtifactIcons[artifact.type as keyof typeof ArtifactIcons];
  const colorClass = artifactColors[artifact.type as keyof typeof artifactColors];
  const [activeTab, setActiveTab] = useState<'content' | 'collaborators' | 'versions' | 'activity'>('content');

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-labelledby="artifact-title">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="flex-1 max-w-4xl h-full bg-card flex flex-col shadow-xl ml-auto">
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-accent transition-colors">
              {ToolbarIcons.X}
            </button>
            <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', colorClass)}>
              {Icon}
            </div>
            <div>
              <h2 id="artifact-title" className="font-semibold">{artifact.title}</h2>
              <p className="text-sm text-muted-foreground capitalize">{artifact.type.toLowerCase().replace('_', ' ')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="p-2 rounded-lg hover:bg-accent transition-colors" title="Share">{ToolbarIcons.Share2}</button>
            <button className="p-2 rounded-lg hover:bg-accent transition-colors" title="Download">{ToolbarIcons.Download}</button>
            <button className="p-2 rounded-lg hover:bg-accent transition-colors" title="More">{ToolbarIcons.MoreHorizontal}</button>
          </div>
        </div>

        <div className="flex border-b border-border sticky top-14 bg-card z-10">
          {[
            { id: 'content', label: 'Content', icon: ToolbarIcons.FileText },
            { id: 'collaborators', label: 'Collaborators', icon: ToolbarIcons.Users },
            { id: 'versions', label: 'Versions', icon: ToolbarIcons.Clock },
            { id: 'activity', label: 'Activity', icon: ToolbarIcons.Bell },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={cn(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors',
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted'
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto p-6">
          {activeTab === 'content' && <ArtifactContentView artifact={artifact} />}
          {activeTab === 'collaborators' && <ArtifactCollaboratorsView artifact={artifact} />}
          {activeTab === 'versions' && <ArtifactVersionsView artifact={artifact} />}
          {activeTab === 'activity' && <ArtifactActivityView artifact={artifact} />}
        </div>
      </div>
    </div>
  );
}

function ArtifactContentView({ artifact }: { artifact: Artifact }) {
  const Icon = ArtifactIcons[artifact.type as keyof typeof ArtifactIcons];
  return (
    <div className="prose max-w-none">
      <h3>Content Editor</h3>
      <p className="text-muted-foreground">Real-time collaborative editing with Yjs integration</p>
      <div className="border rounded-lg p-8 text-center text-muted-foreground mt-4">
        {Icon}
        <p>Live editor for {artifact.type.toLowerCase().replace('_', ' ')}</p>
        <p className="text-sm">Powered by Yjs + ProseMirror/CodeMirror</p>
      </div>
    </div>
  );
}

function ArtifactCollaboratorsView({ artifact }: { artifact: Artifact }) {
  const mockCollaborators = [
    { name: artifact.creator.name, role: 'Owner', avatar: artifact.creator.avatar },
    { name: 'Sarah Johnson', role: 'Editor', avatar: undefined },
    { name: 'Mike Chen', role: 'Viewer', avatar: undefined },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Collaborators ({mockCollaborators.length})</h3>
        <button className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm">Add Collaborator</button>
      </div>
      <div className="space-y-2">
        {mockCollaborators.map((collab, i) => (
          <div key={i} className="flex items-center justify-between p-3 border rounded-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
                {collab.name.charAt(0)}
              </div>
              <div>
                <p className="font-medium">{collab.name}</p>
                <p className="text-sm text-muted-foreground capitalize">{collab.role}</p>
              </div>
            </div>
            <select className="px-2 py-1 border rounded text-sm bg-background">
              <option>Owner</option>
              <option>Admin</option>
              <option>Editor</option>
              <option>Viewer</option>
              <option>Commenter</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArtifactVersionsView({ artifact }: { artifact: Artifact }) {
  const mockVersions = [
    { version: 5, title: artifact.title, author: 'Sarah Johnson', date: '2h ago', changes: 'Updated authentication flow' },
    { version: 4, title: artifact.title, author: 'John Doe', date: '5h ago', changes: 'Added refresh token logic' },
    { version: 3, title: artifact.title, author: 'Mike Chen', date: '1d ago', changes: 'Implemented JWT middleware' },
    { version: 2, title: artifact.title, author: 'Sarah Johnson', date: '2d ago', changes: 'Created initial spec' },
    { version: 1, title: artifact.title, author: 'John Doe', date: '3d ago', changes: 'Initial commit' },
  ];

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">Version History</h3>
      <div className="space-y-2">
        {mockVersions.map((v, i) => (
          <div key={i} className="flex items-center justify-between p-4 border rounded-lg">
            <div className="flex items-center gap-4">
              <span className="w-12 text-right font-mono text-muted-foreground">v{v.version}</span>
              <div className="border-l-2 border-muted pl-4">
                <p className="font-medium">{v.title}</p>
                <p className="text-sm text-muted-foreground">{v.changes}</p>
                <p className="text-xs text-muted-foreground">{v.author} • {v.date}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="p-2 rounded hover:bg-accent transition-colors" title="View">View</button>
              <button className="p-2 rounded hover:bg-accent transition-colors" title="Restore">Restore</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArtifactActivityView({ artifact }: { artifact: Artifact }) {
  const mockActivity = [
    { user: 'Sarah Johnson', action: 'Updated authentication flow', time: '2h ago', type: 'edit' },
    { user: 'John Doe', action: 'Added comment on line 42', time: '3h ago', type: 'comment' },
    { user: 'Mike Chen', action: 'Joined as collaborator', time: '5h ago', type: 'join' },
    { user: 'Lisa Wang', action: 'Created version 4', time: '1d ago', type: 'version' },
    { user: 'Alex Rivera', action: 'Starred this artifact', time: '2d ago', type: 'star' },
  ];

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">Recent Activity</h3>
      <div className="space-y-3">
        {mockActivity.map((act, i) => (
          <div key={i} className="flex items-start gap-3 p-3 border rounded-lg">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              {act.type === "edit" && ToolbarIcons.FileText}
              {act.type === "comment" && ToolbarIcons.MessageSquare}
              {act.type === "join" && ToolbarIcons.Users}
              {act.type === "version" && ToolbarIcons.Clock}
              {act.type === "star" && ToolbarIcons.Star}
            </div>
            <div className="flex-1">
              <p><span className="font-medium">{act.user}</span> {act.action}</p>
              <p className="text-xs text-muted-foreground">{act.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}