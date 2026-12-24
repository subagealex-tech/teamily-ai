import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent } from '@/lib/second-brain/service';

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

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const sources = await prisma.secondBrainSource.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        type: true,
        author: true,
        url: true,
        summary: true,
        keyTakeaways: true,
        tags: true,
        domains: true,
        status: true,
        error: true,
        createdAt: true,
        processedAt: true,
        content: true,
      },
    });

    return NextResponse.json(sources.map(({ content, ...source }) => ({ ...source, contentLength: content?.length || 0 })));
  } catch (error) {
    console.error('Second brain sources error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as any;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (!content) return NextResponse.json({ error: 'Content is required' }, { status: 400 });

    const title = (typeof body?.title === 'string' && body.title.trim()) || content.split(/\r?\n/)[0].slice(0, 160) || 'Quick note';
    const source = await prisma.secondBrainSource.create({
      data: {
        userId: user.id,
        title: title.slice(0, 160),
        type: 'note',
        content: content.slice(0, 200000),
        summary: content.slice(0, 1000),
        tags: normalizeTags(body?.tags),
        status: 'ready',
        processedAt: new Date(),
      },
    });

    await logEvent(user.id, 'capture', `Captured ${source.title}`, 'Quick note saved to the inbox');
    return NextResponse.json(source, { status: 201 });
  } catch (error) {
    console.error('Quick capture error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}