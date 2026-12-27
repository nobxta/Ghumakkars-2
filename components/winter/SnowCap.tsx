'use client';

/**
 * SEASONAL: snow that piles up on the top edge of a card or button.
 *
 * It behaves like a material. Snow that leaves a pile is never erased: it slides
 * along the card, or falls and lands on the next one (see snowWorld.ts).
 *
 * - The mouse is a solid, round hand. It digs into the pile and pushes a ridge of
 *   snow ahead of it, over the edge if you keep going. Fast strokes throw snow.
 * - Slopes that get too steep collapse.
 * - Knocking or tapping the card shakes some snow down its front.
 * - Inside the trip slider, a quick swipe throws snow off backwards.
 *
 * Buttons don't get flakes of their own: the scene's snow already falls on them.
 *
 * Put <SnowCap /> directly inside the card. `bare` starts empty and only holds what
 * lands on it. It never takes clicks, and only animates while snow is moving.
 */
import { useEffect, useRef } from 'react';
import { useWinter } from './WinterSeason';
import { clamp, onMouseFrame, readMouse, snowSprite, startRunner, stopRunner, watchMouse, type Runner } from './physics';
import { addLedge, dropSnow, removeLedge, type Ledge } from './snowWorld';

type Column = { x: number; edge: number; full: number; drip: number };
type Flake = { x: number; y: number; size: number; speed: number; phase: number; crystal: boolean };

const STEP = 3; // px between snow columns
const ABOVE = 44; // canvas room above the card, for the pile and falling flakes
const BELOW = 26; // canvas room over the card, for the drooping edge of the snow
const SIDE = 8;
const FALL = 32; // flakes appear this far above, clear of the text in the card above on phones
const ON_WHITE = '#a9b8ec'; // white snow can't be seen on a white card
const STEEPEST = STEP * 0.85; // about 40 degrees, the slope at which snow starts to slide
const REFILL_AFTER = 6000; // ms of peace before new snow starts to settle

/** The card's little bounce after being knocked: a damped spring, sampled into keyframes. */
const BOUNCE = Array.from({ length: 16 }, (_, i) => {
  const t = i / 15;
  return { translate: `0 ${(-Math.exp(-4.2 * t) * (1 - t) * Math.sin(t * 15) * 3.4).toFixed(2)}px` };
});

type Props = { small?: boolean; bare?: boolean };

export default function SnowCap({ small = false, bare = false }: Props) {
  return useWinter() ? <Pile small={small} bare={bare} /> : null;
}

function Pile({ small, bare }: Required<Props>) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const card = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !card || !ctx) return;

    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    const slider = card.closest<HTMLElement>('.swiper');
    // Keeps the snow in the same plane as its slide while the slider turns in 3D.
    if (slider) card.style.transformStyle = 'flat';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scale = small ? 0.62 : 1;
    const hand = small ? 10 : 15; // radius of the mouse, in px
    const looseColour = small ? undefined : ON_WHITE;
    // Different on every card, so no two piles match.
    const seed = Math.random() * 100;

    let width = 0;
    let gap = STEP;
    let columns: Column[] = [];
    let heights: number[] = [];
    let flakes: Flake[] = [];
    let running = false;
    let left = 0;
    let fill: CanvasGradient | string = '#fff';
    let stopPush: (() => void) | null = null;
    let settled = false; // true once the first snowfall has filled the pile
    let refillAfter = 0;
    let slideUntil = 0;
    let knockAfter = 0;
    let onScreen = false;
    let handAt: { x: number; y: number } | null = null;
    let bounce: Animation | null = null;
    let owed = 0; // snow too small to be a piece yet
    // Slider momentum
    let sampleUntil = 0;
    let lastLeft: number | null = null;
    let lastSpeed = 0;

    const index = (x: number) => clamp(Math.round((x - columns[0].x) / gap), 0, columns.length - 1);
    const limit = (i: number) => columns[i].full + (bare ? 6 : 20) * scale;

    const layout = () => {
      const w = card.offsetWidth;
      if (!w || w === width) return;
      const filled = columns.length ? heights.reduce((sum, h, i) => sum + h / columns[i].full, 0) / heights.length : 0;
      width = w;
      const radius = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius) || 16, card.offsetHeight / 2, w / 2);

      const inset = radius * (small ? 0.45 : 0.3);
      const count = Math.max(3, Math.round((w - inset * 2) / STEP) + 1);
      gap = (w - inset * 2) / (count - 1); // the last column lands exactly on the edge
      columns = Array.from({ length: count }, (_, i) => {
        const x = inset + i * gap;
        const fromEnd = Math.min(x, w - x);
        const corner = Math.max(0, radius - fromEnd);
        const taper = Math.min(1, Math.sqrt(Math.max(0, fromEnd - inset) / 26));
        return {
          x,
          edge: radius - Math.sqrt(radius * radius - corner * corner),
          full: 0.6 + taper * scale * (11 + 3.5 * Math.sin(x * 0.028 + seed) + 1.8 * Math.sin(x * 0.075 + seed * 2)),
          drip: taper * scale * Math.max(1.5, 4.5 + 3.5 * Math.sin(x * 0.1 + seed) + 2 * Math.sin(x * 0.23 + seed * 3)),
        };
      });
      heights = columns.map((c) => c.full * (reducedMotion.matches && !bare ? 1 : filled));

      // A bare ledge gets its drawing buffer when the first snow lands on it.
      if (!bare || filled > 0) prepare();
    };

    const prepare = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round((width + SIDE * 2) * dpr);
      canvas.height = Math.round((ABOVE + BELOW) * dpr);
      canvas.style.width = `${width + SIDE * 2}px`;
      canvas.style.height = `${ABOVE + BELOW}px`;
      canvas.style.left = `${-SIDE - card.clientLeft}px`;
      canvas.style.top = `${-ABOVE - card.clientTop}px`;
      ctx.setTransform(dpr, 0, 0, dpr, SIDE * dpr, ABOVE * dpr);
      // Blue-grey underneath, because the cards themselves are white.
      fill = ctx.createLinearGradient(0, -14 * scale, 0, 11 * scale);
      fill.addColorStop(0, '#ffffff');
      fill.addColorStop(0.45, '#f3f6ff');
      fill.addColorStop(1, '#c3d0f5');
      draw();
    };

    /** One unbroken stretch of snow, from column a to column b. */
    const drawStretch = (a: number, b: number) => {
      const top = (i: number) => columns[i].edge - heights[i];
      const under = (i: number) => columns[i].edge + columns[i].drip * Math.min(1, heights[i] / columns[i].full);
      // Curves through the midpoints, so the snow has no corners.
      ctx.beginPath();
      ctx.moveTo(columns[a].x, columns[a].edge);
      ctx.lineTo(columns[a].x, top(a));
      for (let i = a + 1; i < b; i++) ctx.quadraticCurveTo(columns[i].x, top(i), (columns[i].x + columns[i + 1].x) / 2, (top(i) + top(i + 1)) / 2);
      ctx.lineTo(columns[b].x, top(b));
      ctx.lineTo(columns[b].x, under(b));
      for (let i = b - 1; i > a; i--) ctx.quadraticCurveTo(columns[i].x, under(i), (columns[i].x + columns[i - 1].x) / 2, (under(i) + under(i - 1)) / 2);
      ctx.lineTo(columns[a].x, under(a));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    const draw = () => {
      ctx.globalAlpha = 1;
      ctx.clearRect(-SIDE, -ABOVE, width + SIDE * 2, ABOVE + BELOW);
      ctx.fillStyle = fill;
      // Cards sit on a white page, so their snow needs an edge. Buttons sit in coloured scenes.
      ctx.strokeStyle = small ? 'rgba(148,168,224,0.22)' : 'rgba(148,168,224,0.5)';
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      // Where the hand has cleared the card, there is a real gap.
      let start = -1;
      for (let i = 0; i <= columns.length; i++) {
        const snowy = i < columns.length && heights[i] > 0.7;
        if (snowy && start < 0) start = i;
        if (!snowy && start >= 0) {
          if (i - 1 > start) drawStretch(start, i - 1);
          start = -1;
        }
      }

      for (const f of flakes) {
        const x = f.x + Math.sin(f.phase + f.y * 0.07) * 4;
        ctx.globalAlpha = clamp((f.y + FALL) / 12, 0, 0.85);
        ctx.save();
        ctx.translate(x, f.y);
        if (f.crystal) ctx.rotate(f.phase + f.y * 0.02);
        ctx.drawImage(snowSprite(f.crystal ? 'crystal' : 'dot', ON_WHITE), -f.size / 2, -f.size / 2, f.size, f.size);
        ctx.restore();
      }
    };

    // ---- Moving snow. Every function here keeps the total the same. ----

    /** White ground of the scene a button stands in. Read once per gesture. */
    let ground: number | undefined;
    const findGround = () => {
      const section = small ? card.closest('section') : null;
      if (!section) return;
      const box = section.getBoundingClientRect();
      ground = box.bottom + window.scrollY - box.height * 0.05;
    };

    /**
     * Lets `amount` of snow go at column i. `front` means it slides down the face of
     * the card, otherwise it flies free and may land back on this same pile.
     */
    let box: DOMRect | null = null;
    const letGo = (i: number, amount: number, vx: number, vy: number, front: boolean) => {
      owed += amount;
      while (owed > 0) {
        const piece = (8 + Math.random() ** 3 * 150) * (small ? 0.4 : 1);
        if (owed < piece) return;
        box = box ?? card.getBoundingClientRect();
        const spot = columns[i];
        const zoom = box.width / width;
        const flew = dropSnow({
          x: box.left + window.scrollX + (spot.x + (Math.random() - 0.5) * 10) * zoom,
          y: box.top + window.scrollY + (front ? spot.edge + 2 + Math.random() * 12 : spot.edge - heights[i] - 2 - Math.random() * 8) * zoom,
          vx: vx * (0.75 + Math.random() * 0.5) + (Math.random() - 0.5) * 50,
          // Snow doesn't let go all at once, so a slab breaks up as it falls.
          vy: vy * (0.7 + Math.random() * 0.6) + (front ? Math.random() * 190 : -Math.random() * 40),
          amount: piece,
          colour: looseColour,
          from: front ? ledge : undefined,
          floor: ground,
        });
        if (!flew) {
          // The air is full, so this snow stays on the card.
          heights[i] += owed / gap;
          owed = 0;
          return;
        }
        owed -= piece;
      }
    };

    /** Adds snow around x, a little mound rather than a spike. */
    const heap = (x: number, amount: number, spread = 3) => {
      const middle = index(x);
      let shares = 0;
      for (let d = -spread; d <= spread; d++) if (columns[middle + d]) shares += spread + 1 - Math.abs(d);
      for (let d = -spread; d <= spread; d++) if (columns[middle + d]) heights[middle + d] += (amount / gap) * ((spread + 1 - Math.abs(d)) / shares);
    };

    /** Pushed over the end of the card, with enough of a hop to reach the next one. */
    let shove = 0; // sideways speed of the hand
    let shoveUntil = 0;
    const hopOff = (way: number, amount: number) =>
      letGo(way < 0 ? 0 : columns.length - 1, amount, way * clamp(Math.abs(shove) * 0.55, small ? 130 : 190, 420), small ? -130 : -165, false);

    /** Snow slides from high to low wherever the slope is too steep. */
    const collapse = (dt: number) => {
      const rate = Math.min(0.45, dt * 16);
      const last = heights.length - 1;
      // Loose snow settles: small bumps smooth out, the big waves stay.
      const settle = Math.min(0.2, dt * 3);
      for (let i = 8; i < last - 8; i++) {
        const flow = (heights[i] - columns[i].edge - heights[i + 1] + columns[i + 1].edge) * settle;
        const moved = flow > 0 ? Math.min(heights[i], flow) : -Math.min(heights[i + 1], -flow);
        heights[i] -= moved;
        heights[i + 1] += moved;
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < last; i++) {
          const slope = heights[i] - columns[i].edge - (heights[i + 1] - columns[i + 1].edge);
          const excess = Math.abs(slope) - STEEPEST;
          if (excess <= 0) continue;
          const from = slope > 0 ? i : i + 1;
          const to = slope > 0 ? i + 1 : i;
          const moved = Math.min(heights[from], excess * rate);
          heights[from] -= moved;
          heights[to] += moved;
        }
      }
      for (let i = 0; i <= last; i++) {
        // Past the ends there is nothing to lean on. In the middle, too much weight breaks away.
        const most = i === 0 || i === last ? 5 * scale : limit(i);
        const extra = heights[i] - most;
        if (extra <= 0) continue;
        heights[i] = most;
        const side = i === 0 ? -1 : i === last ? 1 : 0;
        // Snow being pushed keeps the hand's motion when it goes over the end.
        if (side && shove * side > 0 && performance.now() < shoveUntil) hopOff(side, extra * gap);
        else letGo(i, extra * gap, side * 45, side ? 0 : 20, true);
      }
    };

    /** The hand moves from one point to another. Coordinates are px from the card's corner. */
    const pushThrough = (from: { x: number; y: number }, to: { x: number; y: number }, vx: number, vy: number) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const steps = Math.ceil(Math.hypot(dx, dy) / 5);
      const speed = Math.hypot(vx, vy);
      const sideways = Math.abs(dx) > Math.abs(dy) * 0.6;
      const thrown = clamp((speed - 380) / 1500, 0, 0.65);
      let touched = false;

      for (let s = 1; s <= steps; s++) {
        const x = from.x + (dx * s) / steps;
        const y = from.y + (dy * s) / steps;
        const first = Math.max(0, Math.ceil((x - hand - columns[0].x) / gap));
        const final = Math.min(columns.length - 1, Math.floor((x + hand - columns[0].x) / gap));
        let load = 0;
        let deepest = 0;
        let where = -1;
        for (let i = first; i <= final; i++) {
          const c = columns[i];
          const reach = Math.sqrt(Math.max(0, hand * hand - (c.x - x) ** 2));
          // A hand resting on the face of the card, below the snow, doesn't touch it.
          if (y - reach >= c.edge) continue;
          const keep = clamp(c.edge - (y + reach), 0, heights[i]);
          const lost = heights[i] - keep;
          if (lost <= 0.05) continue;
          heights[i] = keep;
          load += lost * gap;
          if (lost > deepest) {
            deepest = lost;
            where = i;
          }
        }
        if (where < 0) continue;
        touched = true;
        shove = sideways ? vx || Math.sign(dx) : 0;
        shoveUntil = performance.now() + 250;

        // A fast hand throws part of the snow into the air.
        const flying = load * thrown;
        if (flying) letGo(where, flying, clamp(vx * 0.5, -620, 620), clamp(vy * 0.4, -420, 60) - 110 - speed * 0.06, false);
        load -= flying;

        // The rest is shoved: ahead of a sideways hand, over the front or to both sides otherwise.
        if (!sideways && dy > 0) {
          letGo(where, load * 0.45, 0, 40, true);
          load *= 0.55;
        }
        const ways = sideways ? [Math.sign(dx)] : [-1, 1];
        for (const way of ways) {
          const share = load / ways.length;
          const ahead = x + way * (hand + 5);
          if (ahead < columns[0].x || ahead > columns[columns.length - 1].x) {
            hopOff(way, share);
          } else heap(ahead, share, 2);
        }
      }
      return touched;
    };

    /** A swiped slide speeds up suddenly; its snow doesn't, so it slips off backwards. */
    const slip = (now: number, dt: number) => {
      if (lastLeft !== null) {
        const speed = (left - lastLeft) / dt;
        const jerk = (speed - lastSpeed) / dt;
        if (Math.abs(jerk) > 12000 && Math.abs(speed) < 6000) {
          const share = Math.min(0.12, Math.abs(jerk) / 280000);
          for (let i = 0; i < heights.length; i++) {
            const lost = heights[i] * share * Math.random() * 2;
            heights[i] -= lost;
            letGo(i, lost * gap, clamp(-speed * 0.25, -260, 260), -30, false);
          }
          refillAfter = now + REFILL_AFTER;
          slideUntil = now + 1200;
        }
        lastSpeed = speed;
      }
      lastLeft = left;
    };

    // ---- Every frame ----

    const tick = (dt: number) => {
      const now = performance.now();
      box = null;
      if (now < sampleUntil) slip(now, dt);
      if (now < slideUntil) collapse(dt);

      // New snow settles: quickly the first time, slowly after the pile was disturbed.
      let growing = false;
      if (!bare && now > refillAfter) {
        const speed = settled ? 0.3 : 1;
        for (let i = 0; i < heights.length; i++) {
          const missing = columns[i].full - heights[i];
          if (missing <= 0.15) continue;
          growing = true;
          heights[i] += Math.min(missing, (0.6 + missing * 0.45) * speed * dt * (0.4 + Math.random() * 1.2));
        }
        if (!growing) settled = true;
        // The same dots and crystals, sizes and speeds as the snow in the hero.
        if (growing && !small && Math.random() < dt * (width / 95)) {
          const depth = Math.random() ** 2;
          const crystal = depth > 0.5;
          flakes.push({
            x: 16 + Math.random() * (width - 32),
            y: -FALL,
            size: crystal ? 9 + depth * 5 : 4 + depth * 6,
            speed: 22 + depth * 30,
            phase: Math.random() * Math.PI * 2,
            crystal,
          });
        }
      }

      flakes = flakes.filter((f) => {
        f.y += f.speed * dt;
        // Settles where it meets the pile.
        const i = index(f.x);
        return f.y < columns[i].edge - heights[i];
      });

      draw();
      const waiting = !bare && now <= refillAfter;
      if (!onScreen || !(growing || flakes.length || waiting || now < slideUntil || now < sampleUntil)) rest();
    };

    const runner: Runner = {
      // Only a slide that is being swiped needs to know where it is.
      read: () => {
        if (sampleUntil) left = card.getBoundingClientRect().left;
      },
      tick,
    };
    const rest = () => {
      running = false;
      stopRunner(runner);
    };
    const wake = () => {
      if (running || !onScreen || !width || reducedMotion.matches) return;
      running = true;
      startRunner(runner);
    };
    const disturbed = () => {
      const now = performance.now();
      settled = true;
      refillAfter = now + REFILL_AFTER;
      slideUntil = now + 1500;
      wake();
    };

    // ---- What other snow can land on ----

    const ledge: Ledge = {
      card,
      width: 0,
      surface: (x) => {
        const i = index(x);
        return columns[i].edge - heights[i];
      },
      add: (x, amount) => {
        if (canvas.width === 1) prepare();
        heap(clamp(x, columns[0].x, columns[columns.length - 1].x), amount);
        slideUntil = Math.max(slideUntil, performance.now() + 700);
        wake();
      },
    };

    // ---- Touching it ----

    /** A jolt shakes snow down the front of the card, most of it near the pointer. */
    const knock = (event: MouseEvent, strength: number) => {
      const now = performance.now();
      // The bounce can move the card out from under the pointer and back.
      if (reducedMotion.matches || !width || now < knockAfter) return;
      knockAfter = now + 700;
      box = card.getBoundingClientRect();
      findGround();
      const hit = ((event.clientX - box.left) / box.width) * width;
      for (let i = 0; i < heights.length; i++) {
        const near = Math.exp(-(((columns[i].x - hit) / Math.max(40, width * 0.16)) ** 2));
        const lost = heights[i] * near * strength;
        heights[i] -= lost;
        letGo(i, lost * gap, 0, 30, true);
      }
      bounce?.cancel();
      bounce = card.animate?.(BOUNCE, { duration: 720, easing: 'linear' }) ?? null;
      disturbed();
    };
    const onEnter = (event: PointerEvent) => {
      const mouse = readMouse();
      // When the page scrolls under a mouse that isn't moving, the card stays calm.
      if (bare || event.pointerType !== 'mouse' || !mouse.seen || (mouse.x === event.clientX && mouse.y === event.clientY)) return;
      knock(event, 0.16);
    };
    // A real tap, not a finger that starts scrolling on the card.
    const onTap = (event: MouseEvent) => {
      if ((event as PointerEvent).pointerType !== 'mouse') knock(event, 0.8);
    };

    const push = () => {
      if (!width || reducedMotion.matches || canvas.width === 1) return;
      const mouse = readMouse();
      box = card.getBoundingClientRect();
      const x = ((mouse.x - box.left) / box.width) * width;
      const y = mouse.y - box.top;
      const from = handAt;
      const near = x > -hand - 30 && x < width + hand + 30 && y > -ABOVE - 60 && y < 60;
      handAt = near ? { x, y } : null;
      if (!from || !near || (from.x === x && from.y === y)) return;
      findGround();
      if (pushThrough(from, { x, y }, mouse.vx, mouse.vy)) disturbed();
    };

    const onGrab = () => {
      lastLeft = null;
      lastSpeed = 0;
      sampleUntil = performance.now() + 60000;
      wake();
    };
    const onRelease = () => {
      if (sampleUntil) sampleUntil = Math.min(sampleUntil, performance.now() + 900);
    };

    const visibility = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        stopPush?.();
        stopPush = null;
        handAt = null;
        removeLedge(ledge);
        if (!onScreen) return;
        layout();
        ledge.width = width;
        if (width && !reducedMotion.matches) addLedge(ledge);
        stopPush = onMouseFrame(push);
        if (!bare) wake();
      },
      { threshold: 0.15 }
    );
    const resize = new ResizeObserver(() => {
      // Cards that were never seen don't get a canvas buffer at all.
      if (!width) return;
      layout();
      ledge.width = width;
      if (!bare) wake();
    });
    const onMotionChange = () => {
      if (!reducedMotion.matches || !width) return wake();
      rest();
      removeLedge(ledge);
      flakes = [];
      if (!bare) heights = columns.map((c) => c.full);
      draw();
    };

    const stopMouse = watchMouse();
    visibility.observe(card);
    resize.observe(card);
    card.addEventListener('pointerenter', onEnter);
    card.addEventListener('click', onTap);
    slider?.addEventListener('pointerdown', onGrab);
    if (slider) {
      window.addEventListener('pointerup', onRelease);
      window.addEventListener('pointercancel', onRelease);
    }
    reducedMotion.addEventListener('change', onMotionChange);

    return () => {
      rest();
      removeLedge(ledge);
      stopPush?.();
      bounce?.cancel();
      stopMouse();
      visibility.disconnect();
      resize.disconnect();
      card.removeEventListener('pointerenter', onEnter);
      card.removeEventListener('click', onTap);
      slider?.removeEventListener('pointerdown', onGrab);
      window.removeEventListener('pointerup', onRelease);
      window.removeEventListener('pointercancel', onRelease);
      reducedMotion.removeEventListener('change', onMotionChange);
    };
  }, [small, bare]);

  // 1x1 until the card is first seen.
  return (
    <canvas
      ref={ref}
      width={1}
      height={1}
      aria-hidden="true"
      style={{ position: 'absolute', top: 0, left: 0, margin: 0, maxWidth: 'none', pointerEvents: 'none', zIndex: 20 }}
    />
  );
}
