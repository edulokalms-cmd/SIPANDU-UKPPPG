import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { EmptyState } from '../components/EmptyState';
import { EligibilityBadge, RegistrationSourceBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import type {
  Candidate,
  CandidateChecklist,
  CandidateDocument,
  EligibilityStatus,
  RegistrationSource,
} from '../types';
import {
  CANDIDATE_REQUIREMENTS_SPEC,
  CANDIDATE_TYPE_LABELS,
  formatCandidateFullName,
  isChecklistComplete,
} from '../utils/formatters';

export const VerificationPage: React.FC = () => {
  const { currentUser, candidates, documents, saveCandidate, saveDocument, deleteApplicantDocument } = useAppData();
  const { showToast } = useToast();

  const [selectedId, setSelectedId] = useState<string>(candidates[0]?.candidate_id || '');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterSource, setFilterSource] = useState<'all' | RegistrationSource>('all');
  const [notesInput, setNotesInput] = useState('');
  const [previewDoc, setPreviewDoc] = useState<CandidateDocument | null>(null);
  const [docNoteMap, setDocNoteMap] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<CandidateDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDeleteDoc = async () => {
    if (!deletingDoc) return;
    setDeleting(true);
    try {
      await deleteApplicantDocument(deletingDoc.document_id);
      if (previewDoc?.document_id === deletingDoc.document_id) {
        setPreviewDoc(null);
      }
      setDeletingDoc(null);
    } catch (err) {
      showToast(
        'Gagal menghapus dokumen',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (filterStatus !== 'all' && c.eligibility_status !== filterStatus) return false;
      if (filterSource !== 'all' && (c.registration_source || 'admin') !== filterSource) return false;
      return true;
    });
  }, [candidates, filterStatus, filterSource]);

  const activeCandidate: Candidate | undefined =
    candidates.find((c) => c.candidate_id === selectedId) || filteredCandidates[0];

  const candidateDocs = useMemo(
    () =>
      activeCandidate
        ? documents.filter((d) => d.candidate_id === activeCandidate.candidate_id)
        : [],
    [activeCandidate, documents]
  );

  const toggleChecklistItem = async (key: keyof CandidateChecklist) => {
    if (!activeCandidate) return;
    const nextChecklist: CandidateChecklist = {
      ...activeCandidate.checklist,
      [key]: !activeCandidate.checklist[key],
    };
    await saveCandidate(
      {
        ...activeCandidate,
        checklist: nextChecklist,
        updated_at: new Date().toISOString(),
      },
      false
    );
  };

  const handleDecision = async (status: EligibilityStatus) => {
    if (!activeCandidate) return;
    if (status === 'memenuhi_syarat' && !isChecklistComplete(activeCandidate.checklist)) {
      showToast(
        'Checklist belum lengkap',
        'warning',
        'Seluruh persyaratan wajib harus dicentang terpenuhi sebelum meluluskan calon.'
      );
      return;
    }
    if (
      (status === 'tidak_memenuhi_syarat' || status === 'perlu_perbaikan') &&
      !(notesInput.trim() || activeCandidate.verification_notes.trim())
    ) {
      showToast('Catatan wajib diisi', 'warning', 'Berikan catatan verifikasi untuk status penolakan atau perbaikan.');
      return;
    }

    setSaving(true);
    try {
      await saveCandidate(
        {
          ...activeCandidate,
          eligibility_status: status,
          verification_notes: notesInput.trim() || activeCandidate.verification_notes,
          updated_at: new Date().toISOString(),
        },
        false
      );
      setNotesInput('');
    } finally {
      setSaving(false);
    }
  };

  const handleDocDecision = async (
    docItem: CandidateDocument,
    status: CandidateDocument['verification_status']
  ) => {
    if (!currentUser) return;
    await saveDocument(
      {
        ...docItem,
        verification_status: status,
        verification_notes: docNoteMap[docItem.document_id] || docItem.verification_notes,
        verified_by: currentUser.uid,
        verified_at: new Date().toISOString(),
      },
      false
    );
  };

  if (candidates.length === 0) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Belum ada calon penguji untuk diverifikasi"
        description="Tambahkan calon penguji terlebih dahulu pada menu Manajemen Calon Penguji."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Verifikasi Persyaratan &amp; Dokumen Calon Penguji
          </h2>
          <p className="text-xs text-[#71817E]">
            Seluruh pendaftar jalur mandiri, undangan, maupun input admin melalui verifikasi standar sebelum dinyatakan Memenuhi Syarat.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value as 'all' | RegistrationSource)}
            aria-label="Filter jalur pendaftaran"
            className="min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="all">Semua Jalur</option>
            <option value="mandiri">Jalur Mandiri</option>
            <option value="undangan">Jalur Undangan</option>
            <option value="admin">Input Admin</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter status kelayakan"
            className="min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="all">Semua Status ({candidates.length})</option>
            <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
            <option value="dalam_pemeriksaan">Dalam Pemeriksaan</option>
            <option value="perlu_perbaikan">Perlu Perbaikan</option>
            <option value="memenuhi_syarat">Memenuhi Syarat</option>
            <option value="tidak_memenuhi_syarat">Tidak Memenuhi Syarat</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Candidate Selector List */}
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-[#E3ECE9] bg-[#F4F8F7] text-xs font-bold text-[#243331]">
            Daftar Antrean Calon ({filteredCandidates.length})
          </div>
          <div className="divide-y divide-[#E3ECE9] max-h-[600px] overflow-y-auto">
            {filteredCandidates.map((c) => {
              const selected = activeCandidate?.candidate_id === c.candidate_id;
              return (
                <button
                  key={c.candidate_id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.candidate_id);
                    setNotesInput(c.verification_notes || '');
                  }}
                  className={`w-full text-left p-4 flex items-start gap-3 transition-colors ${
                    selected ? 'bg-[#087F75]/8' : 'hover:bg-[#F4F8F7]'
                  }`}
                >
                  <CandidateAvatar name={c.name} photoUrl={c.photo_url} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold text-[#243331] truncate">
                      {formatCandidateFullName(c)}
                    </p>
                    <p className="text-xs text-[#71817E] truncate">
                      {CANDIDATE_TYPE_LABELS[c.candidate_type]} · {c.institution}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <EligibilityBadge status={c.eligibility_status} />
                      <RegistrationSourceBadge source={c.registration_source} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Verification Workspace */}
        {activeCandidate && (
          <div className="lg:col-span-2 space-y-5">
            {/* Candidate Summary */}
            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <CandidateAvatar
                    name={activeCandidate.name}
                    photoUrl={activeCandidate.photo_url}
                    size="lg"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#087F75]">
                      Unsur {CANDIDATE_TYPE_LABELS[activeCandidate.candidate_type]}
                    </p>
                    <h3 className="text-base font-bold text-[#243331]">
                      {formatCandidateFullName(activeCandidate)}
                    </h3>
                    <p className="text-xs text-[#71817E]">
                      {activeCandidate.institution} · NIDN/NUPTK: {activeCandidate.nidn_or_nuptk || '-'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <RegistrationSourceBadge source={activeCandidate.registration_source} />
                  <EligibilityBadge status={activeCandidate.eligibility_status} />
                </div>
              </div>
            </div>

            {/* 11-Point Checklist */}
            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-[#243331]">
                  Checklist Persyaratan Wajib ({CANDIDATE_TYPE_LABELS[activeCandidate.candidate_type]})
                </h4>
                <span className="text-xs font-semibold text-[#087F75] tabular-nums">
                  {Object.values(activeCandidate.checklist).filter(Boolean).length} / 11 Terpenuhi
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CANDIDATE_REQUIREMENTS_SPEC.map((item) => {
                  const checked = activeCandidate.checklist[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#087F75]/40 bg-[#087F75]/5 text-[#243331]'
                          : 'border-[#E3ECE9] bg-white text-[#71817E]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklistItem(item.key)}
                        className="mt-0.5 w-4 h-4 accent-[#087F75] shrink-0"
                      />
                      <span>
                        {activeCandidate.candidate_type === 'dosen'
                          ? item.dosenLabel
                          : item.pamongLabel}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Documents Review */}
            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
              <h4 className="text-sm font-bold text-[#243331]">
                Pemeriksaan Dokumen ({candidateDocs.length})
              </h4>
              {candidateDocs.length === 0 ? (
                <p className="text-xs text-[#71817E]">
                  Belum ada dokumen diunggah untuk calon ini.
                </p>
              ) : (
                <div className="space-y-3">
                  {candidateDocs.map((docItem) => (
                    <div
                      key={docItem.document_id}
                      className="rounded-xl border border-[#E3ECE9] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#087F75]" />
                          <div>
                            <p className="text-xs font-bold text-[#243331]">{docItem.document_type}</p>
                            <p className="text-[11px] text-[#71817E]">{docItem.file_name}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(docItem)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F75] hover:underline"
                        >
                          Buka Dokumen
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={
                            docNoteMap[docItem.document_id] ?? docItem.verification_notes ?? ''
                          }
                          onChange={(e) =>
                            setDocNoteMap({
                              ...docNoteMap,
                              [docItem.document_id]: e.target.value,
                            })
                          }
                          placeholder="Catatan verifikator dokumen..."
                          className="flex-1 rounded-xl border border-[#E3ECE9] px-3 py-1.5 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDocDecision(docItem, 'disetujui')}
                            className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDocDecision(docItem, 'perlu_perbaikan')}
                            className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            Perbaikan
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDocDecision(docItem, 'ditolak')}
                            className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                          >
                            Tolak
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingDoc(docItem)}
                            title="Hapus dokumen"
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Final Eligibility Decision */}
            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
              <h4 className="text-sm font-bold text-[#243331]">Keputusan Kelayakan Calon</h4>
              <textarea
                rows={3}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder={
                  activeCandidate.verification_notes ||
                  'Tuliskan catatan hasil verifikasi atau arahan perbaikan...'
                }
                className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs focus:border-[#087F75] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision('memenuhi_syarat')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Tetapkan Memenuhi Syarat
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision('perlu_perbaikan')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <AlertCircle className="w-4 h-4" />
                  Minta Perbaikan
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDecision('tidak_memenuhi_syarat')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-red-50 border border-red-200 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
                >
                  <XCircle className="w-4 h-4" />
                  Tolak Kelayakan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <DocumentPreviewModal docItem={previewDoc} onClose={() => setPreviewDoc(null)} />

      <ConfirmDeleteModal
        open={Boolean(deletingDoc)}
        title="Hapus Dokumen Pendaftar?"
        description="Berkas dokumen ini akan dihapus permanen dari daftar dokumen calon penguji."
        itemLabel={deletingDoc ? `${deletingDoc.document_type} — ${deletingDoc.file_name}` : undefined}
        loading={deleting}
        onCancel={() => setDeletingDoc(null)}
        onConfirm={handleConfirmDeleteDoc}
      />
    </div>
  );
};
