import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logEvent } from '@/lib/second-brain/service';
import { extractKeywords } from '@/lib/second-brain/nlp';
import { extractWikilinks, normalizeTags, stripMarkdown } from '@/lib/second-brain/text-utils';
import {
  BUILTIN_TEMPLATES,
  normalizeCategory,
  autoRelatedFromWikilinks,
  sanitizeRelated,
  sanitizeConceptLinks,
  syncSymmetricRelated,
} from '@/lib/second-brain/para';

async function ensureParaInitialized(userId: string) {
  await prisma.$transaction(async (tx) => {
    const lockKey = `${userId}:para_init`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const initialized = await tx.secondBrainEvent.findFirst({
      where: { userId, type: 'para_init' },
      select: { id: true },
    });
    if (initialized) return;

    const createdTemplates: { id: string; title: string }[] = [];
    for (const tpl of BUILTIN_TEMPLATES) {
      const created = await tx.paraNote.create({
        data: {
          userId,
          title: tpl.title,
          category: 'template',
          type: 'template',
          status: 'template',
          content: tpl.content,
          summary: tpl.summary,
          tags: tpl.tags,
        },
        select: { id: true, title: true },
      });
      createdTemplates.push(created);
    }

    const welcomeContent = `Welcome to your **P.A.R.A. workspace** — a second brain organized by *actionability* instead of topic.

## The four buckets (plus Inbox & Templates)
- **Inbox** — capture everything here first, then sort it.
- **Projects** — short-term efforts with a clear outcome and deadline (e.g., "Launch v2", "Write conference talk").
- **Areas** — ongoing responsibilities you maintain over time (e.g., "Health", "Finances", "Engineering").
- **Resources** — topics of interest, references, and ideas you may use later.
- **Archives** — inactive projects and notes you want to keep without cluttering active work.
- **900-Templates** — reusable note blueprints. Open a template and click **Use template**.

## What you can do here
1. Click **AI Process** to turn messy raw thoughts into a structured note with real local AI.
2. Use **[[Wikilinks]]** like [[First Principles Thinking]] and link vault concepts in the sidebar.
3. Click **Suggest links** to find semantically related notes in both PARA and your Wiki.
4. Promote any mature note to a permanent Wiki concept with **Promote to Wiki**.

## Your first action
- [ ] Sort this note into an Area or Resource using the folder buttons above!`;

    const welcome = await tx.paraNote.create({
      data: {
        userId,
        title: 'Start here — How P.A.R.A. works',
        category: 'inbox',
        type: 'note',
        status: 'active',
        content: welcomeContent,
        summary: 'A quick guide to organizing notes with Projects, Areas, Resources, and Archives.',
        tags: ['welcome', 'para', 'productivity'],
        related: createdTemplates.map((t) => t.id),
        pinned: true,
      },
    });
    for (const t of createdTemplates) {
      await tx.paraNote.update({ where: { id: t.id }, data: { related: [welcome.id] } });
    }

    await tx.secondBrainEvent.create({
      data: {
        userId,
        type: 'para_init',
        title: 'Initialized P.A.R.A. workspace',
        body: `${createdTemplates.length} templates and a welcome guide ready`,
      },
    });
  }, { timeout: 30000, maxWait: 15000 });
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await ensureParaInitialized(user.id);

    const notes = await prisma.paraNote.findMany({
      where: { userId: user.id },
      orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
    });
    return NextResponse.json(notes);
  } catch (error) {
    console.error('PARA list error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });

    if (body.action === 'seed-templates') {
      const existing = await prisma.paraNote.findMany({ where: { userId: user.id, category: 'template' }, select: { title: true } });
      const titles = new Set(existing.map((e) => e.title.toLowerCase()));
      let created = 0;
      for (const tpl of BUILTIN_TEMPLATES) {
        if (titles.has(tpl.title.toLowerCase())) continue;
        await prisma.paraNote.create({
          data: {
            userId: user.id,
            title: tpl.title,
            category: 'template',
            type: 'template',
            status: 'template',
            content: tpl.content,
            summary: tpl.summary,
            tags: tpl.tags,
          },
        });
        created++;
      }
      const notes = await prisma.paraNote.findMany({ where: { userId: user.id }, orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }] });
      return NextResponse.json({ created, notes });
    }

    const rawContent = typeof body.content === 'string' ? body.content.slice(0, 60000) : '';
    const title = typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : (rawContent.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean) || 'Untitled note').slice(0, 120);
    const category = normalizeCategory(body.category, body.type === 'template' ? 'template' : 'inbox');
    const isTemplate = category === 'template' || body.type === 'template';
    const type = typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 40) : isTemplate ? 'template' : 'note';
    const status = typeof body.status === 'string' && body.status.trim() ? body.status.trim().slice(0, 40) : isTemplate ? 'template' : 'active';
    const tags = normalizeTags(body.tags, rawContent ? extractKeywords(rawContent, 3).map((k) => k.replace(/\s+/g, '-')) : []);
    const summary = typeof body.summary === 'string' && body.summary.trim() ? body.summary.trim().slice(0, 1000) : stripMarkdown(rawContent).slice(0, 240) || null;

    const rawClientId = typeof body.id === 'string' ? body.id.trim() : '';
    const clientId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawClientId) ? rawClientId : null;
    if (clientId) {
      const existing = await prisma.paraNote.findFirst({ where: { id: clientId, userId: user.id } });
      if (existing) return NextResponse.json(existing, { status: 200 });
    }

    const allNotes = await prisma.paraNote.findMany({ where: { userId: user.id }, select: { id: true, title: true } });
    const manualRelated = await sanitizeRelated(user.id, body.related, '');
    const related = [...new Set([...manualRelated, ...autoRelatedFromWikilinks(rawContent, allNotes)])];
    const conceptLinks = await sanitizeConceptLinks(user.id, body.conceptLinks);

    const note = await prisma.paraNote.create({
      data: {
        ...(clientId ? { id: clientId } : {}),
        userId: user.id,
        title,
        category,
        type,
        status,
        content: rawContent,
        summary,
        tags,
        related,
        conceptLinks,
        pinned: Boolean(body.pinned),
      },
    });

    await syncSymmetricRelated(user.id, note.id, [], related);
    await logEvent(user.id, 'para_created', `PARA: ${note.title}`, `Saved to ${category}`);
    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    console.error('PARA create error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const ids = (new URL(request.url).searchParams.get('ids') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200);
    if (!ids.length) return NextResponse.json({ error: 'ids is required' }, { status: 400 });

    const others = await prisma.paraNote.findMany({
      where: { userId: user.id, related: { hasSome: ids } },
      select: { id: true, related: true },
    });
    for (const other of others) {
      await prisma.paraNote.update({ where: { id: other.id }, data: { related: other.related.filter((r) => !ids.includes(r)) } });
    }
    const result = await prisma.paraNote.deleteMany({ where: { userId: user.id, id: { in: ids } } });
    return NextResponse.json({ success: true, deleted: result.count });
  } catch (error) {
    console.error('PARA bulk delete error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
