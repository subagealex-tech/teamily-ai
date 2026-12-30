'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { signOut } from 'next-auth/react';
import { useVoice } from './voice-provider';
import { DEFAULT_VOICE_SETTINGS, NEURAL_VOICES, VOICE_STYLES, VOICE_STORAGE_KEY } from '@/lib/voice-utils';

type Tab = 'profile' | 'preferences' | 'api' | 'ai' | 'voice' | 'system';

const FREE_AI_PROVIDERS = [
  { id: 'groq', name: 'Groq', description: 'Ultra-fast inference', free: true, keyPlaceholder: 'gsk_...', models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile'], speed: 'Very Fast', context: '32K-128K', docs: 'https://console.groq.com' },
  { id: 'huggingface', name: 'Hugging Face', description: 'Open source models', free: true, keyPlaceholder: 'hf_...', models: ['meta-llama/Llama-3.1-8B-Instruct', 'mistralai/Mistral-7B-Instruct-v0.3', 'microsoft/Phi-3-mini-4k-instruct'], speed: 'Medium', context: '4K-8K', docs: 'https://huggingface.co/settings/tokens' },
  { id: 'openrouter', name: 'OpenRouter', description: 'Multiple providers', free: true, keyPlaceholder: 'sk-or-...', models: ['meta-llama/llama-3.1-8b-instruct:free', 'google/gemma-2-9b-it:free', 'mistralai/mistral-7b-instruct:free', 'microsoft/phi-3-mini-128k-instruct:free'], speed: 'Fast', context: '8K-128K', docs: 'https://openrouter.ai' },
  { id: 'together', name: 'Together AI', description: 'Open models', free: true, keyPlaceholder: '...', models: ['meta-llama/Llama-3-70b-chat-hf', 'mistralai/Mixtral-8x7B-Instruct-v0.1', 'Qwen/Qwen2-72B-Instruct'], speed: 'Fast', context: '32K', docs: 'https://api.together.ai' },
  { id: 'ollama', name: 'Ollama', description: 'Local models', free: true, keyPlaceholder: 'Not required (local)', models: ['llama3.1', 'mistral', 'codellama', 'phi3', 'gemma2'], speed: 'Depends on hardware', context: '4K-128K', docs: 'https://ollama.com' },
  { id: 'openai', name: 'OpenAI', description: 'GPT models', free: false, keyPlaceholder: 'sk-...', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'], speed: 'Fast', context: '128K', docs: 'https://platform.openai.com' },
  { id: 'anthropic', name: 'Anthropic', description: 'Claude models', free: false, keyPlaceholder: 'sk-ant-...', models: ['claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307'], speed: 'Fast', context: '200K', docs: 'https://console.anthropic.com' },
];

const SERVICE_KEYS = ['GitHub', 'Slack', 'Notion', 'Linear', 'Figma'];

function applyTheme(theme: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', dark);
}

export function SettingsView() {
  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const voice = useVoice();
  const [voiceStatus, setVoiceStatus] = useState<{ neuralTts: boolean; provider: string | null; ttsModel?: string; sttModel?: string; neuralVoices?: string[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Profile
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [avatar, setAvatar] = useState('');

  // Preferences
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system');
  const [language, setLanguage] = useState('en');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(false);

  // API keys
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [configuredKeys, setConfiguredKeys] = useState<Record<string, boolean>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  // AI defaults
  const [defaultProvider, setDefaultProvider] = useState('openai');
  const [defaultModel, setDefaultModel] = useState('gpt-4o');

  const showStatus = (type: 'success' | 'error' | 'info', message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 2500);
  };

  useEffect(() => {
    const load = async () => {
      try {
        const [userRes, keysRes] = await Promise.all([
          fetch('/api/user'),
          fetch('/api/api-keys'),
        ]);

        if (userRes.ok) {
          const data = await userRes.json();
          setName(data.user?.name || '');
          setEmail(data.user?.email || '');
          setAvatar(data.user?.avatar || '');
          const prefs = data.preferences || {};
          setTheme((prefs.theme || 'system') as any);
          setLanguage(prefs.language || 'en');
          setNotificationsEnabled(prefs.notificationsEnabled ?? true);
          setEmailNotifications(prefs.emailNotifications ?? false);
          applyTheme(prefs.theme || 'system');
        }

        if (keysRes.ok) {
          const data = await keysRes.json();
          const nextConfigured: Record<string, boolean> = {};
          const nextValues: Record<string, string> = {};
          for (const k of (data.keys || [])) {
            nextConfigured[k.provider] = true;
            nextValues[k.provider] = '••••••••';
          }
          setConfiguredKeys(nextConfigured);
          setApiKeys((prev) => ({ ...prev, ...nextValues }));
        }
      } catch {
        // ignore load errors; UI still works locally
      } finally {
        setLoading(false);
      }
    };

    const savedProvider = localStorage.getItem('teamily_default_provider');
    const savedModel = localStorage.getItem('teamily_default_model');
    if (savedProvider) setDefaultProvider(savedProvider);
    if (savedModel) setDefaultModel(savedModel);

    load();
  }, []);

  useEffect(() => {
    const onTab = (e: Event) => {
      const tab = (e as CustomEvent).detail?.tab;
      if (tab) setActiveTab(tab as Tab);
    };
    window.addEventListener('teamily:settings-tab', onTab);
    return () => window.removeEventListener('teamily:settings-tab', onTab);
  }, []);

  useEffect(() => {
    fetch('/api/voice/status')
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j) setVoiceStatus(j); })
      .catch(() => {});
  }, [configuredKeys]);

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/user', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, avatar }),
      });
      if (!res.ok) throw new Error('Failed');
      showStatus('success', 'Profile saved');
    } catch {
      showStatus('error', 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const savePreferences = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/user', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: { theme, language, notificationsEnabled, emailNotifications },
        }),
      });
      if (!res.ok) throw new Error('Failed');
      applyTheme(theme);
      localStorage.setItem('teamily_theme', theme);
      showStatus('success', 'Preferences saved');
    } catch {
      showStatus('error', 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const updateKey = (provider: string, value: string) => {
    setApiKeys((prev) => ({ ...prev, [provider]: value }));
  };

  const saveKey = async (provider: string) => {
    const value = apiKeys[provider];
    if (!value || value === '••••••••') {
      showStatus('info', 'Enter a new key value to save');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, keyValue: value }),
      });
      if (!res.ok) throw new Error('Failed');
      setConfiguredKeys((prev) => ({ ...prev, [provider]: true }));
      setApiKeys((prev) => ({ ...prev, [provider]: '••••••••' }));
      setRevealed((prev) => ({ ...prev, [provider]: false }));
      showStatus('success', `${provider} key saved`);
    } catch {
      showStatus('error', `Failed to save ${provider} key`);
    } finally {
      setSaving(false);
    }
  };

  const deleteKey = async (provider: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/api-keys?provider=${encodeURIComponent(provider)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');
      setConfiguredKeys((prev) => ({ ...prev, [provider]: false }));
      setApiKeys((prev) => ({ ...prev, [provider]: '' }));
      showStatus('success', `${provider} key removed`);
    } catch {
      showStatus('error', `Failed to remove ${provider} key`);
    } finally {
      setSaving(false);
    }
  };

  const saveAIDefaults = () => {
    localStorage.setItem('teamily_default_provider', defaultProvider);
    localStorage.setItem('teamily_default_model', defaultModel);
    showStatus('success', 'Default AI provider/model saved');
  };

  const exportSettings = () => {
    const payload = {
      profile: { name, email, avatar },
      preferences: { theme, language, notificationsEnabled, emailNotifications },
      aiDefaults: { defaultProvider, defaultModel },
      voice: voice.settings,
      configuredKeys: Object.keys(configuredKeys).filter((k) => configuredKeys[k]),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'teamily-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    showStatus('success', 'Settings exported');
  };

  const clearLocalCache = () => {
    localStorage.removeItem('teamily_default_provider');
    localStorage.removeItem('teamily_default_model');
    localStorage.removeItem('teamily_theme');
    localStorage.removeItem(VOICE_STORAGE_KEY);
    voice.updateSettings(DEFAULT_VOICE_SETTINGS);
    showStatus('success', 'Local settings cache cleared');
  };

  return (
    <div className="flex-1 flex flex-col p-6 max-w-4xl mx-auto overflow-y-auto w-full">
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-bold">Settings</h2>
          <p className="text-sm text-muted-foreground">Manage your profile, preferences, integrations, and AI providers.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportSettings} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent">Export</button>
          <button onClick={() => signOut({ callbackUrl: '/' })} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent">Sign out</button>
        </div>
      </div>

      {status && (
        <div className={cn(
          'mb-4 rounded-lg border px-3 py-2 text-sm',
          status.type === 'success' && 'border-green-200 bg-green-50 text-green-700',
          status.type === 'error' && 'border-red-200 bg-red-50 text-red-700',
          status.type === 'info' && 'border-blue-200 bg-blue-50 text-blue-700',
        )}>
          {status.message}
        </div>
      )}

      <div className="flex gap-2 mb-6 border-b border-border overflow-x-auto">
        {([
          ['profile', 'Profile'],
          ['preferences', 'Preferences'],
          ['api', 'API Keys'],
          ['ai', 'AI Providers'],
          ['voice', 'Voice'],
          ['system', 'System'],
        ] as [Tab, string][]).map(([tab, label]) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
              activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading settings...</div>
      ) : (
        <>
          {activeTab === 'profile' && (
            <section className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} type="text" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="Your name" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Email</label>
                  <input value={email} type="email" className="w-full px-3 py-2 border rounded-lg bg-muted" disabled />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Avatar URL</label>
                  <input value={avatar} onChange={(e) => setAvatar(e.target.value)} type="text" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="https://..." />
                </div>
              </div>
              <button onClick={saveProfile} disabled={saving} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </section>
          )}

          {activeTab === 'preferences' && (
            <section className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Theme</label>
                <select value={theme} onChange={(e) => setTheme(e.target.value as any)} className="w-full px-3 py-2 border rounded-lg bg-background">
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
                <p className="text-xs text-muted-foreground mt-1">Theme is applied immediately when saved.</p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Language</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-background">
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                  <option value="de">German</option>
                  <option value="ar">Arabic</option>
                </select>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="rounded" checked={notificationsEnabled} onChange={(e) => setNotificationsEnabled(e.target.checked)} />
                <span>In-app notifications</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="rounded" checked={emailNotifications} onChange={(e) => setEmailNotifications(e.target.checked)} />
                <span>Email notifications</span>
              </label>
              <button onClick={savePreferences} disabled={saving} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </section>
          )}

          {activeTab === 'api' && (
            <section className="space-y-4">
              <p className="text-sm text-muted-foreground">Manage API tokens for external integrations. Keys are stored per user.</p>
              {SERVICE_KEYS.map((service) => {
                const provider = service.toLowerCase();
                const isConfigured = !!configuredKeys[provider];
                return (
                  <div key={service} className="p-4 border rounded-lg space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-medium">{service}</h4>
                        <p className="text-xs text-muted-foreground">{isConfigured ? 'Configured' : 'Not configured'}</p>
                      </div>
                      <span className={cn('w-2 h-2 rounded-full', isConfigured ? 'bg-green-500' : 'bg-gray-300')} />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type={revealed[provider] ? 'text' : 'password'}
                        value={apiKeys[provider] || ''}
                        onChange={(e) => updateKey(provider, e.target.value)}
                        placeholder={`${service} API token`}
                        className="flex-1 px-3 py-2 border rounded-lg bg-background text-sm"
                      />
                      <button onClick={() => setRevealed((p) => ({ ...p, [provider]: !p[provider] }))} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent">
                        {revealed[provider] ? 'Hide' : 'Show'}
                      </button>
                      <button onClick={() => saveKey(provider)} disabled={saving} className="px-3 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">Save</button>
                      <button onClick={() => deleteKey(provider)} disabled={saving || !isConfigured} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent disabled:opacity-50">Remove</button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {activeTab === 'ai' && (
            <section className="space-y-4">
              <div className="p-4 border rounded-lg space-y-3">
                <h3 className="font-semibold">Default AI Settings</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium mb-1">Default provider</label>
                    <select value={defaultProvider} onChange={(e) => { setDefaultProvider(e.target.value); const p = FREE_AI_PROVIDERS.find(x => x.id === e.target.value); if (p) setDefaultModel(p.models[0]); }} className="w-full px-3 py-2 border rounded-lg bg-background">
                      {FREE_AI_PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Default model</label>
                    <select value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-background">
                      {(FREE_AI_PROVIDERS.find((p) => p.id === defaultProvider)?.models || [defaultModel]).map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                </div>
                <button onClick={saveAIDefaults} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90">Save Defaults</button>
                <p className="text-xs text-muted-foreground">Defaults are passed to agent/chat runs. Available models are auto-discovered from your provider, so removed models are skipped automatically.</p>
              </div>

              <p className="text-sm text-muted-foreground">Configure AI providers. Free providers are marked with a badge.</p>
              {FREE_AI_PROVIDERS.map((provider) => {
                const isConfigured = !!configuredKeys[provider.id];
                return (
                  <div key={provider.id} className="p-4 border rounded-lg space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="font-medium flex items-center gap-2">
                          {provider.name}
                          {provider.free && <span className="px-2 py-0.5 text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 rounded-full">Free</span>}
                        </h4>
                        <p className="text-xs text-muted-foreground">{provider.description} • Speed: {provider.speed} • Context: {provider.context}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={cn('w-2 h-2 rounded-full', isConfigured ? 'bg-green-500' : 'bg-gray-300')} />
                        <span className="text-xs text-muted-foreground">{isConfigured ? 'Configured' : 'Not configured'}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type={revealed[provider.id] ? 'text' : 'password'}
                        value={apiKeys[provider.id] || ''}
                        onChange={(e) => updateKey(provider.id, e.target.value)}
                        placeholder={provider.keyPlaceholder}
                        className="flex-1 px-3 py-2 border rounded-lg bg-background text-sm"
                      />
                      <button onClick={() => setRevealed((p) => ({ ...p, [provider.id]: !p[provider.id] }))} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent">
                        {revealed[provider.id] ? 'Hide' : 'Show'}
                      </button>
                      <button onClick={() => saveKey(provider.id)} disabled={saving} className="px-3 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50">Save</button>
                      <button onClick={() => deleteKey(provider.id)} disabled={saving || !isConfigured} className="px-3 py-2 text-sm border rounded-lg hover:bg-accent disabled:opacity-50">Remove</button>
                    </div>
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">Available Models:</p>
                        <div className="flex flex-wrap gap-1">
                          {provider.models.map((model) => (
                            <button key={model} onClick={() => { setDefaultProvider(provider.id); setDefaultModel(model); }} className={cn('px-2 py-0.5 text-xs rounded-md font-mono border', defaultProvider === provider.id && defaultModel === model ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted hover:bg-accent')}>
                              {model}
                            </button>
                          ))}
                        </div>
                      </div>
                      <a href={provider.docs} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">Get API key</a>
                    </div>
                  </div>
                );
              })}

              <div className="mt-4 p-4 bg-muted rounded-lg">
                <h4 className="font-medium mb-2">Free AI Providers Guide</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• <strong>Groq</strong> - Free API key at console.groq.com</li>
                  <li>• <strong>Hugging Face</strong> - Free token at huggingface.co/settings/tokens</li>
                  <li>• <strong>OpenRouter</strong> - Free credits at openrouter.ai</li>
                  <li>• <strong>Ollama</strong> - Run models locally, no API key needed</li>
                  <li>• <strong>Together AI</strong> - Free credits on signup</li>
                </ul>
              </div>
            </section>
          )}

          {activeTab === 'voice' && (
            <section className="space-y-5">
              <div className="p-4 border rounded-lg space-y-4">
                <div>
                  <h3 className="font-semibold">Voice Replies</h3>
                  <p className="text-xs text-muted-foreground">Have Teamily read AI responses aloud automatically in Chats, Jarvis, and AI Tools. Every reply also has a 🔊 Listen button.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Auto-speak mode</label>
                  <div className="flex flex-wrap gap-2">
                    {([
                      ['off', 'Off', 'Manual 🔊 button only'],
                      ['assistant', 'AI replies', 'Speak every assistant response'],
                      ['all', 'All messages', 'Speak user & AI messages'],
                    ] as const).map(([mode, label, hint]) => (
                      <button
                        key={mode}
                        onClick={() => voice.updateSettings({ mode })}
                        className={cn('px-3 py-2 text-left text-sm rounded-lg border transition-colors', voice.settings.mode === mode ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}
                      >
                        <div className="font-medium">{label}</div>
                        <div className="text-[11px] text-muted-foreground">{hint}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Speech engine</label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => voice.updateSettings({ engine: 'browser' })}
                      className={cn('px-3 py-2 text-sm rounded-lg border', voice.settings.engine === 'browser' ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}
                    >
                      🔈 Built-in browser voice <span className="text-[11px] text-muted-foreground">(free, instant)</span>
                    </button>
                    <button
                      onClick={() => voice.updateSettings({ engine: 'neural' })}
                      className={cn('px-3 py-2 text-sm rounded-lg border', voice.settings.engine === 'neural' ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}
                    >
                      ✨ Neural cloud voice <span className="text-[11px] text-muted-foreground">{voiceStatus?.neuralTts ? `(${voiceStatus.provider})` : '(needs OpenAI/Groq key)'}</span>
                    </button>
                  </div>
                  {!voiceStatus?.neuralTts && (
                    <p className="text-xs text-muted-foreground mt-2">
                      Add an OpenAI or Groq key in <button onClick={() => setActiveTab('ai')} className="text-primary hover:underline">AI Providers</button> to unlock neural TTS &amp; Whisper transcription. Browser voice works with no key.
                    </p>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {voice.settings.engine === 'browser' ? (
                    <div>
                      <label className="block text-sm font-medium mb-1">System voice</label>
                      <select
                        value={voice.settings.voiceURI}
                        onChange={e => voice.updateSettings({ voiceURI: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                      >
                        <option value="">Auto (match language)</option>
                        {voice.voices.map(v => (
                          <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-sm font-medium mb-1">Neural voice</label>
                      <select
                        value={voice.settings.neuralVoice}
                        onChange={e => voice.updateSettings({ neuralVoice: e.target.value })}
                        className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                      >
                        {(voiceStatus?.neuralVoices || NEURAL_VOICES.openai).map(v => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium mb-1">Voice language</label>
                    <select
                      value={voice.settings.language}
                      onChange={e => voice.updateSettings({ language: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-background text-sm"
                    >
                      {['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ar-SA', 'hi-IN', 'ja-JP', 'zh-CN'].map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  {([
                    ['rate', 'Speed', 0.5, 2, 0.05],
                    ['pitch', 'Pitch', 0.5, 2, 0.05],
                    ['volume', 'Volume', 0, 1, 0.05],
                  ] as const).map(([key, label, min, max, step]) => (
                    <div key={key}>
                      <label className="flex items-center justify-between text-sm font-medium mb-1">
                        <span>{label}</span>
                        <span className="text-xs text-muted-foreground">{voice.settings[key].toFixed(2)}x</span>
                      </label>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={voice.settings[key]}
                        onChange={e => voice.updateSettings({ [key]: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Voice style</label>
                  <div className="flex flex-wrap gap-2">
                    {VOICE_STYLES.map(style => (
                      <button
                        key={style.id}
                        onClick={() => voice.updateSettings({ style: style.id })}
                        title={style.hint}
                        className={cn('px-3 py-1.5 text-sm rounded-lg border transition-colors', voice.settings.style === style.id ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Neural voice uses <span className="font-medium">gpt-4o-tts</span>, which sounds more natural and expressive than the older TTS model.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => voice.speak('Hello! I am Jarvis, your Teamily AI voice assistant. AI responses can now be read aloud to you.')}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 text-sm"
                  >
                    ▶ Test Voice
                  </button>
                  <button onClick={voice.stop} disabled={!voice.speaking} className="px-4 py-2 border rounded-lg hover:bg-accent text-sm disabled:opacity-50">
                    ⏹ Stop
                  </button>
                  <span className="text-xs text-muted-foreground">Tip: press ⌘K / Ctrl+K anywhere for the command palette.</span>
                </div>
              </div>

              <div className="p-4 border rounded-lg space-y-3">
                <h3 className="font-semibold">Voice Input (Dictation)</h3>
                <div>
                  <label className="block text-sm font-medium mb-1">Dictation language</label>
                  <select
                    value={voice.settings.dictationLanguage}
                    onChange={e => voice.updateSettings({ dictationLanguage: e.target.value })}
                    className="w-full md:w-64 px-3 py-2 border rounded-lg bg-background text-sm"
                  >
                    {['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ar-SA', 'hi-IN', 'ja-JP', 'zh-CN'].map(l => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>• Browser dictation: <strong>{typeof window !== 'undefined' && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) ? 'Available' : 'Not available (use Chrome or Edge)'}</strong> — click the mic in Chats or Jarvis.</p>
                  <p>• Speech playback: <strong>{voice.supported ? 'Available' : 'Not supported in this browser'}</strong> ({voice.voices.length} system voices detected)</p>
                  <p>• Neural TTS / Whisper STT: <strong>{voiceStatus?.neuralTts ? `Available via ${voiceStatus.provider}` : 'Not configured'}</strong>{voiceStatus?.ttsModel ? ` (${voiceStatus.ttsModel} / ${voiceStatus.sttModel})` : ''}</p>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'system' && (
            <section className="space-y-4">
              <div className="p-4 border rounded-lg space-y-2">
                <h3 className="font-semibold">System</h3>
                <div className="text-sm text-muted-foreground space-y-1">
                  <p><span className="font-medium text-foreground">App:</span> Teamily AI</p>
                  <p><span className="font-medium text-foreground">Version:</span> 1.0.0</p>
                  <p><span className="font-medium text-foreground">Default provider:</span> {defaultProvider}</p>
                  <p><span className="font-medium text-foreground">Default model:</span> {defaultModel}</p>
                  <p><span className="font-medium text-foreground">Configured keys:</span> {Object.keys(configuredKeys).filter(k => configuredKeys[k]).length}</p>
                </div>
              </div>

              <div className="p-4 border rounded-lg space-y-3">
                <h3 className="font-semibold">Local Cache</h3>
                <p className="text-sm text-muted-foreground">Clear locally stored UI preferences (theme/default model cache). This does not delete server data.</p>
                <button onClick={clearLocalCache} className="px-4 py-2 border rounded-lg hover:bg-accent">Clear Local Cache</button>
              </div>

              <div className="p-4 border rounded-lg space-y-3">
                <h3 className="font-semibold">Account</h3>
                <p className="text-sm text-muted-foreground">Sign out of your current session on this device.</p>
                <button onClick={() => signOut({ callbackUrl: '/' })} className="px-4 py-2 border rounded-lg hover:bg-accent">Sign out</button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
