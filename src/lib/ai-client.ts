import OpenAI from 'openai';
import { prisma } from './prisma';

export function getOllamaBaseUrl(): string {
  const raw = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  return raw.replace(/\/+$/, '').replace(/\/v1$/, '');
}

export function ollamaOpenAIBaseUrl(): string {
  return `${getOllamaBaseUrl()}/v1`;
}

export type ProviderId = 'groq' | 'openrouter' | 'together' | 'openai' | 'huggingface' | 'ollama';

const PROVIDERS: Record<ProviderId, { baseURL?: string; candidates: string[] }> = {
  groq: {
    baseURL: 'https://api.groq.com/openai/v1',
    candidates: [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
    ],
  },
  openrouter: {
    baseURL: 'https://openrouter.ai/api/v1',
    candidates: [
      'meta-llama/llama-3.1-8b-instruct:free',
      'google/gemma-2-9b-it:free',
      'mistralai/mistral-7b-instruct:free',
      'microsoft/phi-3-mini-128k-instruct:free',
      'openai/gpt-4o-mini',
    ],
  },
  together: {
    baseURL: 'https://api.together.xyz/v1',
    candidates: ['meta-llama/Llama-3.3-70B-Instruct-Turbo-Free', 'meta-llama/Llama-3-70b-chat-hf', 'mistralai/Mixtral-8x7B-Instruct-v0.1'],
  },
  openai: {
    candidates: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
  },
  huggingface: {
    baseURL: 'https://router.huggingface.co/v1',
    candidates: ['meta-llama/Llama-3.1-8B-Instruct', 'mistralai/Mistral-7B-Instruct-v0.3'],
  },
  ollama: {
    get baseURL() {
      return ollamaOpenAIBaseUrl();
    },
    candidates: ['llama3.2:1b', 'qwen2.5:3b', 'llama3.2:3b', 'llama3.2', 'qwen2.5', 'llama3.1', 'mistral', 'gemma2', 'phi3'],
  },
};

const PRIORITY: ProviderId[] = ['groq', 'openrouter', 'together', 'openai', 'huggingface', 'ollama'];

const modelCache = new Map<string, { models: string[]; expires: number }>();
const MODEL_CACHE_TTL = 10 * 60 * 1000;

export interface AIClient {
  client: OpenAI;
  model: string;
  provider: ProviderId | 'env';
}

export interface AIProviderCredentials {
  provider: ProviderId | 'env';
  apiKey: string;
  baseURL?: string;
}

/** Resolve the user's configured AI provider credentials for non-chat endpoints (TTS/STT). */
export async function getAIProviderCredentials(userId?: string): Promise<AIProviderCredentials | null> {
  if (userId) {
    try {
      const keys = await prisma.apiKey.findMany({ where: { userId, isActive: true } });
      const byProvider = new Map<string, string>();
      for (const k of keys) byProvider.set(k.provider.toLowerCase(), k.keyValue);
      for (const provider of PRIORITY) {
        if (provider === 'ollama') continue;
        const value = byProvider.get(provider);
        if (isUsableKey(value)) {
          return { provider, apiKey: value!.trim(), baseURL: PROVIDERS[provider].baseURL };
        }
      }
    } catch (err) {
      console.error('Failed to load AI provider credentials:', err);
    }
  }
  if (isUsableKey(process.env.OPENAI_API_KEY)) {
    return {
      provider: 'env',
      apiKey: process.env.OPENAI_API_KEY!.trim(),
      baseURL: process.env.OPENAI_BASE_URL || undefined,
    };
  }
  return null;
}

function isUsableKey(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim();
  if (!v || v === '••••••••') return false;
  if (/^your[-_]/i.test(v) || v.includes('example') || v === 'not-required') return false;
  return true;
}

function isChatModel(id: string): boolean {
  const lower = id.toLowerCase();
  return !/(whisper|tts|orpheus|guard|safeguard|embed|moderation|dall-e|image|realtime|audio)/.test(lower);
}

async function listAvailableModels(client: OpenAI, cacheKey: string): Promise<string[]> {
  const cached = modelCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.models;
  try {
    const list = await client.models.list();
    const models = (list.data || [])
      .map(m => m.id)
      .filter(isChatModel);
    if (models.length > 0) {
      modelCache.set(cacheKey, { models, expires: Date.now() + MODEL_CACHE_TTL });
    }
    return models;
  } catch (err) {
    console.warn('Could not discover provider models:', err instanceof Error ? err.message : err);
    return [];
  }
}

function chooseModel(
  available: string[],
  candidates: string[],
  preferredModel?: string,
  agentModel?: string
): string {
  const matches = (m?: string) => {
    if (!m || available.length === 0) return undefined;
    if (available.includes(m)) return m;
    // Match base model names (e.g. "qwen2.5" -> "qwen2.5:3b") when an exact tag isn't present.
    const byBase = available.find((item) => item === m || item.startsWith(`${m}:`));
    return byBase;
  };

  const pref = matches(preferredModel) || (available.length === 0 ? preferredModel : undefined);
  if (pref) return pref;
  const agent = matches(agentModel);
  if (agent) return agent;
  for (const c of candidates) {
    const hit = matches(c);
    if (hit) return hit;
  }
  if (available.length > 0) return available[0];
  return preferredModel || candidates[0] || 'gpt-4o-mini';
}

export async function getAIClient(userId?: string, agentModel?: string, preferredModel?: string): Promise<AIClient> {
  let selectedProvider: ProviderId | null = null;
  let selectedKey = '';

  if (userId) {
    try {
      const keys = await prisma.apiKey.findMany({ where: { userId, isActive: true } });
      const byProvider = new Map<string, string>();
      for (const k of keys) byProvider.set(k.provider.toLowerCase(), k.keyValue);

      for (const provider of PRIORITY) {
        const value = byProvider.get(provider);
        if (provider === 'ollama') {
          if (byProvider.has('ollama')) {
            selectedProvider = provider;
            selectedKey = 'ollama';
            break;
          }
          continue;
        }
        if (isUsableKey(value)) {
          selectedProvider = provider;
          selectedKey = value!;
          break;
        }
      }
    } catch (err) {
      console.error('Failed to load user provider keys:', err);
    }
  }

  if (selectedProvider) {
    const spec = PROVIDERS[selectedProvider];
    const baseURL = selectedProvider === 'ollama' ? ollamaOpenAIBaseUrl() : spec.baseURL;
    const client = new OpenAI({
      apiKey: selectedKey,
      ...(baseURL ? { baseURL } : {}),
      timeout: 120000,
    });
    const cacheKey = `${selectedProvider}:${baseURL || selectedKey.slice(-8)}`;
    const available = await listAvailableModels(client, cacheKey);
    const model = chooseModel(
      available,
      spec.candidates,
      preferredModel || (selectedProvider === 'ollama' ? process.env.OLLAMA_MODEL : undefined),
      selectedProvider === 'openai' ? agentModel : undefined,
    );
    return { client, model, provider: selectedProvider };
  }

  const envKey = process.env.OPENAI_API_KEY;
  if (!isUsableKey(envKey)) {
    // Fall back to a locally running Ollama instance so AI works out of the box without API keys.
    const ollamaClient = new OpenAI({ apiKey: 'ollama', baseURL: ollamaOpenAIBaseUrl(), timeout: 5000 });
    const localModels = await listAvailableModels(ollamaClient, `ollama-local:${ollamaOpenAIBaseUrl()}`);
    if (localModels.length > 0) {
      const model = chooseModel(
        localModels,
        PROVIDERS.ollama.candidates,
        preferredModel || process.env.OLLAMA_MODEL,
      );
      return { client: ollamaClient, model, provider: 'ollama' };
    }
    throw new Error('No AI provider available. Start Ollama locally (http://localhost:11434) or add a provider key in Settings → AI Providers.');
  }

  const client = new OpenAI({
    apiKey: envKey,
    ...(process.env.OPENAI_BASE_URL ? { baseURL: process.env.OPENAI_BASE_URL } : {}),
  });
  const available = await listAvailableModels(client, `env:${(envKey || '').slice(-8)}`);
  const model = chooseModel(
    available,
    ['gpt-4o-mini', 'gpt-4o'],
    preferredModel,
    process.env.OPENAI_MODEL || agentModel
  );
  return { client, model, provider: 'env' };
}
