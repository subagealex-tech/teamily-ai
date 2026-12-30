import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { embedOne, embedTexts, cosineSimilarity, ensureConceptEmbeddings, ensureSourceEmbeddings, keywordMatchScore } from '@/lib/second-brain/embeddings';
import { normalizeTitle } from '@/lib/second-brain/ai';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').trim();
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '24', 10) || 24));
    const semantic = url.searchParams.get('semantic') !== '0';

    if (!q) {
      const [concepts, sources] = await Promise.all([
        prisma.secondBrainConcept.findMany({ where: { userId: user.id }, orderBy: { updatedAt: 'desc' }, take: 8, select: { id: true, title: true, definition: true, domain: true, tags: true, type: true } }),
        prisma.secondBrainSource.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, title: true, summary: true, type: true, status: true, tags: true } }),
      ]);
      return NextResponse.json({
        query: q,
        results: [
          ...concepts.map((c) => ({ kind: 'concept', id: c.id, title: c.title, snippet: c.definition || '', domain: c.domain, tags: c.tags, score: 1 })),
          ...sources.map((s) => ({ kind: 'source', id: s.id, title: s.title, snippet: s.summary || '', type: s.type, tags: s.tags, score: 1 })),
        ].slice(0, limit),
      });
    }

    const [conceptRows, sourceRows, paraRows, queryVec] = await Promise.all([
      prisma.secondBrainConcept.findMany({
        where: { userId: user.id },
        take: 1500,
        select: { id: true, title: true, definition: true, body: true, summary: true, domain: true, tags: true, type: true, embedding: true },
      }),
      prisma.secondBrainSource.findMany({
        where: { userId: user.id },
        take: 800,
        select: { id: true, title: true, summary: true, content: true, type: true, status: true, tags: true, domains: true, author: true, embedding: true },
      }),
      prisma.paraNote.findMany({
        where: { userId: user.id },
        take: 800,
        orderBy: { updatedAt: 'desc' },
        select: { id: true, title: true, content: true, summary: true, category: true, tags: true },
      }),
      semantic ? embedOne(q) : Promise.resolve(null),
    ]);

    const [conceptVecs, sourceVecs, paraVecs] = await Promise.all([
      ensureConceptEmbeddings(conceptRows),
      ensureSourceEmbeddings(sourceRows),
      embedTexts(paraRows.map((p) => `${p.title}. ${p.tags.join(', ')}. ${(p.summary || p.content).slice(0, 600)}`)),
    ]);

    const normalizedQ = normalizeTitle(q);
    type Hit = { kind: 'concept' | 'source' | 'para'; id: string; title: string; snippet: string; domain?: string | null; category?: string; type?: string; tags: string[]; score: number; exact: boolean };

    const hits: Hit[] = [];

    for (const c of conceptRows) {
      const kw = keywordMatchScore(q, `${c.title} ${c.title} ${c.tags.join(' ')} ${c.domain || ''} ${c.definition || ''} ${(c.body || '').slice(0, 2000)}`);
      const sem = queryVec && conceptVecs.get(c.id) ? cosineSimilarity(queryVec, conceptVecs.get(c.id)!) : null;
      const semNorm = sem !== null ? Math.min(1, Math.max(0, (sem - 0.15) / 0.65)) : null;
      const exact = normalizeTitle(c.title) === normalizedQ || normalizeTitle(c.title).includes(normalizedQ);
      const score = (semNorm !== null ? 0.68 * semNorm + 0.32 * kw : kw) + (exact ? 0.5 : 0);
      if (score > 0.08) {
        hits.push({
          kind: 'concept', id: c.id, title: c.title, snippet: (c.definition || c.summary || '').slice(0, 180),
          domain: c.domain, type: c.type, tags: c.tags, score, exact,
        });
      }
    }

    for (const s of sourceRows) {
      const kw = keywordMatchScore(q, `${s.title} ${s.title} ${s.author || ''} ${s.tags.join(' ')} ${s.summary || ''} ${(s.content || '').slice(0, 2000)}`);
      const sem = queryVec && sourceVecs.get(s.id) ? cosineSimilarity(queryVec, sourceVecs.get(s.id)!) : null;
      const semNorm = sem !== null ? Math.min(1, Math.max(0, (sem - 0.15) / 0.65)) : null;
      const exact = normalizeTitle(s.title).includes(normalizedQ);
      const score = (semNorm !== null ? 0.68 * semNorm + 0.32 * kw : kw) + (exact ? 0.5 : 0);
      if (score > 0.08) {
        hits.push({
          kind: 'source', id: s.id, title: s.title, snippet: (s.summary || s.content || '').slice(0, 180),
          type: s.type, tags: s.tags, score, exact,
        });
      }
    }

    paraRows.forEach((p, i) => {
      const kw = keywordMatchScore(q, `${p.title} ${p.title} ${p.tags.join(' ')} ${p.content.slice(0, 2000)}`);
      const semVec = paraVecs[i];
      const sem = queryVec && semVec ? cosineSimilarity(queryVec, semVec) : null;
      const semNorm = sem !== null ? Math.min(1, Math.max(0, (sem - 0.15) / 0.65)) : null;
      const exact = normalizeTitle(p.title).includes(normalizedQ);
      const score = (semNorm !== null ? 0.68 * semNorm + 0.32 * kw : kw) + (exact ? 0.5 : 0);
      if (score > 0.08) {
        hits.push({
          kind: 'para', id: p.id, title: p.title, snippet: (p.summary || p.content.replace(/\s+/g, ' ') || '').slice(0, 180),
          category: p.category, tags: p.tags, score, exact,
        });
      }
    });

    hits.sort((a, b) => b.score - a.score);
    return NextResponse.json({ query: q, results: hits.slice(0, limit).map(({ score, ...rest }) => ({ ...rest, score: Math.round(score * 100) })) });
  } catch (error) {
    console.error('Search route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
