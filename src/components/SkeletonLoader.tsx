import React from 'react';

export const SkeletonLoader: React.FC<{ rows?: number }> = ({ rows = 4 }) => {
  return (
    <div className="space-y-3 animate-pulse" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 rounded-xl bg-white border border-[#E3ECE9] px-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 flex-1">
            <div className="w-9 h-9 rounded-lg bg-[#E3ECE9]" />
            <div className="space-y-1.5 flex-1 max-w-xs">
              <div className="h-3.5 rounded bg-[#E3ECE9] w-2/3" />
              <div className="h-2.5 rounded bg-[#F4F8F7] w-1/2" />
            </div>
          </div>
          <div className="h-6 w-24 rounded-lg bg-[#E3ECE9]" />
        </div>
      ))}
    </div>
  );
};
