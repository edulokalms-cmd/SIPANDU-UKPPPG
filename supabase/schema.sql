-- ============================================================================
-- SIPANDU UKIN — Supabase PostgreSQL Schema & Security Setup
-- Jalankan skrip ini satu kali di Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. System Settings
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT 'app_config',
  app_name TEXT NOT NULL DEFAULT 'SIPANDU UKIN',
  full_name TEXT NOT NULL DEFAULT 'Sistem Informasi Pendaftaran dan Administrasi Penguji',
  slogan TEXT NOT NULL DEFAULT 'Satu Sistem untuk Pengelolaan Calon Penguji.',
  institution_name TEXT NOT NULL DEFAULT 'Universitas Hamzanwadi',
  contact_email TEXT NOT NULL DEFAULT 'ppg@hamzanwadi.ac.id',
  contact_phone TEXT NOT NULL DEFAULT '(0376) 21394',
  contact_address TEXT NOT NULL DEFAULT 'Jl. TGKH. M. Zainuddin Abdul Madjid No. 132, Pancor, Selong, Lombok Timur, NTB',
  registration_mode TEXT NOT NULL DEFAULT 'kombinasi' CHECK (registration_mode IN ('terbuka', 'undangan', 'kombinasi')),
  registration_open BOOLEAN NOT NULL DEFAULT TRUE,
  default_max_selections INTEGER NOT NULL DEFAULT 3 CHECK (default_max_selections BETWEEN 1 AND 25),
  require_integrity_statement BOOLEAN NOT NULL DEFAULT TRUE,
  report_footer_note TEXT NOT NULL DEFAULT 'Dokumen ini diterbitkan secara elektronik oleh LPTK PPG Universitas Hamzanwadi.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT
);

-- Seed default app_config if absent
INSERT INTO public.system_settings (id)
VALUES ('app_config')
ON CONFLICT (id) DO NOTHING;

-- 2. Users (linked to Supabase Auth user UUID as uid)
CREATE TABLE IF NOT EXISTS public.users (
  uid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  employee_id TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL DEFAULT 'Universitas Hamzanwadi',
  faculty TEXT NOT NULL DEFAULT '',
  study_program TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'calon_penguji' CHECK (role IN ('super_admin', 'admin', 'calon_penguji', 'pimpinan', 'pemilih')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);

-- 3. Candidates
CREATE TABLE IF NOT EXISTS public.candidates (
  candidate_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  front_title TEXT NOT NULL DEFAULT '',
  academic_title TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  candidate_type TEXT NOT NULL DEFAULT 'dosen' CHECK (candidate_type IN ('dosen', 'guru_pamong')),
  institution TEXT NOT NULL DEFAULT 'Universitas Hamzanwadi',
  faculty TEXT NOT NULL DEFAULT '',
  study_program TEXT NOT NULL DEFAULT '',
  academic_rank TEXT NOT NULL DEFAULT '',
  education TEXT NOT NULL DEFAULT '',
  nidn_or_nuptk TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  expertise TEXT NOT NULL DEFAULT '',
  teaching_experience INTEGER NOT NULL DEFAULT 0,
  mentor_experience INTEGER NOT NULL DEFAULT 0,
  ppg_involvement BOOLEAN NOT NULL DEFAULT FALSE,
  certification TEXT NOT NULL DEFAULT '',
  linearity BOOLEAN NOT NULL DEFAULT FALSE,
  applicant_uid TEXT,
  registration_source TEXT DEFAULT 'mandiri' CHECK (registration_source IN ('mandiri', 'undangan', 'admin')),
  invitation_id TEXT,
  wave_id TEXT,
  submitted_at TIMESTAMPTZ,
  eligibility_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    eligibility_status IN ('draft', 'menunggu_verifikasi', 'dalam_pemeriksaan', 'memenuhi_syarat', 'tidak_memenuhi_syarat', 'perlu_perbaikan')
  ),
  verification_notes TEXT NOT NULL DEFAULT '',
  checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_candidates_applicant_uid ON public.candidates (applicant_uid);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON public.candidates (eligibility_status);

-- 4. Candidate Documents
CREATE TABLE IF NOT EXISTS public.candidate_documents (
  document_id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES public.candidates(candidate_id) ON DELETE CASCADE,
  applicant_uid TEXT,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'menunggu' CHECK (
    verification_status IN ('menunggu', 'disetujui', 'ditolak', 'perlu_perbaikan')
  ),
  verification_notes TEXT NOT NULL DEFAULT '',
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_candidate_documents_candidate_id ON public.candidate_documents (candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_documents_applicant_uid ON public.candidate_documents (applicant_uid);

-- 5. Candidate Invitations
CREATE TABLE IF NOT EXISTS public.candidate_invitations (
  invitation_id TEXT PRIMARY KEY,
  invitation_code TEXT NOT NULL,
  invited_email TEXT NOT NULL,
  invited_name TEXT NOT NULL,
  candidate_type TEXT NOT NULL DEFAULT 'dosen' CHECK (candidate_type IN ('dosen', 'guru_pamong')),
  institution TEXT NOT NULL DEFAULT 'Universitas Hamzanwadi',
  faculty TEXT NOT NULL DEFAULT '',
  study_program TEXT NOT NULL DEFAULT '',
  nidn_or_nuptk TEXT,
  phone TEXT,
  candidate_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'completed', 'revoked')),
  invited_by TEXT NOT NULL,
  claimed_by_uid TEXT,
  claimed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_email ON public.candidate_invitations (LOWER(invited_email));
CREATE INDEX IF NOT EXISTS idx_invitations_claimed_by ON public.candidate_invitations (claimed_by_uid);

-- 6. Voting Events / Gelombang Pendaftaran
CREATE TABLE IF NOT EXISTS public.voting_events (
  event_id TEXT PRIMARY KEY,
  event_number TEXT NOT NULL DEFAULT '',
  event_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  period_label TEXT NOT NULL DEFAULT '',
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  max_selections INTEGER NOT NULL DEFAULT 1 CHECK (max_selections BETWEEN 1 AND 25),
  candidate_mode TEXT NOT NULL DEFAULT 'pisah' CHECK (candidate_mode IN ('gabung', 'pisah')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'akan_datang', 'sedang_berlangsung', 'ditutup', 'selesai', 'dibatalkan')
  ),
  show_results BOOLEAN NOT NULL DEFAULT FALSE,
  voting_rules TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Event Candidates
CREATE TABLE IF NOT EXISTS public.event_candidates (
  event_id TEXT NOT NULL REFERENCES public.voting_events(event_id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES public.candidates(candidate_id) ON DELETE CASCADE,
  candidate_type TEXT CHECK (candidate_type IN ('dosen', 'guru_pamong')),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, candidate_id)
);

-- 8. Event Voters
CREATE TABLE IF NOT EXISTS public.event_voters (
  event_id TEXT NOT NULL REFERENCES public.voting_events(event_id) ON DELETE CASCADE,
  voter_uid TEXT NOT NULL,
  eligibility_status TEXT NOT NULL DEFAULT 'eligible' CHECK (eligibility_status IN ('eligible', 'ineligible')),
  participation_status TEXT NOT NULL DEFAULT 'belum' CHECK (participation_status IN ('belum', 'sudah')),
  PRIMARY KEY (event_id, voter_uid)
);

-- 9. Voter Participation
CREATE TABLE IF NOT EXISTS public.voter_participation (
  participation_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES public.voting_events(event_id) ON DELETE CASCADE,
  voter_uid TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  receipt_id TEXT NOT NULL,
  UNIQUE (event_id, voter_uid)
);

-- 10. Ballots (Strictly anonymous — NO voter_uid)
CREATE TABLE IF NOT EXISTS public.ballots (
  ballot_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES public.voting_events(event_id) ON DELETE CASCADE,
  selected_candidate_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ballots_event_id ON public.ballots (event_id);

-- 11. Event Tallies
CREATE TABLE IF NOT EXISTS public.event_tallies (
  event_id TEXT PRIMARY KEY REFERENCES public.voting_events(event_id) ON DELETE CASCADE,
  total_ballots INTEGER NOT NULL DEFAULT 0,
  total_selections INTEGER NOT NULL DEFAULT 0,
  candidate_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  published_by TEXT
);

-- 12. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  log_id TEXT PRIMARY KEY,
  actor_uid TEXT NOT NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON public.audit_logs (timestamp DESC);

-- 13. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  announcement_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 14. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  notification_id TEXT PRIMARY KEY,
  target_uid TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'event', 'reminder', 'verification')),
  event_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_target_uid ON public.notifications (target_uid);

-- ============================================================================
-- Enable Row Level Security (RLS) as defense-in-depth on all tables.
-- Backend server authenticates callers & uses SUPABASE_SECRET_KEY.
-- ============================================================================
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidate_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidate_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voting_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_voters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voter_participation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tallies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Atomic RPC for recommendation/ballot submission
CREATE OR REPLACE FUNCTION public.submit_recommendation_atomic(
  p_event_id TEXT,
  p_voter_uid TEXT,
  p_selected_candidate_ids JSONB,
  p_ballot_id TEXT,
  p_receipt_id TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event RECORD;
  v_voter RECORD;
  v_participation_id TEXT := p_event_id || '_' || p_voter_uid;
  v_count INTEGER;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  SELECT * INTO v_event FROM public.voting_events WHERE event_id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gelombang kegiatan tidak ditemukan.';
  END IF;

  IF v_event.status <> 'sedang_berlangsung' THEN
    RAISE EXCEPTION 'Kegiatan belum dibuka atau sudah ditutup.';
  END IF;

  v_count := jsonb_array_length(p_selected_candidate_ids);
  IF v_count < 1 OR v_count > v_event.max_selections THEN
    RAISE EXCEPTION 'Jumlah pilihan harus antara 1 dan % calon.', v_event.max_selections;
  END IF;

  SELECT * INTO v_voter
  FROM public.event_voters
  WHERE event_id = p_event_id AND voter_uid = p_voter_uid
  FOR UPDATE;

  IF NOT FOUND OR v_voter.eligibility_status <> 'eligible' THEN
    RAISE EXCEPTION 'Akun Anda tidak terdaftar pada kegiatan ini.';
  END IF;

  IF v_voter.participation_status = 'sudah' THEN
    RAISE EXCEPTION 'Anda sudah mengirimkan data pada kegiatan ini.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.voter_participation WHERE participation_id = v_participation_id) THEN
    RAISE EXCEPTION 'Partisipasi Anda sudah tercatat sebelumnya.';
  END IF;

  UPDATE public.event_voters
  SET participation_status = 'sudah'
  WHERE event_id = p_event_id AND voter_uid = p_voter_uid;

  INSERT INTO public.voter_participation (
    participation_id, event_id, voter_uid, status, submitted_at, receipt_id
  ) VALUES (
    v_participation_id, p_event_id, p_voter_uid, 'submitted', v_now, p_receipt_id
  );

  INSERT INTO public.ballots (
    ballot_id, event_id, selected_candidate_ids, submitted_at
  ) VALUES (
    p_ballot_id, p_event_id, p_selected_candidate_ids, v_now
  );

  RETURN jsonb_build_object(
    'participation_id', v_participation_id,
    'event_id', p_event_id,
    'voter_uid', p_voter_uid,
    'status', 'submitted',
    'submitted_at', v_now,
    'receipt_id', p_receipt_id
  );
END;
$$;
