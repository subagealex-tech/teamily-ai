import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAIProviderCredentials } from '@/lib/ai-client';
import { toSpeakableText, VOICE_STYLE_INSTRUCTIONS, VoiceStyle } from '@/lib/voice-utils';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json().catch(() => ({}));
    const input = toSpeakableText(body.text || '');
    if (!input) return NextResponse.json({ error: 'No text to speak', fallback: 'browser' }, { status: 400 });

    const creds = await getAIProviderCredentials(user.id);
    if (!creds) {
      return NextResponse.json(
        { error: 'No AI provider key configured. Using built-in browser voice instead.', fallback: 'browser' },
        { status: 503 }
      );
    }

    const isGroq = creds.provider === 'groq';
    const isOpenAI = creds.provider === 'openai' || creds.provider === 'env';
    if (!isGroq && !isOpenAI) {
      return NextResponse.json(
        { error: `Neural speech is not available for ${creds.provider}. Using built-in browser voice instead.`, fallback: 'browser' },
        { status: 400 }
      );
    }

    const base = (creds.baseURL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const isDefaultModel = !body.model;
    const primaryModel = isGroq ? 'playai-tts' : 'gpt-4o-tts';
    const models = isDefaultModel ? (isGroq ? [primaryModel] : [primaryModel, 'gpt-4o-mini-tts']) : [String(body.model)];
    const voice = String(body.voice || (isGroq ? 'Ava-PlayAI' : 'coral'));
    const style = (VOICE_STYLE_INSTRUCTIONS[body.style as VoiceStyle] ? body.style as VoiceStyle : 'natural') as VoiceStyle;
    const styleInstruction = isGroq ? '' : VOICE_STYLE_INSTRUCTIONS[style];
    const instructions = [styleInstruction, body.instructions ? String(body.instructions).slice(0, 500) : '']
      .filter(Boolean)
      .join(' ');

    let lastError = '';

    for (const model of models) {
      const payload: Record<string, unknown> = {
        model,
        input,
        voice,
        response_format: 'mp3',
      };
      if (instructions) payload.instructions = instructions;
      if (body.speed) payload.speed = Math.min(Math.max(Number(body.speed) || 1, 0.25), 4);

      const res = await fetch(`${base}/audio/speech`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45_000),
      });

      if (res.ok) {
        const audio = await res.arrayBuffer();
        return new NextResponse(audio, {
          status: 200,
          headers: {
            'Content-Type': res.headers.get('content-type') || 'audio/mpeg',
            'Cache-Control': 'no-store',
            'X-Voice-Provider': creds.provider,
            'X-Voice-Model': model,
          },
        });
      }

      lastError = `Speech provider returned ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`;
      // Fall back to the lighter, more widely available model for a transient failure
      if (isDefaultModel && model === primaryModel && !isGroq) continue;
      break;
    }

    return NextResponse.json(
      { error: lastError || 'Speech generation failed', fallback: 'browser' },
      { status: 502 }
    );
  } catch (err) {
    console.error('Voice speak error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Speech synthesis failed', fallback: 'browser' },
      { status: 500 }
    );
  }
}
