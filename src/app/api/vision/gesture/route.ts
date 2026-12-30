import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { gesture, timestamp, data } = body;

    console.log(`[Vision Gesture] ${gesture}`, data || '');

    // Dispatch gesture to the chat/orchestrator system
    // This can be extended to trigger specific Jarvis actions
    return NextResponse.json({ status: 'received', gesture });
  } catch (error) {
    console.error('Error receiving gesture:', error);
    return NextResponse.json({ error: 'Failed to process gesture' }, { status: 500 });
  }
}
