/** SEASONAL: small physics helpers shared by the winter effects. */

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Damped spring that always pulls back to 0. */
export class Spring {
  value = 0;
  velocity = 0;
  constructor(private stiffness: number, private damping: number) {}
  step(dt: number, push = 0) {
    this.velocity += (push - this.stiffness * this.value - this.damping * this.velocity) * dt;
    this.value += this.velocity * dt;
  }
  resting(tolerance: number) {
    return Math.abs(this.value) < tolerance && Math.abs(this.velocity) < tolerance * 5;
  }
}

/** One slow breeze for everything (px/s), so flakes and the gondolas agree on the wind. */
export const breeze = (seconds: number) => Math.sin(seconds * 0.13) * 16 + Math.sin(seconds * 0.37) * 7;

// ---- Mouse position and velocity (mouse only: touch never "hovers") ----

const mouse = { x: 0, y: 0, vx: 0, vy: 0, fromX: 0, fromY: 0, at: -1e9, seen: false };
let watchers = 0;

function onMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return;
  mouseMoved = true;
  if (mouseReaders.size) requestLoop();
  const now = performance.now();
  const dt = (now - mouse.at) / 1000;
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouse.seen = true;
  if (dt < 0.004) return;
  if (dt < 0.12) {
    const blend = Math.min(1, dt * 40);
    mouse.vx += (clamp((mouse.x - mouse.fromX) / dt, -2500, 2500) - mouse.vx) * blend;
    mouse.vy += (clamp((mouse.y - mouse.fromY) / dt, -2500, 2500) - mouse.vy) * blend;
  } else {
    mouse.vx = mouse.vy = 0;
  }
  mouse.fromX = mouse.x;
  mouse.fromY = mouse.y;
  mouse.at = now;
}

export function watchMouse() {
  if (watchers++ === 0) window.addEventListener('pointermove', onMove, { passive: true, capture: true });
  return () => {
    if (--watchers === 0) window.removeEventListener('pointermove', onMove, { capture: true });
  };
}

export function readMouse() {
  // Speed fades out once the mouse stops, because a still mouse sends no events.
  const idle = performance.now() - mouse.at;
  const keep = idle < 50 ? 1 : Math.exp(-(idle - 50) / 70);
  return { x: mouse.x, y: mouse.y, vx: mouse.vx * keep, vy: mouse.vy * keep, seen: mouse.seen };
}

/** True while the mouse is moving and just after. Nothing needs measuring for it otherwise. */
export const mouseActive = () => performance.now() - mouse.at < 400;

// ---- Frame loop ----

/**
 * Every effect shares one loop. All of them measure first (`read`) and only then
 * move things (`tick`). Mixing the two makes the browser redo its layout several
 * times per frame, which is what causes lag.
 */
export type Runner = { read?: () => void; tick: (dt: number, seconds: number) => void };

const runners = new Set<Runner>();
const mouseReaders = new Set<() => void>();
let mouseMoved = false;
let loopFrame = 0;
let lastFrame = 0;

function loop(now: number) {
  loopFrame = 0;
  // Capped so nothing explodes after a slow frame.
  const dt = clamp((now - lastFrame) / 1000, 0, 0.034);
  lastFrame = now;
  if (mouseMoved) {
    mouseMoved = false;
    mouseReaders.forEach((read) => read());
  }
  runners.forEach((runner) => runner.read?.());
  if (dt > 0) runners.forEach((runner) => runner.tick(dt, now / 1000));
  if (runners.size) requestLoop();
}

function requestLoop() {
  if (loopFrame) return;
  // After a rest the clock starts again, so the first step is a small one.
  if (performance.now() - lastFrame > 100) lastFrame = performance.now() - 16;
  loopFrame = requestAnimationFrame(loop);
}

export function startRunner(runner: Runner) {
  runners.add(runner);
  requestLoop();
}
export const stopRunner = (runner: Runner) => void runners.delete(runner);

/** Calls `read` at most once per frame, and only when the mouse has moved. It must not change the page. */
export function onMouseFrame(read: () => void) {
  mouseReaders.add(read);
  return () => void mouseReaders.delete(read);
}

/** Runs only while the element is on screen, the tab is open and motion is allowed. */
export function runWhileVisible(element: Element, runner: Runner, still: () => void) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let onScreen = false;

  const sync = () => {
    stopRunner(runner);
    const live = onScreen && !document.hidden && !reduced.matches;
    // The small CSS animations in winter.module.css only run while this is set.
    element.toggleAttribute('data-live', live);
    if (reduced.matches) still();
    else if (live) startRunner(runner);
  };
  // The strip behind the fixed header doesn't count as visible.
  const observer = new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    },
    { rootMargin: '-80px 0px 0px 0px' }
  );

  observer.observe(element);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  return () => {
    stopRunner(runner);
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', sync);
  };
}

export const motionAllowed = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- How snow looks ----
// Every bit of snow on the page is drawn with these two shapes, so it all matches.

const SPRITE = 64;
const sprites = new Map<string, HTMLCanvasElement>();

function drawDot(ctx: CanvasRenderingContext2D) {
  const r = SPRITE / 2;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.45, 'rgba(255,255,255,0.95)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-r, -r, SPRITE, SPRITE);
}

function drawCrystal(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -28);
    ctx.moveTo(-8, -25);
    ctx.lineTo(0, -17);
    ctx.lineTo(8, -25);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
}

/** A soft dot or a six-armed crystal, drawn once per colour and then reused. */
export function snowSprite(kind: 'dot' | 'crystal', colour = '#ffffff') {
  const key = kind + colour;
  const ready = sprites.get(key);
  if (ready) return ready;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.translate(SPRITE / 2, SPRITE / 2);
    (kind === 'dot' ? drawDot : drawCrystal)(ctx);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, SPRITE, SPRITE);
  }
  sprites.set(key, canvas);
  return canvas;
}

let lump: HTMLCanvasElement | null = null;
/** A piece broken off a pile: white on top, blue-grey underneath, like the pile itself. */
export function snowLump() {
  if (lump) return lump;
  lump = document.createElement('canvas');
  lump.width = lump.height = SPRITE;
  const ctx = lump.getContext('2d');
  if (ctx) {
    const c = SPRITE / 2;
    // Slightly uneven, because snow doesn't break into perfect balls.
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 27 + Math.sin(a * 3 + 1) * 2 + Math.sin(a * 5) * 1.3;
      ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    ctx.closePath();
    const shade = ctx.createLinearGradient(0, 6, 0, SPRITE - 6);
    shade.addColorStop(0, '#ffffff');
    shade.addColorStop(0.35, '#e6ecff');
    shade.addColorStop(1, '#aebdee');
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,168,224,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  return lump;
}

/** A bit of loose snow: the same soft dot as the falling flakes. */
export function drawPuff(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, colour?: string) {
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(snowSprite('dot', colour), x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);
}

/** Asks the snow canvas in a scene to throw some loose snow. x / y are screen coordinates. */
export type Burst = { x: number; y: number; count: number; vx?: number; vy?: number; spread?: number; width?: number };
export const throwSnow = (scene: Element, detail: Burst) =>
  scene.querySelector('canvas')?.dispatchEvent(new CustomEvent('throw-snow', { detail }));
