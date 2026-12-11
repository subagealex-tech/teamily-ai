'use client';

import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

const FREE_AI_PROVIDERS = [
  { id: 'groq', name: 'Groq', description: 'Ultra-fast inference', free: true, keyPlaceholder: 'gsk_...', models: ['llama-3.1-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768', 'gemma2-9b-it'], speed: 'Very Fast', context: '32K-128K' },
  { id: 'huggingface', name: 'Hugging Face', description: 'Open source models', free: true, keyPlaceholder: 'hf_...', models: ['meta-llama/Llama-3.1-8B-Instruct', 'mistralai/Mistral-7B-Instruct-v0.3', 'microsoft/Phi-3-mini-4k-instruct'], speed: 'Medium', context: '4K-8K' },
  { id: 'openrouter', name: 'OpenRouter', description: 'Multiple providers', free: true, keyPlaceholder: 'sk-or-...', models: ['meta-llama/llama-3.1-8b-instruct:free', 'google/gemma-2-9b-it:free', 'mistralai/mistral-7b-instruct:free', 'microsoft/phi-3-mini-128k-instruct:free'], speed: 'Fast', context: '8K-128K' },
  { id: 'together', name: 'Together AI', description: 'Open models', free: true, keyPlaceholder: '...', models: ['meta-llama/Llama-3-70b-chat-hf', 'mistralai/Mixtral-8x7B-Instruct-v0.1', 'Qwen/Qwen2-72B-Instruct'], speed: 'Fast', context: '32K' },
  { id: 'ollama', name: 'Ollama', description: 'Local models', free: true, keyPlaceholder: 'Not required', models: ['llama3.1', 'mistral', 'codellama', 'phi3', 'gemma2'], speed: 'Depends on hardware', context: '4K-128K' },
  { id: 'openai', name: 'OpenAI', description: 'GPT models', free: false, keyPlaceholder: 'sk-...', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'], speed: 'Fast', context: '128K' },
  { id: 'anthropic', name: 'Anthropic', description: 'Claude models', free: false, keyPlaceholder: 'sk-ant-...', models: ['claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307'], speed: 'Fast', context: '200K' },
];

export function SettingsView() {
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'api' | 'ai'>('profile');

  useEffect(() => {
    const stored = localStorage.getItem('api_keys');
    if (stored) {
      try { setApiKeys(JSON.parse(stored)); } catch {}
    }
  }, []);

  const saveKeys = () => {
    localStorage.setItem('api_keys', JSON.stringify(apiKeys));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const updateKey = (provider: string, key: string) => {
    setApiKeys(prev => ({ ...prev, [provider]: key }));
  };

  return (
    <div className="flex-1 flex flex-col p-6 max-w-3xl mx-auto overflow-y-auto">
      <h2 className="text-2xl font-bold mb-6">Settings</h2>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-border">
        {(['profile', 'preferences', 'api', 'ai'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 transition-colors',
              activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            {tab === 'profile' ? 'Profile' : tab === 'preferences' ? 'Preferences' : tab === 'api' ? 'API Keys' : 'AI Providers'}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
        <section className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium mb-1">Name</label>
              <input type="text" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="Your name" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Email</label>
              <input type="email" className="w-full px-3 py-2 border rounded-lg bg-background" placeholder="your@email.com" disabled />
            </div>
          </div>
        </section>
      )}

      {activeTab === 'preferences' && (
        <section className="space-y-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="rounded" defaultChecked />
            <span>Email notifications</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="rounded" defaultChecked />
            <span>Push notifications</span>
          </label>
          <div>
            <label className="block text-sm font-medium mb-1">Theme</label>
            <select className="w-full px-3 py-2 border rounded-lg bg-background">
              <option>System</option>
              <option>Light</option>
              <option>Dark</option>
            </select>
          </div>
        </section>
      )}

      {activeTab === 'api' && (
        <section className="space-y-4">
          <p className="text-sm text-muted-foreground">Manage your API integrations for external services</p>
          {['GitHub', 'Slack', 'Notion', 'Linear', 'Figma'].map(service => (
            <div key={service} className="flex items-center gap-3 p-3 border rounded-lg">
              <div className="flex-1">
                <h4 className="font-medium">{service}</h4>
                <input
                  type="password"
                  value={apiKeys[service.toLowerCase()] || ''}
                  onChange={e => updateKey(service.toLowerCase(), e.target.value)}
                  placeholder={`${service} API token`}
                  className="w-full mt-1 px-3 py-1.5 border rounded-lg bg-background text-sm"
                />
              </div>
              <button
                onClick={saveKeys}
                className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
              >
                Save
              </button>
            </div>
          ))}
          {saved && <p className="text-sm text-green-600">Saved successfully!</p>}
        </section>
      )}

      {activeTab === 'ai' && (
        <section className="space-y-4">
          <p className="text-sm text-muted-foreground">Configure AI providers. Free providers are marked with a badge.</p>
          {FREE_AI_PROVIDERS.map(provider => (
            <div key={provider.id} className="p-4 border rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium flex items-center gap-2">
                    {provider.name}
                    {provider.free && (
                      <span className="px-2 py-0.5 text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 rounded-full">Free</span>
                    )}
                  </h4>
                  <p className="text-xs text-muted-foreground">{provider.description} • Speed: {provider.speed} • Context: {provider.context}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn(
                    'w-2 h-2 rounded-full',
                    apiKeys[provider.id] ? 'bg-green-500' : 'bg-gray-300'
                  )} />
                  <span className="text-xs text-muted-foreground">
                    {apiKeys[provider.id] ? 'Connected' : 'Not configured'}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKeys[provider.id] || ''}
                  onChange={e => updateKey(provider.id, e.target.value)}
                  placeholder={provider.keyPlaceholder}
                  className="flex-1 px-3 py-1.5 border rounded-lg bg-background text-sm"
                />
                <button
                  onClick={saveKeys}
                  className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
                >
                  Save
                </button>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Available Models:</p>
                <div className="flex flex-wrap gap-1">
                  {provider.models.map(model => (
                    <span key={model} className="px-2 py-0.5 text-xs bg-muted rounded-md font-mono">
                      {model}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {saved && <p className="text-sm text-green-600">Saved successfully!</p>}
          <div className="mt-4 p-4 bg-muted rounded-lg">
            <h4 className="font-medium mb-2">Free AI Providers Guide</h4>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• <strong>Groq</strong> - Get free API key at console.groq.com</li>
              <li>• <strong>Hugging Face</strong> - Get free token at huggingface.co/settings/tokens</li>
              <li>• <strong>OpenRouter</strong> - Get free credits at openrouter.ai</li>
              <li>• <strong>Ollama</strong> - Run models locally, no API key needed</li>
              <li>• <strong>Together AI</strong> - Free credits on signup</li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
