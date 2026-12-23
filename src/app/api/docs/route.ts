import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

function safeRead(file: string) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

function walk(dir: string, out: string[] = [], base = dir): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out, base);
    else out.push(full.replace(base + '/', ''));
  }
  return out;
}

export async function GET() {
  try {
    const root = process.cwd();
    const pkg = JSON.parse(safeRead(path.join(root, 'package.json')) || '{}');
    const appFiles = walk(path.join(root, 'src/app'));
    const pageRoutes = appFiles
      .filter(f => f.endsWith('page.tsx') || f.endsWith('page.ts'))
      .map(f => '/' + f.replace(/\/page\.tsx?$/, '').replace(/^page\.tsx?$/, ''))
      .map(r => r.replace(/\/\(.*?\)/g, '').replace(/\\/g, '/'))
      .sort();
    const apiRoutes = appFiles
      .filter(f => f.endsWith('route.ts'))
      .map(f => '/api/' + f.replace(/^api\//, '').replace(/\/route\.ts$/, '').replace(/\\/g, '/'))
      .map(r => r.replace('/api/api/', '/api/'))
      .sort();

    const recent = walk(path.join(root, 'src'))
      .map(rel => {
        const full = path.join(root, 'src', rel);
        const st = fs.statSync(full);
        return { path: `src/${rel}`, mtime: st.mtime.toISOString() };
      })
      .sort((a,b) => +new Date(b.mtime) - +new Date(a.mtime))
      .slice(0, 12);

    const envExample = safeRead(path.join(root, '.env.example'));
    const envKeys = Array.from(envExample.matchAll(/^([A-Z0-9_]+)=/gm)).map(m => m[1]).slice(0, 30);

    return NextResponse.json({
      name: pkg.name || 'teamily-ai',
      version: pkg.version || '1.0.0',
      updatedAt: new Date().toISOString(),
      pages: Array.from(new Set(pageRoutes)),
      apiRoutes: Array.from(new Set(apiRoutes)),
      recentChanges: recent,
      envKeys,
      stats: {
        pageCount: Array.from(new Set(pageRoutes)).length,
        apiCount: Array.from(new Set(apiRoutes)).length,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Failed to build docs snapshot' }, { status: 500 });
  }
}
