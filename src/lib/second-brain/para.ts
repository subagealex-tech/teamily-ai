import { prisma } from '@/lib/prisma';
import { extractWikilinks, PARA_CATEGORIES, type ParaCategoryName } from './text-utils';

export const BUILTIN_TEMPLATES: { title: string; tags: string[]; content: string; summary: string }[] = [
  {
    title: 'Template — Project Plan',
    tags: ['template', 'project'],
    summary: 'A clear project plan with outcome, milestones, next actions, and resources.',
    content: `## Outcome
Describe the concrete result that marks this project complete.

## Deadline
Target completion date:

## Milestones
- [ ] Milestone 1
- [ ] Milestone 2
- [ ] Milestone 3

## Next actions
- [ ] First physical next step

## Resources & notes
Link supporting notes with [[Wikilinks]] and related concepts.

## Area
Which ongoing area does this project support?`,
  },
  {
    title: 'Template — Meeting Notes',
    tags: ['template', 'meetings'],
    summary: 'Capture decisions, discussion points, and action items from meetings.',
    content: `## Attendees
- 

## Goal of meeting


## Notes & discussion
- Key point discussed

## Decisions
- Decision made and why

## Action items
- [ ] Owner — task — due date

## Follow-up
Link to related [[Projects]] or people.`,
  },
  {
    title: 'Template — Book Summary',
    tags: ['template', 'books', 'reading'],
    summary: 'Summarize a book into core thesis, key ideas, quotes, and applications.',
    content: `## Author & metadata
- Author:
- Finished:

## Core thesis
What is the one big idea of this book?

## Key ideas
1. 
2. 
3. 

## Memorable quotes
> "Quote here" — page

## How I will apply this
- [ ] Concrete change I will make this week

## Related concepts
[[First Principles Thinking]] · [[Compound Interest]]`,
  },
  {
    title: 'Template — Weekly Review',
    tags: ['template', 'review', 'reflection'],
    summary: 'Weekly reset to review projects, clear inboxes, and set priorities.',
    content: `## Wins this week
- 

## Projects check
- What moved forward?
- What is stuck and needs a next action?

## Inbox processing
Clear Inbox notes into Projects, Areas, Resources, or Archive.

## Next week's top 3 priorities
1. 
2. 
3. `,
  },
  {
    title: 'Template — Atomic Concept',
    tags: ['template', 'zettelkasten', 'concept'],
    summary: 'One idea per note in your own words with links to related ideas.',
    content: `## Idea
State one idea clearly in a single sentence.

## Explanation
Explain why it works and what evidence supports it.

## Connections
- Links to [[Related Idea]] because...

## Questions / open loops
- What am I still unsure about?`,
  },
];

export function normalizeCategory(value: unknown, fallback: ParaCategoryName = 'inbox'): ParaCategoryName {
  if (typeof value === 'string' && (PARA_CATEGORIES as readonly string[]).includes(value)) {
    return value as ParaCategoryName;
  }
  return fallback;
}

export function autoRelatedFromWikilinks(content: string, allNotes: { id: string; title: string }[], excludeId?: string): string[] {
  const titles = extractWikilinks(content);
  const out = new Set<string>();
  for (const t of titles) {
    const match = allNotes.find((n) => n.id !== excludeId && n.title.toLowerCase() === t.toLowerCase());
    if (match) out.add(match.id);
  }
  return [...out];
}

export async function sanitizeRelated(userId: string, value: unknown, selfId: string): Promise<string[]> {
  if (!Array.isArray(value)) return [];
  const ids = [...new Set(value.filter((v): v is string => typeof v === 'string' && v !== selfId))].slice(0, 100);
  if (!ids.length) return [];
  const owned = await prisma.paraNote.findMany({ where: { userId, id: { in: ids } }, select: { id: true } });
  return owned.map((n) => n.id);
}

export async function sanitizeConceptLinks(userId: string, value: unknown): Promise<string[]> {
  if (!Array.isArray(value)) return [];
  const ids = [...new Set(value.filter((v): v is string => typeof v === 'string'))].slice(0, 100);
  if (!ids.length) return [];
  const owned = await prisma.secondBrainConcept.findMany({ where: { userId, id: { in: ids } }, select: { id: true } });
  return owned.map((n) => n.id);
}

export async function syncSymmetricRelated(userId: string, noteId: string, oldRelated: string[], newRelated: string[]) {
  const toAdd = newRelated.filter((id) => !oldRelated.includes(id));
  const toRemove = oldRelated.filter((id) => !newRelated.includes(id));

  for (const targetId of toAdd) {
    const target = await prisma.paraNote.findFirst({ where: { id: targetId, userId }, select: { id: true, related: true } });
    if (target && !target.related.includes(noteId)) {
      await prisma.paraNote.update({ where: { id: target.id }, data: { related: [...target.related, noteId] } });
    }
  }
  for (const targetId of toRemove) {
    const target = await prisma.paraNote.findFirst({ where: { id: targetId, userId }, select: { id: true, related: true } });
    if (target && target.related.includes(noteId)) {
      await prisma.paraNote.update({ where: { id: target.id }, data: { related: target.related.filter((id) => id !== noteId) } });
    }
  }
}
