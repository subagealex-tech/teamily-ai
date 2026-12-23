import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getAgentPromptTemplate, generateSystemPrompt } from '@/lib/agent-prompts';

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const isActive = searchParams.get('isActive');

    const agents = await prisma.agent.findMany({
      where: {
        ...(type && { type: type as any }),
        ...(isActive !== null && { isActive: isActive === 'true' }),
      },
      include: { _count: { select: { executions: true, messages: true, participations: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(agents);
  } catch (error) {
    console.error('Error fetching agents:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, description, type, model, systemPrompt, config, tools, skills, isActive } = body;

    if (!name || !type) {
      return NextResponse.json({ error: 'Name and type are required' }, { status: 400 });
    }

    // Generate system prompt from template if not provided
    let finalSystemPrompt = systemPrompt;
    if (!finalSystemPrompt) {
      const template = getAgentPromptTemplate(type);
      if (template) {
        finalSystemPrompt = generateSystemPrompt(template, {
          skills: skills || template.defaultSkills,
          tools: tools || template.defaultTools,
        });
      }
    }

    const agent = await prisma.agent.create({
      data: {
        name,
        description,
        type,
        model: model || 'gpt-4-turbo',
        systemPrompt: finalSystemPrompt,
        config: config || {},
        tools: tools || [],
        skills: skills || [],
        isActive: isActive !== false,
      },
    });

    return NextResponse.json(agent, { status: 201 });
  } catch (error) {
    console.error('Error creating agent:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Agent ID is required' }, { status: 400 });
    }

    const body = await request.json();
    const { name, description, type, model, systemPrompt, config, tools, skills, isActive } = body;

    const existing = await prisma.agent.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
    }

    // Regenerate system prompt if type or skills changed and no custom prompt provided
    let finalSystemPrompt = systemPrompt;
    if (!finalSystemPrompt && (type || skills)) {
      const template = getAgentPromptTemplate(type || existing.type);
      if (template) {
        finalSystemPrompt = generateSystemPrompt(template, {
          skills: skills || existing.skills || template.defaultSkills,
          tools: tools || existing.tools || template.defaultTools,
        });
      }
    }

    const agent = await prisma.agent.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(model !== undefined && { model }),
        ...(finalSystemPrompt !== undefined && { systemPrompt: finalSystemPrompt }),
        ...(config !== undefined && { config }),
        ...(tools !== undefined && { tools }),
        ...(skills !== undefined && { skills }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return NextResponse.json(agent);
  } catch (error) {
    console.error('Error updating agent:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Agent ID is required' }, { status: 400 });
    }

    const existing = await prisma.agent.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
    }

    await prisma.agent.delete({ where: { id } });

    return NextResponse.json({ success: true, deleted: id });
  } catch (error) {
    console.error('Error deleting agent:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}