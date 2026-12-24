import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { JarvisAssistant } from '@/components/jarvis-assistant';

const inter = Inter({ subsets: ['latin'] });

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
    <body className={`${inter.className} antialiased`}>
      <Providers>
        {children}
        <JarvisAssistant />
      </Providers>
    </body>
    </html>
  );
}