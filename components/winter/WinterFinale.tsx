'use client';

/**
 * SEASONAL: winter dressing for the purple closing section: icicles above,
 * falling snow, and a snowdrift that runs into the white footer.
 */
import { useEffect, useRef } from 'react';
import Pine from './Pine';
import Snowfall from './Snowfall';
import { startSceneMotion } from './sceneMotion';
import { useWinter } from './WinterSeason';
import styles from './winter.module.css';

const wave = (i: number, a: number, b: number) => (Math.sin(i * a) + Math.sin(i * b)) / 2;

// Uneven on purpose: long and short icicles at irregular gaps, the same on every load.
const ICICLES = Array.from({ length: 46 }, (_, i) => {
  const x = i * 32 + wave(i, 2.3, 5.1) * 13;
  const half = 6 + wave(i, 1.7, 3.9) * 2.5;
  const tip = 30 + wave(i, 2.9, 1.3) * 19 + wave(i, 0.31, 0.17) * 12;
  const p = (n: number) => n.toFixed(1);
  return {
    body: `M${p(x - half)} 6 Q${p(x - half * 0.35)} ${p(tip * 0.55)} ${p(x)} ${p(tip)} Q${p(x + half * 0.35)} ${p(tip * 0.55)} ${p(x + half)} 6Z`,
    shine: `M${p(x - half * 0.3)} 12 L${p(x - half * 0.05)} ${p(tip * 0.72)}`,
  };
});

export default function WinterFinale() {
  return useWinter() ? <Finale /> : null;
}

function Finale() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? startSceneMotion(ref.current) : undefined), []);

  return (
    <div ref={ref} className={styles.finale} aria-hidden="true">
      <Snowfall className={styles.snow} density={0.8} clearCentre />

      <svg className={styles.icicles} viewBox="0 0 1440 72" preserveAspectRatio="xMidYMin slice">
        <defs>
          <linearGradient id="winter-ice" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.4" stopColor="#dfe8ff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#c7d6ff" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        {ICICLES.map(({ body, shine }) => (
          <g key={body}>
            <path d={body} fill="url(#winter-ice)" />
            <path d={shine} stroke="#fff" strokeOpacity="0.8" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        ))}
        <path d="M0 0 H1440 V9 C1330 17 1250 7 1130 12 S920 17 800 10 S560 16 430 11 S180 17 0 9Z" fill="#fff" />
      </svg>
      {[14, 47, 81].map((left, i) => (
        <span key={left} className={styles.drop} style={{ left: `${left}%`, top: 'clamp(26px, 3.6vw, 44px)', animationDelay: `${i * 1.9}s` }} />
      ))}

      <svg className={styles.drift} viewBox="0 0 1440 96" preserveAspectRatio="none">
        <path d="M0 44 C200 4 420 22 660 48 S1160 74 1440 18 V96 H0Z" fill="#d3defa" opacity="0.75" />
        <path d="M0 66 C250 32 480 84 780 70 S1230 38 1440 60 V96 H0Z" fill="#fff" />
      </svg>
      <svg className={styles.finalePines} style={{ left: '1%' }} viewBox="0 0 280 240">
        <Pine x={176} y={222} s={0.72} tone="#6d5fb0" />
        <Pine x={80} y={226} s={1.2} tone="#4c3d8f" />
      </svg>
      <svg className={styles.finalePines} style={{ right: '1%' }} viewBox="0 0 280 240">
        <Pine x={100} y={226} s={0.8} tone="#6d5fb0" />
        <Pine x={204} y={224} s={1.26} tone="#4c3d8f" />
      </svg>
    </div>
  );
}
