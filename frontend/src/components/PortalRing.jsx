import { useId } from 'react';

const SLICE_ACCENTS = [
  '#60A5FA',
  '#EA580C',
  '#FED7AA',
  '#D8B4FE',
  '#6EE7B7',
  '#7DD3FC',
  '#F97316',
  '#FDA4AF',
];

const CX = 450;
const CY = 450;

function polar(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

// Exact annular wedge path (curved arc slice!) matching the reference aperture ring
function annularSlicePath(rInner, rOuter, startDeg, endDeg) {
  const p1 = polar(CX, CY, rOuter, startDeg);
  const p2 = polar(CX, CY, rOuter, endDeg);
  const p3 = polar(CX, CY, rInner, endDeg);
  const p4 = polar(CX, CY, rInner, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

// Arc text path so company + compact hiring/funding stat curves smoothly along the ring slice
function arcTextPath(r, startDeg, endDeg) {
  const mid = (startDeg + endDeg) / 2;
  // Flip text on the bottom half so labels remain naturally readable
  const norm = ((mid % 360) + 360) % 360;
  const isBottom = norm > 95 && norm < 265;
  if (isBottom) {
    const a = polar(CX, CY, r, endDeg);
    const b = polar(CX, CY, r, startDeg);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 0 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }
  const a = polar(CX, CY, r, startDeg);
  const b = polar(CX, CY, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

// Rich multi-stop SVG gradient definitions matching each slice's poster palette
const SLICE_GRADIENTS = [
  ['#1E3A8A', '#2563EB', '#09090B'],
  ['#F5F0E6', '#E5DEC9', '#CFC6B3'],
  ['#EA580C', '#9A3412', '#2B0D04'],
  ['#9333EA', '#581C87', '#12051F'],
  ['#10B981', '#065F46', '#041C16'],
  ['#0EA5E9', '#0369A1', '#0F172A'],
  ['#3F3F46', '#18181B', '#09090B'],
  ['#F43F5E', '#9F1239', '#24050E'],
];

function RingLayer({ cards, rInner, rOuter, gapDeg, prefix, onSelect, onHover }) {
  const count = cards.length;
  const step = 360 / count;
  const rMidTop = rInner + (rOuter - rInner) * 0.62;
  const rMidBot = rInner + (rOuter - rInner) * 0.34;

  return (
    <g>
      {cards.map((card, i) => {
        const start = i * step + gapDeg / 2;
        const end = (i + 1) * step - gapDeg / 2;
        const d = annularSlicePath(rInner, rOuter, start, end);
        const gradId = `${prefix}-grad-${i}`;
        const clipId = `${prefix}-clip-${i}`;
        const txtTopId = `${prefix}-tt-${i}`;
        const txtBotId = `${prefix}-tb-${i}`;

        const palette = SLICE_GRADIENTS[i % SLICE_GRADIENTS.length];
        const isCream = i % SLICE_GRADIENTS.length === 1;
        const textColor = isCream ? '#141414' : '#FFFFFF';
        const subColor = isCream ? '#9A3412' : card.category === 'funding' ? '#FDE68A' : '#A7F3D0';
        const accentColor = SLICE_ACCENTS[i % SLICE_ACCENTS.length];

        const midAngle = (start + end) / 2;
        const norm = ((midAngle % 360) + 360) % 360;
        const isBottom = norm > 95 && norm < 265;

        const topRadius = isBottom ? rMidBot : rMidTop;
        const botRadius = isBottom ? rMidTop : rMidBot;

        const pStart = polar(CX, CY, (rInner + rOuter) / 2, start);
        const pEnd = polar(CX, CY, (rInner + rOuter) / 2, end);

        // Decorative glowing dot/accent positioned inside each slice
        const dotPos = polar(CX, CY, rOuter - 16, end - 4.5);

        return (
          <g
            key={`${prefix}-${card.id}-${i}`}
            onClick={() => onSelect(card)}
            onMouseEnter={() => onHover?.(card)}
            onMouseLeave={() => onHover?.(null)}
            className="cursor-pointer group"
          >
            <defs>
              <linearGradient
                id={gradId}
                gradientUnits="userSpaceOnUse"
                x1={pStart.x}
                y1={pStart.y}
                x2={pEnd.x}
                y2={pEnd.y}
              >
                <stop offset="0%" stopColor={palette[0]} />
                <stop offset="52%" stopColor={palette[1]} />
                <stop offset="100%" stopColor={palette[2]} />
              </linearGradient>
              <clipPath id={clipId}>
                <path d={d} />
              </clipPath>
              <path id={txtTopId} d={arcTextPath(topRadius, start + 1.8, end - 1.8)} />
              <path id={txtBotId} d={arcTextPath(botRadius, start + 1.8, end - 1.8)} />
            </defs>

            {/* Curved slice background */}
            <path
              d={d}
              fill={`url(#${gradId})`}
              className="transition-opacity duration-200 group-hover:opacity-100 opacity-95"
            />

            {/* Subtle internal geometric graphic inside slice clip */}
            <g clipPath={`url(#${clipId})`} opacity="0.28">
              <circle
                cx={polar(CX, CY, rOuter + 10, midAngle + 4).x}
                cy={polar(CX, CY, rOuter + 10, midAngle + 4).y}
                r="52"
                fill={accentColor}
              />
              <circle
                cx={polar(CX, CY, rInner - 8, midAngle - 5).x}
                cy={polar(CX, CY, rInner - 8, midAngle - 5).y}
                r="38"
                fill="none"
                stroke={textColor}
                strokeWidth="1.2"
              />
            </g>

            {/* Status dot (emerald = Hiring, amber = Funding) */}
            <circle
              cx={dotPos.x}
              cy={dotPos.y}
              r={prefix.includes('outer') ? 4.2 : 3.4}
              fill={card.category === 'funding' ? '#FBBF24' : '#34D399'}
            />

            {/* Machined glass rim stroke */}
            <path
              d={d}
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.3"
              className="transition-colors duration-200 group-hover:stroke-[#FF8A4C] group-hover:stroke-[2.4]"
            />

            {/* Curved crisp Company name */}
            <text
              fill={textColor}
              fontSize={prefix.includes('outer') ? 16.5 : 13}
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, Inter, sans-serif"
              letterSpacing="-0.02em"
              style={{ pointerEvents: 'none' }}
            >
              <textPath href={`#${txtTopId}`} startOffset="50%" textAnchor="middle">
                {card.company.slice(0, 14)}
              </textPath>
            </text>

            {/* Curved compact Hiring/Funding stat */}
            <text
              fill={subColor}
              fontSize={prefix.includes('outer') ? 11.5 : 10}
              fontWeight="500"
              fontFamily="JetBrains Mono, monospace"
              style={{ pointerEvents: 'none' }}
            >
              <textPath href={`#${txtBotId}`} startOffset="50%" textAnchor="middle">
                {card.shortLabel.slice(0, 17)}
              </textPath>
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function PortalRing({ outerCards, innerCards, onSelect, onHover }) {
  const uid = useId().replace(/:/g, '');

  return (
    <div className="relative h-full w-full flex items-center justify-center ring-hover-pause">
      <svg
        viewBox="0 0 900 900"
        className="h-[min(86vh,92vw,840px)] w-[min(86vh,92vw,840px)] overflow-visible"
        role="img"
        aria-label="Interactive circular ring of live hiring and funding news"
      >
        <defs>
          {/* Warm glowing copper/amber perimeter aura behind the annular ring */}
          <radialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="52%" stopColor="rgba(217, 98, 38, 0)" />
            <stop offset="76%" stopColor="rgba(224, 90, 30, 0.55)" />
            <stop offset="88%" stopColor="rgba(168, 56, 16, 0.34)" />
            <stop offset="100%" stopColor="rgba(13, 6, 3, 0)" />
          </radialGradient>

          {/* Soft recessed inner lens glow */}
          <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(146, 62, 26, 0.42)" />
            <stop offset="68%" stopColor="rgba(42, 17, 8, 0.65)" />
            <stop offset="100%" stopColor="rgba(13, 6, 3, 0.9)" />
          </radialGradient>
        </defs>

        {/* Outer fiery copper glow ring */}
        <circle cx={CX} cy={CY} r="442" fill={`url(#${uid}-halo)`} />

        {/* Subtle dark aperture glass core */}
        <circle cx={CX} cy={CY} r="192" fill={`url(#${uid}-core)`} />

        {/* Fine precision concentric hairline rings */}
        <circle cx={CX} cy={CY} r="392" fill="none" stroke="rgba(255,214,186,0.14)" strokeWidth="1" />
        <circle cx={CX} cy={CY} r="271" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
        <circle cx={CX} cy={CY} r="184" fill="none" stroke="rgba(255,214,186,0.16)" strokeWidth="1" />

        {/* OUTER RING (12 wide curved arc slices rotating clockwise) */}
        <g
          className="animate-ring-cw"
          style={{ transformOrigin: `${CX}px ${CY}px` }}
        >
          <RingLayer
            cards={outerCards}
            rInner={278}
            rOuter={382}
            gapDeg={2.1}
            prefix={`${uid}-outer`}
            onSelect={onSelect}
            onHover={onHover}
          />
        </g>

        {/* INNER RING (10 sleek curved arc slices rotating counter-clockwise) */}
        <g
          className="animate-ring-ccw"
          style={{ transformOrigin: `${CX}px ${CY}px` }}
        >
          <RingLayer
            cards={innerCards}
            rInner={192}
            rOuter={265}
            gapDeg={2.5}
            prefix={`${uid}-inner`}
            onSelect={onSelect}
            onHover={onHover}
          />
        </g>
      </svg>
    </div>
  );
}
