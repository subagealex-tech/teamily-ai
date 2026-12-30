'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_VOICE_SETTINGS,
  VOICE_STORAGE_KEY,
  toSpeakableText,
  VoiceSettings,
} from '@/lib/voice-utils';

interface VoiceContextValue {
  settings: VoiceSettings;
  updateSettings: (patch: Partial<VoiceSettings>) => void;
  voices: SpeechSynthesisVoice[];
  supported: boolean;
  speaking: boolean;
  speakingId: string | null;
  neuralAvailable: boolean;
  speak: (text: string, id?: string, opts?: { forceEngine?: 'browser' | 'neural' }) => Promise<void>;
  stop: () => void;
  toggleSpeak: (text: string, id?: string) => Promise<void>;
  shouldAutoSpeak: (role?: string) => boolean;
  autoSpeak: (text: string, role?: string, id?: string) => void;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_VOICE_SETTINGS);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [neuralAvailable, setNeuralAvailable] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const clearWatchdog = () => {
    if (watchdogRef.current) { clearTimeout(watchdogRef.current); watchdogRef.current = null; }
  };

  const stop = useCallback(() => {
    clearWatchdog();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    utteranceRef.current = null;
    setSpeaking(false);
    setSpeakingId(null);
  }, []);

  // Load persisted settings + available browser voices + neural capability
  useEffect(() => {
    try {
      const saved = localStorage.getItem(VOICE_STORAGE_KEY);
      if (saved) setSettings({ ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(saved) });
    } catch {}

    const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
    setSupported(hasSpeech);
    if (hasSpeech) {
      const loadVoices = () => setVoices(window.speechSynthesis.getVoices() || []);
      loadVoices();
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, []);

  useEffect(() => {
    fetch('/api/voice/status')
      .then(r => r.ok ? r.json() : null)
      .then(j => { if (j?.neuralTts) setNeuralAvailable(true); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onSettings = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) setSettings({ ...DEFAULT_VOICE_SETTINGS, ...detail });
    };
    const onStop = () => stop();
    window.addEventListener('teamily:voice-settings', onSettings);
    window.addEventListener('teamily:voice-stop', onStop);
    return () => {
      window.removeEventListener('teamily:voice-settings', onSettings);
      window.removeEventListener('teamily:voice-stop', onStop);
    };
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(next)); } catch {}
      window.dispatchEvent(new CustomEvent('teamily:voice-settings', { detail: next }));
      return next;
    });
  }, []);

  const speakBrowser = useCallback((clean: string, id?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const preferred = voices.find(v => v.voiceURI === settings.voiceURI)
      || voices.find(v => /google us english|microsoft .* (natural|online)|samantha|serena|zira|aria|jenny|aria/i.test(v.name) && v.lang.toLowerCase().startsWith(settings.language.split('-')[0].toLowerCase()))
      || voices.find(v => v.lang === settings.language)
      || voices.find(v => v.lang.toLowerCase().startsWith(settings.language.split('-')[0].toLowerCase()));
    if (preferred) utterance.voice = preferred;
    utterance.lang = preferred?.lang || settings.language;
    utterance.rate = settings.rate;
    utterance.pitch = settings.pitch;
    utterance.volume = settings.volume;
    utterance.onstart = () => { setSpeaking(true); setSpeakingId(id ?? null); };
    utterance.onend = () => { clearWatchdog(); setSpeaking(false); setSpeakingId(null); };
    utterance.onerror = () => { clearWatchdog(); setSpeaking(false); setSpeakingId(null); };
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    clearWatchdog();
    watchdogRef.current = setTimeout(() => {
      if (utteranceRef.current === utterance) stop();
    }, Math.max(15_000, clean.length * 120));
  }, [voices, settings.voiceURI, settings.language, settings.rate, settings.pitch, settings.volume, stop]);

  const speak = useCallback(async (text: string, id?: string, opts?: { forceEngine?: 'browser' | 'neural' }) => {
    const clean = toSpeakableText(text);
    if (!clean) return;
    stop();

    const engine = opts?.forceEngine || settings.engine;
    if (engine === 'neural') {
      try {
        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, voice: settings.neuralVoice, style: settings.style, speed: settings.rate }),
        });
        if (!res.ok) throw new Error('Neural TTS unavailable');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        objectUrlRef.current = url;
        audio.volume = settings.volume;
        setSpeaking(true);
        setSpeakingId(id ?? null);
        audio.onended = () => { clearWatchdog(); stop(); };
        audio.onerror = () => { clearWatchdog(); stop(); };
        await audio.play();
        clearWatchdog();
        watchdogRef.current = setTimeout(stop, 60_000);
        return;
      } catch {
        // Graceful fallback to built-in browser speech
      }
    }
    speakBrowser(clean, id);
  }, [settings.engine, settings.neuralVoice, settings.rate, settings.volume, speakBrowser, stop]);

  const toggleSpeak = useCallback(async (text: string, id?: string) => {
    if (speaking && (speakingId === id || !id)) {
      stop();
      return;
    }
    await speak(text, id);
  }, [speaking, speakingId, stop, speak]);

  const shouldAutoSpeak = useCallback((role?: string) => {
    if (settings.mode === 'off') return false;
    if (settings.mode === 'all') return true;
    return role !== 'USER' && role !== 'user';
  }, [settings.mode]);

  const autoSpeak = useCallback((text: string, role?: string, id?: string) => {
    if (!shouldAutoSpeak(role)) return;
    void speak(text, id);
  }, [shouldAutoSpeak, speak]);

  return (
    <VoiceContext.Provider value={{
      settings, updateSettings, voices, supported, speaking, speakingId, neuralAvailable,
      speak, stop, toggleSpeak, shouldAutoSpeak, autoSpeak,
    }}>
      {children}
      {speaking && (
        <div className="fixed bottom-5 left-5 z-[80] flex items-center gap-3 px-4 py-2.5 rounded-2xl border bg-card/95 backdrop-blur shadow-xl">
          <div className="flex items-end gap-0.5 h-4">
            {[0, 1, 2, 3, 4].map(i => (
              <span key={i} className="w-0.5 rounded-full bg-primary voice-bar" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
          <span className="text-xs font-medium">Speaking…</span>
          <button onClick={stop} className="text-xs px-2.5 py-1 rounded-lg bg-muted hover:bg-accent">Stop</button>
        </div>
      )}
    </VoiceContext.Provider>
  );
}

export function useVoice(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) throw new Error('useVoice must be used inside VoiceProvider');
  return ctx;
}
