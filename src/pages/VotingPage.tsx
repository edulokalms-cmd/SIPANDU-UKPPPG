import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Lock,
  ShieldCheck,
  Vote,
  X,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { EmptyState } from '../components/EmptyState';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import type { Candidate, VoterParticipation } from '../types';
import {
  CANDIDATE_TYPE_LABELS,
  formatCandidateFullName,
  formatDateTimeId,
} from '../utils/formatters';

export const VotingPage: React.FC = () => {
  const {
    currentUser,
    events,
    candidates,
    eventCandidates,
    eventVoters,
    participations,
    submitRecommendation,
    settings,
  } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const activeEvent = events.find((e) => e.status === 'sedang_berlangsung');
  const canViewSensitiveNumbers =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'pimpinan';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [typeTab, setTypeTab] = useState<'all' | 'dosen' | 'guru_pamong'>('all');
  const [profileModal, setProfileModal] = useState<Candidate | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [integrityAgreed, setIntegrityAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<VoterParticipation | null>(null);

  const myParticipation = useMemo(
    () =>
      activeEvent && currentUser
        ? participations.find(
            (p) => p.event_id === activeEvent.event_id && p.voter_uid === currentUser.uid
          )
        : undefined,
    [activeEvent, currentUser, participations]
  );

  const myEligibility = useMemo(
    () =>
      activeEvent && currentUser
        ? eventVoters.find(
            (ev) => ev.event_id === activeEvent.event_id && ev.voter_uid === currentUser.uid
          )
        : undefined,
    [activeEvent, currentUser, eventVoters]
  );

  const eligibleEventCandidates = useMemo(() => {
    if (!activeEvent) return [];
    const linkedIds = new Set(
      eventCandidates
        .filter((ec) => ec.event_id === activeEvent.event_id)
        .map((ec) => ec.candidate_id)
    );
    return candidates.filter(
      (c) =>
        linkedIds.has(c.candidate_id) && c.eligibility_status === 'memenuhi_syarat'
    );
  }, [activeEvent, eventCandidates, candidates]);

  const displayedCandidates = useMemo(() => {
    if (typeTab === 'all') return eligibleEventCandidates;
    return eligibleEventCandidates.filter((c) => c.candidate_type === typeTab);
  }, [eligibleEventCandidates, typeTab]);

  if (!currentUser) return null;

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Vote}
        title="Tidak ada kegiatan voting yang sedang berlangsung"
        description="Saat ini belum terdapat jadwal pemberian rekomendasi yang aktif. Periksa menu Informasi Voting untuk melihat jadwal mendatang."
        actionLabel="Lihat Informasi Voting"
        onAction={() => navigate('/voting-info')}
      />
    );
  }

  // Tampilkan bukti jika baru saja mengirim atau sudah berpartisipasi
  const activeReceipt = receipt || myParticipation;
  if (activeReceipt) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-[#243331]">
            Anda telah berhasil memberikan rekomendasi.
          </h2>
          <p className="text-sm text-[#71817E] leading-relaxed">
            Partisipasi Anda pada kegiatan <strong>{activeEvent.event_name}</strong> telah terkunci secara atomik. Demi menjaga kerahasiaan, pilihan individual tidak ditampilkan kembali maupun dikaitkan dengan akun Anda.
          </p>
        </div>

        <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4 text-left space-y-2 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-[#71817E]">Nomor Bukti Partisipasi</span>
            <span className="font-mono font-bold text-[#075B55] tabular-nums">
              {activeReceipt.receipt_id}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#71817E]">Waktu Pengiriman</span>
            <span className="font-semibold text-[#243331] tabular-nums">
              {formatDateTimeId(activeReceipt.submitted_at)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#71817E]">Status Partisipasi</span>
            <span className="font-semibold text-emerald-700">Tercatat &amp; Terkunci</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full min-h-[44px] rounded-xl bg-[#087F75] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#064A45]"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  if (myEligibility?.eligibility_status !== 'eligible') {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
        <h2 className="text-lg font-bold text-[#243331]">
          Akun Tidak Terdaftar pada Daftar Pemilih Kegiatan Ini
        </h2>
        <p className="text-sm text-[#71817E]">
          Hanya dosen dan tenaga akademik aktif yang ditetapkan administrator pada daftar pemilih tetap yang dapat memberikan rekomendasi.
        </p>
      </div>
    );
  }

  const toggleSelect = (candidateId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(candidateId)) {
        return prev.filter((id) => id !== candidateId);
      }
      if (prev.length >= activeEvent.max_selections) {
        showToast(
          'Batas maksimal tercapai',
          'warning',
          `Anda hanya dapat memilih maksimal ${activeEvent.max_selections} calon penguji.`
        );
        return prev;
      }
      return [...prev, candidateId];
    });
  };

  const handleProceedConfirm = () => {
    if (selectedIds.length === 0) {
      showToast('Pilihan masih kosong', 'warning', 'Pilih minimal 1 calon penguji untuk melanjutkan.');
      return;
    }
    setIntegrityAgreed(false);
    setConfirmStep(true);
  };

  const handleFinalSubmit = async () => {
    if (settings.require_integrity_statement && !integrityAgreed) {
      showToast('Persetujuan diperlukan', 'warning', 'Centang pernyataan integritas sebelum mengirim.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitRecommendation(activeEvent.event_id, selectedIds);
      setReceipt(res);
      setConfirmStep(false);
    } catch (err) {
      showToast(
        'Pengiriman gagal',
        'error',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim rekomendasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // --- Halaman Konfirmasi (Bagian 8) ---
  if (confirmStep) {
    const chosenCandidates = eligibleEventCandidates.filter((c) =>
      selectedIds.includes(c.candidate_id)
    );

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button
          type="button"
          onClick={() => setConfirmStep(false)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#075B55] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Ubah Pilihan Calon
        </button>

        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F4E7B5] text-[#064A45] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#243331]">Konfirmasi Pengiriman Rekomendasi</h2>
              <p className="mt-1 text-sm text-[#71817E] leading-relaxed">
                Apakah Anda yakin akan mengirimkan rekomendasi ini? Setelah dikirim, pilihan tidak dapat diubah.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#075B55]">
              Calon Penguji yang Anda Pilih ({chosenCandidates.length}):
            </p>
            {chosenCandidates.map((c) => (
              <div
                key={c.candidate_id}
                className="flex items-center gap-3 rounded-xl border border-[#E3ECE9] bg-[#F4F8F7] p-3"
              >
                <CandidateAvatar name={c.name} photoUrl={c.photo_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#243331] truncate">
                    {formatCandidateFullName(c)}
                  </p>
                  <p className="text-xs text-[#71817E] truncate">
                    {CANDIDATE_TYPE_LABELS[c.candidate_type]} · {c.institution}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-[#D6A928]/60 bg-[#F4E7B5]/35 p-4 text-xs text-[#243331] cursor-pointer">
            <input
              type="checkbox"
              checked={integrityAgreed}
              onChange={(e) => setIntegrityAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#087F75] shrink-0"
            />
            <span className="leading-relaxed">
              <strong>Pernyataan Integritas:</strong> Saya menyatakan memberikan rekomendasi calon Penguji UKIN UKPPPG ini secara objektif, jujur, bebas dari benturan kepentingan, dan memahami bahwa hasil pemungutan suara bersifat rekomendasi bagi pimpinan berwenang.
            </span>
          </label>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => setConfirmStep(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[#E3ECE9] px-4 py-2.5 text-sm font-semibold text-[#243331] hover:bg-[#F4F8F7]"
            >
              Kembali Periksa
            </button>
            <button
              type="button"
              disabled={submitting || (settings.require_integrity_statement && !integrityAgreed)}
              onClick={handleFinalSubmit}
              className="min-h-[44px] flex-1 rounded-xl bg-[#087F75] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#064A45] disabled:opacity-50"
            >
              {submitting ? 'Memproses Pengiriman...' : 'Kirim Rekomendasi Sekarang'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Halaman Utama Pemilihan Calon ---
  const remaining = Math.max(0, activeEvent.max_selections - selectedIds.length);

  return (
    <div className="space-y-5 pb-20 md:pb-6">
      {/* Header Info Bar */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#087F75]">{activeEvent.period_label}</p>
            <h2 className="text-lg font-bold text-[#243331] mt-0.5">{activeEvent.event_name}</h2>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4E7B5]/60 border border-[#D6A928]/40 px-3 py-1.5 text-xs font-semibold text-[#064A45]">
            <ShieldCheck className="w-4 h-4 text-[#075B55]" />
            Kerahasiaan Suara Terjamin
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5 text-xs">
          <div>
            <p className="text-[#71817E]">Total Calon</p>
            <p className="font-bold text-sm text-[#243331] tabular-nums">
              {eligibleEventCandidates.length}
            </p>
          </div>
          <div>
            <p className="text-[#71817E]">Pilihan Saat Ini</p>
            <p className="font-bold text-sm text-[#087F75] tabular-nums">{selectedIds.length}</p>
          </div>
          <div>
            <p className="text-[#71817E]">Maksimal Pilihan</p>
            <p className="font-bold text-sm text-[#243331] tabular-nums">
              {activeEvent.max_selections}
            </p>
          </div>
          <div>
            <p className="text-[#71817E]">Sisa Pilihan</p>
            <p className="font-bold text-sm text-[#D6A928] tabular-nums">{remaining}</p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[#71817E]">Periode Berakhir</p>
            <p className="font-semibold text-[#243331] tabular-nums">
              {formatDateTimeId(activeEvent.end_date)}
            </p>
          </div>
        </div>

        {activeEvent.candidate_mode === 'pisah' && (
          <div className="flex items-center gap-1 p-1 bg-[#F4F8F7] rounded-xl w-fit border border-[#E3ECE9]">
            {(
              [
                { id: 'all', label: `Semua (${eligibleEventCandidates.length})` },
                {
                  id: 'dosen',
                  label: `Dosen (${eligibleEventCandidates.filter((c) => c.candidate_type === 'dosen').length})`,
                },
                {
                  id: 'guru_pamong',
                  label: `Guru Pamong (${eligibleEventCandidates.filter((c) => c.candidate_type === 'guru_pamong').length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  typeTab === t.id ? 'bg-[#087F75] text-white' : 'text-[#71817E] hover:text-[#243331]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Selectable Candidate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedCandidates.map((c) => {
          const isSelected = selectedIds.includes(c.candidate_id);
          return (
            <div
              key={c.candidate_id}
              onClick={() => toggleSelect(c.candidate_id)}
              role="checkbox"
              aria-checked={isSelected}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleSelect(c.candidate_id);
                }
              }}
              className={`cursor-pointer rounded-2xl border p-5 transition-all flex flex-col justify-between gap-4 ${
                isSelected
                  ? 'bg-[#087F75]/6 border-[#087F75] ring-2 ring-[#087F75]/20 shadow-sm'
                  : 'bg-white border-[#E3ECE9] hover:border-[#087F75]/40 shadow-sm'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <CandidateAvatar name={c.name} photoUrl={c.photo_url} size="lg" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#087F75]">
                        {CANDIDATE_TYPE_LABELS[c.candidate_type]}
                      </p>
                      <h3 className="text-sm font-bold text-[#243331] leading-snug mt-0.5">
                        {formatCandidateFullName(c)}
                      </h3>
                      <p className="text-xs text-[#71817E] truncate mt-0.5">{c.institution}</p>
                    </div>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#087F75] border-[#087F75] text-white'
                        : 'bg-white border-[#E3ECE9]'
                    }`}
                  >
                    {isSelected && <CheckCircle2 className="w-4 h-4" />}
                  </div>
                </div>

                <div className="space-y-1 text-xs text-[#71817E] pt-2 border-t border-[#E3ECE9]">
                  <p>
                    <strong className="text-[#243331]">Jabatan:</strong> {c.academic_rank || '-'}
                  </p>
                  <p>
                    <strong className="text-[#243331]">Pendidikan:</strong> {c.education || '-'}
                  </p>
                  <p className="line-clamp-2">
                    <strong className="text-[#243331]">Keahlian:</strong> {c.expertise || '-'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileModal(c);
                }}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-3 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
              >
                <Eye className="w-3.5 h-3.5" />
                Lihat Profil Lengkap
              </button>
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-16 md:bottom-4 left-0 right-0 md:left-72 px-4 z-20 pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto rounded-2xl bg-[#075B55] text-white p-3.5 sm:px-5 shadow-xl border border-[#D6A928]/40 flex items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold tabular-nums">
              {selectedIds.length} / {activeEvent.max_selections} Calon Dipilih
            </p>
            <p className="text-[11px] text-[#F4E7B5]">
              {selectedIds.length === 0
                ? 'Pilih minimal 1 calon penguji'
                : 'Lanjutkan ke halaman konfirmasi'}
            </p>
          </div>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleProceedConfirm}
            className="min-h-[42px] rounded-xl bg-[#D6A928] px-5 py-2 text-xs sm:text-sm font-bold text-[#064A45] hover:bg-[#c59a20] disabled:opacity-50 whitespace-nowrap"
          >
            Lanjutkan Konfirmasi
          </button>
        </div>
      </div>

      {/* Modal Profil Calon */}
      {profileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <CandidateAvatar
                  name={profileModal.name}
                  photoUrl={profileModal.photo_url}
                  size="lg"
                />
                <div>
                  <p className="text-xs font-semibold text-[#087F75]">
                    {CANDIDATE_TYPE_LABELS[profileModal.candidate_type]}
                  </p>
                  <h3 className="text-base font-bold text-[#243331]">
                    {formatCandidateFullName(profileModal)}
                  </h3>
                  <p className="text-xs text-[#71817E]">{profileModal.institution}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileModal(null)}
                className="p-1 text-[#71817E] hover:text-[#243331]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4 space-y-2 text-xs">
              <p>
                <strong>Program Studi:</strong> {profileModal.study_program || '-'}
              </p>
              <p>
                <strong>Jabatan:</strong> {profileModal.academic_rank || '-'}
              </p>
              <p>
                <strong>Pendidikan Terakhir:</strong> {profileModal.education || '-'}
              </p>
              <p>
                <strong>Bidang Keahlian:</strong> {profileModal.expertise || '-'}
              </p>
              <p className="tabular-nums">
                <strong>Pengalaman Mengajar:</strong> {profileModal.teaching_experience} tahun
              </p>
              <p>
                <strong>Sertifikat Pendidik:</strong>{' '}
                {canViewSensitiveNumbers
                  ? profileModal.certification || '-'
                  : profileModal.certification || profileModal.checklist?.sertifikat_pendidik_linier
                    ? profileModal.linearity
                      ? 'Tersertifikasi & Linier (Terverifikasi)'
                      : 'Tersertifikasi (Terverifikasi)'
                    : 'Belum Tercatat'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  toggleSelect(profileModal.candidate_id);
                  setProfileModal(null);
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white"
              >
                {selectedIds.includes(profileModal.candidate_id)
                  ? 'Batalkan Pilihan Calon Ini'
                  : 'Pilih Calon Ini'}
              </button>
              <button
                type="button"
                onClick={() => setProfileModal(null)}
                className="min-h-[42px] rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
