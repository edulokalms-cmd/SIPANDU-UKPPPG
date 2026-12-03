import React, { useMemo, useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { EmptyState } from '../components/EmptyState';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { EligibilityBadge, RegistrationSourceBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import {
  prepareDirectDocumentUrl,
  prepareProfilePhotoDataUrl,
  uploadCandidateFile,
  uploadCandidateProfilePhoto,
} from '../services/firestoreService';
import {
  downloadCandidatesImportTemplateXlsx,
  parseImportedCandidatesFile,
  type ImportedCandidateRow,
} from '../services/reportExportService';
import type {
  Candidate,
  CandidateChecklist,
  CandidateType,
  EligibilityStatus,
  RegistrationSource,
} from '../types';
import {
  CANDIDATE_REQUIREMENTS_SPEC,
  CANDIDATE_TYPE_LABELS,
  formatCandidateFullName,
  generateSafeId,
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
  sertifikat_pendidik_linier: true,
  pengalaman_mengajar_5th: true,
  melek_digital: true,
  internet_stabil: true,
};

export const CandidatesPage: React.FC = () => {
  const {
    currentUser,
    isDemoMode,
    candidates,
    documents,
    dataLoading,
    saveCandidate,
    deleteCandidate,
    importCandidatesBatch,
    saveDocument,
  } = useAppData();
  const { showToast } = useToast();

  const isAdmin = currentUser?.role === 'super_admin' || currentUser?.role === 'admin';
  const canViewSensitiveNumbers = isAdmin || currentUser?.role === 'pimpinan';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CandidateType>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | RegistrationSource>('all');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [detailCandidate, setDetailCandidate] = useState<Candidate | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<Candidate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDeleteCandidate = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await deleteCandidate(deletingTarget.candidate_id);
      if (detailCandidate?.candidate_id === deletingTarget.candidate_id) {
        setDetailCandidate(null);
      }
      setDeletingTarget(null);
    } catch (err) {
      showToast(
        'Gagal menghapus calon penguji',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const existingCandidateKeys = useMemo(
    () =>
      new Set(
        candidates.map((c) =>
          c.nidn_or_nuptk ? c.nidn_or_nuptk.trim().toLowerCase() : c.name.trim().toLowerCase()
        )
      ),
    [candidates]
  );

  const [form, setForm] = useState({
    name: '',
    front_title: '',
    academic_title: '',
    photo_url: '',
    candidate_type: 'dosen' as CandidateType,
    institution: 'Universitas Hamzanwadi',
    faculty: 'Fakultas Ilmu Pendidikan',
    study_program: '',
    academic_rank: 'Lektor',
    education: 'S2',
    nidn_or_nuptk: '',
    expertise: '',
    teaching_experience: 5,
    mentor_experience: 2,
    ppg_involvement: true,
    certification: '',
    linearity: true,
    eligibility_status: 'menunggu_verifikasi' as EligibilityStatus,
    verification_notes: '',
  });
  const [pendingDocType, setPendingDocType] = useState('Surat Izin Pimpinan (Dekan/Direktur)');
  const [pendingDocFile, setPendingDocFile] = useState<File | null>(null);

  const filtered = useMemo(() => {
    return candidates.filter((c) => {
      if (!isAdmin && currentUser?.role !== 'pimpinan' && c.eligibility_status !== 'memenuhi_syarat') {
        return false;
      }
      if (typeFilter !== 'all' && c.candidate_type !== typeFilter) return false;
      if (isAdmin && statusFilter !== 'all' && c.eligibility_status !== statusFilter) return false;
      if (isAdmin && sourceFilter !== 'all' && (c.registration_source || 'admin') !== sourceFilter) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.institution.toLowerCase().includes(q) ||
        c.expertise.toLowerCase().includes(q) ||
        c.study_program.toLowerCase().includes(q)
      );
    });
  }, [candidates, isAdmin, currentUser, typeFilter, statusFilter, sourceFilter, search]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      front_title: '',
      academic_title: '',
      photo_url: '',
      candidate_type: 'dosen',
      institution: 'Universitas Hamzanwadi',
      faculty: 'Fakultas Ilmu Pendidikan',
      study_program: '',
      academic_rank: 'Lektor',
      education: 'S2',
      nidn_or_nuptk: '',
      expertise: '',
      teaching_experience: 5,
      mentor_experience: 2,
      ppg_involvement: true,
      certification: '',
      linearity: true,
      eligibility_status: 'menunggu_verifikasi',
      verification_notes: '',
    });
    setPendingDocFile(null);
    setFormOpen(true);
  };

  const openEdit = (c: Candidate) => {
    const { frontTitle, backTitle } = splitAcademicTitles(c.front_title, c.academic_title);
    setEditing(c);
    setForm({
      name: c.name,
      front_title: frontTitle,
      academic_title: backTitle,
      photo_url: c.photo_url,
      candidate_type: c.candidate_type,
      institution: c.institution,
      faculty: c.faculty,
      study_program: c.study_program,
      academic_rank: c.academic_rank,
      education: c.education,
      nidn_or_nuptk: c.nidn_or_nuptk,
      expertise: c.expertise,
      teaching_experience: c.teaching_experience,
      mentor_experience: c.mentor_experience,
      ppg_involvement: c.ppg_involvement,
      certification: c.certification,
      linearity: c.linearity,
      eligibility_status: c.eligibility_status,
      verification_notes: c.verification_notes,
    });
    setPendingDocFile(null);
    setFormOpen(true);
  };

  const handleCandidatePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const targetCandId = editing?.candidate_id || generateSafeId('cand');
      const url = isDemoMode
        ? await prepareProfilePhotoDataUrl(file)
        : await uploadCandidateProfilePhoto(targetCandId, file);
      setForm((prev) => ({ ...prev, photo_url: url }));
      showToast('Foto calon penguji siap disimpan', 'success');
    } catch (err) {
      showToast(
        'Gagal memproses foto calon',
        'error',
        err instanceof Error ? err.message : 'Pastikan format JPG/PNG/WEBP dan ukuran maksimal 5 MB.'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.institution.trim()) {
      showToast('Validasi gagal', 'error', 'Nama calon dan asal instansi wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const candidateId = editing ? editing.candidate_id : generateSafeId('cand');
      const now = new Date().toISOString();
      const payload: Candidate = {
        candidate_id: candidateId,
        name: form.name.trim(),
        front_title: form.front_title.trim(),
        academic_title: form.academic_title.trim(),
        photo_url: form.photo_url.trim(),
        candidate_type: form.candidate_type,
        institution: form.institution.trim(),
        faculty: form.faculty.trim(),
        study_program: form.study_program.trim(),
        academic_rank: form.academic_rank.trim(),
        education: form.education.trim(),
        nidn_or_nuptk: form.nidn_or_nuptk.trim(),
        expertise: form.expertise.trim(),
        teaching_experience: Number(form.teaching_experience) || 0,
        mentor_experience: Number(form.mentor_experience) || 0,
        ppg_involvement: form.ppg_involvement,
        certification: form.certification.trim(),
        linearity: form.linearity,
        eligibility_status: editing ? form.eligibility_status : 'menunggu_verifikasi',
        verification_notes: form.verification_notes.trim(),
        email: editing?.email,
        phone: editing?.phone,
        wave_id: editing?.wave_id,
        registration_source: editing ? editing.registration_source || 'admin' : 'admin',
        applicant_uid: editing?.applicant_uid,
        invitation_id: editing?.invitation_id,
        submitted_at: editing?.submitted_at || now,
        checklist: editing ? editing.checklist : DEFAULT_CHECKLIST,
        created_at: editing ? editing.created_at : now,
        updated_at: now,
      };

      await saveCandidate(payload, !editing);

      if (pendingDocFile) {
        let docUrl = '';
        if (isDemoMode) {
          try {
            docUrl = await prepareDirectDocumentUrl(pendingDocFile);
          } catch {
            docUrl = `https://example.invalid/demo/${encodeURIComponent(pendingDocFile.name)}`;
          }
        } else {
          docUrl = await uploadCandidateFile(candidateId, pendingDocFile, 'candidate_documents');
        }
        await saveDocument(
          {
            document_id: generateSafeId('doc'),
            candidate_id: candidateId,
            applicant_uid: editing?.applicant_uid || payload.applicant_uid,
            document_type: pendingDocType,
            file_name: pendingDocFile.name,
            file_url: docUrl,
            verification_status: 'menunggu',
            verification_notes: 'Menunggu pemeriksaan verifikator.',
            created_at: now,
          },
          true
        );
      }

      setFormOpen(false);
    } catch (err) {
      showToast('Gagal menyimpan calon', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            {isAdmin ? 'Manajemen Calon Penguji UKIN UKPPPG' : 'Daftar Calon Penguji Memenuhi Syarat'}
          </h2>
          <p className="text-xs text-[#71817E]">
            Profil akademik, kualifikasi, dan rekam jejak calon unsur Dosen dan Guru Pamong.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#087F75]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
            >
              <Upload className="w-4 h-4" />
              Impor Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
            >
              <Plus className="w-4 h-4" />
              Tambah Calon Penguji
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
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
            placeholder="Cari nama calon, instansi, prodi, atau bidang keahlian..."
            className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm focus:border-[#087F75] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#E3ECE9] rounded-xl shrink-0">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'dosen', label: 'Dosen' },
              { id: 'guru_pamong', label: 'Guru Pamong' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setTypeFilter(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                typeFilter === tab.id
                  ? 'bg-[#087F75] text-white'
                  : 'text-[#71817E] hover:text-[#243331]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter status kelayakan"
              className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-medium text-[#243331]"
            >
              <option value="all">Semua Status</option>
              <option value="draft">Draft</option>
              <option value="memenuhi_syarat">Memenuhi Syarat</option>
              <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
              <option value="dalam_pemeriksaan">Dalam Pemeriksaan</option>
              <option value="perlu_perbaikan">Perlu Perbaikan</option>
              <option value="tidak_memenuhi_syarat">Tidak Memenuhi Syarat</option>
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as 'all' | RegistrationSource);
                setPage(1);
              }}
              aria-label="Filter jalur pendaftaran"
              className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-medium text-[#243331]"
            >
              <option value="all">Semua Jalur</option>
              <option value="mandiri">Jalur Mandiri</option>
              <option value="undangan">Jalur Undangan</option>
              <option value="admin">Input Admin</option>
            </select>
          </div>
        )}
      </div>

      {/* Candidate Cards Grid */}
      {dataLoading ? (
        <SkeletonLoader rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Calon penguji belum tersedia"
          description="Belum ada calon penguji yang cocok dengan filter pencarian saat ini."
          actionLabel={isAdmin ? 'Tambah Calon Penguji' : undefined}
          onAction={isAdmin ? openCreate : undefined}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginated.map((c) => (
              <article
                key={c.candidate_id}
                className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-[#087F75]/40 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <CandidateAvatar name={c.name} photoUrl={c.photo_url} size="lg" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#087F75]">
                        {CANDIDATE_TYPE_LABELS[c.candidate_type]}
                      </p>
                      <h3 className="text-sm font-bold text-[#243331] leading-snug mt-0.5">
                        {formatCandidateFullName(c)}
                      </h3>
                      <p className="text-xs text-[#71817E] truncate mt-0.5">{c.institution}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#71817E] pt-1 border-t border-[#E3ECE9]">
                    <p>
                      <span className="text-[#243331] font-medium">Jabatan:</span>{' '}
                      {c.academic_rank || '-'} · {c.education || '-'}
                    </p>
                    <p>
                      <span className="text-[#243331] font-medium">Bidang Keahlian:</span>{' '}
                      {c.expertise || '-'}
                    </p>
                    <p className="tabular-nums">
                      <span className="text-[#243331] font-medium">Pengalaman:</span>{' '}
                      {c.teaching_experience} tahun mengajar
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <EligibilityBadge status={c.eligibility_status} />
                    <RegistrationSourceBadge source={c.registration_source} />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailCandidate(c)}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-3 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Lihat Profil
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] px-3 py-2 text-xs font-semibold text-[#243331] hover:bg-[#E3ECE9]/50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(c)}
                          title="Hapus calon penguji"
                          className="min-h-[40px] inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50/80 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#E3ECE9]">
            <DataTablePagination
              currentPage={page}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Detail Profil Modal */}
      {detailCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <CandidateAvatar
                  name={detailCandidate.name}
                  photoUrl={detailCandidate.photo_url}
                  size="xl"
                />
                <div>
                  <span className="text-xs font-semibold text-[#087F75]">
                    Unsur {CANDIDATE_TYPE_LABELS[detailCandidate.candidate_type]}
                  </span>
                  <h3 className="text-lg font-bold text-[#243331]">
                    {formatCandidateFullName(detailCandidate)}
                  </h3>
                  <p className="text-xs text-[#71817E] mt-0.5">
                    {detailCandidate.institution} · {detailCandidate.study_program}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <EligibilityBadge status={detailCandidate.eligibility_status} />
                    <RegistrationSourceBadge source={detailCandidate.registration_source} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailCandidate(null)}
                className="p-1.5 text-[#71817E] hover:text-[#243331]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F4F8F7] rounded-xl p-4 border border-[#E3ECE9]">
              <div>
                <p className="text-[#71817E]">NIDN / NIDK / NUPTK</p>
                <p className="font-semibold font-mono text-[#243331] mt-0.5">
                  {detailCandidate.nidn_or_nuptk || '-'}
                </p>
              </div>
              <div>
                <p className="text-[#71817E]">Jabatan Akademik / Fungsional</p>
                <p className="font-semibold text-[#243331] mt-0.5">
                  {detailCandidate.academic_rank || '-'}
                </p>
              </div>
              <div>
                <p className="text-[#71817E]">Pendidikan Terakhir</p>
                <p className="font-semibold text-[#243331] mt-0.5">
                  {detailCandidate.education || '-'}
                </p>
              </div>
              <div>
                <p className="text-[#71817E]">Sertifikat Pendidik</p>
                <p className="font-semibold text-[#243331] mt-0.5">
                  {canViewSensitiveNumbers
                    ? detailCandidate.certification || '-'
                    : detailCandidate.certification || detailCandidate.checklist?.sertifikat_pendidik_linier
                      ? detailCandidate.linearity
                        ? 'Tersertifikasi & Linier (Terverifikasi)'
                        : 'Tersertifikasi (Terverifikasi)'
                      : 'Belum Tercatat'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[#71817E]">Bidang Keahlian</p>
                <p className="font-semibold text-[#243331] mt-0.5">
                  {detailCandidate.expertise || '-'}
                </p>
              </div>
              <div>
                <p className="text-[#71817E]">Pengalaman Mengajar</p>
                <p className="font-semibold tabular-nums text-[#243331] mt-0.5">
                  {detailCandidate.teaching_experience} tahun
                </p>
              </div>
              <div>
                <p className="text-[#71817E]">Pengalaman Membimbing PPG</p>
                <p className="font-semibold tabular-nums text-[#243331] mt-0.5">
                  {detailCandidate.mentor_experience} tahun
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#243331] mb-2">
                Ringkasan Pemenuhan Persyaratan
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {CANDIDATE_REQUIREMENTS_SPEC.map((req) => {
                  const ok = detailCandidate.checklist?.[req.key];
                  return (
                    <div
                      key={req.key}
                      className="flex items-center gap-2 text-xs text-[#243331] py-1"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          ok ? 'text-emerald-600' : 'text-[#E3ECE9]'
                        }`}
                      />
                      <span className={ok ? '' : 'text-[#71817E]'}>
                        {detailCandidate.candidate_type === 'dosen'
                          ? req.dosenLabel
                          : req.pamongLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {isAdmin && (
              <div>
                <h4 className="text-xs font-bold text-[#243331] mb-2">
                  Dokumen Administrasi ({documents.filter((d) => d.candidate_id === detailCandidate.candidate_id).length})
                </h4>
                <div className="space-y-2">
                  {documents
                    .filter((d) => d.candidate_id === detailCandidate.candidate_id)
                    .map((docItem) => (
                      <div
                        key={docItem.document_id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E3ECE9] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-[#087F75] shrink-0" />
                          <span className="truncate font-medium">{docItem.document_type}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#075B55] uppercase">
                          {docItem.verification_status.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDetailCandidate(null)}
                className="rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
              >
                Tutup Profil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form Tambah / Edit Calon */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#243331]">
                {editing ? 'Edit Data Calon Penguji' : 'Formulir Pendaftaran Calon Penguji'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-[#71817E] hover:text-[#243331]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {/* A. Data Pribadi */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#087F75]">
                  A. Data Pribadi
                </h4>
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CandidateAvatar
                      name={form.name || 'Calon Penguji'}
                      photoUrl={form.photo_url}
                      size="md"
                    />
                    <div className="min-w-0 text-xs">
                      <p className="font-bold text-[#243331]">Foto Profil / Pas Foto Calon</p>
                      <p className="text-[11px] text-[#71817E] truncate">
                        Opsional. Format JPG, PNG, atau WEBP (maks. 5 MB).
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label
                      className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#087F75]/35 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#075B55] ${
                        uploadingPhoto ? 'opacity-70 cursor-wait' : 'cursor-pointer hover:bg-[#087F75]/5'
                      }`}
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingPhoto ? 'Memproses...' : 'Unggah'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        disabled={uploadingPhoto}
                        onChange={handleCandidatePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    {form.photo_url && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, photo_url: '' }))}
                        className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                        title="Hapus foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">
                      Nama Lengkap (Tanpa Gelar) *
                    </label>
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
                      placeholder="Contoh: Prof., Dr., H."
                      value={form.front_title}
                      onChange={(e) => setForm({ ...form, front_title: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Gelar Akademik Belakang</label>
                    <input
                      type="text"
                      placeholder="Contoh: S.Pd., M.Pd."
                      value={form.academic_title}
                      onChange={(e) => setForm({ ...form, academic_title: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* B. Data Instansi */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#087F75]">
                  B. Data Instansi
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Unsur Calon *</label>
                    <select
                      value={form.candidate_type}
                      onChange={(e) =>
                        setForm({ ...form, candidate_type: e.target.value as CandidateType })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    >
                      <option value="dosen">Dosen</option>
                      <option value="guru_pamong">Guru Pamong</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Perguruan Tinggi / Sekolah *</label>
                    <input
                      type="text"
                      value={form.institution}
                      onChange={(e) => setForm({ ...form, institution: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fakultas / Unit</label>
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
                  <div>
                    <label className="block text-xs font-semibold mb-1">Jabatan Akademik / Fungsional</label>
                    <input
                      type="text"
                      value={form.academic_rank}
                      onChange={(e) => setForm({ ...form, academic_rank: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Bidang Keahlian</label>
                    <input
                      type="text"
                      value={form.expertise}
                      onChange={(e) => setForm({ ...form, expertise: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* C. Data Kualifikasi */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#087F75]">
                  C. Data Kualifikasi
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pendidikan Terakhir</label>
                    <input
                      type="text"
                      value={form.education}
                      onChange={(e) => setForm({ ...form, education: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">NIDN / NIDK / NUPTK</label>
                    <input
                      type="text"
                      value={form.nidn_or_nuptk}
                      onChange={(e) => setForm({ ...form, nidn_or_nuptk: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nomor Serdik / Keahlian</label>
                    <input
                      type="text"
                      value={form.certification}
                      onChange={(e) => setForm({ ...form, certification: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pengalaman Mengajar (Thn)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={form.teaching_experience}
                      onChange={(e) =>
                        setForm({ ...form, teaching_experience: Number(e.target.value) })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pengalaman Guru Pamong (Thn)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={form.mentor_experience}
                      onChange={(e) =>
                        setForm({ ...form, mentor_experience: Number(e.target.value) })
                      }
                      className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex flex-col justify-end gap-1.5 pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={form.ppg_involvement}
                        onChange={(e) => setForm({ ...form, ppg_involvement: e.target.checked })}
                        className="accent-[#087F75]"
                      />
                      Aktif Terlibat PPG
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={form.linearity}
                        onChange={(e) => setForm({ ...form, linearity: e.target.checked })}
                        className="accent-[#087F75]"
                      />
                      Keahlian Linier
                    </label>
                  </div>
                </div>
              </div>

              {/* D. Unggah Dokumen Persyaratan */}
              <div className="space-y-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#087F75]">
                  D. Unggah Dokumen Persyaratan (PDF, JPG, PNG)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={pendingDocType}
                    onChange={(e) => setPendingDocType(e.target.value)}
                    className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs"
                  >
                    <option value="Surat Izin Pimpinan (Dekan/Direktur)">Surat Izin Pimpinan</option>
                    <option value="Pakta Integritas Penguji UKIN">Pakta Integritas</option>
                    <option value="Ijazah Terakhir">Ijazah</option>
                    <option value="Sertifikat Pendidik Linier">Sertifikat Pendidik</option>
                    <option value="SK Jabatan Akademik">Dokumen Jabatan Akademik</option>
                    <option value="SK Pengalaman Mengajar">Dokumen Pengalaman Mengajar</option>
                  </select>
                  <label className="min-h-[42px] rounded-xl border border-dashed border-[#087F75]/40 bg-white px-3 py-2 text-xs text-[#075B55] flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {pendingDocFile ? pendingDocFile.name : 'Pilih berkas PDF / JPG / PNG'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => setPendingDocFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-[#71817E]">
                  Catatan: Dokumen yang diunggah berstatus &ldquo;Menunggu Verifikasi&rdquo; dan wajib diperiksa oleh verifikator sebelum calon dinyatakan Memenuhi Syarat.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold text-[#243331]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Calon Penguji'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isAdmin && (
        <ExcelImportModal<ImportedCandidateRow>
          isOpen={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          title="Impor Data Calon Penguji (.xlsx)"
          subtitle="Unduh template Excel (.xlsx), isi daftar calon penguji (Dosen & Guru Pamong), lalu unggah untuk pratinjau."
          templateFileName="Template_Impor_Calon_Penguji_SIPANDU_UKIN.xlsx"
          onDownloadTemplate={downloadCandidatesImportTemplateXlsx}
          parseFile={parseImportedCandidatesFile}
          isDuplicateRow={(row) => {
            const key = row.nidn_or_nuptk
              ? row.nidn_or_nuptk.trim().toLowerCase()
              : row.name.trim().toLowerCase();
            return existingCandidateKeys.has(key);
          }}
          previewColumns={[
            {
              header: 'Nama & Gelar',
              render: (r) => (
                <span className="font-semibold text-[#243331]">
                  {r.name}
                  {r.academic_title ? `, ${r.academic_title}` : ''}
                </span>
              ),
            },
            {
              header: 'Unsur',
              render: (r) => CANDIDATE_TYPE_LABELS[r.candidate_type],
            },
            { header: 'Instansi', render: (r) => r.institution },
            {
              header: 'NIDN / NUPTK',
              render: (r) => <span className="font-mono">{r.nidn_or_nuptk || '-'}</span>,
            },
            { header: 'Prodi / Bidang', render: (r) => r.study_program || '-' },
          ]}
          onConfirmImport={importCandidatesBatch}
        />
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingTarget)}
        title="Hapus Data Calon Penguji?"
        description="Data calon penguji beserta seluruh dokumen pendukung dan tautan gelombangnya akan dihapus permanen."
        itemLabel={deletingTarget ? formatCandidateFullName(deletingTarget) : undefined}
        loading={deleting}
        onCancel={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDeleteCandidate}
      />
    </div>
  );
};
