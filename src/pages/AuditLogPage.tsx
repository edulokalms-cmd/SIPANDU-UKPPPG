import React, { useMemo, useState } from 'react';
import { Lock, ScrollText, Search } from 'lucide-react';
import { DataTablePagination } from '../components/DataTablePagination';
import { EmptyState } from '../components/EmptyState';
import { useAppData } from '../contexts/AppDataContext';
import { formatDateTimeId } from '../utils/formatters';

export const AuditLogPage: React.FC = () => {
  const { auditLogs } = useAppData();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const actions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))),
    [auditLogs]
  );

  const filtered = useMemo(() => {
    return auditLogs.filter((l) => {
      if (actionFilter !== 'all' && l.action !== actionFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        l.description.toLowerCase().includes(q) ||
        l.actor_name.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, actionFilter, search]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#243331]">Audit Log Keamanan Sistem</h2>
        <p className="text-xs text-[#71817E]">
          Catatan aktivitas administratif yang bersifat append-only (tidak dapat diubah atau dihapus) dan tidak pernah mencatat pilihan suara pemilih.
        </p>
      </div>

      <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/40 p-3.5 flex items-center gap-2.5 text-xs text-[#064A45]">
        <Lock className="w-4 h-4 shrink-0 text-[#075B55]" />
        <span>
          Log audit hanya mencatat peristiwa partisipasi tanpa isi suara (zero ballot content logging).
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#71817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari pelaku, jenis aksi, atau keterangan..."
            className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3.5 py-2 text-xs font-semibold"
        >
          <option value="all">Semua Aktivitas</option>
          {actions.map((act) => (
            <option key={act} value={act}>
              {act.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="Belum ada catatan audit"
          description="Aktivitas login, pengelolaan data, verifikasi, dan ekspor laporan akan tercatat otomatis di sini."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Pelaku</th>
                  <th className="px-4 py-3">Aksi</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {paginated.map((l) => (
                  <tr key={l.log_id} className="hover:bg-[#F4F8F7]/50">
                    <td className="px-4 py-3 text-xs tabular-nums text-[#71817E] whitespace-nowrap">
                      {formatDateTimeId(l.timestamp)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#243331]">
                      {l.actor_name || l.actor_uid}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-[#075B55]">
                      {l.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E]">
                      {l.target_type} ({l.target_id})
                    </td>
                    <td className="px-4 py-3 text-xs text-[#243331]">{l.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DataTablePagination
            currentPage={page}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
