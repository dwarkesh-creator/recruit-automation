import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Layers, Briefcase, CheckCircle2, Calendar, Sparkles } from 'lucide-react';
import { applicationsAPI, matchingAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import { DashboardNewsPanel } from '../components/TechNewsFeed';

const STATUS_STYLES = {
  shortlisted: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  interview_scheduled: 'bg-[#F95B1C]/15 text-[#FDBA74] border-[#FB923C]/35',
  applied: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  pending: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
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
    { label: 'Pending', count: applications.filter((a) => a.status === 'pending').length, color: 'bg-amber-400' },
    { label: 'Applied', count: applications.filter((a) => a.status === 'applied').length, color: 'bg-sky-400' },
    { label: 'Shortlisted', count: shortlisted, color: 'bg-emerald-400' },
    { label: 'Interview', count: interviews, color: 'bg-[#F95B1C]' },
  ];
  const maxStage = Math.max(1, ...stages.map((s) => s.count));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <div className="h-7 w-7 rounded-full border-2 border-white/15 border-t-[#F95B1C] animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-3xl font-bold text-[#F8EFEA]">
              Welcome back, {demoProfile.full_name?.split(' ')[0] || 'there'}
            </h1>
            {isDemoMode && <span className="badge-demo">Demo</span>}
          </div>
          <p className="text-sm text-[#CBB6A9] mt-1">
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#CBB6A9]">{label}</span>
              <Icon className="h-4 w-4 text-[#FB923C] shrink-0" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-3xl font-bold text-[#F8EFEA]">{value}</p>
              {isDemoMode && (
                <span className="font-mono text-[10px] uppercase tracking-wide text-[#FDBA74]/80">
                  Demo
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Real-Time Big Tech & Indian Engineering News */}
      <DashboardNewsPanel />

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Applications */}
        <div className="lg:col-span-7 surface-card overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-line">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#F8EFEA]">Recent applications</h2>
              {isDemoMode && <span className="badge-demo">Demo</span>}
            </div>
            <Link to="/applications" className="text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] transition-colors">
              View all →
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-[#CBB6A9]">You haven’t applied to any roles yet.</p>
              <Link to="/swipe" className="btn-secondary">Start discovering</Link>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {applications.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-[#21120B]/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F8EFEA] truncate">
                      {app.company_name || `Application #${app.id}`}
                    </p>
                    <p className="text-xs text-[#CBB6A9] truncate mt-0.5">
                      {app.job_title || `Job ID: ${app.job_id}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {app.match_score && (
                      <span className="hidden sm:inline font-mono text-xs text-[#CBB6A9]">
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
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#F8EFEA]">Pipeline summary</h2>
              {isDemoMode && <span className="badge-demo">Demo</span>}
            </div>
            <div className="space-y-3.5">
              {stages.map((s) => (
                <div key={s.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#CBB6A9] font-medium">{s.label}</span>
                    <span className="font-mono text-[#F8EFEA] font-medium">{s.count}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#21120B] overflow-hidden">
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FB923C]" />
                <h2 className="font-display text-base font-bold text-[#F8EFEA]">Resume score</h2>
                {isDemoMode && <span className="badge-demo">Demo</span>}
              </div>
              <span className="font-mono text-sm font-semibold text-emerald-300">{atsScore}/100</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#21120B] overflow-hidden">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${atsScore}%` }} />
            </div>
            <p className="text-xs text-[#CBB6A9] leading-relaxed">
              Your profile has <span className="font-medium text-[#F8EFEA]">{(demoProfile.technical_skills || []).length} skills</span> indexed. Keep adding keywords from target roles to boost match accuracy.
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
