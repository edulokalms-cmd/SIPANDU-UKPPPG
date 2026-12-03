import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SYSTEM_SETTINGS,
  DEMO_ANNOUNCEMENTS,
  DEMO_AUDIT_LOGS,
  DEMO_BALLOTS,
  DEMO_CANDIDATES,
  DEMO_DOCUMENTS,
  DEMO_EVENT_CANDIDATES,
  DEMO_EVENT_VOTERS,
  DEMO_EVENTS,
  DEMO_INVITATIONS,
  DEMO_NOTIFICATIONS,
  DEMO_PARTICIPATIONS,
  DEMO_USERS,
} from '../data/demoData';
import * as sbService from '../services/supabaseService';
import type { AuthUserSummary } from '../services/supabaseService';
import type {
  ImportedCandidateRow,
  ImportedInvitationRow,
  ImportedUserRow,
} from '../services/reportExportService';
import type {
  Announcement,
  AppNotification,
  AuditLog,
  Ballot,
  Candidate,
  CandidateDocument,
  CandidateInvitation,
  EventCandidate,
  EventTally,
  EventVoter,
  SystemSettings,
  UserProfile,
  UserRole,
  VoterParticipation,
  VotingEvent,
} from '../types';
import {
  computeCandidateRankings,
  generateInvitationCode,
  generateSafeId,
  splitAcademicTitles,
} from '../utils/formatters';
import {
  clearSavedDemoSnapshot,
  loadSavedDemoSnapshot,
  readDemoSessionMeta,
  saveDemoSnapshot,
  writeDemoSessionMeta,
  type DemoSnapshot,
} from '../utils/demoStorage';
import { useToast } from './ToastContext';

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function upsertByKey<T>(list: T[], item: T, getKey: (x: T) => string): T[] {
  const key = getKey(item);
  let replaced = false;
  const next: T[] = [];
  for (const existing of list) {
    if (getKey(existing) === key) {
      if (!replaced) {
        next.push(item);
        replaced = true;
      }
    } else {
      next.push(existing);
    }
  }
  return replaced ? next : [item, ...next];
}

function mapCandidateRow(x: Record<string, unknown>): Candidate {
  return {
    candidate_id: String(x.candidate_id || ''),
    name: String(x.name || ''),
    front_title: x.front_title ? String(x.front_title) : '',
    academic_title: String(x.academic_title || ''),
    photo_url: String(x.photo_url || ''),
    candidate_type: (x.candidate_type as Candidate['candidate_type']) || 'dosen',
    institution: String(x.institution || 'Universitas Hamzanwadi'),
    faculty: String(x.faculty || ''),
    study_program: String(x.study_program || ''),
    academic_rank: String(x.academic_rank || ''),
    education: String(x.education || ''),
    nidn_or_nuptk: String(x.nidn_or_nuptk || ''),
    email: x.email ? String(x.email) : undefined,
    phone: x.phone ? String(x.phone) : undefined,
    expertise: String(x.expertise || ''),
    teaching_experience: Number(x.teaching_experience) || 0,
    mentor_experience: Number(x.mentor_experience) || 0,
    ppg_involvement: Boolean(x.ppg_involvement),
    certification: String(x.certification || ''),
    linearity: Boolean(x.linearity),
    applicant_uid: x.applicant_uid ? String(x.applicant_uid) : undefined,
    registration_source: x.registration_source as Candidate['registration_source'] | undefined,
    invitation_id: x.invitation_id ? String(x.invitation_id) : undefined,
    wave_id: x.wave_id ? String(x.wave_id) : undefined,
    submitted_at: x.submitted_at ? tsToIso(x.submitted_at) : undefined,
    eligibility_status: (x.eligibility_status as Candidate['eligibility_status']) || 'menunggu_verifikasi',
    verification_notes: String(x.verification_notes || ''),
    checklist: (x.checklist as Candidate['checklist']) || {
      wni: false,
      aktif_ppg: false,
      izin_pimpinan: false,
      pakta_integritas: false,
      identitas_pendidik: false,
      pendidikan_minimal: false,
      jabatan_atau_pengalaman_pamong: false,
      sertifikat_pendidik_linier: false,
      pengalaman_mengajar_5th: false,
      melek_digital: false,
      internet_stabil: false,
    },
    created_at: tsToIso(x.created_at),
    updated_at: tsToIso(x.updated_at),
  };
}

function mapInvitationRow(x: Record<string, unknown>): CandidateInvitation {
  return {
    invitation_id: String(x.invitation_id || ''),
    invitation_code: String(x.invitation_code || ''),
    invited_email: String(x.invited_email || ''),
    invited_name: String(x.invited_name || ''),
    candidate_type: (x.candidate_type as CandidateInvitation['candidate_type']) || 'dosen',
    institution: String(x.institution || 'Universitas Hamzanwadi'),
    faculty: String(x.faculty || ''),
    study_program: String(x.study_program || ''),
    nidn_or_nuptk: x.nidn_or_nuptk ? String(x.nidn_or_nuptk) : undefined,
    phone: x.phone ? String(x.phone) : undefined,
    candidate_id: x.candidate_id ? String(x.candidate_id) : undefined,
    status: (x.status as CandidateInvitation['status']) || 'pending',
    invited_by: String(x.invited_by || ''),
    claimed_by_uid: x.claimed_by_uid ? String(x.claimed_by_uid) : undefined,
    claimed_at: x.claimed_at ? tsToIso(x.claimed_at) : undefined,
    notes: x.notes ? String(x.notes) : undefined,
    created_at: tsToIso(x.created_at),
    updated_at: tsToIso(x.updated_at),
  };
}

const LIVE_SETTINGS_CACHE_KEY = 'sipandu_ukin_live_settings_v1';

function readCachedLiveSettings(): SystemSettings {
  if (typeof window === 'undefined') return DEFAULT_SYSTEM_SETTINGS;
  try {
    const raw = window.localStorage.getItem(LIVE_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SYSTEM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SystemSettings>;
    return {
      ...DEFAULT_SYSTEM_SETTINGS,
      ...sbService.normalizeOfficialBranding(parsed),
    };
  } catch {
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

function writeCachedLiveSettings(next: SystemSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIVE_SETTINGS_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

interface AppDataContextValue {
  authReady: boolean;
  isDemoMode: boolean;
  isBackendConnected: boolean;
  authUser: AuthUserSummary | null;
  pendingVerificationEmail: string | null;
  currentUser: UserProfile | null;
  pendingActivation: boolean;
  emailVerificationRequired: boolean;
  users: UserProfile[];
  candidates: Candidate[];
  documents: CandidateDocument[];
  invitations: CandidateInvitation[];
  events: VotingEvent[];
  eventCandidates: EventCandidate[];
  eventVoters: EventVoter[];
  participations: VoterParticipation[];
  ballots: Ballot[];
  tallies: EventTally[];
  auditLogs: AuditLog[];
  announcements: Announcement[];
  notifications: AppNotification[];
  settings: SystemSettings;
  dataLoading: boolean;

  // Auth Actions
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  sendResetPassword: (email: string) => Promise<void>;
  enterDemoMode: (role: UserRole) => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  resetDemoData: () => Promise<void>;
  logout: () => Promise<void>;

  // Mutations
  saveUser: (user: Omit<UserProfile, 'created_at'> & { created_at?: string }, isNew: boolean) => Promise<void>;
  deleteUser: (uid: string, options?: { deleteLinkedCandidate?: boolean }) => Promise<void>;
  updateMyProfile: (
    updates: Partial<
      Pick<
        UserProfile,
        'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
      >
    > & {
      front_title?: string;
      academic_title?: string;
    }
  ) => Promise<void>;
  uploadMyProfilePhoto: (
    file: File,
    onProgress?: (info: sbService.UploadProgressInfo) => void
  ) => Promise<string>;
  importVotersBatch: (rows: ImportedUserRow[]) => Promise<number>;
  importCandidatesBatch: (rows: ImportedCandidateRow[]) => Promise<number>;
  saveCandidate: (candidate: Candidate, isNew: boolean) => Promise<void>;
  submitMyApplication: (candidate: Candidate, isNew: boolean, submitNow: boolean, linkedInvitation?: CandidateInvitation) => Promise<void>;
  deleteCandidate: (candidateId: string) => Promise<void>;
  saveDocument: (docItem: CandidateDocument, isNew: boolean, isApplicantEdit?: boolean) => Promise<void>;
  uploadApplicantDocument: (
    candidateId: string,
    docType: string,
    file: File,
    onProgress?: (info: sbService.UploadProgressInfo) => void
  ) => Promise<void>;
  deleteApplicantDocument: (documentId: string) => Promise<void>;
  createInvitation: (
    params: {
      invited_email: string;
      invited_name: string;
      candidate_type: CandidateInvitation['candidate_type'];
      institution: string;
      faculty: string;
      study_program: string;
      nidn_or_nuptk?: string;
      phone?: string;
      notes?: string;
      preRegisterCandidate?: boolean;
    }
  ) => Promise<CandidateInvitation>;
  revokeInvitation: (invitationId: string) => Promise<void>;
  deleteInvitation: (invitationId: string, options?: { deleteLinkedCandidate?: boolean }) => Promise<void>;
  importInvitationsBatch: (rows: ImportedInvitationRow[]) => Promise<number>;
  claimInvitation: (inv: CandidateInvitation) => Promise<void>;
  saveEvent: (evt: VotingEvent, isNew: boolean, candidateIds?: string[], voterUids?: string[]) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;
  submitRecommendation: (eventId: string, selectedCandidateIds: string[]) => Promise<VoterParticipation>;
  publishTallies: (eventId: string) => Promise<void>;
  saveAnnouncement: (ann: Announcement, isNew: boolean) => Promise<void>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  sendNotification: (notif: Omit<AppNotification, 'notification_id' | 'created_at' | 'is_read'>) => Promise<void>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  saveSettings: (nextSettings: SystemSettings) => Promise<void>;
  recordExportAudit: (reportTitle: string, format: string) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();

  const [initialDemoSession] = useState(() => readDemoSessionMeta());
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(() => Boolean(initialDemoSession?.active));
  const [demoHydrated, setDemoHydrated] = useState(false);
  const [isBackendConnected, setIsBackendConnected] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingActivation, setPendingActivation] = useState(false);
  const [emailVerificationRequired, setEmailVerificationRequired] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [documents, setDocuments] = useState<CandidateDocument[]>([]);
  const [invitations, setInvitations] = useState<CandidateInvitation[]>([]);
  const [events, setEvents] = useState<VotingEvent[]>([]);
  const [eventCandidates, setEventCandidates] = useState<EventCandidate[]>([]);
  const [eventVoters, setEventVoters] = useState<EventVoter[]>([]);
  const [participations, setParticipations] = useState<VoterParticipation[]>([]);
  const [ballots, setBallots] = useState<Ballot[]>([]);
  const [tallies, setTallies] = useState<EventTally[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<SystemSettings>(() =>
    initialDemoSession?.active ? DEFAULT_SYSTEM_SETTINGS : readCachedLiveSettings()
  );

  const isDemoModeRef = useRef(isDemoMode);
  useEffect(() => {
    isDemoModeRef.current = isDemoMode;
  }, [isDemoMode]);

  const applyBootstrapPayload = useCallback((boot: sbService.BootstrapResponsePayload) => {
    if (boot.settings) {
      const nextSettings: SystemSettings = {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...boot.settings,
      };
      setSettings(nextSettings);
      writeCachedLiveSettings(nextSettings);
    }

    setPendingActivation(Boolean(boot.pendingActivation));
    setEmailVerificationRequired(Boolean(boot.emailVerificationRequired));
    setCurrentUser(boot.profile);

    if (!boot.profile || boot.pendingActivation || boot.emailVerificationRequired) {
      setUsers([]);
      setCandidates([]);
      setDocuments([]);
      setInvitations([]);
      setEvents([]);
      setEventCandidates([]);
      setEventVoters([]);
      setParticipations([]);
      setBallots([]);
      setTallies([]);
      setAuditLogs([]);
      setAnnouncements([]);
      setNotifications([]);
      return;
    }

    setUsers(
      (boot.users || []).map((u) => ({
        ...u,
        institution: u.institution || 'Universitas Hamzanwadi',
        created_at: tsToIso(u.created_at),
      }))
    );
    setCandidates(
      (boot.candidates || []).map((c) => mapCandidateRow(c as unknown as Record<string, unknown>))
    );
    setDocuments(
      (boot.documents || []).map((d) => ({
        ...d,
        verified_at: d.verified_at ? tsToIso(d.verified_at) : undefined,
        created_at: tsToIso(d.created_at),
      }))
    );
    setInvitations(
      (boot.invitations || []).map((inv) => mapInvitationRow(inv as unknown as Record<string, unknown>))
    );
    setEvents(
      (boot.events || []).map((e) => ({
        ...e,
        start_date: tsToIso(e.start_date),
        end_date: tsToIso(e.end_date),
        max_selections: Number(e.max_selections) || 1,
        created_at: tsToIso(e.created_at),
        updated_at: e.updated_at ? tsToIso(e.updated_at) : undefined,
      }))
    );
    setEventCandidates(
      (boot.eventCandidates || []).map((ec) => ({
        ...ec,
        added_at: tsToIso(ec.added_at),
      }))
    );
    setEventVoters(boot.eventVoters || []);
    setParticipations(
      (boot.participations || []).map((p) => ({
        ...p,
        submitted_at: tsToIso(p.submitted_at),
      }))
    );
    setBallots(
      (boot.ballots || []).map((b) => ({
        ...b,
        submitted_at: tsToIso(b.submitted_at),
      }))
    );
    setTallies(
      (boot.tallies || []).map((t) => ({
        ...t,
        total_ballots: Number(t.total_ballots) || 0,
        total_selections: Number(t.total_selections) || 0,
        published_at: t.published_at ? tsToIso(t.published_at) : undefined,
      }))
    );
    setAuditLogs(
      (boot.auditLogs || []).map((l) => ({
        ...l,
        timestamp: tsToIso(l.timestamp),
      }))
    );
    setAnnouncements(
      (boot.announcements || []).map((a) => ({
        ...a,
        created_at: tsToIso(a.created_at),
      }))
    );
    setNotifications(
      (boot.notifications || []).map((n) => ({
        ...n,
        created_at: tsToIso(n.created_at),
      }))
    );
  }, []);

  const bootstrapLiveData = useCallback(
    async (silent = false) => {
      if (isDemoModeRef.current || !sbService.getAccessToken()) return;
      if (!silent) setDataLoading(true);
      try {
        const boot = await sbService.fetchBootstrapData();
        applyBootstrapPayload(boot);
        setIsBackendConnected(true);
      } catch (err) {
        if (!silent) {
          console.error('Gagal memuat data aplikasi dari Supabase:', err);
          showToast(
            'Gagal memuat data dari Supabase',
            'error',
            err instanceof Error ? err.message : 'Periksa koneksi atau tabel schema.sql Supabase Anda.'
          );
        }
      } finally {
        if (!silent) setDataLoading(false);
      }
    },
    [applyBootstrapPayload, showToast]
  );

  const buildDefaultDemoSnapshot = useCallback((): DemoSnapshot => {
    const g2 = computeCandidateRankings(
      DEMO_CANDIDATES,
      DEMO_BALLOTS.filter((b) => b.event_id === 'evt-ukin-2026-g2'),
      DEMO_EVENT_CANDIDATES.filter((ec) => ec.event_id === 'evt-ukin-2026-g2').map((ec) => ec.candidate_id)
    );
    const counts: Record<string, number> = {};
    g2.rows.forEach((r) => {
      counts[r.candidate.candidate_id] = r.votes;
    });
    return {
      users: DEMO_USERS,
      candidates: DEMO_CANDIDATES,
      documents: DEMO_DOCUMENTS,
      invitations: DEMO_INVITATIONS,
      events: DEMO_EVENTS,
      eventCandidates: DEMO_EVENT_CANDIDATES,
      eventVoters: DEMO_EVENT_VOTERS,
      participations: DEMO_PARTICIPATIONS,
      ballots: DEMO_BALLOTS,
      tallies: [
        {
          event_id: 'evt-ukin-2026-g2',
          total_ballots: g2.totalBallots,
          total_selections: g2.totalSelections,
          candidate_counts: counts,
          is_published: true,
          published_at: '2026-11-27T15:00:00.000Z',
          published_by: 'demo-pimpinan',
        },
      ],
      auditLogs: DEMO_AUDIT_LOGS,
      announcements: DEMO_ANNOUNCEMENTS,
      notifications: DEMO_NOTIFICATIONS,
      settings: DEFAULT_SYSTEM_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
  }, []);

  const applyDemoSnapshot = useCallback(
    (snapshot: DemoSnapshot, role: UserRole, preferredUid?: string) => {
      const normalizedSettings: SystemSettings = {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...sbService.normalizeOfficialBranding(snapshot.settings || {}),
      };
      const poolUsers = snapshot.users?.length ? snapshot.users : DEMO_USERS;
      const matched =
        (preferredUid ? poolUsers.find((u) => u.uid === preferredUid) : undefined) ||
        poolUsers.find((u) => u.role === role) ||
        poolUsers[0] ||
        DEMO_USERS[0];

      setUsers(poolUsers);
      setCandidates(snapshot.candidates || DEMO_CANDIDATES);
      setDocuments(snapshot.documents || DEMO_DOCUMENTS);
      setInvitations(snapshot.invitations || DEMO_INVITATIONS);
      setEvents(snapshot.events || DEMO_EVENTS);
      setEventCandidates(snapshot.eventCandidates || DEMO_EVENT_CANDIDATES);
      setEventVoters(snapshot.eventVoters || DEMO_EVENT_VOTERS);
      setParticipations(snapshot.participations || DEMO_PARTICIPATIONS);
      setBallots(snapshot.ballots || DEMO_BALLOTS);
      setTallies(snapshot.tallies || []);
      setAuditLogs(snapshot.auditLogs || DEMO_AUDIT_LOGS);
      setAnnouncements(snapshot.announcements || DEMO_ANNOUNCEMENTS);
      setNotifications(snapshot.notifications || DEMO_NOTIFICATIONS);
      setSettings(normalizedSettings);
      setCurrentUser(matched);
      setPendingActivation(false);
      setEmailVerificationRequired(false);
      setPendingVerificationEmail(null);
      setIsDemoMode(true);
      setDemoHydrated(true);
      setAuthReady(true);
      setDataLoading(false);
      writeDemoSessionMeta({
        active: true,
        uid: matched.uid,
        role: matched.role,
      });
    },
    []
  );

  // Initial mount: restore Demo Mode OR refresh Live Supabase session from HttpOnly cookie
  useEffect(() => {
    let active = true;

    sbService.fetchHealthStatus().then((h) => {
      if (active) setIsBackendConnected(h.ok);
    });

    if (initialDemoSession?.active) {
      loadSavedDemoSnapshot().then((saved) => {
        if (!active) return;
        const snapshot = saved || buildDefaultDemoSnapshot();
        applyDemoSnapshot(snapshot, initialDemoSession.role, initialDemoSession.uid);
      });
    } else {
      (async () => {
        try {
          const cfgRes = await sbService.fetchAppConfig();
          if (active && cfgRes.settings && !readDemoSessionMeta()?.active) {
            setSettings((prev) => {
              const next = { ...prev, ...cfgRes.settings };
              writeCachedLiveSettings(next);
              return next;
            });
          }

          const refreshed = await sbService.refreshSession();
          if (!active || readDemoSessionMeta()?.active) return;

          if (refreshed.accessToken && refreshed.authUser) {
            setAuthUser(refreshed.authUser);
            setPendingVerificationEmail(null);
            setEmailVerificationRequired(Boolean(refreshed.emailVerificationRequired));
            setPendingActivation(Boolean(refreshed.pendingActivation));
            setCurrentUser(refreshed.profile);
            if (!refreshed.pendingActivation && !refreshed.emailVerificationRequired) {
              await bootstrapLiveData();
            }
          }
        } finally {
          if (active) setAuthReady(true);
        }
      })();
    }

    return () => {
      active = false;
    };
  }, [initialDemoSession, applyDemoSnapshot, buildDefaultDemoSnapshot, bootstrapLiveData]);

  // Background polling & focus sync for Live Supabase Mode
  useEffect(() => {
    if (
      isDemoMode ||
      !authUser ||
      !currentUser ||
      pendingActivation ||
      emailVerificationRequired
    ) {
      return;
    }

    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void bootstrapLiveData(true);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void bootstrapLiveData(true);
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
    };
  }, [
    isDemoMode,
    authUser?.uid,
    currentUser?.uid,
    pendingActivation,
    emailVerificationRequired,
    bootstrapLiveData,
  ]);

  // Persist all Demo Mode state changes automatically across page reloads & app updates
  useEffect(() => {
    if (!isDemoMode || !demoHydrated || !currentUser) return;
    writeDemoSessionMeta({
      active: true,
      uid: currentUser.uid,
      role: currentUser.role,
    });
    void saveDemoSnapshot({
      users,
      candidates,
      documents,
      invitations,
      events,
      eventCandidates,
      eventVoters,
      participations,
      ballots,
      tallies,
      auditLogs,
      announcements,
      notifications,
      settings,
      updatedAt: new Date().toISOString(),
    });
  }, [
    isDemoMode,
    demoHydrated,
    currentUser,
    users,
    candidates,
    documents,
    invitations,
    events,
    eventCandidates,
    eventVoters,
    participations,
    ballots,
    tallies,
    auditLogs,
    announcements,
    notifications,
    settings,
  ]);

  // --- Auth Methods ---
  const handleAuthSuccessPayload = useCallback(
    async (res: sbService.AuthResponsePayload, fallbackEmail?: string) => {
      setAuthUser(res.authUser);
      if (res.emailVerificationRequired || res.needsEmailVerification) {
        setEmailVerificationRequired(true);
        setPendingVerificationEmail(res.authUser?.email || fallbackEmail || null);
        setPendingActivation(false);
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      setEmailVerificationRequired(false);
      setPendingVerificationEmail(null);
      setPendingActivation(Boolean(res.pendingActivation));
      setCurrentUser(res.profile);
      setAuthReady(true);

      if (res.accessToken && !res.pendingActivation) {
        await bootstrapLiveData();
      }
    },
    [bootstrapLiveData]
  );

  const loginWithGoogle = async () => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    isDemoModeRef.current = false;

    const oauthUrl = await sbService.fetchGoogleOAuthUrl();
    const popup = window.open(
      oauthUrl,
      'sipandu_google_oauth',
      'width=560,height=680,menubar=no,toolbar=no,location=yes,resizable=yes,scrollbars=yes'
    );

    if (!popup) {
      throw new Error(
        'Jendela popup login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba kembali.'
      );
    }

    const oauthPayload = await new Promise<{
      access_token?: string;
      refresh_token?: string;
      code?: string;
    }>((resolve, reject) => {
      let settled = false;
      let closeCheckTimer: number | null = null;
      let timeoutTimer: number | null = null;

      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        if (closeCheckTimer !== null) window.clearInterval(closeCheckTimer);
        if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
      };

      const onMessage = (event: MessageEvent) => {
        const origin = event.origin || '';
        const allowed =
          origin === window.location.origin ||
          origin.endsWith('.run.app') ||
          origin.endsWith('.vercel.app') ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('https://localhost:');
        if (!allowed) return;

        const data = event.data as {
          type?: string;
          access_token?: string;
          refresh_token?: string;
          code?: string;
          error?: string;
        } | null;

        if (!data || data.type !== 'SUPABASE_OAUTH_CALLBACK') return;
        if (settled) return;
        settled = true;
        cleanup();

        if (data.error) {
          reject(new Error(data.error));
          return;
        }
        resolve({
          access_token: data.access_token || undefined,
          refresh_token: data.refresh_token || undefined,
          code: data.code || undefined,
        });
      };

      window.addEventListener('message', onMessage);

      closeCheckTimer = window.setInterval(() => {
        if (popup.closed && !settled) {
          window.setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              reject(new Error('Jendela login Google ditutup sebelum proses selesai.'));
            }
          }, 700);
        }
      }, 500);

      timeoutTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Waktu tunggu autentikasi Google habis. Silakan coba lagi.'));
        }
      }, 120000);
    });

    const completed = await sbService.completeGoogleOAuth({
      accessToken: oauthPayload.access_token,
      refreshToken: oauthPayload.refresh_token,
      code: oauthPayload.code,
    });
    await handleAuthSuccessPayload(completed);
    showToast(
      'Login berhasil',
      'success',
      `Selamat datang, ${completed.profile?.name || completed.authUser?.displayName || completed.authUser?.email || ''}`
    );
  };

  const loginWithEmail = async (email: string, password: string, rememberMe: boolean) => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    isDemoModeRef.current = false;

    try {
      const res = await sbService.loginWithEmail(email.trim(), password, rememberMe);
      await handleAuthSuccessPayload(res, email.trim());
      if (!res.emailVerificationRequired) {
        showToast('Login berhasil', 'success', `Selamat datang, ${res.authUser?.email || email.trim()}`);
      }
    } catch (err) {
      if (err instanceof sbService.ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setPendingVerificationEmail(err.email || email.trim().toLowerCase());
        setEmailVerificationRequired(true);
        setPendingActivation(false);
        setCurrentUser(null);
        return;
      }
      throw err;
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    isDemoModeRef.current = false;

    if (!settings.registration_open) {
      throw new Error('Pendaftaran calon penguji saat ini sedang ditutup oleh Administrator.');
    }
    const res = await sbService.registerWithEmail(name.trim(), email.trim(), password);
    await handleAuthSuccessPayload(res, email.trim());
    if (res.needsEmailVerification || res.emailVerificationRequired) {
      showToast(
        'Akun berhasil dibuat',
        'success',
        `Tautan verifikasi email telah dikirim ke ${email.trim()}. Silakan verifikasi email sebelum masuk.`
      );
    } else {
      showToast('Pendaftaran berhasil', 'success', `Selamat datang, ${name.trim()}.`);
    }
  };

  const resendVerificationEmail = async () => {
    const targetEmail = pendingVerificationEmail || authUser?.email;
    if (!targetEmail) return;
    await sbService.resendVerificationEmail(targetEmail);
    showToast(
      'Email verifikasi dikirim ulang',
      'success',
      `Periksa kotak masuk atau folder spam pada ${targetEmail}.`
    );
  };

  const sendResetPassword = async (email: string) => {
    if (!email.trim() || !email.includes('@')) {
      throw new Error('Masukkan alamat email yang valid untuk reset kata sandi.');
    }
    await sbService.sendResetPassword(email.trim());
    showToast('Tautan reset dikirim', 'success', `Email pemulihan kata sandi dikirim ke ${email.trim()}.`);
  };

  const enterDemoMode = async (role: UserRole) => {
    const saved = await loadSavedDemoSnapshot();
    const snapshot = saved || buildDefaultDemoSnapshot();
    applyDemoSnapshot(snapshot, role);
    if (!saved) {
      await saveDemoSnapshot(snapshot);
    }
    showToast(
      'Mode Demo Aktif (DEMO)',
      'info',
      saved
        ? 'Melanjutkan data simulasi terakhir yang tersimpan di perangkat Anda.'
        : 'Data simulasi lokal aktif dan perubahan Anda tersimpan otomatis di perangkat.'
    );
  };

  const switchDemoRole = (role: UserRole) => {
    if (!isDemoMode) return;
    const matched = users.find((u) => u.role === role) || DEMO_USERS.find((u) => u.role === role);
    if (matched) {
      setCurrentUser(matched);
      writeDemoSessionMeta({
        active: true,
        uid: matched.uid,
        role: matched.role,
      });
      showToast(`Beralih ke peran ${matched.name}`, 'info', 'Mode Demo (DEMO)');
    }
  };

  const resetDemoData = async () => {
    await clearSavedDemoSnapshot();
    const fresh = buildDefaultDemoSnapshot();
    applyDemoSnapshot(fresh, currentUser?.role || 'calon_penguji', currentUser?.uid);
    await saveDemoSnapshot(fresh);
    showToast('Data demo dikembalikan ke kondisi awal', 'info');
  };

  const logout = async () => {
    if (!isDemoMode && currentUser && sbService.getAccessToken()) {
      try {
        await sbService.logAuditEvent({
          actorUid: currentUser.uid,
          actorName: currentUser.name,
          action: 'LOGOUT',
          targetType: 'users',
          targetId: currentUser.uid,
          description: `Pengguna ${currentUser.name} keluar dari sistem.`,
        });
      } catch {
        // Ignore audit failure on logout
      }
    }
    if (!isDemoMode) {
      await sbService.logoutSession();
    }
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    isDemoModeRef.current = false;
    setAuthUser(null);
    setCurrentUser(null);
    setPendingActivation(false);
    setEmailVerificationRequired(false);
    setPendingVerificationEmail(null);
    setUsers([]);
    setCandidates([]);
    setDocuments([]);
    setInvitations([]);
    setEvents([]);
    setEventCandidates([]);
    setEventVoters([]);
    setParticipations([]);
    setBallots([]);
    setTallies([]);
    setAuditLogs([]);
    setAnnouncements([]);
    setNotifications([]);
    showToast('Berhasil keluar', 'info', 'Sesi Anda telah diakhiri dengan aman.');
  };

  // --- Mutations ---
  const appendDemoAudit = (action: string, targetType: string, targetId: string, description: string) => {
    if (!currentUser) return;
    const log: AuditLog = {
      log_id: generateSafeId('log'),
      actor_uid: currentUser.uid,
      actor_name: currentUser.name,
      action,
      target_type: targetType,
      target_id: targetId,
      timestamp: new Date().toISOString(),
      description,
    };
    setAuditLogs((prev) => [log, ...prev]);
  };

  const safeLogAuditEvent = useCallback(
    async (params: Parameters<typeof sbService.logAuditEvent>[0]) => {
      try {
        await sbService.logAuditEvent(params);
      } catch (auditErr) {
        console.warn('Pencatatan log audit dilewati:', auditErr);
      }
    },
    []
  );

  const saveUser = async (
    user: Omit<UserProfile, 'created_at'> & { created_at?: string },
    isNew: boolean
  ) => {
    const next: UserProfile = {
      ...user,
      created_at: user.created_at || new Date().toISOString(),
    };
    if (isDemoMode) {
      setUsers((prev) => upsertByKey(prev, next, (u) => u.uid));
      appendDemoAudit(isNew ? 'TAMBAH_PENGGUNA' : 'UBAH_PENGGUNA', 'users', next.uid, `${isNew ? 'Menambahkan' : 'Memperbarui'} akun ${next.name} (${next.role}).`);
      showToast(isNew ? 'Pengguna ditambahkan (DEMO)' : 'Data pengguna diperbarui (DEMO)', 'success');
      return;
    }
    await sbService.upsertUserProfile(user, isNew);
    setUsers((prev) => upsertByKey(prev, next, (u) => u.uid));
    if (currentUser && currentUser.uid === next.uid) {
      setCurrentUser(next);
    }
    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: isNew ? 'TAMBAH_PENGGUNA' : 'UBAH_PENGGUNA',
        targetType: 'users',
        targetId: user.uid,
        description: `${isNew ? 'Menambahkan' : 'Memperbarui'} pengguna ${user.name} dengan role ${user.role}.`,
      });
    }
    showToast(isNew ? 'Pengguna berhasil ditambahkan' : 'Data pengguna berhasil diperbarui', 'success');
  };

  const deleteUser = async (uid: string, options?: { deleteLinkedCandidate?: boolean }) => {
    if (!currentUser) return;
    if (uid === currentUser.uid) {
      showToast('Tidak dapat menghapus akun sendiri', 'warning', 'Gunakan akun Super Admin lain jika ingin menghapus akun ini.');
      return;
    }
    const target = users.find((u) => u.uid === uid);
    const linkedCandidates = options?.deleteLinkedCandidate
      ? candidates.filter((c) => c.applicant_uid === uid)
      : [];
    const linkedIds = new Set(linkedCandidates.map((c) => c.candidate_id));

    if (isDemoMode) {
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
      if (linkedIds.size > 0) {
        setCandidates((prev) => prev.filter((c) => !linkedIds.has(c.candidate_id)));
        setDocuments((prev) => prev.filter((d) => !linkedIds.has(d.candidate_id)));
        setEventCandidates((prev) => prev.filter((ec) => !linkedIds.has(ec.candidate_id)));
      }
      appendDemoAudit(
        'HAPUS_PENGGUNA',
        'users',
        uid,
        `Menghapus akun pengguna ${target?.name || uid} (${target?.email || '-'})${linkedIds.size > 0 ? ` beserta ${linkedIds.size} data calon terkait` : ''}.`
      );
      showToast('Pengguna dihapus (DEMO)', 'success');
      return;
    }

    await sbService.removeUserProfile(uid);
    for (const c of linkedCandidates) {
      await sbService.removeCandidate(c.candidate_id);
    }
    setUsers((prev) => prev.filter((u) => u.uid !== uid));
    if (linkedIds.size > 0) {
      setCandidates((prev) => prev.filter((c) => !linkedIds.has(c.candidate_id)));
      setDocuments((prev) => prev.filter((d) => !linkedIds.has(d.candidate_id)));
      setEventCandidates((prev) => prev.filter((ec) => !linkedIds.has(ec.candidate_id)));
    }
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'HAPUS_PENGGUNA',
      targetType: 'users',
      targetId: uid,
      description: `Menghapus data akun pengguna ${target?.name || uid} (${target?.email || '-'})${linkedIds.size > 0 ? ` beserta ${linkedIds.size} data calon penguji terkait` : ''}.`,
    });
    showToast(
      'Data pengguna berhasil dihapus',
      'success',
      linkedIds.size > 0
        ? 'Data calon penguji dan dokumen terkait ikut dibersihkan.'
        : 'Data calon penguji (bila ada) tetap dipertahankan.'
    );
  };

  const updateMyProfile = async (
    updates: Partial<
      Pick<
        UserProfile,
        'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
      >
    > & {
      front_title?: string;
      academic_title?: string;
    }
  ) => {
    if (!currentUser) return;
    const cleanUpdates: Partial<
      Pick<
        UserProfile,
        'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
      >
    > = {};
    if (updates.name !== undefined) cleanUpdates.name = updates.name.trim();
    if (updates.phone !== undefined) cleanUpdates.phone = updates.phone.trim();
    if (updates.photo_url !== undefined) cleanUpdates.photo_url = updates.photo_url.trim();
    if (updates.faculty !== undefined) cleanUpdates.faculty = updates.faculty.trim();
    if (updates.study_program !== undefined) cleanUpdates.study_program = updates.study_program.trim();
    if (updates.position !== undefined) cleanUpdates.position = updates.position.trim();
    if (updates.employee_id !== undefined) cleanUpdates.employee_id = updates.employee_id.trim();
    if (updates.institution !== undefined) {
      cleanUpdates.institution = updates.institution.trim() || 'Universitas Hamzanwadi';
    }

    const updatedUser: UserProfile = { ...currentUser, ...cleanUpdates };
    const now = new Date().toISOString();
    const emailLower = currentUser.email.toLowerCase();
    const myInv = invitations.find(
      (i) =>
        i.status !== 'revoked' &&
        (i.claimed_by_uid === currentUser.uid || i.invited_email.toLowerCase() === emailLower)
    );
    const editableCandidate = candidates.find(
      (c) =>
        (c.applicant_uid === currentUser.uid || (myInv?.candidate_id && c.candidate_id === myInv.candidate_id)) &&
        ['draft', 'perlu_perbaikan', 'menunggu_verifikasi'].includes(c.eligibility_status)
    );

    const buildSyncedCandidate = (cand: Candidate): Candidate => ({
      ...cand,
      ...(cleanUpdates.name !== undefined ? { name: cleanUpdates.name } : {}),
      ...(updates.front_title !== undefined ? { front_title: updates.front_title.trim() } : {}),
      ...(updates.academic_title !== undefined ? { academic_title: updates.academic_title.trim() } : {}),
      ...(cleanUpdates.institution !== undefined ? { institution: cleanUpdates.institution } : {}),
      ...(cleanUpdates.faculty !== undefined ? { faculty: cleanUpdates.faculty } : {}),
      ...(cleanUpdates.study_program !== undefined ? { study_program: cleanUpdates.study_program } : {}),
      ...(cleanUpdates.position !== undefined ? { academic_rank: cleanUpdates.position } : {}),
      ...(cleanUpdates.employee_id !== undefined ? { nidn_or_nuptk: cleanUpdates.employee_id } : {}),
      ...(cleanUpdates.phone !== undefined ? { phone: cleanUpdates.phone } : {}),
      ...(cleanUpdates.photo_url !== undefined ? { photo_url: cleanUpdates.photo_url } : {}),
      updated_at: now,
    });

    if (isDemoMode) {
      setCurrentUser(updatedUser);
      setUsers((prev) => prev.map((u) => (u.uid === updatedUser.uid ? updatedUser : u)));
      if (editableCandidate) {
        const synced = buildSyncedCandidate(editableCandidate);
        setCandidates((prev) => prev.map((c) => (c.candidate_id === synced.candidate_id ? synced : c)));
      }
      showToast(
        'Profil diperbarui (DEMO)',
        'success',
        editableCandidate
          ? 'Perubahan otomatis disinkronkan ke Beranda dan menu Pendaftaran.'
          : 'Perubahan otomatis tampil di Beranda dan seluruh menu terintegrasi.'
      );
      return;
    }

    if (Object.keys(cleanUpdates).length > 0) {
      await sbService.updateOwnProfile(currentUser.uid, cleanUpdates);
      setCurrentUser(updatedUser);
      setUsers((prev) => prev.map((u) => (u.uid === updatedUser.uid ? updatedUser : u)));
    }

    let syncedCandSuccess = false;
    if (editableCandidate) {
      const synced = buildSyncedCandidate(editableCandidate);
      try {
        await sbService.updateCandidateByApplicant(synced);
        const persistedCandidate: Candidate = {
          ...synced,
          eligibility_status:
            synced.eligibility_status === 'menunggu_verifikasi'
              ? 'menunggu_verifikasi'
              : synced.eligibility_status === 'perlu_perbaikan'
                ? 'perlu_perbaikan'
                : 'draft',
        };
        setCandidates((prev) =>
          prev.map((c) => (c.candidate_id === persistedCandidate.candidate_id ? persistedCandidate : c))
        );
        syncedCandSuccess = true;
      } catch (err) {
        console.warn('Sinkronisasi biodata pendaftaran dari profil gagal:', err);
      }
    }

    showToast(
      'Profil Anda berhasil diperbarui',
      'success',
      syncedCandSuccess
        ? 'Perubahan otomatis disinkronkan ke Beranda dan menu Pendaftaran.'
        : 'Perubahan otomatis tampil di Beranda dan seluruh menu terintegrasi.'
    );
  };

  const uploadMyProfilePhoto = async (
    file: File,
    onProgress?: (info: sbService.UploadProgressInfo) => void
  ): Promise<string> => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    let photoUrl = '';
    if (isDemoMode) {
      onProgress?.({ percent: 45, label: 'Mengoptimalkan foto profil...' });
      photoUrl = await sbService.prepareProfilePhotoDataUrl(file);
      onProgress?.({ percent: 90, label: 'Menyimpan foto profil...' });
    } else {
      photoUrl = await sbService.uploadUserProfilePhoto(currentUser.uid, file, onProgress);
    }
    await updateMyProfile({ photo_url: photoUrl });
    onProgress?.({ percent: 100, label: 'Foto profil diperbarui!' });
    return photoUrl;
  };

  const importVotersBatch = async (rows: ImportedUserRow[]): Promise<number> => {
    const seenEmails = new Set(users.map((u) => u.email.toLowerCase()));
    let importedCount = 0;
    for (const r of rows) {
      const normalizedEmail = r.email.trim().toLowerCase();
      if (!normalizedEmail || seenEmails.has(normalizedEmail)) continue;
      seenEmails.add(normalizedEmail);
      const newUser: Omit<UserProfile, 'created_at'> = {
        uid: generateSafeId('usr'),
        name: r.name,
        email: normalizedEmail,
        employee_id: r.employee_id,
        institution: 'Universitas Hamzanwadi',
        faculty: r.faculty,
        study_program: r.study_program,
        position: r.position,
        phone: r.phone,
        photo_url: '',
        role: r.role || 'calon_penguji',
        is_active: true,
      };
      if (isDemoMode) {
        setUsers((prev) => [{ ...newUser, created_at: new Date().toISOString() }, ...prev]);
      } else {
        await sbService.upsertUserProfile(newUser, true);
        setUsers((prev) => [{ ...newUser, created_at: new Date().toISOString() }, ...prev]);
      }
      importedCount += 1;
    }
    if (currentUser && importedCount > 0) {
      const desc = `Mengimpor ${importedCount} data pengguna/pendaftar melalui berkas Excel (.xlsx).`;
      if (isDemoMode) {
        appendDemoAudit('IMPOR_PENGGUNA', 'users', 'batch', desc);
      } else {
        await safeLogAuditEvent({
          actorUid: currentUser.uid,
          actorName: currentUser.name,
          action: 'IMPOR_PENGGUNA',
          targetType: 'users',
          targetId: 'batch',
          description: desc,
        });
      }
    }
    showToast(`Berhasil mengimpor ${importedCount} data pengguna`, 'success');
    return importedCount;
  };

  const importCandidatesBatch = async (rows: ImportedCandidateRow[]): Promise<number> => {
    const seenKeys = new Set(
      candidates.map((c) =>
        c.nidn_or_nuptk ? c.nidn_or_nuptk.trim().toLowerCase() : c.name.trim().toLowerCase()
      )
    );
    let importedCount = 0;
    const now = new Date().toISOString();

    for (const r of rows) {
      const key = r.nidn_or_nuptk ? r.nidn_or_nuptk.trim().toLowerCase() : r.name.trim().toLowerCase();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const { frontTitle, backTitle } = splitAcademicTitles(r.front_title, r.academic_title);
      const newCandidate: Candidate = {
        candidate_id: generateSafeId('cand'),
        name: r.name,
        front_title: frontTitle,
        academic_title: backTitle,
        photo_url: '',
        candidate_type: r.candidate_type,
        institution: r.institution,
        faculty: r.faculty,
        study_program: r.study_program,
        academic_rank: r.academic_rank,
        education: r.education,
        nidn_or_nuptk: r.nidn_or_nuptk,
        expertise: r.expertise,
        teaching_experience: r.teaching_experience,
        mentor_experience: r.mentor_experience,
        ppg_involvement: r.ppg_involvement,
        certification: r.certification,
        linearity: r.linearity,
        registration_source: 'admin',
        eligibility_status: 'menunggu_verifikasi',
        verification_notes: 'Diimpor melalui template Excel (.xlsx); menunggu verifikasi berkas.',
        checklist: {
          wni: true,
          aktif_ppg: r.ppg_involvement,
          izin_pimpinan: false,
          pakta_integritas: false,
          identitas_pendidik: Boolean(r.nidn_or_nuptk),
          pendidikan_minimal: true,
          jabatan_atau_pengalaman_pamong: true,
          sertifikat_pendidik_linier: Boolean(r.certification) && r.linearity,
          pengalaman_mengajar_5th: r.teaching_experience >= 5,
          melek_digital: true,
          internet_stabil: true,
        },
        created_at: now,
        updated_at: now,
      };

      if (isDemoMode) {
        setCandidates((prev) => [newCandidate, ...prev]);
      } else {
        await sbService.saveCandidate(newCandidate, true);
        setCandidates((prev) => [newCandidate, ...prev]);
      }
      importedCount += 1;
    }

    if (currentUser && importedCount > 0) {
      const desc = `Mengimpor ${importedCount} data calon penguji melalui template Excel (.xlsx).`;
      if (isDemoMode) {
        appendDemoAudit('IMPOR_CALON', 'candidates', 'batch', desc);
      } else {
        await safeLogAuditEvent({
          actorUid: currentUser.uid,
          actorName: currentUser.name,
          action: 'IMPOR_CALON',
          targetType: 'candidates',
          targetId: 'batch',
          description: desc,
        });
      }
    }
    showToast(`Berhasil mengimpor ${importedCount} calon penguji`, 'success');
    return importedCount;
  };

  const saveCandidate = async (candidate: Candidate, isNew: boolean) => {
    if (isDemoMode) {
      setCandidates((prev) => upsertByKey(prev, candidate, (c) => c.candidate_id));
      appendDemoAudit(
        isNew ? 'TAMBAH_CALON' : 'VERIFIKASI_CALON',
        'candidates',
        candidate.candidate_id,
        `${isNew ? 'Menambahkan' : 'Memperbarui'} calon ${candidate.name} (${candidate.eligibility_status}).`
      );
      showToast(isNew ? 'Calon penguji ditambahkan (DEMO)' : 'Data calon diperbarui (DEMO)', 'success');
      return;
    }
    await sbService.saveCandidate(candidate, isNew);
    setCandidates((prev) => upsertByKey(prev, candidate, (c) => c.candidate_id));
    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: isNew ? 'TAMBAH_CALON' : 'VERIFIKASI_CALON',
        targetType: 'candidates',
        targetId: candidate.candidate_id,
        description: `${isNew ? 'Menambahkan' : 'Memperbarui'} data calon ${candidate.name} (status: ${candidate.eligibility_status}).`,
      });
    }
    showToast(isNew ? 'Calon penguji berhasil ditambahkan' : 'Data calon berhasil disimpan', 'success');
  };

  const submitMyApplication = async (
    candidate: Candidate,
    isNew: boolean,
    submitNow: boolean,
    linkedInvitation?: CandidateInvitation
  ) => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    const now = new Date().toISOString();
    const targetStatus = submitNow ? 'menunggu_verifikasi' : 'draft';
    const nextCandidate: Candidate = {
      ...candidate,
      applicant_uid: currentUser.uid,
      email: candidate.email || currentUser.email,
      registration_source: linkedInvitation ? 'undangan' : candidate.registration_source || 'mandiri',
      invitation_id: linkedInvitation?.invitation_id || candidate.invitation_id,
      eligibility_status: targetStatus,
      submitted_at: submitNow ? now : candidate.submitted_at,
      updated_at: now,
    };

    const trimmedName = (nextCandidate.name || '').trim();
    const profileSyncUpdates: Partial<
      Pick<
        UserProfile,
        'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
      >
    > = {
      ...(trimmedName.length >= 2 ? { name: trimmedName } : {}),
      institution: (nextCandidate.institution || '').trim() || 'Universitas Hamzanwadi',
      faculty: (nextCandidate.faculty || '').trim(),
      study_program: (nextCandidate.study_program || '').trim(),
      position: (nextCandidate.academic_rank || '').trim(),
      employee_id: (nextCandidate.nidn_or_nuptk || '').trim(),
      phone: (nextCandidate.phone || '').trim(),
      ...(nextCandidate.photo_url ? { photo_url: nextCandidate.photo_url.trim() } : {}),
    };
    const syncedUserProfile: UserProfile = {
      ...currentUser,
      ...profileSyncUpdates,
    };
    const hasProfileDiff = (
      Object.keys(profileSyncUpdates) as Array<keyof typeof profileSyncUpdates>
    ).some((key) => (currentUser[key] || '') !== (profileSyncUpdates[key] || ''));

    if (isDemoMode) {
      setCandidates((prev) => upsertByKey(prev, nextCandidate, (c) => c.candidate_id));
      setCurrentUser(syncedUserProfile);
      setUsers((prev) => prev.map((u) => (u.uid === syncedUserProfile.uid ? syncedUserProfile : u)));
      if (linkedInvitation) {
        setInvitations((prev) =>
          prev.map((inv) =>
            inv.invitation_id === linkedInvitation.invitation_id
              ? {
                  ...inv,
                  status: submitNow ? 'completed' : 'claimed',
                  claimed_by_uid: currentUser.uid,
                  claimed_at: inv.claimed_at || now,
                  candidate_id: nextCandidate.candidate_id,
                  updated_at: now,
                }
              : inv
          )
        );
      }
      appendDemoAudit(
        submitNow ? 'KIRIM_PENDAFTARAN' : 'SIMPAN_DRAFT_PENDAFTARAN',
        'candidates',
        nextCandidate.candidate_id,
        `${submitNow ? 'Mengirimkan pendaftaran' : 'Menyimpan draft'} calon penguji ${nextCandidate.name} (jalur: ${nextCandidate.registration_source}).`
      );
      showToast(
        submitNow ? 'Pendaftaran dikirim untuk verifikasi (DEMO)' : 'Draft pendaftaran disimpan (DEMO)',
        'success',
        'Data profil akun dan beranda Anda otomatis diperbarui.'
      );
      return;
    }

    const effectiveIsNew =
      isNew && !candidates.some((c) => c.candidate_id === nextCandidate.candidate_id);

    if (effectiveIsNew) {
      await sbService.saveCandidate(nextCandidate, true);
    } else {
      if (!candidate.applicant_uid && linkedInvitation?.candidate_id === nextCandidate.candidate_id) {
        await sbService.claimInvitedCandidateRecord(nextCandidate.candidate_id, currentUser.uid);
      }
      await sbService.updateCandidateByApplicant(nextCandidate);
    }

    setCandidates((prev) => upsertByKey(prev, nextCandidate, (c) => c.candidate_id));

    if (
      linkedInvitation &&
      linkedInvitation.status !== 'completed' &&
      (submitNow ||
        linkedInvitation.status === 'pending' ||
        !linkedInvitation.candidate_id ||
        !linkedInvitation.claimed_by_uid)
    ) {
      await sbService.claimInvitationByApplicant({
        invitationId: linkedInvitation.invitation_id,
        claimedByUid: currentUser.uid,
        candidateId: nextCandidate.candidate_id,
        status: submitNow ? 'completed' : 'claimed',
      });
      setInvitations((prev) =>
        prev.map((inv) =>
          inv.invitation_id === linkedInvitation.invitation_id
            ? {
                ...inv,
                status: submitNow ? 'completed' : 'claimed',
                claimed_by_uid: currentUser.uid,
                claimed_at: inv.claimed_at || now,
                candidate_id: nextCandidate.candidate_id,
                updated_at: now,
              }
            : inv
        )
      );
    }

    if (hasProfileDiff) {
      try {
        await sbService.updateOwnProfile(currentUser.uid, profileSyncUpdates);
        setCurrentUser(syncedUserProfile);
        setUsers((prev) => prev.map((u) => (u.uid === syncedUserProfile.uid ? syncedUserProfile : u)));
      } catch (profileSyncErr) {
        console.warn('Sinkronisasi data profil akun dari pendaftaran gagal:', profileSyncErr);
      }
    }

    try {
      await sbService.logAuditEvent({
        actorUid: currentUser.uid,
        actorName: syncedUserProfile.name || currentUser.name || 'Pengguna',
        action: submitNow ? 'KIRIM_PENDAFTARAN' : 'SIMPAN_DRAFT_PENDAFTARAN',
        targetType: 'candidates',
        targetId: nextCandidate.candidate_id,
        description: `${submitNow ? 'Mengirimkan pendaftaran' : 'Menyimpan draft'} calon penguji ${nextCandidate.name} (jalur: ${nextCandidate.registration_source}).`,
      });
    } catch (auditErr) {
      console.warn('Pencatatan log audit dilewati:', auditErr);
    }

    showToast(
      submitNow
        ? 'Berkas pendaftaran berhasil dikirim untuk verifikasi Admin.'
        : 'Draft pendaftaran berhasil disimpan.',
      'success',
      'Biodata profil akun, beranda, dan sidebar Anda otomatis disinkronkan.'
    );
  };

  const claimInvitation = async (inv: CandidateInvitation) => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    const now = new Date().toISOString();

    if (isDemoMode) {
      setInvitations((prev) =>
        prev.map((item) =>
          item.invitation_id === inv.invitation_id
            ? {
                ...item,
                status: 'claimed',
                claimed_by_uid: currentUser.uid,
                claimed_at: item.claimed_at || now,
                updated_at: now,
              }
            : item
        )
      );
      if (inv.candidate_id) {
        setCandidates((prev) =>
          prev.map((c) =>
            c.candidate_id === inv.candidate_id && !c.applicant_uid
              ? { ...c, applicant_uid: currentUser.uid, updated_at: now }
              : c
          )
        );
      }
      appendDemoAudit(
        'TERIMA_UNDANGAN',
        'candidate_invitations',
        inv.invitation_id,
        `Menerima undangan calon penguji (${inv.invitation_code}).`
      );
      showToast('Undangan diterima (DEMO)', 'success', 'Silakan lengkapi biodata dan dokumen Anda.');
      return;
    }

    await sbService.claimInvitationByApplicant({
      invitationId: inv.invitation_id,
      claimedByUid: currentUser.uid,
      candidateId: inv.candidate_id,
      status: 'claimed',
    });

    setInvitations((prev) =>
      prev.map((item) =>
        item.invitation_id === inv.invitation_id
          ? {
              ...item,
              status: 'claimed',
              claimed_by_uid: currentUser.uid,
              claimed_at: item.claimed_at || now,
              updated_at: now,
            }
          : item
      )
    );

    if (inv.candidate_id) {
      const existingPreReg = candidates.find((c) => c.candidate_id === inv.candidate_id);
      if (existingPreReg && !existingPreReg.applicant_uid) {
        await sbService.claimInvitedCandidateRecord(inv.candidate_id, currentUser.uid);
        setCandidates((prev) =>
          prev.map((c) =>
            c.candidate_id === inv.candidate_id
              ? { ...c, applicant_uid: currentUser.uid, updated_at: now }
              : c
          )
        );
      }
    }

    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'TERIMA_UNDANGAN',
      targetType: 'candidate_invitations',
      targetId: inv.invitation_id,
      description: `Menerima undangan calon penguji kode ${inv.invitation_code}.`,
    });

    showToast('Undangan berhasil diterima', 'success', 'Silakan lengkapi biodata dan dokumen pendukung Anda.');
  };

  const deleteCandidate = async (candidateId: string) => {
    const target = candidates.find((c) => c.candidate_id === candidateId);
    if (isDemoMode) {
      setCandidates((prev) => prev.filter((c) => c.candidate_id !== candidateId));
      setDocuments((prev) => prev.filter((d) => d.candidate_id !== candidateId));
      setEventCandidates((prev) => prev.filter((ec) => ec.candidate_id !== candidateId));
      appendDemoAudit(
        'HAPUS_CALON',
        'candidates',
        candidateId,
        `Menghapus calon penguji ${target?.name || candidateId}.`
      );
      showToast('Calon dihapus (DEMO)', 'success');
      return;
    }
    await sbService.removeCandidate(candidateId);
    setCandidates((prev) => prev.filter((c) => c.candidate_id !== candidateId));
    setDocuments((prev) => prev.filter((d) => d.candidate_id !== candidateId));
    setEventCandidates((prev) => prev.filter((ec) => ec.candidate_id !== candidateId));
    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: 'HAPUS_CALON',
        targetType: 'candidates',
        targetId: candidateId,
        description: `Menghapus data calon penguji ${target?.name || candidateId}.`,
      });
    }
    showToast('Data calon berhasil dihapus', 'success');
  };

  const saveDocument = async (
    docItem: CandidateDocument,
    isNew: boolean,
    isApplicantEdit = false
  ) => {
    if (isDemoMode) {
      setDocuments((prev) => upsertByKey(prev, docItem, (d) => d.document_id));
      appendDemoAudit(
        isNew ? 'UNGGAH_DOKUMEN' : 'VERIFIKASI_DOKUMEN',
        'candidate_documents',
        docItem.document_id,
        `Status dokumen ${docItem.document_type}: ${docItem.verification_status}.`
      );
      showToast('Status dokumen diperbarui (DEMO)', 'success');
      return;
    }
    await sbService.saveCandidateDocument(docItem, isNew, isApplicantEdit);
    setDocuments((prev) => upsertByKey(prev, docItem, (d) => d.document_id));
    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: isApplicantEdit || isNew ? 'UNGGAH_DOKUMEN' : 'VERIFIKASI_DOKUMEN',
        targetType: 'candidate_documents',
        targetId: docItem.document_id,
        description: `Dokumen ${docItem.document_type} berstatus ${docItem.verification_status}.`,
      });
    }
    showToast(
      isNew ? 'Dokumen berhasil diunggah' : 'Dokumen berhasil disimpan',
      'success',
      docItem.file_name
    );
  };

  const uploadApplicantDocument = async (
    candidateId: string,
    docType: string,
    file: File,
    onProgress?: (info: sbService.UploadProgressInfo) => void
  ) => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    sbService.validateCandidateUploadFile(file, 'candidate_documents');
    const now = new Date().toISOString();

    let docUrl = '';
    if (isDemoMode) {
      onProgress?.({ percent: 25, label: 'Memvalidasi berkas...' });
      await new Promise((r) => window.setTimeout(r, 150));
      onProgress?.({ percent: 65, label: 'Memproses pratinjau berkas (DEMO)...' });
      try {
        docUrl = await sbService.prepareDirectDocumentUrl(file);
      } catch {
        docUrl = `https://example.invalid/demo/${encodeURIComponent(file.name)}`;
      }
      onProgress?.({ percent: 90, label: 'Menyimpan dokumen (DEMO)...' });
    } else {
      docUrl = await sbService.uploadCandidateFile(
        candidateId,
        file,
        'candidate_documents',
        onProgress
      );
      onProgress?.({ percent: 94, label: 'Menyimpan metadata dokumen ke database...' });
    }

    const newDoc: CandidateDocument = {
      document_id: generateSafeId('doc'),
      candidate_id: candidateId,
      applicant_uid: currentUser.uid,
      document_type: docType,
      file_name: file.name,
      file_url: docUrl,
      verification_status: 'menunggu',
      verification_notes: 'Menunggu pemeriksaan tim verifikator.',
      created_at: now,
    };

    await saveDocument(newDoc, true);
    onProgress?.({ percent: 100, label: 'Dokumen berhasil diunggah!' });
  };

  const deleteApplicantDocument = async (documentId: string) => {
    if (isDemoMode) {
      setDocuments((prev) => prev.filter((d) => d.document_id !== documentId));
      showToast('Dokumen dihapus (DEMO)', 'success');
      return;
    }
    await sbService.removeCandidateDocument(documentId);
    setDocuments((prev) => prev.filter((d) => d.document_id !== documentId));
    showToast('Dokumen berhasil dihapus', 'success');
  };

  const createInvitation = async (params: {
    invited_email: string;
    invited_name: string;
    candidate_type: CandidateInvitation['candidate_type'];
    institution: string;
    faculty: string;
    study_program: string;
    nidn_or_nuptk?: string;
    phone?: string;
    notes?: string;
    preRegisterCandidate?: boolean;
  }): Promise<CandidateInvitation> => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    const now = new Date().toISOString();
    const invitationId = generateSafeId('inv');
    const code = generateInvitationCode();
    let candidateId: string | undefined;

    if (params.preRegisterCandidate) {
      candidateId = generateSafeId('cand');
      const preCandidate: Candidate = {
        candidate_id: candidateId,
        name: params.invited_name.trim(),
        academic_title: '',
        photo_url: '',
        candidate_type: params.candidate_type,
        institution: params.institution.trim(),
        faculty: params.faculty.trim(),
        study_program: params.study_program.trim(),
        academic_rank: params.candidate_type === 'dosen' ? 'Lektor' : 'Guru Madya',
        education: 'S2',
        nidn_or_nuptk: params.nidn_or_nuptk?.trim() || '',
        email: params.invited_email.trim().toLowerCase(),
        phone: params.phone?.trim() || '',
        expertise: '',
        teaching_experience: 5,
        mentor_experience: 1,
        ppg_involvement: true,
        certification: '',
        linearity: true,
        registration_source: 'undangan',
        invitation_id: invitationId,
        eligibility_status: 'draft',
        verification_notes: 'Didaftarkan melalui undangan Admin; menunggu calon melengkapi data dan dokumen.',
        checklist: {
          wni: true,
          aktif_ppg: true,
          izin_pimpinan: false,
          pakta_integritas: false,
          identitas_pendidik: Boolean(params.nidn_or_nuptk?.trim()),
          pendidikan_minimal: true,
          jabatan_atau_pengalaman_pamong: true,
          sertifikat_pendidik_linier: false,
          pengalaman_mengajar_5th: true,
          melek_digital: true,
          internet_stabil: true,
        },
        created_at: now,
        updated_at: now,
      };
      if (isDemoMode) {
        setCandidates((prev) => upsertByKey(prev, preCandidate, (c) => c.candidate_id));
      } else {
        await sbService.saveCandidate(preCandidate, true);
        setCandidates((prev) => upsertByKey(prev, preCandidate, (c) => c.candidate_id));
      }
    }

    const inv: CandidateInvitation = {
      invitation_id: invitationId,
      invitation_code: code,
      invited_email: params.invited_email.trim().toLowerCase(),
      invited_name: params.invited_name.trim(),
      candidate_type: params.candidate_type,
      institution: params.institution.trim(),
      faculty: params.faculty.trim(),
      study_program: params.study_program.trim(),
      nidn_or_nuptk: params.nidn_or_nuptk?.trim() || undefined,
      phone: params.phone?.trim() || undefined,
      candidate_id: candidateId,
      status: 'pending',
      invited_by: currentUser.uid,
      notes: params.notes?.trim() || undefined,
      created_at: now,
      updated_at: now,
    };

    if (isDemoMode) {
      setInvitations((prev) => upsertByKey(prev, inv, (i) => i.invitation_id));
      appendDemoAudit(
        'KIRIM_UNDANGAN',
        'candidate_invitations',
        inv.invitation_id,
        `Menerbitkan undangan calon penguji untuk ${inv.invited_name} (${inv.invited_email}).`
      );
      showToast('Undangan calon penguji dibuat (DEMO)', 'success', `Kode undangan: ${inv.invitation_code}`);
      return inv;
    }

    await sbService.saveInvitation(inv, true);
    setInvitations((prev) => upsertByKey(prev, inv, (i) => i.invitation_id));
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'KIRIM_UNDANGAN',
      targetType: 'candidate_invitations',
      targetId: inv.invitation_id,
      description: `Menerbitkan undangan calon penguji ${inv.invited_name} (${inv.invited_email}) dengan kode ${inv.invitation_code}.`,
    });
    showToast('Undangan calon penguji berhasil diterbitkan', 'success', `Kode: ${inv.invitation_code}`);
    return inv;
  };

  const revokeInvitation = async (invitationId: string) => {
    const target = invitations.find((i) => i.invitation_id === invitationId);
    if (!target || !currentUser) return;
    const updated: CandidateInvitation = {
      ...target,
      status: 'revoked',
      updated_at: new Date().toISOString(),
    };
    if (isDemoMode) {
      setInvitations((prev) => prev.map((i) => (i.invitation_id === invitationId ? updated : i)));
      appendDemoAudit('BATALKAN_UNDANGAN', 'candidate_invitations', invitationId, `Membatalkan undangan untuk ${target.invited_name}.`);
      showToast('Undangan dibatalkan (DEMO)', 'info');
      return;
    }
    await sbService.saveInvitation(updated, false);
    setInvitations((prev) => prev.map((i) => (i.invitation_id === invitationId ? updated : i)));
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'BATALKAN_UNDANGAN',
      targetType: 'candidate_invitations',
      targetId: invitationId,
      description: `Membatalkan undangan calon penguji ${target.invited_name} (${target.invited_email}).`,
    });
    showToast('Undangan berhasil dibatalkan', 'info');
  };

  const deleteInvitation = async (
    invitationId: string,
    options?: { deleteLinkedCandidate?: boolean }
  ) => {
    const target = invitations.find((i) => i.invitation_id === invitationId);
    if (!currentUser) return;
    const linkedCand = options?.deleteLinkedCandidate
      ? candidates.find(
          (c) =>
            (target?.candidate_id && c.candidate_id === target.candidate_id) ||
            c.invitation_id === invitationId
        )
      : undefined;

    if (isDemoMode) {
      setInvitations((prev) => prev.filter((i) => i.invitation_id !== invitationId));
      if (linkedCand) {
        setCandidates((prev) => prev.filter((c) => c.candidate_id !== linkedCand.candidate_id));
        setDocuments((prev) => prev.filter((d) => d.candidate_id !== linkedCand.candidate_id));
        setEventCandidates((prev) => prev.filter((ec) => ec.candidate_id !== linkedCand.candidate_id));
      }
      appendDemoAudit(
        'HAPUS_UNDANGAN',
        'candidate_invitations',
        invitationId,
        `Menghapus undangan untuk ${target?.invited_name || invitationId}${linkedCand ? ' beserta data praregistrasi calon terkait' : ''}.`
      );
      showToast('Undangan dihapus (DEMO)', 'success');
      return;
    }

    await sbService.removeInvitation(invitationId);
    if (linkedCand) {
      await sbService.removeCandidate(linkedCand.candidate_id);
      setCandidates((prev) => prev.filter((c) => c.candidate_id !== linkedCand.candidate_id));
      setDocuments((prev) => prev.filter((d) => d.candidate_id !== linkedCand.candidate_id));
      setEventCandidates((prev) => prev.filter((ec) => ec.candidate_id !== linkedCand.candidate_id));
    }
    setInvitations((prev) => prev.filter((i) => i.invitation_id !== invitationId));
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'HAPUS_UNDANGAN',
      targetType: 'candidate_invitations',
      targetId: invitationId,
      description: `Menghapus data undangan calon penguji ${target?.invited_name || invitationId} (${target?.invited_email || '-'})${linkedCand ? ' beserta data calon terkait' : ''}.`,
    });
    showToast(
      'Data undangan berhasil dihapus',
      'success',
      linkedCand
        ? 'Data praregistrasi calon penguji terkait ikut dihapus.'
        : 'Data calon penguji (bila sudah ada) tetap dipertahankan.'
    );
  };

  const importInvitationsBatch = async (rows: ImportedInvitationRow[]): Promise<number> => {
    if (!currentUser) return 0;
    const activeEmails = new Set(
      invitations.filter((i) => i.status !== 'revoked').map((i) => i.invited_email.toLowerCase())
    );
    let count = 0;
    for (const r of rows) {
      const email = r.invited_email.trim().toLowerCase();
      if (!email || activeEmails.has(email)) continue;
      activeEmails.add(email);
      await createInvitation({
        invited_email: email,
        invited_name: r.invited_name,
        candidate_type: r.candidate_type,
        institution: r.institution,
        faculty: r.faculty,
        study_program: r.study_program,
        nidn_or_nuptk: r.nidn_or_nuptk,
        phone: r.phone,
        notes: r.notes,
        preRegisterCandidate: true,
      });
      count += 1;
    }
    return count;
  };

  const saveEvent = async (
    evt: VotingEvent,
    isNew: boolean,
    candidateIds?: string[],
    voterUids?: string[]
  ) => {
    const updateLocalEventLinks = () => {
      if (candidateIds) {
        setEventCandidates((prev) => {
          const others = prev.filter((ec) => ec.event_id !== evt.event_id);
          const nextLinks: EventCandidate[] = candidateIds.map((cid) => ({
            event_id: evt.event_id,
            candidate_id: cid,
            candidate_type: candidates.find((c) => c.candidate_id === cid)?.candidate_type,
            added_at: new Date().toISOString(),
          }));
          return [...others, ...nextLinks];
        });
      }
      if (voterUids) {
        setEventVoters((prev) => {
          const existingMap = new Map(
            prev.filter((v) => v.event_id === evt.event_id).map((v) => [v.voter_uid, v])
          );
          const others = prev.filter((v) => v.event_id !== evt.event_id);
          const nextVoters: EventVoter[] = voterUids.map((uid) => {
            const old = existingMap.get(uid);
            return (
              old || {
                event_id: evt.event_id,
                voter_uid: uid,
                eligibility_status: 'eligible',
                participation_status: 'belum',
              }
            );
          });
          return [...others, ...nextVoters];
        });
      }
    };

    if (isDemoMode) {
      setEvents((prev) => upsertByKey(prev, evt, (e) => e.event_id));
      updateLocalEventLinks();
      appendDemoAudit(
        isNew ? 'BUAT_GELOMBANG' : 'UBAH_GELOMBANG',
        'voting_events',
        evt.event_id,
        `${isNew ? 'Membuat' : 'Memperbarui'} gelombang ${evt.event_name} (status: ${evt.status}).`
      );
      showToast(isNew ? 'Gelombang pendaftaran dibuat (DEMO)' : 'Gelombang pendaftaran diperbarui (DEMO)', 'success');
      return;
    }

    const mappedCandidates = candidateIds?.map((cid) => ({
      candidate_id: cid,
      candidate_type: candidates.find((c) => c.candidate_id === cid)?.candidate_type || ('dosen' as const),
    }));
    await sbService.saveVotingEvent(evt, isNew, mappedCandidates, voterUids);
    setEvents((prev) => upsertByKey(prev, evt, (e) => e.event_id));
    updateLocalEventLinks();

    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: isNew ? 'BUAT_GELOMBANG' : 'UBAH_GELOMBANG',
        targetType: 'voting_events',
        targetId: evt.event_id,
        description: `${isNew ? 'Membuat' : 'Memperbarui'} gelombang ${evt.event_name} (status: ${evt.status}).`,
      });
    }
    showToast(isNew ? 'Gelombang berhasil dibuat' : 'Gelombang berhasil diperbarui', 'success');
  };

  const deleteEvent = async (eventId: string) => {
    const target = events.find((e) => e.event_id === eventId);
    if (!currentUser) return;
    if (isDemoMode) {
      setEvents((prev) => prev.filter((e) => e.event_id !== eventId));
      setEventCandidates((prev) => prev.filter((ec) => ec.event_id !== eventId));
      setEventVoters((prev) => prev.filter((ev) => ev.event_id !== eventId));
      appendDemoAudit(
        'HAPUS_GELOMBANG',
        'voting_events',
        eventId,
        `Menghapus gelombang pendaftaran ${target?.event_name || eventId}.`
      );
      showToast('Gelombang pendaftaran dihapus (DEMO)', 'success');
      return;
    }
    await sbService.removeVotingEvent(eventId);
    setEvents((prev) => prev.filter((e) => e.event_id !== eventId));
    setEventCandidates((prev) => prev.filter((ec) => ec.event_id !== eventId));
    setEventVoters((prev) => prev.filter((ev) => ev.event_id !== eventId));
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'HAPUS_GELOMBANG',
      targetType: 'voting_events',
      targetId: eventId,
      description: `Menghapus gelombang pendaftaran ${target?.event_name || eventId}.`,
    });
    showToast('Gelombang pendaftaran berhasil dihapus', 'success');
  };

  const submitRecommendation = async (
    eventId: string,
    selectedCandidateIds: string[]
  ): Promise<VoterParticipation> => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');

    if (isDemoMode) {
      const evt = events.find((e) => e.event_id === eventId);
      if (!evt || evt.status !== 'sedang_berlangsung') {
        throw new Error('Gelombang tidak aktif.');
      }
      if (selectedCandidateIds.length < 1 || selectedCandidateIds.length > evt.max_selections) {
        throw new Error(`Pilih antara 1 hingga ${evt.max_selections} calon penguji.`);
      }
      const already = participations.some(
        (p) => p.event_id === eventId && p.voter_uid === currentUser.uid
      );
      if (already) {
        throw new Error('Anda sudah mengirimkan rekomendasi pada gelombang ini.');
      }

      const receiptId = `REC-DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const newPart: VoterParticipation = {
        participation_id: `${eventId}_${currentUser.uid}`,
        event_id: eventId,
        voter_uid: currentUser.uid,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
        receipt_id: receiptId,
      };
      const newBallot: Ballot = {
        ballot_id: generateSafeId('ballot'),
        event_id: eventId,
        selected_candidate_ids: selectedCandidateIds,
        submitted_at: new Date().toISOString(),
      };
      setParticipations((prev) => [...prev, newPart]);
      setBallots((prev) => [...prev, newBallot]);
      setEventVoters((prev) =>
        prev.map((ev) =>
          ev.event_id === eventId && ev.voter_uid === currentUser.uid
            ? { ...ev, participation_status: 'sudah' }
            : ev
        )
      );
      appendDemoAudit(
        'KIRIM_PARTISIPASI',
        'voter_participation',
        eventId,
        'Pemilih menyelesaikan pengiriman rekomendasi.'
      );
      showToast('Rekomendasi berhasil dikirim (DEMO)', 'success', `Nomor bukti: ${receiptId}`);
      return newPart;
    }

    const result = await sbService.submitRecommendationAtomic({
      eventId,
      voterUid: currentUser.uid,
      voterName: currentUser.name,
      selectedCandidateIds,
    });
    setParticipations((prev) => [...prev, result]);
    setEventVoters((prev) =>
      prev.map((ev) =>
        ev.event_id === eventId && ev.voter_uid === currentUser.uid
          ? { ...ev, participation_status: 'sudah' }
          : ev
      )
    );
    void bootstrapLiveData(true);
    showToast('Rekomendasi berhasil dikirim', 'success', `Nomor bukti: ${result.receipt_id}`);
    return result;
  };

  const publishTallies = async (eventId: string) => {
    if (!currentUser) return;
    const eventBallots = ballots.filter((b) => b.event_id === eventId);
    const linkedCandIds = eventCandidates
      .filter((ec) => ec.event_id === eventId)
      .map((ec) => ec.candidate_id);
    const computed = computeCandidateRankings(candidates, eventBallots, linkedCandIds);
    const counts: Record<string, number> = {};
    computed.rows.forEach((r) => {
      counts[r.candidate.candidate_id] = r.votes;
    });
    const tally: EventTally = {
      event_id: eventId,
      total_ballots: computed.totalBallots,
      total_selections: computed.totalSelections,
      candidate_counts: counts,
      is_published: true,
      published_at: new Date().toISOString(),
      published_by: currentUser.uid,
    };

    if (isDemoMode) {
      setTallies((prev) => [
        ...prev.filter((t) => t.event_id !== eventId),
        tally,
      ]);
      appendDemoAudit('PUBLIKASI_HASIL', 'event_tallies', eventId, 'Memublikasikan rekapitulasi hasil.');
      showToast('Rekapitulasi hasil dipublikasikan (DEMO)', 'success');
      return;
    }

    await sbService.publishEventTally(tally);
    setTallies((prev) => [
      ...prev.filter((t) => t.event_id !== eventId),
      tally,
    ]);
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'PUBLIKASI_HASIL',
      targetType: 'event_tallies',
      targetId: eventId,
      description: 'Memublikasikan rekapitulasi hasil seleksi calon penguji.',
    });
    showToast('Rekapitulasi hasil berhasil dipublikasikan', 'success');
  };

  const saveAnnouncement = async (ann: Announcement, isNew: boolean) => {
    if (isDemoMode) {
      setAnnouncements((prev) => upsertByKey(prev, ann, (a) => a.announcement_id));
      showToast('Pengumuman disimpan (DEMO)', 'success');
      return;
    }
    await sbService.saveAnnouncement(ann, isNew);
    setAnnouncements((prev) => upsertByKey(prev, ann, (a) => a.announcement_id));
    showToast('Pengumuman berhasil disimpan', 'success');
  };

  const deleteAnnouncement = async (announcementId: string) => {
    const target = announcements.find((a) => a.announcement_id === announcementId);
    if (isDemoMode) {
      setAnnouncements((prev) => prev.filter((a) => a.announcement_id !== announcementId));
      appendDemoAudit(
        'HAPUS_PENGUMUMAN',
        'announcements',
        announcementId,
        `Menghapus pengumuman ${target?.title || announcementId}.`
      );
      showToast('Pengumuman dihapus (DEMO)', 'success');
      return;
    }
    await sbService.removeAnnouncement(announcementId);
    setAnnouncements((prev) => prev.filter((a) => a.announcement_id !== announcementId));
    if (currentUser) {
      await safeLogAuditEvent({
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        action: 'HAPUS_PENGUMUMAN',
        targetType: 'announcements',
        targetId: announcementId,
        description: `Menghapus pengumuman ${target?.title || announcementId}.`,
      });
    }
    showToast('Pengumuman berhasil dihapus', 'success');
  };

  const sendNotification = async (
    notif: Omit<AppNotification, 'notification_id' | 'created_at' | 'is_read'>
  ) => {
    const id = generateSafeId('notif');
    const createdNotif: AppNotification = {
      ...notif,
      notification_id: id,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    if (isDemoMode) {
      setNotifications((prev) => [createdNotif, ...prev]);
      showToast('Notifikasi dikirim (DEMO)', 'success');
      return;
    }
    await sbService.createNotification({ ...notif, notification_id: id, is_read: false });
    setNotifications((prev) => [createdNotif, ...prev]);
    showToast('Notifikasi berhasil dikirim', 'success');
  };

  const markNotificationAsRead = async (notificationId: string) => {
    if (isDemoMode) {
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === notificationId ? { ...n, is_read: true } : n))
      );
      return;
    }
    await sbService.markNotificationRead(notificationId);
    setNotifications((prev) =>
      prev.map((n) => (n.notification_id === notificationId ? { ...n, is_read: true } : n))
    );
  };

  const saveSettings = async (nextSettings: SystemSettings) => {
    if (!currentUser) return;
    if (isDemoMode) {
      setSettings(nextSettings);
      appendDemoAudit(
        'UBAH_MEKANISME_PENDAFTARAN',
        'system_settings',
        'app_config',
        `Mengubah konfigurasi sistem (mekanisme: ${nextSettings.registration_mode}, pendaftaran dibuka: ${nextSettings.registration_open ? 'Ya' : 'Tidak'}).`
      );
      showToast('Pengaturan sistem disimpan (DEMO)', 'success');
      return;
    }
    await sbService.saveSystemSettings(nextSettings);
    setSettings(nextSettings);
    writeCachedLiveSettings(nextSettings);
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'UBAH_MEKANISME_PENDAFTARAN',
      targetType: 'system_settings',
      targetId: 'app_config',
      description: `Memperbarui konfigurasi sistem (mekanisme: ${nextSettings.registration_mode}, dibuka: ${nextSettings.registration_open ? 'Ya' : 'Tidak'}).`,
    });
    showToast('Pengaturan sistem berhasil disimpan', 'success');
  };

  const recordExportAudit = async (reportTitle: string, format: string) => {
    if (!currentUser) return;
    const desc = `Mengekspor laporan "${reportTitle}" dalam format ${format.toUpperCase()}.`;
    if (isDemoMode) {
      appendDemoAudit('EKSPOR_LAPORAN', 'reports', format, desc);
      return;
    }
    await safeLogAuditEvent({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      action: 'EKSPOR_LAPORAN',
      targetType: 'reports',
      targetId: format,
      description: desc,
    });
  };

  return (
    <AppDataContext.Provider
      value={{
        authReady,
        isDemoMode,
        isBackendConnected,
        authUser,
        pendingVerificationEmail,
        currentUser,
        pendingActivation,
        emailVerificationRequired,
        users,
        candidates,
        documents,
        invitations,
        events,
        eventCandidates,
        eventVoters,
        participations,
        ballots,
        tallies,
        auditLogs,
        announcements,
        notifications,
        settings,
        dataLoading,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        sendResetPassword,
        enterDemoMode,
        switchDemoRole,
        resetDemoData,
        logout,
        saveUser,
        deleteUser,
        updateMyProfile,
        uploadMyProfilePhoto,
        importVotersBatch,
        importCandidatesBatch,
        saveCandidate,
        submitMyApplication,
        deleteCandidate,
        saveDocument,
        uploadApplicantDocument,
        deleteApplicantDocument,
        createInvitation,
        revokeInvitation,
        deleteInvitation,
        importInvitationsBatch,
        claimInvitation,
        saveEvent,
        deleteEvent,
        submitRecommendation,
        publishTallies,
        saveAnnouncement,
        deleteAnnouncement,
        sendNotification,
        markNotificationAsRead,
        saveSettings,
        recordExportAudit,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData harus digunakan di dalam AppDataProvider');
  return ctx;
}
