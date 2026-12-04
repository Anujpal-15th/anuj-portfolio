// Lanyard ID card: a card hanging from a neck band. Drag it and the band stretches,
// let go and it springs back, swings and spins. Verlet rope physics, rendered with Three.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

const stage = document.getElementById('badge');
if (stage) init().catch(() => stage.remove());

async function init() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  camera.position.set(0, 0, 16);
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 5, 6);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.35));

  await document.fonts.ready;
  await Promise.allSettled([document.fonts.load('800 80px Archivo'), document.fonts.load('600 40px Inter'), document.fonts.load('500 30px Inter')]);
  const photo = await loadImage('assets/photo.jpg');

  // ---------- card ----------
  const CW = 1.75, CH = 2.6;               // card size in world units
  const card = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawFront(photo)));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cardMaterial(drawBack()));
  front.position.z = 0.012;
  back.position.z = -0.012;
  back.rotation.y = Math.PI;
  // thin edge so the card reads as a solid object when it turns
  const edge = new THREE.Mesh(roundedSlab(CW - 0.02, CH - 0.02, 0.11, 0.022), new THREE.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.6 }));
  // metal clip at the top of the card
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: 1, roughness: 0.28 });
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.07), metal);
  clip.position.set(0, CH / 2 + 0.02, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 28), metal);
  ring.position.set(0, CH / 2 + 0.2, 0);
  card.add(edge, front, back, clip, ring);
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
  const HANG = CH / 2 + 0.32;      // clip ring to card centre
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

  const toNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  canvas.addEventListener('pointerdown', (e) => {
    toNdc(e);
    if (!ray.intersectObjects(pickables, false).length) return;
    dragging = true; lastX = e.clientX;
    ray.ray.intersectPlane(plane, hit);
    grabOffset.copy(C).sub(hit);
    target.copy(C);
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    toNdc(e);
    if (dragging) {
      if (ray.ray.intersectPlane(plane, hit)) target.copy(hit).add(grabOffset);
      yawVel += (e.clientX - lastX) * 0.0016; lastX = e.clientX;
    } else {
      canvas.style.cursor = ray.intersectObjects(pickables, false).length ? 'grab' : '';
    }
  });
  const release = () => { dragging = false; canvas.style.cursor = ''; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  // on touch screens, stop the page from scrolling only while the card is held
  canvas.addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });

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

    // band: smooth curve through the rope, a flat ribbon facing the camera, ending at the clip ring
    card.updateMatrixWorld();
    ring.getWorldPosition(ringWorld);
    curve.points.forEach((p, i) => p.copy(i === N - 1 ? ringWorld : pts[i]));
    curve.updateArcLengths();
    const pos = bandGeo.attributes.position.array, uv = bandGeo.attributes.uv.array;
    const W = 0.17, length = curve.getLength();
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1);
      const p = curve.getPointAt(s), tan = curve.getTangentAt(s);
      const side = tmp.set(-tan.y, tan.x, 0).normalize().multiplyScalar(W);
      pos.set([p.x - side.x, p.y - side.y, p.z - 0.01, p.x + side.x, p.y + side.y, p.z - 0.01], i * 6);
      const u = (s * length) / 2.2;
      uv.set([u, 0, u, 1], i * 4);
    }
    bandGeo.attributes.position.needsUpdate = true;
    bandGeo.attributes.uv.needsUpdate = true;
    renderer.render(scene, camera);
  }

  // ---------- loop, sizing, pausing ----------
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // frame the band's top at the top edge of the stage
    camera.position.y = anchor.y - Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  let running = false, last = 0, acc = 0, time = 0;
  const DT = 1 / 120;
  const loop = (now) => {
    if (!running) return;
    acc += Math.min(0.05, (now - last) / 1000 || 0); last = now;
    while (acc >= DT) { step(DT, time); time += DT; acc -= DT; }
    render();
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    else if (!en.isIntersecting) running = false;
  }).observe(stage);

  // debug hook for testing (only with #badge-debug in the URL): run the physics ahead and draw a frame
  if (location.hash === '#badge-debug') {
    window.__badge = {
      run(sec) { for (let i = 0; i < sec / DT; i++) { step(DT, time); time += DT; } render(); },
      grab(x, y) { dragging = true; target.set(x, y, 0); },
      drop() { dragging = false; },
      state: () => ({ C: C.toArray().map((v) => +v.toFixed(2)), P: pts[N - 1].toArray().map((v) => +v.toFixed(2)), bandLength: +curve.getLength().toFixed(2), yaw: +yaw.toFixed(2) }),
    };
  }

  // a small swing on load so people notice it can move
  if (!calm) { C.x += 0.9; Cprev.x = C.x - 0.06; }
  stage.classList.add('ready');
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
  tex.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function blank() {
  const c = document.createElement('canvas');
  c.width = 700; c.height = 1040;
  const g = c.getContext('2d');
  roundRect(g, 0, 0, 700, 1040, 46);
  g.clip();
  return [c, g];
}

const INK = '#22252B', COBALT = '#2D4FA8', AMBER = '#E8A33D', NAVY = '#1C2133', PAPER = '#FBFAF7';

function drawFront(photo) {
  const [c, g] = blank();
  g.fillStyle = PAPER; g.fillRect(0, 0, 700, 1040);
  // header band
  g.fillStyle = NAVY; g.fillRect(0, 0, 700, 190);
  g.fillStyle = '#FFFFFF'; g.font = '800 54px Archivo, Arial, sans-serif'; g.textBaseline = 'middle';
  g.fillText('anuj', 56, 118);
  g.fillStyle = AMBER; g.beginPath(); g.arc(56 + g.measureText('anuj').width + 16, 132, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#AEB4C4'; g.font = '500 24px Inter, Arial, sans-serif'; g.textAlign = 'right';
  g.fillText('ENGINEER ID · 2026', 644, 118); g.textAlign = 'left';
  // slot for the clip
  g.globalCompositeOperation = 'destination-out';
  roundRect(g, 290, 34, 120, 26, 13); g.fill();
  g.globalCompositeOperation = 'source-over';
  // photo
  const px = 150, py = 240, pw = 400, ph = 420;
  g.save(); roundRect(g, px, py, pw, ph, 28); g.clip();
  if (photo) {
    const s = Math.max(pw / photo.width, ph / photo.height);
    g.drawImage(photo, px + (pw - photo.width * s) / 2, py + (ph - photo.height * s) / 2, photo.width * s, photo.height * s);
  } else {
    const grad = g.createLinearGradient(px, py, px + pw, py + ph);
    grad.addColorStop(0, COBALT); grad.addColorStop(1, '#16255A');
    g.fillStyle = grad; g.fillRect(px, py, pw, ph);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.font = '800 150px Archivo, Arial, sans-serif'; g.textAlign = 'center';
    g.fillText('AP', px + pw / 2, py + ph / 2 + 6); g.textAlign = 'left';
  }
  g.restore();
  // name and role
  g.textAlign = 'center'; g.fillStyle = INK; g.font = '800 64px Archivo, Arial, sans-serif';
  g.fillText('ANUJ PAL', 350, 730);
  g.fillStyle = COBALT; g.font = '600 32px Inter, Arial, sans-serif';
  g.fillText('Java Backend Developer', 350, 788);
  g.fillStyle = '#5A5F6A'; g.font = '500 24px Inter, Arial, sans-serif';
  g.fillText('B.Tech CSE (AI & ML) · AKTU · 2027', 350, 834);
  // stack line
  g.fillStyle = INK; g.font = '600 22px Inter, Arial, sans-serif';
  g.fillText('JAVA  ·  SPRING BOOT  ·  POSTGRESQL  ·  DOCKER', 350, 892);
  // barcode-like strip and address
  g.fillStyle = INK;
  let x = 120; const seed = 'anujpal.vercel.app';
  for (let i = 0; x < 580; i++) { const w = 2 + (seed.charCodeAt(i % seed.length) % 4) * 2; if (i % 2 === 0) g.fillRect(x, 936, w, 46); x += w + 3; }
  g.fillStyle = '#5A5F6A'; g.font = '500 20px Inter, Arial, sans-serif';
  g.fillText('anujpal.vercel.app', 350, 1010);
  g.textAlign = 'left';
  return c;
}

function drawBack() {
  const [c, g] = blank();
  g.fillStyle = NAVY; g.fillRect(0, 0, 700, 1040);
  g.globalCompositeOperation = 'destination-out';
  roundRect(g, 290, 34, 120, 26, 13); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#E9E6F2'; g.font = '800 78px Archivo, Arial, sans-serif';
  ['If found,', 'please', 'hire.'].forEach((l, i) => g.fillText(l, 60, 250 + i * 88));
  g.fillStyle = AMBER; g.fillRect(60, 520, 70, 6);
  g.fillStyle = '#AEB4C4'; g.font = '500 28px Inter, Arial, sans-serif';
  ['sout.anujpal@gmail.com', 'github.com/Anujpal-15th', 'linkedin.com/in/anuj-pal-15th', 'leetcode.com/Anuj_15th'].forEach((l, i) => g.fillText(l, 60, 600 + i * 56));
  g.fillStyle = AMBER; g.font = '700 26px Inter, Arial, sans-serif';
  g.fillText('anujpal.vercel.app', 60, 960);
  return c;
}

function drawBand() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = NAVY; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = AMBER; g.fillRect(0, 6, 1024, 4); g.fillRect(0, 86, 1024, 4);
  g.fillStyle = '#E9E6F2'; g.font = '800 40px Archivo, Arial, sans-serif'; g.textBaseline = 'middle';
  g.fillText('ANUJ PAL  •  JAVA BACKEND  •', 24, 50);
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
