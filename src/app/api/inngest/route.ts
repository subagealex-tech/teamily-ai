import { NextRequest, NextResponse } from 'next/server';
import { backgroundFunctions, sendEvent, Events, startBackgroundWorkers } from '@/lib/inngest';

// Start background workers on first request
startBackgroundWorkers();

export async function GET(request: NextRequest) {
  return NextResponse.json({ 
    status: 'ok', 
    message: 'Background workers running',
    events: Object.values(Events)
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, data } = body;

    if (!name || !data) {
      return NextResponse.json({ error: 'name and data are required' }, { status: 400 });
    }

    await sendEvent(name, data);

    return NextResponse.json({ success: true, event: name });
  } catch (error) {
    console.error('Inngest API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { function: functionName, data } = body;

    if (!functionName || !backgroundFunctions[functionName as keyof typeof backgroundFunctions]) {
      return NextResponse.json({ error: 'Invalid function name' }, { status: 400 });
    }

    const func = backgroundFunctions[functionName as keyof typeof backgroundFunctions];
    await func(data);

    return NextResponse.json({ success: true, function: functionName });
  } catch (error) {
    console.error('Inngest function error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}