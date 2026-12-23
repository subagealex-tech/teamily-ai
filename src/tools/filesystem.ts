import { Tool, ToolContext, ToolResult } from './types';
import { prisma } from '@/lib/prisma';

// In-memory file system for artifacts (in production, use S3, local FS, or similar)
const artifactFileStore = new Map<string, Map<string, string>>();

export const fileSystemTool: Tool = {
  name: 'file_read',
  description: 'Read a file from the artifact file system',
  parameters: {
    type: 'object',
    properties: {
      artifactId: { type: 'string', description: 'Artifact ID' },
      path: { type: 'string', description: 'File path within artifact' },
    },
    required: ['artifactId', 'path'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const artifactId = String(input.artifactId);
    const path = String(input.path);
    
    try {
      const artifact = await prisma.artifact.findUnique({
        where: { id: artifactId },
      });
      
      if (!artifact) {
        return { success: false, error: 'Artifact not found' };
      }

      // Check permissions
      const isCollaborator = await prisma.artifactCollaborator.findUnique({
        where: { artifactId_userId: { artifactId, userId: context.userId! } },
      });
      const isCreator = artifact.creatorId === context.userId;
      
      if (!isCreator && !isCollaborator) {
        return { success: false, error: 'Not authorized' };
      }

      const files = artifactFileStore.get(artifactId);
      const content = files?.get(path);
      
      if (content === undefined) {
        return { success: false, error: 'File not found' };
      }

      return { success: true, data: { path, content, artifactId } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Read failed' };
    }
  },
};

export const fileWriteTool: Tool = {
  name: 'file_write',
  description: 'Write a file to the artifact file system',
  parameters: {
    type: 'object',
    properties: {
      artifactId: { type: 'string', description: 'Artifact ID' },
      path: { type: 'string', description: 'File path within artifact' },
      content: { type: 'string', description: 'File content' },
      createDirs: { type: 'boolean', default: true },
    },
    required: ['artifactId', 'path', 'content'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const artifactId = String(input.artifactId);
    const path = String(input.path);
    const content = String(input.content ?? '');
    
    try {
      const artifact = await prisma.artifact.findUnique({
        where: { id: artifactId },
      });
      
      if (!artifact) {
        return { success: false, error: 'Artifact not found' };
      }

      const isCollaborator = await prisma.artifactCollaborator.findUnique({
        where: { artifactId_userId: { artifactId, userId: context.userId! } },
      });
      const isCreator = artifact.creatorId === context.userId;
      
      if (!isCreator && !isCollaborator) {
        return { success: false, error: 'Not authorized' };
      }

      if (!artifactFileStore.has(artifactId)) {
        artifactFileStore.set(artifactId, new Map());
      }
      
      artifactFileStore.get(artifactId)!.set(path, content);

      // Update artifact version
      await prisma.artifact.update({
        where: { id: artifactId },
        data: { version: { increment: 1 } },
      });

      return { success: true, data: { path, artifactId, size: content.length } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Write failed' };
    }
  },
};

export const fileListTool: Tool = {
  name: 'file_list',
  description: 'List files in an artifact',
  parameters: {
    type: 'object',
    properties: {
      artifactId: { type: 'string', description: 'Artifact ID' },
      prefix: { type: 'string', description: 'Path prefix to filter' },
    },
    required: ['artifactId'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const artifactId = String(input.artifactId);
    const prefix = String(input.prefix ?? '');
    
    try {
      const files = artifactFileStore.get(artifactId as string);
      if (!files) {
        return { success: true, data: { files: [] } };
      }

      const fileList = Array.from(files.entries())
        .filter(([p]) => p.startsWith(prefix))
        .map(([path, content]) => ({
          path,
          size: content.length,
          type: path.split('.').pop() || 'unknown',
        }));

      return { success: true, data: { files: fileList } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'List failed' };
    }
  },
};

export const fileDeleteTool: Tool = {
  name: 'file_delete',
  description: 'Delete a file from the artifact file system',
  parameters: {
    type: 'object',
    properties: {
      artifactId: { type: 'string', description: 'Artifact ID' },
      path: { type: 'string', description: 'File path' },
    },
    required: ['artifactId', 'path'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const artifactId = String(input.artifactId);
    const path = String(input.path);
    
    try {
      const files = artifactFileStore.get(artifactId);
      if (!files || !files.has(path)) {
        return { success: false, error: 'File not found' };
      }

      files.delete(path);
      return { success: true, data: { path, deleted: true } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Delete failed' };
    }
  },
};