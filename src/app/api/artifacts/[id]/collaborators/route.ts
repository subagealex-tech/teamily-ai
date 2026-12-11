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

    const artifact = await prisma.artifact.findUnique({
      where: { id },
      include: { collaborators: true },
    });

    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    const isCreator = artifact.creatorId === user.id;
    const isCollaborator = artifact.collaborators.some(c => c.userId === user.id);

    if (!isCreator && !isCollaborator) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const collaborators = await prisma.artifactCollaborator.findMany({
      where: { artifactId: id },
      include: { user: { select: { id: true, name: true, avatar: true, email: true } } },
    });

    return NextResponse.json(collaborators);
  } catch (error) {
    console.error('Error fetching collaborators:', error);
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
    const { userId, permission } = body;

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const artifact = await prisma.artifact.findUnique({
      where: { id },
    });

    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    if (artifact.creatorId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const collaborator = await prisma.artifactCollaborator.upsert({
      where: { artifactId_userId: { artifactId: id, userId } },
      update: { permission: permission || 'EDIT' },
      create: { artifactId: id, userId, permission: permission || 'EDIT' },
      include: { user: { select: { id: true, name: true, avatar: true, email: true } } },
    });

    return NextResponse.json(collaborator, { status: 201 });
  } catch (error) {
    console.error('Error adding collaborator:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}