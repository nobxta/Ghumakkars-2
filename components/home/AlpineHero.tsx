'use client';

import { useEffect, useRef, useState } from 'react';
import WinterScene from '@/components/winter/WinterScene';
import { useWinter } from '@/components/winter/WinterSeason';
import { can3D, useWorld } from './useWorld';
import type { World } from './alpine';
import styles from './home.module.css';

/** The 3D valley behind the hero. Visitors whose browser can't run it get the drawn winter scene instead. */
export default function AlpineHero() {
  const winter = useWinter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const [mode, setMode] = useState<'waiting' | '3d' | 'drawn'>('waiting');

  useEffect(() => setMode(can3D() ? '3d' : 'drawn'), []);
  useWorld(canvas, winter, mode === '3d', (w) => { world.current = w; }, () => setMode('drawn'));

  useEffect(() => {
    const move = () => world.current?.travel(Math.min(1, window.scrollY / window.innerHeight));
    window.addEventListener('scroll', move, { passive: true });
    return () => window.removeEventListener('scroll', move);
  }, []);

  if (mode === 'drawn') return <WinterScene />;
  return (
    <div className={styles.scene} aria-hidden="true">
      {mode === '3d' && <canvas ref={canvas} className={styles.world} />}
    </div>
  );
}
