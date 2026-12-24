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
    const source = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
    if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(source);
  } catch (error) {
    console.error('Second brain source detail error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const existing = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const body = (await request.json().catch(() => null)) as any;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    const source = await prisma.secondBrainSource.update({
      where: { id },
      data: {
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : existing.title,
        type: typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 40) : existing.type,
        author: body.author !== undefined ? (typeof body.author === 'string' && body.author.trim() ? body.author.trim() : null) : existing.author,
        url: body.url !== undefined ? (typeof body.url === 'string' && body.url.trim() ? body.url.trim() : null) : existing.url,
        summary: typeof body.summary === 'string' ? body.summary.slice(0, 4000) : existing.summary,
        content: typeof body.content === 'string' ? body.content.slice(0, 200000) : existing.content,
        keyTakeaways: typeof body.keyTakeaways === 'string' ? body.keyTakeaways.slice(0, 8000) : existing.keyTakeaways,
        tags: body.tags !== undefined ? normalizeTags(body.tags, existing.tags) : existing.tags,
        domains: body.domains !== undefined ? normalizeTags(body.domains, existing.domains) : existing.domains,
        status: typeof body.status === 'string' ? body.status.slice(0, 40) : existing.status,
        processedAt: body.processedAt ? new Date(body.processedAt) : existing.processedAt,
      },
    });

    await logEvent(user.id, 'update', `Updated ${source.title}`, 'Source details updated');
    return NextResponse.json(source);
  } catch (error) {
    console.error('Update source error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const existing = await prisma.secondBrainSource.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await prisma.secondBrainLink.deleteMany({
      where: {
        OR: [
          { sourceType: 'SOURCE', sourceId: id },
          { targetType: 'SOURCE', targetId: id },
        ],
      },
    });
    await prisma.secondBrainSource.delete({ where: { id } });
    await logEvent(user.id, 'delete', `Deleted ${existing.title}`, 'Source removed from the vault');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete source error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}