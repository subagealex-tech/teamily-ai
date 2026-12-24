import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { addLink, logEvent } from '@/lib/second-brain/service';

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

function normalizeTags(value: unknown): string[] {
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
  return [];
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as any;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

    const definition = typeof body?.definition === 'string' ? body.definition.slice(0, 2000) : '';
    const bodyMarkdown = typeof body?.body === 'string' ? body.body.slice(0, 30000) : '';
    const tags = normalizeTags(body?.tags);
    const domain = typeof body?.domain === 'string' && body.domain.trim() ? body.domain.trim().toLowerCase().slice(0, 80) : 'general';
    const type = typeof body?.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 40) : 'concept';
    const importance = typeof body?.importance === 'number' ? Math.min(1, Math.max(0.1, body.importance)) : 0.6;

    const usedSlugs = new Set((await prisma.secondBrainConcept.findMany({ where: { userId: user.id }, select: { slug: true } })).map((concept) => concept.slug));
    let slug = slugifyTitle(title);
    let counter = 2;
    while (usedSlugs.has(slug)) {
      slug = `${slugifyTitle(title).slice(0, 100)}-${counter}`;
      counter++;
    }

    const concept = await prisma.secondBrainConcept.create({
      data: {
        userId: user.id,
        title: title.slice(0, 160),
        slug,
        definition,
        body: bodyMarkdown,
        summary: definition.slice(0, 1000) || bodyMarkdown.slice(0, 1000),
        type,
        domain,
        tags,
        importance,
      },
    });

    if (body?.sourceId) {
      const source = await prisma.secondBrainSource.findFirst({ where: { id: String(body.sourceId), userId: user.id } });
      if (source) await addLink(user.id, 'SOURCE', source.id, 'CONCEPT', concept.id, 'source');
    }

    await logEvent(user.id, 'concept_created', `Created ${concept.title}`, domain);
    return NextResponse.json(concept, { status: 201 });
  } catch (error) {
    console.error('Create concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}