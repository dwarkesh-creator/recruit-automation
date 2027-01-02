import { forwardRef } from 'react';
import { cn } from '../../lib/utils';

const VARIANTS = {
  default: 'bg-[#0A6C55] text-white border border-[#0A6C55] hover:bg-[#085845] hover:border-[#085845]',
  outline: 'bg-white text-[#16201D] border border-[#E3E7E5] hover:bg-[#F2F5F3] hover:border-[#C8D1CE]',
  secondary: 'bg-[#ECF6F2] text-[#0A6C55] border border-[#0A6C55]/25 hover:bg-[#DFF0E9]',
  ghost: 'bg-transparent text-[#5B6662] border border-transparent hover:bg-[#F2F5F3] hover:text-[#16201D]',
  destructive: 'bg-[#B42318] text-white border border-[#B42318] hover:bg-[#912018] hover:border-[#912018]',
};

const SIZES = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  default: 'h-10 px-4 text-[14px] gap-2',
  icon: 'size-9 p-0',
};

const Button = forwardRef(function Button(
  { variant = 'default', size = 'default', className = '', type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[10px] font-medium whitespace-nowrap transition-colors duration-150 select-none shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55] focus-visible:ring-offset-1 focus-visible:ring-offset-white disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant] || VARIANTS.default,
        SIZES[size] || SIZES.default,
        className
      )}
      {...props}
    />
  );
});

export default Button;
export { Button };
