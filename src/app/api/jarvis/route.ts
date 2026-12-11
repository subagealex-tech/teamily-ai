import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const { message, history } = body;

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const lowerMessage = message.toLowerCase();
    let response = '';
    let suggestions: string[] = [];

    // Greeting
    if (lowerMessage.match(/^(hi|hello|hey|greetings|good morning|good afternoon|good evening)/)) {
      const name = user?.name || 'there';
      response = `Hello ${name}! I'm Jarvis, your AI assistant. I can help you with:\n\n` +
        `• **Chat & Collaboration** - Summarize conversations, draft messages, find information\n` +
        `• **Task Management** - Create, track, and manage tasks\n` +
        `• **Artifacts** - Create and edit documents, code, designs\n` +
        `• **Memory** - Search and recall information from past conversations\n` +
        `• **Team** - Manage teams and members\n\n` +
        `What would you like to do?`;
      suggestions = ['Summarize my chats', 'Create a task', 'Search memory', 'What can you do?'];
    }
    // Help
    else if (lowerMessage.includes('help') || lowerMessage.includes('what can you do') || lowerMessage.includes('capabilities')) {
      response = `I'm Jarvis, your AI assistant for Teamily AI. Here's what I can help with:\n\n` +
        `**Chat & Communication:**\n` +
        `• Summarize conversations and extract key points\n` +
        `• Draft messages and responses\n` +
        `• Find information across your chats\n\n` +
        `**Task Management:**\n` +
        `• Create new tasks with descriptions and deadlines\n` +
        `• Track task progress and status\n` +
        `• Set reminders and notifications\n\n` +
        `**Artifacts:**\n` +
        `• Create documents, code, designs, spreadsheets\n` +
        `• Collaborate on artifacts in real-time\n` +
        `• Version control and history\n\n` +
        `**Memory & Knowledge:**\n` +
        `• Search through past conversations\n` +
        `• Recall important decisions and facts\n` +
        `• Build your knowledge base\n\n` +
        `**Team Management:**\n` +
        `• Create and manage teams\n` +
        `• Add members and assign roles\n` +
        `• Track team activity\n\n` +
        `Just ask me anything!`;
      suggestions = ['Create a task', 'Search memory', 'New artifact', 'Summarize chat'];
    }
    // Summarize
    else if (lowerMessage.includes('summarize') || lowerMessage.includes('summary')) {
      response = `I can help summarize conversations! Here's what I can do:\n\n` +
        `1. **Chat Summary** - Get key points, decisions, and action items from any conversation\n` +
        `2. **Meeting Notes** - Extract important information from team discussions\n` +
        `3. **Action Items** - Identify tasks and follow-ups from messages\n\n` +
        `To summarize a specific chat, please select it from the chat list and I'll analyze the messages for you.`;
      suggestions = ['Open chats', 'Create task from summary', 'Search memory'];
    }
    // Create task
    else if (lowerMessage.includes('create') && (lowerMessage.includes('task') || lowerMessage.includes('todo'))) {
      response = `I'll help you create a new task! Here's what I need:\n\n` +
        `• **Task name** - What needs to be done?\n` +
        `• **Description** - Details about the task\n` +
        `• **Priority** - High, Medium, or Low\n` +
        `• **Due date** - When should it be completed?\n` +
        `• **Assignee** - Who should do it?\n\n` +
        `You can also create tasks directly from chat messages by mentioning me with @task.`;
      suggestions = ['Create high priority task', 'View all tasks', 'Set deadline'];
    }
    // Search memory
    else if (lowerMessage.includes('search') || lowerMessage.includes('find') || lowerMessage.includes('recall')) {
      response = `I can search through your stored memories and past conversations. Here's how:\n\n` +
        `• **Semantic search** - Find information by meaning, not just keywords\n` +
        `• **Filter by type** - Facts, decisions, preferences, notes\n` +
        `• **Filter by chat** - Search within specific conversations\n` +
        `• **Filter by team** - Search within team knowledge\n\n` +
        `What would you like me to search for?`;
      suggestions = ['Search facts', 'Search decisions', 'Search by chat'];
    }
    // Artifact
    else if (lowerMessage.includes('artifact') || lowerMessage.includes('document') || lowerMessage.includes('create doc')) {
      response = `Artifacts are collaborative documents you can create and edit with your team. Types include:\n\n` +
        `• **Documents** - Rich text documents\n` +
        `• **Code** - Code files with syntax highlighting\n` +
        `• **Designs** - Design mockups and wireframes\n` +
        `• **Spreadsheets** - Data tables and calculations\n` +
        `• **Presentations** - Slide decks\n` +
        `• **Kanban** - Task boards\n` +
        `• **Whiteboards** - Visual collaboration\n` +
        `• **Webpages** - HTML pages\n\n` +
        `Go to the Artifact Studio to create and collaborate on artifacts in real-time.`;
      suggestions = ['Open Artifact Studio', 'Create document', 'Create code file'];
    }
    // Team
    else if (lowerMessage.includes('team') || lowerMessage.includes('member')) {
      response = `Team management features:\n\n` +
        `• **Create teams** - Organize your work into teams\n` +
        `• **Add members** - Invite colleagues with different roles\n` +
        `• **Roles** - Owner, Admin, Member, Viewer\n` +
        `• **Shared knowledge** - Team memories and artifacts\n\n` +
        `Go to the Teams section to manage your teams.`;
      suggestions = ['Create team', 'View teams', 'Add member'];
    }
    // Status/Info
    else if (lowerMessage.includes('status') || lowerMessage.includes('info') || lowerMessage.includes('dashboard')) {
      response = `Here's your current status:\n\n` +
        `• **Chats** - Active conversations with team and agents\n` +
        `• **Artifacts** - Collaborative documents and files\n` +
        `• **Memory** - Stored knowledge and context\n` +
        `• **Agents** - AI assistants available to help\n\n` +
        `Navigate through the sidebar to access different sections.`;
      suggestions = ['Open chats', 'View artifacts', 'Check memory'];
    }
    // Default
    else {
      response = `I understand you're asking about: "${message}"\n\n` +
        `While I'm still learning, I can help you with:\n` +
        `• Summarizing conversations\n` +
        `• Creating tasks and artifacts\n` +
        `• Searching memory\n` +
        `• Managing teams\n` +
        `• General navigation and information\n\n` +
        `Try asking me something specific, or use the quick action buttons below!`;
      suggestions = ['Help', 'Summarize', 'Create task', 'Search memory'];
    }

    return NextResponse.json({ response, suggestions });
  } catch (error) {
    console.error('Jarvis error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
