'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './trips.module.css';

const WORD_MS = 2600;

/**
 * Search and Filter in one bar. While it is empty the hint goes through places
 * that really have trips ("Search Manali", "Search Udaipur").
 */
export default function SearchBar({ query, onQuery, places, filtering, onFilter }: {
  query: string;
  onQuery: (query: string) => void;
  places: string[];
  filtering: boolean;
  onFilter: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [turn, setTurn] = useState(0);
  const [focused, setFocused] = useState(false);
  const idle = !query && !focused && places.length > 1;

  useEffect(() => {
    if (!idle || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => { if (!document.hidden) setTurn((t) => t + 1); }, WORD_MS);
    return () => window.clearInterval(timer);
  }, [idle]);

  const place = places.length ? places[turn % places.length] : 'trips';

  return (
    <div className={styles.bar} role="search">
      <svg className={styles.glass} viewBox="0 0 20 20" aria-hidden><circle cx="9" cy="9" r="5.75" /><path d="m13.4 13.4 3.6 3.6" /></svg>
      <div className={styles.field}>
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label="Search trips or places"
        />
        {!query && <span aria-hidden className={styles.hint}>Search <b key={turn} className={turn ? styles.turn : undefined}>{place}</b></span>}
      </div>
      {query && (
        <button type="button" aria-label="Clear search" className={`${styles.clear} no-min-touch`} onClick={() => { onQuery(''); inputRef.current?.focus(); }}>
          <svg viewBox="0 0 20 20" aria-hidden><path d="m6 6 8 8m0-8-8 8" /></svg>
        </button>
      )}
      <button type="button" aria-haspopup="dialog" aria-label={filtering ? 'Filter, in use' : 'Filter'} onClick={onFilter} className={`${styles.filter} ${filtering ? styles.on : ''} no-min-touch`}>
        <svg viewBox="0 0 20 20" aria-hidden><path d="M3 6.5h7.5m5 0H17M3 13.5h1.5m5 0H17" /><circle cx="13" cy="6.5" r="2.25" /><circle cx="7" cy="13.5" r="2.25" /></svg>
        <span>Filter</span>
      </button>
    </div>
  );
}
