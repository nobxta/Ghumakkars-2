'use client';

import { useRef, useState } from 'react';
import type { ComposeStart } from './MailComposer';
import { mailApi } from './shared';

const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The AI writes plain text with "- " lists, **bold** and [words](link); everything else is shown as it is. */
export function textToHtml(text: string) {
  const inline = (v: string) => escapeHtml(v)
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^[\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s()"]+)\)|https?:\/\/[^\s<>()"]*[^\s<>()".,;:!?]/g, (all, words, url) => `<a href="${url || all}">${words || all}</a>`);
  return text.replace(/\r/g, '').split(/\n{2,}/).map((block) => {
    const out: string[] = [];
    let list: string[] = [], lines: string[] = [];
    const flush = () => {
      if (lines.length) out.push(`<p>${lines.map(inline).join('<br>')}</p>`);
      if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`);
      lines = []; list = [];
    };
    for (const line of block.split('\n').filter((l) => l.trim())) {
      const item = line.match(/^\s*[-•]\s+(.*)$/);
      if (item ? lines.length : list.length) flush();
      if (item) list.push(item[1]); else lines.push(line);
    }
    flush();
    return out.join('');
  }).join('');
}

const marker = (n: number) => `[[BLOCK ${n}]]`;

/** The text for the AI. Detail tables and buttons go out as markers, so the AI cannot lose or change them. */
export function takeBlocks(editor: HTMLElement) {
  const blocks: string[] = [];
  const copy = editor.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.hidden = false;
  copy.querySelectorAll('[data-gk]').forEach((el) => {
    const whole = el.tagName === 'A' && el.parentElement !== copy && el.parentElement?.textContent === el.textContent ? el.parentElement! : el;
    blocks.push(whole.outerHTML);
    const p = document.createElement('p');
    p.textContent = marker(blocks.length);
    whole.replaceWith(p);
  });
  // Lists, bold words and links go along as signs, or they would be plain text afterwards.
  copy.querySelectorAll('li').forEach((el) => el.prepend('- '));
  copy.querySelectorAll('b, strong').forEach((el) => { if (el.textContent?.trim() && !/[\n*]/.test(el.textContent)) el.textContent = `**${el.textContent.trim()}**${/\s$/.test(el.textContent) ? ' ' : ''}`; });
  copy.querySelectorAll('a[href]').forEach((el) => {
    const url = el.getAttribute('href')!, words = el.textContent?.trim() || '';
    if (words && words !== url && /^(https?:|mailto:)/.test(url)) el.textContent = `[${words}](${url})`;
  });
  // innerText needs the text on the page, or it comes without line breaks.
  copy.style.cssText = 'position:fixed;left:-9999px;top:0;width:600px';
  document.body.appendChild(copy);
  const text = copy.innerText.trim();
  copy.remove();
  return { text, blocks };
}

export function putBlocks(html: string, blocks: string[]) {
  let out = html;
  blocks.forEach((block, i) => {
    const m = marker(i + 1).replace(/[[\]]/g, '\\$&');
    const line = new RegExp(`<p>\\s*(?:<b>)?${m}(?:</b>)?\\s*</p>`);
    if (line.test(out)) out = out.replace(line, () => block);
    else if (out.includes(marker(i + 1))) out = out.replace(marker(i + 1), () => `</p>${block}<p>`);
    else {
      // The AI left it out: it goes above the closing line.
      const last = out.lastIndexOf('<p>');
      out = last > 0 ? out.slice(0, last) + block + out.slice(last) : out + block;
    }
  });
  return out.replace(/\[\[BLOCK \d+\]\]/g, '').replace(/<p>(\s|<br>)*<\/p>/g, '');
}

export type AiDraft = { to: string; fromName: string; subject: string; body: string; html: string; blocks: string[]; source: ComposeStart['source'] };

/** One AI for the panel and for the quick chips, so both share busy, error and Undo. */
export function useAiWriter(getDraft: () => AiDraft, onWritten: (mail: { html: string; subject?: string }) => void) {
  // Empty: the AI follows the instruction and the mail it answers.
  const [length, setLength] = useState('');
  const [language, setLanguage] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [before, setBefore] = useState<{ html: string; subject: string } | null>(null);
  const running = useRef(false);
  /** Turns the mic of the panel off. */
  const hush = useRef<(() => void) | null>(null);

  /** True when the mail was written. */
  const run = async (what: string, name = 'panel') => {
    if (running.current) return false;
    if (!what.trim()) { setError('Tell the AI what the mail should say.'); return false; }
    const { html, blocks, ...draft } = getDraft();
    running.current = true;
    setBusy(name); setError('');
    try {
      const result = await mailApi<{ subject: string; body: string; check: string[] }>('/api/admin/mail/ai', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, instruction: what, length, language }),
      });
      setBefore({ html, subject: draft.subject });
      onWritten({ html: putBlocks(textToHtml(result.body), blocks), subject: result.subject || draft.subject });
      if (result.check?.length) setError(`Check before you send: ${result.check.join(', ')}. The AI wrote this, but it is not in your trips or your instruction.`);
      return true;
    } catch (e: any) { setError(e.message); return false; } finally { running.current = false; setBusy(''); }
  };

  const undo = () => { if (before) { onWritten(before); setBefore(null); } };
  return { length, setLength, language, setLanguage, busy, error, setError, before, run, undo, hush };
}
