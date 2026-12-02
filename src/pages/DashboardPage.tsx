import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FilePlus2,
  Info,
  Loader2,
  MailCheck,
  MailPlus,
  Megaphone,
  ShieldCheck,
  UserCheck,
  Users,
  Vote,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CandidateAvatar } from '../components/CandidateAvatar';
import {
  EligibilityBadge,
  EventStatusBadge,
  RegistrationSourceBadge,
} from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import {
  calculateParticipationRate,
  computeCandidateRankings,
  ELIGIBILITY_LABELS,
  formatCandidateFullName,
  formatDateId,
  formatDateTimeId,
  getCountdownParts,
  REGISTRATION_MODE_DESCRIPTIONS,
  REGISTRATION_MODE_LABELS,
  ROLE_LABELS,
} from '../utils/formatters';

export const DashboardPage: React.FC = () => {
  const {
    currentUser,
    users,
    candidates,
    documents,
    invitations,
    events,
    eventCandidates,
    eventVoters,
    participations,
    ballots,
    tallies,
    auditLogs,
    announcements,
    settings,
    uploadMyProfilePhoto,
  } = useAppData();
  const { showToast } = useToast();
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const navigate = useNavigate();

  const activeEvent =
    events.find((e) => e.status === 'sedang_berlangsung') || events[0];

  const [countdown, setCountdown] = useState(() =>
    activeEvent
      ? getCountdownParts(activeEvent.end_date)
      : { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 }
  );

  useEffect(() => {
    if (!activeEvent) return;
    const timer = setInterval(() => {
      setCountdown(getCountdownParts(activeEvent.end_date));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeEvent]);

  const myEmail = currentUser?.email?.toLowerCase() || '';

  const myCandidate = useMemo(() => {
    if (!currentUser) return undefined;
    const byUid = candidates.find((c) => c.applicant_uid === currentUser.uid);
    if (byUid) return byUid;
    const linkedInv = invitations.find(
      (inv) => inv.invited_email.toLowerCase() === myEmail && inv.candidate_id
    );
    if (linkedInv?.candidate_id) {
      return candidates.find((c) => c.candidate_id === linkedInv.candidate_id);
    }
    return undefined;
  }, [candidates, currentUser, invitations, myEmail]);

  const myPendingInvitation = useMemo(
    () =>
      invitations.find(
        (inv) => inv.invited_email.toLowerCase() === myEmail && inv.status === 'pending'
      ),
    [invitations, myEmail]
  );

  if (!currentUser) return null;

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      await uploadMyProfilePhoto(file);
    } catch (err) {
      showToast(
        'Gagal mengunggah foto profil',
        'error',
        err instanceof Error ? err.message : 'Pastikan format JPG/PNG dan ukuran maksimal 5 MB.'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const eligibleCandidates = candidates.filter(
    (c) => c.eligibility_status === 'memenuhi_syarat'
  );
  const unverifiedCandidates = candidates.filter((c) =>
    ['draft', 'menunggu_verifikasi', 'dalam_pemeriksaan', 'perlu_perbaikan'].includes(
      c.eligibility_status
    )
  );
  const activeEventsList = events.filter((e) => e.status === 'sedang_berlangsung');
  const voterUsers = users.filter(
    (u) => u.role === 'calon_penguji' || u.role === 'pemilih'
  );

  const mandiriCount = candidates.filter((c) => c.registration_source === 'mandiri').length;
  const undanganCount = candidates.filter((c) => c.registration_source === 'undangan').length;
  const adminInputCount = candidates.filter(
    (c) => !c.registration_source || c.registration_source === 'admin'
  ).length;
  const pendingInvitationsCount = invitations.filter((i) => i.status === 'pending').length;

  // --- DASHBOARD CALON PENGUJI ---
  if (currentUser.role === 'calon_penguji') {
    const myDocs = myCandidate
      ? documents.filter((d) => d.candidate_id === myCandidate.candidate_id)
      : [];
    const checklistCompleted = myCandidate
      ? Object.values(myCandidate.checklist || {}).filter(Boolean).length
      : 0;

    const displayApplicantName = myCandidate
      ? formatCandidateFullName({
          name: currentUser.name || myCandidate.name,
          front_title: myCandidate.front_title,
          academic_title: myCandidate.academic_title,
        })
      : currentUser.name;
    const displayPosition = currentUser.position || myCandidate?.academic_rank || 'Dosen / Guru Pamong';
    const displayUnit =
      currentUser.study_program ||
      myCandidate?.study_program ||
      currentUser.faculty ||
      myCandidate?.faculty ||
      currentUser.institution;

    return (
      <div className="space-y-6">
        {/* Greeting Banner */}
        <section className="rounded-2xl bg-[#075B55] text-white p-5 sm:p-7 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <CandidateAvatar
                  name={currentUser.name}
                  photoUrl={currentUser.photo_url || myCandidate?.photo_url}
                  size="lg"
                  className="border-[#D6A928]"
                />
                <label
                  title="Unggah / ganti foto profil (JPG/PNG)"
                  className={`absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-[#D6A928] text-[#064A45] border-2 border-[#075B55] flex items-center justify-center shadow-sm transition-colors ${
                    uploadingPhoto ? 'opacity-75 cursor-wait' : 'cursor-pointer hover:bg-[#F4E7B5]'
                  }`}
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    disabled={uploadingPhoto}
                    onChange={handleQuickPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <p className="text-xs font-medium text-[#F4E7B5]">
                  {settings.app_name} — {settings.full_name}
                </p>
                <h2 className="text-lg sm:text-xl font-bold mt-0.5">{displayApplicantName}</h2>
                <p className="text-xs text-white/80 mt-0.5">
                  {displayPosition} · {displayUnit}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#064A45] border border-white/10 px-4 py-2.5 text-xs">
              <p className="text-white/75">Mekanisme Pendaftaran Aktif</p>
              <p className="mt-0.5 font-semibold text-[#F4E7B5]">
                {REGISTRATION_MODE_LABELS[settings.registration_mode]}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/15 text-xs">
            <div>
              <p className="text-white/70 text-[11px]">NIDN / NUPTK</p>
              <p className="font-semibold font-mono text-white truncate">
                {currentUser.employee_id || myCandidate?.nidn_or_nuptk || '-'}
              </p>
            </div>
            <div>
              <p className="text-white/70 text-[11px]">Instansi</p>
              <p className="font-semibold text-white truncate">
                {currentUser.institution || myCandidate?.institution || '-'}
              </p>
            </div>
            <div>
              <p className="text-white/70 text-[11px]">Fakultas / Unit</p>
              <p className="font-semibold text-white truncate">
                {currentUser.faculty || myCandidate?.faculty || '-'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-white/70 text-[11px]">No. Telepon / WA</p>
                <p className="font-semibold text-white truncate">
                  {currentUser.phone || myCandidate?.phone || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="shrink-0 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#F4E7B5] hover:bg-white/20"
              >
                Ubah Profil
              </button>
            </div>
          </div>
        </section>

        {/* Pending Invitation Card */}
        {myPendingInvitation && (
          <section className="rounded-2xl bg-[#F4E7B5]/55 border border-[#D6A928]/60 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#075B55] text-[#F4E7B5] flex items-center justify-center shrink-0">
                <MailCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#064A45]">
                  Undangan Resmi Calon Penguji Ditemukan
                </p>
                <p className="text-xs text-[#243331] mt-1 leading-relaxed">
                  Admin LPTK mengundang Anda atas nama{' '}
                  <strong>{myPendingInvitation.invited_name}</strong> dengan kode undangan{' '}
                  <strong className="font-mono">{myPendingInvitation.invitation_code}</strong>.
                  Klik tombol di samping untuk menerima undangan dan melengkapi berkas persyaratan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/pendaftaran')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
            >
              Terima Undangan &amp; Lengkapi Data
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        )}

        {/* My Registration Status Card */}
        <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#087F75]">Status Pendaftaran Saya</p>
              <h3 className="text-lg font-bold text-[#243331] mt-0.5">
                {myCandidate
                  ? ELIGIBILITY_LABELS[myCandidate.eligibility_status]
                  : 'Belum Mengisi Formulir Pendaftaran'}
              </h3>
            </div>
            {myCandidate && (
              <div className="flex flex-wrap items-center gap-2">
                <RegistrationSourceBadge source={myCandidate.registration_source} />
                <EligibilityBadge status={myCandidate.eligibility_status} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#075B55]">
                <ClipboardCheck className="w-4 h-4 text-[#087F75]" />
                Checklist Persyaratan
              </div>
              <p className="mt-2 text-2xl font-bold text-[#243331] tabular-nums">
                {checklistCompleted} / 11
              </p>
              <p className="mt-1 text-[11px] text-[#71817E]">
                Pernyataan kualifikasi wajib penguji
              </p>
            </div>

            <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#075B55]">
                <FilePlus2 className="w-4 h-4 text-[#087F75]" />
                Dokumen Pendukung
              </div>
              <p className="mt-2 text-2xl font-bold text-[#243331] tabular-nums">
                {myDocs.length} Berkas
              </p>
              <p className="mt-1 text-[11px] text-[#71817E]">
                {myDocs.filter((d) => d.verification_status === 'disetujui').length} disetujui verifikator
              </p>
            </div>

            <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#075B55]">
                <Clock className="w-4 h-4 text-[#087F75]" />
                {activeEvent ? 'Gelombang Berjalan' : 'Status Portal'}
              </div>
              {activeEvent && !countdown.expired ? (
                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-[#075B55]">{countdown.days}h</span>
                  <span className="text-xl font-bold text-[#075B55]">{countdown.hours}j</span>
                  <span className="text-xl font-bold text-[#075B55]">{countdown.minutes}m</span>
                </div>
              ) : (
                <p className="mt-2 text-sm font-bold text-[#243331]">
                  {settings.registration_open ? 'Pendaftaran Terbuka' : 'Pendaftaran Ditutup'}
                </p>
              )}
              <p className="mt-1 text-[11px] text-[#71817E] truncate">
                {activeEvent ? activeEvent.event_name : settings.institution_name}
              </p>
            </div>
          </div>

          {myCandidate?.verification_notes && (
            <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/45 p-3.5 text-xs text-[#064A45]">
              <strong>Catatan Verifikator:</strong> {myCandidate.verification_notes}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/pendaftaran')}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] px-6 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[#064A45] transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4 text-[#F4E7B5]" />
              {myCandidate ? 'Buka Formulir & Dokumen Saya' : 'Mulai Pendaftaran Calon Penguji'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/status-pendaftaran')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#087F75]/30 bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#075B55] hover:bg-[#F4F8F7] transition-colors whitespace-nowrap"
            >
              Lihat Status &amp; Bukti Pendaftaran
            </button>
          </div>
        </section>

        {/* Pengumuman & Panduan Alur Pendaftaran */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Megaphone className="w-4.5 h-4.5 text-[#087F75]" />
              <h3 className="text-base font-bold text-[#243331]">Pengumuman LPTK Terbaru</h3>
            </div>
            <div className="space-y-3">
              {announcements
                .filter((a) => a.is_active)
                .map((ann) => (
                  <div
                    key={ann.announcement_id}
                    className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4"
                  >
                    <p className="text-sm font-semibold text-[#243331]">{ann.title}</p>
                    <p className="mt-1 text-xs text-[#71817E] leading-relaxed">{ann.content}</p>
                    <p className="mt-2 text-[11px] text-[#71817E]">{formatDateId(ann.created_at)}</p>
                  </div>
                ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Info className="w-4.5 h-4.5 text-[#087F75]" />
              <h3 className="text-base font-bold text-[#243331]">
                Panduan Pendaftaran ({REGISTRATION_MODE_LABELS[settings.registration_mode]})
              </h3>
            </div>
            <p className="text-xs text-[#71817E] mb-3 leading-relaxed">
              {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
            </p>
            <ol className="space-y-3 text-xs text-[#243331] leading-relaxed">
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#087F75] text-white font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  {settings.registration_mode === 'undangan'
                    ? 'Masuk menggunakan email yang didaftarkan/diundang oleh Admin LPTK, lalu klaim undangan Anda pada menu Pendaftaran Saya.'
                    : 'Buka menu Pendaftaran Saya untuk mengisi formulir mandiri atau mengklaim undangan dari Admin LPTK.'}
                </span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#087F75] text-white font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Lengkapi biodata akademik (NIDN/NUPTK, Prodi, keahlian), centang 11 persyaratan wajib, dan unggah dokumen pendukung (PDF/JPG/PNG).
                </span>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#087F75] text-white font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  Ajukan pendaftaran untuk masuk ke antrean verifikasi Admin LPTK yang sama, lalu pantau hasil dan cetak tanda bukti pada menu <strong>Status Verifikasi</strong>.
                </span>
              </li>
            </ol>
          </section>
        </div>
      </div>
    );
  }

  // --- DASHBOARD PEMILIH ---
  if (currentUser.role === 'pemilih') {
    const myParticipation = activeEvent
      ? participations.find(
          (p) => p.event_id === activeEvent.event_id && p.voter_uid === currentUser.uid
        )
      : undefined;
    const myEligibility = activeEvent
      ? eventVoters.find(
          (ev) => ev.event_id === activeEvent.event_id && ev.voter_uid === currentUser.uid
        )
      : undefined;
    const linkedCandCount = activeEvent
      ? eventCandidates.filter((ec) => ec.event_id === activeEvent.event_id).length
      : eligibleCandidates.length;

    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-[#075B55] text-white p-5 sm:p-7 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <CandidateAvatar
                  name={currentUser.name}
                  photoUrl={currentUser.photo_url}
                  size="lg"
                  className="border-[#D6A928]"
                />
                <label
                  title="Unggah / ganti foto profil (JPG/PNG)"
                  className={`absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-[#D6A928] text-[#064A45] border-2 border-[#075B55] flex items-center justify-center shadow-sm transition-colors ${
                    uploadingPhoto ? 'opacity-75 cursor-wait' : 'cursor-pointer hover:bg-[#F4E7B5]'
                  }`}
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    disabled={uploadingPhoto}
                    onChange={handleQuickPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <p className="text-xs font-medium text-[#F4E7B5]">
                  {settings.app_name} — {settings.full_name}
                </p>
                <h2 className="text-lg sm:text-xl font-bold mt-0.5">{currentUser.name}</h2>
                <p className="text-xs text-white/80 mt-0.5">
                  {currentUser.position || 'Dosen'} ·{' '}
                  {currentUser.study_program || currentUser.faculty || currentUser.institution}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#064A45] border border-white/10 px-4 py-2.5 text-xs">
              <p className="text-white/75">Status Partisipasi Saat Ini</p>
              <p className="mt-0.5 font-semibold text-[#F4E7B5]">
                {myParticipation
                  ? 'Sudah Memberikan Rekomendasi'
                  : myEligibility?.eligibility_status === 'eligible'
                  ? 'Belum Memberikan Rekomendasi'
                  : 'Menunggu Penetapan Daftar Penilai'}
              </p>
            </div>
          </div>
        </section>

        {activeEvent ? (
          <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#71817E]">
                  <span>{activeEvent.event_number}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeEvent.period_label}</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#243331]">
                  {activeEvent.event_name}
                </h3>
              </div>
              <EventStatusBadge status={activeEvent.status} />
            </div>

            <p className="text-sm text-[#71817E] leading-relaxed">{activeEvent.description}</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#075B55]">
                  <Clock className="w-4 h-4 text-[#087F75]" />
                  Sisa Waktu Gelombang
                </div>
                {countdown.expired ? (
                  <p className="mt-2 text-sm font-bold text-[#243331]">Periode Berakhir</p>
                ) : (
                  <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                    <span className="text-xl font-bold text-[#075B55]">{countdown.days}h</span>
                    <span className="text-xl font-bold text-[#075B55]">{countdown.hours}j</span>
                    <span className="text-xl font-bold text-[#075B55]">{countdown.minutes}m</span>
                    <span className="text-sm font-semibold text-[#71817E]">{countdown.seconds}d</span>
                  </div>
                )}
                <p className="mt-1 text-[11px] text-[#71817E]">
                  Ditutup {formatDateTimeId(activeEvent.end_date)}
                </p>
              </div>

              <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#075B55]">
                  <Award className="w-4 h-4 text-[#087F75]" />
                  Calon Penguji Tersedia
                </div>
                <p className="mt-2 text-2xl font-bold text-[#243331] tabular-nums">
                  {linkedCandCount} Calon
                </p>
                <p className="mt-1 text-[11px] text-[#71817E]">
                  Maksimal {activeEvent.max_selections} pilihan rekomendasi
                </p>
              </div>

              <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/40 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#064A45]">
                  <ShieldCheck className="w-4 h-4 text-[#075B55]" />
                  Catatan Akademik
                </div>
                <p className="mt-1.5 text-xs text-[#243331] leading-relaxed">
                  Penetapan resmi penguji tetap menjadi kewenangan pimpinan berwenang LPTK Universitas Hamzanwadi.
                </p>
              </div>
            </div>

            {myParticipation ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-emerald-900">
                      Anda telah berhasil memberikan rekomendasi.
                    </p>
                    <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                      Nomor Bukti: <strong>{myParticipation.receipt_id}</strong> · Dikirim{' '}
                      {formatDateTimeId(myParticipation.submitted_at)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/participation')}
                  className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/50 whitespace-nowrap"
                >
                  Lihat Bukti Partisipasi
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/vote')}
                  disabled={activeEvent.status !== 'sedang_berlangsung'}
                  className="min-h-[48px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] px-6 py-3 text-sm font-bold text-white hover:bg-[#064A45] transition-colors shadow-sm disabled:opacity-50"
                >
                  <Vote className="w-5 h-5 text-[#F4E7B5]" />
                  MULAI MEMBERIKAN REKOMENDASI
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/candidates')}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#087F75]/30 bg-white px-5 py-2.5 text-sm font-semibold text-[#075B55] hover:bg-[#F4F8F7] transition-colors"
                >
                  Pelajari Profil Calon
                </button>
              </div>
            )}
          </section>
        ) : null}
      </div>
    );
  }

  // --- Aggregate metrics for Admin & Pimpinan ---
  const activeEventVoters = activeEvent
    ? eventVoters.filter((ev) => ev.event_id === activeEvent.event_id)
    : eventVoters;
  const participatedCount = activeEventVoters.filter(
    (ev) => ev.participation_status === 'sudah'
  ).length;
  const totalEventVoters = activeEventVoters.length || voterUsers.length;
  const participationPct = calculateParticipationRate(participatedCount, totalEventVoters);

  const activeBallots = activeEvent
    ? ballots.filter((b) => b.event_id === activeEvent.event_id)
    : ballots;
  const activeTally = activeEvent
    ? tallies.find((t) => t.event_id === activeEvent.event_id)
    : undefined;

  const activeCandIds = activeEvent
    ? eventCandidates
        .filter((ec) => ec.event_id === activeEvent.event_id)
        .map((ec) => ec.candidate_id)
    : undefined;

  const rankingData =
    activeBallots.length > 0
      ? computeCandidateRankings(candidates, activeBallots, activeCandIds)
      : (() => {
          const counts = activeTally?.candidate_counts || {};
          const totalSel = activeTally?.total_selections || 0;
          const pool = candidates.filter((c) =>
            activeCandIds
              ? activeCandIds.includes(c.candidate_id)
              : c.eligibility_status === 'memenuhi_syarat'
          );
          const rows = pool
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
            .map((r, i) => ({ ...r, rank: i + 1 }));
          return {
            rows,
            totalSelections: totalSel,
            totalBallots: activeTally?.total_ballots || 0,
          };
        })();

  const categoryChartData = [
    {
      name: 'Dosen',
      calon: candidates.filter((c) => c.candidate_type === 'dosen').length,
      memenuhiSyarat: candidates.filter(
        (c) => c.candidate_type === 'dosen' && c.eligibility_status === 'memenuhi_syarat'
      ).length,
      rekomendasi: rankingData.rows
        .filter((r) => r.candidate.candidate_type === 'dosen')
        .reduce((acc, r) => acc + r.votes, 0),
    },
    {
      name: 'Guru Pamong',
      calon: candidates.filter((c) => c.candidate_type === 'guru_pamong').length,
      memenuhiSyarat: candidates.filter(
        (c) => c.candidate_type === 'guru_pamong' && c.eligibility_status === 'memenuhi_syarat'
      ).length,
      rekomendasi: rankingData.rows
        .filter((r) => r.candidate.candidate_type === 'guru_pamong')
        .reduce((acc, r) => acc + r.votes, 0),
    },
  ];

  const sourceChartData = [
    { name: 'Mandiri', jumlah: mandiriCount, color: '#087F75' },
    { name: 'Undangan', jumlah: undanganCount, color: '#D6A928' },
    { name: 'Input Admin', jumlah: adminInputCount, color: '#075B55' },
  ];

  const verificationStatsData = [
    {
      name: 'Memenuhi Syarat',
      value: eligibleCandidates.length,
      color: '#087F75',
    },
    {
      name: 'Proses Verifikasi',
      value: unverifiedCandidates.length,
      color: '#D6A928',
    },
    {
      name: 'Tidak Memenuhi',
      value: candidates.filter((c) => c.eligibility_status === 'tidak_memenuhi_syarat').length,
      color: '#DC2626',
    },
  ].filter((d) => d.value > 0);

  // --- DASHBOARD PIMPINAN / PENGELOLA PPG ---
  if (currentUser.role === 'pimpinan') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-[#075B55] text-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <CandidateAvatar
                name={currentUser.name}
                photoUrl={currentUser.photo_url}
                size="md"
                className="border-[#D6A928]"
              />
              <label
                title="Unggah / ganti foto profil (JPG/PNG)"
                className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-md bg-[#D6A928] text-[#064A45] border-2 border-[#075B55] flex items-center justify-center shadow-sm transition-colors ${
                  uploadingPhoto ? 'opacity-75 cursor-wait' : 'cursor-pointer hover:bg-[#F4E7B5]'
                }`}
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Camera className="w-3 h-3" />
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  disabled={uploadingPhoto}
                  onChange={handleQuickPhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#F4E7B5]">
                {ROLE_LABELS[currentUser.role]} · {currentUser.institution}
              </p>
              <h2 className="text-base sm:text-lg font-bold">{currentUser.name}</h2>
              <p className="text-xs text-white/80">
                {currentUser.position || 'Koordinator / Pimpinan PPG'} ·{' '}
                {currentUser.study_program || currentUser.faculty || currentUser.institution}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="self-start sm:self-center rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-[#F4E7B5] hover:bg-white/20 whitespace-nowrap"
          >
            Ubah Profil
          </button>
        </section>

        <section className="rounded-2xl bg-[#F4E7B5]/55 border border-[#D6A928]/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#075B55] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#243331] leading-relaxed">
              <strong>Pemberitahuan Tata Kelola:</strong> Dashboard eksekutif menampilkan rekapitulasi pendaftar calon penguji (Jalur Mandiri, Undangan, dan Input Admin) serta status kelayakan administrasi. Penetapan resmi Penguji UKIN-UKPPPG tetap menjadi kewenangan Pimpinan / Koordinator PPG {currentUser.institution}.
            </p>
          </div>
          <span className="rounded-lg bg-white border border-[#D6A928]/50 px-3 py-1.5 text-xs font-bold text-[#064A45] whitespace-nowrap">
            {REGISTRATION_MODE_LABELS[settings.registration_mode]}
          </span>
        </section>

        {/* Executive KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Pendaftar Calon', value: candidates.length, icon: Users },
            { label: 'Jalur Mandiri / Undangan', value: `${mandiriCount} / ${undanganCount}`, icon: MailPlus },
            { label: 'Memenuhi Syarat', value: eligibleCandidates.length, icon: UserCheck },
            { label: 'Menunggu Verifikasi', value: unverifiedCandidates.length, icon: Clock },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-2xl bg-white border border-[#E3ECE9] p-4 sm:p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#71817E]">{stat.label}</span>
                  <div className="w-8 h-8 rounded-xl bg-[#F4F8F7] text-[#087F75] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <p className="mt-2.5 text-2xl font-bold text-[#243331] tabular-nums">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[#243331] mb-4">
              Pendaftar Berdasarkan Jalur Pendaftaran
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceChartData} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3ECE9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71817E' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#71817E' }} />
                  <Tooltip />
                  <Bar dataKey="jumlah" name="Jumlah Pendaftar" radius={[8, 8, 0, 0]}>
                    {sourceChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
            <h3 className="text-sm font-bold text-[#243331] mb-4">
              Distribusi Unsur Calon (Dosen vs Guru Pamong)
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="calon"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    <Cell fill="#087F75" />
                    <Cell fill="#D6A928" />
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Executive Candidate Eligibility Table */}
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[#E3ECE9] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#243331]">
              Rekapitulasi Calon Penguji ({activeEvent?.event_name || 'Gelombang Aktif'})
            </h3>
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="text-xs font-semibold text-[#087F75] hover:underline"
            >
              Unduh Laporan Resmi
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-4 py-3">No</th>
                  <th className="px-4 py-3">Nama Calon</th>
                  <th className="px-4 py-3">Unsur</th>
                  <th className="px-4 py-3">Jalur Daftar</th>
                  <th className="px-4 py-3">Instansi</th>
                  <th className="px-4 py-3 text-right">Status Verifikasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {candidates.slice(0, 10).map((c, idx) => (
                  <tr key={c.candidate_id} className="hover:bg-[#F4F8F7]/60">
                    <td className="px-4 py-3 tabular-nums text-xs text-[#71817E]">{idx + 1}</td>
                    <td className="px-4 py-3 font-medium text-[#243331]">
                      {formatCandidateFullName(c)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E]">
                      {c.candidate_type === 'dosen' ? 'Dosen' : 'Guru Pamong'}
                    </td>
                    <td className="px-4 py-3">
                      <RegistrationSourceBadge source={c.registration_source} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E]">{c.institution}</td>
                    <td className="px-4 py-3 text-right">
                      <EligibilityBadge status={c.eligibility_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // --- DASHBOARD ADMINISTRATOR & SUPER ADMIN ---
  const adminStats = [
    { label: 'Total Pengguna', value: users.length, icon: Users },
    { label: 'Total Calon Penguji', value: candidates.length, icon: Award },
    { label: 'Jalur Mandiri', value: mandiriCount, icon: FilePlus2 },
    { label: 'Jalur Undangan', value: undanganCount, icon: MailCheck },
    { label: 'Undangan Menunggu', value: pendingInvitationsCount, icon: MailPlus },
    { label: 'Memenuhi Syarat', value: eligibleCandidates.length, icon: CheckCircle2 },
    { label: 'Antrean Verifikasi', value: unverifiedCandidates.length, icon: Clock },
    { label: 'Gelombang Aktif', value: activeEventsList.length, icon: Activity },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Profile Greeting Bar */}
      <section className="rounded-2xl bg-[#075B55] text-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <CandidateAvatar
              name={currentUser.name}
              photoUrl={currentUser.photo_url}
              size="md"
              className="border-[#D6A928]"
            />
            <label
              title="Unggah / ganti foto profil (JPG/PNG)"
              className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-md bg-[#D6A928] text-[#064A45] border-2 border-[#075B55] flex items-center justify-center shadow-sm transition-colors ${
                uploadingPhoto ? 'opacity-75 cursor-wait' : 'cursor-pointer hover:bg-[#F4E7B5]'
              }`}
            >
              {uploadingPhoto ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Camera className="w-3 h-3" />
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                disabled={uploadingPhoto}
                onChange={handleQuickPhotoUpload}
                className="hidden"
              />
            </label>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-[#F4E7B5]">
              {ROLE_LABELS[currentUser.role]} · {currentUser.institution}
            </p>
            <h2 className="text-base sm:text-lg font-bold">{currentUser.name}</h2>
            <p className="text-xs text-white/80">
              {currentUser.position || 'Administrator / Verifikator'} ·{' '}
              {currentUser.study_program || currentUser.faculty || currentUser.institution}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="self-start sm:self-center rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-[#F4E7B5] hover:bg-white/20 whitespace-nowrap"
        >
          Ubah Profil
        </button>
      </section>

      {/* Active Registration Mode Bar */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F4F8F7] text-[#087F75] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#087F75]">
              Mekanisme Pendaftaran Berlaku: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
            </p>
            <p className="text-xs text-[#71817E] mt-0.5">
              {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/invitations')}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] whitespace-nowrap"
          >
            <MailPlus className="w-4 h-4" />
            Kelola Undangan
          </button>
          <button
            type="button"
            onClick={() => navigate('/verification')}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4 text-[#F4E7B5]" />
            Verifikasi Pendaftar ({unverifiedCandidates.length})
          </button>
        </div>
      </section>

      {/* 8 Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {adminStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#71817E]">{stat.label}</span>
                <div className="w-8 h-8 rounded-xl bg-[#F4F8F7] text-[#087F75] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#243331] tabular-nums">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
          <h3 className="text-sm font-bold text-[#243331] mb-4">Pendaftar per Jalur</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3ECE9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71817E' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#71817E' }} />
                <Tooltip />
                <Bar dataKey="jumlah" name="Pendaftar" radius={[8, 8, 0, 0]}>
                  {sourceChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
          <h3 className="text-sm font-bold text-[#243331] mb-4">
            Calon &amp; Kelayakan per Unsur
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3ECE9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71817E' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#71817E' }} />
                <Tooltip />
                <Bar dataKey="calon" name="Total Calon" fill="#075B55" radius={[6, 6, 0, 0]} />
                <Bar dataKey="memenuhiSyarat" name="Memenuhi Syarat" fill="#D6A928" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
          <h3 className="text-sm font-bold text-[#243331] mb-4">Statistik Verifikasi Calon</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={verificationStatsData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {verificationStatsData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ongoing Activity + Recent Audit/Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#243331]">Gelombang Pendaftaran Berlangsung</h3>
            <button
              type="button"
              onClick={() => navigate('/events')}
              className="text-xs font-semibold text-[#087F75] hover:underline"
            >
              Kelola Gelombang
            </button>
          </div>
          {activeEventsList.length === 0 ? (
            <p className="text-xs text-[#71817E] py-4">Tidak ada gelombang pendaftaran yang sedang aktif.</p>
          ) : (
            <div className="space-y-3">
              {activeEventsList.map((ev) => (
                <div
                  key={ev.event_id}
                  className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#243331]">{ev.event_name}</p>
                    <EventStatusBadge status={ev.status} />
                  </div>
                  <p className="text-xs text-[#71817E]">
                    Berakhir: {formatDateTimeId(ev.end_date)} · Periode {ev.period_label}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#087F75]" />
              <h3 className="text-sm font-bold text-[#243331]">Aktivitas Sistem Terbaru</h3>
            </div>
            {currentUser.role === 'super_admin' && (
              <button
                type="button"
                onClick={() => navigate('/audit-logs')}
                className="text-xs font-semibold text-[#087F75] hover:underline"
              >
                Lihat Semua
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.log_id}
                className="flex items-start justify-between gap-3 border-b border-[#E3ECE9] last:border-0 pb-2.5 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#243331] truncate">
                    {log.action.replace(/_/g, ' ')} — {log.actor_name || 'Sistem'}
                  </p>
                  <p className="text-xs text-[#71817E] line-clamp-1">{log.description}</p>
                </div>
                <span className="text-[11px] text-[#71817E] tabular-nums shrink-0">
                  {formatDateTimeId(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
