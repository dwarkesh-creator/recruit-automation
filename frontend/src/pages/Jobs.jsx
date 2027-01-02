import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Check,
  ExternalLink,
  EyeOff,
  Heart,
  Linkedin,
  Mail,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserX,
} from 'lucide-react';
import { useApp, normalizeJobKey } from '../context/AppContext';
import { formatRelativeTime, isValidJobUrl, normalizePayText } from '../services/freeApis';
import {
  ROLE_CATEGORIES,
  experienceRequirement,
  formatJobDescription,
  roleCategory,
  scoreJob,
} from '../utils/discoverMatching';
import CompanyAvatar from '../components/shared/CompanyAvatar';
import PageTabs from '../components/shared/PageTabs';
import SkillChip from '../components/shared/SkillChip';
import MatchScoreCard from '../components/shared/MatchScoreCard';
import EmptyState from '../components/shared/EmptyState';
import SideDrawer from '../components/shared/SideDrawer';
import Button from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import Select from '../components/ui/Select';
import Skeleton from '../components/ui/Skeleton';
import Alert from '../components/ui/Alert';
import StatusBadge from '../components/ui/StatusBadge';

const DATE_OPTIONS = [
  { id: 'any', label: 'Any time', maxHours: null },
  { id: 'today', label: 'Today', maxHours: 24, calendarToday: true },
  { id: '24h', label: 'Last 24 hours', maxHours: 24 },
  { id: '2d', label: 'Last 2 days', maxHours: 48 },
  { id: '7d', label: 'Last 7 days', maxHours: 168 },
  { id: '30d', label: 'Last 30 days', maxHours: 720 },
];

const EXP_BUCKETS = [
  { id: '0-1', label: '0–1 yrs', min: 0, max: 1 },
  { id: '1-2', label: '1–2 yrs', min: 1, max: 2 },
  { id: '2-3', label: '2–3 yrs', min: 2, max: 3 },
  { id: '3-5', label: '3–5 yrs', min: 3, max: 5 },
  { id: '5-10', label: '5–10 yrs', min: 5, max: 10 },
  { id: '10+', label: '10+ yrs', min: 10, max: Infinity },
];

function appKey(item) {
  return (
    item?.job_key ||
    item?.dedupe_key ||
    normalizeJobKey({
      application_url: item?.application_url,
      company_name: item?.company_name,
      title: item?.job_title,
    })
  );
}

function formatExpBadge(req) {
  if (!req) return null;
  if (req.min === 0 && req.max === 0) return 'Fresher';
  if (req.max !== null && req.max !== undefined) {
    return req.min === req.max ? `${req.min} yr` : `${req.min}–${req.max} yrs`;
  }
  return req.strictMin ? `> ${req.min} yrs` : `${req.min}+ yrs`;
}

function matchesDateFilter(postedAt, option) {
  if (!option || option.id === 'any') return true;
  if (!postedAt) return false;
  const ts = new Date(postedAt).getTime();
  if (Number.isNaN(ts)) return false;
  const now = new Date();
  if (option.calendarToday) {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return ts >= startOfDay;
  }
  return now.getTime() - ts <= option.maxHours * 3600 * 1000;
}

function matchesExpFilter(req, selectedIds) {
  if (!selectedIds.length) return true;
  if (!req) return false;
  const rMin = req.min ?? 0;
  const rMax = req.max ?? rMin;
  return selectedIds.some((id) => {
    const bucket = EXP_BUCKETS.find((b) => b.id === id);
    if (!bucket) return false;
    return rMin <= bucket.max && rMax >= bucket.min;
  });
}

function cityTokensFromLocation(loc = '') {
  const clean = String(loc || '').trim();
  if (!clean) return [];
  const parts = clean.split(/[,;|]/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const p of parts) {
    if (/^(india|ind|in|remote|hybrid|on-?site)$/i.test(p)) continue;
    if (/bengaluru|bangalore/i.test(p)) out.push('Bengaluru');
    else if (/gurugram|gurgaon/i.test(p)) out.push('Gurugram');
    else out.push(p);
  }
  return [...new Set(out)];
}

function formatShortLocation(loc = '') {
  const cities = cityTokensFromLocation(loc);
  if (cities.length > 0) return cities.slice(0, 2).join(', ');
  const clean = String(loc || '').trim();
  return clean || '';
}

function formatJobMeta(job) {
  const parts = [];
  const shortLoc = formatShortLocation(job.location);
  if (shortLoc) parts.push(shortLoc);
  if (job.work_type && (!shortLoc || shortLoc.toLowerCase() !== job.work_type.toLowerCase())) {
    parts.push(job.work_type);
  }
  if (job.job_type) parts.push(job.job_type);
  return parts;
}

export default function Jobs() {
  const navigate = useNavigate();
  const {
    demoProfile,
    demoResumes,
    demoApplications,
    liveJobs,
    liveJobsStatus,
    liveJobsError,
    liveJobCompanyStats,
    refreshLiveJobs,
    saveJob,
    removeSavedJob,
    updateDemoApplicationStatus,
    swipedIds,
    swipedKeys,
    markSwiped,
    undoLastSwipe,
    resetSwipes,
  } = useApp();

  const [activeTab, setActiveTab] = useState('recommended');
  const [dateFilter, setDateFilter] = useState('any');
  const [expFilters, setExpFilters] = useState([]);
  const [workTypeFilters, setWorkTypeFilters] = useState([]);
  const [jobTypeFilters, setJobTypeFilters] = useState([]);
  const [locationFilters, setLocationFilters] = useState([]);
  const [locationQuery, setLocationQuery] = useState('');
  const [categoryFilters, setCategoryFilters] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('best');
  const [selectedKey, setSelectedKey] = useState('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState('');

  useEffect(() => {
    if (!selectedResumeId && Array.isArray(demoResumes) && demoResumes.length > 0) {
      setSelectedResumeId(String(demoResumes[0].id));
    }
  }, [demoResumes, selectedResumeId]);

  const hasProfileSkills =
    Array.isArray(demoProfile?.technical_skills) && demoProfile.technical_skills.length > 0;
  const matchLocked = !hasProfileSkills;

  // Normalize all REAL live jobs with real score, category, experience, work/job type, and date
  const realJobs = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const raw of liveJobs || []) {
      const job = raw?.job || {};
      if (!isValidJobUrl(job.application_url)) continue;
      const key = normalizeJobKey(job);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const breakdown = scoreJob(raw, demoProfile, demoResumes);
      const expReq = experienceRequirement(job);
      const category = roleCategory(job);
      const payText = normalizePayText(job.package_min, job.package_max, job.salary_text);
      const cities = cityTokensFromLocation(job.location);
      if (/remote/i.test(`${job.location || ''} ${job.work_type || ''}`)) cities.push('Remote');

      list.push({
        id: raw.id,
        job_id: raw.job_id ?? raw.id,
        source: raw.source || 'live',
        _dedupeKey: key,
        job,
        breakdown,
        match_score: matchLocked ? null : breakdown.overall,
        expReq,
        expBadge: formatExpBadge(expReq),
        category,
        payText,
        cities: [...new Set(cities)],
        postedAt: job.posted_at || null,
      });
    }
    return list;
  }, [liveJobs, demoProfile, demoResumes, matchLocked]);

  const appByKey = useMemo(() => {
    const map = new Map();
    for (const a of demoApplications || []) {
      map.set(appKey(a), a);
    }
    return map;
  }, [demoApplications]);

  const hiddenIdSet = useMemo(() => new Set((swipedIds || []).map(String)), [swipedIds]);
  const hiddenKeySet = useMemo(() => new Set(swipedKeys || []), [swipedKeys]);

  // Build per-tab pools strictly from real data
  const tabPools = useMemo(() => {
    const wrapApp = (app) => {
      const liveMatch = realJobs.find((j) => j._dedupeKey === appKey(app));
      if (liveMatch) {
        return { ...liveMatch, savedRecord: app };
      }
      const syntheticJob = {
        id: app.job_id ?? app.id,
        company_name: app.company_name || 'Company',
        title: app.job_title || 'Open role',
        location: app.location || '',
        work_type: app.work_type || '',
        job_type: app.job_type || '',
        required_skills: Array.isArray(app.required_skills) ? app.required_skills : [],
        application_url: app.application_url || '',
        description: app.description_excerpt || '',
        full_description: app.full_description || app.description_excerpt || '',
        salary_text: app.package_text || null,
        recruiter_contact: app.recruiter_contact || null,
        posted_at: app.posted_at || null,
      };
      const breakdown = scoreJob({ job: syntheticJob }, demoProfile, demoResumes);
      const cities = cityTokensFromLocation(syntheticJob.location);
      if (/remote/i.test(`${syntheticJob.location} ${syntheticJob.work_type}`)) cities.push('Remote');
      return {
        id: app.id,
        job_id: app.job_id ?? app.id,
        source: app.source || 'saved',
        _dedupeKey: appKey(app),
        job: syntheticJob,
        breakdown,
        match_score: matchLocked
          ? null
          : typeof app.match_score === 'number'
          ? app.match_score
          : breakdown.overall,
        expReq: experienceRequirement(syntheticJob),
        expBadge: formatExpBadge(experienceRequirement(syntheticJob)),
        category: roleCategory(syntheticJob),
        payText: normalizePayText(null, null, app.package_text),
        cities: [...new Set(cities)],
        postedAt: syntheticJob.posted_at,
        savedRecord: app,
      };
    };

    const recommended = realJobs.filter((item) => {
      if (hiddenIdSet.has(String(item.id)) || hiddenKeySet.has(item._dedupeKey)) return false;
      if (appByKey.has(item._dedupeKey)) return false;
      return true;
    });

    const apps = demoApplications || [];
    const saved = apps.filter((a) => a.status === 'saved').map(wrapApp);
    const applied = apps
      .filter((a) => ['applied', 'shortlisted', 'interview', 'offer', 'rejected'].includes(a.status))
      .map(wrapApp);

    const hidden = realJobs.filter(
      (item) => hiddenIdSet.has(String(item.id)) || hiddenKeySet.has(item._dedupeKey)
    );

    return { recommended, saved, applied, hidden };
  }, [realJobs, hiddenIdSet, hiddenKeySet, appByKey, demoApplications, demoProfile, demoResumes, matchLocked]);

  const activePool = tabPools[activeTab] || [];

  // Filter counts computed from active tab's real jobs
  const dateCounts = useMemo(() => {
    const counts = {};
    for (const opt of DATE_OPTIONS) {
      counts[opt.id] = activePool.filter((j) => matchesDateFilter(j.postedAt, opt)).length;
    }
    return counts;
  }, [activePool]);

  const anyDatesAvailable = useMemo(() => activePool.some((j) => Boolean(j.postedAt)), [activePool]);

  const workTypeOptions = useMemo(() => {
    const counts = new Map();
    for (const item of activePool) {
      const wt = String(item.job.work_type || '').trim();
      if (wt) counts.set(wt, (counts.get(wt) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [activePool]);

  const jobTypeOptions = useMemo(() => {
    const counts = new Map();
    for (const item of activePool) {
      const jt = String(item.job.job_type || '').trim();
      if (jt) counts.set(jt, (counts.get(jt) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [activePool]);

  const locationOptions = useMemo(() => {
    const counts = new Map();
    for (const item of activePool) {
      for (const city of item.cities) {
        counts.set(city, (counts.get(city) || 0) + 1);
      }
    }
    const q = locationQuery.trim().toLowerCase();
    return [...counts.entries()]
      .filter(([name]) => !q || name.toLowerCase().includes(q))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12);
  }, [activePool, locationQuery]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const cat of ROLE_CATEGORIES) {
      counts[cat] = activePool.filter((j) => j.category === cat).length;
    }
    return counts;
  }, [activePool]);

  // Apply filters + search + sort
  const filteredJobs = useMemo(() => {
    const dateOpt = DATE_OPTIONS.find((d) => d.id === dateFilter);
    const needle = searchQuery.trim().toLowerCase();
    const out = activePool.filter((item) => {
      if (!matchesDateFilter(item.postedAt, dateOpt)) return false;
      if (!matchesExpFilter(item.expReq, expFilters)) return false;
      if (workTypeFilters.length > 0 && !workTypeFilters.includes(String(item.job.work_type || '').trim())) {
        return false;
      }
      if (jobTypeFilters.length > 0 && !jobTypeFilters.includes(String(item.job.job_type || '').trim())) {
        return false;
      }
      if (locationFilters.length > 0 && !locationFilters.some((loc) => item.cities.includes(loc))) {
        return false;
      }
      if (categoryFilters.length > 0 && !categoryFilters.includes(item.category)) {
        return false;
      }
      if (needle) {
        const hay = `${item.job.title} ${item.job.company_name} ${item.job.location} ${item.job.work_type || ''} ${item.job.job_type || ''} ${(item.job.required_skills || []).join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    out.sort((a, b) => {
      if (sortBy === 'newest') {
        const ta = a.postedAt ? new Date(a.postedAt).getTime() : 0;
        const tb = b.postedAt ? new Date(b.postedAt).getTime() : 0;
        return tb - ta;
      }
      if (sortBy === 'company') {
        return String(a.job.company_name || '').localeCompare(String(b.job.company_name || ''));
      }
      return (b.match_score ?? -1) - (a.match_score ?? -1);
    });
    return out;
  }, [
    activePool,
    dateFilter,
    expFilters,
    workTypeFilters,
    jobTypeFilters,
    locationFilters,
    categoryFilters,
    searchQuery,
    sortBy,
  ]);

  // Keep right detail pane populated with the selected job (or first visible role on desktop)
  const selectedJob = useMemo(() => {
    if (!filteredJobs.length) return null;
    return filteredJobs.find((j) => j._dedupeKey === selectedKey) || filteredJobs[0];
  }, [filteredJobs, selectedKey]);

  const hasActiveFilters =
    dateFilter !== 'any' ||
    expFilters.length > 0 ||
    workTypeFilters.length > 0 ||
    jobTypeFilters.length > 0 ||
    locationFilters.length > 0 ||
    categoryFilters.length > 0 ||
    searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setDateFilter('any');
    setExpFilters([]);
    setWorkTypeFilters([]);
    setJobTypeFilters([]);
    setLocationFilters([]);
    setLocationQuery('');
    setCategoryFilters([]);
    setSearchQuery('');
  };

  const toggleInArray = (setter, value) => {
    setter((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  const handleSelectJob = (item) => {
    setSelectedKey(item._dedupeKey);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  };

  const handleSaveToggle = (item, e) => {
    e?.stopPropagation();
    const existing = appByKey.get(item._dedupeKey);
    if (existing) {
      removeSavedJob(existing.id);
      toast('Removed from Saved');
    } else {
      saveJob({
        id: item.id,
        job_id: item.job_id,
        source: item.source,
        _dedupeKey: item._dedupeKey,
        match_score: item.match_score,
        job: item.job,
      });
      toast.success(`Saved ${item.job.company_name}`);
    }
  };

  const handleHide = (item, e) => {
    e?.stopPropagation();
    markSwiped(item.id, item._dedupeKey, 'skip', item);
    toast(
      (t) => (
        <span className="flex items-center gap-3 text-[13px]">
          <span>Hidden {item.job.company_name}</span>
          <button
            type="button"
            className="font-semibold text-[#0A6C55] hover:underline"
            onClick={() => {
              undoLastSwipe();
              toast.dismiss(t.id);
            }}
          >
            Undo
          </button>
        </span>
      ),
      { duration: 4000 }
    );
    if (selectedKey === item._dedupeKey) {
      setSelectedKey('');
      setMobileDetailOpen(false);
    }
  };

  const handleRestoreAllHidden = () => {
    resetSwipes();
    toast.success('Hidden roles restored');
  };

  const openApplyFlow = (item, e) => {
    e?.stopPropagation();
    const existing = appByKey.get(item._dedupeKey) || item.savedRecord;
    navigate('/apply', {
      state: {
        job: item.job,
        savedId: existing?.id,
        from: '/jobs',
        resumeId: selectedResumeId || undefined,
      },
    });
  };

  const handleMarkApplied = async (item, e) => {
    e?.stopPropagation();
    let target = appByKey.get(item._dedupeKey) || item.savedRecord;
    if (!target) {
      target = saveJob({
        id: item.id,
        job_id: item.job_id,
        source: item.source,
        _dedupeKey: item._dedupeKey,
        match_score: item.match_score,
        job: item.job,
      });
    }
    try {
      await updateDemoApplicationStatus(target.id, 'applied');
      toast.success(`Marked ${item.job.company_name} as Applied`);
    } catch {
      toast.error('Could not update status');
    }
  };

  const isLoading =
    activeTab === 'recommended' &&
    (liveJobsStatus === 'loading' || liveJobsStatus === 'idle') &&
    realJobs.length === 0;
  const isError =
    activeTab === 'recommended' && liveJobsStatus === 'error' && realJobs.length === 0;

  const activeBoardCount = useMemo(() => {
    if (!Array.isArray(liveJobCompanyStats)) return 0;
    return liveJobCompanyStats.filter((s) => s.status === 'ok').length;
  }, [liveJobCompanyStats]);

  const tabs = [
    { id: 'recommended', label: 'Recommended', count: tabPools.recommended.length },
    { id: 'saved', label: 'Saved', count: tabPools.saved.length },
    { id: 'applied', label: 'Applied', count: tabPools.applied.length },
    { id: 'hidden', label: 'Hidden', count: tabPools.hidden.length },
  ];

  const renderFilterBody = () => (
    <div className="flex flex-col gap-3">
      {/* Date posted */}
      <Card className="p-4 flex flex-col gap-2.5">
        <h3 className="text-[13px] font-semibold text-[#16201D]">Date posted</h3>
        <div className="flex flex-col gap-2">
          {DATE_OPTIONS.map((opt) => {
            const active = dateFilter === opt.id;
            const showCount = opt.id !== 'any' && anyDatesAvailable;
            return (
              <label
                key={opt.id}
                className="flex cursor-pointer items-center justify-between gap-2 text-[14px] text-[#16201D]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="radio"
                    name="date-posted"
                    checked={active}
                    onChange={() => setDateFilter(opt.id)}
                    className="size-4 shrink-0 accent-[#0A6C55]"
                  />
                  <span className={active ? 'font-medium text-[#16201D]' : 'text-[#5B6662]'}>
                    {opt.label}
                  </span>
                </span>
                {showCount && (
                  <span className="text-[13px] tabular-nums text-[#5B6662]">
                    {dateCounts[opt.id]}
                  </span>
                )}
              </label>
            );
          })}
          {!anyDatesAvailable && activePool.length > 0 && (
            <p className="text-[12px] leading-snug text-[#5B6662]">
              Posting dates unavailable on current listings.
            </p>
          )}
        </div>
      </Card>

      {/* Experience */}
      <Card className="p-4 flex flex-col gap-2.5">
        <h3 className="text-[13px] font-semibold text-[#16201D]">Experience</h3>
        <div className="flex flex-wrap gap-1.5">
          {EXP_BUCKETS.map((bucket) => {
            const active = expFilters.includes(bucket.id);
            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() => toggleInArray(setExpFilters, bucket.id)}
                className={`rounded-[8px] border px-2.5 py-1 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-[#0A6C55] bg-[#ECF6F2] text-[#0A6C55]'
                    : 'border-[#E3E7E5] bg-white text-[#5B6662] hover:border-[#C8D1CE] hover:text-[#16201D]'
                }`}
              >
                {bucket.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Work & Job type */}
      {(workTypeOptions.length > 0 || jobTypeOptions.length > 1) && (
        <Card className="p-4 flex flex-col gap-3">
          {workTypeOptions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-[13px] font-semibold text-[#16201D]">Work mode</h3>
              <div className="flex flex-col gap-2">
                {workTypeOptions.map(([wt, count]) => (
                  <label
                    key={wt}
                    className="flex cursor-pointer items-center justify-between gap-2 text-[14px]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={workTypeFilters.includes(wt)}
                        onChange={() => toggleInArray(setWorkTypeFilters, wt)}
                        className="size-4 shrink-0 rounded accent-[#0A6C55]"
                      />
                      <span className="truncate text-[#5B6662]">{wt}</span>
                    </span>
                    <span className="text-[13px] tabular-nums text-[#5B6662]">{count}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {jobTypeOptions.length > 1 && (
            <div className="flex flex-col gap-2 border-t border-[#E3E7E5] pt-3">
              <h3 className="text-[13px] font-semibold text-[#16201D]">Job type</h3>
              <div className="flex flex-col gap-2">
                {jobTypeOptions.map(([jt, count]) => (
                  <label
                    key={jt}
                    className="flex cursor-pointer items-center justify-between gap-2 text-[14px]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={jobTypeFilters.includes(jt)}
                        onChange={() => toggleInArray(setJobTypeFilters, jt)}
                        className="size-4 shrink-0 rounded accent-[#0A6C55]"
                      />
                      <span className="truncate text-[#5B6662]">{jt}</span>
                    </span>
                    <span className="text-[13px] tabular-nums text-[#5B6662]">{count}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Location */}
      <Card className="p-4 flex flex-col gap-2.5">
        <h3 className="text-[13px] font-semibold text-[#16201D]">Location</h3>
        <Input
          type="text"
          value={locationQuery}
          onChange={(e) => setLocationQuery(e.target.value)}
          placeholder="Search city..."
          className="h-9 text-[14px]"
        />
        <div className="flex max-h-44 flex-col gap-2 overflow-y-auto pr-1">
          {locationOptions.length === 0 ? (
            <p className="text-[13px] text-[#5B6662]">No matching locations.</p>
          ) : (
            locationOptions.map(([city, count]) => (
              <label
                key={city}
                className="flex cursor-pointer items-center justify-between gap-2 text-[14px]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={locationFilters.includes(city)}
                    onChange={() => toggleInArray(setLocationFilters, city)}
                    className="size-4 shrink-0 rounded accent-[#0A6C55]"
                  />
                  <span className="truncate text-[#5B6662]">{city}</span>
                </span>
                <span className="text-[13px] tabular-nums text-[#5B6662]">{count}</span>
              </label>
            ))
          )}
        </div>
      </Card>

      {/* Category */}
      <Card className="p-4 flex flex-col gap-2.5">
        <h3 className="text-[13px] font-semibold text-[#16201D]">Category</h3>
        <div className="flex flex-col gap-2">
          {ROLE_CATEGORIES.map((cat) => (
            <label
              key={cat}
              className="flex cursor-pointer items-center justify-between gap-2 text-[14px]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={categoryFilters.includes(cat)}
                  onChange={() => toggleInArray(setCategoryFilters, cat)}
                  className="size-4 shrink-0 rounded accent-[#0A6C55]"
                />
                <span className="text-[#5B6662]">{cat}</span>
              </span>
              <span className="text-[13px] tabular-nums text-[#5B6662]">
                {categoryCounts[cat] || 0}
              </span>
            </label>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderDetailContent = (item) => {
    if (!item) return null;
    const { job } = item;
    const blocks = formatJobDescription(job);
    const app = appByKey.get(item._dedupeKey) || item.savedRecord;
    const isSaved = Boolean(app);
    const isApplied =
      app && ['applied', 'shortlisted', 'interview', 'offer', 'rejected'].includes(app.status);
    const matchedSet = new Set(
      (item.breakdown?.skills?.matched || []).map((s) => String(s).toLowerCase())
    );
    const isPartial =
      typeof item.match_score === 'number' && item.breakdown?.experience?.score === null;
    const expState = item.breakdown?.experience?.state;
    const partialReason =
      expState === 'candidate_unknown' ? 'Add experience to score' : 'Experience not stated';
    const metaParts = formatJobMeta(job);

    return (
      <div className="flex flex-col gap-6">
        {/* Role Header */}
        <div className="flex items-start gap-3.5">
          <CompanyAvatar name={job.company_name} logo={job.logo} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-[20px] font-semibold leading-[1.3] tracking-[-0.015em] text-[#16201D]">
                {job.title}
              </h2>
              {app?.status && <StatusBadge status={app.status} />}
            </div>
            <p className="text-[14px] text-[#5B6662]">
              <span className="font-medium text-[#16201D]">{job.company_name}</span>
              {metaParts.length > 0 && ` · ${metaParts.join(' · ')}`}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#5B6662]">
              {item.expBadge && <span>{item.expBadge}</span>}
              {item.payText && <span className="font-medium text-[#0A6C55]">{item.payText}</span>}
              <span className="tabular-nums">
                {item.postedAt
                  ? `Posted ${formatRelativeTime(item.postedAt)}`
                  : `Via ${item.source.charAt(0).toUpperCase() + item.source.slice(1)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Action Box (mirrors reference bordered action card) */}
        <div className="flex flex-col gap-3 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] p-4">
          {Array.isArray(demoResumes) && demoResumes.length > 0 && (
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#5B6662]">Base resume</span>
              <Select
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                aria-label="Select base resume"
              >
                {demoResumes.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.file_name || `Resume ${r.id}`}
                  </option>
                ))}
              </Select>
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="default"
              className="flex-1 min-w-[140px]"
              onClick={(e) => openApplyFlow(item, e)}
            >
              {isApplied ? 'Open application kit' : 'Apply'}
            </Button>
            <Button variant="outline" onClick={(e) => handleSaveToggle(item, e)}>
              <Heart className={`size-4 ${isSaved ? 'fill-[#0A6C55] text-[#0A6C55]' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </Button>
            {activeTab === 'recommended' && (
              <Button variant="outline" onClick={(e) => handleHide(item, e)}>
                <EyeOff className="size-4" />
                Hide
              </Button>
            )}
            {!isApplied && (
              <Button variant="outline" onClick={(e) => handleMarkApplied(item, e)}>
                <Check className="size-4" />
                Mark applied
              </Button>
            )}
          </div>

          {isValidJobUrl(job.application_url) && (
            <a
              href={job.application_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-[#0A6C55] underline underline-offset-4 hover:text-[#085845]"
            >
              View original posting
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>

        {/* Match Score & Breakdown */}
        <section className="flex flex-col gap-3">
          <h3 className="text-[15px] font-semibold text-[#16201D]">Match breakdown</h3>
          <MatchScoreCard
            score={item.match_score}
            partial={isPartial}
            partialReason={partialReason}
            locked={matchLocked}
            setupPath="/profile"
            setupLabel="Add skills in Profile"
          />
          {!matchLocked && (
            <div className="flex flex-col gap-2 rounded-[10px] border border-[#E3E7E5] bg-white p-4 text-[14px]">
              {[
                { label: 'Skills', res: item.breakdown?.skills },
                { label: 'Experience', res: item.breakdown?.experience },
                { label: 'Degree', res: item.breakdown?.degree },
              ].map(({ label, res }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#16201D]">{label}</span>
                    <span className="text-[13px] font-medium tabular-nums text-[#5B6662]">
                      {label === 'Degree'
                        ? res?.eligibility?.label || 'Not stated'
                        : typeof res?.score === 'number'
                        ? `${res.score}%`
                        : 'Not stated'}
                    </span>
                  </div>
                  {res?.note && (
                    <p className="text-[13px] leading-[1.45] text-[#5B6662]">{res.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Required skills */}
        {Array.isArray(job.required_skills) && job.required_skills.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h3 className="text-[15px] font-semibold text-[#16201D]">Skills mentioned</h3>
            <div className="flex flex-wrap gap-1.5">
              {job.required_skills.map((skill) => (
                <SkillChip
                  key={skill}
                  label={skill}
                  matched={matchedSet.has(skill.toLowerCase())}
                />
              ))}
            </div>
          </section>
        )}

        {/* Recruiter contact (strictly from job post) */}
        <section className="flex flex-col gap-2 rounded-[10px] border border-[#E3E7E5] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[#16201D]">Recruiter contact</h3>
            <button
              type="button"
              onClick={(e) => openApplyFlow(item, e)}
              className="text-[13px] font-medium text-[#0A6C55] hover:underline"
            >
              Find contact &amp; drafts
            </button>
          </div>
          {job.recruiter_contact ? (
            <div className="flex flex-wrap items-center gap-3 text-[14px] text-[#16201D]">
              {job.recruiter_contact.email && (
                <a
                  href={`mailto:${job.recruiter_contact.email}`}
                  className="inline-flex items-center gap-1.5 text-[#0A6C55] hover:underline"
                >
                  <Mail className="size-4" />
                  {job.recruiter_contact.email}
                </a>
              )}
              {job.recruiter_contact.linkedin && (
                <a
                  href={job.recruiter_contact.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#0A6C55] hover:underline"
                >
                  <Linkedin className="size-4" />
                  LinkedIn
                </a>
              )}
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-[14px] text-[#5B6662]">
              <UserX className="size-4 shrink-0" />
              No recruiter contact listed in this posting.
            </p>
          )}
        </section>

        {/* Full readable job description */}
        {blocks.length > 0 && (
          <section className="flex flex-col gap-3 border-t border-[#E3E7E5] pt-5">
            <h3 className="text-[15px] font-semibold text-[#16201D]">About the role</h3>
            <div className="flex max-w-[68ch] flex-col gap-3 text-[15px] leading-[1.6] text-[#16201D]">
              {blocks.map((block, index) => {
                if (block.type === 'heading') {
                  return (
                    <h4 key={index} className="pt-2 text-[15px] font-semibold text-[#16201D]">
                      {block.text}
                    </h4>
                  );
                }
                if (block.type === 'list') {
                  return (
                    <ul key={index} className="flex list-disc flex-col gap-1.5 pl-5 text-[#16201D]">
                      {block.items.map((li, i) => (
                        <li key={i}>{li}</li>
                      ))}
                    </ul>
                  );
                }
                return <p key={index}>{block.text}</p>;
              })}
            </div>
          </section>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Integrated Page Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[24px] font-semibold leading-[1.25] tracking-[-0.02em] text-[#16201D]">
            Discover
          </h1>
          <p className="text-[15px] text-[#5B6662]">
            Open roles from company job boards matched to your profile.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="selected" className="gap-1.5 px-2.5 py-1 text-[13px]">
            <span className="size-1.5 rounded-full bg-[#0A6C55]" aria-hidden="true" />
            Live
            {activeBoardCount > 0 ? ` · ${activeBoardCount} boards` : ''}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshLiveJobs(undefined, { forceRefresh: true })}
            disabled={liveJobsStatus === 'loading'}
          >
            <RotateCcw className={`size-3.5 ${liveJobsStatus === 'loading' ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </header>

      {/* Underline Tab Bar */}
      <PageTabs
        tabs={tabs}
        activeId={activeTab}
        onChange={(nextTab) => {
          setActiveTab(nextTab);
          setSelectedKey('');
        }}
        ariaLabel="Discover tabs"
      />

      {/* Error banner */}
      {isError && (
        <Alert variant="danger" className="flex flex-wrap items-center justify-between gap-3">
          <span>{liveJobsError || 'Could not load live job boards right now.'}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refreshLiveJobs(undefined, { forceRefresh: true })}
          >
            Retry
          </Button>
        </Alert>
      )}

      {/* 3-Pane Discover Workspace */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[244px_minmax(320px,38%)_minmax(0,1fr)]">
        {/* Pane 1: Filters (desktop) */}
        <aside
          aria-label="Job filters"
          className="hidden lg:flex lg:flex-col lg:gap-3 lg:sticky lg:top-5 lg:max-h-[calc(100vh-2.5rem)] lg:overflow-y-auto lg:pr-1"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[14px] font-semibold text-[#16201D]">Filters</h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[13px] font-medium text-[#0A6C55] hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          {renderFilterBody()}
        </aside>

        {/* Pane 2: Job Card List */}
        <section aria-label="Job listings" className="flex min-w-0 flex-col gap-3">
          {/* Search + Sort + Mobile Filters */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5B6662]" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, company, or skill"
                  aria-label="Search jobs"
                  className="pl-9"
                />
              </div>
              <Button
                variant="outline"
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden shrink-0"
              >
                <SlidersHorizontal className="size-4" />
                Filters
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5B6662]">
              <span className="tabular-nums">
                Showing <strong className="font-semibold text-[#16201D]">{filteredJobs.length}</strong> of{' '}
                <strong className="font-semibold text-[#16201D]">{activePool.length}</strong> roles
              </span>
              <div className="flex items-center gap-2">
                {activeTab === 'hidden' && hiddenKeySet.size > 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreAllHidden}
                    className="font-medium text-[#0A6C55] hover:underline"
                  >
                    Restore all
                  </button>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="font-medium text-[#0A6C55] hover:underline lg:hidden"
                  >
                    Clear
                  </button>
                )}
                <Select
                  aria-label="Sort jobs"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-8 w-auto min-w-[132px] py-1 text-[13px]"
                >
                  <option value="best">Best match</option>
                  <option value="newest">Newest</option>
                  <option value="company">Company A–Z</option>
                </Select>
              </div>
            </div>
          </div>

          {/* Cards */}
          <div className="flex flex-col gap-2.5">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <Card key={i} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <Skeleton className="size-10 shrink-0 rounded-[10px]" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3.5 w-1/2" />
                    </div>
                  </div>
                  <Skeleton className="h-3.5 w-2/3" />
                </Card>
              ))
            ) : filteredJobs.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title={
                  hasActiveFilters
                    ? 'No roles match these filters'
                    : activeTab === 'saved'
                    ? 'No saved roles yet'
                    : activeTab === 'applied'
                    ? 'No applied roles yet'
                    : activeTab === 'hidden'
                    ? 'No hidden roles'
                    : 'All roles reviewed'
                }
                description={
                  hasActiveFilters
                    ? 'Broaden your filters or search query to see more roles.'
                    : activeTab === 'recommended'
                    ? 'Every open listing has been saved, applied to, or hidden.'
                    : 'Roles appear here as you manage your pipeline.'
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="default" onClick={clearAllFilters}>
                      Clear filters
                    </Button>
                  ) : activeTab === 'hidden' && hiddenKeySet.size > 0 ? (
                    <Button variant="outline" onClick={handleRestoreAllHidden}>
                      Restore hidden roles
                    </Button>
                  ) : activeTab !== 'recommended' ? (
                    <Button variant="default" onClick={() => setActiveTab('recommended')}>
                      Browse Recommended
                    </Button>
                  ) : null
                }
              />
            ) : (
              filteredJobs.map((item) => {
                const { job } = item;
                const isSelected = selectedJob?._dedupeKey === item._dedupeKey;
                const existingApp = appByKey.get(item._dedupeKey) || item.savedRecord;
                const metaParts = formatJobMeta(job);
                const scoreText =
                  matchLocked || typeof item.match_score !== 'number'
                    ? null
                    : `${Math.round(item.match_score)}% match`;

                return (
                  <article
                    key={item._dedupeKey}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectJob(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectJob(item);
                      }
                    }}
                    className={`flex cursor-pointer flex-col gap-2.5 rounded-[10px] border p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55] ${
                      isSelected
                        ? 'border-[#0A6C55]/40 border-l-[3px] border-l-[#0A6C55] bg-[#ECF6F2]'
                        : 'border-[#E3E7E5] bg-white hover:border-[#C8D1CE]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <CompanyAvatar name={job.company_name} logo={job.logo} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <h3 className="text-[16px] font-semibold leading-[1.35] text-[#16201D] line-clamp-2">
                          {job.title}
                        </h3>
                        <p className="truncate text-[14px] text-[#5B6662]">{job.company_name}</p>
                      </div>
                    </div>

                    {metaParts.length > 0 && (
                      <p className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-[#5B6662]">
                        <MapPin className="size-3.5 shrink-0 text-[#5B6662]" />
                        <span>{metaParts.join(' · ')}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[13px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {existingApp?.status ? (
                          <StatusBadge status={existingApp.status} />
                        ) : scoreText ? (
                          <Badge variant="selected" className="tabular-nums">
                            {scoreText}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">
                            {matchLocked ? 'Score locked' : 'Partial info'}
                          </Badge>
                        )}
                        {item.payText && (
                          <span className="font-medium text-[#16201D] tabular-nums">
                            {item.payText}
                          </span>
                        )}
                      </div>

                      <span className="text-[13px] tabular-nums text-[#5B6662]">
                        {item.postedAt
                          ? formatRelativeTime(item.postedAt)
                          : item.source.charAt(0).toUpperCase() + item.source.slice(1)}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Sticky Job Detail Card (desktop lg+) */}
        <aside
          aria-label="Selected job details"
          className="hidden lg:block lg:sticky lg:top-5 lg:max-h-[calc(100vh-2.5rem)] lg:overflow-y-auto"
        >
          {selectedJob ? (
            <Card className="p-6">{renderDetailContent(selectedJob)}</Card>
          ) : (
            <EmptyState
              icon={Briefcase}
              title="Select a role"
              description="Click any job card to inspect requirements, match score, and apply options."
            />
          )}
        </aside>
      </div>

      {/* Mobile Filters Drawer */}
      <SideDrawer
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filters"
        widthClass="max-w-sm"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={clearAllFilters}>
              Reset
            </Button>
            <Button
              variant="default"
              className="flex-1"
              onClick={() => setMobileFiltersOpen(false)}
            >
              Show {filteredJobs.length} roles
            </Button>
          </div>
        }
      >
        {renderFilterBody()}
      </SideDrawer>

      {/* Mobile Detail Drawer (< lg) */}
      <SideDrawer
        open={mobileDetailOpen && Boolean(selectedJob)}
        onClose={() => setMobileDetailOpen(false)}
        title={selectedJob?.job?.title || 'Job details'}
      >
        {renderDetailContent(selectedJob)}
      </SideDrawer>
    </div>
  );
}
