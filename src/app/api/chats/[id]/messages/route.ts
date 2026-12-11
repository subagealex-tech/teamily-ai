import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get('cursor');
    const limit = parseInt(searchParams.get('limit') || '50');
    const before = searchParams.get('before');

    const chat = await prisma.chat.findUnique({
      where: { id },
      include: { participants: true },
    });

    if (!chat) {
      return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    }

    const isParticipant = chat.participants.some(p => p.userId === user.id);
    if (!isParticipant) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const messages = await prisma.message.findMany({
      where: {
        chatId: id,
        ...(cursor && { id: { lt: cursor } }),
        ...(before && { createdAt: { lt: new Date(before) } }),
      },
      take: limit + 1,
      orderBy: { createdAt: 'desc' },
      include: {
        sender: { select: { id: true, name: true, avatar: true } },
        agent: { select: { id: true, name: true, type: true } },
        replyTo: {
          include: {
            sender: { select: { id: true, name: true } },
            agent: { select: { id: true, name: true } },
          },
        },
        artifacts: true,
      },
    });

    let nextCursor: string | undefined;
    if (messages.length > limit) {
      const nextMessage = messages.pop();
      nextCursor = nextMessage!.id;
    }

    return NextResponse.json({
      messages: messages.reverse(),
      nextCursor,
    });
  } catch (error) {
    console.error('Error fetching messages:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { content, contentType, replyToId, metadata } = body;

    if (!content) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    const chat = await prisma.chat.findUnique({
      where: { id },
      include: { participants: true },
    });

    if (!chat) {
      return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    }

    const isParticipant = chat.participants.some(p => p.userId === user.id);
    if (!isParticipant) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const message = await prisma.message.create({
      data: {
        chatId: id,
        senderId: user.id,
        role: 'USER',
        content,
        contentType: contentType || 'TEXT',
        replyToId,
        metadata: metadata || {},
      },
      include: {
        sender: { select: { id: true, name: true, avatar: true } },
        replyTo: {
          include: {
            sender: { select: { id: true, name: true } },
            agent: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Update chat updatedAt
    await prisma.chat.update({
      where: { id },
      data: { updatedAt: new Date() },
    });

    return NextResponse.json(message, { status: 201 });
  } catch (error) {
    console.error('Error creating message:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}