import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { addLink, logEvent, nodeLinkWhere, syncWikilinksForConcept } from '@/lib/second-brain/service';
import { embedOne, conceptEmbedText } from '@/lib/second-brain/embeddings';
import { normalizeDomain, normalizeTags, slugifyTitle } from '@/lib/second-brain/text-utils';

const CONCEPT_SELECT = {
  id: true,
  title: true,
  slug: true,
  definition: true,
  body: true,
  summary: true,
  type: true,
  domain: true,
  tags: true,
  importance: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const concepts = await prisma.secondBrainConcept.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: CONCEPT_SELECT,
    });
    return NextResponse.json(concepts);
  } catch (error) {
    console.error('List concepts error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

    const definition = typeof body?.definition === 'string' ? body.definition.slice(0, 2000) : '';
    const bodyMarkdown = typeof (body?.body ?? body?.content) === 'string' ? String(body?.body ?? body?.content).slice(0, 30000) : '';
    const summary = typeof body?.summary === 'string' && body.summary.trim() ? body.summary.slice(0, 1000) : definition.slice(0, 1000) || bodyMarkdown.slice(0, 500);
    const tags = normalizeTags(body?.tags);
    const domain = normalizeDomain(body?.domain, 'general');
    const type = typeof body?.type === 'string' && body.type.trim() ? body.type.trim().toLowerCase().slice(0, 40) : 'concept';
    const rawImportance = typeof body?.importance === 'string' ? parseFloat(body.importance) : body?.importance;
    const importance = typeof rawImportance === 'number' && Number.isFinite(rawImportance) ? Math.min(1, Math.max(0, rawImportance)) : 0.6;

    const usedSlugs = new Set(
      (await prisma.secondBrainConcept.findMany({ where: { userId: user.id }, select: { slug: true } })).map((c) => c.slug),
    );
    const baseSlug = slugifyTitle(title, 'concept');
    let slug = baseSlug;
    let counter = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug.slice(0, 100)}-${counter++}`;
    }

    const vector = await embedOne(conceptEmbedText({ title, definition, body: bodyMarkdown, tags }));

    const concept = await prisma.secondBrainConcept.create({
      data: {
        userId: user.id,
        title: title.slice(0, 160),
        slug,
        definition,
        body: bodyMarkdown,
        summary,
        type,
        domain,
        tags,
        importance,
        ...(vector ? { embedding: vector } : {}),
      },
    });

    const extraLinks: unknown[] = [];
    if (body?.sourceId) {
      const source = await prisma.secondBrainSource.findFirst({ where: { id: String(body.sourceId), userId: user.id } });
      if (source) {
        const link = await addLink(user.id, 'SOURCE', source.id, 'CONCEPT', concept.id, 'source');
        if (link) extraLinks.push(link);
      }
    }

    // Explicit relatedIds links (e.g. from templates or imports)
    if (Array.isArray(body?.relatedIds)) {
      for (const rid of body.relatedIds.slice(0, 30)) {
        const target = await prisma.secondBrainConcept.findFirst({ where: { id: String(rid), userId: user.id } });
        if (target) {
          const link = await addLink(user.id, 'CONCEPT', concept.id, 'CONCEPT', target.id, 'related');
          if (link) extraLinks.push(link);
        }
      }
    }

    await syncWikilinksForConcept(user.id, concept);
    await logEvent(user.id, 'concept_created', `Created ${concept.title}`, domain);
    return NextResponse.json(concept, { status: 201 });
  } catch (error) {
    console.error('Create concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const ids = (new URL(request.url).searchParams.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);
    if (!ids.length) return NextResponse.json({ error: 'ids query parameter is required' }, { status: 400 });

    for (const id of ids) {
      await prisma.secondBrainLink.deleteMany({ where: { userId: user.id, ...nodeLinkWhere('CONCEPT', id) } });
    }
    const result = await prisma.secondBrainConcept.deleteMany({ where: { userId: user.id, id: { in: ids } } });
    await logEvent(user.id, 'delete', `Deleted ${result.count} concept${result.count === 1 ? '' : 's'}`, ids.join(', ').slice(0, 500));
    return NextResponse.json({ success: true, deleted: result.count });
  } catch (error) {
    console.error('Bulk delete concepts error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
