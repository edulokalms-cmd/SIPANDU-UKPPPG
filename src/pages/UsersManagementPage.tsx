import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { EmptyState } from '../components/EmptyState';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import {
  prepareProfilePhotoDataUrl,
  uploadUserProfilePhoto,
} from '../services/firestoreService';
import {
  downloadVotersImportTemplateXlsx,
  parseImportedVotersFile,
  type ImportedUserRow,
} from '../services/reportExportService';
import type { UserProfile, UserRole } from '../types';
import { ELIGIBILITY_LABELS, generateSafeId, ROLE_LABELS } from '../utils/formatters';

export const UsersManagementPage: React.FC = () => {
  const { users, candidates, currentUser, isDemoMode, dataLoading, saveUser, deleteUser, importVotersBatch } = useAppData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    employee_id: '',
    institution: 'Universitas Hamzanwadi',
    faculty: 'Fakultas Ilmu Pendidikan',
    study_program: '',
    position: 'Dosen Tetap',
    phone: '',
    photo_url: '',
    role: 'calon_penguji' as UserRole,
    is_active: true,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<UserProfile | null>(null);
  const [deleteLinkedCand, setDeleteLinkedCand] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const linkedUserCandidates = useMemo(
    () => (deletingTarget ? candidates.filter((c) => c.applicant_uid === deletingTarget.uid) : []),
    [candidates, deletingTarget]
  );

  const openDeleteModal = (u: UserProfile) => {
    const linked = candidates.filter((c) => c.applicant_uid === u.uid);
    const hasProtectedStatus = linked.some((c) =>
      ['memenuhi_syarat', 'menunggu_verifikasi', 'dalam_pemeriksaan'].includes(c.eligibility_status)
    );
    setDeleteLinkedCand(linked.length > 0 && !hasProtectedStatus);
    setDeletingTarget(u);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await deleteUser(deletingTarget.uid, { deleteLinkedCandidate: deleteLinkedCand });
      setDeletingTarget(null);
    } catch (err) {
      showToast(
        'Gagal menghapus pengguna',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const roleCounts = useMemo(() => {
    const counts: Record<'all' | UserRole, number> = {
      all: users.length,
      calon_penguji: 0,
      pemilih: 0,
      admin: 0,
      pimpinan: 0,
      super_admin: 0,
    };
    users.forEach((u) => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [users]);

  const filtered = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employee_id.toLowerCase().includes(q) ||
        u.faculty.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormState({
      name: '',
      email: '',
      employee_id: '',
      institution: 'Universitas Hamzanwadi',
      faculty: 'Fakultas Ilmu Pendidikan',
      study_program: '',
      position: 'Dosen Tetap',
      phone: '',
      photo_url: '',
      role: 'calon_penguji',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setFormState({
      name: u.name,
      email: u.email,
      employee_id: u.employee_id,
      institution: u.institution,
      faculty: u.faculty,
      study_program: u.study_program,
      position: u.position,
      phone: u.phone,
      photo_url: u.photo_url || '',
      role: u.role,
      is_active: u.is_active,
    });
    setModalOpen(true);
  };

  const handleUserPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const targetUid = editingUser?.uid || generateSafeId('usr');
      const url = isDemoMode
        ? await prepareProfilePhotoDataUrl(file)
        : await uploadUserProfilePhoto(targetUid, file);
      setFormState((prev) => ({ ...prev, photo_url: url }));
      showToast('Foto profil siap disimpan', 'success');
    } catch (err) {
      showToast(
        'Gagal memproses foto profil',
        'error',
        err instanceof Error ? err.message : 'Pastikan format JPG/PNG/WEBP dan ukuran maksimal 5 MB.'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.email.includes('@')) {
      showToast('Validasi gagal', 'error', 'Nama lengkap dan alamat email yang valid wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await saveUser(
        {
          uid: editingUser ? editingUser.uid : generateSafeId('usr'),
          name: formState.name.trim(),
          email: formState.email.trim().toLowerCase(),
          employee_id: formState.employee_id.trim(),
          institution: formState.institution.trim(),
          faculty: formState.faculty.trim(),
          study_program: formState.study_program.trim(),
          position: formState.position.trim(),
          phone: formState.phone.trim(),
          photo_url: formState.photo_url.trim(),
          role: formState.role,
          is_active: formState.is_active,
          created_at: editingUser?.created_at,
        },
        !editingUser
      );
      setModalOpen(false);
    } catch (err) {
      showToast('Gagal menyimpan pengguna', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: UserProfile) => {
    await saveUser({ ...u, is_active: !u.is_active }, false);
  };

  const canManageRoles = currentUser?.role === 'super_admin';

  const existingEmails = useMemo(
    () => new Set(users.map((u) => u.email.toLowerCase())),
    [users]
  );

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">
            Manajemen Pengguna &amp; Pendaftar
          </h2>
          <p className="text-xs text-[#71817E]">
            Kelola akun calon penguji (dosen &amp; guru pamong), peran RBAC, aktivasi akun, serta impor daftar melalui Excel (.xlsx).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#087F75]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7] whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Impor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Pengguna
          </button>
        </div>
      </div>

      {/* Role Filter Tabs & Search */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter peran pengguna">
          {(
            [
              { key: 'all', label: 'Semua' },
              { key: 'calon_penguji', label: 'Calon Penguji' },
              { key: 'admin', label: 'Admin / Verifikator' },
              { key: 'pimpinan', label: 'Pimpinan / PPG' },
              { key: 'super_admin', label: 'Super Admin' },
              { key: 'pemilih', label: 'Pemilih' },
            ] as const
          ).map((tab) => {
            const active = roleFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setRoleFilter(tab.key);
                  setPage(1);
                }}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#087F75] text-white border-[#087F75]'
                    : 'bg-white text-[#243331] border-[#E3ECE9] hover:border-[#087F75]/40'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    active ? 'text-[#F4E7B5]' : 'text-[#71817E]'
                  }`}
                >
                  ({roleCounts[tab.key]})
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#71817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, email, NIP/NIDN, atau fakultas..."
            className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-4 py-2 text-sm focus:border-[#087F75] focus:outline-none"
          />
        </div>
      </div>

      {/* Table / Card List */}
      {dataLoading ? (
        <SkeletonLoader rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum ada data pengguna yang sesuai"
          description="Tambahkan akun pengguna secara manual atau impor daftar pemilih menggunakan berkas CSV/Excel."
          actionLabel="Tambah Pengguna"
          onAction={openCreateModal}
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                <tr>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">NIP / NIDN</th>
                  <th className="px-4 py-3">Fakultas / Prodi</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECE9]">
                {paginated.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#F4F8F7]/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <CandidateAvatar name={u.name} photoUrl={u.photo_url} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#243331] truncate">{u.name}</p>
                          <p className="text-xs text-[#71817E] truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#243331]">
                      {u.employee_id || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#71817E]">
                      <p className="text-[#243331] font-medium">{u.faculty || '-'}</p>
                      <p>{u.study_program || u.position}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#075B55]">
                      {ROLE_LABELS[u.role]}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-red-50 text-red-800 border-red-200'
                        }`}
                      >
                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="p-2 rounded-lg border border-[#E3ECE9] text-[#243331] hover:bg-[#F4F8F7]"
                          title="Edit pengguna"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {canManageRoles && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            className="p-2 rounded-lg border border-[#E3ECE9] text-[#243331] hover:bg-[#F4F8F7]"
                            title={u.is_active ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                          >
                            {u.is_active ? (
                              <UserX className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                        )}
                        {canManageRoles && u.uid !== currentUser?.uid && (
                          <button
                            type="button"
                            onClick={() => openDeleteModal(u)}
                            className="p-2 rounded-lg border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100"
                            title="Hapus pengguna"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (no horizontal overflow) */}
          <div className="md:hidden divide-y divide-[#E3ECE9]">
            {paginated.map((u) => (
              <div key={u.uid} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CandidateAvatar name={u.name} photoUrl={u.photo_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#243331] truncate">{u.name}</p>
                      <p className="text-xs text-[#71817E] truncate">{u.email}</p>
                    </div>
                  </div>
                  <span
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium shrink-0 ${
                      u.is_active
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {u.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="text-xs text-[#71817E] flex flex-wrap gap-x-2 gap-y-1">
                  <span>{ROLE_LABELS[u.role]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{u.employee_id || 'Tanpa NIP'}</span>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="flex-1 min-h-[40px] rounded-xl border border-[#E3ECE9] text-xs font-semibold text-[#243331]"
                  >
                    Edit Data
                  </button>
                  {canManageRoles && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className="min-h-[40px] px-3 rounded-xl border border-[#E3ECE9] text-xs font-semibold text-[#075B55]"
                    >
                      {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  )}
                  {canManageRoles && u.uid !== currentUser?.uid && (
                    <button
                      type="button"
                      onClick={() => openDeleteModal(u)}
                      className="min-h-[40px] px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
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

      {/* Modal Tambah / Edit Pengguna */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#243331]">
                {editingUser ? 'Edit Data Pengguna' : 'Tambah Pengguna Baru'}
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
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CandidateAvatar
                    name={formState.name || 'Pengguna'}
                    photoUrl={formState.photo_url}
                    size="md"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-[#243331]">Foto Profil Pengguna</p>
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
                      onChange={handleUserPhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {formState.photo_url && (
                    <button
                      type="button"
                      onClick={() => setFormState((prev) => ({ ...prev, photo_url: '' }))}
                      className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                      title="Hapus foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Nama Lengkap &amp; Gelar *</label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Email *</label>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">NIP / NIDN / NIDK</label>
                  <input
                    type="text"
                    value={formState.employee_id}
                    onChange={(e) => setFormState({ ...formState, employee_id: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Fakultas / Unit</label>
                  <input
                    type="text"
                    value={formState.faculty}
                    onChange={(e) => setFormState({ ...formState, faculty: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Program Studi</label>
                  <input
                    type="text"
                    value={formState.study_program}
                    onChange={(e) => setFormState({ ...formState, study_program: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={formState.position}
                    onChange={(e) => setFormState({ ...formState, position: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nomor Telepon</label>
                  <input
                    type="text"
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Role Hak Akses</label>
                  <select
                    value={formState.role}
                    disabled={!canManageRoles}
                    onChange={(e) => setFormState({ ...formState, role: e.target.value as UserRole })}
                    className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm focus:border-[#087F75] focus:outline-none disabled:bg-[#F4F8F7]"
                  >
                    <option value="calon_penguji">Calon Penguji (Dosen / Guru Pamong)</option>
                    <option value="admin">Admin / Verifikator</option>
                    <option value="pimpinan">Pimpinan / Pengelola PPG</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="pemilih">Pemilih / Penilai</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.is_active}
                      onChange={(e) => setFormState({ ...formState, is_active: e.target.checked })}
                      className="w-4 h-4 accent-[#087F75]"
                    />
                    Akun Aktif
                  </label>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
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
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ExcelImportModal<ImportedUserRow>
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Impor Data Pengguna & Pemilih (.xlsx)"
        subtitle="Unduh template Excel (.xlsx), lengkapi data dosen atau tenaga akademik, lalu unggah untuk pratinjau."
        templateFileName="Template_Impor_Pengguna_SIPANDU_UKIN.xlsx"
        onDownloadTemplate={downloadVotersImportTemplateXlsx}
        parseFile={parseImportedVotersFile}
        isDuplicateRow={(row) => existingEmails.has(row.email.toLowerCase())}
        previewColumns={[
          { header: 'Nama Lengkap', render: (r) => <span className="font-semibold text-[#243331]">{r.name}</span> },
          { header: 'Email', render: (r) => r.email },
          { header: 'NIP/NIDN', render: (r) => <span className="font-mono">{r.employee_id || '-'}</span> },
          { header: 'Fakultas', render: (r) => r.faculty },
          { header: 'Role', render: (r) => ROLE_LABELS[r.role] },
        ]}
        onConfirmImport={importVotersBatch}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingTarget)}
        title="Hapus Data Pengguna?"
        description="Data profil akun pada daftar pengguna akan dihapus. Catatan: bila hanya ingin memblokir akses login akun ini, gunakan tombol Nonaktifkan."
        itemLabel={deletingTarget ? `${deletingTarget.name} (${deletingTarget.email})` : undefined}
        loading={deleting}
        onCancel={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDeleteUser}
      >
        {linkedUserCandidates.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2 text-xs">
            <p className="font-semibold text-amber-900">
              Akun ini terhubung dengan {linkedUserCandidates.length} berkas pada menu Data Calon Penguji:
            </p>
            <ul className="list-disc pl-4 text-amber-800 space-y-0.5">
              {linkedUserCandidates.map((c) => (
                <li key={c.candidate_id}>
                  {c.name} — <span className="font-semibold">{ELIGIBILITY_LABELS[c.eligibility_status]}</span>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2 pt-1 text-[#243331] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={deleteLinkedCand}
                onChange={(e) => setDeleteLinkedCand(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-red-600 shrink-0"
              />
              <span>
                Sekaligus hapus data pada menu <strong>Data Calon Penguji</strong> beserta dokumen unggahannya
              </span>
            </label>
          </div>
        )}
      </ConfirmDeleteModal>
    </div>
  );
};
