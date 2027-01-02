import { forwardRef } from 'react';
import { cn } from '../../lib/utils';

export const Card = forwardRef(function Card({ className = '', ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn('rounded-[10px] border border-[#E3E7E5] bg-white text-[#16201D] shadow-none', className)}
      {...props}
    />
  );
});

export const CardHeader = forwardRef(function CardHeader({ className = '', ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn('flex flex-col gap-1.5 p-5', className)}
      {...props}
    />
  );
});

export const CardTitle = forwardRef(function CardTitle({ className = '', ...props }, ref) {
  return (
    <h3
      ref={ref}
      className={cn('text-[16px] font-semibold leading-[1.35] tracking-[-0.015em] text-[#16201D]', className)}
      {...props}
    />
  );
});

export const CardDescription = forwardRef(function CardDescription({ className = '', ...props }, ref) {
  return (
    <p
      ref={ref}
      className={cn('text-[14px] leading-[1.5] text-[#5B6662]', className)}
      {...props}
    />
  );
});

export const CardContent = forwardRef(function CardContent({ className = '', ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn('px-5 pb-5', className)}
      {...props}
    />
  );
});

export const CardFooter = forwardRef(function CardFooter({ className = '', ...props }, ref) {
  return (
    <div
      ref={ref}
      className={cn('flex items-center gap-2 px-5 pb-5', className)}
      {...props}
    />
  );
});

export default Card;
