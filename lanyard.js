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
  // black hard-plastic holder: a frame round the card with a tab and two strap slots on top
  const holder = new THREE.Mesh(holderGeometry(CW, CH), new THREE.MeshStandardMaterial({ color: 0x0f0f10, roughness: 0.42, metalness: 0.05 }));
  // the strap threads through the left slot; this marker is where the band ends
  const ring = new THREE.Object3D();
  ring.position.set(0, CH / 2 + 0.31, 0);
  const clip = holder;
  card.add(holder, front, back, ring);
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
  const HANG = CH / 2 + 0.36;      // strap slot to card centre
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
  const pickables = [front, back, holder];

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

// card palette from the reference: black, greys, one orange
const BLACK = '#0C0C0C', GREY = '#CDCDCD', GREY2 = '#7D7F85', WHITE = '#FFFFFF', ORANGE = '#EB3E08', INK = '#0C0C0C';
const WIDE = 'Archivo, Arial, sans-serif', SANS = 'Inter, Arial, sans-serif', MONO = '"JetBrains Mono", Consolas, monospace';

function curves(g) {
  // big black organic curves on grey, our own shapes in the spirit of the reference
  g.fillStyle = GREY; g.fillRect(0, 0, 700, 470);
  g.fillStyle = BLACK;
  g.beginPath(); g.moveTo(330, 0); g.bezierCurveTo(380, 140, 560, 170, 700, 120); g.lineTo(700, 0); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(700, 250); g.bezierCurveTo(560, 250, 470, 330, 450, 470); g.lineTo(700, 470); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(0, 120); g.bezierCurveTo(110, 140, 170, 230, 160, 330); g.bezierCurveTo(90, 300, 30, 300, 0, 320); g.closePath(); g.fill();
}

function check(g, x, y, r) {
  // orange "verified" badge
  g.fillStyle = ORANGE; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = WHITE; g.lineWidth = r * 0.28; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x - r * 0.45, y + r * 0.02); g.lineTo(x - r * 0.1, y + r * 0.36); g.lineTo(x + r * 0.48, y - r * 0.34); g.stroke();
}

function wordmark(g, y) {
  // black band with a huge orange "anuj." that runs off the edges
  g.fillStyle = BLACK; g.fillRect(0, y, 700, 1040 - y);
  g.fillStyle = ORANGE; g.font = `900 250px ${WIDE}`; g.textBaseline = 'alphabetic';
  g.fillText('anuj.', 28, 1040 + 40);
  g.textBaseline = 'middle';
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
  g.fillStyle = WHITE; g.fillRect(0, 0, 700, 1040);
  curves(g);
  // photo in a black circle with a white ring, overlapping the grey and white areas
  const cx = 230, cy = 420, r = 170;
  g.fillStyle = WHITE; g.beginPath(); g.arc(cx, cy, r + 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = BLACK; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, r - 8, 0, Math.PI * 2); g.clip();
  if (photo) {
    const d = (r - 8) * 2, sc = Math.max(d / photo.width, d / photo.height) * 1.12;
    g.drawImage(photo, cx - (photo.width * sc) / 2, cy - (photo.height * sc) / 2 + 18, photo.width * sc, photo.height * sc);
  } else {
    g.fillStyle = ORANGE; g.font = `900 120px ${WIDE}`; g.textAlign = 'center'; g.fillText('AP', cx, cy); g.textAlign = 'left';
  }
  g.restore();
  // name with an orange check, tagline, contact lines
  g.fillStyle = BLACK; g.font = `800 66px ${SANS}`; g.fillText('Anuj Pal', 48, 650);
  check(g, 48 + g.measureText('Anuj Pal').width + 32, 652, 19);
  g.fillStyle = GREY2; g.font = `600 22px ${MONO}`; g.fillText('JAVA BACKEND DEVELOPER', 50, 702);
  g.fillStyle = BLACK; g.font = `500 32px ${SANS}`;
  g.fillText('Building services that stay', 48, 756);
  g.fillText('correct under load.', 48, 798);
  g.fillStyle = GREY2; g.font = `500 22px ${MONO}`;
  g.fillText('anujpal.vercel.app', 50, 850);
  g.textAlign = 'right'; g.fillText('/Anujpal-15th', 652, 850); g.textAlign = 'left';
  wordmark(g, 885);
  return c;
}

function drawBack() {
  const [c, g] = blank();
  g.textBaseline = 'middle';
  g.fillStyle = WHITE; g.fillRect(0, 0, 700, 1040);
  curves(g);
  // QR in the black circle area
  drawQR(g, 60, 250, 250, 'https://anujpal.vercel.app');
  g.fillStyle = BLACK; g.font = `800 58px ${SANS}`;
  g.fillText('If found,', 48, 580); g.fillText('please hire.', 48, 646);
  check(g, 48 + g.measureText('please hire.').width + 30, 648, 17);
  const rows = [['ROLE', 'Java Backend Developer'], ['STACK', 'Spring Boot · PostgreSQL'], ['EDU', 'B.Tech CSE (AI&ML) · 2027'], ['MAIL', 'sout.anujpal@gmail.com']];
  rows.forEach(([k, v], i) => {
    const y = 716 + i * 42;
    g.fillStyle = GREY2; g.font = `700 19px ${MONO}`; g.fillText(k, 50, y);
    g.fillStyle = BLACK; g.font = `600 24px ${SANS}`; g.fillText(v, 140, y);
  });
  wordmark(g, 885);
  return c;
}

function drawBand() {
  // black woven strap with a white "anuj." print
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#0E0E0F'; g.fillRect(0, 0, 1024, 112);
  g.fillStyle = 'rgba(255,255,255,.035)';
  for (let x = 0; x < 1024; x += 6) g.fillRect(x, 0, 2, 112);
  g.textBaseline = 'middle';
  g.fillStyle = WHITE; g.font = `800 52px ${WIDE}`;
  g.fillText('anuj', 70, 58); g.fillStyle = ORANGE; g.fillText('.', 70 + g.measureText('anuj').width, 58);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 30px ${MONO}`; g.fillText('JAVA BACKEND', 330, 58);
  g.fillStyle = WHITE; g.font = `800 52px ${WIDE}`;
  g.fillText('anuj', 640, 58); g.fillStyle = ORANGE; g.fillText('.', 640 + g.measureText('anuj').width, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function holderGeometry(cw, ch) {
  // frame outline with a tab on top, a window for the card, and two strap slots in the tab
  const m = 0.07, r = 0.16, W = cw / 2 + m, H = ch / 2 + m, tabW = 0.62, tabH = 0.42;
  const s = new THREE.Shape();
  s.moveTo(-W + r, -H);
  s.lineTo(W - r, -H); s.quadraticCurveTo(W, -H, W, -H + r);
  s.lineTo(W, H - r); s.quadraticCurveTo(W, H, W - r, H);
  s.lineTo(tabW + 0.08, H); s.quadraticCurveTo(tabW, H, tabW, H + 0.08);
  s.lineTo(tabW, H + tabH - 0.1); s.quadraticCurveTo(tabW, H + tabH, tabW - 0.1, H + tabH);
  s.lineTo(-tabW + 0.1, H + tabH); s.quadraticCurveTo(-tabW, H + tabH, -tabW, H + tabH - 0.1);
  s.lineTo(-tabW, H + 0.08); s.quadraticCurveTo(-tabW, H, -tabW - 0.08, H);
  s.lineTo(-W + r, H); s.quadraticCurveTo(-W, H, -W, H - r);
  s.lineTo(-W, -H + r); s.quadraticCurveTo(-W, -H, -W + r, -H);
  const rr = (x, y, w, h, rad) => {
    const p = new THREE.Path();
    p.moveTo(x + rad, y); p.lineTo(x + w - rad, y); p.quadraticCurveTo(x + w, y, x + w, y + rad);
    p.lineTo(x + w, y + h - rad); p.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    p.lineTo(x + rad, y + h); p.quadraticCurveTo(x, y + h, x, y + h - rad);
    p.lineTo(x, y + rad); p.quadraticCurveTo(x, y, x + rad, y);
    return p;
  };
  s.holes.push(rr(-cw / 2 + 0.05, -ch / 2 + 0.05, cw - 0.1, ch - 0.1, 0.1));           // card window
  s.holes.push(rr(-0.42, H + 0.14, 0.34, 0.12, 0.06));                                  // strap slots
  s.holes.push(rr(0.08, H + 0.14, 0.34, 0.12, 0.06));
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 10 });
  geo.translate(0, 0, -0.035);
  return geo;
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
