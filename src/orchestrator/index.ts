import { prisma } from '@/lib/prisma';
import { getRelevantMemories, storeMemory } from '@/memory/index';
import { executeTool, getAvailableTools } from '@/tools/index';
import { AgentConfig, ToolCall } from './types';
import { AGENT_PROMPT_TEMPLATES, generateSystemPrompt, getAgentPromptTemplate } from '@/lib/agent-prompts';
import OpenAI from 'openai';

interface Message {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

class AgentOrchestrator {
  private openai: OpenAI;
  private anthropic: any;

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async processMessage(
    chatId: string,
    userId: string,
    message: string,
    agentConfigs: Record<string, AgentConfig>,
    options?: { onToken?: (token: string) => void; forceAgentId?: string }
  ) {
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
        return this.generateDefaultResponse(message, options?.onToken);
      }
    } else {
      // Route to appropriate agent
      selectedAgent = await this.routeMessage(message, activeAgents, agentConfigs);
    }

    if (!selectedAgent) {
      const direct = Object.values(agentConfigs);
      if (direct.length === 1) selectedAgent = { id: (direct[0] as any).id, ...(direct[0] as any) };
      else return this.generateDefaultResponse(message, options?.onToken);
    }

    // Get relevant memories
    const memories = await getRelevantMemories({
      userId,
      chatId,
      query: message,
      limit: 10,
    });

    // Execute agent
    const config = agentConfigs[selectedAgent.id] || (Object.values(agentConfigs)[0] as AgentConfig);
    const response = await this.executeAgent(selectedAgent, config, message, memories, chatId, options?.onToken);
    
    // Store memory
    await this.extractAndStoreMemory(chatId, userId, selectedAgent.id, response);

    return {
      messages: [{ role: 'assistant', content: response }],
      agent: selectedAgent.id,
    };
  }

  private async routeMessage(
    message: string, 
    activeAgents: any[], 
    agentConfigs: Record<string, AgentConfig>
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
      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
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
    onToken?: (token: string) => void
  ): Promise<string> {
    const memoryContext = memories.length > 0 
      ? `\nRelevant memories:\n${memories.map(m => `- ${m.content}`).join('\n')}` 
      : '';

    // Fetch skills assigned to this agent
    const agentSkills: string[] = agent.skills || config.tools || [];
    let skillsContext = '';
    if (agentSkills.length > 0) {
      skillsContext = `\n\n# Assigned Skills\nYou have access to the following skills: ${agentSkills.join(', ')}.\n`;
      skillsContext += 'Use these skills when relevant to the task. Each skill provides specialized capabilities that you can invoke.\n';
    }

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

    const requestedModel = config.model || 'gpt-4o';
    const model = requestedModel.startsWith('claude') ? 'gpt-4o' : requestedModel;
    
    try {
      let content = '';
      if (onToken) {
        const stream = await this.openai.chat.completions.create({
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
        const response = await this.openai.chat.completions.create({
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
        const toolResults = await this.executeTools(toolCalls, chatId, agent.id);
        
        // Follow up with tool results
        if (onToken) {
          const stream = await this.openai.chat.completions.create({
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
        const followUpResponse = await this.openai.chat.completions.create({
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
    agentId: string
  ): Promise<any[]> {
    const results = [];

    for (const toolCall of toolCalls) {
      try {
        const result = await executeTool(toolCall.tool, toolCall.input, {
          chatId,
          agentId,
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
    response: string
  ) {
    const memoryPrompt = `Extract key facts, decisions, preferences, or important information from this assistant response that should be remembered for future conversations. Return as a JSON array of memory objects with type, content, and importance (0-1).

Response: "${response}"`;

    try {
      const extractionResponse = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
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

  private async generateDefaultResponse(message: string, onToken?: (token: string) => void): Promise<any> {
    let content = '';
    if (onToken) {
      const stream = await this.openai.chat.completions.create({
        model: 'gpt-4o',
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
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o',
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