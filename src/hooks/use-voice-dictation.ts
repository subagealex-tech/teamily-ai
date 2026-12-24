'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Options {
  onTranscript: (text: string) => void;
  language?: string;
  append?: boolean;
}

export function useVoiceDictation({ onTranscript, language = 'en-US', append = false }: Options) {
  const [isListening, setIsListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recognitionRef = useRef<any>(null);
  const callbackRef = useRef(onTranscript);
  const appendRef = useRef(append);

  useEffect(() => { callbackRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { appendRef.current = append; }, [append]);

  const supported = typeof window !== 'undefined' && !!(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );

  const stop = useCallback(() => {
    try { recognitionRef.current?.stop(); } catch {}
    setIsListening(false);
    setInterim('');
  }, []);

  const start = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setError('Voice dictation is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    try { recognitionRef.current?.abort(); } catch {}
    const rec = new SR();
    rec.lang = language || 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    setError('');
    setInterim('');

    rec.onstart = () => setIsListening(true);
    rec.onresult = (event: any) => {
      let final = '';
      let partial = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i]?.[0]?.transcript || '';
        if (event.results[i]?.isFinal) final += text;
        else partial += text;
      }
      setInterim(partial);
      if (final.trim()) {
        callbackRef.current(appendRef.current ? final.trim() : final.trim());
      }
    };
    rec.onerror = (event: any) => {
      const message = event?.error === 'not-allowed'
        ? 'Microphone permission denied. Allow mic access in your browser.'
        : event?.error === 'no-speech'
          ? 'No speech detected. Try again.'
          : event?.error || 'Voice dictation failed';
      if (event?.error !== 'aborted') setError(message);
      setIsListening(false);
      setInterim('');
    };
    rec.onend = () => {
      setIsListening(false);
      setInterim('');
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch (e) {
      setError('Could not start microphone.');
      setIsListening(false);
    }
  }, [language]);

  const toggle = useCallback(() => {
    if (isListening) stop();
    else start();
  }, [isListening, start, stop]);

  useEffect(() => () => {
    try { recognitionRef.current?.abort(); } catch {}
  }, []);

  return { supported, isListening, interim, error, start, stop, toggle };
}
