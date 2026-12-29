import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Layers, Briefcase, CheckCircle2, Calendar, Sparkles } from 'lucide-react';
import { applicationsAPI, matchingAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import { DashboardNewsPanel } from '../components/TechNewsFeed';

const STATUS_STYLES = {
  shortlisted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  interview_scheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  applied: 'bg-sky-50 text-sky-700 border-sky-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Dashboard() {
  const { isDemoMode, demoProfile, demoMatches, demoApplications, demoResumes, liveJobs } = useApp();
  const [applications, setApplications] = useState(demoApplications);
  const [matchCount, setMatchCount] = useState(demoMatches.length + liveJobs.length);
  const [loading, setLoading] = useState(!isDemoMode);

  useEffect(() => {
    if (isDemoMode) {
      setApplications(demoApplications);
      setMatchCount(demoMatches.length + liveJobs.length);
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
          setMatchCount(matchesRes.data.length + liveJobs.length);
        }
      } catch {
        if (!cancelled) {
          setApplications(demoApplications);
          setMatchCount(demoMatches.length + liveJobs.length);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, demoApplications, demoMatches.length, liveJobs.length]);

  const shortlisted = applications.filter((a) => a.status === 'shortlisted').length;
  const interviews = applications.filter((a) => a.status === 'interview_scheduled').length;
  const atsScore = demoResumes[0]?.ats_score ?? 86;

  const stages = [
    { label: 'Pending', count: applications.filter((a) => a.status === 'pending').length, color: 'bg-amber-500' },
    { label: 'Applied', count: applications.filter((a) => a.status === 'applied').length, color: 'bg-sky-500' },
    { label: 'Shortlisted', count: shortlisted, color: 'bg-emerald-500' },
    { label: 'Interview', count: interviews, color: 'bg-indigo-600' },
  ];
  const maxStage = Math.max(1, ...stages.map((s) => s.count));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <div className="h-7 w-7 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">
            Welcome back, {demoProfile.full_name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Here’s a quick overview of your placement progress today.
          </p>
        </div>
        <Link to="/swipe" className="btn-primary shrink-0">
          Discover Roles <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Matched roles', value: matchCount, icon: Layers },
          { label: 'Applications', value: applications.length, icon: Briefcase },
          { label: 'Shortlisted', value: shortlisted, icon: CheckCircle2 },
          { label: 'Interviews', value: interviews, icon: Calendar },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{label}</span>
              <Icon className="h-4 w-4 text-slate-400" />
            </div>
            <p className="font-display text-3xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      {/* Real-Time Big Tech & Indian Engineering News */}
      <DashboardNewsPanel />

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Applications */}
        <div className="lg:col-span-7 surface-card overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <h2 className="font-display text-base font-bold text-slate-900">Recent applications</h2>
            <Link to="/applications" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              View all →
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">You haven’t applied to any roles yet.</p>
              <Link to="/swipe" className="btn-secondary">Start discovering</Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {applications.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {app.company_name || `Application #${app.id}`}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {app.job_title || `Job ID: ${app.job_id}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {app.match_score && (
                      <span className="hidden sm:inline font-mono text-xs text-slate-500">
                        {app.match_score}%
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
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
        <div className="lg:col-span-5 space-y-6">
          <div className="surface-card p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">Pipeline summary</h2>
            <div className="space-y-3.5">
              {stages.map((s) => (
                <div key={s.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">{s.label}</span>
                    <span className="font-mono text-slate-900 font-medium">{s.count}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(s.count ? 10 : 0, (s.count / maxStage) * 100)}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className={`h-full rounded-full ${s.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h2 className="font-display text-base font-bold text-slate-900">Resume score</h2>
              </div>
              <span className="font-mono text-sm font-semibold text-emerald-600">{atsScore}/100</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${atsScore}%` }} />
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your profile has <span className="font-medium text-slate-700">{(demoProfile.technical_skills || []).length} skills</span> indexed. Keep adding keywords from target roles to boost match accuracy.
            </p>
            <Link to="/profile" className="btn-secondary w-full py-2 text-xs">
              Update profile &amp; resume
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

// Add job filters sidebar\n// TODO: Filter by location, salary, company
