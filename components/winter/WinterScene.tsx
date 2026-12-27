'use client';

/**
 * SEASONAL: winter backdrop for the home page hero.
 *
 * It switches itself off after the date in season.ts.
 *
 * To delete the code completely:
 *   1. Delete every line marked "WINTER" in app/page.tsx and in components/
 *      Hero, Stats, Trips, DestinationsSwiper, Features, FAQ, Testimonials,
 *      Newsletter and CTA
 *   2. Delete the components/winter folder
 */
import { useEffect, useRef } from 'react';
import Pine from './Pine';
import Snowfall from './Snowfall';
import Snowman from './Snowman';
import { startSceneMotion } from './sceneMotion';
import { useWinter } from './WinterSeason';
import styles from './winter.module.css';

/** Snow-covered peak: a lit left face and a shaded right face, split by a jagged ridge. */
function Peak({ x, y, left, right, base, lit, shade }: {
  x: number; y: number; left: number; right: number; base: number; lit: string; shade: string;
}) {
  const h = base - y;
  const ridge = [[0.13, 0.018], [0.24, -0.012], [0.4, 0.04], [0.52, 0.018], [0.72, 0.075], [1, 0.05]]
    .map(([down, across]) => `${(x + across * (left + right)).toFixed(1)},${(y + down * h).toFixed(1)}`);
  return (
    <g>
      <polygon points={`${x},${y} ${ridge.join(' ')} ${x - left},${base}`} fill={lit} />
      <polygon points={`${x},${y} ${x + right},${base} ${[...ridge].reverse().join(' ')}`} fill={shade} />
    </g>
  );
}

/** Ropeway cabin. It hangs from (22, 5) and swings from there. */
function Cabin() {
  return (
    <div className={styles.cabin} data-cabin>
      <svg viewBox="0 0 44 62" width="44" height="62">
        <circle cx="22" cy="5" r="3.4" fill="#4a3f66" />
        <path d="M22 5 V22" stroke="#4a3f66" strokeWidth="2" />
        <rect x="4" y="22" width="36" height="32" rx="8" fill="#7c3aed" />
        <path d="M4 42 H40 V46 A8 8 0 0 1 32 54 H12 A8 8 0 0 1 4 46Z" fill="#5b21b6" />
        <rect x="8" y="28" width="12.5" height="12" rx="3" fill="#fde9c0" />
        <rect x="23.5" y="28" width="12.5" height="12" rx="3" fill="#fde9c0" />
        <path d="M3 27 C3 20 9 17.5 15 18.5 C20 15.5 27 16 31 18.5 C37 18 41 21 41 27 Q38 30 34.5 26.5 Q29 30 24 26.5 Q18 30.5 13 26.5 Q7 30.5 3 27Z" fill="#fbfcff" />
      </svg>
    </div>
  );
}

export default function WinterScene() {
  return useWinter() ? <Scene /> : null;
}

function Scene() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? startSceneMotion(ref.current) : undefined), []);

  return (
    <div ref={ref} className={styles.scene} aria-hidden="true">
      <div className={styles.sky} />

      <svg className={styles.mountains} data-tilt="-9,-4,1.03" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice">
        <g opacity="0.7">
          <Peak x={330} y={120} left={300} right={260} base={420} lit="#e6ecfc" shade="#bcc8ee" />
          <Peak x={760} y={90} left={320} right={310} base={420} lit="#e6ecfc" shade="#bcc8ee" />
          <Peak x={1180} y={110} left={290} right={300} base={420} lit="#e6ecfc" shade="#bcc8ee" />
        </g>
        <Peak x={110} y={150} left={280} right={300} base={420} lit="#f7f9ff" shade="#aebbe8" />
        <Peak x={540} y={215} left={240} right={250} base={420} lit="#f7f9ff" shade="#b4c0ea" />
        <Peak x={960} y={200} left={260} right={250} base={420} lit="#f7f9ff" shade="#b4c0ea" />
        <Peak x={1340} y={140} left={310} right={260} base={420} lit="#f7f9ff" shade="#aebbe8" />
      </svg>

      <div className={styles.mist} />

      <div className={styles.ropeway} data-ropeway>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M-5 22 Q50 78 105 4" fill="none" stroke="#6c659f" strokeOpacity="0.75" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <Cabin />
        <Cabin />
      </div>

      <svg className={styles.ground} viewBox="0 0 1440 160" preserveAspectRatio="none">
        <path d="M0 62 C220 10 430 24 660 66 S1130 96 1440 34 V160 H0Z" fill="#dfe6fa" />
        <path d="M0 96 C260 58 470 118 760 104 S1220 60 1440 92 V160 H0Z" fill="#fafbff" />
      </svg>

      <svg className={`${styles.pines} ${styles.pinesLeft}`} data-tilt="-20,0,1" viewBox="0 0 360 300">
        <Pine x={262} y={270} s={0.72} tone="#8580b8" />
        <Pine x={172} y={276} s={1.1} tone="#6c659f" />
        <Pine x={66} y={290} s={1.62} />
      </svg>
      <svg className={`${styles.pines} ${styles.pinesRight}`} data-tilt="-20,0,1" viewBox="0 0 360 300">
        <Pine x={84} y={272} s={0.66} tone="#8580b8" />
        <Pine x={296} y={288} s={1.5} />
        <Pine x={188} y={280} s={1.02} tone="#6c659f" />
      </svg>

      {[[17, 11], [39, 5], [58, 9], [83, 12]].map(([left, bottom], i) => (
        <span key={left} className={styles.glint} style={{ left: `${left}%`, bottom: `${bottom}%`, animationDelay: `${i * 1.7}s` }} />
      ))}

      <Snowman className={styles.snowman} />
      <Snowfall className={styles.snow} />
    </div>
  );
}
