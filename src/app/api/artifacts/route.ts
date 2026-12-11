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
    const chatId = searchParams.get('chatId');
    const teamId = searchParams.get('teamId');
    const type = searchParams.get('type');

    const artifacts = await prisma.artifact.findMany({
      where: {
        OR: [
          { creatorId: user.id },
          { collaborators: { some: { userId: user.id } } },
          { chat: { participants: { some: { userId: user.id } } } },
          { team: { memberships: { some: { userId: user.id } } } },
        ],
        ...(chatId && { chatId }),
        ...(teamId && { teamId }),
        ...(type && { type: type as any }),
      },
      include: {
        creator: { select: { id: true, name: true, avatar: true } },
        chat: { select: { id: true, name: true } },
        team: { select: { id: true, name: true } },
        collaborators: {
          include: { user: { select: { id: true, name: true, avatar: true } } },
        },
        _count: { select: { versions: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json(artifacts);
  } catch (error) {
    console.error('Error fetching artifacts:', error);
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
    const { title, description, type, content, chatId, teamId, isPublic } = body;

    if (!title || !type || !content) {
      return NextResponse.json({ error: 'Title, type, and content are required' }, { status: 400 });
    }

    // Verify access to chat/team
    if (chatId) {
      const chat = await prisma.chat.findUnique({
        where: { id: chatId },
        include: { participants: true },
      });
      if (!chat || !chat.participants.some(p => p.userId === user.id)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    if (teamId) {
      const membership = await prisma.membership.findUnique({
        where: { userId_teamId: { userId: user.id, teamId } },
      });
      if (!membership) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const artifact = await prisma.artifact.create({
      data: {
        title,
        description,
        type,
        content,
        chatId,
        teamId,
        creatorId: user.id,
        isPublic: isPublic || false,
        versions: {
          create: {
            version: 1,
            content,
            title,
            description,
            createdBy: user.id,
          },
        },
      },
      include: {
        creator: { select: { id: true, name: true, avatar: true } },
        versions: true,
      },
    });

    return NextResponse.json(artifact, { status: 201 });
  } catch (error) {
    console.error('Error creating artifact:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}