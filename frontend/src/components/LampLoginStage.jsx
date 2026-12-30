import { useState, useRef, useMemo } from 'react';
import { motion, useMotionValue, useTransform, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { BrandMark } from './Layout';
import { LoginNewsTicker } from './TechNewsFeed';

// Subtle mechanical pull-switch click via Web Audio API (no external files)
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
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch {
    // Silently ignore if browser blocks audio
  }
}

export default function LampLoginStage({ children, defaultOn = true }) {
  const [isOn, setIsOn] = useState(defaultOn);
  const hasDraggedRef = useRef(false);
  const prefersReduced = useReducedMotion();

  // Tactile spring-loaded pull cord drag physics
  const cordY = useMotionValue(0);
  const cordLength = useTransform(cordY, (v) => 92 + Math.max(-10, v));

  // Deterministic warm orange-amber dust motes (static when reduced motion is enabled)
  const fireflies = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        id: i,
        left: `${6 + ((i * 37) % 88)}%`,
        top: `${12 + ((i * 53) % 78)}%`,
        size: 2.2 + (i % 4) * 1.2,
        duration: 5.0 + (i % 5) * 1.4,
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
  };

  const handleDragStart = () => {
    hasDraggedRef.current = false;
  };

  const handleDrag = (_, info) => {
    if (info.offset.y > 10) hasDraggedRef.current = true;
  };

  const handleDragEnd = (_, info) => {
    if (info.offset.y > 28) toggleLamp();
    cordY.set(0);
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between transition-colors duration-500"
      style={{
        backgroundColor: isOn ? '#140904' : '#0D0502',
      }}
    >
      {/* Warm orange-amber ambient illumination radiating from the lamp when ON */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: isOn ? 1 : 0.12, scale: isOn ? 1 : 0.92 }}
        transition={{ duration: prefersReduced ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(720px circle at 28% 36%, rgba(249, 91, 28, 0.2), rgba(251, 146, 60, 0.08) 44%, transparent 72%)',
        }}
      />

      {/* Subtle warm dark vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 88% 82% at 50% 45%, transparent 38%, rgba(5, 2, 1, 0.68) 100%)',
        }}
      />

      {/* Warm Orange-Amber Floating Motes (respects prefers-reduced-motion) */}
      {!prefersReduced && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          {fireflies.map((f) => (
            <motion.span
              key={f.id}
              animate={{
                opacity: isOn ? [0.12, 0.78, 0.18] : 0,
                y: isOn ? [0, -24, -6] : 0,
                x: isOn ? [0, f.id % 2 === 0 ? 10 : -10, 0] : 0,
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
                backgroundColor: '#FDBA74',
                boxShadow: '0 0 10px 2px rgba(249, 91, 28, 0.65)',
              }}
            />
          ))}
        </div>
      )}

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
          aria-pressed={isOn}
          className="inline-flex items-center gap-2 rounded-full border border-line bg-[#180D08]/90 px-3.5 py-1.5 text-xs font-medium text-[#F8EFEA] hover:border-line-strong hover:bg-[#21120B] transition-colors"
        >
          <span
            className={`h-2 w-2 rounded-full transition-all duration-300 ${
              isOn
                ? 'bg-[#FB923C] shadow-[0_0_10px_rgba(249,91,28,0.95)]'
                : 'bg-[#6F584C]'
            }`}
          />
          {isOn ? 'Mood: Warm' : 'Mood: Dim'}
        </button>
      </header>

      {/* Main Split Stage: Lamp Left + Always-Visible Keyboard-Accessible Form Right */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-5xl px-5 pb-10 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-16">
        {/* ─── INTERACTIVE PULL-CORD LAMP (Toggles Mood Only!) ─── */}
        <div className="relative flex flex-col items-center justify-center w-64 sm:w-72 shrink-0 select-none pt-2 lg:pt-0">
          <div className="relative flex flex-col items-center">
            {/* Soft warm orange-amber halo behind shade when ON */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: isOn ? 0.92 : 0, scale: isOn ? 1 : 0.78 }}
              transition={{ duration: prefersReduced ? 0 : 0.45 }}
              className="pointer-events-none absolute -top-6 h-28 w-44 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(253, 186, 116, 0.72) 0%, rgba(249, 91, 28, 0.34) 55%, transparent 78%)',
              }}
            />

            {/* Dome Shade */}
            <button
              type="button"
              onClick={toggleLamp}
              aria-label={isOn ? 'Dim room lighting' : 'Warm up room lighting'}
              className="relative z-20 rounded-t-full focus-visible:outline-2 focus-visible:outline-[#F95B1C] group"
            >
              <div
                className="w-28 h-12 rounded-t-full transition-all duration-500 border-b border-white/10"
                style={{
                  background: isOn
                    ? 'linear-gradient(180deg, #3C2115 0%, #24130B 66%, #FB923C 100%)'
                    : 'linear-gradient(180deg, #2B1B14 0%, #150C08 100%)',
                  boxShadow: isOn
                    ? '0 8px 34px rgba(249, 91, 28, 0.42), inset 0 -4px 10px rgba(253, 186, 116, 0.85)'
                    : '0 4px 14px rgba(0, 0, 0, 0.65)',
                }}
              />
              {/* Glowing inner rim/bulb peek */}
              <div
                className="mx-auto -mt-1 h-2.5 w-24 rounded-full transition-all duration-500"
                style={{
                  background: isOn ? '#FFEDD5' : '#1E120C',
                  boxShadow: isOn ? '0 0 22px 6px rgba(251, 146, 60, 0.82)' : 'none',
                }}
              />
            </button>

            {/* Volumetric Warm Orange-Amber Conical Beam */}
            <motion.div
              aria-hidden="true"
              animate={{
                opacity: isOn ? 1 : 0,
                scaleY: isOn ? 1 : 0.4,
              }}
              transition={{ duration: prefersReduced ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none origin-top absolute top-[50px] z-10 w-[300px] sm:w-[330px] h-[290px]"
              style={{
                clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                background:
                  'linear-gradient(180deg, rgba(253, 186, 116, 0.55) 0%, rgba(249, 91, 28, 0.25) 44%, rgba(249, 91, 28, 0.08) 78%, rgba(249, 91, 28, 0) 100%)',
                filter: 'blur(2px)',
              }}
            />

            {/* Pull Cord (Keyboard + Click + Drag accessible!) */}
            <div className="absolute top-[50px] left-[calc(50%+30px)] z-30 flex flex-col items-center">
              <motion.div
                style={{ height: cordLength }}
                className="pointer-events-none absolute top-0 w-[1.5px] bg-gradient-to-b from-[#FDBA74]/85 via-[#CBB6A9]/75 to-[#F95B1C]/90"
              />
              <motion.button
                type="button"
                aria-label="Pull cord to toggle warm or dim mood lighting"
                drag={!prefersReduced ? 'y' : false}
                dragConstraints={{ top: 0, bottom: 72 }}
                dragElastic={0.2}
                dragSnapToOrigin
                onDragStart={handleDragStart}
                onDrag={handleDrag}
                onDragEnd={handleDragEnd}
                onClick={() => {
                  if (!hasDraggedRef.current) toggleLamp();
                }}
                whileHover={prefersReduced ? undefined : { scale: 1.16 }}
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                className="relative mt-[90px] flex h-6 w-3.5 cursor-grab active:cursor-grabbing items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#F95B1C]"
                style={{
                  y: cordY,
                  background: isOn
                    ? 'linear-gradient(180deg, #FDBA74 0%, #F95B1C 100%)'
                    : 'linear-gradient(180deg, #FB923C 0%, #9A3412 100%)',
                  boxShadow: isOn
                    ? '0 0 18px 2px rgba(249, 91, 28, 0.85)'
                    : '0 0 12px 2px rgba(249, 91, 28, 0.45)',
                }}
              />
            </div>

            {/* Lamp Stand Pole */}
            <div
              className="relative z-10 w-1.5 h-[215px] sm:h-[240px] transition-all duration-500"
              style={{
                background: isOn
                  ? 'linear-gradient(90deg, #2D180E 0%, #8A4A28 50%, #1F110A 100%)'
                  : 'linear-gradient(90deg, #1E120C 0%, #4A3024 50%, #140B07 100%)',
              }}
            />

            {/* Lamp Base */}
            <div
              className="relative z-10 w-24 h-3 rounded-full transition-all duration-500"
              style={{
                background: isOn
                  ? 'linear-gradient(180deg, #4B2818 0%, #1D0E08 100%)'
                  : 'linear-gradient(180deg, #2A1912 0%, #140B07 100%)',
                boxShadow: isOn ? '0 0 28px rgba(249, 91, 28, 0.28)' : 'none',
              }}
            />

            {/* Soft warm pool on floor under lamp */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: isOn ? 0.9 : 0, scale: isOn ? 1 : 0.7 }}
              transition={{ duration: prefersReduced ? 0 : 0.5 }}
              className="pointer-events-none -mt-1.5 h-5 w-60 rounded-full blur-md"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(251, 146, 60, 0.44) 0%, rgba(249, 91, 28, 0.14) 55%, transparent 78%)',
              }}
            />
          </div>

          {/* Interactive mood prompt */}
          <AnimatePresence mode="wait">
            <motion.button
              key={isOn ? 'on-hint' : 'off-hint'}
              type="button"
              onClick={toggleLamp}
              initial={{ opacity: 0, y: prefersReduced ? 0 : 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: prefersReduced ? 0 : -4 }}
              transition={{ duration: prefersReduced ? 0 : 0.22 }}
              className="mt-5 text-xs font-mono tracking-wide text-[#FDBA74]/85 hover:text-[#FFEDD5] transition-colors"
            >
              {isOn ? 'Pull cord to switch to dim mood' : 'Pull cord to switch to warm mood'}
            </motion.button>
          </AnimatePresence>
        </div>

        {/* ─── SIGN-IN / REGISTER CARD (ALWAYS VISIBLE & KEYBOARD ACCESSIBLE!) ─── */}
        <div className="w-full max-w-md relative">
          {/* Soft warm orange-amber edge glow when lamp mood is warm */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: isOn ? 0.65 : 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.5 }}
            className="pointer-events-none absolute -inset-px rounded-2xl blur-xl"
            style={{
              background:
                'radial-gradient(ellipse at top left, rgba(249, 91, 28, 0.26), transparent 65%)',
            }}
          />

          <div
            className="relative rounded-2xl border p-7 sm:p-8 backdrop-blur-xl transition-all duration-500"
            style={{
              backgroundColor: isOn ? 'rgba(28, 15, 9, 0.94)' : 'rgba(20, 11, 7, 0.94)',
              borderColor: isOn ? 'rgba(251, 146, 60, 0.26)' : 'rgba(255, 232, 214, 0.14)',
              boxShadow: isOn
                ? '0 28px 80px -20px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(253, 186, 116, 0.16)'
                : '0 20px 56px -20px rgba(0, 0, 0, 0.92), inset 0 1px 0 rgba(255, 232, 214, 0.08)',
            }}
          >
            {children}
          </div>
        </div>
      </div>

      {/* Real-time Big Tech & Placement Briefing + Tip */}
      <div className="relative z-10 space-y-2">
        <LoginNewsTicker isLit={isOn} />
        <footer className="pb-4 text-center text-[11px] font-mono text-[#9E877A]">
          {isOn ? 'Warm mood active · Form always ready' : 'Dim mood active · Pull cord anytime to warm up'}
        </footer>
      </div>
    </div>
  );
}
