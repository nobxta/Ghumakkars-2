import styles from './home.module.css';

/**
 * The top edge of a section, cut like a mountain range: two far ridges and a near one with pines.
 * `far` and `mid` are the colours of the ridges behind; the near one is the section's own colour.
 */
export const W = 1600, H = 260;
const rand = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;

/** A range of overlapping peaks, tallest `tall`, one every `gap`. Returns its outline and the snow on its tops. */
export function range(seed: number, tall: number, gap: number) {
  const peaks = Array.from({ length: Math.ceil(W / gap) + 3 }, (_, i) => {
    const r = rand(seed + i * 3.7), h = tall * (0.5 + 0.5 * rand(seed * 2 + i * 1.9));
    return { x: (i - 1) * gap + (r - 0.5) * gap * 0.7, h, left: h * (1.15 + r * 0.7), right: h * (1.75 - r * 0.6) };
  });
  const at = (x: number) => {
    let y = tall * 0.2;
    for (const p of peaks) {
      const away = Math.abs(x - p.x) / (x < p.x ? p.left : p.right);
      if (away < 1) y = Math.max(y, p.h * (1 - away) ** 1.12);
    }
    // Shoulders and small breaks in the slope, so no edge is a straight line
    return y + (Math.sin(x / 23 + seed * 5) * 0.5 + Math.sin(x / 9.7 + seed * 3) * 0.3 + Math.sin(x / 51 + seed)) * tall * 0.016;
  };
  const to = (x: number, up: number) => `L${x} ${(H - up).toFixed(1)}`;
  let rock = `M-80 ${H + 4}`, snow = '';
  for (let x = -80; x <= W + 80; x += 6) rock += to(x, at(x));
  for (const p of peaks) {
    // Snow lies from the top down to a ragged line, longer on the side away from the sun.
    const top = Math.round(p.x), full = at(top);
    if (full > p.h * 1.08 || p.h < tall * 0.6) continue; // hidden behind a taller neighbour, or too low for snow
    const a = Math.round(p.left * 0.3), b = Math.round(p.right * 0.27);
    snow += `M${top - a} ${(H - at(top - a)).toFixed(1)}`;
    for (let x = top - a + 4; x < top + b; x += 4) snow += to(x, at(x) + 0.6);
    const drop = [[b, 0], [b * 0.62, 0.05], [b * 0.4, 0.19], [b * 0.16, 0.1], [-a * 0.12, 0.27], [-a * 0.4, 0.12], [-a * 0.62, 0.2], [-a, 0]];
    drop.forEach(([dx, d]) => { snow += to(Math.round(top + dx), at(top + dx) - d * p.h); });
    snow += 'Z';
  }
  return { rock: `${rock}L${W + 80} ${H + 4}Z`, snow };
}

/** Low, rolling ground for the near edge, and the pines that stand on it. */
const ground = (x: number, seed: number) => H - 36 - 14 * Math.sin(x / 210 + seed) - 7 * Math.sin(x / 87 + seed * 2);
const pine = (x: number, y: number, h: number) => {
  const tier = (top: number, w: number, b: number) =>
    `M${x} ${(y - h * top).toFixed(1)}Q${(x + h * w * 0.3).toFixed(1)} ${(y - h * (b + (top - b) * 0.35)).toFixed(1)} ${(x + h * w).toFixed(1)} ${(y - h * b).toFixed(1)}Q${x} ${(y - h * (b - 0.05)).toFixed(1)} ${(x - h * w).toFixed(1)} ${(y - h * b).toFixed(1)}Q${(x - h * w * 0.3).toFixed(1)} ${(y - h * (b + (top - b) * 0.35)).toFixed(1)} ${x} ${(y - h * top).toFixed(1)}Z`;
  return tier(1, 0.13, 0.66) + tier(0.82, 0.19, 0.4) + tier(0.6, 0.25, 0.1) + `M${(x - h * 0.03).toFixed(1)} ${(y - h * 0.14).toFixed(1)}h${(h * 0.06).toFixed(1)}V${y + 8}h-${(h * 0.06).toFixed(1)}Z`;
};
export const near = (seed: number) => {
  let d = `M-80 ${H + 4}`;
  for (let x = -80; x <= W + 80; x += 16) d += `L${x} ${ground(x, seed).toFixed(1)}`;
  d += `L${W + 80} ${H + 4}Z`;
  // Small groups with open ground between them
  for (let i = 0; i < 46; i++) {
    const r = Math.abs(Math.sin(i * 91.7 + seed * 37.3) * 4375.5) % 1, x = -40 + i * 37 + r * 22;
    if (Math.sin(x / 150 + seed * 4.1) + r * 0.7 < 0.35) continue;
    d += pine(Math.round(x), ground(x, seed) + 5, 36 + r * 46);
  }
  return d;
};

export default function Ridge({ seed, far, mid, snow = 0.7 }: { seed: number; far: string; mid: string; snow?: number }) {
  const back = range(seed, 226, 300), front = range(seed + 1.7, 138, 215);
  return (
    <div className={styles.ridge} data-ridge aria-hidden="true">
      <div className={styles.peaks}>
        <svg viewBox={`0 0 ${W} ${H}`}><path d={back.rock} fill={far} /><path d={back.snow} fill="#fff" fillOpacity={snow} /></svg>
        <svg viewBox={`0 0 ${W} ${H}`}><path d={front.rock} fill={mid} /><path d={front.snow} fill="#fff" fillOpacity={snow * 0.75} /></svg>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} fill="currentColor"><path d={near(seed)} /></svg>
    </div>
  );
}
