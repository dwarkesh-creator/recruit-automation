import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowRight, CalendarDays, ExternalLink, FileText, MapPin, Trash2 } from 'lucide-react';
import { APPLICATION_STATUSES, useApp } from '../context/AppContext';
import { isValidJobUrl } from '../services/freeApis';

const DATE_FIELDS = [
  { key: 'deadline_at', label: 'Deadline' },
  { key: 'oa_at', label: 'Online assessment' },
  { key: 'interview_at', label: 'Interview' },
];

function formatDate(value) {
  if (!value) return 'Not dated';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not dated' : date.toLocaleDateString();
}

export default function Applications() {
  const navigate = useNavigate();
  const {
    authReady,
    isDemoMode,
    demoApplications,
    updateDemoApplicationStatus,
    updateApplicationDates,
    removeSavedJob,
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedStatus = searchParams.get('status');
  const statusFilter = APPLICATION_STATUSES.some((status) => status.value === requestedStatus) ? requestedStatus : 'all';
  const [savingId, setSavingId] = useState(null);
  const [dateDrafts, setDateDrafts] = useState({});
  const [statusError, setStatusError] = useState('');
  const items = Array.isArray(demoApplications) ? demoApplications : [];

  const counts = useMemo(() => ({
    all: items.length,
    ...Object.fromEntries(APPLICATION_STATUSES.map(({ value }) => [value, items.filter((item) => item.status === value).length])),
  }), [items]);

  const visible = useMemo(() => {
    const filtered = statusFilter === 'all' ? items : items.filter((item) => item.status === statusFilter);
    return [...filtered].sort((a, b) => new Date(b.saved_at || 0).getTime() - new Date(a.saved_at || 0).getTime());
  }, [items, statusFilter]);

  const changeStatus = async (item, nextStatus) => {
    setSavingId(item.id);
    setStatusError('');
    try {
      await updateDemoApplicationStatus(item.id, nextStatus);
      const label = APPLICATION_STATUSES.find((status) => status.value === nextStatus)?.label || nextStatus;
      toast.success(`Status updated to ${label}`);
    } catch (error) {
      const message = error?.response?.data?.detail || error?.message || 'Could not update this application status.';
      setStatusError(message);
      toast.error(message);
    } finally {
      setSavingId(null);
    }
  };

  const handleRemove = (item) => {
    removeSavedJob(item.id);
    toast('Removed from tracker', { duration: 1400 });
  };

  const editDate = (item, field, value) => {
    setDateDrafts((previous) => ({
      ...previous,
      [item.id]: {
        deadline_at: previous[item.id]?.deadline_at ?? item.deadline_at ?? '',
        oa_at: previous[item.id]?.oa_at ?? item.oa_at ?? '',
        interview_at: previous[item.id]?.interview_at ?? item.interview_at ?? '',
        [field]: value,
      },
    }));
  };

  const saveDates = async (item) => {
    const dates = dateDrafts[item.id] || {
      deadline_at: item.deadline_at || '',
      oa_at: item.oa_at || '',
      interview_at: item.interview_at || '',
    };
    setSavingId(item.id);
    setStatusError('');
    try {
      await updateApplicationDates(item.id, dates);
      setDateDrafts((previous) => { const next = { ...previous }; delete next[item.id]; return next; });
      toast.success('Application dates saved');
    } catch (error) {
      const message = error?.response?.data?.detail || error?.message || 'Could not save application dates.';
      setStatusError(message);
      toast.error(message);
    } finally {
      setSavingId(null);
    }
  };

  if (!authReady) {
    return (
      <div role="status" className="flex min-h-64 items-center justify-center gap-3 text-sm theme-text-secondary">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-line-strong" />
        Loading application tracker...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold theme-text-primary sm:text-3xl">Application tracker</h1>
            {isDemoMode && <span className="badge-demo">Demo</span>}
          </div>
          <p className="mt-1 text-sm theme-text-secondary">Update each status yourself as your application progresses.</p>
        </div>
        <Link to="/swipe" className="btn-primary shrink-0">Discover roles <ArrowRight className="h-4 w-4" /></Link>
      </header>

      <div className="flex max-w-full gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Filter applications by status">
        {[{ value: 'all', label: 'All' }, ...APPLICATION_STATUSES].map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={statusFilter === value}
            onClick={() => setSearchParams(value === 'all' ? {} : { status: value })}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${statusFilter === value ? 'theme-active' : 'theme-text-secondary theme-hover theme-text-hover'}`}
          >
            {label}<span className="ml-1.5 font-mono text-[10px] opacity-75">{counts[value]}</span>
          </button>
        ))}
      </div>

      {statusError && <p role="alert" className="text-sm theme-text-secondary">{statusError}</p>}

      {visible.length === 0 ? (
        <div className="py-12 text-center">
          <h2 className="font-display text-lg font-semibold theme-text-primary">
            {items.length === 0 ? 'No applications tracked yet' : `No ${APPLICATION_STATUSES.find((status) => status.value === statusFilter)?.label.toLowerCase()} applications`}
          </h2>
          <p className="mt-2 text-sm theme-text-secondary">{items.length === 0 ? 'Save a role from Discover to start tracking it.' : 'Choose another status to view your applications.'}</p>
          {items.length === 0 && <Link to="/swipe" className="btn-primary mt-5 inline-flex">Go to Discover <ArrowRight className="h-4 w-4" /></Link>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-[11px] font-medium theme-text-secondary">
                <th scope="col" className="px-3 py-2">Company and role</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2">Dates</th>
                <th scope="col" className="px-3 py-2">Saved</th>
                <th scope="col" className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const hasUrl = isValidJobUrl(item.application_url);
                return (
                  <tr key={item.id || item.job_key} className="border-b border-line align-middle">
                    <td className="max-w-[360px] px-3 py-3">
                      <p className="truncate text-xs font-medium theme-text-secondary">{item.company_name || 'Company'}</p>
                      <p className="mt-1 text-sm font-semibold theme-text-primary">{item.job_title || 'Open role'}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] theme-text-secondary">
                        {item.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.location}</span>}
                        {item.package_text && <span>{item.package_text}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <label className="sr-only" htmlFor={`application-status-${item.id}`}>Status for {item.job_title}</label>
                      <select
                        id={`application-status-${item.id}`}
                        value={item.status}
                        disabled={savingId === item.id}
                        onChange={(event) => changeStatus(item, event.target.value)}
                        className="input-clean min-w-32 rounded-full border-line theme-bg-surface px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        {APPLICATION_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <details className="min-w-48">
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs theme-text-secondary theme-text-hover">
                          <CalendarDays className="h-3.5 w-3.5 theme-text-secondary" />
                          {DATE_FIELDS.filter(({ key }) => item[key]).length ? `${DATE_FIELDS.filter(({ key }) => item[key]).length} added` : 'Add dates'}
                        </summary>
                        <div className="mt-2 space-y-2">
                          {DATE_FIELDS.map(({ key, label }) => (
                            <label key={key} className="block text-[10px] theme-text-secondary">
                              {label}
                              <input
                                type="date"
                                aria-label={`${label} date for ${item.job_title}`}
                                value={dateDrafts[item.id]?.[key] ?? item[key] ?? ''}
                                onChange={(event) => editDate(item, key, event.target.value)}
                                className="input-clean mt-1 min-w-40 px-2 py-1 text-xs"
                              />
                            </label>
                          ))}
                          <button type="button" disabled={savingId === item.id} onClick={() => saveDates(item)} className="rounded-md theme-active px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
                            {savingId === item.id ? 'Saving…' : 'Save dates'}
                          </button>
                        </div>
                      </details>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs theme-text-secondary">{formatDate(item.saved_at)}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => navigate('/apply', {
                            state: {
                              job: {
                                id: item.job_id || item.id,
                                company_name: item.company_name,
                                title: item.job_title,
                                location: item.location,
                                required_skills: item.required_skills || [],
                                description: item.description_excerpt || '',
                                full_description: item.full_description || item.description_excerpt || '',
                                recruiter_contact: item.recruiter_contact || null,
                                application_url: item.application_url,
                              },
                              savedId: item.id,
                              from: '/saved',
                            },
                          })}
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs theme-text-primary theme-hover"
                        >
                          <FileText className="h-3.5 w-3.5 theme-text-secondary" /> Prepare
                        </button>
                        {hasUrl && <a href={item.application_url} target="_blank" rel="noopener noreferrer" aria-label={`Open official job post for ${item.job_title}`} className="rounded-md p-1.5 theme-text-secondary theme-hover theme-text-hover"><ExternalLink className="h-4 w-4" /></a>}
                        <button type="button" onClick={() => handleRemove(item)} aria-label={`Remove ${item.job_title} from tracker`} className="rounded-md p-1.5 theme-text-secondary theme-hover theme-text-hover"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
