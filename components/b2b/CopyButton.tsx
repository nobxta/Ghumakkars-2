'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function CopyButton({ text, label = 'Copy', className = 'btn btn-secondary btn-sm' }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<'' | 'done' | 'failed'>('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState(''), 1800);
  };
  return (
    <button type="button" onClick={copy} className={className} aria-live="polite">
      {state === 'done' ? <Check aria-hidden /> : <Copy aria-hidden />}
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Copy it by hand' : label}
    </button>
  );
}
