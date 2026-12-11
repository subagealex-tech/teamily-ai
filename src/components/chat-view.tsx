'use client';

import { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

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
};

export function ChatView({ selectedChatId, onSelectChat }: ChatViewProps) {
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatName, setNewChatName] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');

  const createNewChat = () => {
    if (!newChatName.trim()) return;
    const newChat = {
      id: Date.now().toString(),
      name: newChatName,
      type: 'GROUP' as const,
      lastMessage: 'No messages yet',
      updatedAt: 'Just now',
      unread: 0,
      participants: ['You'],
    };
    setChats(prev => [newChat, ...prev]);
    setNewChatName('');
    setShowNewChat(false);
    onSelectChat(newChat.id);
  };
  const [isLoading, setIsLoading] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [chats, setChats] = useState([
    { id: '1', name: 'Project Alpha', type: 'GROUP', lastMessage: 'Working on the new feature...', updatedAt: '2h ago', unread: 3, participants: ['John', 'Sarah', 'Agent Researcher', 'Agent Coder'] },
    { id: '2', name: 'Design Review', type: 'GROUP', lastMessage: 'Please review the mockups', updatedAt: '5h ago', unread: 0, participants: ['Mike', 'Agent Designer'] },
    { id: '3', name: 'Sarah Johnson', type: 'DIRECT', lastMessage: 'Thanks for the update!', updatedAt: '1d ago', unread: 1, participants: ['Sarah'] },
    { id: '4', name: 'Marketing Team', type: 'CHANNEL', lastMessage: 'Campaign launched successfully', updatedAt: '3d ago', unread: 0, participants: ['Team'] },
  ]);

  const mockMessages: Record<string, Message[]> = {
    '1': [
      { id: '1', chatId: '1', senderId: 'user1', role: 'USER', content: 'Let\'s start working on the new authentication feature', contentType: 'TEXT', metadata: {}, createdAt: '2024-01-15T10:00:00Z', sender: { id: 'user1', name: 'John' } },
      { id: '2', chatId: '1', agentId: 'agent1', role: 'ASSISTANT', content: 'I\'ll help you design the authentication system. Let me research best practices first.', contentType: 'TEXT', metadata: {}, createdAt: '2024-01-15T10:01:00Z', agent: { id: 'agent1', name: 'Researcher', type: 'RESEARCHER' } },
      { id: '3', chatId: '1', senderId: 'user2', role: 'USER', content: 'We should use JWT with refresh tokens for better security', contentType: 'TEXT', metadata: {}, createdAt: '2024-01-15T10:02:00Z', sender: { id: 'user2', name: 'Sarah' } },
      { id: '4', chatId: '1', agentId: 'agent2', role: 'ASSISTANT', content: 'Good point! I\'ll create a secure implementation with access/refresh tokens, proper storage, and rotation.', contentType: 'TEXT', metadata: {}, createdAt: '2024-01-15T10:03:00Z', agent: { id: 'agent2', name: 'Coder', type: 'CODER' } },
    ],
  };

  useEffect(() => {
    if (selectedChatId) {
      setMessages(mockMessages[selectedChatId] || []);
    } else {
      setMessages([]);
    }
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

    const newMessage: Message = {
      id: Date.now().toString(),
      chatId: selectedChatId,
      senderId: 'current-user',
      role: 'USER',
      content: input,
      contentType: 'TEXT',
      metadata: {},
      createdAt: new Date().toISOString(),
      sender: { id: 'current-user', name: 'You' },
    };

    setMessages(prev => [...prev, newMessage]);
    setInput('');
    setIsLoading(true);

    setTimeout(() => {
      const agentResponse: Message = {
        id: (Date.now() + 1).toString(),
        chatId: selectedChatId,
        agentId: 'agent1',
        role: 'ASSISTANT',
        content: `I'll help you with: "${input}". Let me work on that.`,
        contentType: 'TEXT',
        metadata: {},
        createdAt: new Date().toISOString(),
        agent: { id: 'agent1', name: 'Researcher', type: 'RESEARCHER' },
      };
      setMessages(prev => [...prev, agentResponse]);
      setIsLoading(false);
    }, 1500);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  if (!selectedChatId) {
    return (
      <div className="flex-1 flex flex-col bg-background">
        <div className="p-4 border-b border-border">
          <h2 className="text-lg font-semibold">Chats</h2>
          <p className="text-sm text-muted-foreground">Select a conversation to start messaging</p>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {chats.map(chat => (
            <button
              key={chat.id}
              onClick={() => onSelectChat(chat.id)}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:bg-accent transition-colors text-left"
            >
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                {chat.type === 'DIRECT' ? Icons.User : chat.type === 'CHANNEL' ? Icons.Hash : Icons.Users}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium truncate">{chat.name}</h3>
                  <span className="text-xs text-muted-foreground">{chat.updatedAt}</span>
                </div>
                <p className="text-sm text-muted-foreground truncate">{chat.lastMessage}</p>
              </div>
              {chat.unread > 0 && (
                <span className="px-2 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">
                  {chat.unread}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="p-4 border-t border-border">
          <button onClick={() => setShowNewChat(true)} className="w-full py-2 px-4 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2">
            {Icons.Plus}
            New Chat
          </button>
        </div>

        {showNewChat && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-card rounded-xl p-6 w-full max-w-md shadow-xl">
              <h3 className="text-lg font-semibold mb-4">New Chat</h3>
              <input
                type="text"
                value={newChatName}
                onChange={e => setNewChatName(e.target.value)}
                placeholder="Chat name..."
                className="w-full px-4 py-2.5 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring mb-4"
                onKeyDown={e => e.key === 'Enter' && createNewChat()}
                autoFocus
              />
              <div className="flex gap-2 justify-end">
                <button onClick={() => { setShowNewChat(false); setNewChatName(''); }} className="px-4 py-2 rounded-lg hover:bg-accent transition-colors">
                  Cancel
                </button>
                <button onClick={createNewChat} disabled={!newChatName.trim()} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
                  Create
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const chat = chats.find(c => c.id === selectedChatId);

  return (
    <div className="flex-1 flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={() => onSelectChat(null)} className="p-1.5 rounded-lg hover:bg-accent transition-colors flex-shrink-0" title="Back to chats">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            {chat?.type === 'DIRECT' ? (
              Icons.User
            ) : chat?.type === 'CHANNEL' ? (
              Icons.Hash
            ) : (
              Icons.Users
            )}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold truncate">{chat?.name}</h3>
            <p className="text-xs text-muted-foreground truncate">
              {chat?.participants.slice(0, 3).join(', ')}{chat?.participants.length > 3 ? ` +${chat.participants.length - 3} more` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="p-2 rounded-lg hover:bg-accent transition-colors" title="Add participants">
            {Icons.UserPlus}
          </button>
          <button className="p-2 rounded-lg hover:bg-accent transition-colors" title="Chat info">
            {Icons.Info}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite">
        {messages.map(message => (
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

      <div className="border-t border-border bg-card p-4">
        <form onSubmit={handleSend} className="flex flex-col gap-2">
          {showAttachments && (
            <div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
              <span className="text-xs text-muted-foreground">Attachments:</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => setInput(prev => prev + ' [File]')} className="p-1.5 rounded hover:bg-background" title="File">{Icons.FileText}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' ```code```')} className="p-1.5 rounded hover:bg-background" title="Code">{Icons.Code}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' [Image]')} className="p-1.5 rounded hover:bg-background" title="Image">{Icons.Image}</button>
                <button type="button" onClick={() => setInput(prev => prev + ' 😊')} className="p-1.5 rounded hover:bg-background" title="Emoji">{Icons.Smile}</button>
                <button type="button" onClick={() => setShowAttachments(false)} className="p-1.5 rounded hover:bg-background ml-auto" title="Close">
                  {Icons.X}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message @agent or type / for commands..."
              className="flex-1 min-h-[44px] max-h-48 px-4 py-2.5 border border-input rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent bg-background"
              rows={1}
              style={{ lineHeight: '1.5' }}
            />
            <div className="flex items-center gap-1 p-1">
              <button type="button" onClick={() => setShowAttachments(!showAttachments)} className="p-2 rounded-lg hover:bg-accent transition-colors" title="Attach">
                {Icons.Paperclip}
              </button>
              <button type="button" className="p-2 rounded-lg hover:bg-accent transition-colors" title="Voice message">
                {Icons.Mic}
              </button>
              <button type="submit" disabled={!input.trim() || isLoading} className="p-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                {Icons.Send}
              </button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Press Enter to send, Shift+Enter for new line. Type @ to mention agents.
          </p>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  const isAgent = !!message.agent;
  const senderName = isAgent ? message.agent?.name : message.sender?.name;
  const senderAvatar = isAgent ? message.agent?.type : message.sender?.avatar;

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
      <div className={cn('flex-1 min-w-0 max-w-[70%]', isOwn && 'text-right')}>
        <div className={cn('flex items-center gap-2 mb-1', isOwn && 'justify-end')}>
          {!isOwn && <span className="text-sm font-medium">{senderName}</span>}
          <span className="text-xs text-muted-foreground">
            {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {isAgent && (
            <span className="px-1.5 py-0.5 text-xs bg-purple-100 text-purple-700 rounded">
              {message.agent?.type}
            </span>
          )}
        </div>
        <div className={cn('prose prose-sm max-w-none', isOwn ? 'text-right' : '')}>
          <p className="whitespace-pre-wrap">{message.content}</p>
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