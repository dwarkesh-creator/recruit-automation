export default function AmbientBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#FAFAFB]">
      <div
        className="absolute inset-x-0 -top-40 h-[520px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 0%, rgba(99, 102, 241, 0.11), rgba(255, 255, 255, 0) 75%)',
        }}
      />
      <div className="absolute inset-0 subtle-dot-grid opacity-55" />
    </div>
  );
}
