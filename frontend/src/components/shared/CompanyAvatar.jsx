import { useEffect, useState } from 'react';

function firstLetterOf(name = '') {
  const clean = String(name || '').trim();
  return clean ? clean[0].toUpperCase() : '?';
}

function isLocalLogoPath(src) {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  // Never hotlink external images — only serve local assets from /logos/
  return trimmed.startsWith('/logos/') && !trimmed.includes('..');
}

export default function CompanyAvatar({ name = 'Company', logo = null, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logo]);

  const validLocalLogo = isLocalLogoPath(logo) ? logo.trim() : null;

  return (
    <div
      className={`size-10 shrink-0 flex items-center justify-center overflow-hidden rounded-[10px] border border-[#E3E7E5] bg-white p-1.5 shadow-none ${className}`}
      style={{ backgroundColor: '#FFFFFF', borderColor: '#E3E7E5' }}
    >
      {validLocalLogo && !imgFailed ? (
        <img
          src={validLocalLogo}
          alt={`${name} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
          style={{ objectFit: 'contain' }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-[15px] font-semibold leading-none text-[#16201D] select-none"
        >
          {firstLetterOf(name)}
        </span>
      )}
    </div>
  );
}
