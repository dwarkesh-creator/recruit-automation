import { LIVE_TICKER_EVENTS } from '../data/demoData';
import { useApp } from '../context/AppContext';

export default function LiveTicker() {
  const { liveJobs } = useApp();

  const liveItems =
    liveJobs.length > 0
      ? liveJobs.slice(0, 8).map((m) => ({
          company: m.job.company_name,
          role: m.job.title,
          match: `${m.match_score}%`,
        }))
      : [];

  const items = [...LIVE_TICKER_EVENTS, ...liveItems];
  const doubled = [...items, ...items];

  return (
    <div className="relative w-full overflow-hidden border-y border-slate-200/80 bg-white py-3.5 marquee-track">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-white to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-white to-transparent" />

      <div className="flex w-max items-center gap-10 animate-marquee">
        {doubled.map((item, idx) => (
          <div key={`${item.company}-${idx}`} className="flex shrink-0 items-center gap-2.5 text-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span className="font-semibold text-slate-900 whitespace-nowrap">{item.company}</span>
            <span className="text-slate-500 whitespace-nowrap max-w-[200px] truncate">{item.role}</span>
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {item.match}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
