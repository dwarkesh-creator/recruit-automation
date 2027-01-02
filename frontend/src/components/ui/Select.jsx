import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

const Select = forwardRef(function Select({ className = '', wrapperClassName = '', children, ...props }, ref) {
  return (
    <div className={cn('relative inline-flex w-full items-center', wrapperClassName)}>
      <select
        ref={ref}
        className={cn(
          'h-10 w-full appearance-none rounded-[10px] border border-[#E3E7E5] bg-white pl-3 pr-9 text-[14px] font-medium leading-[1.4] text-[#16201D] shadow-none transition-colors duration-150 hover:border-[#C8D1CE] focus:border-[#0A6C55] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55]/20 disabled:cursor-not-allowed disabled:bg-[#F2F5F3] disabled:opacity-60',
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 size-4 shrink-0 text-[#5B6662]"
      />
    </div>
  );
});

export default Select;
export { Select };
