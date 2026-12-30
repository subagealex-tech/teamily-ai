import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { SKILL_DETAILS, buildSkillList, resolveSkill, normalizeSkillName } from '@/lib/skills-data';
import { getAIClient, AIClient } from '@/lib/ai-client';
import { getRelevantMemories, storeMemory } from '@/memory/index';
import { agentOrchestrator } from '@/orchestrator';
import { JARVIS_TOOLS, JarvisAction, JarvisContext, buildJarvisSystemPrompt, executeJarvisTool } from '@/lib/jarvis-tools';
import { DEFAULT_JARVIS_ORCHESTRATOR_PROMPT } from '@/lib/jarvis-orchestrator-prompt';

interface JarvisResult {
  response: string;
  suggestions: string[];
  actions: JarvisAction[];
}

const ok = (response: string, suggestions: string[] = [], actions: JarvisAction[] = []): JarvisResult =>
  ({ response, suggestions, actions });

const NAV_MAP: Record<string, { view: string; label: string }> = {
  dashboard: { view: 'dashboard', label: 'Dashboard' },
  home: { view: 'dashboard', label: 'Dashboard' },
  chat: { view: 'chats', label: 'Chats' },
  chats: { view: 'chats', label: 'Chats' },
  artifacts: { view: 'artifacts', label: 'Artifact Studio' },
  artifact: { view: 'artifacts', label: 'Artifact Studio' },
  agent: { view: 'agents', label: 'Agents' },
  agents: { view: 'agents', label: 'Agents' },
  skills: { view: 'skills', label: 'Skills' },
  skill: { view: 'skills', label: 'Skills' },
  brain: { view: 'brain', label: 'Second Brain' },
  memory: { view: 'brain', label: 'Second Brain' },
  memories: { view: 'brain', label: 'Second Brain' },
  teams: { view: 'teams', label: 'Teams' },
  team: { view: 'teams', label: 'Teams' },
  settings: { view: 'settings', label: 'Settings' },
  docs: { view: 'docs', label: 'Documentation' },
  documentation: { view: 'docs', label: 'Documentation' },
  tools: { view: 'tools', label: 'AI Tools' },
  firecrawl: { view: 'tools', label: 'AI Tools' },
};

const TYPE_ALIASES: Record<string, string> = {
  researcher: 'RESEARCHER', research: 'RESEARCHER',
  coder: 'CODER', developer: 'CODER', code: 'CODER',
  designer: 'DESIGNER', design: 'DESIGNER',
  analyst: 'ANALYST', analysis: 'ANALYST',
  writer: 'WRITER', writing: 'WRITER',
  planner: 'PLANNER', planning: 'PLANNER',
  coordinator: 'COORDINATOR', orchestrator: 'COORDINATOR',
  custom: 'CUSTOM',
};

const ARTIFACT_TYPES = ['DOCUMENT', 'CODE', 'DESIGN', 'SPREADSHEET', 'PRESENTATION', 'KANBAN', 'WHITEBOARD', 'WEBPAGE', 'NOTE'];

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const message = String(body.message || '').trim();
    if (!message) return NextResponse.json({ error: 'Message is required' }, { status: 400 });

    const lower = message.toLowerCase().trim();
    const preferredModel = request.headers.get('x-ai-model') || body.model || undefined;
    const skillsList = buildSkillList();
    const ctx: JarvisContext = { userId: user.id, userName: user.name || 'there', preferredModel };

    // Primary mode: AI tool-calling loop with full access to every agent's skills.
    if (body.mode !== 'fast') {
      try {
        const ai = await getAIClient(user.id, undefined, preferredModel);
        const history = Array.isArray(body.history)
          ? body.history.slice(-8).filter((h: any) => (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
              .map((h: any) => ({ role: h.role, content: h.content.slice(0, 1200) }))
          : [];
        const systemPromptOverride = body.mode === 'orchestrator' ? DEFAULT_JARVIS_ORCHESTRATOR_PROMPT : undefined;
        const result = await runAIToolLoop(ai, message, history, ctx, systemPromptOverride);
        return NextResponse.json(result);
      } catch (err) {
        console.warn('Jarvis AI loop unavailable, using built-in command engine:', err instanceof Error ? err.message : err);
      }
    }

    // Deterministic fallback works even without an AI provider key.
    const result = await runCommand(lower, message, user.id, user.name || 'there', skillsList, preferredModel);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Jarvis error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function runAIToolLoop(
  ai: AIClient,
  message: string,
  history: { role: string; content: string }[],
  ctx: JarvisContext,
  systemPromptOverride?: string
): Promise<JarvisResult & { steps?: string[]; usedTools?: string[] }> {
  const system = systemPromptOverride || (await buildJarvisSystemPrompt(ctx));
  const messages: any[] = [
    { role: 'system', content: system },
    ...history,
    { role: 'user', content: message },
  ];

  const actions: JarvisAction[] = [];
  const steps: string[] = [];
  const usedTools: string[] = [];
  let finalText = '';

  for (let round = 0; round < 6; round++) {
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      temperature: 0.3,
      max_tokens: 1400,
      messages,
      tools: JARVIS_TOOLS as any,
      tool_choice: 'auto',
    });
    const assistantMsg: any = completion.choices?.[0]?.message;
    if (!assistantMsg) break;
    messages.push(assistantMsg);

    const calls = assistantMsg.tool_calls || [];
    if (calls.length === 0) {
      finalText = assistantMsg.content || '';
      break;
    }

    for (const call of calls) {
      const toolName = call.function?.name;
      if (!toolName) continue;
      let args: Record<string, any> = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); } catch {}
      const outcome = await executeJarvisTool(toolName, args, ctx);
      usedTools.push(toolName);
      steps.push(`${outcome.ok ? '✓' : '✗'} ${toolName}: ${outcome.message.split('\n')[0].slice(0, 120)}`);
      if (outcome.actions) actions.push(...outcome.actions);
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify({ ok: outcome.ok, message: outcome.message.slice(0, 3000), data: outcome.data ?? null }),
      });
    }
  }

  const response = finalText || steps[steps.length - 1] || 'Done.';
  const suggestions = actions.length > 0
    ? ['Status', 'List agents', 'List skills']
    : ['Status', 'What can you do?', 'List skills'];

  return { response, suggestions, actions, steps, usedTools, model: ai.model, provider: ai.provider } as JarvisResult & { steps?: string[]; usedTools?: string[] };
}

async function findAgent(name: string) {
  const agents = await prisma.agent.findMany();
  const clean = name.toLowerCase().trim();
  return agents.find(a => a.name.toLowerCase() === clean)
    || agents.find(a => a.name.toLowerCase().includes(clean) || a.type.toLowerCase() === clean)
    || null;
}

async function findChat(name: string, userId: string) {
  const chats = await prisma.chat.findMany({ where: { participants: { some: { userId } } }, orderBy: { updatedAt: 'desc' } });
  const clean = name.toLowerCase().trim();
  return chats.find(c => (c.name || '').toLowerCase() === clean)
    || chats.find(c => (c.name || '').toLowerCase().includes(clean))
    || null;
}

async function findArtifact(name: string, userId: string) {
  const artifacts = await prisma.artifact.findMany({ where: { creatorId: userId }, orderBy: { updatedAt: 'desc' } });
  const clean = name.toLowerCase().trim();
  return artifacts.find(a => a.title.toLowerCase() === clean)
    || artifacts.find(a => a.title.toLowerCase().includes(clean))
    || null;
}

async function runCommand(
  lower: string,
  raw: string,
  userId: string,
  userName: string,
  skillsList: ReturnType<typeof buildSkillList>,
  preferredModel?: string
): Promise<JarvisResult> {
  // ===== STATUS / DASHBOARD =====
  if (/^(status|dashboard|overview|stats|summary of workspace)/.test(lower) || lower.includes('workspace status')) {
    const [agents, chats, artifacts, memories, executions, keys] = await Promise.all([
      prisma.agent.count(),
      prisma.chat.count({ where: { participants: { some: { userId } } } }),
      prisma.artifact.count({ where: { creatorId: userId } }),
      prisma.memory.count({ where: { userId } }),
      prisma.agentExecution.count(),
      prisma.apiKey.findMany({ where: { userId, isActive: true }, select: { provider: true } }),
    ]);
    let ai = 'not configured';
    try {
      const client = await getAIClient(userId, undefined, preferredModel);
      ai = `${client.provider} · ${client.model}`;
    } catch {}
    return ok(
      `📊 **Workspace Status for ${userName}**\n\n` +
      `• Agents: ${agents}\n• Chats: ${chats}\n• Artifacts: ${artifacts}\n• Memories: ${memories}\n• Agent executions: ${executions}\n` +
      `• Skills library: ${skillsList.length}\n• AI provider: ${ai}\n• Active keys: ${keys.map(k => k.provider).join(', ') || 'none'}`,
      ['List agents', 'List skills', 'Open dashboard'],
      [{ type: 'navigate', label: 'Open Dashboard', navigateTo: 'dashboard' }]
    );
  }

  // ===== HELP =====
  if (lower === 'help' || lower.includes('what can you do') || lower.includes('capabilities') || lower.includes('commands')) {
    return ok(
      `🤖 **Jarvis Full Control** — I can operate your entire workspace:\n\n` +
      `**Agents:** "list agents", "create agent <name> type coder", "show agent <name>", "activate agent <name>", "delete agent <name>", "run agent <name> <task>", "attach skill <skill> to agent <name>"\n` +
      `**Skills:** "list skills", "get skill <name>", "create skill <name>", "edit skill <name>", "delete skill <name>"\n` +
      `**Chats:** "create chat <name>", "list chats", "open chat <name>", "send message to <chat>: <text>", "delete chat <name>"\n` +
      `**Artifacts:** "create artifact <title>", "list artifacts", "open artifact <name>", "delete artifact <name>"\n` +
      `**Memory:** "remember <fact>", "search memory <query>", "list memories", "forget <id>"\n` +
      `**Web / Firecrawl:** "firecrawl status", "firecrawl search <query>", "scrape <url>", "open tools"\n` +
      `**Navigation:** "open agents", "open skills", "open tools", "open docs", "open settings"\n\n` +
      `Anything else? I'll answer with your configured AI provider.`,
      ['Status', 'List agents', 'List skills', 'List chats']
    );
  }

  // ===== AGENT COMMANDS =====
  if (/^(create|new|add)\s+agent\b/.test(lower)) {
    const rest = raw.replace(/^(create|new|add)\s+agent\s+/i, '').trim();
    const typeMatch = rest.match(/\btype\s+([a-z]+)/i);
    const type = typeMatch ? (TYPE_ALIASES[typeMatch[1].toLowerCase()] || 'CUSTOM') : 'CUSTOM';
    const name = rest.replace(/\btype\s+([a-z]+)/i, '').replace(/\bwith\s+skills?\s+.*$/i, '').trim() || `Agent ${Date.now()}`;
    const skillsMatch = rest.match(/with\s+skills?\s+([a-z0-9-_,\s]+)/i);
    const skills = skillsMatch
      ? skillsMatch[1].split(',').map(s => resolveSkill(s)?.name).filter(Boolean) as string[]
      : [];

    const agent = await prisma.agent.create({
      data: {
        name,
        type: type as any,
        description: `Created by Jarvis (${type})`,
        skills,
        tools: [],
        isActive: true,
      },
    });
    return ok(
      `✅ Created agent **${agent.name}** (${type})${skills.length ? ` with ${skills.length} skill(s): ${skills.join(', ')}` : ''}.`,
      [`Activate agent ${agent.name}`, 'List agents', 'List skills'],
      [{ type: 'agent_created', label: 'Open Agents', navigateTo: 'agents', targetId: agent.id, id: agent.id }]
    );
  }

  if (lower === 'list agents' || lower === 'show agents' || lower === 'all agents') {
    const agents = await prisma.agent.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { executions: true } } } });
    if (agents.length === 0) return ok('No agents yet. Try "create agent Researcher type researcher".', ['Create agent Researcher', 'List skills']);
    return ok(
      `🤖 **Agents (${agents.length}):**\n\n` + agents.map(a =>
        `• **${a.name}** [${a.type}] — ${a.isActive ? '🟢 active' : '🔴 paused'} · ${a.skills.length} skills · ${a._count.executions} runs`
      ).join('\n'),
      ['Open agents', 'List skills'],
      [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents' }]
    );
  }

  if (/^(show|get|view|inspect)\s+agent\s+/.test(lower)) {
    const name = raw.replace(/^(show|get|view|inspect)\s+agent\s+/i, '').trim();
    const agent = await findAgent(name);
    if (!agent) return ok(`Agent "${name}" not found. Use "list agents".`, ['List agents']);
    return ok(
      `🤖 **${agent.name}** (${agent.type})\n\n${agent.description || 'No description'}\n` +
      `• Status: ${agent.isActive ? 'Active' : 'Paused'}\n• Model: ${agent.model}\n` +
      `• Skills: ${agent.skills.join(', ') || 'none'}\n• Tools: ${agent.tools.join(', ') || 'none'}\n` +
      `• System prompt: ${agent.systemPrompt ? agent.systemPrompt.slice(0, 180) + '...' : '(generated from type + skills)'}`,
      [`Run agent ${agent.name}`, `Delete agent ${agent.name}`, 'List skills'],
      [{ type: 'navigate', label: 'Open Agents', navigateTo: 'agents', targetId: agent.id, id: agent.id }]
    );
  }

  if (/^(delete|remove)\s+agent\s+/.test(lower)) {
    const name = raw.replace(/^(delete|remove)\s+agent\s+/i, '').trim();
    const agent = await findAgent(name);
    if (!agent) return ok(`Agent "${name}" not found.`, ['List agents']);
    await prisma.agent.delete({ where: { id: agent.id } });
    return ok(`🗑️ Deleted agent **${agent.name}**.`, ['List agents']);
  }

  if (/^(activate|enable|start|deactivate|pause|disable|stop)\s+agent\s+/.test(lower)) {
    const active = /^(activate|enable|start)/.test(lower);
    const name = raw.replace(/^(activate|enable|start|deactivate|pause|disable|stop)\s+agent\s+/i, '').trim();
    const agent = await findAgent(name);
    if (!agent) return ok(`Agent "${name}" not found.`, ['List agents']);
    await prisma.agent.update({ where: { id: agent.id }, data: { isActive: active } });
    return ok(`${active ? '🟢 Activated' : '🔴 Paused'} **${agent.name}**.`, ['List agents', `Run agent ${agent.name}`]);
  }

  if (/^(attach|assign|add)\s+skill\s+.+\s+to\s+(agent\s+)?/i.test(lower) || /^(detach|unassign|remove)\s+skill\s+.+\s+from\s+(agent\s+)?/i.test(lower)) {
    const attach = /^(attach|assign|add)/.test(lower);
    const m = raw.match(/^(attach|assign|add|detach|unassign|remove)\s+skill\s+(.+?)\s+(to|from)\s+(?:agent\s+)?(.+)$/i);
    if (!m) return ok('Example: "attach skill code-reviewer to agent Coder"', ['List skills', 'List agents']);
    const resolved = resolveSkill(m[2]);
    if (!resolved) return ok(`Skill "${m[2]}" not found. Use "list skills".`, ['List skills']);
    const agent = await findAgent(m[4]);
    if (!agent) return ok(`Agent "${m[4]}" not found. Use "list agents".`, ['List agents']);
    const skills = attach
      ? Array.from(new Set([...agent.skills, resolved.name]))
      : agent.skills.filter(s => s !== resolved.name && normalizeSkillName(s) !== resolved.name);
    await prisma.agent.update({ where: { id: agent.id }, data: { skills } });
    return ok(`${attach ? '✅ Attached' : '➖ Removed'} skill **${resolved.name}** ${attach ? 'to' : 'from'} **${agent.name}**. Now ${skills.length} skill(s) assigned.`, ['Show agent ' + agent.name, 'List skills']);
  }

  if (/^(run|ask|tell|execute)\s+(agent\s+)?/i.test(lower) && !/^(run|ask|tell|execute)\s+(a\s+)?(test|skill)/.test(lower)) {
    const m = raw.match(/^(?:run(?:\s+agent)?|ask|tell|execute(?:\s+agent)?)\s+(.+?)(?:[:,]\s*|\s+to\s+)(.+)$/i);
    if (m) {
      const agent = await findAgent(m[1]);
      if (!agent) return ok(`Agent "${m[1]}" not found. Use "list agents".`, ['List agents']);
      const task = m[2].trim();
      const chat = await prisma.chat.create({
        data: {
          name: `Jarvis → ${agent.name}`,
          type: 'DIRECT',
          participants: { create: [{ userId, role: 'OWNER' as any }, { agentId: agent.id, role: 'BOT' as any }] },
        },
      });
      await prisma.message.create({ data: { chatId: chat.id, senderId: userId, role: 'USER' as any, content: task } });
      const answer = await agentOrchestrator.processMessage(
        chat.id,
        userId,
        task,
        { [agent.id]: { id: agent.id, name: agent.name, type: agent.type, model: agent.model, systemPrompt: agent.systemPrompt || undefined, config: (agent.config as any) || {}, tools: agent.tools, skills: agent.skills } },
        { forceAgentId: agent.id, preferredModel }
      );
      const text = (answer.messages || []).map((msg: any) => msg.content).join('\n\n') || '(no response)';
      if (answer.messages?.[0]?.content) {
        await prisma.message.create({ data: { chatId: chat.id, agentId: agent.id, role: 'ASSISTANT' as any, content: answer.messages[0].content } });
      }
      return ok(`🤖 **${agent.name}** (${answer.model || agent.model}):\n\n${text}`,
        ['Open chats', `Show agent ${agent.name}`, 'Status'],
        [{ type: 'agent_run', label: 'Open Chat', navigateTo: 'chats', targetId: chat.id, id: agent.id }]);
    }
  }

  // ===== SKILL COMMANDS =====
  if (lower === 'list skills' || lower === 'show skills' || lower === 'all skills') {
    return ok(
      `🧩 **Skills Library (${skillsList.length})**\n\n` +
      skillsList.map(s => `• **${s.name}** — ${s.description}`).join('\n') +
      `\n\nUse "get skill <name>", "create skill <name>", "edit skill <name>", or "delete skill <name>".`,
      ['Create skill my-skill', 'List agents', 'Open skills'],
      [{ type: 'navigate', label: 'Open Skills Library', navigateTo: 'skills' }]
    );
  }

  if (/^(get|show|view|read)\s+skill\s+/.test(lower)) {
    const name = raw.replace(/^(get|show|view|read)\s+skill\s+/i, '').trim();
    const resolved = resolveSkill(name);
    if (!resolved) return ok(`Skill "${name}" not found. Use "list skills".`, ['List skills']);
    return ok(
      `🧩 **${resolved.name}** (${resolved.detail.frontmatter?.category || 'general'})\n\n${resolved.detail.content.slice(0, 900)}${resolved.detail.content.length > 900 ? '...' : ''}`,
      [`Edit skill ${resolved.name}`, `Attach skill ${resolved.name} to agent`, 'List skills'],
      [{ type: 'skill', label: 'Open Skills Library', navigateTo: 'skills', id: resolved.name }]
    );
  }

  if (/^(create|add)\s+skill\s+/.test(lower)) {
    const name = raw.replace(/^(create|add)\s+skill\s+/i, '').trim().split(/\s+with\s+/i)[0];
    const key = normalizeSkillName(name);
    if (!key) return ok('Please specify a skill name. Example: "create skill my-skill".', ['List skills']);
    if (SKILL_DETAILS[key]) return ok(`Skill "${key}" already exists. Use "edit skill ${key}".`, ['List skills']);
    const contentMatch = raw.match(/with\s+(?:content|instructions)\s+(.+)$/i);
    SKILL_DETAILS[key] = {
      content: contentMatch ? contentMatch[1].trim() : `# ${name}\n\nDescribe the steps and rules for this skill.\n\n## Process\n1. Clarify the objective\n2. Execute carefully\n3. Verify the result`,
      frontmatter: { category: 'custom', level: 'beginner', tags: 'custom,jarvis' },
      path: `skills/${key}.md`,
    };
    return ok(`✅ Created skill **${key}**. It is immediately available to all agents.`,
      [`Edit skill ${key}`, 'List skills', 'List agents'],
      [{ type: 'skill_created', label: 'Open Skills', navigateTo: 'skills', id: key }]);
  }

  if (/^(edit|update)\s+skill\s+/.test(lower)) {
    const m = raw.match(/^(?:edit|update)\s+skill\s+([a-z0-9-_]+)(?:\s*(?:with|to|content:)\s*(.+))?$/i);
    if (!m) return ok('Example: "edit skill my-skill with content # My Skill ..."', ['List skills']);
    const resolved = resolveSkill(m[1]);
    if (!resolved) return ok(`Skill "${m[1]}" not found. Use "list skills".`, ['List skills']);
    if (m[2]) resolved.detail.content = m[2].trim();
    else resolved.detail.content += '\n\n## Additional Guidance\nAdded by Jarvis.';
    return ok(`✏️ Updated skill **${resolved.name}**. Agents using it will pick up the new instructions on their next run.`,
      [`Get skill ${resolved.name}`, 'List skills'],
      [{ type: 'skill', label: 'Open Skills', navigateTo: 'skills', id: resolved.name }]);
  }

  if (/^(delete|remove)\s+skill\s+/.test(lower)) {
    const name = raw.replace(/^(delete|remove)\s+skill\s+/i, '').trim();
    const resolved = resolveSkill(name);
    if (!resolved) return ok(`Skill "${name}" not found.`, ['List skills']);
    delete SKILL_DETAILS[resolved.name];
    return ok(`🗑️ Deleted skill **${resolved.name}**.`, ['List skills', 'List agents']);
  }

  // ===== CHAT COMMANDS =====
  if (/^(create|new|start)\s+chat\s+/.test(lower)) {
    const name = raw.replace(/^(create|new|start)\s+chat\s+/i, '').trim() || `Chat ${new Date().toLocaleTimeString()}`;
    const chat = await prisma.chat.create({
      data: { name, type: 'GROUP', participants: { create: [{ userId, role: 'OWNER' as any }] } },
    });
    return ok(`💬 Created chat **${chat.name}**.`, ['Open chats', 'Send message to ' + chat.name],
      [{ type: 'chat_created', label: 'Open Chat', navigateTo: 'chats', targetId: chat.id, id: chat.id }]);
  }

  if (lower === 'list chats' || lower === 'show chats' || lower === 'all chats') {
    const chats = await prisma.chat.findMany({ where: { participants: { some: { userId } } }, orderBy: { updatedAt: 'desc' }, take: 20, include: { _count: { select: { messages: true } } } });
    if (chats.length === 0) return ok('No chats yet. Try "create chat Project X".', ['Create chat Project X']);
    return ok(`💬 **Your Chats (${chats.length}):**\n\n` + chats.map(c => `• **${c.name}** — ${c._count.messages} messages`).join('\n'),
      ['Create chat New Project', 'Open chats'],
      [{ type: 'navigate', label: 'Open Chats', navigateTo: 'chats' }]);
  }

  if (/^(open|show)\s+chat\s+/.test(lower)) {
    const name = raw.replace(/^(open|show)\s+chat\s+/i, '').trim();
    const chat = await findChat(name, userId);
    if (!chat) return ok(`Chat "${name}" not found. Use "list chats".`, ['List chats']);
    return ok(`💬 Opening **${chat.name}**.`, ['List chats'],
      [{ type: 'navigate', label: 'Open ' + chat.name, navigateTo: 'chats', targetId: chat.id, id: chat.id }]);
  }

  if (/^(delete|remove)\s+chat\s+/.test(lower)) {
    const name = raw.replace(/^(delete|remove)\s+chat\s+/i, '').trim();
    const chat = await findChat(name, userId);
    if (!chat) return ok(`Chat "${name}" not found.`, ['List chats']);
    await prisma.chat.delete({ where: { id: chat.id } });
    return ok(`🗑️ Deleted chat **${chat.name}**.`, ['List chats']);
  }

  if (/^send\s+(?:a\s+)?message\s+to\s+.+:\s*.+/i.test(raw)) {
    const m = raw.match(/^send\s+(?:a\s+)?message\s+to\s+(.+?):\s*(.+)$/i);
    if (m) {
      const chat = await findChat(m[1], userId);
      if (!chat) return ok(`Chat "${m[1]}" not found.`, ['List chats']);
      await prisma.message.create({ data: { chatId: chat.id, senderId: userId, role: 'USER' as any, content: m[2].trim() } });
      return ok(`✅ Sent message to **${chat.name}**: "${m[2].trim()}"`, ['Open chats', 'Send another message'],
        [{ type: 'navigate', label: 'Open ' + chat.name, navigateTo: 'chats', targetId: chat.id, id: chat.id }]);
    }
  }

  // ===== ARTIFACT COMMANDS =====
  if (/^(create|new)\s+artifact\s+/.test(lower)) {
    const rest = raw.replace(/^(create|new)\s+artifact\s+/i, '').trim();
    const typeMatch = rest.match(/\btype\s+([a-z]+)/i);
    const type = typeMatch && ARTIFACT_TYPES.includes(typeMatch[1].toUpperCase()) ? typeMatch[1].toUpperCase() : 'DOCUMENT';
    const title = rest.replace(/\btype\s+([a-z]+)/i, '').trim() || `Untitled ${type}`;
    const artifact = await prisma.artifact.create({
      data: { title, type: type as any, creatorId: userId, content: { body: `# ${title}\n\n` } as any },
    });
    return ok(`📄 Created **${type}** artifact **${artifact.title}**.`, ['List artifacts', 'Open artifacts'],
      [{ type: 'artifact_created', label: 'Open Artifact', navigateTo: 'artifacts', targetId: artifact.id, id: artifact.id }]);
  }

  if (lower === 'list artifacts' || lower === 'show artifacts' || lower === 'all artifacts') {
    const artifacts = await prisma.artifact.findMany({ where: { creatorId: userId }, orderBy: { updatedAt: 'desc' }, take: 20 });
    if (artifacts.length === 0) return ok('No artifacts yet. Try "create artifact Launch Plan".', ['Create artifact Launch Plan']);
    return ok(`📄 **Artifacts (${artifacts.length}):**\n\n` + artifacts.map(a => `• **${a.title}** [${a.type}]`).join('\n'),
      ['Create artifact Notes', 'Open artifacts'],
      [{ type: 'navigate', label: 'Open Artifact Studio', navigateTo: 'artifacts' }]);
  }

  if (/^(open|show)\s+artifact\s+/.test(lower)) {
    const name = raw.replace(/^(open|show)\s+artifact\s+/i, '').trim();
    const artifact = await findArtifact(name, userId);
    if (!artifact) return ok(`Artifact "${name}" not found. Use "list artifacts".`, ['List artifacts']);
    return ok(`📄 Opening **${artifact.title}**.`, ['List artifacts'],
      [{ type: 'navigate', label: 'Open ' + artifact.title, navigateTo: 'artifacts', targetId: artifact.id, id: artifact.id }]);
  }

  if (/^(delete|remove)\s+artifact\s+/.test(lower)) {
    const name = raw.replace(/^(delete|remove)\s+artifact\s+/i, '').trim();
    const artifact = await findArtifact(name, userId);
    if (!artifact) return ok(`Artifact "${name}" not found.`, ['List artifacts']);
    await prisma.artifact.delete({ where: { id: artifact.id } });
    return ok(`🗑️ Deleted artifact **${artifact.title}**.`, ['List artifacts']);
  }

  // ===== MEMORY COMMANDS =====
  if (/^remember\s+/.test(lower)) {
    const content = raw.replace(/^remember\s+/i, '').trim();
    const memory = await storeMemory({ userId, type: 'NOTE' as any, content, importance: 0.8, metadata: { source: 'jarvis' } });
    return ok(`🧠 Remembered: "${content}"`, ['Search memory ' + content.slice(0, 25), 'List memories'],
      [{ type: 'memory_created', label: 'Open Second Brain', navigateTo: 'brain', id: memory.id }]);
  }

  if (lower === 'list memories' || lower === 'show memories' || lower === 'all memories') {
    const memories = await prisma.memory.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20 });
    if (memories.length === 0) return ok('Your Second Brain is empty. Try "remember <fact>".', ['Remember I prefer concise answers']);
    return ok(`🧠 **Memories (${memories.length}):**\n\n` + memories.map(m => `• ${m.content.slice(0, 140)}`).join('\n'),
      ['Open Second Brain', 'Search memory'],
      [{ type: 'navigate', label: 'Open Second Brain', navigateTo: 'brain' }]);
  }

  if (/^(search|find|recall)\s+(?:memory|memories|facts?|decisions?)\s*(?:for|about)?\s*/i.test(lower)) {
    const query = raw.replace(/^(search|find|recall)\s+(?:memory|memories|facts?|decisions?)\s*(?:for|about)?\s*/i, '').trim();
    const results = await getRelevantMemories({ userId, query, limit: 8 });
    if (!results || results.length === 0) {
      const fallback = await prisma.memory.findMany({ where: { userId, ...(query ? { content: { contains: query, mode: 'insensitive' as any } } : {}) }, take: 8, orderBy: { createdAt: 'desc' } });
      if (fallback.length === 0) return ok(`No memories found for "${query}". Try "remember <fact>" first.`, ['List memories', 'Open Second Brain']);
      return ok(`🧠 **Memories matching "${query}":**\n\n` + fallback.map(m => `• ${m.content.slice(0, 160)}`).join('\n'), ['Open Second Brain'],
        [{ type: 'navigate', label: 'Open Second Brain', navigateTo: 'brain' }]);
    }
    return ok(`🧠 **Relevant memories for "${query}":**\n\n` + results.map((m: any) => `• ${String(m.content || '').slice(0, 160)}`).join('\n'),
      ['Open Second Brain', 'Remember a new fact'],
      [{ type: 'navigate', label: 'Open Second Brain', navigateTo: 'brain' }]);
  }

  if (/^(forget|delete memory)\s+/.test(lower)) {
    const target = raw.replace(/^(forget|delete memory)\s+/i, '').trim();
    const deleted = await prisma.memory.deleteMany({ where: { userId, id: target } });
    if (deleted.count > 0) return ok(`🗑️ Forgotten memory ${target}.`, ['List memories']);
    const byContent = await prisma.memory.deleteMany({ where: { userId, content: { contains: target, mode: 'insensitive' as any } } });
    return byContent.count > 0
      ? ok(`🗑️ Forgotten ${byContent.count} memory(s) matching "${target}".`, ['List memories'])
      : ok(`No memory found for "${target}".`, ['List memories']);
  }

  // ===== FIRECRAWL / AI TOOLS COMMANDS =====
  const toolCtx = { userId, userName, preferredModel };
  if (lower === 'firecrawl status' || lower === 'check firecrawl' || lower === 'firecrawl') {
    const status = await executeJarvisTool('firecrawl_status', { smoke_test: true }, toolCtx);
    return ok(status.message, ['Open tools', 'Firecrawl search AI agents'], status.actions);
  }

  if (/^(?:firecrawl\s+)?(?:web\s+)?(?:search|find|lookup)\s+(?!memory|memories)/i.test(lower) && !/^(search|find|recall)\s+(?:memory|memories)/.test(lower)) {
    const query = raw.replace(/^(?:firecrawl\s+)?(?:web\s+)?(?:search|find|lookup)\s+/i, '').trim();
    if (query) {
      const outcome = await executeJarvisTool('firecrawl_search', { query, limit: 5 }, toolCtx);
      return ok(`🔎 ${outcome.message}`, ['Open tools', 'Scrape a URL'], outcome.actions);
    }
  }

  if (/^(?:firecrawl\s+)?(?:scrape|read|extract)\s+https?:\/\//i.test(lower)) {
    const url = raw.match(/https?:\/\/\S+/)?.[0];
    if (url) {
      const outcome = await executeJarvisTool('firecrawl_scrape', { url }, toolCtx);
      return ok(`📄 ${outcome.message.slice(0, 2400)}`, ['Open tools', 'Firecrawl status'], outcome.actions);
    }
  }

  if (/^install\s+firecrawl\s+(?:skills?\s+)?(?:on|to|for)?\s*(?:agent\s+)?/i.test(lower)) {
    const agentName = raw.replace(/^install\s+firecrawl\s+(?:skills?\s+)?(?:on|to|for)?\s*(?:agent\s+)?/i, '').trim();
    if (agentName) {
      const outcome = await executeJarvisTool('install_firecrawl_skill', { agent: agentName }, toolCtx);
      return ok(outcome.message, ['List agents', 'Open tools'], outcome.actions);
    }
  }

  // ===== NAVIGATION =====
  const navMatch = lower.match(/^(?:open|go to|navigate to|show me)\s+([a-z]+)/i);
  if (navMatch && NAV_MAP[navMatch[1]]) {
    const nav = NAV_MAP[navMatch[1]];
    return ok(`Opening **${nav.label}**...`, ['Status', 'What can you do?'],
      [{ type: 'navigate', label: 'Open ' + nav.label, navigateTo: nav.view }]);
  }

  // ===== GENERAL AI (uses user's configured provider) =====
  try {
    const ai = await getAIClient(userId, undefined, preferredModel);
    const [agentCount, chatCount, artifactCount, memoryCount] = await Promise.all([
      prisma.agent.count(),
      prisma.chat.count({ where: { participants: { some: { userId } } } }),
      prisma.artifact.count({ where: { creatorId: userId } }),
      prisma.memory.count({ where: { userId } }),
    ]);
    const systemPrompt =
      `You are Jarvis, the full-control AI assistant inside Teamily AI. You have live access to the workspace ` +
      `and can execute commands directly (create/run/delete agents, manage skills, chats, artifacts, memories, navigate). ` +
      `User: ${userName}. Workspace: ${agentCount} agents, ${chatCount} chats, ${artifactCount} artifacts, ${memoryCount} memories, ${skillsList.length} skills. ` +
      `Available skills: ${skillsList.map(s => s.name).join(', ')}. ` +
      `If the user asks you to perform an action, tell them the exact short command to run (e.g. "create agent X type coder") since you can execute it. Keep answers concise and helpful.`;
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      temperature: 0.6,
      max_tokens: 600,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: raw }],
    });
    return ok(completion.choices[0]?.message?.content || 'I could not generate a response.',
      ['Status', 'List agents', 'List skills', 'What can you do?']);
  } catch (err) {
    return ok(
      `I can control your workspace with commands, or answer general questions once you add a provider key in **Settings → AI Providers**.\n\n` +
      `Try: "status", "list agents", "create agent Helper type coder", "list skills", "remember <fact>", or "help".`,
      ['Status', 'List agents', 'List skills', 'Help']
    );
  }
}
