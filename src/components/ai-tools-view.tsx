'use client';

import { useState, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';

type Tab = 'workbench' | 'agents' | 'skills' | 'history' | 'futures';

interface ToolDef {
  id: string;
  label: string;
  group?: string;
  description: string;
  endpoint?: string;
  needsFirecrawlKey?: boolean;
  params?: Array<{ name: string; label: string; type: string; required?: boolean; placeholder?: string; help?: string; defaultValue?: any; options?: Array<{ label: string; value: string }> }>;
  presets?: Array<{ label: string; input: Record<string, any> }>;
}

const ICONS = {
  Search: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" /></svg>,
  Bolt: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
  Bot: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>,
  Puzzle: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
  Clock: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  Sparkles: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" /></svg>,
  Key: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>,
  External: <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>,
  Copy: <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>,
  Check: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>,
  X: <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>,
};

const TABS: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
  { id: 'workbench', label: 'Workbench', icon: ICONS.Bolt },
  { id: 'agents', label: 'Agent Bridge', icon: ICONS.Bot },
  { id: 'skills', label: 'Firecrawl Skills', icon: ICONS.Puzzle },
  { id: 'history', label: 'Run History', icon: ICONS.Clock },
  { id: 'futures', label: 'Futures', icon: ICONS.Sparkles },
];

async function apiFetch(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

function formatTime(value: string | Date) {
  try { return new Date(value).toLocaleString(); } catch { return String(value); }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function AiToolsView() {
  const [tab, setTab] = useState<Tab>('workbench');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTool, setSelectedTool] = useState<string>('search');
  const [form, setForm] = useState<Record<string, any>>({ query: '', limit: 5, hydrate: false });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [resultView, setResultView] = useState<'preview' | 'json'>('preview');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentResult, setAgentResult] = useState<any>(null);
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);
  const [expandedRun, setExpandedRun] = useState<string | null>(null);
  const [flags, setFlags] = useState<Record<string, boolean>>({});

  const reload = useCallback(async () => {
    try {
      const res = await apiFetch('/api/ai-tools');
      setData(res);
      if (!selectedAgentId && res.agents?.length) setSelectedAgentId(res.agents[0].id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [selectedAgentId]);

  useEffect(() => {
    reload();
    try { setFlags(JSON.parse(localStorage.getItem('teamily_ai_tools_flags') || '{}')); } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const catalog: ToolDef[] = data?.catalog || [];
  const registryTools: ToolDef[] = (data?.registryTools || []).map((t: any) => ({
    id: t.name,
    label: t.name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
    group: 'Agent Registry',
    description: t.description,
    endpoint: 'toolRegistry.execute',
    params: Object.entries(t.parameters?.properties || {}).map(([name, prop]: [string, any]) => ({
      name,
      label: name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
      type: prop.type === 'boolean' ? 'boolean' : prop.type === 'number' || prop.type === 'integer' ? 'number' : prop.type === 'array' ? 'text' : 'text',
      placeholder: prop.description,
      defaultValue: prop.default,
    })),
  }));
  const allTools = [...catalog, ...registryTools];
  const activeTool = allTools.find(t => t.id === selectedTool) || catalog[0];

  const selectTool = (tool: ToolDef, initialInput?: Record<string, any>) => {
    setSelectedTool(tool.id);
    const defaults: Record<string, any> = {};
    for (const p of tool.params || []) {
      if (p.defaultValue !== undefined) defaults[p.name] = p.defaultValue;
      else if (p.type === 'boolean') defaults[p.name] = false;
      else defaults[p.name] = '';
    }
    setForm({ ...defaults, ...(initialInput || {}) });
    setResult(null);
    setError('');
    setNotice('');
    setResultView('preview');
    setTab('workbench');
  };

  const buildInput = async (sourceForm: Record<string, any> = form) => {
    const input: Record<string, any> = { ...sourceForm };
    if (flags.auto_hydrate && selectedTool === 'search') input.hydrate = true;
    for (const p of activeTool?.params || []) {
      if (p.type === 'file' && input[p.name] instanceof File) {
        const file = input[p.name] as File;
        input.file = { name: file.name, base64: await fileToBase64(file) };
        delete input[p.name];
      }
    }
    return input;
  };

  const runTool = async (overrideTool?: string, overrideInput?: Record<string, any>) => {
    const tool = overrideTool || selectedTool;
    const input = overrideInput ? { ...overrideInput } : await buildInput();
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'run', tool, input }) });
      setResult(res);
      setResultView('preview');
      if (!res.result?.success) setError(res.result?.error || 'Tool failed');
      await reload();
      return res.result;
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setRunning(false);
    }
  };

  const testConnection = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'smoke_test' }) });
      if (res.result?.success) {
        setNotice('Firecrawl connection verified with a live /v2/search smoke test.');
        toast({ title: 'Firecrawl connected', description: 'Live smoke test succeeded.' });
      } else {
        setError(res.result?.error || 'Smoke test failed');
      }
      await reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  };

  const saveKey = async () => {
    if (!apiKey.trim()) return;
    setKeyBusy(true);
    setError('');
    try {
      await apiFetch('/api/api-keys', { method: 'POST', body: JSON.stringify({ provider: 'firecrawl', name: 'Firecrawl Cloud', keyValue: apiKey.trim() }) });
      setApiKey('');
      setShowKeyModal(false);
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'smoke_test' }) });
      setNotice(res.result?.success ? 'Firecrawl key saved and verified with a live request.' : `Key saved. Smoke test: ${res.result?.error}`);
      toast({ title: 'Firecrawl key saved' });
      await reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setKeyBusy(false);
    }
  };

  const deleteKey = async () => {
    setKeyBusy(true);
    try {
      await apiFetch('/api/api-keys?provider=firecrawl', { method: 'DELETE' });
      setShowKeyModal(false);
      setNotice('Firecrawl key removed. Built-in web fallback is active.');
      await reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setKeyBusy(false);
    }
  };

  const askAgent = async () => {
    if (!selectedAgentId || !agentPrompt.trim()) return;
    setAgentBusy(true);
    setError('');
    setNotice('');
    try {
      const useResult = flags.agent_web_context !== false;
      const res = await apiFetch('/api/ai-tools', {
        method: 'POST',
        body: JSON.stringify({
          action: 'ask_agent',
          agentId: selectedAgentId,
          prompt: agentPrompt.trim(),
          ...(useResult && result?.result?.success ? { tool: result.result.tool, input: await buildInput() } : {}),
        }),
      });
      setAgentResult(res);
      if (flags.save_to_memory && res.response) {
        await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'save_memory', content: `${res.agent.name}: ${String(res.response).slice(0, 600)}` }) });
      }
      toast({ title: `Delegated to ${res.agent.name}`, description: 'Grounded in live tool output.' });
      await reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setAgentBusy(false);
    }
  };

  const saveArtifact = async () => {
    if (!result?.result) return;
    try {
      const label = result.result.tool;
      const content = typeof result.result.data === 'string' ? result.result.data : JSON.stringify(result.result.data, null, 2);
      const res = await apiFetch('/api/ai-tools', {
        method: 'POST',
        body: JSON.stringify({ action: 'save_artifact', title: `${label} · ${new Date().toLocaleString()}`, type: 'DOCUMENT', content }),
      });
      setNotice(res.message);
      toast({ title: 'Saved to Artifact Studio' });
    } catch (e: any) { setError(e.message); }
  };

  const saveMemory = async (content?: string) => {
    const text = content || (result?.result ? JSON.stringify(result.result.data).slice(0, 1800) : '');
    if (!text) return;
    try {
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'save_memory', content: text }) });
      setNotice(res.message);
      toast({ title: 'Saved to Second Brain' });
    } catch (e: any) { setError(e.message); }
  };

  const installSkills = async (agentId?: string) => {
    const id = agentId || selectedAgentId;
    if (!id) return;
    try {
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'install_skills', agentId: id }) });
      setNotice(res.message);
      toast({ title: 'Skills installed' });
      await reload();
    } catch (e: any) { setError(e.message); }
  };

  const clearHistory = async () => {
    try {
      const res = await apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'clear_history' }) });
      setNotice(`Cleared ${res.deleted} run(s).`);
      await reload();
    } catch (e: any) { setError(e.message); }
  };

  const toggleFlag = (id: string) => {
    const next = { ...flags, [id]: !flags[id] };
    setFlags(next);
    localStorage.setItem('teamily_ai_tools_flags', JSON.stringify(next));
  };

  const status = data?.status;
  const connected = !!status?.connected;

  return (
    <div className="flex-1 overflow-auto p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center text-primary-foreground shadow-sm">
                {ICONS.Bolt}
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">AI Tools</h2>
                <p className="text-sm text-muted-foreground">
                  Live web tools, Firecrawl v2 skills, and agent orchestration in one workbench
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn(
              'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border',
              connected ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
            )}>
              <span className={cn('w-2 h-2 rounded-full', connected ? 'bg-emerald-500' : 'bg-amber-500')} />
              {connected ? `Firecrawl ${status.mode === 'firecrawl-self-hosted' ? 'Self-Hosted' : 'Cloud'} · ${status.keySource} key` : 'Built-in web fallback'}
            </span>
            <button onClick={() => setShowKeyModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-accent transition-colors">
              {ICONS.Key} {connected ? 'Manage Key' : 'Connect Firecrawl'}
            </button>
            <button onClick={testConnection} disabled={running || !connected} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-accent transition-colors disabled:opacity-40">
              {ICONS.Check} Test Connection
            </button>
          </div>
        </div>

        {(error || notice) && (
          <div className={cn('p-3 rounded-xl text-sm border flex items-start justify-between gap-3',
            error ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20')}>
            <span className="whitespace-pre-wrap">{error || notice}</span>
            <button onClick={() => { setError(''); setNotice(''); }} className="opacity-70 hover:opacity-100">{ICONS.X}</button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b overflow-x-auto">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn('inline-flex items-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors',
                tab === t.id ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground text-sm">Loading AI tools…</div>
        ) : tab === 'workbench' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Tool picker */}
            <div className="lg:col-span-4 xl:col-span-3 rounded-2xl border bg-card/80 p-3 space-y-3 max-h-[760px] overflow-auto">
              <div className="flex items-center justify-between px-2 pt-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tool Catalog</span>
                <span className="text-xs text-muted-foreground">{allTools.length} tools</span>
              </div>
              {Array.from(new Set(allTools.map(t => t.group || 'Tools'))).map(group => (
                <div key={group} className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-muted-foreground/80 uppercase tracking-wide">{group}</div>
                  {allTools.filter(t => (t.group || 'Tools') === group).map(tool => (
                    <button
                      key={tool.id}
                      onClick={() => selectTool(tool)}
                      className={cn('w-full text-left px-3 py-2 rounded-xl text-sm transition-colors flex items-center justify-between gap-2',
                        selectedTool === tool.id ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:bg-accent')}
                    >
                      <span className="truncate">{tool.label}</span>
                      {tool.needsFirecrawlKey && !connected && <span className="text-[10px] opacity-70 shrink-0">key</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>

            {/* Form + result */}
            <div className="lg:col-span-8 xl:col-span-9 space-y-5">
              <div className="rounded-2xl border bg-card/80 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">{activeTool?.label || selectedTool}</h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-mono">{activeTool?.endpoint || 'POST /api/ai-tools'}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 max-w-2xl">{activeTool?.description}</p>
                  </div>
                  {activeTool?.needsFirecrawlKey && !connected && (
                    <button onClick={() => setShowKeyModal(true)} className="text-xs text-amber-600 dark:text-amber-400 underline">
                      Requires Firecrawl key →
                    </button>
                  )}
                </div>

                {!!activeTool?.presets?.length && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">Quick try:</span>
                    {activeTool.presets.map((p, i) => (
                      <button key={i} onClick={() => selectTool(activeTool, p.input)} className="text-xs px-2.5 py-1 rounded-full border hover:bg-accent transition-colors">
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(activeTool?.params || []).map(p => (
                    <div key={p.name} className={cn('space-y-1.5', (p.type === 'textarea' || p.type === 'json' || p.type === 'file') && 'md:col-span-2')}>
                      <label className="block text-xs font-medium">
                        {p.label}{p.required && <span className="text-destructive ml-1">*</span>}
                      </label>
                      {p.type === 'boolean' ? (
                        <label className="inline-flex items-center gap-2 text-sm cursor-pointer py-1.5">
                          <input type="checkbox" checked={!!form[p.name]} onChange={e => setForm(f => ({ ...f, [p.name]: e.target.checked }))} className="rounded border-input" />
                          <span className="text-muted-foreground text-xs">{p.help || 'Enable'}</span>
                        </label>
                      ) : p.type === 'select' ? (
                        <select value={String(form[p.name] ?? '')} onChange={e => setForm(f => ({ ...f, [p.name]: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm">
                          {p.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : p.type === 'textarea' || p.type === 'json' ? (
                        <textarea
                          rows={3}
                          value={typeof form[p.name] === 'string' ? form[p.name] : ''}
                          placeholder={p.placeholder}
                          onChange={e => setForm(f => ({ ...f, [p.name]: e.target.value }))}
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm font-mono"
                        />
                      ) : p.type === 'file' ? (
                        <input
                          type="file"
                          onChange={e => setForm(f => ({ ...f, [p.name]: e.target.files?.[0] || null }))}
                          className="w-full text-sm file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border file:bg-muted hover:file:bg-accent"
                        />
                      ) : (
                        <input
                          type={p.type === 'number' ? 'number' : p.type === 'url' ? 'url' : 'text'}
                          value={form[p.name] ?? ''}
                          placeholder={p.placeholder}
                          onChange={e => setForm(f => ({ ...f, [p.name]: p.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value }))}
                          className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
                        />
                      )}
                      {p.help && p.type !== 'boolean' && <p className="text-[11px] text-muted-foreground">{p.help}</p>}
                    </div>
                  ))}
                  {!(activeTool?.params || []).length && (
                    <p className="text-sm text-muted-foreground">This tool takes no parameters. Click Run to execute.</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => runTool()}
                    disabled={running}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                  >
                    {running ? <span className="animate-spin w-4 h-4 rounded-full border-2 border-current border-t-transparent" /> : ICONS.Bolt}
                    {running ? 'Running…' : 'Run Tool'}
                  </button>
                  {result?.result && (
                    <>
                      <button onClick={() => { setTab('agents'); setAgentPrompt(`Analyze these ${result.result.tool} results and summarize the key findings with sources:`); }} className="px-3 py-2 rounded-lg border text-xs font-medium hover:bg-accent">
                        Ask Agent →
                      </button>
                      <button onClick={saveArtifact} className="px-3 py-2 rounded-lg border text-xs font-medium hover:bg-accent">Save as Artifact</button>
                      <button onClick={() => saveMemory()} className="px-3 py-2 rounded-lg border text-xs font-medium hover:bg-accent">Remember</button>
                    </>
                  )}
                </div>
              </div>

              {result?.result && (
                <div className="rounded-2xl border bg-card/80 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b">
                    <div className="flex items-center gap-2 text-sm">
                      <span className={cn('w-2 h-2 rounded-full', result.result.success ? 'bg-emerald-500' : 'bg-destructive')} />
                      <span className="font-medium">{result.result.success ? 'Result' : 'Failed'}</span>
                      <span className="text-xs text-muted-foreground">· {result.result.provider} · {result.result.durationMs}ms</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setResultView('preview')} className={cn('px-2.5 py-1 rounded-md text-xs', resultView === 'preview' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>Preview</button>
                      <button onClick={() => setResultView('json')} className={cn('px-2.5 py-1 rounded-md text-xs', resultView === 'json' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>JSON</button>
                      <button
                        onClick={() => { navigator.clipboard?.writeText(JSON.stringify(result.result.data, null, 2)); toast({ title: 'Copied to clipboard' }); }}
                        className="p-1.5 rounded-md hover:bg-accent" title="Copy JSON"
                      >{ICONS.Copy}</button>
                    </div>
                  </div>
                  {result.result.hint && (
                    <div className="px-5 py-2 text-xs bg-amber-500/10 text-amber-700 dark:text-amber-300 border-b">{result.result.hint}</div>
                  )}
                  <div className="p-5 max-h-[520px] overflow-auto">
                    {resultView === 'json' || !result.result.success ? (
                      <pre className="text-xs font-mono whitespace-pre-wrap break-words">{JSON.stringify(result.result.success ? result.result.data : { error: result.result.error }, null, 2)}</pre>
                    ) : (
                      <ResultPreview data={result.result.data} />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : tab === 'agents' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border bg-card/80 p-5 space-y-4">
              <div>
                <h3 className="text-lg font-semibold">Agent Bridge</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Run a tool, then hand the live, grounded output to an AI agent with its skills and tools. Or delegate a fresh task with Firecrawl access.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Target Agent</label>
                <select value={selectedAgentId} onChange={e => setSelectedAgentId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm">
                  {(data?.agents || []).map((a: any) => <option key={a.id} value={a.id}>{a.name} [{a.type}]</option>)}
                  {!data?.agents?.length && <option value="">No agents yet — create one in Agents view</option>}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Task for the agent</label>
                <textarea
                  rows={5}
                  value={agentPrompt}
                  onChange={e => setAgentPrompt(e.target.value)}
                  placeholder="Summarize the key findings and cite source URLs…"
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={askAgent} disabled={agentBusy || !selectedAgentId || !agentPrompt.trim()} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
                  {agentBusy ? <span className="animate-spin w-4 h-4 rounded-full border-2 border-current border-t-transparent" /> : ICONS.Bot}
                  {agentBusy ? 'Running agent…' : result?.result?.success ? 'Analyze Live Tool Output' : 'Delegate to Agent'}
                </button>
                <button onClick={() => installSkills()} disabled={!selectedAgentId} className="px-3 py-2 rounded-lg border text-xs font-medium hover:bg-accent disabled:opacity-50">
                  Install 5 Firecrawl Skills + Tools
                </button>
              </div>
              {result?.result?.success && (
                <p className="text-xs text-muted-foreground">
                  Grounded context: <span className="font-medium">{result.result.tool}</span> ({result.result.provider}). Toggle in Futures to control auto-grounding.
                </p>
              )}
            </div>

            <div className="rounded-2xl border bg-card/80 p-5 space-y-4">
              <h3 className="text-lg font-semibold">Agent Response</h3>
              {agentResult ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium">{agentResult.agent.name}</span>
                    <span>{agentResult.model || agentResult.provider}</span>
                    {agentResult.toolResult && <span>· used {agentResult.toolResult.tool}</span>}
                  </div>
                  <div className="p-4 rounded-xl bg-muted/40 text-sm whitespace-pre-wrap max-h-[420px] overflow-auto">{agentResult.response}</div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => window.dispatchEvent(new CustomEvent('teamily:navigate', { detail: { view: 'chats', targetId: agentResult.chatId } }))} className="px-3 py-1.5 rounded-lg border text-xs hover:bg-accent">Open Chat Thread</button>
                    <button onClick={() => saveMemory(agentResult.response?.slice(0, 1500))} className="px-3 py-1.5 rounded-lg border text-xs hover:bg-accent">Save Insight to Memory</button>
                    <button onClick={() => apiFetch('/api/ai-tools', { method: 'POST', body: JSON.stringify({ action: 'save_artifact', title: `${agentResult.agent.name} Analysis · ${new Date().toLocaleDateString()}`, content: agentResult.response }) }).then(() => toast({ title: 'Saved to Artifact Studio' }))} className="px-3 py-1.5 rounded-lg border text-xs hover:bg-accent">Save as Artifact</button>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  {ICONS.Sparkles}
                  <p className="mt-2">Delegated answers with citations appear here.</p>
                </div>
              )}
            </div>
          </div>
        ) : tab === 'skills' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/80 p-4">
              <div>
                <h3 className="font-semibold">Firecrawl Build Skills</h3>
                <p className="text-xs text-muted-foreground">
                  Imported from{' '}
                  <a href="https://github.com/firecrawl/firecrawl/tree/main/skills" target="_blank" rel="noreferrer" className="text-primary underline inline-flex items-center gap-1">
                    github.com/firecrawl/firecrawl/skills {ICONS.External}
                  </a>{' '}
                  — available to Jarvis and all agents via the skill library.
                </p>
              </div>
              <button onClick={() => installSkills()} disabled={!selectedAgentId} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                Install all on selected agent
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(data?.skills || []).map((skill: any) => (
                <div key={skill.name} className="rounded-2xl border bg-card/80 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold">{skill.title}</h4>
                      <span className="text-[11px] font-mono text-muted-foreground">{skill.path}</span>
                    </div>
                    <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary" title="View on GitHub">{ICONS.External}</a>
                  </div>
                  <p className="text-xs text-muted-foreground">{skill.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(skill.frontmatter?.tags || '').split(',').filter(Boolean).map((tag: string) => (
                      <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{tag.trim()}</span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setExpandedSkill(expandedSkill === skill.name ? null : skill.name)} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-accent">
                      {expandedSkill === skill.name ? 'Hide Instructions' : 'Read Instructions'}
                    </button>
                    <button onClick={() => { setTab('agents'); setAgentPrompt(`Apply the "${skill.name}" skill to the following task: `); }} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-accent">
                      Use with Agent →
                    </button>
                    <button onClick={() => installSkills()} disabled={!selectedAgentId} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-accent disabled:opacity-50">
                      Install on Agent
                    </button>
                  </div>
                  {expandedSkill === skill.name && (
                    <pre className="text-xs whitespace-pre-wrap bg-muted/40 p-3 rounded-xl max-h-72 overflow-auto">{skill.content}</pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'history' ? (
          <div className="rounded-2xl border bg-card/80 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <div>
                <h3 className="font-semibold text-sm">Tool Run History</h3>
                <p className="text-xs text-muted-foreground">Persisted per user across web, Jarvis, and agent runs</p>
              </div>
              <button onClick={clearHistory} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-accent">Clear History</button>
            </div>
            {!(data?.runs || []).length ? (
              <div className="py-16 text-center text-sm text-muted-foreground">No tool runs yet. Execute a tool in the Workbench to get started.</div>
            ) : (
              <div className="divide-y">
                {data.runs.map((run: any) => (
                  <div key={run.id} className="px-5 py-3">
                    <button onClick={() => setExpandedRun(expandedRun === run.id ? null : run.id)} className="w-full flex flex-wrap items-center justify-between gap-2 text-left">
                      <div className="flex items-center gap-2.5">
                        <span className={cn('w-2 h-2 rounded-full', run.status === 'SUCCESS' ? 'bg-emerald-500' : 'bg-destructive')} />
                        <span className="text-sm font-medium">{run.tool}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground">{run.provider}</span>
                        <span className="text-[11px] text-muted-foreground">via {run.source}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{run.durationMs}ms</span>
                        <span>{formatTime(run.createdAt)}</span>
                      </div>
                    </button>
                    {expandedRun === run.id && (
                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] font-medium text-muted-foreground mb-1">INPUT</div>
                          <pre className="text-xs bg-muted/40 p-3 rounded-lg overflow-auto max-h-56">{JSON.stringify(run.input, null, 2)}</pre>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-muted-foreground mb-1">{run.error ? 'ERROR' : 'OUTPUT'}</div>
                          <pre className="text-xs bg-muted/40 p-3 rounded-lg overflow-auto max-h-56">{run.error || JSON.stringify(run.output, null, 2)}</pre>
                        </div>
                        <div className="md:col-span-2 flex gap-2">
                          <button onClick={() => selectTool(allTools.find(t => t.id === run.tool) || catalog[0], run.input || {})} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-accent">Load & Re-run</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border bg-card/80 p-5">
              <h3 className="font-semibold">Futures — Capabilities & Roadmap</h3>
              <p className="text-xs text-muted-foreground mt-1">What is live today and what is coming next for Teamily AI web tools.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(data?.futures || []).map((f: any) => (
                <div key={f.title} className="rounded-xl border bg-card/80 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{f.area}</span>
                    <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-medium', f.status === 'LIVE' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-violet-500/10 text-violet-600 dark:text-violet-400')}>{f.status}</span>
                  </div>
                  <h4 className="text-sm font-semibold">{f.title}</h4>
                  <p className="text-xs text-muted-foreground">{f.detail}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border bg-card/80 p-5 space-y-3">
              <h4 className="font-semibold text-sm">Experimental Feature Toggles</h4>
              <p className="text-xs text-muted-foreground">Saved locally in your browser and applied to subsequent tool runs.</p>
              <div className="divide-y">
                {(data?.flags || []).map((f: any) => (
                  <label key={f.id} className="flex items-center justify-between gap-4 py-3 cursor-pointer">
                    <div>
                      <div className="text-sm font-medium">{f.label}</div>
                      <div className="text-xs text-muted-foreground">{f.detail}</div>
                    </div>
                    <input type="checkbox" checked={!!flags[f.id]} onChange={() => toggleFlag(f.id)} className="w-4 h-4 rounded border-input" />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Firecrawl connection modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold flex items-center gap-2">{ICONS.Key} Firecrawl Connection</h3>
              <button onClick={() => setShowKeyModal(false)} className="text-muted-foreground hover:text-foreground">{ICONS.X}</button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Add a Firecrawl API key to unlock full Cloud capabilities (JS-rendered pages, crawl, structured extract, browser interact, document parse, research & developer indexes, monitors).
              Without a key, Search and Scrape still work using built-in keyless discovery and direct HTTP.
            </p>
            <div className="rounded-xl bg-muted/40 p-3 text-xs space-y-1">
              <div><span className="font-medium">Current mode:</span> {status?.mode || 'built-in'}</div>
              <div><span className="font-medium">API URL:</span> <span className="font-mono">{status?.apiUrl}</span></div>
              <div><span className="font-medium">Key:</span> {connected ? `Connected from ${status.keySource} (hidden)` : 'Not set'}</div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Firecrawl API key</label>
              <input
                type="password"
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                placeholder="fc-…"
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm font-mono"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a href="https://www.firecrawl.dev/signin?view=signup&source=agent-suggested" target="_blank" rel="noreferrer" className="text-xs text-primary underline inline-flex items-center gap-1">
                Get a free key {ICONS.External}
              </a>
              <div className="flex gap-2">
                {connected && <button onClick={deleteKey} disabled={keyBusy} className="px-3 py-2 rounded-lg border text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50">Remove Key</button>}
                <button onClick={saveKey} disabled={keyBusy || !apiKey.trim()} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                  {keyBusy ? 'Verifying…' : 'Save & Verify'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultPreview({ data }: { data: any }) {
  const payload = data && typeof data === 'object' && data.data && typeof data.data === 'object' && !Array.isArray(data.data)
    ? { ...data, ...data.data }
    : data;

  if (!payload) return <p className="text-sm text-muted-foreground">No data returned.</p>;

  const results = Array.isArray(payload.results) ? payload.results
    : Array.isArray(payload.web) ? payload.web
    : Array.isArray(payload.data) ? payload.data : null;

  if (results && results.length) {
    return (
      <div className="space-y-3">
        {payload.note && <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2.5 rounded-lg">{payload.note}</p>}
        {results.map((r: any, i: number) => (
          <div key={i} className="rounded-xl border p-3.5 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <a href={r.url || r.link} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary hover:underline">
                {r.title || r.url || `Result ${i + 1}`}
              </a>
              {r.source && <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">{r.source}</span>}
            </div>
            {r.url && <div className="text-[11px] text-muted-foreground font-mono break-all">{r.url}</div>}
            {(r.snippet || r.description || r.markdown) && (
              <p className="text-xs text-muted-foreground whitespace-pre-wrap line-clamp-6">
                {String(r.snippet || r.description || r.markdown).slice(0, 600)}
              </p>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (typeof payload.markdown === 'string' || typeof payload.content === 'string') {
    const markdown = String(payload.markdown || payload.content);
    const links = Array.isArray(payload.links) ? payload.links : [];
    return (
      <div className="space-y-4">
        {payload.note && <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2.5 rounded-lg">{payload.note}</p>}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {payload.title && <span className="font-medium text-foreground">{payload.title}</span>}
          {payload.wordCount !== undefined && <span>· {payload.wordCount} words</span>}
          {links.length > 0 && <span>· {links.length} links</span>}
          {payload.url && <a href={payload.url} target="_blank" rel="noreferrer" className="text-primary underline inline-flex items-center gap-1">{payload.url} {ICONS.External}</a>}
        </div>
        <pre className="text-xs whitespace-pre-wrap bg-muted/30 p-4 rounded-xl leading-relaxed">{markdown}</pre>
        {links.length > 0 && (
          <div className="space-y-1">
            <div className="text-xs font-medium">Discovered links</div>
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-auto">
              {links.slice(0, 40).map((l: any, i: number) => {
                const href = typeof l === 'string' ? l : l.url || l.href || '';
                return href ? <a key={i} href={href} target="_blank" rel="noreferrer" className="text-[11px] px-2 py-1 rounded-md border hover:bg-accent truncate max-w-xs">{href}</a> : null;
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (Array.isArray(payload.links) || Array.isArray(payload.urls)) {
    const links = payload.links || payload.urls;
    return (
      <div className="space-y-2">
        <div className="text-xs text-muted-foreground">{links.length} URL(s) discovered</div>
        <div className="space-y-1 max-h-96 overflow-auto">
          {links.map((l: any, i: number) => {
            const href = typeof l === 'string' ? l : l.url || l.href || '';
            return <a key={i} href={href} target="_blank" rel="noreferrer" className="block text-xs px-3 py-1.5 rounded-lg border hover:bg-accent font-mono truncate">{href}</a>;
          })}
        </div>
      </div>
    );
  }

  return <pre className="text-xs font-mono whitespace-pre-wrap break-words">{JSON.stringify(payload, null, 2)}</pre>;
}
