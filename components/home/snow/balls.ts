/**
 * Snowballs for the snow on the cards (Snow.tsx): rolled up from a pile, carried, thrown, stacked.
 * Two or more on top of each other become a snowman.
 *
 * A resting ball lives inside its card, so it scrolls and turns with it. A held or flying one
 * lives in a layer over the page, in page coordinates. Loose bits go through the shared snow in
 * the air (components/winter/snowWorld.ts), which lets them settle on whatever is below.
 */
import { clamp, startRunner, stopRunner, type Runner } from '@/components/winter/physics';
import { dropSnow } from '@/components/winter/snowWorld';
import styles from './snow.module.css';

/** The snow on one card. All positions are px from the card's top left corner. */
export type Pile = {
  card: HTMLElement;
  width: number;
  /** The biggest ball this card's snow can make. */
  biggest: number;
  edge: (x: number) => number;
  depth: (x: number) => number;
  /** Lifts the snow under a ball and says how much it was. */
  take: (x: number, reach: number) => number;
  add: (x: number, amount: number) => void;
};

type Ball = {
  el: HTMLSpanElement;
  grain: HTMLElement;
  r: number;
  x: number; // px from the card when resting on one, page coordinates otherwise
  y: number;
  vx: number;
  vy: number;
  turn: number;
  state: 'held' | 'air' | 'rest';
  pile: Pile | null;
  under: Ball | null;
  over: Ball | null;
};
type Box = { left: number; top: number; scale: number };

const GRAVITY = 1700;
const TOO_FAST = 1250; // lands harder than this, and it breaks
const MOST = 16;
const TALLEST = 3;
const AREA = 1.5; // rolling packs a bit more than it lifts, so a ball grows at a satisfying pace

const piles = new Set<Pile>();
const boxes = new Map<Pile, Box>();
let balls: Ball[] = [];
let layer: HTMLDivElement | null = null;
let held: { ball: Ball; id: number; x: number; y: number; vx: number; vy: number; at: number; moved: number; rolling: boolean } | null = null;

export const addPile = (pile: Pile) => void piles.add(pile);
export const removePile = (pile: Pile) => void piles.delete(pile);
/** Forgets a card's balls when it leaves the page for good. */
export function clearPile(pile: Pile) {
  piles.delete(pile);
  boxes.delete(pile);
  balls.filter((b) => b.pile === pile).forEach((b) => b.el.remove());
  balls = balls.filter((b) => b.pile !== pile);
}

const boxOf = (pile: Pile): Box => {
  const ready = boxes.get(pile);
  if (ready) return ready;
  const r = pile.card.getBoundingClientRect();
  const box = { left: r.left + window.scrollX, top: r.top + window.scrollY, scale: r.width / pile.width || 1 };
  boxes.set(pile, box);
  return box;
};
const page = (b: Ball) => {
  if (b.state !== 'rest' || !b.pile) return { x: b.x, y: b.y, r: b.r };
  const box = boxOf(b.pile);
  return { x: box.left + b.x * box.scale, y: box.top + b.y * box.scale, r: b.r * box.scale };
};
/** Where the middle of a ball is when it sits on the card, a little sunk into the snow. */
const seat = (pile: Pile, x: number, r: number) => pile.edge(clamp(x, 0, pile.width)) - r * 0.93 - pile.depth(clamp(x, 0, pile.width)) * 0.35;
const base = (b: Ball): Ball => (b.under ? base(b.under) : b);
const top = (b: Ball): Ball => (b.over ? top(b.over) : b);
const height = (b: Ball): number => (b.under ? height(b.under) : 0) + 1;

function paint(b: Ball) {
  b.el.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px, 0) scale(${(b.r / 50).toFixed(4)})`;
  b.grain.style.transform = `rotate(${b.turn.toFixed(3)}rad)`;
}

function make(r: number): Ball {
  const el = document.createElement('span');
  el.className = styles.ball;
  el.setAttribute('aria-hidden', 'true');
  const body = document.createElement('i');
  body.className = styles.round;
  const grain = document.createElement('b');
  grain.className = styles.grain;
  body.append(grain);
  el.append(body);
  const ball: Ball = { el, grain, r, x: 0, y: 0, vx: 0, vy: 0, turn: 0, state: 'rest', pile: null, under: null, over: null };
  el.addEventListener('pointerdown', (e) => grab(e, ball));
  el.addEventListener('dblclick', (e) => { e.preventDefault(); if (balls.includes(ball) && !ball.over && !ball.under) smash(ball); });
  // Inside a card that is a link, playing must not follow the link.
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
  balls.push(ball);
  if (balls.length > MOST) {
    const old = balls.find((b) => b !== ball && b.state === 'rest' && !b.over && !b.under);
    if (old) smash(old);
  }
  return ball;
}

function toCard(b: Ball, pile: Pile) {
  const p = page(b), box = boxOf(pile);
  b.state = 'rest';
  b.pile = pile;
  b.x = (p.x - box.left) / box.scale;
  b.y = (p.y - box.top) / box.scale;
  b.r = Math.min(p.r / box.scale, 60);
  pile.card.append(b.el);
}
function toPage(b: Ball, state: 'held' | 'air') {
  const p = page(b);
  Object.assign(b, p, { state, pile: null });
  if (!layer) {
    layer = document.createElement('div');
    layer.className = styles.layer;
    document.body.append(layer);
  }
  // Cut off at the edges of the page, so a ball in flight never makes it scroll further.
  layer.style.height = `${document.body.offsetHeight}px`;
  layer.append(b.el);
}

function bits(x: number, y: number, r: number, count: number, vx = 0, vy = 0) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, d = r * Math.random() * 0.8, s = 60 + Math.random() * 190;
    dropSnow({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: vx * 0.4 + Math.cos(a) * s, vy: vy * 0.25 + Math.sin(a) * s - 120, amount: 8 + Math.random() ** 3 * 110, colour: '#b9b3ee' });
  }
}
function squash(b: Ball, much: number) {
  (b.el.firstElementChild as HTMLElement).animate?.(
    [{ transform: `scale(${1 + much}, ${1 - much})` }, { transform: `scale(${1 - much * 0.5}, ${1 + much * 0.5})`, offset: 0.4 }, { transform: 'none' }],
    { duration: 380, easing: 'cubic-bezier(.3,.1,.3,1)' },
  );
}

/** Breaks a ball. Its snow goes back to the card it was on. */
function smash(b: Ball) {
  const p = page(b);
  bits(p.x, p.y, p.r, Math.round(10 + p.r * 0.7), b.vx, 0);
  b.pile?.add(b.x, b.r * b.r * 1.2);
  if (b.under) { b.under.over = null; undress(b.under); }
  b.el.remove();
  balls = balls.filter((o) => o !== b);
}

/* ── The snowman ── */
const HEAD = `<svg viewBox="-50 -50 100 100" class="${styles.dress}">
  <path d="M-33 38C-18 49 18 49 33 38L36 50C16 62 -16 62 -36 50Z" fill="#7c3aed"/><path d="M14 50L27 47 32 84 17 86Z" fill="#6d28d9"/><path d="M17 79L32.500 77" stroke="#ffcf3f" stroke-width="4"/>
  <circle cx="-15" cy="-6" r="4.600" fill="#2b2444"/><circle cx="15" cy="-6" r="4.600" fill="#2b2444"/>
  <circle cx="-25" cy="8" r="6" fill="#f9b6d4" opacity=".75"/><circle cx="25" cy="8" r="6" fill="#f9b6d4" opacity=".75"/>
  <path d="M-13 17Q0 29 13 17" fill="none" stroke="#2b2444" stroke-width="3.500" stroke-linecap="round"/>
  <path d="M-3 0L30 7 -2 11Z" fill="#f97316"/>
  <path d="M-39 -24C-37 -66 37 -66 39 -24Z" fill="#7c3aed"/><path d="M-14 -53C-19 -44 -20 -34 -20 -26M14 -53C19 -44 20 -34 20 -26M0 -56V-26" stroke="#6425cf" stroke-width="3" fill="none"/>
  <rect x="-44" y="-33" width="88" height="15" rx="7.500" fill="#a78bfa"/><circle cy="-61" r="10" fill="#fff" stroke="#cfc4f5" stroke-width="2"/>
</svg>`;
const BODY = `<svg viewBox="-50 -50 100 100" class="${styles.dress}">
  <circle cx="2" cy="-14" r="4" fill="#2b2444"/><circle cx="3" cy="6" r="4" fill="#2b2444"/>
  <path d="M-42 -10L-82 -34M-68 -26L-76 -44M-70 -27L-88 -22" stroke="#6b4a35" stroke-width="5" stroke-linecap="round" fill="none"/>
  <g class="${styles.arm}"><path d="M42 -10L82 -36M68 -27L74 -46M70 -28L88 -26" stroke="#6b4a35" stroke-width="5" stroke-linecap="round" fill="none"/></g>
</svg>`;
function undress(b: Ball) {
  for (let o: Ball | null = base(b); o; o = o.over) o.el.querySelector('svg')?.remove();
}
function dress(b: Ball) {
  undress(b);
  const head = top(b);
  if (!head.under) return;
  head.el.insertAdjacentHTML('beforeend', HEAD);
  head.under.el.insertAdjacentHTML('beforeend', BODY);
}
/** He waves, and hops. */
function greet(b: Ball) {
  const arm = top(b).under?.el.querySelector(`.${styles.arm}`);
  arm?.animate?.([0, -24, 6, -24, 6, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 1100, easing: 'ease-in-out' });
  for (let o: Ball | null = base(b), i = 0; o; o = o.over, i++) {
    (o.el.firstElementChild as HTMLElement).parentElement?.animate?.([{ translate: '0 0' }, { translate: `0 ${-7 - i * 3}px` }, { translate: '0 0' }], { duration: 420, delay: i * 25, easing: 'cubic-bezier(.3,0,.4,1)' });
  }
}
function stack(b: Ball, on: Ball) {
  const pile = on.pile as Pile, fall = b.vy;
  toCard(b, pile);
  b.r = Math.max(b.r, on.r * 0.56); // a tiny head looks lost
  b.under = on;
  on.over = b;
  b.vx = b.vy = 0;
  b.x = on.x + clamp(b.x - on.x, -on.r * 0.1, on.r * 0.1);
  b.y = on.y - (on.r + b.r) * 0.83;
  paint(b);
  for (let o: Ball | null = on; o; o = o.under) squash(o, clamp(fall / 7000, 0.05, 0.14));
  const p = page(b);
  bits(p.x, p.y + p.r * 0.8, p.r * 0.7, 9);
  dress(b);
  window.setTimeout(() => balls.includes(b) && b.under && greet(b), 480);
}

/* ── Thrown at the screen ── */
function splat(b: Ball) {
  const x = clamp(b.x - window.scrollX + b.vx * 0.12, 60, window.innerWidth - 60), y = clamp(b.y - window.scrollY - 170, 130, window.innerHeight * 0.6);
  const size = clamp(b.r * 5, 90, 250), seed = Math.random() * 9;
  // One lumpy blot, a few drops around it, and three runs down the glass
  const edge = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2, r = 29 + Math.sin(a * 3 + seed) * 3.5 + Math.sin(a * 5 + seed * 2) * 3 + (i % 3 ? 0 : 5 * Math.abs(Math.sin(i * 1.7 + seed)));
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  // Curves through the midpoints: soft lumps, no spikes
  const d = edge.map(([px, py], i) => {
    const [nx, ny] = edge[(i + 1) % edge.length], mid = `${((px + nx) / 2).toFixed(1)} ${((py + ny) / 2).toFixed(1)}`;
    return i ? `Q${px.toFixed(1)} ${py.toFixed(1)} ${mid}` : `M${mid}`;
  }).join('') + `Q${edge[0][0].toFixed(1)} ${edge[0][1].toFixed(1)} ${((edge[0][0] + edge[1][0]) / 2).toFixed(1)} ${((edge[0][1] + edge[1][1]) / 2).toFixed(1)}`;
  const drops = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4 + seed, r = 38 + (i % 4) * 5; return `<circle cx="${(Math.cos(a) * r).toFixed(1)}" cy="${(Math.sin(a) * r).toFixed(1)}" r="${1.4 + (i % 3) * 1.3}"/>`; }).join('');
  const runs = [-13, 3, 15].map((rx, i) => `<rect class="${styles.run}" style="animation-delay:${0.25 + i * 0.2}s" x="${rx - 3}" y="14" width="${5.5 - i}" height="${34 + i * 9}" rx="3"/>`).join('');
  const el = document.createElement('div');
  el.className = styles.splat;
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
  el.innerHTML = `<svg viewBox="-50 -50 100 100"><path d="${d}Z"/>${drops}${runs}</svg>`;
  document.body.append(el);
  window.setTimeout(() => el.remove(), 3200);
  b.el.remove();
  balls = balls.filter((o) => o !== b);
}

/* ── Hands ── */
function follow(e: PointerEvent) {
  if (!held || e.pointerId !== held.id) return;
  const now = performance.now(), dt = Math.max(0.004, (now - held.at) / 1000), mix = Math.min(1, dt * 30);
  held.vx += (clamp((e.clientX - held.x) / dt, -4000, 4000) - held.vx) * mix;
  held.vy += (clamp((e.clientY - held.y) / dt, -4000, 4000) - held.vy) * mix;
  held.moved += Math.hypot(e.clientX - held.x, e.clientY - held.y);
  Object.assign(held, { x: e.clientX, y: e.clientY, at: now });
}
const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
function release(e: PointerEvent) {
  if (!held || e.pointerId !== held.id) return;
  const h = held, b = h.ball;
  held = null;
  window.removeEventListener('pointermove', follow);
  window.removeEventListener('pointerup', release);
  window.removeEventListener('pointercancel', release);
  document.documentElement.classList.remove(styles.holding);
  b.el.classList.remove(styles.held);
  // Letting go over a card must not open it.
  window.addEventListener('click', swallow, true);
  window.setTimeout(() => window.removeEventListener('click', swallow, true), 60);
  const idle = performance.now() - h.at > 90, vx = idle ? 0 : h.vx, vy = idle ? 0 : h.vy;
  if (h.rolling && b.pile) {
    b.state = 'rest';
    if (h.moved < 6 && b.r < 9) return smash(b); // only a tap: a puff of snow
    b.vx = clamp(vx * 0.7, -900, 900);
    if (h.moved < 6) squash(b, 0.1);
  } else {
    if (vy < -1500 && -vy > Math.abs(vx) * 1.2 && b.r > 9) return splat(Object.assign(b, { vx }));
    b.state = 'air';
    b.vx = clamp(vx * 0.8, -1500, 1500);
    b.vy = clamp(vy * 0.8, -1300, 1100);
  }
  startRunner(runner);
}
function hold(e: PointerEvent, ball: Ball, rolling: boolean) {
  held = { ball, id: e.pointerId, x: e.clientX, y: e.clientY, vx: 0, vy: 0, at: performance.now(), moved: 0, rolling };
  ball.vx = ball.vy = 0;
  // The ball moves between the card and the page while held. Without this, phones lose track of the finger.
  try { document.documentElement.setPointerCapture(e.pointerId); } catch {}
  ball.el.classList.add(styles.held);
  document.documentElement.classList.add(styles.holding);
  window.addEventListener('pointermove', follow, { passive: true });
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  startRunner(runner);
}
function grab(e: PointerEvent, b: Ball) {
  if (held || e.button) return;
  e.preventDefault();
  e.stopPropagation();
  boxes.clear();
  if (b.over) return greet(b); // only the head comes off
  if (b.under) {
    const man = b, x = e.clientX, y = e.clientY;
    // A tap says hello. A pull takes his head off.
    const pull = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId || Math.hypot(m.clientX - x, m.clientY - y) < 12) return;
      stop();
      boxes.clear();
      const under = man.under as Ball;
      undress(man);
      under.over = null;
      man.under = null;
      dress(under);
      toPage(man, 'held');
      hold(m, man, false);
    };
    const up = (u: PointerEvent) => { if (u.pointerId === e.pointerId) { stop(); if (u.type === 'pointerup') greet(man); } };
    const stop = () => { window.removeEventListener('pointermove', pull); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', pull);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return;
  }
  if (b.state === 'rest' && b.pile) hold(e, b, true);
  else { b.state = 'held'; hold(e, b, false); }
}
/** Starts a new ball in the snow under the pointer. */
export function startBall(e: PointerEvent, pile: Pile) {
  if (held || e.button) return;
  boxes.clear();
  const box = boxOf(pile), x = clamp((e.pageX - box.left) / box.scale, 6, pile.width - 6);
  const b = make(5);
  Object.assign(b, { pile, x, y: seat(pile, x, 5) });
  pile.card.append(b.el);
  paint(b);
  hold(e, b, true);
}
export const isHolding = () => !!held;

/* ── Every frame ── */
function roll(b: Ball, x: number) {
  const pile = b.pile as Pile;
  // It can't pass through another ball on the same card.
  for (const o of balls) {
    if (o === b || o.pile !== pile || o.under || o.state !== 'rest') continue;
    const apart = 2 * Math.sqrt(o.r * b.r) * 0.94, side = Math.sign(b.x - o.x) || 1;
    if (side > 0 ? x < o.x + apart : x > o.x - apart) {
      const push = held?.ball === b ? clamp(held.vx, -700, 700) : b.vx;
      if (Math.abs(push) > 40 && push * side < 0 && !o.over) { o.vx = push * 0.75; b.vx *= -0.15; }
      x = o.x + side * apart;
    }
  }
  const dx = x - b.x;
  b.x = x;
  b.turn += dx / b.r;
  const most = pile.biggest;
  if (b.r < most && Math.abs(dx) > 0.05) b.r = Math.min(most, Math.sqrt(b.r * b.r + (pile.take(x, Math.max(9, b.r * 0.75)) * AREA) / Math.PI));
  b.y += (seat(pile, x, b.r) - b.y) * 0.45;
}

const runner: Runner = {
  read() {
    boxes.clear();
    piles.forEach(boxOf);
    balls.forEach((b) => b.pile && boxOf(b.pile));
  },
  tick(dt) {
    let busy = !!held;
    if (held) {
      const { ball: b, rolling } = held, hx = held.x + window.scrollX, hy = held.y + window.scrollY;
      if (rolling && b.pile) {
        const box = boxOf(b.pile), x = (hx - box.left) / box.scale, y = (hy - box.top) / box.scale;
        // A new ball packs itself as you hold it.
        if (b.r < 11) b.r = Math.min(11, b.r + dt * 26);
        const lifted = y < b.pile.edge(clamp(x, 0, b.pile.width)) - b.r * 2 - 24, off = x < -b.r - 6 || x > b.pile.width + b.r + 6;
        if (lifted || off) {
          toPage(b, 'held');
          held.rolling = false;
        } else roll(b, clamp(b.x + (x - b.x) * (1 - Math.exp(-dt * 20)), 0, b.pile.width));
      } else {
        const ease = 1 - Math.exp(-dt * 24), wasY = b.y;
        b.turn += ((hx - b.x) * ease * 0.35) / b.r;
        b.x += (hx - b.x) * ease;
        b.y += (hy - b.y) * ease;
        // Set down on a card, it starts rolling there.
        for (const pile of piles) {
          const box = boxOf(pile), x = (b.x - box.left) / box.scale;
          if (box.scale < 0.8 || x < 2 || x > pile.width - 2) continue;
          const floor = box.top + seat(pile, x, b.r / box.scale) * box.scale;
          const taken = balls.some((o) => o !== b && o.pile === pile && Math.abs(o.x - x) < o.r + b.r);
          if (!taken && wasY <= floor + 3 && b.y > floor + 3) {
            toCard(b, pile);
            held.rolling = true;
            squash(b, 0.08);
            break;
          }
        }
      }
      paint(b);
    }

    for (const b of balls.slice()) {
      if (b.state === 'air') {
        busy = true;
        const was = b.y;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.turn += (b.vx * dt) / b.r;
        if (b.vy > 0 && land(b, was)) continue;
        if (b.y > window.scrollY + window.innerHeight + 300 || b.x < -b.r * 2 || b.x > window.innerWidth + b.r * 2) {
          b.el.remove();
          balls = balls.filter((o) => o !== b);
          continue;
        }
        paint(b);
      } else if (b.state === 'rest' && b.pile && b !== held?.ball && !b.under && !b.over && b.vx) {
        busy = true;
        b.vx = Math.sign(b.vx) * Math.max(0, Math.abs(b.vx) - 330 * dt);
        let x = b.x + b.vx * dt;
        // It takes a real push to go over the end.
        const end = clamp(x, b.r * 0.4, b.pile.width - b.r * 0.4);
        if (x !== end && Math.abs(b.vx) < 560) { x = end; b.vx *= -0.25; if (Math.abs(b.vx) < 30) b.vx = 0; }
        if (x < -2 || x > b.pile.width + 2) {
          const vx = b.vx;
          b.x = x;
          toPage(b, 'air');
          b.vx = vx;
          b.vy = 0;
        } else roll(b, x);
        paint(b);
      }
    }
    if (!busy) stopRunner(runner);
  },
};

/** Has it come down on another ball, or on a card? */
function land(b: Ball, was: number) {
  for (const o of balls) {
    if (o === b || o.state !== 'rest' || o.over || !o.pile) continue;
    const p = page(o);
    if (Math.abs(b.x - p.x) > (p.r + b.r) * 0.72 || was > p.y - p.r * 0.2 || b.y < p.y - (p.r + b.r) * 0.8) continue;
    if (height(o) < TALLEST && b.r < p.r * 1.4) {
      stack(b, o);
      return true;
    }
    // Too big or too tall: it rolls off the side.
    b.vy = -Math.abs(b.vy) * 0.3 - 120;
    b.vx = (Math.sign(b.x - p.x) || 1) * (150 + Math.random() * 80);
    b.y = p.y - (p.r + b.r) * 0.8;
    return false;
  }
  for (const pile of piles) {
    const box = boxOf(pile), x = (b.x - box.left) / box.scale;
    if (box.scale < 0.8 || x < 0 || x > pile.width) continue;
    const floor = box.top + seat(pile, x, b.r / box.scale) * box.scale;
    if (was > floor + 2 || b.y < floor) continue;
    const hard = b.vy, vx = b.vx;
    b.y = floor;
    if (hard > TOO_FAST) {
      toCard(b, pile);
      smash(b);
      return true;
    }
    bits(b.x, floor + b.r * 0.8, b.r * 0.6, Math.round(hard / 130));
    if (hard > 420) {
      b.vy = -hard * 0.24;
      b.vx = vx * 0.8;
      squash(b, 0.12);
      return false;
    }
    toCard(b, pile);
    b.vx = vx * 0.8;
    b.vy = 0;
    squash(b, 0.1);
    paint(b);
    return true;
  }
  return false;
}
