import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getAIProviderCredentials } from '@/lib/ai-client';
import { NEURAL_VOICES } from '@/lib/voice-utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const creds = await getAIProviderCredentials(user.id);
  const isGroq = creds?.provider === 'groq';
  const isOpenAI = creds?.provider === 'openai' || creds?.provider === 'env';
  const neuralTts = !!(creds && (isGroq || isOpenAI));

  return NextResponse.json({
    neuralTts,
    transcription: neuralTts,
    provider: creds?.provider || null,
    ttsModel: isGroq ? 'playai-tts' : 'gpt-4o-mini-tts',
    sttModel: isGroq ? 'whisper-large-v3' : 'whisper-1',
    neuralVoices: isGroq ? NEURAL_VOICES.groq : NEURAL_VOICES.openai,
  });
}
