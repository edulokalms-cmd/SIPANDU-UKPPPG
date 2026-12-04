import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  Candidate,
  CandidateInvitation,
  CandidateRankingRow,
  CandidateType,
  SystemSettings,
  UserProfile,
  UserRole,
  VotingEvent,
} from '../types';
import {
  CANDIDATE_TYPE_LABELS,
  ELIGIBILITY_LABELS,
  formatCandidateFullName,
  formatDateId,
  formatDateTimeId,
  INVITATION_STATUS_LABELS,
  REGISTRATION_SOURCE_LABELS,
  splitAcademicTitles,
} from '../utils/formatters';

export type ReportType =
  | 'calon_penguji'
  | 'hasil_verifikasi'
  | 'undangan_calon'
  | 'data_pemilih'
  | 'rekap_partisipasi'
  | 'hasil_rekomendasi'
  | 'peringkat_calon'
  | 'laporan_kegiatan'
  | 'riwayat_kegiatan';

export interface ReportPayload {
  reportType: ReportType;
  title: string;
  settings: SystemSettings;
  event?: VotingEvent;
  candidates: Candidate[];
  invitations?: CandidateInvitation[];
  users: UserProfile[];
  rankings: CandidateRankingRow[];
  totalRegisteredVoters: number;
  totalParticipatedVoters: number;
  participationRate: number;
  events: VotingEvent[];
}

function buildTableData(payload: ReportPayload): {
  headers: string[];
  rows: (string | number)[][];
} {
  switch (payload.reportType) {
    case 'calon_penguji':
      return {
        headers: ['No', 'Nama Lengkap & Gelar', 'Unsur', 'Jalur Daftar', 'Instansi', 'Jabatan', 'Status'],
        rows: payload.candidates.map((c, idx) => [
          idx + 1,
          formatCandidateFullName(c),
          CANDIDATE_TYPE_LABELS[c.candidate_type],
          REGISTRATION_SOURCE_LABELS[c.registration_source || 'admin'],
          c.institution,
          c.academic_rank || '-',
          ELIGIBILITY_LABELS[c.eligibility_status],
        ]),
      };

    case 'hasil_verifikasi':
      return {
        headers: ['No', 'Nama Calon', 'Unsur', 'Jalur Daftar', 'NIDN/NUPTK', 'Status Kelayakan', 'Catatan Verifikasi'],
        rows: payload.candidates.map((c, idx) => [
          idx + 1,
          formatCandidateFullName(c),
          CANDIDATE_TYPE_LABELS[c.candidate_type],
          REGISTRATION_SOURCE_LABELS[c.registration_source || 'admin'],
          c.nidn_or_nuptk || '-',
          ELIGIBILITY_LABELS[c.eligibility_status],
          c.verification_notes || '-',
        ]),
      };

    case 'undangan_calon':
      return {
        headers: ['No', 'Kode Undangan', 'Nama Calon', 'Email', 'Unsur', 'Instansi', 'Status Undangan'],
        rows: (payload.invitations || []).map((inv, idx) => [
          idx + 1,
          inv.invitation_code,
          inv.invited_name,
          inv.invited_email,
          CANDIDATE_TYPE_LABELS[inv.candidate_type],
          inv.institution,
          INVITATION_STATUS_LABELS[inv.status],
        ]),
      };

    case 'data_pemilih':
    case 'rekap_partisipasi': {
      const applicantsAndVoters = payload.users.filter(
        (u) => u.role === 'calon_penguji' || u.role === 'pemilih'
      );
      return {
        headers: ['No', 'Nama Lengkap', 'NIP/NIDN', 'Fakultas / Unit', 'Program Studi', 'Status Akun'],
        rows: applicantsAndVoters.map((u, idx) => [
          idx + 1,
          u.name,
          u.employee_id || '-',
          u.faculty || '-',
          u.study_program || '-',
          u.is_active ? 'Aktif' : 'Nonaktif',
        ]),
      };
    }

    case 'hasil_rekomendasi':
    case 'peringkat_calon':
      return {
        headers: ['No', 'Nama Calon', 'Unsur', 'Instansi', 'Jumlah Rekomendasi', 'Persentase', 'Peringkat'],
        rows: payload.rankings.map((r, idx) => [
          idx + 1,
          formatCandidateFullName(r.candidate),
          CANDIDATE_TYPE_LABELS[r.candidate.candidate_type],
          r.candidate.institution,
          r.votes,
          `${r.percentage}%`,
          `#${r.rank}`,
        ]),
      };

    case 'laporan_kegiatan':
    case 'riwayat_kegiatan':
    default:
      return {
        headers: ['No', 'Nomor Gelombang', 'Nama Gelombang Pendaftaran', 'Periode', 'Status'],
        rows: payload.events.map((e, idx) => [
          idx + 1,
          e.event_number || '-',
          e.event_name,
          `${formatDateId(e.start_date)} – ${formatDateId(e.end_date)}`,
          e.status.replace('_', ' ').toUpperCase(),
        ]),
      };
  }
}

export function exportReportToCSV(payload: ReportPayload): void {
  const { headers, rows } = buildTableData(payload);
  const escapeCell = (cell: string | number) => {
    const s = String(cell ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    [payload.settings.institution_name, payload.settings.app_name].map(escapeCell).join(','),
    [payload.title].map(escapeCell).join(','),
    payload.event ? [`Gelombang: ${payload.event.event_name}`].map(escapeCell).join(',') : '',
    [`Tanggal Cetak: ${formatDateTimeId(new Date())}`].map(escapeCell).join(','),
    '',
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].filter((l) => l !== undefined);

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${payload.reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportReportToExcel(payload: ReportPayload): void {
  const { headers, rows } = buildTableData(payload);
  const metaRows: (string | number)[][] = [
    [payload.settings.institution_name],
    [payload.settings.app_name],
    [payload.title],
    payload.event
      ? [
          `Gelombang: ${payload.event.event_name}`,
          `Periode: ${formatDateId(payload.event.start_date)} - ${formatDateId(payload.event.end_date)}`,
        ]
      : [`Dicetak pada: ${formatDateTimeId(new Date())}`],
    [`Total Pendaftar Calon Penguji: ${payload.candidates.length}`],
    [],
    headers,
    ...rows,
    [],
    [payload.settings.report_footer_note],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(metaRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Resmi');
  XLSX.writeFile(wb, `${payload.reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportReportToPDF(payload: ReportPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { headers, rows } = buildTableData(payload);

  // Header band Dark Teal
  doc.setFillColor(7, 91, 85);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFillColor(214, 169, 40);
  doc.rect(0, 32, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(payload.settings.institution_name.toUpperCase(), 14, 12);
  doc.setFontSize(14);
  doc.text(payload.settings.app_name, 14, 19);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(payload.settings.slogan, 14, 26);

  // Judul Laporan & Metadata
  doc.setTextColor(36, 51, 49);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(payload.title, 14, 44);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  let yPos = 51;
  if (payload.event) {
    doc.text(`Gelombang: ${payload.event.event_name}`, 14, yPos);
    yPos += 5;
    doc.text(
      `Periode Pendaftaran: ${formatDateId(payload.event.start_date)} s.d. ${formatDateId(payload.event.end_date)}`,
      14,
      yPos
    );
    yPos += 5;
  }
  doc.text(`Tanggal Pembuatan Laporan: ${formatDateTimeId(new Date())}`, 14, yPos);
  yPos += 5;
  doc.text(
    `Total Pendaftar Calon Penguji: ${payload.candidates.length} orang (Memenuhi Syarat: ${payload.candidates.filter((c) => c.eligibility_status === 'memenuhi_syarat').length})`,
    14,
    yPos
  );
  yPos += 6;

  autoTable(doc, {
    startY: yPos,
    head: [headers],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [8, 127, 117],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      textColor: [36, 51, 49],
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [244, 248, 247],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || yPos + 30;
  let noteY = finalY + 8;

  if (noteY > 245) {
    doc.addPage();
    noteY = 20;
  }

  // Disclaimer resmi
  doc.setFillColor(244, 231, 181);
  doc.roundedRect(14, noteY, 182, 16, 2, 2, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(36, 51, 49);
  const disclaimerLines = doc.splitTextToSize(payload.settings.report_footer_note, 174);
  doc.text(disclaimerLines, 18, noteY + 6);

  // Ruang tanda tangan pejabat berwenang
  let sigY = noteY + 24;
  if (sigY > 255) {
    doc.addPage();
    sigY = 25;
  }
  doc.setFontSize(9);
  doc.setTextColor(36, 51, 49);
  doc.setFont('helvetica', 'normal');
  doc.text('Pancor, _______________________ 2026', 124, sigY);
  doc.text('a.n Rektor', 124, sigY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text('Wakil Rektor Bidang Akademik', 124, sigY + 10);

  doc.text('Dr. Abdullah Muzakar, M.Si.', 124, sigY + 30);
  doc.line(124, sigY + 31.5, 192, sigY + 31.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('NIDN 0824027601', 124, sigY + 36);

  doc.save(`${payload.reportType}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export interface ImportedUserRow {
  name: string;
  email: string;
  employee_id: string;
  faculty: string;
  study_program: string;
  position: string;
  phone: string;
  role: UserRole;
}

export interface ImportedCandidateRow {
  name: string;
  front_title: string;
  academic_title: string;
  candidate_type: CandidateType;
  institution: string;
  faculty: string;
  study_program: string;
  academic_rank: string;
  education: string;
  nidn_or_nuptk: string;
  expertise: string;
  teaching_experience: number;
  mentor_experience: number;
  ppg_involvement: boolean;
  certification: string;
  linearity: boolean;
}

export interface ImportedInvitationRow {
  invited_name: string;
  invited_email: string;
  candidate_type: CandidateType;
  institution: string;
  faculty: string;
  study_program: string;
  nidn_or_nuptk: string;
  phone: string;
  notes: string;
}

function normalizeRowKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.trim().toLowerCase().replace(/\s+/g, ' ')] = v;
  }
  return out;
}

function pickField(norm: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = norm[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return fallback;
}

function parseBoolField(val: string, defaultVal = true): boolean {
  if (!val) return defaultVal;
  const v = val.trim().toLowerCase();
  if (['ya', 'yes', 'true', '1', 'aktif', 'terlibat', 'linier'].includes(v)) return true;
  if (['tidak', 'no', 'false', '0', 'nonaktif', 'belum'].includes(v)) return false;
  return defaultVal;
}

function parseUserRoleField(val: string): UserRole {
  const v = val.trim().toLowerCase();
  if (v === 'super_admin' || v === 'super admin') return 'super_admin';
  if (v === 'admin' || v === 'verifikator' || v === 'admin / verifikator') return 'admin';
  if (v === 'pimpinan' || v === 'pengelola ppg' || v === 'pimpinan ppg') return 'pimpinan';
  if (v === 'pemilih' || v === 'penilai') return 'pemilih';
  return 'calon_penguji';
}

export function downloadVotersImportTemplateXlsx(): void {
  const headers = [
    'Nama Lengkap',
    'Email',
    'NIP/NIDN',
    'Fakultas',
    'Program Studi',
    'Jabatan',
    'No. Telepon',
    'Role',
  ];

  const sampleRows = [
    [
      'Dr. H. Lalu Samsul Bahri, M.Pd.',
      'samsul.bahri@hamzanwadi.ac.id',
      '0815068501',
      'Fakultas Ilmu Pendidikan',
      'Pendidikan Guru Sekolah Dasar',
      'Dosen Tetap Prodi',
      '081907110001',
      'calon_penguji',
    ],
    [
      'Baiq Kartika Dewi, M.Pd.',
      'kartika.dewi@hamzanwadi.ac.id',
      '0822109102',
      'Fakultas Matematika dan IPA',
      'Pendidikan Matematika',
      'Dosen Tetap Prodi',
      '081907110002',
      'calon_penguji',
    ],
  ];

  const guideRows = [
    ['PANDUAN PENGISIAN TEMPLATE IMPOR PENGGUNA & PENDAFTAR (SIPANDU UKIN)'],
    ['Sistem Informasi Pendaftaran dan Administrasi Penguji — Universitas Hamzanwadi'],
    [],
    ['Nama Kolom', 'Sifat', 'Keterangan & Nilai yang Valid', 'Contoh'],
    ['Nama Lengkap', 'Wajib', 'Nama lengkap beserta gelar akademik.', 'Dr. H. Lalu Samsul Bahri, M.Pd.'],
    ['Email', 'Wajib', 'Alamat email aktif & unik (digunakan untuk login).', 'samsul.bahri@hamzanwadi.ac.id'],
    ['NIP/NIDN', 'Opsional', 'Nomor Induk Pegawai atau NIDN/NIDK/NUPTK.', '0815068501'],
    ['Fakultas', 'Opsional', 'Nama fakultas atau unit sekolah mitra.', 'Fakultas Ilmu Pendidikan'],
    ['Program Studi', 'Opsional', 'Nama program studi atau bidang studi.', 'Pendidikan Guru Sekolah Dasar'],
    ['Jabatan', 'Opsional', 'Jabatan akademik/fungsional (default: Dosen).', 'Dosen Tetap Prodi'],
    ['No. Telepon', 'Opsional', 'Nomor telepon / WhatsApp aktif.', '081907110001'],
    [
      'Role',
      'Opsional',
      'Isi salah satu: calon_penguji | admin | pimpinan | super_admin (kosong = calon_penguji).',
      'calon_penguji',
    ],
    [],
    ['Catatan: Hapus atau timpa 2 baris contoh pada sheet Data_Pengguna sebelum mengunggah berkas.'],
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsData['!cols'] = [
    { wch: 34 },
    { wch: 32 },
    { wch: 16 },
    { wch: 28 },
    { wch: 30 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 58 }, { wch: 34 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Data_Pengguna');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');
  XLSX.writeFile(wb, 'Template_Impor_Pengguna_SIPANDU_UKIN.xlsx');
}

export function downloadCandidatesImportTemplateXlsx(): void {
  const headers = [
    'Nama Tanpa Gelar',
    'Gelar Depan',
    'Gelar Belakang',
    'Unsur',
    'Instansi',
    'Fakultas / Unit',
    'Program Studi / Bidang',
    'Jabatan Fungsional',
    'Pendidikan Terakhir',
    'NIDN / NUPTK',
    'Bidang Keahlian',
    'Lama Mengajar (Tahun)',
    'Pengalaman Penguji (Tahun)',
    'Terlibat PPG (Ya/Tidak)',
    'Nomor Sertifikat Pendidik',
    'Linier (Ya/Tidak)',
  ];

  const sampleRows = [
    [
      'Muhammad Fauzan',
      'Dr.',
      'M.Pd.',
      'dosen',
      'Universitas Hamzanwadi',
      'Fakultas Ilmu Pendidikan',
      'Pendidikan Bahasa Indonesia',
      'Lektor Kepala',
      'S3',
      '0804057901',
      'Pembelajaran Bahasa & Evaluasi UKIN',
      14,
      5,
      'Ya',
      'SERDOS-1908040579',
      'Ya',
    ],
    [
      'Siti Rahmawati',
      'Hj.',
      'S.Pd., M.Pd.',
      'guru_pamong',
      'SMAN 1 Selong',
      'Sekolah Mitra PPG',
      'Matematika',
      'Guru Madya',
      'S2',
      '2045098302',
      'Praktik Pembelajaran Inovatif & PTK',
      12,
      4,
      'Ya',
      'SERGUR-2045098302',
      'Ya',
    ],
  ];

  const guideRows = [
    ['PANDUAN PENGISIAN TEMPLATE IMPOR CALON PENGUJI (SIPANDU UKIN)'],
    ['Sistem Informasi Pendaftaran dan Administrasi Penguji — Universitas Hamzanwadi'],
    [],
    ['Nama Kolom', 'Sifat', 'Keterangan & Nilai yang Valid', 'Contoh'],
    ['Nama Tanpa Gelar', 'Wajib', 'Nama lengkap calon penguji tanpa gelar depan/belakang.', 'Muhammad Fauzan'],
    ['Gelar Depan', 'Opsional', 'Gelar akademik atau kehormatan di depan nama.', 'Prof. Dr. H.'],
    ['Gelar Belakang', 'Opsional', 'Gelar akademik di belakang nama.', 'S.Pd., M.Pd.'],
    ['Unsur', 'Wajib', 'Isi: dosen atau guru_pamong.', 'dosen'],
    ['Instansi', 'Wajib', 'Nama LPTK atau sekolah mitra asal.', 'Universitas Hamzanwadi'],
    ['Fakultas / Unit', 'Opsional', 'Nama fakultas atau unit sekolah mitra.', 'Fakultas Ilmu Pendidikan'],
    ['Program Studi / Bidang', 'Opsional', 'Program studi atau mata pelajaran yang diampu.', 'Pendidikan Bahasa Indonesia'],
    ['Jabatan Fungsional', 'Opsional', 'Asisten Ahli / Lektor / Lektor Kepala / Guru Madya.', 'Lektor Kepala'],
    ['Pendidikan Terakhir', 'Opsional', 'S1 / S2 / S3.', 'S3'],
    ['NIDN / NUPTK', 'Opsional', 'Nomor identitas pendidik resmi (NIDN, NIDK, atau NUPTK).', '0804057901'],
    ['Bidang Keahlian', 'Opsional', 'Fokus keahlian akademik / kepengujian.', 'Evaluasi Pembelajaran'],
    ['Lama Mengajar (Tahun)', 'Opsional', 'Angka tahun pengalaman mengajar.', 14],
    ['Pengalaman Penguji (Tahun)', 'Opsional', 'Angka tahun pengalaman sebagai penguji/pamong.', 5],
    ['Terlibat PPG (Ya/Tidak)', 'Opsional', 'Isi Ya atau Tidak.', 'Ya'],
    ['Nomor Sertifikat Pendidik', 'Opsional', 'Nomor Serdos atau Sertifikat Pendidik.', 'SERDOS-1908040579'],
    ['Linier (Ya/Tidak)', 'Opsional', 'Kesesuaian linieritas bidang studi (Ya atau Tidak).', 'Ya'],
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsData['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 24 },
    { wch: 24 },
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
    { wch: 16 },
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 58 }, { wch: 26 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Data_Calon_Penguji');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');
  XLSX.writeFile(wb, 'Template_Impor_Calon_Penguji_UHAM.xlsx');
}

export function downloadInvitationsImportTemplateXlsx(): void {
  const headers = [
    'Nama Calon Penguji',
    'Email Undangan',
    'Unsur',
    'Instansi',
    'Fakultas / Unit',
    'Program Studi / Bidang',
    'NIDN / NUPTK',
    'No. Telepon',
    'Catatan Undangan',
  ];

  const sampleRows = [
    [
      'Dr. Lalu Wirahadi, M.Pd.',
      'wirahadi@hamzanwadi.ac.id',
      'dosen',
      'Universitas Hamzanwadi',
      'Fakultas Ilmu Pendidikan',
      'Pendidikan Guru Sekolah Dasar',
      '0818058601',
      '081907113301',
      'Undangan resmi calon penguji UKIN unsur Dosen PGSD.',
    ],
    [
      'Dra. Hj. Nurhayati, M.Pd.',
      'nurhayati@sman2selong.sch.id',
      'guru_pamong',
      'SMAN 2 Selong (Sekolah Mitra)',
      'Sekolah Mitra PPG',
      'Pendidikan Kimia',
      '3945756657300012',
      '081907113302',
      'Undangan calon penguji unsur Guru Pamong mitra LPTK.',
    ],
  ];

  const guideRows = [
    ['PANDUAN TEMPLATE IMPOR UNDANGAN CALON PENGUJI UKIN-UKPPPG'],
    ['Institusi: Universitas Hamzanwadi'],
    [],
    ['Nama Kolom', 'Sifat', 'Keterangan & Nilai yang Valid', 'Contoh'],
    ['Nama Calon Penguji', 'Wajib', 'Nama lengkap dan gelar calon yang diundang.', 'Dr. Lalu Wirahadi, M.Pd.'],
    ['Email Undangan', 'Wajib', 'Alamat email yang digunakan calon saat login/klaim undangan.', 'wirahadi@hamzanwadi.ac.id'],
    ['Unsur', 'Wajib', 'Isi: dosen atau guru_pamong.', 'dosen'],
    ['Instansi', 'Wajib', 'Nama LPTK atau sekolah mitra.', 'Universitas Hamzanwadi'],
    ['Fakultas / Unit', 'Opsional', 'Nama fakultas atau unit sekolah.', 'Fakultas Ilmu Pendidikan'],
    ['Program Studi / Bidang', 'Opsional', 'Bidang studi PPG yang linier.', 'Pendidikan Guru Sekolah Dasar'],
    ['NIDN / NUPTK', 'Opsional', 'Nomor identitas pendidik.', '0818058601'],
    ['No. Telepon', 'Opsional', 'Nomor telepon aktif.', '081907113301'],
    ['Catatan Undangan', 'Opsional', 'Arahan atau catatan dari Admin LPTK.', 'Undangan gelombang 2'],
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsData['!cols'] = [
    { wch: 28 },
    { wch: 30 },
    { wch: 14 },
    { wch: 28 },
    { wch: 24 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 36 },
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 58 }, { wch: 30 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Undangan_Calon');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');
  XLSX.writeFile(wb, 'Template_Undangan_Calon_Penguji_UHAM.xlsx');
}

export async function parseImportedVotersFile(file: File): Promise<ImportedUserRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return json
    .map((rawRow) => {
      const row = normalizeRowKeys(rawRow);
      return {
        name: pickField(row, ['nama lengkap', 'nama', 'name', 'nama lengkap & gelar']),
        email: pickField(row, ['email', 'alamat email']).toLowerCase(),
        employee_id: pickField(row, ['nip/nidn', 'nip / nidn', 'nip', 'nidn', 'nidk', 'employee_id']),
        faculty: pickField(row, ['fakultas', 'fakultas / unit', 'faculty'], 'Fakultas Ilmu Pendidikan'),
        study_program: pickField(row, ['program studi', 'prodi', 'study_program']),
        position: pickField(row, ['jabatan', 'position'], 'Dosen'),
        phone: pickField(row, ['no. telepon', 'telepon', 'nomor telepon', 'no hp', 'phone']),
        role: parseUserRoleField(pickField(row, ['role', 'peran', 'hak akses'], 'calon_penguji')),
      };
    })
    .filter((item) => item.name.length >= 2 && item.email.includes('@'));
}

export async function parseImportedCandidatesFile(file: File): Promise<ImportedCandidateRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return json
    .map((rawRow) => {
      const row = normalizeRowKeys(rawRow);
      const rawType = pickField(row, ['unsur', 'jenis calon', 'candidate_type', 'tipe'], 'dosen').toLowerCase();
      const candidateType: CandidateType =
        rawType.includes('pamong') || rawType === 'guru_pamong' ? 'guru_pamong' : 'dosen';

      const teachingRaw = Number(
        pickField(row, ['lama mengajar (tahun)', 'lama mengajar', 'teaching_experience'], '5')
      );
      const mentorRaw = Number(
        pickField(row, ['pengalaman penguji (tahun)', 'pengalaman penguji', 'mentor_experience'], '2')
      );

      const rawFrontTitle = pickField(row, ['gelar depan', 'gelar akademik depan', 'front_title']);
      const rawBackTitle = pickField(row, ['gelar belakang', 'gelar akademik belakang', 'gelar akademik', 'gelar', 'academic_title']);
      const { frontTitle, backTitle } = splitAcademicTitles(rawFrontTitle, rawBackTitle);

      return {
        name: pickField(row, ['nama tanpa gelar', 'nama lengkap', 'nama', 'name']),
        front_title: frontTitle,
        academic_title: backTitle,
        candidate_type: candidateType,
        institution: pickField(row, ['instansi', 'asal instansi', 'institution'], 'Universitas Hamzanwadi'),
        faculty: pickField(row, ['fakultas / unit', 'fakultas', 'faculty'], 'Fakultas Ilmu Pendidikan'),
        study_program: pickField(row, ['program studi / bidang', 'program studi', 'prodi', 'study_program']),
        academic_rank: pickField(
          row,
          ['jabatan fungsional', 'jabatan', 'academic_rank'],
          candidateType === 'dosen' ? 'Lektor' : 'Guru Madya'
        ),
        education: pickField(row, ['pendidikan terakhir', 'pendidikan', 'education'], 'S2'),
        nidn_or_nuptk: pickField(row, ['nidn / nuptk', 'nidn/nuptk', 'nidn', 'nuptk', 'nidn_or_nuptk']),
        expertise: pickField(row, ['bidang keahlian', 'keahlian', 'expertise']),
        teaching_experience: Number.isFinite(teachingRaw) && teachingRaw >= 0 ? teachingRaw : 5,
        mentor_experience: Number.isFinite(mentorRaw) && mentorRaw >= 0 ? mentorRaw : 2,
        ppg_involvement: parseBoolField(
          pickField(row, ['terlibat ppg (ya/tidak)', 'terlibat ppg', 'ppg_involvement'], 'ya'),
          true
        ),
        certification: pickField(row, ['nomor sertifikat pendidik', 'sertifikat', 'certification']),
        linearity: parseBoolField(
          pickField(row, ['linier (ya/tidak)', 'linier', 'linearity'], 'ya'),
          true
        ),
      };
    })
    .filter((item) => item.name.length >= 2 && item.institution.length >= 2);
}

export async function parseImportedInvitationsFile(file: File): Promise<ImportedInvitationRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return json
    .map((rawRow) => {
      const row = normalizeRowKeys(rawRow);
      const rawType = pickField(row, ['unsur', 'jenis calon', 'candidate_type'], 'dosen').toLowerCase();
      const candidateType: CandidateType =
        rawType.includes('pamong') || rawType === 'guru_pamong' ? 'guru_pamong' : 'dosen';

      return {
        invited_name: pickField(row, ['nama calon penguji', 'nama lengkap', 'nama', 'name']),
        invited_email: pickField(row, ['email undangan', 'email', 'alamat email']).toLowerCase(),
        candidate_type: candidateType,
        institution: pickField(row, ['instansi', 'asal instansi', 'institution'], 'Universitas Hamzanwadi'),
        faculty: pickField(row, ['fakultas / unit', 'fakultas', 'faculty'], 'Fakultas Ilmu Pendidikan'),
        study_program: pickField(row, ['program studi / bidang', 'program studi', 'prodi'], ''),
        nidn_or_nuptk: pickField(row, ['nidn / nuptk', 'nidn/nuptk', 'nidn', 'nuptk'], ''),
        phone: pickField(row, ['no. telepon', 'telepon', 'no hp', 'phone'], ''),
        notes: pickField(row, ['catatan undangan', 'catatan', 'notes'], ''),
      };
    })
    .filter((item) => item.invited_name.length >= 2 && item.invited_email.includes('@'));
}
