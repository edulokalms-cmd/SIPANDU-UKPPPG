import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  MailPlus,
  Search,
  Send,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { EmptyState } from '../components/EmptyState';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { InvitationStatusBadge } from '../components/StatusBadge';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import {
  downloadInvitationsImportTemplateXlsx,
  parseImportedInvitationsFile,
  type ImportedInvitationRow,
} from '../services/reportExportService';
import type { CandidateInvitation, CandidateType, InvitationStatus } from '../types';
import {
  CANDIDATE_TYPE_LABELS,
  ELIGIBILITY_LABELS,
  formatDateTimeId,
  REGISTRATION_MODE_LABELS,
} from '../utils/formatters';

export const InvitationsPage: React.FC = () => {
  const {
    invitations,
    candidates,
    settings,
    createInvitation,
    revokeInvitation,
    deleteInvitation,
    importInvitationsBatch,
  } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvitationStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<CandidateInvitation | null>(null);
  const [deleteLinkedCand, setDeleteLinkedCand] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const linkedInvCandidate = useMemo(() => {
    if (!deletingTarget) return undefined;
    return candidates.find(
      (c) =>
        (deletingTarget.candidate_id && c.candidate_id === deletingTarget.candidate_id) ||
        c.invitation_id === deletingTarget.invitation_id
    );
  }, [candidates, deletingTarget]);

  const openDeleteModal = (inv: CandidateInvitation) => {
    const linked = candidates.find(
      (c) =>
        (inv.candidate_id && c.candidate_id === inv.candidate_id) ||
        c.invitation_id === inv.invitation_id
    );
    const shouldAutoClean = Boolean(
      linked && ['draft', 'perlu_perbaikan', 'tidak_memenuhi_syarat'].includes(linked.eligibility_status)
    );
    setDeleteLinkedCand(shouldAutoClean);
    setDeletingTarget(inv);
  };

  const handleConfirmDeleteInvitation = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await deleteInvitation(deletingTarget.invitation_id, {
        deleteLinkedCandidate: deleteLinkedCand,
      });
      setDeletingTarget(null);
    } catch (err) {
      showToast(
        'Gagal menghapus undangan',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const [form, setForm] = useState({
    invited_name: '',
    invited_email: '',
    candidate_type: 'dosen' as CandidateType,
    institution: 'Universitas Hamzanwadi',
    faculty: 'Fakultas Ilmu Pendidikan',
    study_program: '',
    nidn_or_nuptk: '',
    phone: '',
    notes: '',
    preRegisterCandidate: true,
  });

  const existingActiveEmails = useMemo(
    () =>
      new Set(
        invitations.filter((i) => i.status !== 'revoked').map((i) => i.invited_email.toLowerCase())
      ),
    [invitations]
  );

  const counts = useMemo(
    () => ({
      total: invitations.length,
      pending: invitations.filter((i) => i.status === 'pending').length,
      claimed: invitations.filter((i) => i.status === 'claimed').length,
      completed: invitations.filter((i) => i.status === 'completed').length,
    }),
    [invitations]
  );

  const filtered = useMemo(() => {
    return invitations.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        inv.invited_name.toLowerCase().includes(q) ||
        inv.invited_email.toLowerCase().includes(q) ||
        inv.invitation_code.toLowerCase().includes(q) ||
        inv.institution.toLowerCase().includes(q)
      );
    });
  }, [invitations, statusFilter, search]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast('Kode undangan disalin', 'success', code);
    } catch {
      showToast('Kode undangan', 'info', code);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.invited_name.trim() || !form.invited_email.includes('@')) {
      showToast('Validasi gagal', 'error', 'Nama calon penguji dan alamat email valid wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await createInvitation(form);
      setModalOpen(false);
      setForm({
        invited_name: '',
        invited_email: '',
        candidate_type: 'dosen',
        institution: 'Universitas Hamzanwadi',
        faculty: 'Fakultas Ilmu Pendidikan',
        study_program: '',
        nidn_or_nuptk: '',
        phone: '',
        notes: '',
        preRegisterCandidate: true,
      });
    } catch (err) {
      showToast('Gagal membuat undangan', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Undangan &amp; Pra-Pendaftaran Calon Penguji
          </h2>
          <p className="text-xs text-[#71817E]">
            Undang atau daftarkan calon penguji unsur Dosen dan Guru Pamong agar melengkapi biodata dan dokumen secara mandiri.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#087F75]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Impor Undangan (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
          >
            <MailPlus className="w-4 h-4" />
            Undang Calon Penguji
          </button>
        </div>
      </div>

      {/* Registration Mode Status Banner */}
      <div className="rounded-2xl bg-[#F4E7B5]/45 border border-[#D6A928]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-[#064A45]">
          <p className="font-bold">
            Mekanisme Aktif Saat Ini: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
          </p>
          <p className="mt-0.5 text-[#243331]/80">
            {settings.registration_mode === 'terbuka'
              ? 'Perhatian: Mode saat ini adalah Terbuka (Mandiri). Aktifkan mode Undangan atau Kombinasi agar calon dapat mengklaim undangan.'
              : 'Calon yang diundang dapat masuk dengan email terdaftar untuk mengklaim undangan dan melengkapi dokumen.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="min-h-[36px] shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-[#075B55]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5" />
          Atur Mekanisme
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Undangan', value: counts.total, icon: MailPlus },
          { label: 'Menunggu Calon', value: counts.pending, icon: Send },
          { label: 'Sedang Dilengkapi', value: counts.claimed, icon: Clock },
          { label: 'Selesai Diajukan', value: counts.completed, icon: CheckCircle2 },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#71817E]">{k.label}</span>
                <div className="w-8 h-8 rounded-xl bg-[#F4F8F7] text-[#087F75] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#243331] tabular-nums">{k.value}</p>
            </div>
          );
        })}
      </div>

      {/* Search & Status Filter */}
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
            placeholder="Cari nama calon, email undangan, kode, atau instansi..."
            className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm focus:border-[#087F75] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | InvitationStatus);
            setPage(1);
          }}
          className="min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-medium text-[#243331]"
        >
          <option value="all">Semua Status ({invitations.length})</option>
          <option value="pending">Menunggu Calon</option>
          <option value="claimed">Sedang Dilengkapi</option>
          <option value="completed">Selesai Diajukan</option>
          <option value="revoked">Dibatalkan</option>
        </select>
      </div>

      {/* Table / Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={MailPlus}
          title="Belum ada undangan calon penguji"
          description="Terbitkan undangan baru atau impor daftar undangan melalui template Excel (.xlsx)."
          actionLabel="Undang Calon Penguji"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-4 py-3">Calon Diundang</th>
                  <th className="px-4 py-3">Kode Undangan</th>
                  <th className="px-4 py-3">Unsur &amp; Instansi</th>
                  <th className="px-4 py-3">Status Undangan</th>
                  <th className="px-4 py-3">Diperbarui</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {paginated.map((inv) => {
                  const linkedCand = inv.candidate_id
                    ? candidates.find((c) => c.candidate_id === inv.candidate_id)
                    : undefined;
                  return (
                    <tr key={inv.invitation_id} className="hover:bg-[#F4F8F7]/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#243331]">{inv.invited_name}</p>
                        <p className="text-xs text-[#71817E]">{inv.invited_email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(inv.invitation_code)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3ECE9] bg-[#F4F8F7] px-2.5 py-1 text-xs font-mono font-semibold text-[#075B55] hover:border-[#087F75]"
                          title="Salin kode undangan"
                        >
                          {inv.invitation_code}
                          <Copy className="w-3 h-3" />
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#71817E]">
                        <p className="font-semibold text-[#243331]">
                          {CANDIDATE_TYPE_LABELS[inv.candidate_type]}
                        </p>
                        <p className="truncate max-w-[220px]">{inv.institution}</p>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <InvitationStatusBadge status={inv.status} />
                        {linkedCand && (
                          <p className="text-[11px] text-[#71817E]">
                            Berkas: {linkedCand.eligibility_status.replace(/_/g, ' ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#71817E] tabular-nums">
                        {formatDateTimeId(inv.updated_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(inv.status === 'pending' || inv.status === 'claimed') && (
                            <button
                              type="button"
                              onClick={() => revokeInvitation(inv.invitation_id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Batalkan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDeleteModal(inv)}
                            title="Hapus undangan"
                            className="p-2 rounded-lg border border-red-200 bg-red-50/80 text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#E3ECE9]">
            {paginated.map((inv) => (
              <div key={inv.invitation_id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#243331]">{inv.invited_name}</p>
                    <p className="text-xs text-[#71817E]">{inv.invited_email}</p>
                  </div>
                  <InvitationStatusBadge status={inv.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-[#71817E]">
                  <span>
                    {CANDIDATE_TYPE_LABELS[inv.candidate_type]} · {inv.institution}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(inv.invitation_code)}
                    className="font-mono font-semibold text-[#075B55] inline-flex items-center gap-1"
                  >
                    {inv.invitation_code}
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex gap-2">
                  {(inv.status === 'pending' || inv.status === 'claimed') && (
                    <button
                      type="button"
                      onClick={() => revokeInvitation(inv.invitation_id)}
                      className="flex-1 min-h-[38px] rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800"
                    >
                      Batalkan Undangan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openDeleteModal(inv)}
                    className="min-h-[38px] px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 inline-flex items-center justify-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>

          <DataTablePagination
            currentPage={page}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Modal Terbitkan Undangan */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#243331]">
                Undang / Daftarkan Calon Penguji
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#71817E] hover:text-[#243331]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Nama Lengkap &amp; Gelar *</label>
                <input
                  type="text"
                  value={form.invited_name}
                  onChange={(e) => setForm({ ...form, invited_name: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Email Calon (Login) *</label>
                  <input
                    type="email"
                    value={form.invited_email}
                    onChange={(e) => setForm({ ...form, invited_email: e.target.value })}
                    placeholder="nama@hamzanwadi.ac.id"
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                    required
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <label className="block text-xs font-semibold mb-1">NIDN / NUPTK</label>
                  <input
                    type="text"
                    value={form.nidn_or_nuptk}
                    onChange={(e) => setForm({ ...form, nidn_or_nuptk: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">No. HP / WA</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Catatan Undangan</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Arahan untuk calon penguji..."
                  className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.preRegisterCandidate}
                  onChange={(e) => setForm({ ...form, preRegisterCandidate: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-[#087F75]"
                />
                <span>
                  <strong>Sekaligus daftarkan biodata awal calon</strong> — Membuat draft data calon penguji sehingga calon tinggal melengkapi data dan mengunggah dokumen.
                </span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold text-[#243331]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45] disabled:opacity-50"
                >
                  {saving ? 'Menerbitkan...' : 'Terbitkan Undangan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ExcelImportModal<ImportedInvitationRow>
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Impor Undangan Calon Penguji (.xlsx)"
        subtitle="Unduh template Excel (.xlsx), isi daftar email calon Dosen/Guru Pamong yang diundang, lalu unggah untuk menerbitkan undangan."
        templateFileName="Template_Undangan_Calon_Penguji_UHAM.xlsx"
        onDownloadTemplate={downloadInvitationsImportTemplateXlsx}
        parseFile={parseImportedInvitationsFile}
        isDuplicateRow={(row) => existingActiveEmails.has(row.invited_email.toLowerCase())}
        previewColumns={[
          { header: 'Nama Calon', render: (r) => <span className="font-semibold">{r.invited_name}</span> },
          { header: 'Email', render: (r) => r.invited_email },
          { header: 'Unsur', render: (r) => CANDIDATE_TYPE_LABELS[r.candidate_type] },
          { header: 'Instansi', render: (r) => r.institution },
        ]}
        onConfirmImport={importInvitationsBatch}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingTarget)}
        title="Hapus Data Undangan?"
        description="Data undangan calon penguji ini akan dihapus dari daftar undangan."
        itemLabel={
          deletingTarget
            ? `${deletingTarget.invited_name} (${deletingTarget.invited_email} · ${deletingTarget.invitation_code})`
            : undefined
        }
        loading={deleting}
        onCancel={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDeleteInvitation}
      >
        {linkedInvCandidate && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2 text-xs">
            <p className="font-semibold text-amber-900">
              Undangan ini terhubung dengan data calon penguji (Status: {ELIGIBILITY_LABELS[linkedInvCandidate.eligibility_status]}).
            </p>
            <label className="flex items-start gap-2 pt-0.5 text-[#243331] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={deleteLinkedCand}
                onChange={(e) => setDeleteLinkedCand(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-red-600 shrink-0"
              />
              <span>
                Sekaligus hapus data calon tersebut di menu <strong>Data Calon Penguji</strong> &amp; dokumennya
              </span>
            </label>
          </div>
        )}
      </ConfirmDeleteModal>
    </div>
  );
};
