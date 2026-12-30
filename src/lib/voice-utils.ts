export type VoiceMode = 'off' | 'assistant' | 'all';
export type SpeechEngine = 'browser' | 'neural';
export type VoiceStyle = 'natural' | 'warm' | 'energetic' | 'calm';

export interface VoiceSettings {
  mode: VoiceMode;
  engine: SpeechEngine;
  voiceURI: string;
  neuralVoice: string;
  style: VoiceStyle;
  rate: number;
  pitch: number;
  volume: number;
  language: string;
  dictationLanguage: string;
}

export const VOICE_STYLES = [
  { id: 'natural', label: 'Natural', hint: 'Conversational, human pacing' },
  { id: 'warm', label: 'Warm', hint: 'Friendly and intimate' },
  { id: 'energetic', label: 'Energetic', hint: 'Upbeat and lively' },
  { id: 'calm', label: 'Calm', hint: 'Measured and reassuring' },
] as const;

export const VOICE_STYLE_INSTRUCTIONS: Record<VoiceStyle, string> = {
  natural:
    'Speak exactly like a real human conversational assistant: natural intonation, relaxed pacing, realistic breath pauses, warm and friendly. Do not sound robotic or read like a script.',
  warm:
    'Speak in a warm, intimate, human tone, like a trusted friend talking calmly. Use gentle expressive warmth and natural pauses. Do not sound robotic or corporate.',
  energetic:
    'Speak in an upbeat, lively, human tone with bright energy and natural emphasis. Keep it conversational and enthusiastic without sounding exaggerated or fake.',
  calm:
    'Speak in a calm, measured, reassuring human tone with slow, even pacing and soft emphasis. Sound relaxed and genuine, like a calm human speaker.',
};

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  mode: 'off',
  engine: 'neural',
  voiceURI: '',
  neuralVoice: 'coral',
  style: 'natural',
  rate: 1,
  pitch: 1,
  volume: 1,
  language: 'en-US',
  dictationLanguage: 'en-US',
};

export const NEURAL_VOICES = {
  // gpt-4o-tts voices: noticeably more natural and expressive than the legacy voices
  openai: ['coral', 'alloy', 'ash', 'ballad', 'echo', 'sage', 'shimmer', 'verse'],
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
