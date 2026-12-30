import { normalizeTags, stripMarkdown, titleCasePhrase } from './text-utils';
import { normalizeTitle, tokenSimilarity, type ExtractionResult, type ExtractConcept } from './ai';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'has', 'had', 'are', 'was', 'were', 'will', 'would',
  'could', 'should', 'can', 'may', 'might', 'must', 'shall', 'not', 'but', 'into', 'about', 'over', 'under', 'between',
  'through', 'during', 'before', 'after', 'above', 'below', 'their', 'there', 'they', 'them', 'then', 'than', 'also',
  'when', 'where', 'which', 'while', 'what', 'who', 'whom', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'only', 'own', 'same', 'too', 'very', 'just', 'because', 'being', 'been', 'these',
  'those', 'your', 'you', 'our', 'ours', 'out', 'off', 'per', 'via', 'its', 'his', 'her', 'hers', 'him', 'she', 'one',
  'two', 'use', 'used', 'using', 'make', 'makes', 'made', 'many', 'much', 'often', 'within', 'without', 'across',
]);

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  ai: ['ai', 'llm', 'model', 'models', 'neural', 'learning', 'training', 'inference', 'prompt', 'embedding', 'agent', 'gpt', 'transformer'],
  psychology: ['psychology', 'cognitive', 'bias', 'behavior', 'mind', 'memory', 'emotion', 'habit', 'attention', 'motivation'],
  learning: ['study', 'studying', 'learn', 'learning', 'recall', 'retention', 'spaced', 'repetition', 'practice', 'skill', 'student'],
  economics: ['market', 'price', 'inflation', 'supply', 'demand', 'gdp', 'trade', 'economics', 'monetary', 'fiscal', 'scarcity'],
  finance: ['investing', 'investment', 'compound', 'interest', 'portfolio', 'stock', 'stocks', 'risk', 'return', 'capital', 'asset'],
  business: ['business', 'revenue', 'customer', 'market', 'product', 'growth', 'sales', 'startup', 'strategy', 'profit'],
  leadership: ['team', 'leadership', 'manage', 'management', 'culture', 'hiring', 'feedback', 'vision', 'delegation', 'coach'],
  productivity: ['focus', 'time', 'task', 'tasks', 'productivity', 'workflow', 'prioritize', 'deep', 'work', 'goal', 'goals'],
  systems: ['system', 'systems', 'feedback', 'loop', 'emergent', 'complexity', 'leverage', 'bottleneck', 'dynamics'],
  engineering: ['engineering', 'architecture', 'distributed', 'scalability', 'database', 'cache', 'latency', 'api', 'service', 'microservices'],
  programming: ['code', 'function', 'python', 'javascript', 'typescript', 'algorithm', 'refactor', 'testing', 'software', 'bug'],
  design: ['design', 'ux', 'ui', 'interface', 'typography', 'color', 'layout', 'user', 'usability', 'prototype'],
  health: ['health', 'sleep', 'exercise', 'nutrition', 'brain', 'stress', 'fitness', 'diet', 'longevity', 'meditation'],
  philosophy: ['philosophy', 'ethics', 'moral', 'stoicism', 'truth', 'meaning', 'existence', 'virtue', 'reason'],
  writing: ['writing', 'write', 'story', 'narrative', 'audience', 'essay', 'author', 'book', 'chapter'],
};

export function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9'-]{1,}/g) || []).filter(
    (token) => token.length > 2 && !STOPWORDS.has(token),
  );
}

export function extractKeywords(text: string, max = 12): string[] {
  const words = tokenizeWords(text);
  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);

  // Bigrams catch compound ideas like "spaced repetition" or "compound interest".
  const bigramFreq = new Map<string, number>();
  const lowerWords = (text.toLowerCase().match(/[a-z][a-z0-9'-]{1,}/g) || []);
  for (let i = 0; i < lowerWords.length - 1; i++) {
    const a = lowerWords[i];
    const b = lowerWords[i + 1];
    if (STOPWORDS.has(a) || STOPWORDS.has(b)) continue;
    const phrase = `${a} ${b}`;
    bigramFreq.set(phrase, (bigramFreq.get(phrase) || 0) + 1);
  }

  const scored: { term: string; score: number }[] = [];
  for (const [term, count] of freq) {
    if (count >= 1) scored.push({ term, score: count * 1.5 + Math.min(term.length, 12) * 0.08 });
  }
  for (const [phrase, count] of bigramFreq) {
    if (count >= 2) scored.push({ term: phrase, score: count * 3.5 });
  }
  scored.sort((a, b) => b.score - a.score);

  const chosen: { term: string; score: number }[] = [];
  for (const candidate of scored) {
    // Avoid redundant unigrams already covered by a chosen bigram.
    const covered = chosen.some(
      (c) => c.term.includes(candidate.term) || (candidate.term.includes(c.term) && candidate.term.split(' ').length === 1),
    );
    if (covered) continue;
    chosen.push(candidate);
    if (chosen.length >= max) break;
  }
  return chosen.map((c) => c.term);
}

export function inferDomains(text: string, tags: string[] = [], fallback = 'general'): string[] {
  const lower = text.toLowerCase();
  const scores: { domain: string; score: number }[] = [];
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'g');
      const matches = lower.match(regex);
      if (matches) score += matches.length * (kw.length > 4 ? 1.5 : 1);
    }
    if (tags.some((t) => t === domain || t.startsWith(`${domain}-`))) score += 4;
    if (score > 0) scores.push({ domain, score });
  }
  scores.sort((a, b) => b.score - a.score);
  const top = scores.slice(0, 2).map((s) => s.domain);
  return top.length ? top : [fallback];
}

export function splitSentences(text: string): string[] {
  const clean = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/#{1,6}\s+/g, ' ')
    .replace(/\r/g, '');

  return clean
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“'(])|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 25 && s.length <= 450 && /[a-zA-Z]{3}/.test(s));
}

function scoreSentences(text: string, sentences: string[]): number[] {
  const words = tokenizeWords(text);
  const freq = new Map<string, number>();
  words.forEach((w) => freq.set(w, (freq.get(w) || 0) + 1));
  const maxFreq = Math.max(1, ...freq.values());
  const cueRegex = /\b(is a|is an|is the|are a|refers to|means|defined as|because|therefore|key|important|crucial|allows|enables|leads to|results in|principle|step|should|helps)\b/i;

  return sentences.map((sentence, index) => {
    const tokens = tokenizeWords(sentence);
    let sum = 0;
    for (const t of tokens) sum += (freq.get(t) || 0) / maxFreq;
    const norm = sum / Math.sqrt(Math.max(tokens.length, 4));
    const positionBonus = index === 0 ? 1.2 : index < 3 ? 0.5 : 0;
    const cueBonus = cueRegex.test(sentence) ? 0.8 : 0;
    return norm + positionBonus + cueBonus;
  });
}

export function summarizeExtractive(content: string, count = 4): { summary: string; keyTakeaways: string[] } {
  const sentences = splitSentences(stripMarkdown(content).length < 200 ? content : content);
  if (sentences.length === 0) {
    const fallback = stripMarkdown(content).slice(0, 400);
    return { summary: fallback || 'No text captured.', keyTakeaways: fallback ? [fallback] : [] };
  }
  const scores = scoreSentences(content, sentences);
  const ranked = sentences.map((sentence, i) => ({ sentence, score: scores[i], index: i })).sort((a, b) => b.score - a.score);

  const summarySentences = ranked.slice(0, count).sort((a, b) => a.index - b.index);
  const summary = summarySentences.map((s) => s.sentence).join(' ');

  const takeaways: string[] = [];
  const seen = new Set<string>();
  for (const entry of ranked) {
    const key = entry.sentence.toLowerCase().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    takeaways.push(entry.sentence);
    if (takeaways.length >= 6) break;
  }
  return { summary, keyTakeaways: takeaways };
}

export interface ExtractiveInput {
  title: string;
  type?: string;
  content: string;
  tags?: string[];
  depth?: 'standard' | 'detailed';
  existingConcepts?: { id?: string; title: string; domain?: string | null }[];
}

export function extractiveExtraction(input: ExtractiveInput): ExtractionResult {
  const depth = input.depth || 'standard';
  const plain = stripMarkdown(input.content);
  const { summary, keyTakeaways } = summarizeExtractive(input.content, depth === 'detailed' ? 5 : 3);
  const keywords = extractKeywords(input.content, depth === 'detailed' ? 18 : 12);
  const tags = normalizeTags([...(input.tags || []), ...keywords.slice(0, 8).map((k) => k.replace(/\s+/g, '-'))], [], 20);
  const domains = inferDomains(plain.slice(0, 20000), tags, 'general');

  const maxConcepts = depth === 'detailed' ? 8 : 5;
  const sentences = splitSentences(input.content);
  const concepts: ExtractConcept[] = [];
  const matchedExisting = new Set<string>();

  const candidates = keywords.slice(0, maxConcepts + 4);
  for (const term of candidates) {
    if (concepts.length >= maxConcepts) break;
    const termWords = term.split(' ');

    // Reuse an existing concept when it covers the same idea.
    const existing = (input.existingConcepts || []).find((c) => {
      const norm = normalizeTitle(c.title);
      return norm === term || tokenSimilarity(c.title, term) >= 0.72 || termWords.every((w) => norm.includes(w));
    });
    if (existing) {
      if (!matchedExisting.has(existing.title)) {
        matchedExisting.add(existing.title);
      }
      continue;
    }

    const matchingSentences = sentences
      .map((s, idx) => ({
        s,
        idx,
        hits: termWords.filter((w) => s.toLowerCase().includes(w)).length,
      }))
      .filter((x) => x.hits >= Math.min(termWords.length, 1))
      .sort((a, b) => b.hits - a.hits || a.s.length - b.s.length);

    const bestDef = matchingSentences[0]?.s || summary || plain.slice(0, 240);
    const definition = bestDef.length > 280 ? `${bestDef.slice(0, 277).trim()}...` : bestDef;
    const pointPool = (matchingSentences.length >= 2 ? matchingSentences.slice(0, 5).map((m) => m.s) : keyTakeaways)
      .filter((s) => s !== definition)
      .slice(0, 4);

    const relatedTerms = keywords.filter((k) => k !== term).slice(0, 5).map((k) => titleCasePhrase(k));
    const cleanBody = stripMarkdown(input.content).toLowerCase();
    const count = Math.max(1, cleanBody.split(term).length - 1);
    const importance = Math.min(0.85, 0.45 + count * 0.05);

    const bodyLines = [
      '## Overview',
      '',
      definition,
      '',
      '## Key points from source',
      '',
      ...(pointPool.length ? pointPool.map((p) => `- ${p}`) : [`- Discussed in source notes (mentioned ${count} times).`]),
      '',
      ...(relatedTerms.length ? ['## Related ideas', '', `- ${relatedTerms.join('\n- ')}`] : []),
    ].join('\n');

    concepts.push({
      title: titleCasePhrase(term),
      type: 'concept',
      domain: inferDomains(definition, [term.replace(/\s+/g, '-')], domains[0])[0] || domains[0],
      definition,
      body: bodyLines,
      importance: Math.round(importance * 100) / 100,
      tags: normalizeTags([term.replace(/\s+/g, '-'), ...tags.slice(0, 3)], [], 8),
      connections: [],
    });
  }

  // If everything matched existing concepts or text was very short, ensure at least one concept.
  if (concepts.length === 0 && !matchedExisting.size) {
    const title = titleCasePhrase(input.title.replace(/^#+\s*/, '') || keywords[0] || 'Captured Idea');
    concepts.push({
      title,
      type: 'concept',
      domain: domains[0],
      definition: summary.slice(0, 280),
      body: `## Overview\n\n${summary}\n\n## Key points\n\n${keyTakeaways.map((k) => `- ${k}`).join('\n')}`,
      importance: 0.6,
      tags: tags.slice(0, 8),
      connections: [],
    });
  }

  // Connect concepts that share keywords so the graph isn't a pile of disconnected dots.
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const a = new Set(tokenizeWords(`${concepts[i].title} ${concepts[i].definition}`));
      const b = new Set(tokenizeWords(`${concepts[j].title} ${concepts[j].definition}`));
      let shared = 0;
      for (const t of a) if (b.has(t)) shared++;
      if (shared >= 2) {
        concepts[i].connections.push({
          from: concepts[i].title,
          to: concepts[j].title,
          relation: 'related',
        });
      }
    }
  }

  return {
    summary: summary || `Captured notes on ${input.title}.`,
    keyTakeaways,
    tags,
    domains,
    concepts,
  };
}

export interface RankedContextConcept {
  id: string;
  title: string;
  domain?: string | null;
  tags: string[];
  definition?: string | null;
  body?: string | null;
  summary?: string | null;
}

export interface RankedContextSource {
  id: string;
  title: string;
  type: string;
  author?: string | null;
  url?: string | null;
  summary?: string | null;
  keyTakeaways?: string | null;
}

export function extractiveAnswer(
  question: string,
  concepts: RankedContextConcept[],
  sources: RankedContextSource[],
): string {
  const qTokens = tokenizeWords(question);
  const lines: string[] = [];

  if (!concepts.length && !sources.length) {
    return `I couldn't find anything in your second brain matching **"${question}"**.\n\nTry different keywords, or ingest a source / create a concept about this topic first.`;
  }

  lines.push(`Here is what your second brain has on **${question.replace(/\?$/, '')}**:`, '');

  const usedConcepts = concepts.slice(0, 6);
  for (const concept of usedConcepts) {
    const textPool = [concept.definition || '', ...(concept.body || '').split(/\n+/).map((s) => s.trim())].filter(Boolean);
    const scored = textPool
      .map((s) => {
        const lower = s.toLowerCase();
        let score = 0;
        for (const t of qTokens) if (lower.includes(t)) score += 2;
        return { s, score };
      })
      .sort((a, b) => b.score - a.score);

    const lead = (concept.definition || scored[0]?.s || concept.summary || '').trim();
    if (lead) lines.push(`### [[${concept.title}]]`, '', lead, '');
    const extras = scored
      .map((x) => x.s)
      .filter((s) => s && s !== lead && s.length < 360 && !s.startsWith('#'))
      .slice(0, 2);
    if (extras.length) {
      lines.push(...extras.map((s) => `- ${s}`), '');
    }
  }

  const usedSources = sources.slice(0, 4);
  if (usedSources.length) {
    lines.push('### Sources in your vault', '');
    for (const src of usedSources) {
      const ref = src.url ? `[${src.title}](${src.url})` : `[[${src.title}]]`;
      const takeaway = (src.keyTakeaways || '')
        .split('\n')
        .map((s) => s.replace(/^[-*]\s*/, '').trim())
        .find(Boolean) || src.summary;
      lines.push(`- ${ref}${takeaway ? ` — ${takeaway.slice(0, 220)}` : ''}`);
    }
    lines.push('');
  }

  lines.push('---', '*Synthesized from your vault via semantic search. Switch to **AI Chat** for an LLM-written answer.*');
  return lines.join('\n');
}
