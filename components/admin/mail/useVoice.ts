'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The mic is blocked. Allow the microphone for this site in your browser, then press the mic again.',
  'service-not-allowed': 'The mic is blocked. Allow the microphone for this site in your browser, then press the mic again.',
  'audio-capture': 'No microphone was found. Connect one, then press the mic again.',
  network: 'Your voice could not be turned into text. Check your internet, or open the mailbox in Chrome or Edge.',
};
const NO_VOICE = 'Speaking does not work in this browser. Open the mailbox in Chrome, Edge or Safari.';
const SILENCE = 'I did not hear anything. Press the mic and speak again.';

/** Speech to text by the browser itself. The words go behind what is already written, while you speak. */
export function useVoice(text: string, setText: (v: string) => void, setError: (v: string) => void) {
  const [state, setState] = useState<'' | 'starting' | 'on'>('');
  const latest = useRef(text);
  latest.current = text;
  const now = useRef<any>(null);
  const stopping = useRef(false);

  /** Off at once: words that still come in are left out. */
  const cut = useCallback(() => {
    const r = now.current;
    now.current = null;
    try { r?.abort(); } catch { /* already over */ }
    setState('');
  }, []);
  useEffect(() => cut, [cut]);

  const listen = (lang: string, again = false) => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) { setError(NO_VOICE); return; }
    if (!again) { cut(); setError(''); setState('starting'); }
    stopping.current = false;
    const r = new Recognition();
    const base = latest.current.trimEnd();
    let heard = false, problem = '';
    r.lang = lang;
    r.interimResults = true;
    // Android repeats words when it listens without a break: there it goes on phrase by phrase.
    r.continuous = !/Android/i.test(navigator.userAgent);
    r.onaudiostart = () => { if (now.current === r && !stopping.current) setState('on'); };
    r.onresult = (e: any) => {
      if (now.current !== r) return;
      const said = Array.from(e.results as ArrayLike<any>, (x) => x[0].transcript.trim()).filter(Boolean).join(' ');
      if (!said) return;
      heard = true;
      latest.current = base ? `${base} ${said}` : said;
      setText(latest.current);
    };
    r.onerror = (e: any) => { if (e.error !== 'no-speech' && e.error !== 'aborted') problem = PROBLEMS[e.error] || NO_VOICE; };
    r.onend = () => {
      if (now.current !== r) return;
      // Browsers stop after a pause. It goes on until a whole round stays silent.
      if (heard && !problem && !stopping.current) { listen(lang, true); return; }
      now.current = null;
      setState('');
      if (problem) setError(problem); else if (!heard && !again && !stopping.current) setError(SILENCE);
    };
    now.current = r;
    try { r.start(); } catch { cut(); setError(NO_VOICE); }
  };

  /** Off, but the last words are still written down. */
  const stop = () => { stopping.current = true; setState(''); try { now.current?.stop(); } catch { cut(); } };

  return { state, listen: (lang: string) => listen(lang), stop, cut };
}
