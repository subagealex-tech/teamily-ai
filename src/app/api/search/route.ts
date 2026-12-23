import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    if (!q) return Response.json({ chats: [], messages: [], artifacts: [], memories: [] });

    const [chats, messages, artifacts, memories] = await Promise.all([
      prisma.chat.findMany({
        where: {
          participants: { some: { userId: user.id } },
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 10,
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.message.findMany({
        where: {
          chat: { participants: { some: { userId: user.id } } },
          content: { contains: q, mode: 'insensitive' },
        },
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: { chat: { select: { id: true, name: true } } },
      }),
      prisma.artifact.findMany({
        where: {
          OR: [
            { creatorId: user.id },
            { collaborators: { some: { userId: user.id } } },
            { isPublic: true },
          ],
          AND: [
            {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            },
          ],
        },
        take: 10,
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.memory.findMany({
        where: {
          OR: [{ userId: user.id }, { accessLevel: 'PUBLIC' as any }],
          content: { contains: q, mode: 'insensitive' },
        },
        take: 20,
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    return Response.json({ chats, messages, artifacts, memories });
  } catch (error) {
    console.error('Search error:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
