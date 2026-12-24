import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [concepts, sources, links, events] = await Promise.all([
      prisma.secondBrainConcept.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.secondBrainSource.findMany({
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
      }),
      prisma.secondBrainLink.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.secondBrainEvent.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const sourceCards = sources.map(({ content, ...source }) => ({
      ...source,
      contentLength: content?.length || 0,
    }));

    const domains = new Set(concepts.map((concept) => concept.domain).filter(Boolean));
    const tags = new Set(concepts.flatMap((concept) => concept.tags || []));
    const processing = sources.filter((source) => source.status === 'processing').length;
    const errors = sources.filter((source) => source.status === 'error').length;

    return NextResponse.json({
      concepts,
      sources: sourceCards,
      links,
      events,
      stats: {
        sources: sources.length,
        concepts: concepts.length,
        links: links.length,
        domains: domains.size,
        tags: tags.size,
        processing,
        errors,
      },
    });
  } catch (error) {
    console.error('Second brain graph error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}