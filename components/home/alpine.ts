/**
 * The home page's hero in 3D (components/winter/WinterScene.tsx is the drawn version of it):
 * pale peaks, purple pines, the ropeway, and the backpacker snowman. Outside winter it is
 * the same valley in green, without him.
 *
 * Everything is placed for a camera at z = 40 that looks towards -z. The sides are pinned to
 * the edges of the screen in resize(), so phones and wide screens both get the full picture.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C, hash, noise, paint, ridges, smooth } from './geo';

export type WorldOptions = {
  winter: boolean;
  /** Fewer trees and flakes, for phones. */
  light: boolean;
};
export type World = {
  /** 0 to 1 as the hero scrolls away. */
  travel: (to: number) => void;
  point: (x: number, y: number) => void;
  resize: () => void;
  start: () => void;
  stop: () => void;
  /** Draws one frame without animating. */
  still: () => void;
  dispose: () => void;
};

const groundY = (x: number, z: number) =>
  1.5 * Math.sin(x * 0.055 + 1.1) * smooth(16, -20, z) + noise(x * 0.09 + 30, z * 0.09 + 30) * 1.3 - 0.8 + smooth(-14, -70, z) * 5;

/** The ropeway cable: sags in the middle, climbs to the right. */
const cableY = (x: number) => 5.6 + (x / 30) ** 2 * 5 + x * 0.045;
const CABLE_Z = -5;

const solid = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

/** A range of peaks: broad cones, cut by ridges that run down from the summits. */
function mountains(summits: number[][], width: number, depth: number, z: number, cell: number, winter: boolean) {
  const geo = new THREE.PlaneGeometry(width, depth, Math.round(width / cell), Math.round(depth / cell)).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), zz = p.getZ(i);
    let y = 0;
    for (const [sx, sz, h, r] of summits) {
      const dx = x - sx, dz = (zz - sz) * 1.1, away = Math.hypot(dx, dz);
      if (away > r * 1.3) continue;
      const a = Math.atan2(dz, dx);
      const d = away / (r * (0.76 + 0.44 * noise(Math.cos(a) * 2.2 + sx, Math.sin(a) * 2.2 + 50)));
      y = Math.max(y, h * Math.max(0, 1 - d) ** 1.18);
    }
    p.setY(i, y * (0.72 + ridges(x * 0.045 + z, zz * 0.045 + 60) * 0.36) - 2);
  }
  geo.computeVertexNormals();
  const up = geo.attributes.normal, colours = new Float32Array(p.count * 3);
  const snow = C('#ffffff'), rock = C('#9a95dc'), grass = C('#93b98d'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), grain = noise(x * 0.16, p.getZ(i) * 0.16);
    c.lerpColors(rock, snow, smooth(0.34, 0.66, up.getY(i) + grain * 0.2));
    if (!winter) c.lerp(grass, smooth(22, 8, y + grain * 8));
    c.toArray(colours, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.position.z = z;
  return mesh;
}

/** One layer of drooping boughs. `reach` of 1 is the whole layer; less leaves a cap of snow on top of it. */
function boughs(r: number, h: number, y: number, turn: number, reach: number, sides: number, rows: number) {
  const line = Array.from({ length: rows + 1 }, (_, i) => {
    const t = (i / rows) * reach;
    return new THREE.Vector2(Math.max(0.001, r * t ** 0.9), h * (1 - t) ** 1.35);
  });
  line.push(new THREE.Vector2(r * reach * 0.6, h * (1 - reach) ** 1.35 + 0.12)); // tucked under
  const geo = new THREE.LatheGeometry(line, sides), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), t = Math.hypot(x, z) / r, wave = Math.cos(Math.atan2(z, x) * 7 + turn * 3) * t * t;
    p.setXYZ(i, x * (1 + wave * 0.1), p.getY(i) - wave * 0.16, z * (1 + wave * 0.1));
  }
  geo.computeVertexNormals();
  return geo.rotateY(turn).translate(0, y, 0);
}

function pine(tone: string, winter: boolean, fine: boolean) {
  const shade = `#${C(tone).lerp(C('#1d1650'), 0.3).getHexString()}`;
  const sides = fine ? 28 : 9, rows = fine ? 7 : 3;
  const parts = [paint(new THREE.CylinderGeometry(0.22, 0.36, 1.7, fine ? 12 : 6).translate(0, 0.7, 0), '#5a4a48')];
  const layers = fine
    ? [[2.35, 2.5, 1.15], [2.02, 2.35, 2.55], [1.68, 2.2, 3.85], [1.32, 2.05, 5.1], [0.94, 1.9, 6.3], [0.56, 1.7, 7.4]]
    : [[2.35, 3, 1.15], [1.85, 2.8, 3], [1.35, 2.6, 4.8], [0.85, 2.5, 6.5]];
  layers.forEach(([r, h, y], i) => {
    parts.push(paint(boughs(r, h, y, i * 0.9, 1, sides, rows), i % 2 ? tone : shade));
    if (winter) parts.push(paint(boughs(r * 1.03, h * 1.02, y + 0.09, i * 0.9, 0.76, sides, rows), '#ffffff'));
  });
  return mergeGeometries(parts);
}

function cabin(winter: boolean) {
  const swing = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    swing.add(m);
  };
  const steel = solid('#4a3f66');
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 12).rotateX(Math.PI / 2), steel, 0, 0, 0);
  add(new THREE.BoxGeometry(0.09, 1, 0.09), steel, 0, -0.5, 0);
  add(new RoundedBoxGeometry(2, 1.75, 1.5, 4, 0.36), solid('#7c3aed'), 0, -1.8, 0);
  add(new RoundedBoxGeometry(2.04, 0.6, 1.54, 3, 0.26), solid('#5b21b6'), 0, -2.4, 0);
  const glass = solid('#fde9c0', { emissive: '#ffd98a', emissiveIntensity: 0.45 });
  [-0.45, 0.45].forEach((x) => add(new RoundedBoxGeometry(0.72, 0.62, 1.54, 3, 0.12), glass, x, -1.62, 0));
  if (winter) add(new RoundedBoxGeometry(2.06, 0.34, 1.56, 4, 0.17), solid('#ffffff'), 0, -0.92, 0);
  return swing;
}

function cottage(winter: boolean) {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  const roof = (w: number, h: number, d: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-w, 0).lineTo(0, h).lineTo(w, 0).lineTo(-w, 0), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  add(new THREE.BoxGeometry(3, 1.9, 2.4), solid('#b98a6c'), 0, 0.95, 0);
  add(new THREE.BoxGeometry(3.06, 0.6, 2.46), solid('#8a7f86'), 0, 0.2, 0);
  add(roof(2, 1.5, 3), solid('#6b4a3d'), 0, 1.85, 0);
  if (winter) {
    const cover = new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-2, 0).lineTo(0, 1.5).lineTo(2, 0).lineTo(-2, 0), { depth: 2.9, bevelSize: 0.13, bevelThickness: 0.13, bevelSegments: 5 });
    add(cover.translate(0, 0, -1.45), solid('#ffffff'), 0, 2.08, 0);
  }
  const lit = solid('#ffd98a', { emissive: '#ffc561', emissiveIntensity: 0.9 });
  [-0.8, 0.8].forEach((x) => add(new THREE.BoxGeometry(0.62, 0.62, 0.05), lit, x, 1.15, 1.22));
  add(new THREE.BoxGeometry(0.6, 1.05, 0.05), solid('#6b4a35'), 0, 0.8, 1.22);
  add(new THREE.BoxGeometry(0.42, 1.2, 0.42), solid('#8a7f86'), 1, 3, -0.5);
  return g;
}

/** The backpacker snowman from components/winter/Snowman.tsx. */
function snowman() {
  const root = new THREE.Group(), lean = new THREE.Group(), head = new THREE.Group(), arm = new THREE.Group();
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    to.add(m);
    return m;
  };
  const snow = solid('#ffffff'), purple = solid('#7c3aed'), pale = solid('#a78bfa'), dark = solid('#2b2444'), wood = solid('#6b4a35');
  const ball = (r: number) => new THREE.SphereGeometry(r, 28, 20);
  add(root, ball(1.36), snow, 0, 1.12, 0);
  root.add(lean);
  add(lean, ball(1), snow, 0, 2.85, 0);

  // Backpack, rolled mat and straps
  add(lean, new RoundedBoxGeometry(1.25, 1.65, 0.8, 4, 0.3), solid('#6d28d9'), -0.25, 2.95, -1);
  add(lean, new RoundedBoxGeometry(0.85, 0.72, 0.36, 3, 0.16), pale, -0.25, 2.6, -1.42);
  add(lean, new THREE.CapsuleGeometry(0.25, 0.95, 6, 14).rotateZ(Math.PI / 2), solid('#f59e0b'), -0.25, 3.95, -1);
  [-0.46, 0.46].forEach((x) => add(lean, new THREE.TorusGeometry(0.98, 0.09, 8, 26, Math.PI * 1.1).rotateY(Math.PI / 2).rotateX(0.35), solid('#6d28d9'), x, 2.86, 0.02));
  [3.05, 2.62].forEach((y) => add(lean, ball(0.085), dark, 0, y, y > 3 ? 0.98 : 0.96));

  // Scarf
  add(lean, new THREE.TorusGeometry(0.66, 0.2, 10, 28).rotateX(Math.PI / 2), solid('#8b5cf6'), 0, 3.6, 0);
  const tail = add(lean, new RoundedBoxGeometry(0.36, 1, 0.13, 3, 0.06).translate(0, -0.45, 0), purple, 0.42, 3.56, 0.72);

  // Arms
  arm.position.set(0.82, 3.1, 0.1);
  add(arm, new THREE.CylinderGeometry(0.05, 0.075, 1.25, 7).translate(0, 0.62, 0), wood, 0, 0, 0);
  [0.55, -0.6].forEach((a) => add(arm, new THREE.CylinderGeometry(0.035, 0.045, 0.42, 6).translate(0, 0.2, 0), wood, 0, 0.92, 0).rotateZ(a));
  lean.add(arm);
  add(lean, new THREE.CylinderGeometry(0.05, 0.075, 1.15, 7).translate(0, 0.57, 0), wood, -0.82, 3, 0.1).rotateZ(2);

  // Head
  head.position.y = 4.25;
  lean.add(head);
  add(head, ball(0.8), snow, 0, 0, 0);
  [-0.27, 0.27].forEach((x) => add(head, ball(0.095), dark, x, 0.12, 0.74));
  const cheek = solid('#f9b6d4');
  [-0.47, 0.47].forEach((x) => add(head, ball(0.12).scale(1, 0.8, 0.4), cheek, x, -0.13, 0.64));
  add(head, new THREE.ConeGeometry(0.13, 0.8, 12).rotateX(Math.PI / 2), solid('#f97316'), 0, -0.04, 1.1);
  add(head, new THREE.TorusGeometry(0.24, 0.035, 6, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1), dark, 0, -0.2, 0.72);
  add(head, new THREE.SphereGeometry(0.85, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), purple, 0, 0.26, 0);
  add(head, new THREE.TorusGeometry(0.79, 0.15, 10, 28).rotateX(Math.PI / 2), pale, 0, 0.33, 0);
  add(head, ball(0.23), snow, 0, 1.2, 0);
  return { root, lean, head, arm, tail };
}

export function createAlpine(canvas: HTMLCanvasElement, { winter, light }: WorldOptions): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let ratio = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 1.75);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#dcd8fb', 46, 250);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 700);

  /* Sky: a clear mountain morning, with a soft sun on the right */
  const sun = { value: new THREE.Vector3(0.56, 0.36, -1).normalize() };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { sun },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 sun; varying vec3 v;
        void main(){
          vec3 d = normalize(v);
          vec3 c = mix(vec3(0.74, 0.72, 0.98), vec3(0.40, 0.40, 0.90), smoothstep(0.06, 0.55, d.y));
          c = mix(vec3(1.0, 0.88, 0.84), c, smoothstep(-0.02, 0.27, d.y));
          float s = max(dot(d, sun), 0.0);
          c = mix(c, vec3(1.0, 0.95, 0.86), pow(s, 18.0) * 0.5 + pow(s, 260.0) * 0.4);
          c = mix(c, vec3(1.0, 0.995, 0.97), smoothstep(0.9990, 0.99945, s));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -1;
  scene.add(dome);

  const key = new THREE.DirectionalLight('#fff0dc', 2.6);
  key.position.set(34, 30, 26);
  key.castShadow = true;
  key.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -44, right: 44, top: 26, bottom: -26, near: 1, far: 130 });
  key.shadow.normalBias = 0.05;
  key.shadow.radius = 5;
  scene.add(key, new THREE.HemisphereLight('#cfd0ff', winter ? '#e6dff8' : '#a9b89a', 2.1));

  /* Land */
  scene.add(
    mountains([[-150, 0, 46, 66], [-92, -8, 58, 70], [-38, 4, 47, 60], [18, -8, 62, 74], [74, 2, 50, 62], [128, -6, 60, 72], [186, 0, 46, 64]], 480, 110, -165, light ? 2.4 : 1.7, winter),
    mountains([[-118, 0, 27, 46], [-66, 4, 36, 48], [-22, -4, 21, 36], [34, 4, 24, 38], [76, -2, 38, 50], [122, 2, 28, 44]], 320, 70, -92, light ? 1.8 : 1.25, winter),
  );
  const groundGeo = new THREE.PlaneGeometry(260, 110, 130, 60).rotateX(-Math.PI / 2).translate(0, 0, -30);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, groundY(gp.getX(i), gp.getZ(i)));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, solid(winter ? '#fcfdff' : '#a9c795'));
  ground.receiveShadow = true;
  scene.add(ground);

  /* Pines: a hazy forest far off, and tall ones framing both sides */
  const bark = new THREE.MeshLambertMaterial({ vertexColors: true });
  const o = new THREE.Object3D();
  const set = (mesh: THREE.InstancedMesh, i: number, x: number, z: number, size: number) => {
    o.position.set(x, groundY(x, z) - 0.2, z);
    o.rotation.set(0, hash(i, 9) * 6, 0);
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  };
  const count = light ? 150 : 260;
  const forest = new THREE.InstancedMesh(pine(winter ? '#7f78c0' : '#5f9478', winter, false), bark, count);
  for (let i = 0; i < count; i++) {
    const z = -22 - hash(i, 2) ** 0.8 * 46;
    set(forest, i, (hash(i, 1) - 0.5) * (90 - z * 1.3), z, 0.32 + hash(i, 3) * 0.32);
  }
  forest.frustumCulled = false;
  scene.add(forest);

  const tones = (winter ? ['#3f357f', '#4b4092', '#6157a8'] : ['#2f6b50', '#3f7a5e', '#55906f']).map((t) => pine(t, winter, true));
  // Distance in from the edge of the screen, depth, size, tone
  const FRAME = [[0.4, 3, 1.28, 0], [4.6, -3, 0.98, 1], [8, -9, 0.72, 2], [-3.4, -4, 1.4, 0], [11.4, -14, 0.6, 2], [2.4, -11, 1.02, 1]];
  const sides = [-1, 1].map((side) => {
    const group = new THREE.Group();
    FRAME.forEach(([inset, z, size, tone], i) => {
      const tree = new THREE.Mesh(tones[tone], bark);
      tree.position.set(-side * (inset + (side > 0 ? 0.7 : 0)), 0, z + (side > 0 ? -1 : 0));
      tree.scale.setScalar(size * (side > 0 ? 0.94 : 1));
      tree.rotation.y = i * 1.3 + side;
      tree.castShadow = true;
      group.add(tree);
    });
    scene.add(group);
    return { side, group };
  });

  const homes = [[-7.6, -15, 0.25, 1], [-12.6, -19, 0.5, 0.92], [9.4, -21, -0.35, 0.95]].map(([x, z, turn, size]) => {
    const g = cottage(winter);
    g.position.set(x, groundY(x, z) - 0.15, z);
    g.rotation.y = turn;
    g.scale.setScalar(size);
    scene.add(g);
    return { g, x };
  });

  /* Ropeway */
  const wire = Array.from({ length: 60 }, (_, i) => new THREE.Vector3(-60 + i * 2.034, cableY(-60 + i * 2.034), CABLE_Z));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 120, 0.045, 6), solid('#5a4a86')));
  const cabins = [0, 1, 2].map(() => {
    const g = cabin(winter);
    scene.add(g);
    return g;
  });

  const him = winter ? snowman() : null;
  if (him) {
    him.root.scale.setScalar(0.86);
    scene.add(him.root);
  }

  /* Falling snow: soft round flakes all through the valley, moved by the graphics card */
  const time = { value: 0 }, scale = { value: 1 };
  if (winter) {
    const FLAKES = light ? 260 : 560, at = new Float32Array(FLAKES * 3), kind = new Float32Array(FLAKES * 2);
    for (let i = 0; i < FLAKES; i++) {
      at.set([(hash(i, 31) - 0.5) * 84, hash(i, 32) * 34, 30 - hash(i, 33) * 62], i * 3);
      kind.set([0.1 + hash(i, 34) ** 3 * 0.2, 0.9 + hash(i, 35) * 1.1], i * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geo.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
    const flakes = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time, scale },
      vertexShader: `
        attribute vec2 kind; uniform float time, scale;
        void main(){
          vec3 p = position;
          p.y = mod(p.y - time * kind.y, 34.0) - 1.0;
          p.x += sin(time * 0.5 * kind.y + position.z) * 0.9 + sin(time * 0.17 + position.x) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = kind.x * scale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.12, d) * 0.85); }',
    }));
    flakes.frustumCulled = false;
    scene.add(flakes);
  }

  /* Camera and motion */
  let target = 0, now = 0, px = 0, py = 0, sx = 0, sy = 0, clock = 0, half = 20;
  const draw = () => {
    camera.position.set(sx * 1.5, 7 + sy * 0.5 + now * 4, 40 - now * 9);
    camera.lookAt(sx * 0.5, 10.5 - now * 3, 0);
    time.value = clock;
    dome.position.copy(camera.position);
    const span = half * 2 + 14;
    cabins.forEach((g, i) => {
      const x = ((clock * 1.15 + (i * span) / 3 + span * 0.12) % span) - span / 2;
      g.position.set(x, cableY(x), CABLE_Z);
      g.rotation.set(Math.sin(clock * 0.9 + i * 2) * 0.04, 0, Math.sin(clock * 1.25 + i * 2.1) * 0.075);
    });
    if (him) {
      const beat = (clock % 7) / 7; // waves now and then
      const wave = smooth(0.15, 0.3, beat) * smooth(0.62, 0.48, beat);
      him.root.rotation.y = 0.6 + sx * 0.25; // turned enough to show the backpack
      him.lean.rotation.z = Math.sin(clock * 1.1) * 0.025;
      him.head.rotation.set(-sy * 0.16, sx * 0.4, Math.sin(clock * 0.8) * 0.04);
      him.arm.rotation.z = -1.05 + wave * (0.62 + Math.sin(clock * 9) * 0.26);
      him.tail.rotation.set(-0.1 + Math.sin(clock * 2.1) * 0.07, 0, 0.12 + Math.sin(clock * 1.7) * 0.09);
    }
    renderer.render(scene, camera);
  };

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.fov = w < h ? 44 : 38;
    // The valley sits low in the picture, which leaves the middle of the sky to the headline
    camera.setViewOffset(w, h, 0, -Math.round(h * (w < h ? 0.1 : 0.085)), w, h);
    half = 40 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect; // half the visible width at z = 0
    const size = Math.min(1, 0.52 + half / 42);
    sides.forEach(({ side, group }) => {
      group.position.set(side * half, 0, 0);
      group.scale.setScalar(size);
      group.children.forEach((tree) => {
        tree.position.y = (groundY(group.position.x + tree.position.x * size, tree.position.z * size) - 0.2) / size;
      });
    });
    if (him) {
      const x = Math.min(half * 0.44, 10.5), z = 2;
      him.root.position.set(x, groundY(x, z) - 0.25, z);
    }
    homes.forEach(({ g, x }) => (g.visible = Math.abs(x) < half * 1.05));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };

  let frame = 0, last = 0, slow = 0, counted = 0;
  const tick = (t: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - last) / 1000);
    // Sharpness steps down by itself on slow devices, so the motion stays smooth.
    // Gaps over a quarter second are the browser pausing the page, not a slow device.
    if (t - last > 26 && t - last < 250) slow++;
    if (++counted === 50) {
      if (slow > 25 && ratio > 0.8) {
        ratio = Math.max(0.8, ratio - 0.3);
        resize();
      }
      slow = counted = 0;
    }
    last = t;
    clock += dt;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    now += (target - now) * ease(5);
    sx += (px - sx) * ease(2.5);
    sy += (py - sy) * ease(2.5);
    draw();
  };

  resize();
  return {
    travel: (v) => { target = v; },
    point: (x, y) => { px = x; py = y; },
    resize: () => { resize(); if (!frame) draw(); },
    start: () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop: () => {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    still: () => { now = target; draw(); },
    dispose: () => {
      cancelAnimationFrame(frame);
      scene.traverse((obj: any) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
        if (obj.isInstancedMesh) obj.dispose();
      });
      key.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}
