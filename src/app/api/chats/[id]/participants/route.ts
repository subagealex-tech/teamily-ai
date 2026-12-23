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

    const participants = await prisma.chatParticipant.findMany({
      where: { chatId: id },
      include: {
        user: { select: { id: true, name: true, avatar: true, email: true } },
        agent: { select: { id: true, name: true, type: true, description: true } },
      },
    });

    return NextResponse.json(participants);
  } catch (error) {
    console.error('Error fetching participants:', error);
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
    const { userIds, agentIds } = body;

    const chat = await prisma.chat.findUnique({
      where: { id },
      include: { participants: true },
    });

    if (!chat) {
      return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    }

    const participant = chat.participants.find(p => p.userId === user.id);
    if (!participant || !['OWNER', 'ADMIN'].includes(participant.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const newParticipants = [];

    if (userIds?.length) {
      for (const userId of userIds) {
        const existing = chat.participants.find(p => p.userId === userId);
        if (!existing) {
          const created = await prisma.chatParticipant.create({
            data: { chatId: id, userId, role: 'MEMBER' },
            include: { user: { select: { id: true, name: true, avatar: true, email: true } } },
          });
          newParticipants.push(created);
        }
      }
    }

    if (agentIds?.length) {
      for (const agentId of agentIds) {
        const existing = chat.participants.find(p => p.agentId === agentId);
        if (!existing) {
          const created = await prisma.chatParticipant.create({
            data: { chatId: id, agentId, role: 'BOT' },
            include: { agent: { select: { id: true, name: true, type: true } } },
          });
          newParticipants.push(created);
        }
      }
    }

    return NextResponse.json(newParticipants, { status: 201 });
  } catch (error) {
    console.error('Error adding participants:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}