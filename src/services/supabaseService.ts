import {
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
  VoterParticipation,
  VotingEvent,
} from '../types';
import { generateSafeId } from '../utils/formatters';

export interface AuthUserSummary {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoUrl: string;
}

export interface AuthResponsePayload {
  accessToken: string | null;
  authUser: AuthUserSummary | null;
  profile: UserProfile | null;
  pendingActivation: boolean;
  emailVerificationRequired: boolean;
  needsEmailVerification?: boolean;
}

export interface BootstrapResponsePayload {
  profile: UserProfile | null;
  pendingActivation: boolean;
  emailVerificationRequired: boolean;
  settings: Partial<SystemSettings> | null;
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
}

export interface UploadProgressInfo {
  percent: number;
  label: string;
}

// Access token is kept strictly in JS/React memory (never localStorage/sessionStorage).
let memoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token && token.trim() ? token.trim() : null;
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  email?: string;

  constructor(message: string, status: number, code?: string, email?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.email = email;
  }
}

async function apiFetch<T>(
  url: string,
  options: RequestInit & { skipAuth?: boolean; includeCsrfHeader?: boolean } = {}
): Promise<T> {
  const { skipAuth, includeCsrfHeader, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (!headers.has('Content-Type') && rest.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!skipAuth && memoryAccessToken) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }
  if (includeCsrfHeader) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { error: text };
    }
  }

  if (!res.ok) {
    const code = typeof json.code === 'string' ? json.code : undefined;
    const email = typeof json.email === 'string' ? json.email : undefined;
    const msg =
      typeof json.error === 'string' && json.error.trim()
        ? json.error
        : `Permintaan gagal (${res.status}).`;
    throw new ApiError(msg, res.status, code, email);
  }

  return json as T;
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

export function normalizeOfficialBranding(
  cfg: Partial<SystemSettings>
): Partial<SystemSettings> {
  const legacyNames = ['E-VOTE UKIN UKPPPG', 'PENDAFTARAN PENGUJI UKIN'];
  const legacyFullNames = [
    'Electronic Voting Recommendation System for Uji Kinerja UKPPPG',
    'Sistem Pendaftaran & Verifikasi Calon Penguji UKIN-UKPPPG',
  ];
  const legacySlogans = [
    'Suara Anda, Rekomendasi Berkualitas.',
    'Transparan, Terverifikasi, & Berkualitas.',
  ];
  return {
    ...cfg,
    ...(cfg.app_name && legacyNames.includes(cfg.app_name)
      ? { app_name: 'SIPANDU UKIN' }
      : {}),
    ...(cfg.full_name && legacyFullNames.includes(cfg.full_name)
      ? { full_name: 'Sistem Informasi Pendaftaran dan Administrasi Penguji' }
      : {}),
    ...(cfg.slogan && legacySlogans.includes(cfg.slogan)
      ? { slogan: 'Satu Sistem untuk Pengelolaan Calon Penguji.' }
      : {}),
  };
}

// --- Health & Public Config ---
export async function fetchHealthStatus(): Promise<{
  ok: boolean;
  configured: boolean;
  schemaReady: boolean;
  code?: string;
  message?: string;
}> {
  try {
    return await apiFetch('/api/health', { method: 'GET', skipAuth: true });
  } catch {
    return { ok: false, configured: false, schemaReady: false };
  }
}

export async function fetchAppConfig(): Promise<{
  settings: Partial<SystemSettings> | null;
  schemaReady: boolean;
}> {
  try {
    const data = await apiFetch<{
      settings: (Partial<SystemSettings> & { id?: string }) | null;
      schemaReady: boolean;
    }>('/api/public/config', { method: 'GET', skipAuth: true });
    if (!data.settings) return { settings: null, schemaReady: data.schemaReady };
    const { id: _ignored, ...rest } = data.settings;
    return {
      settings: normalizeOfficialBranding(rest),
      schemaReady: data.schemaReady,
    };
  } catch {
    return { settings: null, schemaReady: false };
  }
}

// --- Auth API ---
export async function loginWithEmail(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<AuthResponsePayload> {
  const res = await apiFetch<AuthResponsePayload>('/api/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email, password, rememberMe }),
  });
  setAccessToken(res.accessToken);
  return res;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthResponsePayload> {
  const res = await apiFetch<AuthResponsePayload>('/api/auth/register', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ name, email, password }),
  });
  if (res.accessToken) {
    setAccessToken(res.accessToken);
  }
  return res;
}

export async function resendVerificationEmail(email: string): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/resend-verification', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email }),
  });
}

export async function sendResetPassword(email: string): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/reset-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email }),
  });
}

export async function fetchGoogleOAuthUrl(): Promise<string> {
  const res = await apiFetch<{ url: string }>('/api/auth/google/url', {
    method: 'GET',
    skipAuth: true,
  });
  return res.url;
}

export async function completeGoogleOAuth(params: {
  accessToken?: string;
  refreshToken?: string;
  code?: string;
}): Promise<AuthResponsePayload> {
  const res = await apiFetch<AuthResponsePayload>('/api/auth/oauth-complete', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify(params),
  });
  setAccessToken(res.accessToken);
  return res;
}

export async function refreshSession(): Promise<AuthResponsePayload> {
  try {
    const res = await apiFetch<AuthResponsePayload>('/api/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      includeCsrfHeader: true,
    });
    setAccessToken(res.accessToken);
    return res;
  } catch {
    setAccessToken(null);
    return {
      accessToken: null,
      authUser: null,
      profile: null,
      pendingActivation: false,
      emailVerificationRequired: false,
    };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      includeCsrfHeader: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchBootstrapData(): Promise<BootstrapResponsePayload> {
  const data = await apiFetch<BootstrapResponsePayload>('/api/bootstrap', {
    method: 'GET',
  });
  if (data.settings) {
    const { id: _ignored, ...rest } = data.settings as Partial<SystemSettings> & { id?: string };
    data.settings = normalizeOfficialBranding(rest);
  }
  return data;
}

// --- Audit Logs ---
export async function logAuditEvent(params: {
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  description: string;
}): Promise<void> {
  const logId = generateSafeId('log');
  await apiFetch<{ ok: boolean }>('/api/audit-logs', {
    method: 'POST',
    body: JSON.stringify({
      logId,
      actorName: clampStr(params.actorName, 120),
      action: clampStr(params.action, 80),
      targetType: clampStr(params.targetType, 64),
      targetId: clampStr(params.targetId, 128),
      description: clampStr(params.description, 500),
    }),
  });
}

// --- Users ---
export async function upsertUserProfile(
  profile: Omit<UserProfile, 'created_at'> & { created_at?: string },
  isNew: boolean
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/users', {
    method: 'POST',
    body: JSON.stringify({ profile, isNew }),
  });
}

export async function updateOwnProfile(
  _uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
    >
  >
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/profile/me', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function removeUserProfile(uid: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/users/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
}

// --- Candidates ---
export async function saveCandidate(candidate: Candidate, isNew: boolean): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/candidates', {
    method: 'POST',
    body: JSON.stringify({ candidate, isNew }),
  });
}

export async function updateCandidateByApplicant(candidate: Candidate): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/candidates', {
    method: 'POST',
    body: JSON.stringify({ candidate, isNew: false }),
  });
}

export async function claimInvitedCandidateRecord(
  candidateId: string,
  _applicantUid: string
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/candidates/claim-invited', {
    method: 'POST',
    body: JSON.stringify({ candidateId }),
  });
}

export async function removeCandidate(candidateId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/candidates/${encodeURIComponent(candidateId)}`, {
    method: 'DELETE',
  });
}

// --- File Validation, Compression, & Upload via Supabase Storage Proxy ---
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function resolveMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

export function validateCandidateUploadFile(
  file: File,
  folder: 'candidate_documents' | 'candidate_photos'
): string {
  const mime = resolveMimeType(file);
  const allowed =
    folder === 'candidate_photos'
      ? ['image/jpeg', 'image/png', 'image/webp']
      : ['application/pdf', 'image/jpeg', 'image/png'];
  if (!allowed.includes(mime)) {
    throw new Error(
      folder === 'candidate_photos'
        ? 'Format foto harus JPG, PNG, atau WEBP.'
        : 'Format berkas harus PDF, JPG, atau PNG.'
    );
  }
  const limit = folder === 'candidate_photos' ? MAX_IMAGE_BYTES : MAX_DOC_BYTES;
  if (file.size > limit) {
    throw new Error(
      folder === 'candidate_photos'
        ? 'Ukuran foto maksimal 5 MB.'
        : 'Ukuran berkas maksimal 10 MB.'
    );
  }
  if (file.size === 0) {
    throw new Error('Berkas kosong tidak dapat diunggah.');
  }
  return mime;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat Anda.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file: File, maxLength = 680000): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memproses file gambar.'));
      el.src = objUrl;
    });

    let maxDim = 1600;
    const qualities = [0.84, 0.72, 0.58, 0.45];

    for (let pass = 0; pass < 3; pass++) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.length <= maxLength) {
          return dataUrl;
        }
      }
      maxDim = Math.round(maxDim * 0.7);
    }

    throw new Error('Ukuran gambar tetap terlalu besar setelah dikompresi.');
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function prepareDirectDocumentUrl(file: File): Promise<string> {
  const mime = resolveMimeType(file);
  if (mime === 'image/jpeg' || mime === 'image/png') {
    return compressImageToDataUrl(file, 680000);
  }
  if (mime === 'application/pdf') {
    if (file.size > 680 * 1024) {
      const kb = Math.round(file.size / 1024);
      throw new Error(
        `Layanan penyimpanan cloud sedang tidak tersedia dan ukuran PDF (${kb} KB) melebihi batas penyimpanan langsung (680 KB). Silakan kompres PDF di bawah 680 KB atau unggah pindai dokumen dalam format JPG/PNG.`
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > 940000) {
      throw new Error(
        'Ukuran berkas PDF melebihi kapasitas penyimpanan langsung. Silakan kompres PDF atau gunakan format JPG/PNG.'
      );
    }
    return dataUrl;
  }
  throw new Error('Format berkas tidak didukung.');
}

export async function prepareProfilePhotoDataUrl(file: File): Promise<string> {
  validateCandidateUploadFile(file, 'candidate_photos');
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memproses gambar foto profil.'));
      el.src = objUrl;
    });

    let maxDim = 512;
    const qualities = [0.85, 0.72, 0.58, 0.45];

    for (let pass = 0; pass < 3; pass++) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung pemrosesan foto.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.length <= 160000) {
          return dataUrl;
        }
      }
      maxDim = Math.round(maxDim * 0.7);
    }

    throw new Error('Ukuran foto terlalu besar setelah dikompresi. Gunakan foto lain.');
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function uploadViaApi(
  folder: 'candidate_documents' | 'candidate_photos' | 'user_photos',
  targetId: string,
  file: File,
  contentType: string,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  onProgress?.({ percent: 25, label: 'Membaca berkas...' });
  const base64Data = await readFileAsDataUrl(file);
  onProgress?.({ percent: 60, label: 'Mengunggah ke Supabase Storage...' });
  const res = await apiFetch<{ url: string }>('/api/upload', {
    method: 'POST',
    body: JSON.stringify({
      folder,
      targetId,
      fileName: file.name,
      contentType,
      base64Data,
    }),
  });
  onProgress?.({ percent: 88, label: 'Berkas berhasil diunggah ke cloud...' });
  return res.url;
}

export async function uploadCandidateFile(
  candidateId: string,
  file: File,
  folder: 'candidate_documents' | 'candidate_photos',
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  const mime = validateCandidateUploadFile(file, folder);
  onProgress?.({ percent: 10, label: 'Memvalidasi berkas...' });
  try {
    return await uploadViaApi(folder, candidateId, file, mime, onProgress);
  } catch {
    onProgress?.({
      percent: 62,
      label: 'Mengoptimalkan berkas untuk penyimpanan langsung...',
    });
    const directUrl =
      folder === 'candidate_photos'
        ? await prepareProfilePhotoDataUrl(file)
        : await prepareDirectDocumentUrl(file);
    onProgress?.({ percent: 88, label: 'Berkas siap disimpan...' });
    return directUrl;
  }
}

export async function uploadUserProfilePhoto(
  uid: string,
  file: File,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  const mime = validateCandidateUploadFile(file, 'candidate_photos');
  onProgress?.({ percent: 15, label: 'Memvalidasi foto profil...' });
  try {
    return await uploadViaApi('user_photos', uid, file, mime, onProgress);
  } catch {
    onProgress?.({ percent: 65, label: 'Mengoptimalkan ukuran foto profil...' });
    const dataUrl = await prepareProfilePhotoDataUrl(file);
    onProgress?.({ percent: 92, label: 'Menyimpan foto profil...' });
    return dataUrl;
  }
}

export async function uploadCandidateProfilePhoto(
  candidateId: string,
  file: File
): Promise<string> {
  const mime = validateCandidateUploadFile(file, 'candidate_photos');
  try {
    return await uploadViaApi('candidate_photos', candidateId, file, mime);
  } catch {
    return prepareProfilePhotoDataUrl(file);
  }
}

// --- Candidate Documents ---
export async function saveCandidateDocument(
  docItem: CandidateDocument,
  isNew: boolean,
  isApplicantEdit = false
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/documents', {
    method: 'POST',
    body: JSON.stringify({ docItem, isNew, isApplicantEdit }),
  });
}

export async function removeCandidateDocument(documentId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
  });
}

// --- Invitations ---
export async function saveInvitation(inv: CandidateInvitation, isNew: boolean): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/invitations', {
    method: 'POST',
    body: JSON.stringify({ inv, isNew }),
  });
}

export async function claimInvitationByApplicant(params: {
  invitationId: string;
  claimedByUid: string;
  candidateId?: string;
  status?: 'claimed' | 'completed';
}): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/invitations/claim', {
    method: 'POST',
    body: JSON.stringify({
      invitationId: params.invitationId,
      candidateId: params.candidateId,
      status: params.status || 'claimed',
    }),
  });
}

export async function removeInvitation(invitationId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/invitations/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
  });
}

// --- Events / Gelombang Pendaftaran ---
export async function saveVotingEvent(
  evt: VotingEvent,
  isNew: boolean,
  candidatesForEvent?: { candidate_id: string; candidate_type: 'dosen' | 'guru_pamong' }[],
  voterUids?: string[]
): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/events', {
    method: 'POST',
    body: JSON.stringify({ evt, isNew, candidatesForEvent, voterUids }),
  });
}

export async function removeVotingEvent(eventId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}

// --- Recommendations & Tallies ---
export async function submitRecommendationAtomic(params: {
  eventId: string;
  voterUid: string;
  voterName: string;
  selectedCandidateIds: string[];
}): Promise<VoterParticipation> {
  const ballotId = generateSafeId('ballot');
  const receiptId = `REC-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  return apiFetch<VoterParticipation>('/api/recommendations', {
    method: 'POST',
    body: JSON.stringify({
      eventId: params.eventId,
      selectedCandidateIds: params.selectedCandidateIds,
      ballotId,
      receiptId,
    }),
  });
}

export async function publishEventTally(tally: EventTally): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/tallies/publish', {
    method: 'POST',
    body: JSON.stringify({ tally }),
  });
}

// --- Announcements & Notifications ---
export async function saveAnnouncement(ann: Announcement, isNew: boolean): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/announcements', {
    method: 'POST',
    body: JSON.stringify({ ann, isNew }),
  });
}

export async function removeAnnouncement(announcementId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/announcements/${encodeURIComponent(announcementId)}`, {
    method: 'DELETE',
  });
}

export async function createNotification(notif: Omit<AppNotification, 'created_at'>): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/notifications', {
    method: 'POST',
    body: JSON.stringify({ notif }),
  });
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
  });
}

// --- System Settings ---
export async function saveSystemSettings(settings: SystemSettings): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ settings }),
  });
}
