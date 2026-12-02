import React, { useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Clock, Search, ShieldCheck } from 'lucide-react';
import { DataTablePagination } from '../components/DataTablePagination';
import { EmptyState } from '../components/EmptyState';
import { useAppData } from '../contexts/AppDataContext';
import {
  calculateParticipationRate,
  formatDateTimeId,
} from '../utils/formatters';

export const MonitoringPage: React.FC = () => {
  const {
    events,
    users,
    eventVoters,
    participations,
    sendNotification,
  } = useAppData();

  const [selectedEventId, setSelectedEventId] = useState(
    events.find((e) => e.status === 'sedang_berlangsung')?.event_id || events[0]?.event_id || ''
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'sudah' | 'belum'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const selectedEvent = events.find((e) => e.event_id === selectedEventId);

  const rows = useMemo(() => {
    const votersForEvent = eventVoters.filter((ev) => ev.event_id === selectedEventId);
    return votersForEvent
      .map((ev) => {
        const user = users.find((u) => u.uid === ev.voter_uid);
        const part = participations.find(
          (p) => p.event_id === selectedEventId && p.voter_uid === ev.voter_uid
        );
        return {
          ...ev,
          name: user?.name || ev.voter_uid,
          email: user?.email || '-',
          faculty: user?.faculty || '-',
          submitted_at: part?.submitted_at,
          receipt_id: part?.receipt_id,
        };
      })
      .filter((r) => {
        if (statusFilter !== 'all' && r.participation_status !== statusFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return r.name.toLowerCase().includes(q) || r.faculty.toLowerCase().includes(q);
      });
  }, [eventVoters, selectedEventId, users, participations, statusFilter, search]);

  const totalForEvent = eventVoters.filter((ev) => ev.event_id === selectedEventId).length;
  const participatedTotal = eventVoters.filter(
    (ev) => ev.event_id === selectedEventId && ev.participation_status === 'sudah'
  ).length;
  const rate = calculateParticipationRate(participatedTotal, totalForEvent);

  const paginated = rows.slice((page - 1) * pageSize, page * pageSize);

  const handleSendReminder = async (voterUid: string, voterName: string) => {
    if (!selectedEvent) return;
    await sendNotification({
      target_uid: voterUid,
      title: 'Pengingat Pemberian Rekomendasi',
      message: `Yth. ${voterName}, Anda belum memberikan rekomendasi pada kegiatan "${selectedEvent.event_name}".`,
      type: 'reminder',
      event_id: selectedEvent.event_id,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Monitoring Partisipasi Gelombang
          </h2>
          <p className="text-xs text-[#71817E]">
            Pantau keikutsertaan peserta secara real-time pada gelombang seleksi aktif dengan perlindungan privasi pilihan individual.
          </p>
        </div>

        <select
          value={selectedEventId}
          onChange={(e) => {
            setSelectedEventId(e.target.value);
            setPage(1);
          }}
          className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3.5 py-2 text-xs font-semibold text-[#243331]"
        >
          {events.map((ev) => (
            <option key={ev.event_id} value={ev.event_id}>
              {ev.event_name}
            </option>
          ))}
        </select>
      </div>

      {/* Privacy Notice */}
      <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/40 p-3.5 flex items-center gap-2.5 text-xs text-[#064A45]">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#075B55]" />
        <span>
          <strong>Prinsip Kerahasiaan:</strong> Administrator hanya dapat mengetahui siapa pemilih yang telah berpartisipasi, bukan calon penguji yang dipilih.
        </span>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Total Pemilih Terdaftar</p>
          <p className="text-2xl font-bold text-[#243331] tabular-nums mt-1">{totalForEvent}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Sudah Berpartisipasi</p>
          <p className="text-2xl font-bold text-[#087F75] tabular-nums mt-1">{participatedTotal}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Tingkat Partisipasi</p>
          <p className="text-2xl font-bold text-[#D6A928] tabular-nums mt-1">{rate}%</p>
        </div>
      </div>

      {/* Filter & Search */}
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
            placeholder="Cari nama pemilih atau fakultas..."
            className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-white border border-[#E3ECE9] rounded-xl">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'sudah', label: 'Sudah Memilih' },
              { id: 'belum', label: 'Belum Memilih' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                statusFilter === tab.id ? 'bg-[#087F75] text-white' : 'text-[#71817E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="Data partisipasi kosong"
          description="Belum ada pemilih terdaftar pada kegiatan ini atau sesuai filter."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-4 py-3">Nama Pemilih</th>
                  <th className="px-4 py-3">Fakultas / Unit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Waktu Partisipasi</th>
                  <th className="px-4 py-3 text-right">Pengingat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {paginated.map((r) => (
                  <tr key={`${r.event_id}_${r.voter_uid}`} className="hover:bg-[#F4F8F7]/50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#243331]">{r.name}</p>
                      <p className="text-xs text-[#71817E]">{r.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E]">{r.faculty}</td>
                    <td className="px-4 py-3">
                      {r.participation_status === 'sudah' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Sudah Memilih
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                          <Clock className="w-3.5 h-3.5" />
                          Belum Memilih
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E] tabular-nums">
                      {r.submitted_at ? formatDateTimeId(r.submitted_at) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.participation_status === 'belum' ? (
                        <button
                          type="button"
                          onClick={() => handleSendReminder(r.voter_uid, r.name)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#087F75]/30 px-2.5 py-1.5 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          Kirim Pengingat
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono text-[#71817E]">
                          {r.receipt_id || 'Terkunci'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DataTablePagination
            currentPage={page}
            totalItems={rows.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
