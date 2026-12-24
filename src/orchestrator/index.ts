import { prisma } from '@/lib/prisma';
import { getRelevantMemories, storeMemory } from '@/memory/index';
import { executeTool, getAvailableTools } from '@/tools/index';
import { AgentConfig, ToolCall } from './types';
import { AGENT_PROMPT_TEMPLATES, generateSystemPrompt, getAgentPromptTemplate } from '@/lib/agent-prompts';
import { getSkillContent, resolveSkill } from '@/lib/skills-data';
import { getAIClient, AIClient } from '@/lib/ai-client';

interface Message {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

class AgentOrchestrator {
  private anthropic: any;

  async processMessage(
    chatId: string,
    userId: string,
    message: string,
    agentConfigs: Record<string, AgentConfig>,
    options?: { onToken?: (token: string) => void; forceAgentId?: string; preferredModel?: string }
  ) {
    let ai: AIClient;
    try {
      ai = await getAIClient(userId, undefined, options?.preferredModel);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI provider not configured';
      options?.onToken?.(msg);
      return { messages: [{ role: 'assistant' as const, content: msg }], agent: 'none', model: 'none', provider: 'none' };
    }

    // Get active agents in chat
    const participants = await prisma.chatParticipant.findMany({
      where: { chatId, agentId: { not: null } },
      include: { agent: true },
    });

    const activeAgents = participants
      .map(p => p.agent)
      .filter(a => a && a.isActive && agentConfigs[a!.id]);

    let selectedAgent: any = null;
    if (options?.forceAgentId && agentConfigs[options.forceAgentId]) {
      selectedAgent = activeAgents.find((a: any) => a.id === options.forceAgentId) || { ...agentConfigs[options.forceAgentId], id: options.forceAgentId };
    } else if (activeAgents.length === 0) {
      // Fallback: if caller passed a single agent config directly, use it
      const direct = Object.values(agentConfigs);
      if (direct.length === 1) {
        selectedAgent = { ...(direct[0] as any) };
      } else {
        return this.generateDefaultResponse(message, ai, options?.onToken);
      }
    } else {
      // Route to appropriate agent
      selectedAgent = await this.routeMessage(message, activeAgents, agentConfigs, ai);
    }

    if (!selectedAgent) {
      const direct = Object.values(agentConfigs);
      if (direct.length === 1) selectedAgent = { id: (direct[0] as any).id, ...(direct[0] as any) };
      else return this.generateDefaultResponse(message, ai, options?.onToken);
    }

    // Get relevant memories
    const memories = await getRelevantMemories({
      userId,
      chatId,
      query: message,
      limit: 10,
    });

    // Execute agent with execution tracking
    const config = agentConfigs[selectedAgent.id] || (Object.values(agentConfigs)[0] as AgentConfig);
    let execution: { id: string } | null = null;
    try {
      execution = await prisma.agentExecution.create({
        data: {
          agentId: selectedAgent.id,
          chatId,
          triggerType: 'MANUAL' as any,
          input: { message, skills: config.skills || [], tools: config.tools || [], chatId } as any,
          status: 'RUNNING' as any,
        },
        select: { id: true },
      });
    } catch (e) {
      console.error('Could not create execution record:', e);
    }

    let response: string;
    try {
      response = await this.executeAgent(selectedAgent, config, message, memories, chatId, ai, options?.onToken, userId);
      if (execution) {
        await prisma.agentExecution.update({
          where: { id: execution.id },
          data: {
            status: 'COMPLETED' as any,
            output: { content: response.slice(0, 4000), model: ai.model, provider: ai.provider } as any,
            completedAt: new Date(),
          },
        }).catch(() => {});
      }
    } catch (err) {
      if (execution) {
        await prisma.agentExecution.update({
          where: { id: execution.id },
          data: {
            status: 'FAILED' as any,
            error: err instanceof Error ? err.message : String(err),
            completedAt: new Date(),
          },
        }).catch(() => {});
      }
      throw err;
    }

    // Store memory
    await this.extractAndStoreMemory(chatId, userId, selectedAgent.id, response, ai);

    return {
      messages: [{ role: 'assistant', content: response }],
      agent: selectedAgent.id,
      model: ai.model,
      provider: ai.provider,
      executionId: execution?.id,
    };
  }

  private async routeMessage(
    message: string, 
    activeAgents: any[], 
    agentConfigs: Record<string, AgentConfig>,
    ai: AIClient
  ): Promise<any | null> {
    if (activeAgents.length === 1) {
      return activeAgents[0];
    }

    const agentDescriptions = activeAgents.map(a => 
      `- ${a!.name} (${a!.type}): ${a!.description || 'No description'}`
    ).join('\n');

    const routerPrompt = `You are a router that decides which agent should handle the user's message.
Available agents:
${agentDescriptions}

User message: "${message}"

Respond with ONLY the agent ID that should handle this message, or "none" if no agent should respond.`;

    try {
      const response = await ai.client.chat.completions.create({
        model: ai.model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: routerPrompt },
          { role: 'user', content: message },
        ],
      });

      const selectedAgentId = response.choices[0].message.content?.trim();
      
      if (!selectedAgentId || selectedAgentId === 'none' || !agentConfigs[selectedAgentId]) {
        return null;
      }

      return activeAgents.find(a => a.id === selectedAgentId) || activeAgents[0];
    } catch (error) {
      console.error('Routing error:', error);
      return activeAgents[0];
    }
  }

  private async executeAgent(
    agent: any,
    config: AgentConfig,
    message: string,
    memories: any[],
    chatId: string,
    ai: AIClient,
    onToken?: (token: string) => void,
    userId?: string
  ): Promise<string> {
    const memoryContext = memories.length > 0 
      ? `\nRelevant memories:\n${memories.map(m => `- ${m.content}`).join('\n')}` 
      : '';

    // Resolve and inject the real instructions of skills assigned to this agent
    const agentSkills: string[] = (agent.skills || config.tools || [])
      .map((s: string) => resolveSkill(s)?.name)
      .filter(Boolean) as string[];
    const skillsContext = getSkillContent(agentSkills);

    // Build system prompt using template if agent has a type
    const template = getAgentPromptTemplate(config.type);
    let systemPrompt: string;
    if (template && agent.type !== 'CUSTOM') {
      systemPrompt = generateSystemPrompt(template, {
        skills: agentSkills,
        tools: config.tools || [],
        agentName: agent.name,
      });
    } else {
      systemPrompt = config.systemPrompt || 'You are a helpful AI assistant.';
    }

    systemPrompt += `${memoryContext}${skillsContext}

Current chat ID: ${chatId}
Your agent ID: ${agent.id}
Your agent type: ${config.type}

Available tools: ${config.tools.join(', ') || 'none'}

When you need to use a tool, respond with a JSON object:
{
  "tool": "tool_name",
  "input": { ... }
}`;

    const model = ai.model;
    
    try {
      let content = '';
      if (onToken) {
        const stream = await ai.client.chat.completions.create({
          model,
          temperature: (config as any).temperature || 0.7,
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
        });
        for await (const chunk of stream as any) {
          const delta = chunk.choices?.[0]?.delta?.content || '';
          if (delta) {
            content += delta;
            onToken(delta);
          }
        }
      } else {
        const response = await ai.client.chat.completions.create({
          model,
          temperature: (config as any).temperature || 0.7,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
          ],
        });
        content = response.choices[0].message.content || '';
      }
      
      // Check for tool calls
      const toolCalls = this.parseToolCalls(content);
      
      if (toolCalls.length > 0) {
        const toolResults = await this.executeTools(toolCalls, chatId, agent.id, userId);
        
        // Follow up with tool results
        if (onToken) {
          const stream = await ai.client.chat.completions.create({
            model,
            temperature: (config as any).temperature || 0.7,
            stream: true,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: message },
              { role: 'assistant', content },
              { role: 'user', content: `Tool results:\n${JSON.stringify(toolResults)}\n\nUse these results to answer the user's request.` },
            ],
          });
          let final = '';
          for await (const chunk of stream as any) {
            const delta = chunk.choices?.[0]?.delta?.content || '';
            if (delta) { final += delta; onToken(delta); }
          }
          return final;
        }
        const followUpResponse = await ai.client.chat.completions.create({
          model,
          temperature: (config as any).temperature || 0.7,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
            { role: 'assistant', content },
            { role: 'user', content: `Tool results:\n${JSON.stringify(toolResults)}\n\nUse these results to answer the user's request.` },
          ],
        });

        return followUpResponse.choices[0].message.content || '';
      }

      return content;
    } catch (error) {
      console.error('Agent execution error:', error);
      return `I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}`;
    }
  }

  private async executeTools(
    toolCalls: ToolCall[],
    chatId: string,
    agentId: string,
    userId?: string
  ): Promise<any[]> {
    const results = [];

    for (const toolCall of toolCalls) {
      try {
        const result = await executeTool(toolCall.tool, toolCall.input, {
          chatId,
          agentId,
          userId,
        });
        
        await prisma.agentExecution.create({
          data: {
            agentId,
            chatId,
            triggerType: 'MESSAGE' as any,
            input: { tool: toolCall.tool, input: toolCall.input } as any,
            output: result as any,
            status: 'COMPLETED' as any,
          },
        });

        results.push({ tool: toolCall.tool, result });
      } catch (error) {
        await prisma.agentExecution.create({
          data: {
            agentId,
            chatId,
            triggerType: 'MESSAGE' as any,
            input: { tool: toolCall.tool, input: toolCall.input } as any,
            error: error instanceof Error ? error.message : 'Unknown error',
            status: 'FAILED' as any,
          },
        });

        results.push({ tool: toolCall.tool, error: error instanceof Error ? error.message : 'Unknown error' });
      }
    }

    return results;
  }

  private async extractAndStoreMemory(
    chatId: string,
    userId: string,
    agentId: string,
    response: string,
    ai: AIClient
  ) {
    const memoryPrompt = `Extract key facts, decisions, preferences, or important information from this assistant response that should be remembered for future conversations. Return as a JSON array of memory objects with type, content, and importance (0-1).

Response: "${response}"`;

    try {
      const extractionResponse = await ai.client.chat.completions.create({
        model: ai.model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: memoryPrompt },
        ],
      });

      const memories = JSON.parse(extractionResponse.choices[0].message.content || '[]');
      
      for (const memory of memories) {
        await storeMemory({
          userId,
          chatId,
          agentId,
          type: memory.type,
          content: memory.content,
          importance: memory.importance || 0.5,
          accessLevel: 'CHAT' as any,
          tags: [],
        });
      }
    } catch (error) {
      console.error('Error storing memory:', error);
    }
  }

  private async generateDefaultResponse(message: string, ai: AIClient, onToken?: (token: string) => void): Promise<any> {
    let content = '';
    if (onToken) {
      const stream = await ai.client.chat.completions.create({
        model: ai.model,
        temperature: 0.7,
        stream: true,
        messages: [
          { role: 'system', content: 'You are a helpful AI assistant in a group chat. Respond naturally to the user.' },
          { role: 'user', content: message },
        ],
      });
      for await (const chunk of stream as any) {
        const delta = chunk.choices?.[0]?.delta?.content || '';
        if (delta) { content += delta; onToken(delta); }
      }
    } else {
      const response = await ai.client.chat.completions.create({
        model: ai.model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: 'You are a helpful AI assistant in a group chat. Respond naturally to the user.' },
          { role: 'user', content: message },
        ],
      });
      content = response.choices[0].message.content || '';
    }

    return {
      messages: [{ role: 'assistant', content }],
      agent: 'default',
      model: ai.model,
      provider: ai.provider,
    };
  }

  private parseToolCalls(content: string): ToolCall[] {
    const toolCalls: ToolCall[] = [];
    
    const jsonMatches = content.match(/\{[\s\S]*"tool"[\s\S]*\}/g);
    if (jsonMatches) {
      for (const match of jsonMatches) {
        try {
          const parsed = JSON.parse(match);
          if (parsed.tool && parsed.input) {
            toolCalls.push({
              id: `tool_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              tool: parsed.tool,
              input: parsed.input,
            });
          }
        } catch {
          // Ignore parse errors
        }
      }
    }

    return toolCalls;
  }
}

export const agentOrchestrator = new AgentOrchestrator();