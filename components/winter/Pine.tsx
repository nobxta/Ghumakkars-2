/** SEASONAL: snowy pine tree, drawn from curves. */
type Point = [number, number];

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const p = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** One layer of branches, plus the snow resting on the upper part of it. */
function pineTier(top: number, bottom: number, half: number) {
  const h = bottom - top;
  const tip: Point = [50, top];
  const bend: Point = [50 + half * 0.35, top + h * 0.65];
  const end: Point = [50 + half, bottom];
  const mirror = ([x, y]: Point): Point => [100 - x, y];

  const branch = `M${p(tip)} Q${p(bend)} ${p(end)} Q50 ${(bottom + 9).toFixed(1)} ${p(mirror(end))} Q${p(mirror(bend))} ${p(tip)}Z`;
  const shade = `M${p(tip)} Q${p(bend)} ${p(end)} Q${(50 + half * 0.4).toFixed(1)} ${(bottom + 5).toFixed(1)} 50 ${(bottom + 4.5).toFixed(1)}Z`;

  // Cut the outline at 52% so the snow follows the branch edge exactly.
  const a = mix(tip, bend, 0.52);
  const edge = mix(a, mix(bend, end, 0.52), 0.52);
  const w = edge[0] - 50;
  const y = edge[1];
  const snow =
    `M${p(tip)} Q${p(a)} ${p(edge)} ` +
    `Q${p([50 + w * 0.72, y + 5])} ${p([50 + w * 0.45, y - 3])} ` +
    `Q${p([50 + w * 0.12, y + 9])} ${p([50 - w * 0.2, y - 2])} ` +
    `Q${p([50 - w * 0.6, y + 7])} ${p(mirror(edge))} ` +
    `Q${p(mirror(a))} ${p(tip)}Z`;

  return { branch, shade, snow };
}

const PINE_TIERS = [pineTier(84, 146, 44), pineTier(50, 108, 35), pineTier(22, 72, 26), pineTier(0, 40, 17)];

export default function Pine({ x, y, s, tone = '#5b5490' }: { x: number; y: number; s: number; tone?: string }) {
  // x / y is where the trunk meets the snow. The outer group bends in sceneMotion.ts.
  return (
    <g data-pine={`${x},${y},${s}`}>
      <g transform={`translate(${x - 50 * s} ${y - 160 * s}) scale(${s})`}>
        <rect x="45" y="142" width="10" height="20" fill="#4a3f66" />
        {PINE_TIERS.map((tier, i) => (
          <g key={i}>
            <path d={tier.branch} fill={tone} />
            <path d={tier.shade} fill="#2e2760" opacity="0.22" />
            <path d={tier.snow} fill="#fbfcff" />
          </g>
        ))}
      </g>
    </g>
  );
}
