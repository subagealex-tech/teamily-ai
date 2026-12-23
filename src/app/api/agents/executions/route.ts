import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get('agentId');
  const limit = Math.min(Number(searchParams.get('limit')) || 30, 100);

  const executions = await prisma.agentExecution.findMany({
    where: agentId ? { agentId } : undefined,
    include: { agent: { select: { id: true, name: true, type: true } } },
    orderBy: { startedAt: 'desc' },
    take: limit,
  });

  return NextResponse.json({ executions, total: executions.length });
}
