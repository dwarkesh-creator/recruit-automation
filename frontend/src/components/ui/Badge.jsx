import { cn } from '../../lib/utils';

const VARIANTS = {
  neutral: 'bg-[#F2F5F3] text-[#16201D] border-[#E3E7E5]',
  selected: 'bg-[#ECF6F2] text-[#0A6C55] border-[#0A6C55]/25',
  outline: 'bg-white text-[#5B6662] border-[#E3E7E5]',
  danger: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  warning: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
};

export default function Badge({ variant = 'neutral', className = '', children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[12px] font-medium leading-[1.35] whitespace-nowrap shadow-none',
        VARIANTS[variant] || VARIANTS.neutral,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export { Badge };
