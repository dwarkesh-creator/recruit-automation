import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// High-contrast editorial poster palettes (drawn once into crisp GPU CanvasTextures)
const POSTER_PALETTES = [
  { c1: '#1E40AF', c2: '#0B1120', ink: '#FFFFFF', accent: '#93C5FD', light: false },
  { c1: '#FFFBF2', c2: '#EDE3D0', ink: '#16110E', accent: '#C2410C', light: true },
  { c1: '#111827', c2: '#030712', ink: '#FFFFFF', accent: '#FB923C', light: false },
  { c1: '#047857', c2: '#022C22', ink: '#FFFFFF', accent: '#A7F3D0', light: false },
  { c1: '#6D28D9', c2: '#1E1B4B', ink: '#FFFFFF', accent: '#DDD6FE', light: false },
  { c1: '#BE123C', c2: '#2D0611', ink: '#FFFFFF', accent: '#FECDD3', light: false },
  { c1: '#0369A1', c2: '#082F49', ink: '#FFFFFF', accent: '#BAE6FD', light: false },
  { c1: '#F4EFE6', c2: '#DFD6C7', ink: '#1C1917', accent: '#047857', light: true },
];

const CYLINDER_COLS = 10; // 10 cards per row × 3 rows = 30 curved wall cards!
const CYLINDER_ROWS = 3;
const TOTAL_SLOTS = CYLINDER_COLS * CYLINDER_ROWS;
const CYLINDER_RADIUS = 4.45;
const CYLINDER_CENTER_Z = 1.65; // curves dramatically behind and around Josh (at z=0.35)
const ROW_HEIGHTS = [0.74, 1.72, 2.7];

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

// Render crisp high-contrast editorial hiring/funding poster onto a GPU CanvasTexture
function createPosterTexture(card, index) {
  const W = 512;
  const H = 312;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const pal = POSTER_PALETTES[index % POSTER_PALETTES.length];
  const isFunding = card.category === 'funding';

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, pal.c1);
  grad.addColorStop(1, pal.c2);
  drawRoundedRect(ctx, 0, 0, W, H, 22);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, 0, 0, W, H, 22);
  ctx.clip();

  // Subtle architectural graphic accent inside card
  ctx.globalAlpha = pal.light ? 0.13 : 0.18;
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  if (index % 3 === 0) {
    ctx.beginPath();
    ctx.arc(W * 0.86, H * 0.56, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W * 0.86, H * 0.56, 152, 0, Math.PI * 2);
    ctx.stroke();
  } else if (index % 3 === 1) {
    for (let i = 0; i < 6; i++) {
      const bh = 36 + i * 24;
      ctx.fillRect(W - 144 + i * 20, H - bh - 44, 12, bh);
    }
  } else {
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.14, 168, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Soft top sheen for crisp contrast against bright orange backdrop
  const sheen = ctx.createLinearGradient(0, 0, 0, H * 0.44);
  sheen.addColorStop(0, pal.light ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.16)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H * 0.44);

  // Category pill
  drawRoundedRect(ctx, 26, 24, 114, 30, 15);
  ctx.fillStyle = pal.light ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.44)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(44, 39, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = isFunding
    ? pal.light ? '#EA580C' : '#FCD34D'
    : pal.light ? '#059669' : '#34D399';
  ctx.fill();
  ctx.font = '700 12.5px "JetBrains Mono", monospace';
  ctx.fillStyle = isFunding
    ? pal.light ? '#9A3412' : '#FDE68A'
    : pal.light ? '#065F46' : '#A7F3D0';
  ctx.fillText(isFunding ? 'FUNDING' : 'HIRING', 56, 43.5);

  // Index / source top-right
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.62)' : 'rgba(255,255,255,0.72)';
  const srcText = (card.source || 'Live').slice(0, 16);
  ctx.fillText(srcText, W - 26, 43.5);
  ctx.textAlign = 'left';

  // Company headline (bold, legible even from far side of cylinder)
  ctx.font = '800 48px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.fillStyle = pal.ink;
  ctx.fillText((card.company || 'Tech Team').slice(0, 13), 26, 152);

  // Short factual stat (e.g. "$5M Seed", "12 Open Roles")
  ctx.font = 'italic 500 33px "Instrument Serif", Georgia, serif';
  ctx.fillStyle = pal.accent;
  ctx.fillText((card.shortLabel || 'Live Update').slice(0, 22), 26, 198);

  // Divider
  ctx.strokeStyle = pal.light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(26, 240);
  ctx.lineTo(W - 26, 240);
  ctx.stroke();

  // Bottom snippet + arrow
  ctx.font = '500 16px Inter, sans-serif';
  ctx.fillStyle = pal.light ? 'rgba(20,20,20,0.78)' : 'rgba(255,255,255,0.84)';
  const rawTitle = card.title || '';
  ctx.fillText(rawTitle.slice(0, 35) + (rawTitle.length > 35 ? '…' : ''), 26, 274);

  ctx.textAlign = 'right';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = pal.ink;
  ctx.fillText('→', W - 26, 274);
  ctx.textAlign = 'left';

  ctx.restore();

  // Crisp edge rim
  drawRoundedRect(ctx, 1.5, 1.5, W - 3, H - 3, 21);
  ctx.strokeStyle = pal.light ? 'rgba(20,20,20,0.22)' : 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Warm luminous Martian terracotta sand texture for the 3D sculpted terrain
function createTerrainTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Rich bright burnt-orange base (no muddy dark tones!)
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#EA6D28');
  bg.addColorStop(0.5, '#D95416');
  bg.addColorStop(1, '#F28B3C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal wind-carved sand ripples
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 204, 150, 0.16)' : 'rgba(130, 36, 8, 0.13)';
    ctx.lineWidth = 3 + (i % 4) * 2;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 24) {
      const wave = Math.sin((x / size) * Math.PI * 2 + i * 0.65) * 6;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 2400; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,220,175,0.18)' : 'rgba(120,30,6,0.14)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.needsUpdate = true;
  return tex;
}

// Soft rounded highlight frame canvas texture (reused on the single active card only)
function createHighlightGlowTexture() {
  const W = 256;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  drawRoundedRect(ctx, 8, 8, W - 16, H - 16, 18);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 7;
  ctx.shadowColor = '#FFFFFF';
  ctx.shadowBlur = 14;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Remove horizontal root-motion drift (X/Z) on Mixamo Hips track while preserving subtle Y bounce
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
      vals[i] = rx; // lock X so feet never slide laterally
      const dy = THREE.MathUtils.clamp(vals[i + 1] - baseY, -0.025, 0.025);
      vals[i + 1] = ry + dy;
      vals[i + 2] = rz; // lock Z so feet never drift forward/back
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
 * InteractiveWorld3D — Josh Character + 3-Row Curved Cylinder Wall.
 */
export default function InteractiveWorld3D({
  cards = [],
  active = true,
  autoPlay = true,
  modalOpen = false,
  panelSide = 'right', // 'left' | 'right' — Josh shifts opposite the open detail panel!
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
    const fogColor = new THREE.Color('#D95B1C');
    scene.background = fogColor;
    scene.fog = new THREE.FogExp2('#D95B1C', 0.062);

    const baseFov = isPortrait ? 52 : 44;
    const camera = new THREE.PerspectiveCamera(baseFov, width / height, 0.1, 45);
    camera.position.set(0, isPortrait ? 1.56 : 1.52, isPortrait ? 5.15 : 4.25);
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables = [];
    const track = (d) => {
      disposables.push(d);
      return d;
    };

    // ─── WARM SUNSET SKY DOME ───
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const skCtx = skyCanvas.getContext('2d');
    const skGrad = skCtx.createLinearGradient(0, 0, 0, 256);
    skGrad.addColorStop(0.0, '#7B2B0E');
    skGrad.addColorStop(0.32, '#C84C17');
    skGrad.addColorStop(0.56, '#F27D2C');
    skGrad.addColorStop(0.75, '#E4641F');
    skGrad.addColorStop(1.0, '#B94212');
    skCtx.fillStyle = skGrad;
    skCtx.fillRect(0, 0, 16, 256);
    const skyTex = track(new THREE.CanvasTexture(skyCanvas));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = track(new THREE.SphereGeometry(28, 24, 16));
    const skyMat = track(
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // ─── WARM BRIGHT STUDIO + RIM LIGHTING ───
    scene.add(new THREE.HemisphereLight('#FFEBD6', '#E06824', 1.45));

    const keyLight = new THREE.DirectionalLight('#FFF1E0', 2.25);
    keyLight.position.set(-2.4, 4.4, 4.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFAA4D', 3.2);
    rimLight.position.set(2.8, 2.9, -3.2);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#D8E6FF', 0.62);
    fillLight.position.set(3.2, 1.8, 2.8);
    scene.add(fillLight);

    // ─── SCULPTED WARM BRIGHT ORANGE TERRAIN ───
    const terrainTex = track(createTerrainTexture());
    const terrainGeo = track(new THREE.PlaneGeometry(34, 28, 44, 34));
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const distFromPad = Math.hypot(x, z - 0.35);
      const mask = THREE.MathUtils.smoothstep(distFromPad, 1.25, 4.8);
      const dunes =
        Math.sin(x * 0.42 + 0.8) * Math.cos(z * 0.38) * 0.48 +
        Math.sin(x * 0.95 - z * 0.65) * 0.16 +
        Math.max(0, (-z - 3.6) * 0.18);
      posAttr.setY(i, dunes * mask - 0.005);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = track(
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        color: '#F48C42',
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.y = 0;
    scene.add(terrain);

    // Soft contact shadow disc
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    sg.addColorStop(0, 'rgba(65, 20, 4, 0.62)');
    sg.addColorStop(0.5, 'rgba(85, 26, 6, 0.28)');
    sg.addColorStop(1, 'rgba(120, 40, 10, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const charShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.18, 0.88)),
      track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
    );
    charShadow.rotation.x = -Math.PI / 2;
    charShadow.position.set(0, 0.008, 0.35);
    scene.add(charShadow);

    // Speed arc rings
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

    // ─── 3-ROW CURVED CYLINDER WALL ───
    const wallPivot = new THREE.Group();
    wallPivot.position.set(0, 0, CYLINDER_CENTER_Z);
    scene.add(wallPivot);

    const cardGeo = track(new THREE.PlaneGeometry(1.56, 0.95));
    const glowGeo = track(new THREE.PlaneGeometry(1.68, 1.07));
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
    activeHalo.position.z = -0.015;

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
        anchor.rotation.y = -angle;
        wallPivot.add(anchor);

        const tex = createPosterTexture(cardData, slotIndex);
        const mat = track(
          new THREE.MeshStandardMaterial({
            map: tex,
            transparent: true,
            opacity: 1,
            roughness: 0.42,
            metalness: 0.05,
            emissive: new THREE.Color('#221108'),
            emissiveIntensity: 0.14,
            side: THREE.DoubleSide,
          })
        );
        const mesh = new THREE.Mesh(cardGeo, mat);
        mesh.userData = { slotIndex };

        const holder = new THREE.Group();
        holder.add(mesh);
        scene.add(holder);

        cardEntries.push({
          slotIndex,
          row,
          col,
          angle,
          baseY,
          anchor,
          holder,
          mesh,
          mat,
          tex,
          card: cardData,
          opacity: 1,
          selectBlend: 0,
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
        const nextTex = createPosterTexture(nextCard, i);
        entry.tex.dispose();
        entry.tex = nextTex;
        entry.mat.map = nextTex;
        entry.mat.needsUpdate = true;
      });
    };

    // ─── CHARACTER ("Josh" via optimized /models/josh.glb, fallback /character.glb) ───
    const charRoot = new THREE.Group();
    charRoot.position.set(0, 0, 0.35);
    scene.add(charRoot);

    let mixer = null;
    let usingFallback = false;
    const actions = {};
    const bones = {}; // spine2, neck, head for cursor-following gaze tracking
    let currentAnim = 'idle';
    let turnState = {
      active: false,
      name: null,
      phase: 'none',
      holdTimer: 0,
      maxTime: 0.42,
    };

    const startTurn = (clipName, fraction = 0.46) => {
      if (!mixer || !actions[clipName]) return;
      const act = actions[clipName];
      const idleAct = actions.idle;
      const clipDur = act.getClip().duration || 1.0;

      Object.entries(actions).forEach(([k, a]) => {
        if (k !== clipName && k !== 'idle') a.fadeOut(0.24);
      });

      turnState = {
        active: true,
        name: clipName,
        phase: 'in',
        holdTimer: 0,
        maxTime: Math.min(clipDur * fraction, 0.52),
      };

      act.stop();
      act.reset();
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.timeScale = 1.05;
      act.enabled = true;
      act.setEffectiveWeight(1);
      act.fadeIn(0.26).play();
      if (idleAct) idleAct.fadeOut(0.26);
      currentAnim = clipName;
    };

    const returnToIdle = () => {
      if (!mixer || !actions.idle) return;
      if (turnState.active && turnState.phase !== 'out') {
        const act = actions[turnState.name];
        if (act) {
          act.paused = false;
          act.timeScale = -1.25;
          turnState.phase = 'out';
          return;
        }
      }
      if (currentAnim !== 'idle') {
        const prev = actions[currentAnim];
        const idleAct = actions.idle;
        idleAct.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.32).play();
        if (prev) prev.fadeOut(0.32);
        currentAnim = 'idle';
      }
      turnState.active = false;
      turnState.phase = 'none';
    };

    const finishSetupModel = (gltf, isFallback) => {
      usingFallback = isFallback;
      const model = gltf.scene;

      model.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawHeight = Math.max(0.1, rawBox.max.y - rawBox.min.y);
      const targetHeight = 1.72;
      const scaleFactor = targetHeight / rawHeight;
      model.scale.setScalar(scaleFactor);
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
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => {
            if (!m) return;
            if (isFallback) {
              if (m.name?.includes('Joints')) {
                m.color.set('#28201C');
                m.metalness = 0.32;
                m.roughness = 0.4;
              } else {
                m.color.set('#F5EAE0');
                m.metalness = 0.08;
                m.roughness = 0.48;
              }
            } else {
              const nm = (m.name || '').toLowerCase();
              if (nm.includes('hair')) {
                m.alphaTest = 0.34;
                m.transparent = false;
                m.depthWrite = true;
                m.side = THREE.DoubleSide;
                m.metalness = 0.0;
                m.roughness = 0.72;
              } else {
                m.roughnessMap = null;
                m.metalnessMap = null;
                m.metalness = 0.0;
                m.roughness = 0.76;
                m.emissive = new THREE.Color('#2B1005');
                m.emissiveIntensity = 0.08;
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
          const key = raw.name.toLowerCase();
          const fixedClip = lockHipsRootMotion(raw, hipsRef);
          const action = mixer.clipAction(fixedClip);
          actions[key] = action;
        });

        if (actions.idle) {
          actions.idle.setLoop(THREE.LoopRepeat, Infinity);
          actions.idle.play();
          currentAnim = 'idle';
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
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          callbacksRef.current.onLoadStatus?.({
            loading: true,
            progress: pct,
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

    const motion = {
      wallAngle: 0,
      angularVel: 0,
      targetAngle: null,
      idleDriftDir: 1,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      lastPointerX: 0,
      lastPointerTime: 0,
      spinEffect: 0,
      pointerX: 0,
      pointerY: 0,
      // Smoothly damped cursor/panel gaze state (no jitter!)
      gazeYaw: 0,
      gazePitch: 0,
      splitBlend: 0, // 0 = centered default, 1 = side-by-side split view
    };

    const sel = {
      selectedSlot: -1,
      hoveredSlot: -1,
      side: 1, // +1 = detail panel on RIGHT (Josh shifts LEFT), -1 = panel on LEFT (Josh shifts RIGHT)
      glideProgress: 0,
      pendingOpen: false,
      state: 'idle',
    };

    const notifyPhase = (phase) => callbacksRef.current.onPhaseChange?.(phase);

    const selectSlot = (slotIndex, { openModal = true, forcedSide = null } = {}) => {
      const idx = ((slotIndex % TOTAL_SLOTS) + TOTAL_SLOTS) % TOTAL_SLOTS;
      const entry = cardEntries[idx];

      const wp = new THREE.Vector3();
      entry.anchor.getWorldPosition(wp);
      // Place the detail panel on the side the card was clicked (or forced side), Josh shifts OPPOSITE!
      sel.side = forcedSide ? (forcedSide === 'left' ? -1 : 1) : wp.x < -0.08 ? -1 : 1;
      sel.selectedSlot = idx;
      sel.glideProgress = 0;
      sel.pendingOpen = openModal;
      sel.state = 'gliding';

      // Align cylinder smoothly to bring card gracefully toward focus
      const desiredAngle = -entry.angle + sel.side * 0.25;
      motion.targetAngle = motion.wallAngle + shortestAngleDiff(motion.wallAngle, desiredAngle);
      motion.angularVel = 0;

      if (activeHalo.parent) activeHalo.parent.remove(activeHalo);
      entry.holder.add(activeHalo);
      activeHaloMat.color.set(entry.card.category === 'funding' ? '#FCD34D' : '#34D399');

      // Josh faces subtly toward the open detail panel (viewer-RIGHT = turn_left, viewer-LEFT = turn_right)
      if (!usingFallback) {
        startTurn(sel.side > 0 ? 'turn_left' : 'turn_right', 0.42);
      } else {
        startTurn('idle');
      }

      callbacksRef.current.onActiveCardChange?.({
        card: entry.card,
        slotIndex: idx,
        total: TOTAL_SLOTS,
      });
      notifyPhase('approaching');

      // Trigger side-by-side split transition right away so Josh slides opposite as panel enters!
      if (openModal) {
        sel.pendingOpen = false;
        callbacksRef.current.onSelectCard?.(entry.card, sel.side > 0 ? 'right' : 'left');
      }
    };

    const clearSelection = () => {
      if (sel.selectedSlot === -1) return;
      sel.state = 'returning';
      sel.pendingOpen = false;
      motion.targetAngle = null;
      returnToIdle();
      notifyPhase('idle');
    };

    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2(0, 0);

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
        if (Math.abs(e.clientX - motion.dragStartX) > 6) {
          motion.dragMoved = true;
        }
        const deltaAngle = (dx / Math.max(320, rect.width)) * 2.55;
        motion.wallAngle += deltaAngle;
        motion.angularVel = THREE.MathUtils.lerp(
          motion.angularVel,
          deltaAngle / (dtMs / 1000),
          0.45
        );
        motion.lastPointerX = e.clientX;
        motion.lastPointerTime = now;
        return;
      }

      if (!activeRef.current) return;
      raycaster.setFromCamera(mouseNDC, camera);
      const hits = raycaster.intersectObjects(
        cardEntries.map((c) => c.mesh),
        false
      );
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
      const hits = raycaster.intersectObjects(
        cardEntries.map((c) => c.mesh),
        false
      );
      if (hits.length > 0 && !modalOpenRef.current) {
        const hitIdx = hits[0].object.userData.slotIndex;
        selectSlot(hitIdx, { openModal: true });
      } else if (hits.length > 0 && modalOpenRef.current) {
        // Clicking another card while panel is open smoothly switches to it!
        const hitIdx = hits[0].object.userData.slotIndex;
        selectSlot(hitIdx, { openModal: true, forcedSide: panelSideRef.current });
      } else if (modalOpenRef.current) {
        // Clicking outside on empty 3D space dismisses the split panel cleanly!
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
      camera.fov = portrait ? 52 : 44;
      camera.position.z = portrait ? 5.15 : 4.25;
      camera.position.y = portrait ? 1.56 : 1.52;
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
    const axisX = new THREE.Vector3(1, 0, 0);
    const boneWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const deltaWorldQ = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();
    const qPitch = new THREE.Quaternion();

    // Helper: apply natural world-space yaw/pitch offset onto a Mixamo bone AFTER mixer.update!
    const applyGazeOffset = (bone, yaw, pitch) => {
      if (!bone || !bone.parent) return;
      if (Math.abs(yaw) < 0.0005 && Math.abs(pitch) < 0.0005) return;
      qYaw.setFromAxisAngle(axisY, yaw);
      qPitch.setFromAxisAngle(axisX, -pitch); // -pitch tilts +Z forward gaze UP toward +Y!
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
          const damp = Math.pow(0.92, dt * 60);
          motion.angularVel *= damp;

          const isIdleSpin =
            autoPlayRef.current &&
            !modalOpenRef.current &&
            sel.state === 'idle' &&
            Math.abs(motion.angularVel) < 0.06;
          if (isIdleSpin) {
            const driftTarget = 0.042 * motion.idleDriftDir;
            motion.angularVel = THREE.MathUtils.lerp(motion.angularVel, driftTarget, dt * 1.4);
          }
        }
      }

      wallPivot.rotation.y = motion.wallAngle;

      const speedAbs = Math.abs(motion.angularVel);
      const targetSpinFx = THREE.MathUtils.clamp((speedAbs - 0.35) / 2.2, 0, 1);
      motion.spinEffect = THREE.MathUtils.lerp(motion.spinEffect, targetSpinFx, dt * 7);
      wallPivot.rotation.z = THREE.MathUtils.clamp(motion.angularVel * 0.015, -0.045, 0.045);
      speedRingMat.opacity = motion.spinEffect * 0.34;
      speedRingGroup.rotation.y += motion.angularVel * dt * 1.8;

      const curPortrait = (container.clientWidth || 1) / (container.clientHeight || 1) < 0.85;
      // Smoothly blend split-view transition (0 = centered hero, 1 = Josh shifted opposite detail panel!)
      const splitTarget = modalOpenRef.current ? 1 : 0;
      motion.splitBlend = THREE.MathUtils.lerp(motion.splitBlend, splitTarget, Math.min(1, dt * 5.2));
      const sideSign = modalOpenRef.current
        ? (panelSideRef.current === 'left' ? -1 : 1)
        : sel.side;

      const desiredFov = (curPortrait ? 52 : 44) + motion.spinEffect * 4.8 + motion.splitBlend * 2.2;
      if (Math.abs(camera.fov - desiredFov) > 0.04) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }

      // Shift Josh smoothly to the side opposite the open detail panel (and keep grounded!)
      const targetCharX = curPortrait ? 0 : -sideSign * 1.18 * motion.splitBlend;
      const targetCharZ = 0.35 + (curPortrait ? -0.35 * motion.splitBlend : 0.25 * motion.splitBlend);
      charRoot.position.x = THREE.MathUtils.lerp(charRoot.position.x, targetCharX, Math.min(1, dt * 5.5));
      charRoot.position.z = THREE.MathUtils.lerp(charRoot.position.z, targetCharZ, Math.min(1, dt * 5.5));
      charShadow.position.set(charRoot.position.x, 0.008, charRoot.position.z);

      if (mixer) {
        mixer.update(dt);
        if (turnState.active && actions[turnState.name]) {
          const act = actions[turnState.name];
          if (turnState.phase === 'in' && act.time >= turnState.maxTime) {
            act.time = turnState.maxTime;
            act.paused = true;
            turnState.phase = 'hold';
            turnState.holdTimer = 0;
          } else if (turnState.phase === 'hold') {
            turnState.holdTimer += dt;
            // Hold pose while panel is open; auto-relax only for quick Prev/Next previews!
            if (sel.state === 'showcasing' && !modalOpenRef.current && turnState.holdTimer > 2.2) {
              returnToIdle();
            }
          } else if (turnState.phase === 'out' && act.time <= 0.02) {
            act.stop();
            act.paused = false;
            act.timeScale = 1;
            if (actions.idle) {
              actions.idle.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.28).play();
            }
            currentAnim = 'idle';
            turnState.active = false;
            turnState.phase = 'none';
          }
        }
      }

      if (usingFallback) {
        const targetYaw = modalOpenRef.current
          ? sideSign * 0.36
          : sel.state === 'gliding' || sel.state === 'showcasing'
            ? sel.side * 0.42
            : 0;
        charRoot.rotation.y = THREE.MathUtils.lerp(charRoot.rotation.y, targetYaw, dt * 4.5);
      } else {
        // Gentle torso orientation toward the open detail panel or mouse pointer
        const baseYaw = modalOpenRef.current ? sideSign * 0.14 : motion.pointerX * 0.06;
        charRoot.rotation.y = THREE.MathUtils.lerp(charRoot.rotation.y, baseYaw, dt * 2.8);
      }

      // ─── CURSOR-FOLLOWING GAZE TRACKING (Spine2 -> Neck -> Head layered, clamped & damped!) ───
      // Note: Mixamo Ch23 Josh has no separate eye bones, so we track via hierarchical neck/head/spine2.
      const cursorYawTarget = THREE.MathUtils.clamp(motion.pointerX * 0.44, -0.44, 0.44);
      const cursorPitchTarget = THREE.MathUtils.clamp(motion.pointerY * 0.24, -0.22, 0.26);
      // When detail panel is open, softly bias gaze toward the panel while still tracking cursor!
      const panelBiasYaw = sideSign * 0.22;
      const desiredYaw = modalOpenRef.current
        ? THREE.MathUtils.clamp(panelBiasYaw + motion.pointerX * 0.24, -0.46, 0.46)
        : cursorYawTarget;
      const desiredPitch = modalOpenRef.current
        ? THREE.MathUtils.clamp(motion.pointerY * 0.18 + 0.02, -0.2, 0.22)
        : cursorPitchTarget;

      const gazeDamp = Math.min(1, dt * 6.5);
      motion.gazeYaw = THREE.MathUtils.lerp(motion.gazeYaw, desiredYaw, gazeDamp);
      motion.gazePitch = THREE.MathUtils.lerp(motion.gazePitch, desiredPitch, gazeDamp);

      applyGazeOffset(bones.Spine2, motion.gazeYaw * 0.18, motion.gazePitch * 0.12);
      applyGazeOffset(bones.Neck, motion.gazeYaw * 0.32, motion.gazePitch * 0.32);
      applyGazeOffset(bones.Head, motion.gazeYaw * 0.56, motion.gazePitch * 0.58);

      charShadow.scale.setScalar(0.98 + Math.sin(elapsed * 1.6) * 0.025);

      wallPivot.updateMatrixWorld(true);

      if (sel.state === 'gliding') {
        sel.glideProgress = Math.min(1, sel.glideProgress + dt * 1.55);
        if (sel.glideProgress >= 1) {
          sel.state = 'showcasing';
          notifyPhase('selected');
          if (sel.pendingOpen && sel.selectedSlot !== -1) {
            sel.pendingOpen = false;
            callbacksRef.current.onSelectCard?.(cardEntries[sel.selectedSlot].card);
          }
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

        const bob = Math.sin(elapsed * 0.9 + entry.bobPhase) * 0.032;
        anchorWorldPos.y += bob;

        const targetHover = isHovered ? 1 : 0;
        entry.hoverBlend = THREE.MathUtils.lerp(entry.hoverBlend, targetHover, dt * 8);

        // Smoothly fade background wall cards subtly during split-view so Josh & detail panel lead!
        const targetOpacity = modalOpenRef.current
          ? (isSelected ? 0.52 : 0.28)
          : isSelected
            ? 1.0
            : 1.0;
        entry.opacity = THREE.MathUtils.lerp(entry.opacity, targetOpacity, dt * 6);
        entry.mat.opacity = entry.opacity;
        entry.mat.depthWrite = entry.opacity > 0.9;

        if (isSelected && !modalOpenRef.current) {
          entry.holder.position.lerpVectors(anchorWorldPos, showcasePos, glideEase);
          entry.holder.position.z += Math.sin(glideEase * Math.PI) * 0.42;
          lookTargetQuat.copy(anchorWorldQuat).slerp(showcaseQuat, glideEase);
          entry.holder.quaternion.copy(lookTargetQuat);
          const s = THREE.MathUtils.lerp(curPortrait ? 0.86 : 1.0, curPortrait ? 0.94 : 1.14, glideEase);
          entry.holder.scale.setScalar(s);
          entry.mat.emissiveIntensity = 0.24 + glideEase * 0.18;
          activeHaloMat.opacity = 0.82 * glideEase;
        } else {
          if (entry.hoverBlend > 0.01) {
            cardNormal.set(0, 0, 1).applyQuaternion(anchorWorldQuat);
            anchorWorldPos.addScaledVector(cardNormal, entry.hoverBlend * 0.22);
          }
          entry.holder.position.copy(anchorWorldPos);
          entry.holder.quaternion.copy(anchorWorldQuat);
          const baseScale = curPortrait ? 0.84 : 1.0;
          entry.holder.scale.setScalar(baseScale + entry.hoverBlend * 0.07);
          entry.mat.emissiveIntensity = 0.14 + entry.hoverBlend * 0.2;
          if (isSelected && modalOpenRef.current) {
            activeHaloMat.opacity = 0.42;
          }

          const tooCloseBehindCam = anchorWorldPos.z > camera.position.z - 0.85;
          entry.mesh.visible = !tooCloseBehindCam;
        }
      }

      if (sel.selectedSlot === -1) {
        activeHaloMat.opacity = 0;
      }

      // Gently pull camera slightly back during split view so Josh & ambient wall frame cleanly
      const targetCamX = motion.pointerX * (curPortrait ? 0.08 : 0.22) * (1 - motion.splitBlend * 0.55);
      const targetCamY = (curPortrait ? 1.56 : 1.52) + motion.pointerY * 0.1;
      const targetCamZ = (curPortrait ? 5.15 : 4.25) + motion.splitBlend * (curPortrait ? 0.35 : 0.48);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 3.2);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 3.2);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 3.6);
      camera.lookAt(0, curPortrait ? 1.38 : 1.34, -0.5);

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
      aria-label="Interactive 3D Josh character with 3-row curved hiring and funding card wall"
    />
  );
}
