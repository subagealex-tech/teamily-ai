'use client';

import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface Skill {
  name: string;
  title: string;
  description: string;
  content: string;
  frontmatter: Record<string, string>;
  path: string;
}

interface SkillDetail extends Skill {}

export function SkillsView() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<SkillDetail | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showDetails, setShowDetails] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editDraft, setEditDraft] = useState<SkillDetail | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createDraft, setCreateDraft] = useState<{ name: string; title: string; description: string; content: string }>({
    name: '',
    title: '',
    description: '',
    content: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetchSkills();
  }, []);

  const fetchSkills = async () => {
    try {
      const res = await fetch('/api/skills?action=list');
      const data = await res.json();
      setSkills(data.skills || []);
    } catch (err) {
      console.error('Failed to load skills:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredSkills = skills.filter(skill => {
    if (searchQuery && !skill.title.toLowerCase().includes(searchQuery.toLowerCase()) && !skill.description.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    return true;
  });

  const viewSkill = async (skillName: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/skills?action=get&skill=${encodeURIComponent(skillName)}`);
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setShowDetails(false);
        return;
      }
      setSelectedSkill(data);
      setEditDraft({ ...data });
      setShowDetails(true);
      setEditMode(false);
    } catch (err) {
      console.error('Failed to load skill:', err);
      setError('Failed to load skill details');
    } finally {
      setIsLoading(false);
    }
  };

  const closeDetails = () => {
    setShowDetails(false);
    setSelectedSkill(null);
    setEditDraft(null);
    setEditMode(false);
    setError(null);
  };

  const toggleEdit = () => {
    if (selectedSkill) {
      setEditDraft({ ...selectedSkill });
      setEditMode(!editMode);
      setError(null);
    }
  };

  const handleDraftChange = (field: keyof SkillDetail, value: string) => {
    if (editDraft) {
      setEditDraft({ ...editDraft, [field]: value });
    }
  };

  const saveSkill = async () => {
    if (!editDraft || !selectedSkill) return;
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/skills?action=get&skill=${encodeURIComponent(selectedSkill.name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editDraft.title,
          description: editDraft.description,
          content: editDraft.content,
          frontmatter: editDraft.frontmatter,
          path: editDraft.path,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setSelectedSkill(data.skill);
      setEditDraft(data.skill);
      setEditMode(false);
      setSuccess('Skill saved successfully');
      setTimeout(() => setSuccess(null), 3000);
      await fetchSkills();
    } catch (err) {
      console.error('Failed to save skill:', err);
      setError('Failed to save skill');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteSkill = async () => {
    if (!selectedSkill) return;
    if (!window.confirm(`Are you sure you want to delete the skill "${selectedSkill.title}"?`)) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/skills?action=get&skill=${encodeURIComponent(selectedSkill.name)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setShowDetails(false);
      setSelectedSkill(null);
      setSuccess(`Skill "${selectedSkill.title}" deleted`);
      setTimeout(() => setSuccess(null), 3000);
      await fetchSkills();
    } catch (err) {
      console.error('Failed to delete skill:', err);
      setError('Failed to delete skill');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateChange = (field: string, value: string) => {
    setCreateDraft(prev => ({ ...prev, [field]: value }));
  };

  const createSkill = async () => {
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createDraft.name,
          title: createDraft.title,
          description: createDraft.description,
          content: createDraft.content,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        return;
      }
      setShowCreate(false);
      setCreateDraft({ name: '', title: '', description: '', content: '' });
      setSuccess(`Skill "${data.skill.title}" created`);
      setTimeout(() => setSuccess(null), 3000);
      await fetchSkills();
    } catch (err) {
      console.error('Failed to create skill:', err);
      setError('Failed to create skill');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border bg-gradient-to-b from-card to-muted/20 sticky top-0 z-20">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-2 text-foreground">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 via-pink-500 to-orange-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/40">⚡</span>
              AI Skills
            </h2>
            <p className="text-sm text-muted-foreground">
              Full CRUD control • {filteredSkills.length} skills available
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 border rounded-lg hover:bg-accent text-sm font-medium"
            >
              + New Skill
            </button>
            <button
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
            >
              {viewMode === 'grid' ? '📋 List' : '🕸️ Grid'}
            </button>
            <button
              onClick={() => {
                window.open('https://github.com/foryourhealth111-pixel/Vibe-Skills', '_blank');
              }}
              className="px-3 py-2 border rounded-lg hover:bg-accent text-sm"
            >
              🔗 GitHub
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="flex gap-2 flex-wrap items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search skills..."
            className="flex-1 min-w-[250px] px-3 py-2 border rounded-lg bg-background text-sm focus:ring-2 focus:ring-ring"
          />
          <select
            value={viewMode}
            onChange={e => setViewMode(e.target.value as 'grid' | 'list')}
            className="px-3 py-2 border rounded-lg bg-background text-sm focus:ring-2 focus:ring-ring"
          >
            <option value="grid">Grid View</option>
            <option value="list">List View</option>
          </select>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 mb-4 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
          {success}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-full">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mb-4"></div>
            <p className="text-muted-foreground">Loading skills...</p>
          </div>
        )}

        {!isLoading && viewMode === 'grid' && (
          <div className="max-w-6xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredSkills.map(skill => (
                <div
                  key={skill.name}
                  onClick={() => viewSkill(skill.name)}
                  className="bg-card border rounded-xl p-4 hover:shadow-xl hover:border-primary/50 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-white">
                        {skill.name.charAt(0).toUpperCase()}
                      </div>
                      <h4 className="font-semibold">{skill.title}</h4>
                    </div>
                    <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded">
                      Skill
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{skill.description}</p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{skill.name}</span>
                    <span className="text-primary">View details →</span>
                  </div>
                </div>
              ))}
              {filteredSkills.length === 0 && (
                <div className="col-span-full text-center py-12">
                  <p className="text-muted-foreground">No skills found matching your search.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {!isLoading && viewMode === 'list' && (
          <div className="max-w-4xl mx-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left pb-3 text-sm font-semibold text-muted-foreground">Skill</th>
                  <th className="text-left pb-3 text-sm font-semibold text-muted-foreground">Description</th>
                  <th className="text-left pb-3 text-sm font-semibold text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSkills.map(skill => (
                  <tr
                    key={skill.name}
                    onClick={() => viewSkill(skill.name)}
                    className="border-b border-border hover:bg-accent/50 transition-colors cursor-pointer group"
                  >
                    <td className="py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-white">
                          {skill.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 className="font-medium">{skill.title}</h4>
                          <p className="text-xs text-muted-foreground">{skill.name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4">
                      <p className="text-sm text-muted-foreground line-clamp-2">{skill.description}</p>
                    </td>
                    <td className="py-4">
                      <button
                        onClick={() => viewSkill(skill.name)}
                        className="text-primary text-sm font-medium hover:underline"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredSkills.length === 0 && (
                  <tr>
                    <td colSpan={3} className="text-center py-12">
                      <p className="text-muted-foreground">No skills found matching your search.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Skill Dialog */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card p-6 rounded-xl w-full max-w-md shadow-2xl border border-border">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Create New Skill</h3>
              <button
                onClick={() => setShowCreate(false)}
                className="p-2 hover:bg-accent rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-1">Skill Name (ID)</label>
                <input
                  type="text"
                  value={createDraft.name}
                  onChange={e => handleCreateChange('name', e.target.value)}
                  placeholder="e.g. my-custom-skill"
                  className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={createDraft.title}
                  onChange={e => handleCreateChange('title', e.target.value)}
                  placeholder="Display title"
                  className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={createDraft.description}
                  onChange={e => handleCreateChange('description', e.target.value)}
                  placeholder="Brief description"
                  className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Content (Markdown)</label>
                <textarea
                  value={createDraft.content}
                  onChange={e => handleCreateChange('content', e.target.value)}
                  placeholder="# Skill Title\n\nWrite skill content in markdown..."
                  rows={6}
                  className="w-full px-3 py-2 border rounded-lg bg-background text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 border rounded-lg hover:bg-accent text-sm"
              >
                Cancel
              </button>
              <button
                onClick={createSkill}
                disabled={isSaving || !createDraft.name || !createDraft.content}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 text-sm font-medium"
              >
                {isSaving ? 'Creating...' : 'Create Skill'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Skill Detail Panel */}
      {showDetails && selectedSkill && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-card shadow-lg">
            <button
              onClick={closeDetails}
              className="p-2 hover:bg-accent rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h2 className="text-xl font-bold">{selectedSkill.title}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  window.open(`https://github.com/foryourhealth111-pixel/Vibe-Skills/tree/main/${selectedSkill.path}`, '_blank');
                }}
                className="px-3 py-1 text-sm border rounded-lg hover:bg-accent"
              >
                View on GitHub
              </button>
              {editMode ? (
                <button
                  onClick={saveSkill}
                  disabled={isSaving}
                  className="px-3 py-1 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 text-sm font-medium"
                >
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
              ) : (
                <button
                  onClick={toggleEdit}
                  className="px-3 py-1 text-sm border rounded-lg hover:bg-accent"
                >
                  Edit
                </button>
              )}
              <button
                onClick={deleteSkill}
                disabled={isDeleting}
                className="px-3 py-1 text-sm border rounded-lg hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-3xl mx-auto space-y-6">
              {editMode && editDraft && (
                <div className="bg-card p-4 rounded-xl border border-border space-y-4">
                  <h4 className="font-semibold mb-2">Edit Skill</h4>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-1">Skill Name</label>
                      <input
                        type="text"
                        value={editDraft.name}
                        onChange={e => handleDraftChange('name', e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Title</label>
                      <input
                        type="text"
                        value={editDraft.title}
                        onChange={e => handleDraftChange('title', e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Description</label>
                      <input
                        type="text"
                        value={editDraft.description}
                        onChange={e => handleDraftChange('description', e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Path</label>
                      <input
                        type="text"
                        value={editDraft.path}
                        onChange={e => handleDraftChange('path', e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Content (Markdown)</label>
                      <textarea
                        value={editDraft.content}
                        onChange={e => handleDraftChange('content', e.target.value)}
                        rows={12}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium mb-1">Category</label>
                        <input
                          type="text"
                          value={editDraft.frontmatter.category || ''}
                          onChange={e => {
                            if (editDraft) {
                              setEditDraft({ ...editDraft, frontmatter: { ...editDraft.frontmatter, category: e.target.value } });
                            }
                          }}
                          className="w-full px-3 py-2 border rounded-lg bg-background text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Level</label>
                        <input
                          type="text"
                          value={editDraft.frontmatter.level || ''}
                          onChange={e => {
                            if (editDraft) {
                              setEditDraft({ ...editDraft, frontmatter: { ...editDraft.frontmatter, level: e.target.value } });
                            }
                          }}
                          className="w-full px-3 py-2 border rounded-lg bg-background text-sm font-mono"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 mt-4">
                    <button
                      onClick={() => {
                        setEditDraft({ ...selectedSkill });
                        setEditMode(false);
                      }}
                      className="px-4 py-2 border rounded-lg hover:bg-accent text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveSkill}
                      disabled={isSaving}
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 text-sm font-medium"
                    >
                      {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              )}

              {!editMode && (
                <>
                  {/* Header info */}
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center text-white flex-shrink-0">
                      {selectedSkill.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-0.5 text-xs bg-primary/10 text-primary rounded-full font-medium">Skill</span>
                        <span className="text-xs text-muted-foreground">{selectedSkill.name}</span>
                      </div>
                      <p className="text-muted-foreground">{selectedSkill.description}</p>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="prose prose-sm max-w-none text-muted-foreground">
                    {(selectedSkill.content || '').split('\n\n').map((block, i) => {
                      if (block.startsWith('# ')) {
                        return <h2 key={i} className="text-2xl font-bold text-foreground mt-6 mb-3">{block.replace('# ', '')}</h2>;
                      }
                      if (block.startsWith('## ')) {
                        return <h3 key={i} className="text-xl font-semibold text-foreground mt-4 mb-2">{block.replace('## ', '')}</h3>;
                      }
                      if (block.startsWith('### ')) {
                        return <h4 key={i} className="text-lg font-medium text-foreground mt-3 mb-1">{block.replace('### ', '')}</h4>;
                      }
                      if (block.startsWith('- ')) {
                        return (
                          <li key={i} className="ml-4 text-sm leading-relaxed">
                            {block.replace('- ', '')}
                          </li>
                        );
                      }
                      if (block.startsWith('```')) {
                        return (
                          <pre key={i} className="bg-muted p-3 rounded-lg text-sm font-mono overflow-x-auto my-2">
                            {block.replace(/```\w*\n?/, '').replace(/```$/, '')}
                          </pre>
                        );
                      }
                      return <p key={i} className="text-sm leading-relaxed">{block}</p>;
                    })}
                  </div>

                  <div className="mt-8 p-4 bg-muted rounded-xl border border-border/50">
                    <h4 className="font-semibold mb-2">About Vibe-Skills</h4>
                    <p className="text-sm text-muted-foreground">
                      This skill is from <a href="https://github.com/foryourhealth111-pixel/Vibe-Skills" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Vibe-Skills</a> — an intelligent skill routing and workflow orchestration system for AI agents.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}