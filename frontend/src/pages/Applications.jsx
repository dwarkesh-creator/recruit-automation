import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, Check, Trash2, MapPin, Bookmark, ArrowRight, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isValidJobUrl } from '../services/freeApis';
import PrepareDrawer from '../components/PrepareDrawer';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
];

export default function Applications() {
  const {
    isDemoMode,
    demoApplications,
    updateDemoApplicationStatus,
    removeSavedJob,
  } = useApp();

  const [tab, setTab] = useState('all');
  const [prepareItem, setPrepareItem] = useState(null);

  const items = demoApplications;

  const counts = useMemo(
    () => ({
      all: items.length,
      saved: items.filter((i) => i.status !== 'applied').length,
      applied: items.filter((i) => i.status === 'applied').length,
    }),
    [items]
  );

  const visible = useMemo(() => {
    if (tab === 'saved') return items.filter((i) => i.status !== 'applied');
    if (tab === 'applied') return items.filter((i) => i.status === 'applied');
    return items;
  }, [items, tab]);

  const toggleApplied = (item) => {
    const nextStatus = item.status === 'applied' ? 'saved' : 'applied';
    updateDemoApplicationStatus(item.id, nextStatus);
    toast.success(nextStatus === 'applied' ? 'Marked as Applied' : 'Moved back to Saved');
  };

  const handleRemove = (item) => {
    removeSavedJob(item.id);
    toast('Removed from Saved', { duration: 1400 });
  };

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8EFEA]">Saved</h1>
            {isDemoMode && <span className="badge-demo">Demo</span>}
          </div>
          <p className="text-xs sm:text-sm text-[#CBB6A9] mt-1">
            Open the official post to apply, grab your drafts, then mark it Applied.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#180D08] border border-line p-1 w-fit shrink-0">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#F95B1C] text-white'
                  : 'text-[#CBB6A9] hover:text-[#F8EFEA]'
              }`}
            >
              {t.label}
              <span className={`ml-1.5 font-mono text-[10px] ${tab === t.id ? 'text-white/80' : 'text-[#9E877A]'}`}>
                {counts[t.id]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Saved List */}
      {visible.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#21120B] border border-line text-[#FB923C]">
            <Bookmark className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#F8EFEA]">
              {tab === 'applied' ? 'No applied jobs yet' : 'No saved jobs yet'}
            </h2>
            <p className="text-xs sm:text-sm text-[#CBB6A9]">
              {tab === 'applied'
                ? 'Open a saved job, apply on the company site, and tap Mark Applied.'
                : 'Tap Interested on roles in Discover to save them here.'}
            </p>
          </div>
          <Link to="/swipe" className="btn-primary inline-flex">
            Go to Discover <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3 min-w-0">
          {visible.map((item) => {
            const isApplied = item.status === 'applied';
            const hasUrl = isValidJobUrl(item.application_url);
            const hasScore = typeof item.match_score === 'number' && !Number.isNaN(item.match_score);

            return (
              <article
                key={item.id}
                className="surface-card p-4 sm:p-5 space-y-4 min-w-0"
              >
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#E8D5C8]">
                        {item.company_name || 'Company'}
                      </span>
                      {item.is_demo && <span className="badge-demo">Demo</span>}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          isApplied
                            ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-[#FB923C]/35 bg-[#F95B1C]/15 text-[#FDBA74]'
                        }`}
                      >
                        {isApplied ? 'Applied' : 'Saved'}
                      </span>
                    </div>

                    <h2 className="font-display text-base sm:text-lg font-bold text-[#F8EFEA] leading-snug break-words">
                      {item.job_title || 'Software Role'}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CBB6A9]">
                      {item.location && (
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <MapPin className="h-3 w-3 text-[#9E877A] shrink-0" />
                          <span className="truncate">{item.location}</span>
                        </span>
                      )}
                      {item.package_text && (
                        <span className="font-mono text-emerald-300">{item.package_text}</span>
                      )}
                      {hasScore && (
                        <span className="font-mono text-[#FDBA74]">
                          {Math.round(item.match_score)}% match
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemove(item)}
                    aria-label={`Remove ${item.job_title}`}
                    className="rounded-lg p-1.5 text-[#9E877A] hover:bg-[#2A170E] hover:text-rose-300 transition-colors shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Actions: Prepare Drafts + Official Post + Mark Applied */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPrepareItem({
                        id: item.id,
                        company_name: item.company_name,
                        title: item.job_title,
                        location: item.location,
                        required_skills: item.required_skills || [],
                        description: item.description_excerpt || '',
                        full_description: item.full_description || item.description_excerpt || '',
                        recruiter_contact: item.recruiter_contact || null,
                        application_url: item.application_url,
                      })
                    }
                    className="btn-secondary flex-1 min-w-[110px] py-2.5 text-xs"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#FB923C] shrink-0" />
                    Prepare
                  </button>

                  {hasUrl && (
                    <a
                      href={item.application_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary flex-1 min-w-[130px] py-2.5 text-xs"
                    >
                      Official post <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleApplied(item)}
                    className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                      isApplied
                        ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-[#F95B1C] text-white hover:bg-[#FF7138]'
                    }`}
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    {isApplied ? 'Applied' : 'Mark Applied'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PrepareDrawer
        open={Boolean(prepareItem)}
        onClose={() => setPrepareItem(null)}
        jobData={prepareItem}
        isApplied={Boolean(
          prepareItem && items.find((i) => String(i.id) === String(prepareItem.id))?.status === 'applied'
        )}
        onMarkApplied={() => {
          const found = items.find((i) => String(i.id) === String(prepareItem?.id));
          if (found) toggleApplied(found);
        }}
      />
    </div>
  );
}
