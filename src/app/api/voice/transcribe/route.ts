import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAIProviderCredentials } from '@/lib/ai-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Audio file is too large (max 25 MB)' }, { status: 413 });
    }

    const creds = await getAIProviderCredentials(user.id);
    if (!creds) {
      return NextResponse.json(
        { error: 'No AI provider key configured. Browser dictation is still available.', fallback: 'browser' },
        { status: 503 }
      );
    }
    const isGroq = creds.provider === 'groq';
    const isOpenAI = creds.provider === 'openai' || creds.provider === 'env';
    if (!isGroq && !isOpenAI) {
      return NextResponse.json(
        { error: `Cloud transcription is not available for ${creds.provider}.`, fallback: 'browser' },
        { status: 400 }
      );
    }

    const base = (creds.baseURL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const body = new FormData();
    body.append('file', file, file.name || 'audio.webm');
    body.append('model', String(form.get('model') || (isGroq ? 'whisper-large-v3' : 'whisper-1')));
    const language = form.get('language');
    if (language) body.append('language', String(language));

    const res = await fetch(`${base}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.apiKey}` },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json({ error: json?.error?.message || json?.error || `Transcription failed (${res.status})` }, { status: 502 });
    }
    return NextResponse.json({ text: String(json.text || '').trim(), provider: creds.provider });
  } catch (err) {
    console.error('Voice transcribe error:', err);
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Transcription failed' }, { status: 500 });
  }
}
