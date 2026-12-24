import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { buildVaultFiles } from '@/lib/second-brain/vault';
import { createZip } from '@/lib/second-brain/vault';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [sources, concepts, links, events] = await Promise.all([
      prisma.secondBrainSource.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } }),
      prisma.secondBrainConcept.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
      prisma.secondBrainLink.findMany({ where: { userId: user.id } }),
      prisma.secondBrainEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
    ]);

    const { files } = buildVaultFiles({ sources, concepts, links, events });
    const archive = createZip(files);
    const date = new Date().toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(archive), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="second-brain-vault-${date}.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Second brain export error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}