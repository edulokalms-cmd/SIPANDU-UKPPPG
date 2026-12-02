import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  MailCheck,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { EmptyState } from '../components/EmptyState';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { EligibilityBadge, InvitationStatusBadge, RegistrationSourceBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import type {
  Candidate,
  CandidateChecklist,
  CandidateDocument,
  CandidateType,
} from '../types';
import {
  CANDIDATE_REQUIREMENTS_SPEC,
  formatCandidateFullName,
  formatDateTimeId,
  generateSafeId,
  isChecklistComplete,
  REGISTRATION_MODE_DESCRIPTIONS,
  REGISTRATION_MODE_LABELS,
  splitAcademicTitles,
} from '../utils/formatters';

const DEFAULT_CHECKLIST: CandidateChecklist = {
  wni: true,
  aktif_ppg: true,
  izin_pimpinan: false,
  pakta_integritas: false,
  identitas_pendidik: true,
  pendidikan_minimal: true,
  jabatan_atau_pengalaman_pamong: true,
  sertifikat_pendidik_linier: false,
  pengalaman_mengajar_5th: true,
  melek_digital: true,
  internet_stabil: true,
};

const DOC_TYPES = [
  'Surat Izin Pimpinan (Dekan/Direktur/Kepala Sekolah)',
  'Pakta Integritas Penguji UKIN',
  'Ijazah Pendidikan Terakhir',
  'Sertifikat Pendidik Linier',
  'SK Jabatan Akademik / Guru Pamong',
  'SK Pengalaman Mengajar Minimal 5 Tahun',
];

export const RegistrationPortalPage: React.FC = () => {
  const {
    currentUser,
    isDemoMode,
    dataLoading,
    settings,
    candidates,
    documents,
    invitations,
    events,
    claimInvitation,
    submitMyApplication,
    uploadApplicantDocument,
    deleteApplicantDocument,
    uploadMyProfilePhoto,
  } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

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

  const activeWave = useMemo(
    () => events.find((e) => e.status === 'sedang_berlangsung') || events[0],
    [events]
  );

  const [draftCandidateId] = useState(() => generateSafeId('cand'));
  const targetCandidateId = myCandidate?.candidate_id || draftCandidateId;

  const myDocs = useMemo(
    () => documents.filter((d) => d.candidate_id === targetCandidateId),
    [documents, targetCandidateId]
  );

  const [form, setForm] = useState({
    name: '',
    front_title: '',
    academic_title: '',
    candidate_type: 'dosen' as CandidateType,
    institution: 'Universitas Hamzanwadi',
    faculty: 'Fakultas Ilmu Pendidikan',
    study_program: '',
    academic_rank: 'Lektor',
    education: 'S2',
    nidn_or_nuptk: '',
    email: '',
    phone: '',
    expertise: '',
    teaching_experience: 5,
    mentor_experience: 1,
    ppg_involvement: true,
    certification: '',
    linearity: true,
  });
  const [checklist, setChecklist] = useState<CandidateChecklist>(DEFAULT_CHECKLIST);
  const [docType, setDocType] = useState(DOC_TYPES[0]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; label: string } | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<{ fileName: string; docType: string; at: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<CandidateDocument | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const hydratedKeyRef = useRef<string>('');
  const lastHydratedSnapshotRef = useRef<string>('');
  const activeMetaRef = useRef<{ uid: string; profileSig: string; candUpdatedAt: string }>({
    uid: '',
    profileSig: '',
    candUpdatedAt: '',
  });

  useEffect(() => {
    const profileSig = currentUser
      ? [
          currentUser.name || '',
          currentUser.institution || '',
          currentUser.faculty || '',
          currentUser.study_program || '',
          currentUser.position || '',
          currentUser.employee_id || '',
          currentUser.phone || '',
        ].join('|')
      : '';

    const candSig = myCandidate
      ? [
          myCandidate.candidate_id,
          myCandidate.updated_at || '',
          myCandidate.eligibility_status,
          myCandidate.name || '',
          myCandidate.front_title || '',
          myCandidate.academic_title || '',
          myCandidate.institution || '',
          myCandidate.faculty || '',
          myCandidate.study_program || '',
          myCandidate.academic_rank || '',
          myCandidate.nidn_or_nuptk || '',
          myCandidate.phone || '',
        ].join('|')
      : '';

    const hydrationKey = myCandidate
      ? `cand:${candSig}`
      : myInvitation
        ? `inv:${myInvitation.invitation_id}:${myInvitation.status}:${profileSig}`
        : currentUser
          ? `user:${currentUser.uid}:${profileSig}`
          : '';

    if (!hydrationKey || hydratedKeyRef.current === hydrationKey) return;
    hydratedKeyRef.current = hydrationKey;

    const candUpdatedAt = myCandidate?.updated_at || '';
    activeMetaRef.current = {
      uid: currentUser?.uid || '',
      profileSig,
      candUpdatedAt,
    };

    // Check if there are unsaved local edits matching the same profile & candidate revision
    if (currentUser?.uid) {
      try {
        const raw = window.localStorage.getItem(`sipandu_ukin_reg_unsaved_${currentUser.uid}`);
        if (raw) {
          const cached = JSON.parse(raw) as {
            form?: typeof form;
            checklist?: CandidateChecklist;
            profileSig?: string;
            candUpdatedAt?: string;
          };
          if (
            cached?.form &&
            cached?.checklist &&
            cached.profileSig === profileSig &&
            cached.candUpdatedAt === candUpdatedAt
          ) {
            lastHydratedSnapshotRef.current = JSON.stringify({
              form: cached.form,
              checklist: cached.checklist,
            });
            setForm(cached.form);
            setChecklist(cached.checklist);
            return;
          }
        }
      } catch {
        // Ignore corrupted cache
      }
    }

    let nextForm = form;
    let nextChecklist = checklist;

    if (myCandidate) {
      const { frontTitle, backTitle } = splitAcademicTitles(
        myCandidate.front_title,
        myCandidate.academic_title
      );
      nextForm = {
        name: myCandidate.name,
        front_title: frontTitle,
        academic_title: backTitle,
        candidate_type: myCandidate.candidate_type,
        institution: myCandidate.institution || 'Universitas Hamzanwadi',
        faculty: myCandidate.faculty || '',
        study_program: myCandidate.study_program || '',
        academic_rank: myCandidate.academic_rank || '',
        education: myCandidate.education || '',
        nidn_or_nuptk: myCandidate.nidn_or_nuptk || '',
        email: myCandidate.email || currentUser?.email || '',
        phone: myCandidate.phone || currentUser?.phone || '',
        expertise: myCandidate.expertise || '',
        teaching_experience: myCandidate.teaching_experience || 0,
        mentor_experience: myCandidate.mentor_experience || 0,
        ppg_involvement: myCandidate.ppg_involvement,
        certification: myCandidate.certification || '',
        linearity: myCandidate.linearity,
      };
      nextChecklist = { ...DEFAULT_CHECKLIST, ...(myCandidate.checklist || {}) };
    } else if (myInvitation) {
      nextForm = {
        ...form,
        name: currentUser?.name || myInvitation.invited_name || '',
        candidate_type: myInvitation.candidate_type,
        institution: currentUser?.institution || myInvitation.institution || 'Universitas Hamzanwadi',
        faculty: currentUser?.faculty || myInvitation.faculty || '',
        study_program: currentUser?.study_program || myInvitation.study_program || '',
        nidn_or_nuptk: currentUser?.employee_id || myInvitation.nidn_or_nuptk || '',
        email: myInvitation.invited_email || currentUser?.email || '',
        phone: currentUser?.phone || myInvitation.phone || '',
        academic_rank:
          currentUser?.position || (myInvitation.candidate_type === 'dosen' ? 'Lektor' : 'Guru Madya'),
      };
    } else if (currentUser) {
      nextForm = {
        ...form,
        name: currentUser.name || '',
        institution: currentUser.institution || 'Universitas Hamzanwadi',
        faculty: currentUser.faculty || '',
        study_program: currentUser.study_program || '',
        academic_rank: currentUser.position || form.academic_rank,
        nidn_or_nuptk: currentUser.employee_id || '',
        email: currentUser.email || '',
        phone: currentUser.phone || '',
      };
    }

    lastHydratedSnapshotRef.current = JSON.stringify({
      form: nextForm,
      checklist: nextChecklist,
    });
    setForm(nextForm);
    setChecklist(nextChecklist);
  }, [myCandidate, myInvitation, currentUser]);

  // Auto-save unsaved edits locally so page reloads or app updates don't discard typed fields
  useEffect(() => {
    const uid = activeMetaRef.current.uid;
    if (!uid || !hydratedKeyRef.current) return;
    const currentSnapshot = JSON.stringify({ form, checklist });
    if (currentSnapshot === lastHydratedSnapshotRef.current) return;
    try {
      window.localStorage.setItem(
        `sipandu_ukin_reg_unsaved_${uid}`,
        JSON.stringify({
          form,
          checklist,
          profileSig: activeMetaRef.current.profileSig,
          candUpdatedAt: activeMetaRef.current.candUpdatedAt,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [form, checklist]);

  if (!currentUser) return null;

  if (dataLoading && !myCandidate && !isDemoMode) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Portal Pendaftaran Calon Penguji UKIN-UKPPPG
          </h2>
          <p className="text-xs text-[#71817E]">
            Memuat data pendaftaran dan riwayat berkas Anda...
          </p>
        </div>
        <SkeletonLoader rows={5} />
      </div>
    );
  }

  const isModeAllowed =
    settings.registration_mode === 'terbuka' ||
    settings.registration_mode === 'kombinasi' ||
    (settings.registration_mode === 'undangan' && Boolean(myInvitation || myCandidate));

  const needsInvitationClaim = Boolean(
    myInvitation &&
      (myInvitation.status === 'pending' || (Boolean(myCandidate) && !myCandidate?.applicant_uid))
  );

  const isLocked =
    myCandidate?.eligibility_status === 'memenuhi_syarat' ||
    myCandidate?.eligibility_status === 'tidak_memenuhi_syarat' ||
    myCandidate?.eligibility_status === 'dalam_pemeriksaan';

  const handleClaim = async () => {
    if (!myInvitation) return;
    setClaiming(true);
    try {
      await claimInvitation(myInvitation);
    } finally {
      setClaiming(false);
    }
  };

  const handleSave = async (submitNow: boolean) => {
    setSaveError(null);
    if (form.name.trim().length < 2 || form.institution.trim().length < 2) {
      const msg = 'Nama lengkap dan asal instansi wajib diisi (minimal 2 karakter).';
      setSaveError(msg);
      showToast('Data belum lengkap', 'error', msg);
      return;
    }
    if (submitNow && !form.nidn_or_nuptk.trim()) {
      const msg = 'Lengkapi nomor NIDN / NIDK / NUPTK sebelum mengajukan verifikasi.';
      setSaveError(msg);
      showToast('NIDN / NUPTK wajib diisi', 'warning', msg);
      return;
    }
    if (submitNow && !isChecklistComplete(checklist)) {
      const msg = 'Pastikan seluruh 11 poin pernyataan persyaratan telah terpenuhi sebelum mengirim untuk verifikasi.';
      setSaveError(msg);
      showToast('Checklist 11 persyaratan belum lengkap', 'warning', msg);
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isNew = !myCandidate;
      const payload: Candidate = {
        candidate_id: targetCandidateId,
        name: form.name.trim(),
        front_title: form.front_title.trim(),
        academic_title: form.academic_title.trim(),
        photo_url: currentUser.photo_url || myCandidate?.photo_url || '',
        candidate_type: form.candidate_type,
        institution: form.institution.trim(),
        faculty: form.faculty.trim(),
        study_program: form.study_program.trim(),
        academic_rank: form.academic_rank.trim(),
        education: form.education.trim(),
        nidn_or_nuptk: form.nidn_or_nuptk.trim(),
        email: (form.email || currentUser.email).trim().toLowerCase(),
        phone: form.phone.trim(),
        expertise: form.expertise.trim(),
        teaching_experience: Number(form.teaching_experience) || 0,
        mentor_experience: Number(form.mentor_experience) || 0,
        ppg_involvement: form.ppg_involvement,
        certification: form.certification.trim(),
        linearity: form.linearity,
        applicant_uid: currentUser.uid,
        registration_source: myInvitation ? 'undangan' : myCandidate?.registration_source || 'mandiri',
        invitation_id: myInvitation?.invitation_id || myCandidate?.invitation_id,
        wave_id: myCandidate?.wave_id || activeWave?.event_id,
        submitted_at: submitNow ? now : myCandidate?.submitted_at,
        eligibility_status: submitNow ? 'menunggu_verifikasi' : 'draft',
        verification_notes: myCandidate?.verification_notes || '',
        checklist,
        created_at: myCandidate?.created_at || now,
        updated_at: now,
      };

      await submitMyApplication(payload, isNew, submitNow, myInvitation);
      lastHydratedSnapshotRef.current = JSON.stringify({ form, checklist });
      try {
        window.localStorage.removeItem(`sipandu_ukin_reg_unsaved_${currentUser.uid}`);
      } catch {
        // ignore
      }
      if (submitNow) {
        navigate('/status-pendaftaran');
      } else {
        setDraftSavedAt(now);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Terjadi kendala saat menyimpan data.';
      let friendlyMsg = rawMsg;
      if (rawMsg.startsWith('{')) {
        try {
          const parsed = JSON.parse(rawMsg) as { error?: string };
          if (parsed.error?.toLowerCase().includes('permission')) {
            friendlyMsg =
              'Izin penyimpanan ke database ditolak. Pastikan akun Anda aktif, periode pendaftaran terbuka, dan silakan muat ulang halaman lalu coba kembali.';
          } else if (parsed.error) {
            friendlyMsg = parsed.error;
          }
        } catch {
          // keep rawMsg
        }
      }
      setSaveError(friendlyMsg);
      showToast('Gagal menyimpan pendaftaran', 'error', friendlyMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadSuccess(null);

    if (!myCandidate) {
      const msg = 'Klik "Simpan Draft" terlebih dahulu sebelum mengunggah dokumen pendukung.';
      setUploadError(msg);
      showToast('Simpan draft terlebih dahulu', 'warning', msg);
      e.target.value = '';
      return;
    }
    setUploadingDoc(true);
    setUploadProgress({ percent: 5, label: 'Menyiapkan berkas...' });
    try {
      await uploadApplicantDocument(targetCandidateId, docType, file, (info) => {
        setUploadProgress(info);
      });
      setUploadProgress({ percent: 100, label: 'Selesai diunggah!' });
      setUploadSuccess({
        fileName: file.name,
        docType,
        at: new Date().toISOString(),
      });
      window.setTimeout(() => {
        setUploadProgress((prev) => (prev?.percent === 100 ? null : prev));
      }, 1500);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Terjadi kendala saat mengunggah dokumen.';
      let friendlyMsg = rawMsg;
      if (rawMsg.startsWith('{')) {
        try {
          const parsed = JSON.parse(rawMsg) as { error?: string };
          if (parsed.error?.toLowerCase().includes('permission')) {
            friendlyMsg =
              'Izin penyimpanan dokumen ke database ditolak. Muat ulang halaman lalu simpan draft terlebih dahulu sebelum mengunggah dokumen.';
          } else if (parsed.error) {
            friendlyMsg = parsed.error;
          }
        } catch {
          // keep rawMsg
        }
      }
      setUploadProgress(null);
      setUploadError(friendlyMsg);
      showToast('Gagal mengunggah dokumen', 'error', friendlyMsg);
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleUploadProfilePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  return (
    <div className="space-y-6">
      {/* Header & Active Mechanism Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Portal Pendaftaran Calon Penguji UKIN-UKPPPG
          </h2>
          <p className="text-xs text-[#71817E]">
            Lengkapi biodata akademik, checklist 11 persyaratan wajib, dan unggah dokumen pendukung.
          </p>
        </div>
        {myCandidate && (
          <div className="flex items-center gap-2 flex-wrap">
            <RegistrationSourceBadge source={myCandidate.registration_source} />
            <EligibilityBadge status={myCandidate.eligibility_status} />
          </div>
        )}
      </div>

      {/* Mekanisme Pendaftaran Banner */}
      <section className="rounded-2xl bg-[#F4F8F7] border border-[#087F75]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#087F75] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4.5 h-4.5 text-[#F4E7B5]" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#075B55]">
              Mekanisme Aktif: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
            </p>
            <p className="text-xs text-[#71817E] mt-0.5 leading-relaxed">
              {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
            </p>
          </div>
        </div>
        <span
          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
            settings.registration_open
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {settings.registration_open ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
        </span>
      </section>

      {/* Closed Registration Guard */}
      {!settings.registration_open && !myCandidate && (
        <EmptyState
          icon={Lock}
          title="Pendaftaran Calon Penguji Sedang Ditutup"
          description={`Saat ini periode penerimaan pendaftar baru sedang ditutup oleh Administrator PPG ${settings.institution_name}.`}
        />
      )}

      {/* Invitation-Only Mode Guard when user has no invitation */}
      {settings.registration_open && !isModeAllowed && (
        <EmptyState
          icon={MailCheck}
          title="Pendaftaran Hanya Melalui Undangan Resmi"
          description={`Mekanisme aktif saat ini adalah Pendaftaran Melalui Undangan. Akun email (${currentUser.email}) belum memiliki undangan terdaftar. Hubungi Admin LPTK PPG (${settings.contact_email}) atau pastikan Anda masuk menggunakan email yang diundang.`}
        />
      )}

      {/* Invitation Claim Banner */}
      {settings.registration_open && myInvitation && (
        <section className="rounded-2xl bg-[#F4E7B5]/45 border border-[#D6A928]/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#064A45]">
                Undangan Resmi Calon Penguji ({myInvitation.invitation_code})
              </span>
              <InvitationStatusBadge status={myInvitation.status} />
            </div>
            <p className="text-xs text-[#243331] leading-relaxed">
              Anda diundang sebagai calon penguji unsur{' '}
              <strong>{myInvitation.candidate_type === 'dosen' ? 'Dosen' : 'Guru Pamong'}</strong>{' '}
              dari <strong>{myInvitation.institution}</strong>.
              {myInvitation.notes ? ` Catatan Admin: "${myInvitation.notes}"` : ''}
            </p>
          </div>
          {needsInvitationClaim && (
            <button
              type="button"
              disabled={claiming}
              onClick={handleClaim}
              className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#075B55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap"
            >
              <MailCheck className="w-4 h-4 text-[#F4E7B5]" />
              {claiming ? 'Memproses...' : 'Terima Undangan & Lengkapi Data'}
            </button>
          )}
        </section>
      )}

      {/* Main Form if mode allowed & (open or already has candidate) */}
      {(settings.registration_open || myCandidate) && isModeAllowed && !needsInvitationClaim && (
        <div className="space-y-6">
          {/* Revision / Status Notice */}
          {myCandidate?.eligibility_status === 'perlu_perbaikan' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-bold">Catatan Perbaikan dari Tim Verifikator:</p>
                <p className="leading-relaxed">
                  {myCandidate.verification_notes || 'Silakan perbaiki data dan unggah ulang dokumen yang diminta.'}
                </p>
              </div>
            </div>
          )}

          {isLocked && (
            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#087F75] shrink-0 mt-0.5" />
                <div className="text-xs text-[#243331]">
                  <p className="font-bold">Berkas Anda dalam tahap akhir / telah ditetapkan.</p>
                  <p className="text-[#71817E] mt-0.5">
                    Perubahan formulir dikunci sementara untuk menjaga integritas proses verifikasi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/status-pendaftaran')}
                className="min-h-[38px] rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap"
              >
                Lihat Status Verifikasi
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Biodata + Checklist */}
            <div className="lg:col-span-2 space-y-5">
              {/* Section A & B */}
              <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#075B55] uppercase tracking-wider">
                  A. Identitas Pribadi &amp; Instansi
                </h3>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5">
                  <div className="flex items-center gap-3">
                    <CandidateAvatar
                      name={form.name || currentUser.name}
                      photoUrl={currentUser.photo_url || myCandidate?.photo_url}
                      size="md"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-[#243331]">Foto Profil / Pas Foto Resmi</p>
                      <p className="text-[11px] text-[#71817E]">
                        Opsional. Terbaca otomatis jika login Google, atau unggah foto JPG/PNG sendiri.
                      </p>
                    </div>
                  </div>
                  {!isLocked && (
                    <label
                      className={`min-h-[38px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#087F75]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#075B55] transition-colors ${
                        uploadingPhoto ? 'opacity-70 cursor-wait' : 'cursor-pointer hover:bg-[#087F75]/5'
                      }`}
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah / Ganti Foto'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        disabled={uploadingPhoto}
                        onChange={handleUploadProfilePhoto}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">
                      Nama Lengkap (Tanpa Gelar) *
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="Contoh: Muhammad Syamsul Hadi"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Gelar Akademik Depan</label>
                    <input
                      type="text"
                      disabled={isLocked}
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
                      disabled={isLocked}
                      placeholder="Contoh: S.Pd., M.Pd., Ph.D."
                      value={form.academic_title}
                      onChange={(e) => setForm({ ...form, academic_title: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  {form.name.trim() && (
                    <div className="sm:col-span-2 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] px-3.5 py-2 text-xs text-[#243331]">
                      <span className="text-[#71817E]">Pratinjau Nama &amp; Gelar: </span>
                      <strong className="text-[#075B55]">
                        {formatCandidateFullName({
                          name: form.name,
                          front_title: form.front_title,
                          academic_title: form.academic_title,
                        })}
                      </strong>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold mb-1">Unsur Calon Penguji *</label>
                    <select
                      disabled={isLocked}
                      value={form.candidate_type}
                      onChange={(e) =>
                        setForm({ ...form, candidate_type: e.target.value as CandidateType })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    >
                      <option value="dosen">Dosen</option>
                      <option value="guru_pamong">Guru Pamong</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nomor Telepon / WhatsApp *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="0819xxxxxxxx"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Perguruan Tinggi / Sekolah Mitra *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.institution}
                      onChange={(e) => setForm({ ...form, institution: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fakultas / Unit</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.faculty}
                      onChange={(e) => setForm({ ...form, faculty: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Program Studi / Bidang Studi PPG *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="Contoh: Pendidikan Guru Sekolah Dasar"
                      value={form.study_program}
                      onChange={(e) => setForm({ ...form, study_program: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Jabatan Fungsional / Akademik</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="Lektor / Lektor Kepala / Guru Madya"
                      value={form.academic_rank}
                      onChange={(e) => setForm({ ...form, academic_rank: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                </div>
              </section>

              {/* Section B: Kualifikasi */}
              <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#075B55] uppercase tracking-wider">
                  B. Kualifikasi Akademik &amp; Pengalaman
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1">NIDN / NIDK / NUPTK *</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.nidn_or_nuptk}
                      onChange={(e) => setForm({ ...form, nidn_or_nuptk: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm font-mono disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pendidikan Terakhir</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="S2 / S3"
                      value={form.education}
                      onChange={(e) => setForm({ ...form, education: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nomor Serdos / Serdik</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.certification}
                      onChange={(e) => setForm({ ...form, certification: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Bidang Keahlian / Kepengujian</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder="Contoh: Evaluasi Pembelajaran & Asesmen UKIN"
                      value={form.expertise}
                      onChange={(e) => setForm({ ...form, expertise: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm disabled:bg-[#F4F8F7]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Mengajar (Thn)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        disabled={isLocked}
                        value={form.teaching_experience}
                        onChange={(e) =>
                          setForm({ ...form, teaching_experience: Number(e.target.value) })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm tabular-nums disabled:bg-[#F4F8F7]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">PPG (Thn)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        disabled={isLocked}
                        value={form.mentor_experience}
                        onChange={(e) =>
                          setForm({ ...form, mentor_experience: Number(e.target.value) })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm tabular-nums disabled:bg-[#F4F8F7]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={form.ppg_involvement}
                      onChange={(e) => setForm({ ...form, ppg_involvement: e.target.checked })}
                      className="w-4 h-4 accent-[#087F75]"
                    />
                    Aktif Terlibat dalam Penyelenggaraan PPG
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={form.linearity}
                      onChange={(e) => setForm({ ...form, linearity: e.target.checked })}
                      className="w-4 h-4 accent-[#087F75]"
                    />
                    Kualifikasi &amp; Sertifikat Pendidik Linier
                  </label>
                </div>
              </section>

              {/* Section C: 11-Point Checklist */}
              <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4.5 h-4.5 text-[#087F75]" />
                    <h3 className="text-sm font-bold text-[#243331]">
                      C. Pernyataan 11 Persyaratan Wajib Penguji UKIN
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-[#087F75] tabular-nums">
                    {Object.values(checklist).filter(Boolean).length} / 11
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CANDIDATE_REQUIREMENTS_SPEC.map((item) => {
                    const checked = checklist[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                          isLocked ? 'cursor-default opacity-80' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'border-[#087F75]/40 bg-[#087F75]/5 text-[#243331]'
                            : 'border-[#E3ECE9] bg-white text-[#71817E]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isLocked}
                          checked={checked}
                          onChange={() =>
                            setChecklist((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                          }
                          className="mt-0.5 w-4 h-4 accent-[#087F75] shrink-0"
                        />
                        <span>
                          {form.candidate_type === 'dosen' ? item.dosenLabel : item.pamongLabel}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right Col: Document Upload & Submission Controls */}
            <div className="space-y-5">
              <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#243331]">
                  D. Dokumen Administrasi Pendukung
                </h3>
                <p className="text-xs text-[#71817E] leading-relaxed">
                  Unggah berkas dalam format PDF, JPG, atau PNG (maksimal 10 MB per berkas).
                </p>

                {!isLocked && (
                  <div className="space-y-2.5 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5">
                    <label className="block text-xs font-semibold text-[#243331]">
                      Jenis Dokumen
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs"
                    >
                      {DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>

                    <label
                      className={`w-full min-h-[44px] rounded-xl border border-dashed border-[#087F75]/50 bg-white px-3 py-2.5 text-xs font-semibold text-[#075B55] flex items-center justify-center gap-2 transition-colors ${
                        uploadingDoc ? 'opacity-70 cursor-wait' : 'cursor-pointer hover:bg-[#087F75]/5'
                      }`}
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {uploadingDoc
                          ? `Mengunggah (${uploadProgress?.percent ?? 0}%)...`
                          : 'Pilih & Unggah Berkas'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={uploadingDoc}
                        onChange={handleUploadDoc}
                        className="hidden"
                      />
                    </label>

                    {uploadProgress && (
                      <div className="rounded-xl border border-[#087F75]/25 bg-white p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#075B55] truncate">
                            {uploadProgress.label}
                          </span>
                          <span className="font-bold tabular-nums text-[#087F75] shrink-0">
                            {uploadProgress.percent}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#E3ECE9] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#087F75] transition-all duration-300"
                            style={{ width: `${uploadProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {uploadSuccess && !uploadProgress && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-900 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-bold">Dokumen berhasil diunggah</p>
                          <p className="truncate text-emerald-800">
                            {uploadSuccess.fileName} · {formatDateTimeId(uploadSuccess.at)}
                          </p>
                        </div>
                      </div>
                    )}

                    {uploadError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[11px] text-red-900 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">{uploadError}</p>
                      </div>
                    )}

                    {!myCandidate && (
                      <p className="text-[11px] text-[#71817E]">
                        Klik <strong>Simpan Draft</strong> di bawah terlebih dahulu sebelum mengunggah dokumen.
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-[#243331]">
                    Dokumen Terunggah ({myDocs.length})
                  </p>
                  {myDocs.length === 0 ? (
                    <p className="text-xs text-[#71817E] py-3 text-center rounded-xl border border-dashed border-[#E3ECE9]">
                      Belum ada dokumen pendukung diunggah.
                    </p>
                  ) : (
                    myDocs.map((docItem) => (
                      <div
                        key={docItem.document_id}
                        className="rounded-xl border border-[#E3ECE9] p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-[#087F75] shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#243331] truncate">
                                {docItem.document_type}
                              </p>
                              <p className="text-[11px] text-[#71817E] truncate">
                                {docItem.file_name}
                              </p>
                            </div>
                          </div>
                          {!isLocked && docItem.verification_status !== 'disetujui' && (
                            <button
                              type="button"
                              onClick={() => deleteApplicantDocument(docItem.document_id)}
                              title="Hapus dokumen"
                              className="p-1 rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              docItem.verification_status === 'disetujui'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : docItem.verification_status === 'ditolak'
                                  ? 'bg-red-50 text-red-800 border-red-200'
                                  : docItem.verification_status === 'perlu_perbaikan'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-[#F4F8F7] text-[#075B55] border-[#E3ECE9]'
                            }`}
                          >
                            {docItem.verification_status.replace('_', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(docItem)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F75] hover:underline"
                          >
                            Lihat
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                        {docItem.verification_notes && (
                          <p className="text-[11px] text-[#71817E] leading-relaxed">
                            {docItem.verification_notes}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Submission Box */}
              {!isLocked && (
                <section className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
                  <h3 className="text-sm font-bold text-[#243331]">Pengajuan Verifikasi</h3>
                  <p className="text-xs text-[#71817E] leading-relaxed">
                    Seluruh pendaftar jalur mandiri maupun undangan akan masuk ke antrean verifikasi yang sama oleh Admin LPTK {settings.institution_name}.
                  </p>
                  {(myCandidate?.eligibility_status === 'draft' || draftSavedAt) && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
                      <p className="font-semibold">Draft tersimpan.</p>
                      <p className="tabular-nums text-emerald-800 mt-0.5">
                        Terakhir disimpan: {formatDateTimeId(myCandidate?.updated_at || draftSavedAt || '')}
                      </p>
                    </div>
                  )}
                  {myCandidate?.submitted_at && (
                    <p className="text-[11px] text-[#71817E] tabular-nums">
                      Terakhir diajukan: {formatDateTimeId(myCandidate.submitted_at)}
                    </p>
                  )}
                  {saveError && (
                    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-800 leading-relaxed">
                      {saveError}
                    </div>
                  )}
                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave(true)}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#064A45] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="w-4 h-4 text-[#F4E7B5]" />
                      {saving ? 'Menyimpan...' : 'Kirim Pendaftaran untuk Verifikasi'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave(false)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#087F75]/35 bg-white px-4 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? 'Menyimpan Draft...' : 'Simpan sebagai Draft'}
                    </button>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal docItem={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
};
