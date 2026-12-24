'use client';

import { useState, useEffect } from 'react';

const TYPE_INFO: Record<string, { name: string; color: string; text: string; icon: string }> = {
  RESEARCHER: { name: 'Researcher', color: 'bg-blue-50', text: 'text-blue-700', icon: '🔍' },
  DESIGNER: { name: 'Designer', color: 'bg-purple-50', text: 'text-purple-700', icon: '🎨' },
  CODER: { name: 'Coder', color: 'bg-green-50', text: 'text-green-700', icon: '💻' },
  ANALYST: { name: 'Analyst', color: 'bg-orange-50', text: 'text-orange-700', icon: '📊' },
  WRITER: { name: 'Writer', color: 'bg-pink-50', text: 'text-pink-700', icon: '✍️' },
  PLANNER: { name: 'Planner', color: 'bg-indigo-50', text: 'text-indigo-700', icon: '📅' },
  COORDINATOR: { name: 'Coordinator', color: 'bg-red-50', text: 'text-red-700', icon: '🤝' },
  CUSTOM: { name: 'Custom', color: 'bg-gray-50', text: 'text-gray-700', icon: '⚙️' },
};

const DEFAULT_SKILLS: Record<string, string[]> = {
  RESEARCHER: ['web_search', 'documentation_lookup', 'comprehensive_research_agent', 'literature_review', 'firecrawl-build', 'firecrawl-build-search', 'firecrawl-build-scrape'],
  DESIGNER: [],
  CODER: ['code_reviewer', 'error_resolver', 'create_plan', 'tdd_guide', 'deslop'],
  ANALYST: ['exploratory_data_analysis', 'data_storytelling', 'generating_test_reports', 'firecrawl-build'],
  WRITER: ['docs_write', 'content_research_writer', 'markdown_mermaid_writing', 'firecrawl-build-search'],
  PLANNER: ['create_plan'],
  COORDINATOR: [],
  CUSTOM: [],
};

const DEFAULT_TOOLS: Record<string, string[]> = {
  RESEARCHER: ['firecrawl_search', 'firecrawl_scrape', 'firecrawl_map', 'web_search', 'api_request', 'database_query'],
  DESIGNER: ['figma_get_file', 'firecrawl_scrape', 'api_request'],
  CODER: ['code_execution', 'github_get_repo', 'file_read', 'database_query', 'firecrawl_search'],
  ANALYST: ['database_query', 'code_execution', 'api_request', 'firecrawl_search', 'firecrawl_scrape'],
  WRITER: ['firecrawl_search', 'firecrawl_scrape', 'web_search', 'file_read', 'notion_create_page'],
  PLANNER: ['linear_create_issue', 'calendar_create_event', 'firecrawl_search', 'firecrawl_map'],
  COORDINATOR: ['slack_send_message', 'email_send', 'calendar_create_event', 'firecrawl_search'],
  CUSTOM: [],
};

export function AgentsView() {
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [runAgent, setRunAgent] = useState<any | null>(null);
  const [runMessage, setRunMessage] = useState('');
  const [runResult, setRunResult] = useState('');
  const [isRunning, setIsRunning] = useState(false);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/agents');
      const data = await r.json();
      setAgents(Array.isArray(data) ? data : []);
    } catch {
      setError('Failed to load agents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAgents(); }, []);

  const createAgent = async (data: any) => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const d = await res.json();
      if (d.error) { setError(d.error); return; }
      setShowCreate(false);
      setSuccess(`Agent "${d.name}" created`);
      setTimeout(() => setSuccess(null), 3000);
      fetchAgents();
    } catch { setError('Failed to create agent'); }
    finally { setIsSaving(false); }
  };

  const updateAgent = async (id: string, data: any) => {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/agents?id=${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const d = await res.json();
      if (d.error) { setError(d.error); return; }
      setShowEdit(false);
      setEditingAgent(null);
      setSuccess(`Agent "${d.name}" updated`);
      setTimeout(() => setSuccess(null), 3000);
      fetchAgents();
    } catch { setError('Failed to update agent'); }
    finally { setIsSaving(false); }
  };

  const deleteAgent = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      const res = await fetch(`/api/agents?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.error) { setError(d.error); return; }
      setSuccess(`Agent "${name}" deleted`);
      setTimeout(() => setSuccess(null), 3000);
      fetchAgents();
    } catch { setError('Failed to delete agent'); }
  };

  const executeAgentTest = async () => {
    if (!runAgent || !runMessage.trim()) return;
    setIsRunning(true);
    setRunResult('');
    try {
      const res = await fetch('/api/agents/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-ai-model': localStorage.getItem('teamily_default_model') || '',
        },
        body: JSON.stringify({ agentId: runAgent.id, message: runMessage }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRunResult(`Error: ${data.error || 'Request failed'}`);
      } else {
        const text = (data.messages || []).map((m: any) => m.content).join('\n\n') || '(no response)';
        setRunResult(text);
      }
    } catch (e: any) {
      setRunResult(`Error: ${e?.message || 'Failed to run agent'}`);
    } finally {
      setIsRunning(false);
    }
  };

  const t = (type: string) => TYPE_INFO[type] || TYPE_INFO.CUSTOM;

  return (
    <div className="flex-1 flex flex-col p-6 overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold">AI Agents</h2>
          <p className="text-muted-foreground">Create and manage autonomous AI agents with skills and tools</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">+ Create Agent</button>
      </div>

      {error && <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>}
      {success && <div className="p-3 mb-4 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">{success}</div>}

      {loading ? (
        <div className="flex flex-col items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-2"></div>
          <p className="text-muted-foreground">Loading agents...</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {agents.map((agent: any) => {
            const ti = t(agent.type);
            return (
              <div key={agent.id} className="bg-card border rounded-xl p-5 hover:shadow-lg transition-colors">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-lg ${ti.color}`}>{ti.icon}</div>
                    <div>
                      <h3 className="font-semibold">{agent.name}</h3>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded ${ti.color} ${ti.text}`}>{agent.type}</span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={(e) => { e.stopPropagation(); setRunAgent(agent); setRunMessage(''); setRunResult(''); }} className="p-2 hover:bg-accent rounded-lg" title="Run agent">▶️</button>
                    <button onClick={(e) => { e.stopPropagation(); setEditingAgent(agent); setShowEdit(true); }} className="p-2 hover:bg-accent rounded-lg">✏️</button>
                    <button onClick={(e) => { e.stopPropagation(); deleteAgent(agent.id, agent.name); }} className="p-2 hover:bg-red-50 hover:text-red-600 rounded-lg">🗑️</button>
                  </div>
                </div>
                {agent.description && <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{agent.description}</p>}
                <div className="mb-2"><span className="text-xs font-medium text-muted-foreground block mb-1">Model</span><span className="text-xs bg-muted rounded px-2 py-0.5 font-mono">{agent.model}</span></div>
                <div className="mb-2"><span className="text-xs font-medium text-muted-foreground block mb-1">Tools ({agent.tools?.length || 0})</span><div className="flex flex-wrap gap-1">{[(agent.tools || []).slice(0, 3)].flat().map((tool: string) => (
                  <span key={tool} className="px-2 py-0.5 text-xs bg-blue-50 text-blue-700 rounded border border-blue-100">{tool}</span>
                ))}</div></div>
                <div className="mb-2"><span className="text-xs font-medium text-muted-foreground block mb-1">Skills ({agent.skills?.length || 0})</span><div className="flex flex-wrap gap-1">{[(agent.skills || []).slice(0, 3)].flat().map((skill: string) => (
                  <span key={skill} className="px-2 py-0.5 text-xs bg-green-50 text-green-700 rounded border border-green-100">{skill}</span>
                ))}</div></div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mt-3 pt-3 border-t">
                  <span>{agent.isActive ? '🟢 Active' : '🔴 Inactive'}</span>
                  <span>{agent._count?.executions || 0} executions</span>
                </div>
              </div>
            );
          })}
          {agents.length === 0 && (
            <div className="col-span-full text-center py-20">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4 text-4xl">🤖</div>
              <h3 className="text-lg font-medium mb-2">No agents yet</h3>
              <p className="text-muted-foreground mb-6">Create your first AI agent to start automating tasks.</p>
              <button onClick={() => setShowCreate(true)} className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Create Agent</button>
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card p-6 rounded-xl w-full max-w-md shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold">Create Agent</h3>
              <button onClick={() => setShowCreate(false)} className="p-2 hover:bg-accent rounded-lg">✕</button>
            </div>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium mb-1">Name</label><input id="ca-name" type="text" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="Agent name"/></div>
              <div><label className="block text-sm font-medium mb-1">Description</label><input id="ca-desc" type="text" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="What does this agent do?"/></div>
              <div><label className="block text-sm font-medium mb-1">Type</label><select id="ca-type" className="w-full px-3 py-2 border rounded-lg bg-background" onChange={(e) => {
                const type = e.target.value;
                (document.getElementById('ca-skills') as HTMLInputElement).value = (DEFAULT_SKILLS[type] || []).join(',');
                (document.getElementById('ca-tools') as HTMLInputElement).value = (DEFAULT_TOOLS[type] || []).join(',');
              }}>{Object.entries(TYPE_INFO).map(([k, v]) => (<option key={k} value={k}>{v.name}</option>))}</select></div>
              <div><label className="block text-sm font-medium mb-1">Model</label><select id="ca-model" className="w-full px-3 py-2 border rounded-lg bg-background"><option>gpt-4o</option><option>gpt-4o-mini</option><option>gpt-4-turbo</option><option>claude-3-5-sonnet-20241022</option></select></div>
              <div><label className="block text-sm font-medium mb-1">Tools (comma-sep)</label><input id="ca-tools" type="text" className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs" placeholder="web_search, code_execution"/></div>
              <div><label className="block text-sm font-medium mb-1">Skills (comma-sep)</label><input id="ca-skills" type="text" className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs" placeholder="code_reviewer, web_search"/></div>
              <div><label className="block text-sm font-medium mb-1">System Prompt (optional)</label><textarea id="ca-prompt" rows={3} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs" placeholder="Leave empty for template"/></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg hover:bg-accent">Cancel</button>
              <button onClick={() => {
                const name = (document.getElementById('ca-name') as HTMLInputElement).value;
                if (!name) { setError('Name required'); return; }
                createAgent({
                  name, description: (document.getElementById('ca-desc') as HTMLInputElement).value,
                  type: (document.getElementById('ca-type') as HTMLSelectElement).value,
                  model: (document.getElementById('ca-model') as HTMLSelectElement).value,
                  tools: (document.getElementById('ca-tools') as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                  skills: (document.getElementById('ca-skills') as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                  systemPrompt: (document.getElementById('ca-prompt') as HTMLTextAreaElement).value || undefined,
                });
              }} disabled={isSaving} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">{isSaving ? 'Creating...' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}

      {showEdit && editingAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card p-6 rounded-xl w-full max-w-md shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold">Edit Agent</h3>
              <button onClick={() => setShowEdit(false)} className="p-2 hover:bg-accent rounded-lg">✕</button>
            </div>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium mb-1">Name</label><input id="ea-name" type="text" defaultValue={editingAgent.name} className="w-full px-3 py-2 border rounded-lg bg-background"/></div>
              <div><label className="block text-sm font-medium mb-1">Description</label><input id="ea-desc" type="text" defaultValue={editingAgent.description || ''} className="w-full px-3 py-2 border rounded-lg bg-background"/></div>
              <div><label className="block text-sm font-medium mb-1">Type</label><select id="ea-type" defaultValue={editingAgent.type} className="w-full px-3 py-2 border rounded-lg bg-background">{Object.entries(TYPE_INFO).map(([k, v]) => (<option key={k} value={k}>{v.name}</option>))}</select></div>
              <div><label className="block text-sm font-medium mb-1">Model</label><select id="ea-model" defaultValue={editingAgent.model} className="w-full px-3 py-2 border rounded-lg bg-background"><option>gpt-4o</option><option>gpt-4o-mini</option><option>gpt-4-turbo</option><option>claude-3-5-sonnet-20241022</option></select></div>
              <div><label className="block text-sm font-medium mb-1">Tools (comma-sep)</label><input id="ea-tools" type="text" defaultValue={(editingAgent.tools || []).join(', ')} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs"/></div>
              <div><label className="block text-sm font-medium mb-1">Skills (comma-sep)</label><input id="ea-skills" type="text" defaultValue={(editingAgent.skills || []).join(', ')} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs"/></div>
              <div><label className="block text-sm font-medium mb-1">System Prompt</label><textarea id="ea-prompt" rows={3} defaultValue={editingAgent.systemPrompt || ''} className="w-full px-3 py-2 border rounded-lg bg-background font-mono text-xs"/></div>
              <div className="flex items-center gap-2"><label><input id="ea-active" type="checkbox" defaultChecked={editingAgent.isActive} className="rounded"/><span>Active</span></label></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowEdit(false)} className="px-4 py-2 border rounded-lg hover:bg-accent">Cancel</button>
              <button onClick={() => {
                const name = (document.getElementById('ea-name') as HTMLInputElement).value;
                if (!name) { setError('Name required'); return; }
                updateAgent(editingAgent.id, {
                  name, description: (document.getElementById('ea-desc') as HTMLInputElement).value,
                  type: (document.getElementById('ea-type') as HTMLSelectElement).value,
                  model: (document.getElementById('ea-model') as HTMLSelectElement).value,
                  tools: (document.getElementById('ea-tools') as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                  skills: (document.getElementById('ea-skills') as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                  systemPrompt: (document.getElementById('ea-prompt') as HTMLTextAreaElement).value || undefined,
                  isActive: (document.getElementById('ea-active') as HTMLInputElement).checked,
                });
              }} disabled={isSaving} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">{isSaving ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {runAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card p-6 rounded-xl w-full max-w-2xl shadow-2xl border border-border max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold">Run Agent: {runAgent.name}</h3>
                <p className="text-sm text-muted-foreground">Send a test message to this agent using the real execute API.</p>
              </div>
              <button onClick={() => setRunAgent(null)} className="p-2 hover:bg-accent rounded-lg">✕</button>
            </div>
            <div className="space-y-3">
              <textarea value={runMessage} onChange={(e) => setRunMessage(e.target.value)} rows={4} className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="Ask the agent something..." />
              <div className="flex justify-end gap-2">
                <button onClick={() => setRunAgent(null)} className="px-4 py-2 border rounded-lg hover:bg-accent">Close</button>
                <button onClick={executeAgentTest} disabled={isRunning || !runMessage.trim()} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">{isRunning ? 'Running...' : 'Run'}</button>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Response</label>
                <pre className="w-full min-h-[140px] p-3 border rounded-lg bg-muted/40 text-sm whitespace-pre-wrap overflow-auto">{runResult || 'No response yet.'}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}