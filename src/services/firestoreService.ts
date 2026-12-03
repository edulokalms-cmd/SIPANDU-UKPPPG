import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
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
import { db, handleFirestoreError, OperationType, storage } from './firebase';

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

export async function logAuditEvent(params: {
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  description: string;
}): Promise<void> {
  const logId = generateSafeId('log');
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      log_id: logId,
      actor_uid: params.actorUid,
      actor_name: clampStr(params.actorName, 120),
      action: clampStr(params.action, 80),
      target_type: clampStr(params.targetType, 64),
      target_id: clampStr(params.targetId, 128),
      timestamp: serverTimestamp(),
      description: clampStr(params.description, 500),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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

export async function fetchAppConfig(): Promise<Partial<SystemSettings> | null> {
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'app_config'));
    if (!snap.exists()) return null;
    return normalizeOfficialBranding(snap.data() as Partial<SystemSettings>);
  } catch {
    return null;
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      name: d.name,
      email: d.email,
      employee_id: d.employee_id || '',
      institution: d.institution || 'Universitas Hamzanwadi',
      faculty: d.faculty || '',
      study_program: d.study_program || '',
      position: d.position || '',
      phone: d.phone || '',
      photo_url: d.photo_url || '',
      role: d.role,
      is_active: Boolean(d.is_active),
      created_at: toIso(d.created_at),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  profile: Omit<UserProfile, 'created_at'> & { created_at?: string },
  isNew: boolean
): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', profile.uid), {
        uid: profile.uid,
        name: clampStr(profile.name, 140),
        email: clampStr(profile.email, 160),
        employee_id: clampStr(profile.employee_id, 60),
        institution: clampStr(profile.institution || 'Universitas Hamzanwadi', 150),
        faculty: clampStr(profile.faculty, 140),
        study_program: clampStr(profile.study_program, 140),
        position: clampStr(profile.position, 140),
        phone: clampStr(profile.phone, 40),
        photo_url: clampStr(profile.photo_url, 190000),
        role: profile.role,
        is_active: profile.is_active,
        created_at: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', profile.uid), {
        name: clampStr(profile.name, 140),
        email: clampStr(profile.email, 160),
        employee_id: clampStr(profile.employee_id, 60),
        institution: clampStr(profile.institution, 150),
        faculty: clampStr(profile.faculty, 140),
        study_program: clampStr(profile.study_program, 140),
        position: clampStr(profile.position, 140),
        phone: clampStr(profile.phone, 40),
        photo_url: clampStr(profile.photo_url, 190000),
        role: profile.role,
        is_active: profile.is_active,
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'name' | 'phone' | 'photo_url' | 'faculty' | 'study_program' | 'position' | 'employee_id' | 'institution'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, string> = {};
    if (updates.name !== undefined) clean.name = clampStr(updates.name, 140);
    if (updates.phone !== undefined) clean.phone = clampStr(updates.phone, 40);
    if (updates.photo_url !== undefined) clean.photo_url = clampStr(updates.photo_url, 190000);
    if (updates.faculty !== undefined) clean.faculty = clampStr(updates.faculty, 140);
    if (updates.study_program !== undefined) clean.study_program = clampStr(updates.study_program, 140);
    if (updates.position !== undefined) clean.position = clampStr(updates.position, 140);
    if (updates.employee_id !== undefined) clean.employee_id = clampStr(updates.employee_id, 60);
    if (updates.institution !== undefined) clean.institution = clampStr(updates.institution, 150);
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: d.uid,
        name: d.name,
        email: d.email,
        employee_id: d.employee_id || '',
        institution: d.institution || 'Universitas Hamzanwadi',
        faculty: d.faculty || '',
        study_program: d.study_program || '',
        position: d.position || '',
        phone: d.phone || '',
        photo_url: d.photo_url || '',
        role: d.role,
        is_active: Boolean(d.is_active),
        created_at: toIso(d.created_at),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function removeUserProfile(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeChecklist(
  checklist?: Partial<Candidate['checklist']>
): Candidate['checklist'] {
  return {
    wni: Boolean(checklist?.wni),
    aktif_ppg: Boolean(checklist?.aktif_ppg),
    izin_pimpinan: Boolean(checklist?.izin_pimpinan),
    pakta_integritas: Boolean(checklist?.pakta_integritas),
    identitas_pendidik: Boolean(checklist?.identitas_pendidik),
    pendidikan_minimal: Boolean(checklist?.pendidikan_minimal),
    jabatan_atau_pengalaman_pamong: Boolean(checklist?.jabatan_atau_pengalaman_pamong),
    sertifikat_pendidik_linier: Boolean(checklist?.sertifikat_pendidik_linier),
    pengalaman_mengajar_5th: Boolean(checklist?.pengalaman_mengajar_5th),
    melek_digital: Boolean(checklist?.melek_digital),
    internet_stabil: Boolean(checklist?.internet_stabil),
  };
}

function clampExperience(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(65, num));
}

export async function saveCandidate(candidate: Candidate, isNew: boolean): Promise<void> {
  const path = `candidates/${candidate.candidate_id}`;
  try {
    const payload: Record<string, unknown> = {
      candidate_id: candidate.candidate_id,
      name: clampStr(candidate.name, 150),
      front_title: clampStr(candidate.front_title, 80),
      academic_title: clampStr(candidate.academic_title, 90),
      photo_url: clampStr(candidate.photo_url, 190000),
      candidate_type: candidate.candidate_type,
      institution: clampStr(candidate.institution, 150),
      faculty: clampStr(candidate.faculty, 140),
      study_program: clampStr(candidate.study_program, 140),
      academic_rank: clampStr(candidate.academic_rank, 110),
      education: clampStr(candidate.education, 110),
      nidn_or_nuptk: clampStr(candidate.nidn_or_nuptk, 60),
      email: clampStr(candidate.email, 160),
      phone: clampStr(candidate.phone, 40),
      expertise: clampStr(candidate.expertise, 450),
      teaching_experience: clampExperience(candidate.teaching_experience),
      mentor_experience: clampExperience(candidate.mentor_experience),
      ppg_involvement: Boolean(candidate.ppg_involvement),
      certification: clampStr(candidate.certification, 180),
      linearity: Boolean(candidate.linearity),
      eligibility_status: candidate.eligibility_status,
      verification_notes: clampStr(candidate.verification_notes, 950),
      checklist: sanitizeChecklist(candidate.checklist),
      updated_at: serverTimestamp(),
      ...(isNew ? { created_at: serverTimestamp() } : {}),
    };

    if (candidate.applicant_uid !== undefined) {
      payload.applicant_uid = clampStr(candidate.applicant_uid, 128);
    }
    if (candidate.registration_source) {
      payload.registration_source = candidate.registration_source;
    }
    if (candidate.invitation_id) {
      payload.invitation_id = clampStr(candidate.invitation_id, 128);
    }
    if (candidate.wave_id) {
      payload.wave_id = clampStr(candidate.wave_id, 128);
    }
    if (candidate.eligibility_status === 'menunggu_verifikasi' && candidate.submitted_at) {
      payload.submitted_at = serverTimestamp();
    }

    if (isNew) {
      await setDoc(doc(db, 'candidates', candidate.candidate_id), payload);
    } else {
      await updateDoc(doc(db, 'candidates', candidate.candidate_id), payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateCandidateByApplicant(candidate: Candidate): Promise<void> {
  const path = `candidates/${candidate.candidate_id}`;
  try {
    const payload: Record<string, unknown> = {
      name: clampStr(candidate.name, 150),
      front_title: clampStr(candidate.front_title, 80),
      academic_title: clampStr(candidate.academic_title, 90),
      photo_url: clampStr(candidate.photo_url, 190000),
      candidate_type: candidate.candidate_type,
      institution: clampStr(candidate.institution, 150),
      faculty: clampStr(candidate.faculty, 140),
      study_program: clampStr(candidate.study_program, 140),
      academic_rank: clampStr(candidate.academic_rank, 110),
      education: clampStr(candidate.education, 110),
      nidn_or_nuptk: clampStr(candidate.nidn_or_nuptk, 60),
      email: clampStr(candidate.email, 160),
      phone: clampStr(candidate.phone, 40),
      expertise: clampStr(candidate.expertise, 450),
      teaching_experience: clampExperience(candidate.teaching_experience),
      mentor_experience: clampExperience(candidate.mentor_experience),
      ppg_involvement: Boolean(candidate.ppg_involvement),
      certification: clampStr(candidate.certification, 180),
      linearity: Boolean(candidate.linearity),
      checklist: sanitizeChecklist(candidate.checklist),
      eligibility_status:
        candidate.eligibility_status === 'menunggu_verifikasi'
          ? 'menunggu_verifikasi'
          : candidate.eligibility_status === 'perlu_perbaikan'
            ? 'perlu_perbaikan'
            : 'draft',
      updated_at: serverTimestamp(),
    };
    if (candidate.wave_id) {
      payload.wave_id = clampStr(candidate.wave_id, 128);
    }
    if (candidate.eligibility_status === 'menunggu_verifikasi') {
      payload.submitted_at = serverTimestamp();
    }
    await updateDoc(doc(db, 'candidates', candidate.candidate_id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimInvitedCandidateRecord(
  candidateId: string,
  applicantUid: string
): Promise<void> {
  const path = `candidates/${candidateId}`;
  try {
    await updateDoc(doc(db, 'candidates', candidateId), {
      applicant_uid: applicantUid,
      updated_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeCandidate(candidateId: string): Promise<void> {
  const path = `candidates/${candidateId}`;
  try {
    const docSnap = await getDocs(
      query(collection(db, 'candidate_documents'), where('candidate_id', '==', candidateId))
    );
    await Promise.all(
      docSnap.docs.map((d) => deleteDoc(doc(db, 'candidate_documents', d.id)))
    );

    const ecSnap = await getDocs(
      query(collection(db, 'event_candidates'), where('candidate_id', '==', candidateId))
    );
    await Promise.all(
      ecSnap.docs.map((d) => deleteDoc(doc(db, 'event_candidates', d.id)))
    );

    await deleteDoc(doc(db, 'candidates', candidateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface UploadProgressInfo {
  percent: number;
  label: string;
}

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

export async function uploadCandidateFile(
  candidateId: string,
  file: File,
  folder: 'candidate_documents' | 'candidate_photos',
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  const mime = validateCandidateUploadFile(file, folder);
  onProgress?.({ percent: 10, label: 'Memvalidasi berkas...' });

  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `${folder}/${candidateId}/${safeName}`);

  try {
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType: mime });
      let lastTransferred = 0;
      let settled = false;

      const stallTimer = window.setTimeout(() => {
        if (!settled && lastTransferred === 0) {
          settled = true;
          task.cancel();
          reject(new Error('STORAGE_TIMEOUT'));
        }
      }, 6500);

      task.on(
        'state_changed',
        (snapshot) => {
          lastTransferred = snapshot.bytesTransferred;
          if (snapshot.totalBytes > 0) {
            const pct = Math.min(
              85,
              Math.max(12, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 73) + 12)
            );
            onProgress?.({ percent: pct, label: `Mengunggah ke server (${pct}%)...` });
          }
        },
        (err) => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        },
        async () => {
          window.clearTimeout(stallTimer);
          if (settled) return;
          settled = true;
          try {
            onProgress?.({ percent: 88, label: 'Menyiapkan tautan berkas...' });
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });
    return downloadUrl;
  } catch {
    onProgress?.({
      percent: 62,
      label: 'Mengoptimalkan berkas untuk penyimpanan langsung...',
    });
    const directUrl = await prepareDirectDocumentUrl(file);
    onProgress?.({ percent: 88, label: 'Berkas siap disimpan...' });
    return directUrl;
  }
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

export async function uploadUserProfilePhoto(
  uid: string,
  file: File,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  const mime = validateCandidateUploadFile(file, 'candidate_photos');
  onProgress?.({ percent: 15, label: 'Memvalidasi foto profil...' });

  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `user_photos/${uid}/${safeName}`);

  try {
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType: mime });
      let lastTransferred = 0;
      let settled = false;

      const stallTimer = window.setTimeout(() => {
        if (!settled && lastTransferred === 0) {
          settled = true;
          task.cancel();
          reject(new Error('STORAGE_TIMEOUT'));
        }
      }, 5500);

      task.on(
        'state_changed',
        (snapshot) => {
          lastTransferred = snapshot.bytesTransferred;
          if (snapshot.totalBytes > 0) {
            const pct = Math.min(
              85,
              Math.max(20, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 65) + 20)
            );
            onProgress?.({ percent: pct, label: `Mengunggah foto (${pct}%)...` });
          }
        },
        (err) => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        },
        async () => {
          window.clearTimeout(stallTimer);
          if (settled) return;
          settled = true;
          try {
            onProgress?.({ percent: 90, label: 'Menyiapkan foto profil...' });
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });
    return downloadUrl;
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
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `candidate_photos/${candidateId}/${safeName}`);
  try {
    const downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, file, { contentType: mime });
      let lastTransferred = 0;
      let settled = false;

      const stallTimer = window.setTimeout(() => {
        if (!settled && lastTransferred === 0) {
          settled = true;
          task.cancel();
          reject(new Error('STORAGE_TIMEOUT'));
        }
      }, 4500);

      task.on(
        'state_changed',
        (snapshot) => {
          lastTransferred = snapshot.bytesTransferred;
        },
        (err) => {
          window.clearTimeout(stallTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        },
        async () => {
          window.clearTimeout(stallTimer);
          if (settled) return;
          settled = true;
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });
    return downloadUrl;
  } catch {
    return prepareProfilePhotoDataUrl(file);
  }
}

export async function saveCandidateDocument(
  docItem: CandidateDocument,
  isNew: boolean,
  isApplicantEdit = false
): Promise<void> {
  const path = `candidate_documents/${docItem.document_id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'candidate_documents', docItem.document_id), {
        document_id: docItem.document_id,
        candidate_id: docItem.candidate_id,
        ...(docItem.applicant_uid ? { applicant_uid: clampStr(docItem.applicant_uid, 128) } : {}),
        document_type: clampStr(docItem.document_type, 110),
        file_name: clampStr(docItem.file_name, 220),
        file_url: clampStr(docItem.file_url, 950000),
        verification_status: docItem.verification_status,
        verification_notes: clampStr(docItem.verification_notes, 550),
        created_at: serverTimestamp(),
      });
    } else if (isApplicantEdit) {
      await updateDoc(doc(db, 'candidate_documents', docItem.document_id), {
        file_name: clampStr(docItem.file_name, 220),
        file_url: clampStr(docItem.file_url, 950000),
        verification_status: 'menunggu',
      });
    } else {
      await updateDoc(doc(db, 'candidate_documents', docItem.document_id), {
        verification_status: docItem.verification_status,
        verification_notes: clampStr(docItem.verification_notes, 550),
        verified_by: docItem.verified_by || '',
        verified_at: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeCandidateDocument(documentId: string): Promise<void> {
  const path = `candidate_documents/${documentId}`;
  try {
    await deleteDoc(doc(db, 'candidate_documents', documentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Candidate Invitations (Mekanisme Undangan & Kombinasi) ---
export async function saveInvitation(inv: CandidateInvitation, isNew: boolean): Promise<void> {
  const path = `candidate_invitations/${inv.invitation_id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'candidate_invitations', inv.invitation_id), {
        invitation_id: inv.invitation_id,
        invitation_code: clampStr(inv.invitation_code, 60),
        invited_email: clampStr(inv.invited_email.toLowerCase(), 160),
        invited_name: clampStr(inv.invited_name, 160),
        candidate_type: inv.candidate_type,
        institution: clampStr(inv.institution, 160),
        faculty: clampStr(inv.faculty, 140),
        study_program: clampStr(inv.study_program, 140),
        ...(inv.nidn_or_nuptk ? { nidn_or_nuptk: clampStr(inv.nidn_or_nuptk, 60) } : {}),
        ...(inv.phone ? { phone: clampStr(inv.phone, 40) } : {}),
        ...(inv.candidate_id ? { candidate_id: clampStr(inv.candidate_id, 128) } : {}),
        status: inv.status,
        invited_by: inv.invited_by,
        ...(inv.notes ? { notes: clampStr(inv.notes, 550) } : {}),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'candidate_invitations', inv.invitation_id), {
        invited_name: clampStr(inv.invited_name, 160),
        candidate_type: inv.candidate_type,
        institution: clampStr(inv.institution, 160),
        faculty: clampStr(inv.faculty, 140),
        study_program: clampStr(inv.study_program, 140),
        ...(inv.nidn_or_nuptk !== undefined ? { nidn_or_nuptk: clampStr(inv.nidn_or_nuptk, 60) } : {}),
        ...(inv.phone !== undefined ? { phone: clampStr(inv.phone, 40) } : {}),
        ...(inv.candidate_id !== undefined ? { candidate_id: clampStr(inv.candidate_id, 128) } : {}),
        status: inv.status,
        ...(inv.notes !== undefined ? { notes: clampStr(inv.notes, 550) } : {}),
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function claimInvitationByApplicant(params: {
  invitationId: string;
  claimedByUid: string;
  candidateId?: string;
  status?: 'claimed' | 'completed';
}): Promise<void> {
  const path = `candidate_invitations/${params.invitationId}`;
  try {
    await updateDoc(doc(db, 'candidate_invitations', params.invitationId), {
      status: params.status || 'claimed',
      claimed_by_uid: params.claimedByUid,
      claimed_at: serverTimestamp(),
      ...(params.candidateId ? { candidate_id: params.candidateId } : {}),
      updated_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveVotingEvent(evt: VotingEvent, isNew: boolean): Promise<void> {
  const path = `voting_events/${evt.event_id}`;
  try {
    const baseData = {
      event_id: evt.event_id,
      event_number: clampStr(evt.event_number, 64),
      event_name: clampStr(evt.event_name, 200),
      description: clampStr(evt.description, 1400),
      period_label: clampStr(evt.period_label, 110),
      start_date: Timestamp.fromDate(new Date(evt.start_date)),
      end_date: Timestamp.fromDate(new Date(evt.end_date)),
      max_selections: Math.max(1, Math.min(25, Math.floor(evt.max_selections))),
      candidate_mode: evt.candidate_mode,
      status: evt.status,
      show_results: Boolean(evt.show_results),
      voting_rules: clampStr(evt.voting_rules, 1900),
      created_by: evt.created_by,
      updated_at: serverTimestamp(),
      ...(isNew ? { created_at: serverTimestamp() } : {}),
    };
    if (isNew) {
      await setDoc(doc(db, 'voting_events', evt.event_id), baseData);
    } else {
      await updateDoc(doc(db, 'voting_events', evt.event_id), baseData);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeInvitation(invitationId: string): Promise<void> {
  const path = `candidate_invitations/${invitationId}`;
  try {
    await deleteDoc(doc(db, 'candidate_invitations', invitationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeVotingEvent(eventId: string): Promise<void> {
  const path = `voting_events/${eventId}`;
  try {
    const ecSnap = await getDocs(
      query(collection(db, 'event_candidates'), where('event_id', '==', eventId))
    );
    await Promise.all(
      ecSnap.docs.map((d) => deleteDoc(doc(db, 'event_candidates', d.id)))
    );

    const evSnap = await getDocs(
      query(collection(db, 'event_voters'), where('event_id', '==', eventId))
    );
    await Promise.all(
      evSnap.docs.map((d) => deleteDoc(doc(db, 'event_voters', d.id)))
    );

    await deleteDoc(doc(db, 'voting_events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncEventCandidates(
  eventId: string,
  candidates: { candidate_id: string; candidate_type: 'dosen' | 'guru_pamong' }[],
  existingLinks: EventCandidate[]
): Promise<void> {
  const currentForEvent = existingLinks.filter((l) => l.event_id === eventId);
  const targetIds = new Set(candidates.map((c) => c.candidate_id));
  const currentIds = new Set(currentForEvent.map((c) => c.candidate_id));

  for (const link of currentForEvent) {
    if (!targetIds.has(link.candidate_id)) {
      const id = `${eventId}_${link.candidate_id}`;
      try {
        await deleteDoc(doc(db, 'event_candidates', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `event_candidates/${id}`);
      }
    }
  }

  for (const c of candidates) {
    if (!currentIds.has(c.candidate_id)) {
      const id = `${eventId}_${c.candidate_id}`;
      try {
        await setDoc(doc(db, 'event_candidates', id), {
          event_id: eventId,
          candidate_id: c.candidate_id,
          candidate_type: c.candidate_type,
          added_at: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `event_candidates/${id}`);
      }
    }
  }
}

export async function syncEventVoters(
  eventId: string,
  voterUids: string[],
  existingVoters: EventVoter[]
): Promise<void> {
  const current = existingVoters.filter((v) => v.event_id === eventId);
  const currentMap = new Map(current.map((v) => [v.voter_uid, v]));

  for (const uid of voterUids) {
    if (!currentMap.has(uid)) {
      const id = `${eventId}_${uid}`;
      try {
        await setDoc(doc(db, 'event_voters', id), {
          event_id: eventId,
          voter_uid: uid,
          eligibility_status: 'eligible',
          participation_status: 'belum',
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `event_voters/${id}`);
      }
    }
  }
}

export async function submitRecommendationAtomic(params: {
  eventId: string;
  voterUid: string;
  voterName: string;
  selectedCandidateIds: string[];
}): Promise<VoterParticipation> {
  const { eventId, voterUid, voterName, selectedCandidateIds } = params;
  const participationId = `${eventId}_${voterUid}`;
  const ballotId = generateSafeId('ballot');
  const receiptId = `REC-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const eventRef = doc(db, 'voting_events', eventId);
  const eventVoterRef = doc(db, 'event_voters', participationId);
  const participationRef = doc(db, 'voter_participation', participationId);
  const ballotRef = doc(db, 'ballots', ballotId);

  try {
    await runTransaction(db, async (tx) => {
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists()) {
        throw new Error('Gelombang kegiatan tidak ditemukan.');
      }
      const eventData = eventSnap.data();
      if (eventData.status !== 'sedang_berlangsung') {
        throw new Error('Kegiatan belum dibuka atau sudah ditutup.');
      }
      if (selectedCandidateIds.length < 1 || selectedCandidateIds.length > eventData.max_selections) {
        throw new Error(`Jumlah pilihan harus antara 1 dan ${eventData.max_selections} calon.`);
      }

      const voterSnap = await tx.get(eventVoterRef);
      if (!voterSnap.exists() || voterSnap.data().eligibility_status !== 'eligible') {
        throw new Error('Akun Anda tidak terdaftar pada kegiatan ini.');
      }
      if (voterSnap.data().participation_status === 'sudah') {
        throw new Error('Anda sudah mengirimkan data pada kegiatan ini.');
      }

      const partSnap = await tx.get(participationRef);
      if (partSnap.exists()) {
        throw new Error('Partisipasi Anda sudah tercatat sebelumnya.');
      }

      tx.update(eventVoterRef, {
        participation_status: 'sudah',
      });

      tx.set(participationRef, {
        participation_id: participationId,
        event_id: eventId,
        voter_uid: voterUid,
        status: 'submitted',
        submitted_at: serverTimestamp(),
        receipt_id: receiptId,
      });

      tx.set(ballotRef, {
        ballot_id: ballotId,
        event_id: eventId,
        selected_candidate_ids: selectedCandidateIds,
        submitted_at: serverTimestamp(),
      });
    });

    await logAuditEvent({
      actorUid: voterUid,
      actorName: voterName,
      action: 'KIRIM_PARTISIPASI',
      targetType: 'voter_participation',
      targetId: eventId,
      description: 'Pengguna menyelesaikan pengiriman rekomendasi.',
    });

    return {
      participation_id: participationId,
      event_id: eventId,
      voter_uid: voterUid,
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      receipt_id: receiptId,
    };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `ballots/${ballotId}`);
  }
}

export async function publishEventTally(tally: EventTally, publisherUid: string): Promise<void> {
  const path = `event_tallies/${tally.event_id}`;
  try {
    await setDoc(doc(db, 'event_tallies', tally.event_id), {
      event_id: tally.event_id,
      total_ballots: tally.total_ballots,
      total_selections: tally.total_selections,
      candidate_counts: tally.candidate_counts,
      is_published: tally.is_published,
      published_at: serverTimestamp(),
      published_by: publisherUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAnnouncement(ann: Announcement, isNew: boolean): Promise<void> {
  const path = `announcements/${ann.announcement_id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'announcements', ann.announcement_id), {
        announcement_id: ann.announcement_id,
        title: clampStr(ann.title, 180),
        content: clampStr(ann.content, 2000),
        is_active: ann.is_active,
        created_at: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'announcements', ann.announcement_id), {
        title: clampStr(ann.title, 180),
        content: clampStr(ann.content, 2000),
        is_active: ann.is_active,
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeAnnouncement(announcementId: string): Promise<void> {
  const path = `announcements/${announcementId}`;
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createNotification(notif: Omit<AppNotification, 'created_at'>): Promise<void> {
  const path = `notifications/${notif.notification_id}`;
  try {
    await setDoc(doc(db, 'notifications', notif.notification_id), {
      notification_id: notif.notification_id,
      target_uid: notif.target_uid,
      title: clampStr(notif.title, 150),
      message: clampStr(notif.message, 550),
      type: notif.type,
      ...(notif.event_id ? { event_id: notif.event_id } : {}),
      is_read: false,
      created_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { is_read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSystemSettings(settings: SystemSettings, updaterUid: string): Promise<void> {
  const path = 'system_settings/app_config';
  try {
    await setDoc(doc(db, 'system_settings', 'app_config'), {
      app_name: clampStr(settings.app_name, 110),
      full_name: clampStr(settings.full_name, 190),
      slogan: clampStr(settings.slogan, 190),
      institution_name: clampStr(settings.institution_name, 140),
      contact_email: clampStr(settings.contact_email, 150),
      contact_phone: clampStr(settings.contact_phone, 70),
      contact_address: clampStr(settings.contact_address, 280),
      registration_mode: settings.registration_mode,
      registration_open: Boolean(settings.registration_open),
      default_max_selections: Math.max(1, Math.min(25, Math.floor(settings.default_max_selections))),
      require_integrity_statement: Boolean(settings.require_integrity_statement),
      report_footer_note: clampStr(settings.report_footer_note, 550),
      updated_at: serverTimestamp(),
      updated_by: updaterUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('timestamp', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        log_id: d.log_id,
        actor_uid: d.actor_uid,
        actor_name: d.actor_name || '',
        action: d.action,
        target_type: d.target_type,
        target_id: d.target_id,
        timestamp: toIso(d.timestamp),
        description: d.description,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audit_logs');
  }
}

export async function fetchBallotsForEvent(eventId: string): Promise<Ballot[]> {
  try {
    const q = query(collection(db, 'ballots'), where('event_id', '==', eventId));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        ballot_id: d.ballot_id,
        event_id: d.event_id,
        selected_candidate_ids: d.selected_candidate_ids || [],
        submitted_at: toIso(d.submitted_at),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'ballots');
  }
}
