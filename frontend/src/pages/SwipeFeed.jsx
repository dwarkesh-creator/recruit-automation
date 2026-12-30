import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useTransform, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  Heart,
  RotateCcw,
  MapPin,
  Briefcase,
  ExternalLink,
  SlidersHorizontal,
  Globe2,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Bookmark,
} from 'lucide-react';
import { matchingAPI } from '../services/api';
import { useApp, normalizeJobKey } from '../context/AppContext';
import { isValidJobUrl, normalizePayText } from '../services/freeApis';
import PrepareDrawer from '../components/PrepareDrawer';

const ROLE_CHIPS = ['Frontend', 'Backend', 'Full Stack', 'Python', 'React', 'Data'];
const LOCATION_CHIPS = ['Bengaluru', 'Hyderabad', 'Pune', 'Mumbai', 'Noida', 'Remote'];

function SingleJobCard({ match, onAction, isDemoMode }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-9, 0, 9]);
  const interestedOpacity = useTransform(x, [35, 110], [0, 1]);
  const skipOpacity = useTransform(x, [-110, -35], [1, 0]);

  const job = match.job || {};
  const isLiveCard = ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'remotive', 'arbeitnow'].includes(match.source);
  const payText = normalizePayText(job.package_min, job.package_max, job.salary_text);
  const hasScore = typeof match.match_score === 'number' && !Number.isNaN(match.match_score);
  const shortReasons = Array.isArray(match.match_details?.reasons)
    ? match.match_details.reasons.slice(0, 2)
    : [];
  const skills = Array.isArray(job.required_skills) ? job.required_skills.filter(Boolean) : [];
  const matchedSet = new Set(
    (match.match_details?.matched_skills || []).map((s) => String(s).toLowerCase().trim())
  );

  const handleDragEnd = (_, info) => {
    if (info.offset.x > 105 || info.velocity.x > 480) onAction('interested', match);
    else if (info.offset.x < -105 || info.velocity.x < -480) onAction('skip', match);
  };

  return (
    <motion.article
      key={match.id}
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={handleDragEnd}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 310, damping: 28 }}
      className="relative w-full min-w-0 rounded-2xl bg-[#180D08] border border-line shadow-float overflow-hidden cursor-grab active:cursor-grabbing select-none"
    >
      {/* Swipe Stamps */}
      <motion.div
        style={{ opacity: interestedOpacity }}
        className="pointer-events-none absolute top-5 left-5 z-20 -rotate-12 rounded-lg border-2 border-[#F95B1C] bg-[#0D0502]/95 px-3 py-1 font-display text-xs font-bold tracking-wider text-[#FDBA74]"
      >
        INTERESTED
      </motion.div>
      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-5 right-5 z-20 rotate-12 rounded-lg border-2 border-rose-400 bg-[#0D0502]/95 px-3 py-1 font-display text-xs font-bold tracking-wider text-rose-300"
      >
        SKIP
      </motion.div>

      <div className="p-5 sm:p-6 space-y-5 min-w-0">
        {/* Company + Badge + Optional Match Score */}
        <div className="space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#21120B] border border-line font-display text-sm font-bold text-[#F8EFEA] overflow-hidden">
                {job.logo ? (
                  <img
                    src={job.logo}
                    alt={job.company_name}
                    className="h-full w-full object-contain bg-white p-1"
                    draggable={false}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      const next = e.currentTarget.nextElementSibling;
                      if (next) next.style.display = 'flex';
                    }}
                  />
                ) : null}
                <span
                  className="items-center justify-center w-full h-full"
                  style={{ display: job.logo ? 'none' : 'flex' }}
                >
                  {job.badge || (job.company_name || 'CO').slice(0, 2).toUpperCase()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-[#E8D5C8] truncate max-w-full">
                    {job.company_name}
                  </p>
                  {isLiveCard ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300 shrink-0">
                      <Globe2 className="h-2.5 w-2.5" /> Live
                    </span>
                  ) : (
                    <span className="badge-demo shrink-0">Demo</span>
                  )}
                </div>
              </div>
            </div>

            {hasScore && (
              <div className="shrink-0 flex flex-col items-end gap-0.5">
                <span className="rounded-full bg-[#F95B1C]/15 border border-[#FB923C]/35 px-3 py-1 font-mono text-xs font-semibold text-[#FDBA74] whitespace-nowrap">
                  {Math.round(match.match_score)}% match
                </span>
                {!isLiveCard && isDemoMode && (
                  <span className="font-mono text-[9px] uppercase tracking-wide text-[#9E877A]">
                    Sample
                  </span>
                )}
              </div>
            )}
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F8EFEA] leading-snug break-words">
            {job.title}
          </h2>
        </div>

        {/* Location, Work Type, and Pay (only if known) */}
        <div className="flex flex-wrap gap-2 min-w-0">
          {job.location && (
            <span className="badge-neutral max-w-full truncate">
              <MapPin className="h-3 w-3 text-[#9E877A] shrink-0" />
              <span className="truncate">{job.location}</span>
            </span>
          )}
          {job.work_type && (
            <span className="badge-neutral shrink-0">
              <Briefcase className="h-3 w-3 text-[#9E877A]" /> {job.work_type}
            </span>
          )}
          {payText && (
            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 font-mono text-xs font-medium text-emerald-300 max-w-full truncate">
              {payText}
            </span>
          )}
        </div>

        {/* Match Reasons — only shown when score & reasons are genuinely computed */}
        {hasScore && shortReasons.length > 0 && (
          <div className="rounded-xl bg-[#130905] border border-line p-4 space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#9E877A]">
              Why it matches
            </p>
            <ul className="space-y-2">
              {shortReasons.map((reason, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs sm:text-[13px] text-[#E8D5C8] leading-relaxed"
                >
                  <CheckCircle2 className="h-4 w-4 text-[#FB923C] shrink-0 mt-0.5" />
                  <span className="min-w-0 break-words">{reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Required Skills */}
        {skills.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#9E877A]">
              Required skills
            </p>
            <div className="flex flex-wrap gap-1.5">
              {skills.map((skill) => {
                const lower = skill.toLowerCase().trim();
                const isMatched = Array.from(matchedSet).some(
                  (ms) => ms === lower || lower.includes(ms) || ms.includes(lower)
                );
                return (
                  <span
                    key={skill}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      isMatched
                        ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300'
                        : 'bg-[#21120B] border border-line text-[#CBB6A9]'
                    }`}
                  >
                    {isMatched ? '✓ ' : ''}
                    {skill}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Official Job Link */}
        <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
          <a
            href={job.application_url}
            target="_blank"
            rel="noreferrer"
            onPointerDown={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] transition-colors"
          >
            Open official post <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <span className="hidden sm:inline font-mono text-[10px] text-[#9E877A]">
            ← Skip · → Interested · Z Undo
          </span>
        </div>
      </div>
    </motion.article>
  );
}

export default function SwipeFeed() {
  const {
    isDemoMode,
    demoMatches,
    demoApplications,
    liveJobs,
    liveJobsStatus,
    liveJobsError,
    refreshLiveJobs,
    saveJob,
    swipedIds,
    swipedKeys,
    swipeHistory,
    markSwiped,
    undoLastSwipe,
    resetSwipes,
    updateDemoApplicationStatus,
  } = useApp();

  const [backendMatches, setBackendMatches] = useState([]);
  const [backendLoading, setBackendLoading] = useState(!isDemoMode);
  const [filterOpen, setFilterOpen] = useState(false);
  const [prepareJob, setPrepareJob] = useState(null);
  const [prepareSavedId, setPrepareSavedId] = useState(null);

  // Applied filters
  const [roleFilter, setRoleFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');

  // Draft values inside the filter sheet
  const [draftRole, setDraftRole] = useState('');
  const [draftLocation, setDraftLocation] = useState('');

  useEffect(() => {
    if (isDemoMode) {
      setBackendMatches([]);
      setBackendLoading(false);
      return;
    }
    let cancelled = false;
    setBackendLoading(true);
    (async () => {
      try {
        const res = await matchingAPI.getFeed({ limit: 40, min_score: 0 });
        if (!cancelled) setBackendMatches(Array.isArray(res.data) ? res.data : []);
      } catch {
        if (!cancelled) setBackendMatches([]);
      } finally {
        if (!cancelled) setBackendLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode]);

  // Build deduplicated pool of ONLY valid job posts with working official links
  const allValidJobs = useMemo(() => {
    const rawPool = isDemoMode
      ? [...liveJobs, ...demoMatches]
      : [...backendMatches, ...liveJobs];

    const seenKeys = new Set();
    const seenIds = new Set();
    const clean = [];

    for (const item of rawPool) {
      const job = item?.job || {};
      if (!isValidJobUrl(job.application_url)) continue;
      const key = normalizeJobKey(job);
      const idStr = String(item.id);
      if (seenIds.has(idStr) || seenKeys.has(key)) continue;
      seenIds.add(idStr);
      seenKeys.add(key);
      clean.push({ ...item, _dedupeKey: key });
    }
    return clean;
  }, [isDemoMode, liveJobs, demoMatches, backendMatches]);

  // Exclude skipped, saved, and applied jobs so they never reappear
  const savedKeySet = useMemo(() => {
    const set = new Set();
    for (const a of demoApplications) {
      set.add(
        a.dedupe_key ||
          normalizeJobKey({
            application_url: a.application_url,
            company_name: a.company_name,
            title: a.job_title,
          })
      );
    }
    return set;
  }, [demoApplications]);

  const savedIdSet = useMemo(() => {
    const set = new Set();
    for (const a of demoApplications) {
      if (a.job_id !== undefined) set.add(String(a.job_id));
      if (a.match_id !== undefined) set.add(String(a.match_id));
    }
    return set;
  }, [demoApplications]);

  const unseenJobs = useMemo(() => {
    const swipedIdSet = new Set(swipedIds.map(String));
    const swipedKeySet = new Set(swipedKeys);
    return allValidJobs.filter((m) => {
      if (swipedIdSet.has(String(m.id))) return false;
      if (swipedKeySet.has(m._dedupeKey)) return false;
      if (savedIdSet.has(String(m.id)) || savedIdSet.has(String(m.job_id))) return false;
      if (savedKeySet.has(m._dedupeKey)) return false;
      return true;
    });
  }, [allValidJobs, swipedIds, swipedKeys, savedIdSet, savedKeySet]);

  const locAliasMatch = (locStr, workTypeStr, query) => {
    const lq = query.trim().toLowerCase();
    if (!lq) return true;
    const hay = `${locStr || ''} ${workTypeStr || ''}`.toLowerCase();
    if (lq === 'bengaluru' || lq === 'bangalore') {
      return hay.includes('bengaluru') || hay.includes('bangalore');
    }
    if (lq === 'gurugram' || lq === 'gurgaon') {
      return hay.includes('gurugram') || hay.includes('gurgaon');
    }
    return hay.includes(lq);
  };

  // Apply role & location filters
  const filteredJobs = useMemo(() => {
    const rq = roleFilter.trim().toLowerCase();
    return unseenJobs.filter((m) => {
      const job = m.job || {};
      const okRole =
        !rq ||
        String(job.title || '').toLowerCase().includes(rq) ||
        (job.required_skills || []).some((s) => String(s).toLowerCase().includes(rq));
      const okLoc = locAliasMatch(job.location, job.work_type, locationFilter);
      return okRole && okLoc;
    });
  }, [unseenJobs, roleFilter, locationFilter]);

  const activeFilterCount = (roleFilter.trim() ? 1 : 0) + (locationFilter.trim() ? 1 : 0);
  const currentCard = filteredJobs[0] || null;
  const canUndo = swipeHistory.length > 0;

  const handleAction = useCallback(
    (action, match) => {
      if (!match) return;
      const apiDir = action === 'interested' ? 'right' : 'left';
      if (!isDemoMode && typeof match.id === 'number') {
        matchingAPI.swipe(match.id, apiDir).catch(() => {});
      }

      if (action === 'interested') {
        const saved = saveJob(match);
        markSwiped(match.id, match._dedupeKey, 'interested', match);
        setPrepareSavedId(saved?.id ?? null);
        setPrepareJob({
          ...(match.job || {}),
          application_url: match.job?.application_url,
          match_score: match.match_score,
        });
        toast.success(`Saved ${match.job?.company_name}`, { duration: 1500 });
      } else {
        markSwiped(match.id, match._dedupeKey, 'skip', match);
        toast('Skipped', { duration: 1100 });
      }
    },
    [isDemoMode, saveJob, markSwiped]
  );

  const handleUndo = useCallback(() => {
    const undone = undoLastSwipe();
    if (!undone) return;
    toast(undone.action === 'interested' ? 'Removed from Saved & restored' : 'Restored previous job', {
      duration: 1500,
    });
  }, [undoLastSwipe]);

  useEffect(() => {
    const onKey = (e) => {
      if (prepareJob) {
        if (e.key === 'Escape') setPrepareJob(null);
        return;
      }
      if (filterOpen) {
        if (e.key === 'Escape') setFilterOpen(false);
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && currentCard) handleAction('skip', currentCard);
      else if (e.key === 'ArrowRight' && currentCard) handleAction('interested', currentCard);
      else if ((e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp') && canUndo) handleUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prepareJob, filterOpen, currentCard, canUndo, handleAction, handleUndo]);

  const openFilters = () => {
    setDraftRole(roleFilter);
    setDraftLocation(locationFilter);
    setFilterOpen(true);
  };

  const applyFilters = (e) => {
    e?.preventDefault();
    setRoleFilter(draftRole.trim());
    setLocationFilter(draftLocation.trim());
    setFilterOpen(false);
  };

  const clearFilters = () => {
    setRoleFilter('');
    setLocationFilter('');
    setDraftRole('');
    setDraftLocation('');
    setFilterOpen(false);
  };

  const isLoadingInitial =
    (backendLoading || liveJobsStatus === 'loading' || liveJobsStatus === 'idle') &&
    allValidJobs.length === 0;
  const isErrorOnly = liveJobsStatus === 'error' && allValidJobs.length === 0 && !backendLoading;
  const isFilteredEmpty = !isLoadingInitial && !isErrorOnly && unseenJobs.length > 0 && filteredJobs.length === 0;
  const isAllSeen = !isLoadingInitial && !isErrorOnly && unseenJobs.length === 0;

  return (
    <div className="mx-auto w-full max-w-[460px] min-w-0 space-y-5">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8EFEA]">
            Discover
          </h1>
          <p className="text-xs text-[#CBB6A9] mt-0.5 truncate">
            {isLoadingInitial
              ? 'Loading open roles...'
              : `${filteredJobs.length} job${filteredJobs.length === 1 ? '' : 's'} left`}
          </p>
        </div>

        <button
          type="button"
          onClick={openFilters}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors shrink-0 ${
            activeFilterCount > 0
              ? 'border-[#F95B1C]/50 bg-[#F95B1C]/15 text-[#FDBA74]'
              : 'border-line bg-[#180D08] text-[#F8EFEA] hover:border-line-strong'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filters
          {activeFilterCount > 0 && (
            <span className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F95B1C] font-mono text-[10px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Active filter pills (if any) */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {roleFilter && (
            <span className="badge-neutral">
              Role: {roleFilter}
              <button
                type="button"
                aria-label="Clear role filter"
                onClick={() => setRoleFilter('')}
                className="ml-1 text-[#9E877A] hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {locationFilter && (
            <span className="badge-neutral">
              Location: {locationFilter}
              <button
                type="button"
                aria-label="Clear location filter"
                onClick={() => setLocationFilter('')}
                className="ml-1 text-[#9E877A] hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] px-1"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Single-Card Stage */}
      <div className="min-w-0">
        {isLoadingInitial ? (
          <div className="surface-card p-6 space-y-5 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-[#2A170E]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-28 rounded bg-[#2A170E]" />
                <div className="h-6 w-3/4 rounded bg-[#2A170E]" />
              </div>
            </div>
            <div className="flex gap-2">
              <div className="h-6 w-24 rounded-full bg-[#2A170E]" />
              <div className="h-6 w-20 rounded-full bg-[#2A170E]" />
            </div>
            <div className="h-24 rounded-xl bg-[#21120B]" />
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-16 rounded-full bg-[#2A170E]" />
              <div className="h-6 w-20 rounded-full bg-[#2A170E]" />
              <div className="h-6 w-14 rounded-full bg-[#2A170E]" />
            </div>
          </div>
        ) : isErrorOnly ? (
          <div className="surface-card p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-300">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#F8EFEA]">
                Couldn’t load job posts
              </h2>
              <p className="text-xs sm:text-sm text-[#CBB6A9]">
                {liveJobsError || 'Check your connection and try again.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refreshLiveJobs()}
              className="btn-primary mx-auto"
            >
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          </div>
        ) : isFilteredEmpty ? (
          <div className="surface-card p-8 text-center space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#F8EFEA]">
                No jobs for these filters
              </h2>
              <p className="text-xs sm:text-sm text-[#CBB6A9]">
                Try a broader role or location to see the {unseenJobs.length} remaining open job{unseenJobs.length === 1 ? '' : 's'}.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={clearFilters} className="btn-primary">
                Clear filters
              </button>
              <button type="button" onClick={openFilters} className="btn-secondary">
                Edit filters
              </button>
            </div>
          </div>
        ) : isAllSeen ? (
          <div className="surface-card p-8 text-center space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[#F8EFEA]">
                You’ve seen all jobs
              </h2>
              <p className="text-xs sm:text-sm text-[#CBB6A9]">
                Check your Saved list to apply on official career pages, or refresh for new listings.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <Link to="/saved" className="btn-primary">
                <Bookmark className="h-4 w-4" /> Open Saved
              </Link>
              <button
                type="button"
                onClick={async () => {
                  const fresh = await refreshLiveJobs();
                  toast.success(fresh.length ? `Checked ${fresh.length} live posts` : 'No new posts yet');
                }}
                className="btn-secondary"
              >
                <RefreshCw className={`h-4 w-4 ${liveJobsStatus === 'loading' ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {canUndo && (
                <button type="button" onClick={handleUndo} className="btn-secondary">
                  <RotateCcw className="h-4 w-4" /> Undo last
                </button>
              )}
              {isDemoMode && (
                <button
                  type="button"
                  onClick={() => {
                    resetSwipes();
                    toast.success('Demo deck reset');
                  }}
                  className="w-full text-xs text-[#9E877A] hover:text-[#FDBA74] pt-2 transition-colors"
                >
                  Reset demo deck
                </button>
              )}
            </div>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            {currentCard && (
              <SingleJobCard
                key={currentCard.id}
                match={currentCard}
                onAction={handleAction}
                isDemoMode={isDemoMode}
              />
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Large Hinge-style Action Bar */}
      {currentCard && !isLoadingInitial && (
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => handleAction('skip', currentCard)}
            className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-[#180D08] px-4 py-4 text-sm sm:text-base font-semibold text-[#F8EFEA] hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200 active:scale-[0.98] transition-all"
          >
            <X className="h-5 w-5 text-rose-400 shrink-0" />
            <span>Skip</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo last action"
            title="Undo (Z)"
            className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-2xl border border-line bg-[#180D08] text-[#CBB6A9] hover:border-line-strong hover:text-white disabled:opacity-35 disabled:cursor-not-allowed active:scale-[0.96] transition-all"
          >
            <RotateCcw className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAction('interested', currentCard)}
            className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F95B1C] px-4 py-4 text-sm sm:text-base font-semibold text-white hover:bg-[#FF7138] active:scale-[0.98] transition-all"
          >
            <Heart className="h-5 w-5 shrink-0" />
            <span>Interested</span>
          </button>
        </div>
      )}

      {/* Compact Filters Sheet (Role + Location only) */}
      <AnimatePresence>
        {filterOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setFilterOpen(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D0502]/75 backdrop-blur-sm p-0 sm:p-4"
          >
            <motion.form
              onSubmit={applyFilters}
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-[#180D08] border border-line shadow-float p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#F8EFEA]">Filters</h2>
                <button
                  type="button"
                  aria-label="Close filters"
                  onClick={() => setFilterOpen(false)}
                  className="rounded-lg p-1.5 text-[#9E877A] hover:bg-[#2A170E] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                <label htmlFor="filter-role" className="label-clean">
                  Role
                </label>
                <input
                  id="filter-role"
                  type="text"
                  value={draftRole}
                  onChange={(e) => setDraftRole(e.target.value)}
                  placeholder="e.g. Frontend, Python, SDE..."
                  className="input-clean"
                />
                <div className="flex flex-wrap gap-1.5">
                  {ROLE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setDraftRole(draftRole === chip ? '' : chip)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        draftRole.toLowerCase() === chip.toLowerCase()
                          ? 'bg-[#F95B1C] border-[#F95B1C] text-white'
                          : 'bg-[#21120B] border-line text-[#CBB6A9] hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <label htmlFor="filter-location" className="label-clean">
                  Location
                </label>
                <input
                  id="filter-location"
                  type="text"
                  value={draftLocation}
                  onChange={(e) => setDraftLocation(e.target.value)}
                  placeholder="e.g. Bengaluru, Hyderabad, Pune, Remote..."
                  className="input-clean"
                />
                <div className="flex flex-wrap gap-1.5">
                  {LOCATION_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setDraftLocation(draftLocation === chip ? '' : chip)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        draftLocation.toLowerCase() === chip.toLowerCase()
                          ? 'bg-[#F95B1C] border-[#F95B1C] text-white'
                          : 'bg-[#21120B] border-line text-[#CBB6A9] hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={clearFilters} className="btn-secondary flex-1">
                  Clear
                </button>
                <button type="submit" className="btn-primary flex-1">
                  Apply
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Phase 2 Prepare & Apply Drawer (Official link, truthful resume, editable drafts) */}
      <PrepareDrawer
        open={Boolean(prepareJob)}
        onClose={() => setPrepareJob(null)}
        jobData={prepareJob}
        isApplied={Boolean(
          prepareSavedId &&
            demoApplications.find(
              (a) => String(a.id) === String(prepareSavedId) || a.application_url === prepareJob?.application_url
            )?.status === 'applied'
        )}
        onMarkApplied={() => {
          const found = demoApplications.find(
            (a) => String(a.id) === String(prepareSavedId) || a.application_url === prepareJob?.application_url
          );
          if (found) {
            const next = found.status === 'applied' ? 'saved' : 'applied';
            updateDemoApplicationStatus(found.id, next);
            toast.success(next === 'applied' ? 'Marked as Applied' : 'Moved back to Saved');
          }
        }}
      />
    </div>
  );
}
