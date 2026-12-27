/**
 * SEASONAL: snow in the air between cards.
 *
 * Snow is never deleted here. A piece knocked off one card carries its amount with
 * it, falls, and is added to the pile of whatever it lands on. It only leaves when
 * it drops below the screen or into the white ground of a winter scene.
 *
 * All pieces share one canvas over the page, so they can cross from card to card.
 * It goes away when nothing has fallen for a while.
 */
import { clamp, drawPuff, readMouse, snowLump, startRunner, stopRunner, type Runner } from './physics';

/** Something snow can land on. x and y are in px from the card's top left corner. */
export type Ledge = {
  card: HTMLElement;
  width: number;
  surface: (x: number) => number;
  add: (x: number, amount: number) => void;
};
export type Piece = {
  x: number; // page coordinates, so scrolling doesn't disturb a falling piece
  y: number;
  vx: number;
  vy: number;
  amount: number; // how much snow it is, in px² of pile
  colour?: string;
  from?: Ledge; // falling down the front of this card, so it can't land on it again
  floor?: number; // white ground that swallows it
};

const GRAVITY = 1000;
const HAND = 20;
const MAX_PIECES = 450;

const ledges = new Map<Ledge, DOMRect | null>();
let pieces: Piece[] = [];
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let dpr = 1;
let resized = false;
let awake = false;
let closing = 0;
let scrollLeft = 0;
let scrollTop = 0;
let viewHeight = 0;
let painted: [number, number, number, number] | null = null;

const sizeOf = (amount: number) => Math.sqrt(amount / Math.PI) * 1.05;
const onResize = () => (resized = true);

function open() {
  window.clearTimeout(closing);
  if (awake) return;
  awake = true;
  // Snow can break off halfway through a frame, after everyone has measured. Without
  // this the first step would use old sizes and throw the pieces away.
  scrollLeft = window.scrollX;
  scrollTop = window.scrollY;
  viewHeight = window.innerHeight;
  ledges.forEach((_, ledge) => ledges.set(ledge, null));
  startRunner(runner);
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.snowWorld = '';
  // Under the site header (z-index 50), over everything else.
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  resized = true;
  window.addEventListener('resize', onResize);
}

/** The canvas stays for a while: making a new one for every push causes lag. */
function rest() {
  awake = false;
  stopRunner(runner);
  window.clearTimeout(closing);
  closing = window.setTimeout(() => {
    window.removeEventListener('resize', onResize);
    canvas?.remove();
    canvas = ctx = painted = null;
  }, 8000);
}

const runner: Runner = {
  read() {
    if (!canvas || !ctx) return;
    scrollLeft = window.scrollX;
    scrollTop = window.scrollY;
    ledges.forEach((_, ledge) => ledges.set(ledge, ledge.card.getBoundingClientRect()));
    if (resized) {
      resized = false;
      viewHeight = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      painted = null;
    }
  },

  tick(dt) {
    const mouse = readMouse();
    const handX = mouse.x + scrollLeft;
    const handY = mouse.y + scrollTop;
    const handMoves = mouse.seen && Math.hypot(mouse.vx, mouse.vy) > 40;
    const drag = Math.exp(-dt * 0.9);

    pieces = pieces.filter((p) => {
      // The hand bats pieces that are already in the air.
      if (handMoves && Math.hypot(p.x - handX, p.y - handY) < HAND) {
        // It only pushes the way it is moving, and never slows a piece down.
        const speed = Math.hypot(mouse.vx, mouse.vy);
        const dirX = mouse.vx / speed;
        const dirY = mouse.vy / speed;
        const short = Math.min(speed, 900) * 0.7 - (p.vx * dirX + p.vy * dirY);
        if (short > 0) {
          const kick = short * Math.min(1, dt * 28);
          p.vx += dirX * kick;
          p.vy += dirY * kick;
          p.from = undefined;
        }
      }
      p.vx *= drag;
      p.vy = p.vy * drag + GRAVITY * dt;
      const before = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      for (const [ledge, box] of Array.from(ledges)) {
        if (!box || ledge === p.from) continue;
        const scale = box.width / ledge.width;
        // A slide turned sideways in the slider is no floor.
        if (scale < 0.86) continue;
        const x = (p.x - box.left - scrollLeft) / scale;
        if (x < 0 || x > ledge.width) continue;
        const surface = box.top + scrollTop + ledge.surface(x) * scale;
        if (before > surface + 1 || p.y < surface) continue;
        ledge.add(x + clamp(p.vx * 0.015, -10, 10), p.amount);
        return false;
      }
      if (p.floor !== undefined && p.y > p.floor) return false;
      return p.y < scrollTop + viewHeight + 120;
    });
    draw();
    if (!pieces.length) rest();
  },
};

function draw() {
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (painted) ctx.clearRect(...painted);
  painted = null;
  let left = 1e9;
  let top = 1e9;
  let right = -1e9;
  let bottom = -1e9;
  for (const p of pieces) {
    const x = p.x - scrollLeft;
    const y = p.y - scrollTop;
    const r = sizeOf(p.amount);
    // On white cards the bigger pieces are shaded like the pile they came from.
    if (p.colour && r > 2.6) {
      ctx.globalAlpha = 1;
      ctx.drawImage(snowLump(), x - r * 1.15, y - r * 1.15, r * 2.3, r * 2.3);
    } else drawPuff(ctx, x, y, r, 1, p.colour);
    left = Math.min(left, x - r * 2);
    right = Math.max(right, x + r * 2);
    top = Math.min(top, y - r * 2);
    bottom = Math.max(bottom, y + r * 2);
  }
  if (pieces.length) painted = [left - 2, top - 2, right - left + 4, bottom - top + 4];
}

/** Returns false when the air is full. The snow then has to stay where it is. */
export function dropSnow(piece: Piece) {
  if (pieces.length >= MAX_PIECES) return false;
  pieces.push(piece);
  open();
  return true;
}

export function addLedge(ledge: Ledge) {
  ledges.set(ledge, null);
}
export function removeLedge(ledge: Ledge) {
  ledges.delete(ledge);
}
