import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { buildVaultFiles, createZip } from '@/lib/second-brain/vault';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const format = new URL(request.url).searchParams.get('format') || 'zip';

    const [sources, concepts, links, events, paraNotes] = await Promise.all([
      prisma.secondBrainSource.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } }),
      prisma.secondBrainConcept.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
      prisma.secondBrainLink.findMany({ where: { userId: user.id } }),
      prisma.secondBrainEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
      prisma.paraNote.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
    ]);

    const { files, manifest } = buildVaultFiles({ sources, concepts, links, events, paraNotes });
    const date = new Date().toISOString().slice(0, 10);

    if (format === 'json') {
      return new NextResponse(JSON.stringify(manifest, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="second-brain-${date}.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const archive = createZip(files);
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
