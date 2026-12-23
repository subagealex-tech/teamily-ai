'use client';

import { ReactNode, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  count?: number;
}

interface SidebarProps {
  open: boolean;
  navigation: NavItem[];
  activeView: string;
  onNavigate: (view: string) => void;
  onToggle: () => void;
}

export function Sidebar({ open, navigation, activeView, onNavigate, onToggle }: SidebarProps) {
  const [user, setUser] = useState<{ name?: string; email?: string } | null>(null);
  useEffect(() => {
    fetch('/api/user').then(r => r.ok ? r.json() : null).then(d => { if (d?.user) setUser(d.user); }).catch(() => {});
  }, []);
  const initials = (user?.name || user?.email || 'U').trim().slice(0,1).toUpperCase();
  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <svg className="w-5 h-5 text-primary-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          {open && <span className="font-bold text-lg">Teamily AI</span>}
        </div>
        {open && (
          <button
            onClick={onToggle}
            className="p-1.5 rounded hover:bg-accent transition-colors"
            aria-label="Collapse sidebar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1" role="navigation" aria-label="Main navigation">
        {navigation.map(item => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors',
              'hover:bg-accent',
              activeView === item.id
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title={open ? undefined : item.label}
          >
            <span className="flex-shrink-0" aria-hidden="true">{item.icon}</span>
            {open && (
              <>
                <span className="flex-1 text-left font-medium">{item.label}</span>
                {item.count && item.count > 0 && (
                  <span className="px-2 py-0.5 text-xs bg-primary/10 text-primary rounded-full">
                    {item.count}
                  </span>
                )}
              </>
            )}
          </button>
        ))}
      </nav>

      {/* Bottom Section - User Profile */}
      <div className="p-3 border-t border-border">
        {open ? (
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{user?.name || 'User'}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email || 'Not signed in'}</p>
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
              {initials}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}