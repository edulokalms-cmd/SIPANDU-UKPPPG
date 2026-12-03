import React, { useEffect, useRef, useState } from 'react';
import {
  BellPlus,
  CheckCircle2,
  Megaphone,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import { APP_LOGO_IMAGE } from '../data/demoData';
import type { Announcement, RegistrationMode, SystemSettings } from '../types';
import {
  formatDateId,
  generateSafeId,
  REGISTRATION_MODE_DESCRIPTIONS,
  REGISTRATION_MODE_LABELS,
} from '../utils/formatters';

const REGISTRATION_MODES: RegistrationMode[] = ['terbuka', 'undangan', 'kombinasi'];
const SETTINGS_UNSAVED_KEY = 'sipandu_ukin_settings_unsaved_v1';

export const SystemSettingsPage: React.FC = () => {
  const { settings, announcements, saveSettings, saveAnnouncement, deleteAnnouncement, sendNotification } = useAppData();
  const { showToast } = useToast();

  const [form, setForm] = useState<SystemSettings>(settings);
  const [saving, setSaving] = useState(false);
  const lastSyncedSettingsRef = useRef<string>('');
  const hydratedRef = useRef(false);

  const settingsSig = JSON.stringify(settings);
  const formSig = JSON.stringify(form);
  const isDirty = hydratedRef.current && formSig !== settingsSig;

  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      lastSyncedSettingsRef.current = settingsSig;
      try {
        const raw = window.localStorage.getItem(SETTINGS_UNSAVED_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            form?: SystemSettings;
            baseSig?: string;
          };
          if (parsed?.form && parsed.baseSig === settingsSig) {
            setForm(parsed.form);
            return;
          }
        }
      } catch {
        // Ignore corrupted cache
      }
      setForm(settings);
      return;
    }

    // Sync from remote/context updates only if the user has no unsaved edits
    if (settingsSig !== lastSyncedSettingsRef.current) {
      if (JSON.stringify(form) === lastSyncedSettingsRef.current) {
        setForm(settings);
      }
      lastSyncedSettingsRef.current = settingsSig;
    }
  }, [settings, settingsSig, form]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      if (isDirty) {
        window.localStorage.setItem(
          SETTINGS_UNSAVED_KEY,
          JSON.stringify({
            form,
            baseSig: settingsSig,
          })
        );
      } else {
        window.localStorage.removeItem(SETTINGS_UNSAVED_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [form, isDirty, settingsSig]);

  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [deletingAnn, setDeletingAnn] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const handleConfirmDeleteAnnouncement = async () => {
    if (!deletingAnn) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(deletingAnn.announcement_id);
      setDeletingAnn(null);
    } catch (err) {
      showToast(
        'Gagal menghapus pengumuman',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings(form);
      lastSyncedSettingsRef.current = JSON.stringify(form);
      try {
        window.localStorage.removeItem(SETTINGS_UNSAVED_KEY);
      } catch {
        // ignore
      }
    } catch (err) {
      showToast(
        'Gagal menyimpan pengaturan',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    try {
      await saveAnnouncement(
        {
          announcement_id: generateSafeId('ann'),
          title: annTitle.trim(),
          content: annContent.trim(),
          created_at: new Date().toISOString(),
          is_active: true,
        },
        true
      );
      setAnnTitle('');
      setAnnContent('');
    } catch (err) {
      showToast(
        'Gagal menerbitkan pengumuman',
        'error',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleBroadcastNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    try {
      await sendNotification({
        target_uid: 'all',
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        type: 'info',
      });
      setNotifTitle('');
      setNotifMessage('');
    } catch (err) {
      showToast(
        'Gagal mengirim notifikasi',
        'error',
        err instanceof Error ? err.message : undefined
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#243331]">
          Pengaturan Mekanisme Pendaftaran &amp; Sistem
        </h2>
        <p className="text-xs text-[#71817E]">
          Tetapkan mekanisme pendaftaran calon penguji (Terbuka, Undangan, atau Kombinasi), identitas institusi, pengumuman, dan notifikasi.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Pengaturan Utama */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-2 rounded-2xl bg-white border border-[#E3ECE9] p-5 sm:p-6 shadow-sm space-y-5"
        >
          {/* Mekanisme Pendaftaran Section */}
          <div className="space-y-3 rounded-2xl bg-[#F4F8F7] border border-[#087F75]/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#075B55]">
                <ShieldCheck className="w-4.5 h-4.5 text-[#087F75]" />
                Mekanisme Pendaftaran Calon Penguji UKIN-UKPPPG
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#243331] cursor-pointer bg-white border border-[#E3ECE9] rounded-xl px-3 py-1.5">
                <input
                  type="checkbox"
                  checked={form.registration_open}
                  onChange={(e) => setForm({ ...form, registration_open: e.target.checked })}
                  className="w-4 h-4 accent-[#087F75]"
                />
                Buka Pendaftaran Calon Penguji
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {REGISTRATION_MODES.map((mode) => {
                const active = form.registration_mode === mode;
                return (
                  <label
                    key={mode}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-all ${
                      active
                        ? 'bg-white border-[#087F75] ring-1 ring-[#087F75]/30 shadow-xs'
                        : 'bg-white/80 border-[#E3ECE9] hover:border-[#087F75]/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="registration_mode"
                      value={mode}
                      checked={active}
                      onChange={() => setForm({ ...form, registration_mode: mode })}
                      className="mt-1 w-4 h-4 accent-[#087F75] shrink-0"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#243331]">
                          {REGISTRATION_MODE_LABELS[mode]}
                        </span>
                        {active && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087F75]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Dipilih
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#71817E] leading-relaxed">
                        {REGISTRATION_MODE_DESCRIPTIONS[mode]}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm font-bold text-[#243331]">
            <Settings className="w-4.5 h-4.5 text-[#087F75]" />
            Identitas Institusi &amp; Parameter Portal
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3.5">
            <img
              src={APP_LOGO_IMAGE}
              alt="Logo Institusi"
              className="w-12 h-12 rounded-xl object-contain p-0.5 bg-white border border-[#D6A928]/60"
            />
            <div className="text-xs">
              <p className="font-bold text-[#243331]">Palet Identitas Visual Resmi</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-[#087F75] inline-block" /> Primary Teal (#087F75)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-[#075B55] inline-block" /> Dark Teal (#075B55)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 rounded bg-[#D6A928] inline-block" /> Accent Gold (#D6A928)
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Aplikasi</label>
              <input
                type="text"
                value={form.app_name}
                onChange={(e) => setForm({ ...form, app_name: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Institusi</label>
              <input
                type="text"
                value={form.institution_name}
                onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Kepanjangan / Nama Lengkap Aplikasi</label>
              <input
                type="text"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Slogan</label>
              <input
                type="text"
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email Kontak PPG</label>
              <input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Telepon / Hotline</label>
              <input
                type="text"
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Alamat Sekretariat LPTK</label>
              <input
                type="text"
                value={form.contact_address}
                onChange={(e) => setForm({ ...form, contact_address: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Kuota Rekomendasi Default</label>
              <input
                type="number"
                min={1}
                max={25}
                value={form.default_max_selections}
                onChange={(e) =>
                  setForm({ ...form, default_max_selections: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.require_integrity_statement}
                  onChange={(e) =>
                    setForm({ ...form, require_integrity_statement: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#087F75]"
                />
                Wajibkan Pakta Integritas Pendaftar
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Catatan Kaki Laporan Resmi</label>
              <textarea
                rows={2}
                value={form.report_footer_note}
                onChange={(e) => setForm({ ...form, report_footer_note: e.target.value })}
                className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#075B55]">
              <ShieldCheck className="w-4 h-4" />
              Aturan validasi &amp; audit trail Firestore aktif
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>

        {/* Pengumuman & Siaran Notifikasi */}
        <div className="space-y-5">
          <form
            onSubmit={handleCreateAnnouncement}
            className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#243331]">
              <Megaphone className="w-4 h-4 text-[#087F75]" />
              Terbitkan Pengumuman
            </div>
            <input
              type="text"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Judul pengumuman..."
              className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-xs"
              required
            />
            <textarea
              rows={3}
              value={annContent}
              onChange={(e) => setAnnContent(e.target.value)}
              placeholder="Isi pengumuman resmi untuk calon penguji..."
              className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs"
              required
            />
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
            >
              Publikasikan Pengumuman
            </button>
          </form>

          <form
            onSubmit={handleBroadcastNotification}
            className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#243331]">
              <BellPlus className="w-4 h-4 text-[#D6A928]" />
              Kirim Notifikasi ke Semua Pengguna
            </div>
            <input
              type="text"
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Judul notifikasi..."
              className="w-full min-h-[40px] rounded-xl border border-[#E3ECE9] px-3 py-2 text-xs"
              required
            />
            <textarea
              rows={2}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder="Pesan singkat notifikasi..."
              className="w-full rounded-xl border border-[#E3ECE9] p-3 text-xs"
              required
            />
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-xl border border-[#087F75] bg-white px-4 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
            >
              Kirim Notifikasi Dalam Aplikasi
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#243331]">
                Daftar Pengumuman ({announcements.length})
              </p>
            </div>
            {announcements.length === 0 ? (
              <p className="text-xs text-[#71817E]">Belum ada pengumuman yang diterbitkan.</p>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {announcements.map((ann) => (
                  <div
                    key={ann.announcement_id}
                    className="rounded-xl bg-[#F4F8F7] border border-[#E3ECE9] p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#243331] truncate">{ann.title}</p>
                      <p className="text-[11px] text-[#71817E] line-clamp-2 mt-0.5">{ann.content}</p>
                      <p className="text-[10px] text-[#71817E] mt-1">{formatDateId(ann.created_at)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeletingAnn(ann)}
                      title="Hapus pengumuman"
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDeleteModal
        open={Boolean(deletingAnn)}
        title="Hapus Pengumuman?"
        description="Pengumuman ini akan dihapus dan tidak lagi ditampilkan pada halaman informasi pendaftar."
        itemLabel={deletingAnn?.title}
        loading={deleting}
        onCancel={() => setDeletingAnn(null)}
        onConfirm={handleConfirmDeleteAnnouncement}
      />
    </div>
  );
};
