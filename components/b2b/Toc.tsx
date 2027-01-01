'use client';

import { useEffect, useState } from 'react';
import s from './b2b.module.css';

/** The list beside the API guide. It marks the part being read. */
export default function Toc({ parts }: { parts: [id: string, label: string][] }) {
  const [here, setHere] = useState(parts[0][0]);
  useEffect(() => {
    const find = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const passed = parts.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 180);
      setHere((atEnd ? parts[parts.length - 1] : passed[passed.length - 1] ?? parts[0])[0]);
    };
    find();
    window.addEventListener('scroll', find, { passive: true });
    return () => window.removeEventListener('scroll', find);
  }, [parts]);
  return (
    <nav className={s.toc} aria-label="On this page">
      {parts.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={here === id || undefined}>{label}</a>)}
    </nav>
  );
}
