import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateEmbedding } from '@/lib/embeddings';

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const teamId = searchParams.get('teamId');
    const chatId = searchParams.get('chatId');
    const agentId = searchParams.get('agentId');
    const limit = parseInt(searchParams.get('limit') || '50');
    const query = searchParams.get('q');

    let where: Record<string, unknown> = {
      OR: [
        { userId: user.id },
        { teamId: { in: await getUserTeamIds(user.id) } },
        { accessLevel: 'PUBLIC' },
      ],
    };

    if (type) where.type = type;
    if (teamId) where.teamId = teamId;
    if (chatId) where.chatId = chatId;
    if (agentId) where.agentId = agentId;

    let memories;

    if (query) {
      // Simple text search (semantic search via embeddings not available)
      memories = await prisma.memory.findMany({
        where: {
          ...where,
          content: { contains: query, mode: 'insensitive' },
        },
        take: limit,
        orderBy: { importance: 'desc' },
      });
    } else {
      memories = await prisma.memory.findMany({
        where,
        take: limit,
        orderBy: { importance: 'desc' },
      });
    }

    return NextResponse.json(memories);
  } catch (error) {
    console.error('Error fetching memories:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { content, type, chatId, messageId, teamId, agentId, metadata, importance, accessLevel, tags } = body;

    if (!content || !type) {
      return NextResponse.json({ error: 'Content and type are required' }, { status: 400 });
    }

    // Generate embedding for semantic search
    const embedding = await generateEmbedding(content);

    const memory = await prisma.memory.create({
      data: {
        userId: user.id,
        chatId,
        messageId,
        teamId,
        agentId,
        type,
        content,
        metadata: metadata || {},
        importance: importance || 0.5,
        accessLevel: accessLevel || 'PRIVATE',
        tags: tags || [],
      },
    });

    return NextResponse.json(memory, { status: 201 });
  } catch (error) {
    console.error('Error creating memory:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    const existing = await prisma.memory.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    await prisma.memory.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting memory:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function getUserTeamIds(userId: string): Promise<string[]> {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    select: { teamId: true },
  });
  return memberships.map(m => m.teamId);
}