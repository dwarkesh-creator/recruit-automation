export default function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div className="rounded-[10px] border border-[#E3E7E5] bg-white px-6 py-12 text-center shadow-none">
      {Icon && (
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] text-[#5B6662]">
          <Icon className="size-5" />
        </div>
      )}
      <h3 className="text-[16px] font-semibold leading-[1.35] text-[#16201D]">{title}</h3>
      {description && (
        <p className="mx-auto mt-1.5 max-w-sm text-[14px] leading-[1.5] text-[#5B6662]">{description}</p>
      )}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}
