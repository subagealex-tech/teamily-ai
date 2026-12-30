import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { deleteLinksForNode, enrichNodeLinks, logEvent, nodeLinkWhere, syncWikilinksForConcept } from '@/lib/second-brain/service';
import { embedOne, conceptEmbedText } from '@/lib/second-brain/embeddings';
import { extractWikilinks, normalizeDomain, normalizeTags, slugifyTitle } from '@/lib/second-brain/text-utils';
import { normalizeTitle } from '@/lib/second-brain/ai';

async function uniqueSlugForUser(userId: string, title: string, excludeId: string): Promise<string> {
  const base = slugifyTitle(title, 'concept');
  const slugs = await prisma.secondBrainConcept.findMany({
    where: { userId, id: { not: excludeId } },
    select: { slug: true },
  });
  const used = new Set(slugs.map((s) => s.slug));
  let slug = base;
  let counter = 2;
  while (used.has(slug)) slug = `${base.slice(0, 100)}-${counter++}`;
  return slug;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;

    const concept = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
    if (!concept) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const links = await prisma.secondBrainLink.findMany({
      where: { userId: user.id, ...nodeLinkWhere('CONCEPT', id) },
      orderBy: { createdAt: 'asc' },
    });

    const enriched = await enrichNodeLinks(user.id, 'CONCEPT', id, links);

    const wikilinks = [...new Set([...extractWikilinks(concept.body), ...extractWikilinks(concept.definition)])];
    let unresolvedLinks: string[] = [];
    if (wikilinks.length) {
      const [all, sourceTitles] = await Promise.all([
        prisma.secondBrainConcept.findMany({
          where: { userId: user.id },
          select: { title: true, slug: true },
        }),
        prisma.secondBrainSource.findMany({
          where: { userId: user.id },
          select: { title: true },
        }),
      ]);
      unresolvedLinks = wikilinks.filter((title) => {
        const norm = normalizeTitle(title);
        const slug = slugifyTitle(title);
        const inConcepts = all.some((c) => normalizeTitle(c.title) === norm || c.slug === slug);
        const inSources = sourceTitles.some((s) => normalizeTitle(s.title) === norm);
        return !inConcepts && !inSources;
      });
    }

    const { embedding: _embedding, ...cleanConcept } = concept;
    return NextResponse.json({
      concept: cleanConcept,
      links: enriched.links,
      backlinks: enriched.backlinks,
      outgoing: enriched.outgoing,
      unresolvedLinks,
    });
  } catch (error) {
    console.error('Second brain concept detail error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleUpdate(request: Request, id: string) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const existing = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title;
  const definition = typeof body.definition === 'string' ? body.definition.slice(0, 2000) : existing.definition;
  const bodyMarkdown = typeof body.body === 'string' ? body.body.slice(0, 30000) : existing.body;
  const tags = body.tags !== undefined ? normalizeTags(body.tags, existing.tags) : existing.tags;
  const domain = body.domain !== undefined
    ? (typeof body.domain === 'string' && body.domain.trim() ? normalizeDomain(body.domain) : null)
    : existing.domain;
  const type = typeof body.type === 'string' && body.type.trim() ? body.type.trim().toLowerCase().slice(0, 40) : existing.type;
  const rawImportance = typeof body.importance === 'string' ? parseFloat(body.importance) : body.importance;
  const importance = typeof rawImportance === 'number' && Number.isFinite(rawImportance)
    ? Math.min(1, Math.max(0, rawImportance))
    : existing.importance;

  const contentChanged = title !== existing.title || definition !== existing.definition || bodyMarkdown !== existing.body || tags.join(',') !== existing.tags.join(',');
  const vector = contentChanged ? await embedOne(conceptEmbedText({ title, definition, body: bodyMarkdown, tags })) : null;
  const slug = typeof body.slug === 'string' && body.slug.trim()
    ? slugifyTitle(body.slug)
    : title !== existing.title
      ? await uniqueSlugForUser(user.id, title, id)
      : existing.slug;

  const concept = await prisma.secondBrainConcept.update({
    where: { id },
    data: {
      title,
      slug,
      definition,
      body: bodyMarkdown,
      summary: typeof body.summary === 'string' ? body.summary.slice(0, 1000) : existing.summary,
      type,
      domain,
      tags,
      importance,
      ...(vector ? { embedding: vector } : {}),
    },
  });

  await syncWikilinksForConcept(user.id, concept);
  await logEvent(user.id, 'update', `Updated ${concept.title}`, 'Concept updated');

  const { embedding: _embedding, ...cleanConcept } = concept;
  return NextResponse.json(cleanConcept);
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await handleUpdate(request, id);
  } catch (error) {
    console.error('Update concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return PUT(request, { params });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const existing = await prisma.secondBrainConcept.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await deleteLinksForNode(user.id, 'CONCEPT', id);
    await prisma.secondBrainConcept.delete({ where: { id } });

    // Clean references in PARA notes
    const paraWithRef = await prisma.paraNote.findMany({
      where: { userId: user.id, conceptLinks: { has: id } },
      select: { id: true, conceptLinks: true },
    });
    for (const note of paraWithRef) {
      await prisma.paraNote.update({
        where: { id: note.id },
        data: { conceptLinks: note.conceptLinks.filter((cid) => cid !== id) },
      });
    }

    await logEvent(user.id, 'delete', `Deleted ${existing.title}`, 'Concept removed from the vault');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete concept error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
