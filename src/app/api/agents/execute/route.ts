import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { agentOrchestrator } from '@/orchestrator';

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { agentId, message, chatId, stream } = body;

    if (!agentId || !message) {
      return Response.json({ error: 'Agent ID and message are required' }, { status: 400 });
    }

    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
    });

    if (!agent) {
      return Response.json({ error: 'Agent not found' }, { status: 404 });
    }

    if (!agent.isActive) {
      return Response.json({ error: 'Agent is not active' }, { status: 400 });
    }

    // Get or create a chat for this agent interaction
    let targetChatId = chatId as string | undefined;
    if (!targetChatId) {
      const chat = await prisma.chat.create({
        data: {
          name: `Chat with ${agent.name}`,
          type: 'DIRECT',
          participants: {
            create: [
              { userId: user.id, role: 'OWNER' as any },
              { agentId, role: 'BOT' as any },
            ],
          },
        },
      });
      targetChatId = chat.id;
    }

    // Save the user message first
    const savedUserMessage = await prisma.message.create({
      data: {
        chatId: targetChatId,
        senderId: user.id,
        role: 'USER' as any,
        content: message,
        contentType: 'TEXT' as any,
        ...(body.replyToId ? { replyToId: body.replyToId } : {}),
      },
    });

    const agentConfigs: Record<string, any> = {
      [agent.id]: {
        id: agent.id,
        name: agent.name,
        type: agent.type,
        model: agent.model,
        systemPrompt: agent.systemPrompt,
        config: agent.config,
        tools: agent.tools || [],
        skills: (agent as any).skills || [],
      },
    };

    const wantsStream = !!stream || (request.headers.get('accept') || '').includes('text/event-stream');

    if (wantsStream) {
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          let fullText = '';
          try {
            const result = await agentOrchestrator.processMessage(
              targetChatId!,
              user.id,
              message,
              agentConfigs,
              {
                forceAgentId: agent.id,
                onToken: (token) => {
                  fullText += token;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'token', token })}\n\n`));
                },
                preferredModel: request.headers.get('x-ai-model') || undefined,
              }
            );

            // Prefer the orchestrator's clean final response (excludes raw tool-call JSON streamed mid-turn)
            const returnedText = (result.messages || []).find((m: any) => m.role === 'assistant' && m.content)?.content;
            const finalText = (returnedText || fullText || result.messages?.[0]?.content || '') as string;
            let savedAssistantId: string | undefined;
            if (finalText) {
              const savedAssistant = await prisma.message.create({
                data: {
                  chatId: targetChatId!,
                  agentId,
                  role: 'ASSISTANT' as any,
                  content: finalText,
                  contentType: 'TEXT' as any,
                },
              });
              savedAssistantId = savedAssistant.id;
              await prisma.chat.update({
                where: { id: targetChatId! },
                data: { updatedAt: new Date() },
              }).catch(() => {});
            }

            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', chatId: targetChatId, agentId, messageId: savedAssistantId, userMessageId: savedUserMessage.id, content: finalText, model: result.model, provider: result.provider })}\n\n`));
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Execution failed';
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', error: msg })}\n\n`));
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readable, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const result = await agentOrchestrator.processMessage(
      targetChatId,
      user.id,
      message,
      agentConfigs,
      { forceAgentId: agent.id, preferredModel: request.headers.get('x-ai-model') || undefined }
    );

    let savedAssistantId: string | undefined;
    if (result.messages) {
      for (const msg of result.messages) {
        const created = await prisma.message.create({
          data: {
            chatId: targetChatId!,
            agentId: result.agent === 'default' ? undefined : agentId,
            role: (msg.role as any) || 'ASSISTANT',
            content: msg.content || '',
            contentType: 'TEXT' as any,
          },
        });
        if (!savedAssistantId) savedAssistantId = created.id;
      }
    }

    return Response.json({
      chatId: targetChatId,
      agentId,
      userMessageId: savedUserMessage.id,
      messageId: savedAssistantId,
      messages: result.messages,
      agent: result.agent,
    });
  } catch (error) {
    console.error('Agent execution error:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
