'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Search, Pin, Folder, Star, Inbox, Layers, Archive, FolderKanban,
  LayoutTemplate, List, LayoutGrid, Pencil, Eye, Columns, Check, X, Loader2,
  Trash2, Copy, Sparkles, Link2, ArrowUpRight, ChevronLeft, Save, Wand2,
  RefreshCw, Clock, Zap, FileText, AlertCircle, BookOpen, Tag,
} from 'lucide-react';
import { renderMarkdown } from '@/lib/markdown-lite';
import { cn } from '@/lib/utils';
import {
  type ParaNoteItem, type Concept, type AIStatus, type NotifyFn,
  apiJson, timeAgo, PARA_META, domainBadgeStyle,
} from './second-brain/types';

type ParaCategory = 'inbox' | 'project' | 'area' | 'resource' | 'archive' | 'template';

const FOLDER_ORDER: ParaCategory[] = ['inbox', 'project', 'area', 'resource', 'archive', 'template'];
const MOVE_CATEGORIES: ParaCategory[] = ['inbox', 'project', 'area', 'resource', 'archive', 'template'];

const FOLDER_LABELS: Record<ParaCategory, string> = {
  inbox: '000-Inbox',
  project: '100-Projects',
  area: '200-Areas',
  resource: '300-Resources',
  archive: '400-Archives',
  template: '900-Templates',
};

const FOLDER_DESCRIPTIONS: Record<string, string> = {
  all: 'Every note in your PARA workspace.',
  starred: 'Pinned notes you want to keep top of mind.',
  inbox: PARA_META.inbox.description,
  project: PARA_META.project.description,
  area: PARA_META.area.description,
  resource: PARA_META.resource.description,
  archive: PARA_META.archive.description,
  template: PARA_META.template.description,
};

interface ParaViewProps {
  focusNoteId?: string | null;
  onFocusHandled?: () => void;
  onOpenConcept?: (id: string) => void;
  onOpenByTitle?: (title: string) => void;
  onNotesChanged?: () => void;
  onNotify?: NotifyFn;
  aiStatus?: AIStatus | null;
}

interface ParaDetail {
  backlinks: { id: string; title: string; category: string }[];
  linkedConcepts: { id: string; title: string; domain: string | null; definition: string | null }[];
}

interface DraftState {
  id: string;
  title: string;
  content: string;
  tags: string;
  category: string;
  summary: string;
}

interface ParaProcessResult {
  title: string;
  summary: string;
  tags: string[];
  content: string;
  category: string;
  modeUsed: string;
  model: string;
  notice: string | null;
}

interface SuggestParaItem {
  id: string;
  title: string;
  category: string;
  percent: number;
  reason: string;
  alreadyLinked: boolean;
}

interface SuggestConceptItem {
  id: string;
  title: string;
  domain: string | null;
  percent: number;
  reason: string;
  alreadyLinked: boolean;
}

interface SuggestLinksResult {
  para: SuggestParaItem[];
  concepts: SuggestConceptItem[];
  wikilinks: string[];
  embeddingsAvailable: boolean;
}

function parseTagsInput(str: string): string[] {
  return [...new Set(str.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))];
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

function draftFromNote(n: ParaNoteItem): DraftState {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    tags: n.tags.join(', '),
    category: n.category,
    summary: n.summary || '',
  };
}

function isDraftDirty(draft: DraftState | null, notes: ParaNoteItem[]): boolean {
  if (!draft) return false;
  const server = notes.find((n) => n.id === draft.id);
  if (!server) return false;
  return (
    draft.title.trim() !== server.title ||
    draft.content.slice(0, 60000) !== server.content ||
    draft.category !== server.category ||
    !arraysEqual(parseTagsInput(draft.tags), server.tags) ||
    draft.summary.trim().slice(0, 1000) !== (server.summary || '')
  );
}

export function ParaView({
  focusNoteId,
  onFocusHandled,
  onOpenConcept,
  onOpenByTitle,
  onNotesChanged,
  onNotify,
  aiStatus,
}: ParaViewProps) {
  const fallbackNotify: NotifyFn = useCallback((msg, type) => {
    if (type === 'error') console.warn(msg);
    else console.info(msg);
  }, []);
  const notify = onNotify || fallbackNotify;

  const [notes, setNotes] = useState<ParaNoteItem[]>([]);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [loading, setLoading] = useState(true);

  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'created'>('updated');
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [editorMode, setEditorMode] = useState<'edit' | 'split' | 'preview'>('edit');
  const [mobileShowEditor, setMobileShowEditor] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [detail, setDetail] = useState<ParaDetail | null>(null);

  const [savingCount, setSavingCount] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showConnections, setShowConnections] = useState(true);
  const [conceptPickerQuery, setConceptPickerQuery] = useState('');

  // Modals
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateTargetCat, setTemplateTargetCat] = useState<string>('inbox');
  const [templateBusy, setTemplateBusy] = useState(false);

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiInputText, setAiInputText] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiElapsed, setAiElapsed] = useState(0);
  const [aiPreview, setAiPreview] = useState<ParaProcessResult | null>(null);
  const [aiTargetCategory, setAiTargetCategory] = useState('inbox');

  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);

  useEffect(() => {
    if (!templateModalOpen && !aiModalOpen && !suggestOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (aiModalOpen && aiRunning) return;
      setTemplateModalOpen(false);
      setAiModalOpen(false);
      setSuggestOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [templateModalOpen, aiModalOpen, suggestOpen, aiRunning]);
  const [suggestData, setSuggestData] = useState<SuggestLinksResult | null>(null);

  const notesRef = useRef<ParaNoteItem[]>([]);
  const draftRef = useRef<DraftState | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const onNotesChangedRef = useRef(onNotesChanged);
  onNotesChangedRef.current = onNotesChanged;

  const localWriteSeqRef = useRef(0);
  const fetchInFlightRef = useRef<Promise<ParaNoteItem[]> | null>(null);
  const pendingLocalIdsRef = useRef<Set<string>>(new Set());
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const unpersistedIdsRef = useRef<Set<string>>(new Set());

  const commitNotes = useCallback((next: ParaNoteItem[] | ((prev: ParaNoteItem[]) => ParaNoteItem[])) => {
    localWriteSeqRef.current += 1;
    setNotes((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      notesRef.current = resolved;
      return resolved;
    });
  }, []);

  const fetchNotes = useCallback(async () => {
    if (fetchInFlightRef.current) return fetchInFlightRef.current;
    const seqAtStart = localWriteSeqRef.current;
    const promise = (async () => {
      try {
        const res = await apiJson<ParaNoteItem[]>('/api/para');
        const serverList = (res || []).filter((n) => !deletedIdsRef.current.has(n.id));
        const serverIds = new Set(serverList.map((n) => n.id));
        for (const id of serverIds) pendingLocalIdsRef.current.delete(id);

        if (localWriteSeqRef.current === seqAtStart) {
          setNotes(serverList);
          notesRef.current = serverList;
        } else {
          setNotes((prev) => {
            const prevMap = new Map(prev.map((n) => [n.id, n]));
            const merged = serverList.map((s) => {
              const local = prevMap.get(s.id);
              if (local && draftRef.current?.id === s.id && isDraftDirty(draftRef.current, prev)) return local;
              return s;
            });
            for (const local of prev) {
              if (!serverIds.has(local.id) && pendingLocalIdsRef.current.has(local.id) && !deletedIdsRef.current.has(local.id)) {
                merged.unshift(local);
              }
            }
            notesRef.current = merged;
            return merged;
          });
        }
        return serverList;
      } finally {
        fetchInFlightRef.current = null;
      }
    })();
    fetchInFlightRef.current = promise;
    return promise;
  }, []);

  const loadConcepts = useCallback(async () => {
    try {
      const res = await apiJson<Concept[]>('/api/second-brain/concepts');
      setConcepts(res || []);
    } catch { /* non-fatal */ }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (unpersistedIdsRef.current.has(id)) return;
    try {
      const res = await apiJson<ParaNoteItem & ParaDetail>(`/api/para/${id}`);
      if (selectedIdRef.current === id) {
        setDetail({ backlinks: res.backlinks || [], linkedConcepts: res.linkedConcepts || [] });
      }
    } catch { /* ignore transient detail load failure */ }
  }, []);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await fetchNotes();
        if (cancelled) return;
        if (!selectedIdRef.current && loaded.length) {
          const first = loaded.find((n) => n.category !== 'template') || loaded[0];
          selectedIdRef.current = first.id;
          setSelectedId(first.id);
          setDraft(draftFromNote(first));
          draftRef.current = draftFromNote(first);
        }
        onNotesChangedRef.current?.();
      } catch (err) {
        if (!cancelled) notify(err instanceof Error ? err.message : 'Could not load PARA notes', 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    void loadConcepts();
  }, [fetchNotes, loadConcepts, notify]);

  // Keep refs synced
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // Sync draft when selectedId changes externally or selected note disappears
  useEffect(() => {
    if (!selectedId) {
      setDraft(null);
      draftRef.current = null;
      return;
    }
    const note = notes.find((n) => n.id === selectedId);
    if (!note) {
      if (!loading && draftRef.current?.id !== selectedId) {
        setDraft(null);
        draftRef.current = null;
      } else if (!loading) {
        void fetchNotes();
      }
      return;
    }
    setDraft((prev) => {
      if (prev && prev.id === selectedId) return prev;
      const next = draftFromNote(note);
      draftRef.current = next;
      return next;
    });
  }, [selectedId, notes, loading, fetchNotes]);

  // Load backlinks & linked concepts when selection changes
  useEffect(() => {
    setDetail(null);
    setConfirmDeleteId(null);
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  // Save a specific snapshot by ID — safe even after switching notes
  const saveDraftSnapshot = useCallback(async (snapshot: DraftState | null): Promise<boolean> => {
    if (!snapshot || unpersistedIdsRef.current.has(snapshot.id)) return false;
    const server = notesRef.current.find((n) => n.id === snapshot.id);

    const title = snapshot.title.trim() || 'Untitled note';
    const tags = parseTagsInput(snapshot.tags);
    const summary = snapshot.summary.trim().slice(0, 1000);

    const unchanged =
      server &&
      title === server.title &&
      snapshot.content.slice(0, 60000) === server.content &&
      snapshot.category === server.category &&
      arraysEqual(tags, server.tags) &&
      (summary === (server.summary || ''));
    if (unchanged) return true;

    setSavingCount((c) => c + 1);
    setSaveError(null);
    try {
      const updated = await apiJson<ParaNoteItem>(`/api/para/${snapshot.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          content: snapshot.content.slice(0, 60000),
          category: snapshot.category,
          summary,
          tags,
          ...(snapshot.category !== 'template' && server?.category === 'template' ? { type: 'note', status: 'active' } : {}),
        }),
      });
      commitNotes((prev) => prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n)));
      setLastSavedAt(Date.now());
      if (selectedIdRef.current === updated.id) void loadDetail(updated.id);
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
      notify(err instanceof Error ? err.message : 'Could not save note', 'error');
      return false;
    } finally {
      setSavingCount((c) => Math.max(0, c - 1));
    }
  }, [commitNotes, loadDetail, notify]);

  // Debounced autosave
  const isDirty = useMemo(() => isDraftDirty(draft, notes), [draft, notes]);

  useEffect(() => {
    if (!draft || !isDirty || unpersistedIdsRef.current.has(draft.id)) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const snapshot = { ...draft };
    saveTimerRef.current = setTimeout(() => {
      void saveDraftSnapshot(snapshot);
    }, 1400);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [draft, isDirty, saveDraftSnapshot]);

  // Default selection fallback when current selection is deleted/filtered out
  useEffect(() => {
    if (loading) return;
    if (selectedId && notes.some((n) => n.id === selectedId)) return;
    if (selectedId && !notes.some((n) => n.id === selectedId)) {
      setSelectedId(null);
      setDraft(null);
    }
  }, [notes, selectedId, loading]);

  const switchSelected = useCallback((id: string) => {
    if (id === selectedIdRef.current) {
      setMobileShowEditor(true);
      return;
    }
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (isDraftDirty(draftRef.current, notesRef.current)) {
      void saveDraftSnapshot(draftRef.current);
    }
    const next = notesRef.current.find((n) => n.id === id);
    if (next) {
      const d = draftFromNote(next);
      setSelectedId(id);
      selectedIdRef.current = id;
      setDraft(d);
      draftRef.current = d;
    }
    setMobileShowEditor(true);
  }, [saveDraftSnapshot]);

  // Handle deep-linked focusNoteId from SecondBrain / palette
  useEffect(() => {
    if (!focusNoteId) return;
    let cancelled = false;
    (async () => {
      let found = notesRef.current.find((n) => n.id === focusNoteId);
      if (!found) {
        try {
          const fresh = await fetchNotes();
          found = fresh.find((n) => n.id === focusNoteId);
        } catch { /* ignore */ }
      }
      if (cancelled) return;
      if (found) {
        setFolderFilter('all');
        switchSelected(found.id);
      }
      onFocusHandled?.();
    })();
    return () => { cancelled = true; };
  }, [focusNoteId, fetchNotes, switchSelected, onFocusHandled]);

  const handleExplicitSave = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const ok = await saveDraftSnapshot(draftRef.current);
    if (ok) notify('Note saved', 'success');
  };

  // Derived filtered notes
  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = { all: notes.length, starred: notes.filter((n) => n.pinned).length };
    for (const c of FOLDER_ORDER) counts[c] = notes.filter((n) => n.category === c).length;
    return counts;
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (folderFilter === 'starred' && !n.pinned) return false;
      else if (folderFilter !== 'all' && folderFilter !== 'starred' && n.category !== folderFilter) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return Number(b.pinned) - Number(a.pinned) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return list;
  }, [notes, folderFilter, search, sortBy]);

  const selectedNote = notes.find((n) => n.id === selectedId) || null;
  const currentDetail = detail && selectedNote ? detail : null;

  const templateNotes = useMemo(() => notes.filter((n) => n.category === 'template' || n.type === 'template'), [notes]);

  const updateDraftField = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: value };
      draftRef.current = next;
      return next;
    });
  };

  const defaultCategoryForNew = folderFilter !== 'all' && folderFilter !== 'starred' ? (folderFilter as ParaCategory) : 'inbox';

  const createNote = async (categoryOverride?: string, content = '', title?: string, tags?: string[]): Promise<ParaNoteItem | null> => {
    const cat = (categoryOverride || defaultCategoryForNew || 'inbox') as ParaCategory;
    const isTemplate = cat === 'template';
    const nowIso = new Date().toISOString();
    const newId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });

    const optimistic: ParaNoteItem = {
      id: newId,
      title: title?.trim() || 'Untitled note',
      category: cat,
      type: isTemplate ? 'template' : 'note',
      status: isTemplate ? 'template' : 'active',
      content,
      summary: '',
      tags: tags || [],
      related: [],
      conceptLinks: [],
      pinned: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Switch the editor immediately so typing never overwrites the previously selected note.
    unpersistedIdsRef.current.add(newId);
    pendingLocalIdsRef.current.add(newId);
    deletedIdsRef.current.delete(newId);
    commitNotes((prev) => [optimistic, ...prev]);
    setFolderFilter(optimistic.category);
    setViewMode('list');
    setSearch('');
    setSelectedId(newId);
    selectedIdRef.current = newId;
    const d = draftFromNote(optimistic);
    setDraft(d);
    draftRef.current = d;
    setMobileShowEditor(true);

    requestAnimationFrame(() => {
      const el = titleInputRef.current;
      if (!el || draftRef.current?.id !== newId) return;
      const active = document.activeElement;
      const safeToFocus = !active || active === document.body || active === el;
      if (safeToFocus && draftRef.current.title === optimistic.title) {
        el.focus();
        el.select();
      }
    });

    try {
      const created = await apiJson<ParaNoteItem>('/api/para', {
        method: 'POST',
        body: JSON.stringify({
          id: newId,
          title: optimistic.title,
          content: optimistic.content,
          category: cat,
          ...(tags ? { tags } : {}),
          type: optimistic.type,
          status: optimistic.status,
        }),
      });
      unpersistedIdsRef.current.delete(newId);
      if (deletedIdsRef.current.has(newId)) {
        await apiJson(`/api/para/${newId}`, { method: 'DELETE' }).catch(() => undefined);
        return null;
      }
      commitNotes((prev) => prev.map((n) => (n.id === created.id ? created : n)));
      onNotesChangedRef.current?.();
      if (selectedIdRef.current === newId) void loadDetail(newId);

      // Flush any edits made while POST was in flight.
      const currentDraft = draftRef.current;
      if (currentDraft && currentDraft.id === created.id && isDraftDirty(currentDraft, notesRef.current)) {
        void saveDraftSnapshot(currentDraft);
      }
      return created;
    } catch (err) {
      unpersistedIdsRef.current.delete(newId);
      pendingLocalIdsRef.current.delete(newId);
      commitNotes((prev) => prev.filter((n) => n.id !== newId));
      if (selectedIdRef.current === newId) {
        selectedIdRef.current = null;
        setSelectedId(null);
        setDraft(null);
        draftRef.current = null;
      }
      notify(err instanceof Error ? err.message : 'Could not create note', 'error');
      return null;
    }
  };

  const togglePin = async (note: ParaNoteItem) => {
    try {
      const updated = await apiJson<ParaNoteItem>(`/api/para/${note.id}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      commitNotes((prev) => prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n)));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update pin', 'error');
    }
  };

  const moveCategory = async (noteId: string, category: string) => {
    const current = notesRef.current.find((n) => n.id === noteId);
    if (!current || current.category === category) return;
    if (unpersistedIdsRef.current.has(noteId)) {
      commitNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, category } : n)));
      if (draftRef.current?.id === noteId) {
        setDraft((prev) => {
          if (!prev || prev.id !== noteId) return prev;
          const next = { ...prev, category };
          draftRef.current = next;
          return next;
        });
      }
      notify(`Moved to ${FOLDER_LABELS[category as ParaCategory] || category}`, 'success');
      return;
    }
    try {
      const updated = await apiJson<ParaNoteItem>(`/api/para/${noteId}`, {
        method: 'PUT',
        body: JSON.stringify({
          category,
          ...(category !== 'template' && current.category === 'template' ? { type: 'note', status: 'active' } : {}),
        }),
      });
      commitNotes((prev) => prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n)));
      if (draftRef.current?.id === noteId) {
        setDraft((prev) => (prev && prev.id === noteId ? { ...prev, category } : prev));
      }
      notify(`Moved to ${FOLDER_LABELS[category as ParaCategory] || category}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not move note', 'error');
    }
  };

  const duplicateNote = async (note: ParaNoteItem) => {
    try {
      const created = await apiJson<ParaNoteItem>('/api/para', {
        method: 'POST',
        body: JSON.stringify({
          title: `${note.title} (copy)`.slice(0, 200),
          content: note.content,
          category: note.category,
          tags: note.tags,
          type: note.category === 'template' ? 'template' : 'note',
          status: note.category === 'template' ? 'template' : 'active',
        }),
      });
      pendingLocalIdsRef.current.add(created.id);
      commitNotes((prev) => [created, ...prev]);
      switchSelected(created.id);
      setFolderFilter(created.category);
      onNotesChangedRef.current?.();
      notify('Note duplicated', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Duplicate failed', 'error');
    }
  };

  const deleteNote = async (note: ParaNoteItem) => {
    try {
      if (!unpersistedIdsRef.current.has(note.id)) {
        await apiJson(`/api/para/${note.id}`, { method: 'DELETE' });
        deletedIdsRef.current.add(note.id);
      } else {
        deletedIdsRef.current.add(note.id);
      }
      const remaining = notesRef.current.filter((n) => n.id !== note.id);
      commitNotes(remaining.map((n) => (n.related.includes(note.id) ? { ...n, related: n.related.filter((r) => r !== note.id) } : n)));
      setConfirmDeleteId(null);
      if (selectedIdRef.current === note.id) {
        const next = remaining[0] || null;
        setSelectedId(next?.id || null);
        selectedIdRef.current = next?.id || null;
        const d = next ? draftFromNote(next) : null;
        setDraft(d);
        draftRef.current = d;
      }
      onNotesChangedRef.current?.();
      notify('Note deleted', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const toggleTaskLine = (lineIndex: number, checked: boolean) => {
    const d = draftRef.current;
    if (!d) return;
    const lines = d.content.split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return;
    lines[lineIndex] = lines[lineIndex].replace(/\[([ xX])\]/, checked ? '[x]' : '[ ]');
    const next = { ...d, content: lines.join('\n') };
    draftRef.current = next;
    setDraft(next);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    void saveDraftSnapshot(next);
  };

  const insertMarkdown = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    const d = draftRef.current;
    if (!el || !d) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = d.content.slice(start, end) || placeholder;
    const nextContent = d.content.slice(0, start) + before + selected + after + d.content.slice(end);
    const next = { ...d, content: nextContent };
    setDraft(next);
    draftRef.current = next;
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleParaWikilink = useCallback((title: string) => {
    const clean = title.split('|')[0].trim().toLowerCase();
    const paraMatch = notesRef.current.find((n) => n.title.toLowerCase() === clean);
    if (paraMatch) {
      switchSelected(paraMatch.id);
      return;
    }
    if (onOpenByTitle) onOpenByTitle(title);
    else onOpenConcept?.(title);
  }, [switchSelected, onOpenByTitle, onOpenConcept]);

  const resolveParaWikilink = useCallback((title: string) => {
    const lower = title.toLowerCase();
    if (notesRef.current.some((n) => n.title.toLowerCase() === lower)) return { exists: true, kind: 'para' };
    if (concepts.some((c) => c.title.toLowerCase() === lower)) return { exists: true, kind: 'concept' };
    return { exists: false };
  }, [concepts]);

  // Related & concept link management (immediate save, symmetric on server)
  const patchRelations = async (noteId: string, patch: { related?: string[]; conceptLinks?: string[] }) => {
    try {
      const updated = await apiJson<ParaNoteItem>(`/api/para/${noteId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      // Refresh full list so symmetric 'related' updates appear on other notes too
      const fresh = await fetchNotes();
      if (selectedIdRef.current === noteId) {
        const freshNote = fresh.find((n) => n.id === noteId);
        if (freshNote) void loadDetail(noteId);
      }
      return updated;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update links', 'error');
      return null;
    }
  };

  // Promote PARA note to Wiki Concept
  const promoteToWiki = async () => {
    const current = notesRef.current.find((n) => n.id === selectedIdRef.current);
    if (!current || !draft) return;
    const saved = await saveDraftSnapshot(draftRef.current);
    if (!saved) return;

    try {
      const noteTitle = (draft.title.trim() || current.title).trim();
      const existing = concepts.find((c) => c.title.toLowerCase() === noteTitle.toLowerCase());
      let conceptId: string;
      if (existing) {
        conceptId = existing.id;
      } else {
        const domain = draft.tags.split(',').map((t) => t.trim().toLowerCase()).find(Boolean) || 'general';
        const created = await apiJson<Concept>('/api/second-brain/concepts', {
          method: 'POST',
          body: JSON.stringify({
            title: noteTitle,
            definition: draft.summary.trim() || draft.content.replace(/^#+\s+/gm, '').slice(0, 220).trim(),
            body: draft.content,
            tags: parseTagsInput(draft.tags),
            domain,
          }),
        });
        conceptId = created.id;
        await loadConcepts();
        onNotesChangedRef.current?.();
      }

      const latestNote = notesRef.current.find((n) => n.id === current.id) || current;
      await patchRelations(current.id, { conceptLinks: [...new Set([...latestNote.conceptLinks, conceptId])] });
      notify(existing ? `Linked to existing Wiki concept "${noteTitle}"` : `Promoted "${noteTitle}" to Wiki concepts`, 'success');
      onOpenConcept?.(conceptId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not promote to Wiki', 'error');
    }
  };

  const handleRestoreTemplates = async () => {
    try {
      const res = await apiJson<{ created: number; notes: ParaNoteItem[] }>('/api/para', {
        method: 'POST',
        body: JSON.stringify({ action: 'seed-templates' }),
      });
      commitNotes(res.notes || []);
      onNotesChangedRef.current?.();
      notify(res.created > 0 ? `Restored ${res.created} missing templates` : 'All built-in templates are already present', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not restore templates', 'error');
    }
  };

  const useTemplate = async (tpl: ParaNoteItem, targetCategory: string) => {
    setTemplateBusy(true);
    try {
      const cleanTitle = tpl.title.replace(/^Template\s*[—–-]\s*/i, '').trim();
      const created = await createNote(targetCategory, tpl.content, cleanTitle, tpl.tags.filter((t) => t !== 'template'));
      if (created) {
        setTemplateModalOpen(false);
        notify(`Created note from "${cleanTitle}" template`, 'success');
      }
    } finally {
      setTemplateBusy(false);
    }
  };

  // AI Process modal
  useEffect(() => {
    if (!aiModel && aiStatus?.defaults.extractModel) setAiModel(aiStatus.defaults.extractModel);
  }, [aiStatus, aiModel]);

  useEffect(() => {
    if (!aiRunning) return;
    setAiElapsed(0);
    const t = setInterval(() => setAiElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [aiRunning]);

  const openAiProcessModal = () => {
    if (!draft) return;
    setAiInputText(draft.content);
    setAiPreview(null);
    setAiTargetCategory(draft.category === 'template' ? 'project' : draft.category);
    setAiModalOpen(true);
  };

  const runAiProcess = async () => {
    if (!aiInputText.trim()) {
      notify('Write some raw text to process first', 'info');
      return;
    }
    setAiRunning(true);
    try {
      const res = await apiJson<ParaProcessResult>('/api/para/ai', {
        method: 'POST',
        body: JSON.stringify({ action: 'process-raw', text: aiInputText, model: aiModel || undefined }),
      });
      setAiPreview(res);
      if (res.notice) notify(res.notice, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI processing failed', 'error');
    } finally {
      setAiRunning(false);
    }
  };

  const saveAiAsNew = async () => {
    if (!aiPreview) return;
    const created = await createNote(aiTargetCategory, aiPreview.content, aiPreview.title, aiPreview.tags);
    if (created) {
      setAiModalOpen(false);
      notify('Structured note saved to PARA', 'success');
    }
  };

  const applyAiToCurrent = async () => {
    if (!aiPreview || !draft) return;
    const next: DraftState = {
      ...draft,
      title: aiPreview.title || draft.title,
      content: aiPreview.content,
      tags: aiPreview.tags.join(', '),
      summary: aiPreview.summary || draft.summary,
    };
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setDraft(next);
    draftRef.current = next;
    const ok = await saveDraftSnapshot(next);
    if (ok) {
      setAiModalOpen(false);
      notify('Current note updated with structured version', 'success');
    }
  };

  // Suggest connections
  const runSuggestLinks = useCallback(async () => {
    const d = draftRef.current;
    if (!d) return;
    setSuggestLoading(true);
    setSuggestOpen(true);
    try {
      const res = await apiJson<SuggestLinksResult>('/api/para/ai', {
        method: 'POST',
        body: JSON.stringify({ action: 'suggest-links', noteId: d.id, title: d.title, text: d.content }),
      });
      setSuggestData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not fetch suggestions', 'error');
      setSuggestOpen(false);
    } finally {
      setSuggestLoading(false);
    }
  }, [notify]);

  const linkSuggestedConcept = async (conceptId: string) => {
    if (!selectedNote) return;
    await patchRelations(selectedNote.id, { conceptLinks: [...new Set([...selectedNote.conceptLinks, conceptId])] });
    setSuggestData((prev) => prev ? { ...prev, concepts: prev.concepts.map((c) => c.id === conceptId ? { ...c, alreadyLinked: true } : c) } : prev);
  };

  const linkSuggestedPara = async (paraId: string) => {
    if (!selectedNote) return;
    await patchRelations(selectedNote.id, { related: [...new Set([...selectedNote.related, paraId])] });
    setSuggestData((prev) => prev ? { ...prev, para: prev.para.map((p) => p.id === paraId ? { ...p, alreadyLinked: true } : p) } : prev);
  };

  const pickerConcepts = useMemo(() => {
    const q = conceptPickerQuery.trim().toLowerCase();
    if (!q) return [];
    return concepts.filter((c) => !selectedNote?.conceptLinks.includes(c.id) && c.title.toLowerCase().includes(q)).slice(0, 6);
  }, [concepts, conceptPickerQuery, selectedNote]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          Loading your PARA workspace…
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-52 shrink-0 flex-col overflow-y-auto border-r border-border bg-card/50 lg:flex">
        <div className="p-3 space-y-2">
          <button
            onClick={() => void createNote()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" /> New note
          </button>
          <button
            onClick={() => setTemplateModalOpen(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            <LayoutTemplate className="h-3.5 w-3.5 text-purple-500" /> From template
          </button>
        </div>

        <div className="px-2 pb-4 space-y-0.5">
          <SidebarItem
            active={folderFilter === 'all'}
            onClick={() => { setFolderFilter('all'); setMobileShowEditor(false); }}
            icon={<Layers className="h-3.5 w-3.5" />}
            label="All notes"
            count={folderCounts.all}
            color="#6366f1"
          />
          <SidebarItem
            active={folderFilter === 'starred'}
            onClick={() => { setFolderFilter('starred'); setMobileShowEditor(false); }}
            icon={<Star className="h-3.5 w-3.5" />}
            label="Starred"
            count={folderCounts.starred}
            color="#f59e0b"
          />

          <div className="px-2.5 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">P.A.R.A.</div>
          {FOLDER_ORDER.map((cat) => (
            <SidebarItem
              key={cat}
              active={folderFilter === cat}
              onClick={() => { setFolderFilter(cat); setMobileShowEditor(false); }}
              icon={<Folder className="h-3.5 w-3.5" />}
              label={FOLDER_LABELS[cat]}
              count={folderCounts[cat]}
              color={PARA_META[cat].color}
            />
          ))}
        </div>

        <div className="mt-auto border-t border-border p-3 space-y-2">
          <div className="rounded-xl bg-muted/40 p-2.5 text-[10px] leading-relaxed text-muted-foreground">
            <strong className="text-foreground">PARA by actionability:</strong> sort notes by when you will use them, not just their topic.
          </div>
          <button
            onClick={() => void handleRestoreTemplates()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-2 py-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RefreshCw className="h-3 w-3" /> Restore templates
          </button>
        </div>
      </aside>

      {/* Main workspace */}
      {viewMode === 'board' ? (
        /* BOARD VIEW */
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-foreground">PARA Board</span>
              <span className="hidden sm:inline text-muted-foreground">Drag cards between folders or use the folder dropdown</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTemplateModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
              >
                <LayoutTemplate className="h-3.5 w-3.5 text-purple-500" /> Template
              </button>
              <button
                onClick={() => void createNote()}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
              <div className="flex rounded-lg border border-border bg-background p-0.5 text-xs">
                <button onClick={() => setViewMode('list')} className="rounded-md px-2 py-1 text-muted-foreground hover:text-foreground" title="List view">
                  <List className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => setViewMode('board')} className="rounded-md bg-primary px-2 py-1 text-primary-foreground" title="Board view">
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-1 gap-3 overflow-x-auto p-3">
            {FOLDER_ORDER.map((cat) => {
              const colNotes = notes
                .filter((n) => n.category === cat)
                .filter((n) => !search.trim() || `${n.title} ${n.content}`.toLowerCase().includes(search.toLowerCase()));
              return (
                <div
                  key={cat}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain');
                    if (id) void moveCategory(id, cat);
                  }}
                  className="flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-muted/20"
                >
                  <div className="flex items-center justify-between border-b border-border/70 bg-card px-3 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PARA_META[cat].color }} />
                      {FOLDER_LABELS[cat]}
                    </div>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold">{colNotes.length}</span>
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto p-2">
                    {colNotes.map((n) => (
                      <div
                        key={n.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', n.id)}
                        onClick={() => { switchSelected(n.id); setViewMode('list'); }}
                        className={cn(
                          'group cursor-pointer rounded-xl border bg-card p-2.5 shadow-sm transition-all hover:border-primary/40',
                          selectedId === n.id ? 'border-primary ring-1 ring-primary/30' : 'border-border/80',
                        )}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-semibold leading-snug">{n.title}</span>
                          {n.pinned && <Pin className="h-3 w-3 shrink-0 text-primary fill-primary" />}
                        </div>
                        {n.summary && <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">{n.summary}</p>}
                        <div className="mt-2 flex items-center justify-between gap-1" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={n.category}
                            onChange={(e) => void moveCategory(n.id, e.target.value)}
                            className="rounded border border-border bg-background px-1 py-0.5 text-[10px] text-muted-foreground"
                          >
                            {MOVE_CATEGORIES.map((c) => <option key={c} value={c}>{FOLDER_LABELS[c]}</option>)}
                          </select>
                          <button
                            onClick={() => void togglePin(n)}
                            className={cn('rounded p-1 hover:bg-muted', n.pinned ? 'text-primary' : 'text-muted-foreground opacity-50 group-hover:opacity-100')}
                            title={n.pinned ? 'Unstar' : 'Star'}
                          >
                            <Star className={cn('h-3 w-3', n.pinned && 'fill-current')} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {colNotes.length === 0 && (
                      <div className="rounded-lg border border-dashed border-border/60 py-6 text-center text-[10px] text-muted-foreground">Drop notes here</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Middle column: notes list */}
          <div className={cn('w-full shrink-0 flex-col border-r border-border bg-card/30 md:flex md:w-64 lg:w-72', mobileShowEditor ? 'hidden' : 'flex')}>
            {/* List header */}
            <div className="space-y-2.5 border-b border-border bg-card px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold text-foreground">
                    {folderFilter === 'all' ? 'All Notes' : folderFilter === 'starred' ? 'Starred Notes' : FOLDER_LABELS[folderFilter as ParaCategory]}
                  </h2>
                  <p className="truncate text-[10px] text-muted-foreground">{folderCounts[folderFilter] ?? 0} notes</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setTemplateModalOpen(true)}
                    className="rounded-lg border border-border p-1.5 text-purple-600 hover:bg-muted"
                    title="New note from template"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => void createNote()}
                    className="rounded-lg bg-primary p-1.5 text-primary-foreground hover:bg-primary/90"
                    title="New note"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <div className="ml-0.5 flex rounded-lg border border-border bg-background p-0.5">
                    <button onClick={() => setViewMode('list')} className="rounded p-1 bg-primary text-primary-foreground" title="List view">
                      <List className="h-3 w-3" />
                    </button>
                    <button onClick={() => setViewMode('board')} className="rounded p-1 text-muted-foreground hover:text-foreground" title="Board view">
                      <LayoutGrid className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile folder selector */}
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs lg:hidden"
              >
                <option value="all">All Notes</option>
                <option value="starred">Starred</option>
                {FOLDER_ORDER.map((c) => <option key={c} value={c}>{FOLDER_LABELS[c]}</option>)}
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search PARA notes…"
                  className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-primary/40"
                />
                {search && (
                  <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span title={FOLDER_DESCRIPTIONS[folderFilter] || ''} className="truncate max-w-[60%]">
                  {folderFilter === 'inbox' ? 'Process these regularly' : folderFilter === 'template' ? 'Click to use a blueprint' : 'Sorted by activity'}
                </span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="bg-transparent text-[11px] focus:outline-none">
                  <option value="updated">Recent</option>
                  <option value="title">A–Z</option>
                  <option value="created">Created</option>
                </select>
              </div>
            </div>

            {/* Notes items */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredNotes.length === 0 ? (
                <div className="px-3 py-10 text-center">
                  <FolderKanban className="mx-auto h-7 w-7 text-muted-foreground/50" />
                  <p className="mt-2 text-xs font-medium text-muted-foreground">
                    {search ? 'No notes match your search' : `No notes in ${folderFilter === 'all' ? 'workspace' : folderFilter}`}
                  </p>
                  <button
                    onClick={() => void createNote(folderFilter === 'starred' || folderFilter === 'all' ? 'inbox' : folderFilter)}
                    className="mt-3 inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    <Plus className="h-3 w-3" /> Add note here
                  </button>
                </div>
              ) : (
                filteredNotes.map((n) => {
                  const meta = PARA_META[n.category] || PARA_META.inbox;
                  const isSelected = n.id === selectedId;
                  const excerpt = (n.summary || n.content.replace(/[#>*`[\]]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 120);
                  return (
                    <div
                      key={n.id}
                      onClick={() => switchSelected(n.id)}
                      className={cn(
                        'group cursor-pointer rounded-xl border p-2.5 transition-all',
                        isSelected
                          ? 'border-primary/50 bg-primary/[0.07] shadow-sm'
                          : 'border-transparent hover:border-border hover:bg-card',
                      )}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className={cn('line-clamp-2 text-xs font-semibold leading-snug', isSelected && 'text-primary')}>{n.title || 'Untitled note'}</span>
                        <button
                          onClick={(e) => { e.stopPropagation(); void togglePin(n); }}
                          className={cn(
                            'shrink-0 rounded p-0.5 transition-opacity',
                            n.pinned ? 'text-amber-500 opacity-100' : 'text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground',
                          )}
                          title={n.pinned ? 'Unstar' : 'Star note'}
                        >
                          <Star className={cn('h-3 w-3', n.pinned && 'fill-current')} />
                        </button>
                      </div>

                      {excerpt && <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{excerpt}</p>}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        {(folderFilter === 'all' || folderFilter === 'starred') && (
                          <span className={cn('rounded-full border px-1.5 py-0.5 font-medium', meta.badgeClass)}>{meta.shortLabel}</span>
                        )}
                        <span>{timeAgo(n.updatedAt)}</span>
                        {n.related.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 ml-auto"><Link2 className="h-2.5 w-2.5" />{n.related.length}</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right column: Editor */}
          <div className={cn('min-w-0 flex-1 flex-col bg-background md:flex', mobileShowEditor ? 'flex' : 'hidden')}>
            {!selectedNote || !draft ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-500">
                  <FolderKanban className="h-7 w-7" />
                </div>
                <h3 className="text-base font-semibold">Select a note to edit</h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Organize your notes by <strong>Inbox</strong>, <strong>Projects</strong>, <strong>Areas</strong>, <strong>Resources</strong>, and <strong>Archives</strong>. Every change autosaves to Postgres, and wikilinks connect directly to your Wiki.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button onClick={() => void createNote()} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
                    <Plus className="h-3.5 w-3.5" /> New note
                  </button>
                  <button onClick={() => setTemplateModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted">
                    <LayoutTemplate className="h-3.5 w-3.5 text-purple-500" /> Use a template
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col overflow-hidden">
                {/* Top toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setMobileShowEditor(false)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted md:hidden" title="Back to list">
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {/* Save status */}
                    <div className="flex items-center gap-2 text-[11px]">
                      {savingCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-primary"><Loader2 className="h-3 w-3 animate-spin" /> Saving…</span>
                      ) : saveError ? (
                        <span className="inline-flex items-center gap-1 text-destructive"><AlertCircle className="h-3 w-3" /> Save failed</span>
                      ) : isDirty ? (
                        <span className="inline-flex items-center gap-1 text-amber-600"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Unsaved</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-600"><Check className="h-3 w-3" /> Saved{lastSavedAt ? ` · ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
                      )}
                    </div>

                    <button
                      onClick={() => void handleExplicitSave()}
                      disabled={savingCount > 0 || !isDirty}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted disabled:opacity-40"
                      title="Save now"
                    >
                      <Save className="h-3 w-3" /> Save
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {/* Category mover */}
                    <select
                      value={draft.category}
                      onChange={(e) => void moveCategory(selectedNote.id, e.target.value)}
                      className={cn('rounded-lg border px-2 py-1 text-[11px] font-semibold', (PARA_META[draft.category] || PARA_META.inbox).badgeClass)}
                      title="Move to PARA folder"
                    >
                      {MOVE_CATEGORIES.map((c) => <option key={c} value={c}>{FOLDER_LABELS[c]}</option>)}
                    </select>

                    <IconAction active={selectedNote.pinned} onClick={() => void togglePin(selectedNote)} title={selectedNote.pinned ? 'Unstar note' : 'Star / pin note'}>
                      <Star className={cn('h-3.5 w-3.5', selectedNote.pinned && 'fill-current text-amber-500')} />
                    </IconAction>

                    {draft.category === 'template' ? (
                      <button
                        onClick={() => {
                          const inferred = selectedNote.tags.includes('project') ? 'project' : selectedNote.tags.includes('area') ? 'area' : 'resource';
                          setTemplateTargetCat(inferred);
                          // Use this specific template immediately with default folder — also allow picker via button
                          void useTemplate(selectedNote, inferred);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-purple-700"
                        title="Create a new note from this template"
                      >
                        <LayoutTemplate className="h-3 w-3" /> Use template
                      </button>
                    ) : (
                      <button
                        onClick={() => void promoteToWiki()}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10"
                        title="Promote this PARA note into a Wiki concept and link them"
                      >
                        <BookOpen className="h-3 w-3" /> <span className="hidden xl:inline">Promote to Wiki</span>
                      </button>
                    )}

                    <button
                      onClick={openAiProcessModal}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      title="Structure raw thoughts with AI (auto-fallback to Instant)"
                    >
                      <Wand2 className="h-3 w-3 text-primary" /> <span className="hidden sm:inline">AI Process</span>
                    </button>

                    <button
                      onClick={() => void runSuggestLinks()}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      title="Suggest related concepts and notes via embeddings"
                    >
                      <Sparkles className="h-3 w-3 text-amber-500" /> <span className="hidden sm:inline">Suggest Links</span>
                    </button>

                    <IconAction onClick={() => void duplicateNote(selectedNote)} title="Duplicate note">
                      <Copy className="h-3.5 w-3.5" />
                    </IconAction>

                    {confirmDeleteId === selectedNote.id ? (
                      <div className="flex items-center gap-1 ml-1">
                        <button onClick={() => void deleteNote(selectedNote)} className="rounded bg-destructive px-2 py-1 text-[11px] font-semibold text-destructive-foreground">Delete</button>
                        <button onClick={() => setConfirmDeleteId(null)} className="rounded border px-1.5 py-1 text-[11px]">Keep</button>
                      </div>
                    ) : (
                      <IconAction onClick={() => setConfirmDeleteId(selectedNote.id)} title="Delete note" danger>
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconAction>
                    )}
                  </div>
                </div>

                {/* Title + tags */}
                <div className="border-b border-border/60 bg-card px-4 pt-3 pb-2.5 space-y-2">
                  <input
                    ref={titleInputRef}
                    value={draft.title}
                    onChange={(e) => updateDraftField('title', e.target.value)}
                    placeholder="Note title…"
                    className="w-full bg-transparent text-lg font-bold tracking-tight text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <div className="flex flex-1 min-w-[180px] items-center gap-1.5">
                      <Tag className="h-3 w-3 shrink-0" />
                      <input
                        value={draft.tags}
                        onChange={(e) => updateDraftField('tags', e.target.value)}
                        placeholder="Add tags separated by commas…"
                        className="w-full bg-transparent text-xs focus:outline-none placeholder:text-muted-foreground/50"
                      />
                    </div>
                    <span className="text-[10px]">Updated {timeAgo(selectedNote.updatedAt)}</span>
                  </div>
                </div>

                {/* Editor mode + markdown toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-1 border-b border-border bg-muted/30 px-3 py-1.5">
                  <div className="flex flex-wrap items-center gap-0.5">
                    <MdToolBtn onClick={() => insertMarkdown('**', '**', 'bold')} label="B" title="Bold" bold />
                    <MdToolBtn onClick={() => insertMarkdown('*', '*', 'italic')} label="I" title="Italic" italic />
                    <MdToolBtn onClick={() => insertMarkdown('## ', '', 'Heading')} label="H2" title="Heading" />
                    <MdToolBtn onClick={() => insertMarkdown('- ', '', 'List item')} label="•" title="Bullet list" />
                    <MdToolBtn onClick={() => insertMarkdown('- [ ] ', '', 'Task')} label="☑" title="Task checkbox" />
                    <MdToolBtn onClick={() => insertMarkdown('[[', ']]', 'Note or Concept')} label="[[]]" title="Wikilink to note or concept" />
                    <MdToolBtn onClick={() => insertMarkdown('`', '`', 'code')} label="&lt;&gt;" title="Inline code" />
                    <MdToolBtn onClick={() => insertMarkdown('> ', '', 'Quote')} label="❝" title="Blockquote" />
                    <span className="ml-1.5 text-[10px] text-muted-foreground hidden xl:inline">Wikilinks connect notes & Wiki concepts</span>
                  </div>

                  <div className="flex items-center rounded-lg border border-border bg-card p-0.5 text-[11px]">
                    <button onClick={() => setEditorMode('edit')} className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium', editorMode === 'edit' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      <Pencil className="h-3 w-3" /> Edit
                    </button>
                    <button onClick={() => setEditorMode('split')} className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium', editorMode === 'split' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')} title="Split editor & preview">
                      <Columns className="h-3 w-3" /> <span className="hidden sm:inline">Split</span>
                    </button>
                    <button onClick={() => setEditorMode('preview')} className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium', editorMode === 'preview' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                  </div>
                </div>

                {/* Editor body */}
                <div className={cn('flex min-h-0 flex-1', editorMode === 'split' ? 'flex-col lg:flex-row' : 'flex-col')}>
                  {(editorMode === 'edit' || editorMode === 'split') && (
                    <div className={cn('flex flex-col', editorMode === 'split' ? 'lg:w-1/2 border-b lg:border-b-0 lg:border-r border-border min-h-[180px]' : 'flex-1')}>
                      <textarea
                        ref={textareaRef}
                        value={draft.content}
                        onChange={(e) => updateDraftField('content', e.target.value)}
                        placeholder={'Write in Markdown…\n\n# Headings\n- Bullets and - [ ] tasks\n- Link ideas with [[Concept Title]]'}
                        className={cn(
                          'w-full flex-1 resize-none bg-background px-4 py-3 font-mono text-[13px] leading-relaxed text-foreground focus:outline-none',
                          editorMode === 'split' && 'h-60 lg:h-full',
                        )}
                      />
                    </div>
                  )}

                  {(editorMode === 'preview' || editorMode === 'split') && (
                    <div className={cn('overflow-y-auto bg-background px-5 py-4', editorMode === 'split' ? 'lg:w-1/2 min-h-[180px]' : 'flex-1')}>
                      {draft.content.trim() ? (
                        renderMarkdown(draft.content, {
                          onWikilink: handleParaWikilink,
                          resolveWikilink: resolveParaWikilink,
                          onTaskToggle: toggleTaskLine,
                        })
                      ) : (
                        <p className="text-xs italic text-muted-foreground">Preview will appear here as you write Markdown. Tasks (- [ ]) are clickable here and save immediately.</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Connections footer */}
                <div className="border-t border-border bg-card">
                  <button
                    onClick={() => setShowConnections(!showConnections)}
                    className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted/40"
                  >
                    <span className="flex items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 text-primary" /> Connections
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {(currentDetail?.linkedConcepts.length || 0) + selectedNote.related.length + (currentDetail?.backlinks.length || 0)}
                      </span>
                    </span>
                    <span className="text-[10px] font-normal text-muted-foreground">{showConnections ? 'Hide' : 'Show'}</span>
                  </button>

                  {showConnections && (
                    <div className="grid grid-cols-1 gap-3 border-t border-border/50 px-4 py-3 md:grid-cols-3 max-h-40 overflow-y-auto text-xs">
                      {/* Linked Wiki concepts */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Wiki Concepts ({currentDetail?.linkedConcepts.length || 0})</div>
                        <div className="flex flex-wrap gap-1">
                          {(currentDetail?.linkedConcepts || []).map((c) => (
                            <span key={c.id} className="group inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium" style={domainBadgeStyle(c.domain)}>
                              <button onClick={() => onOpenConcept?.(c.id)} className="hover:underline">{c.title}</button>
                              <button
                                onClick={() => void patchRelations(selectedNote.id, { conceptLinks: selectedNote.conceptLinks.filter((id) => id !== c.id) })}
                                className="opacity-50 hover:opacity-100"
                                title="Unlink concept"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="relative pt-1">
                          <input
                            value={conceptPickerQuery}
                            onChange={(e) => setConceptPickerQuery(e.target.value)}
                            placeholder="+ Link Wiki concept…"
                            className="w-full rounded-lg border border-border bg-background px-2 py-1 text-[11px] focus:outline-none"
                          />
                          {pickerConcepts.length > 0 && (
                            <div className="absolute bottom-full left-0 right-0 z-30 mb-1 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
                              {pickerConcepts.map((c) => (
                                <button
                                  key={c.id}
                                  onClick={() => {
                                    setConceptPickerQuery('');
                                    void patchRelations(selectedNote.id, { conceptLinks: [...selectedNote.conceptLinks, c.id] });
                                  }}
                                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                                >
                                  <span className="truncate">{c.title}</span>
                                  <Plus className="h-3 w-3 text-primary" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Related PARA notes */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Related Notes ({selectedNote.related.length})</div>
                        <div className="flex flex-wrap gap-1">
                          {selectedNote.related.map((rid) => {
                            const rn = notes.find((n) => n.id === rid);
                            return (
                              <span key={rid} className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px]">
                                <button onClick={() => rn && switchSelected(rn.id)} className="truncate max-w-[120px] hover:text-primary hover:underline">
                                  {rn?.title || 'Linked note'}
                                </button>
                                <button
                                  onClick={() => void patchRelations(selectedNote.id, { related: selectedNote.related.filter((r) => r !== rid) })}
                                  className="text-muted-foreground hover:text-destructive"
                                  title="Remove link"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) void patchRelations(selectedNote.id, { related: [...new Set([...selectedNote.related, e.target.value])] });
                          }}
                          className="w-full rounded-lg border border-border bg-background px-1.5 py-1 text-[11px]"
                        >
                          <option value="">+ Relate another note…</option>
                          {notes.filter((n) => n.id !== selectedNote.id && !selectedNote.related.includes(n.id)).map((n) => (
                            <option key={n.id} value={n.id}>{n.title}</option>
                          ))}
                        </select>
                      </div>

                      {/* Backlinks */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Linked From ({currentDetail?.backlinks.length || 0})</div>
                        <div className="flex flex-wrap gap-1">
                          {(currentDetail?.backlinks || []).filter((b) => !selectedNote.related.includes(b.id)).map((b) => (
                            <button
                              key={b.id}
                              onClick={() => switchSelected(b.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/30 px-1.5 py-0.5 text-[11px] hover:border-primary/40 hover:text-primary"
                            >
                              <ArrowUpRight className="h-2.5 w-2.5" /> <span className="truncate max-w-[130px]">{b.title}</span>
                            </button>
                          ))}
                          {(!currentDetail || currentDetail.backlinks.filter((b) => !selectedNote.related.includes(b.id)).length === 0) && (
                            <span className="text-[11px] text-muted-foreground">No inbound backlinks yet. Mention this title as [[{selectedNote.title}]] in another note.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Template Picker Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onMouseDown={() => !templateBusy && setTemplateModalOpen(false)}>
          <div onMouseDown={(e) => e.stopPropagation()} className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-sm font-bold flex items-center gap-2"><LayoutTemplate className="h-4 w-4 text-purple-500" /> New note from template</h3>
              <button onClick={() => !templateBusy && setTemplateModalOpen(false)} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-4 overflow-y-auto p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-muted-foreground">Save new note into:</span>
                <select value={templateTargetCat} onChange={(e) => setTemplateTargetCat(e.target.value)} className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs">
                  {['inbox', 'project', 'area', 'resource', 'archive'].map((c) => (
                    <option key={c} value={c}>{FOLDER_LABELS[c as ParaCategory]}</option>
                  ))}
                </select>
              </div>

              {templateNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-8 text-center space-y-3">
                  <p className="text-xs text-muted-foreground">No templates found in 900-Templates yet.</p>
                  <button onClick={async () => { await handleRestoreTemplates(); }} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                    Restore built-in templates
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {templateNotes.map((tpl) => (
                    <div key={tpl.id} className="flex items-start justify-between gap-3 rounded-xl border border-border p-3 hover:border-purple-500/40 transition-colors">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{tpl.title.replace(/^Template\s*[—–-]\s*/i, '')}</div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{tpl.summary || 'Reusable PARA template'}</p>
                      </div>
                      <button
                        onClick={() => void useTemplate(tpl, templateTargetCat)}
                        disabled={templateBusy}
                        className="shrink-0 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                      >
                        Use
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end border-t border-border px-5 py-3">
              <button onClick={() => setTemplateModalOpen(false)} className="rounded-xl border border-border px-4 py-1.5 text-xs font-medium hover:bg-muted">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* AI Process Modal */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm" onMouseDown={() => !aiRunning && setAiModalOpen(false)}>
          <div onMouseDown={(e) => e.stopPropagation()} className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-sm font-bold flex items-center gap-2"><Wand2 className="h-4 w-4 text-primary" /> AI Process — Turn raw thoughts into a structured note</h3>
              <button onClick={() => !aiRunning && setAiModalOpen(false)} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
              {/* Raw input */}
              <div className="flex flex-col space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold">Raw input</label>
                  {(aiStatus?.ollama.chatModels?.length || 0) > 0 && (
                    <select value={aiModel} onChange={(e) => setAiModel(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1 text-[11px]">
                      {aiStatus!.ollama.chatModels.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  )}
                </div>
                <textarea
                  value={aiInputText}
                  onChange={(e) => setAiInputText(e.target.value)}
                  rows={14}
                  placeholder="Dump messy notes, meeting transcripts, brain dumps, or bullet fragments here…"
                  className="flex-1 rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <button
                  onClick={() => void runAiProcess()}
                  disabled={aiRunning || !aiInputText.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {aiRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {aiRunning ? `Structuring with ${aiModel || 'local AI'}… ${aiElapsed}s` : 'Structure with AI'}
                </button>
                <p className="text-[10px] text-muted-foreground">If the LLM is slow or unavailable, it automatically falls back to instant extractive structuring.</p>
              </div>

              {/* Preview */}
              <div className="flex flex-col space-y-2.5">
                <label className="text-xs font-semibold">Structured preview (editable)</label>
                {!aiPreview ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                    {aiRunning ? 'Generating summary, key points, and next actions…' : 'Click "Structure with AI" to generate a crisp title, summary, key points, and next-action checklist.'}
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col space-y-2.5 rounded-xl border border-border bg-background/50 p-3">
                    {aiPreview.notice && (
                      <div className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200">{aiPreview.notice}</div>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={aiPreview.title}
                        onChange={(e) => setAiPreview({ ...aiPreview, title: e.target.value })}
                        className="col-span-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold"
                        placeholder="Title"
                      />
                      <select
                        value={aiTargetCategory}
                        onChange={(e) => setAiTargetCategory(e.target.value)}
                        className="rounded-lg border border-border bg-background px-1.5 py-1.5 text-[11px]"
                      >
                        {['inbox', 'project', 'area', 'resource', 'archive'].map((c) => <option key={c} value={c}>{FOLDER_LABELS[c as ParaCategory]}</option>)}
                      </select>
                    </div>
                    <input
                      value={aiPreview.tags.join(', ')}
                      onChange={(e) => setAiPreview({ ...aiPreview, tags: parseTagsInput(e.target.value) })}
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      placeholder="tags, separated, by, commas"
                    />
                    <textarea
                      value={aiPreview.content}
                      onChange={(e) => setAiPreview({ ...aiPreview, content: e.target.value })}
                      rows={10}
                      className="flex-1 rounded-lg border border-border bg-background p-2.5 font-mono text-xs leading-relaxed"
                    />
                  </div>
                )}
              </div>
            </div>

            {aiPreview && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3.5">
                <span className="text-[11px] text-muted-foreground">Mode used: <strong>{aiPreview.modeUsed === 'ai' ? `AI · ${aiPreview.model}` : 'Instant extraction'}</strong></span>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedNote && (
                    <button
                      onClick={() => void applyAiToCurrent()}
                      className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-muted"
                    >
                      Replace current note
                    </button>
                  )}
                  <button
                    onClick={() => void saveAiAsNew()}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Save as new note
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Suggest Connections Modal */}
      {suggestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onMouseDown={() => setSuggestOpen(false)}>
          <div onMouseDown={(e) => e.stopPropagation()} className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-500" /> Suggested Connections</h3>
                <p className="text-[11px] text-muted-foreground">Semantic embedding + tag overlap matches from your vault</p>
              </div>
              <button onClick={() => setSuggestOpen(false)} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {suggestLoading ? (
                <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Computing embeddings & similarity scores…
                </div>
              ) : suggestData ? (
                <>
                  {suggestData.wikilinks.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Wikilinks detected in this note</div>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestData.wikilinks.map((w) => (
                          <button key={w} onClick={() => handleParaWikilink(w)} className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10">
                            [[{w}]]
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Wiki Concepts</div>
                    {suggestData.concepts.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No strong concept matches yet — try processing more sources into your Wiki.</p>
                    ) : (
                      suggestData.concepts.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-2.5">
                          <div className="min-w-0">
                            <button onClick={() => { setSuggestOpen(false); onOpenConcept?.(c.id); }} className="truncate text-xs font-semibold hover:text-primary">{c.title}</button>
                            <div className="text-[11px] text-muted-foreground">{c.reason}</div>
                          </div>
                          {c.alreadyLinked ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-600"><Check className="h-3 w-3" /> Linked</span>
                          ) : (
                            <button onClick={() => void linkSuggestedConcept(c.id)} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20">
                              <Plus className="h-3 w-3" /> Link
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Related PARA Notes</div>
                    {suggestData.para.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No related PARA notes found yet.</p>
                    ) : (
                      suggestData.para.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-2.5">
                          <div className="min-w-0">
                            <button onClick={() => { setSuggestOpen(false); switchSelected(p.id); }} className="truncate text-xs font-semibold hover:text-primary">{p.title}</button>
                            <div className="text-[11px] text-muted-foreground">
                              <span className={cn('mr-1.5 rounded px-1 text-[10px]', PARA_META[p.category]?.badgeClass)}>{PARA_META[p.category]?.shortLabel || p.category}</span>
                              {p.reason}
                            </div>
                          </div>
                          {p.alreadyLinked ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-600"><Check className="h-3 w-3" /> Linked</span>
                          ) : (
                            <button onClick={() => void linkSuggestedPara(p.id)} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-purple-500/10 px-2.5 py-1 text-xs font-semibold text-purple-600 hover:bg-purple-500/20">
                              <Plus className="h-3 w-3" /> Link
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-border px-5 py-3">
              <button onClick={() => setSuggestOpen(false)} className="rounded-xl border border-border px-4 py-1.5 text-xs font-medium hover:bg-muted">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarItem({ active, onClick, icon, label, count, color }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count: number; color: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
        active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <span style={{ color: active ? color : undefined }}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[10px] text-muted-foreground">{count}</span>
    </button>
  );
}

function IconAction({ children, onClick, title, active, danger }: { children: React.ReactNode; onClick: () => void; title: string; active?: boolean; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={cn(
        'rounded-lg p-1.5 transition-colors',
        danger ? 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive' : active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function MdToolBtn({ label, title, onClick, bold, italic }: { label: string; title: string; onClick: () => void; bold?: boolean; italic?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cn('rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-card hover:text-foreground transition-colors', bold && 'font-bold text-foreground', italic && 'italic')}
    >
      {label}
    </button>
  );
}
