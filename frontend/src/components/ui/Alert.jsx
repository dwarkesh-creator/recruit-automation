import { cn } from '../../lib/utils';

const VARIANTS = {
  default: 'border-[#E3E7E5] bg-white text-[#16201D]',
  danger: 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
  warning: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
};

export default function Alert({ variant = 'default', className = '', role = 'status', children, ...props }) {
  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-[14px] leading-[1.45] shadow-none',
        VARIANTS[variant] || VARIANTS.default,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export { Alert };
