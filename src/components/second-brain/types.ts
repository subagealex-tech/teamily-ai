import { formatRelativeTime } from '@/lib/utils';

export type TabId = 'graph' | 'wiki' | 'sources' | 'ingest' | 'ask' | 'para' | 'vault';
export type ToastType = 'success' | 'error' | 'info';
export type NotifyFn = (message: string, type?: ToastType) => void;

export interface Concept {
  id: string;
  title: string;
  slug: string;
  definition: string | null;
  body: string | null;
  summary: string | null;
  type: string;
  domain: string | null;
  tags: string[];
  importance: number;
  createdAt: string;
  updatedAt: string;
}

export interface SourceCard {
  id: string;
  title: string;
  type: string;
  author: string | null;
  url: string | null;
  summary: string | null;
  keyTakeaways: string | null;
  tags: string[];
  domains: string[];
  status: string;
  error: string | null;
  createdAt: string;
  processedAt: string | null;
  contentLength: number;
}

export interface SBLink {
  id: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relation: string;
  weight?: number;
  createdAt: string;
}

export interface EnrichedLink {
  id: string;
  relation: string;
  createdAt?: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  direction: 'outgoing' | 'incoming';
  otherId: string;
  otherType: 'CONCEPT' | 'SOURCE';
  otherKind: 'concept' | 'source';
  otherTitle: string;
  otherSummary: string | null;
  otherDomain: string | null;
  otherTags: string[];
}

export interface SBEvent {
  id: string;
  type: string;
  title: string;
  body: string | null;
  createdAt: string;
}

export interface GraphStats {
  sources: number;
  concepts: number;
  links: number;
  domains: number;
  tags: number;
  processing: number;
  errors: number;
  unprocessed: number;
  para: number;
}

export interface GraphData {
  concepts: Concept[];
  sources: SourceCard[];
  links: SBLink[];
  events: SBEvent[];
  stats: GraphStats;
}

export interface AIStatus {
  ollama: {
    available: boolean;
    baseUrl: string;
    chatModels: string[];
    loaded: string[];
    embedModel: string;
    embedAvailable: boolean;
  };
  defaults: {
    askModel: string | null;
    extractModel: string | null;
  };
  cloudProviders: string[];
}

export interface ParaNoteItem {
  id: string;
  title: string;
  category: string;
  type: string;
  status: string;
  content: string;
  summary: string | null;
  tags: string[];
  related: string[];
  conceptLinks: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SearchResultItem {
  kind: 'concept' | 'source' | 'para';
  id: string;
  title: string;
  snippet: string;
  domain?: string | null;
  category?: string;
  type?: string;
  tags?: string[];
  score: number;
}

export interface LinkSuggestion {
  id: string;
  kind: 'concept' | 'source' | 'para';
  title: string;
  subtitle?: string;
  domain?: string | null;
  category?: string;
  percent: number;
  reason: string;
  relation: string;
  alreadyLinked: boolean;
}

export const PARA_META: Record<string, { label: string; shortLabel: string; color: string; bg: string; description: string; badgeClass: string }> = {
  inbox: {
    label: 'Inbox',
    shortLabel: 'Inbox',
    color: '#f59e0b',
    bg: 'bg-amber-500/10',
    description: 'Unsorted captures — process and file these into one of the four buckets.',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
  },
  project: {
    label: 'Projects',
    shortLabel: 'Projects',
    color: '#6366f1',
    bg: 'bg-indigo-500/10',
    description: 'Short-term efforts with a clear outcome and deadline.',
    badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
  },
  area: {
    label: 'Areas',
    shortLabel: 'Areas',
    color: '#10b981',
    bg: 'bg-emerald-500/10',
    description: 'Ongoing responsibilities and standards you maintain over time.',
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  },
  resource: {
    label: 'Resources',
    shortLabel: 'Resources',
    color: '#0ea5e9',
    bg: 'bg-sky-500/10',
    description: 'Topics of interest, reference material, and ideas for later.',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
  },
  archive: {
    label: 'Archives',
    shortLabel: 'Archive',
    color: '#64748b',
    bg: 'bg-slate-500/10',
    description: 'Completed projects and inactive notes kept for future reference.',
    badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
  },
  template: {
    label: '900-Templates',
    shortLabel: 'Templates',
    color: '#a855f7',
    bg: 'bg-purple-500/10',
    description: 'Reusable blueprints — click Use template to create a fresh note.',
    badgeClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
  },
};

export const CONCEPT_TYPES = ['concept', 'mental-model', 'framework', 'person', 'project', 'tool'];
export const SOURCE_TYPES = ['note', 'article', 'book', 'post', 'video', 'podcast', 'paper', 'pdf', 'document'];

const DOMAIN_PALETTE = [
  '#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#0ea5e9', '#8b5cf6',
  '#14b8a6', '#ec4899', '#06b6d4', '#ea580c', '#3b82f6', '#84cc16',
  '#d946ef', '#22c55e', '#e11d48', '#7c3aed',
];

const NAMED_DOMAIN_COLORS: Record<string, string> = {
  learning: '#6366f1',
  psychology: '#8b5cf6',
  finance: '#10b981',
  economics: '#059669',
  thinking: '#0ea5e9',
  systems: '#14b8a6',
  productivity: '#f59e0b',
  'knowledge-management': '#a855f7',
  general: '#64748b',
  technology: '#3b82f6',
  ai: '#ec4899',
  science: '#06b6d4',
  health: '#22c55e',
};

export function getDomainColor(domain?: string | null): string {
  const key = (domain || 'general').trim().toLowerCase();
  if (NAMED_DOMAIN_COLORS[key]) return NAMED_DOMAIN_COLORS[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return DOMAIN_PALETTE[Math.abs(hash) % DOMAIN_PALETTE.length];
}

export function domainBadgeStyle(domain?: string | null): React.CSSProperties {
  const hex = getDomainColor(domain);
  return { backgroundColor: `${hex}1A`, color: hex, borderColor: `${hex}40` };
}

export function parseTakeaways(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .flatMap((line) => (line.length > 260 && !line.includes('- ') ? line.split(/(?<=[.!?])\s+/) : [line]))
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 25);
}

export function isSourceUnprocessed(s: { status: string; keyTakeaways?: string | null }): boolean {
  return s.status !== 'ready' || !s.keyTakeaways;
}

export function timeAgo(date: string | Date | null | undefined): string {
  if (!date) return '';
  try {
    return formatRelativeTime(date);
  } catch {
    return '';
  }
}

export async function apiJson<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (HTTP ${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export function countNodeLinks(links: SBLink[], kind: 'CONCEPT' | 'SOURCE', id: string) {
  let total = 0;
  let concepts = 0;
  let sources = 0;
  for (const l of links) {
    const from = l.sourceType === kind && l.sourceId === id;
    const to = l.targetType === kind && l.targetId === id;
    if (!from && !to) continue;
    total++;
    const otherType = from ? l.targetType : l.sourceType;
    if (otherType === 'CONCEPT') concepts++;
    else if (otherType === 'SOURCE') sources++;
  }
  return { total, concepts, sources };
}
