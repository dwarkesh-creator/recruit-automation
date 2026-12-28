import { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, ExternalLink, ChevronLeft, ChevronRight, Newspaper } from 'lucide-react';
import { fetchTechIndiaNews, formatRelativeTime } from '../services/freeApis';

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'hiring', label: 'Hiring' },
  { id: 'funding', label: 'Funding' },
  { id: 'layoffs', label: 'Layoffs' },
];

const COMPANY_CHIPS = [
  'All',
  'Google',
  'Amazon',
  'Microsoft',
  'Nvidia',
  'Flipkart',
  'Swiggy',
  'Zomato',
  'TCS',
  'Infosys',
];

const CATEGORY_BADGE_LIGHT = {
  layoffs: 'bg-rose-50 text-rose-700 border-rose-200',
  funding: 'bg-amber-50 text-amber-700 border-amber-200',
  hiring: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const CATEGORY_BADGE_DARK = {
  layoffs: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  funding: 'bg-amber-400/15 text-amber-300 border-amber-300/30',
  hiring: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
};

// Module cache so transitioning from Login -> Dashboard renders immediately
let _cachedNewsPayload = null;
let _cachedAt = 0;

export function useTechNews({ category = 'all', limit = 32 } = {}) {
  const cacheKey = `${category}:${limit}`;
  const [items, setItems] = useState(() => _cachedNewsPayload?.key === cacheKey ? _cachedNewsPayload.items : _cachedNewsPayload?.items || []);
  const [provider, setProvider] = useState(() => _cachedNewsPayload?.provider || 'Connecting...');
  const [isLiveServer, setIsLiveServer] = useState(() => _cachedNewsPayload?.isLiveServer ?? false);
  const [fetchedAt, setFetchedAt] = useState(() => _cachedNewsPayload?.fetchedAt || null);
  const [loading, setLoading] = useState(() => !_cachedNewsPayload);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (force = false) => {
    const freshEnough =
      !force &&
      _cachedNewsPayload &&
      _cachedNewsPayload.key === cacheKey &&
      Date.now() - _cachedAt < 90_000;
    if (freshEnough) {
      setItems(_cachedNewsPayload.items);
      setProvider(_cachedNewsPayload.provider);
      setIsLiveServer(_cachedNewsPayload.isLiveServer);
      setFetchedAt(_cachedNewsPayload.fetchedAt);
      setLoading(false);
      return;
    }

    if (force) setRefreshing(true);
    else if (!_cachedNewsPayload) setLoading(true);

    const res = await fetchTechIndiaNews({ category, company: 'all', limit, refresh: force });
    if (res.items.length > 0) {
      _cachedNewsPayload = { ...res, key: cacheKey };
      _cachedAt = Date.now();
    }
    setItems(res.items);
    setProvider(res.provider);
    setIsLiveServer(res.isLiveServer);
    setFetchedAt(res.fetchedAt);
    setLoading(false);
    setRefreshing(false);
  }, [category, limit, cacheKey]);

  useEffect(() => {
    load(false);
    const id = setInterval(() => load(true), 180_000);
    return () => clearInterval(id);
  }, [load]);

  return { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh: () => load(true) };
}

export function DashboardNewsPanel() {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } = useTechNews();
  const [category, setCategory] = useState('all');
  const [company, setCompany] = useState('All');
  const [showAll, setShowAll] = useState(false);

  const counts = useMemo(
    () => ({
      all: items.length,
      hiring: items.filter((i) => i.category === 'hiring').length,
      funding: items.filter((i) => i.category === 'funding').length,
      layoffs: items.filter((i) => i.category === 'layoffs').length,
    }),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const catOk = category === 'all' || item.category === category;
      const compOk =
        company === 'All' ||
        item.company.toLowerCase() === company.toLowerCase() ||
        item.title.toLowerCase().includes(company.toLowerCase());
      return catOk && compOk;
    });
  }, [items, category, company]);

  const visibleItems = showAll ? filtered.slice(0, 14) : filtered.slice(0, 6);

  return (
    <section className="surface-card overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-slate-600" />
              Tech &amp; Placement Pulse
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                isLiveServer
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLiveServer ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {provider}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Real-time layoffs, funding &amp; campus hiring updates across Big Tech and Indian engineering employers
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {fetchedAt && (
            <span className="text-[11px] font-mono text-slate-400">
              Updated {formatRelativeTime(fetchedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing || loading}
            className="btn-secondary py-1.5 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Category Tabs + Company Filter Bar */}
      <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 w-fit">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                category === tab.id
                  ? 'bg-white text-slate-900 shadow-subtle'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
              <span className="ml-1.5 font-mono text-[10px] text-slate-400">{counts[tab.id]}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COMPANY_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCompany(c)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                company === c
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* News Items Grid */}
      <div className="p-6">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2.5 animate-pulse">
                <div className="flex gap-2">
                  <div className="h-4 w-16 rounded bg-slate-200" />
                  <div className="h-4 w-20 rounded bg-slate-200" />
                </div>
                <div className="h-4 w-full rounded bg-slate-200" />
                <div className="h-4 w-3/4 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-500">
              No live headlines matched <span className="font-medium text-slate-800">{company}</span> in{' '}
              <span className="font-medium text-slate-800">{category}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setCompany('All');
              }}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {visibleItems.map((item) => (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group rounded-xl border border-slate-200/80 bg-white p-4 hover:border-slate-300 hover:shadow-card transition-all flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            CATEGORY_BADGE_LIGHT[item.category] || CATEGORY_BADGE_LIGHT.hiring
                          }`}
                        >
                          {item.category}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {item.company}
                        </span>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700 shrink-0 transition-colors" />
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700 leading-snug line-clamp-2 transition-colors">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span className="truncate font-medium text-slate-600">{item.source}</span>
                    <span className="font-mono shrink-0">{formatRelativeTime(item.published_at)}</span>
                  </div>
                </a>
              ))}
            </div>

            {filtered.length > 6 && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAll((s) => !s)}
                  className="btn-secondary py-1.5 px-4 text-xs"
                >
                  {showAll ? 'Show fewer' : `Show ${Math.min(14, filtered.length) - 6} more headlines`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

// Sleek compact real-time news briefing strip for the Pull-Cord Lamp Login Stage
export function LoginNewsTicker({ isLit = true }) {
  const { items, isLiveServer, loading, refresh, refreshing } = useTechNews();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || items.length <= 1) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, 5000);
    return () => clearInterval(id);
  }, [paused, items.length]);

  if (loading && items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-4xl px-5 pb-3">
        <div className="rounded-xl border border-white/15 bg-zinc-900/80 px-4 py-3 text-xs text-zinc-300 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse" />
          Loading live Big Tech &amp; placement news...
        </div>
      </div>
    );
  }

  if (items.length === 0) return null;

  const current = items[index % items.length];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="mx-auto w-full max-w-4xl px-5 pb-3 transition-opacity duration-500"
      style={{ opacity: isLit ? 1 : 0.85 }}
    >
      <div className="rounded-xl border border-white/15 bg-[#121216]/90 backdrop-blur-md px-4 py-3 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300 shrink-0">
              <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
              {isLiveServer ? 'Live News' : 'Live Feed'}
            </span>

            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase shrink-0 ${
                CATEGORY_BADGE_DARK[current.category] || CATEGORY_BADGE_DARK.hiring
              }`}
            >
              {current.category}
            </span>

            <a
              href={current.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs sm:text-[13px] text-zinc-100 hover:text-amber-200 truncate transition-colors inline-flex items-center gap-1.5 min-w-0"
            >
              <span className="font-semibold text-white shrink-0">{current.company}:</span>
              <span className="truncate">{current.title}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
            </a>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden lg:inline font-mono text-[10px] text-zinc-400 mr-1.5">
              {current.source} · {formatRelativeTime(current.published_at)}
            </span>
            <button
              type="button"
              onClick={refresh}
              aria-label="Refresh news"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-white/15 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
              aria-label="Previous headline"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-white/15 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % items.length)}
              aria-label="Next headline"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-white/15 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Dark-mode Tech & Placement News section matching the Linear/Vercel Landing page aesthetic
export function LandingNewsSection() {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } = useTechNews();
  const [category, setCategory] = useState('all');

  const counts = useMemo(
    () => ({
      all: items.length,
      hiring: items.filter((i) => i.category === 'hiring').length,
      funding: items.filter((i) => i.category === 'funding').length,
      layoffs: items.filter((i) => i.category === 'layoffs').length,
    }),
    [items]
  );

  const filtered = useMemo(() => {
    const list = category === 'all' ? items : items.filter((i) => i.category === category);
    return list.slice(0, 6);
  }, [items, category]);

  return (
    <section id="news" className="border-b border-white/[0.08] bg-[#09090B]">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-white">
                Tech &amp; placement news
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#34D399]">
                <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-[#10B981] animate-pulse' : 'bg-amber-300'}`} />
                {isLiveServer ? 'Live Server' : provider}
              </span>
            </div>
            <p className="text-sm text-[#A1A1AA]">
              Real-time layoffs, funding rounds, and hiring updates from Google, Amazon, Microsoft, Nvidia, and Indian tech firms.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#121418] p-0.5">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    category === tab.id
                      ? 'bg-[#10B981] text-[#09090B]'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1 font-mono text-[10px] ${category === tab.id ? 'text-[#052E16]' : 'text-[#71717A]'}`}>
                    {counts[tab.id]}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={refresh}
              disabled={refreshing || loading}
              aria-label="Refresh news"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.1] bg-[#121418] text-[#A1A1AA] hover:text-white hover:border-white/[0.2] transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-lg border border-white/[0.08] bg-[#121418] p-4 space-y-3 animate-pulse">
                <div className="h-4 w-28 rounded bg-white/10" />
                <div className="h-4 w-full rounded bg-white/10" />
                <div className="h-4 w-2/3 rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-white/[0.08] bg-[#121418] p-8 text-center text-sm text-[#A1A1AA]">
            Unable to load live headlines right now. Click Refresh to try again.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="group rounded-lg border border-white/[0.08] bg-[#121418] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-white/[0.18] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          CATEGORY_BADGE_DARK[item.category] || CATEGORY_BADGE_DARK.hiring
                        }`}
                      >
                        {item.category}
                      </span>
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#E4E4E7]">
                        {item.company}
                      </span>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#34D399] shrink-0 transition-colors" />
                  </div>
                  <h3 className="text-sm font-medium text-white group-hover:text-[#6EE7B7] leading-snug line-clamp-3 transition-colors">
                    {item.title}
                  </h3>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#71717A] pt-2 border-t border-white/[0.06]">
                  <span className="truncate">{item.source}</span>
                  <span className="font-mono shrink-0">{formatRelativeTime(item.published_at)}</span>
                </div>
              </a>
            ))}
          </div>
        )}

        {fetchedAt && (
          <p className="mt-4 text-[11px] font-mono text-[#71717A]">
            Synced {formatRelativeTime(fetchedAt)} from {provider}
          </p>
        )}
      </div>
    </section>
  );
}
