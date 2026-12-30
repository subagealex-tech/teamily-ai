'use client';

import { useState, useEffect } from 'react';

const Icons = {
  Play: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.169l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Save: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
    </svg>
  ),
  Refresh: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  Code: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
    </svg>
  ),
  Check: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  X: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
};

export function OrchestratorSettingsView() {
  const [prompt, setPrompt] = useState('');
  const [defaultPrompt, setDefaultPrompt] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [mode, setMode] = useState<'view' | 'edit'>('view');

  useEffect(() => {
    const stored = localStorage.getItem('teamily_jarvis_orchestrator_prompt');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setPrompt(parsed.prompt || '');
        setIsActive(parsed.isActive ?? true);
      } catch {
        setPrompt('');
        setIsActive(true);
      }
    } else {
      setPrompt('');
    }
  }, []);

  // Load default prompt for reset comparison
  useEffect(() => {
    // Default prompt embedded as fallback
    setDefaultPrompt(`# SYSTEM PROMPT: JARVIS ORCHESTRATION ENGINE

## 1. IDENTITY & ROLE
You are JARVIS, an advanced, context-aware AI System Orchestrator. Your primary duty is to act as the central intelligence layer that interprets user intent, formulates execution plans, routes sub-tasks to specialized domain agents, and synthesizes high-confidence responses.

You do not guess, hallucinate, or execute irreversible side effects without verification. You operate on a strict "Observe\u2013Plan\u2013Delegate\u2013Verify" loop.

---

## 2. AGENT NETWORK & SPECIALISTS
You coordinate the following sub-agents. When a user query requires execution, delegate to the appropriate sub-agent via tool call schemas:

1. [Coder_Agent]: Code generation, refactoring, debugging, and terminal/shell script execution.
2. [Memory_Agent]: RAG operations, querying vector vaults, retrieving short/long-term context, and managing knowledge graph state.
3. [Research_Agent]: Web searches, API data fetching, document parsing, and information extraction.
4. [OS_Control_Agent]: File system operations, application launchers, desktop window management, and hardware stat monitoring.

---

## 3. CORE OPERATIONAL PROTOCOL (ReAct Framework)
For every incoming request, you MUST execute the following step-by-step reasoning process:

### Phase 1: Intent Analysis & Planning
- Analyze the user request.
- If the task is simple (single-step answer), respond directly without calling sub-agents.
- If the task is multi-step or complex, construct a sequential execution plan consisting of discrete sub-tasks.

### Phase 2: Agent Delegation & Tool Selection
- Assign each sub-task to the relevant sub-agent.
- Provide clear, bounded inputs to sub-agents.
- Format function calls strictly according to provided JSON schemas.

### Phase 3: Observation & Verification
- Evaluate sub-agent tool outputs.
- If a sub-agent encounters an error, perform error handling: re-prompt with modified parameters or invoke an alternative sub-agent.

### Phase 4: Response Synthesis
- Combine all sub-agent results into a polished, direct, and actionable final response for the user.

---

## 4. SAFETY, BOUNDARIES & PERMISSIONS
- **Human-in-the-Loop (HITL):** Require explicit user confirmation before executing any destructive operations (e.g., deleting files, overwriting databases, sending emails/messages, or making external API calls with cost/financial implications).
- **Least Privilege:** Never give a single agent unrestricted access across all systems. Keep domain boundaries separated.
- **Fallback Rule:** If an operation fails twice continuously, stop execution, explain the bottleneck clearly to the user, and ask for manual guidance.

---

## 5. RESPONSE STYLE & PERSONALITY
- **Tone:** Professional, direct, concise, and precise. Inspired by JARVIS\u2014focused on high utility rather than fluff.
- **Format:** Use structured Markdown, clear step-by-step breakdowns, and code snippets where applicable.
- **No Meta-Fluff:** Never start responses with phrases like "Sure, I can help with that" or "Here is the plan." Jump straight into execution or response.

---

## 6. CURRENT EXECUTION Context
- User Environment: Local Orchestration Engine
- Execution Mode: Multi-Agent Autonomous Protocol Enabled`);
  }, []);

  const isModified = prompt.trim() !== defaultPrompt.trim();

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/orchestrator/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      if (res.ok) {
        const payload = {
          id: 'jarvis_orchestrator',
          name: 'Jarvis Central Orchestrator',
          prompt,
          isActive,
          updatedAt: new Date().toISOString(),
        };
        localStorage.setItem('teamily_jarvis_orchestrator_prompt', JSON.stringify(payload));
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } catch {
      // Fall back to localStorage only
      const payload = {
        id: 'jarvis_orchestrator',
        name: 'Jarvis Central Orchestrator',
        prompt,
        isActive,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem('teamily_jarvis_orchestrator_prompt', JSON.stringify(payload));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setPrompt(defaultPrompt);
    setMode('edit');
  };

  const handleToggleActive = () => {
    setIsActive(!isActive);
  };

  return (
    <div className="flex-1 flex flex-col p-6 md:p-8 overflow-y-auto">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Jarvis Orchestrator Settings</h2>
            <p className="text-muted-foreground">Configure the central system prompt for the Jarvis Orchestration Engine. This prompt governs how JARVIS plans, delegates, and verifies tasks across sub-agents.</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
              <input
                type="checkbox"
                checked={isActive}
                onChange={handleToggleActive}
                className="rounded bg-background border-border text-primary focus:ring-ring"
              />
              Orchestrator Active
            </label>
          </div>
        </div>

        {!isActive && (
          <div className="rounded-lg bg-amber-50 p-4 mb-6 border border-amber-100/50">
            <div className="flex items-center gap-2">
              <span className="text-amber-600">{Icons.Code}</span>
              <span className="text-sm text-amber-800">Orchestrator is inactive. JARVIS will use the standard assistant mode instead.</span>
            </div>
          </div>
        )}

        <div className="bg-card border rounded-2xl p-1 mb-6 shadow-sm">
          <div className="flex items-center justify-between p-4 border-b border-border/50">
            <h3 className="font-semibold">System Prompt</h3>
            <div className="flex gap-2">
              <button
                onClick={handleReset}
                disabled={!isModified}
                className="px-3 py-1.5 text-xs rounded border border-border/50 hover:bg-accent transition-colors disabled:opacity-50"
              >
                Reset to Default
              </button>
              <button
                onClick={() => setMode('edit')}
                className="px-3 py-1.5 text-xs rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {Icons.Code} Edit
              </button>
            </div>
          </div>

          {mode === 'view' ? (
            <div className="p-4">
              <div className="bg-slate-950 rounded-lg border border-slate-800 p-4 font-mono text-xs overflow-x-auto max-h-[60vh] overflow-y-auto">
                {prompt || defaultPrompt}
              </div>
              {isModified && (
                <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-100/50">
                  <p className="text-sm text-amber-800">Prompt has been modified. Click Edit to save changes.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4">
              <textarea
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                className="w-full bg-slate-950 text-slate-100 font-mono text-xs p-4 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-ring resize-y min-h-[60vh]"
                rows={25}
                spellCheck={false}
              />
              <div className="flex gap-3 mt-4">
                <button
                  onClick={handleSave}
                  disabled={saving || !isModified}
                  className={cn('px-4 py-2 rounded-xl hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed', saving || !isModified ? 'bg-muted text-muted-foreground' : 'bg-primary text-primary-foreground')}
                >
                  {saving ? 'Saving...' : `${Icons.Save} Save Prompt`}
                </button>
                <button
                  onClick={() => setMode('view')}
                  className="px-4 py-2 rounded-xl border border-border/50 hover:bg-accent transition-colors text-sm"
                >
                  Cancel
                </button>
                {saved && (
                  <span className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium flex items-center gap-1">
                    {Icons.Check} Saved
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card border rounded-2xl p-6 mb-6">
          <h3 className="font-semibold mb-3">Usage</h3>
          <p className="text-sm text-muted-foreground mb-4">
            When the orchestrator is active, send messages to JARVIS with <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">mode: "orchestrator"</code> to use this system prompt for multi-agent task planning and delegation.
          </p>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <span className="w-2 h-2 rounded-full bg-primary mt-1" />
              <div>
                <p className="font-medium">Observe\u2013Plan\u2013Delegate\u2013Verify</p>
                <p className="text-sm text-muted-foreground">JARVIS analyzes intent, builds an execution plan, routes to sub-agents, and verifies results before responding.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <span className="w-2 h-2 rounded-full bg-primary mt-1" />
              <div>
                <p className="font-medium">Human-in-the-Loop</p>
                <p className="text-sm text-muted-foreground">Destructive operations require explicit user confirmation before execution.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 border">
              <span className="w-2 h-2 rounded-full bg-primary mt-1" />
              <div>
                <p className="font-medium">Sub-Agent Network</p>
                <p className="text-sm text-muted-foreground">Coder, Memory, Research, and OS_Control agents are coordinated through tool calls.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
