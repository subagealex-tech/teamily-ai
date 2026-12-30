import crypto from 'node:crypto';
import { getOllamaBaseUrl } from '@/lib/ai-client';
import { prisma } from '@/lib/prisma';
import { tokenizeWords } from './nlp';

const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || 'all-minilm:l6-v2';
const cache = new Map<string, number[]>();
const MAX_CACHE = 8000;
const TEXT_LIMIT = 950; // all-minilm context window is 256 tokens in Ollama.

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

export function toVector(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (typeof value[0] !== 'number') return null;
  return value as number[];
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function clipEmbedText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, TEXT_LIMIT);
}

/** Batch embed texts via local Ollama all-minilm. Never throws — returns null on failure. */
export async function embedTexts(texts: string[]): Promise<(number[] | null)[]> {
  const results: (number[] | null)[] = new Array(texts.length).fill(null);
  const toFetch: { index: number; text: string; hash: string }[] = [];

  texts.forEach((raw, index) => {
    const text = clipEmbedText(raw);
    if (!text) return;
    const hash = hashText(text);
    const cached = cache.get(hash);
    if (cached) {
      results[index] = cached;
    } else {
      toFetch.push({ index, text, hash });
    }
  });

  for (let start = 0; start < toFetch.length; start += 32) {
    const batch = toFetch.slice(start, start + 32);
    try {
      const res = await fetch(`${getOllamaBaseUrl()}/api/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: EMBED_MODEL, input: batch.map((b) => b.text), keep_alive: '15m' }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { embeddings?: number[][] };
      const vectors = data.embeddings || [];
      batch.forEach((item, i) => {
        const vec = vectors[i];
        if (Array.isArray(vec) && vec.length) {
          results[item.index] = vec;
          cache.set(item.hash, vec);
        }
      });
    } catch {
      // Leave nulls so callers can fall back to keyword scoring.
    }
  }

  if (cache.size > MAX_CACHE) {
    const keys = [...cache.keys()].slice(0, Math.floor(MAX_CACHE / 2));
    keys.forEach((k) => cache.delete(k));
  }

  return results;
}

export async function embedOne(text: string): Promise<number[] | null> {
  const [vec] = await embedTexts([text]);
  return vec || null;
}

export function conceptEmbedText(c: { title: string; definition?: string | null; summary?: string | null; body?: string | null; tags?: string[] }): string {
  return clipEmbedText(`${c.title}. ${c.tags?.length ? c.tags.join(', ') + '. ' : ''}${c.definition || c.summary || ''} ${(c.body || '').slice(0, 550)}`);
}

export function sourceEmbedText(s: { title: string; author?: string | null; summary?: string | null; content?: string | null; tags?: string[] }): string {
  return clipEmbedText(`${s.title}. ${s.author ? s.author + '. ' : ''}${s.tags?.length ? s.tags.join(', ') + '. ' : ''}${s.summary || ''} ${(s.content || '').slice(0, 550)}`);
}

export function keywordMatchScore(query: string, text: string): number {
  const qTokens = new Set(tokenizeWords(query));
  if (!qTokens.size) return 0;
  const lower = text.toLowerCase();
  let hits = 0;
  for (const t of qTokens) {
    if (lower.includes(t)) hits++;
  }
  return hits / qTokens.size;
}

/** Ensure DB-cached embeddings exist for concepts; persists newly computed ones in background. */
export async function ensureConceptEmbeddings<T extends { id: string; title: string; definition: string | null; summary: string | null; body: string | null; tags: string[]; embedding?: unknown }>(
  items: T[],
): Promise<Map<string, number[]>> {
  const map = new Map<string, number[]>();
  const missing: { id: string; text: string }[] = [];

  for (const item of items) {
    const existing = toVector(item.embedding);
    if (existing) map.set(item.id, existing);
    else missing.push({ id: item.id, text: conceptEmbedText(item) });
  }

  if (missing.length) {
    const vectors = await embedTexts(missing.map((m) => m.text));
    const updates: Promise<unknown>[] = [];
    missing.forEach((m, i) => {
      const vec = vectors[i];
      if (vec) {
        map.set(m.id, vec);
        updates.push(
          prisma.secondBrainConcept.update({ where: { id: m.id }, data: { embedding: vec } }).catch(() => null),
        );
      }
    });
    if (updates.length) await Promise.all(updates);
  }

  return map;
}

export async function ensureSourceEmbeddings<T extends { id: string; title: string; summary: string | null; content?: string | null; tags: string[]; author?: string | null; embedding?: unknown }>(
  items: T[],
): Promise<Map<string, number[]>> {
  const map = new Map<string, number[]>();
  const missing: { id: string; text: string }[] = [];

  for (const item of items) {
    const existing = toVector(item.embedding);
    if (existing) map.set(item.id, existing);
    else missing.push({ id: item.id, text: sourceEmbedText({ ...item, content: (item as { content?: string }).content || '' }) });
  }

  if (missing.length) {
    const vectors = await embedTexts(missing.map((m) => m.text));
    const updates: Promise<unknown>[] = [];
    missing.forEach((m, i) => {
      const vec = vectors[i];
      if (vec) {
        map.set(m.id, vec);
        updates.push(
          prisma.secondBrainSource.update({ where: { id: m.id }, data: { embedding: vec } }).catch(() => null),
        );
      }
    });
    if (updates.length) await Promise.all(updates);
  }

  return map;
}
