import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
  useMotionValueEvent,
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
  Play,
  Pause,
} from 'lucide-react';
import PortalRing from '../components/PortalRing';
import InteractiveWorld3D from '../components/InteractiveWorld3D';
import { useTechNews } from '../components/TechNewsFeed';
import { useApp } from '../context/AppContext';
import { formatRelativeTime } from '../services/freeApis';
import companyConfig from '../data/companies.json';

const PHASE_LABELS = {
  idle: 'Drag wall to spin',
  approaching: 'Bringing card forward',
  selected: 'Card in focus',
};

// Strictly verified Hiring (real job posts) & Funding (real named company only) — no unclear items, no duplicates!
const PLACEHOLDER_CO_RE = /^(global tech|global tech co|tech team|tech company|tech hiring|india startups|india gccs|bengaluru tech|startup|company|loading)$/i;
const OFF_TOPIC_RE = /\b(rice\s*cake|mochi|recipe|restaurant|cricket|movie|bollywood|horoscope|weather|pink\s*slip|shutdown|scare|fear|lawsuit|malpractice|cancels|cancelled)\b/i;

const CONFIGURED_COMPANIES = companyConfig.flatMap(({ companies }) => companies);
const COMPANY_ALIASES = new Map([
  ['tata consultancy services', 'tcs'],
  ['hcl technologies', 'hcltech'],
  ['hcl tech', 'hcltech'],
  ['larsen and toubro', 'l&t'],
  ['larsen & toubro', 'l&t'],
]);
const JOB_SOURCE_LABELS = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  smartrecruiters: 'SmartRecruiters',
};

function normalizeCompanyKey(value = '') {
  const clean = value.toLowerCase().replace(/\s+/g, ' ').trim();
  return COMPANY_ALIASES.get(clean) || clean;
}

function useOpportunityCards(liveJobs = []) {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } =
    useTechNews({ category: 'all', limit: 80 });

  const cards = useMemo(() => {
    const configuredByKey = new Map(CONFIGURED_COMPANIES.map((name) => [normalizeCompanyKey(name), name]));
    const grouped = new Map();
    const getGroup = (name) => {
      const key = normalizeCompanyKey(name);
      if (!key) return null;
      const company = configuredByKey.get(key) || name.trim();
      if (!grouped.has(key)) grouped.set(key, { company, items: [], seenUrls: new Set() });
      return grouped.get(key);
    };

    items.forEach((item) => {
      const key = normalizeCompanyKey(item.company);
      const company = configuredByKey.get(key);
      if (!company || !item.title || !item.url || !/^https?:\/\//i.test(item.url)) return;
      const group = getGroup(company);
      const urlKey = item.url.split('#')[0].replace(/\/$/, '').toLowerCase();
      if (!group || group.seenUrls.has(urlKey)) return;
      group.seenUrls.add(urlKey);
      group.items.push({
        id: item.id || urlKey,
        kind: 'news',
        category: 'news',
        shortLabel: 'NEWS',
        title: item.title,
        source: item.source || 'News publisher',
        url: item.url,
        published_at: item.published_at || null,
      });
    });

    liveJobs.forEach((entry) => {
      const companyName = (entry.job?.company_name || '').trim();
      const sourceLabel = JOB_SOURCE_LABELS[entry.source];
      const url = entry.job?.application_url || '';
      if (!companyName || !sourceLabel || !/^https:\//i.test(url) || !entry.job?.title) return;
      const group = getGroup(companyName);
      const urlKey = url.split('#')[0].replace(/\/$/, '').toLowerCase();
      if (!group || group.seenUrls.has(urlKey)) return;
      group.seenUrls.add(urlKey);
      group.items.push({
        id: entry.job_id || entry.job.id || urlKey,
        kind: 'job',
        category: 'hiring',
        shortLabel: 'HIRING',
        title: entry.job.title,
        location: entry.job.location || '',
        source: sourceLabel,
        url,
        published_at: entry.job.published_at || null,
      });
    });

    return [...grouped.entries()].map(([key, group]) => {
      const jobs = group.items.filter((item) => item.kind === 'job');
      const news = group.items.filter((item) => item.kind === 'news')
        .sort((a, b) => (Date.parse(b.published_at || '') || 0) - (Date.parse(a.published_at || '') || 0));
      const primary = jobs[0] || news[0];
      return {
        id: `company-${key}`,
        company: group.company,
        category: jobs.length ? 'hiring' : 'news',
        shortLabel: jobs.length ? 'HIRING' : 'NEWS',
        title: primary?.title || '',
        source: primary?.source || '',
        url: primary?.url || '',
        published_at: primary?.published_at || null,
        items: [...jobs, ...news],
      };
    }).sort((a, b) => {
      const aTime = Date.parse(a.published_at || '') || 0;
      const bTime = Date.parse(b.published_at || '') || 0;
      return bTime - aTime || a.company.localeCompare(b.company);
    });
  }, [items, liveJobs]);

  const pickAt = (i) =>
    cards.length > 0
      ? cards[((i % cards.length) + cards.length) % cards.length]
      : { id: 'sync', company: 'RecruitOS', category: 'hiring', shortLabel: 'Syncing', title: 'Syncing verified roles.' };

  return { cards, pickAt, provider, isLiveServer, fetchedAt, loading, refreshing, refresh };
}

export default function Landing() {
  const { liveJobs, isAuthenticated } = useApp();
  const { cards, pickAt, provider, isLiveServer, fetchedAt, refreshing, refresh } =
    useOpportunityCards(liveJobs);

  const [selectedCard, setSelectedCard] = useState(null);
  const [panelSide, setPanelSide] = useState('right'); // 'right' -> Josh shifts left; 'left' -> Josh shifts right
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('all');
  const [search, setSearch] = useState('');

  // Coordinated 3D scene state (updated only on state transitions, NEVER per frame!)
  const [autoPlay, setAutoPlay] = useState(true);
  const [activeInfo, setActiveInfo] = useState(null); // { card, slotIndex, total }
  const [charPhase, setCharPhase] = useState('idle');
  const [focusRequest, setFocusRequest] = useState(null);
  const [loadStatus, setLoadStatus] = useState({
    loading: true,
    progress: 0,
    usingFallback: false,
    modelName: 'Josh',
    error: null,
  });

  // Scene visibility flags so off-stage scenes stop painting/animating completely!
  const [showRingLayer, setShowRingLayer] = useState(true);
  const [worldActive, setWorldActive] = useState(false);

  const trackRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const wantRing = p < 0.43;
    const wantWorld = p > 0.14;
    setShowRingLayer((prev) => (prev === wantRing ? prev : wantRing));
    setWorldActive((prev) => (prev === wantWorld ? prev : wantWorld));
  });

  // Gentle, GPU-cheap scroll transforms (clamped scale so no huge texture allocation!)
  const ringScale = useTransform(scrollYProgress, [0, 0.34], [1, 2.25]);
  const ringOpacity = useTransform(scrollYProgress, [0, 0.24, 0.38], [1, 0.85, 0]);
  const centerCopyOpacity = useTransform(scrollYProgress, [0, 0.18], [1, 0]);
  const sideNotesOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0]);

  const floorOpacity = useTransform(scrollYProgress, [0.1, 0.36, 1], [0.2, 1, 1]);
  const worldOpacity = useTransform(scrollYProgress, [0.22, 0.44, 1], [0, 1, 1]);
  const hudOpacity = useTransform(scrollYProgress, [0.46, 0.62], [0, 1]);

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

  const stepToSlot = useCallback((delta) => {
    const base = activeInfo?.slotIndex ?? 0;
    const total = activeInfo?.total ?? 30;
    const next = ((base + delta) % total + total) % total;
    setFocusRequest({ slotIndex: next, openModal: false, nonce: Date.now() });
  }, [activeInfo]);

  const jumpIntoWorld = () => {
    const el = trackRef.current;
    if (!el) return;
    const targetY = el.offsetTop + el.offsetHeight * 0.56;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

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
  const isModalOpen = Boolean(selectedCard || drawerOpen || menuOpen);

  return (
    <div className="min-h-screen bg-[#0D0502] text-white selection:bg-[#F95B1C]/40 selection:text-white">
      {/* ─── CRISP MINIMAL TOP HEADER (zero heavy backdrop blur!) ─── */}
      <header className="fixed top-0 inset-x-0 z-40 pointer-events-none">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-7">
          <Link
            to="/"
            className="pointer-events-auto font-display text-[19px] font-bold tracking-[-0.04em] text-white"
          >
            RecruitOS
          </Link>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDrawerTab('hiring');
                setDrawerOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#120805]/80 px-3.5 py-1.5 text-[11.5px] font-medium text-white hover:border-white/55 transition-colors"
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
              title="Funding updates"
              aria-label="Funding updates"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#120805]/80 text-amber-300 hover:border-white/55 transition-colors"
            >
              <TrendingUp className="h-3.5 w-3.5" />
            </button>

            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="inline-flex items-center rounded-full bg-[#F95B1C] px-4 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#FF7138] transition-colors"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign in'}
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center rounded-full bg-white px-4 py-1.5 text-[11.5px] font-semibold text-[#120804] hover:bg-[#F5E7DC] transition-colors"
            >
              Menu
            </button>
          </div>
        </div>
      </header>

      {/* ─── SCROLL-DRIVEN 2-SCENE EXPERIENCE (240vh sticky stage — fast & responsive!) ─── */}
      <section ref={trackRef} className="relative h-[240vh] w-full">
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0D0502]">
          {/* Static warm orange-amber radial atmosphere (no crushed dark corners!) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 52%, #E86A22 0%, #B84212 38%, #632209 74%, #3B1305 100%)',
            }}
          />

          {/* Warm Canyon Terrain Backdrop (visible during Ring→3D transition) */}
          <motion.div
            style={{ opacity: floorOpacity }}
            className="pointer-events-none absolute inset-0 z-[2] will-change-[opacity]"
          >
            <img
              src="/hero-floor.jpg"
              alt="Warm orange canyon backdrop"
              className="h-full w-full object-cover object-bottom brightness-125 saturate-125"
              decoding="async"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(168, 60, 14, 0.55) 0%, rgba(217, 91, 28, 0.18) 45%, rgba(190, 68, 16, 0.25) 100%)',
              }}
            />
          </motion.div>

          {/* SCENE 2: UNIFIED 60FPS THREE.JS WORLD (Josh + 3-Row Curved Cylinder Wall) */}
          <motion.div
            style={{ opacity: worldOpacity }}
            className="absolute inset-0 z-10 will-change-[opacity]"
          >
            <InteractiveWorld3D
              cards={cards}
              active={worldActive}
              autoPlay={autoPlay && !isModalOpen}
              modalOpen={Boolean(selectedCard)}
              panelSide={panelSide}
              focusRequest={focusRequest}
              onSelectCard={(card, side) => {
                if (side === 'left' || side === 'right') setPanelSide(side);
                setSelectedCard(card);
              }}
              onDismissPanel={() => setSelectedCard(null)}
              onActiveCardChange={(info) => setActiveInfo(info)}
              onPhaseChange={(phase) => setCharPhase(phase)}
              onLoadStatus={setLoadStatus}
            />

            {/* Subtle cinematic edge vignette so foreground Josh & beveled plaques pop with contrast */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 48%, rgba(20,6,2,0.34) 84%, rgba(12,3,1,0.58) 100%)',
              }}
            />

            {/* Light loading indicator while Josh GLB streams in */}
            <AnimatePresence>
              {worldActive && loadStatus.loading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-x-0 top-20 z-20 flex justify-center px-4"
                >
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-[#2A0E04]/85 px-4 py-1.5 text-[11px] font-medium text-[#FFE6D0] shadow-lg">
                    <span className="h-2 w-2 rounded-full bg-[#FDBA74] animate-pulse" />
                    <span>
                      Loading 3D scene
                      {loadStatus.progress > 0 ? ` · ${loadStatus.progress}%` : '…'}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* SCENE 1: CURVED SVG ANNULAR DOUBLE RING (completely hidden past p=0.43 for zero lag!) */}
          <motion.div
            style={{
              scale: ringScale,
              opacity: ringOpacity,
              visibility: showRingLayer ? 'visible' : 'hidden',
            }}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center will-change-transform"
          >
            <div className={showRingLayer ? 'pointer-events-auto flex items-center justify-center' : 'hidden'}>
              <PortalRing
                outerCards={outerRingCards}
                innerCards={innerRingCards}
                onSelect={setSelectedCard}
              />
            </div>
          </motion.div>

          {/* Scene 1 Center Serif Headline */}
          <motion.div
            style={{
              opacity: centerCopyOpacity,
              visibility: showRingLayer ? 'visible' : 'hidden',
            }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6 text-center"
          >
            <div className="space-y-2.5">
              <h1 className="font-display text-[32px] sm:text-[46px] font-medium tracking-[-0.03em] leading-[1.03] text-white">
                Hiring Now.
                <br />
                <span className="font-serif italic font-normal text-[#FFF1E6]">
                  Live tech feed.
                </span>
              </h1>
              <button
                type="button"
                onClick={jumpIntoWorld}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#120805]/75 px-3.5 py-1 text-[11px] font-medium text-[#FCE7D6] hover:border-[#F95B1C] transition-colors"
              >
                Enter 3D feed <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          </motion.div>

          {/* Scene 1 Edge Micro-Captions */}
          <motion.div
            style={{
              opacity: sideNotesOpacity,
              visibility: showRingLayer ? 'visible' : 'hidden',
            }}
            className="pointer-events-none hidden lg:flex absolute inset-x-7 top-1/2 -translate-y-1/2 z-30 justify-between items-center"
          >
            <p className="max-w-[168px] text-[11px] leading-[1.45] text-white/75">
              Live hiring openings &amp; startup funding tracked across Google, Amazon, Nvidia &amp; India tech.
            </p>
            <p className="max-w-[168px] text-right text-[11px] leading-[1.45] text-white/75">
              Scroll to meet the interactive guide exploring every card in 3D.
            </p>
          </motion.div>

          {/* Scene 1 Bottom-Left Scroll Cue */}
          <motion.button
            type="button"
            onClick={jumpIntoWorld}
            style={{
              opacity: sideNotesOpacity,
              visibility: showRingLayer ? 'visible' : 'hidden',
            }}
            className="absolute bottom-5 left-5 sm:left-7 z-30 inline-flex items-center gap-1.5 text-[11px] text-white/75 hover:text-white transition-colors"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            <span>Scroll to step into the feed</span>
          </motion.button>

          {/* SCENE 2 COORDINATED HUD (Left bottom — crisp mobile-safe spacing, zero clipped buttons!) */}
          <motion.div
            style={{ opacity: hudOpacity }}
            className="absolute bottom-5 left-4 right-[138px] sm:right-auto sm:left-7 z-30 max-w-sm"
          >
            <div className="rounded-xl border border-white/20 bg-[#230C04]/88 p-2.5 sm:p-3 shadow-2xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      charPhase === 'selected'
                        ? 'bg-emerald-400'
                        : 'bg-[#F97316]'
                    }`}
                  />
                  <span className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-wider text-[#FFE2C6] truncate">
                    {PHASE_LABELS[charPhase] || 'Drag wall to spin'}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => stepToSlot(-1)}
                    aria-label="Previous card"
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-white/20 text-white/90 hover:bg-white/15"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPlay((v) => !v)}
                    aria-label={autoPlay ? 'Pause idle rotation' : 'Play idle rotation'}
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-white/20 text-white/90 hover:bg-white/15"
                  >
                    {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepToSlot(1)}
                    aria-label="Next card"
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-white/20 text-white/90 hover:bg-white/15"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {activeInfo?.card && (
                <button
                  type="button"
                  onClick={() => setSelectedCard(activeInfo.card)}
                  className="w-full text-left group flex items-center justify-between gap-2 pt-1 border-t border-white/15"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] sm:text-xs font-semibold text-white truncate group-hover:text-[#FDBA74] transition-colors">
                      {activeInfo.card.company} ·{' '}
                      <span className="font-mono font-normal text-[#FDE68A]">
                        {activeInfo.card.shortLabel}
                      </span>
                    </p>
                    <p className="hidden sm:block text-[11px] text-white/70 truncate">
                      {activeInfo.card.title}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-white/60 group-hover:text-white" />
                </button>
              )}
            </div>
          </motion.div>

          {/* Fixed Bottom-Right White "All updates" Pill */}
          <button
            type="button"
            onClick={() => {
              setDrawerTab('all');
              setDrawerOpen(true);
            }}
            className="fixed bottom-5 right-4 sm:right-7 z-40 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold text-[#120804] shadow-xl hover:bg-[#F5E7DC] transition-colors whitespace-nowrap"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            All updates
          </button>
        </div>
      </section>

      {/* ─── SLIM FOOTER ─── */}
      <footer className="relative z-10 border-t border-white/10 bg-[#0A0402] px-5 py-10 sm:px-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-white">
              RecruitOS · Interactive Hiring &amp; Funding Feed
            </p>
            <p className="text-xs text-white/50">
              {isLiveServer ? 'Connected to FastAPI Live RSS' : provider} · Layoffs excluded · Updated{' '}
              {fetchedAt ? formatRelativeTime(fetchedAt) : 'just now'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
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

      {/* ─── SIDE-BY-SIDE COMPANY DETAIL PANEL (centered cohesive pair beside Josh, no dark backdrop!) ─── */}
      <AnimatePresence>
        {selectedCard && (
          <div className="fixed inset-0 z-50 pointer-events-none flex items-end sm:items-center justify-center p-4 pb-20 sm:p-6">
            <div
              className={`w-full sm:w-[380px] lg:w-[410px] max-w-md transition-transform duration-300 ${
                panelSide === 'left'
                  ? 'sm:-translate-x-[155px] lg:-translate-x-[185px]'
                  : 'sm:translate-x-[155px] lg:translate-x-[185px]'
              }`}
            >
              <motion.aside
                role="dialog"
                aria-label={`${selectedCard.company} details`}
                initial={{
                  opacity: 0,
                  x: panelSide === 'left' ? -56 : 56,
                  scale: 0.96,
                }}
                animate={{
                  opacity: 1,
                  x: 0,
                  scale: 1,
                }}
                exit={{
                  opacity: 0,
                  x: panelSide === 'left' ? -56 : 56,
                  scale: 0.96,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 29, mass: 0.85 }}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full rounded-2xl border border-white/20 bg-[#140804]/95 p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.62)] space-y-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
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
                    <h3 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-tight">
                      {selectedCard.company}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="shrink-0 rounded-lg border border-white/10 p-1.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                    aria-label="Close panel"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-white/88">{selectedCard.title}</p>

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
              </motion.aside>
            </div>
          </div>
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
            className="fixed inset-0 z-50 flex justify-end bg-black/70"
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
                {filteredDrawer.map((card, i) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      const slotIdx = Math.max(0, cards.findIndex((c) => c.id === card.id)) % 30;
                      setDrawerOpen(false);
                      jumpIntoWorld();
                      setFocusRequest({ slotIndex: slotIdx, openModal: true, nonce: Date.now() });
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

      {/* ─── FULL-SCREEN MENU OVERLAY ─── */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0502]/95 p-6"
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
