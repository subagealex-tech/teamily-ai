import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent } from '@/lib/second-brain/service';
import { chatCompletion, streamChatCompletion } from '@/lib/second-brain/llm';
import { embedOne, cosineSimilarity, toVector, ensureConceptEmbeddings, ensureSourceEmbeddings, keywordMatchScore } from '@/lib/second-brain/embeddings';
import { extractiveAnswer } from '@/lib/second-brain/nlp';

export const maxDuration = 300;

interface RetrievedConcept {
  id: string;
  title: string;
  type: string;
  domain: string | null;
  tags: string[];
  definition: string | null;
  body: string | null;
  summary: string | null;
  relevance: number;
  score: number;
}

interface RetrievedSource {
  id: string;
  title: string;
  type: string;
  author: string | null;
  url: string | null;
  summary: string | null;
  keyTakeaways: string | null;
  tags: string[];
  relevance: number;
  score: number;
}

async function retrieveContext(
  userId: string,
  question: string,
  scope: 'all' | 'concepts' | 'sources',
  conceptLimit = 8,
  sourceLimit = 4,
): Promise<{ concepts: RetrievedConcept[]; sources: RetrievedSource[] }> {
  const [conceptRows, sourceRows, links, queryVector] = await Promise.all([
    scope === 'sources'
      ? Promise.resolve([])
      : prisma.secondBrainConcept.findMany({
          where: { userId },
          orderBy: { updatedAt: 'desc' },
          take: 1000,
        }),
    scope === 'concepts'
      ? Promise.resolve([])
      : prisma.secondBrainSource.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 500,
          select: {
            id: true, title: true, type: true, author: true, url: true, summary: true, keyTakeaways: true,
            tags: true, domains: true, status: true, content: true, embedding: true,
          },
        }),
    prisma.secondBrainLink.findMany({ where: { userId }, select: { sourceType: true, sourceId: true, targetType: true, targetId: true } }),
    embedOne(question),
  ]);

  const conceptVectors = await ensureConceptEmbeddings(conceptRows);
  const sourceVectors = await ensureSourceEmbeddings(sourceRows);

  const semScore = (vec?: number[] | null) => {
    if (!queryVector || !vec) return null;
    const sim = cosineSimilarity(queryVector, vec);
    return Math.min(1, Math.max(0, (sim - 0.15) / 0.65));
  };

  const rawConcepts = conceptRows.map((c) => {
    const kw = Math.min(1, keywordMatchScore(question, `${c.title} ${c.title} ${c.title} ${c.tags.join(' ')} ${c.domain || ''} ${c.definition || ''} ${(c.body || '').slice(0, 5000)}`));
    const sem = semScore(conceptVectors.get(c.id));
    const score = sem !== null ? 0.68 * sem + 0.32 * kw : kw;
    return { c, score };
  });
  rawConcepts.sort((a, b) => b.score - a.score);

  // 1-hop graph expansion: give a small boost to concepts directly linked to strong hits.
  const topIds = new Set(rawConcepts.filter((x) => x.score > 0.12).slice(0, 4).map((x) => x.c.id));
  const neighborIds = new Map<string, number>();
  if (topIds.size) {
    for (const l of links) {
      if (l.sourceType === 'CONCEPT' && l.targetType === 'CONCEPT') {
        if (topIds.has(l.sourceId) && !topIds.has(l.targetId)) neighborIds.set(l.targetId, (neighborIds.get(l.targetId) || 0) + 0.05);
        if (topIds.has(l.targetId) && !topIds.has(l.sourceId)) neighborIds.set(l.sourceId, (neighborIds.get(l.sourceId) || 0) + 0.05);
      }
    }
  }

  const finalConcepts = rawConcepts
    .map(({ c, score }) => ({ c, score: Math.min(1, score + (neighborIds.get(c.id) || 0)) }))
    .sort((a, b) => b.score - a.score)
    .filter((x) => x.score > 0.04)
    .slice(0, conceptLimit)
    .map(({ c, score }) => ({
      id: c.id,
      title: c.title,
      type: c.type,
      domain: c.domain,
      tags: c.tags,
      definition: c.definition,
      body: c.body,
      summary: c.summary,
      relevance: Math.min(100, Math.round((score / 0.6) * 100)),
      score,
    }));

  const rawSources = sourceRows.map((s) => {
    const kw = Math.min(1, keywordMatchScore(question, `${s.title} ${s.title} ${s.author || ''} ${s.tags.join(' ')} ${(s.summary || '')} ${(s.keyTakeaways || '')} ${(s.content || '').slice(0, 4000)}`));
    const sem = semScore(sourceVectors.get(s.id));
    const score = sem !== null ? 0.68 * sem + 0.32 * kw : kw;
    return { s, score };
  });
  rawSources.sort((a, b) => b.score - a.score);

  const finalSources = rawSources
    .filter((x) => x.score > 0.04)
    .slice(0, sourceLimit)
    .map(({ s, score }) => ({
      id: s.id,
      title: s.title,
      type: s.type,
      author: s.author,
      url: s.url,
      summary: s.summary,
      keyTakeaways: s.keyTakeaways,
      tags: s.tags,
      relevance: Math.min(100, Math.round((score / 0.6) * 100)),
      score,
    }));

  return { concepts: finalConcepts, sources: finalSources };
}

function buildLLMContext(concepts: RetrievedConcept[], sources: RetrievedSource[]): string {
  const blocks: string[] = [];
  let budget = 7000;

  for (const c of concepts.slice(0, 6)) {
    const block = `### CONCEPT: ${c.title}${c.domain ? ` (${c.domain})` : ''}\nDefinition: ${c.definition || c.summary || ''}\nDetails:\n${(c.body || '').slice(0, 850)}`;
    if (budget - block.length < 0) break;
    blocks.push(block);
    budget -= block.length;
  }

  for (const s of sources.slice(0, 3)) {
    const block = `### SOURCE: ${s.title} (${s.type}${s.author ? `, ${s.author}` : ''})\nSummary: ${s.summary || 'None'}\nTakeaways: ${(s.keyTakeaways || '').slice(0, 700)}`;
    if (budget - block.length < 0) break;
    blocks.push(block);
    budget -= block.length;
  }

  return blocks.join('\n\n---\n\n') || '(No matching notes in the vault)';
}

const ASK_SYSTEM_PROMPT = `You are the user's personal Second Brain assistant. Answer the user's question by synthesizing their knowledge vault notes provided below.

Rules:
- Ground your answer in the provided concepts and sources. Use clear markdown (short intro, ### subheadings or bold lead-ins, concise bullet points).
- Cite notes inline using exact titles in double brackets, e.g. [[Spaced Repetition]] for concepts and sources you used.
- Connect ideas across notes when relevant ("This connects to [[X]] because...").
- Be concise and practical (around 250-400 words unless asked for depth). No filler.
- If the vault notes don't contain enough information to answer, say so briefly in one sentence, then either answer from general knowledge clearly labeled as outside the vault or suggest what to ingest.
- Never invent [[Citations]] for notes that are not in the provided context.`;

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) return NextResponse.json({ error: 'Question is required' }, { status: 400 });

    const scope = body?.scope === 'concepts' || body?.scope === 'sources' ? body.scope : 'all';
    const mode = body?.mode === 'instant' ? 'instant' : 'ai';
    const stream = body?.stream !== false;
    const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : undefined;
    const history = Array.isArray(body?.history)
      ? (body.history as { role?: unknown; content?: unknown }[])
          .filter((h) => (h?.role === 'user' || h?.role === 'assistant') && typeof h?.content === 'string')
          .slice(-6)
          .map((h) => ({ role: h.role as 'user' | 'assistant', content: String(h.content).slice(0, 1600) }))
      : [];

    const { concepts, sources } = await retrieveContext(user.id, question, scope);
    const instantAnswer = extractiveAnswer(question, concepts, sources);

    if (!stream) {
      if (mode === 'instant') {
        return NextResponse.json({ answer: instantAnswer, concepts, sources, provider: 'instant', model: 'extractive+embeddings', modeUsed: 'instant' });
      }
      try {
        const messages = [
          { role: 'system' as const, content: ASK_SYSTEM_PROMPT },
          ...history,
          { role: 'user' as const, content: `VAULT CONTEXT:\n${buildLLMContext(concepts, sources)}\n\n---\nUSER QUESTION: ${question}` },
        ];
        const result = await chatCompletion({ userId: user.id, messages, model, temperature: 0.3, maxTokens: 650, timeoutMs: 170000 });
        await logEvent(user.id, 'query', `Asked: ${question.slice(0, 100)}`, `${concepts.length} concepts, ${sources.length} sources · ${result.model}`).catch(() => null);
        return NextResponse.json({ answer: result.text, concepts, sources, provider: result.provider, model: result.model, modeUsed: 'ai' });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'LLM unavailable';
        return NextResponse.json({
          answer: `${instantAnswer}\n\n> *Note: Local LLM was unavailable (${message.slice(0, 120)}), so this answer uses instant semantic synthesis.*`,
          concepts,
          sources,
          provider: 'instant',
          model: 'extractive+embeddings',
          modeUsed: 'instant',
        });
      }
    }

    const encoder = new TextEncoder();
    const writable = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const send = (obj: Record<string, unknown>) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
          } catch {
            closed = true;
          }
        };

        send({ type: 'meta', concepts, sources, mode: mode === 'ai' ? 'ai' : 'instant' });

        if (mode === 'instant') {
          send({ type: 'delta', text: instantAnswer });
          send({ type: 'done', provider: 'instant', model: 'extractive+embeddings', modeUsed: 'instant' });
          controller.close();
          logEvent(user.id, 'query', `Asked: ${question.slice(0, 100)}`, `${concepts.length} concepts, ${sources.length} sources · instant`).catch(() => null);
          return;
        }

        let emittedAny = false;
        let provider = 'ollama';
        let usedModel = model || '';
        const contextBlock = buildLLMContext(concepts, sources);
        const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
          { role: 'system', content: ASK_SYSTEM_PROMPT },
          ...history,
          { role: 'user', content: `VAULT CONTEXT:\n${contextBlock}\n\n---\nUSER QUESTION: ${question}` },
        ];

        try {
          const gen = streamChatCompletion({
            userId: user.id,
            messages,
            model,
            temperature: 0.3,
            maxTokens: 650,
            timeoutMs: 180000,
            signal: request.signal,
          });
          for await (const part of gen) {
            if (request.signal.aborted || closed) break;
            if (part.type === 'meta') {
              provider = part.provider;
              usedModel = part.model;
              send({ type: 'provider', provider: part.provider, model: part.model });
            } else if (part.text) {
              emittedAny = true;
              send({ type: 'delta', text: part.text });
            }
          }
          if (!emittedAny && !request.signal.aborted) {
            throw new Error('Model returned an empty answer');
          }
          if (!request.signal.aborted && !closed) {
            send({ type: 'done', provider, model: usedModel, modeUsed: 'ai' });
            logEvent(user.id, 'query', `Asked: ${question.slice(0, 100)}`, `${concepts.length} concepts, ${sources.length} sources · ${usedModel}`).catch(() => null);
          }
        } catch (error) {
          if (request.signal.aborted) {
            closed = true;
            return;
          }
          const reason = error instanceof Error ? error.message : 'LLM error';
          if (!emittedAny) {
            send({ type: 'fallback', notice: `LLM unavailable (${reason.slice(0, 110)}) — showing instant semantic synthesis.` });
            send({ type: 'delta', text: instantAnswer });
            send({ type: 'done', provider: 'instant', model: 'extractive+embeddings', modeUsed: 'instant' });
            logEvent(user.id, 'query', `Asked: ${question.slice(0, 100)}`, `Instant fallback · ${reason.slice(0, 80)}`).catch(() => null);
          } else {
            send({ type: 'delta', text: '\n\n*[Generation interrupted — partial answer above.]*' });
            send({ type: 'done', provider, model: usedModel, modeUsed: 'ai', interrupted: true });
          }
        } finally {
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // Already closed by client abort
            }
          }
        }
      },
    });

    return new Response(writable, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Ask route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
