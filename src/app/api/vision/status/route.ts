import { NextResponse } from 'next/server';

let visionProcess: any = null;

export async function GET() {
  return NextResponse.json({
    running: !!visionProcess && !visionProcess.killed,
  });
}
