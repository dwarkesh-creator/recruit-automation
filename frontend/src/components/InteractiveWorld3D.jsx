import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const POSTER_PALETTES = [
  { c1: '#1E40AF', c2: '#0B1120', ink: '#FFFFFF', accent: '#93C5FD', light: false },
  { c1: '#FFFBF2', c2: '#EDE3D0', ink: '#16110E', accent: '#C2410C', light: true },
  { c1: '#18181B', c2: '#09090B', ink: '#FFFFFF', accent: '#FB923C', light: false },
  { c1: '#047857', c2: '#022C22', ink: '#FFFFFF', accent: '#A7F3D0', light: false },
  { c1: '#6D28D9', c2: '#1E1B4B', ink: '#FFFFFF', accent: '#DDD6FE', light: false },
  { c1: '#BE123C', c2: '#2D0611', ink: '#FFFFFF', accent: '#FECDD3', light: false },
  { c1: '#0369A1', c2: '#082F49', ink: '#FFFFFF', accent: '#BAE6FD', light: false },
  { c1: '#F4EFE6', c2: '#DFD6C7', ink: '#1C1917', accent: '#047857', light: true },
];

// Layout preserved unchanged: 10×3 curved wall
const CYLINDER_COLS = 10;
const CYLINDER_ROWS = 3;
const TOTAL_SLOTS = CYLINDER_COLS * CYLINDER_ROWS;
const CYLINDER_RADIUS = 3.92;
const CYLINDER_CENTER_Z = 1.48;
const ROW_HEIGHTS = [0.74, 1.72, 2.7];
const CARD_W = 1.56;
const CARD_H = 0.95;

// Deterministic PRNG for rock placement
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function terrainHeight(x, z) {
  const mask = THREE.MathUtils.smoothstep(Math.hypot(x, z - 0.35), 1.4, 5.2);
  const dunes =
    Math.sin(x * 0.38 + 0.8) * Math.cos(z * 0.34) * 0.36 +
    Math.sin(x * 0.85 - z * 0.62) * 0.1;
  return dunes * mask - 0.005;
}

// Smooth organic rock geometry (shared across all instanced rocks)
function createSmoothRockGeo(seed = 404) {
  const rand = mulberry32(seed);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const dirs = Array.from({ length: 6 }, () => ({
    d: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
    amp: 0.12 + rand() * 0.16,
    freq: 1.4 + rand() * 1.6,
    phase: rand() * Math.PI * 2,
  }));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let disp = 1.0;
    for (let k = 0; k < dirs.length; k++) {
      disp += Math.sin(v.dot(dirs[k].d) * dirs[k].freq + dirs[k].phase) * dirs[k].amp * 0.38;
    }
    v.multiplyScalar(Math.max(0.66, disp));
    v.y *= 0.6;
    if (v.y < -0.2) v.y = -0.2;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length < maxLines - 1) {
      lines.push(current);
      current = words[i];
    } else {
      current = candidate;
    }
  }
  lines.push(current);
  return lines;
}

function fitWrappedText(ctx, text, maxWidth, maxLines, startSize, minSize, stylePrefix, fontFamily) {
  let fontSize = startSize;
  let lines = [text];
  while (fontSize >= minSize) {
    ctx.font = `${stylePrefix} ${fontSize}px ${fontFamily}`;
    lines = wrapTextLines(ctx, text, maxWidth, maxLines);
    const fitsAll = lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth);
    if (fitsAll) break;
    fontSize -= 2;
  }
  ctx.font = `${stylePrefix} ${Math.max(fontSize, minSize)}px ${fontFamily}`;
  const finalLines = lines.slice(0, maxLines).map((line, idx) => {
    if (ctx.measureText(line).width <= maxWidth) return line;
    let trimmed = line;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    return idx === maxLines - 1 || trimmed !== line ? `${trimmed}…` : trimmed;
  });
  return { fontSize: Math.max(fontSize, minSize), lines: finalLines };
}

// Sharp 1024×624 card artwork (sRGB, mipmaps, max anisotropy, clean hairline rim)
function createPosterTexture(card, index, maxAniso) {
  const W = 1024;
  const H = 624;
  const R = 42;
  const PAD = 54;
  const MAX_W = W - PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);
  const pal = POSTER_PALETTES[index % POSTER_PALETTES.length];
  const isFunding = card.category === 'funding';

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, pal.c1);
  grad.addColorStop(1, pal.c2);

  ctx.save();
  drawRoundedRect(ctx, 2, 2, W - 4, H - 4, R);
  ctx.clip();

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.globalAlpha = pal.light ? 0.08 : 0.12;
  ctx.fillStyle = pal.accent;
  ctx.strokeStyle = pal.accent;
  if (index % 3 === 0) {
    ctx.beginPath();
    ctx.arc(W * 0.87, H * 0.56, 236, 0, Math.PI * 2);
    ctx.fill();
  } else if (index % 3 === 1) {
    for (let i = 0; i < 5; i++) {
      const bh = 72 + i * 48;
      ctx.fillRect(W - 248 + i * 40, H - bh - 88, 22, bh);
    }
  } else {
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.14, 320, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Category pill
  drawRoundedRect(ctx, PAD, 48, 218, 56, 28);
  ctx.fillStyle = pal.light ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.48)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PAD + 34, 76, 8, 0, Math.PI * 2);
  ctx.fillStyle = isFunding
    ? pal.light ? '#EA580C' : '#FCD34D'
    : pal.light ? '#059669' : '#34D399';
  ctx.fill();
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillStyle = isFunding
    ? pal.light ? '#9A3412' : '#FEF08A'
    : pal.light ? '#065F46' : '#A7F3D0';
  ctx.fillText(isFunding ? 'FUNDING' : 'HIRING', PAD + 56, 85);

  ctx.textAlign = 'right';
  const srcFit = fitWrappedText(ctx, card.source || 'Live', 360, 1, 24, 18, '500', '"JetBrains Mono", monospace');
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.68)' : 'rgba(255,255,255,0.8)';
  ctx.fillText(srcFit.lines[0], W - PAD, 84);
  ctx.textAlign = 'left';

  const coFit = fitWrappedText(ctx, card.company || 'RecruitOS', MAX_W - 18, 2, 92, 52, '800', '"Plus Jakarta Sans", Inter, sans-serif');
  ctx.fillStyle = pal.ink;
  const coLineH = coFit.fontSize * 1.05;
  const coStartY = coFit.lines.length === 1 ? 286 : 234;
  coFit.lines.forEach((line, idx) => ctx.fillText(line, PAD, coStartY + idx * coLineH));

  const statY = coFit.lines.length === 1 ? 378 : coStartY + coLineH + 74;
  const statFit = fitWrappedText(ctx, card.shortLabel || (isFunding ? 'Funding Round' : 'Open Role'), MAX_W - 10, 1, 60, 38, 'italic 500', '"Instrument Serif", Georgia, serif');
  ctx.fillStyle = pal.accent;
  ctx.fillText(statFit.lines[0], PAD, Math.min(statY, 448));

  ctx.strokeStyle = pal.light ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 478);
  ctx.lineTo(W - PAD, 478);
  ctx.stroke();

  const titleFit = fitWrappedText(ctx, card.title || '', MAX_W - 64, 2, 30, 22, '500', 'Inter, sans-serif');
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.88)' : 'rgba(255,255,255,0.92)';
  titleFit.lines.forEach((line, idx) => ctx.fillText(line, PAD, 530 + idx * (titleFit.fontSize * 1.24)));

  ctx.textAlign = 'right';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.fillStyle = pal.ink;
  ctx.fillText('→', W - PAD, 550);
  ctx.textAlign = 'left';

  ctx.restore();

  // Thin crisp hairline border only
  drawRoundedRect(ctx, 2, 2, W - 4, H - 4, R);
  ctx.strokeStyle = pal.light ? 'rgba(20,20,20,0.16)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Thin subtle border highlight texture (shown ONLY on hovered or selected card!)
function createThinHighlightTexture() {
  const W = 512;
  const H = 312;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  drawRoundedRect(ctx, 6, 6, W - 12, H - 12, 24);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(18, 7, 3, 0.72)');
  g.addColorStop(0.5, 'rgba(32, 12, 4, 0.3)');
  g.addColorStop(1, 'rgba(42, 16, 6, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function lockHipsRootMotion(clip, refPos) {
  const cloned = clip.clone();
  cloned.tracks.forEach((track) => {
    if (!track.name.toLowerCase().includes('hips') || !track.name.endsWith('.position')) return;
    const vals = track.values;
    const rx = refPos ? refPos.x : vals[0];
    const ry = refPos ? refPos.y : vals[1];
    const rz = refPos ? refPos.z : vals[2];
    const baseY = vals[1];
    for (let i = 0; i < vals.length; i += 3) {
      vals[i] = rx;
      vals[i + 1] = ry + THREE.MathUtils.clamp(vals[i + 1] - baseY, -0.025, 0.025);
      vals[i + 2] = rz;
    }
  });
  return cloned;
}

function getHipsBaseline(clip) {
  for (const track of clip.tracks) {
    if (track.name.toLowerCase().includes('hips') && track.name.endsWith('.position')) {
      return new THREE.Vector3(track.values[0], track.values[1], track.values[2]);
    }
  }
  return null;
}

function shortestAngleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function easeOutCubic(t) {
  const inv = 1 - THREE.MathUtils.clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

/**
 * InteractiveWorld3D — Clean, Sharp, Single-Pass 60 FPS Scene.
 *
 * - Native hardware WebGL antialiasing (`antialias: true`), ZERO post-processing/bloom/fog/particles
 * - Single `renderer.render(scene, camera)` pass, ZERO real-time shadow maps (soft contact shadow under Josh)
 * - Adaptive DPR: up to `2.0`, steps down smoothly to `1.5 → 1.25 → 1.0` only if FPS drops
 * - Sharp `1024×624` sRGB card textures with mipmaps & max anisotropy; thin highlight strictly on hover/select
 * - Textured dry Mars ground + soft sky gradient + 18 distant smooth instanced rocks
 * - Zero per-frame allocations & zero per-frame React state updates; frame-rate independent inertia
 */
export default function InteractiveWorld3D({
  cards = [],
  active = true,
  autoPlay = true,
  modalOpen = false,
  panelSide = 'right',
  focusRequest = null,
  onSelectCard,
  onDismissPanel,
  onActiveCardChange,
  onPhaseChange,
  onLoadStatus,
  className = '',
}) {
  const containerRef = useRef(null);
  const cardsRef = useRef(cards);
  const activeRef = useRef(active);
  const autoPlayRef = useRef(autoPlay);
  const modalOpenRef = useRef(modalOpen);
  const panelSideRef = useRef(panelSide);
  const callbacksRef = useRef({ onSelectCard, onDismissPanel, onActiveCardChange, onPhaseChange, onLoadStatus });
  const commandRef = useRef(null);
  const wasModalOpenRef = useRef(false);

  useEffect(() => { cardsRef.current = cards; }, [cards]);
  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { autoPlayRef.current = autoPlay; }, [autoPlay]);
  useEffect(() => { modalOpenRef.current = modalOpen; }, [modalOpen]);
  useEffect(() => { panelSideRef.current = panelSide; }, [panelSide]);
  useEffect(() => {
    callbacksRef.current = { onSelectCard, onDismissPanel, onActiveCardChange, onPhaseChange, onLoadStatus };
  }, [onSelectCard, onDismissPanel, onActiveCardChange, onPhaseChange, onLoadStatus]);
  useEffect(() => {
    if (focusRequest) commandRef.current = { ...focusRequest };
  }, [focusRequest]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    const isPortrait = width / height < 0.85;

    const scene = new THREE.Scene();

    const baseFov = isPortrait ? 52 : 43;
    const camera = new THREE.PerspectiveCamera(baseFov, width / height, 0.1, 70);
    camera.position.set(0, isPortrait ? 1.56 : 1.5, isPortrait ? 5.15 : 4.25);
    camera.lookAt(0, isPortrait ? 1.38 : 1.32, -0.6);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true, // Native crisp hardware MSAA!
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      callbacksRef.current.onLoadStatus?.({ loading: false, progress: 100, error: 'WebGL unavailable', usingFallback: true });
      return;
    }

    const maxDeviceDpr = Math.min(window.devicePixelRatio || 1, 2);
    const dprSteps = [maxDeviceDpr, 1.5, 1.25, 1.0].filter((v, i, a) => v <= maxDeviceDpr && a.indexOf(v) === i);
    let dprIndex = 0;

    renderer.setPixelRatio(dprSteps[dprIndex]);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false; // zero real-time shadow-map overhead!
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 4);
    const disposables = [];
    const track = (d) => { disposables.push(d); return d; };

    // ─── SOFT SKY GRADIENT DOME (zero haze, zero fog) ───
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const skCtx = skyCanvas.getContext('2d');
    const skGrad = skCtx.createLinearGradient(0, 0, 0, 256);
    skGrad.addColorStop(0.0, '#101524');
    skGrad.addColorStop(0.28, '#2A2535');
    skGrad.addColorStop(0.46, '#704535');
    skGrad.addColorStop(0.53, '#BD744C');
    skGrad.addColorStop(0.6, '#9E5C3B');
    skGrad.addColorStop(1.0, '#3C2218');
    skCtx.fillStyle = skGrad;
    skCtx.fillRect(0, 0, 16, 256);
    const skyTex = track(new THREE.CanvasTexture(skyCanvas));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(38, 24, 16)),
      track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false }))
    );
    scene.add(skyMesh);

    // ─── CLEAN BALANCED LIGHTING (warm key + soft cool fill, no yellow fringe!) ───
    scene.add(new THREE.HemisphereLight('#D8E2F4', '#754932', 1.15));

    const keyLight = new THREE.DirectionalLight('#FFE9D4', 2.05);
    keyLight.position.set(-4.2, 4.8, 4.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#C8D6EA', 0.65);
    fillLight.position.set(3.2, 2.5, -3.2);
    scene.add(fillLight);

    // ─── SIMPLE TEXTURED DRY MARS GROUND (shared local PBR maps, matte dry finish) ───
    const texLoader = new THREE.TextureLoader();
    const loadMap = (url, isSRGB, repeatX, repeatY) => {
      const t = texLoader.load(url);
      t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = maxAniso;
      t.generateMipmaps = true;
      return track(t);
    };
    const groundAlbedo = loadMap('/textures/ground_albedo.jpg', true, 10, 8);
    const groundNormal = loadMap('/textures/ground_normal.jpg', false, 10, 8);

    const terrainGeo = track(new THREE.PlaneGeometry(44, 38, 44, 36));
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      tPos.setY(i, terrainHeight(tPos.getX(i), tPos.getZ(i)));
    }
    terrainGeo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      terrainGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: groundAlbedo,
          normalMap: groundNormal,
          normalScale: new THREE.Vector2(1.1, 1.1),
          color: '#BC8D70',
          roughness: 0.96,
          metalness: 0.0,
        })
      )
    );
    scene.add(terrain);

    // ─── A FEW SMOOTH INSTANCED ROCKS FAR FROM THE CARDS (1 draw call!) ───
    const rockGeo = track(createSmoothRockGeo(404));
    const rockMat = track(
      new THREE.MeshStandardMaterial({
        map: groundAlbedo,
        normalMap: groundNormal,
        color: '#FFFFFF',
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    const ROCK_COUNT = 18;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
    const rand = mulberry32(9137);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const swatches = ['#7A5A4A', '#8B6854', '#634A3F', '#95735D'];
    for (let i = 0; i < ROCK_COUNT; i++) {
      const ang = (i / ROCK_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const dist = 7.2 + rand() * 8.5; // well away from the curved card wall!
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist - 1.5;
      const s = 0.42 + rand() * 0.72;
      const sy = s * (0.55 + rand() * 0.4);
      dummy.position.set(x, terrainHeight(x, z) - sy * 0.44, z);
      dummy.rotation.set(rand() * 0.25, rand() * Math.PI * 2, rand() * 0.25);
      dummy.scale.set(s * (0.85 + rand() * 0.45), sy, s * (0.85 + rand() * 0.45));
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      tmpCol.set(swatches[i % swatches.length]);
      rocks.setColorAt(i, tmpCol);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    scene.add(rocks);

    // ─── SIMPLE SOFT CONTACT SHADOW UNDER JOSH ───
    const shadowTex = track(createContactShadowTexture());
    const charShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.16, 0.84)),
      track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
    );
    charShadow.rotation.x = -Math.PI / 2;
    charShadow.position.set(0, 0.01, 0.35);
    scene.add(charShadow);

    // ─── 10×3 CURVED CARD WALL (unique posts only, NO thick borders, thin hover/select highlight!) ───
    const wallPivot = new THREE.Group();
    wallPivot.position.set(0, 0, CYLINDER_CENTER_Z);
    scene.add(wallPivot);

    const cardGeo = track(new THREE.PlaneGeometry(CARD_W, CARD_H));
    const highlightGeo = track(new THREE.PlaneGeometry(CARD_W + 0.04, CARD_H + 0.04));
    const highlightMat = track(
      new THREE.MeshBasicMaterial({
        map: track(createThinHighlightTexture()),
        color: '#E2E8F0',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
    highlightMesh.position.z = 0.004;

    const cardEntries = [];
    const angleStep = (Math.PI * 2) / CYLINDER_COLS;

    const slotDefs = [];
    for (let row = 0; row < CYLINDER_ROWS; row++) {
      const rowStagger = row === 1 ? angleStep * 0.5 : row === 2 ? angleStep * 0.25 : 0;
      const baseY = ROW_HEIGHTS[row];
      for (let col = 0; col < CYLINDER_COLS; col++) {
        const angle = col * angleStep + rowStagger;
        let norm = angle;
        if (norm > Math.PI) norm -= Math.PI * 2;
        slotDefs.push({ row, col, angle, baseY, absAngle: Math.abs(norm) });
      }
    }
    slotDefs.sort((a, b) => a.absAngle - b.absAngle || a.row - b.row);

    slotDefs.forEach((def, slotIndex) => {
      const cardData = cardsRef.current[slotIndex] || null;
      const anchor = new THREE.Group();
      anchor.position.set(Math.sin(def.angle) * CYLINDER_RADIUS, def.baseY, -Math.cos(def.angle) * CYLINDER_RADIUS);
      anchor.rotation.y = -def.angle * 1.06;
      wallPivot.add(anchor);

      const tex = cardData ? createPosterTexture(cardData, slotIndex, maxAniso) : null;
      const mat = track(
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: cardData ? 1 : 0,
          alphaTest: 0.04,
          toneMapped: false, // crisp true-color artwork!
        })
      );
      const mesh = new THREE.Mesh(cardGeo, mat);
      mesh.userData = { slotIndex };

      const holder = new THREE.Group();
      holder.visible = Boolean(cardData);
      holder.add(mesh);
      scene.add(holder);

      cardEntries.push({
        slotIndex,
        angle: def.angle,
        anchor,
        holder,
        mesh,
        mat,
        tex,
        card: cardData,
        opacity: cardData ? 1 : 0,
        hoverBlend: 0,
      });
    });

    let lastCardSig = cardsRef.current.slice(0, TOTAL_SLOTS).map((c) => c.id).join('|');
    const syncCardTexturesIfNeeded = () => {
      const incoming = cardsRef.current || [];
      const sig = incoming.slice(0, TOTAL_SLOTS).map((c) => c.id).join('|');
      if (sig === lastCardSig) return;
      lastCardSig = sig;
      cardEntries.forEach((entry, i) => {
        const nextCard = incoming[i] || null;
        entry.card = nextCard;
        if (entry.tex) { entry.tex.dispose(); entry.tex = null; }
        if (nextCard) {
          const nextTex = createPosterTexture(nextCard, i, maxAniso);
          entry.tex = nextTex;
          entry.mat.map = nextTex;
          entry.mat.needsUpdate = true;
          entry.holder.visible = true;
        } else {
          entry.mat.map = null;
          entry.holder.visible = false;
        }
      });
    };

    // ─── JOSH CHARACTER (compressed /models/josh.glb, clean matte PBR materials) ───
    const charRoot = new THREE.Group();
    charRoot.position.set(0, 0, 0.35);
    scene.add(charRoot);

    let mixer = null;
    const actions = {};
    const bones = {};

    const finishSetupModel = (gltf, isFallback) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(model);
      model.scale.setScalar(1.72 / Math.max(0.1, rawBox.max.y - rawBox.min.y));
      model.updateMatrixWorld(true);
      model.position.y -= new THREE.Box3().setFromObject(model).min.y;

      model.traverse((node) => {
        if (node.isBone) {
          const shortName = node.name.replace(/^mixamorig:?/, '');
          if (shortName === 'Spine2' || shortName === 'Neck' || shortName === 'Head') bones[shortName] = node;
        }
        if (node.isMesh) {
          node.frustumCulled = false;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const nextMats = mats.map((m) => {
            if (!m) return m;
            if (m.map) { m.map.anisotropy = maxAniso; m.map.colorSpace = THREE.SRGBColorSpace; }
            if (m.normalMap) { m.normalMap.anisotropy = maxAniso; m.normalMap.colorSpace = THREE.NoColorSpace; }
            if (isFallback) {
              if (m.name?.includes('Joints')) { m.color.set('#28201C'); m.metalness = 0.25; m.roughness = 0.45; }
              else { m.color.set('#F5EAE0'); m.metalness = 0.06; m.roughness = 0.55; }
              return m;
            }
            const nm = (m.name || '').toLowerCase();
            if (nm.includes('hair')) {
              return track(new THREE.MeshStandardMaterial({ name: m.name, map: m.map || null, alphaTest: 0.52, transparent: false, depthWrite: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.0 }));
            }
            return track(new THREE.MeshStandardMaterial({ name: m.name, map: m.map || null, normalMap: m.normalMap || null, normalScale: new THREE.Vector2(1.0, 1.0), roughness: 0.78, metalness: 0.02 }));
          });
          node.material = Array.isArray(node.material) ? nextMats : nextMats[0];
        }
      });

      charRoot.add(model);
      const rawClips = gltf.animations || [];
      if (rawClips.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        const hipsRef = getHipsBaseline(rawClips.find((c) => c.name.toLowerCase() === 'idle') || rawClips[0]);
        rawClips.forEach((raw) => { actions[raw.name.toLowerCase()] = mixer.clipAction(lockHipsRootMotion(raw, hipsRef)); });
        if (actions.idle) { actions.idle.setLoop(THREE.LoopRepeat, Infinity); actions.idle.setEffectiveWeight(1).play(); }
      }
      callbacksRef.current.onLoadStatus?.({ loading: false, progress: 100, usingFallback: isFallback, modelName: isFallback ? 'Xbot Fallback' : 'Josh', error: null });
    };

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      '/models/josh.glb',
      (gltf) => finishSetupModel(gltf, false),
      (evt) => {
        if (evt.total > 0) {
          callbacksRef.current.onLoadStatus?.({ loading: true, progress: Math.min(99, Math.round((evt.loaded / evt.total) * 100)), usingFallback: false, modelName: 'Josh', error: null });
        }
      },
      () => gltfLoader.load('/character.glb', (gltf) => finishSetupModel(gltf, true))
    );

    const motion = {
      wallAngle: 0,
      angularVel: 0,
      targetAngle: null,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      lastPointerX: 0,
      lastPointerTime: 0,
      pointerX: 0,
      pointerY: 0,
      gazeYaw: 0,
      gazePitch: 0,
      splitBlend: 0,
    };
    const sel = { selectedSlot: -1, hoveredSlot: -1, side: 1, glideProgress: 0, state: 'idle' };

    // Reusable scratch objects (ZERO per-frame object allocations!)
    const tmpVec = new THREE.Vector3();
    const anchorWorldPos = new THREE.Vector3();
    const anchorWorldQuat = new THREE.Quaternion();
    const showcasePos = new THREE.Vector3();
    const showcaseQuat = new THREE.Quaternion();
    const showcaseEuler = new THREE.Euler();
    const lookTargetQuat = new THREE.Quaternion();
    const cardNormal = new THREE.Vector3();
    const axisY = new THREE.Vector3(0, 1, 0);
    const baseRight = new THREE.Vector3(1, 0, 0);
    const charRight = new THREE.Vector3(1, 0, 0);
    const boneWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const deltaWorldQ = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();
    const qPitch = new THREE.Quaternion();
    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2(0, 0);
    const pickTargets = [];

    const rebuildPickTargets = () => {
      pickTargets.length = 0;
      for (let i = 0; i < cardEntries.length; i++) {
        if (cardEntries[i].card && cardEntries[i].holder.visible) {
          pickTargets.push(cardEntries[i].mesh);
        }
      }
    };

    const selectSlot = (slotIndex, { openModal = true, forcedSide = null } = {}) => {
      const idx = ((slotIndex % TOTAL_SLOTS) + TOTAL_SLOTS) % TOTAL_SLOTS;
      const entry = cardEntries[idx];
      if (!entry || !entry.card) return;
      entry.anchor.getWorldPosition(tmpVec);
      sel.side = forcedSide ? (forcedSide === 'left' ? -1 : 1) : tmpVec.x < -0.08 ? -1 : 1;
      sel.selectedSlot = idx;
      sel.glideProgress = 0;
      sel.state = 'gliding';
      motion.targetAngle = motion.wallAngle + shortestAngleDiff(motion.wallAngle, -entry.angle + sel.side * 0.24);
      motion.angularVel = 0;
      callbacksRef.current.onActiveCardChange?.({ card: entry.card, slotIndex: idx, total: TOTAL_SLOTS });
      callbacksRef.current.onPhaseChange?.('approaching');
      if (openModal) callbacksRef.current.onSelectCard?.(entry.card, sel.side > 0 ? 'right' : 'left');
    };

    const clearSelection = () => {
      if (sel.selectedSlot === -1) return;
      sel.state = 'returning';
      motion.targetAngle = null;
      callbacksRef.current.onPhaseChange?.('idle');
    };

    const onPointerDown = (e) => {
      if (!activeRef.current) return;
      motion.dragging = true;
      motion.dragMoved = false;
      motion.dragStartX = e.clientX;
      motion.lastPointerX = e.clientX;
      motion.lastPointerTime = performance.now();
      motion.targetAngle = null;
      container.style.cursor = 'grabbing';
    };
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      motion.pointerX = THREE.MathUtils.clamp(mouseNDC.x, -1, 1);
      motion.pointerY = THREE.MathUtils.clamp(mouseNDC.y, -1, 1);
      if (motion.dragging && !modalOpenRef.current) {
        const dx = e.clientX - motion.lastPointerX;
        const now = performance.now();
        if (Math.abs(e.clientX - motion.dragStartX) > 6) motion.dragMoved = true;
        const da = (dx / Math.max(320, rect.width)) * 2.55;
        motion.wallAngle += da;
        const dtSec = Math.max(0.008, (now - motion.lastPointerTime) / 1000);
        motion.angularVel = THREE.MathUtils.lerp(motion.angularVel, da / dtSec, 0.45);
        motion.lastPointerX = e.clientX;
        motion.lastPointerTime = now;
        return;
      }
      if (!activeRef.current) return;
      rebuildPickTargets();
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0) {
        sel.hoveredSlot = hits[0].object.userData.slotIndex;
        container.style.cursor = 'pointer';
      } else if (sel.hoveredSlot !== -1) {
        sel.hoveredSlot = -1;
        container.style.cursor = modalOpenRef.current ? 'default' : 'grab';
      }
    };
    const onPointerUp = (e) => {
      if (!motion.dragging) return;
      motion.dragging = false;
      container.style.cursor = sel.hoveredSlot !== -1 ? 'pointer' : modalOpenRef.current ? 'default' : 'grab';
      if (motion.dragMoved) return;
      const rect = container.getBoundingClientRect();
      mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      rebuildPickTargets();
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0 && !modalOpenRef.current) selectSlot(hits[0].object.userData.slotIndex, { openModal: true });
      else if (hits.length > 0 && modalOpenRef.current) selectSlot(hits[0].object.userData.slotIndex, { openModal: true, forcedSide: panelSideRef.current });
      else if (modalOpenRef.current) callbacksRef.current.onDismissPanel?.();
      else if (sel.selectedSlot !== -1) clearSelection();
    };
    const onWheel = (e) => {
      if (!activeRef.current || modalOpenRef.current) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.6 || e.shiftKey) {
        const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        motion.angularVel += THREE.MathUtils.clamp(raw * 0.0042, -1.8, 1.8);
        motion.targetAngle = null;
      }
    };

    container.style.cursor = 'grab';
    container.style.touchAction = 'pan-y';
    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: true });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 320;
      const portrait = w / h < 0.85;
      camera.aspect = w / h;
      camera.fov = portrait ? 52 : 43;
      camera.position.z = portrait ? 5.15 : 4.25;
      camera.position.y = portrait ? 1.56 : 1.5;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let pageHidden = document.hidden;
    const onVisibility = () => { pageHidden = document.hidden; if (!pageHidden) clock.getDelta(); };
    document.addEventListener('visibilitychange', onVisibility);

    const applyGazeOffset = (bone, yaw, pitch) => {
      if (!bone || !bone.parent || (Math.abs(yaw) < 0.0005 && Math.abs(pitch) < 0.0005)) return;
      charRight.copy(baseRight).applyQuaternion(charRoot.quaternion);
      qYaw.setFromAxisAngle(axisY, yaw);
      qPitch.setFromAxisAngle(charRight, -pitch);
      deltaWorldQ.multiplyQuaternions(qYaw, qPitch);
      bone.getWorldQuaternion(boneWorldQ);
      bone.parent.getWorldQuaternion(parentWorldQ);
      boneWorldQ.premultiply(deltaWorldQ);
      bone.quaternion.copy(parentWorldQ.invert().multiply(boneWorldQ));
      bone.updateMatrixWorld(true);
    };

    // Lightweight adaptive DPR controller (zero React state!)
    let fpsAccum = 0;
    let fpsFrames = 0;
    let goodStreak = 0;
    let lastFps = 60;

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (pageHidden || !activeRef.current) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Adaptive DPR: up to 2 when FPS >= 55, steps down cleanly if FPS drops below 48
      if (dt > 0) {
        fpsAccum += dt;
        fpsFrames += 1;
        if (fpsAccum >= 1.2) {
          lastFps = fpsFrames / fpsAccum;
          fpsAccum = 0;
          fpsFrames = 0;
          window.__RECRUIT_PERF__ = { fps: Math.round(lastFps), dpr: dprSteps[dprIndex] };
          if (lastFps < 48 && dprIndex < dprSteps.length - 1) {
            dprIndex += 1;
            goodStreak = 0;
            renderer.setPixelRatio(dprSteps[dprIndex]);
            renderer.setSize(container.clientWidth || width, container.clientHeight || height);
          } else if (lastFps >= 57 && dprIndex > 0) {
            goodStreak += 1;
            if (goodStreak >= 4) {
              dprIndex -= 1;
              goodStreak = 0;
              renderer.setPixelRatio(dprSteps[dprIndex]);
              renderer.setSize(container.clientWidth || width, container.clientHeight || height);
            }
          } else {
            goodStreak = 0;
          }
        }
      }

      syncCardTexturesIfNeeded();

      if (wasModalOpenRef.current && !modalOpenRef.current && sel.selectedSlot !== -1) clearSelection();
      wasModalOpenRef.current = modalOpenRef.current;

      if (commandRef.current) {
        const cmd = commandRef.current;
        commandRef.current = null;
        selectSlot(cmd.slotIndex, { openModal: Boolean(cmd.openModal) });
      }

      // Frame-rate independent inertia damping!
      if (!motion.dragging) {
        if (motion.targetAngle !== null) {
          const alpha = 1 - Math.exp(-6.5 * dt);
          const diff = motion.targetAngle - motion.wallAngle;
          const step = diff * alpha;
          motion.wallAngle += step;
          motion.angularVel = step / Math.max(0.001, dt);
          if (Math.abs(diff) < 0.003) { motion.wallAngle = motion.targetAngle; motion.targetAngle = null; }
        } else {
          motion.wallAngle += motion.angularVel * dt;
          motion.angularVel *= Math.exp(-4.8 * dt);
          if (autoPlayRef.current && !modalOpenRef.current && sel.state === 'idle' && Math.abs(motion.angularVel) < 0.06) {
            motion.angularVel = THREE.MathUtils.lerp(motion.angularVel, 0.04, 1 - Math.exp(-1.4 * dt));
          }
        }
      }

      wallPivot.rotation.y = motion.wallAngle;

      const curPortrait = (container.clientWidth || 1) / (container.clientHeight || 1) < 0.85;
      motion.splitBlend = THREE.MathUtils.lerp(motion.splitBlend, modalOpenRef.current ? 1 : 0, 1 - Math.exp(-5.2 * dt));
      const sideSign = modalOpenRef.current ? (panelSideRef.current === 'left' ? -1 : 1) : sel.side;

      const targetCharX = curPortrait ? 0 : -sideSign * 0.62 * motion.splitBlend;
      const targetCharZ = 0.35 + (curPortrait ? -0.3 * motion.splitBlend : 0.14 * motion.splitBlend);
      const charAlpha = 1 - Math.exp(-5.2 * dt);
      charRoot.position.x = THREE.MathUtils.lerp(charRoot.position.x, targetCharX, charAlpha);
      charRoot.position.z = THREE.MathUtils.lerp(charRoot.position.z, targetCharZ, charAlpha);
      charShadow.position.set(charRoot.position.x, terrainHeight(charRoot.position.x, charRoot.position.z) + 0.01, charRoot.position.z);

      if (mixer) {
        if (actions.idle && !actions.idle.isRunning()) actions.idle.setEffectiveWeight(1).play();
        mixer.update(dt);
      }

      const targetBodyYaw = modalOpenRef.current
        ? sideSign * 0.36
        : sel.state === 'gliding' || sel.state === 'showcasing'
          ? THREE.MathUtils.clamp(sel.side * 0.28, -0.42, 0.42)
          : THREE.MathUtils.clamp(motion.pointerX * 0.1, -0.14, 0.14);
      charRoot.rotation.y = THREE.MathUtils.lerp(charRoot.rotation.y, targetBodyYaw, 1 - Math.exp(-4.5 * dt));

      const desiredYaw = modalOpenRef.current
        ? THREE.MathUtils.clamp(sideSign * 0.18 + motion.pointerX * 0.14, -0.34, 0.34)
        : THREE.MathUtils.clamp(motion.pointerX * 0.34, -0.34, 0.34);
      const desiredPitch = modalOpenRef.current
        ? THREE.MathUtils.clamp(motion.pointerY * 0.12 + 0.02, -0.14, 0.16)
        : THREE.MathUtils.clamp(motion.pointerY * 0.16, -0.16, 0.18);
      const gazeAlpha = 1 - Math.exp(-6.0 * dt);
      motion.gazeYaw = THREE.MathUtils.lerp(motion.gazeYaw, desiredYaw, gazeAlpha);
      motion.gazePitch = THREE.MathUtils.lerp(motion.gazePitch, desiredPitch, gazeAlpha);
      applyGazeOffset(bones.Spine2, motion.gazeYaw * 0.16, motion.gazePitch * 0.1);
      applyGazeOffset(bones.Neck, motion.gazeYaw * 0.28, motion.gazePitch * 0.28);
      applyGazeOffset(bones.Head, motion.gazeYaw * 0.48, motion.gazePitch * 0.5);

      wallPivot.updateMatrixWorld(true);
      if (sel.state === 'gliding') {
        sel.glideProgress = Math.min(1, sel.glideProgress + dt * 1.55);
        if (sel.glideProgress >= 1) { sel.state = 'showcasing'; callbacksRef.current.onPhaseChange?.('selected'); }
      } else if (sel.state === 'returning') {
        sel.glideProgress = Math.max(0, sel.glideProgress - dt * 1.9);
        if (sel.glideProgress <= 0) { sel.state = 'idle'; sel.selectedSlot = -1; }
      }

      const glideEase = easeOutCubic(sel.glideProgress);
      if (curPortrait) showcasePos.set(0, 2.28, 1.38);
      else showcasePos.set(sel.side * 1.24, 1.48, 1.15);
      showcaseEuler.set(0, -sel.side * (curPortrait ? 0 : 0.16), 0);
      showcaseQuat.setFromEuler(showcaseEuler);

      // Move single reusable thin highlight onto hovered or selected card only
      const activeHighlightIdx = sel.selectedSlot !== -1 && sel.state !== 'idle' ? sel.selectedSlot : sel.hoveredSlot;
      if (activeHighlightIdx !== -1 && cardEntries[activeHighlightIdx]?.card) {
        const hlEntry = cardEntries[activeHighlightIdx];
        if (highlightMesh.parent !== hlEntry.holder) hlEntry.holder.add(highlightMesh);
        highlightMat.color.set(hlEntry.card.category === 'funding' ? '#FCD34D' : '#6EE7B7');
        highlightMat.opacity = sel.selectedSlot === activeHighlightIdx ? (modalOpenRef.current ? 0.45 : 0.92) : 0.65;
      } else {
        highlightMat.opacity = 0;
      }

      const cardAlpha = 1 - Math.exp(-7.0 * dt);
      for (let i = 0; i < cardEntries.length; i++) {
        const entry = cardEntries[i];
        if (!entry.card) { entry.holder.visible = false; continue; }

        const isSelected = i === sel.selectedSlot && sel.state !== 'idle';
        const isHovered = i === sel.hoveredSlot && sel.state === 'idle' && !modalOpenRef.current;
        entry.anchor.getWorldPosition(anchorWorldPos);
        entry.anchor.getWorldQuaternion(anchorWorldQuat);
        entry.hoverBlend = THREE.MathUtils.lerp(entry.hoverBlend, isHovered ? 1 : 0, 1 - Math.exp(-8 * dt));

        const targetOpacity = modalOpenRef.current ? (isSelected ? 0.52 : 0.28) : 1.0;
        entry.opacity = THREE.MathUtils.lerp(entry.opacity, targetOpacity, cardAlpha);
        entry.mat.opacity = entry.opacity;
        entry.mat.depthWrite = entry.opacity > 0.9;

        if (isSelected && !modalOpenRef.current) {
          entry.holder.position.lerpVectors(anchorWorldPos, showcasePos, glideEase);
          entry.holder.position.z += Math.sin(glideEase * Math.PI) * 0.42;
          lookTargetQuat.copy(anchorWorldQuat).slerp(showcaseQuat, glideEase);
          entry.holder.quaternion.copy(lookTargetQuat);
          entry.holder.scale.setScalar(THREE.MathUtils.lerp(curPortrait ? 0.86 : 1.0, curPortrait ? 0.94 : 1.14, glideEase));
        } else {
          if (entry.hoverBlend > 0.01) {
            cardNormal.set(0, 0, 1).applyQuaternion(anchorWorldQuat);
            anchorWorldPos.addScaledVector(cardNormal, entry.hoverBlend * 0.22);
          }
          entry.holder.position.copy(anchorWorldPos);
          entry.holder.quaternion.copy(anchorWorldQuat);
          entry.holder.scale.setScalar((curPortrait ? 0.84 : 1.0) + entry.hoverBlend * 0.05);
        }

        entry.holder.visible = anchorWorldPos.z < camera.position.z - 0.85;
      }

      const camAlpha = 1 - Math.exp(-3.4 * dt);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, motion.pointerX * (curPortrait ? 0.06 : 0.16) * (1 - motion.splitBlend * 0.65), camAlpha);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, (curPortrait ? 1.56 : 1.5) + motion.pointerY * 0.06, camAlpha);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, (curPortrait ? 5.15 : 4.25) + motion.splitBlend * (curPortrait ? 0.28 : 0.3), camAlpha);
      camera.lookAt(0, curPortrait ? 1.38 : 1.32, -0.5);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      cardEntries.forEach((e) => e.tex?.dispose?.());
      disposables.forEach((d) => d?.dispose?.());
      renderer.dispose();
    };
  }, []);

  return <div ref={containerRef} className={`relative w-full h-full select-none ${className}`} aria-label="Interactive 3D Josh character with sharp curved hiring and funding card wall" />;
}
