import { prisma } from '@/lib/prisma';
import { generateEmbedding } from '@/lib/embeddings';
import { MemoryType, AccessLevel } from '@/types';

export interface MemoryInput {
  userId?: string;
  teamId?: string;
  chatId?: string;
  messageId?: string;
  agentId?: string;
  type: MemoryType;
  content: string;
  metadata?: Record<string, unknown>;
  importance?: number;
  accessLevel?: AccessLevel;
  tags?: string[];
  expiresAt?: Date;
}

export interface MemoryQuery {
  userId?: string;
  teamId?: string;
  chatId?: string;
  agentId?: string;
  type?: MemoryType;
  query?: string;
  limit?: number;
  accessLevel?: AccessLevel[];
}

export async function storeMemory(input: MemoryInput) {
  const embedding = await generateEmbedding(input.content);

  const memory = await prisma.memory.create({
    data: {
      userId: input.userId,
      teamId: input.teamId,
      chatId: input.chatId,
      messageId: input.messageId,
      agentId: input.agentId,
      type: input.type,
      content: input.content,
      embedding: embedding as any,
      metadata: input.metadata || {},
      importance: input.importance || 0.5,
      accessLevel: input.accessLevel || 'PRIVATE',
      tags: input.tags || [],
      expiresAt: input.expiresAt,
    },
  });

  return memory;
}

export async function getRelevantMemories(query: MemoryQuery) {
  const {
    userId,
    teamId,
    chatId,
    agentId,
    type,
    query: searchQuery,
    limit = 10,
    accessLevel = ['PRIVATE', 'TEAM', 'CHAT', 'PUBLIC'],
  } = query;

  const where: Record<string, unknown> = {
    OR: [
      { userId },
      { teamId: { in: teamId ? [teamId] : undefined } },
      { chatId },
      { agentId },
      { accessLevel: { in: accessLevel } },
    ].filter(cond => {
      const key = Object.keys(cond)[0];
      return cond[key] !== undefined && cond[key] !== null;
    }),
  };

  if (type) where.type = type;

  if (searchQuery) {
    const queryEmbedding = await generateEmbedding(searchQuery);
    
    const memories = await prisma.$queryRaw`
      SELECT m.*, (m.embedding <=> ${queryEmbedding}::vector) as distance
      FROM memories m
      WHERE ${prisma.memory.where(where)}
      ORDER BY distance ASC, m.importance DESC
      LIMIT ${limit}
    `;

    return memories as any[];
  }

  return prisma.memory.findMany({
    where,
    take: limit,
    orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function getMemoriesByChat(chatId: string, limit = 50) {
  return prisma.memory.findMany({
    where: { chatId },
    take: limit,
    orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function getMemoriesByUser(userId: string, limit = 50) {
  return prisma.memory.findMany({
    where: { userId },
    take: limit,
    orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function getMemoriesByTeam(teamId: string, limit = 50) {
  return prisma.memory.findMany({
    where: { teamId, accessLevel: { in: ['TEAM', 'PUBLIC'] } },
    take: limit,
    orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function updateMemory(id: string, data: Partial<MemoryInput>) {
  const updateData: Record<string, unknown> = { ...data };
  
  if (data.content) {
    updateData.embedding = await generateEmbedding(data.content);
  }

  return prisma.memory.update({
    where: { id },
    data: updateData,
  });
}

export async function deleteMemory(id: string) {
  return prisma.memory.delete({ where: { id } });
}

export async function extractMemoriesFromConversation(
  chatId: string,
  messages: Array<{ id: string; content: string; role: string; senderId?: string }>
) {
  // This would use an LLM to extract structured memories
  // For now, we'll implement a simple rule-based extraction
  
  const memories: MemoryInput[] = [];
  
  for (const message of messages) {
    if (message.role === 'USER' || message.role === 'ASSISTANT') {
      // Extract preferences
      if (message.content.toLowerCase().includes('i prefer') || 
          message.content.toLowerCase().includes('i like') ||
          message.content.toLowerCase().includes('my favorite')) {
        memories.push({
          chatId,
          messageId: message.id,
          type: 'PREFERENCE',
          content: message.content,
          importance: 0.7,
          accessLevel: 'CHAT',
          tags: ['preference'],
        });
      }

      // Extract decisions
      if (message.content.toLowerCase().includes('we decided') ||
          message.content.toLowerCase().includes('i decided') ||
          message.content.toLowerCase().includes('agreed to')) {
        memories.push({
          chatId,
          messageId: message.id,
          type: 'DECISION',
          content: message.content,
          importance: 0.8,
          accessLevel: 'CHAT',
          tags: ['decision'],
        });
      }

      // Extract facts
      if (message.content.toLowerCase().includes('the fact is') ||
          message.content.toLowerCase().includes('actually') ||
          message.content.toLowerCase().includes('important to note')) {
        memories.push({
          chatId,
          messageId: message.id,
          type: 'FACT',
          content: message.content,
          importance: 0.6,
          accessLevel: 'CHAT',
          tags: ['fact'],
        });
      }
    }
  }

  // Store extracted memories
  for (const memory of memories) {
    await storeMemory(memory);
  }

  return memories;
}

export async function consolidateMemories(userId: string) {
  // Find duplicate or similar memories and merge them
  const memories = await prisma.memory.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

  // This would use embeddings to find similar memories
  // For now, we'll just return the count
  return { total: memories.length, consolidated: 0 };
}

export async function cleanupExpiredMemories() {
  const result = await prisma.memory.deleteMany({
    where: {
      expiresAt: { lt: new Date() },
    },
  });
  return result.count;
}