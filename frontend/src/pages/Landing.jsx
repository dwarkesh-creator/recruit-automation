import { useState, useRef, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
  useSpring,
  useMotionValue,
} from 'framer-motion';
import {
  ArrowUpRight,
  ArrowDown,
  X,
  LayoutGrid,
  RefreshCw,
  Search,
  Briefcase,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import PortalRing from '../components/PortalRing';
import PosterCard from '../components/PosterCard';
import { useTechNews } from '../components/TechNewsFeed';
import { useApp } from '../context/AppContext';
import { formatRelativeTime } from '../services/freeApis';

// Compute ONLY verified Hiring & Funding cards (no layoffs, no fabricated counts)
function useOpportunityCards(liveJobs = []) {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } =
    useTechNews({ category: 'opportunities', limit: 40 });

  const cards = useMemo(() => {
    const newsCards = items
      .filter((it) => it.category === 'hiring' || it.category === 'funding')
      .map((it) => ({
        id: `news-${it.id}`,
        company: it.company || (it.category === 'funding' ? 'Startup' : 'Tech Team'),
        category: it.category,
        shortLabel: it.short_label || (it.category === 'funding' ? 'Funding Round' : 'Hiring Engineers'),
        title: it.title,
        source: it.source,
        url: it.url,
        published_at: it.published_at,
        kind: 'news',
      }));

    // Real exact open-role counts from live public job feeds
    const grouped = new Map();
    liveJobs.forEach((entry) => {
      const co = entry.job?.company_name;
      if (!co) return;
      const key = co.toLowerCase().trim();
      if (!grouped.has(key)) {
        grouped.set(key, {
          company: co,
          count: 0,
          sampleRole: entry.job?.title || 'Software Engineer',
          location: entry.job?.location || 'Remote',
          url: entry.job?.application_url || '#',
          source: entry.source === 'remotive' ? 'Remotive Live' : 'Arbeitnow Live',
        });
      }
      grouped.get(key).count += 1;
    });

    const jobCards = Array.from(grouped.values()).slice(0, 12).map((g, i) => ({
      id: `jobcount-${i}-${g.company}`,
      company: g.company,
      category: 'hiring',
      shortLabel: `${g.count} ${g.count === 1 ? 'Open Role' : 'Open Roles'}`,
      title: `${g.company} is hiring: ${g.sampleRole} (${g.location})`,
      source: g.source,
      url: g.url,
      published_at: new Date().toISOString(),
      kind: 'openings',
    }));

    const merged = [];
    const maxLen = Math.max(newsCards.length, jobCards.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < newsCards.length) merged.push(newsCards[i]);
      if (i < jobCards.length && i % 2 === 0) merged.push(jobCards[i]);
    }
    const seen = new Set(merged.map((m) => m.id));
    jobCards.forEach((jc) => {
      if (!seen.has(jc.id)) merged.push(jc);
    });

    if (merged.length === 0) {
      return [
        'Google', 'Amazon', 'Microsoft', 'Nvidia', 'Flipkart', 'Swiggy',
        'Zomato', 'Razorpay', 'Infosys', 'TCS', 'Atlassian', 'Zepto',
      ].map((co, i) => ({
        id: `sync-${i}`,
        company: co,
        category: i % 3 === 0 ? 'funding' : 'hiring',
        shortLabel: i % 3 === 0 ? 'Funding Sync' : 'Hiring Sync',
        title: `Loading latest verified ${i % 3 === 0 ? 'funding' : 'hiring'} updates for ${co}.`,
        source: 'Live Server',
        url: '#',
        published_at: new Date().toISOString(),
        kind: 'loading',
      }));
    }

    return merged;
  }, [items, liveJobs]);

  const pickAt = (i) => cards[((i % cards.length) + cards.length) % cards.length];

  return { cards, pickAt, provider, isLiveServer, fetchedAt, loading, refreshing, refresh };
}

// True concave 3D cylindrical amphitheater wall of poster cards (exact reel frames 00:02–00:06)
function CurvedAmphitheaterWall({ cards, scrollProgress, onSelect, onHover }) {
  const [panOffset, setPanOffset] = useState(0); // manual chevron step rotation (in degrees)
  const smoothPan = useSpring(panOffset, { stiffness: 110, damping: 22, mass: 0.9 });

  // Scroll smoothly rotates the concave wall around the standing person (frames 00:03–00:04.5)
  const scrollAngle = useTransform(scrollProgress, [0.56, 1.0], [-14, 22]);
  const combinedAngle = useTransform([scrollAngle, smoothPan], ([a, b]) => a + b);

  // Cylinder geometry: 12 angular columns spread across a wide 190deg concave arc
  const COL_COUNT = 10;
  const ARC_STEP = 19.5; // degrees between columns
  const RADIUS = 890; // px cylinder radius (creates deep wrap-around cinema curvature)

  const row1 = useMemo(
    () => Array.from({ length: COL_COUNT }, (_, i) => cards[i % cards.length]),
    [cards]
  );
  const row2 = useMemo(
    () => Array.from({ length: COL_COUNT }, (_, i) => cards[(i + 5) % cards.length]),
    [cards]
  );

  // Keep a reactive rotation style using rotateY on the inner concave stage
  const stageRotateY = useTransform(combinedAngle, (deg) => deg);

  const renderRow = (rowCards, rowIndex) => {
    const startAngle = -((COL_COUNT - 1) * ARC_STEP) / 2;
    const verticalOffset = rowIndex === 0 ? -96 : 86;
    const rowRadius = rowIndex === 0 ? RADIUS + 18 : RADIUS - 12;

    return (
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          transformStyle: 'preserve-3d',
          transform: `translate3d(0, ${verticalOffset}px, 0)`,
        }}
      >
        {rowCards.map((card, i) => {
          const angle = startAngle + i * ARC_STEP;
          // Inside a concave cylinder facing the camera: rotateY(-angle) then push back on Z
          const rad = (angle * Math.PI) / 180;
          const x = Math.sin(rad) * rowRadius;
          const z = Math.cos(rad) * rowRadius - rowRadius;
          return (
            <div
              key={`r${rowIndex}-${card.id}-${i}`}
              className="absolute left-1/2 top-1/2"
              style={{
                width: 268,
                height: 158,
                marginLeft: -134,
                marginTop: -79,
                transform: `translate3d(${x.toFixed(1)}px, 0px, ${z.toFixed(1)}px) rotateY(${(-angle).toFixed(2)}deg)`,
                transformStyle: 'preserve-3d',
                backfaceVisibility: 'hidden',
              }}
            >
              <PosterCard
                card={card}
                index={i + rowIndex * 4}
                onHover={(c) => onHover?.({ card: c, index: (i + rowIndex * COL_COUNT) % cards.length + 1 })}
                onLeave={() => onHover?.(null)}
                onSelect={onSelect}
              />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center">
      {/* Desktop / tablet true 3D concave cylinder */}
      <div
        className="hidden md:flex relative h-full w-full items-center justify-center overflow-hidden"
        style={{
          perspective: '1080px',
          perspectiveOrigin: '50% 48%',
        }}
      >
        <motion.div
          className="relative h-full w-full"
          style={{
            transformStyle: 'preserve-3d',
            rotateY: stageRotateY,
            transformOrigin: `50% 48% ${RADIUS - 180}px`,
          }}
        >
          {renderRow(row1, 0)}
          {renderRow(row2, 1)}
        </motion.div>

        {/* Minimal side chevrons to pan the curved wall interactively */}
        <button
          type="button"
          onClick={() => setPanOffset((p) => Math.max(-40, p - 19.5))}
          aria-label="Pan wall left"
          className="pointer-events-auto absolute left-5 top-[44%] -translate-y-1/2 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-white/85 hover:bg-[#F95B1C] hover:border-[#F95B1C] transition-colors"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setPanOffset((p) => Math.min(40, p + 19.5))}
          aria-label="Pan wall right"
          className="pointer-events-auto absolute right-5 top-[44%] -translate-y-1/2 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-white/85 hover:bg-[#F95B1C] hover:border-[#F95B1C] transition-colors"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile clean 2-row horizontal poster strip */}
      <div className="flex md:hidden flex-col gap-3 w-full px-4 overflow-x-auto pb-2 snap-x">
        <div className="flex gap-3 w-max">
          {row1.slice(0, 6).map((card, i) => (
            <div key={`m1-${card.id}-${i}`} className="w-[228px] h-[132px] shrink-0 snap-center">
              <PosterCard card={card} index={i} onSelect={onSelect} />
            </div>
          ))}
        </div>
        <div className="flex gap-3 w-max pl-6">
          {row2.slice(0, 6).map((card, i) => (
            <div key={`m2-${card.id}-${i}`} className="w-[228px] h-[132px] shrink-0 snap-center">
              <PosterCard card={card} index={i + 3} onSelect={onSelect} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { liveJobs, isAuthenticated } = useApp();
  const { cards, pickAt, provider, isLiveServer, fetchedAt, refreshing, refresh } =
    useOpportunityCards(liveJobs);

  const [selectedCard, setSelectedCard] = useState(null);
  const [hoveredInfo, setHoveredInfo] = useState(null); // { card, index }
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('all'); // all | hiring | funding
  const [search, setSearch] = useState('');

  // Floating tooltip tracking cursor via MotionValues (ZERO React re-renders on mousemove!)
  const tipX = useMotionValue(-999);
  const tipY = useMotionValue(-999);
  const handleStageMouseMove = (e) => {
    tipX.set(e.clientX + 18);
    tipY.set(e.clientY - 12);
  };

  // Master scroll choreography matching frames 00:00 -> 00:06 of the Instagram reel
  const trackRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  // Scene 1: Concentric curved SVG ring zooms massively outward like a lens aperture
  const ringScale = useTransform(scrollYProgress, [0, 0.36, 0.48], [1, 3.3, 4.4]);
  const ringOpacity = useTransform(scrollYProgress, [0, 0.25, 0.42], [1, 0.9, 0]);
  const centerCopyOpacity = useTransform(scrollYProgress, [0, 0.17], [1, 0]);
  const centerCopyScale = useTransform(scrollYProgress, [0, 0.2], [1, 0.88]);
  const sideNotesOpacity = useTransform(scrollYProgress, [0, 0.14], [1, 0]);

  // Scene 2: Fiery Martian canyon terrain rushes forward from the portal core
  const floorOpacity = useTransform(scrollYProgress, [0.06, 0.34, 1], [0.22, 1, 1]);
  const floorScale = useTransform(scrollYProgress, [0.06, 0.5, 1], [0.68, 1.05, 1.0]);
  const floorY = useTransform(scrollYProgress, [0.35, 1], ['6%', '0%']);

  // Scene 2->3: Foreground transparent person cutout rises from inside the portal to stand in front of the curved wall
  const personOpacity = useTransform(scrollYProgress, [0.16, 0.38, 1], [0, 1, 1]);
  const personScale = useTransform(scrollYProgress, [0.16, 0.5, 1], [0.46, 0.98, 1.02]);
  const personY = useTransform(scrollYProgress, [0.16, 0.5, 1], ['16%', '0%', '-1%']);

  // Scene 3: Curved 3D concave card wall rises BEHIND the standing person
  const wallOpacity = useTransform(scrollYProgress, [0.38, 0.56, 1], [0, 1, 1]);
  const wallScale = useTransform(scrollYProgress, [0.38, 0.6, 1], [0.9, 1, 1]);
  const wallY = useTransform(scrollYProgress, [0.38, 0.6, 1], ['8%', '0%', '0%']);

  // Show scene-3 action hint slightly once settled into wall
  const wallPillOpacity = useTransform(scrollYProgress, [0.58, 0.72], [0, 1]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedCard(null);
        setDrawerOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const outerRingCards = useMemo(() => Array.from({ length: 12 }, (_, i) => pickAt(i)), [cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const innerRingCards = useMemo(() => Array.from({ length: 10 }, (_, i) => pickAt(i + 4)), [cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredDrawer = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      const catOk = drawerTab === 'all' || c.category === drawerTab;
      const qOk =
        !q ||
        c.company.toLowerCase().includes(q) ||
        c.shortLabel.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [cards, drawerTab, search]);

  const hiringCount = cards.filter((c) => c.category === 'hiring').length;
  const fundingCount = cards.filter((c) => c.category === 'funding').length;

  return (
    <div
      className="min-h-screen bg-[#0D0502] text-white selection:bg-[#F95B1C]/40 selection:text-white"
      onMouseMove={handleStageMouseMove}
    >
      {/* ─── EXACT REEL HEADER (Top-left bold wordmark, top-right pill cluster) ─── */}
      <header className="fixed top-0 inset-x-0 z-40 pointer-events-none">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-7">
          <Link
            to="/"
            className="pointer-events-auto font-display text-[19px] font-bold tracking-[-0.04em] text-white"
          >
            RecruitOS
          </Link>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Hiring pill (replaces Instagram pill) */}
            <button
              type="button"
              onClick={() => {
                setDrawerTab('hiring');
                setDrawerOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/30 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-white hover:border-white/55 transition-colors"
            >
              <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
              Hiring
            </button>

            {/* Circular icon button (replaces X icon circle) */}
            <button
              type="button"
              onClick={() => {
                setDrawerTab('funding');
                setDrawerOpen(true);
              }}
              title="Funding updates"
              aria-label="Funding updates"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/30 backdrop-blur-md text-amber-300 hover:border-white/55 transition-colors"
            >
              <TrendingUp className="h-3.5 w-3.5" />
            </button>

            {/* Solid burnt-orange CTA pill (replaces "Let's talk") */}
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="inline-flex items-center rounded-full bg-[#F95B1C] px-4 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#FF7138] transition-colors"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </Link>

            {/* Solid white Menu pill (exact match to reel!) */}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[11.5px] font-semibold text-[#120804] hover:bg-[#F5E7DC] transition-colors"
            >
              Menu
            </button>
          </div>
        </div>
      </header>

      {/* ─── FULL-SCREEN SCROLL-DRIVEN PORTAL (340vh sticky stage) ─── */}
      <section ref={trackRef} className="relative h-[340vh] w-full">
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0D0502]">
          {/* Base warm espresso-copper radial atmosphere */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, #9E3E14 0%, #5C220B 34%, #1A0A04 68%, #0A0402 100%)',
            }}
          />

          {/* LAYER 1: Fiery Martian Canyon Floor rushing in from the aperture center */}
          <motion.div
            style={{
              opacity: floorOpacity,
              scale: floorScale,
              y: floorY,
            }}
            className="pointer-events-none absolute inset-0 z-[2]"
          >
            <img
              src="/hero-floor.jpg"
              alt="Glowing burnt-orange canyon terrain"
              className="h-full w-full object-cover object-bottom"
            />
            {/* Dark upper sky vignette so curved 3D poster wall pops with cinema contrast */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16, 7, 3, 0.88) 0%, rgba(28, 11, 5, 0.42) 38%, rgba(24, 9, 4, 0.08) 68%, rgba(12, 5, 2, 0.55) 100%)',
              }}
            />
          </motion.div>

          {/* LAYER 2 (z-10): CONCAVE 3D CYLINDRICAL WALL OF LIVE HIRING & FUNDING CARDS */}
          <motion.div
            style={{
              opacity: wallOpacity,
              scale: wallScale,
              y: wallY,
            }}
            className="absolute inset-x-0 top-[7vh] bottom-[12vh] z-10 flex items-center justify-center"
          >
            <CurvedAmphitheaterWall
              cards={cards}
              scrollProgress={scrollYProgress}
              onSelect={setSelectedCard}
              onHover={setHoveredInfo}
            />
          </motion.div>

          {/* LAYER 3 (z-20): FOREGROUND TRANSPARENT FIGURE standing ON the glowing ground IN FRONT of the card wall! */}
          <motion.div
            style={{
              opacity: personOpacity,
              scale: personScale,
              y: personY,
              transformOrigin: '50% 88%',
            }}
            className="pointer-events-none absolute inset-x-0 bottom-[-2vh] z-20 flex justify-center"
          >
            {/* Grounded soft ambient shadow right under the rock mound */}
            <div
              aria-hidden="true"
              className="absolute bottom-[5%] left-1/2 -translate-x-1/2 h-14 w-[320px] sm:w-[440px] rounded-full blur-2xl opacity-70"
              style={{ background: 'radial-gradient(circle, rgba(0,0,0,0.9), transparent 70%)' }}
            />
            <img
              src="/hero-person.png"
              alt="Graduate standing before live hiring and funding opportunities"
              className="relative h-[50vh] sm:h-[60vh] lg:h-[66vh] w-auto object-contain select-none"
              style={{
                filter: 'drop-shadow(0 18px 36px rgba(0,0,0,0.65))',
              }}
            />
          </motion.div>

          {/* LAYER 4 (z-30): TRUE CURVED SVG ANNULAR DOUBLE RING (Frame 00:00) */}
          <motion.div
            style={{ scale: ringScale, opacity: ringOpacity }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div className="pointer-events-auto flex items-center justify-center">
              <PortalRing
                outerCards={outerRingCards}
                innerCards={innerRingCards}
                onSelect={setSelectedCard}
                onHover={(c) => setHoveredInfo(c ? { card: c, index: null } : null)}
              />
            </div>
          </motion.div>

          {/* Center Aperture Serif Headline (Frame 00:00 — "I'm Sean. / A web designer.") */}
          <motion.div
            style={{ opacity: centerCopyOpacity, scale: centerCopyScale }}
            className="pointer-events-none absolute inset-0 z-[32] flex items-center justify-center px-6 text-center"
          >
            <div className="space-y-1">
              <h1 className="font-display text-[32px] sm:text-[46px] font-medium tracking-[-0.03em] leading-[1.03] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]">
                Hiring Now.
                <br />
                <span className="font-serif italic font-normal text-[#FFF1E6]">
                  Live tech feed.
                </span>
              </h1>
            </div>
          </motion.div>

          {/* Left & Right Edge Micro-Captions (exact reel framing) */}
          <motion.div
            style={{ opacity: sideNotesOpacity }}
            className="pointer-events-none hidden lg:flex absolute inset-x-7 top-1/2 -translate-y-1/2 z-[32] justify-between items-center"
          >
            <p className="max-w-[168px] text-[11px] leading-[1.45] text-white/75">
              Live hiring openings &amp; startup funding tracked across Google, Amazon, Nvidia, Flipkart &amp; India tech.
            </p>
            <p className="max-w-[168px] text-right text-[11px] leading-[1.45] text-white/75">
              Click any card to read the story. Sign in to upload your resume &amp; match jobs.
            </p>
          </motion.div>

          {/* Subtle status badge inside Scene 3 (bottom-left above scroll bar) */}
          <motion.div
            style={{ opacity: wallPillOpacity }}
            className="pointer-events-auto absolute bottom-5 left-5 sm:left-7 z-30 flex items-center gap-2"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 backdrop-blur-md px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white/85">
              <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
              {hiringCount} Hiring · {fundingCount} Funding
            </span>
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              title="Refresh live news"
              aria-label="Refresh live news"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-white/75 hover:text-white hover:border-white/40 transition-colors"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </motion.div>

          {/* Bottom-Left Scroll Cue (Frame 00:00) */}
          <motion.div
            style={{ opacity: sideNotesOpacity }}
            className="pointer-events-none absolute bottom-5 left-5 sm:left-7 z-[32] flex items-center gap-1.5 text-[11px] text-white/70"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Scroll to step into the feed</span>
          </motion.div>

          {/* Fixed Bottom-Right White "All updates" Pill (matches "All works" in reel) */}
          <button
            type="button"
            onClick={() => {
              setDrawerTab('all');
              setDrawerOpen(true);
            }}
            className="fixed bottom-5 right-5 sm:right-7 z-40 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#120804] shadow-[0_12px_32px_rgba(0,0,0,0.45)] hover:bg-[#F5E7DC] transition-colors"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            All updates
          </button>
        </div>
      </section>

      {/* ─── FLOATING HOVER TOOLTIP PILL (Matches frames 00:03.5 & 00:06.5 of reel!) ─── */}
      <AnimatePresence>
        {hoveredInfo?.card && !selectedCard && !drawerOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.14 }}
            style={{ left: tipX, top: tipY }}
            className="pointer-events-none fixed z-50 hidden md:flex items-center gap-2.5 rounded-full border border-white/20 bg-[#140A06]/90 backdrop-blur-md px-3.5 py-1.5 shadow-2xl"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                hoveredInfo.card.category === 'funding' ? 'bg-amber-300' : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs font-semibold text-white">
              {hoveredInfo.card.company}
            </span>
            <span className="font-mono text-[11px] text-[#F7C5A0]">
              {hoveredInfo.card.shortLabel}
            </span>
            {hoveredInfo.index && (
              <span className="font-mono text-[10px] text-white/45 pl-1 border-l border-white/15">
                {String(hoveredInfo.index).padStart(2, '0')} / {String(cards.length).padStart(2, '0')}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── SLIM EDITORIAL FOOTER ─── */}
      <footer className="relative z-10 border-t border-white/10 bg-[#0A0402] px-5 py-10 sm:px-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-white">
              RecruitOS · Live Hiring &amp; Funding Portal
            </p>
            <p className="text-xs text-white/50">
              {isLiveServer ? 'Connected to FastAPI Live RSS' : provider} · Layoffs excluded · Updated{' '}
              {fetchedAt ? formatRelativeTime(fetchedAt) : 'just now'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="rounded-full bg-[#F95B1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF7138] transition-colors"
            >
              Sign in (Lamp UI)
            </Link>
            <Link
              to="/register"
              className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors"
            >
              Create account
            </Link>
          </div>
        </div>
      </footer>

      {/* ─── CARD DETAIL MODAL ─── */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedCard(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#160B07] p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider border ${
                        selectedCard.category === 'funding'
                          ? 'bg-amber-400/15 text-amber-300 border-amber-300/35'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                      }`}
                    >
                      {selectedCard.category}
                    </span>
                    <span className="font-mono text-xs text-[#F7C5A0]">
                      {selectedCard.shortLabel}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                    {selectedCard.company}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCard(null)}
                  className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-sm leading-relaxed text-white/85">{selectedCard.title}</p>

              <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-white/55 font-mono">
                <span>{selectedCard.source}</span>
                <span>{formatRelativeTime(selectedCard.published_at)}</span>
              </div>

              <div className="flex items-center gap-2.5">
                {selectedCard.url && selectedCard.url !== '#' && (
                  <a
                    href={selectedCard.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#140A06] hover:bg-[#F5E7DC] transition-colors"
                  >
                    Read article
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
                <Link
                  to={isAuthenticated ? '/swipe' : '/login'}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F95B1C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF7138] transition-colors"
                >
                  {isAuthenticated ? 'Match roles' : 'Sign in to apply'}
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── "ALL UPDATES" SEARCHABLE DRAWER ─── */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md border-l border-white/15 bg-[#120805] flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Live Hiring &amp; Funding
                  </h2>
                  <p className="text-[11px] font-mono text-white/50">
                    {fetchedAt ? `Updated ${formatRelativeTime(fetchedAt)}` : 'Syncing...'} · Layoffs excluded
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Close drawer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3 border-b border-white/10 px-5 py-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search company, amount, or role..."
                    className="w-full rounded-lg border border-white/15 bg-black/35 pl-9 pr-3 py-2 text-xs text-white placeholder-white/40 focus:border-[#F95B1C] focus:outline-none"
                  />
                </div>
                <div className="inline-flex rounded-lg border border-white/10 bg-black/30 p-0.5">
                  {[
                    { id: 'all', label: `All (${cards.length})` },
                    { id: 'hiring', label: `Hiring (${hiringCount})` },
                    { id: 'funding', label: `Funding (${fundingCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDrawerTab(tab.id)}
                      className={`rounded-md px-3 py-1 text-[11px] font-medium transition-colors ${
                        drawerTab === tab.id
                          ? 'bg-[#F95B1C] text-white'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {filteredDrawer.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setSelectedCard(card);
                    }}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#F95B1C]/60 hover:bg-white/[0.06] p-3.5 text-left transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{card.company}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${
                          card.category === 'funding'
                            ? 'bg-amber-400/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {card.shortLabel}
                      </span>
                    </div>
                    <p className="text-xs text-white/70 line-clamp-2">{card.title}</p>
                    <p className="font-mono text-[10px] text-white/45">
                      {card.source} · {formatRelativeTime(card.published_at)}
                    </p>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── FULL-SCREEN MENU OVERLAY (triggered by top-right white "Menu" pill) ─── */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0502]/92 backdrop-blur-lg p-6"
          >
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="fixed top-4 right-5 sm:right-7 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#120804]"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>

            <nav
              onClick={(e) => e.stopPropagation()}
              className="flex flex-col items-center gap-5 text-center"
            >
              <Link
                to="/login"
                onClick={() => setMenuOpen(false)}
                className="font-serif italic text-4xl sm:text-6xl text-white hover:text-[#F95B1C] transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMenuOpen(false)}
                className="font-serif italic text-4xl sm:text-6xl text-white hover:text-[#F95B1C] transition-colors"
              >
                Create Account
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDrawerTab('hiring');
                  setDrawerOpen(true);
                }}
                className="font-serif italic text-4xl sm:text-6xl text-white hover:text-emerald-400 transition-colors"
              >
                Hiring Feed ({hiringCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDrawerTab('funding');
                  setDrawerOpen(true);
                }}
                className="font-serif italic text-4xl sm:text-6xl text-white hover:text-amber-300 transition-colors"
              >
                Funding Rounds ({fundingCount})
              </button>
              {isAuthenticated && (
                <Link
                  to="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F95B1C] px-6 py-2.5 text-sm font-semibold text-white"
                >
                  Open Dashboard <ArrowUpRight className="h-4 w-4" />
                </Link>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
