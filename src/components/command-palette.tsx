'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useVoice } from './voice-provider';

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

const VIEWS = [
  { id: 'dashboard', label: 'Dashboard', hint: 'Overview' },
  { id: 'tools', label: 'AI Tools', hint: 'Firecrawl workbench' },
  { id: 'chats', label: 'Chats', hint: 'Conversations' },
  { id: 'agents', label: 'Agents', hint: 'Multi-agent team' },
  { id: 'skills', label: 'Skills', hint: 'Skill library' },
  { id: 'brain', label: 'Second Brain', hint: 'Memory' },
  { id: 'artifacts', label: 'Artifact Studio', hint: 'Documents & code' },
  { id: 'teams', label: 'Teams', hint: 'Collaboration' },
  { id: 'settings', label: 'Settings', hint: 'Voice, providers, profile' },
  { id: 'docs', label: 'Documentation', hint: 'Guides' },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [chats, setChats] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [tools, setTools] = useState<any[]>([]);
  const { settings, updateSettings, speaking, stop } = useVoice();

  const navigate = useCallback((view: string, targetId?: string) => {
    window.dispatchEvent(new CustomEvent('teamily:navigate', { detail: { view, targetId } }));
    setOpen(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(v => !v);
        setQuery('');
        setActive(0);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onTrigger = () => { setOpen(true); setQuery(''); setActive(0); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('teamily:command-palette', onTrigger);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('teamily:command-palette', onTrigger);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    Promise.allSettled([
      fetch('/api/chats').then(r => r.ok ? r.json() : null),
      fetch('/api/agents').then(r => r.ok ? r.json() : null),
      fetch('/api/skills?action=list').then(r => r.ok ? r.json() : null),
      fetch('/api/ai-tools').then(r => r.ok ? r.json() : null),
    ]).then(([c, a, s, t]) => {
      if (c.status === 'fulfilled') setChats(c.value?.chats || []);
      if (a.status === 'fulfilled') setAgents(a.value?.agents || []);
      if (s.status === 'fulfilled') setSkills((s.value?.skills || []).slice(0, 40));
      if (t.status === 'fulfilled') setTools(t.value?.catalog || []);
    });
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: 'jarvis',
        group: 'Ask Jarvis',
        label: query.trim() ? `Ask Jarvis: "${query.trim()}"` : 'Ask Jarvis anything…',
        hint: 'AI assistant',
        keywords: 'jarvis ai command ask',
        run: () => {
          const message = query.trim() || 'What can you do?';
          window.dispatchEvent(new CustomEvent('teamily:jarvis-ask', { detail: { message } }));
          setOpen(false);
        },
      },
      {
        id: 'voice-toggle',
        group: 'Voice',
        label: settings.mode === 'off' ? 'Turn on voice replies' : 'Turn off voice replies',
        hint: `Currently ${settings.mode}`,
        keywords: 'voice speak tts audio read aloud',
        run: () => {
          updateSettings({ mode: settings.mode === 'off' ? 'assistant' : 'off' });
          setOpen(false);
        },
      },
      ...(speaking ? [{
        id: 'voice-stop', group: 'Voice', label: 'Stop speaking', hint: 'Pause audio', keywords: 'stop mute',
        run: () => { stop(); setOpen(false); },
      }] : []),
      ...VIEWS.map(v => ({
        id: `view-${v.id}`,
        group: 'Navigate',
        label: v.label,
        hint: v.hint,
        keywords: v.id,
        run: () => navigate(v.id),
      })),
      ...chats.map(ch => ({
        id: `chat-${ch.id}`,
        group: 'Chats',
        label: ch.name || 'Untitled chat',
        hint: ch.type || 'DIRECT',
        keywords: ch.name,
        run: () => navigate('chats', ch.id),
      })),
      ...agents.map(a => ({
        id: `agent-${a.id}`,
        group: 'Agents',
        label: a.name,
        hint: a.type || 'CUSTOM',
        keywords: `${a.name} ${a.type || ''} ${a.description || ''}`,
        run: () => navigate('agents', a.id),
      })),
      ...tools.map(t => ({
        id: `tool-${t.id}`,
        group: 'AI Tools',
        label: t.label,
        hint: t.endpoint || 'Firecrawl',
        keywords: `${t.label} ${t.description || ''} ${t.id}`,
        run: () => {
          navigate('tools');
          window.dispatchEvent(new CustomEvent('teamily:run-tool', {
            detail: { tool: t.id, input: query.trim() && t.id === 'search' ? { query: query.trim(), limit: 5 } : undefined },
          }));
        },
      })),
      ...skills.map(s => ({
        id: `skill-${s.name}`,
        group: 'Skills',
        label: s.name.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
        hint: s.category || 'skill',
        keywords: `${s.name} ${s.description || ''}`,
        run: () => navigate('skills'),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list.filter(i => `${i.label} ${i.group} ${i.hint || ''} ${i.keywords || ''}`.toLowerCase().includes(q)).slice(0, 20);
  }, [query, chats, agents, skills, tools, settings.mode, updateSettings, speaking, stop, navigate]);

  useEffect(() => { setActive(0); }, [query]);

  if (!open) return null;

  const groups = Array.from(new Set(items.map(i => i.group)));

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) setOpen(false); }}
    >
      <div className="w-full max-w-xl rounded-2xl border bg-card shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b">
          <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
          </svg>
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, items.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
              else if (e.key === 'Enter' && items[active]) { e.preventDefault(); items[active].run(); }
              else if (e.key === 'Escape') setOpen(false);
            }}
            placeholder="Search views, chats, agents, tools, skills, or ask Jarvis…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded border bg-muted text-muted-foreground">ESC</kbd>
        </div>
        <div className="max-h-[60vh] overflow-auto py-2">
          {!items.length && (
            <div className="py-10 text-center text-sm text-muted-foreground">No matches. Press Enter to ask Jarvis.</div>
          )}
          {groups.map(group => (
            <div key={group} className="mb-1">
              <div className="px-4 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</div>
              {items.map((item, idx) => item.group !== group ? null : (
                <button
                  key={item.id}
                  onMouseEnter={() => setActive(idx)}
                  onClick={item.run}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-sm transition-colors ${active === idx ? 'bg-accent' : 'hover:bg-accent/60'}`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.hint && <span className="text-[11px] text-muted-foreground shrink-0">{item.hint}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="px-4 py-2 border-t text-[11px] text-muted-foreground flex items-center justify-between">
          <span>↑↓ navigate · ↵ select · ⌘K toggle</span>
          <button onClick={() => { navigate('settings'); window.dispatchEvent(new CustomEvent('teamily:settings-tab', { detail: { tab: 'voice' } })); }} className="text-primary">Voice settings</button>
        </div>
      </div>
    </div>
  );
}
