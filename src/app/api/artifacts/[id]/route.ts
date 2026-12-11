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
    const version = searchParams.get('version');

    const artifact = await prisma.artifact.findUnique({
      where: { id },
      include: {
        creator: { select: { id: true, name: true, avatar: true } },
        chat: { select: { id: true, name: true } },
        team: { select: { id: true, name: true } },
        collaborators: {
          include: { user: { select: { id: true, name: true, avatar: true } } },
        },
        versions: {
          orderBy: { version: 'desc' },
          take: version ? 1 : 10,
          ...(version && { where: { version: parseInt(version) } }),
        },
      },
    });

    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    // Check access
    const isCreator = artifact.creatorId === user.id;
    const isCollaborator = artifact.collaborators.some(c => c.userId === user.id);
    const isChatParticipant = artifact.chatId
      ? await prisma.chatParticipant.findUnique({
          where: { chatId_userId: { chatId: artifact.chatId, userId: user.id } },
        })
      : false;
    const isTeamMember = artifact.teamId
      ? await prisma.membership.findUnique({
          where: { userId_teamId: { userId: user.id, teamId: artifact.teamId } },
        })
      : false;
    const isPublic = artifact.isPublic;

    if (!isCreator && !isCollaborator && !isChatParticipant && !isTeamMember && !isPublic) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(artifact);
  } catch (error) {
    console.error('Error fetching artifact:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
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
    const { title, description, content, type, isPublic, createVersion } = body;

    const artifact = await prisma.artifact.findUnique({
      where: { id },
      include: { collaborators: true },
    });

    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    const isCreator = artifact.creatorId === user.id;
    const collaborator = artifact.collaborators.find(c => c.userId === user.id);
    const canEdit = isCreator || (collaborator && ['EDIT', 'ADMIN'].includes(collaborator.permission));

    if (!canEdit) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (type !== undefined) updateData.type = type;
    if (isPublic !== undefined) updateData.isPublic = isPublic;

    if (content !== undefined) {
      updateData.content = content;
      updateData.version = { increment: 1 };

      if (createVersion !== false) {
        await prisma.artifactVersion.create({
          data: {
            artifactId: id,
            version: artifact.version + 1,
            content,
            title: title || artifact.title,
            description: description || artifact.description,
            createdBy: user.id,
          },
        });
      }
    }

    const updatedArtifact = await prisma.artifact.update({
      where: { id },
      data: updateData,
      include: {
        creator: { select: { id: true, name: true, avatar: true } },
        collaborators: {
          include: { user: { select: { id: true, name: true, avatar: true } } },
        },
      },
    });

    return NextResponse.json(updatedArtifact);
  } catch (error) {
    console.error('Error updating artifact:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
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
    });

    if (!artifact) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    if (artifact.creatorId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.artifact.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting artifact:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}