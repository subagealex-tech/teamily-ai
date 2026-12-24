export type VoiceMode = 'off' | 'assistant' | 'all';
export type SpeechEngine = 'browser' | 'neural';

export interface VoiceSettings {
  mode: VoiceMode;
  engine: SpeechEngine;
  voiceURI: string;
  neuralVoice: string;
  rate: number;
  pitch: number;
  volume: number;
  language: string;
  dictationLanguage: string;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  mode: 'off',
  engine: 'browser',
  voiceURI: '',
  neuralVoice: 'coral',
  rate: 1,
  pitch: 1,
  volume: 1,
  language: 'en-US',
  dictationLanguage: 'en-US',
};

export const NEURAL_VOICES = {
  openai: ['coral', 'alloy', 'ash', 'ballad', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'],
  groq: ['Ava-PlayAI', 'Fritz-PlayAI', 'Arista-PlayAI', 'Atlas-PlayAI', 'Basil-PlayAI', 'Briggs-PlayAI'],
};

export const VOICE_STORAGE_KEY = 'teamily_voice_settings';

/** Convert assistant markdown into natural spoken text. */
export function toSpeakableText(raw: string): string {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' code block omitted ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);
}
