// High-contrast editorial poster themes matching the vivid graphic diversity
// visible across the reference reel's ring slices and 3D amphitheater wall.
export const POSTER_THEMES = [
  {
    id: 'obsidian-blue',
    bg: 'radial-gradient(circle at 80% 35%, #2563EB 0%, #1E1B4B 52%, #09090B 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(255,255,255,0.68)',
    accent: '#60A5FA',
    ringColor: '#3B82F6',
    style: 'orb',
  },
  {
    id: 'cream-editorial',
    bg: 'linear-gradient(135deg, #F5F2EC 0%, #E7E2D9 100%)',
    ink: '#141414',
    muted: '#57534E',
    accent: '#EA580C',
    ringColor: '#141414',
    style: 'minimal',
  },
  {
    id: 'ember-orange',
    bg: 'radial-gradient(circle at 22% 28%, #FB923C 0%, #C2410C 48%, #2A0D05 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(255,237,213,0.78)',
    accent: '#FED7AA',
    ringColor: '#FDBA74',
    style: 'grid',
  },
  {
    id: 'violet-glow',
    bg: 'radial-gradient(circle at 75% 70%, #9333EA 0%, #3B0764 55%, #0B0613 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(233,213,255,0.75)',
    accent: '#D8B4FE',
    ringColor: '#C084FC',
    style: 'arc',
  },
  {
    id: 'emerald-wave',
    bg: 'radial-gradient(circle at 30% 80%, #10B981 0%, #064E3B 54%, #031511 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(209,250,229,0.75)',
    accent: '#6EE7B7',
    ringColor: '#34D399',
    style: 'bars',
  },
  {
    id: 'sky-horizon',
    bg: 'linear-gradient(155deg, #0EA5E9 0%, #0369A1 46%, #0F172A 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(224,242,254,0.78)',
    accent: '#7DD3FC',
    ringColor: '#BAE6FD',
    style: 'ring',
  },
  {
    id: 'charcoal-mono',
    bg: 'linear-gradient(135deg, #1E1E22 0%, #0E0E10 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(212,212,216,0.68)',
    accent: '#F97316',
    ringColor: '#F97316',
    style: 'lines',
  },
  {
    id: 'rose-velvet',
    bg: 'radial-gradient(circle at 20% 25%, #F43F5E 0%, #881337 54%, #1A050C 100%)',
    ink: '#FFFFFF',
    muted: 'rgba(255,228,230,0.78)',
    accent: '#FDA4AF',
    ringColor: '#FB7185',
    style: 'orb',
  },
];

// Subtle vector graphic motifs so each wall card looks like an authored editorial poster
function PosterArt({ theme }) {
  if (theme.style === 'orb') {
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute -right-8 -bottom-10 h-44 w-44 opacity-45" viewBox="0 0 180 180">
        <defs>
          <radialGradient id={`g-${theme.id}`} cx="40%" cy="40%" r="60%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.95" />
            <stop offset="70%" stopColor={theme.ringColor} stopOpacity="0.25" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="90" cy="90" r="82" fill={`url(#g-${theme.id})`} />
        <circle cx="90" cy="90" r="56" fill="none" stroke={theme.accent} strokeOpacity="0.4" strokeWidth="1" />
        <circle cx="90" cy="90" r="32" fill="none" stroke={theme.ink} strokeOpacity="0.22" strokeWidth="1" />
      </svg>
    );
  }
  if (theme.style === 'grid') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(circle at 80% 30%, black 10%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(circle at 80% 30%, black 10%, transparent 78%)',
        }}
      />
    );
  }
  if (theme.style === 'bars') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute right-5 bottom-4 flex items-end gap-1.5 opacity-35">
        {[26, 48, 36, 70, 56, 88].map((h, i) => (
          <div
            key={i}
            className="w-2.5 rounded-t-sm"
            style={{ height: h, background: theme.accent }}
          />
        ))}
      </div>
    );
  }
  if (theme.style === 'arc') {
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute right-0 top-0 h-full w-3/4 opacity-40" viewBox="0 0 220 200">
        <path d="M220 0 A180 180 0 0 0 40 200" fill="none" stroke={theme.accent} strokeWidth="26" strokeOpacity="0.22" />
        <path d="M220 35 A145 145 0 0 0 75 200" fill="none" stroke={theme.accent} strokeWidth="2" strokeOpacity="0.65" />
      </svg>
    );
  }
  if (theme.style === 'ring') {
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute -right-12 top-1/2 -translate-y-1/2 h-48 w-48 opacity-35" viewBox="0 0 180 180">
        <circle cx="90" cy="90" r="68" fill="none" stroke={theme.ringColor} strokeWidth="14" strokeOpacity="0.35" />
        <circle cx="90" cy="90" r="44" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.55" />
      </svg>
    );
  }
  if (theme.style === 'minimal') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute right-5 bottom-5 h-16 w-16 rounded-full border border-black/15 flex items-center justify-center">
        <div className="h-7 w-7 rounded-full bg-[#EA580C]/85" />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute right-5 top-5 flex flex-col gap-1.5 opacity-40">
      <div className="h-1 w-16 rounded-full bg-white/40" />
      <div className="h-1 w-10 rounded-full bg-[#F97316]" />
      <div className="h-1 w-14 rounded-full bg-white/25" />
    </div>
  );
}

// Vivid editorial poster card inside the 3D Curved Amphitheater Wall
export default function PosterCard({ card, index, isHovered, onHover, onLeave, onSelect }) {
  const theme = POSTER_THEMES[index % POSTER_THEMES.length];
  const isFunding = card.category === 'funding';
  const isLight = theme.id === 'cream-editorial';

  return (
    <button
      type="button"
      onMouseEnter={() => onHover?.(card)}
      onMouseLeave={() => onLeave?.()}
      onClick={() => onSelect(card)}
      className="group relative h-full w-full overflow-hidden rounded-[14px] text-left transition-all duration-300 focus:outline-none"
      style={{
        background: theme.bg,
        border: isHovered
          ? '1.5px solid #FF7A3D'
          : isLight
          ? '1px solid rgba(20,20,20,0.14)'
          : '1px solid rgba(255,255,255,0.2)',
        boxShadow: isHovered
          ? '0 26px 60px -14px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,122,61,0.45)'
          : '0 18px 44px -18px rgba(0,0,0,0.82)',
      }}
    >
      <PosterArt theme={theme} />

      {/* Top specular highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16"
        style={{
          background: isLight
            ? 'linear-gradient(180deg, rgba(255,255,255,0.5) 0%, transparent 100%)'
            : 'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, transparent 100%)',
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex h-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
            style={{
              background: isLight
                ? isFunding ? 'rgba(234,88,12,0.12)' : 'rgba(5,150,105,0.12)'
                : 'rgba(0,0,0,0.34)',
              color: isLight
                ? isFunding ? '#C2410C' : '#047857'
                : isFunding ? '#FCD34D' : '#6EE7B7',
              border: isLight
                ? '1px solid rgba(0,0,0,0.08)'
                : '1px solid rgba(255,255,255,0.16)',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background: isFunding
                  ? isLight ? '#EA580C' : '#FCD34D'
                  : isLight ? '#059669' : '#34D399',
              }}
            />
            {isFunding ? 'Funding' : 'Hiring'}
          </span>

          <span
            className="font-mono text-[10px] truncate max-w-[110px]"
            style={{ color: theme.muted }}
          >
            {card.source}
          </span>
        </div>

        <div className="space-y-1.5">
          <p
            className="font-display text-[26px] sm:text-[30px] font-bold leading-[1.0] tracking-[-0.03em] truncate"
            style={{ color: theme.ink }}
          >
            {card.company}
          </p>
          <p
            className="font-serif italic text-[20px] sm:text-[22px] leading-tight truncate"
            style={{ color: isLight ? '#3F3A34' : theme.accent }}
          >
            {card.shortLabel}
          </p>
        </div>

        <div
          className="flex items-center justify-between pt-2 border-t text-[10.5px]"
          style={{
            borderColor: isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.14)',
            color: theme.muted,
          }}
        >
          <span className="truncate pr-2">{card.title}</span>
          <span
            className="shrink-0 font-mono font-medium transition-transform duration-200 group-hover:translate-x-0.5"
            style={{ color: theme.ink }}
          >
            Read →
          </span>
        </div>
      </div>
    </button>
  );
}
