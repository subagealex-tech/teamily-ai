'use client';

import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

type Snapshot = {
  name: string;
  version: string;
  updatedAt: string;
  pages: string[];
  apiRoutes: string[];
  recentChanges: { path: string; mtime: string }[];
  envKeys: string[];
  stats: { pageCount: number; apiCount: number };
};

const futures = [
  { title: 'Real-time collaboration', desc: 'Live presence, typing indicators, and Socket.io-powered chat events.', status: 'Next' },
  { title: 'Collaborative artifact editor', desc: 'Yjs + rich/code editor for true multi-user editing.', status: 'Next' },
  { title: 'DB-backed Teams', desc: 'Teams/invites/roles stored in database with permissions.', status: 'Planned' },
  { title: 'Knowledge ingestion', desc: 'Upload files/links and index them into memory/search.', status: 'Planned' },
  { title: 'Automation workflows', desc: 'Webhook triggers, scheduled runs, and background jobs UI.', status: 'Planned' },
  { title: 'Observability', desc: 'Agent run traces, tool-call logs, and error dashboards.', status: 'Planned' },
];

const staticSections = [
  { id: 'overview', title: 'Overview', body: `Teamily AI is a collaborative multi-agent workspace for chat, AI agents, artifacts, and shared memory.

This documentation page includes a live project snapshot so it reflects current routes/APIs and recent code changes automatically.` },
  { id: 'getting-started', title: 'Getting Started', body: `1. npm install
2. cp .env.example .env (or configure .env)
3. docker compose up -d postgres redis neo4j yjs-server
4. npx prisma db push
5. npm run dev

Useful commands:
- npm run dev:infra
- npm run typecheck
- npm run check` },
  { id: 'features', title: 'Features', body: `• Chat with persisted messages and agent responses
• Agent execution API (SSE streaming)
• Artifacts CRUD (create/open/edit/save/delete/download)
• Memory/Second Brain (API-backed create/load/delete)
• Settings (profile, preferences, API keys, theme, export)
• Search API for chats/artifacts/memories` },
  { id: 'troubleshooting', title: 'Troubleshooting', body: `If auth endpoints return 401: sign in first.
If agents fail: configure provider API keys in Settings.
If DB fails: ensure Postgres is running and DATABASE_URL is correct.
If Prisma issues: run npx prisma generate && npx prisma db push.` },
];

export default function DocsPage() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('overview');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/docs', { cache: 'no-store' });
      if (res.ok) setSnapshot(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filteredRecent = useMemo(() => {
    const q = query.toLowerCase().trim();
    const items = snapshot?.recentChanges || [];
    if (!q) return items;
    return items.filter(i => i.path.toLowerCase().includes(q));
  }, [snapshot, query]);

  const filteredRoutes = useMemo(() => {
    const q = query.toLowerCase().trim();
    const pages = snapshot?.pages || [];
    const apis = snapshot?.apiRoutes || [];
    if (!q) return { pages, apis };
    return {
      pages: pages.filter(p => p.toLowerCase().includes(q)),
      apis: apis.filter(p => p.toLowerCase().includes(q)),
    };
  }, [snapshot, query]);

  const activeSection = staticSections.find(s => s.id === active) || staticSections[0];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-100/60 via-background to-background dark:from-violet-950/20">
      <div className="mx-auto max-w-7xl p-4 md:p-8">
        <div className="mb-6 overflow-hidden rounded-3xl border bg-card/80 backdrop-blur shadow-sm">
          <div className="border-b bg-gradient-to-r from-primary/10 via-violet-500/10 to-fuchsia-500/10 p-6 md:p-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Live project docs
                </div>
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight">Teamily AI Documentation</h1>
                <p className="mt-2 text-muted-foreground max-w-2xl">Modern project guide with setup, features, API/routes snapshot, and roadmap. The snapshot updates automatically from the current codebase.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={load} className="px-4 py-2 rounded-xl border bg-background hover:bg-accent text-sm font-medium">Refresh snapshot</button>
                <a href="/" className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">Open App</a>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="App version" value={snapshot?.version || '...'} />
              <StatCard label="Pages" value={String(snapshot?.stats.pageCount ?? '...')} />
              <StatCard label="API routes" value={String(snapshot?.stats.apiCount ?? '...')} />
              <StatCard label="Last snapshot" value={snapshot ? new Date(snapshot.updatedAt).toLocaleString() : 'Loading...'} small />
            </div>
          </div>

          <div className="grid gap-0 lg:grid-cols-[260px_1fr]">
            <aside className="border-b lg:border-b-0 lg:border-r p-4 md:p-5 bg-muted/20">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search docs / routes / changes..." className="w-full px-3 py-2 border rounded-xl bg-background text-sm mb-4" />
              <div className="space-y-1">
                {staticSections.map(s => (
                  <button key={s.id} onClick={() => setActive(s.id)} className={cn('w-full text-left px-3 py-2 rounded-xl text-sm transition', active === s.id ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:bg-accent text-muted-foreground hover:text-foreground')}>
                    {s.title}
                  </button>
                ))}
                <div className="pt-3 mt-3 border-t">
                  <p className="px-3 pb-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">Auto sections</p>
                  <a href="#snapshot" className="block px-3 py-2 rounded-xl text-sm hover:bg-accent text-muted-foreground hover:text-foreground">Project Snapshot</a>
                  <a href="#futures" className="block px-3 py-2 rounded-xl text-sm hover:bg-accent text-muted-foreground hover:text-foreground">Futures / Roadmap</a>
                </div>
              </div>
            </aside>

            <main className="p-4 md:p-6 space-y-6">
              <section className="rounded-2xl border bg-background p-5 md:p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-2xl font-semibold">{activeSection.title}</h2>
                    <p className="text-sm text-muted-foreground">Curated guide for the project</p>
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full border bg-muted">Manual guide</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-foreground/90">{activeSection.body}</pre>
              </section>

              <section id="snapshot" className="rounded-2xl border bg-background p-5 md:p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-2xl font-semibold">Live Project Snapshot</h2>
                    <p className="text-sm text-muted-foreground">Automatically generated from the current project structure and files.</p>
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full border bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">Auto-updated</span>
                </div>

                {loading && <div className="text-sm text-muted-foreground">Loading snapshot...</div>}

                {!loading && snapshot && (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <div className="rounded-xl border p-4">
                      <h3 className="font-medium mb-3">Pages ({filteredRoutes.pages.length})</h3>
                      <div className="space-y-2 max-h-72 overflow-auto pr-1">
                        {filteredRoutes.pages.map((p) => (
                          <div key={p} className="text-sm px-3 py-2 rounded-lg bg-muted/50 border font-mono">{p}</div>
                        ))}
                        {filteredRoutes.pages.length === 0 && <div className="text-sm text-muted-foreground">No matching pages.</div>}
                      </div>
                    </div>
                    <div className="rounded-xl border p-4">
                      <h3 className="font-medium mb-3">API Routes ({filteredRoutes.apis.length})</h3>
                      <div className="space-y-2 max-h-72 overflow-auto pr-1">
                        {filteredRoutes.apis.map((p) => (
                          <div key={p} className="text-sm px-3 py-2 rounded-lg bg-muted/50 border font-mono">{p}</div>
                        ))}
                        {filteredRoutes.apis.length === 0 && <div className="text-sm text-muted-foreground">No matching API routes.</div>}
                      </div>
                    </div>
                    <div className="rounded-xl border p-4 xl:col-span-2">
                      <h3 className="font-medium mb-3">Recent Code Changes (auto-detected)</h3>
                      <div className="grid gap-2 md:grid-cols-2">
                        {filteredRecent.map((item) => (
                          <div key={item.path + item.mtime} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-muted/40 border">
                            <span className="text-sm font-mono truncate">{item.path}</span>
                            <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(item.mtime).toLocaleString()}</span>
                          </div>
                        ))}
                        {filteredRecent.length === 0 && <div className="text-sm text-muted-foreground">No matching recent changes.</div>}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <section id="futures" className="rounded-2xl border bg-background p-5 md:p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-2xl font-semibold">Futures & Roadmap</h2>
                    <p className="text-sm text-muted-foreground">Planned upgrades to make Teamily AI more powerful.</p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {futures.map((f) => (
                    <div key={f.title} className="rounded-xl border p-4 bg-gradient-to-b from-muted/30 to-background hover:shadow-sm transition-shadow">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="font-medium">{f.title}</h3>
                        <span className={cn('text-[10px] px-2 py-1 rounded-full border', f.status === 'Next' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200')}>{f.status}</span>
                      </div>
                      <p className="text-sm text-muted-foreground leading-6">{f.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-2xl border bg-background/70 p-4">
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className={cn('font-semibold', small ? 'text-sm' : 'text-2xl')}>{value}</div>
    </div>
  );
}
