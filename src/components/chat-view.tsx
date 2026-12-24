'use client';

import { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { useVoice } from './voice-provider';
import { useVoiceDictation } from '@/hooks/use-voice-dictation';

interface Message {
  id: string;
  chatId: string;
  senderId?: string;
  agentId?: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
  content: string;
  contentType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  sender?: { id: string; name: string; avatar?: string };
  agent?: { id: string; name: string; type: string };
}

interface ChatViewProps {
  selectedChatId: string | null;
  onSelectChat: (id: string | null) => void;
}

const Icons = {
  Send: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
    </svg>
  ),
  Paperclip: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  ),
  Mic: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h10M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" />
    </svg>
  ),
  Bot: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  Zap: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  FileText: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Code: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
    </svg>
  ),
  Image: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  Smile: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  X: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  UserPlus: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
    </svg>
  ),
  Info: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  User: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  ),
  Hash: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  Users: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  Loader2: (
    <svg className="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  Plus: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
};

export function ChatView({ selectedChatId, onSelectChat }: ChatViewProps) {
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatName, setNewChatName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [showFutures, setShowFutures] = useState(false);
  const [availableAgents, setAvailableAgents] = useState<any[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [showAddAgent, setShowAddAgent] = useState(false);
  const voice = useVoice();
  const dictation = useVoiceDictation({
    onTranscript: text => setInput(prev => (prev.trim() ? `${prev.trim()} ${text}` : text)),
    language: voice.settings.dictationLanguage,
  });

  const createNewChat = async () => {
    if (!newChatName.trim()) return;
    try {
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newChatName,
          type: 'GROUP',
          agentIds: selectedAgentId ? [selectedAgentId] : availableAgents[0] ? [availableAgents[0].id] : [],
        }),
      });
      if (res.ok) {
        const chat = await res.json();
        const mapped = {
          id: chat.id,
          name: chat.name || newChatName,
          type: chat.type || 'GROUP',
          lastMessage: 'No messages yet',
          updatedAt: 'Just now',
          unread: 0,
          participants: (chat.participants || []).map((p: any) => p.user?.name || p.agent?.name || 'You'),
          agentIds: (chat.participants || []).filter((p: any) => p.agentId).map((p: any) => p.agentId),
        };
        setChats((prev: any) => [mapped, ...prev]);
        setNewChatName('');
        setShowNewChat(false);
        onSelectChat(chat.id);
        return;
      }
    } catch {}
    // fallback local
    const newChat = {
      id: Date.now().toString(),
      name: newChatName,
      type: 'GROUP' as const,
      lastMessage: 'No messages yet',
      updatedAt: 'Just now',
      unread: 0,
      participants: ['You'],
      agentIds: [],
    };
    setChats((prev: any) => [newChat, ...prev]);
    setNewChatName('');
    setShowNewChat(false);
    onSelectChat(newChat.id);
  };
  const [isLoading, setIsLoading] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [chats, setChats] = useState<any[]>([]);;

  useEffect(() => {
    // Load agents and chats from API (best effort)
    (async () => {
      fetch('/api/agents').then(r => r.ok ? r.json() : []).then(d => {
        if (Array.isArray(d)) setAvailableAgents(d.filter((a: any) => a.isActive !== false));
      }).catch(() => {});
      try {
        const res = await fetch('/api/chats');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) {
          const mapped = data.map((c: any) => ({
            id: c.id,
            name: c.name || 'Untitled chat',
            type: c.type || 'GROUP',
            lastMessage: c.messages?.[0]?.content || 'No messages yet',
            updatedAt: c.updatedAt ? new Date(c.updatedAt).toLocaleString() : '',
            unread: 0,
            participants: (c.participants || []).map((p: any) => p.user?.name || p.agent?.name || 'Unknown'),
            agentIds: (c.participants || []).filter((p: any) => p.agentId).map((p: any) => p.agentId),
          }));
          setChats(mapped);
          if (!selectedChatId && mapped.length > 0) onSelectChat(mapped[0].id);
        }
      } catch {
        // keep mock chats
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedChatId) { setMessages([]); return; }
    (async () => {
      try {
        const res = await fetch(`/api/chats/${selectedChatId}/messages`);
        if (!res.ok) { setMessages([]); return; }
        const data = await res.json();
        const msgs = (data.messages || []).map((m: any) => ({
          id: m.id,
          chatId: m.chatId,
          senderId: m.senderId,
          agentId: m.agentId,
          role: m.role,
          content: m.content,
          contentType: m.contentType || 'TEXT',
          metadata: m.metadata || {},
          createdAt: m.createdAt,
          sender: m.sender ? { id: m.sender.id, name: m.sender.name || 'User' } : undefined,
          agent: m.agent ? { id: m.agent.id, name: m.agent.name, type: m.agent.type } : undefined,
        }));
        setMessages(msgs);
      } catch {
        setMessages([]);
      }
    })();
    scrollToBottom();
  }, [selectedChatId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !selectedChatId) return;

    const content = input;
    const newMessage: Message = {
      id: Date.now().toString(),
      chatId: selectedChatId,
      senderId: 'current-user',
      role: 'USER',
      content,
      contentType: 'TEXT',
      metadata: {},
      createdAt: new Date().toISOString(),
      sender: { id: 'current-user', name: 'You' },
    };

    setMessages(prev => [...prev, newMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Persist message (best effort)
      fetch(`/api/chats/${selectedChatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, contentType: 'TEXT' }),
      }).catch(() => {});

      // Find an agent for this chat (from loaded chat metadata) or fall back to jarvis
      const chat = (chats as any[]).find(c => c.id === selectedChatId);
      const agentId = chat?.agentIds?.[0];

      if (agentId) {
        const res = await fetch('/api/agents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-ai-model': localStorage.getItem('teamily_default_model') || '',
          },
          body: JSON.stringify({ agentId, message: content, chatId: selectedChatId, stream: true }),
        });

        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let assistantText = '';
          const assistantId = (Date.now() + 1).toString();
          setMessages(prev => [...prev, {
            id: assistantId, chatId: selectedChatId, agentId, role: 'ASSISTANT', content: '', contentType: 'TEXT', metadata: {}, createdAt: new Date().toISOString(), agent: { id: agentId, name: 'Agent', type: 'ASSISTANT' }
          }]);
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split('\n\n');
            buffer = parts.pop() || '';
            for (const part of parts) {
              const line = part.trim();
              if (!line.startsWith('data:')) continue;
              try {
                const payload = JSON.parse(line.slice(5).trim());
                if (payload.type === 'token') {
                  assistantText += payload.token;
                  setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: assistantText } : m));
                } else if (payload.type === 'done' && payload.content && !assistantText) {
                  assistantText = payload.content;
                  setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: assistantText } : m));
                }
              } catch {}
            }
          }
          if (!assistantText) assistantText = 'No response received.';
          else setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: assistantText } : m));
          voice.autoSpeak(assistantText, 'ASSISTANT', assistantId);
          return;
        }
      }

      // Fallback to Jarvis endpoint
      const res = await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, history: messages }),
      });
      const data = await res.json();
      const agentResponse: Message = {
        id: (Date.now() + 1).toString(),
        chatId: selectedChatId,
        agentId: 'agent1',
        role: 'ASSISTANT',
        content: data.response || 'I received your message. How can I help you further?',
        contentType: 'TEXT',
        metadata: { suggestions: data.suggestions || [] },
        createdAt: new Date().toISOString(),
        agent: { id: 'agent1', name: 'Jarvis', type: 'COORDINATOR' },
      };
      setMessages(prev => [...prev, agentResponse]);
      voice.autoSpeak(agentResponse.content, 'ASSISTANT', agentResponse.id);
    } catch {
      const agentResponse: Message = {
        id: (Date.now() + 1).toString(),
        chatId: selectedChatId,
        agentId: 'agent1',
        role: 'ASSISTANT',
        content: 'I received your message. I am processing your request. How can I assist you further?',
        contentType: 'TEXT',
        metadata: {},
        createdAt: new Date().toISOString(),
        agent: { id: 'agent1', name: 'Assistant', type: 'ASSISTANT' },
      };
      setMessages(prev => [...prev, agentResponse]);
      voice.autoSpeak(agentResponse.content, 'ASSISTANT', agentResponse.id);
    } finally {
      setIsLoading(false);
    }
  };
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  if (!selectedChatId) {
    return (
      <div className="flex-1 flex flex-col bg-gradient-to-b from-background to-muted/20">
        <div className="p-5 md:p-6 border-b border-border/80 bg-card/60 backdrop-blur">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Chats</h2>
              <p className="text-sm text-muted-foreground">Message your team, run AI agents, and keep work moving.</p>
            </div>
            <button onClick={() => setShowNewChat(true)} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors flex items-center gap-2">
              {Icons.Plus}
              New Chat
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-5xl mx-auto grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="space-y-3">
              {chats.map(chat => (
                <button
                  key={chat.id}
                  onClick={() => onSelectChat(chat.id)}
                  className="w-full flex items-center gap-3 p-4 rounded-2xl border bg-card/80 hover:bg-accent/40 hover:border-primary/20 transition-all text-left shadow-sm"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/15 to-violet-500/15 border flex items-center justify-center flex-shrink-0">
                    {chat.type === 'DIRECT' ? Icons.User : chat.type === 'CHANNEL' ? Icons.Hash : Icons.Users}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-medium truncate">{chat.name}</h3>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">{chat.updatedAt}</span>
                    </div>
                    <p className="text-sm text-muted-foreground truncate">{chat.lastMessage}</p>
                  </div>
                  {chat.unread > 0 && (
                    <span className="px-2 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">{chat.unread}</span>
                  )}
                </button>
              ))}
              {chats.length === 0 && (
                <div className="p-10 border rounded-2xl bg-card text-center text-muted-foreground">No chats yet. Create one to get started.</div>
              )}
            </div>

            <div className="space-y-4">
              <div className="p-5 border rounded-2xl bg-card/80">
                <h3 className="font-semibold mb-2">Futures</h3>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <button onClick={() => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' })} className="w-full text-left p-3 rounded-xl bg-muted/50 border hover:bg-accent">• Voice replies: {voice.settings.mode === 'off' ? 'Off (click to enable)' : 'On (click to mute)'} — read AI responses aloud</button>
                  <button onClick={() => window.dispatchEvent(new CustomEvent('teamily:command-palette'))} className="w-full text-left p-3 rounded-xl bg-muted/50 border hover:bg-accent">• ⌘K Command palette — search everything & run tools</button>
                  <div className="p-3 rounded-xl bg-muted/50 border">• Voice dictation in chat & Jarvis (Chrome / Edge)</div>
                  <div className="p-3 rounded-xl bg-muted/50 border">• Up next: chat summaries pinning, thread replies, file uploads</div>
                </div>
              </div>
              <div className="p-5 border rounded-2xl bg-card/80">
                <h3 className="font-semibold mb-2">Quick Tips</h3>
                <p className="text-sm text-muted-foreground">Use the chat input to ask for plans, code help, summaries, or drafts. Agent replies stream in real time when available.</p>
              </div>
            </div>
          </div>
        </div>

        {showNewChat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-card rounded-2xl p-6 w-full max-w-md shadow-xl border">
              <h3 className="text-lg font-semibold mb-1">Create New Chat</h3>
              <p className="text-sm text-muted-foreground mb-4">Start a new conversation for your team or project.</p>
              <input
                type="text"
                value={newChatName}
                onChange={e => setNewChatName(e.target.value)}
                placeholder="Chat name..."
                className="w-full px-4 py-2.5 border border-input rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring mb-3"
                onKeyDown={e => e.key === 'Enter' && createNewChat()}
                autoFocus
              />
              <label className="block text-xs font-medium text-muted-foreground mb-1">AI Agent in this chat</label>
              <select
                value={selectedAgentId}
                onChange={e => setSelectedAgentId(e.target.value)}
                className="w-full px-4 py-2.5 border border-input rounded-xl bg-background text-sm mb-4"
              >
                <option value="">Auto-select first available agent</option>
                {availableAgents.map((a: any) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                ))}
              </select>
              <div className="flex gap-2 justify-end">
                <button onClick={() => { setShowNewChat(false); setNewChatName(''); }} className="px-4 py-2 rounded-xl border hover:bg-accent transition-colors">Cancel</button>
                <button onClick={createNewChat} disabled={!newChatName.trim()} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50">Create</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const chat = chats.find(c => c.id === selectedChatId);
  const visibleMessages = messages.filter(m => !messageSearch.trim() || m.content.toLowerCase().includes(messageSearch.toLowerCase()));

  const exportChat = () => {
    const lines = messages.map(m => `[${new Date(m.createdAt).toLocaleString()}] ${m.role}: ${m.content}`);
    const blob = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(chat?.name || 'chat').replace(/[^a-z0-9-_]+/gi, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const quickPrompts = [
    'Summarize this conversation',
    'Give me the next action items',
    'Write a plan for this task',
    'Draft a response/message for this',
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-gradient-to-b from-background to-muted/20">
      <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b border-border/80 bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={() => onSelectChat(null)} className="p-2 rounded-xl hover:bg-accent transition-colors flex-shrink-0" title="Back to chats">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-violet-500/20 flex items-center justify-center flex-shrink-0 border">
            {chat?.type === 'DIRECT' ? Icons.User : chat?.type === 'CHANNEL' ? Icons.Hash : Icons.Users}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold truncate">{chat?.name}</h3>
            <p className="text-xs text-muted-foreground truncate">
              {(chat?.participants || []).slice(0, 3).join(', ')}{(chat?.participants?.length || 0) > 3 ? ` +${(chat?.participants?.length || 0) - 3} more` : ''} • {messages.length} messages
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input value={messageSearch} onChange={e => setMessageSearch(e.target.value)} placeholder="Search messages" className="hidden md:block w-44 lg:w-64 px-3 py-2 text-sm border rounded-xl bg-background/80" />
          <button
            onClick={() => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' })}
            className={cn('px-3 py-2 rounded-xl border hover:bg-accent text-sm whitespace-nowrap', voice.settings.mode !== 'off' && 'border-primary/40 bg-primary/10 text-primary')}
            title="Automatically read AI responses aloud"
          >
            {voice.settings.mode === 'off' ? '🔇 Voice off' : '🔊 Voice on'}
          </button>
          <button onClick={() => window.dispatchEvent(new CustomEvent('teamily:command-palette'))} className="hidden sm:inline-flex px-3 py-2 rounded-xl border hover:bg-accent text-xs" title="Command palette (⌘K)">⌘K</button>
          <button onClick={() => setShowAddAgent(true)} className="px-3 py-2 rounded-xl border hover:bg-accent text-sm">+ Agent</button>
          <button onClick={() => setShowFutures(v => !v)} className="px-3 py-2 rounded-xl border hover:bg-accent text-sm">Futures</button>
          <button onClick={exportChat} className="px-3 py-2 rounded-xl border hover:bg-accent text-sm">Export</button>
        </div>
      </div>

      {showFutures && (
        <div className="px-4 md:px-5 py-3 border-b bg-muted/30">
          <div className="flex flex-wrap gap-2">
            {[
              {label:'✨ Summarize', action: () => setInput('Summarize this conversation and list key decisions.')},
              {label:'✅ Action items', action: () => setInput('Extract action items with owners and deadlines from this chat.')},
              {label: voice.settings.mode === 'off' ? '🔊 Enable voice replies' : '🔇 Mute voice replies', action: () => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' })},
              {label:'🔈 Read latest reply', action: () => { const last = [...messages].reverse().find(m => m.role === 'ASSISTANT'); if (last) voice.speak(last.content, last.id); }},
              {label:'⌘K Command palette', action: () => window.dispatchEvent(new CustomEvent('teamily:command-palette'))},
              {label:'🎛️ Voice settings', action: () => { window.dispatchEvent(new CustomEvent('teamily:navigate', { detail: { view: 'settings' } })); window.dispatchEvent(new CustomEvent('teamily:settings-tab', { detail: { tab: 'voice' } })); }},
            ].map(f => (
              <button key={f.label} onClick={f.action} className="px-3 py-1.5 text-xs rounded-full border bg-background hover:bg-accent transition-colors">{f.label}</button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4" role="log" aria-live="polite">
        {visibleMessages.length === 0 && !isLoading && (
          <div className="max-w-xl mx-auto text-center py-12">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">💬</div>
            <h4 className="font-semibold mb-1">{messageSearch ? 'No matching messages' : 'Start the conversation'}</h4>
            <p className="text-sm text-muted-foreground">{messageSearch ? 'Try a different search term.' : 'Ask a question, mention an agent, or use a quick prompt below.'}</p>
          </div>
        )}
        {visibleMessages.map(message => (
          <MessageBubble key={message.id} message={message} isOwn={message.senderId === 'current-user'} />
        ))}
        {isLoading && <AgentThinkingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {typingUsers.length > 0 && (
        <div className="px-4 py-2 border-t border-border bg-card">
          <TypingIndicator users={typingUsers} />
        </div>
      )}

      <div className="border-t border-border/80 bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-4 md:p-5">
        <div className="max-w-4xl mx-auto">
          <div className="flex flex-wrap gap-2 mb-3">
            {quickPrompts.map((p) => (
              <button key={p} type="button" onClick={() => setInput(p)} className="px-3 py-1.5 text-xs rounded-full border bg-background hover:bg-accent transition-colors">
                {p}
              </button>
            ))}
          </div>
        <form onSubmit={handleSend} className="flex flex-col gap-2">
          {showAttachments && (
            <div className="flex items-center gap-2 p-2 bg-muted rounded-xl border">
              <span className="text-xs text-muted-foreground">Attachments:</span>
              <div className="flex gap-1 flex-wrap">
                <button type="button" onClick={() => setInput(prev => prev + ' [File]')} className="p-1.5 rounded hover:bg-background" title="File">{Icons.FileText}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' ```code```')} className="p-1.5 rounded hover:bg-background" title="Code">{Icons.Code}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' [Image]')} className="p-1.5 rounded hover:bg-background" title="Image">{Icons.Image}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' 😊')} className="p-1.5 rounded hover:bg-background" title="Emoji">{Icons.Smile}</button>
                <button type="button" onClick={() => setShowAttachments(false)} className="p-1.5 rounded hover:bg-background ml-auto" title="Close">{Icons.X}</button>
              </div>
            </div>
          )}

          <div className="flex items-end gap-2 rounded-2xl border bg-background p-2 shadow-sm">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message @agent or type / for commands..."
              className="flex-1 min-h-[44px] max-h-48 px-3 py-2.5 rounded-xl resize-none focus:outline-none bg-transparent"
              rows={1}
              style={{ lineHeight: '1.5' }}
            />
            <div className="flex items-center gap-1 p-1">
              <button type="button" onClick={() => setShowAttachments(!showAttachments)} className="p-2 rounded-xl hover:bg-accent transition-colors" title="Attach">
                {Icons.Paperclip}
              </button>
              <button
                type="button"
                onClick={dictation.toggle}
                className={cn('p-2 rounded-xl transition-colors', dictation.isListening ? 'bg-destructive text-destructive-foreground animate-pulse' : 'hover:bg-accent')}
                title={dictation.supported ? 'Dictate message with your voice' : 'Voice dictation requires Chrome or Edge'}
              >
                {Icons.Mic}
              </button>
              <button type="submit" disabled={!input.trim() || isLoading} className="p-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                {Icons.Send}
              </button>
            </div>
          </div>
          {(dictation.isListening || dictation.interim || dictation.error) && (
            <div className="text-xs px-2 text-primary">
              {dictation.isListening ? `🎙️ Listening… ${dictation.interim}` : dictation.error}
            </div>
          )}
          <p className="text-xs text-muted-foreground text-center">
            Press Enter to send, Shift+Enter for new line. Click the mic to dictate. AI replies can be read aloud.
          </p>
        </form>
        </div>
      </div>

      {showAddAgent && selectedChatId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card rounded-2xl p-6 w-full max-w-md border shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">Add AI Agent</h3>
                <p className="text-sm text-muted-foreground">Agents in this chat can respond to your messages.</p>
              </div>
              <button onClick={() => setShowAddAgent(false)} className="p-2 hover:bg-accent rounded-xl">✕</button>
            </div>
            {availableAgents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No agents available yet. Create one in the Agents page.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-auto">
                {availableAgents.map((a: any) => (
                  <button
                    key={a.id}
                    onClick={async () => {
                      const res = await fetch(`/api/chats/${selectedChatId}/participants`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ agentIds: [a.id] }),
                      });
                      if (res.ok) {
                        const added = await res.json();
                        setChats((prev: any[]) => prev.map(c => c.id === selectedChatId ? {
                          ...c,
                          agentIds: Array.from(new Set([...(c.agentIds || []), a.id])),
                          participants: [...(c.participants || []), ...(added || []).map((p: any) => p.agent?.name).filter(Boolean)],
                        } : c));
                        setShowAddAgent(false);
                      }
                    }}
                    className="w-full text-left p-3 border rounded-xl hover:bg-accent flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium">{a.name}</div>
                      <div className="text-xs text-muted-foreground">{a.description || a.type}</div>
                    </div>
                    <span className="text-xs px-2 py-1 rounded-full bg-muted">{a.type}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button onClick={() => setShowAddAgent(false)} className="px-4 py-2 border rounded-xl hover:bg-accent">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  const isAgent = !!message.agent;
  const senderName = isAgent ? message.agent?.name : message.sender?.name;
  const senderAvatar = isAgent ? message.agent?.type : message.sender?.avatar;
  const voice = useVoice();
  const canSpeak = !!message.content?.trim() && (message.role !== 'USER' || voice.settings.mode === 'all');
  const isSpeakingThis = voice.speaking && voice.speakingId === message.id;

  return (
    <div className={cn('flex gap-3', isOwn && 'flex-row-reverse')}>
      <div className={cn('flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium', isOwn ? 'bg-primary text-primary-foreground' : isAgent ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' : 'bg-muted')}>
        {isAgent ? (
          Icons.Bot
        ) : senderAvatar ? (
          senderAvatar
        ) : (
          senderName?.charAt(0).toUpperCase()
        )}
      </div>
      <div className={cn('flex-1 min-w-0 max-w-[78%]', isOwn && 'text-right')}>
        <div className={cn('flex items-center gap-2 mb-1', isOwn && 'justify-end')}>
          {!isOwn && <span className="text-sm font-medium">{senderName}</span>}
          <span className="text-xs text-muted-foreground">
            {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {isAgent && (
            <span className="px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 rounded-full border border-purple-200/60">
              {message.agent?.type}
            </span>
          )}
        </div>
        <div className={cn('inline-block px-4 py-3 rounded-2xl border shadow-sm text-left', isOwn ? 'bg-primary text-primary-foreground border-primary/20 rounded-br-md' : isAgent ? 'bg-card border-purple-200/60 dark:border-purple-800/40 rounded-bl-md' : 'bg-card rounded-bl-md')}>
          <p className="whitespace-pre-wrap text-sm leading-6">{message.content}</p>
          {canSpeak && (
            <button
              type="button"
              onClick={() => voice.toggleSpeak(message.content, message.id)}
              className={cn(
                'mt-2 inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border transition-colors',
                isSpeakingThis ? 'bg-primary/15 text-primary border-primary/30' : 'border-border text-muted-foreground hover:text-foreground hover:bg-accent'
              )}
              title={isSpeakingThis ? 'Stop speaking' : 'Read this message aloud'}
            >
              {isSpeakingThis ? '⏹ Stop' : '🔊 Listen'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AgentThinkingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">
        {Icons.Bot}
      </div>
      <div className="agent-thinking">
        <div className="agent-thinking-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
        <span>Agent is thinking...</span>
      </div>
    </div>
  );
}

function TypingIndicator({ users }: { users: string[] }) {
  return (
    <div className="typing-indicator">
      <span>{users.join(', ')}</span>
      <span>{users.length === 1 ? 'is' : 'are'} typing</span>
      <div className="agent-thinking-dots">
        <span></span>
        <span></span>
        <span></span>
      </div>
    </div>
  );
}