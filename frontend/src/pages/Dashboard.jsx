import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { applicationsAPI, matchingAPI } from '../services/api';
import { normalizeJobKey, useApp } from '../context/AppContext';
import { DashboardNewsPanel } from '../components/TechNewsFeed';
import { scoreJob } from '../utils/discoverMatching';

function countEligibleScoredRoles(matches, profile, resumes) {
  const counted = new Set();
  for (const match of matches || []) {
    const job = match?.job || match || {};
    const key = normalizeJobKey(job);
    if (!key || counted.has(key)) continue;
    const score = scoreJob(match, profile, resumes);
    if (score.eligibility.status === 'eligible' && typeof score.overall === 'number') counted.add(key);
  }
  return counted.size;
}

const STATUS_STYLES = {
  shortlisted: 'theme-bg-surface theme-text-secondary border-line',
  interview_scheduled: 'theme-bg-surface theme-text-primary border-line-strong',
  applied: 'theme-bg-surface theme-text-secondary border-line',
  pending: 'theme-bg-surface theme-text-secondary border-line',
  rejected: 'theme-bg-surface theme-text-secondary border-line',
};

export default function Dashboard() {
  const { isDemoMode, demoProfile, demoMatches, demoApplications, demoResumes, liveJobs, userDataError, refreshUserData } = useApp();
  const [applications, setApplications] = useState(demoApplications);
  const [matchCount, setMatchCount] = useState(() => countEligibleScoredRoles([...demoMatches, ...liveJobs], demoProfile, demoResumes));
  const [loading, setLoading] = useState(!isDemoMode);

  useEffect(() => {
    if (isDemoMode) {
      setApplications(demoApplications);
      setMatchCount(countEligibleScoredRoles([...demoMatches, ...liveJobs], demoProfile, demoResumes));
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [appsRes, matchesRes] = await Promise.all([
          applicationsAPI.getMyApplications(),
          matchingAPI.getFeed({ limit: 100 }),
        ]);
        if (!cancelled) {
          setApplications(appsRes.data);
          setMatchCount(countEligibleScoredRoles([...matchesRes.data, ...liveJobs], demoProfile, demoResumes));
        }
      } catch {
        if (!cancelled) {
          setApplications(demoApplications);
          setMatchCount(countEligibleScoredRoles([...demoMatches, ...liveJobs], demoProfile, demoResumes));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, demoApplications, demoMatches.length, liveJobs.length, demoProfile, demoResumes]);

  const shortlisted = demoApplications.filter((a) => a.status === 'shortlisted').length;
  const interviews = demoApplications.filter((a) => a.status === 'interview').length;
  const trackedApplicationCount = demoApplications.length;
  const atsScore = demoResumes[0]?.ats_score ?? 86;

  const stages = [
    { label: 'Pending', count: applications.filter((a) => a.status === 'pending').length, color: 'theme-stage-1' },
    { label: 'Applied', count: applications.filter((a) => a.status === 'applied').length, color: 'theme-stage-2' },
    { label: 'Shortlisted', count: shortlisted, color: 'theme-stage-3' },
    { label: 'Interview', count: interviews, color: 'theme-stage-4' },
  ];
  const maxStage = Math.max(1, ...stages.map((s) => s.count));

  const attentionItems = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const parseDate = (value) => {
      if (!value) return null;
      const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
      const date = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      date.setHours(0, 0, 0, 0);
      return date;
    };
    const events = [];
    for (const application of demoApplications || []) {
      const entries = [
        { field: 'deadline_at', type: 'Deadline', withinWeek: true },
        { field: 'oa_at', type: 'Online assessment', withinWeek: false },
        { field: 'interview_at', type: 'Interview', withinWeek: false },
      ];
      for (const entry of entries) {
        const date = parseDate(application[entry.field]);
        if (!date || date < now || (entry.withinWeek && date > nextWeek)) continue;
        events.push({
          id: `${application.id}-${entry.field}`,
          applicationId: application.id,
          company: application.company_name || 'Company',
          title: application.job_title || 'Open role',
          type: entry.type,
          date,
        });
      }
    }
    return events.sort((a, b) => a.date - b.date || a.title.localeCompare(b.title));
  }, [demoApplications]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <div className="h-7 w-7 rounded-full border-2 border-line border-t-line-strong animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Compact Header: greeting + primary CTA on one row, no subtitle */}
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-lg sm:text-3xl font-bold theme-text-primary leading-tight">
            Welcome back, {demoProfile.full_name?.split(' ')[0] || 'there'}
          </h1>
          {isDemoMode && <span className="badge-demo rounded-lg shrink-0 hidden sm:inline-flex">Demo</span>}
        </div>
        <Link to="/jobs" className="btn-primary rounded-lg shrink-0 px-3 sm:px-4 py-2 text-xs sm:text-sm whitespace-nowrap">
          Browse Jobs <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Slim bordered Needs attention row */}
      <section aria-labelledby="needs-attention-heading" className="rounded-lg border border-line theme-bg-surface">
        {userDataError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-sm theme-text-secondary">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
              <h2 id="needs-attention-heading" className="font-semibold theme-text-primary">Needs attention</h2>
              <span>{userDataError}</span>
            </div>
            <button type="button" onClick={() => refreshUserData()} className="text-sm font-medium theme-text-accent hover:underline shrink-0">
              Retry
            </button>
          </div>
        ) : attentionItems.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
              <h2 id="needs-attention-heading" className="font-semibold theme-text-primary">Needs attention</h2>
              <span className="theme-text-secondary">Nothing scheduled soon.</span>
            </div>
            <Link to="/saved" className="text-sm font-medium theme-text-accent hover:underline shrink-0">
              Add dates
            </Link>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-3">
              <h2 id="needs-attention-heading" className="text-sm font-semibold theme-text-primary">Needs attention</h2>
              <Link to="/saved" className="text-xs font-medium theme-text-accent hover:underline shrink-0">
                Add dates
              </Link>
            </div>
            <ul className="divide-y divide-line px-6">
              {attentionItems.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 text-sm">
                  <p className="min-w-0 truncate theme-text-primary font-medium">
                    {item.company} <span className="font-normal theme-text-secondary">· {item.title} · {item.type}</span>
                  </p>
                  <time dateTime={item.date.toISOString().slice(0, 10)} className="shrink-0 font-mono text-xs theme-text-secondary">
                    {item.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </time>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Single white stat strip split by thin dividers (~96px tall, clickable, no icons) */}
      <section aria-label="Placement stats" className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-lg border border-line theme-bg-surface">
        {[
          { label: 'Matched roles', value: matchCount, href: '/swipe' },
          { label: 'Applications', value: trackedApplicationCount, href: '/saved' },
          { label: 'Shortlisted', value: shortlisted, href: '/saved?status=shortlisted' },
          { label: 'Interviews', value: interviews, href: '/saved?status=interview' },
        ].map(({ label, value, href }, idx) => (
          <Link
            key={label}
            to={href}
            aria-label={`${label}: ${value}`}
            className={`flex min-h-[96px] flex-col justify-center gap-1 px-6 py-4 theme-hover transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${
              idx === 0 ? 'border-b border-r border-line lg:border-b-0' : ''
            } ${
              idx === 1 ? 'border-b border-line lg:border-b-0 lg:border-r' : ''
            } ${
              idx === 2 ? 'border-r border-line' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium theme-text-secondary">{label}</span>
              {isDemoMode && (
                <span className="font-mono text-[10px] uppercase tracking-wide theme-text-muted">Demo</span>
              )}
            </div>
            <p className="font-display text-2xl sm:text-3xl font-bold theme-text-primary leading-tight tabular-nums">
              {value}
            </p>
          </Link>
        ))}
      </section>

      {/* Real-Time Big Tech & Indian Engineering News */}
      <DashboardNewsPanel />

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Recent Applications */}
        <div className="lg:col-span-7 rounded-lg border border-line theme-bg-surface overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-line">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold theme-text-primary">Recent applications</h2>
              {isDemoMode && <span className="badge-demo rounded-lg">Demo</span>}
            </div>
            <Link to="/applications" className="text-xs font-medium theme-text-accent hover:underline shrink-0">
              View all →
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="p-8 text-center space-y-4">
              <p className="text-sm theme-text-secondary">You haven’t applied to any roles yet.</p>
              <Link to="/swipe" className="btn-secondary rounded-lg">Start discovering</Link>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {applications.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 px-6 py-4 theme-hover transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold theme-text-primary truncate">
                      {app.company_name || `Application #${app.id}`}
                    </p>
                    <p className="text-xs theme-text-secondary truncate mt-1">
                      {app.job_title || `Job ID: ${app.job_id}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    {app.match_score && (
                      <span className="hidden sm:inline font-mono text-xs theme-text-secondary">
                        {app.match_score}%
                      </span>
                    )}
                    <span
                      className={`rounded-lg border px-2 py-1 text-xs font-medium capitalize ${
                        STATUS_STYLES[app.status] || STATUS_STYLES.pending
                      }`}
                    >
                      {app.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Pipeline + Resume Readiness */}
        <div className="lg:col-span-5 space-y-8">
          <div className="rounded-lg border border-line theme-bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold theme-text-primary">Pipeline summary</h2>
              {isDemoMode && <span className="badge-demo rounded-lg">Demo</span>}
            </div>
            <div className="space-y-4">
              {stages.map((s) => (
                <div key={s.label} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="theme-text-secondary font-medium">{s.label}</span>
                    <span className="font-mono theme-text-primary font-medium">{s.count}</span>
                  </div>
                  <div className="h-2 w-full rounded-lg theme-bg-hover overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(s.count ? 10 : 0, (s.count / maxStage) * 100)}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className={`h-full rounded-lg ${s.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-line theme-bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold theme-text-primary">Resume score</h2>
                {isDemoMode && <span className="badge-demo rounded-lg">Demo</span>}
              </div>
              <span className="font-mono text-sm font-semibold theme-text-secondary">{atsScore}/100</span>
            </div>
            <div className="h-2 w-full rounded-lg theme-bg-hover overflow-hidden">
              <div className="h-full rounded-lg theme-bg-strong" style={{ width: `${atsScore}%` }} />
            </div>
            <p className="text-xs theme-text-secondary leading-relaxed">
              Your profile has <span className="font-medium theme-text-primary">{(demoProfile.technical_skills || []).length} skills</span> indexed. Keep adding keywords from target roles to boost match accuracy.
            </p>
            <Link to="/profile" className="btn-secondary w-full rounded-lg py-2 text-xs">
              Update profile &amp; resume
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
