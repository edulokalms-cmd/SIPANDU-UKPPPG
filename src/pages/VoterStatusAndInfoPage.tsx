import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  FileText,
  Info,
  Loader2,
  MailCheck,
  Megaphone,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  UserCircle,
  XCircle,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { EmptyState } from '../components/EmptyState';
import {
  EligibilityBadge,
  EventStatusBadge,
  RegistrationSourceBadge,
} from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import { APP_LOGO_IMAGE } from '../data/demoData';
import {
  CANDIDATE_REQUIREMENTS_SPEC,
  CANDIDATE_TYPE_LABELS,
  formatCandidateFullName,
  formatDateId,
  formatDateTimeId,
  REGISTRATION_MODE_DESCRIPTIONS,
  REGISTRATION_MODE_LABELS,
  REGISTRATION_SOURCE_LABELS,
  ROLE_LABELS,
  splitAcademicTitles,
} from '../utils/formatters';

export const RegistrationStatusPage: React.FC = () => {
  const { currentUser, candidates, documents, invitations, settings } = useAppData();
  const navigate = useNavigate();

  const myEmail = currentUser?.email?.toLowerCase() || '';

  const pendingInvitation = useMemo(
    () =>
      invitations.find(
        (inv) => inv.invited_email.toLowerCase() === myEmail && inv.status === 'pending'
      ),
    [invitations, myEmail]
  );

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

  const myDocuments = useMemo(
    () =>
      myCandidate
        ? documents.filter((d) => d.candidate_id === myCandidate.candidate_id)
        : [],
    [documents, myCandidate]
  );

  if (!currentUser) return null;

  const checklistValues = myCandidate ? Object.values(myCandidate.checklist || {}) : [];
  const checklistOkCount = checklistValues.filter(Boolean).length;
  const approvedDocsCount = myDocuments.filter((d) => d.verification_status === 'disetujui').length;

  const step1Done = true;
  const step2Done = Boolean(myCandidate && myCandidate.nidn_or_nuptk && checklistOkCount >= 1);
  const step3Done = myDocuments.length > 0;
  const step4Done = Boolean(
    myCandidate &&
      ['menunggu_verifikasi', 'dalam_pemeriksaan', 'memenuhi_syarat', 'tidak_memenuhi_syarat', 'perlu_perbaikan'].includes(
        myCandidate.eligibility_status
      )
  );
  const step5Done = Boolean(
    myCandidate &&
      (myCandidate.eligibility_status === 'memenuhi_syarat' ||
        myCandidate.eligibility_status === 'tidak_memenuhi_syarat')
  );

  const steps = [
    { label: 'Aktivasi Akun', desc: 'Akun terverifikasi di portal LPTK', done: step1Done },
    { label: 'Biodata & Checklist', desc: `${checklistOkCount}/11 persyaratan terisi`, done: step2Done },
    { label: 'Unggah Dokumen', desc: `${myDocuments.length} berkas diunggah`, done: step3Done },
    { label: 'Verifikasi Admin', desc: 'Pemeriksaan tim verifikator PPG', done: step4Done },
    { label: 'Penetapan Kelayakan', desc: 'Status akhir administrasi calon', done: step5Done },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">Status Verifikasi &amp; Bukti Pendaftaran</h2>
          <p className="text-xs text-[#71817E]">
            Pantau progres pemeriksaan berkas, catatan verifikator, dan cetak tanda bukti pendaftaran calon penguji.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myCandidate && (
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-4 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Cetak Bukti Pendaftaran
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/pendaftaran')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
          >
            {myCandidate ? 'Buka Formulir Pendaftaran' : 'Mulai Daftar Sekarang'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Mechanism Banner */}
      <div className="rounded-2xl bg-[#F4F8F7] border border-[#E3ECE9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4.5 h-4.5 text-[#087F75] shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold text-[#075B55]">
              Mekanisme Pendaftaran Aktif: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
            </p>
            <p className="text-[#71817E] mt-0.5">
              {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
            </p>
          </div>
        </div>
        {myCandidate?.registration_source && (
          <RegistrationSourceBadge source={myCandidate.registration_source} />
        )}
      </div>

      {!myCandidate ? (
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-sm space-y-4">
          {pendingInvitation ? (
            <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-[#075B55] shrink-0 mt-0.5" />
                <div className="text-xs text-[#243331]">
                  <p className="font-bold text-[#064A45]">
                    Undangan Ditemukan untuk {pendingInvitation.invited_name}
                  </p>
                  <p className="mt-1">
                    Kode Undangan: <strong className="font-mono">{pendingInvitation.invitation_code}</strong> · Unsur{' '}
                    {CANDIDATE_TYPE_LABELS[pendingInvitation.candidate_type]}. Silakan buka formulir pendaftaran untuk menerima undangan dan melengkapi dokumen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pendaftaran')}
                className="min-h-[40px] rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
              >
                Terima &amp; Lengkapi Data
              </button>
            </div>
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="Anda belum mengajukan formulir calon penguji"
              description="Lengkapi biodata akademik, checklist 11 persyaratan wajib, dan unggah dokumen pendukung melalui menu Pendaftaran Saya."
              actionLabel="Isi Formulir Pendaftaran"
              onAction={() => navigate('/pendaftaran')}
            />
          )}
        </div>
      ) : (
        <>
          {/* Step-by-Step Timeline */}
          <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#243331]">Alur &amp; Progres Verifikasi</h3>
              <EligibilityBadge status={myCandidate.eligibility_status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {steps.map((st, idx) => (
                <div
                  key={st.label}
                  className={`rounded-xl border p-3 ${
                    st.done
                      ? 'border-[#087F75]/35 bg-[#F4F8F7]'
                      : 'border-[#E3ECE9] bg-white opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center tabular-nums ${
                        st.done ? 'bg-[#087F75] text-white' : 'bg-[#E3ECE9] text-[#71817E]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    {st.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#087F75]" />
                    ) : (
                      <Clock className="w-4 h-4 text-[#71817E]" />
                    )}
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#243331]">{st.label}</p>
                  <p className="mt-0.5 text-[11px] text-[#71817E]">{st.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Decision Alert / Verifier Notes */}
          {myCandidate.eligibility_status === 'perlu_perbaikan' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950">
                  <p className="font-bold">Berkas Memerlukan Perbaikan</p>
                  <p className="mt-1">
                    {myCandidate.verification_notes ||
                      'Tim verifikator meminta pembaruan pada data atau dokumen persyaratan Anda.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/pendaftaran')}
                className="min-h-[40px] rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
              >
                Perbaiki Sekarang
              </button>
            </div>
          )}

          {myCandidate.eligibility_status === 'tidak_memenuhi_syarat' && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 no-print">
              <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-xs text-red-900">
                <p className="font-bold">Status: Tidak Memenuhi Syarat</p>
                <p className="mt-1">
                  {myCandidate.verification_notes ||
                    'Berdasarkan hasil pemeriksaan verifikator, pendaftaran belum memenuhi seluruh ketentuan wajib.'}
                </p>
              </div>
            </div>
          )}

          {myCandidate.verification_notes &&
            myCandidate.eligibility_status !== 'perlu_perbaikan' &&
            myCandidate.eligibility_status !== 'tidak_memenuhi_syarat' && (
              <div className="rounded-2xl bg-[#F4E7B5]/40 border border-[#D6A928]/40 p-4 flex items-start gap-2.5 text-xs text-[#064A45] no-print">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#075B55]" />
                <div>
                  <p className="font-bold">Catatan Verifikator PPG</p>
                  <p className="mt-0.5 text-[#243331]">{myCandidate.verification_notes}</p>
                </div>
              </div>
            )}

          {/* Printable Bukti Pendaftaran Card */}
          <section className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
            <div className="bg-[#075B55] text-white px-6 py-4 border-b-4 border-[#D6A928] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={APP_LOGO_IMAGE}
                  alt="Logo Universitas Hamzanwadi"
                  className="w-11 h-11 rounded-xl bg-white object-contain p-0.5 shrink-0"
                />
                <div>
                  <p className="text-[11px] font-semibold text-[#F4E7B5] uppercase tracking-wider">
                    {settings.institution_name}
                  </p>
                  <h3 className="text-sm sm:text-base font-bold">
                    Tanda Bukti Pendaftaran Calon Penguji UKIN-UKPPPG
                  </h3>
                </div>
              </div>
              <div className="hidden sm:block text-right text-xs">
                <p className="text-white/75">ID Pendaftaran</p>
                <p className="font-mono font-bold text-[#F4E7B5]">{myCandidate.candidate_id}</p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs bg-[#F4F8F7] rounded-xl border border-[#E3ECE9] p-4">
                <div>
                  <p className="text-[#71817E]">Nama Lengkap &amp; Gelar</p>
                  <p className="font-bold text-[#243331] mt-0.5">
                    {formatCandidateFullName(myCandidate)}
                  </p>
                </div>
                <div>
                  <p className="text-[#71817E]">NIDN / NIDK / NUPTK</p>
                  <p className="font-mono font-semibold text-[#243331] mt-0.5">
                    {myCandidate.nidn_or_nuptk || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[#71817E]">Unsur Calon</p>
                  <p className="font-semibold text-[#243331] mt-0.5">
                    {CANDIDATE_TYPE_LABELS[myCandidate.candidate_type]}
                  </p>
                </div>
                <div>
                  <p className="text-[#71817E]">Instansi / Prodi</p>
                  <p className="font-semibold text-[#243331] mt-0.5">
                    {myCandidate.institution} · {myCandidate.study_program || myCandidate.faculty || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[#71817E]">Jalur Pendaftaran</p>
                  <p className="font-semibold text-[#075B55] mt-0.5">
                    {REGISTRATION_SOURCE_LABELS[myCandidate.registration_source || 'mandiri']}
                  </p>
                </div>
                <div>
                  <p className="text-[#71817E]">Waktu Pengajuan</p>
                  <p className="font-semibold text-[#243331] tabular-nums mt-0.5">
                    {myCandidate.submitted_at
                      ? formatDateTimeId(myCandidate.submitted_at)
                      : `Draft (${formatDateTimeId(myCandidate.updated_at)})`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E3ECE9] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#243331]">
                      Ringkasan Checklist Persyaratan
                    </p>
                    <span className="text-xs font-bold text-[#087F75] tabular-nums">
                      {checklistOkCount} / 11
                    </span>
                  </div>
                  <p className="text-xs text-[#71817E]">
                    Seluruh butir pernyataan persyaratan wajib untuk unsur{' '}
                    {CANDIDATE_TYPE_LABELS[myCandidate.candidate_type]} tercatat dalam sistem.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E3ECE9] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#243331]">Status Pemeriksaan Dokumen</p>
                    <span className="text-xs font-bold text-[#087F75] tabular-nums">
                      {approvedDocsCount} / {myDocuments.length} Disetujui
                    </span>
                  </div>
                  <p className="text-xs text-[#71817E]">
                    Dokumen pendukung diperiksa secara berkala oleh Admin / Verifikator LPTK.
                  </p>
                </div>
              </div>

              {/* Document List Summary */}
              <div>
                <h4 className="text-xs font-bold text-[#243331] mb-2.5 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#087F75]" />
                  Daftar Dokumen Terunggah ({myDocuments.length})
                </h4>
                {myDocuments.length === 0 ? (
                  <p className="text-xs text-[#71817E]">Belum ada dokumen pendukung yang diunggah.</p>
                ) : (
                  <div className="space-y-2">
                    {myDocuments.map((d) => (
                      <div
                        key={d.document_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3ECE9] px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-[#087F75] shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#243331] truncate">{d.document_type}</p>
                            <p className="text-[11px] text-[#71817E] truncate">{d.file_name}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {d.verification_notes && (
                            <span className="text-[11px] text-[#71817E] hidden sm:inline">
                              {d.verification_notes}
                            </span>
                          )}
                          <span
                            className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              d.verification_status === 'disetujui'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : d.verification_status === 'perlu_perbaikan'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : d.verification_status === 'ditolak'
                                ? 'bg-red-50 text-red-800 border-red-200'
                                : 'bg-[#F4F8F7] text-[#075B55] border-[#E3ECE9]'
                            }`}
                          >
                            {d.verification_status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#F4E7B5]/45 border border-[#D6A928]/40 p-3.5 text-xs text-[#064A45]">
                Dokumen ini adalah bukti pengajuan pendaftaran calon penguji pada portal{' '}
                {settings.institution_name}. Penetapan resmi Penguji UKIN-UKPPPG tetap menjadi
                kewenangan pimpinan atau pejabat yang berwenang.
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export const VotingInfoPage: React.FC = () => {
  const { events, announcements, settings } = useAppData();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#243331]">
          Informasi Gelombang, Mekanisme &amp; Persyaratan Calon Penguji
        </h2>
        <p className="text-xs text-[#71817E]">
          Ketentuan pendaftaran, mekanisme penerimaan yang sedang berlaku, jadwal gelombang, serta pengumuman resmi LPTK.
        </p>
      </div>

      {/* Active Mechanism Overview */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4.5 h-4.5 text-[#087F75]" />
            <h3 className="text-sm font-bold text-[#243331]">
              Mekanisme Pendaftaran Saat Ini: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
            </h3>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              settings.registration_open
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {settings.registration_open ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
          </span>
        </div>
        <p className="text-xs text-[#71817E] leading-relaxed">
          {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {(['terbuka', 'undangan', 'kombinasi'] as const).map((mode) => {
            const active = settings.registration_mode === mode;
            return (
              <div
                key={mode}
                className={`rounded-xl border p-3.5 text-xs ${
                  active
                    ? 'border-[#087F75] bg-[#F4F8F7]'
                    : 'border-[#E3ECE9] bg-white opacity-80'
                }`}
              >
                <p className="font-bold text-[#243331]">{REGISTRATION_MODE_LABELS[mode]}</p>
                <p className="text-[#71817E] mt-1 leading-relaxed">
                  {REGISTRATION_MODE_DESCRIPTIONS[mode]}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 11 Persyaratan Ringkas */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-[#243331]">
          11 Persyaratan Administrasi &amp; Kualifikasi Calon Penguji
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {CANDIDATE_REQUIREMENTS_SPEC.map((req, idx) => (
            <div
              key={req.key}
              className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3 text-xs space-y-1"
            >
              <p className="font-bold text-[#075B55] tabular-nums">
                {idx + 1}. Unsur Dosen: {req.dosenLabel}
              </p>
              <p className="text-[#71817E]">Unsur Guru Pamong: {req.pamongLabel}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Gelombang */}
      <div className="space-y-4">
        {events.map((ev) => (
          <div
            key={ev.event_id}
            className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs text-[#71817E]">
                  {ev.event_number} · {ev.period_label}
                </p>
                <h3 className="text-base font-bold text-[#243331] mt-0.5">{ev.event_name}</h3>
              </div>
              <EventStatusBadge status={ev.status} />
            </div>
            <p className="text-xs text-[#71817E] leading-relaxed">{ev.description}</p>
            <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5 text-xs space-y-1">
              <p>
                <strong>Jadwal Gelombang:</strong> {formatDateTimeId(ev.start_date)} s.d.{' '}
                {formatDateTimeId(ev.end_date)}
              </p>
              <p className="whitespace-pre-line text-[#71817E] pt-1">{ev.voting_rules}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Pengumuman */}
      <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Megaphone className="w-4.5 h-4.5 text-[#087F75]" />
          <h3 className="text-sm font-bold text-[#243331]">Pengumuman Resmi LPTK</h3>
        </div>
        {announcements.map((ann) => (
          <div key={ann.announcement_id} className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5">
            <p className="text-xs font-bold text-[#243331]">{ann.title}</p>
            <p className="text-xs text-[#71817E] mt-1 leading-relaxed">{ann.content}</p>
            <p className="text-[11px] text-[#71817E] mt-1.5">{formatDateId(ann.created_at)}</p>
          </div>
        ))}
      </section>
    </div>
  );
};

export const ParticipationStatusPage: React.FC = () => {
  const { currentUser, participations, events } = useAppData();
  if (!currentUser) return null;

  const myParts = participations.filter((p) => p.voter_uid === currentUser.uid);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#243331]">Status &amp; Bukti Partisipasi Saya</h2>
        <p className="text-xs text-[#71817E]">
          Catatan resmi partisipasi Anda pada gelombang seleksi atau evaluasi yang diikuti.
        </p>
      </div>

      {myParts.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Belum ada riwayat partisipasi"
          description="Riwayat tanda terima akan tampil setelah Anda menyelesaikan pengisian pada gelombang aktif."
        />
      ) : (
        <div className="space-y-3">
          {myParts.map((p) => {
            const ev = events.find((e) => e.event_id === p.event_id);
            return (
              <div
                key={p.participation_id}
                className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#243331]">
                      {ev?.event_name || p.event_id}
                    </p>
                    <p className="text-xs text-emerald-800 font-medium mt-0.5">
                      Partisipasi tercatat dalam sistem.
                    </p>
                    <p className="text-xs text-[#71817E] tabular-nums mt-1">
                      Dikirim pada {formatDateTimeId(p.submitted_at)}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] px-4 py-2.5 text-xs">
                  <p className="text-[#71817E]">Nomor Bukti</p>
                  <p className="font-mono font-bold text-[#075B55] mt-0.5">{p.receipt_id}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ProfilePage: React.FC = () => {
  const { currentUser, candidates, invitations, updateMyProfile, uploadMyProfilePhoto } = useAppData();
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoProgress, setPhotoProgress] = useState<{ percent: number; label: string } | null>(null);

  const myInvitation = useMemo(() => {
    if (!currentUser) return undefined;
    const emailLower = currentUser.email.toLowerCase();
    return invitations.find(
      (i) =>
        i.status !== 'revoked' &&
        (i.claimed_by_uid === currentUser.uid || i.invited_email.toLowerCase() === emailLower)
    );
  }, [invitations, currentUser]);

  const myCandidate = useMemo(() => {
    if (!currentUser) return undefined;
    return (
      candidates.find((c) => c.applicant_uid === currentUser.uid) ||
      (myInvitation?.candidate_id
        ? candidates.find((c) => c.candidate_id === myInvitation.candidate_id)
        : undefined)
    );
  }, [candidates, currentUser, myInvitation]);

  const isCandidateLocked =
    myCandidate?.eligibility_status === 'memenuhi_syarat' ||
    myCandidate?.eligibility_status === 'tidak_memenuhi_syarat' ||
    myCandidate?.eligibility_status === 'dalam_pemeriksaan';

  const [form, setForm] = useState({
    name: currentUser?.name || '',
    front_title: '',
    academic_title: '',
    employee_id: currentUser?.employee_id || '',
    institution: currentUser?.institution || 'Universitas Hamzanwadi',
    phone: currentUser?.phone || '',
    faculty: currentUser?.faculty || '',
    study_program: currentUser?.study_program || '',
    position: currentUser?.position || '',
  });
  const [hydratedProfileKey, setHydratedProfileKey] = useState('');

  const { showToast } = useToast();

  const currentProfileValues = useMemo(() => {
    if (!currentUser) return null;
    const titles = myCandidate
      ? splitAcademicTitles(myCandidate.front_title, myCandidate.academic_title)
      : { frontTitle: '', backTitle: '' };
    return {
      name: currentUser.name || myCandidate?.name || '',
      front_title: titles.frontTitle,
      academic_title: titles.backTitle,
      employee_id: currentUser.employee_id || myCandidate?.nidn_or_nuptk || '',
      institution: currentUser.institution || myCandidate?.institution || 'Universitas Hamzanwadi',
      phone: currentUser.phone || myCandidate?.phone || '',
      faculty: currentUser.faculty || myCandidate?.faculty || '',
      study_program: currentUser.study_program || myCandidate?.study_program || '',
      position: currentUser.position || myCandidate?.academic_rank || '',
    };
  }, [
    currentUser?.name,
    currentUser?.employee_id,
    currentUser?.institution,
    currentUser?.phone,
    currentUser?.faculty,
    currentUser?.study_program,
    currentUser?.position,
    myCandidate?.candidate_id,
    myCandidate?.name,
    myCandidate?.front_title,
    myCandidate?.academic_title,
    myCandidate?.nidn_or_nuptk,
    myCandidate?.institution,
    myCandidate?.phone,
    myCandidate?.faculty,
    myCandidate?.study_program,
    myCandidate?.academic_rank,
    myCandidate?.updated_at,
  ]);

  const profileSig = useMemo(
    () =>
      currentProfileValues
        ? JSON.stringify({
            ...currentProfileValues,
            candId: myCandidate?.candidate_id || '',
            candUpdatedAt: myCandidate?.updated_at || '',
          })
        : '',
    [currentProfileValues, myCandidate?.candidate_id, myCandidate?.updated_at]
  );

  useEffect(() => {
    if (!currentUser || !currentProfileValues) return;
    const nextKey = `${currentUser.uid}:${profileSig}`;
    if (hydratedProfileKey === nextKey) return;
    setHydratedProfileKey(nextKey);

    try {
      const raw = window.localStorage.getItem(`sipandu_ukin_profile_unsaved_${currentUser.uid}`);
      if (raw) {
        const cached = JSON.parse(raw) as { form?: typeof form; baseSig?: string };
        if (cached?.form && cached.baseSig === profileSig) {
          setForm({
            name: cached.form.name || '',
            front_title: cached.form.front_title || '',
            academic_title: cached.form.academic_title || '',
            employee_id: cached.form.employee_id || '',
            institution: cached.form.institution || 'Universitas Hamzanwadi',
            phone: cached.form.phone || '',
            faculty: cached.form.faculty || '',
            study_program: cached.form.study_program || '',
            position: cached.form.position || '',
          });
          return;
        }
      }
    } catch {
      // Ignore corrupted cache
    }

    setForm(currentProfileValues);
  }, [currentUser, currentProfileValues, profileSig, hydratedProfileKey]);

  useEffect(() => {
    if (!currentUser || !hydratedProfileKey || !currentProfileValues) return;
    const formSig = JSON.stringify(form);
    const baseFormSig = JSON.stringify(currentProfileValues);
    const cacheKey = `sipandu_ukin_profile_unsaved_${currentUser.uid}`;
    try {
      if (formSig !== baseFormSig) {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({
            form,
            baseSig: profileSig,
          })
        );
      } else {
        window.localStorage.removeItem(cacheKey);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [currentUser, form, currentProfileValues, profileSig, hydratedProfileKey]);

  if (!currentUser) return null;

  const displayProfileName = myCandidate
    ? formatCandidateFullName({
        name: currentUser.name || myCandidate.name,
        front_title: myCandidate.front_title,
        academic_title: myCandidate.academic_title,
      })
    : currentUser.name;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      showToast('Validasi gagal', 'error', 'Nama lengkap minimal 2 karakter.');
      return;
    }
    setSaving(true);
    try {
      await updateMyProfile({
        name: form.name.trim(),
        ...(myCandidate && !isCandidateLocked
          ? {
              front_title: form.front_title.trim(),
              academic_title: form.academic_title.trim(),
            }
          : {}),
        employee_id: form.employee_id.trim(),
        institution: form.institution.trim() || 'Universitas Hamzanwadi',
        phone: form.phone.trim(),
        faculty: form.faculty.trim(),
        study_program: form.study_program.trim(),
        position: form.position.trim(),
      });
      try {
        window.localStorage.removeItem(`sipandu_ukin_profile_unsaved_${currentUser.uid}`);
      } catch {
        // ignore
      }
    } catch (err) {
      showToast('Gagal memperbarui profil', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setPhotoProgress({ percent: 10, label: 'Menyiapkan foto...' });
    try {
      await uploadMyProfilePhoto(file, (info) => setPhotoProgress(info));
      window.setTimeout(() => setPhotoProgress(null), 1200);
    } catch (err) {
      setPhotoProgress(null);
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

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    try {
      await updateMyProfile({ photo_url: '' });
    } catch (err) {
      showToast('Gagal menghapus foto profil', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <CandidateAvatar
                name={currentUser.name}
                photoUrl={currentUser.photo_url || myCandidate?.photo_url}
                size="xl"
              />
              <label
                title="Unggah foto profil (JPG/PNG)"
                className={`absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#087F75] text-white border-2 border-white flex items-center justify-center shadow-sm transition-colors ${
                  uploadingPhoto ? 'opacity-75 cursor-wait' : 'cursor-pointer hover:bg-[#064A45]'
                }`}
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  disabled={uploadingPhoto}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#243331]">{displayProfileName}</h2>
              <p className="text-xs text-[#71817E]">{currentUser.email}</p>
              <p className="text-xs font-semibold text-[#087F75] mt-1">
                {ROLE_LABELS[currentUser.role]} · {currentUser.institution}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#087F75]/35 bg-[#F4F8F7] px-3.5 py-2 text-xs font-semibold text-[#075B55] transition-colors ${
                uploadingPhoto ? 'opacity-70 cursor-wait' : 'cursor-pointer hover:bg-[#087F75]/10'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah / Ganti Foto'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                disabled={uploadingPhoto}
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </label>
            {currentUser.photo_url && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={handleRemovePhoto}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {photoProgress && (
          <div className="rounded-xl border border-[#087F75]/25 bg-[#F4F8F7] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#075B55]">{photoProgress.label}</span>
              <span className="font-bold tabular-nums text-[#087F75]">{photoProgress.percent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E3ECE9] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#087F75] transition-all duration-300"
                style={{ width: `${photoProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        <p className="text-[11px] text-[#71817E] leading-relaxed">
          Foto profil otomatis terbaca saat masuk menggunakan akun Google. Jika mendaftar dengan email atau ingin memakai foto resmi tersendiri, unggah berkas JPG/PNG (maks. 5 MB) — foto akan langsung diperbarui di Beranda, sidebar, dan formulir pendaftaran.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4"
      >
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[#243331]">
            <UserCircle className="w-4.5 h-4.5 text-[#087F75]" />
            Perbarui Informasi Profil Akun
          </div>
          <p className="text-xs text-[#71817E] mt-1">
            {isCandidateLocked
              ? 'Biodata pendaftaran Anda sedang dalam pemeriksaan/terverifikasi. Perubahan di sini memperbarui profil akun Anda.'
              : 'Perubahan data profil akan otomatis disinkronkan dua arah dengan Beranda dan biodata Pendaftaran Saya.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {myCandidate ? (
            <>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Nama Lengkap (Tanpa Gelar)</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gelar Akademik Depan</label>
                <input
                  type="text"
                  disabled={isCandidateLocked}
                  placeholder="Contoh: Prof., Dr., H."
                  value={form.front_title}
                  onChange={(e) => setForm({ ...form, front_title: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gelar Akademik Belakang</label>
                <input
                  type="text"
                  disabled={isCandidateLocked}
                  placeholder="Contoh: S.Pd., M.Pd., Ph.D."
                  value={form.academic_title}
                  onChange={(e) => setForm({ ...form, academic_title: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Lengkap &amp; Gelar</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">NIDN / NIDK / NUPTK / NIP</label>
            <input
              type="text"
              value={form.employee_id}
              onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Asal Perguruan Tinggi / Sekolah</label>
            <input
              type="text"
              value={form.institution}
              onChange={(e) => setForm({ ...form, institution: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nomor Telepon / WA</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Fakultas / Unit / Sekolah</label>
            <input
              type="text"
              value={form.faculty}
              onChange={(e) => setForm({ ...form, faculty: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Program Studi / Bidang</label>
            <input
              type="text"
              value={form.study_program}
              onChange={(e) => setForm({ ...form, study_program: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
            />
          </div>
          <div className={myCandidate ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-semibold mb-1">Jabatan Akademik / Fungsional</label>
            <input
              type="text"
              value={form.position}
              onChange={(e) => setForm({ ...form, position: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  );
};
