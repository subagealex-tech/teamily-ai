import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';

let visionProcess: any = null;

export async function POST(request: NextRequest) {
  try {
    if (visionProcess && !visionProcess.killed) {
      return NextResponse.json({ status: 'already_running' });
    }

    const pythonScript = path.join(
      process.cwd(),
      'src',
      'python',
      'vision_controller.py'
    );

    visionProcess = spawn('python3', [pythonScript], {
      env: { ...process.env, JARVIS_BACKEND_URL: 'http://localhost:3000' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    visionProcess.stdout.on('data', (data: Buffer) => {
      console.log(`[Vision] ${data.toString().trim()}`);
    });
    visionProcess.stderr.on('data', (data: Buffer) => {
      console.error(`[Vision ERR] ${data.toString().trim()}`);
    });
    visionProcess.on('close', () => {
      visionProcess = null;
    });

    return NextResponse.json({ status: 'started' });
  } catch (error) {
    console.error('Error starting vision controller:', error);
    return NextResponse.json({ error: 'Failed to start vision controller' }, { status: 500 });
  }
}
