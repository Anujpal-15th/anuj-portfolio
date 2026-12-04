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
  await Promise.allSettled([document.fonts.load('800 80px Archivo'), document.fonts.load('600 40px Inter'), document.fonts.load('500 30px Inter'), document.fonts.load('700 22px "JetBrains Mono"'), document.fonts.load('500 22px "JetBrains Mono"')]);
  const photo = await loadImage('assets/photo.jpg');

  // ---------- card ----------
  const CW = 2.0, CH = 2.97;               // card size in world units (about 225 x 330 px on desktop)
  const card = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawFront(photo)));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawBack()));
  front.position.z = 0.013;
  back.position.z = -0.013;
  back.rotation.y = Math.PI;
  // holographic foil: a soft rainbow sheen that slides across the card as it tilts and turns
  const foil = drawFoil();
  const sheenMat = new THREE.MeshBasicMaterial({ map: foil.sheen, alphaMap: foil.mask, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), sheenMat);
  sheen.position.z = 0.016;
  const sheenBack = sheen.clone(); sheenBack.position.z = -0.016; sheenBack.rotation.y = Math.PI;
  // card body: dark acrylic edge
  const edge = new THREE.Mesh(roundedSlab(CW - 0.02, CH - 0.02, 0.13, 0.024), new THREE.MeshStandardMaterial({ color: 0x1a2138, roughness: 0.35, metalness: 0.2 }));
  // clip: brushed metal capsule, swivel pin and ring
  const metal = new THREE.MeshStandardMaterial({ color: 0xd6d9e0, metalness: 1, roughness: 0.22 });
  const clip = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 16), metal);
  clip.rotation.z = Math.PI / 2;
  clip.position.set(0, CH / 2 + 0.04, 0);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 12), metal);
  pin.position.set(0, CH / 2 + 0.14, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 12, 32), metal);
  ring.position.set(0, CH / 2 + 0.26, 0);
  card.add(edge, front, back, sheen, sheenBack, clip, pin, ring);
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
  const HANG = CH / 2 + 0.38;      // clip ring to card centre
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
    foil.sheen.offset.set(yaw * 0.35 + (C.x - pts[N - 1].x) * 0.6, (C.x - anchor.x) * 0.04);
    back.material.color.setScalar(0.8 + 0.2 * face);

    // band: smooth curve through the rope, a flat ribbon facing the camera, ending at the clip ring
    card.updateMatrixWorld();
    ring.getWorldPosition(ringWorld);
    curve.points.forEach((p, i) => p.copy(i === N - 1 ? ringWorld : pts[i]));
    curve.updateArcLengths();
    const pos = bandGeo.attributes.position.array, uv = bandGeo.attributes.uv.array;
    const W = 0.2, length = curve.getLength();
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

// card palette: deep ink card, amber and cobalt accents, a mint "available" signal
const INK = '#0D1220', INK2 = '#151C30', WHITE = '#F4F6FB', MUTED = '#8F99B3', AMBER = '#F2B24D', COBALT_L = '#8FA7FF', MINT = '#4ADE9B';
const SANS = 'Inter, Arial, sans-serif', WIDE = 'Archivo, Arial, sans-serif', MONO = '"JetBrains Mono", Consolas, monospace';

function cardBase(g) {
  // ink background with a soft cobalt glow and a faint dot grid
  g.fillStyle = INK; g.fillRect(0, 0, 700, 1040);
  const glow = g.createRadialGradient(620, 60, 20, 620, 60, 620);
  glow.addColorStop(0, 'rgba(70,104,230,.45)'); glow.addColorStop(1, 'rgba(70,104,230,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 700, 1040);
  g.fillStyle = 'rgba(255,255,255,.05)';
  for (let y = 24; y < 1040; y += 28) for (let x = 24; x < 700; x += 28) g.fillRect(x, y, 2, 2);
  // foil hairline round the edge
  const foil = g.createConicGradient(0, 350, 520);
  ['#F2B24D', '#F07AA8', '#8FA7FF', '#4ADE9B', '#F2B24D'].forEach((c, i) => foil.addColorStop(i / 4, c));
  g.strokeStyle = foil; g.lineWidth = 4; roundRect(g, 10, 10, 680, 1020, 38); g.stroke();
  // slot for the clip
  g.globalCompositeOperation = 'destination-out';
  roundRect(g, 295, 30, 110, 24, 12); g.fill();
  g.globalCompositeOperation = 'source-over';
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
  // layout after common e-ID cards: photo beside a QR code, a label/value grid, a validity badge
  const [c, g] = blank();
  cardBase(g);
  g.textBaseline = 'middle';
  // header
  g.fillStyle = WHITE; g.font = `800 44px ${WIDE}`; g.fillText('anuj', 40, 100);
  g.fillStyle = AMBER; g.beginPath(); g.arc(40 + g.measureText('anuj').width + 13, 112, 8, 0, Math.PI * 2); g.fill();
  g.font = `700 19px ${MONO}`; const tag = 'DEVELOPER ID'; const tw = g.measureText(tag).width;
  g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 2; roundRect(g, 660 - tw - 32, 80, tw + 32, 40, 20); g.stroke();
  g.fillStyle = WHITE; g.textAlign = 'right'; g.fillText(tag, 644, 101); g.textAlign = 'left';

  // photo (left)
  const px = 40, py = 150, pw = 340, ph = 410;
  g.save(); roundRect(g, px, py, pw, ph, 28); g.clip();
  if (photo) {
    const sc = Math.max(pw / photo.width, ph / photo.height);
    g.drawImage(photo, px + (pw - photo.width * sc) / 2, py + (ph - photo.height * sc) / 2, photo.width * sc, photo.height * sc);
  } else {
    const gr = g.createLinearGradient(px, py, px + pw, py + ph); gr.addColorStop(0, '#2D4FA8'); gr.addColorStop(1, '#16255A');
    g.fillStyle = gr; g.fillRect(px, py, pw, ph);
    g.fillStyle = WHITE; g.font = `800 140px ${WIDE}`; g.textAlign = 'center'; g.fillText('AP', px + pw / 2, py + ph / 2); g.textAlign = 'left';
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; roundRect(g, px, py, pw, ph, 28); g.stroke();

  // QR + validity (right)
  const qx = 404, qs = 256;
  drawQR(g, qx, 150, qs, 'https://anujpal.vercel.app');
  g.fillStyle = 'rgba(74,222,155,.14)'; roundRect(g, qx, 424, qs, 50, 25); g.fill();
  g.fillStyle = MINT; g.beginPath(); g.arc(qx + 30, 449, 8, 0, Math.PI * 2); g.fill();
  g.font = `700 21px ${MONO}`; g.fillText('OPEN TO WORK', qx + 50, 450);
  g.fillStyle = MUTED; g.font = `700 17px ${MONO}`; g.textAlign = 'center';
  g.fillText('SCAN FOR PORTFOLIO', qx + qs / 2, 508);
  g.fillText('ID  AP-2027-JAVA', qx + qs / 2, 544); g.textAlign = 'left';

  // name and role
  g.fillStyle = WHITE; g.font = `900 92px ${WIDE}`;
  if ('fontStretch' in g) g.fontStretch = 'expanded';
  g.fillText('ANUJ PAL', 38, 640);
  if ('fontStretch' in g) g.fontStretch = 'normal';
  g.fillStyle = AMBER; g.font = `700 34px ${SANS}`; g.fillText('Java Backend Developer', 40, 704);

  // label / value grid
  const cells = [['STACK', 'Spring Boot'], ['DATABASE', 'PostgreSQL'], ['EDUCATION', 'B.Tech CSE (AI&ML)'], ['GRADUATES', 'Aug 2027']];
  cells.forEach(([k, v], i) => {
    const x = 40 + (i % 2) * 320, y = 772 + Math.floor(i / 2) * 92;
    g.fillStyle = MUTED; g.font = `700 18px ${MONO}`; g.fillText(k, x, y);
    g.fillStyle = WHITE; g.font = `600 30px ${SANS}`; g.fillText(v, x, y + 38);
  });

  // footer
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 952); g.lineTo(660, 952); g.stroke();
  g.fillStyle = COBALT_L; g.font = `700 24px ${MONO}`; g.fillText('$ open anujpal.vercel.app', 40, 994);
  g.fillStyle = MUTED; g.font = `700 18px ${MONO}`; g.textAlign = 'right'; g.fillText('MEERUT · IN', 660, 994); g.textAlign = 'left';
  return c;
}

function drawBack() {
  const [c, g] = blank();
  cardBase(g);
  g.textBaseline = 'middle';
  g.fillStyle = WHITE; g.font = `900 84px ${WIDE}`;
  ['If found,', 'please hire.'].forEach((l, i) => g.fillText(l, 44, 160 + i * 92));
  g.fillStyle = AMBER; g.fillRect(46, 318, 80, 6);
  // a small code block, because he's a backend developer
  g.fillStyle = INK2; roundRect(g, 36, 370, 628, 380, 24); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; roundRect(g, 36, 370, 628, 380, 24); g.stroke();
  ['#F07A7A', '#F2B24D', '#4ADE9B'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(70 + i * 26, 404, 7, 0, Math.PI * 2); g.fill(); });
  const K = COBALT_L, S = '#A5E8C4', P = WHITE, D = MUTED;
  const lines = [
    [[D, '// anuj.java']],
    [[K, 'record '], [P, 'Anuj'], [D, '('], [P, 'String role,']],
    [[P, '  List<String> stack, '], [K, 'boolean '], [P, 'open'], [D, ') {}']],
    [],
    [[K, 'var '], [P, 'me = '], [K, 'new '], [P, 'Anuj'], [D, '(']],
    [[S, '  "Java Backend"'], [D, ',']],
    [[P, '  List.of('], [S, '"Spring"'], [D, ', '], [S, '"Postgres"'], [P, ')'], [D, ',']],
    [[K, '  true'], [D, ');']],
  ];
  g.font = `500 23px ${MONO}`;
  lines.forEach((ln, i) => {
    let x = 64; const y = 456 + i * 36;
    ln.forEach(([col, t]) => { g.fillStyle = col; g.fillText(t, x, y); x += g.measureText(t).width; });
  });
  // contacts
  const contacts = [['MAIL', 'sout.anujpal@gmail.com'], ['GH', 'github.com/Anujpal-15th'], ['IN', 'linkedin.com/in/anuj-pal-15th'], ['LC', 'leetcode.com/Anuj_15th']];
  contacts.forEach(([k, v], i) => {
    const y = 806 + i * 44;
    g.fillStyle = MUTED; g.font = `700 19px ${MONO}`; g.fillText(k, 46, y);
    g.fillStyle = WHITE; g.font = `600 24px ${SANS}`; g.fillText(v, 130, y);
  });
  g.fillStyle = AMBER; g.font = `700 24px ${MONO}`; g.fillText('anujpal.vercel.app', 44, 996);
  return c;
}

function drawFoil() {
  // sheen: soft diagonal rainbow bands with lots of clear space, repeated, slid by offset
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 512);
  [[0, 'rgba(0,0,0,0)'], [0.36, 'rgba(0,0,0,0)'], [0.42, 'rgba(242,178,77,.9)'], [0.48, 'rgba(240,122,168,.9)'], [0.54, 'rgba(143,167,255,.9)'], [0.6, 'rgba(74,222,155,.8)'], [0.66, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']]
    .forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const sheen = new THREE.CanvasTexture(c);
  sheen.colorSpace = THREE.SRGBColorSpace; sheen.wrapS = sheen.wrapT = THREE.RepeatWrapping;
  // mask: the card's rounded shape, so the sheen never spills past the corners
  const m = document.createElement('canvas'); m.width = 350; m.height = 520;
  const mg = m.getContext('2d'); mg.fillStyle = '#fff'; roundRect(mg, 0, 0, 350, 520, 23); mg.fill();
  const mask = new THREE.CanvasTexture(m);
  return { sheen, mask };
}

function drawBand() {
  // woven strap: cobalt gradient, stitched edges, repeating mono print
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 112;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 112);
  gr.addColorStop(0, '#2A47A0'); gr.addColorStop(0.5, '#3557C2'); gr.addColorStop(1, '#2A47A0');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 112);
  // woven texture
  g.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 0; x < 1024; x += 6) g.fillRect(x, 0, 2, 112);
  // stitches
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let x = 4; x < 1024; x += 16) { g.fillRect(x, 10, 9, 3); g.fillRect(x, 99, 9, 3); }
  g.fillStyle = WHITE; g.font = `700 38px ${MONO}`; g.textBaseline = 'middle';
  g.fillText('ANUJPAL.VERCEL.APP', 30, 57);
  g.fillStyle = AMBER; g.fillText('✦', 470, 57);
  g.fillStyle = WHITE; g.fillText('OPEN TO WORK', 540, 57);
  g.fillStyle = AMBER; g.fillText('✦', 860, 57);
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
