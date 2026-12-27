/**
 * SEASONAL: moves the scenery in a winter scene.
 *
 * - Trees are springs fixed at the trunk. Brushing or tapping them shakes snow off.
 * - Ropeway cabins are pendulums, pushed by the breeze and the mouse.
 * - The snowman slides with friction and leans against his own acceleration.
 *
 * All of it is skipped when the visitor asks for reduced motion.
 */
import { Spring, breeze, clamp, motionAllowed, mouseActive, readMouse, runWhileVisible, throwSnow, watchMouse } from './physics';

const TRIP_SECONDS = 75; // one cabin, edge to edge
const CABLE = [[-5, 22], [50, 78], [105, 4]]; // same curve as the path in WinterScene.tsx, in %

const cableAt = (t: number, axis: 0 | 1) =>
  (1 - t) ** 2 * CABLE[0][axis] + 2 * t * (1 - t) * CABLE[1][axis] + t * t * CABLE[2][axis];

const inside = (box: DOMRect, x: number, y: number, pad = 0) =>
  x > box.left - pad && x < box.right + pad && y > box.top - pad && y < box.bottom + pad;

/** Sets an attribute only when it really changed, so things at rest cost nothing. */
const shown = new WeakMap<Element, Record<string, string>>();
function put(el: Element | null | undefined, name: string, value: string) {
  if (!el) return;
  const now = shown.get(el) ?? {};
  if (now[name] === value) return;
  now[name] = value;
  shown.set(el, now);
  if (name === 'style.transform') (el as HTMLElement).style.transform = value;
  else el.setAttribute(name, value);
}

export function startSceneMotion(scene: HTMLElement) {
  const section = scene.closest('section') ?? scene;

  // ---- Trees ----
  const pines = Array.from(scene.querySelectorAll<SVGGElement>('[data-pine]')).map((el) => {
    const [x, y, s] = (el.dataset.pine ?? '').split(',').map(Number);
    return { el, svg: el.ownerSVGElement as SVGSVGElement, x, y, s, bend: new Spring(85, 3), shedAfter: 0, moving: false };
  });
  type Pine = (typeof pines)[number];
  const pineBox = (pine: Pine, svgBox: DOMRect) => {
    const unit = svgBox.width / pine.svg.viewBox.baseVal.width;
    const bottom = svgBox.top + pine.y * unit;
    return { x: svgBox.left + pine.x * unit, half: 36 * pine.s * unit, top: bottom - 160 * pine.s * unit, bottom };
  };
  const shed = (pine: Pine, box: ReturnType<typeof pineBox>, vx: number) => {
    const now = performance.now();
    if (now < pine.shedAfter) return;
    pine.shedAfter = now + 900;
    for (const level of [0.2, 0.45, 0.7]) {
      const y = box.top + (box.bottom - box.top) * level;
      throwSnow(scene, { x: box.x, y, count: 6, vx, vy: -20, spread: 50, width: box.half * 2 * level });
    }
  };

  // ---- Ropeway ----
  const ropeway = scene.querySelector<HTMLElement>('[data-ropeway]');
  const cabins = Array.from(scene.querySelectorAll<HTMLElement>('[data-cabin]')).map((el, i) => ({
    el, progress: 0.14 + i * 0.5, angle: 0, spin: 0,
  }));
  const hang = (cabin: (typeof cabins)[number], w: number, h: number) => {
    const x = (cableAt(cabin.progress, 0) / 100) * w;
    const y = (cableAt(cabin.progress, 1) / 100) * h;
    cabin.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${cabin.angle.toFixed(4)}rad)`;
    cabin.el.style.visibility = 'visible';
    return { x, y };
  };

  // ---- Snowman ----
  const man = scene.querySelector<HTMLElement>('[data-snowman]');
  const part = (name: string) => man?.querySelector<SVGGElement>(`[data-${name}]`);
  const parts = { body: part('body'), lean: part('lean'), head: part('head'), scarf: part('scarf'), arm: part('arm'), face: part('face'), eyes: part('eyes'), shadow: part('shadow') };
  const lean = new Spring(95, 5);
  const nod = new Spring(150, 6);
  const scarf = new Spring(48, 3);
  const wave = new Spring(70, 3);
  const squash = new Spring(260, 13);
  let x = 0;
  let vx = 0;
  let y = 0; // height above the snow
  let vy = 0;
  let dragging = false;
  let dragMoved = 0;
  let grabOffset = 0;
  let sprayAfter = 0;
  let manBox = man?.getBoundingClientRect();
  let lookX = 0;
  let lookY = 0;

  const hop = () => {
    if (!man || y > 0) return;
    vy = 330;
    wave.velocity -= 520;
    nod.velocity += 60;
    const box = man.getBoundingClientRect();
    throwSnow(scene, { x: box.left + box.width / 2, y: box.bottom - 6, count: 12, vy: -90, spread: 110, width: box.width * 0.6 });
  };

  const moveSnowman = (dt: number, sceneBox: DOMRect) => {
    if (!man || !manBox) return;
    const box = manBox;
    const mouse = readMouse();
    const before = vx;

    if (dragging) vx += ((mouse.x - grabOffset - (box.left + box.width / 2)) * 70 - vx * 12) * dt;
    else vx *= Math.exp(-dt * 2.2); // glides to a stop on the snow
    vx = clamp(vx, -1500, 1500);
    if (Math.abs(vx) < 2 && !dragging) vx = 0;
    x += vx * dt;

    // Soft walls at the edges of the scene.
    const home = box.left - sceneBox.left - xShown;
    const min = 8 - home;
    const max = sceneBox.width - box.width - 8 - home;
    if (x < min || x > max) {
      x = clamp(x, min, max);
      if (Math.abs(vx) > 150) throwSnow(scene, { x: box.left + (vx < 0 ? 0 : box.width), y: box.top + box.height * 0.7, count: 12, vx: -vx * 0.2, vy: -80, spread: 120 });
      vx *= -0.45;
    }

    if (y > 0 || vy > 0) {
      vy -= 1350 * dt;
      y += vy * dt;
      if (y <= 0) {
        y = 0;
        squash.velocity += Math.min(3.2, -vy * 0.008);
        throwSnow(scene, { x: box.left + box.width / 2, y: box.bottom - 6, count: 8, vy: -60, spread: 100, width: box.width * 0.7 });
        vy = vy < -120 ? -vy * 0.34 : 0;
      }
    }

    // Snow sprays up behind him while he slides.
    const now = performance.now();
    if (Math.abs(vx) > 140 && y === 0 && now > sprayAfter) {
      sprayAfter = now + 45;
      throwSnow(scene, { x: box.left + box.width / 2 - Math.sign(vx) * box.width * 0.25, y: box.bottom - 7, count: 2, vx: -vx * 0.15, vy: -90, spread: 60 });
    }

    const acceleration = clamp((vx - before) / dt, -5000, 5000);
    const brushed = !dragging && mouse.seen && inside(box, mouse.x, mouse.y) ? mouse.vx * 0.5 : 0;
    lean.step(dt, -acceleration * 0.24 + brushed);
    nod.step(dt, -acceleration * 0.2 - lean.velocity * 6 + brushed);
    scarf.step(dt, -acceleration * 0.3 - vx * 0.8 + breeze(now / 1000) * 14);
    wave.step(dt);
    squash.step(dt);
    if (mouse.seen) {
      const ease = Math.min(1, dt * 6);
      lookX += (clamp((mouse.x - box.left - box.width / 2) / 160, -1, 1) * 4 - 1 - lookX) * ease;
      lookY += (clamp((mouse.y - box.top - box.height * 0.25) / 200, -1, 1) * 2.4 - lookY) * ease;
    }

    xShown = x;
    put(man, 'style.transform', `translateX(${x.toFixed(1)}px)`);
    const s = clamp(squash.value, -0.2, 0.2);
    const lift = (y / box.width) * 120;
    put(parts.body, 'transform', `translate(60 ${(166 - lift).toFixed(1)}) scale(${(1 + s * 0.8).toFixed(3)} ${(1 - s).toFixed(3)}) translate(-60 -166)`);
    put(parts.lean, 'transform', `rotate(${clamp(lean.value, -24, 24).toFixed(1)} 60 112)`);
    put(parts.head, 'transform', `rotate(${clamp(nod.value, -26, 26).toFixed(1)} 60 66)`);
    put(parts.scarf, 'transform', `rotate(${clamp(-scarf.value, -55, 55).toFixed(1)} 74 65)`);
    put(parts.arm, 'transform', `rotate(${clamp(wave.value, -60, 40).toFixed(1)} 80 86)`);
    put(parts.face, 'transform', `translate(${lookX.toFixed(1)} ${lookY.toFixed(1)})`);
    put(parts.shadow, 'opacity', (0.35 / (1 + lift * 0.05)).toFixed(3));
    // Blinks every 5 seconds.
    const blink = Math.max(0, 1 - Math.abs((now % 5200) - 5070) / 130);
    put(parts.eyes, 'transform', `translate(64 43) scale(1 ${(1 - blink * 0.9).toFixed(2)}) translate(-64 -43)`);
  };
  let xShown = 0;

  // ---- Every frame ----
  let tiltX = 0;
  let tiltY = 0;
  // Layers that slide a little with the mouse: [element, px sideways, px up/down, extra].
  const layers = Array.from(scene.querySelectorAll<SVGSVGElement>('[data-tilt]')).map((el) => {
    const [sideways, upDown, zoom] = (el.dataset.tilt ?? '').split(',').map(Number);
    return { el, sideways, upDown, zoom };
  });
  let sceneBox = scene.getBoundingClientRect();
  let ropeBox: DOMRect | undefined;
  const boxes = new Map<SVGSVGElement, DOMRect>();
  // While the page only scrolls, nothing here depends on positions, so nothing is measured.
  let stale = true;
  const read = () => {
    if (!stale && !mouseActive() && !dragging && !vx && !vy && !y) return;
    stale = false;
    sceneBox = scene.getBoundingClientRect();
    ropeBox = ropeway?.getBoundingClientRect();
    manBox = man?.getBoundingClientRect();
    for (const pine of pines) boxes.set(pine.svg, sceneBox);
    boxes.forEach((_, svg) => boxes.set(svg, svg.getBoundingClientRect()));
  };
  const tick = (dt: number, seconds: number) => {
    const mouse = readMouse();

    for (const pine of pines) {
      const box = pineBox(pine, boxes.get(pine.svg) as DOMRect);
      let push = 0;
      if (mouse.seen && Math.abs(mouse.x - box.x) < box.half && mouse.y > box.top && mouse.y < box.bottom) {
        // Pushing higher up the trunk bends it more.
        const leverage = (box.bottom - mouse.y) / (box.bottom - box.top);
        push = clamp(mouse.vx, -1600, 1600) * 0.9 * leverage;
        if (Math.abs(mouse.vx) > 260) shed(pine, box, clamp(mouse.vx * 0.12, -120, 120));
      }
      if (!push && pine.bend.resting(0.02)) {
        if (pine.moving) pine.el.removeAttribute('transform');
        pine.moving = false;
        continue;
      }
      pine.moving = true;
      pine.bend.step(dt, push);
      pine.el.setAttribute('transform', `rotate(${clamp(pine.bend.value, -13, 13).toFixed(3)} ${pine.x} ${pine.y})`);
    }

    if (ropeBox?.width) {
      for (const cabin of cabins) {
        cabin.progress = (cabin.progress + dt / TRIP_SECONDS) % 1;
        const at = hang(cabin, ropeBox.width, ropeBox.height);
        const near = mouse.seen && Math.hypot(mouse.x - ropeBox.left - at.x, mouse.y - ropeBox.top - at.y - 34) < 42;
        const push = breeze(seconds) * 0.018 + (near ? clamp(mouse.vx, -1500, 1500) * -0.012 : 0);
        cabin.spin += (-7 * Math.sin(cabin.angle) - 0.45 * cabin.spin + push) * dt;
        cabin.angle = clamp(cabin.angle + cabin.spin * dt, -0.7, 0.7);
      }
    }

    if (man) moveSnowman(dt, sceneBox);

    if (mouse.seen && sceneBox.width) {
      const goalX = clamp(((mouse.x - sceneBox.left) / sceneBox.width) * 2 - 1, -1, 1);
      const goalY = clamp(((mouse.y - sceneBox.top) / sceneBox.height) * 2 - 1, -1, 1);
      if (Math.abs(goalX - tiltX) + Math.abs(goalY - tiltY) > 0.002) {
        tiltX += (goalX - tiltX) * Math.min(1, dt * 3);
        tiltY += (goalY - tiltY) * Math.min(1, dt * 3);
        // Moved one by one: a shared CSS variable would restyle every tree and flake of snow in the scene.
        for (const { el, sideways, upDown, zoom } of layers) {
          put(el, 'style.transform', `translate(${(tiltX * sideways).toFixed(2)}px, ${(tiltY * upDown).toFixed(2)}px) scale(${zoom})`);
        }
      }
    }
  };
  const still = () => {
    if (ropeway?.clientWidth) cabins.forEach((cabin) => hang(cabin, ropeway.clientWidth, ropeway.clientHeight));
  };

  // ---- Touching things ----
  // The hero text sits above the scenery, so these listen on the whole section
  // and check what is under the pointer. Links and buttons always win.
  const isLink = (event: Event) => Boolean((event.target as Element).closest('a, button'));
  const overSnowman = (event: MouseEvent, box = man?.getBoundingClientRect()) => Boolean(box && inside(box, event.clientX, event.clientY));
  let cursor = '';
  const setCursor = (value: string) => {
    if (value === cursor) return;
    cursor = value;
    section.style.cursor = value;
    section.style.userSelect = value ? 'none' : '';
  };

  const onHover = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !man) return;
    if (dragging) dragMoved += Math.abs(event.movementX);
    const grab = dragging || (motionAllowed() && !isLink(event) && overSnowman(event, manBox));
    setCursor(dragging ? 'grabbing' : grab ? 'grab' : '');
  };
  const onDown = (event: PointerEvent) => {
    dragMoved = 0;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !man || !motionAllowed() || isLink(event) || !overSnowman(event)) return;
    const box = man.getBoundingClientRect();
    grabOffset = event.clientX - (box.left + box.width / 2);
    dragging = true;
    setCursor('grabbing');
  };
  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    setCursor('');
  };
  const onClick = (event: MouseEvent) => {
    if (isLink(event) || !motionAllowed()) return;
    if (overSnowman(event) && dragMoved < 6) return hop();
    for (const pine of pines) {
      const box = pineBox(pine, pine.svg.getBoundingClientRect());
      if (Math.abs(event.clientX - box.x) > box.half || event.clientY < box.top || event.clientY > box.bottom) continue;
      pine.bend.velocity += event.clientX < box.x ? 75 : -75;
      shed(pine, box, 0);
    }
  };

  const resize = new ResizeObserver(() => (stale = true));
  resize.observe(scene);
  const stopMouse = watchMouse();
  const stopLoop = runWhileVisible(scene, { read, tick }, still);
  section.addEventListener('pointermove', onHover);
  section.addEventListener('pointerdown', onDown);
  section.addEventListener('click', onClick);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('blur', onUp);

  return () => {
    stopLoop();
    stopMouse();
    resize.disconnect();
    onUp();
    section.removeEventListener('pointermove', onHover);
    section.removeEventListener('pointerdown', onDown);
    section.removeEventListener('click', onClick);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('blur', onUp);
  };
}
