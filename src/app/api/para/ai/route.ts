import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { chatCompletion, withLLMQueue } from '@/lib/second-brain/llm';
import { extractKeywords, inferDomains, summarizeExtractive } from '@/lib/second-brain/nlp';
import { embedOne, embedTexts, cosineSimilarity, ensureConceptEmbeddings } from '@/lib/second-brain/embeddings';
import { extractWikilinks, normalizeTags, titleCasePhrase } from '@/lib/second-brain/text-utils';

function deriveTitleFromMarkdown(text: string): string {
  const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim();
  return heading ? heading.replace(/\s+#+$/, '').slice(0, 160) : '';
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const action = String(body?.action || '');

    if (action === 'process-raw') {
      const rawText = String(body?.text || '').trim();
      if (!rawText) return NextResponse.json({ error: 'text is required' }, { status: 400 });
      const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : undefined;

      const fallbackNote = () => {
        const { summary, keyTakeaways } = summarizeExtractive(rawText, 3);
        const headingMatch = rawText.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean);
        const title = headingMatch && headingMatch.length <= 80 ? headingMatch.slice(0, 120) : titleCasePhrase(extractKeywords(rawText, 3).join(' ') || 'Untitled Note');
        const tags = normalizeTags(extractKeywords(rawText, 5).map((k) => k.replace(/\s+/g, '-')), [], 6);
        const content = [
          `# ${title}`,
          '',
          summary || rawText.slice(0, 300),
          '',
          '## Key points',
          '',
          ...(keyTakeaways.length ? keyTakeaways.map((k) => `- ${k}`) : [`- ${rawText.slice(0, 200)}`]),
          '',
          '## Next actions',
          '',
          '- [ ] Review and organize this note into the right PARA folder',
        ].join('\n');
        return { title, summary: summary.slice(0, 240), tags, content };
      };

      try {
        const result = await withLLMQueue(() =>
          chatCompletion({
            userId: user.id,
            model,
            messages: [
              {
                role: 'system',
                content: [
                  'You turn messy raw thoughts into a crisp, well-structured personal knowledge note in Markdown.',
                  'Output ONLY markdown (no code fences, no commentary).',
                  'Line 1 must be `# <concise specific title>` (4-9 words).',
                  'Then a single-sentence summary paragraph on line 3.',
                  'Then `## Key points` with 3-6 concrete bullets grounded in the input.',
                  'Then `## Next actions` with 2-4 actionable checkboxes `- [ ] ...`.',
                  'If the user input clearly mentions a real concept, wrap it in [[Double Brackets]].',
                ].join('\n'),
              },
              { role: 'user', content: rawText.slice(0, 3500) },
            ],
            temperature: 0.3,
            maxTokens: 420,
            timeoutMs: 160000,
          }),
        );

        const clean = result.text.replace(/^```(?:markdown)?\s*/i, '').replace(/\s*```$/, '').trim();
        const fallback = fallbackNote();
        const parsedTitle = deriveTitleFromMarkdown(clean) || fallback.title;
        // Strip the first H1 from body so editor title field and content don't duplicate awkwardly — keep clean markdown body
        const bodyWithoutH1 = clean.replace(/^#\s+.+\r?\n+/, '').trim();
        const summaryLine = bodyWithoutH1.split(/\n{2,}/).find((p) => p.trim() && !p.trim().startsWith('#')) || fallback.summary;
        const tags = normalizeTags(extractKeywords(`${parsedTitle} ${rawText}`, 6).map((k) => k.replace(/\s+/g, '-')), [], 8);

        return NextResponse.json({
          title: parsedTitle,
          summary: summaryLine.slice(0, 300),
          tags,
          content: bodyWithoutH1,
          category: 'inbox',
          modeUsed: 'ai',
          model: result.model,
          provider: result.provider,
          notice: null,
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'LLM unavailable';
        const fb = fallbackNote();
        return NextResponse.json({
          ...fb,
          category: 'inbox',
          modeUsed: 'instant',
          model: 'extractive',
          provider: 'instant',
          notice: `Local LLM was unavailable or slow (${reason.slice(0, 110)}) — generated structured note with instant extraction.`,
        });
      }
    }

    if (action === 'draft-concept') {
      const title = String(body?.title || '').trim().slice(0, 160);
      if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });
      const context = typeof body?.context === 'string' ? body.context.slice(0, 2500) : '';
      const model = typeof body?.model === 'string' && body.model.trim() ? body.model.trim() : undefined;

      const existingConcepts = await prisma.secondBrainConcept.findMany({
        where: { userId: user.id },
        select: { title: true, domain: true },
        orderBy: { updatedAt: 'desc' },
        take: 40,
      });
      const existingTitles = existingConcepts.map((c) => c.title);

      try {
        const result = await withLLMQueue(() =>
          chatCompletion({
            userId: user.id,
            model,
            messages: [
              {
                role: 'system',
                content: [
                  'You write concise, high-quality atomic wiki concept notes in Markdown.',
                  'Output ONLY markdown with NO H1 title and NO code fences.',
                  'Start with a 1-2 sentence definition paragraph (plain text, no heading).',
                  'Then `## Key principles` with 3-4 insightful bullets.',
                  'Then `## Examples` with 2 concrete bullets.',
                  'Then `## Applications` with 2-3 practical bullets.',
                  `Where genuinely relevant, link to existing vault concepts using [[Exact Title]] from this list ONLY: ${existingTitles.join(', ') || '(none)'}.`,
                  'Do not invent wikilinks outside that list.',
                ].join('\n'),
              },
              { role: 'user', content: `Concept title: ${title}${context ? `\nExtra context to incorporate:\n${context}` : ''}` },
            ],
            temperature: 0.3,
            maxTokens: 500,
            timeoutMs: 160000,
          }),
        );

        const bodyMarkdown = result.text.replace(/^```(?:markdown)?\s*/i, '').replace(/\s*```$/, '').replace(/^#\s+.+\r?\n+/, '').trim();
        const definition = bodyMarkdown.split(/\n{2,}/).find((p) => p.trim() && !p.trim().startsWith('#'))?.replace(/\n/g, ' ').trim() || '';
        const tags = normalizeTags(extractKeywords(`${title} ${definition}`, 5).map((k) => k.replace(/\s+/g, '-')), [], 8);
        const domain = inferDomains(`${title} ${definition}`, tags, 'general')[0];

        return NextResponse.json({ title, definition: definition.slice(0, 800), body: bodyMarkdown, tags, domain, modeUsed: 'ai', model: result.model, notice: null });
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'LLM unavailable';
        // Fallback: build a scaffold using matching vault notes
        const relatedTitles = existingTitles.slice(0, 4);
        const definition = `${title} is a concept worth capturing and connecting to related ideas in your vault.`;
        const bodyMarkdown = [
          definition,
          '',
          '## Key principles',
          '- Define the core mechanism in one clear sentence.',
          '- Capture an example that illustrates it concretely.',
          '',
          '## Connections',
          ...(relatedTitles.length ? relatedTitles.map((t) => `- Related to [[${t}]]`) : ['- Add wikilinks with [[Concept Title]] as your vault grows.']),
        ].join('\n');
        return NextResponse.json({
          title,
          definition,
          body: bodyMarkdown,
          tags: normalizeTags(extractKeywords(title, 4).map((k) => k.replace(/\s+/g, '-')), [], 6),
          domain: inferDomains(title, [], 'general')[0],
          modeUsed: 'instant',
          model: 'template',
          notice: `LLM unavailable (${reason.slice(0, 100)}) — created an editable concept scaffold with vault links.`,
        });
      }
    }

    if (action === 'suggest-links') {
      const noteId = typeof body?.noteId === 'string' ? body.noteId : undefined;
      let title = typeof body?.title === 'string' ? body.title : '';
      let content = typeof body?.text === 'string' ? body.text : '';
      let tags: string[] = [];
      let linkedParaIds = new Set<string>();
      let linkedConceptIds = new Set<string>();

      if (noteId) {
        const note = await prisma.paraNote.findFirst({ where: { id: noteId, userId: user.id } });
        if (note) {
          title = title || note.title;
          content = content || note.content;
          tags = note.tags;
          linkedParaIds = new Set(note.related);
          linkedConceptIds = new Set(note.conceptLinks);
        }
      }

      const queryText = `${title}. ${tags.join(', ')}. ${content}`.slice(0, 950);
      if (!queryText.trim()) return NextResponse.json({ error: 'Provide text or noteId' }, { status: 400 });

      const [paraNotes, concepts, queryVec] = await Promise.all([
        prisma.paraNote.findMany({ where: { userId: user.id, ...(noteId ? { id: { not: noteId } } : {}) } }),
        prisma.secondBrainConcept.findMany({ where: { userId: user.id } }),
        embedOne(queryText),
      ]);

      const conceptVecs = await ensureConceptEmbeddings(concepts);
      const paraVecs = await embedTexts(paraNotes.map((p) => `${p.title}. ${p.tags.join(', ')}. ${p.content.slice(0, 650)}`));

      const para = paraNotes
        .map((p, i) => {
          const vec = paraVecs[i];
          const sim = queryVec && vec ? cosineSimilarity(queryVec, vec) : 0;
          const shared = p.tags.filter((t) => tags.includes(t));
          const raw = Math.min(1, Math.max(0, (sim - 0.1) / 0.65) + Math.min(0.2, shared.length * 0.05));
          return {
            id: p.id,
            title: p.title,
            category: p.category,
            score: raw,
            percent: Math.min(99, Math.max(5, Math.round(raw * 100))),
            reason: shared.length ? `Shared tags: ${shared.join(', ')}` : `${Math.round(raw * 100)}% semantic match`,
            alreadyLinked: linkedParaIds.has(p.id),
          };
        })
        .filter((s) => s.score > 0.05)
        .sort((a, b) => Number(a.alreadyLinked) - Number(b.alreadyLinked) || b.score - a.score)
        .slice(0, 6);

      const conceptSuggestions = concepts
        .map((c) => {
          const vec = conceptVecs.get(c.id);
          const sim = queryVec && vec ? cosineSimilarity(queryVec, vec) : 0;
          const shared = c.tags.filter((t) => tags.includes(t));
          const raw = Math.min(1, Math.max(0, (sim - 0.1) / 0.65) + Math.min(0.2, shared.length * 0.05));
          return {
            id: c.id,
            title: c.title,
            domain: c.domain,
            score: raw,
            percent: Math.min(99, Math.max(5, Math.round(raw * 100))),
            reason: shared.length ? `Shared tags: ${shared.join(', ')}` : `${Math.round(raw * 100)}% semantic match`,
            alreadyLinked: linkedConceptIds.has(c.id),
          };
        })
        .filter((s) => s.score > 0.05)
        .sort((a, b) => Number(a.alreadyLinked) - Number(b.alreadyLinked) || b.score - a.score)
        .slice(0, 8);

      const wikilinks = extractWikilinks(content);
      return NextResponse.json({ para, concepts: conceptSuggestions, wikilinks, embeddingsAvailable: queryVec !== null });
    }

    return NextResponse.json({ error: 'Unknown PARA AI action' }, { status: 400 });
  } catch (error) {
    console.error('PARA AI error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
