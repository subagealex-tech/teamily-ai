'use client';

import { useState, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { useVoice } from './voice-provider';
import { useVoiceDictation } from '@/hooks/use-voice-dictation';

interface Action {
  type: string;
  label: string;
  id?: string;
  navigateTo?: string;
  targetId?: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  actions?: Action[];
  suggestions?: string[];
  steps?: string[];
  usedTools?: string[];
}

const COMMAND_GROUPS = [
  {
    title: 'Agents',
    icon: '🤖',
    commands: ['Status', 'List agents', 'Create agent Helper type coder', 'Show agent Coder', 'Activate agent Coder', 'Attach skill code-reviewer to agent Coder', 'Delete agent Helper'],
  },
  {
    title: 'Skills',
    icon: '🧩',
    commands: ['List skills', 'Get skill code-reviewer', 'Create skill my-checklist', 'Edit skill my-checklist', 'Delete skill my-checklist'],
  },
  {
    title: 'Chats & Artifacts',
    icon: '💬',
    commands: ['List chats', 'Create chat Sprint Planning', 'Open chats', 'List artifacts', 'Create artifact Launch Plan', 'Open artifacts'],
  },
  {
    title: 'Memory & Navigation',
    icon: '🧠',
    commands: ['Remember I prefer concise answers', 'Search memory design', 'List memories', 'Open agents', 'Open skills', 'Open docs', 'Open settings'],
  },
];

const QUICK_ACTIONS = [
  { label: '📊 Status', command: 'Status' },
  { label: '🤖 Agents', command: 'List agents' },
  { label: '🧩 Skills', command: 'List skills' },
  { label: '❓ Help', command: 'Help' },
];

function renderText(text: string) {
  return text.split('\n').map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <div key={i} className="min-h-[1em]">
        {parts.map((p, j) => {
          if (p.startsWith('**') && p.endsWith('**')) return <strong key={j}>{p.slice(2, -2)}</strong>;
          if (p.startsWith('`') && p.endsWith('`')) return <code key={j} className="font-mono text-[11px] px-1 rounded bg-background/70">{p.slice(1, -1)}</code>;
          return <span key={j}>{p}</span>;
        })}
      </div>
    );
  });
}

export function JarvisAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCommands, setShowCommands] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', role: 'assistant', content: 'Hello! I am **Jarvis**, your full-control assistant with access to **every AI agent and every skill**. Ask me to apply a skill directly, delegate to an agent, or manage anything in your workspace. Type **help** or click **⌘** to explore.', timestamp: new Date() },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [availableSkills, setAvailableSkills] = useState<string[]>([]);
  const [availableAgents, setAvailableAgents] = useState<{ name: string; skills: string[] }[]>([]);
  const [skillFilter, setSkillFilter] = useState('');
  const voice = useVoice();
  const dictation = useVoiceDictation({
    onTranscript: text => setInput(prev => (prev.trim() ? `${prev.trim()} ${text}` : text)),
    language: voice.settings.dictationLanguage,
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('teamily_jarvis_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) })));
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('teamily_jarvis_history', JSON.stringify(messages.slice(-40)));
    } catch {}
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    Promise.all([
      fetch('/api/skills?action=list').then(r => r.ok ? r.json() : { skills: [] }),
      fetch('/api/agents').then(r => r.ok ? r.json() : []),
    ]).then(([s, a]) => {
      if (Array.isArray(s.skills)) setAvailableSkills(s.skills.map((x: any) => x.name));
      if (Array.isArray(a)) setAvailableAgents(a.map((x: any) => ({ name: x.name, skills: x.skills || [] })));
    }).catch(() => {});
  }, [isOpen, showCommands]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMessage: Message = { id: Date.now().toString(), role: 'user', content: trimmed, timestamp: new Date() };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setShowCommands(false);
    setIsLoading(true);

    try {
      const res = await fetch('/api/jarvis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-ai-model': localStorage.getItem('teamily_default_model') || '',
        },
        body: JSON.stringify({ message: trimmed, history: messages.slice(-10) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), role: 'assistant', content: `Error: ${data.error || 'Request failed'}`, timestamp: new Date() }]);
        return;
      }
      const replyId = (Date.now() + 1).toString();
      const reply = data.response || 'Done.';
      setMessages(prev => [...prev, {
        id: replyId,
        role: 'assistant',
        content: reply,
        timestamp: new Date(),
        actions: data.actions || [],
        suggestions: data.suggestions || [],
        steps: data.steps || [],
        usedTools: data.usedTools || [],
      }]);
      voice.autoSpeak(reply, 'assistant', replyId);
      if ((data.actions || []).some((a: Action) => a.type?.includes('created') || a.type === 'agent_run')) {
        window.dispatchEvent(new Event('teamily:refresh'));
      }
    } catch {
      const errId = (Date.now() + 1).toString();
      const errText = 'I encountered an issue. Please try again.';
      setMessages(prev => [...prev, { id: errId, role: 'assistant', content: errText, timestamp: new Date() }]);
      voice.autoSpeak(errText, 'assistant', errId);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAction = (action: Action) => {
    if (action.navigateTo) {
      window.dispatchEvent(new CustomEvent('teamily:navigate', {
        detail: { view: action.navigateTo, targetId: action.targetId },
      }));
    }
    window.dispatchEvent(new Event('teamily:refresh'));
    setIsOpen(false);
  };

  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; }, [send]);
  useEffect(() => {
    const onAsk = (e: Event) => {
      const message = (e as CustomEvent).detail?.message;
      if (typeof message === 'string' && message.trim()) {
        setIsOpen(true);
        sendRef.current(message);
      }
    };
    window.addEventListener('teamily:jarvis-ask', onAsk);
    return () => window.removeEventListener('teamily:jarvis-ask', onAsk);
  }, []);

  const slashSuggestions = input.startsWith('/')
    ? COMMAND_GROUPS.flatMap(g => g.commands).filter(c => c.toLowerCase().includes(input.slice(1).toLowerCase())).slice(0, 5)
    : [];

  const allSuggestions = messages[messages.length - 1]?.suggestions || [];

  return (
    <>
      {/* Floating launcher */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all duration-300 border border-white/20',
          isOpen ? 'bg-destructive text-destructive-foreground rotate-45' : 'bg-gradient-to-br from-primary to-violet-600 text-primary-foreground hover:scale-110'
        )}
        aria-label={isOpen ? 'Close Jarvis' : 'Open Jarvis'}
      >
        {isOpen ? (
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        )}
      </button>

      {isOpen && (
        <div className={cn(
          'fixed bottom-24 right-6 z-50 bg-card/95 backdrop-blur-xl border rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300',
          isExpanded ? 'w-[460px] h-[640px]' : 'w-96 h-[500px]'
        )}>
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b bg-gradient-to-r from-primary/10 via-violet-500/10 to-fuchsia-500/10">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-violet-600 flex items-center justify-center shadow-sm">
              <svg className="w-5 h-5 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-semibold text-sm">Jarvis AI</h3>
                <span className="px-1.5 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-medium">Full Control · All Skills</span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">Agents · Skills · Chats · Memory</p>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={() => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' })}
                className={cn('p-1.5 rounded-lg text-xs', voice.settings.mode !== 'off' ? 'bg-primary/15 text-primary' : 'hover:bg-accent')}
                title={voice.settings.mode === 'off' ? 'Turn on voice replies' : 'Turn off voice replies'}
              >
                {voice.settings.mode === 'off' ? '🔇' : '🔊'}
              </button>
              <button onClick={() => setShowCommands(v => !v)} className={cn('p-1.5 rounded-lg text-xs', showCommands ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')} title="Command palette">⌘</button>
              <button onClick={() => setIsExpanded(v => !v)} className="p-1.5 rounded-lg hover:bg-accent text-xs" title="Resize">{isExpanded ? '🗡️' : '⤢'}</button>
              <button onClick={() => setMessages([{ id: Date.now().toString(), role: 'assistant', content: 'Conversation cleared. What would you like to do?', timestamp: new Date() }])} className="p-1.5 rounded-lg hover:bg-accent text-xs" title="Clear chat">🧹</button>
            </div>
          </div>

          {/* Command palette */}
          {showCommands && (
            <div className="border-b bg-muted/40 p-3 max-h-56 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">⚡ Quick Commands — click to run</span>
                <button onClick={() => setShowCommands(false)} className="text-xs text-muted-foreground">Close</button>
              </div>
              {COMMAND_GROUPS.map(group => (
                <div key={group.title}>
                  <div className="text-[11px] font-medium text-muted-foreground mb-1">{group.icon} {group.title}</div>
                  <div className="flex flex-wrap gap-1">
                    {group.commands.map(cmd => (
                      <button key={cmd} onClick={() => send(cmd)} className="px-2 py-1 text-[11px] rounded-lg border bg-background hover:bg-accent text-left" title={`Run: ${cmd}`}>{cmd}</button>
                    ))}
                  </div>
                </div>
              ))}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-muted-foreground">🧩 Apply any of {availableSkills.length} skills</span>
                  <input value={skillFilter} onChange={e => setSkillFilter(e.target.value)} placeholder="Filter skills..." className="text-[10px] px-2 py-0.5 border rounded-md bg-background w-28" />
                </div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                  {availableSkills.filter(s => s.includes(skillFilter.toLowerCase())).map(sk => (
                    <button key={sk} onClick={() => { setInput(`Use the ${sk} skill to `); setShowCommands(false); inputRef.current?.focus(); }}
                      className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20" title={`Apply skill: ${sk}`}>
                      {sk}
                    </button>
                  ))}
                </div>
              </div>
              {availableAgents.length > 0 && (
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground mb-1">🤖 Delegate to an agent</div>
                  <div className="flex flex-wrap gap-1">
                    {availableAgents.map(ag => (
                      <button key={ag.name} onClick={() => { setInput(`Run ${ag.name} and `); setShowCommands(false); inputRef.current?.focus(); }}
                        className="px-2 py-0.5 text-[10px] rounded-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20" title={`Skills: ${ag.skills.join(', ') || 'none'}`}>
                        ▶ {ag.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map(msg => (
              <div key={msg.id} className={cn('flex flex-col', msg.role === 'user' ? 'items-end' : 'items-start')}>
                <div className={cn(
                  'max-w-[92%] px-3 py-2 rounded-2xl text-sm leading-relaxed',
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-md'
                    : 'bg-muted/80 border rounded-bl-md'
                )}>
                  {renderText(msg.content)}
                  {msg.role === 'assistant' && msg.content.trim() && (
                    <button
                      type="button"
                      onClick={() => voice.toggleSpeak(msg.content, msg.id)}
                      className={cn(
                        'mt-1.5 text-[10px] px-2 py-0.5 rounded-full border transition-colors',
                        voice.speaking && voice.speakingId === msg.id
                          ? 'bg-primary/15 text-primary border-primary/30'
                          : 'border-border text-muted-foreground hover:text-foreground hover:bg-background'
                      )}
                      title={voice.speaking && voice.speakingId === msg.id ? 'Stop speaking' : 'Read aloud'}
                    >
                      {voice.speaking && voice.speakingId === msg.id ? '⏹ Stop' : '🔊 Listen'}
                    </button>
                  )}
                </div>
                {msg.steps && msg.steps.length > 0 && (
                  <details className="mt-1.5 max-w-[92%]">
                    <summary className="text-[11px] text-muted-foreground cursor-pointer hover:text-foreground select-none">
                      ⚙ {msg.usedTools?.length || msg.steps.length} tool action{(msg.usedTools?.length || msg.steps.length) === 1 ? '' : 's'} executed
                    </summary>
                    <div className="mt-1 space-y-0.5 pl-2 border-l">
                      {msg.steps.map((step, i) => <div key={i} className="text-[10px] text-muted-foreground truncate" title={step}>{step}</div>)}
                    </div>
                  </details>
                )}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {msg.actions.map((a, i) => (
                      <button key={i} onClick={() => handleAction(a)} className="px-2.5 py-1 text-xs rounded-full bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-colors">
                        ↗ {a.label}
                      </button>
                    ))}
                  </div>
                )}
                {msg.suggestions && msg.suggestions.length > 0 && msg.role === 'assistant' && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {msg.suggestions.slice(0, 3).map((s, i) => (
                      <button key={i} onClick={() => send(s)} className="px-2 py-0.5 text-[11px] rounded-full border hover:bg-accent text-muted-foreground">{s}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-muted px-3 py-2 rounded-2xl rounded-bl-md flex gap-1">
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Slash autocomplete */}
          {slashSuggestions.length > 0 && (
            <div className="border-t bg-background p-2 space-y-1">
              {slashSuggestions.map(cmd => (
                <button key={cmd} onClick={() => setInput(cmd)} className="w-full text-left px-2 py-1 text-xs rounded-lg hover:bg-accent">/{cmd.toLowerCase()}</button>
              ))}
            </div>
          )}

          {/* Quick actions */}
          <div className="px-3 py-2 border-t flex gap-1.5 overflow-x-auto bg-muted/20">
            {QUICK_ACTIONS.map(a => (
              <button key={a.label} onClick={() => send(a.command)} className="px-2.5 py-1 text-[11px] rounded-full border bg-background hover:bg-accent whitespace-nowrap transition-colors">{a.label}</button>
            ))}
            {allSuggestions.slice(0, 2).map((s, i) => (
              <button key={`s${i}`} onClick={() => send(s)} className="px-2.5 py-1 text-[11px] rounded-full bg-primary/10 text-primary hover:bg-primary/20 whitespace-nowrap">{s}</button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="p-3 border-t bg-background/60 space-y-1.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={dictation.toggle}
                className={cn('p-2 rounded-lg transition-colors', dictation.isListening ? 'bg-destructive text-destructive-foreground animate-pulse' : 'hover:bg-accent')}
                title={dictation.supported ? 'Voice input' : 'Voice input requires Chrome or Edge'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h10M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" />
                </svg>
              </button>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Ask or command Jarvis (/ for commands)..."
                className="flex-1 px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
              />
              <button type="submit" disabled={!input.trim() || isLoading} className="p-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </div>
            {(dictation.isListening || dictation.interim || dictation.error) && (
              <div className="text-[11px] px-2 text-primary">
                {dictation.isListening ? `🎙️ Listening… ${dictation.interim}` : dictation.error}
              </div>
            )}
          </form>
        </div>
      )}
    </>
  );
}
