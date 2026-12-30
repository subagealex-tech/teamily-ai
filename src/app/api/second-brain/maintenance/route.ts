import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { addLink, logEvent, syncWikilinksForConcept, syncWikilinksBatch } from '@/lib/second-brain/service';
import { embedTexts, conceptEmbedText, sourceEmbedText } from '@/lib/second-brain/embeddings';
import { normalizeTitle } from '@/lib/second-brain/ai';
import { normalizeTags, slugifyTitle } from '@/lib/second-brain/text-utils';

const SAMPLE_CONCEPTS = [
  {
    title: 'Spaced Repetition',
    type: 'mental-model',
    domain: 'learning',
    importance: 0.88,
    tags: ['learning', 'memory', 'study'],
    definition: 'Reviewing material at gradually increasing intervals right before you would forget it to move knowledge into long-term memory.',
    body: `## Key principles
- Memory decays predictably over time (the forgetting curve), but each retrieval strengthens it.
- Increasing intervals between reviews beats massed cramming for long-term retention.
- Spaced repetition pairs naturally with [[Active Recall]] — testing yourself instead of re-reading.

## Examples
- Reviewing a flashcard after 1 day, then 3 days, then 7 days, then 14 days.
- Revisiting notes from a project after a week rather than the same evening.

## Applications
- Learning languages, medical facts, or technical concepts you want to keep for years.`,
  },
  {
    title: 'Active Recall',
    type: 'mental-model',
    domain: 'learning',
    importance: 0.86,
    tags: ['learning', 'memory', 'retrieval'],
    definition: 'Actively retrieving information from memory without looking at the source, which strengthens memory far more than passive review.',
    body: `## Key principles
- Retrieval effort is the signal that builds durable memory traces.
- Re-reading feels fluent, which creates an illusion of understanding; testing reveals real gaps.
- Combine with [[Spaced Repetition]] to decide *when* to retrieve.

## Examples
- Closing a book and writing down everything you remember about a chapter.
- Using practice questions instead of highlighting text.

## Applications
- Preparing for exams, interviews, and technical certifications.`,
  },
  {
    title: 'Compound Interest',
    type: 'mental-model',
    domain: 'finance',
    importance: 0.9,
    tags: ['finance', 'growth', 'long-term'],
    definition: 'Exponential growth that occurs when returns are reinvested to generate their own returns over time.',
    body: `## Key principles
- Growth accelerates non-linearly — early years look flat while later years dominate total outcomes.
- Time in the process matters more than short bursts of intensity.
- Applies beyond money: skills, knowledge, and code reuse compound like interest.

## Examples
- Investing a fixed amount monthly with reinvested dividends.
- Improving a skill by 1% each day.

## Applications
- Long-term investing decisions via [[Opportunity Cost]] trade-offs and personal habit design.`,
  },
  {
    title: 'First Principles Thinking',
    type: 'mental-model',
    domain: 'thinking',
    importance: 0.84,
    tags: ['thinking', 'problem-solving', 'reasoning'],
    definition: 'Breaking a problem down to its fundamental truths and building a solution up from those truths rather than reasoning by analogy.',
    body: `## Key principles
- Separate what is actually true from convention, assumption, and analogy.
- Decompose complex problems until the remaining pieces cannot be broken down further.
- Combine with [[Systems Thinking]] to see how the fundamental parts interact.

## Examples
- Instead of "rockets are expensive because rockets have always been expensive", calculating the raw material cost of rocket components.

## Applications
- Product strategy, engineering architecture, and career pivots.`,
  },
  {
    title: 'Systems Thinking',
    type: 'mental-model',
    domain: 'systems',
    importance: 0.85,
    tags: ['systems', 'complexity', 'thinking'],
    definition: 'Understanding problems by examining relationships, feedback loops, and emergent behavior across the whole system rather than isolated parts.',
    body: `## Key principles
- Behavior emerges from structure: elements, interconnections, and purpose.
- Small changes in a high-leverage feedback loop can outperform large changes elsewhere.
- Every optimization of one part can cause unintended [[Second-Order Effects]] on others.

## Examples
- Fixing a recurring software outage by addressing alert fatigue instead of adding more alerts.

## Applications
- Organizational design, software architecture, ecology, and economics.`,
  },
  {
    title: 'Second-Order Effects',
    type: 'mental-model',
    domain: 'thinking',
    importance: 0.78,
    tags: ['decisions', 'systems', 'consequences'],
    definition: 'The indirect, delayed consequences of a decision that follow its immediate first-order outcome.',
    body: `## Key principles
- First-order effects are immediate and obvious; second-order effects are downstream and often opposite in sign.
- Ask "And then what?" repeatedly before committing to a choice.
- Strongly linked to [[Systems Thinking]] and [[Opportunity Cost]].

## Examples
- Cutting customer support staff lowers costs today (1st order) but increases churn next year (2nd order).`,
  },
  {
    title: 'Opportunity Cost',
    type: 'concept',
    domain: 'economics',
    importance: 0.82,
    tags: ['economics', 'decisions', 'trade-offs'],
    definition: 'The value of the best alternative you give up when you make a choice.',
    body: `## Key principles
- Resources like time, capital, and attention are limited, so every "yes" implies a "no" somewhere else.
- Sunk costs are not part of opportunity cost — only future alternatives matter.
- Evaluating trade-offs prevents [[Pareto Principle]] effort from being spread too thin.

## Examples
- Spending two hours in a meeting costs the deep work you could have done instead.`,
  },
  {
    title: 'Pareto Principle',
    type: 'mental-model',
    domain: 'productivity',
    importance: 0.8,
    tags: ['productivity', 'prioritization', 'leverage'],
    definition: 'Roughly 80% of effects come from 20% of causes — most outcomes are driven by a vital few inputs.',
    body: `## Key principles
- Identify and protect the small fraction of tasks that drive most of the results.
- Power laws appear in bugs, revenue, features, and habits.
- Apply [[First Principles Thinking]] to find which inputs actually drive the outcome.

## Examples
- 20% of customers generate 80% of revenue; 20% of features get 80% of usage.`,
  },
  {
    title: 'Zettelkasten',
    type: 'framework',
    domain: 'knowledge-management',
    importance: 0.83,
    tags: ['notes', 'writing', 'pkm'],
    definition: 'A slip-box method of interconnected atomic notes where ideas link to other ideas so insight emerges from unexpected connections.',
    body: `## Key principles
- One idea per note (atomicity) written in your own words.
- Explicit links with context matter more than folder hierarchies — similar to [[P.A.R.A. Method]] but idea-centric.
- Write to think: connecting new notes to old ones grows knowledge like [[Compound Interest]].

## Examples
- Capturing fleeting thoughts, turning them into literature notes, then permanent concept notes linked with [[Spaced Repetition]]-style review.`,
  },
  {
    title: 'P.A.R.A. Method',
    type: 'framework',
    domain: 'productivity',
    importance: 0.81,
    tags: ['organization', 'pkm', 'projects'],
    definition: 'Organizing information into Projects, Areas, Resources, and Archives based on actionability rather than topic.',
    body: `## Key principles
- **Projects**: short-term outcomes with a deadline.
- **Areas**: ongoing standards of responsibility with no end date.
- **Resources**: topics and interests for future reference; **Archives**: inactive items from the other three.
- Flows in both directions — an archived note can return to an active project. Pairs well with [[Zettelkasten]] for long-term ideas.`,
  },
];

const SAMPLE_SOURCES = [
  {
    title: 'How We Learn: Retrieval Practice & Spacing',
    type: 'article',
    author: 'TEamily Learning Lab',
    tags: ['learning', 'memory', 'cognitive-science'],
    domains: ['learning', 'psychology'],
    content: `Effective studying is counterintuitive. Most learners rely on re-reading and highlighting because it produces a warm feeling of familiarity, yet decades of cognitive psychology research show familiarity is a poor proxy for durable learning.

Two techniques consistently outperform passive review in controlled studies: retrieval practice and distributed practice (spaced repetition). Retrieval practice means closing your notes and forcing yourself to recall the material. The act of retrieval itself — not just checking the answer — modifies memory traces and makes them easier to access later.

Distributed practice spreads study sessions over days or weeks. A robust finding is that you can forget almost half of new material within days without review, yet brief spaced reviews restore and extend retention far better than a single long cram session.

Interleaving also helps: mixing related problem types during practice trains you to recognize which strategy applies when. Finally, elaborative encoding — connecting new facts to ideas you already understand — creates more retrieval cues in long-term memory.`,
  },
  {
    title: 'Mental Models for Better Decisions',
    type: 'note',
    author: 'TEamily Knowledge Pack',
    tags: ['mental-models', 'decisions', 'thinking'],
    domains: ['thinking', 'systems'],
    content: `Mental models are frameworks for compressing complexity into reliable intuition. First principles thinking strips away analogy and convention until you reach facts you can stand on. It is slow for everyday habits but indispensable when convention is wrong.

Systems thinking reminds us that people optimize inside structures. Incentives, feedback loops, and delays shape outcomes more than individual willpower. Second-order effects are the downstream ripples of our choices — a decision that looks brilliant on a spreadsheet can fail once people adapt to it.

Economics contributes opportunity cost: the real cost of anything is what you must give up to get it. The Pareto principle adds leverage: not all inputs contribute equally, so finding the vital few inputs lets you do less and achieve more.

For compound growth, consistency beats intensity. Whether compounding capital, knowledge, or trust, the curve stays deceptively flat at first and then bends sharply upward for those who stay in the game.`,
  },
];

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => ({}))) as { action?: string };
    const action = body?.action;

    if (action === 'rebuild-links') {
      const [links, concepts, sources] = await Promise.all([
        prisma.secondBrainLink.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
        prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
        prisma.secondBrainSource.findMany({ where: { userId: user.id }, select: { id: true } }),
      ]);

      const validKeys = new Set<string>([
        ...concepts.map((c) => `CONCEPT:${c.id}`),
        ...sources.map((s) => `SOURCE:${s.id}`),
      ]);

      const seen = new Set<string>();
      const toDelete: string[] = [];
      let removedDangling = 0;

      for (const link of links) {
        const a = `${link.sourceType}:${link.sourceId}`;
        const b = `${link.targetType}:${link.targetId}`;
        const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
        if (a === b || !validKeys.has(a) || !validKeys.has(b)) {
          toDelete.push(link.id);
          removedDangling++;
        } else if (seen.has(pairKey)) {
          toDelete.push(link.id);
        } else {
          seen.add(pairKey);
        }
      }

      if (toDelete.length) {
        await prisma.secondBrainLink.deleteMany({ where: { userId: user.id, id: { in: toDelete } } });
      }

      await syncWikilinksBatch(user.id);
      const afterLinks = await prisma.secondBrainLink.count({ where: { userId: user.id } });
      const addedWikiLinks = Math.max(0, afterLinks - (seen.size));
      const removedDuplicates = toDelete.length - removedDangling;

      await logEvent(user.id, 'maintenance', 'Cleaned up graph links', `${removedDuplicates} duplicates removed · ${addedWikiLinks} wikilinks added`);
      return NextResponse.json({ removedDuplicates, removedDangling, addedWikiLinks });
    }

    if (action === 'reembed') {
      const [concepts, sources] = await Promise.all([
        prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
        prisma.secondBrainSource.findMany({ where: { userId: user.id } }),
      ]);
      const texts = [
        ...concepts.map((c) => conceptEmbedText(c)),
        ...sources.map((s) => sourceEmbedText(s)),
      ];
      const vectors = await embedTexts(texts);
      const updates: Prisma.PrismaPromise<unknown>[] = [];
      let embeddedConcepts = 0;
      let embeddedSources = 0;

      concepts.forEach((c, i) => {
        if (vectors[i]) {
          embeddedConcepts++;
          updates.push(prisma.secondBrainConcept.update({ where: { id: c.id }, data: { embedding: vectors[i]! } }));
        }
      });
      sources.forEach((s, idx) => {
        const vec = vectors[concepts.length + idx];
        if (vec) {
          embeddedSources++;
          updates.push(prisma.secondBrainSource.update({ where: { id: s.id }, data: { embedding: vec } }));
        }
      });

      if (updates.length) await prisma.$transaction(updates);
      return NextResponse.json({ embeddedConcepts, embeddedSources });
    }

    if (action === 'seed-sample') {
      const [existingConcepts, existingSources] = await Promise.all([
        prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
        prisma.secondBrainSource.findMany({ where: { userId: user.id }, select: { id: true, title: true } }),
      ]);

      const conceptByNorm = new Map(existingConcepts.map((c) => [normalizeTitle(c.title), c]));
      const usedSlugs = new Set(existingConcepts.map((c) => c.slug));
      const newConcepts: typeof existingConcepts = [];
      const sourceByTitle = new Map(existingSources.map((s) => [s.title.toLowerCase(), s]));
      const newSources: { id: string; title: string; content: string; summary: string | null; tags: string[]; author: string | null }[] = [];

      for (const item of SAMPLE_CONCEPTS) {
        const key = normalizeTitle(item.title);
        if (conceptByNorm.has(key)) continue;
        let slug = slugifyTitle(item.title, 'concept');
        let counter = 2;
        while (usedSlugs.has(slug)) slug = `${slugifyTitle(item.title)}-${counter++}`;
        usedSlugs.add(slug);

        const created = await prisma.secondBrainConcept.create({
          data: {
            userId: user.id,
            title: item.title,
            slug,
            definition: item.definition,
            body: item.body,
            summary: item.definition,
            type: item.type,
            domain: item.domain,
            tags: normalizeTags(item.tags),
            importance: item.importance,
          },
        });
        newConcepts.push(created);
        conceptByNorm.set(key, created);
      }

      for (const src of SAMPLE_SOURCES) {
        if (sourceByTitle.has(src.title.toLowerCase())) continue;
        const created = await prisma.secondBrainSource.create({
          data: {
            userId: user.id,
            title: src.title,
            type: src.type,
            author: src.author,
            content: src.content,
            tags: normalizeTags(src.tags),
            domains: src.domains,
            status: 'ready',
            summary: src.content.slice(0, 280),
            keyTakeaways: src.content.split(/\n\n+/).slice(1, 5).map((p) => p.split('. ')[0] + '.').join('\n'),
            processedAt: new Date(),
          },
        });
        newSources.push(created);
        sourceByTitle.set(src.title.toLowerCase(), created);
      }

      // Link concepts from explicit wikilinks + curated pairs
      const allConcepts = [...existingConcepts, ...newConcepts];
      const allCreatedOrMatched: typeof existingConcepts = [];
      for (const item of SAMPLE_CONCEPTS) {
        const c = conceptByNorm.get(normalizeTitle(item.title));
        if (!c) continue;
        allCreatedOrMatched.push(c);
        await syncWikilinksForConcept(user.id, { ...c, body: item.body });
        for (const other of allConcepts) {
          if (other.id === c.id) continue;
          if (item.body.toLowerCase().includes(`[[${other.title.toLowerCase()}]]`)) {
            await addLink(user.id, 'CONCEPT', c.id, 'CONCEPT', other.id, 'related');
          }
        }
      }

      const learningTitles = ['Spaced Repetition', 'Active Recall'];
      for (const title of learningTitles) {
        const c = conceptByNorm.get(normalizeTitle(title));
        const src = [...sourceByTitle.values()].find((s) => s.title.startsWith('How We Learn'));
        if (c && src) await addLink(user.id, 'SOURCE', src.id, 'CONCEPT', c.id, 'source');
      }
      const decisionTitles = ['First Principles Thinking', 'Systems Thinking', 'Second-Order Effects', 'Opportunity Cost', 'Pareto Principle', 'Compound Interest'];
      for (const title of decisionTitles) {
        const c = conceptByNorm.get(normalizeTitle(title));
        const src = [...sourceByTitle.values()].find((s) => s.title.startsWith('Mental Models'));
        if (c && src) await addLink(user.id, 'SOURCE', src.id, 'CONCEPT', c.id, 'source');
      }

      // Embeddings for sample concepts and sources
      const freshConcepts = await prisma.secondBrainConcept.findMany({ where: { userId: user.id, id: { in: allCreatedOrMatched.map((c) => c.id) } } });
      const freshSources = await prisma.secondBrainSource.findMany({ where: { userId: user.id } });
      const texts = [...freshConcepts.map((c) => conceptEmbedText(c)), ...freshSources.map((s) => sourceEmbedText(s))];
      const vectors = await embedTexts(texts);
      const updates: Prisma.PrismaPromise<unknown>[] = [];
      freshConcepts.forEach((c, i) => {
        if (vectors[i]) updates.push(prisma.secondBrainConcept.update({ where: { id: c.id }, data: { embedding: vectors[i]! } }));
      });
      freshSources.forEach((s, i) => {
        const vec = vectors[freshConcepts.length + i];
        if (vec) updates.push(prisma.secondBrainSource.update({ where: { id: s.id }, data: { embedding: vec } }));
      });
      if (updates.length) await prisma.$transaction(updates);

      await logEvent(user.id, 'seed', 'Loaded sample knowledge pack', `${newConcepts.length} new concepts · ${newSources.length} new sources`);
      return NextResponse.json({ createdConcepts: newConcepts.length, createdSources: newSources.length });
    }

    return NextResponse.json({ error: 'Unknown maintenance action' }, { status: 400 });
  } catch (error) {
    console.error('Maintenance route error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
