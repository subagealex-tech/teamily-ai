import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { verifyToken } from './auth';
import { prisma } from './prisma';
import { AllEvents } from '@/types';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  user?: {
    id: string;
    email: string;
    name?: string;
  };
}

const connectedUsers = new Map<string, Set<string>>(); // userId -> Set of socketIds
const userSockets = new Map<string, AuthenticatedSocket>(); // socketId -> socket

export function initializeSocketServer(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.NEXTAUTH_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/api/socket',
  });

  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const payload = await verifyToken(token as string);
      if (!payload) {
        return next(new Error('Invalid token'));
      }

      socket.userId = payload.userId;
      socket.user = {
        id: payload.userId,
        email: payload.email,
        name: payload.name,
      };

      next();
    } catch (error) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    console.log(`User connected: ${socket.userId} (${socket.id})`);

    // Track connected user
    if (socket.userId) {
      if (!connectedUsers.has(socket.userId)) {
        connectedUsers.set(socket.userId, new Set());
      }
      connectedUsers.get(socket.userId)!.add(socket.id);
      userSockets.set(socket.id, socket);

      // Join user's personal room
      socket.join(`user:${socket.userId}`);
    }

    // Handle joining chat rooms
    socket.on('chat:join', async (chatId: string) => {
      if (!socket.userId) return;

      try {
        const participant = await prisma.chatParticipant.findUnique({
          where: {
            chatId_userId: { chatId, userId: socket.userId },
          },
        });

        if (!participant) {
          socket.emit('error', { message: 'Not a participant of this chat' });
          return;
        }

        socket.join(`chat:${chatId}`);
        
        // Update last read
        await prisma.chatParticipant.update({
          where: { id: participant.id },
          data: { lastReadAt: new Date() },
        });

        socket.emit('chat:joined', { chatId });
      } catch (error) {
        socket.emit('error', { message: 'Failed to join chat' });
      }
    });

    // Handle leaving chat rooms
    socket.on('chat:leave', (chatId: string) => {
      socket.leave(`chat:${chatId}`);
    });

    // Handle new messages
    socket.on('chat:message', async (data: { chatId: string; content: string; replyToId?: string }) => {
      if (!socket.userId) return;

      try {
        const participant = await prisma.chatParticipant.findUnique({
          where: {
            chatId_userId: { chatId: data.chatId, userId: socket.userId },
          },
        });

        if (!participant) {
          socket.emit('error', { message: 'Not a participant of this chat' });
          return;
        }

        const message = await prisma.message.create({
          data: {
            chatId: data.chatId,
            senderId: socket.userId,
            role: 'USER',
            content: data.content,
            contentType: 'TEXT',
            replyToId: data.replyToId,
          },
          include: {
            sender: true,
          },
        });

        // Broadcast to chat room
        io.to(`chat:${data.chatId}`).emit('chat:message', message);

        // Trigger agent processing
        triggerAgentProcessing(data.chatId, message.id);
      } catch (error) {
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle typing indicators
    socket.on('chat:typing', (data: { chatId: string; isTyping: boolean }) => {
      if (!socket.userId) return;
      socket.to(`chat:${data.chatId}`).emit('chat:typing', {
        chatId: data.chatId,
        participantId: socket.userId,
        isTyping: data.isTyping,
      });
    });

    // Handle message read receipts
    socket.on('chat:read', async (data: { chatId: string; messageId: string }) => {
      if (!socket.userId) return;

      try {
        await prisma.chatParticipant.update({
          where: {
            chatId_userId: { chatId: data.chatId, userId: socket.userId },
          },
          data: { lastReadAt: new Date() },
        });

        socket.to(`chat:${data.chatId}`).emit('chat:read', {
          chatId: data.chatId,
          participantId: socket.userId,
          messageId: data.messageId,
        });
      } catch (error) {
        console.error('Failed to update read receipt:', error);
      }
    });

    // Handle artifact collaboration
    socket.on('artifact:join', async (artifactId: string) => {
      if (!socket.userId) return;

      try {
        const artifact = await prisma.artifact.findUnique({
          where: { id: artifactId },
          include: { collaborators: true },
        });

        if (!artifact) {
          socket.emit('error', { message: 'Artifact not found' });
          return;
        }

        const isCollaborator = artifact.collaborators.some(c => c.userId === socket.userId);
        const isCreator = artifact.creatorId === socket.userId;

        if (!isCollaborator && !isCreator) {
          socket.emit('error', { message: 'Not authorized to edit this artifact' });
          return;
        }

        socket.join(`artifact:${artifactId}`);
        socket.emit('artifact:joined', { artifactId });
      } catch (error) {
        socket.emit('error', { message: 'Failed to join artifact' });
      }
    });

    socket.on('artifact:leave', (artifactId: string) => {
      socket.leave(`artifact:${artifactId}`);
    });

    // Handle artifact updates (operational transforms / Yjs)
    socket.on('artifact:update', (data: { artifactId: string; update: Uint8Array }) => {
      socket.to(`artifact:${data.artifactId}`).emit('artifact:update', data);
    });

    // Handle agent execution updates
    socket.on('agent:subscribe', (executionId: string) => {
      socket.join(`execution:${executionId}`);
    });

    socket.on('agent:unsubscribe', (executionId: string) => {
      socket.leave(`execution:${executionId}`);
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.userId} (${socket.id})`);
      
      if (socket.userId) {
        const userSocketIds = connectedUsers.get(socket.userId);
        if (userSocketIds) {
          userSocketIds.delete(socket.id);
          if (userSocketIds.size === 0) {
            connectedUsers.delete(socket.userId);
          }
        }
        userSockets.delete(socket.id);
      }
    });
  });

  return io;
}

async function triggerAgentProcessing(chatId: string, messageId: string) {
  // This will be implemented in the orchestrator
  // For now, emit an event that the orchestrator can listen to
  console.log(`Triggering agent processing for chat ${chatId}, message ${messageId}`);
}

export function getIO(): Server | null {
  // This will be set when the server is initialized
  return null;
}

export function broadcastToChat(chatId: string, event: string, data: unknown) {
  // This will be implemented with the actual io instance
}

export function broadcastToUser(userId: string, event: string, data: unknown) {
  // This will be implemented with the actual io instance
}

export function broadcastToArtifact(artifactId: string, event: string, data: unknown) {
  // This will be implemented with the actual io instance
}

export function isUserOnline(userId: string): boolean {
  return connectedUsers.has(userId) && connectedUsers.get(userId)!.size > 0;
}

export function getOnlineUsers(): string[] {
  return Array.from(connectedUsers.keys());
}