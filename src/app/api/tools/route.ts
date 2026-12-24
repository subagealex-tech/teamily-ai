import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { toolRegistry, DEFAULT_AGENT_TOOLS } from '@/tools/index';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const tools = toolRegistry.getAll().map(t => ({
    name: t.name,
    description: t.description || '',
    parameters: t.parameters,
    provider: t.name.startsWith('firecrawl_') || t.name === 'web_search' ? 'firecrawl' : 'built-in',
  }));
  return NextResponse.json({ tools, defaultTools: DEFAULT_AGENT_TOOLS, total: tools.length });
}
