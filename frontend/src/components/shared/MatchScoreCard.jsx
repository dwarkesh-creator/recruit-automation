import { Link } from 'react-router-dom';
import { Lock, ArrowRight } from 'lucide-react';

export default function MatchScoreCard({
  score = null,
  partial = false,
  partialReason = '',
  locked = false,
  setupPath = '/profile',
  setupLabel = 'Finish setup',
  compact = false,
}) {
  if (locked || typeof score !== 'number' || Number.isNaN(score)) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] text-center shadow-none ${
          compact ? 'px-3 py-2.5' : 'px-4 py-4 min-w-[164px]'
        }`}
      >
        <div className="mb-1.5 flex size-7 items-center justify-center rounded-[10px] border border-[#E3E7E5] bg-white text-[#5B6662]">
          <Lock className="size-3.5" />
        </div>
        <p className="text-[13px] font-medium text-[#16201D]">
          {locked ? 'Match score locked' : 'Not enough info'}
        </p>
        {locked && (
          <Link
            to={setupPath}
            onClick={(e) => e.stopPropagation()}
            className="mt-2 inline-flex items-center gap-1 rounded-[10px] border border-[#E3E7E5] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0A6C55] hover:border-[#C8D1CE] hover:bg-[#ECF6F2] transition-colors"
          >
            {setupLabel}
            <ArrowRight className="size-3" />
          </Link>
        )}
      </div>
    );
  }

  const rounded = Math.round(score);
  const label = partial
    ? 'Partial match'
    : rounded >= 75
    ? 'Strong match'
    : rounded >= 50
    ? 'Good match'
    : 'Low match';

  return (
    <div
      className={`flex flex-col justify-center rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] shadow-none ${
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5 min-w-[164px]'
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[22px] font-semibold leading-none tabular-nums text-[#16201D]">
          {rounded}%
        </span>
        <span className="text-[12px] font-medium text-[#5B6662] whitespace-nowrap">{label}</span>
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E3E7E5]">
        <div
          className="h-full rounded-full bg-[#0A6C55] transition-all duration-150"
          style={{ width: `${Math.max(4, Math.min(100, rounded))}%` }}
        />
      </div>
      {partial && (
        <p className="mt-1.5 text-[12px] leading-snug text-[#5B6662]">
          {partialReason || 'Partial signals available'}
        </p>
      )}
    </div>
  );
}
