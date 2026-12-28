import { useState, useRef, useMemo } from 'react';
import { motion, useMotionValue, useTransform, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { BrandMark } from './Layout';
import { LoginNewsTicker } from './TechNewsFeed';

// Optional ultra-subtle mechanical pull-switch click via Web Audio API (no external files)
function playSwitchClick(turningOn) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 620 : 420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 240 : 180, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch {
    // Silently ignore if browser blocks autoplay audio
  }
}

export default function LampLoginStage({ children, defaultOn = false }) {
  const [isOn, setIsOn] = useState(defaultOn);
  const [pullHintDone, setPullHintDone] = useState(defaultOn);
  const hasDraggedRef = useRef(false);

  // Tactile spring-loaded pull cord drag physics
  const cordY = useMotionValue(0);
  const cordLength = useTransform(cordY, (v) => 92 + Math.max(-10, v));

  // Deterministic floating golden fireflies / warm dust motes
  const fireflies = useMemo(
    () =>
      Array.from({ length: 24 }, (_, i) => ({
        id: i,
        left: `${6 + ((i * 37) % 88)}%`,
        top: `${12 + ((i * 53) % 78)}%`,
        size: 2.5 + (i % 4) * 1.4,
        duration: 4.5 + (i % 5) * 1.4,
        delay: (i * 0.43) % 4,
      })),
    []
  );

  const toggleLamp = () => {
    setIsOn((prev) => {
      const next = !prev;
      playSwitchClick(next);
      return next;
    });
    setPullHintDone(true);
  };

  const handleDragStart = () => {
    hasDraggedRef.current = false;
  };

  const handleDrag = (_, info) => {
    if (info.offset.y > 10) hasDraggedRef.current = true;
  };

  const handleDragEnd = (_, info) => {
    if (info.offset.y > 28) {
      toggleLamp();
    }
    cordY.set(0);
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between transition-colors duration-700"
      style={{
        backgroundColor: isOn ? '#15130E' : '#09090B',
      }}
    >
      {/* Warm ambient room illumination radiating from the lamp when ON */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: isOn ? 1 : 0, scale: isOn ? 1 : 0.85 }}
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(680px circle at 28% 36%, rgba(250, 204, 21, 0.16), rgba(234, 179, 8, 0.05) 45%, transparent 72%)',
        }}
      />

      {/* Subtle atmospheric vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 80% at 50% 45%, transparent 38%, rgba(0, 0, 0, 0.62) 100%)',
        }}
      />

      {/* Floating Golden Fireflies (illuminated when lamp is ON) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {fireflies.map((f) => (
          <motion.span
            key={f.id}
            animate={{
              opacity: isOn ? [0.15, 0.9, 0.2] : 0,
              y: isOn ? [0, -28, -8] : 0,
              x: isOn ? [0, f.id % 2 === 0 ? 12 : -12, 0] : 0,
            }}
            transition={{
              duration: f.duration,
              delay: f.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute rounded-full"
            style={{
              left: f.left,
              top: f.top,
              width: f.size,
              height: f.size,
              backgroundColor: '#FDE047',
              boxShadow: '0 0 10px 2px rgba(250, 204, 21, 0.75)',
            }}
          />
        ))}
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-20 mx-auto w-full max-w-6xl px-5 py-5 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2.5 group">
          <BrandMark />
          <span className="font-display text-base font-bold tracking-tight text-white">
            RecruitOS
          </span>
        </Link>

        <button
          type="button"
          onClick={toggleLamp}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] transition-colors"
        >
          <span
            className={`h-2 w-2 rounded-full transition-all duration-300 ${
              isOn
                ? 'bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.95)]'
                : 'bg-zinc-600'
            }`}
          />
          {isOn ? 'Lamp On' : 'Lamp Off'}
        </button>
      </header>

      {/* Main Split Stage: Lamp Left + Glowing Sign-In Card Right */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-5xl px-5 pb-10 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-16">
        {/* ─── INTERACTIVE PULL-CORD FLOOR/DESK LAMP ─── */}
        <div className="relative flex flex-col items-center justify-center w-64 sm:w-72 shrink-0 select-none pt-4 lg:pt-0">
          {/* Lamp assembly */}
          <div className="relative flex flex-col items-center">
            {/* Soft bulb halo behind shade when ON */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: isOn ? 0.95 : 0, scale: isOn ? 1 : 0.7 }}
              transition={{ duration: 0.45 }}
              className="pointer-events-none absolute -top-6 h-28 w-44 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(254, 240, 138, 0.75) 0%, rgba(250, 204, 21, 0.28) 55%, transparent 78%)',
              }}
            />

            {/* Dome Shade (click to toggle too) */}
            <button
              type="button"
              onClick={toggleLamp}
              aria-label={isOn ? 'Turn off lamp' : 'Turn on lamp'}
              className="relative z-20 focus:outline-none group"
            >
              <div
                className="w-28 h-12 rounded-t-full transition-all duration-500 border-b border-white/10"
                style={{
                  background: isOn
                    ? 'linear-gradient(180deg, #3A342A 0%, #232018 70%, #FDE047 100%)'
                    : 'linear-gradient(180deg, #27272A 0%, #141417 100%)',
                  boxShadow: isOn
                    ? '0 8px 34px rgba(250, 204, 21, 0.45), inset 0 -4px 10px rgba(254, 240, 138, 0.85)'
                    : '0 4px 14px rgba(0, 0, 0, 0.6)',
                }}
              />
              {/* Glowing inner rim/bulb peek */}
              <div
                className="mx-auto -mt-1 h-2.5 w-24 rounded-full transition-all duration-500"
                style={{
                  background: isOn ? '#FEF9C3' : '#18181B',
                  boxShadow: isOn ? '0 0 24px 6px rgba(253, 224, 71, 0.8)' : 'none',
                }}
              />
            </button>

            {/* Volumetric Conical Light Beam */}
            <motion.div
              aria-hidden="true"
              animate={{
                opacity: isOn ? 1 : 0,
                scaleY: isOn ? 1 : 0.35,
              }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none origin-top absolute top-[50px] z-10 w-[300px] sm:w-[330px] h-[290px]"
              style={{
                clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                background:
                  'linear-gradient(180deg, rgba(254, 240, 138, 0.62) 0%, rgba(250, 204, 21, 0.28) 42%, rgba(250, 204, 21, 0.08) 78%, rgba(250, 204, 21, 0) 100%)',
                filter: 'blur(2px)',
              }}
            />

            {/* Pull Cord (Draggable & Clickable!) */}
            <div className="absolute top-[50px] left-[calc(50%+30px)] z-30 flex flex-col items-center">
              <motion.div
                style={{ height: cordLength }}
                className="pointer-events-none absolute top-0 w-[1.5px] bg-gradient-to-b from-amber-200/80 via-zinc-300/80 to-amber-300/90"
              />
              <motion.button
                type="button"
                aria-label="Pull cord to toggle lamp"
                drag="y"
                dragConstraints={{ top: 0, bottom: 72 }}
                dragElastic={0.2}
                dragSnapToOrigin
                onDragStart={handleDragStart}
                onDrag={handleDrag}
                onDragEnd={handleDragEnd}
                onClick={() => {
                  if (!hasDraggedRef.current) toggleLamp();
                }}
                whileHover={{ scale: 1.18 }}
                whileTap={{ scale: 0.92 }}
                className="relative mt-[90px] flex h-6 w-3.5 cursor-grab active:cursor-grabbing items-center justify-center rounded-full focus:outline-none"
                style={{
                  y: cordY,
                  background: isOn
                    ? 'linear-gradient(180deg, #FEF08A 0%, #EAB308 100%)'
                    : 'linear-gradient(180deg, #FDE047 0%, #A16207 100%)',
                  boxShadow: isOn
                    ? '0 0 18px 2px rgba(250, 204, 21, 0.85)'
                    : '0 0 14px 2px rgba(250, 204, 21, 0.55)',
                }}
              >
                {!pullHintDone && (
                  <span className="absolute inset-0 rounded-full bg-amber-300 animate-ping opacity-70" />
                )}
              </motion.button>
            </div>

            {/* Lamp Stand Pole */}
            <div
              className="relative z-10 w-1.5 h-[220px] sm:h-[245px] transition-all duration-500"
              style={{
                background: isOn
                  ? 'linear-gradient(90deg, #2B261B 0%, #7C6E42 50%, #1F1C14 100%)'
                  : 'linear-gradient(90deg, #18181B 0%, #3F3F46 50%, #121215 100%)',
              }}
            />

            {/* Lamp Base */}
            <div
              className="relative z-10 w-24 h-3 rounded-full transition-all duration-500"
              style={{
                background: isOn
                  ? 'linear-gradient(180deg, #4A422B 0%, #1D1A12 100%)'
                  : 'linear-gradient(180deg, #27272A 0%, #121215 100%)',
                boxShadow: isOn ? '0 0 28px rgba(250, 204, 21, 0.25)' : 'none',
              }}
            />

            {/* Soft warm pool on floor under lamp */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: isOn ? 0.9 : 0, scale: isOn ? 1 : 0.6 }}
              transition={{ duration: 0.5 }}
              className="pointer-events-none -mt-1.5 h-5 w-60 rounded-full blur-md"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(253, 224, 71, 0.42) 0%, rgba(250, 204, 21, 0.12) 55%, transparent 78%)',
              }}
            />
          </div>

          {/* Subtle interactive prompt */}
          <AnimatePresence mode="wait">
            <motion.button
              key={isOn ? 'on-hint' : 'off-hint'}
              type="button"
              onClick={toggleLamp}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}
              className={`mt-5 text-xs font-mono tracking-wide transition-colors ${
                isOn ? 'text-amber-200/70 hover:text-amber-200' : 'text-amber-300/90 hover:text-amber-200'
              }`}
            >
              {isOn ? 'Pull cord or click to dim' : '↓ Pull the cord to light up'}
            </motion.button>
          </AnimatePresence>
        </div>

        {/* ─── SIGN-IN CARD (Reveals smoothly when lamp is ON) ─── */}
        <motion.div
          animate={{
            opacity: isOn ? 1 : 0.24,
            scale: isOn ? 1 : 0.96,
            x: isOn ? 0 : 12,
            filter: isOn ? 'blur(0px)' : 'blur(1.5px)',
          }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md relative"
          style={{ pointerEvents: isOn ? 'auto' : 'none' }}
        >
          {/* Soft warm edge glow emitted when lamp illuminates card */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: isOn ? 0.55 : 0 }}
            transition={{ duration: 0.6 }}
            className="pointer-events-none absolute -inset-px rounded-3xl blur-xl"
            style={{
              background:
                'radial-gradient(ellipse at top left, rgba(250, 204, 21, 0.25), transparent 65%)',
            }}
          />

          <div
            className="relative rounded-3xl border p-7 sm:p-8 backdrop-blur-xl transition-all duration-500"
            style={{
              backgroundColor: isOn ? 'rgba(28, 25, 20, 0.86)' : 'rgba(18, 18, 20, 0.72)',
              borderColor: isOn ? 'rgba(253, 224, 71, 0.22)' : 'rgba(255, 255, 255, 0.06)',
              boxShadow: isOn
                ? '0 28px 80px -20px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(254, 240, 138, 0.14)'
                : '0 20px 50px -20px rgba(0, 0, 0, 0.9)',
            }}
          >
            {children}
          </div>
        </motion.div>
      </div>

      {/* Real-time Big Tech & Placement Briefing + Tip */}
      <div className="relative z-10 space-y-2">
        <LoginNewsTicker isLit={isOn} />
        <footer className="pb-4 text-center text-[11px] font-mono text-zinc-500">
          {isOn ? 'Warm room mode · Pull cord anytime to dim' : 'Tip: Click or drag the glowing cord to begin'}
        </footer>
      </div>
    </div>
  );
}
