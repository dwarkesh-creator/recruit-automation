import { forwardRef } from 'react';
import { cn } from '../../lib/utils';

export const Input = forwardRef(function Input({ className = '', type = 'text', ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'h-10 w-full rounded-[10px] border border-[#E3E7E5] bg-white px-3 text-[15px] leading-[1.4] text-[#16201D] placeholder:text-[#5B6662] shadow-none transition-colors duration-150 hover:border-[#C8D1CE] focus:border-[#0A6C55] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55]/20 disabled:cursor-not-allowed disabled:bg-[#F2F5F3] disabled:opacity-60',
        className
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-[10px] border border-[#E3E7E5] bg-white px-3 py-2.5 text-[15px] leading-[1.55] text-[#16201D] placeholder:text-[#5B6662] shadow-none transition-colors duration-150 hover:border-[#C8D1CE] focus:border-[#0A6C55] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55]/20 disabled:cursor-not-allowed disabled:bg-[#F2F5F3] disabled:opacity-60',
        className
      )}
      {...props}
    />
  );
});

export default Input;
