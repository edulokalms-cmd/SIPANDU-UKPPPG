import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface DataTablePaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export const DataTablePagination: React.FC<DataTablePaginationProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#E3ECE9] bg-white px-4 py-3 text-xs text-[#71817E]">
      <p className="tabular-nums">
        Menampilkan <span className="font-semibold text-[#243331]">{start}</span>–
        <span className="font-semibold text-[#243331]">{end}</span> dari{' '}
        <span className="font-semibold text-[#243331]">{totalItems}</span> data
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E3ECE9] px-2.5 py-1.5 font-medium text-[#243331] hover:bg-[#F4F8F7] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Sebelumnya
        </button>
        <span className="px-2 tabular-nums font-medium text-[#243331]">
          Hal {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E3ECE9] px-2.5 py-1.5 font-medium text-[#243331] hover:bg-[#F4F8F7] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Berikutnya
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
