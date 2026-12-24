import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent } from '@/lib/second-brain/service';

function normalizeTags(value: unknown, fallback: string[] = []): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .flatMap((item) => item.split(','))
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 30);
  }
  if (typeof value === 'string') {
    return value.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean).slice(0, 30);
  }
  return fallback;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;

    const concept = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
    if (!concept) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const links = await prisma.secondBrainLink.findMany({
      where: {
        userId: user.id,
        OR: [
          { sourceType: 'CONCEPT', sourceId: id },
          { targetType: 'CONCEPT', targetId: id },
          { sourceType: 'SOURCE', sourceId: id },
          { targetType: 'SOURCE', targetId: id },
        ],
      },
      orderBy: { createdAt: 'asc' },
    });

    const relatedConceptIds = new Set<string>();
    const relatedSourceIds = new Set<string>();
    for (const link of links) {
      if (link.sourceType === 'CONCEPT' && link.targetType === 'CONCEPT') {
        relatedConceptIds.add(link.sourceId === id ? link.targetId : link.sourceId);
      }
      if (link.sourceType === 'SOURCE' && link.targetType === 'CONCEPT' && link.targetId === id) relatedSourceIds.add(link.sourceId);
      if (link.targetType === 'SOURCE' && link.sourceType === 'CONCEPT' && link.sourceId === id) relatedSourceIds.add(link.targetId);
    }

    const [relatedConcepts, relatedSources] = await Promise.all([
      prisma.secondBrainConcept.findMany({ where: { id: { in: [...relatedConceptIds] }, userId: user.id }, take: 100 }),
      prisma.secondBrainSource.findMany({ where: { id: { in: [...relatedSourceIds] }, userId: user.id }, take: 100 }),
    ]);
    const conceptById = new Map(relatedConcepts.map((item) => [item.id, item]));
    const sourceById = new Map(relatedSources.map((item) => [item.id, item]));

    const enriched = links.map((link) => {
      let otherId = '';
      let otherType = '';
      if (link.sourceType === 'CONCEPT' && link.targetType === 'CONCEPT') {
        otherId = link.sourceId === id ? link.targetId : link.sourceId;
        otherType = 'CONCEPT';
      } else if (link.sourceType === 'SOURCE' && link.targetType === 'CONCEPT' && link.targetId === id) {
        otherId = link.sourceId;
        otherType = 'SOURCE';
      } else if (link.targetType === 'SOURCE' && link.sourceType === 'CONCEPT' && link.sourceId === id) {
        otherId = link.targetId;
        otherType = 'SOURCE';
      }
      const other = otherType === 'SOURCE' ? sourceById.get(otherId) : conceptById.get(otherId);
      return { ...link, otherTitle: other?.title || null, otherType };
    });

    return NextResponse.json({ concept, links: enriched });
  } catch (error) {
    console.error('Second brain concept detail error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const existing = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as any;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    const concept = await prisma.secondBrainConcept.update({
      where: { id },
      data: {
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title,
        definition: typeof body.definition === 'string' ? body.definition.slice(0, 2000) : existing.definition,
        body: typeof body.body === 'string' ? body.body.slice(0, 30000) : existing.body,
        summary: typeof body.summary === 'string' ? body.summary.slice(0, 1000) : existing.summary,
        type: typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 40) : existing.type,
        domain: body.domain !== undefined ? (typeof body.domain === 'string' && body.domain.trim() ? body.domain.trim().toLowerCase().slice(0, 80) : null) : existing.domain,
        tags: body.tags !== undefined ? normalizeTags(body.tags, existing.tags) : existing.tags,
        importance: typeof body.importance === 'number' ? Math.min(1, Math.max(0.1, body.importance)) : existing.importance,
      },
    });

    await logEvent(user.id, 'update', `Updated ${concept.title}`, 'Concept updated');
    return NextResponse.json(concept);
  } catch (error) {
    console.error('Update concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const existing = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await prisma.secondBrainLink.deleteMany({
      where: {
        OR: [
          { sourceType: 'CONCEPT', sourceId: id },
          { targetType: 'CONCEPT', targetId: id },
          { sourceType: 'SOURCE', targetId: id },
        ],
      },
    });
    await prisma.secondBrainConcept.delete({ where: { id } });
    await logEvent(user.id, 'delete', `Deleted ${existing.title}`, 'Concept removed from the vault');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}