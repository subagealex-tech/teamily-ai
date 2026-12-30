'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { formatRelativeTime, formatTime, generateId } from '@/lib/utils';
import { useVoice } from './voice-provider';
import { useVoiceDictation } from '@/hooks/use-voice-dictation';

export type MessageRole = 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';

export interface Message {
  id: string;
  chatId: string;
  senderId?: string;
  agentId?: string;
  role: MessageRole;
  content: string;
  contentType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
  replyToId?: string;
  sender?: { id: string; name: string; avatar?: string };
  agent?: { id: string; name: string; type: string };
  edited?: boolean;
  deleted?: boolean;
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  status?: 'sending' | 'sent' | 'read' | 'error';
}

export interface Chat {
  id: string;
  name: string;
  type: 'DIRECT' | 'GROUP' | 'CHANNEL';
  description?: string;
  lastMessage?: string;
  updatedAt: string;
  unread: number;
  participants: string[];
  agentIds: string[];
  pinned?: boolean;
  archived?: boolean;
}

interface ChatViewProps {
  selectedChatId: string | null;
  onSelectChat: (id: string | null) => void;
}

const STORAGE_KEY_CHATS = 'teamily_chats_v2';
const STORAGE_KEY_PREFIX_MSG = 'teamily_messages_v2_';
const STORAGE_KEY_PINS = 'teamily_pins_v2';
const STORAGE_KEY_READ = 'teamily_read_v2';

const EMOJIS = ['👍', '❤️', '😂', '🔥', '🎉', '👏', '😢', '😮', '🤔', '🙏', '✅', '❌'];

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
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h10M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 012-2V7z" />
    </svg>
  ),
  Bot: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 002-2v10a2 2 0 002 2z" />
    </svg>
  ),
  User: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  ),
  Users: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  Hash: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  Plus: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  X: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  Smile: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Edit: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
    </svg>
  ),
  Trash: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  ),
  Reply: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
    </svg>
  ),
  Pin: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 18a3 3 0 003-3h-3a3 3 0 00-3 3h-3m15 3a2 2 0 11-4 0v-3m4 3h-3m-3 0V9a3 3 0 10-6 0v3m-12 0a2 2 0 114 0v-3m4 3h-3" />
    </svg>
  ),
  Loader2: (
    <svg className="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  Image: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 002-2v12a2 2 0 002 2z" />
    </svg>
  ),
  Code: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
    </svg>
  ),
  Check: (
    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  Clock: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
};

function parseMarkdown(content: string): React.ReactNode {
  const lines = content.split('\n');
  const result: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let currentPara: string[] = [];

  const flushPara = () => {
    if (currentPara.length > 0) {
      result.push(
        <p key={result.length} className="whitespace-pre-wrap break-words" dangerouslySetInnerHTML={{ __html: renderInline(currentPara.join(' ')) }} />
      );
      currentPara = [];
    }
  };

  const flushCode = () => {
    if (codeLines.length > 0) {
      result.push(
        <pre key={result.length} className="bg-slate-900 text-slate-100 p-3 rounded-lg text-xs font-mono overflow-x-auto my-2 border border-slate-700">
          <code className="block">{codeLines.join('\n')}</code>
        </pre>
      );
      codeLines = [];
      codeLang = '';
    }
  };

  for (const line of lines) {
    if (line.startsWith('```')) {
      if (inCodeBlock) {
        flushCode();
        inCodeBlock = false;
      } else {
        flushPara();
        inCodeBlock = true;
        codeLang = line.slice(3).trim();
      }
      continue;
    }
    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }
    if (line.trim() === '') {
      flushPara();
      continue;
    }
    if (line.startsWith('# ')) {
      flushPara();
      result.push(<h1 key={result.length} className="text-xl font-bold text-foreground mb-2" dangerouslySetInnerHTML={{ __html: renderInline(line.slice(2)) }} />);
    } else if (line.startsWith('## ')) {
      flushPara();
      result.push(<h2 key={result.length} className="text-lg font-semibold text-foreground mb-2" dangerouslySetInnerHTML={{ __html: renderInline(line.slice(3)) }} />);
    } else if (line.startsWith('### ')) {
      flushPara();
      result.push(<h3 key={result.length} className="text-base font-medium text-foreground mb-2" dangerouslySetInnerHTML={{ __html: renderInline(line.slice(4)) }} />);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      flushPara();
      result.push(<li key={result.length} className="list-disc list-inside text-sm whitespace-pre-wrap break-words" dangerouslySetInnerHTML={{ __html: renderInline(line.slice(2)) }} />);
    } else {
      currentPara.push(line);
    }
  }
  flushPara();
  flushCode();

  return result.length > 0 ? result : <p className="whitespace-pre-wrap break-words" dangerouslySetInnerHTML={{ __html: renderInline(content) }} />;
}

function renderInline(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '<code class="bg-slate-700 px-1 py-0.5 rounded text-xs">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-4">$1</a>');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
}

function loadChats(): Chat[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CHATS);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveChats(chats: Chat[]) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(STORAGE_KEY_CHATS, JSON.stringify(chats)); } catch {}
}

function loadMessages(chatId: string): Message[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFIX_MSG + chatId);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveMessages(chatId: string, messages: Message[]) {
  if (typeof window === 'undefined') return;
  try {
    const seen = new Set<string>();
    const deduped = messages.filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    localStorage.setItem(STORAGE_KEY_PREFIX_MSG + chatId, JSON.stringify(deduped));
  } catch {}
}

function mapServerMessage(m: any): Message {
  return {
    id: m.id,
    chatId: m.chatId,
    senderId: m.senderId || undefined,
    agentId: m.agentId || undefined,
    role: m.role,
    content: m.content || '',
    contentType: m.contentType || 'TEXT',
    metadata: m.metadata || {},
    createdAt: m.createdAt || new Date().toISOString(),
    updatedAt: m.updatedAt,
    replyToId: m.replyToId || undefined,
    sender: m.sender ? { id: m.sender.id, name: m.sender.name || 'User', avatar: m.sender.avatar } : undefined,
    agent: m.agent ? { id: m.agent.id, name: m.agent.name, type: m.agent.type } : undefined,
    reactions: (m.metadata as any)?.reactions || {},
  };
}

function mapServerChat(c: any): Chat {
  return {
    id: c.id,
    name: c.name || 'Untitled chat',
    type: c.type || 'GROUP',
    description: c.description || undefined,
    lastMessage: c.messages?.[0]?.content || 'No messages yet',
    updatedAt: c.updatedAt || new Date().toISOString(),
    unread: 0,
    participants: (c.participants || []).map((p: any) => p.user?.name || p.agent?.name || 'Member'),
    agentIds: (c.participants || []).filter((p: any) => p.agentId).map((p: any) => p.agentId),
  };
}

function loadPins(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PINS);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function savePins(pins: string[]) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(STORAGE_KEY_PINS, JSON.stringify(pins)); } catch {}
}

function loadRead(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_READ);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveRead(read: Record<string, string[]>) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(STORAGE_KEY_READ, JSON.stringify(read)); } catch {}
}

export function ChatView({ selectedChatId, onSelectChat }: ChatViewProps) {
  const voice = useVoice();
  const dictation = useVoiceDictation({
    onTranscript: text => setInput(prev => (prev.trim() ? `${prev.trim()} ${text}` : text)),
    language: voice.settings.dictationLanguage,
  });

  const [chats, setChats] = useState<Chat[]>(loadChats());
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [availableAgents, setAvailableAgents] = useState<any[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatName, setNewChatName] = useState('');
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [showFutures, setShowFutures] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string>('You');
  const [streamingId, setStreamingId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isSendingRef = useRef(false);
  const activeChatIdRef = useRef<string | null>(selectedChatId);
  const messagesRef = useRef<Message[]>([]);
  messagesRef.current = messages;
  activeChatIdRef.current = selectedChatId;

  const readMap = loadRead();
  const pinnedIds = loadPins();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/chats');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!Array.isArray(data) || cancelled) return;
        const serverChats: Chat[] = data.map(mapServerChat);
        setChats(prev => {
          const serverIds = new Set(serverChats.map(c => c.id));
          const localOnly = prev.filter(c => !serverIds.has(c.id));
          const merged = [...serverChats, ...localOnly];
          saveChats(merged);
          return merged;
        });
      } catch {}
    })();
    (async () => {
      try {
        const res = await fetch('/api/user');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data?.user?.id && !cancelled) {
          setCurrentUserId(data.user.id);
          setCurrentUserName(data.user.name || 'You');
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/agents');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setAvailableAgents(data.filter((a: any) => a.isActive !== false));
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    activeChatIdRef.current = selectedChatId;
    let cancelled = false;
    setSelectedAgentId('');
    if (!selectedChatId) { setMessages([]); setReplyingTo(null); setEditingMessageId(null); return; }
    (async () => {
      try {
        const res = await fetch(`/api/chats/${selectedChatId}/messages`);
        if (cancelled || activeChatIdRef.current !== selectedChatId) return;
        if (res.ok) {
          const data = await res.json();
          const msgs: Message[] = (data.messages || []).map(mapServerMessage);
          setMessages(msgs);
          saveMessages(selectedChatId, msgs);
          markChatRead(selectedChatId);
        } else {
          const local = loadMessages(selectedChatId);
          setMessages(local);
        }
      } catch {
        if (cancelled || activeChatIdRef.current !== selectedChatId) return;
        const local = loadMessages(selectedChatId);
        setMessages(local);
      }
      scrollToBottom();
    })();
    return () => { cancelled = true; };
  }, [selectedChatId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const markChatRead = useCallback((chatId: string) => {
    const chatMsgIds = messages.map(m => m.id);
    const already = readMap[chatId] || [];
    const next = Array.from(new Set([...already, ...chatMsgIds]));
    const updated = { ...readMap, [chatId]: next };
    saveRead(updated);
  }, [messages, readMap]);

  const getChat = useCallback((id: string) => chats.find(c => c.id === id), [chats]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingRef.current || !input.trim() || !selectedChatId) return;

    const chatId = selectedChatId;
    const content = input.trim();
    const replyToId = replyingTo?.id;
    isSendingRef.current = true;
    setError(null);

    const tempId = 'temp_' + generateId();
    const optimistic: Message = {
      id: tempId,
      chatId,
      senderId: currentUserId || 'current-user',
      role: 'USER',
      content,
      contentType: 'TEXT',
      metadata: {},
      createdAt: new Date().toISOString(),
      sender: { id: currentUserId || 'current-user', name: currentUserName || 'You' },
      status: 'sending',
      replyToId,
    };

    setMessages(prev => (prev.some(m => m.id === tempId) ? prev : [...prev, optimistic]));
    setInput('');
    setReplyingTo(null);
    setIsLoading(true);

    const nowIso = new Date().toISOString();
    setChats(prev => {
      const next = prev.map(c => (c.id === chatId ? { ...c, lastMessage: content, updatedAt: nowIso, unread: 0 } : c));
      saveChats(next);
      return next;
    });

    const historySnapshot = [...messagesRef.current.filter(m => m.chatId === chatId && !m.deleted), optimistic];
    const assistantId = generateId();
    let assistantText = '';
    let userPersisted = false;
    let serverUserMessageId: string | undefined;
    let fallbackRendered = false;
    let streamFailure: string | null = null;

    // Resolve which agent answers in this chat
    const chat = getChat(chatId);
    const requestedAgentId = selectedAgentId || chat?.agentIds?.[0] || availableAgents[0]?.id || '';
    const foundAgent = availableAgents.find((a: any) => a.id === requestedAgentId);
    const agentMeta = {
      id: requestedAgentId || 'assistant',
      name: foundAgent?.name || (requestedAgentId ? 'Agent' : 'Assistant'),
      type: foundAgent?.type || 'ASSISTANT',
    };

    // Pure, idempotent update of the single assistant bubble for this send.
    // Appends once if not present; updates in place afterwards. Never creates a second bubble.
    const upsertAssistant = (text: string, overrides?: Partial<Message>) => {
      if (activeChatIdRef.current !== chatId) return;
      setMessages(prev => {
        if (prev.some(m => m.id === assistantId)) {
          return prev.map(m => (m.id === assistantId ? { ...m, ...overrides, content: text } : m));
        }
        const bubble: Message = {
          id: assistantId,
          chatId,
          agentId: agentMeta.id,
          role: 'ASSISTANT',
          content: text,
          contentType: 'TEXT',
          metadata: {},
          createdAt: new Date().toISOString(),
          agent: { id: agentMeta.id, name: agentMeta.name, type: agentMeta.type },
          status: 'sent',
          ...overrides,
        };
        return [...prev, bubble];
      });
    };

    const finalizeUserMessage = (dbId?: string) => {
      if (activeChatIdRef.current !== chatId) return;
      setMessages(prev => {
        if (dbId && prev.some(m => m.id === dbId)) {
          return prev.filter(m => m.id !== tempId);
        }
        return prev.map(m =>
          m.id === tempId
            ? {
                ...m,
                id: dbId || m.id,
                senderId: currentUserId || m.senderId,
                status: 'sent' as const,
                sender: m.sender || { id: currentUserId || 'current-user', name: currentUserName || 'You' },
              }
            : m
        );
      });
    };

    const renderFallbackOnce = (reason?: string | null) => {
      if (fallbackRendered) return;
      fallbackRendered = true;
      const localReply = generateLocalResponse(content, historySnapshot);
      assistantText = localReply;
      upsertAssistant(localReply, {
        agentId: 'local-assistant',
        agent: { id: 'local-assistant', name: 'Teamily Assistant (local mode)', type: 'LOCAL' },
      });
      if (activeChatIdRef.current === chatId && reason) {
        setError(`${reason} Showing a local-mode reply.`);
      }
    };

    const persistUserDirectly = async () => {
      if (userPersisted) return;
      try {
        const res = await fetch(`/api/chats/${chatId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, ...(replyToId ? { replyToId } : {}) }),
        });
        if (res.ok) {
          const saved = await res.json();
          userPersisted = true;
          if (saved?.id) serverUserMessageId = saved.id;
        }
      } catch {}
    };

    try {
      if (requestedAgentId) {
        const execRes = await fetch('/api/agents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-ai-model': localStorage.getItem('teamily_default_model') || '',
          },
          body: JSON.stringify({
            agentId: requestedAgentId,
            message: content,
            chatId,
            stream: true,
            ...(replyToId && !replyToId.startsWith('temp_') ? { replyToId } : {}),
          }),
        });

        if (!execRes.ok) {
          const errBody = await execRes.json().catch(() => null);
          streamFailure = errBody?.error || `Agent request failed (HTTP ${execRes.status})`;
        } else {
          // Server saves the user message before starting the agent stream
          userPersisted = true;
        }

        if (execRes.ok && execRes.body) {
          setStreamingId(assistantId);
          const reader = execRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          const handleEvent = (raw: string) => {
            const line = raw.trim();
            if (!line.startsWith('data:')) return;
            const json = line.slice(5).trim();
            if (!json || json === '[DONE]') return;
            let payload: any;
            try {
              payload = JSON.parse(json);
            } catch {
              return;
            }
            if (payload.type === 'token' && typeof payload.token === 'string') {
              assistantText += payload.token;
              upsertAssistant(assistantText);
            } else if (payload.type === 'done') {
              if (typeof payload.content === 'string' && payload.content.length > 0) {
                assistantText = payload.content;
              }
              if (payload.userMessageId) serverUserMessageId = payload.userMessageId;
            } else if (payload.type === 'error') {
              streamFailure = payload.error || 'Agent execution failed';
            }
          };

          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const parts = buffer.split(/\r?\n\r?\n/);
              buffer = parts.pop() || '';
              for (const part of parts) handleEvent(part);
            }
            buffer += decoder.decode();
            if (buffer.trim()) handleEvent(buffer);
          } finally {
            reader.releaseLock();
          }

          // Render final authoritative text once on the same bubble (or fallback once if empty)
          if (assistantText.trim()) {
            upsertAssistant(assistantText);
          } else {
            await persistUserDirectly();
            renderFallbackOnce(streamFailure || 'The agent returned an empty response.');
          }
        } else {
          await persistUserDirectly();
          renderFallbackOnce(streamFailure);
        }
      } else {
        await persistUserDirectly();
        renderFallbackOnce('No AI agent is available yet. Create one in the Agents page to get AI replies.');
      }

      finalizeUserMessage(serverUserMessageId);

      if (assistantText.trim()) {
        const spokenId = assistantId;
        voice.autoSpeak(assistantText, 'ASSISTANT', spokenId);
        const finishedIso = new Date().toISOString();
        const preview = assistantText.slice(0, 140);
        setChats(prev => {
          const next = prev.map(c => (c.id === chatId ? { ...c, lastMessage: preview, updatedAt: finishedIso, unread: 0 } : c));
          saveChats(next);
          return next;
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection interrupted';
      if (assistantText.trim()) {
        // Keep already-streamed text on its single bubble rather than duplicating
        upsertAssistant(assistantText);
      } else {
        await persistUserDirectly();
        renderFallbackOnce(msg);
      }
      finalizeUserMessage(serverUserMessageId);
    } finally {
      isSendingRef.current = false;
      setStreamingId(null);
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!isSendingRef.current) {
        handleSend(e as unknown as React.FormEvent);
      }
    }
  };

  const createNewChat = async () => {
    if (!newChatName.trim()) return;
    try {
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newChatName, type: 'GROUP', agentIds: selectedAgentId ? [selectedAgentId] : availableAgents[0] ? [availableAgents[0].id] : [] }),
      });
      if (res.ok) {
        const chat = await res.json();
        const mapped: Chat = {
          id: chat.id,
          name: chat.name || newChatName,
          type: chat.type || 'GROUP',
          description: chat.description,
          lastMessage: 'No messages yet',
          updatedAt: new Date().toISOString(),
          unread: 0,
          participants: (chat.participants || []).map((p: any) => p.user?.name || p.agent?.name || 'You'),
          agentIds: (chat.participants || []).filter((p: any) => p.agentId).map((p: any) => p.agentId),
        };
        setChats(prev => [mapped, ...prev]);
        saveChats([mapped, ...chats]);
        setNewChatName('');
        setShowNewChat(false);
        onSelectChat(chat.id);
        return;
      }
    } catch {}
    const newChat: Chat = {
      id: Date.now().toString(),
      name: newChatName,
      type: 'GROUP',
      lastMessage: 'No messages yet',
      updatedAt: new Date().toISOString(),
      unread: 0,
      participants: ['You'],
      agentIds: [],
    };
    setChats(prev => [newChat, ...prev]);
    saveChats([newChat, ...chats]);
    setNewChatName('');
    setShowNewChat(false);
    onSelectChat(newChat.id);
  };

  const updateMessage = async (messageId: string, updates: Partial<Message>) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, ...updates } : m));
    const local = loadMessages(selectedChatId || '');
    const updated = local.map(m => m.id === messageId ? { ...m, ...updates } : m);
    saveMessages(selectedChatId || '', updated);
  };

  const handleEditMessage = (message: Message) => {
    setEditingMessageId(message.id);
    setEditContent(message.content);
  };

  const saveEdit = async () => {
    if (!editingMessageId || !editContent.trim()) return;
    const message = messages.find(m => m.id === editingMessageId);
    if (!message) return;
    try {
      await fetch(`/api/chats/${selectedChatId}/messages/${editingMessageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      }).catch(() => {});
    } catch {}
    await updateMessage(editingMessageId, { content: editContent.trim(), edited: true, updatedAt: new Date().toISOString() });
    setEditingMessageId(null);
    setEditContent('');
  };

  const cancelEdit = () => {
    setEditingMessageId(null);
    setEditContent('');
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!confirm('Delete this message?')) return;
    try {
      await fetch(`/api/chats/${selectedChatId}/messages/${messageId}`, { method: 'DELETE' }).catch(() => {});
    } catch {}
    await updateMessage(messageId, { deleted: true, content: 'This message was deleted.', updatedAt: new Date().toISOString() });
    if (editingMessageId === messageId) { setEditingMessageId(null); setEditContent(''); }
    if (replyingTo?.id === messageId) setReplyingTo(null);
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    const message = messages.find(m => m.id === messageId);
    if (!message) return;
    const reactions = { ...(message.reactions || {}) };
    const users = reactions[emoji] || [];
    const uid = reactionUserKey;
    const hasMine = users.includes(uid) || (uid !== 'current-user' && users.includes('current-user'));
    if (hasMine) {
      reactions[emoji] = users.filter(u => u !== uid && u !== 'current-user');
      if (reactions[emoji].length === 0) delete reactions[emoji];
    } else {
      reactions[emoji] = [...users.filter(u => u !== 'current-user'), uid];
    }
    await updateMessage(messageId, { reactions, updatedAt: new Date().toISOString() });
  };

  const togglePin = async (messageId: string) => {
    const message = messages.find(m => m.id === messageId);
    if (!message) return;
    const next = pinnedIds.includes(messageId)
      ? pinnedIds.filter(id => id !== messageId)
      : [...pinnedIds, messageId];
    savePins(next);
    await updateMessage(messageId, { pinned: next.includes(messageId), updatedAt: new Date().toISOString() });
  };

  const exportChat = () => {
    const chat = getChat(selectedChatId!);
    const lines = messages.map(m => `[${new Date(m.createdAt).toLocaleString()}] ${m.role}: ${m.content}`);
    const blob = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(chat?.name || 'chat').replace(/[^a-z0-9-_]+/gi, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const replyToMessage = (message: Message) => {
    setReplyingTo(message);
    inputRef.current?.focus();
  };

  const cancelReply = () => setReplyingTo(null);

  const getMessageStatus = (message: Message) => {
    if (message.status === 'error') return { label: 'Error', color: 'text-destructive' };
    if (message.status === 'sending') return { label: 'Sending...', color: 'text-muted-foreground' };
    const readUsers = readMap[selectedChatId || ''] || [];
    if (readUsers.includes(message.id)) return { label: 'Read', color: 'text-primary' };
    return { label: 'Sent', color: 'text-muted-foreground' };
  };

  const getDateSeparator = (dateStr: string) => {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const visibleMessages = messages.filter(m =>
    !m.deleted && (!messageSearch.trim() || m.content.toLowerCase().includes(messageSearch.toLowerCase()))
  );

  const pinnedMessages = messages.filter(m => m.pinned && !m.deleted);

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
              {chats.map(chat => {
                const unreadCount = chat.unread > 0 ? <span className="px-2 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">{chat.unread}</span> : null;
                return (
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
                        <span className="text-xs text-muted-foreground whitespace-nowrap">{chat.updatedAt ? new Date(chat.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">{chat.lastMessage || 'No messages yet'}</p>
                    </div>
                    {unreadCount}
                  </button>
                );
              })}
              {chats.length === 0 && (
                <div className="p-10 border rounded-2xl bg-card text-center text-muted-foreground">No chats yet. Create one to get started.</div>
              )}
            </div>

            <div className="space-y-4">
              <div className="p-5 border rounded-2xl bg-card/80">
                <h3 className="font-semibold mb-2">Features</h3>
                <div className="space-y-2 text-sm text-muted-foreground">
                  <button onClick={() => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' })} className="w-full text-left p-3 rounded-xl bg-muted/50 border hover:bg-accent">• Voice replies: {voice.settings.mode === 'off' ? 'Off' : 'On'}</button>
                  <button onClick={() => window.dispatchEvent(new CustomEvent('teamily:command-palette'))} className="w-full text-left p-3 rounded-xl bg-muted/50 border hover:bg-accent">• ⌘K Command palette</button>
                  <div className="p-3 rounded-xl bg-muted/50 border">• Reply, edit, delete, pin messages</div>
                  <div className="p-3 rounded-xl bg-muted/50 border">• Emoji reactions & read receipts</div>
                  <div className="p-3 rounded-xl bg-muted/50 border">• Code blocks & markdown</div>
                  <div className="p-3 rounded-xl bg-muted/50 border">• File attachments (simulated)</div>
                </div>
              </div>
              <div className="p-5 border rounded-2xl bg-card/80">
                <h3 className="font-semibold mb-2">Quick Tips</h3>
                <p className="text-sm text-muted-foreground">Use /commands, reply to messages, add reactions, and pin important info. AI agents stream responses in real time.</p>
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

  const chat = getChat(selectedChatId);
  const isOwn = (m: Message) =>
    m.role === 'USER' && (!currentUserId || m.senderId === currentUserId || m.senderId === 'current-user');
  const reactionUserKey = currentUserId || 'current-user';
  const streamingHasText = !!streamingId && messages.some(m => m.id === streamingId && m.content.trim().length > 0);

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

      {pinnedMessages.length > 0 && (
        <div className="px-4 md:px-5 py-2 border-b bg-amber-50 border-amber-100/50">
          <div className="flex items-center gap-2 text-xs text-amber-800 font-medium mb-1">
            {Icons.Pin} Pinned in this chat
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {pinnedMessages.map(m => (
              <button key={m.id} onClick={() => {
                const el = document.getElementById(`msg-${m.id}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }} className="px-3 py-1.5 rounded-lg border bg-amber-100/50 text-amber-900 text-xs hover:bg-amber-100 transition-colors whitespace-nowrap">
                {truncate(m.content, 40)}
              </button>
            ))}
          </div>
        </div>
      )}

      {showFutures && (
        <div className="px-4 md:px-5 py-3 border-b bg-muted/30">
          <div className="flex flex-wrap gap-2">
            {[
              { label: '✨ Summarize', action: () => setInput('Summarize this conversation and list key decisions.') },
              { label: '✅ Action items', action: () => setInput('Extract action items with owners and deadlines from this chat.') },
              { label: voice.settings.mode === 'off' ? '🔊 Enable voice replies' : '🔇 Mute voice replies', action: () => voice.updateSettings({ mode: voice.settings.mode === 'off' ? 'assistant' : 'off' }) },
              { label: '🔈 Read latest reply', action: () => { const last = [...messages].reverse().find(m => m.role === 'ASSISTANT'); if (last) voice.speak(last.content, last.id); } },
              { label: '⌘K Command palette', action: () => window.dispatchEvent(new CustomEvent('teamily:command-palette')) },
              { label: '🎛️ Voice settings', action: () => { window.dispatchEvent(new CustomEvent('teamily:navigate', { detail: { view: 'settings' } })); window.dispatchEvent(new CustomEvent('teamily:settings-tab', { detail: { tab: 'voice' } })); } },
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

        {visibleMessages.map((message, index) => {
          const prev = visibleMessages[index - 1];
          const showDate = !prev || getDateSeparator(message.createdAt) !== getDateSeparator(prev.createdAt);
          const dateLabel = showDate ? getDateSeparator(message.createdAt) : null;
          const status = getMessageStatus(message);
          const isAgent = !!message.agent;
          const senderName = isAgent ? (message.agent?.name || 'Agent') : (message.sender?.name || 'User');
          const reactions = message.reactions || {};
          const reactionEmojis = Object.keys(reactions);
          const totalReactions = reactionEmojis.reduce((sum, e) => sum + (reactions[e] || []).length, 0);
          const myReaction = reactionEmojis.find(
            e => (reactions[e] || []).includes(reactionUserKey) || (reactions[e] || []).includes('current-user')
          );

          return (
            <div key={message.id} className="flex flex-col" id={`msg-${message.id}`}>
              {showDate && dateLabel && (
                <div className="flex justify-center mb-2">
                  <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{dateLabel}</span>
                </div>
              )}
              <div className={cn('flex gap-3', isOwn(message) && 'flex-row-reverse')}>
                <div className={cn('flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium', isOwn(message) ? 'bg-primary text-primary-foreground' : isAgent ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' : 'bg-muted')}>
                  {isAgent ? (
                    Icons.Bot
                  ) : message.sender?.avatar ? (
                    <img src={message.sender.avatar} alt={senderName} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    senderName.charAt(0).toUpperCase()
                  )}
                </div>
                <div className={cn('flex-1 min-w-0 max-w-[78%]', isOwn(message) && 'text-right')}>
                  {message.replyToId && (
                    <div className="mb-1 px-2 py-1 rounded-lg border bg-muted/40 text-xs text-muted-foreground border-border/50 max-w-[70%]">
                      <span className="font-medium">Replying to</span>: {truncate(messages.find(m => m.id === message.replyToId)?.content || '', 60)}
                    </div>
                  )}
                  <div className={cn('flex items-center gap-2 mb-1', isOwn(message) && 'justify-end')}>
                    {!isOwn(message) && <span className="text-sm font-medium">{senderName}</span>}
                    <span className="text-xs text-muted-foreground">
                      {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {isAgent && (
                      <span className="px-1.5 py-0.5 text-[10px] bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 rounded-full border border-purple-200/60">
                        {message.agent?.type}
                      </span>
                    )}
                    {isOwn(message) && (
                      <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full', status.color)}>
                        {status.label}
                        {status.label === 'Read' && ' '}<span className="ml-0.5">{Icons.Check}</span>
                      </span>
                    )}
                  </div>
                  <div className={cn('inline-block px-4 py-3 rounded-2xl border shadow-sm text-left', isOwn(message) ? 'bg-primary text-primary-foreground border-primary/20 rounded-br-md' : isAgent ? 'bg-card border-purple-200/60 dark:border-purple-800/40 rounded-bl-md' : 'bg-card rounded-bl-md')}>
                    {message.deleted ? (
                      <p className="text-xs text-muted-foreground italic">This message was deleted.</p>
                    ) : (
                      <>
                        {parseMarkdown(message.content)}
                        {message.edited && <span className="text-[10px] text-muted-foreground mt-1 block">edited</span>}
                      </>
                    )}
                    {!message.deleted && (
                      <div className="flex items-center gap-1 mt-2">
                        {reactionEmojis.map(emoji => (
                          <button
                            key={emoji}
                            onClick={() => toggleReaction(message.id, emoji)}
                            className={cn('p-1 rounded hover:bg-accent transition-colors', myReaction === emoji && 'bg-primary/10 border-primary/20')}
                            title={`${emoji} ${(reactions[emoji] || []).length}`}
                          >
                            {emoji} <span className="text-[10px]">{reactions[emoji]?.length}</span>
                          </button>
                        ))}
                        <button
                          onClick={() => {
                            const el = document.getElementById('emoji-picker');
                            el?.classList.toggle('hidden');
                          }}
                          className="p-1 rounded hover:bg-accent transition-colors"
                          title="Add reaction"
                        >
                          {Icons.Smile}
                        </button>
                        <div id="emoji-picker" className="absolute mt-1 p-2 bg-card border rounded-lg shadow-lg z-20 hidden">
                          <div className="flex flex-wrap gap-1">
                            {EMOJIS.map(emoji => (
                              <button key={emoji} onClick={() => toggleReaction(message.id, emoji)} className="text-[14px] p-1 hover:bg-accent rounded">
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() => togglePin(message.id)}
                          className="p-1 rounded hover:bg-accent transition-colors text-[11px]"
                          title={message.pinned ? 'Unpin' : 'Pin'}
                        >
                          {message.pinned ? '📌' : '📍'}
                        </button>
                        <button
                          onClick={() => replyToMessage(message)}
                          className="p-1 rounded hover:bg-accent transition-colors text-[11px]"
                          title="Reply"
                        >
                            ↩
                        </button>
                        {isOwn(message) && (
                          <>
                            <button
                              onClick={() => handleEditMessage(message)}
                              className="p-1 rounded hover:bg-accent transition-colors text-[11px]"
                              title="Edit"
                            >
                              {Icons.Edit}
                            </button>
                            <button
                              onClick={() => handleDeleteMessage(message.id)}
                              className="p-1 rounded hover:bg-accent transition-colors text-[11px] text-destructive"
                              title="Delete"
                            >
                              {Icons.Trash}
                            </button>
                          </>
                        )}
                        {!isOwn(message) && (
                          <button
                            onClick={() => voice.toggleSpeak(message.content, message.id)}
                            className="p-1 rounded hover:bg-accent transition-colors text-[11px]"
                            title="Read aloud"
                          >
                            🔊
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {isLoading && !streamingHasText && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">{Icons.Bot}</div>
            <div className="agent-thinking">
              <div className="agent-thinking-dots"><span></span><span></span><span></span></div>
              <span>Agent is thinking...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {typingUsers.length > 0 && (
        <div className="px-4 py-2 border-t border-border bg-card">
          <div className="typing-indicator">
            <span>{typingUsers.join(', ')}</span>
            <span>{typingUsers.length === 1 ? 'is' : 'are'} typing</span>
            <div className="agent-thinking-dots"><span></span><span></span><span></span></div>
          </div>
        </div>
      )}

      <div className="border-t border-border/80 bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60 p-4 md:p-5">
        <div className="max-w-4xl mx-auto">
          {error && (
            <div role="alert" className="flex items-center justify-between gap-3 px-3 py-2 mb-3 rounded-xl border border-amber-300/60 bg-amber-50 text-amber-900 text-xs dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/60">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/50 font-semibold" title="Dismiss">✕</button>
            </div>
          )}
          {replyingTo && (
            <div className="flex items-center justify-between px-3 py-2 bg-muted rounded-lg border border-border/50 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground font-medium">Replying to</span>
                <span className="text-xs font-medium">{replyingTo.sender?.name || replyingTo.agent?.name || 'User'}</span>
                <span className="text-[10px] text-muted-foreground">: {truncate(replyingTo.content, 50)}</span>
              </div>
              <button onClick={cancelReply} className="p-1 rounded hover:bg-accent">✕</button>
            </div>
          )}
          <div className="flex flex-wrap gap-2 mb-3">
            {[
              'Summarize this conversation',
              'Give me the next action items',
              'Write a plan for this task',
              'Draft a response/message for this',
            ].map((p) => (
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
                  <button type="button" onClick={() => setInput(prev => prev + ' [File]')} className="p-1.5 rounded hover:bg-background" title="File">{Icons.Paperclip}</button>
                  <button type="button" onClick={() => setInput(prev => prev + ' ```code```')} className="p-1.5 rounded hover:bg-background" title="Code">{Icons.Code ? Icons.Code : Icons.Paperclip}</button>
                  <button type="button" onClick={() => setInput(prev => prev + ' [Image]')} className="p-1.5 rounded hover:bg-background" title="Image">{Icons.Image ? Icons.Image : Icons.Paperclip}</button>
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
                placeholder={replyingTo ? 'Write your reply...' : 'Message @agent or type / for commands...'}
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
              Press Enter to send, Shift+Enter for new line. Click the mic to dictate. Hover messages for actions.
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
                        setShowAddAgent(false);
                        setChats(prev => {
                          const next = prev.map(c =>
                            c.id === selectedChatId
                              ? { ...c, agentIds: Array.from(new Set([...(c.agentIds || []), a.id])) }
                              : c
                          );
                          saveChats(next);
                          return next;
                        });
                        setSelectedAgentId(a.id);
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

      {editingMessageId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={cancelEdit}>
          <div className="bg-card rounded-2xl p-5 w-full max-w-md shadow-xl border" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-1">Edit Message</h3>
            <textarea
              value={editContent}
              onChange={e => setEditContent(e.target.value)}
              className="w-full px-3 py-2 border border-input rounded-xl bg-background focus:outline-none focus:ring-2 focus:ring-ring mb-3"
              rows={3}
              autoFocus
            />
            <div className="flex gap-2 justify-end">
              <button onClick={cancelEdit} className="px-4 py-2 rounded-xl border hover:bg-accent">Cancel</button>
              <button onClick={saveEdit} disabled={!editContent.trim()} className="px-4 py-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function generateLocalResponse(content: string, history: Message[] = []): string {
  const lower = content.toLowerCase().trim();
  const recent = history.slice(-6).map(m => `${m.role === 'USER' ? 'You' : 'Agent'}: ${m.content}`).join(' | ');
  if (lower.includes('hello') || lower.includes('hi ') || lower === 'hi' || lower.includes('hey')) {
    return 'Hello! I am running in local mode. I can help you with messages, summaries, and plans. AI provider responses require a configured API key in Settings.';
  }
  if (lower.includes('summary') || lower.includes('summarize')) {
    return `Based on our conversation so far (${recent ? recent : 'no prior messages'}), here is a summary: we have been chatting in local mode. I can help summarize key points, extract action items, or draft plans. Just tell me what you need.`;
  }
  if (lower.includes('help')) {
    return 'Here is what I can do: reply to your messages, summarize chats, extract action items, and help draft content. Use commands like /summarize, /plan, or just ask a question. Previous messages are saved and shown above.';
  }
  if (lower.includes('plan')) {
    return 'I can help you create a plan. Tell me what you are trying to achieve and I will break it down into steps based on our conversation so far.';
  }
  if (lower.includes('bye') || lower.includes('goodbye')) {
    return 'Goodbye! I will be here when you need me. Your conversation history is saved.';
  }
  if (lower.includes('thank')) {
    return 'You are welcome! Let me know if there is anything else I can help with.';
  }
  if (lower.includes('who are you') || lower.includes('what are you')) {
    return 'I am Teamily Assistant, running in local offline mode. I help with chat, summaries, and task planning. Your message history is saved locally.';
  }
  if (content.includes('?')) {
    return `That is a good question. I am running in local mode without an AI provider key, so I can give general guidance but not detailed answers. Previous messages: ${recent ? recent : 'none yet'}. Try asking me to "help" or "summarize this conversation".`;
  }
  return `I received your message. I am running in local mode — AI-powered responses require a configured provider key in Settings. Previous messages in this chat: ${recent ? recent : 'none yet'}. Try asking me to "help" or "summarize this conversation".`;
}

function truncate(str: string, length: number): string {
  if (str.length <= length) return str;
  return str.slice(0, length) + '…';
}

function AgentThinkingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">{Icons.Bot}</div>
      <div className="agent-thinking">
        <div className="agent-thinking-dots"><span></span><span></span><span></span></div>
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
      <div className="agent-thinking-dots"><span></span><span></span><span></span></div>
    </div>
  );
}