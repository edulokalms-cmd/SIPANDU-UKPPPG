import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Copy,
  Edit3,
  Lock,
  Play,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { EventStatusBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import type { EventStatus, VotingEvent } from '../types';
import { formatDateTimeId, generateSafeId } from '../utils/formatters';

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
    sendNotification,
  } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VotingEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const eligibleCandidates = useMemo(
    () => candidates.filter((c) => c.eligibility_status === 'memenuhi_syarat'),
    [candidates]
  );
  const activeVoters = useMemo(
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
    start_date: '2026-12-01T08:00',
    end_date: '2026-12-10T17:00',
    max_selections: 3,
    candidate_mode: 'pisah' as 'gabung' | 'pisah',
    status: 'draft' as EventStatus,
    show_results: false,
    voting_rules:
      'Setiap pemilih hanya dapat mengirimkan satu rekomendasi per kegiatan. Hasil merupakan rekomendasi akademik bagi pimpinan LPTK.',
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
      start_date: new Date().toISOString().slice(0, 16),
      end_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
      max_selections: 3,
      candidate_mode: 'pisah',
      status: 'draft',
      show_results: false,
      voting_rules:
        'Setiap pemilih hanya dapat mengirimkan satu rekomendasi per kegiatan. Hasil merupakan rekomendasi akademik bagi pimpinan LPTK.',
    });
    setSelectedCandIds(eligibleCandidates.map((c) => c.candidate_id));
    setSelectedVoterUids(activeVoters.map((u) => u.uid));
    setModalOpen(true);
  };

  const openEdit = (ev: VotingEvent) => {
    setEditing(ev);
    setForm({
      event_number: ev.event_number,
      event_name: ev.event_name,
      description: ev.description,
      period_label: ev.period_label,
      start_date: ev.start_date.slice(0, 16),
      end_date: ev.end_date.slice(0, 16),
      max_selections: ev.max_selections,
      candidate_mode: ev.candidate_mode,
      status: ev.status,
      show_results: ev.show_results,
      voting_rules: ev.voting_rules,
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
        title: 'Voting Telah Dibuka',
        message: `Kegiatan "${ev.event_name}" kini dibuka. Berikan rekomendasi Anda sebelum ${formatDateTimeId(ev.end_date)}.`,
        type: 'event',
        event_id: ev.event_id,
      });
    } else if (nextStatus === 'ditutup' || nextStatus === 'selesai') {
      await sendNotification({
        target_uid: 'all',
        title: 'Voting Telah Ditutup',
        message: `Kegiatan "${ev.event_name}" telah ditutup. Terima kasih atas partisipasi Anda.`,
        type: 'event',
        event_id: ev.event_id,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!form.event_name.trim()) {
      showToast('Validasi gagal', 'error', 'Nama kegiatan wajib diisi.');
      return;
    }
    if (new Date(form.end_date) <= new Date(form.start_date)) {
      showToast('Jadwal tidak valid', 'error', 'Tanggal berakhir harus setelah tanggal mulai.');
      return;
    }
    if (selectedCandIds.length === 0) {
      showToast('Calon belum dipilih', 'warning', 'Pilih minimal 1 calon penguji yang memenuhi syarat.');
      return;
    }

    setSaving(true);
    try {
      const eventId = editing ? editing.event_id : generateSafeId('evt');
      await saveEvent(
        {
          event_id: eventId,
          event_number: form.event_number.trim(),
          event_name: form.event_name.trim(),
          description: form.description.trim(),
          period_label: form.period_label.trim(),
          start_date: new Date(form.start_date).toISOString(),
          end_date: new Date(form.end_date).toISOString(),
          max_selections: Math.min(Number(form.max_selections) || 1, selectedCandIds.length),
          candidate_mode: form.candidate_mode,
          status: form.status,
          show_results: form.show_results,
          voting_rules: form.voting_rules.trim(),
          created_by: editing ? editing.created_by : currentUser.uid,
          created_at: editing ? editing.created_at : new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        !editing,
        selectedCandIds,
        selectedVoterUids
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            {historyOnly ? 'Riwayat Gelombang Pendaftaran & Seleksi' : 'Gelombang Pendaftaran & Seleksi'}
          </h2>
          <p className="text-xs text-[#71817E]">
            Atur jadwal gelombang pendaftaran calon penguji, daftar calon terverifikasi, serta ketentuan pelaksanaan.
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
          placeholder="Cari nama gelombang, nomor surat, atau periode..."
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
            const cCount = eventCandidates.filter((ec) => ec.event_id === ev.event_id).length;
            const vList = eventVoters.filter((v) => v.event_id === ev.event_id);
            const pCount = vList.filter((v) => v.participation_status === 'sudah').length;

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

                <p className="text-xs text-[#71817E] leading-relaxed">{ev.description}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5 text-xs">
                  <div>
                    <p className="text-[#71817E]">Mulai</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {formatDateTimeId(ev.start_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Berakhir</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {formatDateTimeId(ev.end_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Calon &amp; Maks. Pilihan</p>
                    <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                      {cCount} Calon · Maks {ev.max_selections}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#71817E]">Partisipasi</p>
                    <p className="font-semibold text-[#087F75] tabular-nums mt-0.5">
                      {pCount} / {vList.length} Pemilih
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
                      Edit Pengaturan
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
                        Aktifkan Voting
                      </button>
                    )}
                    {ev.status === 'sedang_berlangsung' && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(ev, 'ditutup')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Tutup Voting
                      </button>
                    )}
                    {ev.status === 'ditutup' && (
                      <button
                        type="button"
                        onClick={() => handleQuickStatus(ev, 'selesai')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#075B55] px-3 py-2 text-xs font-semibold text-white"
                      >
                        Selesaikan &amp; Arsipkan
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Form Kegiatan Voting */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#243331]">
                {editing ? 'Edit Kegiatan Voting' : 'Buat Kegiatan Voting Baru'}
              </h3>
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
                Kegiatan sedang berlangsung: suara yang sudah masuk tetap terjaga dan tidak akan berubah akibat pembaruan metadata kegiatan.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nomor Kegiatan</label>
                  <input
                    type="text"
                    value={form.event_number}
                    onChange={(e) => setForm({ ...form, event_number: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Periode Akademik</label>
                  <input
                    type="text"
                    value={form.period_label}
                    onChange={(e) => setForm({ ...form, period_label: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Nama Kegiatan *</label>
                <input
                  type="text"
                  value={form.event_name}
                  onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Deskripsi Kegiatan</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-[#E3ECE9] p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Tanggal &amp; Jam Mulai</label>
                  <input
                    type="datetime-local"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tanggal &amp; Jam Berakhir</label>
                  <input
                    type="datetime-local"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Maksimal Rekomendasi</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={form.max_selections}
                    onChange={(e) =>
                      setForm({ ...form, max_selections: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tampilan Unsur Calon</label>
                  <select
                    value={form.candidate_mode}
                    onChange={(e) =>
                      setForm({ ...form, candidate_mode: e.target.value as 'gabung' | 'pisah' })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  >
                    <option value="pisah">Dipisah (Dosen &amp; Guru Pamong)</option>
                    <option value="gabung">Digabung dalam Satu Daftar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Status Kegiatan</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
                    className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  >
                    <option value="draft">Draft</option>
                    <option value="akan_datang">Akan Datang</option>
                    <option value="sedang_berlangsung">Sedang Berlangsung</option>
                    <option value="ditutup">Ditutup</option>
                    <option value="selesai">Selesai</option>
                    <option value="dibatalkan">Dibatalkan</option>
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.show_results}
                  onChange={(e) => setForm({ ...form, show_results: e.target.checked })}
                  className="accent-[#087F75]"
                />
                Publikasikan hasil rekapitulasi kepada pemilih (bila sudah tersedia)
              </label>

              {/* Pemilihan Calon Memenuhi Syarat */}
              <div className="rounded-xl border border-[#E3ECE9] p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#243331]">
                  Daftar Calon Terverifikasi ({selectedCandIds.length} dipilih dari {eligibleCandidates.length})
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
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
                        {c.name} ({c.candidate_type === 'dosen' ? 'Dosen' : 'Guru Pamong'})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Pemilihan Pemilih Berhak */}
              <div className="rounded-xl border border-[#E3ECE9] p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#243331]">
                  Daftar Pemilih Tetap ({selectedVoterUids.length} dipilih dari {activeVoters.length})
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {activeVoters.map((v) => (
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
                        {v.name} — {v.faculty}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Ketentuan Voting</label>
                <textarea
                  rows={2}
                  value={form.voting_rules}
                  onChange={(e) => setForm({ ...form, voting_rules: e.target.value })}
                  className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Kegiatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
