'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Sparkles, Square, X } from 'lucide-react';
import { Grow, useSaved } from './ui';
import type { useAiWriter } from './useAiWriter';
import { useVoice } from './useVoice';

const VOICES = [['en-IN', 'English'], ['hi-IN', 'Hindi']];

/** The full AI: say in your own words what to write or change, in which length and language. */
export function AiWriter({ ai, reply, written, onClose }: { ai: ReturnType<typeof useAiWriter>; reply: boolean; written: boolean; onClose: () => void }) {
  const [instruction, setInstruction] = useState('');
  const [voiceIn, setVoiceIn] = useSaved('gk_mail_voice', 'en-IN');
  const voice = useVoice(instruction, setInstruction, ai.setError);
  const field = useRef<HTMLTextAreaElement>(null);
  const { hush } = ai, { cut } = voice;
  useEffect(() => { hush.current = cut; }, [hush, cut]);
  const run = async () => { voice.cut(); if (await ai.run(instruction)) setInstruction(''); };
  // The newest spoken words stay in view.
  useEffect(() => { if (voice.state && field.current) field.current.scrollTop = field.current.scrollHeight; }, [instruction, voice.state]);
  const select = 'h-9 min-w-0 cursor-pointer text-ellipsis max-md:flex-1 rounded-lg border border-mail-line bg-mail-card px-2 text-[13px] text-mail-ink outline-none [@media(pointer:coarse)]:h-11';
  return (
    <section aria-label="Write with AI" className="border-t border-mail-line bg-mail-sunk px-3 py-3">
      <div className="flex items-start gap-1">
        <div className="relative min-w-0 flex-1">
        <textarea ref={field} autoFocus rows={2} aria-label="What should the mail say?" value={instruction} onChange={(e) => { voice.cut(); setInstruction(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); run(); } }}
          placeholder={voice.state ? 'Say what the mail should say…' : written ? 'What should change? For example: add that breakfast is included' : reply ? 'For example: say yes, and ask how many people are coming' : 'For example: invite them to our Manali trip in January'}
          className="block max-h-36 min-h-[62px] w-full resize-none rounded-xl border border-mail-line bg-mail-card py-2 pl-3 pr-12 text-base text-mail-ink outline-none [field-sizing:content] [scrollbar-width:none] placeholder:text-mail-mute focus:border-mail-accent md:text-sm [@media(pointer:coarse)]:pr-14" />
          {/* The cursor stays in the text, so typing can go on right after. */}
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (voice.state ? voice.stop() : voice.listen(voiceIn))} disabled={!!ai.busy}
            aria-label={voice.state ? 'Stop listening' : 'Speak'} data-tip={voice.state ? 'Stop listening' : 'Speak'}
            className={`m-press absolute bottom-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-lg disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${voice.state ? 'bg-mail-accent text-white' : 'text-mail-soft hover:bg-mail-select hover:text-mail-ink'}`}>
            {voice.state && <span aria-hidden className="m-listen absolute inset-0 rounded-lg bg-mail-accent" />}
            {voice.state ? <Square className="relative h-3.5 w-3.5 fill-current" /> : <Mic className="h-[18px] w-[18px]" />}
          </button>
        </div>
        <button type="button" onClick={onClose} aria-label="Close AI" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-mail-soft hover:bg-mail-select hover:text-mail-ink"><X className="h-4 w-4" /></button>
      </div>
      <Grow show={!!voice.state}>
        <div className="flex items-center gap-1 pt-2 text-[13px] text-mail-soft">
          <span role="status" className="min-w-0 flex-1 truncate">{voice.state === 'starting' ? 'Starting the mic…' : 'Listening…'}</span>
          {VOICES.map(([code, name]) => (
            <button key={code} type="button" onMouseDown={(e) => e.preventDefault()} aria-pressed={voiceIn === code} aria-label={`I speak ${name}`}
              onClick={() => { if (voiceIn !== code) { setVoiceIn(code); voice.listen(code); } }}
              className={`m-press h-8 shrink-0 rounded-lg border px-3 font-medium [@media(pointer:coarse)]:h-11 ${voiceIn === code ? 'border-mail-line bg-mail-card text-mail-ink' : 'border-transparent hover:text-mail-ink'}`}>{name}</button>
          ))}
        </div>
      </Grow>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={run} disabled={!!ai.busy} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-mail-solid px-3.5 text-[13px] font-semibold text-mail-solid-ink transition-opacity hover:opacity-90 disabled:opacity-60 [@media(pointer:coarse)]:h-11">{ai.busy === 'panel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{ai.busy === 'panel' ? 'Writing…' : written ? 'Change it' : 'Write it'}</button>
        <select aria-label="Length" value={ai.length} onChange={(e) => ai.setLength(e.target.value)} className={select}><option value="">Length</option><option value="short">Short</option><option value="normal">Normal</option><option value="long">Long</option></select>
        <select aria-label="Language" value={ai.language} onChange={(e) => ai.setLanguage(e.target.value)} className={select}><option value="">Language</option><option value="english">English</option><option value="hinglish">Hinglish</option><option value="hindi">Hindi</option></select>
      </div>
    </section>
  );
}
