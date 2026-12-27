'use client';

/**
 * SEASONAL: falling snow. Each flake is pushed by the air around it: a breeze,
 * slow turbulence, and swirls left behind by the mouse. Light flakes follow the
 * air at once, heavy ones lag behind.
 */
import { useEffect, useRef } from 'react';
import { breeze, clamp, drawPuff, mouseActive, readMouse, runWhileVisible, snowSprite, watchMouse, motionAllowed, throwSnow, type Burst } from './physics';

type Flake = {
  x: number; y: number; vx: number; vy: number;
  size: number; depth: number; fall: number; lag: number;
  flutter: number; phase: number; spin: number; alpha: number; crystal: boolean;
};
type Gust = { x: number; y: number; vx: number; vy: number; age: number };
type Loose = { x: number; y: number; vx: number; vy: number; r: number; ground: number };

const MAX_PIXELS = 1.4e6;
const GUST_LIFE = 1.1;
const GUST_RADIUS = 95;

function makeFlake(width: number, height: number): Flake {
  // depth 0 = far away (small, slow, faint), 1 = close. Squared so most are far.
  const depth = Math.random() ** 2;
  const crystal = depth > 0.65;
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: 0,
    vy: 22 + depth * 48,
    size: crystal ? 12 + depth * 10 : 4 + depth * 9,
    depth,
    fall: 22 + depth * 48,
    lag: 0.12 + depth * 0.4,
    flutter: 8 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.8,
    alpha: 0.6 + depth * 0.4,
    crystal,
  };
}

/** `clearCentre` keeps the snow faint in the middle, for scenes with white text there. */
export default function Snowfall({ className, density = 1, clearCentre = false }: { className?: string; density?: number; clearCentre?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    const section = canvas?.closest('section');
    if (!canvas || !ctx) return;

    const dot = snowSprite('dot');
    const crystal = snowSprite('crystal');
    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;
    let flakes: Flake[] = [];
    let gusts: Gust[] = [];
    let loose: Loose[] = [];
    const lastGust = { x: -1e4, y: -1e4 };
    let box = canvas.getBoundingClientRect();

    const visibility = (x: number, y: number) =>
      clearCentre ? clamp(0.22 + (Math.hypot((x / width - 0.5) / 0.46, (y / height - 0.5) / 0.52) - 0.6) * 1.95, 0.22, 1) : 1;

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        ctx.globalAlpha = f.alpha * visibility(f.x, f.y);
        if (!f.crystal) {
          ctx.drawImage(dot, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
          continue;
        }
        const angle = f.phase + time * f.spin + f.vx * 0.004;
        const cos = Math.cos(angle) * dpr;
        const sin = Math.sin(angle) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, f.x * dpr, f.y * dpr);
        ctx.drawImage(crystal, -f.size / 2, -f.size / 2, f.size, f.size);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      for (const p of loose) drawPuff(ctx, p.x, p.y, p.r, visibility(p.x, p.y));
      ctx.globalAlpha = 1;
    };

    const read = () => {
      if (mouseActive()) box = canvas.getBoundingClientRect();
    };
    const tick = (dt: number, seconds: number) => {
      time = seconds;

      // The mouse leaves small swirls of moving air behind it.
      const mouse = readMouse();
      if (mouse.seen && Math.hypot(mouse.vx, mouse.vy) > 60) {
        const x = mouse.x - box.left;
        const y = mouse.y - box.top;
        const inside = x > 0 && y > 0 && x < width && y < height;
        if (inside && Math.hypot(x - lastGust.x, y - lastGust.y) > 24) {
          gusts.push({ x, y, vx: mouse.vx * 0.17, vy: mouse.vy * 0.17, age: 0 });
          if (gusts.length > 16) gusts.shift();
          lastGust.x = x;
          lastGust.y = y;
        }
      }
      for (const g of gusts) {
        g.age += dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      }
      gusts = gusts.filter((g) => g.age < GUST_LIFE);

      const wind = breeze(time);
      const margin = 40;
      const r2 = GUST_RADIUS * GUST_RADIUS;
      for (const f of flakes) {
        const near = 0.4 + f.depth * 0.8;
        // Sideways air depends on height and vertical air on x, so it circulates like real turbulence.
        let airX = wind * near + 9 * Math.sin(f.y * 0.011 + time * 0.6) + f.flutter * Math.cos(time * 0.9 + f.phase);
        let airY = 6 * Math.sin(f.x * 0.009 - time * 0.5);
        for (const g of gusts) {
          const dx = f.x - g.x;
          const dy = f.y - g.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2 * 5) continue;
          // Air pushed forward in the middle curls back around the sides.
          const strength = Math.exp(-d2 / r2) * (1 - g.age / GUST_LIFE) ** 2;
          const cross = ((g.vx * dy - g.vy * dx) * 2) / r2;
          airX += (g.vx - cross * dy) * strength;
          airY += (g.vy + cross * dx) * strength;
        }
        const follow = 1 - Math.exp(-dt / f.lag);
        f.vx += (airX - f.vx) * follow;
        f.vy += (f.fall + airY - f.vy) * follow;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y > height + margin) {
          f.y = -margin;
          f.x = Math.random() * width;
        }
        if (f.x > width + margin) f.x = -margin;
        else if (f.x < -margin) f.x = width + margin;
      }

      const drag = Math.exp(-dt * 1.4);
      for (const p of loose) {
        p.vx *= drag;
        p.vy = p.vy * drag + 560 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      // It ends up on the white ground, not in mid-air.
      loose = loose.filter((p) => p.vy < 0 || p.y < p.ground);
      draw();
    };

    const onThrow = (event: Event) => {
      const { x, y, count, vx = 0, vy = 0, spread = 120, width: w = 0 } = (event as CustomEvent<Burst>).detail;
      if (!mouseActive()) box = canvas.getBoundingClientRect(); // a tap, maybe after scrolling
      for (let i = 0; i < count && loose.length < 160; i++) {
        const angle = Math.random() * Math.PI * 2;
        const power = Math.sqrt(Math.random()) * spread;
        loose.push({
          x: x - box.left + (Math.random() - 0.5) * w,
          y: y - box.top,
          vx: vx + Math.cos(angle) * power,
          vy: vy + Math.sin(angle) * power,
          r: 1.4 + Math.random() ** 2 * 4,
          ground: Math.max(height * (0.91 + Math.random() * 0.07), y - box.top + 5),
        });
      }
    };
    // A click or tap on empty space bursts like a snowball.
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest('a, button') || !motionAllowed() || !canvas.parentElement) return;
      throwSnow(canvas.parentElement, { x: event.clientX, y: event.clientY, count: 18, vy: -110, spread: 190 });
    };

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      for (const f of flakes) {
        f.x *= w / width;
        f.y *= h / height;
      }
      width = w;
      height = h;
      // Soft flakes don't need the sharpest canvas, and a smaller one is much cheaper to draw.
      dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.max(1, Math.sqrt(MAX_PIXELS / (w * h))));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const count = Math.round(clamp((w * h) / 7000, 45, 170) * density);
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(makeFlake(w, h));
      draw();
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const stopMouse = watchMouse();
    const stopLoop = runWhileVisible(canvas, { read, tick }, draw);
    canvas.addEventListener('throw-snow', onThrow);
    section?.addEventListener('click', onClick);

    return () => {
      stopLoop();
      stopMouse();
      resizeObserver.disconnect();
      canvas.removeEventListener('throw-snow', onThrow);
      section?.removeEventListener('click', onClick);
    };
  }, [density, clearCentre]);

  return <canvas ref={ref} className={className} />;
}
