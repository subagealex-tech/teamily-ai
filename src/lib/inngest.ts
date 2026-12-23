import { prisma } from '@/lib/prisma';
import { agentOrchestrator } from '@/orchestrator';
import { getRelevantMemories, storeMemory, extractMemoriesFromConversation, cleanupExpiredMemories } from '@/memory';

// Event types
export const Events = {
  MESSAGE_RECEIVED: 'message/received',
  AGENT_TRIGGERED: 'agent/triggered',
  SCHEDULED_TASK: 'scheduled/task',
  WEBHOOK_RECEIVED: 'webhook/received',
  ARTIFACT_UPDATED: 'artifact/updated',
  USER_MENTIONED: 'user/mentioned',
  DEADLINE_APPROACHING: 'deadline/approaching',
  MEETING_ENDED: 'meeting/ended',
} as const;

// In-memory event queue for background processing
const eventQueue: Array<{ name: string; data: Record<string, unknown>; timestamp: Date }> = [];
const processingInterval = 5000; // 5 seconds

// Helper to send events (queues for background processing)
export async function sendEvent(name: string, data: Record<string, unknown>) {
  eventQueue.push({ name, data, timestamp: new Date() });
  console.log(`Event queued: ${name}`, data);
}

// Process queued events
async function processEventQueue() {
  if (eventQueue.length === 0) return;
  
  const events = eventQueue.splice(0, 10); // Process up to 10 at a time
  
  for (const event of events) {
    try {
      await handleEvent(event.name, event.data);
    } catch (error) {
      console.error(`Error processing event ${event.name}:`, error);
      // Re-queue failed event
      eventQueue.unshift(event);
    }
  }
}

// Event handlers
async function handleEvent(name: string, data: Record<string, unknown>) {
  switch (name) {
    case Events.MESSAGE_RECEIVED:
      await handleMessageReceived(data);
      break;
    case Events.SCHEDULED_TASK:
      await handleScheduledTask(data);
      break;
    case Events.DEADLINE_APPROACHING:
      await handleDeadlineCheck();
      break;
    case Events.MEETING_ENDED:
      await handleMeetingEnded(data);
      break;
    case Events.ARTIFACT_UPDATED:
      await handleArtifactUpdated(data);
      break;
    default:
      console.log(`Unhandled event: ${name}`);
  }
}

async function handleMessageReceived(data: Record<string, unknown>) {
  const { chatId, messageId, userId, content } = data as {
    chatId: string;
    messageId: string;
    userId: string;
    content: string;
  };

  const participants = await prisma.chatParticipant.findMany({
    where: { chatId, agentId: { not: null } },
    include: { agent: true },
  });

  const activeAgents = participants
    .map(p => p.agent)
    .filter(a => a?.isActive);

  if (activeAgents.length === 0) return;

  const agentConfigs: Record<string, any> = {};
  for (const agent of activeAgents) {
    agentConfigs[agent!.id] = {
      id: agent!.id,
      name: agent!.name,
      type: agent!.type,
      model: agent!.model,
      systemPrompt: agent!.systemPrompt,
      config: agent!.config,
      tools: agent!.tools,
      skills: agent!.skills || [],
    };
  }

  await agentOrchestrator.processMessage(chatId, userId, content, agentConfigs);
}

async function handleScheduledTask(data: Record<string, unknown>) {
  const now = new Date();
  const tasks = await prisma.scheduledTask.findMany({
    where: {
      isActive: true,
      nextRunAt: { lte: now },
    },
    include: { agent: true },
  } as any);

  for (const task of tasks as any[]) {
    await prisma.scheduledTask.update({
      where: { id: task.id },
      data: {
        lastRunAt: new Date(),
        nextRunAt: calculateNextRun(task.cron),
      },
    });

    if (task.chatId) {
      await agentOrchestrator.processMessage(
        task.chatId,
        task.agentId,
        `Scheduled task: ${task.name}`,
        {
          [task.agentId]: {
            id: task.agentId,
            name: task.agent.name,
            type: task.agent.type,
            model: task.agent.model,
            systemPrompt: task.agent.systemPrompt,
            config: task.agent.config as any,
            tools: task.agent.tools as any,
          },
        } as any
      );
    }
  }
}

async function handleDeadlineCheck() {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  
  const artifacts = await prisma.artifact.findMany({
    where: { type: 'KANBAN' },
    include: { chat: { include: { participants: true } } },
  });

  for (const artifact of artifacts) {
    const cards = (artifact.content as any).blocks?.find((b: any) => b.type === 'kanban')?.content?.cards || [];
    const dueSoon = cards.filter((card: any) => {
      if (!card.dueDate) return false;
      const due = new Date(card.dueDate);
      return due > now && due < in24Hours;
    });

    if (dueSoon.length > 0) {
      for (const participant of artifact.chat?.participants || []) {
        if (participant.userId) {
          await sendEvent(Events.USER_MENTIONED, {
            userId: participant.userId,
            chatId: artifact.chatId,
            message: `Deadline approaching: ${dueSoon.map((c: any) => c.title).join(', ')}`,
            type: 'DEADLINE',
          });
        }
      }
    }
  }
}

async function handleMeetingEnded(data: Record<string, unknown>) {
  const { meetingId, chatId, participants, transcript } = data as {
    meetingId: string;
    chatId: string;
    participants: string[];
    transcript: string;
  };

  const summaryAgent = await prisma.agent.findFirst({
    where: { type: 'WRITER', isActive: true },
  });

  if (summaryAgent && chatId) {
    await agentOrchestrator.processMessage(
      chatId,
      participants[0] || '',
      `Generate a meeting summary from this transcript:\n\n${transcript}`,
      {
        [summaryAgent.id]: {
          id: summaryAgent.id,
          name: summaryAgent.name,
          type: summaryAgent.type,
          model: summaryAgent.model,
          systemPrompt: summaryAgent.systemPrompt,
          config: summaryAgent.config as any,
          tools: summaryAgent.tools as any,
        },
      } as any
    );
  }
}

async function handleArtifactUpdated(data: Record<string, unknown>) {
  // Handle artifact updates - could trigger re-indexing, notifications, etc.
  console.log('Artifact updated:', data);
}

// Background job: Extract memories from conversations periodically
async function runMemoryExtraction() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const chats = await prisma.chat.findMany({
    where: { updatedAt: { gte: weekAgo } },
    include: { messages: { orderBy: { createdAt: 'desc' }, take: 100 } },
  });

  for (const chat of chats) {
    const messages = chat.messages.map((m: any) => ({
      id: m.id,
      content: m.content,
      role: m.role,
      senderId: m.senderId ?? undefined,
    }));

    await extractMemoriesFromConversation(chat.id, messages);
  }
}

// Background job: Cleanup expired memories
async function runMemoryCleanup() {
  const count = await cleanupExpiredMemories();
  console.log(`Cleaned up ${count} expired memories`);
}

// Helper to calculate next cron run
function calculateNextRun(cron: string): Date {
  const now = new Date();
  return new Date(now.getTime() + 60 * 60 * 1000); // 1 hour default
}

// Start background workers
let workersStarted = false;

export function startBackgroundWorkers() {
  if (workersStarted) return;
  workersStarted = true;

  // Event queue processor
  setInterval(processEventQueue, processingInterval);

  // Scheduled tasks - every minute
  setInterval(() => sendEvent(Events.SCHEDULED_TASK, {}), 60 * 1000);

  // Deadline check - daily at 9 AM
  scheduleDaily(9, 0, () => sendEvent(Events.DEADLINE_APPROACHING, {}));

  // Memory extraction - daily at 3 AM
  scheduleDaily(3, 0, runMemoryExtraction);

  // Memory cleanup - weekly on Sunday at 4 AM
  scheduleWeekly(0, 4, 0, runMemoryCleanup);

  console.log('Background workers started');
}

function scheduleDaily(hour: number, minute: number, callback: () => void) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  
  if (target <= now) {
    target.setDate(target.getDate() + 1);
  }
  
  const delay = target.getTime() - now.getTime();
  setTimeout(() => {
    callback();
    setInterval(callback, 24 * 60 * 60 * 1000);
  }, delay);
}

function scheduleWeekly(dayOfWeek: number, hour: number, minute: number, callback: () => void) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);
  
  const daysUntilTarget = (dayOfWeek - now.getDay() + 7) % 7;
  target.setDate(now.getDate() + (daysUntilTarget === 0 && target <= now ? 7 : daysUntilTarget));
  
  const delay = target.getTime() - now.getTime();
  setTimeout(() => {
    callback();
    setInterval(callback, 7 * 24 * 60 * 60 * 1000);
  }, delay);
}

// Export functions for API route
export const backgroundFunctions = {
  processMessage: handleMessageReceived,
  runScheduledTask: handleScheduledTask,
  checkDeadlines: handleDeadlineCheck,
  processMeetingEnded: handleMeetingEnded,
  extractMemories: runMemoryExtraction,
  cleanupMemories: runMemoryCleanup,
};