import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { deleteLinksForNode, logEvent, nodeLinkWhere } from '@/lib/second-brain/service';
import { embedOne, sourceEmbedText } from '@/lib/second-brain/embeddings';
import { fetchUrlText } from '@/lib/second-brain/source-fetch';
import { normalizeDomain, normalizeSourceType, normalizeTags } from '@/lib/second-brain/text-utils';

function deriveTitle(content: string, url?: string | null): string {
  const line = content
    .split(/\r?\n/)
    .map((item) => item.replace(/^#+\s*/, '').trim())
    .find((item) => item.length > 0);
  if (line) return line.slice(0, 160);
  if (url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return 'Untitled source';
    }
  }
  return 'Untitled source';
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

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    let content = typeof body.content === 'string' ? body.content.slice(0, 200000) : '';
    const url = typeof body.url === 'string' && body.url.trim() ? body.url.trim().slice(0, 1000) : null;
    if (!content.trim() && url) {
      try {
        content = await fetchUrlText(url);
      } catch (error) {
        return NextResponse.json(
          { error: `Could not fetch URL: ${error instanceof Error ? error.message : 'network error'}` },
          { status: 400 },
        );
      }
    }

    if (!content.trim() && !url) {
      return NextResponse.json({ error: 'Content or URL is required' }, { status: 400 });
    }

    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : deriveTitle(content, url);
    const type = normalizeSourceType(body.type, 'note');
    const author = typeof body.author === 'string' && body.author.trim() ? body.author.trim().slice(0, 200) : null;
    const tags = normalizeTags(body.tags);
    const domains = Array.isArray(body.domains) || typeof body.domains === 'string'
      ? normalizeTags(body.domains).map((d) => normalizeDomain(d, d))
      : [];
    const status = body.status === 'ready' ? 'ready' : 'inbox';

    const vector = await embedOne(sourceEmbedText({ title, author, content, tags }));

    const source = await prisma.secondBrainSource.create({
      data: {
        userId: user.id,
        title,
        type,
        author,
        url,
        content,
        summary: typeof body.summary === 'string' ? body.summary.slice(0, 4000) : null,
        tags,
        domains,
        status,
        ...(vector ? { embedding: vector } : {}),
      },
    });

    await logEvent(user.id, 'capture', `Captured ${source.title}`, `${type} saved to inbox`);
    const { embedding: _embedding, ...cleanSource } = source;
    return NextResponse.json(cleanSource, { status: 201 });
  } catch (error) {
    console.error('Create source error:', error);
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
      await deleteLinksForNode(user.id, 'SOURCE', id);
    }
    const result = await prisma.secondBrainSource.deleteMany({ where: { userId: user.id, id: { in: ids } } });
    await logEvent(user.id, 'delete', `Deleted ${result.count} source${result.count === 1 ? '' : 's'}`);
    return NextResponse.json({ success: true, deleted: result.count });
  } catch (error) {
    console.error('Bulk delete sources error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
