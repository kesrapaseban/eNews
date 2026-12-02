import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import {
  formatRupiah,
  getDefaultChats,
  getDefaultStories,
  getDefaultCallLogs,
  getDefaultSettings,
  getDefaultTierConfig,
} from './src/data/constants.ts';
import type {
  AdminAuditLog,
  AdminMediaItem,
  AdminOverviewPayload,
  AppSettings,
  CallLogItem,
  ChatMessage,
  ChatThread,
  DirectoryUser,
  FeatureKey,
  FeatureMatrix,
  ManagedUserRecord,
  PlanTier,
  RegisteredDeviceRecord,
  StoryItem,
  SubscriptionPlanOption,
  TierConfig,
  UpgradeRequestRecord,
  UserProfile,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIMARY_OWNER_EMAIL = 'kesrapaseban@gmail.com';
const ALLOWED_FEATURE_KEYS: FeatureKey[] = [
  'onceView',
  'disappearing',
  'videoCall',
  'liveLocation',
  'polls',
  'decoyMode',
  'privacyBlur',
  'customThemes',
  'backupExport',
  'unlimitedChats',
];

interface ClientMeta {
  clientId: string;
  userId?: string;
  name?: string;
  username?: string;
  identifier?: string;
  bio?: string;
  color?: string;
}

interface StoredPasswordHash {
  salt: string;
  hash: string;
}

interface InternalUserRecord extends ManagedUserRecord {
  passwordHash?: StoredPasswordHash;
}

interface SessionRecord {
  token: string;
  userId: string;
  identifier: string;
  expiresAt: number;
}

function hashSecret(plain: string): StoredPasswordHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifySecret(plain: string, stored?: StoredPasswordHash | null): boolean {
  if (!stored || !stored.salt || !stored.hash) return false;
  const derived = crypto.scryptSync(plain, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

function toPublicUserProfile(rec: InternalUserRecord): UserProfile {
  return {
    id: rec.id,
    name: rec.name,
    username: rec.username,
    bio: rec.bio,
    avatarColor: rec.avatarColor,
    avatarPhoto: rec.avatarPhoto,
    identifier: rec.identifier,
    pin: rec.pin,
    plan: rec.plan,
    activePlanId: rec.activePlanId || null,
    activePlanName: rec.activePlanName || null,
    status: rec.status,
    isAdmin: rec.isAdmin,
    trialEndsAt: rec.trialEndsAt,
    paidUntil: rec.paidUntil,
    createdAt: rec.createdAt,
    lastActiveAt: rec.lastActiveAt,
    featureOverrides: { ...rec.featureOverrides },
  };
}

function toManagedUserView(rec: InternalUserRecord, onlineUserIds: Set<string>): ManagedUserRecord {
  return {
    id: rec.id,
    name: rec.name,
    username: rec.username,
    bio: rec.bio,
    avatarColor: rec.avatarColor,
    avatarPhoto: rec.avatarPhoto,
    identifier: rec.identifier,
    pin: rec.pin,
    plan: rec.plan,
    activePlanId: rec.activePlanId || null,
    activePlanName: rec.activePlanName || null,
    status: rec.status,
    isAdmin: rec.isAdmin,
    trialEndsAt: rec.trialEndsAt,
    paidUntil: rec.paidUntil,
    createdAt: rec.createdAt,
    lastActiveAt: rec.lastActiveAt,
    online: onlineUserIds.has(rec.id),
    settings: {
      ...rec.settings,
      gestures: { ...rec.settings.gestures },
    },
    featureOverrides: { ...rec.featureOverrides },
    notes: rec.notes || '',
  };
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  app.use(express.json({ limit: '12mb' }));

  // Allow native Capacitor Android/iOS WebView origins (https://localhost, capacitor://localhost)
  app.use((req, res, next) => {
    const origin = req.headers.origin || '';
    const allowedNativeOrigins = new Set([
      'https://localhost',
      'http://localhost',
      'http://localhost:3000',
      'capacitor://localhost',
      'ionic://localhost',
    ]);
    const appOrigin = (process.env.APP_URL || '').replace(/\/+$/, '');
    if (
      origin &&
      (allowedNativeOrigins.has(origin) ||
        (appOrigin && origin === appOrigin) ||
        /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // =========================================================================
  // SERVER-AUTHORITATIVE STATE
  // =========================================================================
  let chats: ChatThread[] = getDefaultChats();
  let stories: StoryItem[] = getDefaultStories();
  let callLogs: CallLogItem[] = getDefaultCallLogs();
  let tierConfig: TierConfig = getDefaultTierConfig();

  // Designated Admin Email Allowlist (from env + primary owner)
  const initialAllowlist = new Set<string>([PRIMARY_OWNER_EMAIL]);
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
  envAdmins.forEach((e) => initialAllowlist.add(e));
  const adminAllowlist = initialAllowlist;

  // Claimed Admin Passcode Hash (only used when process.env.ADMIN_PASSCODE is unset)
  let claimedAdminPasscodeHash: StoredPasswordHash | null = null;
  let claimedAdminBy: string | null = null;

  // Session stores (Bearer tokens held in memory on client, verified strictly on server)
  const userSessions = new Map<string, SessionRecord>();
  const adminSessions = new Map<string, SessionRecord>();
  const adminLoginAttempts = new Map<string, { count: number; resetAt: number }>();

  const now = Date.now();
  const DAY_MS = 1000 * 60 * 60 * 24;

  // Initial Managed Users Registry
  const managedUsers = new Map<string, InternalUserRecord>();
  const seedUsers: InternalUserRecord[] = [
    {
      id: 'usr_owner_admin',
      name: 'Super Admin MetroBerita',
      username: 'super_admin',
      bio: 'Administrator Utama • Manajemen Sistem & Privasi',
      avatarColor: 'bg-blue-600',
      avatarPhoto: null,
      identifier: PRIMARY_OWNER_EMAIL,
      pin: '1234',
      plan: 'paid',
      status: 'active',
      isAdmin: true,
      trialEndsAt: null,
      paidUntil: now + DAY_MS * 365,
      createdAt: now - DAY_MS * 45,
      lastActiveAt: now,
      online: false,
      settings: getDefaultSettings(),
      featureOverrides: {},
      notes: 'Pemilik utama sistem dengan akses penuh ke Admin Console.',
    },
    {
      id: 'usr_raka',
      name: 'Raka Pratama',
      username: 'raka_p',
      bio: 'Koordinator Operasional • Enkripsi Aktif',
      avatarColor: 'bg-emerald-600',
      avatarPhoto: null,
      identifier: 'raka.pratama@metroberita.id',
      pin: '4321',
      plan: 'paid',
      status: 'active',
      isAdmin: false,
      trialEndsAt: null,
      paidUntil: now + DAY_MS * 90,
      createdAt: now - DAY_MS * 30,
      lastActiveAt: now - 1000 * 60 * 6,
      online: false,
      settings: { ...getDefaultSettings(), portalName: 'WartaNusantara', newsTheme: 'red' },
      featureOverrides: {},
      notes: 'Pelanggan Pro aktif (Paket Tahunan).',
    },
    {
      id: 'usr_dina',
      name: 'Dina Kartika',
      username: 'dina_k',
      bio: 'Analis Media • Jakarta',
      avatarColor: 'bg-purple-600',
      avatarPhoto: null,
      identifier: 'dina.kartika@metroberita.id',
      pin: '2580',
      plan: 'trial',
      status: 'active',
      isAdmin: false,
      trialEndsAt: now + DAY_MS * 3,
      paidUntil: null,
      createdAt: now - DAY_MS * 4,
      lastActiveAt: now - 1000 * 60 * 48,
      online: false,
      settings: { ...getDefaultSettings(), vaultTheme: 'royalAmethyst' },
      featureOverrides: { liveLocation: true },
      notes: 'Trial dengan override khusus Lokasi Live GPS.',
    },
  ];
  seedUsers.forEach((u) => managedUsers.set(u.id, u));

  const upgradeRequests: UpgradeRequestRecord[] = [
    {
      id: 'upg_seed_1',
      userId: 'usr_dina',
      userName: 'Dina Kartika',
      identifier: 'dina.kartika@metroberita.id',
      billingCycle: 'monthly',
      planId: 'pkg_monthly',
      planName: 'Pro Bulanan',
      durationDays: 30,
      priceLabel: 'Rp 49.000',
      paymentNote: 'Transfer BCA • Ref #MB-99412',
      status: 'pending',
      requestedAt: now - 1000 * 60 * 24,
    },
  ];

  const auditLogs: AdminAuditLog[] = [
    {
      id: 'aud_init_1',
      actor: PRIMARY_OWNER_EMAIL,
      action: 'SYSTEM_INIT',
      target: 'Tier Matrix',
      detail: 'Konfigurasi paket Uji Coba Pro (7 hari) & Berbayar Pro aktif.',
      timestamp: now - 1000 * 60 * 60,
    },
  ];

  // Device Registry to detect & block duplicate registrations from the same device
  const registeredDevices = new Map<string, RegisteredDeviceRecord>();

  function getServerFallbackFingerprint(req: express.Request): string {
    const ua = String(req.headers['user-agent'] || '').trim();
    const lang = String(req.headers['accept-language'] || '').trim();
    const raw = `${ua}|${lang}`;
    return `srv_${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32)}`;
  }

  function findRegisteredDevice(
    deviceId?: string,
    deviceFingerprint?: string
  ): RegisteredDeviceRecord | undefined {
    const cleanId = (deviceId || '').trim();
    const cleanFp = (deviceFingerprint || '').trim();
    for (const rec of registeredDevices.values()) {
      if (cleanId && cleanId !== 'dev_fallback' && rec.deviceId && rec.deviceId === cleanId) {
        return rec;
      }
      if (cleanFp && rec.deviceFingerprint && rec.deviceFingerprint === cleanFp) {
        return rec;
      }
    }
    return undefined;
  }

  function appendAuditLog(actor: string, action: string, target: string, detail: string) {
    auditLogs.unshift({
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      actor,
      action,
      target,
      detail,
      timestamp: Date.now(),
    });
    if (auditLogs.length > 150) auditLogs.length = 150;
  }

  function isDesignatedAdminEmail(identifier: string): boolean {
    const email = normalizeEmail(identifier);
    if (!email) return false;
    if (adminAllowlist.has(email)) return true;
    for (const u of managedUsers.values()) {
      if (normalizeEmail(u.identifier) === email && u.isAdmin) return true;
    }
    return false;
  }

  function findUserByIdentifier(identifier: string): InternalUserRecord | undefined {
    const norm = normalizeEmail(identifier);
    for (const u of managedUsers.values()) {
      if (normalizeEmail(u.identifier) === norm) return u;
    }
    return undefined;
  }

  function createSessionToken(
    store: Map<string, SessionRecord>,
    userId: string,
    identifier: string,
    ttlMs: number
  ): string {
    const token = crypto.randomBytes(32).toString('hex');
    store.set(token, {
      token,
      userId,
      identifier: normalizeEmail(identifier),
      expiresAt: Date.now() + ttlMs,
    });
    return token;
  }

  function extractBearerToken(req: express.Request): string | null {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return null;
    return auth.slice(7).trim() || null;
  }

  function getValidSession(
    store: Map<string, SessionRecord>,
    token: string | null
  ): SessionRecord | null {
    if (!token) return null;
    const sess = store.get(token);
    if (!sess) return null;
    if (Date.now() > sess.expiresAt) {
      store.delete(token);
      return null;
    }
    return sess;
  }

  function requireUserAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const token = extractBearerToken(req);
    const sess = getValidSession(userSessions, token);
    if (!sess) {
      res.status(401).json({ error: 'Sesi pengguna tidak valid atau kedaluwarsa.' });
      return;
    }
    const user = managedUsers.get(sess.userId);
    if (!user) {
      res.status(401).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'Akun Anda sedang ditangguhkan oleh Administrator.' });
      return;
    }
    (req as express.Request & { authUser?: InternalUserRecord }).authUser = user;
    next();
  }

  function requireAdminAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const token = extractBearerToken(req);
    const sess = getValidSession(adminSessions, token);
    if (!sess || !isDesignatedAdminEmail(sess.identifier)) {
      res.status(403).json({ error: 'Akses ditolak. Hanya admin terdaftar yang diizinkan.' });
      return;
    }
    (req as express.Request & { adminSession?: SessionRecord }).adminSession = sess;
    next();
  }

  const clientMetaMap = new Map<WebSocket, ClientMeta>();

  function getOnlineUserIds(): Set<string> {
    const ids = new Set<string>();
    clientMetaMap.forEach((meta) => {
      if (meta.userId) ids.add(meta.userId);
    });
    return ids;
  }

  function getOnlinePeers(): DirectoryUser[] {
    const seen = new Set<string>();
    const peers: DirectoryUser[] = [];
    clientMetaMap.forEach((meta) => {
      if (meta.username && !seen.has(meta.username)) {
        seen.add(meta.username);
        peers.push({
          id: meta.userId || `live_${meta.username}`,
          name: meta.name || meta.username,
          username: meta.username,
          phone: 'Perangkat Aktif Real-Time',
          bio: meta.bio || 'Terhubung via WebSocket E2EE 🔒',
          color: meta.color || 'bg-emerald-600',
          online: true,
          verified: true,
          isLivePeer: true,
        });
      }
    });
    return peers;
  }

  function getDirectoryUsers(): DirectoryUser[] {
    const onlineIds = getOnlineUserIds();
    const list: DirectoryUser[] = [];
    managedUsers.forEach((u) => {
      if (u.status === 'suspended') return;
      list.push({
        id: u.id,
        name: u.name,
        username: u.username,
        phone: u.plan === 'paid' ? 'Pengguna Pro • Terverifikasi' : 'Pengguna MetroBerita',
        bio: u.bio || 'Tersedia • Enkripsi E2EE 🔒',
        color: u.avatarColor || 'bg-emerald-600',
        online: onlineIds.has(u.id),
        verified: u.plan === 'paid' || u.isAdmin,
        isLivePeer: onlineIds.has(u.id),
      });
    });
    return list;
  }

  function broadcast(payload: Record<string, unknown>, exclude?: WebSocket) {
    const raw = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    });
  }

  function sendToUserSockets(userId: string, payload: Record<string, unknown>) {
    const raw = JSON.stringify(payload);
    clientMetaMap.forEach((meta, client) => {
      if (meta.userId === userId && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    });
  }

  function extractMediaGallery(): AdminMediaItem[] {
    const items: AdminMediaItem[] = [];
    chats.forEach((chat) => {
      chat.messages.forEach((m) => {
        if (m.onceView) {
          items.push({
            id: `media_${m.id}`,
            source: 'chat',
            chatId: chat.id,
            chatName: chat.name,
            senderName: m.senderName || (m.sender === 'me' ? 'Pengirim' : chat.name),
            mediaType: 'once_view',
            content: m.onceOpened ? null : m.content,
            caption: m.onceOpened
              ? 'Konten sekali lihat telah dibuka & dihancurkan'
              : m.type === 'image'
              ? 'Foto Sekali Lihat (Belum dibuka)'
              : 'Pesan Sekali Lihat (Belum dibuka)',
            onceOpened: !!m.onceOpened,
            timestamp: m.timestamp,
          });
          return;
        }
        if (m.type === 'image') {
          items.push({
            id: `media_${m.id}`,
            source: 'chat',
            chatId: chat.id,
            chatName: chat.name,
            senderName: m.senderName || (m.sender === 'me' ? 'Pengirim' : chat.name),
            mediaType: 'image',
            content: m.content,
            caption: m.caption,
            timestamp: m.timestamp,
          });
        } else if (m.type === 'voice') {
          items.push({
            id: `media_${m.id}`,
            source: 'chat',
            chatId: chat.id,
            chatName: chat.name,
            senderName: m.senderName || (m.sender === 'me' ? 'Pengirim' : chat.name),
            mediaType: 'voice',
            content: m.content,
            duration: m.meta?.duration || '0:05',
            timestamp: m.timestamp,
          });
        } else if (m.type === 'document') {
          items.push({
            id: `media_${m.id}`,
            source: 'chat',
            chatId: chat.id,
            chatName: chat.name,
            senderName: m.senderName || (m.sender === 'me' ? 'Pengirim' : chat.name),
            mediaType: 'document',
            content: m.content,
            fileName: m.meta?.fileName || m.content || 'Dokumen',
            fileSize: m.meta?.fileSize || '—',
            timestamp: m.timestamp,
          });
        } else if (m.type === 'location') {
          items.push({
            id: `media_${m.id}`,
            source: 'chat',
            chatId: chat.id,
            chatName: chat.name,
            senderName: m.senderName || (m.sender === 'me' ? 'Pengirim' : chat.name),
            mediaType: 'location',
            content: m.content,
            duration: m.meta?.duration,
            lat: m.meta?.lat,
            lng: m.meta?.lng,
            timestamp: m.timestamp,
          });
        }
      });
    });

    stories.forEach((st) => {
      if (st.image) {
        items.push({
          id: `story_${st.id}`,
          source: 'story',
          chatName: 'Status / Story 24 Jam',
          senderName: st.name,
          mediaType: 'story_image',
          content: st.image,
          caption: st.text,
          timestamp: st.createdAt || Date.now(),
        });
      }
    });

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }

  function buildAdminOverview(): AdminOverviewPayload {
    const onlineIds = getOnlineUserIds();
    const users = Array.from(managedUsers.values())
      .map((u) => toManagedUserView(u, onlineIds))
      .sort((a, b) => (b.isAdmin ? 1 : 0) - (a.isAdmin ? 1 : 0) || b.lastActiveAt - a.lastActiveAt);

    const media = extractMediaGallery();
    const totalMessages = chats.reduce((acc, c) => acc + c.messages.length, 0);

    const deviceList = Array.from(registeredDevices.values()).sort(
      (a, b) => b.registeredAt - a.registeredAt
    );

    return {
      users,
      chats,
      stories,
      callLogs,
      media,
      tierConfig,
      adminAllowlist: Array.from(adminAllowlist),
      registeredDevices: deviceList,
      auditLogs,
      upgradeRequests,
      stats: {
        totalUsers: users.length,
        onlineUsers: users.filter((u) => u.online).length,
        paidUsers: users.filter((u) => u.plan === 'paid').length,
        trialUsers: users.filter((u) => u.plan === 'trial').length,
        suspendedUsers: users.filter((u) => u.status === 'suspended').length,
        totalChats: chats.length,
        totalMessages,
        totalMedia: media.length,
        totalCalls: callLogs.length,
        pendingUpgrades: upgradeRequests.filter((r) => r.status === 'pending').length,
        blockedDevices: deviceList.length,
      },
      envPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()),
    };
  }

  // Server-side disappearing messages sweeper
  setInterval(() => {
    const currentNow = Date.now();
    const removedIds: { chatId: string; msgIds: string[] }[] = [];

    chats.forEach((chat) => {
      const expired = chat.messages.filter((m) => m.expiresAt && m.expiresAt <= currentNow);
      if (expired.length > 0) {
        const ids = expired.map((m) => m.id);
        chat.messages = chat.messages.filter((m) => !m.expiresAt || m.expiresAt > currentNow);
        removedIds.push({ chatId: chat.id, msgIds: ids });
      }
    });

    if (removedIds.length > 0) {
      broadcast({ type: 'msgs:purged', payload: removedIds });
    }
  }, 2000);

  // =========================================================================
  // PUBLIC & AUTH REST ENDPOINTS
  // =========================================================================
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      connectedClients: wss.clients.size,
      chatsCount: chats.length,
      usersCount: managedUsers.size,
    });
  });

  app.get('/api/tier-config', (_req, res) => {
    res.json({ tierConfig });
  });

  // Check whether current device has already been used to register an account
  app.post('/api/auth/device-check', (req, res) => {
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 80);
    const deviceFingerprint =
      String(req.body?.deviceFingerprint || '').trim().slice(0, 80) ||
      getServerFallbackFingerprint(req);

    const matched = findRegisteredDevice(deviceId, deviceFingerprint);
    if (matched) {
      res.json({
        blocked: true,
        username: matched.username,
        registeredAt: matched.registeredAt,
        message: `Perangkat ini sudah pernah digunakan untuk mendaftar akun (@${matched.username}). Pendaftaran akun baru dari perangkat ini diblokir.`,
      });
      return;
    }

    res.json({ blocked: false });
  });

  // Register new user (mandatory unique immutable username + device anti-duplicate block + automatic 7-day Pro Trial)
  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 60);
    const rawUsername = String(req.body?.username || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
    const password = String(req.body?.password || '');
    const pin = String(req.body?.pin || '1234').trim();
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 80);
    const deviceFingerprint =
      String(req.body?.deviceFingerprint || '').trim().slice(0, 80) ||
      getServerFallbackFingerprint(req);
    const deviceLabel = String(req.body?.deviceLabel || 'Perangkat Tidak Dikenal')
      .trim()
      .slice(0, 80);

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9_.]{3,24}$/.test(rawUsername)) {
      res.status(400).json({
        error:
          'Username wajib diisi (3–24 karakter, hanya huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (identifier.length < 3) {
      res.status(400).json({ error: 'Email atau nomor HP minimal 3 karakter.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi harus 4 hingga 128 karakter.' });
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'PIN rahasia harus terdiri dari 4 digit angka.' });
      return;
    }

    const isAdmin = isDesignatedAdminEmail(identifier);

    // Block repeat registration if this device was already used (except designated admin)
    if (!isAdmin) {
      const existingDevice = findRegisteredDevice(deviceId, deviceFingerprint);
      if (existingDevice) {
        res.status(403).json({
          error: `Perangkat ini sudah pernah dipakai mendaftar (@${existingDevice.username}). Pendaftaran akun baru dari perangkat ini diblokir. Silakan masuk menggunakan akun yang sudah terdaftar.`,
          deviceBlocked: true,
          username: existingDevice.username,
        });
        return;
      }
    }

    const existing = findUserByIdentifier(identifier);
    if (existing) {
      res.status(409).json({ error: 'Email/HP tersebut sudah terdaftar. Silakan gunakan tab Masuk.' });
      return;
    }

    // Ensure unique username across all registered accounts
    for (const u of managedUsers.values()) {
      if (u.username.toLowerCase() === rawUsername) {
        res.status(409).json({
          error: `Username @${rawUsername} sudah digunakan. Silakan pilih username lain.`,
        });
        return;
      }
    }

    const ts = Date.now();
    const newUser: InternalUserRecord = {
      id: `usr_${ts}_${crypto.randomBytes(3).toString('hex')}`,
      name,
      username: rawUsername,
      bio: isAdmin
        ? 'Administrator Sistem • Enkripsi E2EE'
        : `Pengguna Uji Coba Pro ${tierConfig.trialDays} Hari • Enkripsi Aktif`,
      avatarColor: isAdmin ? 'bg-blue-600' : 'bg-emerald-600',
      avatarPhoto: null,
      identifier,
      pin,
      plan: isAdmin ? 'paid' : 'trial',
      status: 'active',
      isAdmin,
      trialEndsAt: isAdmin ? null : ts + DAY_MS * tierConfig.trialDays,
      paidUntil: isAdmin ? ts + DAY_MS * 365 : null,
      createdAt: ts,
      lastActiveAt: ts,
      online: true,
      settings: getDefaultSettings(),
      featureOverrides: {},
      passwordHash: hashSecret(password),
      notes: isAdmin
        ? 'Terdaftar sebagai Admin.'
        : `Pendaftaran baru (Otomatis Uji Coba Pro ${tierConfig.trialDays} Hari • ${deviceLabel}).`,
    };

    managedUsers.set(newUser.id, newUser);

    if (!isAdmin) {
      const deviceKey = deviceId && deviceId !== 'dev_fallback' ? deviceId : deviceFingerprint;
      registeredDevices.set(deviceKey, {
        deviceKey,
        deviceId: deviceId || deviceKey,
        deviceFingerprint,
        deviceLabel,
        userId: newUser.id,
        username: newUser.username,
        identifier: newUser.identifier,
        registeredAt: ts,
      });
      appendAuditLog(
        newUser.identifier,
        'DEVICE_REGISTERED',
        `@${newUser.username}`,
        `Perangkat terkunci untuk pendaftaran (${deviceLabel}).`
      );
    }

    const token = createSessionToken(userSessions, newUser.id, newUser.identifier, DAY_MS * 7);

    broadcast({
      type: 'presence:update',
      payload: {
        onlinePeers: getOnlinePeers(),
        directoryUsers: getDirectoryUsers(),
        connectedCount: wss.clients.size,
      },
    });

    res.status(201).json({
      token,
      user: toPublicUserProfile(newUser),
      settings: newUser.settings,
      tierConfig,
      message: isAdmin
        ? 'Akun Admin berhasil dibuat!'
        : `Pendaftaran berhasil! Anda otomatis mendapatkan Uji Coba Pro ${tierConfig.trialDays} hari.`,
    });
  });

  // Standard user login (also used by designated Admin; Admin panel opens inside user menu)
  app.post('/api/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
    const password = String(req.body?.password || '');

    if (identifier.length < 3 || password.length < 4) {
      res.status(400).json({ error: 'Email/HP atau kata sandi tidak valid (minimal 4 karakter).' });
      return;
    }

    let user = findUserByIdentifier(identifier);

    if (user) {
      if (user.status === 'suspended') {
        res.status(403).json({ error: 'Akun Anda sedang ditangguhkan oleh Administrator.' });
        return;
      }
      if (user.passwordHash) {
        if (!verifySecret(password, user.passwordHash)) {
          res.status(401).json({ error: 'Kata sandi tidak sesuai.' });
          return;
        }
      } else if (isDesignatedAdminEmail(user.identifier)) {
        const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
        if (envPasscode && !timingSafeStringEqual(password, envPasscode)) {
          res.status(401).json({ error: 'Kata sandi tidak sesuai dengan kredensial Admin.' });
          return;
        }
        user.passwordHash = hashSecret(password);
      } else {
        user.passwordHash = hashSecret(password);
      }
      user.lastActiveAt = Date.now();
      user.isAdmin = isDesignatedAdminEmail(user.identifier);
    } else {
      const isAdmin = isDesignatedAdminEmail(identifier);
      if (!isAdmin) {
        res.status(401).json({
          error: 'Akun tidak ditemukan. Silakan daftar terlebih dahulu melalui tab Daftar Baru.',
        });
        return;
      }
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      if (envPasscode && !timingSafeStringEqual(password, envPasscode)) {
        res.status(401).json({ error: 'Kata sandi tidak sesuai dengan kredensial Admin.' });
        return;
      }
      const displayName = identifier.includes('@') ? identifier.split('@')[0] : 'Admin';
      let baseUsername =
        displayName.toLowerCase().replace(/[^a-z0-9_.]/g, '_').slice(0, 20) || 'admin';
      if (baseUsername.length < 3) baseUsername = `${baseUsername}_adm`;
      let finalUsername = baseUsername;
      let suffix = 1;
      while (Array.from(managedUsers.values()).some((u) => u.username === finalUsername)) {
        finalUsername = `${baseUsername}_${suffix++}`;
      }

      const ts = Date.now();
      user = {
        id: `usr_${ts}_${crypto.randomBytes(3).toString('hex')}`,
        name: displayName,
        username: finalUsername,
        bio: 'Administrator Sistem • E2EE',
        avatarColor: 'bg-blue-600',
        avatarPhoto: null,
        identifier,
        pin: '1234',
        plan: 'paid',
        status: 'active',
        isAdmin: true,
        trialEndsAt: null,
        paidUntil: ts + DAY_MS * 365,
        createdAt: ts,
        lastActiveAt: ts,
        online: true,
        settings: getDefaultSettings(),
        featureOverrides: {},
        passwordHash: hashSecret(password),
        notes: 'Admin masuk pertama kali.',
      };
      managedUsers.set(user.id, user);
    }

    const token = createSessionToken(userSessions, user.id, user.identifier, DAY_MS * 7);
    res.json({
      token,
      user: toPublicUserProfile(user),
      settings: user.settings,
      tierConfig,
      message: user.isAdmin
        ? `Selamat datang Admin! Buka Panel Admin melalui tab Akun di Vault (PIN: ${user.pin}).`
        : user.plan === 'paid'
        ? 'Selamat datang kembali (Paket Pro Berbayar)!'
        : `Berhasil masuk (Mode Uji Coba Pro)! PIN Vault: ${user.pin}`,
    });
  });

  app.get('/api/auth/me', requireUserAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: InternalUserRecord }).authUser;
    authUser.isAdmin = isDesignatedAdminEmail(authUser.identifier);
    res.json({
      user: toPublicUserProfile(authUser),
      settings: authUser.settings,
      tierConfig,
    });
  });

  // Sync user profile & settings snapshot (username is strictly immutable)
  app.post('/api/user/sync', requireUserAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: InternalUserRecord }).authUser;
    const { profilePatch, settingsPatch } = req.body || {};

    if (profilePatch && typeof profilePatch === 'object') {
      if (typeof profilePatch.name === 'string' && profilePatch.name.trim()) {
        authUser.name = profilePatch.name.trim().slice(0, 60);
      }
      // Note: authUser.username is immutable after registration and cannot be edited
      if (typeof profilePatch.bio === 'string') {
        authUser.bio = profilePatch.bio.slice(0, 140);
      }
      if (typeof profilePatch.avatarColor === 'string') {
        authUser.avatarColor = profilePatch.avatarColor.slice(0, 40);
      }
      if (profilePatch.avatarPhoto === null || typeof profilePatch.avatarPhoto === 'string') {
        authUser.avatarPhoto = profilePatch.avatarPhoto;
      }
      if (typeof profilePatch.pin === 'string' && /^\d{4}$/.test(profilePatch.pin)) {
        authUser.pin = profilePatch.pin;
      }
    }

    if (settingsPatch && typeof settingsPatch === 'object') {
      authUser.settings = {
        ...authUser.settings,
        ...settingsPatch,
        gestures: {
          ...authUser.settings.gestures,
          ...(settingsPatch.gestures || {}),
        },
      };
    }

    authUser.lastActiveAt = Date.now();
    res.json({ ok: true, user: toPublicUserProfile(authUser) });
  });

  // Trial -> Paid Subscription Upgrade Request or Instant Activation using Dynamic Packages
  app.post('/api/subscription/upgrade', requireUserAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: InternalUserRecord }).authUser;
    const requestedPlanId = String(req.body?.planId || '').trim();
    const fallbackCycle = req.body?.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const instant = Boolean(req.body?.instant);
    const paymentNote = String(req.body?.paymentNote || '').trim().slice(0, 140);

    const activePlans = tierConfig.plans.filter((p) => p.active);
    let chosenPlan = requestedPlanId
      ? activePlans.find((p) => p.id === requestedPlanId)
      : undefined;
    if (!chosenPlan) {
      chosenPlan =
        activePlans.find((p) =>
          fallbackCycle === 'yearly' ? p.durationDays >= 300 : p.durationDays === 30
        ) || activePlans[0];
    }

    const days = chosenPlan ? chosenPlan.durationDays : fallbackCycle === 'yearly' ? 365 : 30;
    const planName = chosenPlan
      ? chosenPlan.name
      : fallbackCycle === 'yearly'
      ? 'Pro Tahunan'
      : 'Pro Bulanan';
    const planId = chosenPlan ? chosenPlan.id : `pkg_${fallbackCycle}`;
    const priceLabel = chosenPlan
      ? chosenPlan.priceLabel
      : fallbackCycle === 'yearly'
      ? tierConfig.yearlyPriceLabel
      : tierConfig.monthlyPriceLabel;
    const billingCycle: 'monthly' | 'yearly' | 'custom' =
      days === 30 ? 'monthly' : days >= 360 ? 'yearly' : 'custom';

    if (instant) {
      authUser.plan = 'paid';
      authUser.activePlanId = planId;
      authUser.activePlanName = planName;
      authUser.paidUntil = Date.now() + DAY_MS * days;
      authUser.trialEndsAt = null;
      const reqRec: UpgradeRequestRecord = {
        id: `upg_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        userId: authUser.id,
        userName: authUser.name,
        identifier: authUser.identifier,
        billingCycle,
        planId,
        planName,
        durationDays: days,
        priceLabel,
        paymentNote: paymentNote || `Aktivasi Instan ${planName}`,
        status: 'approved',
        requestedAt: Date.now(),
      };
      upgradeRequests.unshift(reqRec);
      appendAuditLog(
        authUser.identifier,
        'PLAN_UPGRADED',
        authUser.name,
        `Aktivasi ${planName} (${days} hari • ${priceLabel})`
      );

      sendToUserSockets(authUser.id, {
        type: 'user:admin_updated',
        payload: {
          user: toPublicUserProfile(authUser),
          settings: authUser.settings,
          notice: `Selamat! Paket ${planName} (${days} hari) Anda telah aktif.`,
        },
      });

      res.json({
        status: 'approved',
        user: toPublicUserProfile(authUser),
        message: `Paket ${planName} (${days} hari • ${priceLabel}) berhasil diaktifkan!`,
      });
      return;
    }

    const pendingRec: UpgradeRequestRecord = {
      id: `upg_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      userId: authUser.id,
      userName: authUser.name,
      identifier: authUser.identifier,
      billingCycle,
      planId,
      planName,
      durationDays: days,
      priceLabel,
      paymentNote: paymentNote || 'Menunggu verifikasi pembayaran oleh Admin',
      status: 'pending',
      requestedAt: Date.now(),
    };
    upgradeRequests.unshift(pendingRec);
    appendAuditLog(
      authUser.identifier,
      'UPGRADE_REQUESTED',
      authUser.name,
      `Permintaan ${planName} (${days} hari • ${priceLabel}) menunggu persetujuan Admin.`
    );

    res.status(202).json({
      status: 'pending',
      request: pendingRec,
      message: `Permintaan paket ${planName} dikirim ke Admin untuk verifikasi.`,
    });
  });

  // =========================================================================
  // ADMIN AUTHENTICATION (FIRST-RUN CLAIM OR ENV PASSCODE + DESIGNATED EMAIL)
  // =========================================================================
  app.get('/api/admin/status', (req, res) => {
    const emailParam = normalizeEmail(String(req.query?.email || ''));
    const envPasscodeConfigured = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const needsFirstRunClaim = !envPasscodeConfigured && !claimedAdminPasscodeHash;
    const isDesignated = emailParam ? isDesignatedAdminEmail(emailParam) : false;

    const bearer = extractBearerToken(req);
    const validAdmin = Boolean(getValidSession(adminSessions, bearer));

    res.json({
      envPasscodeConfigured,
      needsFirstRunClaim,
      isDesignated,
      authenticated: validAdmin,
      primaryOwnerHint: PRIMARY_OWNER_EMAIL,
    });
  });

  // Atomic one-time first-run admin setup/claim when process.env.ADMIN_PASSCODE is not set
  app.post('/api/admin/claim', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(409).json({
        error: 'Kredensial Admin sudah dikonfigurasi melalui environment server (ADMIN_PASSCODE).',
      });
      return;
    }
    if (claimedAdminPasscodeHash) {
      res.status(409).json({
        error: 'Kata sandi Admin sudah diklaim sebelumnya. Silakan masuk menggunakan kata sandi Admin Anda.',
      });
      return;
    }

    const email = normalizeEmail(String(req.body?.email || ''));
    const passcode = String(req.body?.passcode || '');

    if (!isDesignatedAdminEmail(email)) {
      res.status(403).json({
        error: 'Hanya email Admin yang ditentukan yang dapat mengklaim akses Admin Console.',
      });
      return;
    }
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Kata sandi Admin minimal 6 karakter.' });
      return;
    }

    claimedAdminPasscodeHash = hashSecret(passcode);
    claimedAdminBy = email;

    let adminUser = findUserByIdentifier(email);
    if (!adminUser) {
      const ts = Date.now();
      adminUser = {
        id: `usr_admin_${ts}`,
        name: email.split('@')[0],
        username: email.split('@')[0].replace(/[^a-z0-9]/g, '_'),
        bio: 'Administrator Utama',
        avatarColor: 'bg-blue-600',
        avatarPhoto: null,
        identifier: email,
        pin: '1234',
        plan: 'paid',
        status: 'active',
        isAdmin: true,
        trialEndsAt: null,
        paidUntil: ts + DAY_MS * 365,
        createdAt: ts,
        lastActiveAt: ts,
        online: true,
        settings: getDefaultSettings(),
        featureOverrides: {},
      };
      managedUsers.set(adminUser.id, adminUser);
    }

    const adminToken = createSessionToken(adminSessions, adminUser.id, email, 1000 * 60 * 60 * 8);
    const userToken = createSessionToken(userSessions, adminUser.id, email, DAY_MS * 7);
    appendAuditLog(email, 'ADMIN_CLAIMED', 'Admin Console', 'Setup kata sandi Admin pertama berhasil.');

    res.status(201).json({
      adminToken,
      userToken,
      user: toPublicUserProfile(adminUser),
      settings: adminUser.settings,
      tierConfig,
      message: 'Kata sandi Admin berhasil diatur & Anda masuk ke Panel Manajemen Admin.',
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'local';
    const currentNow = Date.now();
    const attempt = adminLoginAttempts.get(ip);
    if (attempt && attempt.count >= 8 && currentNow < attempt.resetAt) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login Admin. Coba lagi dalam 1 menit.',
      });
      return;
    }

    const email = normalizeEmail(String(req.body?.email || ''));
    const passcode = String(req.body?.passcode || '');

    if (!isDesignatedAdminEmail(email)) {
      res.status(403).json({
        error: 'Akses ditolak. Akun ini tidak terdaftar sebagai user Admin yang diizinkan.',
      });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    let valid = false;

    if (envPasscode) {
      valid = timingSafeStringEqual(passcode, envPasscode);
    } else if (claimedAdminPasscodeHash) {
      valid = verifySecret(passcode, claimedAdminPasscodeHash);
    } else {
      res.status(400).json({
        error: 'Kata sandi Admin belum diatur. Silakan selesaikan pengaturan awal Admin terlebih dahulu.',
        needsFirstRunClaim: true,
      });
      return;
    }

    if (!valid) {
      const nextCount = attempt && currentNow < attempt.resetAt ? attempt.count + 1 : 1;
      adminLoginAttempts.set(ip, { count: nextCount, resetAt: currentNow + 60_000 });
      res.status(401).json({ error: 'Kata sandi Admin tidak sesuai.' });
      return;
    }

    adminLoginAttempts.delete(ip);

    let adminUser = findUserByIdentifier(email);
    if (!adminUser) {
      const ts = Date.now();
      adminUser = {
        id: `usr_admin_${ts}`,
        name: email.split('@')[0],
        username: email.split('@')[0].replace(/[^a-z0-9]/g, '_'),
        bio: 'Administrator Sistem',
        avatarColor: 'bg-blue-600',
        avatarPhoto: null,
        identifier: email,
        pin: '1234',
        plan: 'paid',
        status: 'active',
        isAdmin: true,
        trialEndsAt: null,
        paidUntil: ts + DAY_MS * 365,
        createdAt: ts,
        lastActiveAt: ts,
        online: true,
        settings: getDefaultSettings(),
        featureOverrides: {},
      };
      managedUsers.set(adminUser.id, adminUser);
    }
    adminUser.lastActiveAt = currentNow;
    adminUser.isAdmin = true;

    const adminToken = createSessionToken(adminSessions, adminUser.id, email, 1000 * 60 * 60 * 8);
    const userToken = createSessionToken(userSessions, adminUser.id, email, DAY_MS * 7);
    appendAuditLog(email, 'ADMIN_LOGIN', 'Admin Console', 'Admin berhasil masuk.');

    res.json({
      adminToken,
      userToken,
      user: toPublicUserProfile(adminUser),
      settings: adminUser.settings,
      tierConfig,
      claimedBy: claimedAdminBy,
      message: 'Autentikasi Admin berhasil!',
    });
  });

  app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  // =========================================================================
  // PROTECTED ADMIN MANAGEMENT ENDPOINTS (ALL REQUIRE ADMIN BEARER TOKEN)
  // =========================================================================
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    res.json(buildAdminOverview());
  });

  // Update any user's profile, plan, expiry, status, admin flag, settings, and feature overrides
  app.patch('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const target = managedUsers.get(req.params.userId);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const body = req.body || {};
    const changes: string[] = [];

    if (typeof body.name === 'string' && body.name.trim()) {
      target.name = body.name.trim().slice(0, 60);
      changes.push('profil');
    }
    // Username is immutable and never altered
    if (typeof body.bio === 'string') {
      target.bio = body.bio.slice(0, 140);
    }
    if (typeof body.pin === 'string' && /^\d{4}$/.test(body.pin)) {
      target.pin = body.pin;
      changes.push('PIN');
    }
    if (typeof body.notes === 'string') {
      target.notes = body.notes.slice(0, 300);
    }

    if (body.plan === 'trial' || body.plan === 'paid') {
      const prevPlan = target.plan;
      target.plan = body.plan as PlanTier;
      if (target.plan === 'paid') {
        target.trialEndsAt = null;
        if (!target.paidUntil || target.paidUntil < Date.now()) {
          target.paidUntil = Date.now() + DAY_MS * 30;
        }
      } else {
        target.paidUntil = null;
        target.activePlanId = null;
        target.activePlanName = null;
        if (!target.trialEndsAt || target.trialEndsAt < Date.now()) {
          target.trialEndsAt = Date.now() + DAY_MS * tierConfig.trialDays;
        }
      }
      if (prevPlan !== target.plan) {
        changes.push(`paket -> ${target.plan.toUpperCase()}`);
      }
    }

    if (typeof body.assignPlanId === 'string' && body.assignPlanId.trim()) {
      const matchedPkg = tierConfig.plans.find((p) => p.id === body.assignPlanId.trim());
      if (matchedPkg) {
        target.plan = 'paid';
        target.activePlanId = matchedPkg.id;
        target.activePlanName = matchedPkg.name;
        target.trialEndsAt = null;
        target.paidUntil = Date.now() + DAY_MS * matchedPkg.durationDays;
        changes.push(`paket ${matchedPkg.name} (${matchedPkg.durationDays} hr)`);
      }
    }

    if (body.expireTrialNow === true) {
      target.plan = 'trial';
      target.paidUntil = null;
      target.trialEndsAt = Date.now() - 1000;
      changes.push('masa uji coba diakhiri');
    }

    if (typeof body.extendDays === 'number' && body.extendDays > 0 && body.extendDays <= 3650) {
      if (target.plan === 'paid') {
        const base = target.paidUntil && target.paidUntil > Date.now() ? target.paidUntil : Date.now();
        target.paidUntil = base + DAY_MS * body.extendDays;
      } else {
        const base = target.trialEndsAt && target.trialEndsAt > Date.now() ? target.trialEndsAt : Date.now();
        target.trialEndsAt = base + DAY_MS * body.extendDays;
      }
      changes.push(`+${body.extendDays} hari`);
    }

    if (body.status === 'active' || body.status === 'suspended') {
      if (normalizeEmail(target.identifier) === PRIMARY_OWNER_EMAIL && body.status === 'suspended') {
        res.status(400).json({ error: 'Akun pemilik utama tidak dapat ditangguhkan.' });
        return;
      }
      target.status = body.status;
      changes.push(`status -> ${body.status}`);
    }

    if (typeof body.isAdmin === 'boolean') {
      const email = normalizeEmail(target.identifier);
      if (email === PRIMARY_OWNER_EMAIL && !body.isAdmin) {
        res.status(400).json({ error: 'Hak Admin pemilik utama tidak dapat dicabut.' });
        return;
      }
      target.isAdmin = body.isAdmin;
      if (body.isAdmin) {
        adminAllowlist.add(email);
      } else {
        adminAllowlist.delete(email);
      }
      changes.push(body.isAdmin ? 'beri akses Admin' : 'cabut akses Admin');
    }

    if (body.featureOverrides && typeof body.featureOverrides === 'object') {
      const cleaned: Partial<Record<FeatureKey, boolean>> = {};
      ALLOWED_FEATURE_KEYS.forEach((k) => {
        if (typeof body.featureOverrides[k] === 'boolean') {
          cleaned[k] = body.featureOverrides[k];
        }
      });
      target.featureOverrides = cleaned;
      changes.push('override fitur');
    }

    if (body.settings && typeof body.settings === 'object') {
      const sp = body.settings as Partial<AppSettings>;
      target.settings = {
        ...target.settings,
        ...(typeof sp.portalName === 'string' && sp.portalName.trim()
          ? { portalName: sp.portalName.trim().slice(0, 40) }
          : {}),
        ...(sp.colorMode === 'dark' || sp.colorMode === 'light' ? { colorMode: sp.colorMode } : {}),
        ...(sp.newsTheme ? { newsTheme: sp.newsTheme } : {}),
        ...(sp.vaultTheme ? { vaultTheme: sp.vaultTheme } : {}),
        ...(sp.wallpaper ? { wallpaper: sp.wallpaper } : {}),
        ...(sp.notifStyle ? { notifStyle: sp.notifStyle } : {}),
        ...(typeof sp.showMicrodot === 'boolean' ? { showMicrodot: sp.showMicrodot } : {}),
        ...(typeof sp.decoyEnabled === 'boolean' ? { decoyEnabled: sp.decoyEnabled } : {}),
        ...(typeof sp.decoyPin === 'string' && /^\d{4}$/.test(sp.decoyPin)
          ? { decoyPin: sp.decoyPin }
          : {}),
        ...(typeof sp.biometricEnabled === 'boolean' ? { biometricEnabled: sp.biometricEnabled } : {}),
        ...(typeof sp.autoLockOnBlur === 'boolean' ? { autoLockOnBlur: sp.autoLockOnBlur } : {}),
        ...(typeof sp.idleLockSeconds === 'number' && Number.isFinite(sp.idleLockSeconds)
          ? { idleLockSeconds: Math.max(0, Math.min(3600, Math.round(sp.idleLockSeconds))) }
          : {}),
      };
      changes.push('pengaturan aplikasi');
    }

    appendAuditLog(
      adminSession.identifier,
      'USER_UPDATED',
      `${target.name} (${target.identifier})`,
      changes.length > 0 ? `Diperbarui: ${changes.join(', ')}` : 'Detail pengguna disimpan'
    );

    // Push live real-time update directly to the affected user's connected devices!
    sendToUserSockets(target.id, {
      type: 'user:admin_updated',
      payload: {
        user: toPublicUserProfile(target),
        settings: target.settings,
        notice:
          target.status === 'suspended'
            ? 'Akun Anda telah ditangguhkan oleh Administrator.'
            : 'Administrator memperbarui profil, paket, atau pengaturan akun Anda.',
      },
    });

    res.json({ ok: true, overview: buildAdminOverview() });
  });

  app.delete('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const target = managedUsers.get(req.params.userId);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (normalizeEmail(target.identifier) === PRIMARY_OWNER_EMAIL) {
      res.status(400).json({ error: 'Akun pemilik utama tidak dapat dihapus.' });
      return;
    }
    managedUsers.delete(target.id);
    adminAllowlist.delete(normalizeEmail(target.identifier));
    sendToUserSockets(target.id, {
      type: 'user:admin_updated',
      payload: {
        user: { ...toPublicUserProfile(target), status: 'suspended' },
        notice: 'Akun Anda telah dihapus oleh Administrator.',
      },
    });
    appendAuditLog(adminSession.identifier, 'USER_DELETED', target.identifier, `Menghapus user ${target.name}.`);
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Admin Chat & Media Moderation
  app.delete('/api/admin/chats/:chatId/messages/:msgId', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const { chatId, msgId } = req.params;
    const chat = chats.find((c) => c.id === chatId);
    if (!chat) {
      res.status(404).json({ error: 'Obrolan tidak ditemukan.' });
      return;
    }
    const before = chat.messages.length;
    chat.messages = chat.messages.filter((m) => m.id !== msgId);
    if (chat.messages.length !== before) {
      broadcast({ type: 'msg:deleted', payload: { chatId, msgId } });
      appendAuditLog(adminSession.identifier, 'MSG_DELETED', chat.name, `Menghapus pesan ${msgId}`);
    }
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  app.delete('/api/admin/chats/:chatId', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const { chatId } = req.params;
    const chat = chats.find((c) => c.id === chatId);
    if (!chat) {
      res.status(404).json({ error: 'Obrolan tidak ditemukan.' });
      return;
    }
    chats = chats.filter((c) => c.id !== chatId);
    broadcast({ type: 'chat:deleted', payload: { chatId } });
    appendAuditLog(adminSession.identifier, 'CHAT_DELETED', chat.name, 'Menghapus seluruh ruang obrolan.');
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  app.delete('/api/admin/stories/:storyId', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const { storyId } = req.params;
    stories = stories.filter((s) => s.id !== storyId);
    broadcast({ type: 'story:deleted', payload: { storyId } });
    appendAuditLog(adminSession.identifier, 'STORY_DELETED', storyId, 'Menghapus status/story pengguna.');
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Update Global Tier, Dynamic Packages (Duration, Price, Features) & Feature Matrix Config
  app.patch('/api/admin/config', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const body = req.body || {};

    if (typeof body.trialDays === 'number' && body.trialDays >= 1 && body.trialDays <= 365) {
      tierConfig.trialDays = Math.round(body.trialDays);
    }
    if (typeof body.trialMaxChats === 'number' && body.trialMaxChats >= 1 && body.trialMaxChats <= 100) {
      tierConfig.trialMaxChats = Math.round(body.trialMaxChats);
    }
    if (typeof body.monthlyPriceLabel === 'string' && body.monthlyPriceLabel.trim()) {
      tierConfig.monthlyPriceLabel = body.monthlyPriceLabel.trim().slice(0, 40);
    }
    if (typeof body.yearlyPriceLabel === 'string' && body.yearlyPriceLabel.trim()) {
      tierConfig.yearlyPriceLabel = body.yearlyPriceLabel.trim().slice(0, 40);
    }
    if (typeof body.maintenanceNotice === 'string') {
      tierConfig.maintenanceNotice = body.maintenanceNotice.trim().slice(0, 180);
    }
    if (body.trialFeatures && typeof body.trialFeatures === 'object') {
      ALLOWED_FEATURE_KEYS.forEach((k) => {
        if (typeof body.trialFeatures[k] === 'boolean') {
          tierConfig.trialFeatures[k] = body.trialFeatures[k];
        }
      });
    }
    if (body.paidFeatures && typeof body.paidFeatures === 'object') {
      ALLOWED_FEATURE_KEYS.forEach((k) => {
        if (typeof body.paidFeatures[k] === 'boolean') {
          tierConfig.paidFeatures[k] = body.paidFeatures[k];
        }
      });
    }

    if (Array.isArray(body.plans) && body.plans.length > 0) {
      const sanitizedPlans: SubscriptionPlanOption[] = [];
      const seenIds = new Set<string>();
      for (const raw of body.plans.slice(0, 12)) {
        if (!raw || typeof raw !== 'object') continue;
        const rawId = String(raw.id || `pkg_${Date.now()}_${sanitizedPlans.length}`)
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 40);
        if (!rawId || seenIds.has(rawId)) continue;
        seenIds.add(rawId);

        const name = String(raw.name || 'Paket Pro').trim().slice(0, 50) || 'Paket Pro';
        const durationDays = Math.max(
          1,
          Math.min(3650, Math.round(Number(raw.durationDays) || 30))
        );
        const price = Math.max(0, Math.min(999_999_999, Math.round(Number(raw.price) || 0)));
        const priceLabel =
          String(raw.priceLabel || '').trim().slice(0, 40) || formatRupiah(price);
        const badge = String(raw.badge || '').trim().slice(0, 24);
        const description = String(raw.description || '').trim().slice(0, 140);
        const active = raw.active !== false;

        const features = {} as FeatureMatrix;
        ALLOWED_FEATURE_KEYS.forEach((k) => {
          features[k] =
            raw.features && typeof raw.features[k] === 'boolean'
              ? raw.features[k]
              : Boolean(tierConfig.paidFeatures[k]);
        });

        sanitizedPlans.push({
          id: rawId,
          name,
          durationDays,
          price,
          priceLabel,
          badge,
          description,
          active,
          features,
        });
      }

      if (sanitizedPlans.length > 0) {
        tierConfig.plans = sanitizedPlans;
        const monthlyMatch = sanitizedPlans.find((p) => p.durationDays === 30) || sanitizedPlans[0];
        const yearlyMatch =
          sanitizedPlans.find((p) => p.durationDays >= 300) ||
          sanitizedPlans[sanitizedPlans.length - 1];
        if (monthlyMatch) tierConfig.monthlyPriceLabel = monthlyMatch.priceLabel;
        if (yearlyMatch) tierConfig.yearlyPriceLabel = yearlyMatch.priceLabel;
      }
    }

    appendAuditLog(
      adminSession.identifier,
      'TIER_CONFIG_UPDATED',
      'Paket, Durasi, Harga & Fitur',
      `Trial ${tierConfig.trialDays} hari • ${tierConfig.plans.length} paket berbayar tersimpan.`
    );
    broadcast({ type: 'tier:config_updated', payload: { tierConfig } });
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Resolve Upgrade Request (Approve / Reject)
  app.post('/api/admin/upgrades/:reqId/resolve', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const record = upgradeRequests.find((r) => r.id === req.params.reqId);
    if (!record) {
      res.status(404).json({ error: 'Permintaan upgrade tidak ditemukan.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    record.status = decision;

    const targetUser = managedUsers.get(record.userId);
    if (targetUser && decision === 'approved') {
      const matchedPlan = record.planId
        ? tierConfig.plans.find((p) => p.id === record.planId)
        : undefined;
      const days =
        record.durationDays ||
        matchedPlan?.durationDays ||
        (record.billingCycle === 'yearly' ? 365 : 30);
      const planName = record.planName || matchedPlan?.name || 'Paket Pro';

      targetUser.plan = 'paid';
      targetUser.activePlanId = record.planId || matchedPlan?.id || null;
      targetUser.activePlanName = planName;
      targetUser.trialEndsAt = null;
      targetUser.paidUntil = Date.now() + DAY_MS * days;

      sendToUserSockets(targetUser.id, {
        type: 'user:admin_updated',
        payload: {
          user: toPublicUserProfile(targetUser),
          settings: targetUser.settings,
          notice: `Permintaan disetujui! ${planName} (${days} hari) Anda sekarang aktif.`,
        },
      });
    } else if (targetUser && decision === 'rejected') {
      sendToUserSockets(targetUser.id, {
        type: 'admin:broadcast',
        payload: {
          title: 'Permintaan Upgrade Ditolak',
          message: 'Silakan hubungi Administrator untuk verifikasi ulang pembayaran Paket Pro.',
        },
      });
    }

    appendAuditLog(
      adminSession.identifier,
      decision === 'approved' ? 'UPGRADE_APPROVED' : 'UPGRADE_REJECTED',
      record.userName,
      `${record.planName || record.billingCycle} (${record.durationDays || 30} hr • ${record.paymentNote})`
    );
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Manage Designated Admin Email Allowlist
  app.post('/api/admin/allowlist', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const email = normalizeEmail(String(req.body?.email || ''));
    if (!email || !email.includes('@') || email.length > 120) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }
    adminAllowlist.add(email);
    const existing = findUserByIdentifier(email);
    if (existing) {
      existing.isAdmin = true;
      sendToUserSockets(existing.id, {
        type: 'user:admin_updated',
        payload: {
          user: toPublicUserProfile(existing),
          settings: existing.settings,
          notice: 'Anda telah diberikan hak akses Manajemen Admin.',
        },
      });
    }
    appendAuditLog(adminSession.identifier, 'ADMIN_ADDED', email, 'Ditambahkan ke daftar email Admin.');
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  app.delete('/api/admin/allowlist', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const email = normalizeEmail(String(req.body?.email || ''));
    if (email === PRIMARY_OWNER_EMAIL) {
      res.status(400).json({ error: 'Email pemilik utama tidak dapat dihapus dari daftar Admin.' });
      return;
    }
    adminAllowlist.delete(email);
    const existing = findUserByIdentifier(email);
    if (existing) {
      existing.isAdmin = false;
      sendToUserSockets(existing.id, {
        type: 'user:admin_updated',
        payload: {
          user: toPublicUserProfile(existing),
          settings: existing.settings,
          notice: 'Hak akses Admin Anda telah dicabut.',
        },
      });
    }
    appendAuditLog(adminSession.identifier, 'ADMIN_REMOVED', email, 'Dihapus dari daftar email Admin.');
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Admin Real-Time Broadcast to all connected clients
  app.post('/api/admin/broadcast', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const title = String(req.body?.title || 'Pengumuman Sistem').trim().slice(0, 80);
    const message = String(req.body?.message || '').trim().slice(0, 240);
    if (!message) {
      res.status(400).json({ error: 'Isi pesan broadcast tidak boleh kosong.' });
      return;
    }
    broadcast({
      type: 'admin:broadcast',
      payload: { title, message, timestamp: Date.now() },
    });
    appendAuditLog(adminSession.identifier, 'ADMIN_BROADCAST', 'Semua Pengguna', `${title}: ${message}`);
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // Admin: Unblock / reset a registered device so it may register again
  app.delete('/api/admin/devices/:deviceKey', requireAdminAuth, (req, res) => {
    const adminSession = (req as express.Request & { adminSession: SessionRecord }).adminSession;
    const key = decodeURIComponent(req.params.deviceKey || '');
    const rec = registeredDevices.get(key);
    if (!rec) {
      res.status(404).json({ error: 'Data perangkat tidak ditemukan.' });
      return;
    }
    registeredDevices.delete(key);
    appendAuditLog(
      adminSession.identifier,
      'DEVICE_UNBLOCKED',
      `@${rec.username} (${rec.deviceLabel})`,
      'Blokir pendaftaran perangkat dibuka kembali oleh Admin.'
    );
    res.json({ ok: true, overview: buildAdminOverview() });
  });

  // =========================================================================
  // WEBSOCKET CONNECTION & REAL-TIME EVENT ROUTER
  // =========================================================================
  wss.on('connection', (ws: WebSocket) => {
    const clientId = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    clientMetaMap.set(ws, { clientId });

    ws.send(
      JSON.stringify({
        type: 'init',
        payload: {
          clientId,
          chats,
          stories,
          callLogs,
          tierConfig,
          onlinePeers: getOnlinePeers(),
          directoryUsers: getDirectoryUsers(),
          connectedCount: wss.clients.size,
        },
      })
    );

    broadcast({
      type: 'presence:update',
      payload: {
        onlinePeers: getOnlinePeers(),
        directoryUsers: getDirectoryUsers(),
        connectedCount: wss.clients.size,
      },
    });

    ws.on('message', (rawMessage: Buffer | string) => {
      try {
        const event = JSON.parse(rawMessage.toString());
        const { type, payload } = event || {};

        switch (type) {
          case 'presence:announce': {
            const meta = clientMetaMap.get(ws);
            if (meta && payload) {
              const verifiedSess = getValidSession(
                userSessions,
                typeof payload.token === 'string' ? payload.token : null
              );
              const verifiedUser = verifiedSess ? managedUsers.get(verifiedSess.userId) : undefined;

              if (verifiedUser) {
                meta.userId = verifiedUser.id;
                meta.name = verifiedUser.name;
                meta.username = verifiedUser.username;
                meta.identifier = verifiedUser.identifier;
                meta.bio = verifiedUser.bio;
                meta.color = verifiedUser.avatarColor;
                verifiedUser.lastActiveAt = Date.now();
                verifiedUser.isAdmin = isDesignatedAdminEmail(verifiedUser.identifier);

                ws.send(
                  JSON.stringify({
                    type: 'user:sync_authoritative',
                    payload: {
                      user: toPublicUserProfile(verifiedUser),
                      tierConfig,
                    },
                  })
                );
              } else {
                // Unverified client presence: display name only, never attach to privileged userId
                meta.userId = undefined;
                meta.name = typeof payload.name === 'string' ? payload.name.slice(0, 60) : undefined;
                meta.username =
                  typeof payload.username === 'string' ? payload.username.slice(0, 30) : undefined;
                meta.bio = typeof payload.bio === 'string' ? payload.bio.slice(0, 120) : undefined;
                meta.color =
                  typeof payload.avatarColor === 'string' ? payload.avatarColor.slice(0, 40) : undefined;
              }

              broadcast({
                type: 'presence:update',
                payload: {
                  onlinePeers: getOnlinePeers(),
                  directoryUsers: getDirectoryUsers(),
                  connectedCount: wss.clients.size,
                },
              });
            }
            break;
          }

          case 'chat:create': {
            const newChat = payload as ChatThread;
            if (!newChat?.id) break;
            if (!chats.some((c) => c.id === newChat.id)) {
              chats.unshift(newChat);
              broadcast({ type: 'chat:created', payload: newChat });
            }
            break;
          }

          case 'chat:update': {
            const { chatId, patch } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            if (chat && patch) {
              if (typeof patch.pinned === 'boolean') chat.pinned = patch.pinned;
              if (typeof patch.muted === 'boolean') chat.muted = patch.muted;
              if (typeof patch.archived === 'boolean') chat.archived = patch.archived;
              if (typeof patch.disappearSeconds === 'number') {
                chat.disappearSeconds = patch.disappearSeconds;
              }
              broadcast({ type: 'chat:updated', payload: { chatId, patch } });
            }
            break;
          }

          case 'chat:delete': {
            const { chatId } = payload || {};
            if (chatId) {
              chats = chats.filter((c) => c.id !== chatId);
              broadcast({ type: 'chat:deleted', payload: { chatId } });
            }
            break;
          }

          case 'chats:wipe': {
            chats = [];
            broadcast({ type: 'chats:wiped', payload: {} });
            break;
          }

          case 'msg:send': {
            const { chatId, message, originClientId } = payload as {
              chatId: string;
              message: ChatMessage;
              originClientId?: string;
            };
            const chat = chats.find((c) => c.id === chatId);
            if (!chat || !message?.id) break;
            if (chat.messages.some((m) => m.id === message.id)) break;

            const normalizedMsg: ChatMessage = {
              ...message,
              status: 'delivered',
            };
            chat.messages.push(normalizedMsg);

            broadcast({
              type: 'msg:created',
              payload: {
                chatId,
                message: normalizedMsg,
                originClientId: originClientId || clientMetaMap.get(ws)?.clientId,
              },
            });
            break;
          }

          case 'msg:read': {
            const { chatId, readerClientId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            if (!chat) break;
            let changed = false;
            chat.messages.forEach((m) => {
              if (m.status !== 'read') {
                m.status = 'read';
                changed = true;
              }
            });
            if (changed) {
              broadcast({
                type: 'msg:read_receipt',
                payload: { chatId, readerClientId },
              });
            }
            break;
          }

          case 'msg:react': {
            const { chatId, msgId, emoji } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            const msg = chat?.messages.find((m) => m.id === msgId);
            if (msg && emoji) {
              msg.reactions = msg.reactions || [];
              if (!msg.reactions.includes(emoji)) {
                msg.reactions.push(emoji);
              } else {
                msg.reactions = msg.reactions.filter((r) => r !== emoji);
              }
              broadcast({
                type: 'msg:updated',
                payload: { chatId, msgId, patch: { reactions: msg.reactions } },
              });
            }
            break;
          }

          case 'msg:star': {
            const { chatId, msgId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            const msg = chat?.messages.find((m) => m.id === msgId);
            if (msg) {
              msg.starred = !msg.starred;
              broadcast({
                type: 'msg:updated',
                payload: { chatId, msgId, patch: { starred: msg.starred } },
              });
            }
            break;
          }

          case 'msg:delete': {
            const { chatId, msgId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            if (chat && msgId) {
              chat.messages = chat.messages.filter((m) => m.id !== msgId);
              broadcast({ type: 'msg:deleted', payload: { chatId, msgId } });
            }
            break;
          }

          case 'msg:once_opened': {
            const { chatId, msgId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            const msg = chat?.messages.find((m) => m.id === msgId);
            if (msg && msg.onceView) {
              msg.onceOpened = true;
              msg.content = '';
              broadcast({
                type: 'msg:updated',
                payload: { chatId, msgId, patch: { onceOpened: true, content: '' } },
              });
            }
            break;
          }

          case 'msg:poll_vote': {
            const { chatId, msgId, optIndex, voterId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            const msg = chat?.messages.find((m) => m.id === msgId);
            const opt = msg?.meta?.options?.[optIndex];
            if (msg && msg.meta && opt && voterId) {
              opt.voters = opt.voters || [];
              if (opt.voters.includes(voterId)) {
                opt.voters = opt.voters.filter((v) => v !== voterId);
                opt.votes = Math.max(0, (opt.votes || 1) - 1);
              } else {
                opt.voters.push(voterId);
                opt.votes = (opt.votes || 0) + 1;
              }
              broadcast({
                type: 'msg:updated',
                payload: { chatId, msgId, patch: { meta: msg.meta } },
              });
            }
            break;
          }

          case 'msg:location_stop': {
            const { chatId, msgId } = payload || {};
            const chat = chats.find((c) => c.id === chatId);
            const msg = chat?.messages.find((m) => m.id === msgId);
            if (msg && msg.meta) {
              msg.meta.liveActive = false;
              broadcast({
                type: 'msg:updated',
                payload: { chatId, msgId, patch: { meta: msg.meta } },
              });
            }
            break;
          }

          case 'typing:update': {
            const { chatId, isTyping, senderName } = payload || {};
            if (chatId) {
              broadcast(
                {
                  type: 'typing:status',
                  payload: { chatId, isTyping: !!isTyping, senderName },
                },
                ws
              );
            }
            break;
          }

          case 'story:create': {
            const story = payload as StoryItem;
            if (story?.id && !stories.some((s) => s.id === story.id)) {
              stories.unshift(story);
              broadcast({ type: 'story:created', payload: story });
            }
            break;
          }

          case 'call:log': {
            const log = payload as CallLogItem;
            if (log?.id && !callLogs.some((l) => l.id === log.id)) {
              callLogs.unshift(log);
              broadcast({ type: 'call:logged', payload: log });
            }
            break;
          }

          case 'call:clear': {
            callLogs = [];
            broadcast({ type: 'call:cleared', payload: {} });
            break;
          }

          case 'push:disguised': {
            const { chatId, message } = payload as { chatId?: string; message?: ChatMessage };
            const target = chats.find((c) => c.id === (chatId || 'c1')) || chats[0];
            if (target && message?.id && !target.messages.some((m) => m.id === message.id)) {
              target.messages.push(message);
              broadcast({
                type: 'push:disguised_event',
                payload: {
                  chatId: target.id,
                  message,
                },
              });
            }
            break;
          }

          default:
            break;
        }
      } catch (err) {
        console.error('[WebSocket] Parse/handle error:', err);
      }
    });

    ws.on('close', () => {
      clientMetaMap.delete(ws);
      broadcast({
        type: 'presence:update',
        payload: {
          onlinePeers: getOnlinePeers(),
          directoryUsers: getDirectoryUsers(),
          connectedCount: wss.clients.size,
        },
      });
    });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MetroBerita & ShadowChat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
