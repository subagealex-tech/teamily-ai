import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';
import { JarvisAssistant } from '@/components/jarvis-assistant';


export const metadata: Metadata = {
  title: 'Teamily AI - Collaborative Multi-Agent Platform',
  description: 'AI-native group messenger with persistent memory, multi-agent orchestration, and collaborative artifacts',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
    <body className="antialiased">
      <Providers>
        {children}
        <JarvisAssistant />
      </Providers>
    </body>
    </html>
  );
}