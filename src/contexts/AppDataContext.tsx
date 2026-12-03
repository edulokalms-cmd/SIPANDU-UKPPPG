import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore';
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
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../services/firebase';
import * as fsService from '../services/firestoreService';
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
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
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

function mapCandidateDoc(x: Record<string, unknown>): Candidate {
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

function mapInvitationDoc(x: Record<string, unknown>): CandidateInvitation {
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

const BOOTSTRAPPED_ADMIN_EMAIL = 'edulokalms@gmail.com';
const LIVE_SETTINGS_CACHE_KEY = 'sipandu_ukin_live_settings_v1';

function readCachedLiveSettings(): SystemSettings {
  if (typeof window === 'undefined') return DEFAULT_SYSTEM_SETTINGS;
  try {
    const raw = window.localStorage.getItem(LIVE_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SYSTEM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SystemSettings>;
    return {
      ...DEFAULT_SYSTEM_SETTINGS,
      ...fsService.normalizeOfficialBranding(parsed),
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
  isFirebaseConnected: boolean;
  firebaseUser: FirebaseUser | null;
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
    onProgress?: (info: fsService.UploadProgressInfo) => void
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
    onProgress?: (info: fsService.UploadProgressInfo) => void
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
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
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
        ...fsService.normalizeOfficialBranding(snapshot.settings || {}),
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

  useEffect(() => {
    let active = true;
    testConnection().then((ok) => {
      if (active) setIsFirebaseConnected(ok);
    });

    if (initialDemoSession?.active) {
      loadSavedDemoSnapshot().then((saved) => {
        if (!active) return;
        const snapshot = saved || buildDefaultDemoSnapshot();
        applyDemoSnapshot(snapshot, initialDemoSession.role, initialDemoSession.uid);
      });
    } else {
      fsService.fetchAppConfig().then((cfg) => {
        if (active && cfg && !readDemoSessionMeta()?.active) {
          setSettings((prev) => {
            const next = { ...prev, ...cfg };
            writeCachedLiveSettings(next);
            return next;
          });
        }
      });
    }

    return () => {
      active = false;
    };
  }, [initialDemoSession, applyDemoSnapshot, buildDefaultDemoSnapshot]);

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

  // Auth listener for Live Firebase Mode
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (isDemoMode) return;
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        setPendingActivation(false);
        setEmailVerificationRequired(false);
        setAuthReady(true);
        return;
      }

      if (!fbUser.emailVerified && fbUser.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
        setEmailVerificationRequired(true);
        setPendingActivation(false);
        setCurrentUser(null);
        setAuthReady(true);
        setDataLoading(false);
        return;
      }
      setEmailVerificationRequired(false);

      setDataLoading(true);
      try {
        const appCfg = await fsService.fetchAppConfig();
        if (appCfg) {
          setSettings((prev) => ({ ...prev, ...appCfg }));
        }

        let profile = await fsService.fetchUserProfile(fbUser.uid);
        const isBootstrap =
          fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && fbUser.emailVerified;

        if (!profile) {
          const registrationOpen = appCfg?.registration_open ?? true;
          if (!isBootstrap && !registrationOpen) {
            setCurrentUser({
              uid: fbUser.uid,
              name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Calon Penguji',
              email: fbUser.email || '',
              employee_id: '',
              institution: 'Universitas Hamzanwadi',
              faculty: 'Fakultas Ilmu Pendidikan',
              study_program: 'Pendidikan Profesi Guru (PPG)',
              position: 'Calon Penguji',
              phone: '',
              photo_url: fbUser.photoURL || '',
              role: 'calon_penguji',
              is_active: false,
              created_at: new Date().toISOString(),
            });
            setPendingActivation(true);
            setAuthReady(true);
            setDataLoading(false);
            return;
          }

          const initialProfile: Omit<UserProfile, 'created_at'> = {
            uid: fbUser.uid,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Calon Penguji Baru',
            email: fbUser.email || '',
            employee_id: '',
            institution: 'Universitas Hamzanwadi',
            faculty: 'Fakultas Ilmu Pendidikan',
            study_program: 'Pendidikan Profesi Guru (PPG)',
            position: isBootstrap ? 'Super Admin LPTK PPG' : 'Dosen / Guru Pamong',
            phone: '',
            photo_url: fbUser.photoURL || '',
            role: isBootstrap ? 'super_admin' : 'calon_penguji',
            is_active: true,
          };
          await fsService.upsertUserProfile(initialProfile, true);
          profile = {
            ...initialProfile,
            created_at: new Date().toISOString(),
          };
        }

        if (!profile.is_active && !isBootstrap) {
          setCurrentUser(profile);
          setPendingActivation(true);
          setAuthReady(true);
          setDataLoading(false);
          return;
        }

        setCurrentUser(profile);
        setPendingActivation(false);
        setAuthReady(true);
      } catch (err) {
        console.error('Gagal memuat profil pengguna Firebase:', err);
        showToast(
          'Gagal menyiapkan profil akun',
          'error',
          err instanceof Error ? err.message : 'Periksa koneksi atau hak akses akun Anda.'
        );
        setAuthReady(true);
      } finally {
        setDataLoading(false);
      }
    });
    return () => unsub();
  }, [isDemoMode]);

  // Realtime Firestore listeners when authenticated and active in Live Mode
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !currentUser || pendingActivation || emailVerificationRequired) {
      return;
    }
    setDataLoading(true);

    const unsubscribers: (() => void)[] = [];
    const role = currentUser.role;
    const isAdmin = role === 'super_admin' || role === 'admin';
    const isAdminOrPimpinan = isAdmin || role === 'pimpinan';

    // System Settings
    unsubscribers.push(
      onSnapshot(
        doc(db, 'system_settings', 'app_config'),
        (snap) => {
          if (snap.exists()) {
            const normalized = fsService.normalizeOfficialBranding(
              snap.data() as Partial<SystemSettings>
            );
            const next = { ...DEFAULT_SYSTEM_SETTINGS, ...normalized };
            setSettings(next);
            writeCachedLiveSettings(next);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'system_settings/app_config')
      )
    );

    // Realtime self profile listener so Profile changes reflect immediately everywhere
    unsubscribers.push(
      onSnapshot(
        doc(db, 'users', currentUser.uid),
        (snap) => {
          if (snap.exists()) {
            const x = snap.data();
            const liveProfile: UserProfile = {
              uid: x.uid,
              name: x.name,
              email: x.email,
              employee_id: x.employee_id || '',
              institution: x.institution || 'Universitas Hamzanwadi',
              faculty: x.faculty || '',
              study_program: x.study_program || '',
              position: x.position || '',
              phone: x.phone || '',
              photo_url: x.photo_url || '',
              role: x.role,
              is_active: Boolean(x.is_active),
              created_at: tsToIso(x.created_at),
            };
            setCurrentUser(liveProfile);
            if (!isAdminOrPimpinan) {
              setUsers([liveProfile]);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${currentUser.uid}`)
      )
    );

    // Users list
    if (isAdminOrPimpinan) {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            setUsers(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  uid: x.uid,
                  name: x.name,
                  email: x.email,
                  employee_id: x.employee_id || '',
                  institution: x.institution || 'Universitas Hamzanwadi',
                  faculty: x.faculty || '',
                  study_program: x.study_program || '',
                  position: x.position || '',
                  phone: x.phone || '',
                  photo_url: x.photo_url || '',
                  role: x.role,
                  is_active: Boolean(x.is_active),
                  created_at: tsToIso(x.created_at),
                };
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    } else {
      setUsers([currentUser]);
    }

    // Candidates (Admin/Pimpinan see all; Calon Penguji & Pemilih see eligible + own registration + invited doc)
    const invitedCandidateUnsubs = new Map<string, () => void>();
    if (isAdminOrPimpinan) {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'candidates'),
          (snap) => {
            setCandidates(snap.docs.map((d) => mapCandidateDoc(d.data() as Record<string, unknown>)));
            setDataLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'candidates')
        )
      );
    } else {
      const eligibleMap = new Map<string, Candidate>();
      const ownMap = new Map<string, Candidate>();
      const invitedDocMap = new Map<string, Candidate>();

      const syncMergedCandidates = () => {
        const merged = new Map<string, Candidate>();
        eligibleMap.forEach((v, k) => merged.set(k, v));
        invitedDocMap.forEach((v, k) => merged.set(k, v));
        ownMap.forEach((v, k) => merged.set(k, v));
        setCandidates(Array.from(merged.values()));
        setDataLoading(false);
      };

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'candidates'), where('eligibility_status', '==', 'memenuhi_syarat')),
          (snap) => {
            eligibleMap.clear();
            snap.docs.forEach((d) => {
              const c = mapCandidateDoc(d.data() as Record<string, unknown>);
              eligibleMap.set(c.candidate_id, c);
            });
            syncMergedCandidates();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'candidates')
        )
      );

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'candidates'), where('applicant_uid', '==', currentUser.uid)),
          (snap) => {
            ownMap.clear();
            snap.docs.forEach((d) => {
              const c = mapCandidateDoc(d.data() as Record<string, unknown>);
              ownMap.set(c.candidate_id, c);
            });
            syncMergedCandidates();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'candidates')
        )
      );

      // Watch invitations linked to this user's email or uid
      const emailInvMap = new Map<string, CandidateInvitation>();
      const uidInvMap = new Map<string, CandidateInvitation>();

      const syncInvitationsAndLinkedCands = () => {
        const mergedInv = new Map<string, CandidateInvitation>();
        emailInvMap.forEach((v, k) => mergedInv.set(k, v));
        uidInvMap.forEach((v, k) => mergedInv.set(k, v));
        const list = Array.from(mergedInv.values());
        setInvitations(list);

        const neededIds = new Set(list.map((i) => i.candidate_id).filter(Boolean) as string[]);
        invitedCandidateUnsubs.forEach((unsubFn, cid) => {
          if (!neededIds.has(cid)) {
            unsubFn();
            invitedCandidateUnsubs.delete(cid);
            invitedDocMap.delete(cid);
          }
        });
        neededIds.forEach((cid) => {
          if (!invitedCandidateUnsubs.has(cid)) {
            const uFn = onSnapshot(
              doc(db, 'candidates', cid),
              (snap) => {
                if (snap.exists()) {
                  invitedDocMap.set(cid, mapCandidateDoc(snap.data() as Record<string, unknown>));
                } else {
                  invitedDocMap.delete(cid);
                }
                syncMergedCandidates();
              },
              () => {
                // Ignore if candidate doc is inaccessible
              }
            );
            invitedCandidateUnsubs.set(cid, uFn);
          }
        });
        syncMergedCandidates();
      };

      if (firebaseUser.email) {
        unsubscribers.push(
          onSnapshot(
            query(
              collection(db, 'candidate_invitations'),
              where('invited_email', '==', firebaseUser.email.toLowerCase())
            ),
            (snap) => {
              emailInvMap.clear();
              snap.docs.forEach((d) => {
                const inv = mapInvitationDoc(d.data() as Record<string, unknown>);
                emailInvMap.set(inv.invitation_id, inv);
              });
              syncInvitationsAndLinkedCands();
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'candidate_invitations')
          )
        );
      }

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'candidate_invitations'), where('claimed_by_uid', '==', currentUser.uid)),
          (snap) => {
            uidInvMap.clear();
            snap.docs.forEach((d) => {
              const inv = mapInvitationDoc(d.data() as Record<string, unknown>);
              uidInvMap.set(inv.invitation_id, inv);
            });
            syncInvitationsAndLinkedCands();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'candidate_invitations')
        )
      );
    }

    // Invitations listener for Admin & Pimpinan
    if (isAdminOrPimpinan) {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'candidate_invitations'),
          (snap) => {
            setInvitations(
              snap.docs.map((d) => mapInvitationDoc(d.data() as Record<string, unknown>))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'candidate_invitations')
        )
      );
    }

    // Candidate Documents (Admins see all; Calon Penguji sees own uploaded documents)
    const docsQuery = isAdmin
      ? collection(db, 'candidate_documents')
      : query(collection(db, 'candidate_documents'), where('applicant_uid', '==', currentUser.uid));
    unsubscribers.push(
      onSnapshot(
        docsQuery,
        (snap) => {
          setDocuments(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                document_id: x.document_id,
                candidate_id: x.candidate_id,
                applicant_uid: x.applicant_uid,
                document_type: x.document_type,
                file_name: x.file_name || '',
                file_url: x.file_url,
                verification_status: x.verification_status,
                verification_notes: x.verification_notes || '',
                verified_by: x.verified_by,
                verified_at: x.verified_at ? tsToIso(x.verified_at) : undefined,
                created_at: tsToIso(x.created_at),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'candidate_documents')
      )
    );

    // Voting Events / Gelombang Pendaftaran
    const evtQuery = isAdminOrPimpinan
      ? collection(db, 'voting_events')
      : query(collection(db, 'voting_events'), where('status', '!=', 'draft'));
    unsubscribers.push(
      onSnapshot(
        evtQuery,
        (snap) => {
          setEvents(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                event_id: x.event_id,
                event_number: x.event_number || '',
                event_name: x.event_name,
                description: x.description || '',
                period_label: x.period_label || '',
                start_date: tsToIso(x.start_date),
                end_date: tsToIso(x.end_date),
                max_selections: Number(x.max_selections) || 1,
                candidate_mode: x.candidate_mode || 'pisah',
                status: x.status,
                show_results: Boolean(x.show_results),
                voting_rules: x.voting_rules || '',
                created_by: x.created_by,
                created_at: tsToIso(x.created_at),
                updated_at: x.updated_at ? tsToIso(x.updated_at) : undefined,
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'voting_events')
      )
    );

    // Event Candidates
    unsubscribers.push(
      onSnapshot(
        collection(db, 'event_candidates'),
        (snap) => {
          setEventCandidates(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                event_id: x.event_id,
                candidate_id: x.candidate_id,
                candidate_type: x.candidate_type,
                added_at: tsToIso(x.added_at),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'event_candidates')
      )
    );

    // Event Voters
    const evVoterQuery = isAdminOrPimpinan
      ? collection(db, 'event_voters')
      : query(collection(db, 'event_voters'), where('voter_uid', '==', currentUser.uid));
    unsubscribers.push(
      onSnapshot(
        evVoterQuery,
        (snap) => {
          setEventVoters(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                event_id: x.event_id,
                voter_uid: x.voter_uid,
                eligibility_status: x.eligibility_status,
                participation_status: x.participation_status,
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'event_voters')
      )
    );

    // Voter Participation
    const partQuery = isAdminOrPimpinan
      ? collection(db, 'voter_participation')
      : query(collection(db, 'voter_participation'), where('voter_uid', '==', currentUser.uid));
    unsubscribers.push(
      onSnapshot(
        partQuery,
        (snap) => {
          setParticipations(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                participation_id: x.participation_id,
                event_id: x.event_id,
                voter_uid: x.voter_uid,
                status: x.status,
                submitted_at: tsToIso(x.submitted_at),
                receipt_id: x.receipt_id,
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'voter_participation')
      )
    );

    // Ballots (Strictly Super Admin & Pimpinan ONLY)
    if (role === 'super_admin' || role === 'pimpinan') {
      unsubscribers.push(
        onSnapshot(
          collection(db, 'ballots'),
          (snap) => {
            setBallots(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ballot_id: x.ballot_id,
                  event_id: x.event_id,
                  selected_candidate_ids: x.selected_candidate_ids || [],
                  submitted_at: tsToIso(x.submitted_at),
                };
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'ballots')
        )
      );
    } else {
      setBallots([]);
    }

    // Event Tallies
    const tallyQuery = isAdminOrPimpinan
      ? collection(db, 'event_tallies')
      : query(collection(db, 'event_tallies'), where('is_published', '==', true));
    unsubscribers.push(
      onSnapshot(
        tallyQuery,
        (snap) => {
          setTallies(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                event_id: x.event_id,
                total_ballots: Number(x.total_ballots) || 0,
                total_selections: Number(x.total_selections) || 0,
                candidate_counts: x.candidate_counts || {},
                is_published: Boolean(x.is_published),
                published_at: x.published_at ? tsToIso(x.published_at) : undefined,
                published_by: x.published_by,
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'event_tallies')
      )
    );

    // Audit Logs (Super Admin & Pimpinan)
    if (role === 'super_admin' || role === 'pimpinan') {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc')),
          (snap) => {
            setAuditLogs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  log_id: x.log_id,
                  actor_uid: x.actor_uid,
                  actor_name: x.actor_name || '',
                  action: x.action,
                  target_type: x.target_type,
                  target_id: x.target_id,
                  timestamp: tsToIso(x.timestamp),
                  description: x.description,
                };
              })
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
        )
      );
    }

    // Announcements
    const annQuery = isAdmin
      ? collection(db, 'announcements')
      : query(collection(db, 'announcements'), where('is_active', '==', true));
    unsubscribers.push(
      onSnapshot(
        annQuery,
        (snap) => {
          setAnnouncements(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                announcement_id: x.announcement_id,
                title: x.title,
                content: x.content,
                created_at: tsToIso(x.created_at),
                is_active: Boolean(x.is_active),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
      )
    );

    // Notifications
    const notifQuery = isAdmin
      ? collection(db, 'notifications')
      : query(collection(db, 'notifications'), where('target_uid', 'in', ['all', currentUser.uid]));
    unsubscribers.push(
      onSnapshot(
        notifQuery,
        (snap) => {
          setNotifications(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                notification_id: x.notification_id,
                target_uid: x.target_uid,
                title: x.title,
                message: x.message,
                type: x.type,
                event_id: x.event_id,
                is_read: Boolean(x.is_read),
                created_at: tsToIso(x.created_at),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      unsubscribers.forEach((u) => u());
      invitedCandidateUnsubs.forEach((u) => u());
      invitedCandidateUnsubs.clear();
    };
  }, [
    isDemoMode,
    firebaseUser?.uid,
    currentUser?.uid,
    currentUser?.role,
    pendingActivation,
    emailVerificationRequired,
  ]);

  // --- Auth Methods ---
  const loginWithGoogle = async () => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    const cred = await signInWithPopup(auth, googleProvider);
    showToast('Login berhasil', 'success', `Selamat datang, ${cred.user.displayName || cred.user.email}`);
  };

  const loginWithEmail = async (email: string, password: string, rememberMe: boolean) => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      showToast('Login berhasil', 'success', `Selamat datang, ${cred.user.email}`);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'Provider Email/Password belum diaktifkan di Firebase Console. Silakan gunakan Login dengan Google atau Mode Demo.'
        );
      }
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        throw new Error('Email atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.');
      }
      throw new Error('Gagal masuk ke sistem. Pastikan koneksi internet stabil dan akun telah terdaftar.');
    }
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    if (!settings.registration_open) {
      throw new Error('Pendaftaran calon penguji saat ini sedang ditutup oleh Administrator.');
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
      showToast(
        'Akun berhasil dibuat',
        'success',
        `Tautan verifikasi email telah dikirim ke ${email.trim()}. Silakan verifikasi email sebelum masuk.`
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        throw new Error('Alamat email tersebut sudah terdaftar. Silakan masuk menggunakan email Anda.');
      }
      if (code === 'auth/weak-password') {
        throw new Error('Kata sandi minimal 6 karakter.');
      }
      if (code === 'auth/operation-not-allowed') {
        throw new Error('Pendaftaran Email/Password belum diaktifkan. Gunakan tombol Masuk dengan Google.');
      }
      throw new Error('Gagal membuat akun baru. Periksa kembali data Anda.');
    }
  };

  const resendVerificationEmail = async () => {
    if (!firebaseUser) return;
    await sendEmailVerification(firebaseUser);
    showToast(
      'Email verifikasi dikirim ulang',
      'success',
      `Periksa kotak masuk atau folder spam pada ${firebaseUser.email}.`
    );
  };

  const sendResetPassword = async (email: string) => {
    if (!email.trim() || !email.includes('@')) {
      throw new Error('Masukkan alamat email yang valid untuk reset kata sandi.');
    }
    await sendPasswordResetEmail(auth, email.trim());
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
    if (!isDemoMode && currentUser && firebaseUser?.emailVerified) {
      try {
        await fsService.logAuditEvent({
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
    if (!isDemoMode && firebaseUser) {
      await signOut(auth);
    }
    writeDemoSessionMeta(null);
    setDemoHydrated(false);
    setIsDemoMode(false);
    setCurrentUser(null);
    setPendingActivation(false);
    setEmailVerificationRequired(false);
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
    async (params: Parameters<typeof fsService.logAuditEvent>[0]) => {
      try {
        await fsService.logAuditEvent(params);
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
    await fsService.upsertUserProfile(user, isNew);
    setUsers((prev) => upsertByKey(prev, next, (u) => u.uid));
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

    await fsService.removeUserProfile(uid);
    for (const c of linkedCandidates) {
      await fsService.removeCandidate(c.candidate_id);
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
      await fsService.updateOwnProfile(currentUser.uid, cleanUpdates);
      setCurrentUser(updatedUser);
      setUsers((prev) => prev.map((u) => (u.uid === updatedUser.uid ? updatedUser : u)));
    }

    let syncedCandSuccess = false;
    if (editableCandidate) {
      const synced = buildSyncedCandidate(editableCandidate);
      try {
        await fsService.updateCandidateByApplicant(synced);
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
    onProgress?: (info: fsService.UploadProgressInfo) => void
  ): Promise<string> => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    let photoUrl = '';
    if (isDemoMode) {
      onProgress?.({ percent: 45, label: 'Mengoptimalkan foto profil...' });
      photoUrl = await fsService.prepareProfilePhotoDataUrl(file);
      onProgress?.({ percent: 90, label: 'Menyimpan foto profil...' });
    } else {
      photoUrl = await fsService.uploadUserProfilePhoto(currentUser.uid, file, onProgress);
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
        await fsService.upsertUserProfile(newUser, true);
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
        await fsService.saveCandidate(newCandidate, true);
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
    await fsService.saveCandidate(candidate, isNew);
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
      await fsService.saveCandidate(nextCandidate, true);
    } else {
      if (!candidate.applicant_uid && linkedInvitation?.candidate_id === nextCandidate.candidate_id) {
        await fsService.claimInvitedCandidateRecord(nextCandidate.candidate_id, currentUser.uid);
      }
      await fsService.updateCandidateByApplicant(nextCandidate);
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
      await fsService.claimInvitationByApplicant({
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
        await fsService.updateOwnProfile(currentUser.uid, profileSyncUpdates);
        setCurrentUser(syncedUserProfile);
        setUsers((prev) => prev.map((u) => (u.uid === syncedUserProfile.uid ? syncedUserProfile : u)));
      } catch (profileSyncErr) {
        console.warn('Sinkronisasi data profil akun dari pendaftaran gagal:', profileSyncErr);
      }
    }

    try {
      await fsService.logAuditEvent({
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

    await fsService.claimInvitationByApplicant({
      invitationId: inv.invitation_id,
      claimedByUid: currentUser.uid,
      candidateId: inv.candidate_id,
      status: 'claimed',
    });

    if (inv.candidate_id) {
      const existingPreReg = candidates.find((c) => c.candidate_id === inv.candidate_id);
      if (existingPreReg && !existingPreReg.applicant_uid) {
        await fsService.claimInvitedCandidateRecord(inv.candidate_id, currentUser.uid);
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
    await fsService.removeCandidate(candidateId);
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
    await fsService.saveCandidateDocument(docItem, isNew, isApplicantEdit);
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
    onProgress?: (info: fsService.UploadProgressInfo) => void
  ) => {
    if (!currentUser) throw new Error('Anda harus masuk terlebih dahulu.');
    fsService.validateCandidateUploadFile(file, 'candidate_documents');
    const now = new Date().toISOString();

    let docUrl = '';
    if (isDemoMode) {
      onProgress?.({ percent: 25, label: 'Memvalidasi berkas...' });
      await new Promise((r) => window.setTimeout(r, 150));
      onProgress?.({ percent: 65, label: 'Memproses pratinjau berkas (DEMO)...' });
      try {
        docUrl = await fsService.prepareDirectDocumentUrl(file);
      } catch {
        docUrl = `https://example.invalid/demo/${encodeURIComponent(file.name)}`;
      }
      onProgress?.({ percent: 90, label: 'Menyimpan dokumen (DEMO)...' });
    } else {
      docUrl = await fsService.uploadCandidateFile(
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
    await fsService.removeCandidateDocument(documentId);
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
        await fsService.saveCandidate(preCandidate, true);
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

    await fsService.saveInvitation(inv, true);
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
    await fsService.saveInvitation(updated, false);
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

    await fsService.removeInvitation(invitationId);
    if (linkedCand) {
      await fsService.removeCandidate(linkedCand.candidate_id);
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
    if (isDemoMode) {
      setEvents((prev) => upsertByKey(prev, evt, (e) => e.event_id));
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
      appendDemoAudit(
        isNew ? 'BUAT_GELOMBANG' : 'UBAH_GELOMBANG',
        'voting_events',
        evt.event_id,
        `${isNew ? 'Membuat' : 'Memperbarui'} gelombang ${evt.event_name} (status: ${evt.status}).`
      );
      showToast(isNew ? 'Gelombang pendaftaran dibuat (DEMO)' : 'Gelombang pendaftaran diperbarui (DEMO)', 'success');
      return;
    }

    await fsService.saveVotingEvent(evt, isNew);
    setEvents((prev) => upsertByKey(prev, evt, (e) => e.event_id));
    if (candidateIds) {
      const mapped = candidateIds.map((cid) => ({
        candidate_id: cid,
        candidate_type: candidates.find((c) => c.candidate_id === cid)?.candidate_type || ('dosen' as const),
      }));
      await fsService.syncEventCandidates(evt.event_id, mapped, eventCandidates);
    }
    if (voterUids) {
      await fsService.syncEventVoters(evt.event_id, voterUids, eventVoters);
    }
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
    await fsService.removeVotingEvent(eventId);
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

    const result = await fsService.submitRecommendationAtomic({
      eventId,
      voterUid: currentUser.uid,
      voterName: currentUser.name,
      selectedCandidateIds,
    });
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

    await fsService.publishEventTally(tally, currentUser.uid);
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
    await fsService.saveAnnouncement(ann, isNew);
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
    await fsService.removeAnnouncement(announcementId);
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
    if (isDemoMode) {
      setNotifications((prev) => [
        { ...notif, notification_id: id, is_read: false, created_at: new Date().toISOString() },
        ...prev,
      ]);
      showToast('Notifikasi dikirim (DEMO)', 'success');
      return;
    }
    await fsService.createNotification({ ...notif, notification_id: id, is_read: false });
    showToast('Notifikasi berhasil dikirim', 'success');
  };

  const markNotificationAsRead = async (notificationId: string) => {
    if (isDemoMode) {
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === notificationId ? { ...n, is_read: true } : n))
      );
      return;
    }
    await fsService.markNotificationRead(notificationId);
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
    await fsService.saveSystemSettings(nextSettings, currentUser.uid);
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
        isFirebaseConnected,
        firebaseUser,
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
