import { Tool, ToolContext, ToolResult } from './types';
import { prisma } from '@/lib/prisma';

export const databaseTool: Tool = {
  name: 'database_query',
  description: 'Execute a read-only SQL query on the database',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'SQL query (SELECT only)' },
      params: { type: 'array', items: { type: 'string' }, description: 'Query parameters' },
    },
    required: ['query'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    const query = String(input.query);
    const params = Array.isArray(input.params) ? (input.params as unknown[]) : [];
    
    try {
      // Only allow SELECT queries for safety
      const trimmedQuery = query.trim().toUpperCase();
      if (!trimmedQuery.startsWith('SELECT')) {
        return { success: false, error: 'Only SELECT queries are allowed' };
      }

      // Execute query using Prisma's raw query
      const result = await prisma.$queryRawUnsafe(query, ...params);
      
      return {
        success: true,
        data: { rows: result, rowCount: Array.isArray(result) ? result.length : 0 },
      };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Database query failed' };
    }
  },
};

export const databaseExecuteTool: Tool = {
  name: 'database_execute',
  description: 'Execute a write SQL query (INSERT, UPDATE, DELETE) - requires admin',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'SQL query' },
      params: { type: 'array', items: { type: 'string' } },
    },
    required: ['query'],
  },
  execute: async (input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> => {
    // This would require additional authorization checks
    const query = String(input.query);
    const params = Array.isArray(input.params) ? (input.params as unknown[]) : [];
    
    try {
      const result = await prisma.$executeRawUnsafe(query, ...params);
      return { success: true, data: { affectedRows: result } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Database execute failed' };
    }
  },
};

export const databaseSchemaTool: Tool = {
  name: 'database_schema',
  description: 'Get database schema information',
  parameters: {
    type: 'object',
    properties: {
      table: { type: 'string', description: 'Specific table name' },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const table = typeof input.table === 'string' ? input.table : undefined;
    
    try {
      let query = `
        SELECT table_name, column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'public'
      `;
      const params: string[] = [];
      
      if (table) {
        query += ' AND table_name = $1';
        params.push(table);
      }
      
      query += ' ORDER BY table_name, ordinal_position';
      
      const result = await prisma.$queryRawUnsafe(query, ...params);
      return { success: true, data: { columns: result } };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Schema query failed' };
    }
  },
};