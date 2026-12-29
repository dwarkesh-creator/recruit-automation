import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { LayoutGrid, List, Search, Plus, MapPin, Mail, ExternalLink } from 'lucide-react';
import { applicationsAPI } from '../services/api';
import { useApp } from '../context/AppContext';

const STAGES = [
  { key: 'pending', label: 'Pending', dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { key: 'applied', label: 'Applied', dot: 'bg-sky-500', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  { key: 'shortlisted', label: 'Shortlisted', dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { key: 'interview_scheduled', label: 'Interview', dot: 'bg-indigo-600', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { key: 'rejected', label: 'Rejected', dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
];

export default function Applications() {
  const { isDemoMode, demoApplications, updateDemoApplicationStatus } = useApp();
  const [applications, setApplications] = useState(demoApplications);
  const [loading, setLoading] = useState(!isDemoMode);
  const [viewMode, setViewMode] = useState('kanban');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isDemoMode) {
      setApplications(demoApplications);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await applicationsAPI.getMyApplications();
        if (!cancelled) setApplications(res.data || []);
      } catch {
        if (!cancelled) setApplications(demoApplications);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, demoApplications]);

  const handleStatusChange = async (app, newStatus) => {
    try {
      if (!isDemoMode && typeof app.id === 'number' && app.id < 1000000) {
        await applicationsAPI.updateStatus(app.id, newStatus);
      }
      updateDemoApplicationStatus(app.id, newStatus);
      setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: newStatus } : a)));
      toast.success(`Updated to ${newStatus.replace(/_/g, ' ')}`);
    } catch {
      toast.error('Could not update status');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      const okTab = filter === 'all' || a.status === filter;
      const okQ =
        !q ||
        (a.company_name || '').toLowerCase().includes(q) ||
        (a.job_title || '').toLowerCase().includes(q) ||
        (a.location || '').toLowerCase().includes(q);
      return okTab && okQ;
    });
  }, [applications, filter, search]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-80">
        <div className="h-7 w-7 rounded-full border-2 border-slate-200 border-t-slate-900 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">Applications</h1>
          <p className="text-sm text-slate-500 mt-1">
            {applications.length} active application{applications.length === 1 ? '' : 's'} tracked
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-subtle' : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-subtle' : 'text-slate-600'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          <Link to="/swipe" className="btn-primary py-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add
          </Link>
        </div>
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, role, or city..."
            className="input-clean pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', ...STAGES.map((s) => s.key)].map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`rounded-xl px-3 py-2 text-xs font-medium capitalize transition-colors border ${
                filter === tab
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Board View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {STAGES.map((stage) => {
            const col = filtered.filter((a) => a.status === stage.key);
            return (
              <div key={stage.key} className="rounded-2xl bg-slate-100/70 border border-slate-200/70 p-3 flex flex-col min-h-[260px]">
                <div className="flex items-center justify-between px-1 mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${stage.dot}`} />
                    <span className="text-xs font-semibold text-slate-800">{stage.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{col.length}</span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {col.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 py-8">No items</p>
                  ) : (
                    col.map((app) => (
                      <motion.div
                        layout
                        key={app.id}
                        className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-subtle space-y-2.5"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {app.company_name || `Job #${app.job_id}`}
                          </p>
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                            {app.job_title || 'Software Role'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                          {app.location && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-2.5 w-2.5" /> {app.location}
                            </span>
                          )}
                          {app.email_sent && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600">
                              <Mail className="h-2.5 w-2.5" /> Sent
                            </span>
                          )}
                        </div>

                        <select
                          value={app.status}
                          onChange={(e) => handleStatusChange(app, e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:border-indigo-500 focus:outline-none"
                        >
                          {STAGES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </motion.div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="surface-card overflow-hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">No applications match your filter.</div>
          ) : (
            filtered.map((app) => {
              const meta = STAGES.find((s) => s.key === app.status) || STAGES[0];
              return (
                <div
                  key={app.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {app.company_name || `Application #${app.id}`}
                      </h3>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">{app.job_title || `Job ID: ${app.job_id}`}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      {app.location && <span>{app.location}</span>}
                      {app.package_text && <span className="font-mono text-slate-700">{app.package_text}</span>}
                      <span>Applied {new Date(app.applied_at).toLocaleDateString()}</span>
                      {app.application_url && (
                        <a href={app.application_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                          Portal <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <select
                    value={app.status}
                    onChange={(e) => handleStatusChange(app, e.target.value)}
                    className="input-clean sm:w-40 text-xs"
                  >
                    {STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// Add search functionality\n// TODO: Search by company or position
