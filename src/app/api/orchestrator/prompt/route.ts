import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_JARVIS_ORCHESTRATOR_PROMPT } from '@/lib/jarvis-orchestrator-prompt';

let orchestratorPrompt: string = DEFAULT_JARVIS_ORCHESTRATOR_PROMPT;

export async function GET() {
  return NextResponse.json({
    id: 'jarvis_orchestrator',
    name: 'Jarvis Central Orchestrator',
    prompt: orchestratorPrompt,
    isActive: true,
    updatedAt: new Date().toISOString(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { prompt } = body;
    if (typeof prompt === 'string') {
      orchestratorPrompt = prompt;
      return NextResponse.json({ status: 'saved' });
    }
    return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to save prompt' }, { status: 500 });
  }
}
