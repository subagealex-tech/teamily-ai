import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { processSource } from '@/lib/second-brain/service';
import { fetchUrlText } from '@/lib/second-brain/source-fetch';
import { normalizeSourceType, normalizeTags } from '@/lib/second-brain/text-utils';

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

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    const depth = body.depth === 'detailed' ? 'detailed' : 'standard';
    const mode = body.mode === 'instant' ? 'instant' : 'ai';
    const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : undefined;
    const tags = normalizeTags(body.tags);
    const domains = normalizeTags(body.domains, [], 15);

    const sourceId = typeof body.sourceId === 'string' ? body.sourceId : null;
    let source = sourceId
      ? await prisma.secondBrainSource.findFirst({ where: { id: sourceId, userId: user.id } })
      : null;

    if (sourceId && !source) return NextResponse.json({ error: 'Source not found' }, { status: 404 });

    let content = typeof body.content === 'string' ? body.content : source?.content || '';
    const url = typeof body.url === 'string' ? body.url.trim() : source?.url || null;
    let title = typeof body.title === 'string' ? body.title.trim() : source?.title || '';
    const type = body.type !== undefined ? normalizeSourceType(body.type) : normalizeSourceType(source?.type);
    const author = typeof body.author === 'string' ? body.author.trim() : source?.author || null;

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
          domains,
          status: 'processing',
        },
      });
    } else {
      source = await prisma.secondBrainSource.update({
        where: { id: source.id },
        data: {
          title: title || source.title,
          type,
          author: author !== null ? author || null : source.author,
          url: url !== null ? url || null : source.url,
          content,
          tags: tags.length ? tags : source.tags,
          domains: domains.length ? domains : source.domains,
          status: 'processing',
          error: null,
        },
      });
    }

    try {
      const result = await processSource(user.id, source.id, depth, { mode, model });
      return NextResponse.json(result, { status: sourceId ? 200 : 201 });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      const statusCode = message.includes('no text') ? 400 : 500;
      return NextResponse.json({ error: message, sourceId: source.id }, { status: statusCode });
    }
  } catch (error) {
    console.error('Ingest error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
