import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { parseVaultArchive } from '@/lib/second-brain/vault';
import { logEvent } from '@/lib/second-brain/service';

function pickSource(source: any, userId: string) {
  return {
    id: source.id,
    userId,
    title: String(source.title || 'Untitled source'),
    type: String(source.type || 'note'),
    author: source.author ?? null,
    url: source.url ?? null,
    summary: source.summary ?? null,
    content: source.content || '',
    keyTakeaways: source.keyTakeaways ?? null,
    tags: Array.isArray(source.tags) ? source.tags : [],
    domains: Array.isArray(source.domains) ? source.domains : [],
    status: String(source.status || 'ready'),
    error: source.error ?? null,
    processedAt: source.processedAt ?? null,
    createdAt: source.createdAt ? new Date(source.createdAt) : new Date(),
    updatedAt: new Date(),
  };
}

function pickConcept(concept: any, userId: string, usedSlugs: Set<string>) {
  let slug = String(concept.slug || concept.title || 'concept')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'concept';
  let counter = 2;
  while (usedSlugs.has(slug)) {
    slug = `${slug.slice(0, 100)}-${counter}`;
    counter++;
  }
  usedSlugs.add(slug);

  return {
    id: concept.id,
    userId,
    title: String(concept.title || 'Untitled concept'),
    slug,
    definition: concept.definition ?? null,
    body: concept.body ?? null,
    summary: concept.summary ?? null,
    type: String(concept.type || 'concept'),
    domain: concept.domain ?? null,
    tags: Array.isArray(concept.tags) ? concept.tags : [],
    importance: typeof concept.importance === 'number' ? concept.importance : 0.5,
    createdAt: concept.createdAt ? new Date(concept.createdAt) : new Date(),
    updatedAt: new Date(),
  };
}

function pickLink(link: any, userId: string) {
  return {
    id: link.id,
    userId,
    sourceType: String(link.sourceType || 'CONCEPT'),
    sourceId: String(link.sourceId),
    targetType: String(link.targetType || 'CONCEPT'),
    targetId: String(link.targetId),
    relation: String(link.relation || 'related').slice(0, 60),
    weight: typeof link.weight === 'number' ? link.weight : 1,
    createdAt: link.createdAt ? new Date(link.createdAt) : new Date(),
  };
}

function pickEvent(event: any, userId: string) {
  return {
    id: event.id,
    userId,
    type: String(event.type || 'event'),
    title: String(event.title || 'Vault event'),
    body: event.body ?? null,
    createdAt: event.createdAt ? new Date(event.createdAt) : new Date(),
  };
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let manifest: any;
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return NextResponse.json({ error: 'A vault file is required' }, { status: 400 });
      }
      manifest = await parseVaultArchive(Buffer.from(await file.arrayBuffer()));
    } else {
      const raw = await request.text();
      if (!raw) return NextResponse.json({ error: 'Empty import payload' }, { status: 400 });
      manifest = await parseVaultArchive(Buffer.from(raw));
    }

    const sources = Array.isArray(manifest.sources) ? manifest.sources : [];
    const concepts = Array.isArray(manifest.concepts) ? manifest.concepts : [];
    const links = Array.isArray(manifest.links) ? manifest.links : [];
    const events = Array.isArray(manifest.events) ? manifest.events : [];

    if (!sources.length && !concepts.length) {
      return NextResponse.json({ error: 'The vault archive is empty' }, { status: 400 });
    }

    const usedSlugs = new Set<string>(concepts.map((concept: any) => String(concept.slug || '')).filter(Boolean));
    const sourceData = sources.map((source: any) => pickSource(source, user.id));
    const conceptData = concepts.map((concept: any) => pickConcept(concept, user.id, usedSlugs));
    const linkData = links.map((link: any) => pickLink(link, user.id));
    const eventData = events.map((event: any) => pickEvent(event, user.id));

    await prisma.$transaction([
      prisma.secondBrainLink.deleteMany({ where: { userId: user.id } }),
      prisma.secondBrainEvent.deleteMany({ where: { userId: user.id } }),
      prisma.secondBrainSource.deleteMany({ where: { userId: user.id } }),
      prisma.secondBrainConcept.deleteMany({ where: { userId: user.id } }),
      prisma.secondBrainSource.createMany({ data: sourceData }),
      prisma.secondBrainConcept.createMany({ data: conceptData }),
      prisma.secondBrainLink.createMany({ data: linkData }),
      prisma.secondBrainEvent.createMany({ data: eventData }),
    ]);

    await logEvent(user.id, 'import', `Imported vault (${sources.length} sources, ${concepts.length} concepts)`, `${links.length} links · ${events.length} events`);

    return NextResponse.json({
      sources: sourceData.length,
      concepts: conceptData.length,
      links: linkData.length,
      events: eventData.length,
    });
  } catch (error) {
    console.error('Second brain import error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: `Import failed: ${message}` }, { status: 400 });
  }
}