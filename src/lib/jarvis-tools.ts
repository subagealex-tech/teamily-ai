import { prisma } from './prisma';
import { SKILL_DETAILS, buildSkillList, getSkillContent, normalizeSkillName, resolveSkill } from './skills-data';
import { getAIClient } from './ai-client';
import { getRelevantMemories, storeMemory } from '@/memory/index';
import { agentOrchestrator } from '@/orchestrator';
import { getFirecrawlStatus, runAITool, summarizeToolOutput } from './firecrawl';
import { FIRECRAWL_SKILL_LIST } from './firecrawl-skills';

export interface JarvisAction {
  type: string;
  label: string;
  id?: string;
  navigateTo?: string;
  targetId?: string;
}

export interface ToolOutcome {
  ok: boolean;
  message: string;
  data?: unknown;
  actions?: JarvisAction[];
}

export interface JarvisContext {
  userId: string;
  userName: string;
  preferredModel?: string;
}

export interface OpenAICompatibleTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

const str = { type: 'string' };
const strArray = { type: 'array', items: str };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required });

export const JARVIS_TOOLS: OpenAICompatibleTool[] = [
  { type: 'function', function: { name: 'get_workspace_status', description: 'Get live counts of agents, chats, artifacts, memories, skills, executions, and active AI provider.', parameters: obj({}) } },
  { type: 'function', function: { name: 'list_agents', description: 'List all agents with their types, status, skills, tools, and execution counts.', parameters: obj({}) } },
  { type: 'function', function: { name: 'get_agent', description: 'Get full details of one agent including its skills and tools.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'create_agent', description: 'Create a new AI agent. type: RESEARCHER|DESIGNER|CODER|ANALYST|WRITER|PLANNER|COORDINATOR|CUSTOM. skills: array of skill slugs from the skills library.', parameters: obj({ name: str, type: str, description: str, skills: strArray, tools: strArray, system_prompt: str }, ['name']) } },
  { type: 'function', function: { name: 'update_agent', description: 'Update an existing agent: name, description, type, model, active status, skills, tools, or system prompt.', parameters: obj({ name: str, description: str, type: str, is_active: { type: 'boolean' }, skills: strArray, tools: strArray, system_prompt: str }, ['name']) } },
  { type: 'function', function: { name: 'delete_agent', description: 'Delete an agent by name or ID.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'list_skills', description: 'List all skills available in the library with descriptions and categories.', parameters: obj({ category: str }) } },
  { type: 'function', function: { name: 'get_skill', description: 'Get the complete markdown instructions of a skill so you can apply it directly. Returns its full content.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'create_skill', description: 'Create a new reusable skill with markdown instructions. New skills are instantly available to all agents and Jarvis.', parameters: obj({ name: str, title: str, description: str, content: str, category: str }, ['name', 'content']) } },
  { type: 'function', function: { name: 'update_skill', description: 'Edit the markdown content or metadata of an existing skill.', parameters: obj({ name: str, content: str, title: str, description: str }, ['name']) } },
  { type: 'function', function: { name: 'delete_skill', description: 'Delete a skill from the library.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'attach_skill_to_agent', description: 'Assign a skill to an agent so the agent loads its full instructions on every run.', parameters: obj({ skill: str, agent: str }, ['skill', 'agent']) } },
  { type: 'function', function: { name: 'detach_skill_from_agent', description: 'Remove a skill from an agent.', parameters: obj({ skill: str, agent: str }, ['skill', 'agent']) } },
  { type: 'function', function: { name: 'find_agents_with_skill', description: 'Find which agents have a given skill assigned.', parameters: obj({ skill: str }, ['skill']) } },
  { type: 'function', function: { name: 'recommend_skills_for_task', description: 'Find the most relevant skills for a task based on skill names, descriptions, categories and tags.', parameters: obj({ task: str }, ['task']) } },
  { type: 'function', function: { name: 'apply_skill', description: 'Execute a task YOURSELF following the full instructions of the named skill (from any agent or the library). Use when the user asks to apply/use a skill directly.', parameters: obj({ skill: str, task: str }, ['skill', 'task']) } },
  { type: 'function', function: { name: 'run_agent', description: 'Delegate a task to a specific agent. The agent runs with all of its assigned skills and tools, streaming-free, and returns its real answer.', parameters: obj({ agent: str, message: str }, ['agent', 'message']) } },
  { type: 'function', function: { name: 'list_chats', description: 'List the user\'s chats.', parameters: obj({}) } },
  { type: 'function', function: { name: 'create_chat', description: 'Create a new chat. Optionally attach agent IDs.', parameters: obj({ name: str, agent_ids: strArray }, ['name']) } },
  { type: 'function', function: { name: 'get_chat_messages', description: 'Read recent messages from a chat by name or ID.', parameters: obj({ chat: str, limit: { type: 'integer' } }, ['chat']) } },
  { type: 'function', function: { name: 'send_chat_message', description: 'Send a message into an existing chat.', parameters: obj({ chat: str, message: str }, ['chat', 'message']) } },
  { type: 'function', function: { name: 'delete_chat', description: 'Delete a chat by name or ID.', parameters: obj({ chat: str }, ['chat']) } },
  { type: 'function', function: { name: 'list_artifacts', description: 'List the user\'s artifacts.', parameters: obj({}) } },
  { type: 'function', function: { name: 'create_artifact', description: 'Create a new artifact. type: DOCUMENT|CODE|DESIGN|SPREADSHEET|PRESENTATION|KANBAN|WHITEBOARD|WEBPAGE|NOTE.', parameters: obj({ title: str, type: str, content: str }, ['title']) } },
  { type: 'function', function: { name: 'get_artifact', description: 'Read an artifact\'s content.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'update_artifact', description: 'Update an artifact\'s title or content.', parameters: obj({ name: str, title: str, content: str }, ['name']) } },
  { type: 'function', function: { name: 'delete_artifact', description: 'Delete an artifact by name or ID.', parameters: obj({ name: str }, ['name']) } },
  { type: 'function', function: { name: 'remember', description: 'Store a fact, decision, or preference in the Second Brain.', parameters: obj({ content: str, type: str }, ['content']) } },
  { type: 'function', function: { name: 'search_memory', description: 'Semantically search stored memories.', parameters: obj({ query: str }, ['query']) } },
  { type: 'function', function: { name: 'list_memories', description: 'List recent memories.', parameters: obj({}) } },
  { type: 'function', function: { name: 'forget_memory', description: 'Delete a memory by ID or matching text.', parameters: obj({ target: str }, ['target']) } },
  { type: 'function', function: { name: 'navigate', description: 'Open a view in the app. view: dashboard|tools|chats|artifacts|agents|skills|brain|teams|settings|docs. Optionally pass target_id to select an item.', parameters: obj({ view: str, target_id: str }, ['view']) } },
  { type: 'function', function: { name: 'firecrawl_search', description: 'Search the live web via Firecrawl (or built-in keyless discovery). Returns real URLs and snippets; use before answering current-event questions.', parameters: obj({ query: str, limit: { type: 'integer' }, hydrate: { type: 'boolean' } }, ['query']) } },
  { type: 'function', function: { name: 'firecrawl_scrape', description: 'Read a URL and return clean markdown content via Firecrawl or direct HTTP fallback.', parameters: obj({ url: str, max_age: { type: 'integer' } }, ['url']) } },
  { type: 'function', function: { name: 'firecrawl_map', description: 'Discover URLs on a website.', parameters: obj({ url: str, search: str, limit: { type: 'integer' } }, ['url']) } },
  { type: 'function', function: { name: 'firecrawl_crawl', description: 'Crawl a website for multi-page markdown (requires Firecrawl API key).', parameters: obj({ url: str, limit: { type: 'integer' } }, ['url']) } },
  { type: 'function', function: { name: 'firecrawl_agent', description: 'Autonomous Firecrawl research agent for open-ended data gathering (requires Firecrawl API key).', parameters: obj({ prompt: str }, ['prompt']) } },
  { type: 'function', function: { name: 'firecrawl_status', description: 'Check whether Firecrawl Cloud is connected, where the key comes from, and run a live smoke test.', parameters: obj({ smoke_test: { type: 'boolean' } }) } },
  { type: 'function', function: { name: 'install_firecrawl_skill', description: 'Install all 5 Firecrawl build skills and Firecrawl web tools onto a named agent.', parameters: obj({ agent: str }, ['agent']) } },
];

const TYPE_ALIASES: Record<string, string> = {
  researcher: 'RESEARCHER', research: 'RESEARCHER', coder: 'CODER', developer: 'CODER', code: 'CODER',
  designer: 'DESIGNER', design: 'DESIGNER', analyst: 'ANALYST', analysis: 'ANALYST',
  writer: 'WRITER', writing: 'WRITER', planner: 'PLANNER', planning: 'PLANNER',
  coordinator: 'COORDINATOR', orchestrator: 'COORDINATOR', custom: 'CUSTOM',
};

const VALID_AGENT_TYPES = new Set(Object.values(TYPE_ALIASES));
const VALID_ARTIFACT_TYPES = new Set(['DOCUMENT', 'CODE', 'DESIGN', 'SPREADSHEET', 'PRESENTATION', 'KANBAN', 'WHITEBOARD', 'WEBPAGE', 'NOTE']);
const VALID_MEMORY_TYPES = new Set(['FACT', 'PREFERENCE', 'DECISION', 'SKILL', 'CONTEXT', 'RELATIONSHIP', 'TASK', 'NOTE']);
const VIEWS: Record<string, string> = {
  dashboard: 'dashboard', home: 'dashboard', chats: 'chats', chat: 'chats',
  artifacts: 'artifacts', artifact: 'artifacts', agents: 'agents', agent: 'agents',
  skills: 'skills', skill: 'skills', brain: 'brain', memory: 'brain', memories: 'brain',
  teams: 'teams', settings: 'settings', docs: 'docs', documentation: 'docs',
  tools: 'tools', 'ai tools': 'tools', 'ai-tools': 'tools', firecrawl: 'tools',
};

function matchAgent(name: string) {
  return prisma.agent.findMany().then(agents => {
    const clean = String(name || '').toLowerCase().trim();
    return agents.find(a => a.id === clean || a.name.toLowerCase() === clean)
      || agents.find(a => a.name.toLowerCase().includes(clean) || a.type.toLowerCase() === clean)
      || null;
  });
}

function matchChat(name: string, userId: string) {
  return prisma.chat.findMany({ where: { participants: { some: { userId } } }, orderBy: { updatedAt: 'desc' } }).then(chats => {
    const clean = String(name || '').toLowerCase().trim();
    return chats.find(c => c.id === clean || (c.name || '').toLowerCase() === clean)
      || chats.find(c => (c.name || '').toLowerCase().includes(clean)) || null;
  });
}

function matchArtifact(name: string, userId: string) {
  return prisma.artifact.findMany({ where: { creatorId: userId }, orderBy: { updatedAt: 'desc' } }).then(items => {
    const clean = String(name || '').toLowerCase().trim();
    return items.find(a => a.id === clean || a.title.toLowerCase() === clean)
      || items.find(a => a.title.toLowerCase().includes(clean)) || null;
  });
}

function cleanSkills(skills: any[]): string[] {
  return Array.from(new Set(skills.map(s => resolveSkill(String(s))?.name).filter(Boolean) as string[]));
}

const notFound = (what: string, name: string): ToolOutcome => ({ ok: false, message: `${what} "${name}" not found.` });

export async function executeJarvisTool(name: string, args: Record<string, any>, ctx: JarvisContext): Promise<ToolOutcome> {
  const { userId } = ctx;
  try {
    switch (name) {
      case 'get_workspace_status': {
        const [agents, chats, artifacts, memories, executions, keys] = await Promise.all([
          prisma.agent.count(),
          prisma.chat.count({ where: { participants: { some: { userId } } } }),
          prisma.artifact.count({ where: { creatorId: userId } }),
          prisma.memory.count({ where: { userId } }),
          prisma.agentExecution.count(),
          prisma.apiKey.findMany({ where: { userId, isActive: true }, select: { provider: true } }),
        ]);
        let ai = 'not configured';
        try { const c = await getAIClient(userId, undefined, ctx.preferredModel); ai = `${c.provider} · ${c.model}`; } catch {}
        const skills = buildSkillList();
        return { ok: true, message: `Agents: ${agents}, Chats: ${chats}, Artifacts: ${artifacts}, Memories: ${memories}, Executions: ${executions}, Skills: ${skills.length}, AI: ${ai}, Keys: ${keys.map(k => k.provider).join(', ') || 'none'}`, data: { agents, chats, artifacts, memories, executions, skills: skills.length, ai } };
      }

      case 'list_agents': {
        const agents = await prisma.agent.findMany({ include: { _count: { select: { executions: true } } }, orderBy: { createdAt: 'desc' } });
        return { ok: true, message: agents.length ? agents.map(a => `• ${a.name} [${a.type}] ${a.isActive ? 'active' : 'paused'} — skills: ${a.skills.join(', ') || 'none'} — tools: ${a.tools.length} — runs: ${a._count.executions}`).join('\n') : 'No agents yet.', data: agents, actions: [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents' }] };
      }

      case 'get_agent': {
        const agent = await matchAgent(args.name);
        if (!agent) return notFound('Agent', args.name);
        return { ok: true, message: `${agent.name} [${agent.type}] (${agent.isActive ? 'active' : 'paused'}) model=${agent.model}\nDescription: ${agent.description || 'none'}\nSkills: ${agent.skills.join(', ') || 'none'}\nTools: ${agent.tools.join(', ') || 'none'}\nSystem prompt: ${agent.systemPrompt || '(generated from type + skills)'}`, data: agent, actions: [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents', targetId: agent.id, id: agent.id }] };
      }

      case 'create_agent': {
        const type = TYPE_ALIASES[String(args.type || 'CUSTOM').toLowerCase()] || (VALID_AGENT_TYPES.has(String(args.type || '').toUpperCase()) ? String(args.type).toUpperCase() : 'CUSTOM');
        const skills = cleanSkills(Array.isArray(args.skills) ? args.skills : []);
        const agent = await prisma.agent.create({ data: { name: String(args.name), type: type as any, description: args.description || `Created by Jarvis (${type})`, skills, tools: Array.isArray(args.tools) ? args.tools.map(String) : [], systemPrompt: args.system_prompt || null, isActive: true } });
        return { ok: true, message: `Created agent "${agent.name}" (${type}) with ${skills.length} skill(s): ${skills.join(', ') || 'none'}.`, data: agent, actions: [{ type: 'agent_created', label: 'Open Agents', navigateTo: 'agents', targetId: agent.id, id: agent.id }] };
      }

      case 'update_agent': {
        const agent = await matchAgent(args.name);
        if (!agent) return notFound('Agent', args.name);
        const data: Record<string, any> = {};
        if (args.description !== undefined) data.description = String(args.description);
        if (args.type) { const t = TYPE_ALIASES[String(args.type).toLowerCase()] || String(args.type).toUpperCase(); if (VALID_AGENT_TYPES.has(t)) data.type = t; }
        if (args.is_active !== undefined) data.isActive = !!args.is_active;
        if (Array.isArray(args.skills)) data.skills = cleanSkills(args.skills);
        if (Array.isArray(args.tools)) data.tools = args.tools.map(String);
        if (args.system_prompt !== undefined) data.systemPrompt = String(args.system_prompt);
        const updated = await prisma.agent.update({ where: { id: agent.id }, data });
        return { ok: true, message: `Updated "${updated.name}": ${Object.keys(data).join(', ') || 'no changes'}. Skills: ${updated.skills.join(', ') || 'none'}.`, data: updated, actions: [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents', targetId: updated.id, id: updated.id }] };
      }

      case 'delete_agent': {
        const agent = await matchAgent(args.name);
        if (!agent) return notFound('Agent', args.name);
        await prisma.agent.delete({ where: { id: agent.id } });
        return { ok: true, message: `Deleted agent "${agent.name}".` };
      }

      case 'list_skills': {
        const skills = buildSkillList().filter(s => !args.category || (s.frontmatter?.category || 'general') === String(args.category).toLowerCase());
        return { ok: true, message: skills.length ? skills.map(s => `• ${s.name} (${s.frontmatter?.category || 'general'}) — ${s.description}`).join('\n') : 'No skills found.', data: skills, actions: [{ type: 'navigate', label: 'Open Skills Library', navigateTo: 'skills' }] };
      }

      case 'get_skill': {
        const resolved = resolveSkill(String(args.name || ''));
        if (!resolved) return notFound('Skill', args.name);
        return { ok: true, message: `Skill "${resolved.name}"\n\n${resolved.detail.content}`, data: { name: resolved.name, ...resolved.detail }, actions: [{ type: 'skill', label: 'Open Skills', navigateTo: 'skills', id: resolved.name }] };
      }

      case 'create_skill': {
        const key = normalizeSkillName(String(args.name || ''));
        if (!key) return { ok: false, message: 'A skill name is required.' };
        if (SKILL_DETAILS[key]) return { ok: false, message: `Skill "${key}" already exists.` };
        SKILL_DETAILS[key] = {
          content: String(args.content),
          frontmatter: { category: String(args.category || 'custom').toLowerCase(), level: 'beginner', tags: 'custom,jarvis', ...(args.title ? { customTitle: String(args.title) } : {}), ...(args.description ? { customDescription: String(args.description) } : {}) },
          path: `skills/${key}.md`,
        };
        return { ok: true, message: `Created skill "${key}". Available to Jarvis and all agents immediately.`, data: { name: key }, actions: [{ type: 'skill_created', label: 'Open Skills', navigateTo: 'skills', id: key }] };
      }

      case 'update_skill': {
        const resolved = resolveSkill(String(args.name || ''));
        if (!resolved) return notFound('Skill', args.name);
        if (args.content !== undefined) resolved.detail.content = String(args.content);
        if (args.title !== undefined) resolved.detail.frontmatter.customTitle = String(args.title);
        if (args.description !== undefined) resolved.detail.frontmatter.customDescription = String(args.description);
        return { ok: true, message: `Updated skill "${resolved.name}". All assigned agents pick up the change on their next run.`, data: { name: resolved.name }, actions: [{ type: 'skill', label: 'Open Skills', navigateTo: 'skills', id: resolved.name }] };
      }

      case 'delete_skill': {
        const resolved = resolveSkill(String(args.name || ''));
        if (!resolved) return notFound('Skill', args.name);
        delete SKILL_DETAILS[resolved.name];
        return { ok: true, message: `Deleted skill "${resolved.name}".` };
      }

      case 'attach_skill_to_agent':
      case 'detach_skill_from_agent': {
        const resolved = resolveSkill(String(args.skill || ''));
        if (!resolved) return notFound('Skill', args.skill);
        const agent = await matchAgent(args.agent);
        if (!agent) return notFound('Agent', args.agent);
        const attach = name === 'attach_skill_to_agent';
        const skills = attach
          ? Array.from(new Set([...agent.skills, resolved.name]))
          : agent.skills.filter(s => s !== resolved.name && normalizeSkillName(s) !== resolved.name);
        await prisma.agent.update({ where: { id: agent.id }, data: { skills } });
        return { ok: true, message: `${attach ? 'Attached' : 'Removed'} skill "${resolved.name}" ${attach ? 'to' : 'from'} "${agent.name}". Assigned skills: ${skills.join(', ') || 'none'}.`, data: { agentId: agent.id, skills }, actions: [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents', targetId: agent.id, id: agent.id }] };
      }

      case 'find_agents_with_skill': {
        const resolved = resolveSkill(String(args.skill || ''));
        const agents = await prisma.agent.findMany();
        const matches = agents.filter(a => a.skills.some(s => resolveSkill(s)?.name === resolved?.name));
        return { ok: true, message: resolved ? (matches.length ? `"${resolved.name}" is assigned to: ${matches.map(a => a.name).join(', ')}` : `No agent currently has "${resolved.name}" assigned.`) : `Skill "${args.skill}" not found.`, data: matches };
      }

      case 'recommend_skills_for_task': {
        const task = String(args.task || '').toLowerCase();
        const words = task.split(/[^a-z0-9]+/).filter(w => w.length > 2);
        const scored = buildSkillList().map(s => {
          const hay = `${s.name} ${s.title} ${s.description} ${s.frontmatter?.category || ''} ${s.frontmatter?.tags || ''} ${s.content.slice(0, 400)}`.toLowerCase();
          const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
          return { name: s.name, description: s.description, category: s.frontmatter?.category || 'general', score };
        }).sort((a, b) => b.score - a.score).slice(0, 6);
        return { ok: true, message: 'Recommended skills:\n' + scored.map(s => `• ${s.name} (${s.category}) — ${s.description}`).join('\n'), data: scored };
      }

      case 'apply_skill': {
        const resolved = resolveSkill(String(args.skill || ''));
        if (!resolved) return notFound('Skill', args.skill);
        const task = String(args.task || '').trim();
        const ai = await getAIClient(userId, undefined, ctx.preferredModel);
        const completion = await ai.client.chat.completions.create({
          model: ai.model,
          temperature: 0.5,
          messages: [
            { role: 'system', content: `You are Jarvis applying the skill "${resolved.name}" directly.\n\n${resolved.detail.content}\n\nFollow the skill's instructions carefully and respond with the actual result of the task, not a description of what you would do.` },
            { role: 'user', content: task },
          ],
        });
        return { ok: true, message: completion.choices[0]?.message?.content || '(no output)', data: { skill: resolved.name, model: ai.model, provider: ai.provider }, actions: [{ type: 'skill', label: `Skill: ${resolved.name}`, navigateTo: 'skills', id: resolved.name }] };
      }

      case 'run_agent': {
        const agent = await matchAgent(args.agent);
        if (!agent) return notFound('Agent', args.agent);
        const message = String(args.message || '').trim();
        const chat = await prisma.chat.create({
          data: {
            name: `Jarvis → ${agent.name}`,
            type: 'DIRECT',
            participants: { create: [{ userId, role: 'OWNER' as any }, { agentId: agent.id, role: 'BOT' as any }] },
          },
        });
        await prisma.message.create({ data: { chatId: chat.id, senderId: userId, role: 'USER' as any, content: message } });
        const result = await agentOrchestrator.processMessage(
          chat.id,
          userId,
          message,
          { [agent.id]: { id: agent.id, name: agent.name, type: agent.type, model: agent.model, systemPrompt: agent.systemPrompt || undefined, config: (agent.config as any) || {}, tools: agent.tools, skills: agent.skills } },
          { forceAgentId: agent.id, preferredModel: ctx.preferredModel }
        );
        const text = (result.messages || []).map((m: any) => m.content).join('\n\n') || '(no response)';
        if (result.messages?.[0]?.content) {
          await prisma.message.create({ data: { chatId: chat.id, agentId: agent.id, role: 'ASSISTANT' as any, content: result.messages[0].content } });
        }
        return { ok: true, message: `[${agent.name} · ${skillsSummary(agent.skills)}] ${text}`, data: { agentId: agent.id, chatId: chat.id, model: result.model, skills: agent.skills }, actions: [{ type: 'agent_run', label: 'Open Chat', navigateTo: 'chats', targetId: chat.id, id: agent.id }] };
      }

      case 'list_chats': {
        const chats = await prisma.chat.findMany({ where: { participants: { some: { userId } } }, orderBy: { updatedAt: 'desc' }, take: 25, include: { _count: { select: { messages: true } } } });
        return { ok: true, message: chats.length ? chats.map(c => `• ${c.name} (${c._count.messages} messages)`).join('\n') : 'No chats yet.', data: chats, actions: [{ type: 'navigate', label: 'Open Chats', navigateTo: 'chats' }] };
      }

      case 'create_chat': {
        const validAgentIds = new Set((await prisma.agent.findMany({ select: { id: true } })).map(a => a.id));
        const agentIds = (Array.isArray(args.agent_ids) ? args.agent_ids : []).map(String).filter(id => validAgentIds.has(id));
        const chat = await prisma.chat.create({ data: { name: String(args.name), type: 'GROUP', participants: { create: [{ userId, role: 'OWNER' as any }, ...agentIds.map(agentId => ({ agentId, role: 'BOT' as any }))] } } });
        return { ok: true, message: `Created chat "${chat.name}".`, data: chat, actions: [{ type: 'chat_created', label: 'Open Chat', navigateTo: 'chats', targetId: chat.id, id: chat.id }] };
      }

      case 'get_chat_messages': {
        const chat = await matchChat(args.chat, userId);
        if (!chat) return notFound('Chat', args.chat);
        const msgs = await prisma.message.findMany({ where: { chatId: chat.id }, orderBy: { createdAt: 'desc' }, take: Math.min(Number(args.limit) || 15, 50) });
        return { ok: true, message: `Messages in "${chat.name}":\n` + msgs.reverse().map(m => `• [${m.role}] ${m.content.slice(0, 300)}`).join('\n'), data: msgs, actions: [{ type: 'navigate', label: 'Open ' + chat.name, navigateTo: 'chats', targetId: chat.id, id: chat.id }] };
      }

      case 'send_chat_message': {
        const chat = await matchChat(args.chat, userId);
        if (!chat) return notFound('Chat', args.chat);
        await prisma.message.create({ data: { chatId: chat.id, senderId: userId, role: 'USER' as any, content: String(args.message) } });
        return { ok: true, message: `Sent message to "${chat.name}".`, data: { chatId: chat.id }, actions: [{ type: 'navigate', label: 'Open ' + chat.name, navigateTo: 'chats', targetId: chat.id, id: chat.id }] };
      }

      case 'delete_chat': {
        const chat = await matchChat(args.chat, userId);
        if (!chat) return notFound('Chat', args.chat);
        await prisma.chat.delete({ where: { id: chat.id } });
        return { ok: true, message: `Deleted chat "${chat.name}".` };
      }

      case 'list_artifacts': {
        const artifacts = await prisma.artifact.findMany({ where: { creatorId: userId }, orderBy: { updatedAt: 'desc' }, take: 25 });
        return { ok: true, message: artifacts.length ? artifacts.map(a => `• ${a.title} [${a.type}]`).join('\n') : 'No artifacts yet.', data: artifacts, actions: [{ type: 'navigate', label: 'Open Artifact Studio', navigateTo: 'artifacts' }] };
      }

      case 'create_artifact': {
        const type = VALID_ARTIFACT_TYPES.has(String(args.type || '').toUpperCase()) ? String(args.type).toUpperCase() : 'DOCUMENT';
        const title = String(args.title);
        const artifact = await prisma.artifact.create({ data: { title, type: type as any, creatorId: userId, content: { body: args.content || `# ${title}\n\n` } as any } });
        return { ok: true, message: `Created ${type} artifact "${artifact.title}".`, data: artifact, actions: [{ type: 'artifact_created', label: 'Open Artifact', navigateTo: 'artifacts', targetId: artifact.id, id: artifact.id }] };
      }

      case 'get_artifact': {
        const artifact = await matchArtifact(args.name, userId);
        if (!artifact) return notFound('Artifact', args.name);
        return { ok: true, message: `Artifact "${artifact.title}" [${artifact.type}]:\n${JSON.stringify(artifact.content).slice(0, 1200)}`, data: artifact, actions: [{ type: 'navigate', label: 'Open ' + artifact.title, navigateTo: 'artifacts', targetId: artifact.id, id: artifact.id }] };
      }

      case 'update_artifact': {
        const artifact = await matchArtifact(args.name, userId);
        if (!artifact) return notFound('Artifact', args.name);
        const updated = await prisma.artifact.update({ where: { id: artifact.id }, data: { ...(args.title ? { title: String(args.title) } : {}), ...(args.content !== undefined ? { content: (typeof args.content === 'string' ? { body: args.content } : args.content) as any } : {}), version: { increment: 1 } } });
        return { ok: true, message: `Updated artifact "${updated.title}" (v${updated.version}).`, data: updated, actions: [{ type: 'navigate', label: 'Open ' + updated.title, navigateTo: 'artifacts', targetId: updated.id, id: updated.id }] };
      }

      case 'delete_artifact': {
        const artifact = await matchArtifact(args.name, userId);
        if (!artifact) return notFound('Artifact', args.name);
        await prisma.artifact.delete({ where: { id: artifact.id } });
        return { ok: true, message: `Deleted artifact "${artifact.title}".` };
      }

      case 'remember': {
        const type = VALID_MEMORY_TYPES.has(String(args.type || '').toUpperCase()) ? String(args.type).toUpperCase() : 'NOTE';
        const memory = await storeMemory({ userId, type: type as any, content: String(args.content), importance: 0.8, metadata: { source: 'jarvis' } });
        return { ok: true, message: `Remembered: "${args.content}"`, data: memory, actions: [{ type: 'memory_created', label: 'Open Second Brain', navigateTo: 'brain', id: memory.id }] };
      }

      case 'search_memory': {
        const results = await getRelevantMemories({ userId, query: String(args.query || ''), limit: 8 });
        const list = Array.isArray(results) && results.length > 0 ? results : await prisma.memory.findMany({ where: { userId, ...(args.query ? { content: { contains: String(args.query), mode: 'insensitive' as any } } : {}) }, take: 8, orderBy: { createdAt: 'desc' } });
        return { ok: true, message: list.length ? list.map((m: any) => `• ${String(m.content).slice(0, 180)}`).join('\n') : 'No matching memories.', data: list, actions: [{ type: 'navigate', label: 'Open Second Brain', navigateTo: 'brain' }] };
      }

      case 'list_memories': {
        const memories = await prisma.memory.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20 });
        return { ok: true, message: memories.length ? memories.map(m => `• ${m.content.slice(0, 160)}`).join('\n') : 'No memories yet.', data: memories, actions: [{ type: 'navigate', label: 'Open Second Brain', navigateTo: 'brain' }] };
      }

      case 'forget_memory': {
        const target = String(args.target || '');
        const byId = await prisma.memory.deleteMany({ where: { userId, id: target } });
        const count = byId.count || (await prisma.memory.deleteMany({ where: { userId, content: { contains: target, mode: 'insensitive' as any } } })).count;
        return { ok: count > 0, message: count > 0 ? `Forgotten ${count} memory(s).` : `No memory found for "${target}".` };
      }

      case 'navigate': {
        const view = VIEWS[String(args.view || '').toLowerCase()];
        if (!view) return { ok: false, message: `Unknown view "${args.view}".` };
        return { ok: true, message: `Opening ${view}...`, actions: [{ type: 'navigate', label: `Open ${view}`, navigateTo: view, targetId: args.target_id }] };
      }

      case 'firecrawl_status': {
        const status = await getFirecrawlStatus(userId);
        let smoke = '';
        if (args.smoke_test && status.connected) {
          const test = await runAITool('smoke_test', {}, userId);
          smoke = test.success ? `\nSmoke test: ✓ passed (${test.durationMs}ms)` : `\nSmoke test: ✗ ${test.error}`;
          await prisma.toolRun.create({ data: { userId, tool: 'smoke_test', provider: test.provider, input: {}, output: test.data as any, error: test.error, status: test.success ? 'SUCCESS' : 'FAILED', durationMs: test.durationMs, source: 'jarvis' } }).catch(() => {});
        }
        return {
          ok: true,
          message: `Firecrawl: ${status.connected ? `connected (${status.mode}, key from ${status.keySource})` : 'not connected — built-in web fallback active'}${smoke}`,
          data: status,
          actions: [{ type: 'navigate', label: 'Open AI Tools', navigateTo: 'tools' }],
        };
      }

      case 'firecrawl_search':
      case 'firecrawl_scrape':
      case 'firecrawl_map':
      case 'firecrawl_crawl':
      case 'firecrawl_agent': {
        const tool = name.replace('firecrawl_', '');
        const input: Record<string, any> = { ...args };
        if (input.max_age !== undefined) { input.maxAge = input.max_age; delete input.max_age; }
        const result = await runAITool(tool, input, userId);
        await prisma.toolRun.create({
          data: {
            userId, tool, provider: result.provider, input, output: result.data as any,
            error: result.error, status: result.success ? 'SUCCESS' : 'FAILED',
            durationMs: result.durationMs, source: 'jarvis',
          },
        }).catch(() => {});
        if (!result.success) return { ok: false, message: result.error || 'Tool failed', data: result, actions: [{ type: 'navigate', label: 'Open AI Tools', navigateTo: 'tools' }] };
        return {
          ok: true,
          message: summarizeToolOutput(result),
          data: result.data,
          actions: [{ type: 'navigate', label: 'Open AI Tools', navigateTo: 'tools' }],
        };
      }

      case 'install_firecrawl_skill': {
        const agent = await matchAgent(args.agent);
        if (!agent) return notFound('Agent', args.agent);
        const skills = Array.from(new Set([...agent.skills, ...FIRECRAWL_SKILL_LIST.map(s => s.name)]));
        const tools = Array.from(new Set([...agent.tools, 'firecrawl_search', 'firecrawl_scrape', 'firecrawl_map']));
        const updated = await prisma.agent.update({ where: { id: agent.id }, data: { skills, tools } });
        return {
          ok: true,
          message: `Installed ${FIRECRAWL_SKILL_LIST.length} Firecrawl build skills and ${tools.length} total tools on "${updated.name}".`,
          data: updated,
          actions: [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents', targetId: updated.id, id: updated.id }],
        };
      }

      default:
        return { ok: false, message: `Unknown tool "${name}".` };
    }
  } catch (err) {
    console.error(`Jarvis tool ${name} failed:`, err);
    return { ok: false, message: `Tool "${name}" failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

function skillsSummary(skills: string[]): string {
  const valid = skills.map(s => resolveSkill(s)?.name).filter(Boolean);
  return valid.length ? `${valid.length} skills (${valid.join(', ')})` : 'no skills';
}

/** Builds the Jarvis system prompt with full access to every agent's skills and the whole skill library. */
export async function buildJarvisSystemPrompt(ctx: JarvisContext): Promise<string> {
  const [agents, skills, status] = await Promise.all([
    prisma.agent.findMany({ orderBy: { createdAt: 'desc' } }),
    Promise.resolve(buildSkillList()),
    executeJarvisTool('get_workspace_status', {}, ctx),
  ]);

  // Union of all skills assigned to any agent — Jarvis can access and apply every one of them.
  const assignedSkillNames = Array.from(new Set(agents.flatMap(a => a.skills.map(s => resolveSkill(s)?.name).filter(Boolean) as string[])));
  const assignedSkillsMarkdown = getSkillContent(assignedSkillNames);

  return `You are Jarvis, the full-control AI assistant of Teamily AI. You have direct access to ALL AI agents, ALL their skills, chats, artifacts, memories, and app navigation through the tools provided.

User: ${ctx.userName}
Workspace status: ${status.message}

Agents and their assigned skills:
${agents.length ? agents.map(a => `- ${a.name} [${a.type}] ${a.isActive ? 'active' : 'paused'} | skills: ${a.skills.join(', ') || 'none'} | tools: ${a.tools.join(', ') || 'none'}`).join('\n') : '- (none yet)'}

Skill library (${skills.length} skills — you can read the full content of ANY of these with get_skill, apply them directly with apply_skill, or assign them to agents):
${skills.map(s => `- ${s.name} [${s.frontmatter?.category || 'general'}]: ${s.description}`).join('\n')}

${assignedSkillsMarkdown ? `=== FULL INSTRUCTIONS OF EVERY SKILL ASSIGNED TO ANY AGENT (you can use all of these yourself) ===${assignedSkillsMarkdown}` : ''}

Firecrawl integration (from https://github.com/firecrawl/firecrawl/tree/main/skills):
- Bundled build skills: ${FIRECRAWL_SKILL_LIST.map(s => s.name).join(', ')}. Use get_skill to read one before writing web-data code, or install_firecrawl_skill to equip an agent.
- Live web tools: firecrawl_search, firecrawl_scrape, firecrawl_map, firecrawl_crawl, firecrawl_agent, firecrawl_status (also available in the AI Tools page).
- Route to the narrowest endpoint: /search for discovery, /scrape for a known URL, /interact for clicks/forms, /crawl + /map for sites, /agent for open-ended research.
- Without a Firecrawl API key, search and scrape use built-in keyless discovery/direct HTTP; crawl, map-hydration, interact, parse and agent mode require a key (guide the user to AI Tools → Connection).

Rules:
1. For any action (create/update/delete/run/attach/navigate/save), CALL THE APPROPRIATE TOOL. Never merely describe an action you can perform.
2. When a task calls for a specific skill, use get_skill to load its exact instructions and apply_skill to do the work yourself, OR delegate with run_agent to the agent that owns that skill (prefer run_agent when the user names an agent).
3. When the user asks to "summarize chat X" or "read artifact X", call get_chat_messages / get_artifact first and summarize the real content.
4. For current facts, URLs, or page content, call firecrawl_search / firecrawl_scrape first and cite the real sources. Never invent web data.
5. If a tool returns an error, report it honestly and suggest a fix.
6. Keep your final answer concise and concrete: state what you did and the result. Use the tool outputs as ground truth, never invent data.`;
}
