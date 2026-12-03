import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  Lock,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { EmptyState } from '../components/EmptyState';
import { EventStatusBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import type { EventStatus, VotingEvent } from '../types';
import { formatCandidateFullName, formatDateTimeId, generateSafeId } from '../utils/formatters';

function toLocalDateTimeInput(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const DEFAULT_WAVE_RULES =
  'Calon penguji (Dosen & Guru Pamong) wajib memenuhi 11 persyaratan kualifikasi UKIN-UKPPPG dan mengunggah seluruh dokumen administrasi pendukung sebelum batas akhir gelombang pendaftaran.';

export const EventsManagementPage: React.FC<{ historyOnly?: boolean }> = ({
  historyOnly = false,
}) => {
  const {
    currentUser,
    events,
    candidates,
    users,
    eventCandidates,
    eventVoters,
    saveEvent,
    deleteEvent,
    sendNotification,
  } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VotingEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<VotingEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDeleteEvent = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await deleteEvent(deletingTarget.event_id);
      setDeletingTarget(null);
    } catch (err) {
      showToast(
        'Gagal menghapus gelombang',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const eligibleCandidates = useMemo(
    () => candidates.filter((c) => c.eligibility_status === 'memenuhi_syarat'),
    [candidates]
  );
  const activeEvaluators = useMemo(
    () =>
      users.filter(
        (u) => (u.role === 'calon_penguji' || u.role === 'pemilih') && u.is_active
      ),
    [users]
  );

  const [form, setForm] = useState({
    event_number: '',
    event_name: '',
    description: '',
    period_label: 'Semester Ganjil 2026/2027',
    start_date: toLocalDateTimeInput(new Date()),
    end_date: toLocalDateTimeInput(new Date(Date.now() + 14 * 86400000)),
    max_selections: 3,
    candidate_mode: 'pisah' as 'gabung' | 'pisah',
    status: 'draft' as EventStatus,
    show_results: false,
    voting_rules: DEFAULT_WAVE_RULES,
  });
  const [selectedCandIds, setSelectedCandIds] = useState<string[]>([]);
  const [selectedVoterUids, setSelectedVoterUids] = useState<string[]>([]);

  const isAdmin = currentUser?.role === 'super_admin' || currentUser?.role === 'admin';

  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      if (historyOnly && !['selesai', 'ditutup', 'dibatalkan'].includes(e.status)) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        e.event_name.toLowerCase().includes(q) ||
        e.event_number.toLowerCase().includes(q) ||
        e.period_label.toLowerCase().includes(q)
      );
    });
  }, [events, historyOnly, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      event_number: `PPG-UHAM/UKIN/${new Date().getFullYear()}-${events.length + 1}`,
      event_name: '',
      description: '',
      period_label: 'Semester Ganjil 2026/2027',
      start_date: toLocalDateTimeInput(new Date()),
      end_date: toLocalDateTimeInput(new Date(Date.now() + 14 * 86400000)),
      max_selections: 3,
      candidate_mode: 'pisah',
      status: 'draft',
      show_results: false,
      voting_rules: DEFAULT_WAVE_RULES,
    });
    setSelectedCandIds(eligibleCandidates.map((c) => c.candidate_id));
    setSelectedVoterUids(activeEvaluators.map((u) => u.uid));
    setModalOpen(true);
  };

  const openEdit = (ev: VotingEvent) => {
    setEditing(ev);
    setForm({
      event_number: ev.event_number,
      event_name: ev.event_name,
      description: ev.description,
      period_label: ev.period_label,
      start_date: toLocalDateTimeInput(ev.start_date) || ev.start_date.slice(0, 16),
      end_date: toLocalDateTimeInput(ev.end_date) || ev.end_date.slice(0, 16),
      max_selections: ev.max_selections,
      candidate_mode: ev.candidate_mode,
      status: ev.status,
      show_results: ev.show_results,
      voting_rules: ev.voting_rules || DEFAULT_WAVE_RULES,
    });
    setSelectedCandIds(
      eventCandidates.filter((ec) => ec.event_id === ev.event_id).map((ec) => ec.candidate_id)
    );
    setSelectedVoterUids(
      eventVoters.filter((v) => v.event_id === ev.event_id).map((v) => v.voter_uid)
    );
    setModalOpen(true);
  };

  const handleDuplicate = async (ev: VotingEvent) => {
    if (!currentUser) return;
    const newId = generateSafeId('evt');
    const cands = eventCandidates
      .filter((ec) => ec.event_id === ev.event_id)
      .map((ec) => ec.candidate_id);
    const voters = eventVoters
      .filter((v) => v.event_id === ev.event_id)
      .map((v) => v.voter_uid);
    await saveEvent(
      {
        ...ev,
        event_id: newId,
        event_number: `${ev.event_number}-SALINAN`,
        event_name: `${ev.event_name} (Salinan)`,
        status: 'draft',
        created_by: currentUser.uid,
        created_at: new Date().toISOString(),
      },
      true,
      cands,
      voters
    );
  };

  const handleQuickStatus = async (ev: VotingEvent, nextStatus: EventStatus) => {
    await saveEvent({ ...ev, status: nextStatus, updated_at: new Date().toISOString() }, false);
    if (nextStatus === 'sedang_berlangsung') {
      await sendNotification({
        target_uid: 'all',
        title: 'Gelombang Pendaftaran Dibuka',
        message: `Gelombang "${ev.event_name}" kini dibuka. Lengkapi formulir dan unggah berkas persyaratan sebelum ${formatDateTimeId(ev.end_date)}.`,
        type: 'event',
        event_id: ev.event_id,
      });
    } else if (nextStatus === 'ditutup' || nextStatus === 'selesai') {
      await sendNotification({
        target_uid: 'all',
        title: 'Gelombang Pendaftaran Ditutup',
        message: `Gelombang "${ev.event_name}" telah ditutup. Admin LPTK melanjutkan proses verifikasi dan penetapan penguji.`,
        type: 'event',
        event_id: ev.event_id,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (form.event_name.trim().length < 3) {
      showToast('Validasi gagal', 'error', 'Nama gelombang pendaftaran minimal 3 karakter.');
      return;
    }
    if (new Date(form.end_date) <= new Date(form.start_date)) {
      showToast(
        'Jadwal tidak valid',
        'error',
        'Tanggal & jam tutup pendaftaran harus setelah waktu mulai.'
      );
      return;
    }

    setSaving(true);
    try {
      const eventId = editing ? editing.event_id : generateSafeId('evt');
      const safeMaxSelections = Math.max(
        1,
        Math.min(25, Math.floor(Number(form.max_selections) || 3))
      );
      await saveEvent(
        {
          event_id: eventId,
          event_number: form.event_number.trim(),
          event_name: form.event_name.trim(),
          description: form.description.trim(),
          period_label: form.period_label.trim(),
          start_date: new Date(form.start_date).toISOString(),
          end_date: new Date(form.end_date).toISOString(),
          max_selections: safeMaxSelections,
          candidate_mode: form.candidate_mode,
          status: form.status,
          show_results: form.show_results,
          voting_rules: form.voting_rules.trim() || DEFAULT_WAVE_RULES,
          created_by: editing ? editing.created_by : currentUser.uid,
          created_at: editing ? editing.created_at : new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        !editing,
        selectedCandIds,
        selectedVoterUids
      );
      setModalOpen(false);
    } catch (err) {
      showToast(
        'Gagal menyimpan gelombang',
        'error',
        err instanceof Error ? err.message : 'Periksa kembali isian formulir dan koneksi Anda.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            {historyOnly
              ? 'Riwayat Gelombang Pendaftaran & Seleksi'
              : 'Gelombang Pendaftaran & Seleksi Calon Penguji'}
          </h2>
          <p className="text-xs text-[#71817E]">
            Atur jadwal gelombang penerimaan calon penguji UKIN-UKPPPG, status pembukaan pendaftaran, serta ketentuan seleksi.
          </p>
        </div>
        {isAdmin && !historyOnly && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Buat Gelombang Baru
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#71817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama gelombang, nomor surat/gelombang, atau periode akademik..."
          className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm focus:border-[#087F75] focus:outline-none"
        />
      </div>

      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Belum ada gelombang pendaftaran"
          description="Buat gelombang pendaftaran baru untuk membuka periode penerimaan calon penguji UKIN-UKPPPG."
          actionLabel={isAdmin && !historyOnly ? 'Buat Gelombang Baru' : undefined}
          onAction={isAdmin && !historyOnly ? openCreate : undefined}
        />
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((ev) => {
            const linkedCount = eventCandidates.filter((ec) => ec.event_id === ev.event_id).length;
            const waveApplicants = candidates.filter((c) => c.wave_id === ev.event_id);
            const waveVerifiedCount = waveApplicants.filter(
              (c) => c.eligibility_status === 'memenuhi_syarat'
            ).length;
            const waveWaitingCount = waveApplicants.filter((c) =>
              ['menunggu_verifikasi', 'dalam_pemeriksaan'].includes(c.eligibility_status)
            ).length;

            return (
              <div
                key={ev.event_id}
                className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#71817E]">
                      <span className="font-mono">{ev.event_number || ev.event_id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.period_label}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#243331] mt-1">{ev.event_name}</h3>
                  </div>
                  <EventStatusBadge status={ev.status} />
                </div>

                {ev.description && (
                  <p className="text-xs text-[#71817E] leading-relaxed">{ev.description}</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5 text-xs">
                  <div>
                    <p className="text-[#71817E]">Jadwal Buka</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {formatDateTimeId(ev.start_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Jadwal Tutup</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {formatDateTimeId(ev.end_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Pendaftar Gelombang</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {waveApplicants.length} Pendaftar
                      {waveWaitingCount > 0 ? ` (${waveWaitingCount} antrean)` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Memenuhi Syarat</p>
                    <p className="font-semibold text-[#087F75] tabular-nums mt-0.5">
                      {Math.max(waveVerifiedCount, linkedCount)} Calon Terverifikasi
                    </p>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Gelombang
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(ev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplikasi
                    </button>
                    {(ev.status === 'draft' || ev.status === 'akan_datang') && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(ev, 'sedang_berlangsung')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-3 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Buka Gelombang Pendaftaran
                      </button>
                    )}
                    {ev.status === 'sedang_berlangsung' && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(ev, 'ditutup')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Tutup Pendaftaran
                      </button>
                    )}
                    {ev.status === 'ditutup' && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(ev, 'selesai')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#075B55] px-3 py-2 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Selesaikan &amp; Arsipkan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(ev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Form Gelombang Pendaftaran */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#243331]">
                  {editing ? 'Edit Gelombang Pendaftaran' : 'Buat Gelombang Pendaftaran Baru'}
                </h3>
                <p className="text-xs text-[#71817E] mt-0.5">
                  Tentukan identitas gelombang, jadwal buka-tutup pendaftaran, dan ketentuan seleksi calon penguji.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#71817E] hover:text-[#243331]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editing?.status === 'sedang_berlangsung' && (
              <div className="mb-4 rounded-xl bg-[#F4E7B5]/60 border border-[#D6A928]/50 p-3 text-xs text-[#064A45]">
                Gelombang sedang dibuka: seluruh berkas dan data pendaftar yang sudah masuk tetap terjaga meski jadwal atau keterangan gelombang diperbarui.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Nomor Gelombang / Surat
                  </label>
                  <input
                    type="text"
                    value={form.event_number}
                    onChange={(e) => setForm({ ...form, event_number: e.target.value })}
                    placeholder="Contoh: PPG-UHAM/UKIN/2026-2"
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Periode Akademik
                  </label>
                  <input
                    type="text"
                    value={form.period_label}
                    onChange={(e) => setForm({ ...form, period_label: e.target.value })}
                    placeholder="Contoh: Semester Ganjil 2026/2027"
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#243331] mb-1">
                  Nama Gelombang Pendaftaran *
                </label>
                <input
                  type="text"
                  value={form.event_name}
                  onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                  placeholder="Contoh: Penerimaan Calon Penguji UKPPPG Calon Guru Gelombang 2 Tahun 2026"
                  className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#243331] mb-1">
                  Deskripsi Gelombang
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Jelaskan sasaran pendaftar (Dosen LPTK & Guru Pamong Mitra) serta ruang lingkup seleksi pada gelombang ini..."
                  className="w-full rounded-xl border border-[#E3ECE9] p-3 text-sm focus:border-[#087F75] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Tanggal &amp; Jam Buka Pendaftaran
                  </label>
                  <input
                    type="datetime-local"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Tanggal &amp; Jam Tutup Pendaftaran
                  </label>
                  <input
                    type="datetime-local"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Status Gelombang
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm bg-white focus:border-[#087F75] focus:outline-none"
                  >
                    <option value="draft">Draft (Belum Tayang)</option>
                    <option value="akan_datang">Akan Datang</option>
                    <option value="sedang_berlangsung">Dibuka (Sedang Berlangsung)</option>
                    <option value="ditutup">Ditutup</option>
                    <option value="selesai">Selesai</option>
                    <option value="dibatalkan">Dibatalkan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Pengelompokan Unsur Calon
                  </label>
                  <select
                    value={form.candidate_mode}
                    onChange={(e) =>
                      setForm({ ...form, candidate_mode: e.target.value as 'gabung' | 'pisah' })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm bg-white focus:border-[#087F75] focus:outline-none"
                  >
                    <option value="pisah">Dipisah (Dosen &amp; Guru Pamong)</option>
                    <option value="gabung">Digabung dalam Satu Daftar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1">
                    Kuota Rekomendasi Pimpinan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={form.max_selections}
                    onChange={(e) =>
                      setForm({ ...form, max_selections: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#243331] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_results}
                  onChange={(e) => setForm({ ...form, show_results: e.target.checked })}
                  className="accent-[#087F75]"
                />
                Publikasikan hasil penetapan / rekapitulasi seleksi bila sudah tersedia
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#243331] mb-1">
                  Ketentuan &amp; Persyaratan Gelombang
                </label>
                <textarea
                  rows={2}
                  value={form.voting_rules}
                  onChange={(e) => setForm({ ...form, voting_rules: e.target.value })}
                  className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs focus:border-[#087F75] focus:outline-none"
                />
              </div>

              {/* Calon Lolos Verifikasi (Opsional saat baru membuka gelombang) */}
              <div className="rounded-xl border border-[#E3ECE9] bg-[#F4F8F7]/60 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#243331]">
                      Calon Lolos Verifikasi Tertaut ({selectedCandIds.length} dari {eligibleCandidates.length})
                    </p>
                    <p className="text-[11px] text-[#71817E]">
                      Opsional saat membuka gelombang baru. Pendaftar yang disetujui Admin pada gelombang aktif akan masuk secara otomatis.
                    </p>
                  </div>
                  {eligibleCandidates.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedCandIds(eligibleCandidates.map((c) => c.candidate_id))}
                        className="font-semibold text-[#087F75] hover:underline"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-[#E3ECE9]">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedCandIds([])}
                        className="font-semibold text-[#71817E] hover:underline"
                      >
                        Kosongkan
                      </button>
                    </div>
                  )}
                </div>

                {eligibleCandidates.length === 0 ? (
                  <p className="text-xs text-[#71817E] italic py-1">
                    Belum ada calon yang berstatus Memenuhi Syarat. Anda tetap dapat langsung menyimpan dan membuka gelombang pendaftaran ini.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pt-1">
                    {eligibleCandidates.map((c) => (
                      <label key={c.candidate_id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedCandIds.includes(c.candidate_id)}
                          onChange={(e) => {
                            setSelectedCandIds((prev) =>
                              e.target.checked
                                ? [...prev, c.candidate_id]
                                : prev.filter((id) => id !== c.candidate_id)
                            );
                          }}
                          className="accent-[#087F75]"
                        />
                        <span>
                          {formatCandidateFullName(c)} ({c.candidate_type === 'dosen' ? 'Dosen' : 'Guru Pamong'})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Daftar Penilai / Peserta Evaluasi (Opsional, dilipat agar ringkas) */}
              <details className="rounded-xl border border-[#E3ECE9] p-3.5">
                <summary className="flex items-center justify-between cursor-pointer text-xs font-bold text-[#243331] list-none">
                  <span className="inline-flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#087F75]" />
                    Pengaturan Lanjutan: Akun Penilai / Peserta Terdaftar ({selectedVoterUids.length} dari {activeEvaluators.length})
                  </span>
                  <span className="text-[11px] font-normal text-[#71817E]">Opsional</span>
                </summary>
                <div className="mt-3 space-y-2">
                  <p className="text-[11px] text-[#71817E]">
                    Diperlukan hanya apabila tahap rekomendasi/penilaian antar-akademisi diaktifkan pada gelombang ini.
                  </p>
                  {activeEvaluators.length === 0 ? (
                    <p className="text-xs text-[#71817E] italic">Belum ada akun aktif pada kategori peserta/penilai.</p>
                  ) : (
                    <div className="max-h-32 overflow-y-auto space-y-1.5">
                      {activeEvaluators.map((v) => (
                        <label key={v.uid} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedVoterUids.includes(v.uid)}
                            onChange={(e) => {
                              setSelectedVoterUids((prev) =>
                                e.target.checked
                                  ? [...prev, v.uid]
                                  : prev.filter((id) => id !== v.uid)
                              );
                            }}
                            className="accent-[#087F75]"
                          />
                          <span>
                            {v.name} {v.faculty ? `— ${v.faculty}` : ''}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </details>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45] disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : editing
                      ? 'Simpan Perubahan Gelombang'
                      : 'Simpan Gelombang Pendaftaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingTarget)}
        title="Hapus Gelombang Pendaftaran?"
        description="Gelombang pendaftaran ini beserta tautan calon dan daftar peserta evaluasinya akan dihapus permanen."
        itemLabel={
          deletingTarget
            ? `${deletingTarget.event_name} (${deletingTarget.event_number || deletingTarget.period_label})`
            : undefined
        }
        loading={deleting}
        onCancel={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDeleteEvent}
      />
    </div>
  );
};
