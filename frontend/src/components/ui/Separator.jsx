import { cn } from '../../lib/utils';

export default function Separator({ orientation = 'horizontal', className = '', ...props }) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        'shrink-0 bg-[#E3E7E5]',
        orientation === 'vertical' ? 'w-px self-stretch' : 'h-px w-full',
        className
      )}
      {...props}
    />
  );
}

export { Separator };
