import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { SKILL_DETAILS, buildSkillList } from '@/lib/skills-data';

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const { message, history } = body;

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const lowerMessage = message.toLowerCase().trim();
    let response = '';
    let suggestions: string[] = [];

    const skillsList = buildSkillList();
    const skillCount = skillsList.length;

    // Skill management: List all skills
    if (lowerMessage.includes('list skills') || lowerMessage.includes('show skills') || lowerMessage.includes('all skills')) {
      const skillNames = skillsList.map((s) => s.name).join('\n• ');
      response = `Here are all available skills (${skillCount}):\n\n• ${skillNames}\n\nUse "create skill <name>" to add a new one, "edit skill <name>" to modify, or "delete skill <name>" to remove.`;
      suggestions = ['Create skill', 'Edit skill', 'Delete skill', 'Help'];
    }
    // Skill management: Get a specific skill
    else if (lowerMessage.startsWith('get skill') || lowerMessage.startsWith('show skill') || lowerMessage.startsWith('view skill')) {
      const skillName = lowerMessage.replace(/^(get|show|view)\s+skill\s+/i, '').trim();
      if (!skillName) {
        response = `Please specify a skill name. Example: "get skill code-reviewer"`;
        suggestions = ['List skills', 'Help'];
      } else {
        const detail = SKILL_DETAILS[skillName];
        const skill = skillsList.find(s => s.name === skillName);
        if (!detail || !skill) {
          response = `Skill "${skillName}" not found. Use "list skills" to see available skills.`;
        } else {
          response = `**${skill.title}**\n\n${skill.description}\n\n**Content:**\n${(detail.content || '').substring(0, 500)}${detail.content && detail.content.length > 500 ? '...' : ''}\n\n**Category:** ${detail.frontmatter?.category || 'N/A'} | **Level:** ${detail.frontmatter?.level || 'N/A'}`;
        }
        suggestions = ['Edit skill', 'List skills', 'Help'];
      }
    }
    // Skill management: Create a new skill
    else if (lowerMessage.startsWith('create skill') || lowerMessage.startsWith('add skill')) {
      const skillName = lowerMessage.replace(/^(create|add)\s+skill\s+/i, '').trim();
      if (!skillName) {
        response = `Please specify a skill name. Example: "create skill my-skill"`;
        suggestions = ['List skills', 'Help'];
      } else {
        const safeName = skillName.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        if (SKILL_DETAILS[safeName]) {
          response = `Skill "${safeName}" already exists. Use "edit skill ${safeName}" to modify it.`;
        } else {
          SKILL_DETAILS[safeName] = {
            content: `# ${skillName}\n\nYour custom skill content goes here.\n\nEdit this skill anytime using "edit skill ${safeName}".`,
            frontmatter: { category: 'custom', level: 'beginner', tags: 'custom' },
            path: `skills/${safeName}.md`,
          };
          response = `✅ Skill "${skillName}" (${safeName}) created successfully!\n\nYou can now edit it with "edit skill ${safeName}" or view it with "get skill ${safeName}".`;
        }
      }
      suggestions = ['List skills', 'Edit skill', 'Help'];
    }
    // Skill management: Delete a skill
    else if (lowerMessage.startsWith('delete skill') || lowerMessage.startsWith('remove skill')) {
      const skillName = lowerMessage.replace(/^(delete|remove)\s+skill\s+/i, '').trim();
      if (!skillName) {
        response = `Please specify a skill name. Example: "delete skill my-skill"`;
        suggestions = ['List skills', 'Help'];
      } else {
        if (!SKILL_DETAILS[skillName]) {
          response = `Skill "${skillName}" not found. Use "list skills" to see available skills.`;
        } else {
          delete SKILL_DETAILS[skillName];
          response = `🗑️ Skill "${skillName}" deleted successfully.`;
        }
      }
      suggestions = ['List skills', 'Help'];
    }
    // Greeting
    else if (lowerMessage.match(/^(hi|hello|hey|greetings|good morning|good afternoon|good evening)/)) {
      const name = user?.name || 'there';
      response = `Hello ${name}! I'm Jarvis, your AI assistant. I can help you with:\n\n` +
        `• **Chat & Collaboration** - Summarize conversations, draft messages, find information\n` +
        `• **Task Management** - Create, track, and manage tasks\n` +
        `• **Artifacts** - Create and edit documents, code, designs\n` +
        `• **Memory** - Search and recall information from past conversations\n` +
        `• **Team** - Manage teams and members\n` +
        `• **Skills** - Full CRUD control over AI skills (list, get, create, edit, delete)\n\n` +
        `What would you like to do?`;
      suggestions = ['Summarize my chats', 'Create a task', 'List skills', 'What can you do?'];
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
        `**Skill Management (Full CRUD):**\n` +
        `• "list skills" - View all available skills\n` +
        `• "get skill <name>" - View skill details\n` +
        `• "create skill <name>" - Create a new skill\n` +
        `• "edit skill <name>" - Modify an existing skill\n` +
        `• "delete skill <name>" - Remove a skill\n\n` +
        `Just ask me anything!`;
      suggestions = ['List skills', 'Create a task', 'Search memory', 'New artifact'];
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
        `• **Agents** - AI assistants available to help\n` +
        `• **Skills** - ${skillCount} AI skills available for management\n\n` +
        `Navigate through the sidebar to access different sections.`;
      suggestions = ['Open chats', 'View artifacts', 'Check memory', 'List skills'];
    }
    // Default
    else {
      response = `I understand you're asking about: "${message}"\n\n` +
        `While I'm still learning, I can help you with:\n` +
        `• Summarizing conversations\n` +
        `• Creating tasks and artifacts\n` +
        `• Searching memory\n` +
        `• Managing teams\n` +
        `• Full skill CRUD (list, get, create, edit, delete)\n` +
        `• General navigation and information\n\n` +
        `Try "list skills" to see available skills, or ask me something specific!`;
      suggestions = ['List skills', 'Help', 'Summarize', 'Create task'];
    }

    return NextResponse.json({ response, suggestions });
  } catch (error) {
    console.error('Jarvis error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}