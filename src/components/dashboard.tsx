'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from './sidebar';
import { ChatView } from './chat-view';
import { ArtifactStudioView } from './artifact-studio-view';
import { SettingsView } from './settings-view';
import { SecondBrain } from './second-brain';
import { SkillsView } from './skills-view';
import { AgentsView } from './agents-view';
import { AiToolsView } from './ai-tools-view';
import { cn } from '@/lib/utils';

const Icons = {
  MessageSquare: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
    </svg>
  ),
  FileText: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Bot: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  Users: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  ),
  Skills: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
  Brain: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-1.414-1.414m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
    </svg>
  ),
  Book: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
    </svg>
  ),
  Home: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
  ),
  Settings: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  Plus: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  Menu: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  ),
  ChevronLeft: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
    </svg>
  ),
  Send: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
    </svg>
  ),
  Paperclip: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  ),
  Mic: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h10M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" />
    </svg>
  ),
  Star: (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  ),
  Globe: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  ),
  Download: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  ),
  Share2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
    </svg>
  ),
  MoreHorizontal: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
    </svg>
  ),
  Users2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  ),
  Clock: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Bell: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  ),
  X: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  Search: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  ),
  Layout: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
    </svg>
  ),
  Code: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
    </svg>
  ),
  Image: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  Table: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
    </svg>
  ),
  Presentation: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 0l4-4m-4 4l4 4" />
    </svg>
  ),
  Kanban: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 0l4-4m-4 4l4 4" />
    </svg>
  ),
  Smile: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Loader2: (
    <svg className="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  Eye: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7z" />
    </svg>
  ),
  EyeOff: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.88 9.88a3 3 0 114.242 4.242M12 12c-1.505 0-2.902.38-4.126 1.02" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  User: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  ),
  Mail: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  Lock: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
    </svg>
  ),
  FileText2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  MessageSquare2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
    </svg>
  ),
  Bot2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  Users3: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  ),
  Settings2: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  ChevronDown: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  ),
  Tools: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
};

export function Dashboard() {
  const [activeView, setActiveView] = useState<'dashboard' | 'tools' | 'chats' | 'artifacts' | 'agents' | 'teams' | 'brain' | 'settings' | 'docs' | 'skills'>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const onNavigate = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      if (detail.view) setActiveView(detail.view as any);
      if (detail.view === 'chats' && detail.targetId) setSelectedChatId(detail.targetId);
      if (detail.view === 'artifacts' && detail.targetId) setSelectedArtifactId(detail.targetId);
    };
    const onRefresh = () => setRefreshKey(k => k + 1);
    window.addEventListener('teamily:navigate', onNavigate);
    window.addEventListener('teamily:refresh', onRefresh);
    return () => {
      window.removeEventListener('teamily:navigate', onNavigate);
      window.removeEventListener('teamily:refresh', onRefresh);
    };
  }, []);

  const navigation = [
    { id: 'dashboard', label: 'Dashboard', icon: Icons.Home, count: 0 },
    { id: 'docs', label: 'Documentation', icon: Icons.Book, count: 0 },
    { id: 'chats', label: 'Chats', icon: Icons.MessageSquare, count: 0 },
    { id: 'artifacts', label: 'Artifacts', icon: Icons.FileText, count: 0 },
    { id: 'tools', label: 'AI Tools', icon: Icons.Tools, count: 0 },
    { id: 'skills', label: 'Skills', icon: Icons.Skills, count: 200 },
    { id: 'agents', label: 'Agents', icon: Icons.Bot, count: 0 },
    { id: 'brain', label: 'Second Brain', icon: Icons.Brain, count: 9 },
    { id: 'teams', label: 'Teams', icon: Icons.Users, count: 0 },
    { id: 'settings', label: 'Settings', icon: Icons.Settings, count: 0 },
  ];

  return (
    <div className="flex h-screen bg-gradient-to-br from-background via-background to-violet-50/40 dark:to-violet-950/10">
      <aside className={cn(
        'sidebar transition-all duration-300 flex-shrink-0 border-r bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60',
        sidebarOpen ? 'w-72' : 'w-16'
      )}>
        <Sidebar
          open={sidebarOpen}
          navigation={navigation}
          activeView={activeView}
          onNavigate={(v: string) => setActiveView(v as any)}
          onToggle={() => setSidebarOpen((v) => !v)}
        />
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-4 md:px-6 py-3 border-b border-border/80 bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-xl hover:bg-accent transition-colors lg:hidden"
            >
              {Icons.Menu}
            </button>
            <div>
              <h1 className="text-lg font-semibold truncate">
                {navigation.find(n => n.id === activeView)?.label || 'Teamily AI'}
              </h1>
              <p className="text-xs text-muted-foreground hidden sm:block">Collaborate with AI agents, artifacts, and memory</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setActiveView('docs')} className="hidden md:inline-flex px-3 py-2 rounded-xl border hover:bg-accent text-sm">Docs</button>
            <button onClick={() => setActiveView('chats')} className="hidden md:inline-flex px-3 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm">New Chat</button>
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-violet-500 flex items-center justify-center text-primary-foreground text-sm font-medium shadow-sm">
              U
            </div>
          </div>
        </header>

        <div className="flex-1 flex overflow-auto relative">
          {activeView === 'dashboard' && <DashboardHome onNavigate={(v: string) => setActiveView(v as any)} />}
          {activeView === 'docs' && (
            <div className="flex-1 overflow-hidden">
              <iframe src="/docs" className="w-full h-full border-0" title="Documentation" />
            </div>
          )}
          {activeView === 'chats' && (
            <ChatView key={`chat-${refreshKey}`} selectedChatId={selectedChatId} onSelectChat={setSelectedChatId} />
          )}
          {activeView === 'skills' && <SkillsView key={`skills-${refreshKey}`} />}
          {activeView === 'artifacts' && (
            <ArtifactStudioView
              key={`artifact-${refreshKey}`}
              selectedArtifactId={selectedArtifactId}
              onSelectArtifact={setSelectedArtifactId}
            />
          )}
          {activeView === 'agents' && <AgentsView key={`agents-${refreshKey}`} />}
          {activeView === 'tools' && <AiToolsView key={`tools-${refreshKey}`} />}
          {activeView === 'brain' && <SecondBrain key={`brain-${refreshKey}`} />}
          {activeView === 'teams' && <TeamsView key={`teams-${refreshKey}`} />}
          {activeView === 'settings' && <SettingsView key={`settings-${refreshKey}`} />}
        </div>
      </main>
    </div>
  );
}

function TeamsView() {
  const [teams, setTeams] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('teamily_teams');
      if (raw) setTeams(JSON.parse(raw));
    } catch {}
  }, []);

  const persist = (next: any[]) => {
    setTeams(next);
    localStorage.setItem('teamily_teams', JSON.stringify(next));
  };

  const createTeam = () => {
    if (!name.trim()) return;
    const team = { id: Date.now().toString(), name: name.trim(), description: description.trim(), members: [{ email: 'you@local', role: 'Owner' }], createdAt: new Date().toISOString() };
    persist([team, ...teams]);
    setName(''); setDescription(''); setSelected(team.id);
  };

  const addMember = () => {
    if (!selected || !memberEmail.trim()) return;
    persist(teams.map(t => t.id === selected ? { ...t, members: [...(t.members||[]), { email: memberEmail.trim(), role: 'Member' }] } : t));
    setMemberEmail('');
  };

  const removeTeam = (id: string) => {
    if (!confirm('Delete this team?')) return;
    const next = teams.filter(t => t.id !== id);
    persist(next);
    if (selected === id) setSelected(null);
  };

  const selectedTeam = teams.find(t => t.id === selected) || teams[0] || null;

  return (
    <div className="flex-1 flex flex-col p-6 overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold">Teams</h2>
          <p className="text-sm text-muted-foreground">Create teams, track members, and share invite links (local workspace mode).</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <div className="p-4 border rounded-xl bg-card space-y-3">
            <h3 className="font-semibold">Create Team</h3>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Team name" className="w-full px-3 py-2 border rounded-lg bg-background" />
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Description" className="w-full px-3 py-2 border rounded-lg bg-background" />
            <button onClick={createTeam} className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg">Create Team</button>
          </div>
          <div className="space-y-2">
            {teams.length === 0 && <div className="p-4 border rounded-xl text-sm text-muted-foreground">No teams yet.</div>}
            {teams.map(team => (
              <button key={team.id} onClick={() => setSelected(team.id)} className={`w-full text-left p-4 border rounded-xl ${selectedTeam?.id===team.id ? 'border-primary bg-primary/5' : 'bg-card hover:bg-accent/30'}`}>
                <div className="font-medium">{team.name}</div>
                <div className="text-xs text-muted-foreground">{(team.members||[]).length} members</div>
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 border rounded-xl bg-card min-h-[240px]">
          {!selectedTeam ? (
            <div className="text-muted-foreground">Select or create a team.</div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-xl font-semibold">{selectedTeam.name}</h3>
                  <p className="text-sm text-muted-foreground">{selectedTeam.description || 'No description'}</p>
                </div>
                <button onClick={() => removeTeam(selectedTeam.id)} className="px-3 py-2 border rounded-lg hover:bg-red-50 text-red-600">Delete</button>
              </div>
              <div>
                <h4 className="font-medium mb-2">Members</h4>
                <div className="space-y-2 mb-3">
                  {(selectedTeam.members||[]).map((m: any, i: number) => (
                    <div key={i} className="flex items-center justify-between p-2 border rounded-lg">
                      <span className="text-sm">{m.email}</span>
                      <span className="text-xs text-muted-foreground">{m.role}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={memberEmail} onChange={e => setMemberEmail(e.target.value)} placeholder="member@email.com" className="flex-1 px-3 py-2 border rounded-lg bg-background" />
                  <button onClick={addMember} className="px-4 py-2 border rounded-lg hover:bg-accent">Add</button>
                </div>
              </div>
              <div className="p-3 bg-muted rounded-lg">
                <div className="text-sm font-medium mb-1">Invite link (local)</div>
                <div className="flex gap-2">
                  <input readOnly value={`https://teamily.local/invite/${selectedTeam.id}`} className="flex-1 px-3 py-2 border rounded-lg bg-background text-sm" />
                  <button onClick={() => navigator.clipboard.writeText(`https://teamily.local/invite/${selectedTeam.id}`)} className="px-3 py-2 border rounded-lg hover:bg-accent">Copy</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


function DashboardHome({ onNavigate }: { onNavigate: (view: string) => void }) {
  const [stats, setStats] = useState([
    { label: 'Active Chats', value: '—', icon: '💬', color: 'from-blue-500/15 to-blue-500/5 text-blue-600' },
    { label: 'Artifacts', value: '—', icon: '📄', color: 'from-emerald-500/15 to-emerald-500/5 text-emerald-600' },
    { label: 'Memories', value: '—', icon: '🧠', color: 'from-violet-500/15 to-violet-500/5 text-violet-600' },
    { label: 'AI Agents', value: '—', icon: '🤖', color: 'from-orange-500/15 to-orange-500/5 text-orange-600' },
  ]);
  const [recentActivity, setRecentActivity] = useState<any[]>([
    { title: 'Welcome to Teamily AI', time: 'Just now', type: 'memory' },
  ]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [chatsRes, artifactsRes, agentsRes, memoryRes] = await Promise.all([
        fetch('/api/chats'), fetch('/api/artifacts'), fetch('/api/agents'), fetch('/api/memory?limit=5'),
      ]);
      const [chats, artifacts, agents, memories] = await Promise.all([
        chatsRes.ok ? chatsRes.json() : [], artifactsRes.ok ? artifactsRes.json() : [],
        agentsRes.ok ? agentsRes.json() : [], memoryRes.ok ? memoryRes.json() : [],
      ]);
      setStats([
        { label: 'Active Chats', value: String(Array.isArray(chats) ? chats.length : 0), icon: '💬', color: 'from-blue-500/15 to-blue-500/5 text-blue-600' },
        { label: 'Artifacts', value: String(Array.isArray(artifacts) ? artifacts.length : 0), icon: '📄', color: 'from-emerald-500/15 to-emerald-500/5 text-emerald-600' },
        { label: 'Memories', value: String(Array.isArray(memories) ? memories.length : 0), icon: '🧠', color: 'from-violet-500/15 to-violet-500/5 text-violet-600' },
        { label: 'AI Agents', value: String(Array.isArray(agents) ? agents.length : 0), icon: '🤖', color: 'from-orange-500/15 to-orange-500/5 text-orange-600' },
      ]);
      const activity: any[] = [];
      if (Array.isArray(chats)) chats.slice(0, 2).forEach((c: any) => activity.push({ title: `Chat: ${c.name || 'Untitled'}`, time: new Date(c.updatedAt || Date.now()).toLocaleString(), type: 'chat' }));
      if (Array.isArray(artifacts)) artifacts.slice(0, 2).forEach((a: any) => activity.push({ title: `Artifact: ${a.title}`, time: new Date(a.updatedAt || Date.now()).toLocaleString(), type: 'artifact' }));
      if (Array.isArray(memories)) memories.slice(0, 2).forEach((m: any) => activity.push({ title: `Memory: ${(m.content || '').slice(0, 60)}`, time: new Date(m.createdAt || Date.now()).toLocaleString(), type: 'memory' }));
      if (activity.length) setRecentActivity(activity.slice(0, 6));
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const quickActions = [
    { label: 'Start Chat', desc: 'Message your team and agents', icon: '💬', action: () => onNavigate('chats') },
    { label: 'Create Artifact', desc: 'Docs, code, and more', icon: '📄', action: () => onNavigate('artifacts') },
    { label: 'AI Tools', desc: 'Firecrawl web tools & workbench', icon: '⚡', action: () => onNavigate('tools') },
    { label: 'Run Agents', desc: 'Test and manage AI agents', icon: '🤖', action: () => onNavigate('agents') },
    { label: 'Open Memory', desc: 'Explore your second brain', icon: '🧠', action: () => onNavigate('brain') },
  ];

  const futures = [
    { title: 'Live Presence', desc: 'See who is online and typing in real time.', badge: 'Next' },
    { title: 'Collaborative Editor', desc: 'Yjs-powered multi-user editing for artifacts.', badge: 'Next' },
    { title: 'Automations', desc: 'Schedule tasks and trigger workflows automatically.', badge: 'Planned' },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="relative overflow-hidden rounded-3xl border bg-card/80 backdrop-blur p-6 md:p-8 shadow-sm">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-violet-500/10 to-fuchsia-500/10" />
          <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs text-muted-foreground mb-3">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Workspace live
              </div>
              <h2 className="text-3xl font-bold tracking-tight mb-2">Welcome back 👋</h2>
              <p className="text-muted-foreground max-w-2xl">Your AI team workspace is ready. Chat with agents, build artifacts, and grow your team memory from one modern dashboard.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={load} className="px-4 py-2 rounded-xl border bg-background hover:bg-accent text-sm">{loading ? 'Refreshing...' : 'Refresh'}</button>
              <button onClick={() => onNavigate('settings')} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm">Settings</button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, i) => (
            <div key={i} className="bg-card/80 backdrop-blur border rounded-2xl p-4 hover:shadow-md transition-all hover:-translate-y-0.5">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${stat.color} flex items-center justify-center text-lg`}>{stat.icon}</div>
                <span className="text-xs text-muted-foreground">Live</span>
              </div>
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-sm text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div className="bg-card/80 backdrop-blur border rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-semibold text-lg">Quick Actions</h3>
                <p className="text-sm text-muted-foreground">Jump into the most used areas</p>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {quickActions.map((action, i) => (
                <button key={i} onClick={action.action} className="group text-left p-4 rounded-2xl border bg-background hover:bg-accent/40 hover:border-primary/30 transition-all">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-lg">{action.icon}</div>
                    <div>
                      <div className="font-medium group-hover:text-primary transition-colors">{action.label}</div>
                      <div className="text-sm text-muted-foreground">{action.desc}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-card/80 backdrop-blur border rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-semibold text-lg">Recent Activity</h3>
                <p className="text-sm text-muted-foreground">Latest updates from your workspace</p>
              </div>
            </div>
            <div className="space-y-3">
              {recentActivity.map((item, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center text-sm">
                    {item.type === 'chat' ? '💬' : item.type === 'artifact' ? '📄' : item.type === 'agent' ? '🤖' : item.type === 'team' ? '👥' : '🧠'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-card/80 backdrop-blur border rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-lg">Futures & Coming Next</h3>
              <p className="text-sm text-muted-foreground">Upcoming improvements planned for Teamily AI</p>
            </div>
            <button onClick={() => onNavigate('docs')} className="text-sm text-primary hover:underline">View roadmap</button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {futures.map((f) => (
              <div key={f.title} className="rounded-2xl border bg-gradient-to-b from-muted/30 to-background p-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium">{f.title}</h4>
                  <span className={`text-[10px] px-2 py-1 rounded-full border ${f.badge === 'Next' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>{f.badge}</span>
                </div>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
