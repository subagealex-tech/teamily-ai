import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { deleteLinksForNode, enrichNodeLinks, logEvent, nodeLinkWhere } from '@/lib/second-brain/service';
import { embedOne, sourceEmbedText } from '@/lib/second-brain/embeddings';
import { normalizeDomain, normalizeSourceType, normalizeTags } from '@/lib/second-brain/text-utils';

function normalizeStatus(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const v = value.trim().toLowerCase();
  if (v === 'unprocessed' || v === 'captured') return 'inbox';
  if (['inbox', 'ready', 'processing', 'error'].includes(v)) return v;
  return fallback;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const source = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
    if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const links = await prisma.secondBrainLink.findMany({
      where: { userId: user.id, ...nodeLinkWhere('SOURCE', id) },
      orderBy: { createdAt: 'asc' },
    });
    const enriched = await enrichNodeLinks(user.id, 'SOURCE', id, links);
    const { embedding: _embedding, ...cleanSource } = source;

    return NextResponse.json({ ...cleanSource, links: enriched.links, backlinks: enriched.backlinks, outgoing: enriched.outgoing });
  } catch (error) {
    console.error('Second brain source detail error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleUpdate(request: Request, id: string) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const existing = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title;
  const content = typeof body.content === 'string' ? body.content.slice(0, 200000) : existing.content;
  const summary = typeof body.summary === 'string' ? body.summary.slice(0, 4000) : existing.summary;
  const author = body.author !== undefined ? (typeof body.author === 'string' && body.author.trim() ? body.author.trim() : null) : existing.author;
  const tags = body.tags !== undefined ? normalizeTags(body.tags, existing.tags) : existing.tags;

  let processedAt = existing.processedAt;
  if (body.processedAt === null) processedAt = null;
  else if (body.processedAt !== undefined) {
    const d = new Date(String(body.processedAt));
    if (!isNaN(d.getTime())) processedAt = d;
  }

  const textChanged = title !== existing.title || content !== existing.content || tags.join(',') !== existing.tags.join(',');
  const vector = textChanged ? await embedOne(sourceEmbedText({ title, author, content, summary, tags })) : null;

  const source = await prisma.secondBrainSource.update({
    where: { id },
    data: {
      title,
      type: body.type !== undefined ? normalizeSourceType(body.type, existing.type) : existing.type,
      author,
      url: body.url !== undefined ? (typeof body.url === 'string' && body.url.trim() ? body.url.trim() : null) : existing.url,
      summary,
      content,
      keyTakeaways: typeof body.keyTakeaways === 'string' ? body.keyTakeaways.slice(0, 8000) : existing.keyTakeaways,
      tags,
      domains: body.domains !== undefined ? normalizeTags(body.domains, existing.domains).map((d) => normalizeDomain(d, d)) : existing.domains,
      status: normalizeStatus(body.status, existing.status),
      error: typeof body.error === 'string' ? body.error.slice(0, 1000) : body.error === null ? null : existing.error,
      processedAt,
      ...(vector ? { embedding: vector } : {}),
    },
  });

  await logEvent(user.id, 'update', `Updated ${source.title}`, 'Source details updated');
  const { embedding: _embedding, ...cleanSource } = source;
  return NextResponse.json(cleanSource);
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await handleUpdate(request, id);
  } catch (error) {
    console.error('Update source error:', error);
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
    const existing = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await deleteLinksForNode(user.id, 'SOURCE', id);
    await prisma.secondBrainSource.delete({ where: { id } });
    await logEvent(user.id, 'delete', `Deleted ${existing.title}`, 'Source removed from the vault');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete source error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
