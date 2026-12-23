import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get('teamId');
    const type = searchParams.get('type');

    const chats = await prisma.chat.findMany({
      where: {
        participants: {
          some: { userId: user.id },
        },
        ...(teamId && { teamId }),
        ...(type && { type: type as any }),
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, name: true, avatar: true, email: true } },
            agent: { select: { id: true, name: true, type: true } },
          },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: { sender: true, agent: true },
        },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json(chats);
  } catch (error) {
    console.error('Error fetching chats:', error);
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
    const { name, description, type, teamId, participantIds, agentIds } = body;

    if (!name && type !== 'DIRECT') {
      return NextResponse.json({ error: 'Chat name is required' }, { status: 400 });
    }

    // For direct chats, check if one already exists
    if (type === 'DIRECT' && participantIds?.length === 1) {
      const existingChat = await prisma.chat.findFirst({
        where: {
          type: 'DIRECT',
          participants: {
            every: {
              userId: { in: [user.id, participantIds[0]] },
            },
          },
        },
        include: {
          participants: {
            include: {
              user: { select: { id: true, name: true, avatar: true, email: true } },
              agent: { select: { id: true, name: true, type: true } },
            },
          },
        },
      });

      if (existingChat) {
        return NextResponse.json(existingChat);
      }
    }

    const chat = await prisma.chat.create({
      data: {
        name,
        description,
        type: type || 'GROUP',
        teamId,
        participants: {
          create: [
            { userId: user.id, role: 'OWNER' },
            ...(participantIds?.map((id: string) => ({ userId: id, role: 'MEMBER' })) || []),
            ...(agentIds?.map((id: string) => ({ agentId: id, role: 'BOT' })) || []),
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, name: true, avatar: true, email: true } },
            agent: { select: { id: true, name: true, type: true } },
          },
        },
      },
    });

    return NextResponse.json(chat, { status: 201 });
  } catch (error) {
    console.error('Error creating chat:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}