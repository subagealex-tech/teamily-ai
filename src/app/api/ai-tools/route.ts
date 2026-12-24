import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getFirecrawlStatus, runAITool, summarizeToolOutput, AIToolRunResult } from '@/lib/firecrawl';
import { AI_TOOL_CATALOG, FUTURES_ROADMAP, EXPERIMENTAL_FLAGS } from '@/lib/ai-tools-catalog';
import { FIRECRAWL_SKILL_LIST } from '@/lib/firecrawl-skills';
import { resolveSkill } from '@/lib/skills-data';
import { toolRegistry } from '@/tools/index';
import { agentOrchestrator } from '@/orchestrator';
import { storeMemory } from '@/memory/index';

export const dynamic = 'force-dynamic';

async function logRun(
  userId: string,
  tool: string,
  provider: string,
  input: unknown,
  result: AIToolRunResult,
  source = 'web'
) {
  try {
    await prisma.toolRun.create({
      data: {
        userId,
        tool,
        provider,
        input: (input ?? {}) as any,
        output: result.data === undefined ? undefined : (result.data as any),
        error: result.error ?? null,
        status: result.success ? 'SUCCESS' : 'FAILED',
        durationMs: result.durationMs || 0,
        source,
      },
    });
  } catch (err) {
    console.warn('Could not log tool run:', err instanceof Error ? err.message : err);
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const [status, runs, agents] = await Promise.all([
      getFirecrawlStatus(user.id),
      prisma.toolRun.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 40 }),
      prisma.agent.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, name: true, type: true, description: true, skills: true, tools: true, isActive: true, model: true } }),
    ]);

    const registryTools = toolRegistry.getAll().map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));

    return NextResponse.json({
      status,
      catalog: AI_TOOL_CATALOG,
      registryTools,
      skills: FIRECRAWL_SKILL_LIST,
      runs,
      agents,
      futures: FUTURES_ROADMAP,
      flags: EXPERIMENTAL_FLAGS,
      counts: { catalog: AI_TOOL_CATALOG.length, registry: registryTools.length, skills: FIRECRAWL_SKILL_LIST.length },
    });
  } catch (error) {
    console.error('AI Tools GET error:', error);
    return NextResponse.json({ error: 'Failed to load AI tools' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const action = String(body.action || 'run');

    // ---- Execute a tool ----
    if (action === 'run' || action === 'smoke_test') {
      const tool = action === 'smoke_test' ? 'smoke_test' : String(body.tool || '');
      const rawInput: Record<string, any> = body.input && typeof body.input === 'object' ? body.input : {};
      const input = { ...rawInput };

      // Normalize comma-separated formats / urls from the dynamic form
      if (typeof input.formats === 'string') {
        input.formats = String(input.formats).split(',').map(s => s.trim()).filter(Boolean);
      }
      if (typeof input.urls === 'string') {
        input.urls = String(input.urls).split(',').map(s => s.trim()).filter(Boolean);
      }
      if (input.file && typeof input.file === 'object') {
        const file = input.file as { name?: string; base64?: string };
        input.filename = file.name || 'document.pdf';
        input.fileBase64 = file.base64 || '';
        delete input.file;
      }
      // Remove empty optional fields to keep Firecrawl payloads clean
      for (const [k, v] of Object.entries(input)) {
        if (v === '' || v === undefined || v === null) delete input[k];
      }

      const catalogIds = new Set(AI_TOOL_CATALOG.map(t => t.id));
      let result: AIToolRunResult;
      if (catalogIds.has(tool) || tool === 'smoke_test') {
        result = await runAITool(tool, input, user.id);
      } else if (toolRegistry.get(tool)) {
        const started = Date.now();
        const executed = await toolRegistry.execute(tool, input, {
          chatId: 'ai-tools',
          agentId: 'ai-tools',
          userId: user.id,
        });
        result = {
          success: executed.success,
          tool,
          provider: (executed.metadata?.provider as any) || 'built-in',
          data: executed.data ?? null,
          error: executed.error,
          durationMs: Date.now() - started,
        };
      } else {
        return NextResponse.json({ error: `Unknown tool "${tool}"` }, { status: 400 });
      }

      await logRun(user.id, tool, result.provider, sanitizeInput(input), result, body.source || 'web');
      return NextResponse.json({ result });
    }

    // ---- Delegate a grounded task to an AI agent ----
    if (action === 'ask_agent') {
      const agentId = String(body.agentId || '');
      const agent = agentId ? await prisma.agent.findUnique({ where: { id: agentId } }) : null;
      if (!agent) return NextResponse.json({ error: 'Select an existing agent' }, { status: 400 });

      let toolContext = typeof body.context === 'string' ? body.context : '';
      let lastResult: AIToolRunResult | null = null;
      if (body.tool) {
        lastResult = await runAITool(String(body.tool), body.input || {}, user.id);
        await logRun(user.id, String(body.tool), lastResult.provider, sanitizeInput(body.input || {}), lastResult, 'agent');
        toolContext = lastResult.success
          ? summarizeToolOutput(lastResult)
          : `Tool failed: ${lastResult.error}`;
      }

      const prompt = String(body.prompt || '').trim();
      if (!prompt) return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });

      const fullPrompt = toolContext
        ? `${prompt}\n\n=== LIVE TOOL OUTPUT (ground truth — cite these sources, do not invent data) ===\n${toolContext}`
        : prompt;

      const resolvedSkills = Array.from(new Set(agent.skills.map(s => resolveSkill(s)?.name).filter(Boolean) as string[]));
      if (!resolvedSkills.includes('firecrawl-build')) resolvedSkills.push('firecrawl-build');

      const chat = await prisma.chat.create({
        data: {
          name: `AI Tools → ${agent.name}`,
          type: 'DIRECT',
          participants: {
            create: [
              { userId: user.id, role: 'OWNER' as any },
              { agentId: agent.id, role: 'BOT' as any },
            ],
          },
        },
      });
      await prisma.message.create({ data: { chatId: chat.id, senderId: user.id, role: 'USER' as any, content: fullPrompt.slice(0, 20_000) } });

      const outcome = await agentOrchestrator.processMessage(
        chat.id,
        user.id,
        fullPrompt,
        {
          [agent.id]: {
            id: agent.id,
            name: agent.name,
            type: agent.type,
            model: agent.model,
            systemPrompt: agent.systemPrompt || undefined,
            config: (agent.config as any) || {},
            tools: Array.from(new Set([...agent.tools, 'firecrawl_search', 'firecrawl_scrape'])),
            skills: resolvedSkills,
          },
        },
        { forceAgentId: agent.id }
      );

      const answer = (outcome.messages || []).map((m: any) => m.content).join('\n\n') || '(no response)';
      if (answer) {
        await prisma.message.create({ data: { chatId: chat.id, agentId: agent.id, role: 'ASSISTANT' as any, content: answer } });
      }

      return NextResponse.json({
        response: answer,
        chatId: chat.id,
        agent: { id: agent.id, name: agent.name, type: agent.type, skills: resolvedSkills },
        model: outcome.model,
        provider: outcome.provider,
        toolResult: lastResult,
      });
    }

    // ---- Install Firecrawl skills / tools onto an agent ----
    if (action === 'install_skills') {
      const agentId = String(body.agentId || '');
      const agent = await prisma.agent.findUnique({ where: { id: agentId } });
      if (!agent) return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
      const skillNames = FIRECRAWL_SKILL_LIST.map(s => s.name);
      const toolsToAdd = ['firecrawl_search', 'firecrawl_scrape', 'firecrawl_map'];
      const updated = await prisma.agent.update({
        where: { id: agent.id },
        data: {
          skills: Array.from(new Set([...agent.skills, ...skillNames])),
          tools: Array.from(new Set([...agent.tools, ...toolsToAdd])),
        },
      });
      return NextResponse.json({
        agent: updated,
        message: `Installed ${skillNames.length} Firecrawl build skills and ${toolsToAdd.length} tools on "${updated.name}".`,
      });
    }

    // ---- Save result to Artifact Studio ----
    if (action === 'save_artifact') {
      const title = String(body.title || 'AI Tool Result').trim();
      const content = typeof body.content === 'string' ? body.content : JSON.stringify(body.content ?? {}, null, 2);
      const type = ['DOCUMENT', 'CODE', 'NOTE', 'WEBPAGE'].includes(String(body.type)) ? String(body.type) : 'DOCUMENT';
      const artifact = await prisma.artifact.create({
        data: { title, type: type as any, creatorId: user.id, content: { body: content } as any },
      });
      return NextResponse.json({ artifact, message: `Saved "${title}" to Artifact Studio.` });
    }

    // ---- Save insight to Second Brain ----
    if (action === 'save_memory') {
      const content = String(body.content || '').trim().slice(0, 2000);
      if (!content) return NextResponse.json({ error: 'Content is required' }, { status: 400 });
      const memory = await storeMemory({ userId: user.id, type: 'NOTE' as any, content, importance: 0.75, metadata: { source: 'ai-tools' } });
      return NextResponse.json({ memory, message: 'Saved to Second Brain.' });
    }

    // ---- Clear history ----
    if (action === 'clear_history') {
      const deleted = await prisma.toolRun.deleteMany({ where: { userId: user.id } });
      return NextResponse.json({ success: true, deleted: deleted.count });
    }

    return NextResponse.json({ error: `Unknown action "${action}"` }, { status: 400 });
  } catch (error) {
    console.error('AI Tools POST error:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}

function sanitizeInput(input: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (k === 'fileBase64' || k === 'base64') {
      clean[k] = '[binary omitted]';
    } else if (typeof v === 'string' && v.length > 4000) {
      clean[k] = v.slice(0, 4000) + '…';
    } else {
      clean[k] = v;
    }
  }
  return clean;
}
