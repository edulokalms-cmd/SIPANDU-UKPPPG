import React, { useEffect, useState } from 'react';

interface CandidateAvatarProps {
  name: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(name: string): string {
  const clean = name
    .replace(/^(Dr\.|Prof\.|H\.|Hj\.|Ir\.|Dra\.|Drs\.)\s*/gi, '')
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const CandidateAvatar: React.FC<CandidateAvatarProps> = ({
  name,
  photoUrl,
  size = 'md',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const sizeMap = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-16 h-16 text-base',
    xl: 'w-24 h-24 text-xl',
  };

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={`Foto profil ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeMap[size]} rounded-xl object-cover border border-[#E3ECE9] bg-[#F4F8F7] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Inisial ${name}`}
      className={`${sizeMap[size]} rounded-xl bg-gradient-to-br from-[#087F75] to-[#064A45] text-white font-semibold flex items-center justify-center border border-[#D6A928]/40 shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
