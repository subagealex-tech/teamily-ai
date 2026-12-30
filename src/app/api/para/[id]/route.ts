import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent } from '@/lib/second-brain/service';
import { PARA_CATEGORIES, stripMarkdown, normalizeTags } from '@/lib/second-brain/text-utils';
import {
  normalizeCategory,
  sanitizeRelated,
  sanitizeConceptLinks,
  autoRelatedFromWikilinks,
  syncSymmetricRelated,
} from '@/lib/second-brain/para';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;

    const note = await prisma.paraNote.findFirst({ where: { id, userId: user.id } });
    if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const [backlinkNotes, linkedConcepts] = await Promise.all([
      prisma.paraNote.findMany({ where: { userId: user.id, related: { has: id } }, select: { id: true, title: true, category: true } }),
      note.conceptLinks.length
        ? prisma.secondBrainConcept.findMany({ where: { userId: user.id, id: { in: note.conceptLinks } }, select: { id: true, title: true, domain: true, definition: true } })
        : Promise.resolve([]),
    ]);

    return NextResponse.json({ ...note, backlinks: backlinkNotes, linkedConcepts });
  } catch (error) {
    console.error('PARA detail error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function handleUpdate(request: Request, id: string) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.paraNote.findFirst({ where: { id, userId: user.id } });
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

  const content = typeof body.content === 'string' ? body.content.slice(0, 60000) : existing.content;
  const category = body.category !== undefined ? normalizeCategory(body.category, existing.category as (typeof PARA_CATEGORIES)[number]) : existing.category;
  const allNotes = await prisma.paraNote.findMany({ where: { userId: user.id }, select: { id: true, title: true } });

  const manualRelated = body.related !== undefined ? await sanitizeRelated(user.id, body.related, id) : existing.related;
  const related = [...new Set([...manualRelated, ...autoRelatedFromWikilinks(content, allNotes, id)])];
  const conceptLinks = body.conceptLinks !== undefined ? await sanitizeConceptLinks(user.id, body.conceptLinks) : existing.conceptLinks;

  const updated = await prisma.paraNote.update({
    where: { id },
    data: {
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 200) : existing.title,
      category,
      type: typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 40) : existing.type,
      status: typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : existing.status,
      content,
      summary: typeof body.summary === 'string' ? body.summary.trim().slice(0, 1000) || null : existing.summary || stripMarkdown(content).slice(0, 240) || null,
      tags: body.tags !== undefined ? normalizeTags(body.tags, existing.tags) : existing.tags,
      related,
      conceptLinks,
      pinned: typeof body.pinned === 'boolean' ? body.pinned : existing.pinned,
    },
  });

  await syncSymmetricRelated(user.id, updated.id, existing.related, related);
  return NextResponse.json(updated);
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return await handleUpdate(request, id);
  } catch (error) {
    console.error('PARA update error:', error);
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

    const existing = await prisma.paraNote.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const others = await prisma.paraNote.findMany({
      where: { userId: user.id, related: { has: id } },
      select: { id: true, related: true },
    });
    for (const other of others) {
      await prisma.paraNote.update({ where: { id: other.id }, data: { related: other.related.filter((r) => r !== id) } });
    }

    await prisma.paraNote.delete({ where: { id } });
    await logEvent(user.id, 'para_deleted', `Deleted PARA note: ${existing.title}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PARA delete error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
