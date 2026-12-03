import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const PORT = Number(process.env.PORT || 3000);
const BOOTSTRAPPED_ADMIN_EMAIL = 'edulokalms@gmail.com';
const STORAGE_BUCKET = 'sipandu-uploads';
const REFRESH_COOKIE_NAME = 'sipandu_sb_refresh';

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const SUPABASE_PUBLISHABLE_KEY = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();
const SUPABASE_SECRET_KEY = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();
const SUPABASE_JWKS_URL = (
  process.env.SUPABASE_JWKS_URL ||
  (SUPABASE_URL ? `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` : '')
).trim();

const hasSupabaseConfig = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && SUPABASE_SECRET_KEY);

const jwks = SUPABASE_JWKS_URL ? createRemoteJWKSet(new URL(SUPABASE_JWKS_URL)) : null;

function createSupabaseAdmin(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function createSupabaseAnon(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      flowType: 'implicit',
    },
  });
}

const supabaseAdmin = createSupabaseAdmin();
const supabaseAnon = createSupabaseAnon();

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoUrl: string;
}

interface UserProfileRow {
  uid: string;
  name: string;
  email: string;
  employee_id: string;
  institution: string;
  faculty: string;
  study_program: string;
  position: string;
  phone: string;
  photo_url: string;
  role: 'super_admin' | 'admin' | 'calon_penguji' | 'pimpinan' | 'pemilih';
  is_active: boolean;
  created_at: string;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedAuthUser;
  profile?: UserProfileRow | null;
}

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === '42P01' ||
    e.code === 'PGRST205' ||
    (typeof e.message === 'string' &&
      (e.message.includes('Could not find the table') || e.message.includes('does not exist')))
  );
}

function getRequestOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : String(hostHeader);
  return `${proto}://${host}`;
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function setRefreshCookie(res: Response, refreshToken: string) {
  const encoded = encodeURIComponent(refreshToken);
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=${encoded}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearRefreshCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function checkSameOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host.split(',')[0].trim();
  } catch {
    return false;
  }
}

async function verifySupabaseToken(token: string): Promise<VerifiedAuthUser | null> {
  if (!token || !supabaseAdmin) return null;

  if (jwks) {
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: `${SUPABASE_URL}/auth/v1`,
      });
      if (typeof payload.sub === 'string' && payload.sub) {
        const meta = (payload.user_metadata as Record<string, unknown> | undefined) || {};
        const email = typeof payload.email === 'string' ? payload.email : '';
        const { data: adminUserData } = await supabaseAdmin.auth.admin.getUserById(payload.sub);
        const userRecord = adminUserData?.user;
        const resolvedEmail = userRecord?.email || email;
        const emailVerified = Boolean(
          userRecord?.email_confirmed_at ||
            userRecord?.confirmed_at ||
            payload.email_verified === true
        );
        return {
          uid: payload.sub,
          email: resolvedEmail,
          emailVerified,
          displayName: String(
            userRecord?.user_metadata?.full_name ||
              userRecord?.user_metadata?.name ||
              meta.full_name ||
              meta.name ||
              resolvedEmail.split('@')[0] ||
              ''
          ),
          photoUrl: String(
            userRecord?.user_metadata?.avatar_url ||
              userRecord?.user_metadata?.picture ||
              meta.avatar_url ||
              meta.picture ||
              ''
          ),
        };
      }
    } catch {
      // Fallback to Supabase Auth getUser verification below
    }
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return null;
    const u = data.user;
    return {
      uid: u.id,
      email: u.email || '',
      emailVerified: Boolean(u.email_confirmed_at || u.confirmed_at),
      displayName: String(
        u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0] || ''
      ),
      photoUrl: String(u.user_metadata?.avatar_url || u.user_metadata?.picture || ''),
    };
  } catch {
    return null;
  }
}

async function fetchPublicSettings(): Promise<Record<string, unknown> | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from('system_settings')
    .select('*')
    .eq('id', 'app_config')
    .maybeSingle();
  if (error) {
    if (isSchemaMissingError(error)) {
      const err = new Error(
        'Tabel database Supabase belum dibuat. Jalankan file supabase/schema.sql pada SQL Editor Supabase Anda.'
      ) as Error & { code?: string };
      err.code = 'SCHEMA_NOT_INITIALIZED';
      throw err;
    }
    throw error;
  }
  return data;
}

async function ensureUserProfile(authUser: VerifiedAuthUser): Promise<{
  profile: UserProfileRow | null;
  pendingActivation: boolean;
  emailVerificationRequired: boolean;
}> {
  if (!supabaseAdmin) {
    throw new Error('Konfigurasi Supabase belum lengkap di server.');
  }

  const emailLower = authUser.email.toLowerCase();
  const isBootstrap = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

  if (!authUser.emailVerified && !isBootstrap) {
    return {
      profile: null,
      pendingActivation: false,
      emailVerificationRequired: true,
    };
  }

  const { data: existingByUid, error: uidErr } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('uid', authUser.uid)
    .maybeSingle();

  if (uidErr) {
    if (isSchemaMissingError(uidErr)) {
      const err = new Error(
        'Tabel database Supabase belum dibuat. Jalankan file supabase/schema.sql pada SQL Editor Supabase Anda.'
      ) as Error & { code?: string };
      err.code = 'SCHEMA_NOT_INITIALIZED';
      throw err;
    }
    throw uidErr;
  }

  let profile = existingByUid as UserProfileRow | null;

  // If admin pre-registered a user row by email with a placeholder usr_* UID, link it to authUser.uid
  if (!profile && emailLower) {
    const { data: existingByEmail } = await supabaseAdmin
      .from('users')
      .select('*')
      .ilike('email', emailLower)
      .maybeSingle();

    if (existingByEmail) {
      const legacy = existingByEmail as UserProfileRow;
      const migrated: UserProfileRow = {
        ...legacy,
        uid: authUser.uid,
        photo_url: legacy.photo_url || authUser.photoUrl || '',
        role: isBootstrap ? 'super_admin' : legacy.role,
        is_active: isBootstrap ? true : legacy.is_active,
      };
      const { error: insertMigErr } = await supabaseAdmin.from('users').insert(migrated);
      if (!insertMigErr) {
        if (legacy.uid !== authUser.uid) {
          await supabaseAdmin.from('users').delete().eq('uid', legacy.uid);
        }
        profile = migrated;
      }
    }
  }

  if (!profile) {
    const cfg = await fetchPublicSettings();
    const registrationOpen = cfg?.registration_open !== false;

    if (!isBootstrap && !registrationOpen) {
      const stub: UserProfileRow = {
        uid: authUser.uid,
        name: authUser.displayName || authUser.email.split('@')[0] || 'Calon Penguji',
        email: emailLower,
        employee_id: '',
        institution: 'Universitas Hamzanwadi',
        faculty: 'Fakultas Ilmu Pendidikan',
        study_program: 'Pendidikan Profesi Guru (PPG)',
        position: 'Calon Penguji',
        phone: '',
        photo_url: authUser.photoUrl || '',
        role: 'calon_penguji',
        is_active: false,
        created_at: new Date().toISOString(),
      };
      return {
        profile: stub,
        pendingActivation: true,
        emailVerificationRequired: false,
      };
    }

    const initialProfile: UserProfileRow = {
      uid: authUser.uid,
      name: clampStr(authUser.displayName || authUser.email.split('@')[0] || 'Calon Penguji Baru', 140),
      email: clampStr(emailLower, 160),
      employee_id: '',
      institution: 'Universitas Hamzanwadi',
      faculty: 'Fakultas Ilmu Pendidikan',
      study_program: 'Pendidikan Profesi Guru (PPG)',
      position: isBootstrap ? 'Super Admin LPTK PPG' : 'Dosen / Guru Pamong',
      phone: '',
      photo_url: clampStr(authUser.photoUrl || '', 190000),
      role: isBootstrap ? 'super_admin' : 'calon_penguji',
      is_active: true,
      created_at: new Date().toISOString(),
    };

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('users')
      .insert(initialProfile)
      .select()
      .single();

    if (insertErr) throw insertErr;
    profile = inserted as UserProfileRow;
  }

  if (!profile.is_active && !isBootstrap) {
    return {
      profile,
      pendingActivation: true,
      emailVerificationRequired: false,
    };
  }

  return {
    profile,
    pendingActivation: false,
    emailVerificationRequired: false,
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!hasSupabaseConfig || !supabaseAdmin) {
    return res.status(503).json({
      error: 'Konfigurasi Supabase (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY) belum diatur di environment server.',
    });
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sesi autentikasi tidak ditemukan. Silakan masuk kembali.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const authUser = await verifySupabaseToken(token);
  if (!authUser) {
    return res.status(401).json({ error: 'Token sesi tidak valid atau kedaluwarsa.' });
  }
  req.authUser = authUser;

  try {
    const { data: profileRow } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('uid', authUser.uid)
      .maybeSingle();
    req.profile = (profileRow as UserProfileRow | null) || null;
  } catch {
    req.profile = null;
  }
  next();
}

function isBootstrappedAdmin(req: AuthedRequest): boolean {
  return req.authUser?.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
}

function isSuperAdminUser(req: AuthedRequest): boolean {
  return (
    isBootstrappedAdmin(req) ||
    Boolean(req.profile?.is_active && req.profile.role === 'super_admin')
  );
}

function isAdminUser(req: AuthedRequest): boolean {
  return (
    isSuperAdminUser(req) ||
    Boolean(req.profile?.is_active && req.profile.role === 'admin')
  );
}

function isAdminOrPimpinanUser(req: AuthedRequest): boolean {
  return (
    isAdminUser(req) ||
    Boolean(req.profile?.is_active && req.profile.role === 'pimpinan')
  );
}

function isActiveAccount(req: AuthedRequest): boolean {
  return isBootstrappedAdmin(req) || Boolean(req.profile?.is_active);
}

async function ensureStorageBucket() {
  if (!supabaseAdmin) return;
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === STORAGE_BUCKET);
  if (!exists) {
    await supabaseAdmin.storage.createBucket(STORAGE_BUCKET, {
      public: true,
      fileSizeLimit: 10 * 1024 * 1024,
    });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  // Health & schema status check
  app.get('/api/health', async (_req, res) => {
    if (!hasSupabaseConfig || !supabaseAdmin) {
      return res.json({
        ok: false,
        configured: false,
        schemaReady: false,
        message: 'Variabel SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY belum diatur.',
      });
    }
    try {
      await fetchPublicSettings();
      return res.json({ ok: true, configured: true, schemaReady: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      return res.json({
        ok: false,
        configured: true,
        schemaReady: code !== 'SCHEMA_NOT_INITIALIZED',
        code: code || 'SUPABASE_ERROR',
        message: err instanceof Error ? err.message : 'Gagal memeriksa koneksi Supabase.',
      });
    }
  });

  // Public app configuration (no PII)
  app.get('/api/public/config', async (_req, res) => {
    if (!hasSupabaseConfig || !supabaseAdmin) {
      return res.status(200).json({ settings: null, schemaReady: false });
    }
    try {
      const settings = await fetchPublicSettings();
      return res.json({ settings, schemaReady: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      return res.status(200).json({
        settings: null,
        schemaReady: code !== 'SCHEMA_NOT_INITIALIZED',
        code,
      });
    }
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/login', async (req, res) => {
    if (!supabaseAnon || !supabaseAdmin) {
      return res.status(503).json({ error: 'Konfigurasi Supabase belum tersedia di server.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = Boolean(req.body?.rememberMe);
    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    }

    const { data, error } = await supabaseAnon.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      const msg = error?.message || '';
      if (msg.toLowerCase().includes('email not confirmed')) {
        return res.status(403).json({
          code: 'EMAIL_NOT_VERIFIED',
          error: 'Email Anda belum diverifikasi. Silakan klik tautan verifikasi di kotak masuk email Anda.',
          email,
        });
      }
      return res.status(401).json({
        error: 'Email atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.',
      });
    }

    const authUser: VerifiedAuthUser = {
      uid: data.user.id,
      email: data.user.email || email,
      emailVerified: Boolean(data.user.email_confirmed_at || data.user.confirmed_at),
      displayName: String(data.user.user_metadata?.full_name || data.user.user_metadata?.name || ''),
      photoUrl: String(data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || ''),
    };

    try {
      const result = await ensureUserProfile(authUser);
      if (rememberMe && data.session.refresh_token) {
        setRefreshCookie(res, data.session.refresh_token);
      } else {
        clearRefreshCookie(res);
      }
      return res.json({
        accessToken: data.session.access_token,
        authUser,
        ...result,
      });
    } catch (err: unknown) {
      return res.status(500).json({
        code: (err as { code?: string })?.code,
        error: err instanceof Error ? err.message : 'Gagal memuat profil pengguna.',
      });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    if (!supabaseAnon || !supabaseAdmin) {
      return res.status(503).json({ error: 'Konfigurasi Supabase belum tersedia di server.' });
    }
    const name = clampStr(req.body?.name, 140);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (name.length < 2 || !email.includes('@') || password.length < 6) {
      return res.status(400).json({
        error: 'Nama minimal 2 karakter, email valid, dan kata sandi minimal 6 karakter wajib diisi.',
      });
    }

    try {
      const cfg = await fetchPublicSettings();
      if (cfg && cfg.registration_open === false) {
        return res.status(403).json({
          error: 'Pendaftaran calon penguji saat ini sedang ditutup oleh Administrator.',
        });
      }
    } catch {
      // Allow signup if schema check fails? Better surface schema error cleanly
    }

    const origin = getRequestOrigin(req);
    const { data, error } = await supabaseAnon.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: origin,
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already registered') || msg.includes('already exists')) {
        return res.status(409).json({
          error: 'Alamat email tersebut sudah terdaftar. Silakan masuk menggunakan email Anda.',
        });
      }
      if (msg.includes('password')) {
        return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      }
      return res.status(400).json({ error: error.message || 'Gagal membuat akun baru.' });
    }

    if (data.session && data.user) {
      const authUser: VerifiedAuthUser = {
        uid: data.user.id,
        email: data.user.email || email,
        emailVerified: Boolean(data.user.email_confirmed_at || data.user.confirmed_at),
        displayName: name,
        photoUrl: '',
      };
      const ensured = await ensureUserProfile(authUser);
      setRefreshCookie(res, data.session.refresh_token);
      return res.json({
        accessToken: data.session.access_token,
        authUser,
        ...ensured,
        needsEmailVerification: ensured.emailVerificationRequired,
      });
    }

    return res.json({
      accessToken: null,
      authUser: data.user
        ? {
            uid: data.user.id,
            email: data.user.email || email,
            emailVerified: false,
            displayName: name,
            photoUrl: '',
          }
        : null,
      profile: null,
      pendingActivation: false,
      emailVerificationRequired: true,
      needsEmailVerification: true,
    });
  });

  app.post('/api/auth/resend-verification', async (req, res) => {
    if (!supabaseAnon) {
      return res.status(503).json({ error: 'Konfigurasi Supabase belum tersedia.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email.includes('@')) {
      return res.status(400).json({ error: 'Alamat email tidak valid.' });
    }
    const origin = getRequestOrigin(req);
    const { error } = await supabaseAnon.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: origin },
    });
    if (error) {
      return res.status(400).json({ error: error.message || 'Gagal mengirim ulang email verifikasi.' });
    }
    return res.json({ ok: true });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    if (!supabaseAnon) {
      return res.status(503).json({ error: 'Konfigurasi Supabase belum tersedia.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email.includes('@')) {
      return res.status(400).json({ error: 'Masukkan alamat email yang valid untuk reset kata sandi.' });
    }
    const origin = getRequestOrigin(req);
    const { error } = await supabaseAnon.auth.resetPasswordForEmail(email, {
      redirectTo: origin,
    });
    if (error) {
      return res.status(400).json({ error: error.message || 'Gagal mengirim tautan reset kata sandi.' });
    }
    return res.json({ ok: true });
  });

  app.get('/api/auth/google/url', (req, res) => {
    if (!SUPABASE_URL) {
      return res.status(503).json({ error: 'SUPABASE_URL belum diatur di server.' });
    }
    const origin = getRequestOrigin(req);
    const redirectUri = `${origin}/auth/callback`;
    const params = new URLSearchParams({
      provider: 'google',
      redirect_to: redirectUri,
      access_type: 'offline',
      prompt: 'select_account',
    });
    return res.json({ url: `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><title>Autentikasi Google</title></head>
<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#F4F8F7;color:#075B55;">
  <p>Menyelesaikan autentikasi Google...</p>
  <script>
    (function () {
      var hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      var queryParams = new URLSearchParams(window.location.search);
      var payload = {
        type: 'SUPABASE_OAUTH_CALLBACK',
        access_token: hashParams.get('access_token') || '',
        refresh_token: hashParams.get('refresh_token') || '',
        code: queryParams.get('code') || '',
        error: hashParams.get('error_description') || queryParams.get('error_description') || hashParams.get('error') || queryParams.get('error') || ''
      };
      if (window.opener) {
        window.opener.postMessage(payload, '*');
        window.close();
      } else {
        window.location.replace('/');
      }
    })();
  </script>
</body>
</html>`);
  });

  app.post('/api/auth/oauth-complete', async (req, res) => {
    if (!supabaseAnon || !supabaseAdmin) {
      return res.status(503).json({ error: 'Konfigurasi Supabase belum tersedia.' });
    }
    let accessToken = String(req.body?.accessToken || '').trim();
    let refreshToken = String(req.body?.refreshToken || '').trim();
    const code = String(req.body?.code || '').trim();

    if (!accessToken && code) {
      const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code);
      if (error || !data.session) {
        return res.status(401).json({ error: error?.message || 'Gagal memverifikasi kode OAuth.' });
      }
      accessToken = data.session.access_token;
      refreshToken = data.session.refresh_token;
    }

    if (!accessToken) {
      return res.status(400).json({ error: 'Token OAuth tidak ditemukan.' });
    }

    const authUser = await verifySupabaseToken(accessToken);
    if (!authUser) {
      return res.status(401).json({ error: 'Token OAuth tidak valid.' });
    }

    try {
      const ensured = await ensureUserProfile(authUser);
      if (refreshToken) {
        setRefreshCookie(res, refreshToken);
      }
      return res.json({
        accessToken,
        authUser,
        ...ensured,
      });
    } catch (err: unknown) {
      return res.status(500).json({
        code: (err as { code?: string })?.code,
        error: err instanceof Error ? err.message : 'Gagal menyiapkan profil akun Google.',
      });
    }
  });

  app.post('/api/auth/refresh', async (req, res) => {
    if (!checkSameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Permintaan tidak valid.' });
    }
    if (!supabaseAnon || !supabaseAdmin) {
      return res.json({ accessToken: null });
    }
    const cookies = parseCookies(req);
    const refreshToken = cookies[REFRESH_COOKIE_NAME];
    if (!refreshToken) {
      return res.json({ accessToken: null });
    }
    try {
      const { data, error } = await supabaseAnon.auth.refreshSession({ refresh_token: refreshToken });
      if (error || !data.session || !data.user) {
        clearRefreshCookie(res);
        return res.json({ accessToken: null });
      }
      const authUser: VerifiedAuthUser = {
        uid: data.user.id,
        email: data.user.email || '',
        emailVerified: Boolean(data.user.email_confirmed_at || data.user.confirmed_at),
        displayName: String(data.user.user_metadata?.full_name || data.user.user_metadata?.name || ''),
        photoUrl: String(data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || ''),
      };
      const ensured = await ensureUserProfile(authUser);
      if (data.session.refresh_token) {
        setRefreshCookie(res, data.session.refresh_token);
      }
      return res.json({
        accessToken: data.session.access_token,
        authUser,
        ...ensured,
      });
    } catch {
      clearRefreshCookie(res);
      return res.json({ accessToken: null });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!checkSameOriginOrHeader(req)) {
      return res.status(403).json({ error: 'Permintaan tidak valid.' });
    }
    clearRefreshCookie(res);
    return res.json({ ok: true });
  });

  // --- Bootstrap Data Endpoint (Role-Scoped) ---
  app.get('/api/bootstrap', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser) return res.status(401).json({ error: 'Unauthorized' });
    const uid = req.authUser.uid;
    const emailLower = req.authUser.email.toLowerCase();

    try {
      const ensured = await ensureUserProfile(req.authUser);
      const profile = ensured.profile;
      if (!profile || ensured.pendingActivation || ensured.emailVerificationRequired) {
        return res.json({
          ...ensured,
          users: [],
          candidates: [],
          documents: [],
          invitations: [],
          events: [],
          eventCandidates: [],
          eventVoters: [],
          participations: [],
          ballots: [],
          tallies: [],
          auditLogs: [],
          announcements: [],
          notifications: [],
          settings: await fetchPublicSettings(),
        });
      }

      const role = profile.role;
      const isSuperAdmin = isBootstrappedAdmin(req) || role === 'super_admin';
      const isAdmin = isSuperAdmin || role === 'admin';
      const isAdminOrPimpinan = isAdmin || role === 'pimpinan';

      const [
        settingsRes,
        usersRes,
        candidatesRes,
        docsRes,
        invsRes,
        eventsRes,
        ecRes,
        evRes,
        partRes,
        ballotsRes,
        talliesRes,
        logsRes,
        annRes,
        notifRes,
      ] = await Promise.all([
        supabaseAdmin.from('system_settings').select('*').eq('id', 'app_config').maybeSingle(),
        isAdminOrPimpinan
          ? supabaseAdmin.from('users').select('*')
          : supabaseAdmin.from('users').select('*').eq('uid', uid),
        isAdminOrPimpinan
          ? supabaseAdmin.from('candidates').select('*')
          : supabaseAdmin
              .from('candidates')
              .select('*')
              .or(
                `eligibility_status.eq.memenuhi_syarat,applicant_uid.eq.${uid}${emailLower ? `,email.ilike.${emailLower}` : ''}`
              ),
        isAdmin
          ? supabaseAdmin.from('candidate_documents').select('*')
          : supabaseAdmin.from('candidate_documents').select('*').eq('applicant_uid', uid),
        isAdminOrPimpinan
          ? supabaseAdmin.from('candidate_invitations').select('*')
          : supabaseAdmin
              .from('candidate_invitations')
              .select('*')
              .or(`claimed_by_uid.eq.${uid}${emailLower ? `,invited_email.ilike.${emailLower}` : ''}`),
        isAdminOrPimpinan
          ? supabaseAdmin.from('voting_events').select('*')
          : supabaseAdmin.from('voting_events').select('*').neq('status', 'draft'),
        supabaseAdmin.from('event_candidates').select('*'),
        isAdminOrPimpinan
          ? supabaseAdmin.from('event_voters').select('*')
          : supabaseAdmin.from('event_voters').select('*').eq('voter_uid', uid),
        isAdminOrPimpinan
          ? supabaseAdmin.from('voter_participation').select('*')
          : supabaseAdmin.from('voter_participation').select('*').eq('voter_uid', uid),
        isSuperAdmin || role === 'pimpinan'
          ? supabaseAdmin.from('ballots').select('*')
          : Promise.resolve({ data: [], error: null }),
        isAdminOrPimpinan
          ? supabaseAdmin.from('event_tallies').select('*')
          : supabaseAdmin.from('event_tallies').select('*').eq('is_published', true),
        isSuperAdmin || role === 'pimpinan'
          ? supabaseAdmin.from('audit_logs').select('*').order('timestamp', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        isAdmin
          ? supabaseAdmin.from('announcements').select('*')
          : supabaseAdmin.from('announcements').select('*').eq('is_active', true),
        isAdmin
          ? supabaseAdmin.from('notifications').select('*')
          : supabaseAdmin.from('notifications').select('*').in('target_uid', ['all', uid]),
      ]);

      return res.json({
        profile,
        pendingActivation: false,
        emailVerificationRequired: false,
        settings: settingsRes.data || null,
        users: usersRes.data || [],
        candidates: candidatesRes.data || [],
        documents: docsRes.data || [],
        invitations: invsRes.data || [],
        events: eventsRes.data || [],
        eventCandidates: ecRes.data || [],
        eventVoters: evRes.data || [],
        participations: partRes.data || [],
        ballots: ballotsRes.data || [],
        tallies: talliesRes.data || [],
        auditLogs: logsRes.data || [],
        announcements: annRes.data || [],
        notifications: notifRes.data || [],
      });
    } catch (err: unknown) {
      return res.status(500).json({
        code: (err as { code?: string })?.code,
        error: err instanceof Error ? err.message : 'Gagal memuat data aplikasi dari Supabase.',
      });
    }
  });

  // --- Self Profile Update ---
  app.put('/api/profile/me', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const uid = req.authUser.uid;
    const b = req.body || {};
    const updates: Record<string, string> = {};
    if (b.name !== undefined) {
      const name = clampStr(b.name, 140);
      if (name.length < 2) {
        return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      }
      updates.name = name;
    }
    if (b.phone !== undefined) updates.phone = clampStr(b.phone, 40);
    if (b.photo_url !== undefined) updates.photo_url = clampStr(b.photo_url, 190000);
    if (b.faculty !== undefined) updates.faculty = clampStr(b.faculty, 140);
    if (b.study_program !== undefined) updates.study_program = clampStr(b.study_program, 140);
    if (b.position !== undefined) updates.position = clampStr(b.position, 140);
    if (b.employee_id !== undefined) updates.employee_id = clampStr(b.employee_id, 60);
    if (b.institution !== undefined) {
      updates.institution = clampStr(b.institution, 150) || 'Universitas Hamzanwadi';
    }

    if (Object.keys(updates).length === 0) {
      return res.json({ ok: true });
    }

    const { error } = await supabaseAdmin.from('users').update(updates).eq('uid', uid);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Users Management ---
  app.post('/api/users', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin/Super Admin yang dapat mengelola pengguna.' });
    }
    const { profile, isNew } = req.body || {};
    if (!profile || !isValidId(profile.uid)) {
      return res.status(400).json({ error: 'UID pengguna tidak valid.' });
    }
    const superAdmin = isSuperAdminUser(req);
    const targetRole = String(profile.role || 'calon_penguji');
    if (!superAdmin && !['calon_penguji', 'pemilih'].includes(targetRole)) {
      return res.status(403).json({ error: 'Hanya Super Admin yang dapat menetapkan peran Admin/Pimpinan/Super Admin.' });
    }

    const payload = {
      uid: profile.uid,
      name: clampStr(profile.name, 140),
      email: clampStr(String(profile.email || '').toLowerCase(), 160),
      employee_id: clampStr(profile.employee_id, 60),
      institution: clampStr(profile.institution || 'Universitas Hamzanwadi', 150),
      faculty: clampStr(profile.faculty, 140),
      study_program: clampStr(profile.study_program, 140),
      position: clampStr(profile.position, 140),
      phone: clampStr(profile.phone, 40),
      photo_url: clampStr(profile.photo_url, 190000),
      role: targetRole,
      is_active: Boolean(profile.is_active),
    };

    if (isNew) {
      const { error } = await supabaseAdmin
        .from('users')
        .upsert({ ...payload, created_at: new Date().toISOString() }, { onConflict: 'uid' });
      if (error) return res.status(500).json({ error: error.message });
    } else {
      const { error } = await supabaseAdmin.from('users').update(payload).eq('uid', profile.uid);
      if (error) return res.status(500).json({ error: error.message });
    }
    return res.json({ ok: true });
  });

  app.delete('/api/users/:uid', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isSuperAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus pengguna.' });
    }
    const uid = String(req.params.uid || '');
    if (!isValidId(uid) || uid === req.authUser?.uid) {
      return res.status(400).json({ error: 'UID pengguna tidak valid atau tidak dapat menghapus diri sendiri.' });
    }
    const { error } = await supabaseAdmin.from('users').delete().eq('uid', uid);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Candidates ---
  app.post('/api/candidates', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const { candidate, isNew } = req.body || {};
    if (!candidate || !isValidId(candidate.candidate_id)) {
      return res.status(400).json({ error: 'ID calon penguji tidak valid.' });
    }

    const admin = isAdminUser(req);
    const uid = req.authUser.uid;
    const emailLower = req.authUser.email.toLowerCase();

    const { data: existingCand } = await supabaseAdmin
      .from('candidates')
      .select('*')
      .eq('candidate_id', candidate.candidate_id)
      .maybeSingle();

    if (!admin) {
      if (existingCand) {
        const owns = existingCand.applicant_uid === uid;
        const invitedMatch =
          existingCand.registration_source === 'undangan' &&
          String(existingCand.email || '').toLowerCase() === emailLower;
        if (!owns && !invitedMatch) {
          return res.status(403).json({ error: 'Anda tidak memiliki izin mengubah data calon ini.' });
        }
        if (
          ['memenuhi_syarat', 'tidak_memenuhi_syarat', 'dalam_pemeriksaan'].includes(
            existingCand.eligibility_status
          )
        ) {
          return res.status(403).json({ error: 'Data pendaftaran sudah terkunci untuk verifikasi.' });
        }
      }
    }

    const now = new Date().toISOString();
    const allowedStatus = admin
      ? candidate.eligibility_status
      : ['draft', 'menunggu_verifikasi', 'perlu_perbaikan'].includes(candidate.eligibility_status)
        ? candidate.eligibility_status
        : 'draft';

    const payload: Record<string, unknown> = {
      candidate_id: candidate.candidate_id,
      name: clampStr(candidate.name, 150),
      front_title: clampStr(candidate.front_title, 80),
      academic_title: clampStr(candidate.academic_title, 90),
      photo_url: clampStr(candidate.photo_url, 190000),
      candidate_type: candidate.candidate_type === 'guru_pamong' ? 'guru_pamong' : 'dosen',
      institution: clampStr(candidate.institution || 'Universitas Hamzanwadi', 150),
      faculty: clampStr(candidate.faculty, 140),
      study_program: clampStr(candidate.study_program, 140),
      academic_rank: clampStr(candidate.academic_rank, 110),
      education: clampStr(candidate.education, 110),
      nidn_or_nuptk: clampStr(candidate.nidn_or_nuptk, 60),
      email: clampStr(candidate.email, 160),
      phone: clampStr(candidate.phone, 40),
      expertise: clampStr(candidate.expertise, 450),
      teaching_experience: Math.max(0, Math.min(65, Number(candidate.teaching_experience) || 0)),
      mentor_experience: Math.max(0, Math.min(65, Number(candidate.mentor_experience) || 0)),
      ppg_involvement: Boolean(candidate.ppg_involvement),
      certification: clampStr(candidate.certification, 180),
      linearity: Boolean(candidate.linearity),
      applicant_uid: admin ? candidate.applicant_uid || null : uid,
      registration_source: candidate.registration_source || (admin ? 'admin' : 'mandiri'),
      invitation_id: candidate.invitation_id || null,
      wave_id: candidate.wave_id || null,
      submitted_at:
        allowedStatus === 'menunggu_verifikasi'
          ? candidate.submitted_at || now
          : existingCand?.submitted_at || null,
      eligibility_status: allowedStatus,
      verification_notes: admin
        ? clampStr(candidate.verification_notes, 950)
        : existingCand?.verification_notes || clampStr(candidate.verification_notes, 950),
      checklist: candidate.checklist || {},
      updated_at: now,
    };

    if (isNew || !existingCand) {
      payload.created_at = now;
      const { error } = await supabaseAdmin.from('candidates').insert(payload);
      if (error) return res.status(500).json({ error: error.message });
    } else {
      const { error } = await supabaseAdmin
        .from('candidates')
        .update(payload)
        .eq('candidate_id', candidate.candidate_id);
      if (error) return res.status(500).json({ error: error.message });
    }

    return res.json({ ok: true });
  });

  app.post('/api/candidates/claim-invited', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const candidateId = String(req.body?.candidateId || '');
    if (!isValidId(candidateId)) {
      return res.status(400).json({ error: 'ID calon tidak valid.' });
    }
    const emailLower = req.authUser.email.toLowerCase();
    const { data: cand } = await supabaseAdmin
      .from('candidates')
      .select('candidate_id, email, registration_source, applicant_uid')
      .eq('candidate_id', candidateId)
      .maybeSingle();

    if (!cand || String(cand.email || '').toLowerCase() !== emailLower) {
      return res.status(403).json({ error: 'Data undangan tidak cocok dengan email Anda.' });
    }

    const { error } = await supabaseAdmin
      .from('candidates')
      .update({ applicant_uid: req.authUser.uid, updated_at: new Date().toISOString() })
      .eq('candidate_id', candidateId);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  app.delete('/api/candidates/:candidateId', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat menghapus data calon penguji.' });
    }
    const candidateId = String(req.params.candidateId || '');
    if (!isValidId(candidateId)) return res.status(400).json({ error: 'ID tidak valid.' });
    await supabaseAdmin.from('candidate_documents').delete().eq('candidate_id', candidateId);
    await supabaseAdmin.from('event_candidates').delete().eq('candidate_id', candidateId);
    const { error } = await supabaseAdmin.from('candidates').delete().eq('candidate_id', candidateId);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Candidate Documents ---
  app.post('/api/documents', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const { docItem, isNew, isApplicantEdit } = req.body || {};
    if (!docItem || !isValidId(docItem.document_id) || !isValidId(docItem.candidate_id)) {
      return res.status(400).json({ error: 'Data dokumen tidak valid.' });
    }
    const admin = isAdminUser(req);
    const uid = req.authUser.uid;

    const { data: cand } = await supabaseAdmin
      .from('candidates')
      .select('applicant_uid, eligibility_status')
      .eq('candidate_id', docItem.candidate_id)
      .maybeSingle();

    if (!admin && (!cand || cand.applicant_uid !== uid)) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses ke dokumen calon ini.' });
    }

    const now = new Date().toISOString();
    if (isNew) {
      const { error } = await supabaseAdmin.from('candidate_documents').insert({
        document_id: docItem.document_id,
        candidate_id: docItem.candidate_id,
        applicant_uid: admin ? docItem.applicant_uid || cand?.applicant_uid || null : uid,
        document_type: clampStr(docItem.document_type, 110),
        file_name: clampStr(docItem.file_name, 220),
        file_url: clampStr(docItem.file_url, 950000),
        verification_status: admin ? docItem.verification_status || 'menunggu' : 'menunggu',
        verification_notes: clampStr(docItem.verification_notes, 550),
        created_at: now,
      });
      if (error) return res.status(500).json({ error: error.message });
    } else if (isApplicantEdit) {
      const { error } = await supabaseAdmin
        .from('candidate_documents')
        .update({
          file_name: clampStr(docItem.file_name, 220),
          file_url: clampStr(docItem.file_url, 950000),
          verification_status: 'menunggu',
        })
        .eq('document_id', docItem.document_id);
      if (error) return res.status(500).json({ error: error.message });
    } else {
      if (!admin) return res.status(403).json({ error: 'Hanya Admin yang dapat memverifikasi dokumen.' });
      const { error } = await supabaseAdmin
        .from('candidate_documents')
        .update({
          verification_status: docItem.verification_status,
          verification_notes: clampStr(docItem.verification_notes, 550),
          verified_by: docItem.verified_by || uid,
          verified_at: now,
        })
        .eq('document_id', docItem.document_id);
      if (error) return res.status(500).json({ error: error.message });
    }

    return res.json({ ok: true });
  });

  app.delete('/api/documents/:documentId', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const documentId = String(req.params.documentId || '');
    if (!isValidId(documentId)) return res.status(400).json({ error: 'ID tidak valid.' });

    const { data: existingDoc } = await supabaseAdmin
      .from('candidate_documents')
      .select('applicant_uid')
      .eq('document_id', documentId)
      .maybeSingle();

    if (!isAdminUser(req) && existingDoc?.applicant_uid !== req.authUser.uid) {
      return res.status(403).json({ error: 'Anda tidak berhak menghapus dokumen ini.' });
    }

    const { error } = await supabaseAdmin
      .from('candidate_documents')
      .delete()
      .eq('document_id', documentId);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Invitations ---
  app.post('/api/invitations', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat mengelola undangan.' });
    }
    const { inv, isNew } = req.body || {};
    if (!inv || !isValidId(inv.invitation_id)) {
      return res.status(400).json({ error: 'ID undangan tidak valid.' });
    }
    const now = new Date().toISOString();
    const payload = {
      invitation_id: inv.invitation_id,
      invitation_code: clampStr(inv.invitation_code, 60),
      invited_email: clampStr(String(inv.invited_email || '').toLowerCase(), 160),
      invited_name: clampStr(inv.invited_name, 160),
      candidate_type: inv.candidate_type === 'guru_pamong' ? 'guru_pamong' : 'dosen',
      institution: clampStr(inv.institution, 160),
      faculty: clampStr(inv.faculty, 140),
      study_program: clampStr(inv.study_program, 140),
      nidn_or_nuptk: inv.nidn_or_nuptk ? clampStr(inv.nidn_or_nuptk, 60) : null,
      phone: inv.phone ? clampStr(inv.phone, 40) : null,
      candidate_id: inv.candidate_id ? clampStr(inv.candidate_id, 128) : null,
      status: inv.status || 'pending',
      invited_by: inv.invited_by || req.authUser?.uid || '',
      notes: inv.notes ? clampStr(inv.notes, 550) : null,
      updated_at: now,
    };

    if (isNew) {
      const { error } = await supabaseAdmin
        .from('candidate_invitations')
        .insert({ ...payload, created_at: now });
      if (error) return res.status(500).json({ error: error.message });
    } else {
      const { error } = await supabaseAdmin
        .from('candidate_invitations')
        .update(payload)
        .eq('invitation_id', inv.invitation_id);
      if (error) return res.status(500).json({ error: error.message });
    }
    return res.json({ ok: true });
  });

  app.post('/api/invitations/claim', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const { invitationId, candidateId, status } = req.body || {};
    if (!isValidId(invitationId)) return res.status(400).json({ error: 'ID undangan tidak valid.' });

    const { data: inv } = await supabaseAdmin
      .from('candidate_invitations')
      .select('*')
      .eq('invitation_id', invitationId)
      .maybeSingle();

    if (!inv) return res.status(404).json({ error: 'Undangan tidak ditemukan.' });

    const emailLower = req.authUser.email.toLowerCase();
    if (inv.invited_email.toLowerCase() !== emailLower && inv.claimed_by_uid !== req.authUser.uid) {
      return res.status(403).json({ error: 'Undangan ini tidak ditujukan untuk akun Anda.' });
    }

    const now = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from('candidate_invitations')
      .update({
        status: status === 'completed' ? 'completed' : 'claimed',
        claimed_by_uid: req.authUser.uid,
        claimed_at: inv.claimed_at || now,
        ...(candidateId ? { candidate_id: candidateId } : {}),
        updated_at: now,
      })
      .eq('invitation_id', invitationId);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  app.delete('/api/invitations/:invitationId', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat menghapus undangan.' });
    }
    const invitationId = String(req.params.invitationId || '');
    if (!isValidId(invitationId)) return res.status(400).json({ error: 'ID tidak valid.' });
    const { error } = await supabaseAdmin
      .from('candidate_invitations')
      .delete()
      .eq('invitation_id', invitationId);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Events / Gelombang Pendaftaran ---
  app.post('/api/events', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat mengelola gelombang pendaftaran.' });
    }
    const { evt, isNew, candidatesForEvent, voterUids } = req.body || {};
    if (!evt || !isValidId(evt.event_id)) {
      return res.status(400).json({ error: 'ID gelombang tidak valid.' });
    }
    const now = new Date().toISOString();
    const payload = {
      event_id: evt.event_id,
      event_number: clampStr(evt.event_number, 64),
      event_name: clampStr(evt.event_name, 200),
      description: clampStr(evt.description, 1400),
      period_label: clampStr(evt.period_label, 110),
      start_date: new Date(evt.start_date).toISOString(),
      end_date: new Date(evt.end_date).toISOString(),
      max_selections: Math.max(1, Math.min(25, Math.floor(Number(evt.max_selections) || 1))),
      candidate_mode: evt.candidate_mode === 'gabung' ? 'gabung' : 'pisah',
      status: evt.status || 'draft',
      show_results: Boolean(evt.show_results),
      voting_rules: clampStr(evt.voting_rules, 1900),
      created_by: evt.created_by || req.authUser?.uid || '',
      updated_at: now,
    };

    if (isNew) {
      const { error } = await supabaseAdmin
        .from('voting_events')
        .insert({ ...payload, created_at: now });
      if (error) return res.status(500).json({ error: error.message });
    } else {
      const { error } = await supabaseAdmin
        .from('voting_events')
        .update(payload)
        .eq('event_id', evt.event_id);
      if (error) return res.status(500).json({ error: error.message });
    }

    if (Array.isArray(candidatesForEvent)) {
      await supabaseAdmin.from('event_candidates').delete().eq('event_id', evt.event_id);
      if (candidatesForEvent.length > 0) {
        const rows = candidatesForEvent.map((c: { candidate_id: string; candidate_type?: string }) => ({
          event_id: evt.event_id,
          candidate_id: c.candidate_id,
          candidate_type: c.candidate_type || 'dosen',
          added_at: now,
        }));
        await supabaseAdmin.from('event_candidates').insert(rows);
      }
    }

    if (Array.isArray(voterUids) && voterUids.length > 0) {
      const rows = voterUids.map((uid: string) => ({
        event_id: evt.event_id,
        voter_uid: uid,
        eligibility_status: 'eligible',
        participation_status: 'belum',
      }));
      await supabaseAdmin
        .from('event_voters')
        .upsert(rows, { onConflict: 'event_id,voter_uid', ignoreDuplicates: true });
    }

    return res.json({ ok: true });
  });

  app.delete('/api/events/:eventId', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat menghapus gelombang.' });
    }
    const eventId = String(req.params.eventId || '');
    if (!isValidId(eventId)) return res.status(400).json({ error: 'ID tidak valid.' });
    await supabaseAdmin.from('event_candidates').delete().eq('event_id', eventId);
    await supabaseAdmin.from('event_voters').delete().eq('event_id', eventId);
    const { error } = await supabaseAdmin.from('voting_events').delete().eq('event_id', eventId);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Recommendations (Atomic Ballot) ---
  app.post('/api/recommendations', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const { eventId, selectedCandidateIds, ballotId, receiptId } = req.body || {};
    if (!isValidId(eventId) || !Array.isArray(selectedCandidateIds)) {
      return res.status(400).json({ error: 'Data rekomendasi tidak valid.' });
    }
    const voterUid = req.authUser.uid;
    const { data, error } = await supabaseAdmin.rpc('submit_recommendation_atomic', {
      p_event_id: eventId,
      p_voter_uid: voterUid,
      p_selected_candidate_ids: selectedCandidateIds,
      p_ballot_id: ballotId,
      p_receipt_id: receiptId,
    });

    if (error) {
      return res.status(400).json({ error: error.message || 'Gagal mengirim rekomendasi.' });
    }

    await supabaseAdmin.from('audit_logs').insert({
      log_id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      actor_uid: voterUid,
      actor_name: req.profile?.name || req.authUser.displayName || 'Pengguna',
      action: 'KIRIM_PARTISIPASI',
      target_type: 'voter_participation',
      target_id: eventId,
      timestamp: new Date().toISOString(),
      description: 'Pengguna menyelesaikan pengiriman rekomendasi.',
    });

    return res.json(data);
  });

  // --- Tallies ---
  app.post('/api/tallies/publish', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminOrPimpinanUser(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const tally = req.body?.tally;
    if (!tally || !isValidId(tally.event_id)) {
      return res.status(400).json({ error: 'Data rekapitulasi tidak valid.' });
    }
    const { error } = await supabaseAdmin.from('event_tallies').upsert(
      {
        event_id: tally.event_id,
        total_ballots: Number(tally.total_ballots) || 0,
        total_selections: Number(tally.total_selections) || 0,
        candidate_counts: tally.candidate_counts || {},
        is_published: Boolean(tally.is_published),
        published_at: new Date().toISOString(),
        published_by: req.authUser?.uid || '',
      },
      { onConflict: 'event_id' }
    );
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Announcements ---
  app.post('/api/announcements', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat mengelola pengumuman.' });
    }
    const { ann, isNew } = req.body || {};
    if (!ann || !isValidId(ann.announcement_id)) {
      return res.status(400).json({ error: 'ID pengumuman tidak valid.' });
    }
    const payload = {
      announcement_id: ann.announcement_id,
      title: clampStr(ann.title, 180),
      content: clampStr(ann.content, 2000),
      is_active: Boolean(ann.is_active),
    };
    if (isNew) {
      const { error } = await supabaseAdmin
        .from('announcements')
        .insert({ ...payload, created_at: new Date().toISOString() });
      if (error) return res.status(500).json({ error: error.message });
    } else {
      const { error } = await supabaseAdmin
        .from('announcements')
        .update(payload)
        .eq('announcement_id', ann.announcement_id);
      if (error) return res.status(500).json({ error: error.message });
    }
    return res.json({ ok: true });
  });

  app.delete('/api/announcements/:id', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat menghapus pengumuman.' });
    }
    const id = String(req.params.id || '');
    if (!isValidId(id)) return res.status(400).json({ error: 'ID tidak valid.' });
    const { error } = await supabaseAdmin.from('announcements').delete().eq('announcement_id', id);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Notifications ---
  app.post('/api/notifications', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat mengirim notifikasi.' });
    }
    const notif = req.body?.notif;
    if (!notif || !isValidId(notif.notification_id)) {
      return res.status(400).json({ error: 'ID notifikasi tidak valid.' });
    }
    const { error } = await supabaseAdmin.from('notifications').insert({
      notification_id: notif.notification_id,
      target_uid: clampStr(notif.target_uid, 128),
      title: clampStr(notif.title, 150),
      message: clampStr(notif.message, 550),
      type: notif.type || 'info',
      event_id: notif.event_id || null,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const id = String(req.params.id || '');
    if (!isValidId(id)) return res.status(400).json({ error: 'ID tidak valid.' });

    const { data: existingNotif } = await supabaseAdmin
      .from('notifications')
      .select('target_uid')
      .eq('notification_id', id)
      .maybeSingle();

    if (
      !isAdminUser(req) &&
      existingNotif &&
      existingNotif.target_uid !== req.authUser.uid &&
      existingNotif.target_uid !== 'all'
    ) {
      return res.status(403).json({ error: 'Anda tidak berhak menandai notifikasi ini.' });
    }

    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('notification_id', id);
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- System Settings ---
  app.put('/api/settings', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !isSuperAdminUser(req)) {
      return res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan sistem.' });
    }
    const s = req.body?.settings;
    if (!s) return res.status(400).json({ error: 'Payload pengaturan kosong.' });
    const { error } = await supabaseAdmin.from('system_settings').upsert(
      {
        id: 'app_config',
        app_name: clampStr(s.app_name, 110),
        full_name: clampStr(s.full_name, 190),
        slogan: clampStr(s.slogan, 190),
        institution_name: clampStr(s.institution_name, 140),
        contact_email: clampStr(s.contact_email, 150),
        contact_phone: clampStr(s.contact_phone, 70),
        contact_address: clampStr(s.contact_address, 280),
        registration_mode: ['terbuka', 'undangan', 'kombinasi'].includes(s.registration_mode)
          ? s.registration_mode
          : 'kombinasi',
        registration_open: Boolean(s.registration_open),
        default_max_selections: Math.max(1, Math.min(25, Math.floor(Number(s.default_max_selections) || 1))),
        require_integrity_statement: Boolean(s.require_integrity_statement),
        report_footer_note: clampStr(s.report_footer_note, 550),
        updated_at: new Date().toISOString(),
        updated_by: req.authUser?.uid || '',
      },
      { onConflict: 'id' }
    );
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- Audit Logs ---
  app.post('/api/audit-logs', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const { logId, actorName, action, targetType, targetId, description } = req.body || {};
    const { error } = await supabaseAdmin.from('audit_logs').insert({
      log_id: isValidId(logId) ? logId : `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      actor_uid: req.authUser.uid,
      actor_name: clampStr(actorName || req.profile?.name || req.authUser.displayName, 120),
      action: clampStr(action, 80),
      target_type: clampStr(targetType, 64),
      target_id: clampStr(targetId, 128),
      timestamp: new Date().toISOString(),
      description: clampStr(description, 500),
    });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true });
  });

  // --- File Upload to Supabase Storage ---
  app.post('/api/upload', requireAuth, async (req: AuthedRequest, res) => {
    if (!supabaseAdmin || !req.authUser || !isActiveAccount(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const folder = String(req.body?.folder || '');
    const targetId = String(req.body?.targetId || '');
    const fileName = String(req.body?.fileName || 'file');
    const contentType = String(req.body?.contentType || '');
    const base64Data = String(req.body?.base64Data || '');

    const allowedFolders = ['candidate_documents', 'candidate_photos', 'user_photos'];
    if (!allowedFolders.includes(folder) || !isValidId(targetId)) {
      return res.status(400).json({ error: 'Target folder atau ID unggahan tidak valid.' });
    }

    const allowedTypes =
      folder === 'candidate_documents'
        ? ['application/pdf', 'image/jpeg', 'image/png']
        : ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(contentType)) {
      return res.status(400).json({ error: 'Format file tidak didukung.' });
    }

    const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(rawBase64, 'base64');
    const maxBytes = folder === 'candidate_documents' ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxBytes) {
      return res.status(400).json({ error: 'Ukuran berkas melebihi batas yang diizinkan.' });
    }

    try {
      await ensureStorageBucket();
      const safeName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const objectPath = `${folder}/${targetId}/${safeName}`;
      const { error: upErr } = await supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
        });
      if (upErr) {
        return res.status(500).json({ error: upErr.message });
      }
      const { data: pub } = supabaseAdmin.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
      return res.json({ url: pub.publicUrl });
    } catch (err: unknown) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah berkas ke Supabase Storage.',
      });
    }
  });

  // --- Vite / Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/auth/callback')) {
          return next();
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIPANDU UKIN server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
