'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { World } from './alpine';

/** Should this visitor get 3D at all? Not on data saver, and not without WebGL. */
export function can3D() {
  if ((navigator as any).connection?.saveData) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Builds the 3D world on a canvas shortly before it scrolls into view, and runs it only
 * while it is on screen. `onFail` is called if it can't start.
 */
export function useWorld(
  canvasRef: RefObject<HTMLCanvasElement>,
  winter: boolean,
  enabled: boolean,
  onReady?: (world: World) => void,
  onFail?: () => void,
) {
  const latest = useRef({ winter, onReady, onFail });
  latest.current = { winter, onReady, onFail };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;
    let world: World | null = null;
    let gone = false, loading = false, visible = false;
    const still = prefersStill();

    const load = async () => {
      loading = true;
      try {
        const { createAlpine } = await import('./alpine');
        if (gone) return;
        world = createAlpine(canvas, { winter: latest.current.winter, light: window.innerWidth < 768 });
        latest.current.onReady?.(world);
        world.still();
        canvas.dataset.ready = '';
        if (visible && !still && !document.hidden) world.start();
      } catch {
        if (!gone) latest.current.onFail?.();
      }
    };

    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting && !loading) load(); }, { rootMargin: '120% 0px' });
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !still && !document.hidden) world?.start();
      else world?.stop();
    });
    near.observe(canvas);
    seen.observe(canvas);

    const size = new ResizeObserver(() => world?.resize());
    size.observe(canvas);
    const tab = () => (document.hidden || !visible || still ? world?.stop() : world?.start());
    const point = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') world?.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    };
    const lost = () => { world?.stop(); latest.current.onFail?.(); };
    document.addEventListener('visibilitychange', tab);
    window.addEventListener('pointermove', point, { passive: true });
    canvas.addEventListener('webglcontextlost', lost);

    return () => {
      gone = true;
      near.disconnect();
      seen.disconnect();
      size.disconnect();
      document.removeEventListener('visibilitychange', tab);
      window.removeEventListener('pointermove', point);
      canvas.removeEventListener('webglcontextlost', lost);
      world?.dispose();
    };
  }, [canvasRef, enabled]);
}
