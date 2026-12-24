import { getAIClient, type AIClient } from '@/lib/ai-client';

export interface ExtractConcept {
  title: string;
  type: string;
  domain: string;
  definition: string;
  body: string;
  importance: number;
  tags: string[];
  connections: { from: string; to: string; relation: string }[];
}

export interface ExtractionResult {
  summary: string;
  keyTakeaways: string[];
  tags: string[];
  domains: string[];
  concepts: ExtractConcept[];
}

const SYSTEM_PROMPT = `You are an expert knowledge architect building an LLM-native second brain. You read a source and existing vault notes, then return a single JSON object.

Rules:
- One idea per concept. Extract only concepts that are genuinely useful, non-obvious, and applicable to a real problem.
- Prefer 4-6 concepts for standard depth and 8-12 for detailed depth. Do not invent filler.
- Use concise titles (2-8 words) that a person would search for.
- Every concept gets a one-sentence definition and a markdown body with "## Key principles", "## Examples", and "## Applications" sections.
- Inside concept bodies, link related concepts using [[Exact Concept Title]] wikilinks.
- Connections must be selective: only include a link when understanding one concept genuinely changes how you see the other. Use relation values like "related", "builds-on", "contrasts", "example-of", "component-of".
- Reuse existing concept titles when the idea already exists instead of creating a duplicate.
- Tags are lowercase kebab-case, max 8. Domains are broad lowercase areas like ai, psychology, economics, leadership, systems, engineering, design.
- summary is 2-4 sentences. keyTakeaways are short actionable bullets.
- Return ONLY valid JSON. No markdown fences, no commentary.`;

const RESPONSE_SCHEMA = `{
  "summary": "string",
  "keyTakeaways": ["string"],
  "tags": ["string"],
  "domains": ["string"],
  "concepts": [
    {
      "title": "string",
      "type": "concept | mental-model | framework | person | project | tool",
      "domain": "string",
      "definition": "string",
      "body": "markdown string with ## Key principles, ## Examples, ## Applications",
      "importance": 0.0,
      "tags": ["string"],
      "connections": [{"from": "string", "to": "string", "relation": "string"}]
    }
  ]
}`;

function clampImportance(value: unknown, fallback = 0.5): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0.1, n));
}

function cleanString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function cleanStringArray(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().toLowerCase())
    .slice(0, max);
}

function cleanConnections(value: unknown): ExtractConcept['connections'] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => ({
      from: cleanString(item.from),
      to: cleanString(item.to),
      relation: cleanString(item.relation, 'related') || 'related',
    }))
    .filter((item) => item.from && item.to);
}

function normalizeExtraction(raw: unknown): ExtractionResult {
  if (!raw || typeof raw !== 'object') throw new Error('AI response was not an object');
  const item = raw as Record<string, unknown>;
  const concepts = Array.isArray(item.concepts) ? item.concepts : [];
  const seen = new Set<string>();

  const cleaned = concepts
    .filter((concept): concept is Record<string, unknown> => !!concept && typeof concept === 'object')
    .map((concept) => {
      const title = cleanString(concept.title).slice(0, 160);
      return {
        title,
        type: cleanString(concept.type, 'concept').slice(0, 40),
        domain: cleanString(concept.domain, 'general').slice(0, 80),
        definition: cleanString(concept.definition).slice(0, 1200),
        body: cleanString(concept.body).slice(0, 12000),
        importance: clampImportance(concept.importance, 0.5),
        tags: cleanStringArray(concept.tags, 12),
        connections: cleanConnections(concept.connections),
      };
    })
    .filter((concept) => concept.title.length > 0)
    .filter((concept) => {
      const key = concept.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((concept) => ({
      ...concept,
      body: concept.body || `## Key principles\n${concept.definition || 'No additional details were captured.'}`,
    }))
    .slice(0, 12);

  return {
    summary: cleanString(item.summary).slice(0, 4000) || 'No summary was generated.',
    keyTakeaways: cleanStringArray(item.keyTakeaways, 15),
    tags: cleanStringArray(item.tags, 20),
    domains: cleanStringArray(item.domains, 10),
    concepts: cleaned,
  };
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenceMatch ? fenceMatch[1] : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    throw new Error('AI response did not contain valid JSON');
  }
}

export async function extractSource(
  ai: AIClient,
  input: {
    title: string;
    type: string;
    author?: string | null;
    url?: string | null;
    content: string;
    tags?: string[];
    depth: 'standard' | 'detailed';
    existingConcepts: { title: string; domain?: string | null; summary?: string | null }[];
  },
): Promise<ExtractionResult> {
  const existing = input.existingConcepts
    .slice(0, 80)
    .map((concept) => `- ${concept.title}${
      concept.domain ? ` [${concept.domain}]` : ''
    }: ${(concept.summary || '').slice(0, 400)}`)
    .join('\n');

  const content = input.content.slice(0, 40000);
  const depthNote =
    input.depth === 'detailed'
      ? 'Extract 8-12 concepts and be thorough.'
      : 'Extract 4-6 concepts and stay focused.';

  const userPrompt = `${SYSTEM_PROMPT}

Source title: ${input.title}
Source type: ${input.type}
Author: ${input.author || 'Unknown'}
URL: ${input.url || 'None'}
Provided tags: ${input.tags?.length ? input.tags.join(', ') : 'None'}

${depthNote}

Existing concepts in the vault (reuse these when the idea already exists; do not duplicate):
${existing || '(none)'}

Content:
${content}

Return the JSON object using this shape:
${RESPONSE_SCHEMA}`;

  const call = async () => {
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      temperature: 0.3,
      max_tokens: 6000,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    });
    const text = completion.choices?.[0]?.message?.content || '';
    return normalizeExtraction(extractJsonObject(text));
  };

  try {
    return await call();
  } catch (error) {
    console.warn('First extraction attempt failed, retrying:', error instanceof Error ? error.message : error);
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      temperature: 0.1,
      max_tokens: 6000,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `${userPrompt}\n\nYour previous response was not valid JSON. Return ONLY the JSON object, nothing else.`,
        },
      ],
    });
    const text = completion.choices?.[0]?.message?.content || '';
    return normalizeExtraction(extractJsonObject(text));
  }
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'note';
}

export function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function tokenSimilarity(a: string, b: string): number {
  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were', 'how', 'why']);
  const toks = (value: string) =>
    new Set(
      normalizeTitle(value)
        .split(' ')
        .filter((token) => token.length > 2 && !stop.has(token)),
    );
  const left = toks(a);
  const right = toks(b);
  if (left.size === 0 || right.size === 0) return 0;
  let overlap = 0;
  for (const token of left) if (right.has(token)) overlap++;
  return overlap / Math.min(left.size, right.size);
}