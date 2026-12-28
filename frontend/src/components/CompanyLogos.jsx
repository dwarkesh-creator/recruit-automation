import { useMemo } from 'react';

// Clean, authentic monochrome wordmarks for major placement & engineering employers
const COMPANIES = [
  {
    name: 'Google',
    mark: (
      <svg className="h-[18px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.24 10.285V14.4h6.806c-.275 1.765-2.056 5.174-6.806 5.174-4.095 0-7.439-3.389-7.439-7.574s3.345-7.574 7.439-7.574c2.33 0 3.891.989 4.785 1.849l3.254-3.138C18.189 1.186 15.479 0 12.24 0c-6.635 0-12 5.365-12 12s5.365 12 12 12c6.926 0 11.52-4.869 11.52-11.726 0-.788-.085-1.39-.189-1.989H12.24z" />
      </svg>
    ),
  },
  {
    name: 'Microsoft',
    mark: (
      <svg className="h-[16px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M0 0h11.377v11.372H0zm12.623 0H24v11.372H12.623zM0 12.623h11.377V24H0zm12.623 0H24V24H12.623z" />
      </svg>
    ),
  },
  {
    name: 'Amazon',
    mark: (
      <svg className="h-[17px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.958 10.09c0 1.232.029 2.256-.591 3.351-.502.891-1.301 1.438-2.186 1.438-1.214 0-1.922-.924-1.922-2.292 0-2.692 2.415-3.182 4.7-3.182v.685zm3.186 7.705a.66.66 0 01-.753.074c-1.06-.881-1.249-1.289-1.832-2.129-1.75 1.787-2.99 2.323-5.257 2.323-2.683 0-4.773-1.656-4.773-4.97 0-2.592 1.406-4.353 3.404-5.217 1.732-.761 4.154-.897 6.005-1.106v-.413c0-.759.059-1.657-.387-2.313-.388-.588-1.132-.83-1.787-.83-1.215 0-2.297.624-2.561 1.915-.054.287-.264.568-.552.583l-3.095-.334c-.26-.058-.548-.268-.475-.664C5.764 1.385 8.513 0 11.495 0c1.495 0 3.448.399 4.626 1.531 1.495 1.396 1.353 3.258 1.353 5.286v4.787c0 1.439.597 2.069 1.158 2.847.197.277.241.61-.011.816-.625.524-1.737 1.496-2.35 2.04l-.127.488zM21.486 20.369C18.698 22.426 14.651 23.52 11.17 23.52c-4.883 0-9.277-1.805-12.599-4.805-.261-.236-.028-.559.286-.375 3.588 2.089 8.021 3.344 12.6 3.344 3.089 0 6.486-.64 9.609-1.964.471-.2.866.31.42.649z" />
      </svg>
    ),
  },
  {
    name: 'Flipkart',
    mark: (
      <svg className="h-[17px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M5.5 3h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm4.2 5.2-.7 3.2h2.1l-.3 1.4H8.7L7.5 18h2.2l1-4.5h2.2l.3-1.4h-2.2l.4-1.7h2.7l.4-1.8H9.7z" />
      </svg>
    ),
  },
  {
    name: 'Atlassian',
    mark: (
      <svg className="h-[17px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M7.12 11.084a.683.683 0 0 0-1.16.126L.075 22.974a.703.703 0 0 0 .63 1.018h8.19a.678.678 0 0 0 .63-.39c1.767-3.65.696-9.203-2.406-12.52zM11.434.386a15.515 15.515 0 0 0-.906 15.317l3.95 7.9a.703.703 0 0 0 .628.388h8.19a.703.703 0 0 0 .63-1.017L12.63.38a.664.664 0 0 0-1.196.006z" />
      </svg>
    ),
  },
  {
    name: 'Razorpay',
    mark: (
      <svg className="h-[17px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M14.5 2L8.2 15.6l3.3 2.1L19.8 2h-5.3zM7.1 17.5L4.2 22h11.3l1.6-3.5-10-1z" />
      </svg>
    ),
  },
  {
    name: 'Zomato',
    mark: (
      <svg className="h-[16px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 6h16v3.2L9.8 14.8H20V18H4v-3.2L14.2 9.2H4V6z" />
      </svg>
    ),
  },
  {
    name: 'Infosys',
    mark: (
      <svg className="h-[16px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.5 8 12 11.7 5.5 8 12 4.3zM5 9.8l6 3.4v6.5l-6-3.4V9.8zm8 9.9v-6.5l6-3.4v6.5l-6 3.4z" />
      </svg>
    ),
  },
  {
    name: 'TCS',
    mark: (
      <svg className="h-[16px] w-auto" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3 5h18v3H13.5v11h-3V8H3V5z" />
      </svg>
    ),
  },
];

export default function CompanyLogos() {
  const row = useMemo(() => [...COMPANIES, ...COMPANIES], []);

  return (
    <section
      aria-label="Hiring companies"
      className="relative border-b border-white/[0.08] bg-[#0B0D10] overflow-hidden"
    >
      {/* Subtle center emerald horizon hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(16, 185, 129, 0.35) 50%, transparent 100%)',
        }}
      />

      <div className="mx-auto max-w-6xl px-5 pt-7 pb-3 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
          Roles tracked from engineering teams like
        </p>
        <p className="text-[11px] font-mono text-[#52525B]">
          Sample &amp; live public listings
        </p>
      </div>

      {/* Smooth GPU-only marquee strip with faded edges */}
      <div
        className="relative pb-7 pt-3 marquee-track"
        style={{
          maskImage:
            'linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)',
        }}
      >
        <div className="flex w-max items-center gap-12 sm:gap-14 animate-marquee">
          {row.map((company, i) => (
            <div
              key={`${company.name}-${i}`}
              className="group flex shrink-0 items-center gap-2.5 text-[#52525B] hover:text-white transition-colors duration-300 cursor-default select-none"
            >
              <span className="transition-transform duration-300 group-hover:scale-105 group-hover:text-[#34D399]">
                {company.mark}
              </span>
              <span className="font-display text-[17px] font-semibold tracking-[-0.025em]">
                {company.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
