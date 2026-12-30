import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { embedOne, embedTexts, cosineSimilarity, ensureConceptEmbeddings, ensureSourceEmbeddings, keywordMatchScore } from '@/lib/second-brain/embeddings';
import { conceptEmbedText, sourceEmbedText } from '@/lib/second-brain/embeddings';

interface Suggestion {
  id: string;
  kind: 'concept' | 'source' | 'para';
  title: string;
  subtitle: string;
  score: number;
  percent: number;
  reason: string;
  relation: string;
  alreadyLinked: boolean;
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const kind = String(body?.kind || 'text');
    const id = typeof body?.id === 'string' ? body.id : undefined;
    const limit = Math.min(20, Math.max(3, Number(body?.limit) || 8));

    const [concepts, sources, paraNotes, links] = await Promise.all([
      prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
      prisma.secondBrainSource.findMany({
        where: { userId: user.id },
        select: { id: true, title: true, summary: true, content: true, type: true, author: true, tags: true, domains: true, embedding: true },
      }),
      prisma.paraNote.findMany({ where: { userId: user.id } }),
      prisma.secondBrainLink.findMany({ where: { userId: user.id } }),
    ]);

    let targetTitle = '';
    let targetText = '';
    let targetTags: string[] = [];
    const linkedConceptIds = new Set<string>();
    const linkedSourceIds = new Set<string>();

    if (kind === 'concept' && id) {
      const target = concepts.find((c) => c.id === id);
      if (!target) return NextResponse.json({ error: 'Concept not found' }, { status: 404 });
      targetTitle = target.title;
      targetText = conceptEmbedText(target);
      targetTags = target.tags;
      for (const l of links) {
        if (l.sourceType === 'CONCEPT' && l.sourceId === id) {
          if (l.targetType === 'CONCEPT') linkedConceptIds.add(l.targetId);
          else linkedSourceIds.add(l.targetId);
        } else if (l.targetType === 'CONCEPT' && l.targetId === id) {
          if (l.sourceType === 'CONCEPT') linkedConceptIds.add(l.sourceId);
          else linkedSourceIds.add(l.sourceId);
        }
      }
    } else if (kind === 'source' && id) {
      const target = sources.find((s) => s.id === id);
      if (!target) return NextResponse.json({ error: 'Source not found' }, { status: 404 });
      targetTitle = target.title;
      targetText = sourceEmbedText({ ...target, content: target.content });
      targetTags = target.tags;
      for (const l of links) {
        if (l.sourceType === 'SOURCE' && l.sourceId === id) {
          if (l.targetType === 'CONCEPT') linkedConceptIds.add(l.targetId);
          else linkedSourceIds.add(l.targetId);
        } else if (l.targetType === 'SOURCE' && l.targetId === id) {
          if (l.sourceType === 'CONCEPT') linkedConceptIds.add(l.sourceId);
          else linkedSourceIds.add(l.sourceId);
        }
      }
    } else if (kind === 'para' && id) {
      const target = paraNotes.find((p) => p.id === id);
      if (!target) return NextResponse.json({ error: 'PARA note not found' }, { status: 404 });
      targetTitle = target.title;
      targetText = `${target.title}. ${target.tags.join(', ')}. ${target.content}`.slice(0, 950);
      targetTags = target.tags;
      target.related.forEach((rid) => linkedConceptIds.add(rid)); // reuse set for linked para ids when building para list below
    } else {
      targetTitle = typeof body?.title === 'string' ? body.title : '';
      targetText = String(body?.text || `${targetTitle}`).slice(0, 950);
      targetTags = Array.isArray(body?.tags) ? (body.tags as string[]) : [];
      if (!targetText.trim()) return NextResponse.json({ error: 'text is required' }, { status: 400 });
    }

    const targetVec = await embedOne(targetText);

    const [conceptVecs, sourceVecs, paraVecs] = await Promise.all([
      ensureConceptEmbeddings(concepts),
      ensureSourceEmbeddings(sources),
      embedTexts(paraNotes.map((p) => `${p.title}. ${p.tags.join(', ')}. ${p.content.slice(0, 700)}`)),
    ]);

    const scoreItem = (text: string, vec: number[] | undefined | null, tags: string[]) => {
      const sem = targetVec && vec ? cosineSimilarity(targetVec, vec) : null;
      const semNorm = sem !== null ? Math.min(1, Math.max(0, (sem - 0.12) / 0.68)) : null;
      const kw = keywordMatchScore(`${targetTitle} ${targetTags.join(' ')} ${targetText.slice(0, 400)}`, text);
      const shared = tags.filter((t) => targetTags.includes(t)).slice(0, 4);
      const tagBonus = Math.min(0.24, shared.length * 0.06);
      const raw = Math.min(1, (semNorm !== null ? 0.7 * semNorm + 0.3 * kw : kw) + tagBonus);
      const reason = shared.length
        ? `${Math.round(raw * 100)}% match · shared tags: ${shared.join(', ')}`
        : semNorm !== null
          ? `${Math.round(raw * 100)}% semantic similarity`
          : `${Math.round(raw * 100)}% keyword overlap`;
      return { raw, reason };
    };

    const conceptSuggestions: Suggestion[] = concepts
      .filter((c) => !(kind === 'concept' && c.id === id))
      .map((c) => {
        const { raw, reason } = scoreItem(`${c.title} ${c.definition || ''} ${(c.body || '').slice(0, 500)}`, conceptVecs.get(c.id), c.tags);
        return {
          id: c.id,
          kind: 'concept' as const,
          title: c.title,
          subtitle: c.domain || c.type || 'concept',
          score: raw,
          percent: Math.min(99, Math.max(1, Math.round(raw * 100))),
          reason,
          relation: 'related',
          alreadyLinked: linkedConceptIds.has(c.id),
        };
      })
      .filter((s) => s.score > 0.08)
      .sort((a, b) => Number(a.alreadyLinked) - Number(b.alreadyLinked) || b.score - a.score)
      .slice(0, limit);

    const sourceSuggestions: Suggestion[] = sources
      .filter((s) => !(kind === 'source' && s.id === id))
      .map((s) => {
        const { raw, reason } = scoreItem(`${s.title} ${s.summary || ''} ${s.content.slice(0, 600)}`, sourceVecs.get(s.id), s.tags);
        return {
          id: s.id,
          kind: 'source' as const,
          title: s.title,
          subtitle: s.type || 'source',
          score: raw,
          percent: Math.min(99, Math.max(1, Math.round(raw * 100))),
          reason,
          relation: kind === 'concept' ? 'source' : 'related',
          alreadyLinked: linkedSourceIds.has(s.id),
        };
      })
      .filter((s) => s.score > 0.1)
      .sort((a, b) => Number(a.alreadyLinked) - Number(b.alreadyLinked) || b.score - a.score)
      .slice(0, limit);

    const paraTargetIds = kind === 'para' && id ? linkedConceptIds : new Set<string>();
    const paraSuggestions: Suggestion[] = paraNotes
      .filter((p) => !(kind === 'para' && p.id === id))
      .map((p, idx) => {
        const { raw, reason } = scoreItem(`${p.title} ${p.content.slice(0, 700)}`, paraVecs[idx], p.tags);
        return {
          id: p.id,
          kind: 'para' as const,
          title: p.title,
          subtitle: p.category,
          score: raw,
          percent: Math.min(99, Math.max(1, Math.round(raw * 100))),
          reason,
          relation: 'related',
          alreadyLinked: paraTargetIds.has(p.id),
        };
      })
      .filter((s) => s.score > 0.1)
      .sort((a, b) => Number(a.alreadyLinked) - Number(b.alreadyLinked) || b.score - a.score)
      .slice(0, limit);

    return NextResponse.json({
      concepts: conceptSuggestions,
      sources: sourceSuggestions,
      para: paraSuggestions,
      embeddingsAvailable: targetVec !== null,
    });
  } catch (error) {
    console.error('Suggestions route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
