import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import { APP_LOGO_IMAGE } from '../data/demoData';
import {
  exportReportToCSV,
  exportReportToExcel,
  exportReportToPDF,
  type ReportPayload,
  type ReportType,
} from '../services/reportExportService';
import {
  calculateParticipationRate,
  computeCandidateRankings,
  formatCandidateFullName,
  formatDateId,
  formatDateTimeId,
} from '../utils/formatters';

const REPORT_OPTIONS: { id: ReportType; title: string; desc: string }[] = [
  { id: 'calon_penguji', title: 'Data Calon Penguji', desc: 'Daftar pendaftar calon penguji jalur Mandiri, Undangan & Admin.' },
  { id: 'hasil_verifikasi', title: 'Laporan Hasil Verifikasi', desc: 'Status kelayakan administrasi dan catatan verifikator.' },
  { id: 'undangan_calon', title: 'Daftar Undangan Calon', desc: 'Daftar undangan calon penguji dan status pemenuhan berkas.' },
  { id: 'data_pemilih', title: 'Data Pendaftar & Akun', desc: 'Daftar akun dosen, guru pamong, dan tenaga akademik terdaftar.' },
  { id: 'hasil_rekomendasi', title: 'Rekapitulasi Seleksi', desc: 'Rekapitulasi hasil seleksi dan dukungan rekomendasi calon.' },
  { id: 'peringkat_calon', title: 'Peringkat Kualifikasi', desc: 'Daftar peringkat calon penguji berdasarkan hasil rekapitulasi.' },
  { id: 'rekap_partisipasi', title: 'Rekapitulasi Partisipasi', desc: 'Tingkat keikutsertaan peserta pada gelombang seleksi.' },
  { id: 'laporan_kegiatan', title: 'Laporan Gelombang', desc: 'Ringkasan jadwal, ketentuan, dan pelaksanaan gelombang.' },
];

export const ReportsPage: React.FC = () => {
  const {
    currentUser,
    settings,
    events,
    candidates,
    invitations,
    users,
    eventCandidates,
    eventVoters,
    ballots,
    tallies,
    recordExportAudit,
  } = useAppData();
  const { showToast } = useToast();

  const [reportType, setReportType] = useState<ReportType>('calon_penguji');
  const [selectedEventId, setSelectedEventId] = useState(
    events.find((e) => e.status === 'sedang_berlangsung')?.event_id || events[0]?.event_id || ''
  );

  const selectedEvent = events.find((e) => e.event_id === selectedEventId);
  const selectedMeta = REPORT_OPTIONS.find((r) => r.id === reportType)!;

  const canSeeRawBallots =
    currentUser?.role === 'super_admin' || currentUser?.role === 'pimpinan';

  const rankings = useMemo(() => {
    const linked = eventCandidates
      .filter((ec) => ec.event_id === selectedEventId)
      .map((ec) => ec.candidate_id);
    const evBallots = ballots.filter((b) => b.event_id === selectedEventId);

    if (canSeeRawBallots && evBallots.length > 0) {
      return computeCandidateRankings(candidates, evBallots, linked).rows;
    }

    const tally = tallies.find((t) => t.event_id === selectedEventId);
    const counts = tally?.candidate_counts || {};
    const totalSel = tally?.total_selections || 0;
    const pool = candidates.filter((c) =>
      linked.length > 0 ? linked.includes(c.candidate_id) : c.eligibility_status === 'memenuhi_syarat'
    );
    return pool
      .map((candidate) => {
        const votes = counts[candidate.candidate_id] || 0;
        return {
          candidate,
          votes,
          percentage: totalSel > 0 ? Number(((votes / totalSel) * 100).toFixed(1)) : 0,
          rank: 1,
        };
      })
      .sort((a, b) => b.votes - a.votes)
      .map((r, idx) => ({ ...r, rank: idx + 1 }));
  }, [canSeeRawBallots, ballots, eventCandidates, selectedEventId, candidates, tallies]);

  const evVoters = eventVoters.filter((v) => v.event_id === selectedEventId);
  const participated = evVoters.filter((v) => v.participation_status === 'sudah').length;
  const participationRate = calculateParticipationRate(participated, evVoters.length);

  const buildPayload = (): ReportPayload => ({
    reportType,
    title: selectedMeta.title,
    settings,
    event: selectedEvent,
    candidates,
    invitations,
    users,
    rankings,
    totalRegisteredVoters: evVoters.length,
    totalParticipatedVoters: participated,
    participationRate,
    events,
  });

  const handleExport = async (format: 'pdf' | 'excel' | 'csv') => {
    const payload = buildPayload();
    if (format === 'pdf') exportReportToPDF(payload);
    if (format === 'excel') exportReportToExcel(payload);
    if (format === 'csv') exportReportToCSV(payload);
    await recordExportAudit(selectedMeta.title, format);
    showToast(`Laporan ${format.toUpperCase()} diunduh`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">Laporan Resmi &amp; Ekspor Data</h2>
          <p className="text-xs text-[#71817E]">
            Unduh laporan resmi dalam format PDF, Excel (.xlsx), atau CSV dengan format institusi {settings.institution_name}.
          </p>
        </div>
        <select
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-3.5 py-2 text-xs font-semibold text-[#243331]"
        >
          {events.map((ev) => (
            <option key={ev.event_id} value={ev.event_id}>
              {ev.event_name}
            </option>
          ))}
        </select>
      </div>

      {/* Report Type Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        {REPORT_OPTIONS.map((opt) => {
          const active = opt.id === reportType;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReportType(opt.id)}
              className={`text-left rounded-2xl border p-4 transition-all ${
                active
                  ? 'bg-[#087F75] text-white border-[#087F75] shadow-sm'
                  : 'bg-white text-[#243331] border-[#E3ECE9] hover:border-[#087F75]/40'
              }`}
            >
              <p className="text-xs font-bold">{opt.title}</p>
              <p className={`mt-1 text-[11px] leading-relaxed ${active ? 'text-white/85' : 'text-[#71817E]'}`}>
                {opt.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Export Action Bar */}
      <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <p className="text-sm font-bold text-[#243331]">{selectedMeta.title}</p>
          <p className="text-xs text-[#71817E]">{selectedMeta.desc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
          >
            <FileText className="w-4 h-4" />
            Unduh PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-4 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Unduh Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECE9] bg-white px-4 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
          >
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECE9] bg-white px-3.5 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
          >
            <Printer className="w-4 h-4" />
            Cetak
          </button>
        </div>
      </div>

      {/* Official Print Preview */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
        <div className="bg-[#075B55] text-white px-6 py-5 border-b-4 border-[#D6A928] flex items-center gap-4">
          <img
            src={APP_LOGO_IMAGE}
            alt="Logo Universitas Hamzanwadi"
            className="w-12 h-12 rounded-xl bg-white object-contain p-0.5 shrink-0"
          />
          <div>
            <p className="text-xs font-semibold text-[#F4E7B5] uppercase tracking-wider">
              {settings.institution_name}
            </p>
            <h3 className="text-base font-bold">{settings.app_name}</h3>
            <p className="text-xs text-white/80">{settings.full_name}</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E3ECE9] pb-4">
            <div>
              <h4 className="text-base font-bold text-[#243331]">{selectedMeta.title}</h4>
              {selectedEvent && (
                <p className="text-xs text-[#71817E] mt-1">
                  Kegiatan: <strong>{selectedEvent.event_name}</strong> · Periode:{' '}
                  {formatDateId(selectedEvent.start_date)} s.d. {formatDateId(selectedEvent.end_date)}
                </p>
              )}
            </div>
            <p className="text-xs text-[#71817E] tabular-nums">
              Tanggal Laporan: {formatDateTimeId(new Date())}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F8F7] text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-3 py-2.5">No</th>
                  <th className="px-3 py-2.5">Nama / Item</th>
                  <th className="px-3 py-2.5">Kategori / Keterangan</th>
                  <th className="px-3 py-2.5 text-right">Nilai / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {reportType === 'hasil_rekomendasi' || reportType === 'peringkat_calon'
                  ? rankings.map((r, i) => (
                      <tr key={r.candidate.candidate_id}>
                        <td className="px-3 py-2.5 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2.5 font-semibold text-[#243331]">
                          {formatCandidateFullName(r.candidate)}
                        </td>
                        <td className="px-3 py-2.5 text-[#71817E]">
                          {r.candidate.candidate_type === 'dosen' ? 'Dosen' : 'Guru Pamong'} ·{' '}
                          {r.candidate.institution}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#075B55]">
                          {r.votes} ({r.percentage}%) · Peringkat #{r.rank}
                        </td>
                      </tr>
                    ))
                  : reportType === 'calon_penguji' || reportType === 'hasil_verifikasi'
                  ? candidates.map((c, i) => (
                      <tr key={c.candidate_id}>
                        <td className="px-3 py-2.5 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2.5 font-semibold text-[#243331]">
                          {formatCandidateFullName(c)}
                        </td>
                        <td className="px-3 py-2.5 text-[#71817E]">
                          {c.institution} · {(c.registration_source || 'admin').toUpperCase()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#075B55]">
                          {c.eligibility_status.replace(/_/g, ' ').toUpperCase()}
                        </td>
                      </tr>
                    ))
                  : reportType === 'undangan_calon'
                  ? invitations.map((inv, i) => (
                      <tr key={inv.invitation_id}>
                        <td className="px-3 py-2.5 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2.5 font-semibold text-[#243331]">
                          {inv.invited_name} ({inv.invitation_code})
                        </td>
                        <td className="px-3 py-2.5 text-[#71817E]">
                          {inv.invited_email} · {inv.institution}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#075B55] uppercase">
                          {inv.status}
                        </td>
                      </tr>
                    ))
                  : reportType === 'data_pemilih' || reportType === 'rekap_partisipasi'
                  ? users
                      .filter((u) => u.role === 'calon_penguji' || u.role === 'pemilih')
                      .map((u, i) => (
                        <tr key={u.uid}>
                          <td className="px-3 py-2.5 tabular-nums">{i + 1}</td>
                          <td className="px-3 py-2.5 font-semibold text-[#243331]">{u.name}</td>
                          <td className="px-3 py-2.5 text-[#71817E]">{u.faculty}</td>
                          <td className="px-3 py-2.5 text-right">
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                          </td>
                        </tr>
                      ))
                  : events.map((ev, i) => (
                      <tr key={ev.event_id}>
                        <td className="px-3 py-2.5 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2.5 font-semibold text-[#243331]">{ev.event_name}</td>
                        <td className="px-3 py-2.5 text-[#71817E]">{ev.period_label}</td>
                        <td className="px-3 py-2.5 text-right uppercase font-semibold">
                          {ev.status.replace(/_/g, ' ')}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/40 p-3.5 text-xs text-[#243331]">
            {settings.report_footer_note}
          </div>

          {/* Ruang Tanda Tangan Resmi */}
          <div className="pt-6 flex justify-end">
            <div className="w-64 text-xs text-[#243331] space-y-0.5">
              <p className="mb-1">Pancor, _______________________ 2026</p>
              <p>a.n Rektor</p>
              <p className="font-semibold">Wakil Rektor Bidang Akademik</p>
              <div className="h-16" />
              <p className="font-bold text-[#243331] underline underline-offset-4">
                Dr. Abdullah Muzakar, M.Si.
              </p>
              <p className="text-[11px] font-medium text-[#243331]">
                NIDN 0824027601
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
