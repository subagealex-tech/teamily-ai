import { Prisma, type SecondBrainConcept, type SecondBrainLink } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getAIClient } from '@/lib/ai-client';
import { extractSource, normalizeTitle, tokenSimilarity, type ExtractionResult } from './ai';

export async function logEvent(userId: string, type: string, title: string, body?: string) {
  return prisma.secondBrainEvent.create({ data: { userId, type, title, body: body?.slice(0, 2000) || null } });
}

export async function addLink(
  userId: string,
  sourceType: string,
  sourceId: string,
  targetType: string,
  targetId: string,
  relation = 'related',
): Promise<SecondBrainLink | null> {
  if (sourceId === targetId) return null;
  const existing = await prisma.secondBrainLink.findFirst({
    where: { userId, sourceType, sourceId, targetType, targetId, relation },
  });
  if (existing) return existing;

  const symmetric = await prisma.secondBrainLink.findFirst({
    where: {
      userId,
      OR: [
        { sourceType, sourceId, targetType, targetId },
        { sourceType: targetType, sourceId: targetId, targetType, targetId: sourceId },
      ],
    },
  });
  if (symmetric) return symmetric;

  try {
    return await prisma.secondBrainLink.create({ data: { userId, sourceType, sourceId, targetType, targetId, relation, weight: 1 } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return prisma.secondBrainLink.findFirst({
        where: { userId, sourceType, sourceId, targetType, targetId, relation },
      });
    }
    throw error;
  }
}

async function findExistingConceptId(existing: SecondBrainConcept[], title: string): Promise<string | null> {
  const normalized = normalizeTitle(title);
  const exact = existing.find((concept) => normalizeTitle(concept.title) === normalized);
  if (exact) return exact.id;

  let best: SecondBrainConcept | null = null;
  let bestScore = 0;
  for (const concept of existing) {
    const score = tokenSimilarity(concept.title, title);
    if (score > bestScore) {
      best = concept;
      bestScore = score;
    }
  }
  return bestScore >= 0.72 ? best!.id : null;
}

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || 'concept'
  );
}

function composeBody(
  definition: string,
  body: string,
  links: SecondBrainLink[],
  concepts: SecondBrainConcept[],
  conceptId: string,
  sourceTitle: string,
): string {
  const sections: string[] = [];
  if (definition.trim()) sections.push(`## Definition\n\n${definition.trim()}`);
  if (body.trim()) sections.push(body.trim());

  const related = links
    .filter((link) => link.sourceType === 'CONCEPT' && link.targetType === 'CONCEPT')
    .filter((link) => link.sourceId === conceptId || link.targetId === conceptId)
    .map((link) => {
      const otherId = link.sourceId === conceptId ? link.targetId : link.sourceId;
      const other = concepts.find((concept) => concept.id === otherId);
      return other ? `- [[${other.title}]] — ${link.relation}` : null;
    })
    .filter(Boolean) as string[];

  if (related.length) sections.push(`## Connections\n\n${related.join('\n')}`);
  if (sourceTitle) sections.push(`## Source\n\n- [[${sourceTitle}]]`);
  return sections.join('\n\n');
}

export async function processSource(userId: string, sourceId: string, depth: 'standard' | 'detailed' = 'standard') {
  const source = await prisma.secondBrainSource.findFirst({ where: { id: sourceId, userId } });
  if (!source) throw new Error('Source not found');
  if (!source.content || !source.content.trim()) throw new Error('This source has no text to process');

  await prisma.secondBrainSource.update({
    where: { id: source.id },
    data: { status: 'processing', error: null },
  });

  try {
    const existing = await prisma.secondBrainConcept.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    const ai = await getAIClient(userId);
    const extraction: ExtractionResult = await extractSource(ai, {
      title: source.title,
      type: source.type,
      author: source.author,
      url: source.url,
      content: source.content,
      tags: source.tags,
      depth,
      existingConcepts: existing.map((concept) => ({
        title: concept.title,
        domain: concept.domain,
        summary: concept.summary,
      })),
    });

    const slugUsed = new Set(existing.map((concept) => concept.slug).filter(Boolean));
    const resolved = new Map<string, string>();
    const concepts: SecondBrainConcept[] = [...existing];
    const createdIds: string[] = [];

    for (const item of extraction.concepts) {
      const existingId = await findExistingConceptId(existing, item.title);
      if (existingId) {
        resolved.set(normalizeTitle(item.title), existingId);
        continue;
      }

      let slug = slugifyTitle(item.title);
      let counter = 2;
      while (slugUsed.has(slug)) {
        slug = `${slugifyTitle(item.title).slice(0, 100)}-${counter}`;
        counter++;
      }
      slugUsed.add(slug);

      const concept = await prisma.secondBrainConcept.create({
        data: {
          userId,
          title: item.title.slice(0, 160),
          slug,
          definition: item.definition.slice(0, 2000),
          body: item.body.slice(0, 20000),
          summary: item.definition.slice(0, 1000),
          type: item.type.slice(0, 40),
          domain: item.domain.slice(0, 80) || 'general',
          tags: item.tags.slice(0, 20),
          importance: item.importance,
        },
      });
      resolved.set(normalizeTitle(item.title), concept.id);
      createdIds.push(concept.id);
      concepts.push(concept);
    }

    for (const item of extraction.concepts) {
      const conceptId = resolved.get(normalizeTitle(item.title));
      if (!conceptId) continue;
      await addLink(userId, 'SOURCE', source.id, 'CONCEPT', conceptId, 'source');
    }

    for (const item of extraction.concepts) {
      for (const connection of item.connections) {
        const fromId = resolved.get(normalizeTitle(connection.from));
        const toId = resolved.get(normalizeTitle(connection.to));
        if (!fromId || !toId) continue;
        await addLink(userId, 'CONCEPT', fromId, 'CONCEPT', toId, connection.relation.slice(0, 60));
      }
    }

    const linkRows = await prisma.secondBrainLink.findMany({
      where: {
        userId,
        OR: [
          { sourceType: 'CONCEPT', sourceId: { in: createdIds } },
          { targetType: 'CONCEPT', targetId: { in: createdIds } },
        ],
      },
    });

    for (const id of createdIds) {
      const concept = concepts.find((item) => item.id === id)!;
      const related = linkRows.filter(
        (link) =>
          (link.sourceType === 'CONCEPT' && link.sourceId === id) ||
          (link.targetType === 'CONCEPT' && link.targetId === id),
      );
      const composed = composeBody(concept.definition || '', concept.body || '', related, concepts, id, source.title);
      await prisma.secondBrainConcept.update({ where: { id }, data: { body: composed.slice(0, 30000) } });
    }

    const allTags = [...new Set([...source.tags, ...extraction.tags].filter(Boolean))].slice(0, 30);
    const allDomains = [...new Set([...source.domains, ...extraction.domains].filter(Boolean))].slice(0, 15);

    await prisma.secondBrainSource.update({
      where: { id: source.id },
      data: {
        status: 'ready',
        error: null,
        processedAt: new Date(),
        summary: extraction.summary.slice(0, 4000),
        keyTakeaways: extraction.keyTakeaways.join('\n').slice(0, 8000),
        tags: allTags,
        domains: allDomains,
      },
    });

    await logEvent(
      userId,
      'ingest',
      `Ingested ${source.title}`,
      `${extraction.concepts.length} concepts created or connected · ${allDomains.join(', ') || 'general'}`,
    );

    const updated = await prisma.secondBrainSource.findFirst({ where: { id: source.id } });
    const conceptRecords = createdIds.length
      ? await prisma.secondBrainConcept.findMany({ where: { id: { in: createdIds } }, orderBy: { createdAt: 'asc' } })
      : [];
    const linkRecords = await prisma.secondBrainLink.findMany({
      where: {
        userId,
        OR: [
          { sourceType: 'SOURCE', sourceId: source.id },
          { sourceType: 'CONCEPT', sourceId: { in: createdIds } },
          { targetType: 'CONCEPT', targetId: { in: createdIds } },
        ],
      },
      orderBy: { createdAt: 'asc' },
    });

    return { source: updated, concepts: conceptRecords, links: linkRecords, extraction };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    await prisma.secondBrainSource.update({
      where: { id: sourceId },
      data: { status: 'error', error: message.slice(0, 1000) },
    }).catch(() => undefined);
    await logEvent(userId, 'ingest_failed', `Failed to ingest ${source.title}`, message.slice(0, 1000)).catch(() => undefined);
    throw new Error(`Ingest failed: ${message}`);
  }
}