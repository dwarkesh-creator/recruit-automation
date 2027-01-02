import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  ExternalLink,
  Heart,
  Info,
  MapPin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { matchingAPI } from '../services/api';
import { useApp, normalizeJobKey } from '../context/AppContext';
import { isValidJobUrl, normalizePayText } from '../services/freeApis';
import { experienceRequirement, formatJobDescription, inferUserRoleCategories, jdAcceptsFreshers, roleCategory, roleFilterReasons, rolePriority, scoreJob } from '../utils/discoverMatching';

const loggedFilteredRoles = new Set();
const loggedCategoryDecisions = new Set();

function logFilteredRole(match, reason) {
  const job = jobFor(match);
  const key = `${job.application_url || ''}|${job.company_name || ''}|${job.title || ''}|${reason}`.toLowerCase();
  if (loggedFilteredRoles.has(key)) return;
  loggedFilteredRoles.add(key);
  console.info('[RecruitOS Discover] Role filtered', {
    company: job.company_name || 'Unknown company',
    title: job.title || 'Untitled role',
    reason,
    source: match.source || job.source || 'unknown',
  });
}

function logCategoryDecision(match, category, filter, reason) {
  const job = jobFor(match);
  const key = `${match._dedupeKey || job.application_url || job.title}|${filter}|${reason}`.toLowerCase();
  if (loggedCategoryDecisions.has(key)) return;
  loggedCategoryDecisions.add(key);
  console.info('[RecruitOS Discover] Role category decision', {
    company: job.company_name || 'Unknown company',
    title: job.title || 'Untitled role',
    category,
    filter,
    included: reason === 'included',
    reason,
  });
}

function jobFor(match) {
  return match?.job || match || {};
}

function savedKey(item) {
  return item.job_key || item.dedupe_key || normalizeJobKey({
    application_url: item.application_url,
    company_name: item.company_name,
    title: item.job_title,
  });
}

export default function SwipeFeed() {
  const navigate = useNavigate();
  const {
    isDemoMode,
    demoMatches,
    demoApplications,
    demoProfile,
    demoResumes,
    liveJobs,
    liveJobsStatus,
    liveJobsError,
    liveJobCompanyStats,
    refreshLiveJobs,
    saveJob,
    swipedIds,
    swipedKeys,
    markSwiped,
    resetSwipes,
  } = useApp();

  const [backendMatches, setBackendMatches] = useState([]);
  const [backendLoading, setBackendLoading] = useState(!isDemoMode);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const defaultRoleCategories = useMemo(() => inferUserRoleCategories(demoProfile), [demoProfile]);

  useEffect(() => {
    if (isDemoMode) {
      setBackendMatches([]);
      setBackendLoading(false);
      return undefined;
    }
    let cancelled = false;
    setBackendLoading(true);
    matchingAPI.getFeed({ limit: 50, min_score: 0 })
      .then((response) => {
        if (!cancelled) setBackendMatches(Array.isArray(response.data) ? response.data : []);
      })
      .catch(() => {
        if (!cancelled) setBackendMatches([]);
      })
      .finally(() => {
        if (!cancelled) setBackendLoading(false);
      });
    return () => { cancelled = true; };
  }, [isDemoMode]);

  const allJobs = useMemo(() => {
    const seen = new Set();
    const jobs = [];
    const pool = isDemoMode ? [...liveJobs, ...demoMatches] : [...backendMatches, ...liveJobs];
    for (const match of pool) {
      const job = jobFor(match);
      if (!isValidJobUrl(job.application_url)) {
        logFilteredRole(match, 'missing or invalid application URL');
        continue;
      }
      const reasons = roleFilterReasons(job);
      if (reasons.length) {
        logFilteredRole(match, reasons.join('; '));
        continue;
      }
      const key = normalizeJobKey(job);
      if (!key || seen.has(key)) {
        logFilteredRole(match, 'duplicate role listing');
        continue;
      }
      seen.add(key);
      const breakdown = scoreJob(match, demoProfile, demoResumes);
      const enrichedJob = { ...job, degree_requirement: breakdown.degree.eligibility.requirements };
      jobs.push({ ...match, job: enrichedJob, match_score: breakdown.overall, _matchBreakdown: breakdown, _dedupeKey: key });
    }
    return jobs.sort((a, b) => Number(rolePriority(a.job) !== 0) - Number(rolePriority(b.job) !== 0)
      || Number(a._matchBreakdown.eligibility.status === 'not_eligible') - Number(b._matchBreakdown.eligibility.status === 'not_eligible')
      || Number(a.match_score === null) - Number(b.match_score === null)
      || rolePriority(a.job) - rolePriority(b.job)
      || (b.match_score ?? -1) - (a.match_score ?? -1));
  }, [isDemoMode, liveJobs, demoMatches, backendMatches, demoProfile, demoResumes]);

  const seenIds = useMemo(() => new Set((swipedIds || []).map(String)), [swipedIds]);
  const seenKeys = useMemo(() => new Set(swipedKeys || []), [swipedKeys]);
  const savedKeys = useMemo(() => new Set((demoApplications || []).map(savedKey)), [demoApplications]);
  const availableJobs = useMemo(() => allJobs.filter((match) => {
    if (seenIds.has(String(match.id)) || seenKeys.has(match._dedupeKey)) return false;
    if (savedKeys.has(match._dedupeKey)) return false;
    return true;
  }), [allJobs, seenIds, seenKeys, savedKeys]);

  const interestMatchCount = useMemo(() => allJobs.filter(({ job }) => defaultRoleCategories.includes(roleCategory(job))).length, [allJobs, defaultRoleCategories]);
  const defaultCategoryFilter = interestMatchCount < 10 ? 'all' : 'interests';
  const activeCategoryFilter = categoryFilter || defaultCategoryFilter;

  const filteredJobs = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return availableJobs.filter((match) => {
      const { job } = match;
      const matchesSearch = !needle || [job.title, job.company_name, job.location, job.work_type]
        .some((value) => String(value || '').toLocaleLowerCase().includes(needle));
      const category = roleCategory(job);
      const matchesCategory = activeCategoryFilter === 'all'
        || (activeCategoryFilter === 'interests' ? defaultRoleCategories.includes(category) : category === activeCategoryFilter);
      const fallbackNote = !categoryFilter && interestMatchCount < 10
        ? `profile interests matched ${interestMatchCount} jobs, fewer than 10; defaulted to All categories`
        : '';
      const filterLabel = fallbackNote ? `All categories (${fallbackNote})` : activeCategoryFilter === 'interests'
        ? `Your interests (${defaultRoleCategories.join(', ')})` : activeCategoryFilter;
      const exclusions = [];
      if (!matchesSearch) exclusions.push(`does not match search "${needle}"`);
      if (!matchesCategory) exclusions.push(`category ${category} is outside the ${filterLabel} filter`);
      logCategoryDecision(match, category, filterLabel, exclusions.join('; ') || 'included');
      return matchesSearch && matchesCategory;
    });
  }, [availableJobs, query, categoryFilter, activeCategoryFilter, defaultRoleCategories, interestMatchCount]);

  useEffect(() => {
    if (!filteredJobs.some((match) => match._dedupeKey === selectedKey)) {
      setSelectedKey(filteredJobs[0]?._dedupeKey || '');
    }
  }, [filteredJobs, selectedKey]);

  const selected = filteredJobs.find((match) => match._dedupeKey === selectedKey) || filteredJobs[0] || null;

  const handleDecision = useCallback((action, match) => {
    if (!match) return;
    if (!isDemoMode && typeof match.id === 'number') {
      matchingAPI.swipe(match.id, action === 'interested' ? 'right' : 'left').catch(() => {});
    }
    if (action === 'interested') {
      saveJob(match);
      markSwiped(match.id, match._dedupeKey, 'interested', match);
      toast.success(`Saved ${match.job.company_name || 'job'}`);
    } else {
      markSwiped(match.id, match._dedupeKey, 'skip', match);
      toast('Skipped');
    }
  }, [isDemoMode, markSwiped, saveJob]);

  const prepareApplication = () => {
    if (!selected) return;
    const alreadySaved = demoApplications.find((item) => savedKey(item) === selected._dedupeKey);
    navigate('/apply', {
      state: {
        job: selected.job,
        savedId: alreadySaved?.id,
        from: '/swipe',
      },
    });
  };

  const isLoading = (backendLoading || liveJobsStatus === 'loading' || liveJobsStatus === 'idle') && allJobs.length === 0;
  const isError = liveJobsStatus === 'error' && allJobs.length === 0 && !backendLoading;
  const receivedJobCount = isDemoMode ? liveJobs.length + demoMatches.length : backendMatches.length + liveJobs.length;
  const selectedScore = typeof selected?._matchBreakdown?.overall === 'number' ? Math.round(selected._matchBreakdown.overall) : null;
  const selectedScoreLabel = selected?._matchBreakdown?.scoreLabel || 'Not enough info';
  const selectedScoreIsPartial = selectedScore !== null && selected?._matchBreakdown?.experience?.score === null;
  const selectedExperienceState = selected?._matchBreakdown?.experience?.state;
  const payText = selected ? normalizePayText(selected.job.package_min, selected.job.package_max, selected.job.salary_text) : '';
  const descriptionBlocks = selected ? formatJobDescription(selected.job) : [];
  const internships = filteredJobs.filter((match) => rolePriority(match.job) === 0);
  const otherRoles = filteredJobs.filter((match) => rolePriority(match.job) !== 0);

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col gap-4 overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Discover</h1>
        <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row">
          <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9E877A]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, company, or location"
              className="input-clean pl-10"
              aria-label="Search jobs"
            />
          </label>
          <label className="block sm:w-48">
            <span className="sr-only">Role category</span>
            <select className="input-clean" aria-label="Role category" value={activeCategoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="interests">Your interests</option>
              <option value="all">All categories</option>
              <option value="Software">Software</option>
              <option value="Data">Data</option>
              <option value="AI/ML">AI/ML</option>
              <option value="Product">Product</option>
              <option value="Other">Other</option>
            </select>
          </label>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,0.72fr)_minmax(0,1fr)] gap-3 overflow-hidden lg:grid-cols-[minmax(250px,0.78fr)_minmax(0,1.5fr)] lg:grid-rows-1 lg:gap-8">
        <section aria-label="Job list" className="flex min-h-0 min-w-0 flex-col">
          <div className="mb-2 flex shrink-0 items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">Open roles</h2>
            <span className="text-xs text-[#9E877A]">{filteredJobs.length} available</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            {[
              { id: 'internships', label: 'Internships', matches: internships },
              { id: 'other', label: 'Other roles', matches: otherRoles },
            ].filter((group) => group.matches.length > 0).map((group) => (
              <section key={group.id} aria-label={group.label} className="mb-3">
                <h3 className="sticky top-0 z-[1] bg-[#0D0502] px-2 py-2 text-xs font-semibold text-[#CBB6A9]">
                  {group.label} <span className="ml-1 font-mono text-[#9E877A]">{group.matches.length}</span>
                </h3>
                {group.matches.map((match) => {
                  const job = match.job;
                  const active = match._dedupeKey === selected?._dedupeKey;
                  const tier = rolePriority(job);
                  const ineligible = match._matchBreakdown.eligibility.status === 'not_eligible';
                  const experienceState = match._matchBreakdown.experience.state;
                  return (
                    <button
                      type="button"
                      key={match._dedupeKey}
                      onClick={() => setSelectedKey(match._dedupeKey)}
                      aria-pressed={active}
                      className={`block w-full border-b border-white/[0.07] px-3 py-3 text-left transition-colors ${active ? 'bg-white/[0.045]' : 'hover:bg-white/[0.025]'}`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate text-[11px] font-medium text-[#FB923C]">{job.company_name || 'Company'}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          {tier === 0 && <span className="text-[10px] text-emerald-300">Internship</span>}
                          {tier !== 0 && jdAcceptsFreshers(job) && <span className="text-[10px] text-emerald-300">Fresher</span>}
                          {experienceState === 'not_stated' && <span className="text-[10px] text-[#CBB6A9]">Experience not stated</span>}
                          {experienceState === 'candidate_unknown' && <span className="text-[10px] text-[#CBB6A9]">Experience not verified</span>}
                          {ineligible && <span className="text-[10px] font-semibold text-rose-300">Ineligible</span>}
                        </span>
                      </span>
                      <span className={`mt-1 block line-clamp-2 text-sm leading-snug ${active ? 'font-semibold text-white' : 'text-[#E8D5C8]'}`}>
                        {job.title || 'Open role'}
                      </span>
                      {ineligible && <ul className="mt-1 space-y-0.5 text-[10px] leading-4 text-rose-200/80">{match._matchBreakdown.eligibility.reasons.map((reason) => <li key={reason}>• {reason}</li>)}</ul>}
                      <span className="mt-2 flex items-center justify-between gap-3 text-xs text-[#9E877A]">
                        <span className="flex min-w-0 items-center gap-1 truncate"><MapPin className="h-3 w-3 shrink-0" />{job.location || job.work_type || 'Location not listed'}</span>
                        <span className={`shrink-0 whitespace-nowrap ${match.match_score === null ? 'text-[10px] text-[#9E877A]' : match._matchBreakdown.experience.score === null ? 'text-[10px] text-[#FDBA74]' : 'font-mono text-[#FDBA74]'}`}>{match._matchBreakdown.scoreLabel}</span>
                      </span>
                    </button>
                  );
                })}
              </section>
            ))}
            {import.meta.env.DEV && liveJobCompanyStats.length > 0 && (
              <details className="mt-4 border-t border-white/10 py-3">
                <summary className="cursor-pointer text-xs font-semibold text-[#CBB6A9]">
                  Job board checks <span className="ml-1 font-mono text-[#9E877A]">{liveJobCompanyStats.length} companies</span>
                </summary>
                <ul className="mt-2 space-y-2">
                  {liveJobCompanyStats.map((stat) => (
                    <li key={`${stat.platform}-${stat.board_id}-${stat.company}`} className="border-b border-white/[0.06] pb-2 text-[11px] leading-4">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-[#E8D5C8]">{stat.company}</span>
                        <span className={stat.board_valid === true ? 'text-emerald-300' : 'text-rose-300'}>
                          {stat.board_valid === true ? 'Board valid' : stat.board_valid === false ? 'Board invalid' : 'Check failed'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#9E877A]">{stat.platform || 'config'} · {stat.board_id || 'no board ID'}</p>
                      <p className="mt-0.5 text-[#CBB6A9]">
                        Fetched {stat.fetched ?? '—'} · Kept {stat.kept ?? 0} · Filtered {stat.filtered ?? '—'} · Empty descriptions {stat.empty_descriptions ?? 0}
                        {stat.cache_used ? ' · cached results shown' : ''}
                      </p>
                      {stat.failure && <p className="mt-0.5 text-rose-200/80">{stat.failure}</p>}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={liveJobsStatus === 'loading'}
                  className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[#FB923C] disabled:opacity-50"
                  onClick={() => refreshLiveJobs(undefined, { forceRefresh: true })}
                >
                  {liveJobsStatus === 'loading' ? 'Refreshing and rescoring…' : 'Clear cache, refresh, and rescore'}
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </details>
            )}
            {isLoading && <p role="status" className="py-8 text-sm text-[#CBB6A9]">Loading open roles...</p>}
            {!isLoading && isError && (
              <div className="py-8 text-sm text-[#CBB6A9]">
                <p className="flex items-center gap-2"><AlertCircle className="h-4 w-4 text-rose-300" />Could not load jobs right now.</p>
                {liveJobsError && <p className="mt-2 text-xs text-[#9E877A]">{liveJobsError}</p>}
                <button type="button" className="mt-4 inline-flex items-center gap-2 text-sm text-[#FB923C]" onClick={() => refreshLiveJobs()}>
                  Try again <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {!isLoading && !isError && availableJobs.length === 0 && (
              <div className="py-8 text-sm text-[#CBB6A9]">
                <p>{allJobs.length > 0 ? 'You have reviewed or saved every eligible role.' : receivedJobCount > 0 ? 'No roles meet the current eligibility filters.' : 'No eligible roles are available right now.'}</p>
                {allJobs.length > 0 && <button type="button" onClick={resetSwipes} className="mt-3 inline-flex items-center gap-2 text-[#FB923C]">
                  Show skipped roles again <RotateCcw className="h-3.5 w-3.5" />
                </button>}
              </div>
            )}
            {!isLoading && !isError && availableJobs.length > 0 && filteredJobs.length === 0 && (
              <div className="py-8 text-sm text-[#CBB6A9]">
                <p>No roles match the current search and category filters.</p>
                <button type="button" onClick={() => { setQuery(''); setCategoryFilter('all'); }} className="mt-3 inline-flex items-center gap-2 text-[#FB923C]">
                  Clear filters <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        <section aria-label="Selected job details" className="relative flex min-h-0 min-w-0 flex-col overflow-hidden border-t border-white/10 pt-3 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          {selected ? (
            <>
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pb-4">
                <div>
                  <p className="text-sm font-medium text-[#FB923C]">{selected.job.company_name || 'Company'}</p>
                  <h2 className="mt-1 font-display text-xl font-bold leading-tight text-white sm:text-2xl">{selected.job.title || 'Open role'}</h2>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#CBB6A9]">
                    {selected.job.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-[#9E877A]" />{selected.job.location}</span>}
                    {selected.job.work_type && <span className="inline-flex items-center gap-1.5"><BriefcaseBusiness className="h-4 w-4 text-[#9E877A]" />{selected.job.work_type}</span>}
                    {payText && <span className="text-emerald-300">{payText}</span>}
                    {selectedExperienceState === 'not_stated' && <span className="text-[#CBB6A9]">Experience not stated</span>}
                    {selectedExperienceState === 'candidate_unknown' && <span className="text-[#CBB6A9]">Experience not verified</span>}
                  </div>
                  {selected._matchBreakdown.eligibility.status === 'not_eligible' && (
                    <div className="mt-3">
                      <p className="inline-flex rounded-md bg-rose-400/10 px-2 py-1 text-xs font-semibold text-rose-300">Ineligible</p>
                      <ul className="mt-2 space-y-1 text-xs leading-5 text-rose-200/85">{selected._matchBreakdown.eligibility.reasons.map((reason) => <li key={reason}>• {reason}</li>)}</ul>
                    </div>
                  )}
                </div>

                <section aria-label="Match score breakdown" className="border-y border-white/10 py-4">
                  <div className="mb-3 flex items-baseline gap-3">
                    <span className={`font-display font-bold text-[#FDBA74] ${selectedScore === null ? 'text-sm' : selectedScoreIsPartial ? 'text-sm' : 'text-3xl'}`}>{selectedScoreLabel}</span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-white">Overall match</p>
                        <span className="group relative inline-flex">
                          <button type="button" aria-label="Match score weights" aria-describedby="match-weights-tooltip" className="rounded-full p-0.5 text-[#9E877A] hover:text-[#E8D5C8] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#FB923C]">
                            <Info className="h-3.5 w-3.5" />
                          </button>
                          <span id="match-weights-tooltip" role="tooltip" className="pointer-events-none invisible absolute bottom-full left-1/2 z-20 mb-2 w-60 -translate-x-1/2 rounded-lg border border-white/10 bg-[#1A0D08] px-3 py-2 text-left text-xs leading-5 text-[#E8D5C8] group-hover:visible group-focus-within:visible">
                            Default weights: skills 50%, experience 25%, degree 25%. Missing factors are omitted and available weights are normalized. A partial score is shown when experience is unavailable but skills are known.
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {[
                      { label: 'Skills', result: selected._matchBreakdown.skills },
                      { label: 'Experience', result: selected._matchBreakdown.experience },
                      { label: 'Degree', result: selected._matchBreakdown.degree },
                    ].map(({ label, result }) => (
                      label === 'Degree' ? (() => {
                        const eligibility = result.eligibility;
                        const requirements = eligibility.requirements;
                        const statusClass = eligibility.status === 'eligible'
                          ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
                          : eligibility.status === 'check_with_recruiter'
                            ? 'border-amber-300/40 bg-amber-300/10 text-amber-200'
                            : eligibility.status === 'not_eligible'
                              ? 'border-rose-400/40 bg-rose-400/10 text-rose-200'
                              : 'border-white/15 bg-white/[0.04] text-[#CBB6A9]';
                        return (
                          <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-xs">
                            <span className="font-medium text-[#E8D5C8]">Degree</span>
                            <div className="min-w-0">
                              <span className={`inline-flex rounded-full border px-2 py-1 font-semibold ${statusClass}`}>{eligibility.label}</span>
                              {(requirements.allowed_degree_levels.length > 0 || requirements.allowed_branches.length > 0 || requirements.related_field_accepted) && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {requirements.allowed_degree_levels.map((level) => {
                                    const matched = requirements.matched_degree_levels?.includes(level.key);
                                    return <span key={`level-${level.key}`} className={`rounded-full border px-2 py-1 ${matched ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-[#CBB6A9]'}`}>{level.label}</span>;
                                  })}
                                  {requirements.allowed_branches.map((branch) => {
                                    const matched = requirements.matched_branches?.includes(branch.key);
                                    return <span key={`branch-${branch.key}`} className={`rounded-full border px-2 py-1 ${matched ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-200' : 'border-white/10 text-[#CBB6A9]'}`}>{branch.label}</span>;
                                  })}
                                  {requirements.related_field_accepted && (
                                    <span className={`rounded-full border px-2 py-1 ${requirements.related_field_match ? 'border-amber-300/50 bg-amber-300/10 text-amber-200' : 'border-white/10 text-[#CBB6A9]'}`}>Related field accepted</span>
                                  )}
                                </div>
                              )}
                              <p className="mt-2 leading-5 text-[#9E877A]">{result.note}</p>
                              {requirements.source_sentences.map((sentence, index) => (
                                <p key={`degree-source-${index}`} className="mt-1 leading-5 text-[#CBB6A9]">JD: “{sentence}”</p>
                              ))}
                            </div>
                          </div>
                        );
                      })() : (
                        <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 text-xs">
                          <span className="font-medium text-[#E8D5C8]">{label}</span>
                          <span className={result.score === null ? 'text-[#CBB6A9]' : 'font-mono text-white'}>{result.score === null ? 'Not enough info' : `${result.score}%`}</span>
                          <span className="col-span-2 leading-5 text-[#9E877A]">{result.note}</span>
                        </div>
                      )
                    ))}
                  </div>
                </section>

                {Array.isArray(selected.job.required_skills) && selected.job.required_skills.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-white">Required skills</h3>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                      {selected.job.required_skills.filter(Boolean).map((skill) => (
                        <span key={skill} className="text-sm text-[#CBB6A9]">{skill}</span>
                      ))}
                    </div>
                  </div>
                )}

                {descriptionBlocks.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-white">About the role</h3>
                    <div className="mt-2 space-y-3 text-sm leading-6 text-[#CBB6A9]">
                      {descriptionBlocks.map((block, index) => {
                        if (block.type === 'heading') return <h4 key={`heading-${index}`} className="pt-1 font-semibold text-[#E8D5C8]">{block.text}</h4>;
                        if (block.type === 'list') return (
                          <ul key={`list-${index}`} className="list-disc space-y-1 pl-5 marker:text-[#FB923C]">
                            {block.items.map((item, itemIndex) => <li key={`${index}-${itemIndex}`}>{item}</li>)}
                          </ul>
                        );
                        return <p key={`paragraph-${index}`}>{block.text}</p>;
                      })}
                    </div>
                  </div>
                )}

                <a href={selected.job.application_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-[#FB923C] hover:text-[#FDBA74]">
                  View official job post <ExternalLink className="h-4 w-4" />
                </a>
              </div>

              <div className="sticky bottom-0 z-10 grid shrink-0 grid-cols-3 gap-2 border-t border-white/10 bg-[#0D0502] px-1 py-3">
                <button type="button" onClick={prepareApplication} className="btn-primary min-w-0 px-2 text-sm">
                  Apply <ArrowRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => handleDecision('interested', selected)} className="btn-secondary min-w-0 px-2 text-sm">
                  <Heart className="h-4 w-4 text-[#FB923C]" /> Save
                </button>
                <button type="button" onClick={() => handleDecision('skip', selected)} className="btn-secondary min-w-0 px-2 text-sm">
                  <X className="h-4 w-4" /> Skip
                </button>
              </div>
            </>
          ) : !isLoading && !isError && availableJobs.length > 0 ? (
            <div className="py-12 text-sm text-[#CBB6A9]">Select a role from the list.</div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
