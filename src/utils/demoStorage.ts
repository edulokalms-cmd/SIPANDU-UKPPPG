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

export interface DemoSessionMeta {
  active: boolean;
  uid: string;
  role: UserRole;
}

export interface DemoSnapshot {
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
  updatedAt: string;
}

const DEMO_SESSION_KEY = 'sipandu_ukin_demo_session_v4';
const DEMO_SNAPSHOT_LS_KEY = 'sipandu_ukin_demo_snapshot_v4';
const IDB_NAME = 'sipandu_ukin_local_db';
const IDB_VERSION = 1;
const IDB_STORE = 'demo_state';
const IDB_KEY = 'current_snapshot_v4';

let writeChain: Promise<void> = Promise.resolve();

function openDemoDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function readDemoSessionMeta(): DemoSessionMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoSessionMeta>;
    if (typeof parsed.active !== 'boolean' || !parsed.role) return null;
    return {
      active: parsed.active,
      uid: parsed.uid || '',
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function writeDemoSessionMeta(meta: DemoSessionMeta | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!meta || !meta.active) {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      return;
    }
    window.localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage restriction errors
  }
}

export async function loadSavedDemoSnapshot(): Promise<DemoSnapshot | null> {
  const db = await openDemoDb();
  if (db) {
    try {
      const fromIdb = await new Promise<DemoSnapshot | null>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const getReq = store.get(IDB_KEY);
        getReq.onsuccess = () => resolve((getReq.result as DemoSnapshot | undefined) ?? null);
        getReq.onerror = () => resolve(null);
      });
      db.close();
      if (fromIdb && Array.isArray(fromIdb.candidates) && Array.isArray(fromIdb.users)) {
        return fromIdb;
      }
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_SNAPSHOT_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoSnapshot;
        if (parsed && Array.isArray(parsed.candidates) && Array.isArray(parsed.users)) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export function saveDemoSnapshot(snapshot: DemoSnapshot): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_SNAPSHOT_LS_KEY, JSON.stringify(snapshot));
    } catch {
      // Likely QuotaExceededError from large base64 documents; IndexedDB handles full payload below
    }
  }

  writeChain = writeChain.then(async () => {
    const db = await openDemoDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(snapshot, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // ignore
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  });

  return writeChain;
}

export async function clearSavedDemoSnapshot(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(DEMO_SNAPSHOT_LS_KEY);
    } catch {
      // ignore
    }
  }

  writeChain = writeChain.then(async () => {
    const db = await openDemoDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.delete(IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // ignore
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  });

  return writeChain;
}
