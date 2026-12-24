import { FIRECRAWL_BUILD_SKILLS } from './firecrawl-skills';

export const SKILL_DETAILS: Record<string, { content: string; frontmatter: Record<string, string>; path: string }> = {
  'code-reviewer': {
    path: 'skills/code-reviewer.md',
    frontmatter: { category: 'code', level: 'intermediate', tags: 'review,pr,quality' },
    content: `# Code Reviewer\n\nPerform comprehensive code review covering:\n\n- Code quality and maintainability\n- PR review standards\n- Regression risk assessment\n- Security considerations\n- Performance implications\n- Best practices adherence\n\n## Usage\n\nSubmit your code or PR diff for review. The skill will analyze and provide actionable feedback.`,
  },
  'brainstorming': {
    path: 'skills/brainstorming.md',
    frontmatter: { category: 'planning', level: 'beginner', tags: 'ideation,creative,requirements' },
    content: `# Brainstorming\n\nExplore user intent, requirements, and design before implementation.\n\n## Process\n\n1. Clarify the problem space\n2. Generate multiple solution approaches\n3. Evaluate trade-offs\n4. Refine the best option`,
  },
  'create-plan': {
    path: 'skills/create-plan.md',
    frontmatter: { category: 'planning', level: 'beginner', tags: 'planning,tasks,roadmap' },
    content: `# Create Plan\n\nCreate a concise plan for coding tasks.\n\n## Template\n\n- Objective\n- Requirements\n- Milestones\n- Deliverables\n- Timeline`,
  },
  'error-resolver': {
    path: 'skills/error-resolver.md',
    frontmatter: { category: 'debugging', level: 'intermediate', tags: 'errors,debugging,troubleshooting' },
    content: `# Error Resolver\n\nDiagnose and resolve errors, bugs, and failures.\n\n## Approach\n\n1. Reproduce the error\n2. Identify root cause\n3. Implement fix\n4. Verify resolution\n5. Prevent recurrence`,
  },
  'documentation-lookup': {
    path: 'skills/documentation-lookup.md',
    frontmatter: { category: 'research', level: 'beginner', tags: 'docs,reference,lookup' },
    content: `# Documentation Lookup\n\nSearch and retrieve documentation from various sources.\n\n## Sources\n\n- Official docs\n- API references\n- Guides and tutorials\n- Community knowledge`,
  },
  'file-organizer': {
    path: 'skills/file-organizer.md',
    frontmatter: { category: 'utility', level: 'beginner', tags: 'files,organization,structure' },
    content: `# File Organizer\n\nOrganize files, directories, and project structures.\n\n## Features\n\n- Logical directory structure\n- Naming conventions\n- File categorization\n- Cleanup of unused files`,
  },
  'comprehensive-research-agent': {
    path: 'skills/comprehensive-research-agent.md',
    frontmatter: { category: 'research', level: 'advanced', tags: 'research,deep-dive,synthesis' },
    content: `# Comprehensive Research Agent\n\nPerform deep research on any topic with multiple sources.\n\n## Methodology\n\n1. Define research questions\n2. Gather sources\n3. Analyze and synthesize\n4. Cite references\n5. Deliver findings`,
  },
  'content-research-writer': {
    path: 'skills/content-research-writer.md',
    frontmatter: { category: 'writing', level: 'intermediate', tags: 'writing,content,research' },
    content: `# Content Research Writer\n\nResearch and write content based on verified information.\n\n## Output\n\n- Articles\n- Blog posts\n- Reports\n- Documentation`,
  },
  'autonomous-builder': {
    path: 'skills/autonomous-builder.md',
    frontmatter: { category: 'building', level: 'advanced', tags: 'autonomous,build,deployment' },
    content: `# Autonomous Builder\n\nBuild projects autonomously from specification to deployment.\n\n## Capabilities\n\n- Scaffold project structure\n- Implement features\n- Write tests\n- Deploy to production`,
  },
  'docs-write': {
    path: 'skills/docs-write.md',
    frontmatter: { category: 'writing', level: 'beginner', tags: 'docs,documentation,writing' },
    content: `# Docs Write\n\nWrite clear, comprehensive documentation for projects and APIs.\n\n## Formats\n\n- README files\n- API documentation\n- User guides\n- Changelogs`,
  },
  'context-hunter': {
    path: 'skills/context-hunter.md',
    frontmatter: { category: 'utility', level: 'intermediate', tags: 'context,retrieval,codebase' },
    content: `# Context Hunter\n\nFind and retrieve relevant context from codebases.\n\n## Techniques\n\n- Semantic search\n- Keyword matching\n- Dependency analysis\n- Related file discovery`,
  },
  'context-fundamentals': {
    path: 'skills/context-fundamentals.md',
    frontmatter: { category: 'fundamentals', level: 'beginner', tags: 'context,basics,principles' },
    content: `# Context Fundamentals\n\nCore principles for managing context in AI workflows.\n\n## Principles\n\n- Context window management\n- Relevance filtering\n- Chunking strategies\n- Memory optimization`,
  },
  'architecture-patterns': {
    path: 'skills/architecture-patterns.md',
    frontmatter: { category: 'architecture', level: 'advanced', tags: 'architecture,design,patterns' },
    content: `# Architecture Patterns\n\nSoftware architecture patterns and design principles.\n\n## Patterns\n\n- Layered architecture\n- Microservices\n- Event-driven\n- Hexagonal/Clean architecture`,
  },
  'coding-tutor': {
    path: 'skills/coding-tutor.md',
    frontmatter: { category: 'education', level: 'beginner', tags: 'tutor,teaching,learning' },
    content: `# Coding Tutor\n\nTeach programming concepts with examples.\n\n## Topics\n\n- Language fundamentals\n- Data structures\n- Algorithms\n- Best practices`,
  },
  'evaluating-llms-harness': {
    path: 'skills/evaluating-llms-harness.md',
    frontmatter: { category: 'evaluation', level: 'advanced', tags: 'evaluation,llm,testing' },
    content: `# Evaluating LLMs Harness\n\nFramework for evaluating LLM performance.\n\n## Metrics\n\n- Accuracy\n- Latency\n- Cost\n- Safety\n- Consistency`,
  },
  'exploratory-data-analysis': {
    path: 'skills/exploratory-data-analysis.md',
    frontmatter: { category: 'data', level: 'intermediate', tags: 'eda,data,analysis,visualization' },
    content: `# Exploratory Data Analysis\n\nAnalyze and visualize data to discover insights.\n\n## Steps\n\n1. Data profiling\n2. Distribution analysis\n3. Correlation analysis\n4. Outlier detection\n5. Visualization`,
  },
  'generating-test-reports': {
    path: 'skills/generating-test-reports.md',
    frontmatter: { category: 'testing', level: 'intermediate', tags: 'testing,reports,qA' },
    content: `# Generating Test Reports\n\nCreate comprehensive test reports from test results.\n\n## Sections\n\n- Test summary\n- Pass/fail rates\n- Coverage\n- Defects\n- Recommendations`,
  },
  'markdown-mermaid-writing': {
    path: 'skills/markdown-mermaid-writing.md',
    frontmatter: { category: 'writing', level: 'beginner', tags: 'markdown,mermaid,diagrams' },
    content: `# Markdown Mermaid Writing\n\nWrite Markdown documents with Mermaid diagrams.\n\n## Diagrams\n\n- Flowcharts\n- Sequence diagrams\n- Class diagrams\n- Gantt charts`,
  },
  'literature-review': {
    path: 'skills/literature-review.md',
    frontmatter: { category: 'research', level: 'advanced', tags: 'literature,academic,review' },
    content: `# Literature Review\n\nConduct systematic literature reviews on academic topics.\n\n## Process\n\n1. Define scope\n2. Search databases\n3. Screen papers\n4. Extract data\n5. Synthesize findings`,
  },
  'hypothesis-generation': {
    path: 'skills/hypothesis-generation.md',
    frontmatter: { category: 'research', level: 'intermediate', tags: 'hypothesis,scientific,testing' },
    content: `# Hypothesis Generation\n\nGenerate testable hypotheses from observations.\n\n## Framework\n\n- Observation\n- Pattern identification\n- Hypothesis formulation\n- Test design`,
  },
  'data-storytelling': {
    path: 'skills/data-storytelling.md',
    frontmatter: { category: 'data', level: 'intermediate', tags: 'storytelling,data,narrative' },
    content: `# Data Storytelling\n\nTurn data into compelling narratives.\n\n## Elements\n\n- Data insights\n- Narrative arc\n- Visualizations\n- Audience adaptation`,
  },
  'gh-fix-ci': {
    path: 'skills/gh-fix-ci.md',
    frontmatter: { category: 'devops', level: 'intermediate', tags: 'github,ci,cd,fix' },
    content: `# GitHub CI Fixer\n\nDiagnose and fix GitHub Actions CI/CD failures.\n\n## Common Issues\n\n- Dependency failures\n- Test failures\n- Build errors\n- Deployment failures`,
  },
  'deslop': {
    path: 'skills/deslop.md',
    frontmatter: { category: 'utility', level: 'beginner', tags: 'cleanup,refactor,boilerplate' },
    content: `# Deslop\n\nClean up AI-generated code and remove boilerplate.\n\n## Actions\n\n- Remove unused imports\n- Simplify logic\n- Standardize formatting\n- Extract duplication`,
  },
  'tdd-guide': {
    path: 'skills/tdd-guide.md',
    frontmatter: { category: 'testing', level: 'beginner', tags: 'tdd,testing,red-green-refactor' },
    content: `# TDD Guide\n\nTest-Driven Development guide for RED-GREEN-REFACTOR.\n\n## Cycle\n\n1. RED - Write failing test\n2. GREEN - Make test pass\n3. REFACTOR - Improve code\n4. Repeat`,
  },
  'vibe': {
    path: 'skills/vibe.md',
    frontmatter: { category: 'orchestration', level: 'advanced', tags: 'vibe,orchestration,runtime' },
    content: `# Vibe Code Orchestrator\n\nGoverned runtime entry that freezes requirements and enforces verification.\n\n## Principles\n\n- Requirements freeze\n- Verification gates\n- Governed execution\n- Audit trail`,
  },
  'clinical-decision-support': {
    path: 'skills/clinical-decision-support.md',
    frontmatter: { category: 'healthcare', level: 'advanced', tags: 'clinical,healthcare,decision' },
    content: `# Clinical Decision Support\n\nClinical decision support for healthcare applications.\n\n## Safeguards\n\n- Evidence-based recommendations\n- Clinician oversight\n- Regulatory compliance\n- Patient safety`,
  },
};

// Bundled Firecrawl build skills from https://github.com/firecrawl/firecrawl/tree/main/skills
Object.assign(SKILL_DETAILS, FIRECRAWL_BUILD_SKILLS);

export const buildSkillList = () => Object.entries(SKILL_DETAILS).map(([name, detail]) => ({
  name,
  title: (detail.frontmatter?.customTitle) || name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
  description: (detail.frontmatter?.customDescription) || detail.content.split('\n')[0].replace(/^#\s*/, ''),
  ...detail,
}));

export function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '');
}

export function resolveSkill(name: string): { name: string; detail: (typeof SKILL_DETAILS)[string] } | null {
  const key = normalizeSkillName(name);
  if (SKILL_DETAILS[key]) return { name: key, detail: SKILL_DETAILS[key] };
  const match = Object.keys(SKILL_DETAILS).find(k => k.replace(/-/g, '') === key.replace(/-/g, ''));
  return match ? { name: match, detail: SKILL_DETAILS[match] } : null;
}

/** Builds a prompt section with the real content of every skill assigned to an agent. */
export function getSkillContent(skillNames: string[] = []): string {
  const resolved = skillNames
    .map(n => resolveSkill(n))
    .filter((s): s is { name: string; detail: (typeof SKILL_DETAILS)[string] } => !!s);

  if (resolved.length === 0) return '';

  return '\n\n# Assigned Skills (follow these instructions when relevant)\n' + resolved
    .map(({ name, detail }) =>
      `## Skill: ${name}\nCategory: ${detail.frontmatter?.category || 'general'} | Level: ${detail.frontmatter?.level || 'beginner'}\n\n${detail.content}`
    )
    .join('\n\n---\n\n');
}

export function getSkillCategories(): string[] {
  return Array.from(new Set(Object.values(SKILL_DETAILS).map(d => d.frontmatter?.category || 'general'))).sort();
}