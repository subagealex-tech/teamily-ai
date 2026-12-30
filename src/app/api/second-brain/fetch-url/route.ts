import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { fetchUrlText } from '@/lib/second-brain/source-fetch';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!url) return NextResponse.json({ error: 'url is required' }, { status: 400 });

    const text = await fetchUrlText(url);
    const heading = text.split(/\n+/).map((l) => l.trim()).find(Boolean)?.slice(0, 160) || '';
    let hostname = url;
    try {
      hostname = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    return NextResponse.json({
      url,
      title: heading || hostname,
      text,
      chars: text.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch URL';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
