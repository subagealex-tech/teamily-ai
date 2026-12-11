import { prisma } from '@/lib/prisma';
import { getRelevantMemories, storeMemory } from '@/memory/index';
import { executeTool, getAvailableTools } from '@/tools/index';
import { AgentConfig, ToolCall } from './types';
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
    agentConfigs: Record<string, AgentConfig>
  ) {
    // Get active agents in chat
    const participants = await prisma.chatParticipant.findMany({
      where: { chatId, agentId: { not: null } },
      include: { agent: true },
    });

    const activeAgents = participants
      .map(p => p.agent)
      .filter(a => a && a.isActive && agentConfigs[a!.id]);

    if (activeAgents.length === 0) {
      return this.generateDefaultResponse(message);
    }

    // Route to appropriate agent
    const selectedAgent = await this.routeMessage(message, activeAgents, agentConfigs);
    
    if (!selectedAgent) {
      return this.generateDefaultResponse(message);
    }

    // Get relevant memories
    const memories = await getRelevantMemories({
      userId,
      chatId,
      query: message,
      limit: 10,
    });

    // Execute agent
    const response = await this.executeAgent(selectedAgent, agentConfigs[selectedAgent.id], message, memories, chatId);
    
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
      
      if (selectedAgentId === 'none' || !agentConfigs[selectedAgentId]) {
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
    chatId: string
  ): Promise<string> {
    const memoryContext = memories.length > 0 
      ? `\nRelevant memories:\n${memories.map(m => `- ${m.content}`).join('\n')}` 
      : '';

    const systemPrompt = `${config.systemPrompt || 'You are a helpful AI assistant.'}${memoryContext}

Current chat ID: ${chatId}
Your agent ID: ${agent.id}
Your agent type: ${config.type}

Available tools: ${config.tools.join(', ') || 'none'}

When you need to use a tool, respond with a JSON object:
{
  "tool": "tool_name",
  "input": { ... }
}`;

    const model = config.model.startsWith('claude') ? 'claude-3-opus-20240229' : config.model;
    
    try {
      const response = await this.openai.chat.completions.create({
        model: model.startsWith('claude') ? 'gpt-4-turbo' : model,
        temperature: config.temperature || 0.7,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
        ],
      });

      const content = response.choices[0].message.content || '';
      
      // Check for tool calls
      const toolCalls = this.parseToolCalls(content);
      
      if (toolCalls.length > 0) {
        const toolResults = await this.executeTools(toolCalls, chatId, agent.id);
        
        // Follow up with tool results
        const followUpResponse = await this.openai.chat.completions.create({
          model: model.startsWith('claude') ? 'gpt-4-turbo' : model,
          temperature: config.temperature || 0.7,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: message },
            { role: 'assistant', content },
            { role: 'tool', content: JSON.stringify(toolResults), tool_call_id: toolCalls[0].id, name: toolCalls[0].tool },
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
            triggerType: 'MESSAGE',
            input: { tool: toolCall.tool, input: toolCall.input },
            output: result,
            status: 'COMPLETED',
          },
        });

        results.push({ tool: toolCall.tool, result });
      } catch (error) {
        await prisma.agentExecution.create({
          data: {
            agentId,
            chatId,
            triggerType: 'MESSAGE',
            input: { tool: toolCall.tool, input: toolCall.input },
            error: error instanceof Error ? error.message : 'Unknown error',
            status: 'FAILED',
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
          accessLevel: 'CHAT',
          tags: [],
        });
      }
    } catch (error) {
      console.error('Error storing memory:', error);
    }
  }

  private async generateDefaultResponse(message: string): Promise<any> {
    const response = await this.openai.chat.completions.create({
      model: 'gpt-4-turbo',
      temperature: 0.7,
      messages: [
        { role: 'system', content: 'You are a helpful AI assistant in a group chat. Respond naturally to the user.' },
        { role: 'user', content: message },
      ],
    });

    return {
      messages: [{ role: 'assistant', content: response.choices[0].message.content }],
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