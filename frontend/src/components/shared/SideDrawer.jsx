import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export default function SideDrawer({ open, onClose, title, headerExtra = null, footer = null, children, widthClass = 'max-w-xl' }) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title || 'Details drawer'}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#16201D]/35"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.2, ease: 'easeOut' }}
            className={`relative z-10 flex h-full w-full ${widthClass} flex-col border-l border-[#E3E7E5] bg-white text-[#16201D] shadow-none`}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E3E7E5] px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1">{headerExtra || <h2 className="text-[18px] font-semibold leading-[1.35] text-[#16201D] truncate">{title}</h2>}</div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-transparent text-[#5B6662] hover:bg-[#F2F5F3] hover:text-[#16201D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 text-[15px] leading-[1.55]">
              {children}
            </div>

            {footer && (
              <div className="shrink-0 border-t border-[#E3E7E5] bg-white px-5 py-3.5 sm:px-6">
                {footer}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
