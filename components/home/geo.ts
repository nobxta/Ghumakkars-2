/** Small shape helpers for the 3D hero (alpine.ts). */
import * as THREE from 'three';

export const C = (hex: string) => new THREE.Color(hex);

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const noise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return top * (1 - v) + bottom * v;
};
export const ridges = (x: number, y: number) => {
  let sum = 0, amp = 0.55, f = 1;
  for (let i = 0; i < 4; i++) {
    sum += (1 - Math.abs(noise(x * f + i * 17, y * f) * 2 - 1)) * amp;
    f *= 2.1;
    amp *= 0.47;
  }
  return sum;
};

/** Gives a whole shape one colour, ready to merge with others. */
export function paint(g: THREE.BufferGeometry, hex: string) {
  const col = C(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
