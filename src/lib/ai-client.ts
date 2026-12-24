import OpenAI from 'openai';
import { prisma } from './prisma';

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
    baseURL: 'http://localhost:11434/v1',
    candidates: ['llama3.1', 'mistral', 'codellama', 'phi3', 'gemma2'],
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
  const valid = (m?: string) => !!m && (available.length === 0 || available.includes(m));

  if (valid(preferredModel)) return preferredModel!;
  if (valid(agentModel)) return agentModel!;
  for (const c of candidates) {
    if (valid(c)) return c;
  }
  if (available.length > 0) return available[0];
  return candidates[0] || 'gpt-4o-mini';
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
    const client = new OpenAI({
      apiKey: selectedKey,
      ...(spec.baseURL ? { baseURL: spec.baseURL } : {}),
    });
    const cacheKey = `${selectedProvider}:${selectedKey.slice(-8)}`;
    const available = await listAvailableModels(client, cacheKey);
    const model = chooseModel(available, spec.candidates, preferredModel, selectedProvider === 'openai' ? agentModel : undefined);
    return { client, model, provider: selectedProvider };
  }

  const envKey = process.env.OPENAI_API_KEY;
  if (!isUsableKey(envKey)) {
    throw new Error('No AI provider key configured. Add a free provider key (e.g. Groq or OpenRouter) in Settings → AI Providers.');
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
