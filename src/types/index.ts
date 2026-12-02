export type UserRole = 'super_admin' | 'admin' | 'calon_penguji' | 'pimpinan' | 'pemilih';

export type CandidateType = 'dosen' | 'guru_pamong';

export type RegistrationMode = 'terbuka' | 'undangan' | 'kombinasi';

export type RegistrationSource = 'mandiri' | 'undangan' | 'admin';

export type InvitationStatus = 'pending' | 'claimed' | 'completed' | 'revoked';

export type EligibilityStatus =
  | 'draft'
  | 'menunggu_verifikasi'
  | 'dalam_pemeriksaan'
  | 'memenuhi_syarat'
  | 'tidak_memenuhi_syarat'
  | 'perlu_perbaikan';

export type DocumentVerificationStatus =
  | 'menunggu'
  | 'disetujui'
  | 'ditolak'
  | 'perlu_perbaikan';

export type EventStatus =
  | 'draft'
  | 'akan_datang'
  | 'sedang_berlangsung'
  | 'ditutup'
  | 'selesai'
  | 'dibatalkan';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  employee_id: string;
  institution: string;
  faculty: string;
  study_program: string;
  position: string;
  phone: string;
  photo_url?: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface CandidateChecklist {
  wni: boolean;
  aktif_ppg: boolean;
  izin_pimpinan: boolean;
  pakta_integritas: boolean;
  identitas_pendidik: boolean;
  pendidikan_minimal: boolean;
  jabatan_atau_pengalaman_pamong: boolean;
  sertifikat_pendidik_linier: boolean;
  pengalaman_mengajar_5th: boolean;
  melek_digital: boolean;
  internet_stabil: boolean;
}

export interface Candidate {
  candidate_id: string;
  name: string;
  front_title?: string;
  academic_title: string;
  photo_url: string;
  candidate_type: CandidateType;
  institution: string;
  faculty: string;
  study_program: string;
  academic_rank: string;
  education: string;
  nidn_or_nuptk: string;
  email?: string;
  phone?: string;
  expertise: string;
  teaching_experience: number;
  mentor_experience: number;
  ppg_involvement: boolean;
  certification: string;
  linearity: boolean;
  applicant_uid?: string;
  registration_source?: RegistrationSource;
  invitation_id?: string;
  wave_id?: string;
  submitted_at?: string;
  eligibility_status: EligibilityStatus;
  verification_notes: string;
  checklist: CandidateChecklist;
  created_at: string;
  updated_at: string;
}

export interface CandidateDocument {
  document_id: string;
  candidate_id: string;
  applicant_uid?: string;
  document_type: string;
  file_name: string;
  file_url: string;
  verification_status: DocumentVerificationStatus;
  verification_notes: string;
  verified_by?: string;
  verified_at?: string;
  created_at: string;
}

export interface CandidateInvitation {
  invitation_id: string;
  invitation_code: string;
  invited_email: string;
  invited_name: string;
  candidate_type: CandidateType;
  institution: string;
  faculty: string;
  study_program: string;
  nidn_or_nuptk?: string;
  phone?: string;
  candidate_id?: string;
  status: InvitationStatus;
  invited_by: string;
  claimed_by_uid?: string;
  claimed_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface VotingEvent {
  event_id: string;
  event_number: string;
  event_name: string;
  description: string;
  period_label: string;
  start_date: string;
  end_date: string;
  max_selections: number;
  candidate_mode: 'gabung' | 'pisah';
  status: EventStatus;
  show_results: boolean;
  voting_rules: string;
  created_by: string;
  created_at: string;
  updated_at?: string;
}

export interface EventCandidate {
  event_id: string;
  candidate_id: string;
  candidate_type?: CandidateType;
  added_at: string;
}

export interface EventVoter {
  event_id: string;
  voter_uid: string;
  eligibility_status: 'eligible' | 'ineligible';
  participation_status: 'belum' | 'sudah';
}

export interface VoterParticipation {
  participation_id: string;
  event_id: string;
  voter_uid: string;
  status: 'submitted';
  submitted_at: string;
  receipt_id: string;
}

// Surat suara anonim — DILARANG keras memuat voter_uid, email, atau identitas pemilih
export interface Ballot {
  ballot_id: string;
  event_id: string;
  selected_candidate_ids: string[];
  submitted_at: string;
}

export interface EventTally {
  event_id: string;
  total_ballots: number;
  total_selections: number;
  candidate_counts: Record<string, number>;
  is_published: boolean;
  published_at?: string;
  published_by?: string;
}

export interface AuditLog {
  log_id: string;
  actor_uid: string;
  actor_name: string;
  action: string;
  target_type: string;
  target_id: string;
  timestamp: string;
  description: string;
}

export interface Announcement {
  announcement_id: string;
  title: string;
  content: string;
  created_at: string;
  is_active: boolean;
}

export interface AppNotification {
  notification_id: string;
  target_uid: string;
  title: string;
  message: string;
  type: 'info' | 'event' | 'reminder' | 'verification';
  event_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface SystemSettings {
  app_name: string;
  full_name: string;
  slogan: string;
  institution_name: string;
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  registration_mode: RegistrationMode;
  registration_open: boolean;
  default_max_selections: number;
  require_integrity_statement: boolean;
  report_footer_note: string;
  updated_at?: string;
  updated_by?: string;
}

export interface CandidateRankingRow {
  candidate: Candidate;
  votes: number;
  percentage: number;
  rank: number;
}
