import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, useMotionValue, useTransform, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import {
  X,
  Check,
  MapPin,
  Briefcase,
  Mail,
  RotateCcw,
  ExternalLink,
  RefreshCw,
  Wand2,
  Globe2,
  CheckCircle2,
} from 'lucide-react';
import { matchingAPI, applicationsAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatINRPackage, generateWithAI } from '../services/freeApis';

function JobCard({ match, onSwipe, isTop, stackIndex }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-11, 0, 11]);
  const applyOpacity = useTransform(x, [35, 120], [0, 1]);
  const skipOpacity = useTransform(x, [-120, -35], [1, 0]);
  const job = match.job || {};

  const handleDragEnd = (_, info) => {
    if (info.offset.x > 110 || info.velocity.x > 500) onSwipe('right', match);
    else if (info.offset.x < -110 || info.velocity.x < -500) onSwipe('left', match);
  };

  const scale = 1 - stackIndex * 0.035;
  const yOffset = stackIndex * 12;

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        zIndex: 20 - stackIndex,
        scale,
        y: yOffset,
      }}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.85}
      onDragEnd={isTop ? handleDragEnd : undefined}
      initial={{ opacity: 0, scale: 0.95, y: 18 }}
      animate={{ opacity: 1 - stackIndex * 0.25, scale, y: yOffset }}
      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', stiffness: 280, damping: 26 }}
      className={`absolute inset-0 rounded-3xl bg-white border border-slate-200 overflow-hidden flex flex-col ${
        isTop ? 'cursor-grab active:cursor-grabbing shadow-float' : 'pointer-events-none shadow-subtle'
      }`}
    >
      {/* Stamps */}
      {isTop && (
        <>
          <motion.div
            style={{ opacity: applyOpacity }}
            className="pointer-events-none absolute top-6 left-6 z-20 -rotate-12 rounded-lg border-2 border-emerald-600 bg-white/95 px-3 py-1 font-display text-sm font-bold tracking-wider text-emerald-700"
          >
            APPLY
          </motion.div>
          <motion.div
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute top-6 right-6 z-20 rotate-12 rounded-lg border-2 border-rose-500 bg-white/95 px-3 py-1 font-display text-sm font-bold tracking-wider text-rose-600"
          >
            SKIP
          </motion.div>
        </>
      )}

      {/* Header */}
      <div className="p-6 pb-5 border-b border-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 font-display text-sm font-bold text-white overflow-hidden">
              {job.logo ? (
                <img src={job.logo} alt={job.company_name} className="h-full w-full object-contain bg-white p-1" />
              ) : (
                job.badge || (job.company_name || 'CO').slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-slate-500 truncate">{job.company_name}</p>
                {(match.source === 'remotive' || match.source === 'arbeitnow') && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                    <Globe2 className="h-2.5 w-2.5" /> Live
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 leading-snug mt-0.5 line-clamp-2">
                {job.title}
              </h2>
            </div>
          </div>

          <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-mono text-xs font-semibold text-emerald-700">
            {match.match_score}% match
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
          <span className="badge-neutral">
            <MapPin className="h-3 w-3 text-slate-400" /> {job.location || 'Remote'}
          </span>
          <span className="badge-neutral">
            <Briefcase className="h-3 w-3 text-slate-400" /> {job.work_type || 'Hybrid'}
          </span>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-xs font-medium text-indigo-700">
            {formatINRPackage(job.package_min, job.package_max, job.salary_text)}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Compact Match Breakdown */}
        <div className="grid grid-cols-3 gap-4 rounded-xl bg-slate-50 border border-slate-100 p-3.5">
          {[
            { label: 'Skills', val: match.skill_match_score ?? match.match_score },
            { label: 'Academic', val: match.academic_match_score ?? 85 },
            { label: 'Fit', val: match.preference_match_score ?? 82 },
          ].map((b) => (
            <div key={b.label} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-500">{b.label}</span>
                <span className="font-mono font-semibold text-slate-900">{b.val}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full rounded-full bg-indigo-600" style={{ width: `${b.val}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* Why it matched */}
        {match.match_details?.reasons?.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">Why you match</h3>
            <ul className="space-y-1.5">
              {match.match_details.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Skills */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-900">Required skills</h3>
          <div className="flex flex-wrap gap-1.5">
            {(job.required_skills || []).map((skill) => {
              const matched = match.match_details?.matched_skills?.some(
                (ms) => ms.toLowerCase() === skill.toLowerCase() || skill.toLowerCase().includes(ms.toLowerCase())
              );
              return (
                <span
                  key={skill}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    matched
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 border border-slate-200 text-slate-600'
                  }`}
                >
                  {matched ? '✓ ' : ''}
                  {skill}
                </span>
              );
            })}
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-900">About the role</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{job.description}</p>
        </div>

        {job.application_url && (
          <a
            href={job.application_url}
            target="_blank"
            rel="noreferrer"
            onPointerDown={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
          >
            View original posting <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </motion.div>
  );
}

export default function SwipeFeed() {
  const {
    isDemoMode,
    demoMatches,
    demoProfile,
    liveJobs,
    liveJobsStatus,
    refreshLiveJobs,
    addDemoApplication,
    swipedIds,
    markSwiped,
    resetSwipes,
  } = useApp();

  const [sourceFilter, setSourceFilter] = useState('all');
  const [backendMatches, setBackendMatches] = useState([]);
  const [loading, setLoading] = useState(!isDemoMode);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [sendEmail, setSendEmail] = useState(true);
  const [customMessage, setCustomMessage] = useState('');
  const [drafting, setDrafting] = useState(false);

  useEffect(() => {
    if (isDemoMode) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await matchingAPI.getFeed({ limit: 30, min_score: 40 });
        if (!cancelled) setBackendMatches(res.data || []);
      } catch {
        if (!cancelled) setBackendMatches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode]);

  const deck = useMemo(() => {
    const curated = backendMatches.length > 0 ? backendMatches : demoMatches;
    const pool =
      sourceFilter === 'curated'
        ? curated
        : sourceFilter === 'live'
        ? liveJobs
        : [...curated, ...liveJobs];
    return pool.filter((m) => !swipedIds.includes(String(m.id)));
  }, [backendMatches, demoMatches, liveJobs, sourceFilter, swipedIds]);

  const handleSwipe = useCallback(
    (direction, match) => {
      if (!match) return;
      if (!isDemoMode && typeof match.id === 'number' && backendMatches.length > 0) {
        matchingAPI.swipe(match.id, direction).catch(() => {});
      }
      if (direction === 'right') {
        setSelectedMatch(match);
        setShowApplyModal(true);
      } else {
        markSwiped(match.id);
        toast('Skipped', { duration: 1200 });
      }
    },
    [isDemoMode, backendMatches.length, markSwiped]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (showApplyModal || deck.length === 0) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') handleSwipe('left', deck[0]);
      if (e.key === 'ArrowRight') handleSwipe('right', deck[0]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showApplyModal, deck, handleSwipe]);

  const handleDraft = async () => {
    if (!selectedMatch) return;
    setDrafting(true);
    const job = selectedMatch.job || {};
    const res = await generateWithAI({
      prompt: `Write a concise, genuine 4-line recruiter message for ${demoProfile.full_name} applying to ${job.title} at ${job.company_name}. Skills: ${(demoProfile.technical_skills || []).join(', ')}.`,
      mode: 'cover',
      context: {
        jobTitle: job.title,
        company: job.company_name,
        skills: demoProfile.technical_skills || [],
        candidateName: demoProfile.full_name,
      },
    });
    setCustomMessage(res.text);
    setDrafting(false);
  };

  const handleApply = async () => {
    if (!selectedMatch) return;
    try {
      if (!isDemoMode && typeof selectedMatch.job_id === 'number' && backendMatches.length > 0) {
        await applicationsAPI.apply({
          job_id: selectedMatch.job_id,
          send_email: sendEmail,
          custom_message: customMessage || null,
        });
      }
      addDemoApplication(selectedMatch, { sendEmail, customMessage });
      markSwiped(selectedMatch.id);
      confetti({
        particleCount: 65,
        spread: 60,
        origin: { y: 0.65 },
        colors: ['#4F46E5', '#10B981', '#0F172A', '#818CF8'],
      });
      toast.success(`Applied to ${selectedMatch.job?.company_name}`);
      setShowApplyModal(false);
      setCustomMessage('');
      setSelectedMatch(null);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not submit application');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <div className="h-7 w-7 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Discover</h1>
          <p className="text-sm text-slate-500 mt-1">
            {deck.length} role{deck.length === 1 ? '' : 's'} remaining · Drag card or use ← → keys
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'curated', label: 'Curated' },
            { id: 'live', label: `Remote (${liveJobs.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSourceFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                sourceFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-subtle'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stack */}
      <div className="relative h-[520px] sm:h-[540px] w-full mb-7">
        <AnimatePresence>
          {deck.length > 0 ? (
            deck
              .slice(0, 3)
              .reverse()
              .map((match, idx, arr) => (
                <JobCard
                  key={match.id}
                  match={match}
                  isTop={idx === arr.length - 1}
                  stackIndex={arr.length - 1 - idx}
                  onSwipe={handleSwipe}
                />
              ))
          ) : (
            <div className="h-full w-full surface-card flex flex-col items-center justify-center p-8 text-center space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900">You’re all caught up</h2>
              <p className="text-sm text-slate-500 max-w-xs">
                Reset the deck to review roles again, or refresh live global openings.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                <button
                  onClick={() => {
                    resetSwipes();
                    toast.success('Deck reset');
                  }}
                  className="btn-primary"
                >
                  <RotateCcw className="h-4 w-4" /> Reset deck
                </button>
                <button
                  onClick={async () => {
                    const fresh = await refreshLiveJobs();
                    toast.success(`Loaded ${fresh.length} live openings`);
                  }}
                  className="btn-secondary"
                >
                  <RefreshCw className={`h-4 w-4 ${liveJobsStatus === 'loading' ? 'animate-spin' : ''}`} />
                  Refresh live jobs
                </button>
              </div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Clean Action Bar */}
      {deck.length > 0 && (
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={() => handleSwipe('left', deck[0])}
            className="btn-secondary px-7 py-3 rounded-2xl text-slate-700 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50"
          >
            <X className="h-4 w-4" /> Skip
          </button>
          <button
            onClick={() => handleSwipe('right', deck[0])}
            className="btn-primary px-8 py-3 rounded-2xl hover:bg-emerald-600"
          >
            <Check className="h-4 w-4" /> Apply
          </button>
        </div>
      )}

      {/* Apply Modal */}
      <AnimatePresence>
        {showApplyModal && selectedMatch && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-float p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Apply to {selectedMatch.job?.company_name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedMatch.job?.title}</p>
                </div>
                <button
                  onClick={() => setShowApplyModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="mt-1 accent-indigo-600"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-500" />
                    Send email to recruiter
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Include your resume and a short personal note.</p>
                </div>
              </label>

              {sendEmail && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">Message</span>
                    <button
                      type="button"
                      onClick={handleDraft}
                      disabled={drafting}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      {drafting ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                      {drafting ? 'Drafting...' : 'Draft note'}
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    placeholder="Write a brief note or click Draft note..."
                    className="input-clean resize-none text-xs leading-relaxed"
                  />
                </div>
              )}

              <div className="flex gap-2.5">
                <button onClick={() => setShowApplyModal(false)} className="btn-secondary flex-1">
                  Cancel
                </button>
                <button onClick={handleApply} className="btn-primary flex-1">
                  Submit application
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
