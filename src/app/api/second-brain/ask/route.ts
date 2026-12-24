import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getAIClient } from '@/lib/ai-client';
import { logEvent } from '@/lib/second-brain/service';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were', 'how', 'why',
  'what', 'when', 'where', 'who', 'can', 'could', 'should', 'would', 'about', 'into',
  'your', 'explain', 'give', 'relate', 'related', 'everything', 'thing', 'things',
]);

function tokenize(question: string): string[] {
  return [...new Set(
    (question.toLowerCase().match(/[a-z0-9]+/g) || []).filter((token) => token.length > 2 && !STOPWORDS.has(token)),
  )];
}

function scoreConcept(concept: {
  title: string;
  definition: string | null;
  body: string | null;
  summary: string | null;
  domain: string | null;
  tags: string[];
}, tokens: string[]): number {
  const title = concept.title.toLowerCase();
  const domain = (concept.domain || '').toLowerCase();
  const tags = concept.tags.map((tag) => tag.toLowerCase()).join(' ');
  const definition = (concept.definition || '').toLowerCase();
  const body = (concept.body || '').slice(0, 6000).toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (title.includes(token)) score += 10;
    if (domain === token) score += 6;
    if (tags.split(/\s+/).includes(token)) score += 6;
    if (definition.includes(token)) score += 3;
    if (body.includes(token)) score += 1;
  }
  return score;
}

function scoreSource(source: {
  title: string;
  summary: string | null;
  keyTakeaways: string | null;
  type: string;
  author: string | null;
  tags: string[];
}, tokens: string[]): number {
  const title = source.title.toLowerCase();
  const summary = (source.summary || '').toLowerCase();
  const takeaways = (source.keyTakeaways || '').toLowerCase();
  const tags = source.tags.join(' ').toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (title.includes(token)) score += 10;
    if (tags.split(/\s+/).includes(token)) score += 6;
    if (summary.includes(token)) score += 3;
    if (takeaways.includes(token)) score += 2;
  }
  return score;
}

function buildContext(concepts: { id: string; title: string; domain: string | null; tags: string[]; definition: string | null; body: string | null }[], sources: { id: string; title: string; type: string; author: string | null; url: string | null; summary: string | null; keyTakeaways: string | null; tags: string[] }[]) {
  const conceptBlocks = concepts.map((concept) => [
    `### ${concept.title}`,
    `Domain: ${concept.domain || 'general'} · Tags: ${concept.tags.join(', ') || 'none'}`,
    `Definition: ${concept.definition || concept.body?.slice(0, 500) || 'No definition'}`,
    '',
    (concept.body || '').slice(0, 6000),
  ].join('\n'));

  const sourceBlocks = sources.map((source) => [
    `### ${source.title} (${source.type})${source.author ? ` — ${source.author}` : ''}`,
    source.url ? `URL: ${source.url}` : null,
    `Summary: ${source.summary || 'No summary'}`,
    source.keyTakeaways ? `Key takeaways:\n${source.keyTakeaways}` : null,
    `Tags: ${source.tags.join(', ') || 'none'}`,
  ].filter((line): line is string => !!line).join('\n'));

  return [`# Concepts`, '', conceptBlocks.join('\n\n'), '', `# Sources`, '', sourceBlocks.join('\n\n')].join('\n').slice(0, 40000);
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as any;
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    if (question.length > 2000) return NextResponse.json({ error: 'Question is too long' }, { status: 400 });

    const tokens = tokenize(question);
    const [concepts, sources] = await Promise.all([
      prisma.secondBrainConcept.findMany({ where: { userId: user.id }, take: 250 }),
      prisma.secondBrainSource.findMany({
        where: { userId: user.id },
        take: 150,
        select: { id: true, title: true, type: true, author: true, url: true, summary: true, keyTakeaways: true, tags: true },
      }),
    ]);

    const rankedConcepts = concepts
      .map((concept) => ({ concept, score: scoreConcept(concept, tokens) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((entry) => entry.concept);

    const rankedSources = sources
      .map((source) => ({ source, score: scoreSource(source, tokens) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((entry) => entry.source);

    const bestScore = Math.max(0, ...concepts.map((concept) => scoreConcept(concept, tokens)), ...sources.map((source) => scoreSource(source, tokens)));

    if (!tokens.length || bestScore === 0) {
      const answer = `I don't have any notes in your second brain that match "${question}". Try a more specific question, or ingest a source (book, article, note) first.`;
      await logEvent(user.id, 'query', `Asked: ${question}`, 'No relevant context found');
      return NextResponse.json({ answer, concepts: [], sources: [], usedConcepts: 0, usedSources: 0 });
    }

    const context = buildContext(rankedConcepts, rankedSources);
    const ai = await getAIClient(user.id);
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      temperature: 0.4,
      max_tokens: 1800,
      messages: [
        {
          role: 'system',
          content: `You are the user's second brain. Answer using ONLY the supplied context. Cite concepts as [[Concept Title]] and sources as [Source Title](URL) when a URL exists, otherwise [[Source Title]]. If the context does not contain the answer, say plainly that it is not in the second brain and suggest what to add. Be concise but substantive, using short sections or bullets where helpful. Do not use outside knowledge.`,
        },
        { role: 'user', content: `Question: ${question}\n\nContext:\n${context}` },
      ],
    });

    const answer = completion.choices?.[0]?.message?.content?.trim() || 'I could not generate an answer from your second brain.';
    await logEvent(user.id, 'query', `Asked: ${question}`, `Used ${rankedConcepts.length} concepts and ${rankedSources.length} sources`);

    return NextResponse.json({
      answer,
      concepts: rankedConcepts.map((concept) => ({ id: concept.id, title: concept.title, domain: concept.domain, tags: concept.tags, importance: concept.importance })),
      sources: rankedSources.map((source) => ({ id: source.id, title: source.title, type: source.type, author: source.author, url: source.url, summary: source.summary })),
      usedConcepts: rankedConcepts.length,
      usedSources: rankedSources.length,
    });
  } catch (error) {
    console.error('Second brain ask error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}