import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { preferences: true },
    });

    if (!dbUser) return Response.json({ error: 'User not found' }, { status: 404 });

    return Response.json({
      user: {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        avatar: dbUser.avatar,
        createdAt: dbUser.createdAt,
      },
      preferences: dbUser.preferences || {
        theme: 'system',
        language: 'en',
        notificationsEnabled: true,
        emailNotifications: false,
      },
    });
  } catch (error) {
    console.error('User GET error:', error);
    return Response.json({ error: 'Failed to load user settings' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { name, avatar, preferences } = body || {};

    if (name !== undefined || avatar !== undefined) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...(name !== undefined ? { name: String(name) } : {}),
          ...(avatar !== undefined ? { avatar: String(avatar) } : {}),
        },
      });
    }

    let savedPrefs = null;
    if (preferences && typeof preferences === 'object') {
      const theme = ['light', 'dark', 'system'].includes(preferences.theme) ? preferences.theme : undefined;
      const language = typeof preferences.language === 'string' ? preferences.language : undefined;
      const notificationsEnabled = typeof preferences.notificationsEnabled === 'boolean' ? preferences.notificationsEnabled : undefined;
      const emailNotifications = typeof preferences.emailNotifications === 'boolean' ? preferences.emailNotifications : undefined;

      savedPrefs = await prisma.userPreferences.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          theme: theme || 'system',
          language: language || 'en',
          notificationsEnabled: notificationsEnabled ?? true,
          emailNotifications: emailNotifications ?? false,
        },
        update: {
          ...(theme ? { theme } : {}),
          ...(language ? { language } : {}),
          ...(notificationsEnabled !== undefined ? { notificationsEnabled } : {}),
          ...(emailNotifications !== undefined ? { emailNotifications } : {}),
        },
      });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      include: { preferences: true },
    });

    return Response.json({
      user: dbUser ? { id: dbUser.id, email: dbUser.email, name: dbUser.name, avatar: dbUser.avatar, createdAt: dbUser.createdAt } : null,
      preferences: dbUser?.preferences || savedPrefs,
    });
  } catch (error) {
    console.error('User PUT error:', error);
    return Response.json({ error: 'Failed to save user settings' }, { status: 500 });
  }
}
