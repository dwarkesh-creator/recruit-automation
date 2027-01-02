import { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchTechIndiaNews, formatRelativeTime } from '../services/freeApis';

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'hiring', label: 'Hiring' },
  { id: 'funding', label: 'Funding' },
  { id: 'layoffs', label: 'Layoffs' },
];

const CATEGORY_BADGE_DARK = {
  layoffs: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  funding: 'bg-[#F95B1C]/15 text-[#FDBA74] border-[#FB923C]/35',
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
  const [category, setCategory] = useState('hiring');
  const [company, setCompany] = useState('All');
  const [showAll, setShowAll] = useState(false);
  const companies = useMemo(() => [...new Set(items.map((item) => item.company).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [items]);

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

  const visibleItems = showAll ? filtered : filtered.slice(0, 6);

  return (
    <section aria-labelledby="placement-news-heading" className="rounded-lg border border-line theme-bg-surface">
      {/* Header row */}
      <div className="flex items-start sm:items-center justify-between gap-4 px-6 pt-6 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0">
          <h2 id="placement-news-heading" className="font-display text-base font-bold theme-text-primary">
            Tech &amp; Placement Pulse
          </h2>
          {fetchedAt && (
            <span className="text-xs theme-text-muted">
              <span className="hidden sm:inline">· </span>{isLiveServer ? 'Live' : provider} · Updated {formatRelativeTime(fetchedAt)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={refresh}
          aria-busy={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-line theme-bg-surface px-3 py-1.5 text-xs font-medium theme-text-primary hover:border-line-strong theme-hover transition-colors shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Underline tabs + Company select (no grey band, no nested box) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:border-b sm:border-line px-6">
        <div className="flex items-center gap-6 overflow-x-auto whitespace-nowrap border-b border-line sm:border-b-0 sm:-mb-px" role="tablist" aria-label="News categories">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategory(tab.id);
                  setShowAll(false);
                }}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-3 pt-1 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'theme-border-accent theme-text-primary font-semibold'
                    : 'border-transparent theme-text-secondary theme-text-hover'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-xs theme-text-muted">{counts[tab.id]}</span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 pb-4 sm:pb-2 text-xs theme-text-secondary shrink-0 border-b border-line sm:border-b-0">
          <span>Company</span>
          <select
            aria-label="Filter news by company"
            value={company}
            onChange={(event) => {
              setCompany(event.target.value);
              setShowAll(false);
            }}
            className="rounded-lg border border-line theme-bg-surface px-3 py-1.5 text-xs theme-text-primary focus:outline-none focus:border-accent"
          >
            <option value="All">All companies</option>
            {companies.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Single flat list separated by 1px dividers */}
      <div className="px-6">
        {loading ? (
          <ul className="divide-y divide-line">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="py-4 space-y-2 animate-pulse">
                <div className="h-4 w-3/4 rounded theme-bg-hover" />
                <div className="h-3 w-48 rounded theme-bg-hover" />
              </li>
            ))}
          </ul>
        ) : visibleItems.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm theme-text-secondary">
              No headlines matched <span className="font-medium theme-text-primary">{company}</span> in{' '}
              <span className="font-medium theme-text-primary">{category}</span>.
            </p>
            <button
              type="button"
              onClick={() => { setCategory('hiring'); setCompany('All'); }}
              className="text-xs font-semibold theme-text-accent hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {visibleItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-6 py-4 transition-colors"
                  >
                    <h3 className="min-w-0 flex-1 text-sm font-medium theme-text-primary group-hover:underline leading-snug">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-2 text-xs theme-text-muted shrink-0">
                      <span className="font-medium theme-text-secondary">{item.company}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px]">{item.source}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono whitespace-nowrap">{formatRelativeTime(item.published_at)}</span>
                    </div>
                  </a>
                </li>
              ))}
            </ul>

            {filtered.length > 6 && (
              <div className="border-t border-line py-4">
                <button
                  type="button"
                  onClick={() => setShowAll((s) => !s)}
                  className="text-sm font-medium theme-text-accent hover:underline"
                >
                  {showAll ? 'Show less' : `View all (${filtered.length})`}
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
        <div className="rounded-xl border border-line bg-[#180D08]/95 px-4 py-3 text-xs text-[#CBB6A9] flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#F95B1C] animate-pulse" />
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
      style={{ opacity: isLit ? 1 : 0.9 }}
    >
      <div className="rounded-xl border border-line bg-[#180D08]/95 backdrop-blur-md px-4 py-3 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#F95B1C]/15 border border-[#FB923C]/35 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#FDBA74] shrink-0">
              <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-[#F95B1C] animate-pulse' : 'bg-[#FB923C]'}`} />
              {isLiveServer ? 'Live' : 'Live Feed'}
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
              className="text-xs sm:text-[13px] text-[#E8D5C8] hover:text-[#FDBA74] truncate transition-colors inline-flex items-center gap-1.5 min-w-0"
            >
              <span className="font-semibold text-[#F8EFEA] shrink-0">{current.company}:</span>
              <span className="truncate">{current.title}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
            </a>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden lg:inline font-mono text-[10px] text-[#9E877A] mr-1.5">
              {current.source} · {formatRelativeTime(current.published_at)}
            </span>
            <button
              type="button"
              onClick={refresh}
              aria-label="Refresh news"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-line text-[#CBB6A9] hover:text-[#F8EFEA] hover:bg-[#2A170E] transition-colors"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
              aria-label="Previous headline"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-line text-[#CBB6A9] hover:text-[#F8EFEA] hover:bg-[#2A170E] transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % items.length)}
              aria-label="Next headline"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-line text-[#CBB6A9] hover:text-[#F8EFEA] hover:bg-[#2A170E] transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Warm-dark Tech & Placement News section aligned to unified design tokens
export function LandingNewsSection() {
  const { items, provider, isLiveServer, fetchedAt, loading, refreshing, refresh } = useTechNews();
  const [category, setCategory] = useState('hiring');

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
    <section id="news" className="border-b border-line bg-[#0D0502]">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#F8EFEA]">
                Tech &amp; placement news
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FB923C]/35 bg-[#F95B1C]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#FDBA74]">
                <span className={`h-1.5 w-1.5 rounded-full ${isLiveServer ? 'bg-[#F95B1C] animate-pulse' : 'bg-[#FB923C]'}`} />
                {isLiveServer ? 'Live' : provider}
              </span>
            </div>
            <p className="text-sm text-[#CBB6A9]">
              Real-time layoffs, funding rounds, and hiring updates from Google, Amazon, Microsoft, Nvidia, and Indian tech firms.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl border border-line bg-[#180D08] p-0.5">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    category === tab.id
                      ? 'bg-[#F95B1C] text-white'
                      : 'text-[#CBB6A9] hover:text-[#F8EFEA]'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1 font-mono text-[10px] ${category === tab.id ? 'text-white/80' : 'text-[#9E877A]'}`}>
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-[#180D08] text-[#CBB6A9] hover:text-[#F8EFEA] hover:border-line-strong transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-line bg-[#180D08] p-4 space-y-3 animate-pulse">
                <div className="h-4 w-28 rounded bg-[#2A170E]" />
                <div className="h-4 w-full rounded bg-[#2A170E]" />
                <div className="h-4 w-2/3 rounded bg-[#2A170E]" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-line bg-[#180D08] p-8 text-center text-sm text-[#CBB6A9]">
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
                className="group rounded-2xl border border-line bg-[#180D08] p-4 hover:border-[#F95B1C]/45 hover:bg-[#1E100A] transition-colors flex flex-col justify-between gap-4"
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
                      <span className="rounded bg-[#21120B] border border-line px-2 py-0.5 text-[11px] font-medium text-[#E8D5C8]">
                        {item.company}
                      </span>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-[#9E877A] group-hover:text-[#FDBA74] shrink-0 transition-colors" />
                  </div>
                  <h3 className="text-sm font-medium text-[#F8EFEA] group-hover:text-[#FDBA74] leading-snug line-clamp-3 transition-colors">
                    {item.title}
                  </h3>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#9E877A] pt-2 border-t border-line">
                  <span className="truncate text-[#CBB6A9]">{item.source}</span>
                  <span className="font-mono shrink-0">{formatRelativeTime(item.published_at)}</span>
                </div>
              </a>
            ))}
          </div>
        )}

        {fetchedAt && (
          <p className="mt-4 text-[11px] font-mono text-[#9E877A]">
            Synced {formatRelativeTime(fetchedAt)} from {provider}
          </p>
        )}
      </div>
    </section>
  );
}
