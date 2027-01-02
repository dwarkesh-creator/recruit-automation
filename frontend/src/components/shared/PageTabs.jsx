export default function PageTabs({ tabs = [], activeId, onChange, ariaLabel = 'Tabs', className = '' }) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-5 sm:gap-6 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-[#E3E7E5] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-[14px] leading-[1.4] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55] focus-visible:ring-offset-1 ${
              active
                ? 'border-[#0A6C55] font-semibold text-[#16201D]'
                : 'border-transparent font-medium text-[#5B6662] hover:text-[#16201D]'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[13px] tabular-nums ${
                  active ? 'font-semibold text-[#0A6C55]' : 'font-normal text-[#5B6662]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
