import { getAIClient, ollamaOpenAIBaseUrl, getOllamaBaseUrl, type AIClient } from '@/lib/ai-client';
import { extractiveExtraction } from './nlp';
import { normalizeTags, titleCasePhrase } from './text-utils';
import type { ExtractionResult, ExtractConcept } from './ai';

export interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMOptions {
  userId: string;
  messages: ChatMessageInput[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

// Keep heavy non-streaming LLM jobs sequential so local CPU/RAM never thrashes.
let llmQueue: Promise<unknown> = Promise.resolve();
export function withLLMQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = llmQueue.then(fn, fn);
  llmQueue = run.then(() => undefined, () => undefined);
  return run;
}

const EMBED_MODEL_HINT = /embed|minilm|bge|nomic/i;

async function unloadOllamaModel(baseUrl: string, model: string): Promise<void> {
  try {
    await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, keep_alive: 0, prompt: '' }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    // Non-fatal: model will also expire via keep_alive.
  }
}

/** Ensure at most ONE chat model is resident in RAM on local Ollama. */
export async function ensureSingleOllamaChatModel(model: string): Promise<void> {
  const baseUrl = getOllamaBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/ps`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return;
    const data = (await res.json()) as { models?: { name: string; model?: string }[] };
    const loaded = data.models || [];
    const others = loaded.filter((m) => {
      const name = m.name || m.model || '';
      return name !== model && name.split(':')[0] !== model.split(':')[0] && !EMBED_MODEL_HINT.test(name);
    });
    if (others.length) {
      await Promise.all(others.map((m) => unloadOllamaModel(baseUrl, m.name || m.model || '')));
    }
  } catch {
    // Ollama may be remote or busy; continue and let chat request handle it.
  }
}

export async function listOllamaChatModels(): Promise<{ models: string[]; loaded: string[] }> {
  try {
    const [tagsRes, psRes] = await Promise.all([
      fetch(`${getOllamaBaseUrl()}/api/tags`, { signal: AbortSignal.timeout(4000) }),
      fetch(`${getOllamaBaseUrl()}/api/ps`, { signal: AbortSignal.timeout(4000) }),
    ]);
    if (!tagsRes.ok) return { models: [], loaded: [] };
    const tags = (await tagsRes.json()) as { models?: { name: string }[] };
    const models = (tags.models || []).map((m) => m.name).filter((name) => !EMBED_MODEL_HINT.test(name));
    let loaded: string[] = [];
    if (psRes.ok) {
      const ps = (await psRes.json()) as { models?: { name: string }[] };
      loaded = (ps.models || []).map((m) => m.name);
    }
    return { models, loaded };
  } catch {
    return { models: [], loaded: [] };
  }
}

function combineSignals(timeoutMs: number, caller?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`LLM timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
  const onAbort = () => controller.abort(caller?.reason || new Error('Aborted'));
  if (caller) {
    if (caller.aborted) controller.abort(caller.reason);
    else caller.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      caller?.removeEventListener('abort', onAbort);
    },
  };
}

interface ResolvedTarget {
  provider: string;
  model: string;
  url: string;
  headers: Record<string, string>;
  extraBody: Record<string, unknown>;
  ai?: AIClient;
}

async function resolveTarget(options: LLMOptions): Promise<ResolvedTarget> {
  const ai = await getAIClient(options.userId, undefined, options.model);
  if (ai.provider === 'ollama') {
    await ensureSingleOllamaChatModel(ai.model);
    return {
      provider: 'ollama',
      model: ai.model,
      url: `${ollamaOpenAIBaseUrl()}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ollama' },
      extraBody: { keep_alive: '3m', options: { num_predict: options.maxTokens || 512 } },
      ai,
    };
  }
  return {
    provider: String(ai.provider),
    model: ai.model,
    url: `${(ai.client.baseURL || 'https://api.openai.com/v1').replace(/\/+$/, '')}/chat/completions`,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${(ai.client as unknown as { apiKey: string }).apiKey}`,
    },
    extraBody: {},
    ai,
  };
}

export async function chatCompletion(options: LLMOptions): Promise<{ text: string; provider: string; model: string }> {
  const target = await resolveTarget(options);
  const timeoutMs = options.timeoutMs || 150000;
  const { signal, cleanup } = combineSignals(timeoutMs, options.signal);
  try {
    const res = await fetch(target.url, {
      method: 'POST',
      headers: target.headers,
      signal,
      body: JSON.stringify({
        model: target.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens || 800,
        stream: false,
        ...(options.json ? { response_format: { type: 'json_object' } } : {}),
        ...target.extraBody,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`AI provider returned HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content || '';
    if (!text.trim()) throw new Error('AI provider returned an empty response');
    return { text, provider: target.provider, model: target.model };
  } finally {
    cleanup();
  }
}

export async function* streamChatCompletion(
  options: LLMOptions,
): AsyncGenerator<{ type: 'meta' | 'delta'; text: string; provider: string; model: string }> {
  const target = await resolveTarget(options);
  const timeoutMs = options.timeoutMs || 180000;
  const { signal, cleanup } = combineSignals(timeoutMs, options.signal);
  try {
    const res = await fetch(target.url, {
      method: 'POST',
      headers: target.headers,
      signal,
      body: JSON.stringify({
        model: target.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens || 650,
        stream: true,
        ...target.extraBody,
      }),
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => '');
      throw new Error(`AI provider returned HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
    }

    yield { type: 'meta', text: '', provider: target.provider, model: target.model };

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
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) yield { type: 'delta', text: delta, provider: target.provider, model: target.model };
        } catch {
          // Ignore keep-alive or partial non-JSON lines.
        }
      }
    }
  } finally {
    cleanup();
  }
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenceMatch ? fenceMatch[1] : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('AI response did not contain valid JSON');
  }
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asStringList(value: unknown, max: number, lowercase = false): string[] {
  if (!Array.isArray(value)) {
    if (typeof value === 'string' && value.trim()) {
      return value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, max).map((s) => (lowercase ? s.toLowerCase() : s));
    }
    return [];
  }
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : item && typeof item === 'object' ? asString((item as Record<string, unknown>).title || (item as Record<string, unknown>).point) : ''))
    .filter(Boolean)
    .slice(0, max)
    .map((s) => (lowercase ? s.toLowerCase() : s));
}

function normalizeLLMExtraction(raw: unknown): ExtractionResult {
  if (!raw || typeof raw !== 'object') throw new Error('AI response was not an object');
  const item = raw as Record<string, unknown>;
  const rawConcepts = Array.isArray(item.concepts) ? item.concepts : [];
  const seen = new Set<string>();
  const concepts: ExtractConcept[] = [];

  for (const entry of rawConcepts) {
    const obj = typeof entry === 'string' ? { title: entry } : (entry as Record<string, unknown> | null);
    if (!obj || typeof obj !== 'object') continue;
    const title = titleCasePhrase(asString(obj.title || obj.name)).slice(0, 160);
    if (!title) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const definition = asString(obj.definition || obj.summary).slice(0, 1200);
    let body = asString(obj.body).slice(0, 12000);
    if (!body) {
      const points = asStringList(obj.keyPoints || obj.points || obj.principles, 5);
      body = [
        '## Overview',
        '',
        definition || `Key idea: ${title}.`,
        ...(points.length ? ['', '## Key principles', '', ...points.map((p) => `- ${p}`)] : []),
      ].join('\n');
    }

    const rawImportance = typeof obj.importance === 'number' ? obj.importance : parseFloat(String(obj.importance ?? ''));
    const importance = Number.isFinite(rawImportance) ? Math.min(1, Math.max(0.1, rawImportance)) : 0.5;

    const connectionsRaw = Array.isArray(obj.connections) ? obj.connections : [];
    const connections = connectionsRaw
      .map((c) => {
        if (!c || typeof c !== 'object') return null;
        const rec = c as Record<string, unknown>;
        const from = asString(rec.from || rec.source);
        const to = asString(rec.to || rec.target);
        return from && to ? { from, to, relation: asString(rec.relation, 'related').slice(0, 60) || 'related' } : null;
      })
      .filter((c): c is { from: string; to: string; relation: string } => Boolean(c));

    concepts.push({
      title,
      type: asString(obj.type, 'concept').slice(0, 40) || 'concept',
      domain: asString(obj.domain, 'general').toLowerCase().replace(/\s+/g, '-').slice(0, 80),
      definition: definition || `A core idea related to ${title}.`,
      body,
      importance,
      tags: normalizeTags(obj.tags, [], 10),
      connections,
    });
    if (concepts.length >= 10) break;
  }

  if (!concepts.length) throw new Error('AI response contained no valid concepts');

  return {
    summary: asString(item.summary || item.overview).slice(0, 4000) || concepts[0].definition,
    keyTakeaways: asStringList(item.keyTakeaways || item.takeaways || item.keyPoints, 12),
    tags: normalizeTags(item.tags, [], 20),
    domains: asStringList(item.domains, 10, true).map((d) => d.replace(/\s+/g, '-')),
    concepts,
  };
}

export interface ExtractSourceLLMInput {
  title: string;
  type: string;
  author?: string | null;
  url?: string | null;
  content: string;
  tags?: string[];
  depth: 'standard' | 'detailed';
  existingConcepts: { title: string; domain?: string | null; summary?: string | null }[];
}

export interface ExtractSourceOutcome {
  extraction: ExtractionResult;
  modeUsed: 'ai' | 'instant';
  model: string;
  provider: string;
  notice?: string;
}

export async function extractSourceSmart(
  userId: string,
  input: ExtractSourceLLMInput,
  options: { mode?: 'ai' | 'instant'; model?: string; depth?: 'standard' | 'detailed' } = {},
): Promise<ExtractSourceOutcome> {
  const depth = options.depth || input.depth || 'standard';
  const mode = options.mode === 'instant' ? 'instant' : 'ai';

  const instantResult = () =>
    extractiveExtraction({
      title: input.title,
      type: input.type,
      content: input.content,
      tags: input.tags,
      depth,
      existingConcepts: input.existingConcepts,
    });

  if (mode === 'instant') {
    return { extraction: instantResult(), modeUsed: 'instant', model: 'extractive+embeddings', provider: 'instant' };
  }

  const run = async (): Promise<ExtractSourceOutcome> => {
    const countLabel = depth === 'detailed' ? '6 to 8' : '4 to 5';
    const maxTokens = depth === 'detailed' ? 2000 : 1400;
    const contentLimit = depth === 'detailed' ? 8500 : 6500;
    const content = input.content.slice(0, contentLimit);

    const existingList = input.existingConcepts
      .slice(0, 25)
      .map((c) => `${c.title}${c.domain ? ` (${c.domain})` : ''}`)
      .join(', ');

    const system = [
      'You extract atomic knowledge notes into a personal wiki. Respond with ONE valid JSON object only.',
      `Extract ${countLabel} distinct, specific concepts grounded in the source (not generic buzzwords).`,
      'Keep titles concise (2-7 words, Title Case). Reuse an existing concept title verbatim when the source discusses an existing concept.',
      'Each concept body must be markdown under 110 words using ## Key principles (3 bullets) and ## Applications (2 bullets).',
      'Write natural-case full sentences for summary and keyTakeaways (do not lowercase them).',
      'Use lowercase kebab-case for tags. importance is between 0.3 and 1.0.',
    ].join('\n');

    const user = [
      `Source title: ${input.title}`,
      `Type: ${input.type} | Author: ${input.author || 'Unknown'}`,
      input.tags?.length ? `Tags: ${input.tags.join(', ')}` : '',
      `Existing wiki titles (reuse exact title if same idea): ${existingList || 'none yet'}`,
      '',
      'SOURCE CONTENT:',
      content,
      '',
      'Return ONLY this JSON structure:',
      '{"summary":"2-3 sentence natural-case summary","keyTakeaways":["5-7 specific takeaways"],"tags":["tag1","tag2"],"domains":["domain"],"concepts":[{"title":"Concept Title","type":"concept","domain":"domain","definition":"1-2 sentence definition","body":"## Key principles\\n- ...\\n\\n## Applications\\n- ...","importance":0.7,"tags":["tag"],"connections":[{"from":"Concept A","to":"Concept B","relation":"related"}]}]}',
    ].filter(Boolean).join('\n');

    let ai: AIClient;
    try {
      ai = await getAIClient(userId, undefined, options.model);
    } catch (error) {
      return {
        extraction: instantResult(),
        modeUsed: 'instant',
        model: 'extractive+embeddings',
        provider: 'instant',
        notice: `No LLM available (${error instanceof Error ? error.message : 'not configured'}) — used instant semantic extraction.`,
      };
    }

    try {
      const result = await chatCompletion({
        userId,
        model: ai.provider === 'ollama' ? options.model || ai.model : undefined,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.2,
        maxTokens,
        json: ai.provider !== 'huggingface',
        timeoutMs: 170000,
      });
      const extraction = normalizeLLMExtraction(extractJsonObject(result.text));
      if (!extraction.keyTakeaways.length) {
        extraction.keyTakeaways = instantResult().keyTakeaways.slice(0, 5);
      }
      return { extraction, modeUsed: 'ai', model: result.model, provider: result.provider };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'LLM error';
      return {
        extraction: instantResult(),
        modeUsed: 'instant',
        model: 'extractive+embeddings',
        provider: 'instant',
        notice: `AI model unavailable or slow (${reason.slice(0, 140)}) — completed with instant semantic extraction.`,
      };
    }
  };

  return withLLMQueue(run);
}
