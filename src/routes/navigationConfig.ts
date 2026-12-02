import {
  Activity,
  Award,
  BarChart3,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  History,
  Home,
  Info,
  LayoutDashboard,
  MailPlus,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '../types';

export interface NavItem {
  label: string;
  shortLabel: string;
  path: string;
  icon: LucideIcon;
  mobilePrimary?: boolean;
}

export const ROLE_NAVIGATION: Record<UserRole, NavItem[]> = {
  super_admin: [
    { label: 'Dashboard', shortLabel: 'Dashboard', path: '/', icon: LayoutDashboard, mobilePrimary: true },
    { label: 'Pengguna & Pendaftar', shortLabel: 'Pengguna', path: '/users', icon: Users },
    { label: 'Undangan Calon', shortLabel: 'Undangan', path: '/invitations', icon: MailPlus, mobilePrimary: true },
    { label: 'Data Calon Penguji', shortLabel: 'Calon', path: '/candidates', icon: Award },
    { label: 'Verifikasi Pendaftar', shortLabel: 'Verifikasi', path: '/verification', icon: ClipboardCheck, mobilePrimary: true },
    { label: 'Gelombang Pendaftaran', shortLabel: 'Gelombang', path: '/events', icon: CalendarClock },
    { label: 'Monitoring Partisipasi', shortLabel: 'Monitoring', path: '/monitoring', icon: Activity },
    { label: 'Rekapitulasi & Analisis', shortLabel: 'Rekap', path: '/results', icon: BarChart3 },
    { label: 'Laporan Resmi', shortLabel: 'Laporan', path: '/reports', icon: FileSpreadsheet },
    { label: 'Audit Log', shortLabel: 'Audit', path: '/audit-logs', icon: ScrollText },
    { label: 'Pengaturan Mekanisme', shortLabel: 'Pengaturan', path: '/settings', icon: Settings, mobilePrimary: true },
    { label: 'Profil Saya', shortLabel: 'Profil', path: '/profile', icon: UserCircle },
  ],
  admin: [
    { label: 'Dashboard', shortLabel: 'Dashboard', path: '/', icon: LayoutDashboard, mobilePrimary: true },
    { label: 'Undangan Calon', shortLabel: 'Undangan', path: '/invitations', icon: MailPlus, mobilePrimary: true },
    { label: 'Data Calon Penguji', shortLabel: 'Calon', path: '/candidates', icon: Award, mobilePrimary: true },
    { label: 'Verifikasi Pendaftar', shortLabel: 'Verifikasi', path: '/verification', icon: FileCheck2, mobilePrimary: true },
    { label: 'Gelombang Pendaftaran', shortLabel: 'Gelombang', path: '/events', icon: CalendarClock },
    { label: 'Monitoring Partisipasi', shortLabel: 'Monitoring', path: '/monitoring', icon: Activity },
    { label: 'Rekapitulasi Hasil', shortLabel: 'Rekap', path: '/results', icon: BarChart3 },
    { label: 'Laporan Resmi', shortLabel: 'Laporan', path: '/reports', icon: FileSpreadsheet },
    { label: 'Profil Saya', shortLabel: 'Profil', path: '/profile', icon: UserCircle },
  ],
  calon_penguji: [
    { label: 'Beranda', shortLabel: 'Beranda', path: '/', icon: Home, mobilePrimary: true },
    { label: 'Pendaftaran Saya', shortLabel: 'Daftar', path: '/pendaftaran', icon: FilePlus2, mobilePrimary: true },
    { label: 'Status Verifikasi', shortLabel: 'Status', path: '/status-pendaftaran', icon: CheckSquare, mobilePrimary: true },
    { label: 'Calon Lolos Verifikasi', shortLabel: 'Calon Lolos', path: '/candidates', icon: Award },
    { label: 'Informasi & Ketentuan', shortLabel: 'Informasi', path: '/voting-info', icon: Info },
    { label: 'Profil Saya', shortLabel: 'Profil', path: '/profile', icon: UserCircle, mobilePrimary: true },
  ],
  pemilih: [
    { label: 'Beranda', shortLabel: 'Beranda', path: '/', icon: Home, mobilePrimary: true },
    { label: 'Pendaftaran Saya', shortLabel: 'Daftar', path: '/pendaftaran', icon: FilePlus2 },
    { label: 'Status Verifikasi', shortLabel: 'Status', path: '/status-pendaftaran', icon: CheckSquare },
    { label: 'Daftar Calon Penguji', shortLabel: 'Calon', path: '/candidates', icon: Award, mobilePrimary: true },
    { label: 'Berikan Rekomendasi', shortLabel: 'Rekomendasi', path: '/vote', icon: Vote, mobilePrimary: true },
    { label: 'Informasi & Ketentuan', shortLabel: 'Informasi', path: '/voting-info', icon: Info },
    { label: 'Profil Saya', shortLabel: 'Profil', path: '/profile', icon: UserCircle, mobilePrimary: true },
  ],
  pimpinan: [
    { label: 'Dashboard Eksekutif', shortLabel: 'Eksekutif', path: '/', icon: LayoutDashboard, mobilePrimary: true },
    { label: 'Rekapitulasi Seleksi', shortLabel: 'Rekap', path: '/results', icon: BarChart3, mobilePrimary: true },
    { label: 'Peringkat & Kualifikasi', shortLabel: 'Peringkat', path: '/rankings', icon: ShieldCheck, mobilePrimary: true },
    { label: 'Analisis Pendaftar', shortLabel: 'Analisis', path: '/analysis', icon: Activity },
    { label: 'Laporan Resmi', shortLabel: 'Laporan', path: '/reports', icon: FileSpreadsheet, mobilePrimary: true },
    { label: 'Riwayat Gelombang', shortLabel: 'Riwayat', path: '/history', icon: History },
    { label: 'Profil Saya', shortLabel: 'Profil', path: '/profile', icon: UserCircle },
  ],
};
