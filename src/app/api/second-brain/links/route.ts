import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { addLink, logEvent } from '@/lib/second-brain/service';

async function getNode(type: string, id: string, userId: string) {
  if (type === 'SOURCE') {
    return prisma.secondBrainSource.findFirst({ where: { id, userId } });
  }
  return prisma.secondBrainConcept.findFirst({ where: { id, userId } });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const sourceType = String(body?.sourceType || 'CONCEPT').toUpperCase();
    const targetType = String(body?.targetType || 'CONCEPT').toUpperCase();
    const sourceId = String(body?.sourceId || '');
    const targetId = String(body?.targetId || '');
    const relation = String(body?.relation || 'related').slice(0, 60) || 'related';

    if (!['SOURCE', 'CONCEPT'].includes(sourceType) || !['SOURCE', 'CONCEPT'].includes(targetType)) {
      return NextResponse.json({ error: 'Invalid link type' }, { status: 400 });
    }
    if (!sourceId || !targetId) return NextResponse.json({ error: 'sourceId and targetId are required' }, { status: 400 });
    if (sourceType === targetType && sourceId === targetId) {
      return NextResponse.json({ error: 'Cannot link a node to itself' }, { status: 400 });
    }

    const [source, target] = await Promise.all([
      getNode(sourceType, sourceId, user.id),
      getNode(targetType, targetId, user.id),
    ]);
    if (!source || !target) return NextResponse.json({ error: 'Node not found' }, { status: 404 });

    const link = await addLink(user.id, sourceType, sourceId, targetType, targetId, relation);
    if (!link) return NextResponse.json({ error: 'Cannot link a node to itself' }, { status: 400 });

    await logEvent(user.id, 'link_created', `Linked ${source.title} ↔ ${target.title}`, relation);
    return NextResponse.json(link, { status: 201 });
  } catch (error) {
    console.error('Create link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = String(body?.id || '');
    const relation = String(body?.relation || '').trim().slice(0, 60);
    if (!id || !relation) return NextResponse.json({ error: 'id and relation are required' }, { status: 400 });

    const existing = await prisma.secondBrainLink.findFirst({ where: { id, userId: user.id } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const updated = await prisma.secondBrainLink.update({ where: { id }, data: { relation } });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Update link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    const link = await prisma.secondBrainLink.findFirst({ where: { id, userId: user.id } });
    if (!link) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await prisma.secondBrainLink.delete({ where: { id } });
    await logEvent(user.id, 'link_deleted', 'Removed a connection', `${link.relation} (${link.sourceId} → ${link.targetId})`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete link error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
