'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Link from 'next/link';
import { AiToolsView } from '@/components/ai-tools-view';

export default function ToolsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/auth/signin');
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="flex h-screen flex-col bg-gradient-to-br from-background via-background to-violet-50/40 dark:to-violet-950/10">
      <header className="flex items-center justify-between px-6 py-3 border-b bg-card/70 backdrop-blur">
        <Link href="/" className="text-sm font-semibold hover:text-primary transition-colors">
          ← Teamily AI
        </Link>
        <span className="text-xs text-muted-foreground">AI Tools · Firecrawl Integration</span>
      </header>
      <AiToolsView />
    </div>
  );
}
