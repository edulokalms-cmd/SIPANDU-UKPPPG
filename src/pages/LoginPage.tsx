import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogIn,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAppData } from '../contexts/AppDataContext';
import { useToast } from '../contexts/ToastContext';
import { APP_LOGO_IMAGE, HERO_BANNER_IMAGE } from '../data/demoData';
import {
  REGISTRATION_MODE_DESCRIPTIONS,
  REGISTRATION_MODE_LABELS,
} from '../utils/formatters';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const LoginPage: React.FC = () => {
  const {
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    sendResetPassword,
    enterDemoMode,
    pendingActivation,
    emailVerificationRequired,
    authUser,
    pendingVerificationEmail,
    currentUser,
    logout,
    settings,
  } = useAppData();
  const { showToast } = useToast();

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);

  const [helpOpen, setHelpOpen] = useState(false);

  const verificationEmail = pendingVerificationEmail || authUser?.email;

  if (emailVerificationRequired && verificationEmail) {
    return (
      <div className="min-h-screen bg-[#F4F8F7] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-[#E3ECE9] p-6 sm:p-8 shadow-sm text-center">
          <img
            src={APP_LOGO_IMAGE}
            alt="Logo Universitas Hamzanwadi"
            className="w-16 h-16 rounded-2xl mx-auto object-contain p-1 bg-white border border-[#D6A928]/50"
          />
          <h1 className="mt-4 text-xl font-bold text-[#243331]">
            Verifikasi Alamat Email Diperlukan
          </h1>
          <p className="mt-2 text-sm text-[#71817E] leading-relaxed">
            Tautan verifikasi telah dikirim ke{' '}
            <strong className="text-[#243331]">{verificationEmail}</strong>. Silakan klik tautan pada email Anda, lalu muat ulang halaman ini.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] py-2.5 text-sm font-semibold text-white hover:bg-[#064A45] transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Saya Sudah Verifikasi, Lanjutkan
            </button>
            <button
              type="button"
              onClick={() => resendVerificationEmail()}
              className="w-full min-h-[42px] rounded-xl border border-[#087F75]/35 py-2.5 text-xs font-semibold text-[#075B55] hover:bg-[#F4F8F7]"
            >
              Kirim Ulang Email Verifikasi
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[42px] rounded-xl border border-[#E3ECE9] py-2.5 text-xs font-medium text-[#71817E] hover:bg-[#F4F8F7]"
            >
              Keluar &amp; Gunakan Akun Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pendingActivation && currentUser) {
    return (
      <div className="min-h-screen bg-[#F4F8F7] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-[#E3ECE9] p-6 sm:p-8 shadow-sm text-center">
          <img
            src={APP_LOGO_IMAGE}
            alt="Logo Universitas Hamzanwadi"
            className="w-16 h-16 rounded-2xl mx-auto object-contain p-1 bg-white border border-[#D6A928]/50"
          />
          <h1 className="mt-4 text-xl font-bold text-[#243331]">
            Pendaftaran Sedang Ditutup / Akun Nonaktif
          </h1>
          <p className="mt-2 text-sm text-[#71817E] leading-relaxed">
            Akun Anda (<strong className="text-[#243331]">{currentUser.email}</strong>) belum dapat mengakses portal karena pendaftaran baru sedang ditutup atau akun dinonaktifkan oleh Administrator PPG {settings.institution_name}.
          </p>
          <div className="mt-5 rounded-xl bg-[#F4E7B5]/50 border border-[#D6A928]/40 p-3.5 text-xs text-[#064A45] text-left">
            Hubungi pengelola PPG {settings.institution_name} ({settings.contact_email}) untuk informasi jadwal pembukaan pendaftaran atau aktivasi akun.
          </div>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => enterDemoMode('calon_penguji')}
              className="w-full rounded-xl bg-[#087F75] py-2.5 text-sm font-semibold text-white hover:bg-[#064A45] transition-colors"
            >
              Jelajahi Mode Demo (DEMO)
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full rounded-xl border border-[#E3ECE9] py-2.5 text-sm font-medium text-[#243331] hover:bg-[#F4F8F7]"
            >
              Keluar dan Ganti Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }
    if (authTab === 'register' && fullName.trim().length < 2) {
      setErrorMsg('Nama lengkap wajib diisi untuk pendaftaran akun baru.');
      return;
    }
    setLoading(true);
    try {
      if (authTab === 'login') {
        await loginWithEmail(email, password, rememberMe);
      } else {
        await registerWithEmail(fullName, email, password);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau gagal diproses.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSending(true);
    try {
      await sendResetPassword(resetEmail);
      setForgotOpen(false);
      setResetEmail('');
    } catch (err) {
      showToast(
        'Gagal mengirim reset password',
        'error',
        err instanceof Error ? err.message : 'Periksa alamat email Anda.'
      );
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8F7] flex flex-col lg:flex-row">
      {/* Left Brand & Academic Context Panel */}
      <div className="lg:w-1/2 bg-gradient-to-br from-[#075B55] via-[#075B55] to-[#064A45] text-white p-6 sm:p-10 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#087F75]/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 w-80 h-80 rounded-full bg-[#D6A928]/10 blur-3xl"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={APP_LOGO_IMAGE}
              alt="Logo Universitas Hamzanwadi"
              className="w-11 h-11 rounded-xl bg-white object-contain p-0.5 border border-[#D6A928] shadow-sm"
            />
            <div>
              <p className="text-base font-bold tracking-tight">{settings.app_name}</p>
              <p className="text-xs text-[#F4E7B5]">{settings.institution_name}</p>
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="relative z-10 my-7 lg:my-8 space-y-6">
          {/* Campus Visual Showcase */}
          <div className="group relative rounded-2xl overflow-hidden border border-[#D6A928]/45 ring-1 ring-white/15 shadow-2xl bg-[#064A45] aspect-[16/10] sm:aspect-[4/3] max-h-60 sm:max-h-72 lg:max-h-80 w-full">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Gedung Kampus Universitas Hamzanwadi"
              className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.02]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#064A45]/95 via-[#064A45]/40 to-[#064A45]/10"
            />
            <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 flex items-end justify-between gap-3">
              <div className="border-l-2 border-[#D6A928] pl-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-widest text-[#F4E7B5]">
                  LPTK Penyelenggara PPG
                </p>
                <p className="text-sm sm:text-base font-bold text-white leading-snug">
                  Kampus {settings.institution_name}
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-white/85 leading-relaxed max-w-lg">
                  Jl. TGKH. M. Zainuddin Abdul Madjid No. 132, Pancor, Kecamatan Selong, Kabupaten Lombok Timur, Nusa Tenggara Barat 83611
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F4E7B5]">
              {settings.full_name}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight text-balance">
              {settings.app_name} — {settings.institution_name}
            </h1>
            <p className="text-sm text-white/85 leading-relaxed max-w-xl">
              Pendaftaran, pengelolaan data, verifikasi persyaratan, dan administrasi calon penguji UKIN-UKPPPG bagi calon penguji dosen, guru pamong, administrator, dan pengelola PPG.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-[#064A45]/90 border border-white/10 border-l-2 border-l-[#D6A928]/80 p-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-[#F4E7B5] text-xs font-semibold">
                <UserCheck className="w-4 h-4 shrink-0" />
                3 Mekanisme Pendaftaran
              </div>
              <p className="mt-1 text-xs text-white/75 leading-relaxed">
                Mendukung pendaftaran Terbuka (Mandiri), Undangan Resmi, maupun Kombinasi sesuai kebijakan LPTK.
              </p>
            </div>
            <div className="rounded-xl bg-[#064A45]/90 border border-white/10 border-l-2 border-l-[#D6A928]/80 p-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-[#F4E7B5] text-xs font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Administrasi &amp; Verifikasi Terpadu
              </div>
              <p className="mt-1 text-xs text-white/75 leading-relaxed">
                Seluruh pendaftar mengikuti pemeriksaan 11 persyaratan wajib dan verifikasi dokumen oleh Admin PPG.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-white/75">
          <span>{settings.app_name} · {settings.institution_name}</span>
          <span className="text-[#F4E7B5]/95 font-medium">&ldquo;{settings.slogan}&rdquo;</span>
        </div>
      </div>

      {/* Right Login / Register Card */}
      <div className="lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-md space-y-5">
          {/* Active Registration Mechanism Info Banner */}
          <div className="rounded-2xl bg-white border border-[#087F75]/30 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#075B55]">
                <CheckCircle2 className="w-4 h-4 text-[#087F75]" />
                Mekanisme Aktif: {REGISTRATION_MODE_LABELS[settings.registration_mode]}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                  settings.registration_open
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                {settings.registration_open ? 'Dibuka' : 'Ditutup'}
              </span>
            </div>
            <p className="text-xs text-[#71817E] leading-relaxed">
              {REGISTRATION_MODE_DESCRIPTIONS[settings.registration_mode]}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E3ECE9] p-6 sm:p-8 shadow-sm">
            {/* Tab Switcher: Login vs Daftar Akun Mandiri */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F8F7] border border-[#E3ECE9] rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setErrorMsg('');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  authTab === 'login' ? 'bg-[#087F75] text-white shadow-xs' : 'text-[#71817E] hover:text-[#243331]'
                }`}
              >
                Masuk ke Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setErrorMsg('');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  authTab === 'register' ? 'bg-[#087F75] text-white shadow-xs' : 'text-[#71817E] hover:text-[#243331]'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-xl font-bold text-[#243331]">
                {authTab === 'login'
                  ? 'Masuk ke Sistem Pendaftaran'
                  : 'Registrasi Akun Calon Penguji'}
              </h2>
              <p className="mt-1 text-xs text-[#71817E] leading-relaxed">
                {authTab === 'login'
                  ? 'Masuk menggunakan akun Google atau email untuk mendaftar, mengklaim undangan, atau memantau status verifikasi.'
                  : 'Buat akun baru untuk Dosen atau Guru Pamong. Untuk akses terverifikasi instan, gunakan tombol Akun Google di bawah.'}
              </p>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {/* Primary Google Auth */}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl border border-[#087F75]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#075B55] hover:bg-[#F4F8F7] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
            >
              <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {authTab === 'login' ? 'Masuk dengan Akun Google' : 'Daftar / Masuk Cepat dengan Google'}
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E3ECE9]" />
              <span className="text-xs text-[#71817E]">atau email &amp; kata sandi</span>
              <div className="h-px flex-1 bg-[#E3ECE9]" />
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authTab === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#243331] mb-1.5">
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Dr. Lalu Wirahadi, M.Pd."
                    className="w-full min-h-[44px] rounded-xl border border-[#E3ECE9] bg-white px-3.5 py-2 text-sm text-[#243331] focus:border-[#087F75] focus:outline-none focus:ring-2 focus:ring-[#087F75]/20"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#243331] mb-1.5">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#71817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@hamzanwadi.ac.id"
                    className="w-full min-h-[44px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-3.5 py-2 text-sm text-[#243331] focus:border-[#087F75] focus:outline-none focus:ring-2 focus:ring-[#087F75]/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#243331] mb-1.5">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#71817E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authTab === 'register' ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                    className="w-full min-h-[44px] rounded-xl border border-[#E3ECE9] bg-white pl-10 pr-11 py-2 text-sm text-[#243331] focus:border-[#087F75] focus:outline-none focus:ring-2 focus:ring-[#087F75]/20"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#71817E] hover:text-[#243331]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authTab === 'login' && (
                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 text-[#243331] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-[#E3ECE9] accent-[#087F75]"
                    />
                    Ingat saya
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="font-semibold text-[#087F75] hover:text-[#064A45]"
                  >
                    Lupa password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl bg-[#087F75] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#064A45] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {authTab === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    {loading ? 'Memproses...' : 'Masuk ke Portal'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {loading ? 'Mendaftarkan Akun...' : 'Buat Akun & Verifikasi Email'}
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#E3ECE9] flex items-center justify-between text-xs text-[#71817E]">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex items-center gap-1.5 font-medium text-[#075B55] hover:underline"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Panduan Pendaftaran
              </button>
              <span>LPTK {settings.institution_name}</span>
            </div>
          </div>

          {/* Mode Demo Box — Simulasi Calon Penguji / Pendaftar */}
          <div className="rounded-2xl bg-[#F4E7B5]/45 border border-[#D6A928]/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#075B55] shrink-0" />
                <span className="text-xs font-bold text-[#064A45] truncate">
                  MODE DEMO — Simulasi Pendaftaran
                </span>
              </div>
              <span className="text-[10px] font-semibold bg-white px-2 py-0.5 rounded border border-[#D6A928]/50 text-[#064A45] whitespace-nowrap shrink-0">
                SIMULASI LOKAL
              </span>
            </div>
            <p className="text-xs text-[#243331]/85 mb-3 leading-relaxed">
              Uji coba alur pengisian formulir pendaftaran, checklist persyaratan, unggah dokumen, dan status verifikasi sebagai Calon Penguji tanpa mengubah data produksi:
            </p>
            <button
              type="button"
              onClick={() => enterDemoMode('calon_penguji')}
              className="w-full min-h-[42px] rounded-xl bg-white border border-[#D6A928]/50 px-4 py-2 text-xs font-semibold text-[#075B55] hover:bg-[#087F75] hover:text-white hover:border-[#087F75] transition-colors whitespace-nowrap"
            >
              Masuk Simulasi Calon Penguji / Pendaftar (Demo)
            </button>
          </div>
        </div>
      </div>

      {/* Modal Lupa Password */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#243331]">Reset Kata Sandi</h3>
            <p className="mt-1 text-xs text-[#71817E]">
              Masukkan alamat email yang terdaftar untuk menerima tautan pemulihan kata sandi.
            </p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="email@hamzanwadi.ac.id"
                className="w-full min-h-[44px] rounded-xl border border-[#E3ECE9] px-3.5 py-2 text-sm focus:border-[#087F75] focus:outline-none"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="rounded-xl border border-[#E3ECE9] px-4 py-2 text-xs font-semibold text-[#243331]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetSending}
                  className="rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45]"
                >
                  {resetSending ? 'Mengirim...' : 'Kirim Tautan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bantuan */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-xl">
            <div className="flex items-center gap-2 mb-3">
              <MailCheck className="w-5 h-5 text-[#087F75]" />
              <h3 className="text-base font-bold text-[#243331]">
                Panduan 3 Mekanisme Pendaftaran
              </h3>
            </div>
            <div className="space-y-2.5 text-xs text-[#71817E] leading-relaxed">
              <p>
                <strong className="text-[#243331]">1. Pendaftaran Terbuka:</strong> Dosen &amp; Guru Pamong membuat akun atau login dengan Google, mengisi formulir serta dokumen, lalu diverifikasi Admin.
              </p>
              <p>
                <strong className="text-[#243331]">2. Pendaftaran Melalui Undangan:</strong> Admin menerbitkan undangan berbasis email calon penguji, lalu calon login menggunakan email tersebut untuk melengkapi berkas.
              </p>
              <p>
                <strong className="text-[#243331]">3. Kombinasi:</strong> Jalur mandiri dan undangan dibuka bersamaan dan masuk ke antrean verifikasi yang sama.
              </p>
              <p className="pt-1">
                Kontak resmi PPG {settings.institution_name}:{' '}
                <strong className="text-[#243331]">{settings.contact_email}</strong> · {settings.contact_phone}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#087F75] py-2.5 text-sm font-semibold text-white hover:bg-[#064A45]"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
