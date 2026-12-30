import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const THEMES = ['system', 'light', 'dark'] as const;
const LANGUAGES = ['en', 'es', 'fr', 'de', 'ar', 'hi', 'ja', 'zh'] as const;

function sanitizePreferences(input: any) {
  if (!input || typeof input !== 'object') return null;
  const preferences: Record<string, unknown> = {};
  if (typeof input.theme === 'string' && (THEMES as readonly string[]).includes(input.theme)) {
    preferences.theme = input.theme;
  }
  if (typeof input.language === 'string' && (LANGUAGES as readonly string[]).includes(input.language)) {
    preferences.language = input.language;
  }
  if (typeof input.notificationsEnabled === 'boolean') preferences.notificationsEnabled = input.notificationsEnabled;
  if (typeof input.emailNotifications === 'boolean') preferences.emailNotifications = input.emailNotifications;
  return Object.keys(preferences).length ? preferences : null;
}

async function payload(userId: string) {
  const [user, preferences] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, avatar: true, createdAt: true },
    }),
    prisma.userPreferences.findUnique({ where: { userId } }),
  ]);
  return {
    user,
    preferences: preferences || {
      theme: 'system',
      language: 'en',
      notificationsEnabled: true,
      emailNotifications: false,
    },
  };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    return NextResponse.json(await payload(user.id));
  } catch (error) {
    console.error('User GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch user' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const data: { name?: string; avatar?: string } = {};
    if (typeof body.name === 'string') data.name = body.name.trim().slice(0, 120) || null;
    if (typeof body.avatar === 'string') data.avatar = body.avatar.trim().slice(0, 500) || null;

    const preferences = sanitizePreferences(body.preferences);

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: Object.keys(data).length ? data : {},
    });

    if (preferences) {
      await prisma.userPreferences.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...preferences },
        update: preferences,
      });
    }

    return NextResponse.json(await payload(user.id));
  } catch (error) {
    console.error('User PUT error:', error);
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  return PUT(request);
}