import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const keys = await prisma.apiKey.findMany({
      where: { userId: user.id, isActive: true },
      select: { id: true, provider: true, name: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ keys });
  } catch (error) {
    console.error('API keys GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch API keys' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { provider, name, keyValue } = body;

    if (!provider || !keyValue) {
      return NextResponse.json({ error: 'Provider and key are required' }, { status: 400 });
    }

    const keyName = name || provider;

    // Upsert: update existing or create new
    const existing = await prisma.apiKey.findUnique({
      where: { userId_provider: { userId: user.id, provider } },
    });

    let apiKey;
    if (existing) {
      apiKey = await prisma.apiKey.update({
        where: { id: existing.id },
        data: { keyValue, name: keyName, isActive: true },
      });
    } else {
      apiKey = await prisma.apiKey.create({
        data: { userId: user.id, provider, name: keyName, keyValue },
      });
    }

    return NextResponse.json({
      key: { id: apiKey.id, provider: apiKey.provider, name: apiKey.name, createdAt: apiKey.createdAt },
    });
  } catch (error) {
    console.error('API keys POST error:', error);
    return NextResponse.json({ error: 'Failed to save API key' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const provider = searchParams.get('provider');

    if (!provider) {
      return NextResponse.json({ error: 'Provider is required' }, { status: 400 });
    }

    await prisma.apiKey.deleteMany({
      where: { userId: user.id, provider },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('API keys DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete API key' }, { status: 500 });
  }
}