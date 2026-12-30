import { NextResponse } from 'next/server';

let visionProcess: any = null;

export async function POST() {
  try {
    if (!visionProcess || visionProcess.killed) {
      return NextResponse.json({ status: 'not_running' });
    }

    visionProcess.kill();
    visionProcess = null;

    return NextResponse.json({ status: 'stopped' });
  } catch (error) {
    console.error('Error stopping vision controller:', error);
    return NextResponse.json({ error: 'Failed to stop vision controller' }, { status: 500 });
  }
}
