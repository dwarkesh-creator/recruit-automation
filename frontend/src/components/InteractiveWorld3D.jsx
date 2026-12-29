import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// High-contrast editorial poster palettes (drawn once into crisp 1024×624 GPU CanvasTextures)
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

const CYLINDER_COLS = 10; // 10 × 3 = 30 beveled 3D acrylic plaques
const CYLINDER_ROWS = 3;
const TOTAL_SLOTS = CYLINDER_COLS * CYLINDER_ROWS;
const CYLINDER_RADIUS = 3.92; // Stronger concave curve so outer plaques visibly angle inward!
const CYLINDER_CENTER_Z = 1.48;
const ROW_HEIGHTS = [0.74, 1.72, 2.7];
const CARD_W = 1.56;
const CARD_H = 0.95;
const CARD_DEPTH = 0.058;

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

// High-resolution 1024×624 crisp editorial poster texture (4× sharper, transparent rounded corners!)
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

  // Subtle architectural geometric accent
  ctx.globalAlpha = pal.light ? 0.12 : 0.18;
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  if (index % 3 === 0) {
    ctx.beginPath();
    ctx.arc(W * 0.87, H * 0.56, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(W * 0.87, H * 0.56, 300, 0, Math.PI * 2);
    ctx.stroke();
  } else if (index % 3 === 1) {
    for (let i = 0; i < 6; i++) {
      const bh = 72 + i * 48;
      ctx.fillRect(W - 284 + i * 40, H - bh - 88, 22, bh);
    }
  } else {
    ctx.lineWidth = 48;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.14, 330, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Glossy acrylic top diagonal sheen
  const sheen = ctx.createLinearGradient(0, 0, W * 0.3, H * 0.52);
  sheen.addColorStop(0, pal.light ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.2)');
  sheen.addColorStop(0.6, pal.light ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H * 0.52);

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
    ? pal.light ? '#9A3412' : '#FDE68A'
    : pal.light ? '#065F46' : '#A7F3D0';
  ctx.fillText(isFunding ? 'FUNDING' : 'HIRING', PAD + 56, 85);

  // Source top-right
  ctx.textAlign = 'right';
  const srcFit = fitWrappedText(ctx, card.source || 'Live Feed', 360, 1, 24, 18, '500', '"JetBrains Mono", monospace');
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.62)' : 'rgba(255,255,255,0.74)';
  ctx.fillText(srcFit.lines[0], W - PAD, 84);
  ctx.textAlign = 'left';

  // Company headline — auto-wrap & auto-fit cleanly with razor-sharp typography
  const coFit = fitWrappedText(
    ctx,
    card.company || 'Tech Team',
    MAX_W - 18,
    2,
    92,
    52,
    '800',
    '"Plus Jakarta Sans", Inter, sans-serif'
  );
  ctx.fillStyle = pal.ink;
  const coLineH = coFit.fontSize * 1.05;
  const coStartY = coFit.lines.length === 1 ? 286 : 234;
  coFit.lines.forEach((line, idx) => {
    ctx.fillText(line, PAD, coStartY + idx * coLineH);
  });

  // Compact factual stat
  const statY = coFit.lines.length === 1 ? 378 : coStartY + coLineH + 74;
  const statFit = fitWrappedText(
    ctx,
    card.shortLabel || 'Live Update',
    MAX_W - 10,
    1,
    60,
    38,
    'italic 500',
    '"Instrument Serif", Georgia, serif'
  );
  ctx.fillStyle = pal.accent;
  ctx.fillText(statFit.lines[0], PAD, Math.min(statY, 448));

  // Crisp divider
  ctx.strokeStyle = pal.light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 478);
  ctx.lineTo(W - PAD, 478);
  ctx.stroke();

  // Footer headline (up to 2 crisp wrapped lines)
  const titleFit = fitWrappedText(
    ctx,
    card.title || '',
    MAX_W - 64,
    2,
    30,
    22,
    '500',
    'Inter, sans-serif'
  );
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.82)' : 'rgba(255,255,255,0.88)';
  titleFit.lines.forEach((line, idx) => {
    ctx.fillText(line, PAD, 530 + idx * (titleFit.fontSize * 1.24));
  });

  ctx.textAlign = 'right';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.fillStyle = pal.ink;
  ctx.fillText('→', W - PAD, 550);
  ctx.textAlign = 'left';

  ctx.restore();

  // Machined inner glass rim highlight
  drawRoundedRect(ctx, 4, 4, W - 8, H - 8, R - 2);
  ctx.strokeStyle = pal.light ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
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

// High-detail terracotta terrain texture with crisp wind ripples & mineral variation
function createTerrainTexture(maxAniso) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#EA6D28');
  bg.addColorStop(0.5, '#C94812');
  bg.addColorStop(1, '#F28B3C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 214, 165, 0.14)' : 'rgba(90, 22, 4, 0.16)';
    ctx.lineWidth = 4 + (i % 4) * 2.5;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 28) {
      const wave = Math.sin((x / size) * Math.PI * 2 + i * 0.65) * 9;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  for (let i = 0; i < 4200; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * size;
    const y = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,224,185,0.18)' : 'rgba(95,22,4,0.18)';
    ctx.fillRect(x, y, 2.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 6);
  tex.needsUpdate = true;
  return tex;
}

// Soft radial glow sprite for floating atmospheric dust & embers
function createEmberTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 245, 224, 1)');
  g.addColorStop(0.28, 'rgba(255, 180, 102, 0.72)');
  g.addColorStop(0.65, 'rgba(249, 115, 22, 0.22)');
  g.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHighlightGlowTexture() {
  const W = 320;
  const H = 196;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 22);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.shadowColor = '#FFFFFF';
  ctx.shadowBlur = 18;
  ctx.stroke();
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
 * InteractiveWorld3D — Studio-Grade HiDPI Josh + Extruded 3D Beveled Plaque Wall.
 *
 * - DPR capped at 2, antialias, ACESFilmicToneMapping (1.12), SRGBColorSpace, PCFSoftShadowMap
 * - Three-point studio lighting (warm shadow-casting key, cool back rim, soft hemisphere fill)
 *   + low-intensity procedural `RoomEnvironment` IBL for realistic hair/suit/acrylic reflections
 * - `anisotropy = min(16, max)` across Josh & 1024×624 plaque textures
 * - Extruded `RoundedBoxGeometry` beveled acrylic plaques with glossy clearcoat front sheen
 * - Layered mouse parallax (background sky, midground wall, foreground Josh) + 180 Z-layered embers
 * - Continuous `idle` animation (no T-pose glitches!), clamped gaze tracking, centered split pair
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
  const callbacksRef = useRef({
    onSelectCard,
    onDismissPanel,
    onActiveCardChange,
    onPhaseChange,
    onLoadStatus,
  });
  const commandRef = useRef(null);
  const wasModalOpenRef = useRef(false);

  useEffect(() => { cardsRef.current = cards; }, [cards]);
  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { autoPlayRef.current = autoPlay; }, [autoPlay]);
  useEffect(() => { modalOpenRef.current = modalOpen; }, [modalOpen]);
  useEffect(() => { panelSideRef.current = panelSide; }, [panelSide]);
  useEffect(() => {
    callbacksRef.current = {
      onSelectCard,
      onDismissPanel,
      onActiveCardChange,
      onPhaseChange,
      onLoadStatus,
    };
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
    const fogColor = new THREE.Color('#B84514');
    scene.background = fogColor;
    scene.fog = new THREE.FogExp2('#B84514', 0.056);

    const baseFov = isPortrait ? 52 : 43;
    const camera = new THREE.PerspectiveCamera(baseFov, width / height, 0.1, 45);
    camera.position.set(0, isPortrait ? 1.56 : 1.5, isPortrait ? 5.15 : 4.25);
    camera.lookAt(0, isPortrait ? 1.38 : 1.32, -0.6);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      callbacksRef.current.onLoadStatus?.({
        loading: false,
        progress: 100,
        error: 'WebGL unavailable',
        usingFallback: true,
      });
      return;
    }

    // Crisp HiDPI sharpness capped at DPR 2
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 4);

    const disposables = [];
    const track = (d) => {
      disposables.push(d);
      return d;
    };

    // ─── PROCEDURAL STUDIO IBL ENVIRONMENT (zero network fetch, realistic PBR sheen!) ───
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.44;
    roomEnv.dispose();
    pmrem.dispose();
    track(envRT);

    // ─── WARM SUNSET SKY DOME (subtle distant parallax layer!) ───
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const skCtx = skyCanvas.getContext('2d');
    const skGrad = skCtx.createLinearGradient(0, 0, 0, 256);
    skGrad.addColorStop(0.0, '#4A1808');   // deeper zenith for higher foreground contrast
    skGrad.addColorStop(0.28, '#9A3412');
    skGrad.addColorStop(0.55, '#E46822');  // glowing sunlit horizon band
    skGrad.addColorStop(0.75, '#C84E16');
    skGrad.addColorStop(1.0, '#7A250A');
    skCtx.fillStyle = skGrad;
    skCtx.fillRect(0, 0, 16, 256);
    const skyTex = track(new THREE.CanvasTexture(skyCanvas));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(28, 24, 16)),
      track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }))
    );
    scene.add(skyMesh);

    // ─── THREE-POINT CINEMATIC STUDIO LIGHTING ───
    // 1. Soft hemisphere ambient fill (warm sky, deep terracotta bounce)
    scene.add(new THREE.HemisphereLight('#FFE4CC', '#5E1E08', 0.92));

    // 2. Warm key directional light casting soft PCF shadows onto terrain!
    const keyLight = new THREE.DirectionalLight('#FFF0DC', 2.45);
    keyLight.position.set(-2.8, 5.2, 4.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -3.4;
    keyLight.shadow.camera.right = 3.4;
    keyLight.shadow.camera.top = 3.6;
    keyLight.shadow.camera.bottom = -2.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    // 3. Subtle cool rim/back light behind Josh to separate silhouette crisply from warm rocks!
    const rimLight = new THREE.DirectionalLight('#93C5FD', 1.95);
    rimLight.position.set(3.2, 2.9, -3.6);
    scene.add(rimLight);

    // Warm edge kiss on opposite side + subtle low orange bounce near boots
    const warmEdge = new THREE.DirectionalLight('#FDBA74', 0.85);
    warmEdge.position.set(-3.4, 2.2, -2.8);
    scene.add(warmEdge);

    const groundBounce = new THREE.PointLight('#FB923C', 1.25, 9);
    groundBounce.position.set(0, 0.45, 1.8);
    scene.add(groundBounce);

    // ─── SCULPTED TERRACOTTA TERRAIN (receives soft PCF shadow!) ───
    const terrainTex = track(createTerrainTexture(maxAniso));
    const terrainGeo = track(new THREE.PlaneGeometry(34, 28, 48, 36));
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const distFromPad = Math.hypot(x, z - 0.35);
      const mask = THREE.MathUtils.smoothstep(distFromPad, 1.35, 5.0);
      const dunes =
        Math.sin(x * 0.42 + 0.8) * Math.cos(z * 0.38) * 0.52 +
        Math.sin(x * 0.95 - z * 0.65) * 0.16 +
        Math.max(0, (-z - 3.4) * 0.2);
      posAttr.setY(i, dunes * mask - 0.005);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = track(
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        color: '#EB7D34',
        roughness: 0.9,
        metalness: 0.04,
        envMapIntensity: 0.25,
      })
    );
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Soft grounded contact shadow right beneath Josh's shoes
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    sg.addColorStop(0, 'rgba(32, 8, 2, 0.78)');
    sg.addColorStop(0.5, 'rgba(55, 16, 4, 0.36)');
    sg.addColorStop(1, 'rgba(85, 24, 6, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const charShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.26, 0.92)),
      track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
    );
    charShadow.rotation.x = -Math.PI / 2;
    charShadow.position.set(0, 0.008, 0.35);
    scene.add(charShadow);

    // ─── FLOATING ATMOSPHERIC DUST & WARM EMBERS (multi-depth 3D volume!) ───
    const PARTICLE_COUNT = 180;
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pSpeeds = new Float32Array(PARTICLE_COUNT);
    const pPhases = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Spread both BEHIND (z down to -3.6) and IN FRONT of Josh (z up to +2.8)!
      pPositions[i * 3] = (Math.random() - 0.5) * 9.5;
      pPositions[i * 3 + 1] = Math.random() * 4.4 + 0.12;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 6.4 - 0.4;
      pSpeeds[i] = 0.08 + Math.random() * 0.2;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const emberTex = track(createEmberTexture());
    const pMat = track(
      new THREE.PointsMaterial({
        map: emberTex,
        size: 0.085,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const embers = new THREE.Points(pGeo, pMat);
    scene.add(embers);

    // Subtle fast-spin speed arc rings (opacity strictly 0 when slow/idle)
    const speedRingGroup = new THREE.Group();
    speedRingGroup.position.set(0, 1.72, CYLINDER_CENTER_Z);
    const speedRingMat = track(
      new THREE.MeshBasicMaterial({
        color: '#FFE6C2',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const speedRingGeo = track(new THREE.RingGeometry(CYLINDER_RADIUS - 0.14, CYLINDER_RADIUS - 0.09, 72));
    [0.52, -0.52, 1.48].forEach((offsetY) => {
      const r = new THREE.Mesh(speedRingGeo, speedRingMat);
      r.rotation.x = Math.PI / 2;
      r.position.y = offsetY;
      speedRingGroup.add(r);
    });
    scene.add(speedRingGroup);

    // ─── 3-ROW CURVED WALL OF BEVELED 3D ACRYLIC PLAQUES ───
    const wallPivot = new THREE.Group();
    wallPivot.position.set(0, 0, CYLINDER_CENTER_Z);
    scene.add(wallPivot);

    // Shared 3D extruded beveled slab + crisp front face plane + highlight halo
    const plaqueBodyGeo = track(new RoundedBoxGeometry(CARD_W + 0.036, CARD_H + 0.036, CARD_DEPTH, 3, 0.048));
    const plaqueBodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#1C1412',
        roughness: 0.24,
        metalness: 0.42,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.0,
        transparent: true,
        opacity: 1,
      })
    );
    const frontGeo = track(new THREE.PlaneGeometry(CARD_W, CARD_H));
    const glowGeo = track(new THREE.PlaneGeometry(CARD_W + 0.18, CARD_H + 0.18));
    const glowTex = track(createHighlightGlowTexture());

    const activeHaloMat = track(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#34D399',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const activeHalo = new THREE.Mesh(glowGeo, activeHaloMat);
    activeHalo.position.z = CARD_DEPTH * 0.5 + 0.008;

    const cardEntries = [];
    const angleStep = (Math.PI * 2) / CYLINDER_COLS;

    for (let row = 0; row < CYLINDER_ROWS; row++) {
      const rowStagger = row === 1 ? angleStep * 0.5 : row === 2 ? angleStep * 0.25 : 0;
      const baseY = ROW_HEIGHTS[row];

      for (let col = 0; col < CYLINDER_COLS; col++) {
        const slotIndex = row * CYLINDER_COLS + col;
        const angle = col * angleStep + rowStagger;
        const cardData =
          cardsRef.current[slotIndex % Math.max(1, cardsRef.current.length)] || {
            id: `slot-${slotIndex}`,
            company: 'RecruitOS',
            category: slotIndex % 2 === 0 ? 'hiring' : 'funding',
            shortLabel: 'Live Feed',
            title: 'Loading live hiring and funding updates...',
            source: 'Live',
          };

        const x = Math.sin(angle) * CYLINDER_RADIUS;
        const z = -Math.cos(angle) * CYLINDER_RADIUS;

        const anchor = new THREE.Group();
        anchor.position.set(x, baseY, z);
        // Slightly stronger inward concave facing angle for dramatic perspective wrap!
        anchor.rotation.y = -angle * 1.06;
        wallPivot.add(anchor);

        const tex = createPosterTexture(cardData, slotIndex, maxAniso);
        // Per-card material for independent opacity dimming & crisp clearcoat acrylic sheen
        const bodyMat = track(plaqueBodyMat.clone());
        const bodyMesh = new THREE.Mesh(plaqueBodyGeo, bodyMat);
        bodyMesh.userData = { slotIndex };

        const frontMat = track(
          new THREE.MeshPhysicalMaterial({
            map: tex,
            transparent: true,
            opacity: 1,
            alphaTest: 0.04,
            roughness: 0.34,
            metalness: 0.04,
            clearcoat: 0.58,
            clearcoatRoughness: 0.2,
            envMapIntensity: 0.55,
            emissive: new THREE.Color('#160A05'),
            emissiveIntensity: 0.14,
          })
        );
        const frontMesh = new THREE.Mesh(frontGeo, frontMat);
        frontMesh.position.z = CARD_DEPTH * 0.5 + 0.002;
        frontMesh.userData = { slotIndex };

        const holder = new THREE.Group();
        holder.add(bodyMesh);
        holder.add(frontMesh);
        scene.add(holder);

        cardEntries.push({
          slotIndex,
          row,
          col,
          angle,
          baseY,
          anchor,
          holder,
          mesh: frontMesh,
          bodyMesh,
          bodyMat,
          mat: frontMat,
          tex,
          card: cardData,
          opacity: 1,
          hoverBlend: 0,
          bobPhase: slotIndex * 0.67,
        });
      }
    }

    let lastCardSig = cardsRef.current
      .slice(0, TOTAL_SLOTS)
      .map((c) => c.id)
      .join('|');
    const syncCardTexturesIfNeeded = () => {
      const incoming = cardsRef.current;
      if (!incoming || incoming.length === 0) return;
      const sig = incoming
        .slice(0, TOTAL_SLOTS)
        .map((c) => c.id)
        .join('|');
      if (sig === lastCardSig) return;
      lastCardSig = sig;
      cardEntries.forEach((entry, i) => {
        const nextCard = incoming[i % incoming.length];
        entry.card = nextCard;
        const nextTex = createPosterTexture(nextCard, i, maxAniso);
        entry.tex.dispose();
        entry.tex = nextTex;
        entry.mat.map = nextTex;
        entry.mat.needsUpdate = true;
      });
    };

    // ─── CHARACTER ("Josh" with max anisotropy, proper color spaces & shadows!) ───
    const charRoot = new THREE.Group();
    charRoot.position.set(0, 0, 0.35);
    scene.add(charRoot);

    let mixer = null;
    const actions = {};
    const bones = {}; // Spine2, Neck, Head for continuous damped gaze tracking

    const finishSetupModel = (gltf, isFallback) => {
      const model = gltf.scene;

      model.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawHeight = Math.max(0.1, rawBox.max.y - rawBox.min.y);
      const targetHeight = 1.72;
      model.scale.setScalar(targetHeight / rawHeight);
      model.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(model);
      model.position.y -= scaledBox.min.y;

      model.traverse((node) => {
        if (node.isBone) {
          const shortName = node.name.replace(/^mixamorig:?/, '');
          if (shortName === 'Spine2' || shortName === 'Neck' || shortName === 'Head') {
            bones[shortName] = node;
          }
        }
        if (node.isMesh) {
          node.frustumCulled = false;
          node.castShadow = true;
          node.receiveShadow = false;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => {
            if (!m) return;
            // Apply max anisotropy & exact sRGB / Linear color spaces on all textures
            if (m.map) {
              m.map.anisotropy = maxAniso;
              m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.needsUpdate = true;
            }
            if (m.normalMap) {
              m.normalMap.anisotropy = maxAniso;
              m.normalMap.colorSpace = THREE.NoColorSpace;
              m.normalMap.needsUpdate = true;
            }
            if (m.emissiveMap) {
              m.emissiveMap.anisotropy = maxAniso;
              m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
            }

            if (isFallback) {
              if (m.name?.includes('Joints')) {
                m.color.set('#28201C');
                m.metalness = 0.36;
                m.roughness = 0.38;
              } else {
                m.color.set('#F5EAE0');
                m.metalness = 0.08;
                m.roughness = 0.44;
              }
              m.envMapIntensity = 0.7;
            } else {
              const nm = (m.name || '').toLowerCase();
              if (nm.includes('hair')) {
                m.alphaTest = 0.34;
                m.transparent = false;
                m.depthWrite = true;
                m.side = THREE.DoubleSide;
                m.metalness = 0.0;
                m.roughness = 0.58;
                m.envMapIntensity = 0.88;
              } else {
                // Fix Mixamo inverted Glossiness-as-Roughness map so skin & suit stay crisp matte-satin
                m.roughnessMap = null;
                m.metalnessMap = null;
                m.metalness = 0.04;
                m.roughness = 0.68;
                if (m.normalScale) m.normalScale.set(1.15, 1.15);
                m.envMapIntensity = 0.68;
                m.emissive = new THREE.Color('#220B03');
                m.emissiveIntensity = 0.06;
              }
            }
            m.needsUpdate = true;
          });
        }
      });

      charRoot.add(model);

      const rawClips = gltf.animations || [];
      if (rawClips.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        const idleRaw = rawClips.find((c) => c.name.toLowerCase() === 'idle') || rawClips[0];
        const hipsRef = getHipsBaseline(idleRaw);
        rawClips.forEach((raw) => {
          const fixedClip = lockHipsRootMotion(raw, hipsRef);
          actions[raw.name.toLowerCase()] = mixer.clipAction(fixedClip);
        });
        if (actions.idle) {
          actions.idle.setLoop(THREE.LoopRepeat, Infinity);
          actions.idle.setEffectiveWeight(1).play();
        }
      }

      callbacksRef.current.onLoadStatus?.({
        loading: false,
        progress: 100,
        usingFallback: isFallback,
        modelName: isFallback ? 'Xbot Fallback' : 'Josh',
        error: null,
      });
    };

    const gltfLoader = new GLTFLoader();
    callbacksRef.current.onLoadStatus?.({
      loading: true,
      progress: 0,
      usingFallback: false,
      modelName: 'Josh',
      error: null,
    });

    gltfLoader.load(
      '/models/josh.glb',
      (gltf) => finishSetupModel(gltf, false),
      (evt) => {
        if (evt.total > 0) {
          callbacksRef.current.onLoadStatus?.({
            loading: true,
            progress: Math.min(99, Math.round((evt.loaded / evt.total) * 100)),
            usingFallback: false,
            modelName: 'Josh',
            error: null,
          });
        }
      },
      (err) => {
        console.warn('Josh GLB failed to load, falling back to /character.glb:', err);
        gltfLoader.load(
          '/character.glb',
          (gltf) => finishSetupModel(gltf, true),
          undefined,
          (fallbackErr) => {
            callbacksRef.current.onLoadStatus?.({
              loading: false,
              progress: 100,
              usingFallback: true,
              modelName: 'None',
              error: fallbackErr?.message || 'Could not load 3D character',
            });
          }
        );
      }
    );

    // ─── MOTION, PARALLAX, GAZE & SPLIT-VIEW STATE ───
    const motion = {
      wallAngle: 0,
      angularVel: 0,
      targetAngle: null,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      lastPointerX: 0,
      lastPointerTime: 0,
      spinEffect: 0,
      pointerX: 0,
      pointerY: 0,
      parallaxX: 0,
      parallaxY: 0,
      gazeYaw: 0,
      gazePitch: 0,
      splitBlend: 0,
    };

    const sel = {
      selectedSlot: -1,
      hoveredSlot: -1,
      side: 1,
      glideProgress: 0,
      state: 'idle',
    };

    const notifyPhase = (phase) => callbacksRef.current.onPhaseChange?.(phase);

    const selectSlot = (slotIndex, { openModal = true, forcedSide = null } = {}) => {
      const idx = ((slotIndex % TOTAL_SLOTS) + TOTAL_SLOTS) % TOTAL_SLOTS;
      const entry = cardEntries[idx];

      const wp = new THREE.Vector3();
      entry.anchor.getWorldPosition(wp);
      sel.side = forcedSide ? (forcedSide === 'left' ? -1 : 1) : wp.x < -0.08 ? -1 : 1;
      sel.selectedSlot = idx;
      sel.glideProgress = 0;
      sel.state = 'gliding';

      const desiredAngle = -entry.angle + sel.side * 0.24;
      motion.targetAngle = motion.wallAngle + shortestAngleDiff(motion.wallAngle, desiredAngle);
      motion.angularVel = 0;

      if (activeHalo.parent) activeHalo.parent.remove(activeHalo);
      entry.holder.add(activeHalo);
      activeHaloMat.color.set(entry.card.category === 'funding' ? '#FCD34D' : '#34D399');

      callbacksRef.current.onActiveCardChange?.({
        card: entry.card,
        slotIndex: idx,
        total: TOTAL_SLOTS,
      });
      notifyPhase('approaching');

      if (openModal) {
        callbacksRef.current.onSelectCard?.(entry.card, sel.side > 0 ? 'right' : 'left');
      }
    };

    const clearSelection = () => {
      if (sel.selectedSlot === -1) return;
      sel.state = 'returning';
      motion.targetAngle = null;
      notifyPhase('idle');
    };

    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2(0, 0);
    const pickTargets = cardEntries.flatMap((c) => [c.mesh, c.bodyMesh]);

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
        const dtMs = Math.max(8, now - motion.lastPointerTime);
        if (Math.abs(e.clientX - motion.dragStartX) > 6) motion.dragMoved = true;
        const deltaAngle = (dx / Math.max(320, rect.width)) * 2.55;
        motion.wallAngle += deltaAngle;
        motion.angularVel = THREE.MathUtils.lerp(motion.angularVel, deltaAngle / (dtMs / 1000), 0.45);
        motion.lastPointerX = e.clientX;
        motion.lastPointerTime = now;
        return;
      }

      if (!activeRef.current) return;
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0) {
        const hitIdx = hits[0].object.userData.slotIndex;
        if (sel.hoveredSlot !== hitIdx) {
          sel.hoveredSlot = hitIdx;
          container.style.cursor = 'pointer';
        }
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
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0 && !modalOpenRef.current) {
        selectSlot(hits[0].object.userData.slotIndex, { openModal: true });
      } else if (hits.length > 0 && modalOpenRef.current) {
        selectSlot(hits[0].object.userData.slotIndex, { openModal: true, forcedSide: panelSideRef.current });
      } else if (modalOpenRef.current) {
        callbacksRef.current.onDismissPanel?.();
      } else if (sel.selectedSlot !== -1) {
        clearSelection();
      }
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
    const onVisibility = () => {
      pageHidden = document.hidden;
      if (!pageHidden) clock.getDelta();
    };
    document.addEventListener('visibilitychange', onVisibility);

    let frameId = 0;
    const clock = new THREE.Clock();
    const anchorWorldPos = new THREE.Vector3();
    const anchorWorldQuat = new THREE.Quaternion();
    const showcasePos = new THREE.Vector3();
    const showcaseQuat = new THREE.Quaternion();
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

    const applyGazeOffset = (bone, yaw, pitch) => {
      if (!bone || !bone.parent) return;
      if (Math.abs(yaw) < 0.0005 && Math.abs(pitch) < 0.0005) return;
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

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (pageHidden || !activeRef.current) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      syncCardTexturesIfNeeded();

      if (wasModalOpenRef.current && !modalOpenRef.current && sel.selectedSlot !== -1) {
        clearSelection();
      }
      wasModalOpenRef.current = modalOpenRef.current;

      if (commandRef.current) {
        const cmd = commandRef.current;
        commandRef.current = null;
        selectSlot(cmd.slotIndex, { openModal: Boolean(cmd.openModal) });
      }

      // ─── SMOOTH MULTI-LAYER PARALLAX ───
      motion.parallaxX = THREE.MathUtils.lerp(motion.parallaxX, motion.pointerX, Math.min(1, dt * 4.2));
      motion.parallaxY = THREE.MathUtils.lerp(motion.parallaxY, motion.pointerY, Math.min(1, dt * 4.2));
      // Layer 1: distant sky moves very gently
      skyMesh.rotation.y = motion.parallaxX * 0.06;
      skyMesh.rotation.x = motion.parallaxY * 0.025;

      // ─── 1. CYLINDER SPIN INERTIA + LAYER 2 MIDGROUND PARALLAX ───
      if (!motion.dragging) {
        if (motion.targetAngle !== null) {
          const diff = motion.targetAngle - motion.wallAngle;
          const step = diff * Math.min(1, dt * 6.5);
          motion.wallAngle += step;
          motion.angularVel = step / Math.max(0.001, dt);
          if (Math.abs(diff) < 0.004) {
            motion.wallAngle = motion.targetAngle;
            motion.targetAngle = null;
          }
        } else {
          motion.wallAngle += motion.angularVel * dt;
          motion.angularVel *= Math.pow(0.92, dt * 60);
          if (
            autoPlayRef.current &&
            !modalOpenRef.current &&
            sel.state === 'idle' &&
            Math.abs(motion.angularVel) < 0.06
          ) {
            motion.angularVel = THREE.MathUtils.lerp(motion.angularVel, 0.04, dt * 1.4);
          }
        }
      }

      wallPivot.rotation.y = motion.wallAngle;
      wallPivot.position.x = THREE.MathUtils.lerp(wallPivot.position.x, motion.parallaxX * -0.18, dt * 4.0);
      wallPivot.position.y = THREE.MathUtils.lerp(wallPivot.position.y, motion.parallaxY * -0.06, dt * 4.0);

      const speedAbs = Math.abs(motion.angularVel);
      const targetSpinFx = THREE.MathUtils.clamp((speedAbs - 0.35) / 2.2, 0, 1);
      motion.spinEffect = THREE.MathUtils.lerp(motion.spinEffect, targetSpinFx, dt * 7);
      wallPivot.rotation.z = THREE.MathUtils.clamp(motion.angularVel * 0.015, -0.04, 0.04);
      speedRingMat.opacity = motion.spinEffect * 0.3;
      speedRingGroup.rotation.y += motion.angularVel * dt * 1.8;

      // ─── 2. FLOATING ATMOSPHERIC DUST & EMBERS ───
      const pArr = pGeo.attributes.position.array;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        pArr[i * 3 + 1] += pSpeeds[i] * dt;
        pArr[i * 3] += Math.sin(elapsed * 0.65 + pPhases[i]) * 0.07 * dt;
        if (pArr[i * 3 + 1] > 4.6) pArr[i * 3 + 1] = 0.08;
      }
      pGeo.attributes.position.needsUpdate = true;
      embers.position.x = motion.parallaxX * 0.14;

      // ─── 3. SPLIT TRANSITION & LAYER 3 FOREGROUND JOSH PARALLAX ───
      const curPortrait = (container.clientWidth || 1) / (container.clientHeight || 1) < 0.85;
      const splitTarget = modalOpenRef.current ? 1 : 0;
      motion.splitBlend = THREE.MathUtils.lerp(motion.splitBlend, splitTarget, Math.min(1, dt * 5.2));
      const sideSign = modalOpenRef.current
        ? (panelSideRef.current === 'left' ? -1 : 1)
        : sel.side;

      const desiredFov = (curPortrait ? 52 : 43) + motion.spinEffect * 4.2 + motion.splitBlend * 1.4;
      if (Math.abs(camera.fov - desiredFov) > 0.04) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }

      const parallaxCharX = curPortrait ? 0 : motion.parallaxX * 0.07 * (1 - motion.splitBlend * 0.6);
      const targetCharX = (curPortrait ? 0 : -sideSign * 0.62 * motion.splitBlend) + parallaxCharX;
      const targetCharZ = 0.35 + (curPortrait ? -0.3 * motion.splitBlend : 0.14 * motion.splitBlend);
      charRoot.position.x = THREE.MathUtils.lerp(charRoot.position.x, targetCharX, Math.min(1, dt * 5.2));
      charRoot.position.z = THREE.MathUtils.lerp(charRoot.position.z, targetCharZ, Math.min(1, dt * 5.2));
      charShadow.position.set(charRoot.position.x, 0.008, charRoot.position.z);

      // Continuous idle animation — never interrupted or reset!
      if (mixer) {
        if (actions.idle && !actions.idle.isRunning()) {
          actions.idle.setEffectiveWeight(1).play();
        }
        mixer.update(dt);
      }

      const targetBodyYaw = modalOpenRef.current
        ? sideSign * 0.36
        : sel.state === 'gliding' || sel.state === 'showcasing'
          ? THREE.MathUtils.clamp(sel.side * 0.28, -0.42, 0.42)
          : THREE.MathUtils.clamp(motion.pointerX * 0.1, -0.14, 0.14);
      charRoot.rotation.y = THREE.MathUtils.lerp(charRoot.rotation.y, targetBodyYaw, Math.min(1, dt * 4.5));

      const desiredYaw = modalOpenRef.current
        ? THREE.MathUtils.clamp(sideSign * 0.18 + motion.pointerX * 0.14, -0.34, 0.34)
        : THREE.MathUtils.clamp(motion.pointerX * 0.34, -0.34, 0.34);
      const desiredPitch = modalOpenRef.current
        ? THREE.MathUtils.clamp(motion.pointerY * 0.12 + 0.02, -0.14, 0.16)
        : THREE.MathUtils.clamp(motion.pointerY * 0.16, -0.16, 0.18);

      const gazeDamp = Math.min(1, dt * 6.0);
      motion.gazeYaw = THREE.MathUtils.lerp(motion.gazeYaw, desiredYaw, gazeDamp);
      motion.gazePitch = THREE.MathUtils.lerp(motion.gazePitch, desiredPitch, gazeDamp);

      applyGazeOffset(bones.Spine2, motion.gazeYaw * 0.16, motion.gazePitch * 0.1);
      applyGazeOffset(bones.Neck, motion.gazeYaw * 0.28, motion.gazePitch * 0.28);
      applyGazeOffset(bones.Head, motion.gazeYaw * 0.48, motion.gazePitch * 0.5);

      charShadow.scale.setScalar(0.98 + Math.sin(elapsed * 1.6) * 0.025);

      // ─── 4. UPDATE BEVELED 3D PLAQUES ───
      wallPivot.updateMatrixWorld(true);

      if (sel.state === 'gliding') {
        sel.glideProgress = Math.min(1, sel.glideProgress + dt * 1.55);
        if (sel.glideProgress >= 1) {
          sel.state = 'showcasing';
          notifyPhase('selected');
        }
      } else if (sel.state === 'returning') {
        sel.glideProgress = Math.max(0, sel.glideProgress - dt * 1.9);
        if (sel.glideProgress <= 0) {
          sel.state = 'idle';
          sel.selectedSlot = -1;
          activeHaloMat.opacity = 0;
        }
      }

      const glideEase = easeOutCubic(sel.glideProgress);
      if (curPortrait) {
        showcasePos.set(0, 2.28, 1.38);
      } else {
        showcasePos.set(sel.side * 1.24, 1.48, 1.15);
      }
      showcaseQuat.setFromEuler(new THREE.Euler(0, -sel.side * (curPortrait ? 0 : 0.16), 0));

      for (let i = 0; i < cardEntries.length; i++) {
        const entry = cardEntries[i];
        const isSelected = i === sel.selectedSlot && sel.state !== 'idle';
        const isHovered = i === sel.hoveredSlot && sel.state === 'idle' && !modalOpenRef.current;

        entry.anchor.getWorldPosition(anchorWorldPos);
        entry.anchor.getWorldQuaternion(anchorWorldQuat);

        anchorWorldPos.y += Math.sin(elapsed * 0.9 + entry.bobPhase) * 0.032;
        entry.hoverBlend = THREE.MathUtils.lerp(entry.hoverBlend, isHovered ? 1 : 0, dt * 8);

        const targetOpacity = modalOpenRef.current ? (isSelected ? 0.52 : 0.28) : 1.0;
        entry.opacity = THREE.MathUtils.lerp(entry.opacity, targetOpacity, dt * 6);
        entry.mat.opacity = entry.opacity;
        entry.mat.depthWrite = entry.opacity > 0.9;
        entry.bodyMat.opacity = entry.opacity;
        entry.bodyMat.depthWrite = entry.opacity > 0.9;

        if (isSelected && !modalOpenRef.current) {
          entry.holder.position.lerpVectors(anchorWorldPos, showcasePos, glideEase);
          entry.holder.position.z += Math.sin(glideEase * Math.PI) * 0.42;
          lookTargetQuat.copy(anchorWorldQuat).slerp(showcaseQuat, glideEase);
          entry.holder.quaternion.copy(lookTargetQuat);
          entry.holder.scale.setScalar(
            THREE.MathUtils.lerp(curPortrait ? 0.86 : 1.0, curPortrait ? 0.94 : 1.14, glideEase)
          );
          entry.mat.emissiveIntensity = 0.22 + glideEase * 0.16;
          activeHaloMat.opacity = 0.86 * glideEase;
        } else {
          if (entry.hoverBlend > 0.01) {
            cardNormal.set(0, 0, 1).applyQuaternion(anchorWorldQuat);
            anchorWorldPos.addScaledVector(cardNormal, entry.hoverBlend * 0.24);
          }
          entry.holder.position.copy(anchorWorldPos);
          entry.holder.quaternion.copy(anchorWorldQuat);
          const baseScale = curPortrait ? 0.84 : 1.0;
          entry.holder.scale.setScalar(baseScale + entry.hoverBlend * 0.07);
          entry.mat.emissiveIntensity = 0.14 + entry.hoverBlend * 0.18;
          if (isSelected && modalOpenRef.current) activeHaloMat.opacity = 0.42;
          const visible = anchorWorldPos.z < camera.position.z - 0.85;
          entry.holder.visible = visible;
        }
      }

      if (sel.selectedSlot === -1) activeHaloMat.opacity = 0;

      // Subtle camera parallax framing the foreground character & concave wall
      const targetCamX = motion.parallaxX * (curPortrait ? 0.08 : 0.22) * (1 - motion.splitBlend * 0.65);
      const targetCamY = (curPortrait ? 1.56 : 1.5) + motion.parallaxY * 0.08;
      const targetCamZ = (curPortrait ? 5.15 : 4.25) + motion.splitBlend * (curPortrait ? 0.28 : 0.3);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 3.2);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 3.2);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 3.6);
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
      cardEntries.forEach((e) => e.tex.dispose());
      disposables.forEach((d) => d?.dispose?.());
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none ${className}`}
      aria-label="Interactive 3D Josh character with beveled 3D hiring and funding plaque wall"
    />
  );
}
