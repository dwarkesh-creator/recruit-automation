import { Check } from 'lucide-react';

export default function SkillChip({ label, matched = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[12px] font-medium leading-[1.35] shadow-none ${
        matched
          ? 'border-[#0A6C55]/25 bg-[#ECF6F2] text-[#0A6C55]'
          : 'border-[#E3E7E5] bg-[#F2F5F3] text-[#16201D]'
      }`}
    >
      {matched && <Check className="size-3 shrink-0" />}
      {label}
    </span>
  );
}
