import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { processSource } from '@/lib/second-brain/service';
import { fetchUrlText } from '@/lib/second-brain/source-fetch';

const TYPE_ALIASES: Record<string, string> = {
  book: 'book',
  books: 'book',
  article: 'article',
  articles: 'article',
  post: 'post',
  posts: 'post',
  note: 'note',
  notes: 'note',
  video: 'video',
  podcast: 'podcast',
  pdf: 'pdf',
  document: 'document',
  paper: 'pdf',
};

function normalizeType(value: unknown): string {
  if (typeof value !== 'string') return 'note';
  return TYPE_ALIASES[value.trim().toLowerCase()] || 'note';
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
    return value
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 30);
  }
  return [];
}

function deriveTitle(content: string): string {
  const line = content
    .split(/\r?\n/)
    .map((item) => item.replace(/^#+\s*/, '').trim())
    .find((item) => item.length > 0);
  return (line || 'Untitled source').slice(0, 160);
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as any;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    const depth = body.depth === 'detailed' ? 'detailed' : 'standard';
    const tags = normalizeTags(body.tags);

    let sourceId = typeof body.sourceId === 'string' ? body.sourceId : null;
    let source = sourceId
      ? await prisma.secondBrainSource.findFirst({ where: { id: sourceId, userId: user.id } })
      : null;

    if (sourceId && !source) return NextResponse.json({ error: 'Source not found' }, { status: 404 });

    let content = typeof body.content === 'string' ? body.content : source?.content || '';
    let url = typeof body.url === 'string' ? body.url : source?.url || null;
    let title = typeof body.title === 'string' ? body.title.trim() : source?.title || '';
    let type = normalizeType(body.type || source?.type);
    let author = typeof body.author === 'string' ? body.author.trim() : source?.author || null;

    if (!content.trim() && url) {
      content = await fetchUrlText(url);
    }
    if (!content.trim()) {
      return NextResponse.json({ error: 'Provide source text or a valid URL' }, { status: 400 });
    }
    if (!title) title = deriveTitle(content);
    if (content.length > 200000) content = content.slice(0, 200000);

    if (!source) {
      source = await prisma.secondBrainSource.create({
        data: {
          userId: user.id,
          title: title || 'Untitled source',
          type,
          author: author || null,
          url: url || null,
          content,
          tags,
          status: 'processing',
        },
      });
    } else {
      source = await prisma.secondBrainSource.update({
        where: { id: source.id },
        data: {
          title: title || source.title,
          type,
          author: author || source.author,
          url: url || source.url,
          content,
          tags: tags.length ? tags : source.tags,
          status: 'processing',
          error: null,
        },
      });
    }

    try {
      const result = await processSource(user.id, source.id, depth);
      return NextResponse.json(result, { status: 201 });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return NextResponse.json({ error: message, sourceId: source.id }, { status: 500 });
    }
  } catch (error) {
    console.error('Ingest error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}