import { NextRequest, NextResponse } from 'next/server';
import { SKILL_DETAILS, buildSkillList } from '@/lib/skills-data';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') || 'list';
    const skillName = searchParams.get('skill');

    if (action === 'get' && skillName) {
      const detail = SKILL_DETAILS[skillName];
      if (!detail) {
        return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
      }
      const skill = buildSkillList().find(s => s.name === skillName);
      return NextResponse.json({ ...skill, ...detail });
    }

    return NextResponse.json({ skills: buildSkillList(), total: buildSkillList().length });
  } catch (error) {
    console.error('Skills API GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch skills' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, title, description, content, frontmatter, path } = body;

    if (!name || !content) {
      return NextResponse.json({ error: 'Name and content are required' }, { status: 400 });
    }

    const skillName = name.toLowerCase().replace(/[^a-z0-9-]/g, '-');

    if (SKILL_DETAILS[skillName]) {
      return NextResponse.json({ error: 'Skill already exists' }, { status: 409 });
    }

    SKILL_DETAILS[skillName] = {
      content,
      frontmatter: frontmatter || { category: 'custom', level: 'beginner', tags: 'custom' },
      path: path || `skills/${skillName}.md`,
    };

    const updatedSkills = buildSkillList();

    return NextResponse.json({
      skill: {
        name: skillName,
        title: title || skillName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        description: description || content.split('\n')[0].replace(/^#\s*/, ''),
        ...SKILL_DETAILS[skillName],
      },
      total: updatedSkills.length,
    }, { status: 201 });
  } catch (error) {
    console.error('Skills API POST error:', error);
    return NextResponse.json({ error: 'Failed to create skill' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const skillName = searchParams.get('skill');

    if (!skillName) {
      return NextResponse.json({ error: 'Skill name is required' }, { status: 400 });
    }

    if (!SKILL_DETAILS[skillName]) {
      return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
    }

    const body = await request.json();
    const { title, description, content, frontmatter: newFrontmatter, path } = body;

    if (content !== undefined) {
      SKILL_DETAILS[skillName].content = content;
    }
    if (title !== undefined) {
      SKILL_DETAILS[skillName].frontmatter = { ...SKILL_DETAILS[skillName].frontmatter, customTitle: title };
    }
    if (description !== undefined) {
      SKILL_DETAILS[skillName].frontmatter = { ...SKILL_DETAILS[skillName].frontmatter, customDescription: description };
    }
    if (newFrontmatter !== undefined) {
      SKILL_DETAILS[skillName].frontmatter = { ...SKILL_DETAILS[skillName].frontmatter, ...newFrontmatter };
    }
    if (path !== undefined) {
      SKILL_DETAILS[skillName].path = path;
    }

    const updatedSkills = buildSkillList();
    const skill = updatedSkills.find((s: any) => s.name === skillName);

    if (!skill) {
      return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
    }

    return NextResponse.json({
      skill: {
        ...skill,
        ...SKILL_DETAILS[skillName],
        title: (SKILL_DETAILS[skillName] as any).frontmatter?.customTitle || skill.title,
        description: (SKILL_DETAILS[skillName] as any).frontmatter?.customDescription || skill.description,
      },
      total: updatedSkills.length,
    });
  } catch (error) {
    console.error('Skills API PUT error:', error);
    return NextResponse.json({ error: 'Failed to update skill' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const skillName = searchParams.get('skill');

    if (!skillName) {
      return NextResponse.json({ error: 'Skill name is required' }, { status: 400 });
    }

    if (!SKILL_DETAILS[skillName]) {
      return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
    }

    delete SKILL_DETAILS[skillName];

    return NextResponse.json({
      success: true,
      deleted: skillName,
      total: buildSkillList().length,
    });
  } catch (error) {
    console.error('Skills API DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete skill' }, { status: 500 });
  }
}