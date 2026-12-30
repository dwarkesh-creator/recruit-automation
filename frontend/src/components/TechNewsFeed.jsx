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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-line">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-base font-bold text-[#F8EFEA] flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-[#FB923C]" />
              Tech &amp; Placement Pulse
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                isLiveServer
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : 'bg-[#21120B] text-[#CBB6A9] border-line'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLiveServer ? 'bg-emerald-400 animate-pulse' : 'bg-[#FB923C]'
                }`}
              />
              {provider}
            </span>
          </div>
          <p className="text-xs text-[#CBB6A9]">
            Real-time layoffs, funding &amp; campus hiring updates across Big Tech and Indian engineering employers
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {fetchedAt && (
            <span className="text-[11px] font-mono text-[#9E877A]">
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
      <div className="px-6 py-3 bg-[#130905] border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#21120B] border border-line p-0.5 w-fit">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                category === tab.id
                  ? 'bg-[#F95B1C] text-white'
                  : 'text-[#CBB6A9] hover:text-[#F8EFEA]'
              }`}
            >
              {tab.label}
              <span className={`ml-1.5 font-mono text-[10px] ${category === tab.id ? 'text-white/80' : 'text-[#9E877A]'}`}>
                {counts[tab.id]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COMPANY_CHIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCompany(c)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                company === c
                  ? 'bg-[#F95B1C] text-white border-[#F95B1C]'
                  : 'bg-[#180D08] text-[#CBB6A9] border-line hover:border-line-strong hover:text-[#F8EFEA]'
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
              <div key={i} className="rounded-xl border border-line bg-[#130905] p-4 space-y-2.5 animate-pulse">
                <div className="flex gap-2">
                  <div className="h-4 w-16 rounded bg-[#2A170E]" />
                  <div className="h-4 w-20 rounded bg-[#2A170E]" />
                </div>
                <div className="h-4 w-full rounded bg-[#2A170E]" />
                <div className="h-4 w-3/4 rounded bg-[#2A170E]" />
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-[#CBB6A9]">
              No live headlines matched <span className="font-medium text-[#F8EFEA]">{company}</span> in{' '}
              <span className="font-medium text-[#F8EFEA]">{category}</span>.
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
                  className="group rounded-xl border border-line bg-[#130905] p-4 hover:border-[#F95B1C]/45 hover:bg-[#1E100A] transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            CATEGORY_BADGE_DARK[item.category] || CATEGORY_BADGE_DARK.hiring
                          }`}
                        >
                          {item.category}
                        </span>
                        <span className="rounded-md bg-[#21120B] border border-line px-2 py-0.5 text-[11px] font-medium text-[#E8D5C8]">
                          {item.company}
                        </span>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 text-[#9E877A] group-hover:text-[#FDBA74] shrink-0 transition-colors" />
                    </div>

                    <h3 className="text-sm font-semibold text-[#F8EFEA] group-hover:text-[#FDBA74] leading-snug line-clamp-2 transition-colors">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#9E877A] pt-2 border-t border-line">
                    <span className="truncate font-medium text-[#CBB6A9]">{item.source}</span>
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
                {isLiveServer ? 'Live Server' : provider}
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
