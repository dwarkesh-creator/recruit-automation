import { useState, useRef, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowUpRight,
  ArrowDown,
  X,
  LayoutGrid,
  RefreshCw,
  Search,
  TrendingUp,
  Briefcase,
} from 'lucide-react';
import { useTechNews } from '../components/TechNewsFeed';
import { useApp } from '../context/AppContext';
import { formatRelativeTime } from '../services/freeApis';

// Rich warm editorial gradients echoing the glossy artwork tiles in the reference reel
const TILE_PALETTES = [
  'linear-gradient(135deg, #271535 0%, #581C87 48%, #0F172A 100%)',
  'linear-gradient(135deg, #0D2036 0%, #1D4ED8 52%, #0C1222 100%)',
  'linear-gradient(135deg, #34160A 0%, #C2410C 55%, #160A05 100%)',
  'linear-gradient(135deg, #0B2621 0%, #0F766E 52%, #071412 100%)',
  'linear-gradient(135deg, #2B1726 0%, #9D174D 50%, #140912 100%)',
  'linear-gradient(135deg, #23190D 0%, #B45309 52%, #130C06 100%)',
  'linear-gradient(135deg, #171D34 0%, #4338CA 52%, #0B0D18 100%)',
  'linear-gradient(135deg, #1F1F23 0%, #52525B 52%, #0D0D10 100%)',
];

function makeFallbackShortLabel(item) {
  if (item.short_label) return item.short_label;
  if (item.category === 'funding') return 'Funding Round';
  return 'Hiring Engineers';
}

// Compute compact Hiring + Funding items (strictly NO layoffs!)
function useOpportunityCards(liveJobs = []) {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } =
    useTechNews({ category: 'opportunities', limit: 40 });

  const combined = useMemo(() => {
    // 1. Live Hiring & Funding stories from FastAPI backend (zero layoffs!)
    const newsCards = items
      .filter((it) => it.category === 'hiring' || it.category === 'funding')
      .map((it) => ({
        id: `news-${it.id}`,
        company: it.company || (it.category === 'funding' ? 'Startup' : 'Tech Team'),
        category: it.category,
        shortLabel: makeFallbackShortLabel(it),
        title: it.title,
        source: it.source,
        url: it.url,
        published_at: it.published_at,
        kind: 'news',
      }));

    // 2. Real exact opening counts from live public job APIs (Remotive / Arbeitnow)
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

    const jobCards = Array.from(grouped.values()).slice(0, 10).map((g, i) => ({
      id: `jobcount-${i}-${g.company}`,
      company: g.company,
      category: 'hiring',
      shortLabel: `${g.count} Open ${g.count === 1 ? 'Role' : 'Roles'}`,
      title: `${g.company} is actively hiring: ${g.sampleRole} (${g.location})`,
      source: g.source,
      url: g.url,
      published_at: new Date().toISOString(),
      kind: 'openings',
    }));

    // Interleave job-count cards and live news cards so both Hiring counts & Funding shine
    const merged = [];
    const maxLen = Math.max(newsCards.length, jobCards.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < newsCards.length) merged.push(newsCards[i]);
      if (i < jobCards.length && i % 2 === 0) merged.push(jobCards[i]);
    }
    const usedIds = new Set(merged.map((m) => m.id));
    jobCards.forEach((jc) => {
      if (!usedIds.has(jc.id)) merged.push(jc);
    });

    // Safe placeholder tiles only while initial fetch is in flight (never fake numbers)
    if (merged.length === 0) {
      return [
        'Google', 'Amazon', 'Microsoft', 'Nvidia', 'Flipkart', 'Swiggy',
        'Zomato', 'Razorpay', 'Infosys', 'TCS', 'Atlassian', 'Zepto',
      ].map((co, i) => ({
        id: `loading-${i}`,
        company: co,
        category: i % 3 === 0 ? 'funding' : 'hiring',
        shortLabel: i % 3 === 0 ? 'Syncing Rounds…' : 'Syncing Roles…',
        title: `Fetching latest verified ${i % 3 === 0 ? 'funding' : 'hiring'} updates for ${co}.`,
        source: 'Live Server',
        url: '#',
        published_at: new Date().toISOString(),
        kind: 'loading',
      }));
    }

    return merged;
  }, [items, liveJobs]);

  // Pad cleanly to fill both concentric rings + 3D wall rows seamlessly
  const pickAt = (i) => combined[i % combined.length];

  return {
    cards: combined,
    pickAt,
    provider,
    isLiveServer,
    fetchedAt,
    loading,
    refreshing,
    refresh,
  };
}

// Single sleek glowing tile used inside the concentric ring
function RingCardTile({ card, index, radius, angleDeg, compact = false, onSelect }) {
  const rad = (angleDeg * Math.PI) / 180;
  const x = Math.cos(rad) * radius;
  const y = Math.sin(rad) * radius;
  const palette = TILE_PALETTES[index % TILE_PALETTES.length];
  const isFunding = card.category === 'funding';

  return (
    <button
      type="button"
      onClick={() => onSelect(card)}
      aria-label={`${card.company}: ${card.shortLabel}`}
      className="group absolute left-1/2 top-1/2 focus:outline-none"
      style={{
        width: compact ? 104 : 138,
        height: compact ? 52 : 66,
        marginLeft: compact ? -52 : -69,
        marginTop: compact ? -26 : -33,
        transform: `translate(${x}px, ${y}px) rotate(${angleDeg + 90}deg)`,
      }}
    >
      <div
        className="relative h-full w-full overflow-hidden rounded-[7px] border border-white/20 px-2.5 py-2 text-left transition-transform duration-200 group-hover:scale-110 group-hover:border-[#FF8C42] shadow-[0_10px_28px_-10px_rgba(0,0,0,0.85)]"
        style={{ background: palette }}
      >
        {/* Subtle top glossy reflection sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 100%)',
          }}
        />
        <div className="relative z-10 flex h-full flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[10px] font-semibold tracking-tight text-white">
              {card.company}
            </span>
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isFunding ? 'bg-amber-300' : 'bg-emerald-400'
              }`}
            />
          </div>
          <p className="truncate font-mono text-[9.5px] font-medium text-white/90">
            {card.shortLabel}
          </p>
        </div>
      </div>
    </button>
  );
}

// Single rich 3D wall card placed behind the horizon figure (mirrors frames 00:02–00:06)
function WallNewsCard({ card, index, onSelect }) {
  const palette = TILE_PALETTES[index % TILE_PALETTES.length];
  const isFunding = card.category === 'funding';

  return (
    <button
      type="button"
      onClick={() => onSelect(card)}
      className="group relative shrink-0 w-[236px] sm:w-[268px] h-[138px] sm:h-[152px] overflow-hidden rounded-xl border border-white/15 p-4 text-left transition-all duration-300 hover:scale-[1.06] hover:-translate-y-1 hover:border-[#FF8C42]/90 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.85)] focus:outline-none"
      style={{ background: palette }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.22), transparent 55%), linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.52) 100%)',
        }}
      />
      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
              isFunding
                ? 'bg-amber-300/20 text-amber-200 border border-amber-300/35'
                : 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/35'
            }`}
          >
            {isFunding ? 'Funding' : 'Hiring'}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-white/60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
        </div>

        <div className="space-y-1">
          <p className="font-display text-lg font-bold tracking-tight text-white truncate">
            {card.company}
          </p>
          <p className="font-mono text-xs font-medium text-[#FDE6D2] truncate">
            {card.shortLabel}
          </p>
          <p className="text-[10px] text-white/65 truncate">
            {card.source} · {formatRelativeTime(card.published_at)}
          </p>
        </div>
      </div>
    </button>
  );
}

export default function Landing() {
  const { liveJobs, isAuthenticated } = useApp();
  const { cards, pickAt, provider, isLiveServer, fetchedAt, refreshing, refresh } =
    useOpportunityCards(liveJobs);

  const [selectedCard, setSelectedCard] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('all'); // all | hiring | funding
  const [search, setSearch] = useState('');

  // Track vertical scroll across the cinematic 300vh portal showcase
  const trackRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  // Pure GPU transform & opacity choreography (mirrors 00:00 -> 00:06 of reel)
  const ringScale = useTransform(scrollYProgress, [0, 0.42], [1, 2.55]);
  const ringOpacity = useTransform(scrollYProgress, [0, 0.28, 0.44], [1, 0.85, 0]);
  const centerCopyOpacity = useTransform(scrollYProgress, [0, 0.24], [1, 0]);
  const centerCopyScale = useTransform(scrollYProgress, [0, 0.28], [1, 0.9]);
  const sideNotesOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);

  const horizonOpacity = useTransform(scrollYProgress, [0.14, 0.46, 1], [0, 1, 1]);
  const horizonScale = useTransform(scrollYProgress, [0.14, 0.7, 1], [1.08, 1.02, 1.0]);

  const wallOpacity = useTransform(scrollYProgress, [0.42, 0.62, 1], [0, 1, 1]);
  const wallY = useTransform(scrollYProgress, [0.42, 0.68, 1], [65, 0, -14]);

  const wallHintOpacity = useTransform(scrollYProgress, [0.68, 0.82], [0, 1]);

  // Close modal/drawer with Escape key
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSelectedCard(null);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const outerRingCards = useMemo(() => Array.from({ length: 16 }, (_, i) => pickAt(i)), [cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const innerRingCards = useMemo(() => Array.from({ length: 10 }, (_, i) => pickAt(i + 5)), [cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const topWallRow = useMemo(() => {
    const base = Array.from({ length: 8 }, (_, i) => pickAt(i));
    return [...base, ...base];
  }, [cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const bottomWallRow = useMemo(() => {
    const base = Array.from({ length: 8 }, (_, i) => pickAt(i + 8));
    return [...base, ...base];
  }, [cards]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div className="min-h-screen bg-[#0D0603] text-white selection:bg-[#F95B1C]/40 selection:text-white">
      {/* ─── FIXED EDITORIAL TOP HEADER (Matches reel 00:00) ─── */}
      <header className="fixed top-0 inset-x-0 z-40">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="font-display text-[17px] font-bold tracking-[-0.03em] text-white">
            Recruit<span className="font-serif italic font-normal text-[#F7C5A0]">OS</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerTab('hiring');
                setDrawerOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-white/90 hover:border-white/45 transition-colors"
            >
              <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
              Hiring
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab('funding');
                setDrawerOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/25 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-white/90 hover:border-white/45 transition-colors"
            >
              <TrendingUp className="h-3.5 w-3.5 text-amber-300" />
              Funding
            </button>

            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="inline-flex items-center rounded-full bg-[#F95B1C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF7138] transition-colors"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </Link>
            <Link
              to={isAuthenticated ? '/swipe' : '/register'}
              className="inline-flex items-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#140A06] hover:bg-[#F7E5D7] transition-colors"
            >
              {isAuthenticated ? 'Open deck' : 'Join'}
            </Link>
          </div>
        </div>
      </header>

      {/* ─── PINNED SCROLL-DRIVEN REEL SHOWCASE (300vh) ─── */}
      <section ref={trackRef} className="relative h-[280vh] w-full">
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0D0603]">
          {/* Base warm copper/amber radial atmosphere behind concentric ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(194, 88, 32, 0.62) 0%, rgba(108, 42, 16, 0.44) 34%, rgba(28, 12, 6, 0.85) 66%, #0B0502 100%)',
            }}
          />

          {/* ── SCENE 2 & 3 BACKDROP: Bespoke warm misty desert canyon horizon ── */}
          <motion.div
            style={{ opacity: horizonOpacity, scale: horizonScale }}
            className="pointer-events-none absolute inset-0"
          >
            <img
              src="/hero-horizon.jpg"
              alt="Warm desert canyon horizon"
              className="h-full w-full object-cover object-center"
            />
            {/* Soft top & bottom dark vignette so white typography & cards stay ultra-readable */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(14, 7, 4, 0.78) 0%, rgba(14, 7, 4, 0.16) 40%, rgba(14, 7, 4, 0.08) 72%, rgba(11, 5, 2, 0.88) 100%)',
              }}
            />
          </motion.div>

          {/* ── SCENE 3: Interactive 3D Perspective Hiring & Funding Wall BEHIND horizon focus ── */}
          <motion.div
            style={{ opacity: wallOpacity, y: wallY }}
            className="absolute inset-x-0 top-[11vh] z-10 flex flex-col gap-5 sm:gap-7 overflow-hidden wall-hover-pause"
          >
            {/* Subtle section label above wall */}
            <div className="mx-auto flex items-center gap-3 px-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 backdrop-blur-md px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[#F7C5A0]">
                <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
                Live Hiring &amp; Funding Wall · Click any card
              </span>
            </div>

            {/* Row 1: Curved 3D perspective drift left */}
            <div
              className="w-full overflow-hidden py-2"
              style={{
                perspective: '1150px',
                maskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
              }}
            >
              <div
                className="flex w-max gap-5 animate-wall-left"
                style={{ transform: 'rotateX(6deg)' }}
              >
                {topWallRow.map((card, i) => (
                  <WallNewsCard
                    key={`top-${card.id}-${i}`}
                    card={card}
                    index={i}
                    onSelect={setSelectedCard}
                  />
                ))}
              </div>
            </div>

            {/* Row 2: Slightly offset & drifting right for cinematic depth */}
            <div
              className="w-full overflow-hidden py-2"
              style={{
                perspective: '1150px',
                maskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
              }}
            >
              <div
                className="flex w-max gap-5 animate-wall-right"
                style={{ transform: 'rotateX(4deg)' }}
              >
                {bottomWallRow.map((card, i) => (
                  <WallNewsCard
                    key={`bot-${card.id}-${i}`}
                    card={card}
                    index={i + 3}
                    onSelect={setSelectedCard}
                  />
                ))}
              </div>
            </div>
          </motion.div>

          {/* ── SCENE 1: Double Concentric Rotating News Card Ring (00:00 of reel) ── */}
          <motion.div
            style={{ scale: ringScale, opacity: ringOpacity }}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center ring-hover-pause"
          >
            {/* Inner glow core ring */}
            <div
              className="relative h-[680px] w-[680px] sm:h-[760px] sm:w-[760px] scale-[0.58] sm:scale-[0.76] lg:scale-[0.9] pointer-events-auto"
            >
              {/* Soft warm halo inside aperture */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[330px] w-[330px] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(217, 119, 54, 0.34) 0%, rgba(120, 53, 15, 0.22) 55%, transparent 78%)',
                }}
              />

              {/* Outer ring (16 compact Hiring & Funding cards, clockwise) */}
              <div className="absolute inset-0 animate-ring-cw">
                {outerRingCards.map((card, idx) => (
                  <RingCardTile
                    key={`outer-${card.id}-${idx}`}
                    card={card}
                    index={idx}
                    radius={300}
                    angleDeg={(idx / outerRingCards.length) * 360}
                    onSelect={setSelectedCard}
                  />
                ))}
              </div>

              {/* Inner ring (10 compact Hiring & Funding cards, counter-clockwise) */}
              <div className="absolute inset-0 animate-ring-ccw">
                {innerRingCards.map((card, idx) => (
                  <RingCardTile
                    key={`inner-${card.id}-${idx}`}
                    card={card}
                    index={idx + 4}
                    radius={208}
                    angleDeg={(idx / innerRingCards.length) * 360}
                    compact
                    onSelect={setSelectedCard}
                  />
                ))}
              </div>
            </div>
          </motion.div>

          {/* Center Editorial Title inside the Ring Aperture (00:00 of reel) */}
          <motion.div
            style={{ opacity: centerCopyOpacity, scale: centerCopyScale }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6 text-center"
          >
            <div className="max-w-xs sm:max-w-sm space-y-2">
              <h1 className="font-display text-[30px] sm:text-[42px] font-medium tracking-[-0.03em] leading-[1.05] text-white">
                Hiring Now.
                <br />
                <span className="font-serif italic font-normal text-[#FCE7D6]">
                  Live tech feed.
                </span>
              </h1>
              <p className="text-[11px] sm:text-xs text-white/70">
                Click any box to read live hiring &amp; funding updates
              </p>
            </div>
          </motion.div>

          {/* Minimal Left & Right Viewport Micro-Captions (exact reel framing) */}
          <motion.div
            style={{ opacity: sideNotesOpacity }}
            className="pointer-events-none hidden lg:flex absolute inset-x-8 top-1/2 -translate-y-1/2 z-20 justify-between items-center"
          >
            <p className="max-w-[170px] text-[11px] leading-relaxed text-white/65">
              Real-time hiring openings &amp; startup funding tracked across Big Tech and India.
            </p>
            <p className="max-w-[170px] text-right text-[11px] leading-relaxed text-white/65">
              Sign in to upload your resume and access your ranked placement queue.
            </p>
          </motion.div>

          {/* Bottom-Center CTA once scrolled into Scene 3 */}
          <motion.div
            style={{ opacity: wallHintOpacity }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5"
          >
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="rounded-full bg-[#F95B1C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#FF7138] transition-colors shadow-lg"
            >
              {isAuthenticated ? 'Go to Dashboard' : 'Sign in to Match Jobs'}
            </Link>
            <Link
              to={isAuthenticated ? '/swipe' : '/register'}
              className="rounded-full border border-white/25 bg-black/50 backdrop-blur-md px-5 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors"
            >
              {isAuthenticated ? 'Open Swipe Deck' : 'Create Account'}
            </Link>
          </motion.div>

          {/* Bottom-Left Scroll Cue (matches reel) */}
          <motion.div
            style={{ opacity: sideNotesOpacity }}
            className="pointer-events-none absolute bottom-5 left-5 sm:left-8 z-30 flex items-center gap-1.5 text-[11px] text-white/65"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Scroll to step inside</span>
          </motion.div>

          {/* Bottom-Right Floating "All updates" Pill (matches "All works" in reel) */}
          <button
            type="button"
            onClick={() => {
              setDrawerTab('all');
              setDrawerOpen(true);
            }}
            className="fixed bottom-5 right-5 sm:right-8 z-40 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#140A06] shadow-xl hover:bg-[#F7E5D7] transition-colors"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            All updates
            <span className="font-mono text-[10px] text-[#7C2D12] ml-0.5">
              {cards.length}
            </span>
          </button>
        </div>
      </section>

      {/* ─── COMPACT LIVE FEED SUMMARY BELOW PORTAL ─── */}
      <section className="relative z-10 border-t border-white/10 bg-[#0D0603] px-5 py-14 sm:px-8">
        <div className="mx-auto max-w-6xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#F7C5A0]">
              {isLiveServer ? 'Connected · FastAPI Live RSS' : provider}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              <span className="text-emerald-400">{hiringCount}</span> hiring updates &amp;{' '}
              <span className="text-amber-300">{fundingCount}</span> funding rounds right now.
            </h2>
            <p className="text-sm text-white/60 max-w-xl">
              Strictly hiring and funding news only — layoffs filtered out. Sign in when you are ready to match your resume and swipe jobs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-4 py-2.5 text-xs font-medium text-white hover:bg-white/[0.1] transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh feed
            </button>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F95B1C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#FF7138] transition-colors"
            >
              Sign in with Lamp UI
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ─── INTERACTIVE NEWS CARD DETAIL MODAL ─── */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedCard(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#160D09] p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-sm px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider border ${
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
                  <h3 className="font-display text-xl font-bold text-white">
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
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#140A06] hover:bg-[#F7E5D7] transition-colors"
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
              className="h-full w-full max-w-md border-l border-white/15 bg-[#120A07] flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Live Hiring &amp; Funding
                  </h2>
                  <p className="text-[11px] font-mono text-white/50">
                    {fetchedAt ? `Updated ${formatRelativeTime(fetchedAt)}` : 'Syncing...'}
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
                    placeholder="Filter company or amount..."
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
    </div>
  );
}
