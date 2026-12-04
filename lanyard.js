// Lanyard ID card: a card hanging from a neck band. Drag it and the band stretches,
// let go and it springs back, swings and spins. Verlet rope physics, rendered with Three.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

// The canvas covers the whole hero, so the card can swing over the intro text;
// words it hits get knocked aside and spring back. The #badge element only reserves
// the card's resting column and marks where the band hangs from.
const stage = document.getElementById('badge');
const hero = stage && stage.closest('.hero');
if (stage && hero) init().catch(() => { document.querySelector('.badge-canvas')?.remove(); });

async function init() {
  const canvas = document.createElement('canvas');
  canvas.className = 'badge-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  hero.append(canvas);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NoToneMapping;   // keep the printed colours true (filmic mapping washed the photo out)

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  camera.position.set(0, 0, 16);
  const key = new THREE.DirectionalLight(0xffffff, 0.75);   // soft light: no white glare across the print
  key.position.set(3, 5, 6);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.35));

  await document.fonts.ready;
  await Promise.allSettled([document.fonts.load('800 80px Archivo'), document.fonts.load('600 40px Inter'), document.fonts.load('500 30px Inter'), document.fonts.load('300 92px Inter'), document.fonts.load('400 25px Inter'), document.fonts.load('700 22px "JetBrains Mono"'), document.fonts.load('500 22px "JetBrains Mono"')]);
  const photo = await loadImage('assets/photo.jpg');

  // ---------- card ----------
  const CW = 2.0, CH = 2.97;               // card size in world units (about 225 x 330 px on desktop)
  const card = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawFront(photo)));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawBack()));
  front.position.z = 0.013;
  back.position.z = -0.013;
  back.rotation.y = Math.PI;
  // card body: thick charcoal plastic
  const edge = new THREE.Mesh(roundedSlab(CW - 0.02, CH - 0.02, 0.13, 0.024), new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.55 }));
  // lobster clasp through the oval slot at the top
  const metal = new THREE.MeshStandardMaterial({ color: 0xdfe2e8, metalness: 1, roughness: 0.18 });
  const HOLE_Y = CH / 2 - 0.18;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.026, 12, 40, Math.PI * 1.6), metal);
  hook.rotation.set(0, Math.PI / 2, Math.PI * 0.7);
  hook.position.set(0, HOLE_Y + 0.07, 0);
  const clip = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 8, 20), metal);
  clip.position.set(0, CH / 2 + 0.17, 0);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), metal);
  lever.position.set(0.085, CH / 2 + 0.12, 0); lever.rotation.z = -0.35;
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 14), metal);
  pin.position.set(0, CH / 2 + 0.38, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.024, 12, 36), metal);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(0, CH / 2 + 0.55, 0);
  card.add(edge, front, back, hook, clip, lever, pin, ring);
  scene.add(card);

  // ---------- band ----------
  const N = 9;                     // rope points from the anchor down to the clip
  const SEG = 0.44;                // rest length of one segment
  const anchor = new THREE.Vector3(0, 5.2, 0);
  const pts = [], prev = [];
  for (let i = 0; i < N; i++) {
    pts.push(new THREE.Vector3(anchor.x, anchor.y - i * SEG, 0));
    prev.push(pts[i].clone());
  }
  const HANG = CH / 2 + 0.66;      // clasp ring to card centre
  const C = new THREE.Vector3(0, pts[N - 1].y - HANG, 0), Cprev = C.clone();

  const bandTex = drawBand();
  const SAMPLES = 48;
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SAMPLES * 2 * 3), 3));
  bandGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(SAMPLES * 2 * 2), 2));
  const idx = [];
  for (let i = 0; i < SAMPLES - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  bandGeo.setIndex(idx);
  const band = new THREE.Mesh(bandGeo, new THREE.MeshStandardMaterial({ map: bandTex, side: THREE.DoubleSide, roughness: 0.55 }));
  band.frustumCulled = false;
  scene.add(band);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone()), false, 'centripetal');   // own copies: drawing must not move the physics points

  // ---------- interaction ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3(), grabOffset = new THREE.Vector3(), target = new THREE.Vector3();
  let dragging = false, yaw = 0, yawVel = 0, lastX = 0;
  const pickables = [front, back, edge, clip];

  // The canvas ignores the mouse (pointer-events: none) so text and links under it keep working;
  // the page listens instead and only takes over when the pointer is on the card.
  const toNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  const onCard = (e) => { toNdc(e); return ray.intersectObjects(pickables, false).length > 0; };
  let dragged = false, cursorOn = false;
  addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('header, .menu') || !onCard(e)) return;
    e.preventDefault();                       // no text selection while dragging
    dragging = true; dragged = false; lastX = e.clientX;
    ray.ray.intersectPlane(plane, hit);
    grabOffset.copy(C).sub(hit);
    target.copy(C);
    document.documentElement.classList.add('grabbing');
  });
  addEventListener('pointermove', (e) => {
    if (dragging) {
      toNdc(e);
      if (ray.ray.intersectPlane(plane, hit)) target.copy(hit).add(grabOffset);
      yawVel += (e.clientX - lastX) * 0.0016; lastX = e.clientX;
      dragged = true;
    } else if (e.pointerType === 'mouse') {
      const on = onCard(e) && !e.target.closest('header, .menu');
      if (on !== cursorOn) { cursorOn = on; document.documentElement.classList.toggle('grab', on); }
    }
  });
  const release = () => { if (!dragging) return; dragging = false; document.documentElement.classList.remove('grabbing'); };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // a drag that ends over a link must not also follow that link
  addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
  // on touch screens the page scrolls normally, except while the card is held
  const holdTouch = (e) => { if (dragging) e.preventDefault(); };
  addEventListener('touchstart', holdTouch, { passive: false });
  addEventListener('touchmove', holdTouch, { passive: false });

  // ---------- simulation ----------
  const G = new THREE.Vector3(0, -16, 0), tmp = new THREE.Vector3(), d = new THREE.Vector3();
  const MAX_REACH = (N - 1) * SEG * 1.55 + HANG;   // how far the band may stretch
  let stiff = 1;

  function satisfy(a, b, rest, stiff, pinA, pinB) {
    d.subVectors(b, a);
    const len = d.length() || 1e-6;
    const diff = ((len - rest) / len) * stiff;
    if (pinA) b.addScaledVector(d, -diff);
    else if (pinB) a.addScaledVector(d, diff);
    else { a.addScaledVector(d, diff * 0.5); b.addScaledVector(d, -diff * 0.5); }
  }

  function step(dt, t) {
    const wind = calm || dragging ? 0 : Math.sin(t * 0.7) * 0.35 + Math.sin(t * 1.9) * 0.12;
    const integrate = (p, q, mass) => {
      tmp.copy(p);
      p.x += (p.x - q.x) * 0.985 + wind * dt * dt * mass;
      p.y += (p.y - q.y) * 0.985 + G.y * dt * dt;
      p.z += (p.z - q.z) * 0.985;
      p.z *= 0.995;                          // keep it near the page plane
      q.copy(tmp);
    };
    for (let i = 1; i < N; i++) integrate(pts[i], prev[i], 1);
    if (dragging) {
      // the held card follows the pointer, limited to how far the band can stretch
      tmp.subVectors(target, anchor);
      if (tmp.length() > MAX_REACH) target.copy(anchor).addScaledVector(tmp.normalize(), MAX_REACH);
      Cprev.copy(C); C.lerp(target, 0.5);
    } else integrate(C, Cprev, 2.5);

    // soft band while held so it visibly stretches; after release it tightens over ~0.4 s,
    // which gives an elastic spring-back instead of a snap that flings the card
    stiff += ((dragging ? 0.3 : 1) - stiff) * (dragging ? 0.2 : 0.018);
    for (let k = 0; k < 14; k++) {
      pts[0].copy(anchor);
      for (let i = 0; i < N - 1; i++) satisfy(pts[i], pts[i + 1], SEG, stiff, i === 0, false);
      satisfy(pts[N - 1], C, HANG, 1, false, dragging);
    }
    // speed limit per step keeps the spring-back lively but never explosive
    const capSpeed = (p, q) => { d.subVectors(p, q); const s = d.length(); if (s > 0.12) q.copy(p).addScaledVector(d, -0.12 / s); };
    for (let i = 1; i < N; i++) capSpeed(pts[i], prev[i]);
    if (!dragging) capSpeed(C, Cprev);

    // spin: drag flicks it around, a weak spring turns the front back to the viewer
    const facing = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
    yawVel += (facing - yaw) * (dragging ? 0 : 0.012);
    yawVel *= 0.95;
    yaw += yawVel;
  }

  const Y_AXIS = new THREE.Vector3(0, 1, 0), ringWorld = new THREE.Vector3();
  const up = new THREE.Vector3(), xAxis = new THREE.Vector3(), zAxis = new THREE.Vector3(), basis = new THREE.Matrix4(), spin = new THREE.Quaternion();
  function render() {
    // card: hangs from the last rope point toward its centre, then spins about that axis
    up.subVectors(pts[N - 1], C).normalize();
    zAxis.set(0, 0, 1); xAxis.crossVectors(up, zAxis).normalize(); zAxis.crossVectors(xAxis, up).normalize();
    basis.makeBasis(xAxis, up, zAxis);
    card.quaternion.setFromRotationMatrix(basis).multiply(spin.setFromAxisAngle(Y_AXIS, yaw));
    card.position.copy(C);
    const face = Math.abs(Math.cos(yaw));
    front.material.color.setScalar(0.8 + 0.2 * face);
    back.material.color.setScalar(0.8 + 0.2 * face);

    // band: smooth curve through the rope, a flat ribbon facing the camera, ending at the clip ring
    card.updateMatrixWorld();
    ring.getWorldPosition(ringWorld);
    curve.points.forEach((p, i) => p.copy(i === N - 1 ? ringWorld : pts[i]));
    curve.updateArcLengths();
    const pos = bandGeo.attributes.position.array, uv = bandGeo.attributes.uv.array;
    const W = 0.19, length = curve.getLength();
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1);
      const p = curve.getPointAt(s), tan = curve.getTangentAt(s);
      const side = tmp.set(-tan.y, tan.x, 0).normalize().multiplyScalar(W);
      pos.set([p.x - side.x, p.y - side.y, p.z - 0.01, p.x + side.x, p.y + side.y, p.z - 0.01], i * 6);
      const u = (s * length) / 3.6;     // one print repeat per 3.6 units keeps the strap text at its true proportions
      uv.set([u, 0, u, 1], i * 4);
    }
    bandGeo.attributes.position.needsUpdate = true;
    bandGeo.attributes.uv.needsUpdate = true;
    renderer.render(scene, camera);
  }

  // ---------- loop, sizing, pausing ----------
  // ---------- placement: canvas spans the page width and the hero height ----------
  let W = 1, H = 1, ppu = 112;                 // ppu: pixels per world unit, keeps the card the same size
  const placeCanvas = () => {
    const hr = hero.getBoundingClientRect(), br = stage.getBoundingClientRect();
    W = document.documentElement.clientWidth;
    H = Math.max(hr.bottom, br.bottom) - br.top + 80;
    ppu = W >= 1000 ? 112 : 96;
    Object.assign(canvas.style, { left: `${-hr.left}px`, top: `${br.top - hr.top}px`, width: `${W}px`, height: `${H}px` });
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / ppu / 2 / camera.position.z));
    camera.updateProjectionMatrix();
    // the band hangs from the top centre of the card's column
    const ax = (br.left + br.width / 2 - W / 2) / ppu, ay = H / 2 / ppu;
    const dx = ax - anchor.x, dy = ay - anchor.y;
    if (dx || dy) {
      [...pts, ...prev, C, Cprev, target].forEach((v) => { v.x += dx; v.y += dy; });
      anchor.set(ax, ay, 0);
    }
    cacheWords();
  };
  const toPx = (v, out) => out.set(v.x * ppu + W / 2, H / 2 - v.y * ppu);

  // ---------- words the card can knock aside ----------
  // Every word of the intro becomes its own span; links stay whole so their underline survives.
  const words = [];
  if (!calm) {
    const wrap = (node) => {
      [...node.childNodes].forEach((ch) => {
        if (ch.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          ch.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const w = document.createElement('span'); w.className = 'kw'; w.textContent = part; frag.append(w);
          });
          ch.replaceWith(frag);
        } else if (ch.nodeType === Node.ELEMENT_NODE) {
          if (ch.tagName === 'A') ch.classList.add('kw');
          else if (!ch.classList.contains('w')) wrap(ch);
        }
      });
    };
    hero.querySelectorAll('.read > p').forEach(wrap);
    hero.querySelectorAll('.read .headline .w, .read .kw').forEach((el) => {
      el.classList.add('kw');
      words.push({ el, x: 0, y: 0, hw: 0, hh: 0, ox: 0, oy: 0, vx: 0, vy: 0, r: 0, vr: 0, live: false });
    });
  }
  function cacheWords() {
    const cr = canvas.getBoundingClientRect();
    words.forEach((w) => {
      w.el.style.transform = ''; w.ox = w.oy = w.vx = w.vy = w.r = w.vr = 0; w.live = false;
      const r = w.el.getBoundingClientRect();
      w.x = r.left + r.width / 2 - cr.left; w.y = r.top + r.height / 2 - cr.top; w.hw = r.width / 2; w.hh = r.height / 2;
    });
  }

  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const LOCAL = [[-CW / 2, CH / 2], [CW / 2, CH / 2], [CW / 2, -CH / 2], [-CW / 2, -CH / 2]];
  const quad = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];
  const cpx = new THREE.Vector2(), cpxPrev = new THREE.Vector2(), cvel = new THREE.Vector2();
  let haveCpx = false;
  const inside = (x, y, pad) => {
    // point inside the card's on-screen quad, grown by pad pixels
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      const ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey) || 1;
      const side = (ex * (y - a.y) - ey * (x - a.x)) / len;   // signed distance to the edge
      const s = Math.sign(side) || 1;
      if (sign === 0) sign = s;
      if (s !== sign && Math.abs(side) > pad) return false;
    }
    return true;
  };
  function knock(dt) {
    if (!words.length) return;
    card.updateMatrixWorld();
    LOCAL.forEach(([x, y], i) => toPx(corners[i].set(x, y, 0).applyMatrix4(card.matrixWorld), quad[i]));
    toPx(C, cpx);
    if (haveCpx) cvel.subVectors(cpx, cpxPrev).divideScalar(Math.max(dt, 1e-3)); else haveCpx = true;
    cpxPrev.copy(cpx);
    const speed = cvel.length();
    for (const w of words) {
      const px = w.x + w.ox, py = w.y + w.oy;
      if (inside(px, py, Math.min(w.hw, w.hh) + 6)) {
        // shove the word out from the card's centre, harder when the card moves fast, and spin it a little
        let nx = px - cpx.x, ny = py - cpx.y; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
        const push = 900 + speed * 0.9;
        w.vx += (nx * push + cvel.x * 0.35) * dt * 6;
        w.vy += (ny * push + cvel.y * 0.35) * dt * 6;
        w.vr += (nx >= 0 ? 1 : -1) * (40 + speed * 0.08) * dt * 6;
        w.live = true;
      }
      if (!w.live) continue;
      // spring back to its place (a little bounce, then still)
      w.vx += (-70 * w.ox - 9 * w.vx) * dt; w.vy += (-70 * w.oy - 9 * w.vy) * dt; w.vr += (-60 * w.r - 8 * w.vr) * dt;
      w.ox += w.vx * dt; w.oy += w.vy * dt; w.r += w.vr * dt;
      const m = Math.hypot(w.ox, w.oy); if (m > 220) { w.ox *= 220 / m; w.oy *= 220 / m; }
      w.r = Math.max(-35, Math.min(35, w.r));
      if (m < 0.3 && Math.abs(w.vx) + Math.abs(w.vy) < 2 && Math.abs(w.r) < 0.3) {
        w.ox = w.oy = w.vx = w.vy = w.r = w.vr = 0; w.live = false; w.el.style.transform = '';
      } else {
        w.el.style.transform = `translate(${w.ox.toFixed(1)}px, ${w.oy.toFixed(1)}px) rotate(${w.r.toFixed(1)}deg)`;
      }
    }
  }

  let resizeQueued = false;
  new ResizeObserver(() => { if (!resizeQueued) { resizeQueued = true; requestAnimationFrame(() => { resizeQueued = false; placeCanvas(); }); } }).observe(hero);
  placeCanvas();

  let running = false, last = 0, acc = 0, time = 0;
  const DT = 1 / 120;
  const loop = (now) => {
    if (!running) return;
    acc += Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const frame = acc;
    while (acc >= DT) { step(DT, time); time += DT; acc -= DT; }
    render();
    knock(Math.max(frame - acc, 1 / 240));
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    else if (!en.isIntersecting) running = false;
  }).observe(hero);

  // debug hook for testing (only with #badge-debug in the URL): run the physics ahead and draw a frame
  if (location.hash === '#badge-debug') {
    window.__badge = {
      run(sec) { for (let i = 0; i < sec / DT; i++) { step(DT, time); time += DT; if (i % 2) { render(); knock(DT * 2); } } render(); },
      moving: () => words.filter((w) => w.live).length,
      flip() { yaw = Math.PI; yawVel = 0; render(); },
      grab(x, y) { dragging = true; target.set(x, y, 0); },
      drop() { dragging = false; },
      state: () => ({ C: C.toArray().map((v) => +v.toFixed(2)), P: pts[N - 1].toArray().map((v) => +v.toFixed(2)), bandLength: +curve.getLength().toFixed(2), yaw: +yaw.toFixed(2) }),
    };
  }

  // a small swing on load so people notice it can move
  if (!calm) { C.x += 0.9; Cprev.x = C.x - 0.06; }
  canvas.classList.add('ready');
}

// ---------- textures ----------
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function cardMaterial(cnv) {
  const tex = new THREE.CanvasTexture(cnv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  // the printed face shows its exact colours (no light added on top, which washed it out);
  // the frame loop darkens it slightly as the card turns away, so it still reads as 3D
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, toneMapped: false });
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function blank() {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 2080;           // 2x the layout size below, for a crisp print on retina screens
  const g = c.getContext('2d');
  g.scale(2, 2);
  roundRect(g, 0, 0, 700, 1040, 46);
  g.clip();
  return [c, g];
}

// card palette from the reference: charcoal greys, white type
const CHAR = '#2E3033', CHAR2 = '#3A3C40', DEEP = '#0E1011', MID = '#626262', SOFT = '#959494', LIGHT = '#BDBEC0', PALE = '#DDDDDD', WHITE = '#FFFFFF', INK = '#0E1011';
const SANS = 'Inter, Arial, sans-serif';

function texture(g) {
  // charcoal with a fine speckle, like printed matte plastic
  g.fillStyle = CHAR; g.fillRect(0, 0, 700, 1040);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)';
    g.fillRect(Math.random() * 700, Math.random() * 1040, 2, 2);
  }
}

function slot(g) {
  // oval slot for the clasp
  g.globalCompositeOperation = 'destination-out';
  roundRect(g, 305, 46, 90, 34, 17); g.fill();
  g.globalCompositeOperation = 'source-over';
}

function mark(g, x, y, s, color = WHITE) {
  // "AP" monogram: two nested chevrons in a ring (our own mark)
  g.strokeStyle = color; g.lineWidth = s * 0.11; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x - s * 0.5, y + s * 0.42); g.lineTo(x - s * 0.08, y - s * 0.46); g.lineTo(x + s * 0.34, y + s * 0.42); g.stroke();
  g.beginPath(); g.moveTo(x - s * 0.22, y + s * 0.1); g.lineTo(x + s * 0.12, y + s * 0.1); g.stroke();
}

function icon(g, kind, x, y) {
  g.strokeStyle = PALE; g.fillStyle = PALE; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'web') { g.arc(x, y, 12, 0, Math.PI * 2); g.moveTo(x - 12, y); g.lineTo(x + 12, y); g.ellipse(x, y, 5.5, 12, 0, 0, Math.PI * 2); }
  if (kind === 'mail') { g.rect(x - 13, y - 9, 26, 18); g.moveTo(x - 13, y - 9); g.lineTo(x, y + 2); g.lineTo(x + 13, y - 9); }
  if (kind === 'code') { g.moveTo(x - 5, y - 9); g.lineTo(x - 13, y); g.lineTo(x - 5, y + 9); g.moveTo(x + 5, y - 9); g.lineTo(x + 13, y); g.lineTo(x + 5, y + 9); }
  if (kind === 'pin') { g.moveTo(x, y + 14); g.bezierCurveTo(x - 16, y - 2, x - 10, y - 15, x, y - 15); g.bezierCurveTo(x + 10, y - 15, x + 16, y - 2, x, y + 14); g.moveTo(x + 4, y - 3); g.arc(x, y - 3, 4, 0, Math.PI * 2); }
  if (kind === 'info') { g.arc(x, y, 13, 0, Math.PI * 2); g.moveTo(x, y - 1); g.lineTo(x, y + 6); }
  g.stroke();
  if (kind === 'info') { g.beginPath(); g.arc(x, y - 6, 1.8, 0, Math.PI * 2); g.fill(); }
}

function drawQR(g, x, y, size, text) {
  // real QR code on a white tile, so a phone camera can open the portfolio
  g.fillStyle = '#FFFFFF'; roundRect(g, x, y, size, size, 22); g.fill();
  if (!window.qrcode) return;
  const qr = window.qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), pad = 16, cell = (size - pad * 2) / n;
  g.fillStyle = INK;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) g.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
  }
}

function drawFront(photo) {
  const [c, g] = blank();
  g.textBaseline = 'middle';
  texture(g);
  // faint concentric arcs behind the photo
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 40;
  [260, 340, 420].forEach((r) => { g.beginPath(); g.arc(350, 420, r, Math.PI, 0); g.stroke(); });
  // photo, faded into the card at the bottom
  const top = 110, ph = 560;
  if (photo) {
    g.save(); roundRect(g, 0, top, 700, ph, 0); g.clip();
    const sc = Math.max(700 / photo.width, ph / photo.height) * 1.02;
    g.drawImage(photo, (700 - photo.width * sc) / 2, top + (ph - photo.height * sc) / 2 + 10, photo.width * sc, photo.height * sc);
    const f = g.createLinearGradient(0, top, 0, top + 90); f.addColorStop(0, CHAR); f.addColorStop(1, 'rgba(46,48,51,0)');
    g.fillStyle = f; g.fillRect(0, top, 700, 90);
    g.restore();
  }
  // lighter curve sweeping across the lower card
  g.fillStyle = CHAR2;
  g.beginPath(); g.moveTo(0, 600); g.bezierCurveTo(220, 560, 520, 560, 700, 660); g.lineTo(700, 1040); g.lineTo(0, 1040); g.closePath(); g.fill();
  g.fillStyle = 'rgba(14,16,17,.55)';
  g.beginPath(); g.moveTo(700, 720); g.bezierCurveTo(560, 760, 470, 900, 520, 1040); g.lineTo(700, 1040); g.closePath(); g.fill();
  // name in a light, elegant weight
  g.fillStyle = WHITE; g.font = `300 92px ${SANS}`;
  g.fillText('Anuj', 46, 690); g.fillText('Pal', 46, 786);
  // title pill
  g.font = `500 22px ${SANS}`; const t = 'Java Backend Developer'; const tw = g.measureText(t).width + 36;
  g.fillStyle = 'rgba(255,255,255,.16)'; roundRect(g, 48, 846, tw, 40, 20); g.fill();
  g.fillStyle = PALE; g.fillText(t, 66, 867);
  // bottom: two-line wordmark left, monogram right
  g.fillStyle = WHITE; g.font = `500 30px ${SANS}`;
  g.fillText('anujpal', 48, 946); g.fillText('.vercel.app', 48, 984);
  mark(g, 610, 962, 34);
  slot(g);
  return c;
}

function drawBack() {
  const [c, g] = blank();
  g.textBaseline = 'middle';
  texture(g);
  g.fillStyle = WHITE; g.font = `500 40px ${SANS}`;
  g.fillText('Anuj Pal', 48, 150);
  g.font = `400 30px ${SANS}`; g.fillStyle = PALE; g.fillText('Java Backend Developer', 48, 196);
  // contact rows with icons
  [['web', 'anujpal.vercel.app'], ['mail', 'sout.anujpal@gmail.com'], ['code', 'github.com/Anujpal-15th']].forEach(([k, v], i) => {
    const y = 262 + i * 50; icon(g, k, 66, y);
    g.fillStyle = PALE; g.font = `400 25px ${SANS}`; g.fillText(v, 100, y);
  });
  const rule = (y) => { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; g.beginPath(); g.moveTo(330, y); g.lineTo(640, y); g.stroke(); };
  rule(420);
  // based in
  icon(g, 'pin', 66, 470); g.fillStyle = WHITE; g.font = `500 32px ${SANS}`; g.fillText('Based In', 100, 470);
  g.fillStyle = PALE; g.font = `400 23px ${SANS}`; g.fillText('Meerut, Uttar Pradesh', 100, 512); g.fillText('India', 100, 544);
  rule(590);
  // card information
  icon(g, 'info', 66, 640); g.fillStyle = WHITE; g.font = `500 32px ${SANS}`; g.fillText('Card Information', 100, 640);
  g.fillStyle = PALE; g.font = `400 23px ${SANS}`;
  ['Developer ID: AP-2027-JAVA', 'Stack: Spring Boot · PostgreSQL', 'Issued: Dec 2026'].forEach((l, i) => g.fillText(l, 100, 684 + i * 34));
  // QR bottom-left, lighter wave bottom-right with the mark
  drawQR(g, 48, 806, 196, 'https://anujpal.vercel.app');
  g.fillStyle = LIGHT;
  g.beginPath(); g.moveTo(330, 1040); g.bezierCurveTo(380, 930, 470, 880, 700, 870); g.lineTo(700, 1040); g.closePath(); g.fill();
  mark(g, 600, 966, 32, DEEP);
  slot(g);
  return c;
}

function drawBand() {
  // white woven strap with a soft grey print
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#EDEDED'; g.fillRect(0, 0, 1024, 112);
  g.fillStyle = 'rgba(0,0,0,.035)';
  for (let x = 0; x < 1024; x += 6) g.fillRect(x, 0, 2, 112);
  g.fillStyle = 'rgba(0,0,0,.18)';
  for (let x = 4; x < 1024; x += 16) { g.fillRect(x, 10, 9, 2); g.fillRect(x, 100, 9, 2); }
  g.textBaseline = 'middle'; g.fillStyle = '#4A4C50'; g.font = `500 36px ${SANS}`;
  g.fillText('ANUJ PAL', 60, 57); g.fillText('·', 290, 57); g.fillText('JAVA BACKEND', 340, 57); g.fillText('·', 660, 57); g.fillText('ANUJPAL.VERCEL.APP', 700, 57);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function roundedSlab(w, h, r, depth) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}
