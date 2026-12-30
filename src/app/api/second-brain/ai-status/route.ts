import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getOllamaBaseUrl } from '@/lib/ai-client';
import { listOllamaChatModels } from '@/lib/second-brain/llm';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const [{ models, loaded }, tagsInfo, cloudKeys] = await Promise.all([
      listOllamaChatModels(),
      fetch(`${getOllamaBaseUrl()}/api/tags`, { signal: AbortSignal.timeout(3000) })
        .then((r) => (r.ok ? r.json() : { models: [] }))
        .catch(() => ({ models: [] })) as Promise<{ models?: { name: string }[] }>,
      prisma.apiKey
        .findMany({ where: { userId: user.id, isActive: true }, select: { provider: true } })
        .catch(() => [] as { provider: string }[]),
    ]);

    const allTags = (tagsInfo.models || []).map((m) => m.name);
    const embedModel = process.env.OLLAMA_EMBED_MODEL || 'all-minilm:l6-v2';
    const embedAvailable = allTags.some((name) => name === embedModel || name.startsWith(`${embedModel.split(':')[0]}:`));

    const fastModel = models.find((m) => m.includes('1b')) || models[0] || null;
    const qualityModel = models.find((m) => m.includes('qwen2.5:3b') || m.includes('3b')) || fastModel;

    return NextResponse.json({
      ollama: {
        available: allTags.length > 0 || models.length > 0,
        baseUrl: getOllamaBaseUrl(),
        chatModels: models,
        loaded,
        embedModel,
        embedAvailable,
      },
      defaults: {
        askModel: fastModel,
        extractModel: qualityModel,
      },
      cloudProviders: cloudKeys.map((k) => k.provider),
    });
  } catch (error) {
    console.error('AI status error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
