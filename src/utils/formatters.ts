import type {
  Ballot,
  Candidate,
  CandidateChecklist,
  CandidateRankingRow,
  CandidateType,
  EligibilityStatus,
  EventStatus,
  InvitationStatus,
  RegistrationMode,
  RegistrationSource,
  UserRole,
} from '../types';

export function generateSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateInvitationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += chars[Math.floor(Math.random() * chars.length)];
    part2 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `UHAM-${part1}-${part2}`;
}

export function formatDateTimeId(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateId(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function getCountdownParts(targetIso: string): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0 || Number.isNaN(diff)) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { expired: false, days, hours, minutes, seconds };
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin / Verifikator',
  calon_penguji: 'Calon Penguji (Dosen / Guru Pamong)',
  pimpinan: 'Pimpinan / Pengelola PPG',
  pemilih: 'Pemilih / Penilai',
};

export const REGISTRATION_MODE_LABELS: Record<RegistrationMode, string> = {
  terbuka: '1. Pendaftaran Terbuka (Mandiri)',
  undangan: '2. Pendaftaran Melalui Undangan',
  kombinasi: '3. Kombinasi (Mandiri & Undangan)',
};

export const REGISTRATION_MODE_DESCRIPTIONS: Record<RegistrationMode, string> = {
  terbuka:
    'Dosen dan Guru Pamong mendaftarkan diri secara mandiri melalui aplikasi, lalu Admin melakukan verifikasi berkas.',
  undangan:
    'Admin mengundang atau mendaftarkan calon penguji terlebih dahulu, kemudian calon penguji melengkapi data dan dokumennya.',
  kombinasi:
    'Pendaftaran mandiri maupun melalui undangan aktif bersamaan, dan seluruh pendaftar mengikuti proses verifikasi yang sama.',
};

export const REGISTRATION_SOURCE_LABELS: Record<RegistrationSource, string> = {
  mandiri: 'Pendaftaran Mandiri',
  undangan: 'Melalui Undangan',
  admin: 'Input Administrator',
};

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: 'Menunggu Calon',
  claimed: 'Sedang Dilengkapi',
  completed: 'Selesai Diajukan',
  revoked: 'Dibatalkan',
};

export const ELIGIBILITY_LABELS: Record<EligibilityStatus, string> = {
  draft: 'Draft',
  menunggu_verifikasi: 'Menunggu Verifikasi',
  dalam_pemeriksaan: 'Dalam Pemeriksaan',
  memenuhi_syarat: 'Memenuhi Syarat',
  tidak_memenuhi_syarat: 'Tidak Memenuhi Syarat',
  perlu_perbaikan: 'Perlu Perbaikan',
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'Draft',
  akan_datang: 'Akan Datang',
  sedang_berlangsung: 'Dibuka',
  ditutup: 'Ditutup',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

export const CANDIDATE_TYPE_LABELS: Record<CandidateType, string> = {
  dosen: 'Dosen',
  guru_pamong: 'Guru Pamong',
};

export interface ChecklistItemSpec {
  key: keyof CandidateChecklist;
  dosenLabel: string;
  pamongLabel: string;
}

export const CANDIDATE_REQUIREMENTS_SPEC: ChecklistItemSpec[] = [
  { key: 'wni', dosenLabel: 'Warga Negara Indonesia (WNI)', pamongLabel: 'Warga Negara Indonesia (WNI)' },
  { key: 'aktif_ppg', dosenLabel: 'Aktif terlibat dalam penyelenggaraan PPG', pamongLabel: 'Aktif terlibat dalam penyelenggaraan PPG' },
  { key: 'izin_pimpinan', dosenLabel: 'Memiliki surat izin pimpinan (Dekan/Direktur)', pamongLabel: 'Mendapat izin pimpinan sekolah' },
  { key: 'pakta_integritas', dosenLabel: 'Menandatangani pakta integritas', pamongLabel: 'Menandatangani pakta integritas' },
  { key: 'identitas_pendidik', dosenLabel: 'Memiliki NIDN / NIDK / NUPTK', pamongLabel: 'Guru tetap di sekolah mitra LPTK' },
  { key: 'pendidikan_minimal', dosenLabel: 'Pendidikan minimal Magister (S2)', pamongLabel: 'Kualifikasi akademik linier' },
  { key: 'jabatan_atau_pengalaman_pamong', dosenLabel: 'Jabatan akademik minimal Lektor', pamongLabel: 'Berpengalaman menjadi guru pamong PPG' },
  { key: 'sertifikat_pendidik_linier', dosenLabel: 'Memiliki Sertifikat Pendidik / keahlian linier', pamongLabel: 'Memiliki Sertifikat Pendidik yang linier' },
  { key: 'pengalaman_mengajar_5th', dosenLabel: 'Pengalaman mengajar minimal 5 tahun', pamongLabel: 'Pengalaman mengajar minimal 5 tahun' },
  { key: 'melek_digital', dosenLabel: 'Melek digital dan mampu mengoperasikan sistem UKIN', pamongLabel: 'Melek digital dan mampu mengoperasikan sistem UKIN' },
  { key: 'internet_stabil', dosenLabel: 'Memiliki koneksi internet yang stabil', pamongLabel: 'Memiliki koneksi internet yang stabil' },
];

export function isChecklistComplete(checklist: CandidateChecklist): boolean {
  return Object.values(checklist).every(Boolean);
}

export function calculateParticipationRate(participatedCount: number, totalVoters: number): number {
  if (totalVoters <= 0) return 0;
  return Number(((participatedCount / totalVoters) * 100).toFixed(1));
}

export function computeCandidateRankings(
  candidates: Candidate[],
  ballots: Ballot[],
  eventCandidateIds?: string[]
): {
  rows: CandidateRankingRow[];
  totalSelections: number;
  totalBallots: number;
} {
  const counts: Record<string, number> = {};
  let totalSelections = 0;

  for (const b of ballots) {
    for (const cid of b.selected_candidate_ids) {
      counts[cid] = (counts[cid] || 0) + 1;
      totalSelections += 1;
    }
  }

  const eligiblePool = eventCandidateIds
    ? candidates.filter((c) => eventCandidateIds.includes(c.candidate_id))
    : candidates.filter((c) => c.eligibility_status === 'memenuhi_syarat');

  const sorted = [...eligiblePool].sort((a, b) => {
    const diff = (counts[b.candidate_id] || 0) - (counts[a.candidate_id] || 0);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, 'id');
  });

  let currentRank = 0;
  let lastVotes = -1;

  const rows: CandidateRankingRow[] = sorted.map((candidate, index) => {
    const votes = counts[candidate.candidate_id] || 0;
    if (votes !== lastVotes) {
      currentRank = index + 1;
      lastVotes = votes;
    }
    const percentage =
      totalSelections > 0 ? Number(((votes / totalSelections) * 100).toFixed(1)) : 0;
    return {
      candidate,
      votes,
      percentage,
      rank: currentRank,
    };
  });

  return {
    rows,
    totalSelections,
    totalBallots: ballots.length,
  };
}

const FRONT_TITLE_TOKENS = new Set([
  'prof',
  'dr',
  'drs',
  'dra',
  'ir',
  'h',
  'hj',
  'kh',
  'k.h',
  'tgh',
  'tgkh',
  'ns',
  'apt',
  'ust',
  'syeikh',
  'tuan',
]);

function isFrontTitleSegment(segment: string): boolean {
  const tokens = segment
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/\.+$/g, '').toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return false;
  return tokens.every((t) => FRONT_TITLE_TOKENS.has(t));
}

export function splitAcademicTitles(
  frontTitle?: string,
  academicTitle?: string
): { frontTitle: string; backTitle: string } {
  const cleanFront = (frontTitle || '').trim();
  const cleanBack = (academicTitle || '').trim();
  if (cleanFront) {
    return { frontTitle: cleanFront, backTitle: cleanBack };
  }
  if (!cleanBack) {
    return { frontTitle: '', backTitle: '' };
  }

  const parts = cleanBack
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const frontParts: string[] = [];
  const backParts: string[] = [];
  let collectingFront = true;

  for (const part of parts) {
    if (collectingFront && isFrontTitleSegment(part)) {
      frontParts.push(part);
    } else {
      collectingFront = false;
      backParts.push(part);
    }
  }

  return {
    frontTitle: frontParts.join(' '),
    backTitle: backParts.join(', '),
  };
}

export function formatCandidateFullName(candidate: {
  name: string;
  front_title?: string;
  academic_title?: string;
}): string {
  const rawName = (candidate.name || '').trim();
  const { frontTitle, backTitle } = splitAcademicTitles(
    candidate.front_title,
    candidate.academic_title
  );

  let result = rawName;
  if (frontTitle) {
    const lowerName = result.toLowerCase();
    const lowerFront = frontTitle.toLowerCase();
    if (!lowerName.startsWith(`${lowerFront} `) && lowerName !== lowerFront) {
      result = `${frontTitle} ${result}`.trim();
    }
  }
  if (backTitle) {
    const lowerResult = result.toLowerCase();
    const lowerBack = backTitle.toLowerCase();
    if (!lowerResult.endsWith(lowerBack)) {
      result = `${result}, ${backTitle}`;
    }
  }
  return result;
}
