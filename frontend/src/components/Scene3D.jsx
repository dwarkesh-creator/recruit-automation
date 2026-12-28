import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Lightweight, silky 60fps AICM-inspired 3D hero sculpture.
 * Uses pure GPU-friendly MeshStandardMaterial/MeshPhysicalMaterial WITHOUT
 * expensive transmission double-render passes or full-scene blur shaders.
 */
export default function Scene3D({ interactive = true, className = '' }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
    camera.position.set(0, 0.2, 6.2);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Crisp multi-point studio lighting (zero PMREM/transmission overhead!)
    scene.add(new THREE.AmbientLight('#8E84B8', 0.9));

    const key = new THREE.DirectionalLight('#FCE6E0', 2.4);
    key.position.set(-4.5, 5, 5.5);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#C78FF2', 2.8);
    rim.position.set(5, 3, -3.5);
    scene.add(rim);

    const fill = new THREE.PointLight('#98A1C2', 2.4, 16);
    fill.position.set(3.5, -2.5, 4);
    scene.add(fill);

    const coreLight = new THREE.PointLight('#B072EA', 3.2, 8);
    coreLight.position.set(0, 0, 0.5);
    scene.add(coreLight);

    const disposables = [];
    const track = (x) => {
      disposables.push(x);
      return x;
    };

    // Fast, silky glass-like materials (alpha opacity instead of double-pass transmission!)
    const shellMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#E6D6F7',
        metalness: 0.15,
        roughness: 0.12,
        transparent: true,
        opacity: 0.24,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        depthWrite: false,
      })
    );

    const darkGlassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#2B243E',
        metalness: 0.28,
        roughness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      })
    );

    const orchidMat = track(
      new THREE.MeshStandardMaterial({
        color: '#A069C9',
        metalness: 0.65,
        roughness: 0.18,
        emissive: '#4D2B73',
        emissiveIntensity: 0.4,
      })
    );

    const blushMat = track(
      new THREE.MeshStandardMaterial({
        color: '#ECD6CD',
        metalness: 0.15,
        roughness: 0.26,
      })
    );

    const lilacMat = track(
      new THREE.MeshStandardMaterial({
        color: '#D3AAD7',
        metalness: 0.28,
        roughness: 0.24,
      })
    );

    const deepVioletMat = track(
      new THREE.MeshStandardMaterial({
        color: '#52477D',
        metalness: 0.45,
        roughness: 0.22,
      })
    );

    const chromeMat = track(
      new THREE.MeshStandardMaterial({
        color: '#C2CBE6',
        metalness: 0.85,
        roughness: 0.18,
      })
    );

    const emeraldMat = track(
      new THREE.MeshStandardMaterial({
        color: '#6EE7B7',
        metalness: 0.1,
        roughness: 0.2,
        emissive: '#10B981',
        emissiveIntensity: 0.55,
      })
    );

    const root = new THREE.Group();
    scene.add(root);

    const core = new THREE.Group();
    root.add(core);

    // Outer translucent crystal shell
    core.add(new THREE.Mesh(track(new THREE.SphereGeometry(1.12, 36, 36)), shellMat));

    // Inner faceted orchid gem
    const innerGem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.62, 1)), orchidMat);
    core.add(innerGem);

    // Clean orbital rings
    const ringA = new THREE.Mesh(track(new THREE.TorusGeometry(1.56, 0.052, 18, 96)), chromeMat);
    ringA.rotation.set(Math.PI / 2.6, 0.38, 0);
    core.add(ringA);

    const ringB = new THREE.Mesh(track(new THREE.TorusGeometry(1.88, 0.025, 14, 96)), lilacMat);
    ringB.rotation.set(-Math.PI / 2.9, -0.5, 0);
    core.add(ringB);

    // Delicate blush swirl
    const swirl = new THREE.Mesh(
      track(new THREE.TorusKnotGeometry(1.04, 0.028, 100, 14, 2, 3)),
      blushMat
    );
    swirl.rotation.x = 0.5;
    core.add(swirl);

    // Floating rounded glass UI match cards
    const makeCard = (primary) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        track(new RoundedBoxGeometry(1.16, 0.76, 0.085, 3, 0.055)),
        primary ? darkGlassMat : blushMat
      );
      g.add(body);

      const badge = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.085, 18, 18)),
        primary ? orchidMat : deepVioletMat
      );
      badge.position.set(-0.36, 0.14, 0.06);
      g.add(badge);

      if (primary) {
        const ok = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 14, 14)), emeraldMat);
        ok.position.set(0.42, 0.2, 0.062);
        g.add(ok);
      }

      const b1 = new THREE.Mesh(
        track(new RoundedBoxGeometry(0.55, 0.07, 0.028, 2, 0.015)),
        primary ? blushMat : deepVioletMat
      );
      b1.position.set(0.08, 0.14, 0.054);
      g.add(b1);

      const b2 = new THREE.Mesh(
        track(new RoundedBoxGeometry(0.75, 0.048, 0.024, 2, 0.012)),
        primary ? lilacMat : orchidMat
      );
      b2.position.set(-0.02, -0.05, 0.052);
      g.add(b2);

      const b3 = new THREE.Mesh(
        track(new RoundedBoxGeometry(0.45, 0.048, 0.024, 2, 0.012)),
        chromeMat
      );
      b3.position.set(-0.17, -0.18, 0.052);
      g.add(b3);

      return g;
    };

    const cardLeft = makeCard(true);
    cardLeft.position.set(-1.66, 0.54, 0.68);
    cardLeft.rotation.set(0.08, 0.42, -0.09);
    root.add(cardLeft);

    const cardRight = makeCard(false);
    cardRight.position.set(1.64, -0.6, 0.54);
    cardRight.rotation.set(-0.12, -0.45, 0.1);
    root.add(cardRight);

    // Minimal sculpted accents
    const cube = new THREE.Mesh(
      track(new RoundedBoxGeometry(0.46, 0.46, 0.46, 3, 0.1)),
      deepVioletMat
    );
    cube.position.set(1.5, 1.1, -0.6);
    root.add(cube);

    const pearls = [
      { pos: [-2.05, -0.25, -0.5], r: 0.16, mat: lilacMat, s: 0.9, p: 0.2 },
      { pos: [0.95, 1.48, 0.48], r: 0.11, mat: blushMat, s: 1.2, p: 1.6 },
      { pos: [-0.72, 1.44, -0.3], r: 0.13, mat: orchidMat, s: 0.8, p: 2.8 },
      { pos: [2.15, 0.26, -0.35], r: 0.12, mat: chromeMat, s: 1.05, p: 4.0 },
      { pos: [0.16, -1.48, 0.72], r: 0.095, mat: emeraldMat, s: 1.3, p: 5.0 },
    ].map((c) => {
      const mesh = new THREE.Mesh(track(new THREE.SphereGeometry(c.r, 20, 20)), c.mat);
      mesh.position.set(...c.pos);
      root.add(mesh);
      return { mesh, base: c.pos, s: c.s, p: c.p };
    });

    let controls = null;
    if (interactive) {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.minPolarAngle = Math.PI / 3.2;
      controls.maxPolarAngle = Math.PI / 1.55;
      controls.update();
    }

    // Direct ref-based pointer tracking (ZERO React re-renders!)
    const pointer = { x: 0, y: 0 };
    const onMove = (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 300;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Pause animation smoothly when scrolled offscreen for zero wasted CPU/GPU
    let isVisible = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();

      innerGem.rotation.y = t * 0.4;
      innerGem.rotation.x = Math.sin(t * 0.3) * 0.3;
      ringA.rotation.z = t * 0.25;
      ringB.rotation.z = -t * 0.18;
      swirl.rotation.y = t * 0.16;

      cardLeft.position.y = 0.54 + Math.sin(t * 0.9) * 0.1;
      cardRight.position.y = -0.6 + Math.cos(t * 0.85 + 0.8) * 0.1;

      cube.rotation.x = 0.5 + t * 0.28;
      cube.rotation.y = 0.8 + t * 0.35;
      cube.position.y = 1.1 + Math.sin(t * 0.75) * 0.1;

      for (let i = 0; i < pearls.length; i++) {
        const p = pearls[i];
        p.mesh.position.y = p.base[1] + Math.sin(t * p.s + p.p) * 0.11;
      }

      root.rotation.y += (pointer.x * 0.22 - root.rotation.y) * 0.04;
      root.rotation.x += (-pointer.y * 0.12 - root.rotation.x) * 0.04;

      if (controls) controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      if (controls) controls.dispose();
      disposables.forEach((d) => d?.dispose?.());
      renderer.dispose();
    };
  }, [interactive]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`}
      aria-label="Interactive 3D hero scene"
    />
  );
}
