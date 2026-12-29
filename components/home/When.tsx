'use client';

import { useEffect, useState } from 'react';

/**
 * A departure as "tomorrow" or "in 4 days". The page can be served from a saved copy, so the
 * wording is worked out in the browser; until then, and for dates further off, it shows `children`.
 */
export default function When({ date, children }: { date: string; children: React.ReactNode }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const days = Math.round((Date.parse(date) - Date.parse(today)) / 864e5);
    setText(days === 1 ? 'tomorrow' : days > 1 && days <= 7 ? `in ${days} days` : '');
  }, [date]);
  return <>{text || children}</>;
}
