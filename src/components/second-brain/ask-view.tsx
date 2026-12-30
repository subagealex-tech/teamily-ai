'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Send, Square, Sparkles, Zap, RotateCcw, Copy, Check, Trash2, Layers,
  FileText, Bot, User, Loader2, Info, BookmarkPlus, ChevronDown,
} from 'lucide-react';
import { renderMarkdown } from '@/lib/markdown-lite';
import { cn } from '@/lib/utils';
import {
  type Concept, type SourceCard, type AIStatus, type NotifyFn, apiJson, timeAgo,
} from './types';

export interface AskCitationConcept {
  id: string;
  title: string;
  domain: string | null;
  type: string;
  relevance: number;
  definition?: string | null;
}

export interface AskCitationSource {
  id: string;
  title: string;
  type: string;
  relevance: number;
  summary?: string | null;
}

export interface AskMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  concepts?: AskCitationConcept[];
  sources?: AskCitationSource[];
  modeUsed?: string;
  model?: string;
  provider?: string;
  notice?: string;
  streaming?: boolean;
  stopped?: boolean;
  question?: string; // original question for retry
}

interface AskViewProps {
  concepts: Concept[];
  sources: SourceCard[];
  aiStatus: AIStatus | null;
  messages: AskMessage[];
  setMessages: React.Dispatch<React.SetStateAction<AskMessage[]>>;
  pendingQuestion?: { text: string; nonce: number } | null;
  onConsumePendingQuestion?: () => void;
  onOpenConcept: (id: string) => void;
  onOpenSource: (id: string) => void;
  onOpenByTitle: (title: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}

export function AskView({
  concepts,
  sources,
  aiStatus,
  messages,
  setMessages,
  pendingQuestion,
  onConsumePendingQuestion,
  onOpenConcept,
  onOpenSource,
  onOpenByTitle,
  onRefresh,
  onNotify,
}: AskViewProps) {
  const [input, setInput] = useState('');
  const [scope, setScope] = useState<'all' | 'concepts' | 'sources'>('all');
  const [mode, setMode] = useState<'ai' | 'instant'>('ai');
  const [model, setModel] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showContextInfo, setShowContextInfo] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastHandledNonceRef = useRef<number>(0);
  const modeRef = useRef(mode);
  const modelRef = useRef(model);
  const scopeRef = useRef(scope);
  modeRef.current = mode;
  modelRef.current = model;
  scopeRef.current = scope;

  useEffect(() => {
    if (!model && aiStatus?.defaults.askModel) setModel(aiStatus.defaults.askModel);
  }, [aiStatus, model]);

  const resolveWikilink = useCallback((title: string) => {
    const lower = title.toLowerCase();
    if (concepts.some((c) => c.title.toLowerCase() === lower)) return { exists: true, kind: 'concept' };
    if (sources.some((s) => s.title.toLowerCase() === lower)) return { exists: true, kind: 'source' };
    return { exists: false };
  }, [concepts, sources]);

  // Auto-scroll when messages grow and user is near bottom (or during streaming)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const patchAssistant = useCallback((id: string, updater: (m: AskMessage) => AskMessage) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? updater(m) : m)));
  }, [setMessages]);

  const sendQuestion = useCallback(async (rawQuestion?: string) => {
    const question = (rawQuestion ?? input).trim();
    if (!question || isGenerating) return;

    const useMode = modeRef.current;
    const useModel = modelRef.current;
    const useScope = scopeRef.current;

    // Build short conversation history before appending new turn
    const history = messages
      .filter((m) => !m.streaming && m.content.trim())
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));

    const userMsg: AskMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: question,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assistantMsg: AskMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      streaming: true,
      concepts: [],
      sources: [],
      question,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    if (!rawQuestion) setInput('');
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/second-brain/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          scope: useScope,
          mode: useMode,
          model: useMode === 'ai' ? useModel || undefined : undefined,
          stream: true,
          history,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let msg = `Ask failed (HTTP ${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch { /* ignore */ }
        throw new Error(msg);
      }

      if (!res.body) throw new Error('Streaming not supported by browser');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const evt = JSON.parse(line);
            if (evt.type === 'meta') {
              patchAssistant(assistantId, (m) => ({
                ...m,
                concepts: (evt.concepts || []).map((c: { id: string; title: string; domain: string | null; type: string; relevance: number; definition: string | null }) => ({
                  id: c.id, title: c.title, domain: c.domain, type: c.type, relevance: c.relevance, definition: c.definition,
                })),
                sources: (evt.sources || []).map((s: { id: string; title: string; type: string; relevance: number; summary: string | null }) => ({
                  id: s.id, title: s.title, type: s.type, relevance: s.relevance, summary: s.summary,
                })),
              }));
            } else if (evt.type === 'provider') {
              patchAssistant(assistantId, (m) => ({ ...m, provider: evt.provider, model: evt.model }));
            } else if (evt.type === 'fallback') {
              patchAssistant(assistantId, (m) => ({ ...m, notice: evt.notice, modeUsed: 'instant' }));
            } else if (evt.type === 'delta') {
              patchAssistant(assistantId, (m) => ({ ...m, content: m.content + (evt.text || '') }));
            } else if (evt.type === 'done') {
              patchAssistant(assistantId, (m) => ({
                ...m,
                streaming: false,
                provider: evt.provider || m.provider,
                model: evt.model || m.model,
                modeUsed: evt.modeUsed || m.modeUsed,
              }));
            }
          } catch {
            // Ignore malformed NDJSON chunk fragments
          }
        }
      }

      if (buffer.trim()) {
        try {
          const evt = JSON.parse(buffer);
          if (evt.type === 'delta' && evt.text) {
            patchAssistant(assistantId, (m) => ({ ...m, content: m.content + evt.text }));
          }
        } catch { /* ignore */ }
      }

      patchAssistant(assistantId, (m) => ({
        ...m,
        streaming: false,
        modeUsed: m.modeUsed || useMode,
        model: m.model || (useMode === 'instant' ? 'extractive+embeddings' : useModel),
        content: m.content || '*No response text was generated. Try Instant mode or rephrase your question.*',
      }));
      void onRefresh();
    } catch (err) {
      if (controller.signal.aborted) {
        patchAssistant(assistantId, (m) => ({
          ...m,
          streaming: false,
          stopped: true,
          modeUsed: m.modeUsed || useMode,
          content: m.content || '*Stopped before response started.*',
        }));
      } else {
        const msg = err instanceof Error ? err.message : 'Ask request failed';
        patchAssistant(assistantId, (m) => ({ ...m, streaming: false, notice: msg, content: m.content || `*${msg}*` }));
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  }, [input, isGenerating, messages, onRefresh, patchAssistant, setMessages]);

  // Handle external prefill & auto-send (e.g. "Ask AI" from drawer)
  useEffect(() => {
    if (!pendingQuestion) return;
    if (lastHandledNonceRef.current === pendingQuestion.nonce) return;
    lastHandledNonceRef.current = pendingQuestion.nonce;
    onConsumePendingQuestion?.();
    void sendQuestion(pendingQuestion.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion?.nonce]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendQuestion();
    }
  };

  const saveAnswerToInbox = async (m: AskMessage) => {
    const q = m.question || 'Second Brain Q&A';
    try {
      await apiJson('/api/second-brain/sources', {
        method: 'POST',
        body: JSON.stringify({
          title: `Q&A: ${q}`.slice(0, 140),
          type: 'note',
          content: `Question: ${q}\n\nAnswer:\n\n${m.content}`,
          tags: ['qa', 'second-brain'],
          status: 'inbox',
        }),
      });
      onNotify('Saved answer to Sources Inbox', 'success');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save answer', 'error');
    }
  };

  // Starter prompts dynamically grounded in vault
  const starters = (() => {
    const top = concepts.slice(0, 3);
    const list: string[] = [];
    if (top.length >= 2) list.push(`How do ${top[0].title} and ${top[1].title} connect?`);
    if (top[0]) list.push(`Summarize the core principles of ${top[0].title} and how to apply it`);
    if (sources[0]) list.push(`What are the main takeaways from ${sources[0].title}?`);
    list.push('What are the biggest themes across my knowledge vault?');
    list.push('Give me 3 practical decisions I can make using my notes.');
    return list.slice(0, 4);
  })();

  const isEmptyVault = concepts.length === 0 && sources.length === 0;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            {([
              { id: 'all', label: 'All vault' },
              { id: 'concepts', label: 'Concepts' },
              { id: 'sources', label: 'Sources' },
            ] as const).map((s) => (
              <button
                key={s.id}
                onClick={() => setScope(s.id)}
                className={cn('rounded-md px-2.5 py-1 font-medium transition-colors', scope === s.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            <button
              onClick={() => setMode('ai')}
              className={cn('inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors', mode === 'ai' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              <Sparkles className="h-3 w-3" /> AI (LLM)
            </button>
            <button
              onClick={() => setMode('instant')}
              className={cn('inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors', mode === 'instant' ? 'bg-amber-500 text-white' : 'text-muted-foreground hover:text-foreground')}
            >
              <Zap className="h-3 w-3" /> Instant
            </button>
          </div>

          {mode === 'ai' && (
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="max-w-[160px] rounded-lg border border-border bg-background px-2 py-1.5 text-[11px]"
              title="Ollama chat model"
            >
              {(aiStatus?.ollama.chatModels?.length ? aiStatus.ollama.chatModels : model ? [model] : []).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              {!model && <option value="">Default model</option>}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden lg:inline text-[11px] text-muted-foreground">
            Searching {scope !== 'sources' ? `${concepts.length} concepts` : ''}{scope === 'all' ? ' + ' : ''}{scope !== 'concepts' ? `${sources.length} sources` : ''}
          </span>
          <button onClick={() => setShowContextInfo(!showContextInfo)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" title="How retrieval works">
            <Info className="h-4 w-4" />
          </button>
          {messages.length > 0 && (
            <button
              onClick={() => { if (!isGenerating) setMessages([]); }}
              disabled={isGenerating}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {showContextInfo && (
        <div className="border-b border-border bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground sm:px-6">
          Answers use hybrid retrieval: <strong>semantic embeddings</strong> ({aiStatus?.ollama.embedModel || 'all-minilm'}) + <strong>keyword scoring</strong> + <strong>1-hop graph neighbor boosts</strong>.
          In AI mode, your local model synthesizes a cited response and streams tokens live; if it is unavailable, Instant semantic synthesis answers automatically. Click any <code>[[Citation]]</code> to open the note.
        </div>
      )}

      {/* Conversation scroll area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center py-8 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-600 text-white shadow-lg shadow-primary/20">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="text-xl font-bold tracking-tight">Ask your Second Brain</h3>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted-foreground">
              Ask questions in plain language. Your vault retrieves the most relevant concepts and sources, then answers with clickable citations back to your notes.
            </p>

            {isEmptyVault && (
              <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
                Your vault is currently empty. Load the sample pack in Vault or ingest a note first so answers are grounded in your own knowledge!
              </div>
            )}

            <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
              {starters.map((q, i) => (
                <button
                  key={i}
                  onClick={() => void sendQuestion(q)}
                  className="group rounded-2xl border border-border bg-card p-3.5 text-left text-xs font-medium leading-relaxed text-foreground transition-all hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm"
                >
                  <span className="line-clamp-3">{q}</span>
                  <span className="mt-2 inline-flex items-center text-[10px] font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity">Ask this →</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 pb-4">
            {messages.map((m) => {
              if (m.role === 'user') {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground shadow-sm">
                      <div className="flex items-center gap-2 whitespace-pre-wrap leading-relaxed">
                        <span>{m.content}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={m.id} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-violet-500/20 text-primary border border-primary/20">
                    {m.streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="rounded-2xl rounded-tl-md border border-border/80 bg-card px-4 py-3.5 shadow-sm">
                      {/* Meta badges */}
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', m.modeUsed === 'instant' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-primary/10 text-primary')}>
                          {m.modeUsed === 'instant' ? <Zap className="h-2.5 w-2.5" /> : <Sparkles className="h-2.5 w-2.5" />}
                          {m.modeUsed === 'instant' ? 'Instant semantic' : m.model || m.provider || 'AI'}
                        </span>
                        {m.stopped && <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">Stopped</span>}
                        {m.streaming && m.content && <span className="animate-pulse text-primary font-medium">typing…</span>}
                      </div>

                      {m.notice && (
                        <div className="mb-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                          {m.notice}
                        </div>
                      )}

                      <div>
                        {renderMarkdown(m.content || (m.streaming ? '*Retrieving context & thinking…*' : ''), {
                          onWikilink: onOpenByTitle,
                          resolveWikilink,
                        })}
                        {m.streaming && m.content && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-text-bottom" />}
                      </div>

                      {/* Action row */}
                      {!m.streaming && m.content && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground">
                          <button
                            onClick={() => {
                              navigator.clipboard?.writeText(m.content);
                              setCopiedId(m.id);
                              setTimeout(() => setCopiedId(null), 1800);
                            }}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
                          >
                            {copiedId === m.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                            {copiedId === m.id ? 'Copied' : 'Copy'}
                          </button>
                          <button onClick={() => void saveAnswerToInbox(m)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground">
                            <BookmarkPlus className="h-3 w-3" /> Save to Inbox
                          </button>
                          {m.question && (
                            <button
                              onClick={() => void sendQuestion(m.question)}
                              disabled={isGenerating}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" /> Ask again
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Citations */}
                    {((m.concepts && m.concepts.length > 0) || (m.sources && m.sources.length > 0)) && (
                      <div className="rounded-2xl border border-border/60 bg-muted/20 p-3 space-y-2">
                        {m.concepts && m.concepts.length > 0 && (
                          <div>
                            <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              <Layers className="h-3 w-3" /> Cited concepts
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {m.concepts.map((c) => (
                                <button
                                  key={c.id}
                                  onClick={() => onOpenConcept(c.id)}
                                  title={c.definition || c.title}
                                  className="group inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary/40 hover:bg-primary/5 transition-colors"
                                >
                                  <span className="max-w-[200px] truncate group-hover:text-primary">{c.title}</span>
                                  <span className="text-[10px] font-semibold text-primary/80">{c.relevance}%</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {m.sources && m.sources.length > 0 && (
                          <div>
                            <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              <FileText className="h-3 w-3" /> Source material
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {m.sources.map((s) => (
                                <button
                                  key={s.id}
                                  onClick={() => onOpenSource(s.id)}
                                  title={s.summary || s.title}
                                  className="group inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium hover:border-primary/40 hover:bg-primary/5 transition-colors"
                                >
                                  <span className="text-muted-foreground text-[10px] uppercase">{s.type}</span>
                                  <span className="max-w-[220px] truncate group-hover:text-primary">{s.title}</span>
                                  <span className="text-[10px] font-semibold text-primary/80">{s.relevance}%</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-card px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-background p-2 shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15 transition-all">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={isEmptyVault ? 'Ask a question (vault is empty — answers will use general knowledge)…' : 'Ask anything about your notes… (Enter to send, Shift+Enter for newline)'}
              className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm leading-relaxed focus:outline-none"
            />
            {isGenerating ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
                title="Stop generating"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                onClick={() => void sendQuestion()}
                disabled={!input.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 transition-colors"
                title="Send question"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground px-1">
            <span>Local embeddings + {mode === 'ai' ? `${model || 'local model'} via Ollama` : 'instant extractive synthesis (no LLM)'}</span>
            {messages.length > 0 && <span className="hidden sm:inline">Conversation keeps context from last 3 turns</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
