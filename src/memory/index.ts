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

function toVectorLiteral(values: number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}

async function setMemoryEmbedding(memoryId: string, embedding: number[]) {
  const vector = toVectorLiteral(embedding);
  // pgvector column is Unsupported in Prisma schema, so set via raw SQL.
  await prisma.$executeRawUnsafe(
    `UPDATE "memories" SET "embedding" = $1::vector WHERE "id" = $2`,
    vector,
    memoryId
  );
}

export async function storeMemory(input: MemoryInput) {
  const memory = await prisma.memory.create({
    data: {
      userId: input.userId,
      teamId: input.teamId,
      chatId: input.chatId,
      messageId: input.messageId,
      agentId: input.agentId,
      type: input.type as any,
      content: input.content,
      metadata: (input.metadata || {}) as any,
      importance: input.importance || 0.5,
      accessLevel: (input.accessLevel || 'PRIVATE') as any,
      tags: input.tags || [],
      expiresAt: input.expiresAt,
    } as any,
  });

  try {
    const embedding = await generateEmbedding(input.content);
    await setMemoryEmbedding(memory.id, embedding);
  } catch (error) {
    console.error('Failed to store memory embedding:', error);
  }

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
  } = query;

  if (searchQuery && searchQuery.trim()) {
    try {
      const queryEmbedding = await generateEmbedding(searchQuery);
      const vector = toVectorLiteral(queryEmbedding);

      // Semantic search with pgvector. We overfetch a bit then apply filters in SQL.
      const rows = await prisma.$queryRawUnsafe<any[]>(
        `
        SELECT id, "userId", "teamId", "agentId", "chatId", "messageId", type, content, metadata, importance,
               "accessLevel", tags, "createdAt", "updatedAt", "expiresAt",
               (embedding <=> $1::vector) AS distance
        FROM "memories"
        WHERE embedding IS NOT NULL
          AND ($2::text IS NULL OR "userId" = $2)
          AND ($3::text IS NULL OR "teamId" = $3)
          AND ($4::text IS NULL OR "chatId" = $4)
          AND ($5::text IS NULL OR "agentId" = $5)
          AND ($6::text IS NULL OR type::text = $6)
        ORDER BY embedding <=> $1::vector ASC, importance DESC
        LIMIT $7
        `,
        vector,
        userId ?? null,
        teamId ?? null,
        chatId ?? null,
        agentId ?? null,
        type ?? null,
        limit
      );

      if (Array.isArray(rows) && rows.length > 0) {
        return rows;
      }
    } catch (error) {
      console.error('Semantic memory search failed, falling back to recent memories:', error);
    }
  }

  const where: any = {};
  if (userId) where.userId = userId;
  if (teamId) where.teamId = teamId;
  if (chatId) where.chatId = chatId;
  if (agentId) where.agentId = agentId;
  if (type) where.type = type as any;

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
    where: { teamId, accessLevel: { in: ['TEAM', 'PUBLIC'] as any } },
    take: limit,
    orderBy: [{ importance: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function updateMemory(id: string, data: Partial<MemoryInput>) {
  const updateData: any = { ...data };
  if (data.type) updateData.type = data.type as any;
  if (data.accessLevel) updateData.accessLevel = data.accessLevel as any;
  if (data.metadata) updateData.metadata = data.metadata as any;

  const updated = await prisma.memory.update({
    where: { id },
    data: updateData,
  });

  if (data.content) {
    try {
      const embedding = await generateEmbedding(data.content);
      await setMemoryEmbedding(id, embedding);
    } catch (error) {
      console.error('Failed to update memory embedding:', error);
    }
  }

  return updated;
}

export async function deleteMemory(id: string) {
  return prisma.memory.delete({ where: { id } });
}

export async function extractMemoriesFromConversation(
  chatId: string,
  messages: Array<{ id: string; content: string; role: string; senderId?: string }>
) {
  // Simple rule-based extraction (can be upgraded to LLM extraction later).
  const memories: MemoryInput[] = [];

  for (const message of messages) {
    if (message.role !== 'USER' && message.role !== 'ASSISTANT') continue;
    const lower = message.content.toLowerCase();

    if (lower.includes('i prefer') || lower.includes('i like') || lower.includes('my favorite')) {
      memories.push({
        chatId,
        messageId: message.id,
        type: 'PREFERENCE' as any,
        content: message.content,
        importance: 0.7,
        accessLevel: 'CHAT' as any,
        tags: ['preference'],
      });
    }

    if (lower.includes('we decided') || lower.includes('i decided') || lower.includes('agreed to')) {
      memories.push({
        chatId,
        messageId: message.id,
        type: 'DECISION' as any,
        content: message.content,
        importance: 0.8,
        accessLevel: 'CHAT' as any,
        tags: ['decision'],
      });
    }

    if (lower.includes('the fact is') || lower.includes('important to note') || lower.includes('remember that')) {
      memories.push({
        chatId,
        messageId: message.id,
        type: 'FACT' as any,
        content: message.content,
        importance: 0.6,
        accessLevel: 'CHAT' as any,
        tags: ['fact'],
      });
    }
  }

  for (const memory of memories) {
    await storeMemory(memory);
  }

  return memories;
}

export async function consolidateMemories(userId: string) {
  // Placeholder for future LLM-based consolidation.
  const memories = await getMemoriesByUser(userId, 200);
  return { userId, count: memories.length, consolidated: 0 };
}

export async function cleanupExpiredMemories() {
  const now = new Date();
  const res = await prisma.memory.deleteMany({
    where: { expiresAt: { lt: now } },
  });
  return res.count;
}
