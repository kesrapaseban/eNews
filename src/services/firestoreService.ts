import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  getDefaultSettings,
  getDefaultTierConfig,
} from '../data/constants';
import type {
  AppSettings,
  CallLogItem,
  ChatMessage,
  ChatThread,
  DirectoryUser,
  MessageType,
  StoryItem,
  TierConfig,
  UserProfile,
} from '../types';

const PRIMARY_ADMIN_EMAIL = 'kesrapaseban@gmail.com';
const USERNAME_REGEX = /^[a-z0-9_.]{3,24}$/;
const PIN_REGEX = /^[0-9]{4}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 24);
}

function mapAppTypeToFirestore(t: MessageType): 'text' | 'image' | 'audio' | 'gif' | 'location' | 'file' | 'poll' {
  if (t === 'voice') return 'audio';
  if (t === 'document') return 'file';
  if (t === 'image' || t === 'gif' || t === 'location' || t === 'poll') return t;
  return 'text';
}

function mapFirestoreTypeToApp(t: unknown): MessageType {
  if (t === 'audio') return 'voice';
  if (t === 'file') return 'document';
  if (t === 'image' || t === 'gif' || t === 'location' || t === 'poll') return t;
  return 'text';
}

function secondsToDisappearing(sec?: number): 'off' | '5s' | '1m' | '24h' {
  if (!sec || sec <= 0) return 'off';
  if (sec <= 15) return '5s';
  if (sec <= 60) return '1m';
  return '24h';
}

function disappearingToSeconds(val: unknown): number {
  if (val === '5s') return 15;
  if (val === '1m') return 60;
  if (val === '24h') return 86400;
  return 0;
}

export async function signInWithGoogleFirebase(): Promise<FirebaseUser> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}

export async function checkDeviceRegisteredInFirestore(deviceId: string): Promise<{
  blocked: boolean;
  username?: string;
  uid?: string;
}> {
  const safeDeviceId = sanitizeId(deviceId, 'dev');
  const path = `devices/${safeDeviceId}`;
  try {
    const snap = await getDoc(doc(db, 'devices', safeDeviceId));
    if (!snap.exists()) return { blocked: false };
    const data = snap.data();
    return {
      blocked: true,
      username: typeof data.username === 'string' ? data.username : undefined,
      uid: typeof data.uid === 'string' ? data.uid : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkUsernameAvailableInFirestore(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  if (!USERNAME_REGEX.test(username)) return false;
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserProfileFromFirestore(uid: string): Promise<{
  profile: UserProfile;
  settings: AppSettings;
} | null> {
  const safeUid = sanitizeId(uid, 'usr');
  const path = `users/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const defSettings = getDefaultSettings();
    const loadedSettings: AppSettings = {
      ...defSettings,
      ...(d.settings || {}),
      gestures: { ...defSettings.gestures, ...(d.settings?.gestures || {}) },
    };
    const profile: UserProfile = {
      id: safeUid,
      name: String(d.name || 'Pengguna'),
      username: String(d.username || 'user'),
      bio: String(d.bio || ''),
      avatarColor: String(d.avatarColor || 'bg-blue-600'),
      avatarPhoto: typeof d.avatarPhoto === 'string' ? d.avatarPhoto : null,
      identifier: String(d.email || ''),
      pin: String(d.pin || '1234'),
      plan: d.plan === 'paid' ? 'paid' : 'trial',
      activePlanId: typeof d.activePlanId === 'string' ? d.activePlanId : null,
      activePlanName: typeof d.activePlanName === 'string' ? d.activePlanName : null,
      status: d.status === 'suspended' ? 'suspended' : 'active',
      isAdmin: Boolean(d.isAdmin),
      trialEndsAt: typeof d.trialEndsAt === 'number' ? d.trialEndsAt : Date.now() + 7 * 86400000,
      paidUntil: typeof d.paidUntil === 'number' ? d.paidUntil : null,
      createdAt: Date.now(),
      lastActiveAt: typeof d.lastActiveAt === 'number' ? d.lastActiveAt : Date.now(),
      featureOverrides: (d.featureOverrides || {}) as UserProfile['featureOverrides'],
    };
    return { profile, settings: loadedSettings };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Atomically registers a brand-new Firebase user with:
 * - Immutable @username claim in /usernames/{username}
 * - Private profile in /users/{uid} (7-day automatic trial; bootstrapped admin gets Pro)
 * - Zero-PII public profile in /public_profiles/{uid}
 * - Device lock in /devices/{deviceId}
 */
export async function completeFirebaseUserRegistration(params: {
  firebaseUser: FirebaseUser;
  name: string;
  username: string;
  pin: string;
  deviceId: string;
  deviceFingerprint: string;
  deviceLabel: string;
  trialDays?: number;
}): Promise<{ profile: UserProfile; settings: AppSettings }> {
  const { firebaseUser } = params;
  const uid = sanitizeId(firebaseUser.uid, 'usr');
  const email = clampStr(firebaseUser.email, 160).toLowerCase();
  const username = normalizeUsername(params.username);
  const name = clampStr(params.name || firebaseUser.displayName || 'Pengguna', 80);
  const pin = PIN_REGEX.test(params.pin) ? params.pin : '1234';
  const safeDeviceId = sanitizeId(params.deviceId, 'dev');
  const isBootstrapOwner =
    Boolean(firebaseUser.emailVerified) && email === PRIMARY_ADMIN_EMAIL;

  if (!USERNAME_REGEX.test(username)) {
    throw new Error('Username wajib 3–24 karakter (huruf kecil, angka, titik, garis bawah).');
  }

  if (!isBootstrapOwner) {
    const devCheck = await checkDeviceRegisteredInFirestore(safeDeviceId);
    if (devCheck.blocked && devCheck.uid !== uid) {
      throw new Error(
        `Perangkat ini sudah terdaftar dengan akun @${devCheck.username || 'lain'}. Pendaftaran akun baru diblokir.`
      );
    }
  }

  const available = await checkUsernameAvailableInFirestore(username);
  if (!available) {
    throw new Error(`Username @${username} sudah digunakan. Pilih username lain.`);
  }

  const now = Date.now();
  const trialDays = Math.max(1, Math.min(365, params.trialDays || 7));
  const trialEndsAt = now + trialDays * 24 * 60 * 60 * 1000;
  const avatarColors = ['bg-blue-600', 'bg-emerald-600', 'bg-indigo-600', 'bg-amber-600', 'bg-rose-600'];
  const avatarColor = avatarColors[uid.charCodeAt(0) % avatarColors.length];
  const defaultSettings = getDefaultSettings();

  const batch = writeBatch(db);

  batch.set(doc(db, 'usernames', username), {
    uid,
    username,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', uid), {
    uid,
    name,
    username,
    email,
    bio: 'Tersedia di ShadowChat',
    avatarColor,
    avatarPhoto: null,
    pin,
    plan: isBootstrapOwner ? 'paid' : 'trial',
    activePlanId: isBootstrapOwner ? 'pkg_yearly' : null,
    activePlanName: isBootstrapOwner ? 'Admin Unlimited' : null,
    status: 'active',
    isAdmin: isBootstrapOwner,
    trialEndsAt,
    paidUntil: isBootstrapOwner ? now + 3650 * 86400000 : null,
    notes: '',
    settings: defaultSettings,
    featureOverrides: {},
    lastActiveAt: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'public_profiles', uid), {
    uid,
    username,
    name,
    bio: 'Tersedia di ShadowChat',
    avatarColor,
    isSearchable: true,
    online: true,
    lastActiveAt: now,
    updatedAt: serverTimestamp(),
  });

  if (!isBootstrapOwner) {
    batch.set(doc(db, 'devices', safeDeviceId), {
      deviceId: safeDeviceId,
      deviceFingerprint: clampStr(params.deviceFingerprint || safeDeviceId, 128),
      deviceLabel: clampStr(params.deviceLabel || 'Perangkat Mobile', 120),
      uid,
      username,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const profile: UserProfile = {
    id: uid,
    name,
    username,
    bio: 'Tersedia di ShadowChat',
    avatarColor,
    avatarPhoto: null,
    identifier: email,
    pin,
    plan: isBootstrapOwner ? 'paid' : 'trial',
    activePlanId: isBootstrapOwner ? 'pkg_yearly' : null,
    activePlanName: isBootstrapOwner ? 'Admin Unlimited' : null,
    status: 'active',
    isAdmin: isBootstrapOwner,
    trialEndsAt,
    paidUntil: isBootstrapOwner ? now + 3650 * 86400000 : null,
    createdAt: now,
    lastActiveAt: now,
    featureOverrides: {},
  };

  return { profile, settings: defaultSettings };
}

export async function syncProfileAndSettingsToFirestore(
  uid: string,
  profilePatch?: Partial<UserProfile>,
  settingsPatch?: Partial<AppSettings>,
  currentSettings?: AppSettings
): Promise<void> {
  const safeUid = sanitizeId(uid, 'usr');
  const userPath = `users/${safeUid}`;
  const updatePayload: Record<string, unknown> = {
    lastActiveAt: Date.now(),
    updatedAt: serverTimestamp(),
  };
  const publicPatch: Record<string, unknown> = {
    lastActiveAt: Date.now(),
    updatedAt: serverTimestamp(),
  };

  if (profilePatch?.name !== undefined) {
    const cleanName = clampStr(profilePatch.name, 80);
    if (cleanName.length >= 1) {
      updatePayload.name = cleanName;
      publicPatch.name = cleanName;
    }
  }
  if (profilePatch?.bio !== undefined) {
    const cleanBio = clampStr(profilePatch.bio, 200);
    updatePayload.bio = cleanBio;
    publicPatch.bio = cleanBio;
  }
  if (profilePatch?.avatarColor !== undefined) {
    const cleanColor = clampStr(profilePatch.avatarColor, 20);
    updatePayload.avatarColor = cleanColor;
    publicPatch.avatarColor = cleanColor;
  }
  if (profilePatch?.avatarPhoto !== undefined) {
    updatePayload.avatarPhoto =
      typeof profilePatch.avatarPhoto === 'string'
        ? profilePatch.avatarPhoto.slice(0, 250000)
        : null;
  }
  if (profilePatch?.pin !== undefined && PIN_REGEX.test(profilePatch.pin)) {
    updatePayload.pin = profilePatch.pin;
  }
  if (settingsPatch && currentSettings) {
    updatePayload.settings = {
      ...currentSettings,
      ...settingsPatch,
      gestures: { ...currentSettings.gestures, ...(settingsPatch.gestures || {}) },
    };
  }

  try {
    await updateDoc(doc(db, 'users', safeUid), updatePayload);
    if (Object.keys(publicPatch).length > 2) {
      await updateDoc(doc(db, 'public_profiles', safeUid), publicPatch).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function subscribeToTierConfig(
  onUpdate: (cfg: TierConfig) => void
): Unsubscribe {
  const path = 'config/tiers';
  return onSnapshot(
    doc(db, 'config', 'tiers'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(getDefaultTierConfig());
        return;
      }
      const d = snap.data();
      const def = getDefaultTierConfig();
      onUpdate({
        trialDays: typeof d.trialDays === 'number' ? d.trialDays : def.trialDays,
        trialMaxChats: typeof d.trialMaxChats === 'number' ? d.trialMaxChats : def.trialMaxChats,
        monthlyPriceLabel: String(d.monthlyPriceLabel || def.monthlyPriceLabel),
        yearlyPriceLabel: String(d.yearlyPriceLabel || def.yearlyPriceLabel),
        maintenanceNotice: def.maintenanceNotice,
        trialFeatures: { ...def.trialFeatures, ...(d.trialFeatures || {}) },
        paidFeatures: { ...def.paidFeatures, ...(d.paidFeatures || {}) },
        plans: Array.isArray(d.plans) && d.plans.length > 0 ? d.plans : def.plans,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveTierConfigToFirestore(cfg: TierConfig): Promise<void> {
  const path = 'config/tiers';
  try {
    await setDoc(doc(db, 'config', 'tiers'), {
      trialDays: Math.max(1, Math.min(365, Number(cfg.trialDays) || 7)),
      trialMaxChats: Math.max(1, Math.min(100, Number(cfg.trialMaxChats) || 3)),
      monthlyPriceLabel: clampStr(cfg.monthlyPriceLabel || 'Rp 49.000', 40),
      yearlyPriceLabel: clampStr(cfg.yearlyPriceLabel || 'Rp 399.000', 40),
      trialFeatures: cfg.trialFeatures,
      paidFeatures: cfg.paidFeatures,
      plans: (cfg.plans || []).slice(0, 12),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToPublicDirectory(
  onUpdate: (users: DirectoryUser[]) => void
): Unsubscribe {
  const path = 'public_profiles';
  const q = query(
    collection(db, 'public_profiles'),
    where('isSearchable', '==', true),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectoryUser[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Pengguna'),
          username: String(d.username || ''),
          phone: '',
          bio: String(d.bio || ''),
          color: String(d.avatarColor || 'bg-blue-600'),
          online: Boolean(d.online),
          verified: true,
          isLivePeer: Boolean(d.online),
        };
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToUserChats(
  uid: string,
  onUpdate: (chats: ChatThread[]) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'usr');
  const path = 'chats';
  const q = query(
    collection(db, 'chats'),
    where('participantIds', 'array-contains', safeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const threads: ChatThread[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const name = String(d.name || 'Obrolan');
        return {
          id: docSnap.id,
          name,
          username: String(d.peerUsername || docSnap.id),
          avatar: (name[0] || 'C').toUpperCase(),
          color: String(d.avatarColor || 'bg-blue-600'),
          online: true,
          isGroup: false,
          unread: 0,
          pinned: Boolean(d.pinned),
          muted: Boolean(d.muted),
          archived: Boolean(d.archived),
          disappearSeconds: disappearingToSeconds(d.disappearing),
          messages: [],
        };
      });
      onUpdate(threads);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToChatMessages(
  chatId: string,
  currentUid: string,
  onUpdate: (messages: ChatMessage[]) => void
): Unsubscribe {
  const safeChatId = sanitizeId(chatId, 'chat');
  const safeUid = sanitizeId(currentUid, 'usr');
  const path = `chats/${safeChatId}/messages`;
  const q = query(
    collection(db, 'chats', safeChatId, 'messages'),
    where('participantIds', 'array-contains', safeUid),
    orderBy('timestamp', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessage[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          sender: d.senderId === safeUid ? 'me' : 'them',
          senderUserId: String(d.senderId || ''),
          senderName: String(d.senderName || 'Pengguna'),
          type: mapFirestoreTypeToApp(d.type),
          content: typeof d.mediaUrl === 'string' && d.mediaUrl ? d.mediaUrl : String(d.content || ''),
          caption: typeof d.mediaUrl === 'string' && d.mediaUrl ? String(d.content || '') : undefined,
          onceView: Boolean(d.onceView),
          onceOpened: Boolean(d.onceOpened),
          starred: Boolean(d.starred),
          reactions: Array.isArray(d.reactions) ? d.reactions : [],
          timestamp: typeof d.timestamp === 'number' ? d.timestamp : Date.now(),
          status: 'delivered',
        };
      });
      onUpdate(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createOrEnsureChatInFirestore(params: {
  chatId: string;
  ownerId: string;
  participantIds: string[];
  name: string;
  avatarColor: string;
  peerUsername?: string;
  disappearSeconds?: number;
}): Promise<void> {
  const safeChatId = sanitizeId(params.chatId, 'chat');
  const path = `chats/${safeChatId}`;
  const cleanParticipants = Array.from(
    new Set(params.participantIds.map((id) => sanitizeId(id, 'usr')))
  ).slice(0, 10);

  try {
    const existingSnap = await getDoc(doc(db, 'chats', safeChatId));
    if (existingSnap.exists()) return;
    await setDoc(doc(db, 'chats', safeChatId), {
      id: safeChatId,
      ownerId: sanitizeId(params.ownerId, 'usr'),
      participantIds: cleanParticipants,
      name: clampStr(params.name, 80),
      avatarColor: clampStr(params.avatarColor || 'bg-blue-600', 20),
      peerUsername: params.peerUsername ? clampStr(params.peerUsername, 32) : null,
      pinned: false,
      muted: false,
      archived: false,
      disappearing: secondsToDisappearing(params.disappearSeconds),
      lastMessageText: '',
      lastMessageAt: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistMessageToFirestore(params: {
  chatId: string;
  participantIds: string[];
  msg: ChatMessage;
  senderUid: string;
  senderName: string;
}): Promise<void> {
  const safeChatId = sanitizeId(params.chatId, 'chat');
  const safeMsgId = sanitizeId(params.msg.id, 'msg');
  const path = `chats/${safeChatId}/messages/${safeMsgId}`;
  const cleanParticipants = Array.from(
    new Set(params.participantIds.map((id) => sanitizeId(id, 'usr')))
  ).slice(0, 10);

  const mappedType = mapAppTypeToFirestore(params.msg.type);
  const rawContent = params.msg.content || '';
  const isDataMedia = rawContent.startsWith('data:');
  const safeMedia = isDataMedia && rawContent.length <= 250000 ? rawContent : null;
  const safeContent = clampStr(isDataMedia ? params.msg.caption || '' : rawContent, 4000);

  try {
    await setDoc(doc(db, 'chats', safeChatId, 'messages', safeMsgId), {
      id: safeMsgId,
      chatId: safeChatId,
      senderId: sanitizeId(params.senderUid, 'usr'),
      senderName: clampStr(params.senderName || 'Pengguna', 80),
      participantIds: cleanParticipants,
      type: mappedType,
      content: safeContent,
      mediaUrl: safeMedia,
      onceView: Boolean(params.msg.onceView),
      onceOpened: Boolean(params.msg.onceOpened),
      starred: Boolean(params.msg.starred),
      reactions: (params.msg.reactions || []).slice(0, 20),
      timestamp: typeof params.msg.timestamp === 'number' ? params.msg.timestamp : Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'chats', safeChatId), {
      lastMessageText: clampStr(safeContent || `[${mappedType.toUpperCase()}]`, 300),
      lastMessageAt: Date.now(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToStories(onUpdate: (stories: StoryItem[]) => void): Unsubscribe {
  const path = 'stories';
  const q = query(
    collection(db, 'stories'),
    where('isActive', '==', true),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: StoryItem[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const author = String(d.author || 'Pengguna');
          const ts = typeof d.timestamp === 'number' ? d.timestamp : Date.now();
          return {
            id: docSnap.id,
            authorId: String(d.ownerId || ''),
            name: author,
            avatar: (author[0] || 'S').toUpperCase(),
            color: String(d.avatarColor || 'bg-emerald-600'),
            time: 'baru saja',
            createdAt: ts,
            text: String(d.text || ''),
            bg: String(d.bg || 'bg-blue-700'),
            viewed: false,
          };
        })
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function publishStoryToFirestore(story: StoryItem, ownerUid: string): Promise<void> {
  const safeId = sanitizeId(story.id, 'st');
  const path = `stories/${safeId}`;
  try {
    await setDoc(doc(db, 'stories', safeId), {
      id: safeId,
      ownerId: sanitizeId(ownerUid, 'usr'),
      author: clampStr(story.name, 80),
      text: clampStr(story.text || 'Status terenkripsi', 500),
      bg: clampStr(story.bg || 'bg-blue-700', 160),
      avatarColor: clampStr(story.color || 'bg-emerald-600', 20),
      isActive: true,
      timestamp: story.createdAt || Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToCallLogs(
  ownerUid: string,
  onUpdate: (logs: CallLogItem[]) => void
): Unsubscribe {
  const safeUid = sanitizeId(ownerUid, 'usr');
  const path = 'call_logs';
  const q = query(
    collection(db, 'call_logs'),
    where('ownerId', '==', safeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CallLogItem[] = snap.docs
        .map((docSnap): CallLogItem => {
          const d = docSnap.data();
          const name = String(d.name || 'Kontak');
          const direction: CallLogItem['direction'] =
            d.direction === 'incoming' || d.direction === 'missed'
              ? d.direction
              : 'outgoing';
          const callType: CallLogItem['type'] = d.type === 'video' ? 'video' : 'voice';
          return {
            id: docSnap.id,
            chatId: String(d.chatId || ''),
            name,
            avatar: (name[0] || 'K').toUpperCase(),
            color: String(d.avatarColor || 'bg-blue-600'),
            type: callType,
            direction,
            missed: direction === 'missed',
            duration: String(d.duration || '00:00'),
            timestamp: typeof d.timestamp === 'number' ? d.timestamp : Date.now(),
          };
        })
        .sort((a, b) => b.timestamp - a.timestamp);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addCallLogToFirestore(log: CallLogItem, ownerUid: string): Promise<void> {
  const safeId = sanitizeId(log.id, 'call');
  const path = `call_logs/${safeId}`;
  try {
    await setDoc(doc(db, 'call_logs', safeId), {
      id: safeId,
      ownerId: sanitizeId(ownerUid, 'usr'),
      chatId: sanitizeId(log.chatId, 'chat'),
      name: clampStr(log.name, 80),
      avatarColor: clampStr(log.color || 'bg-blue-600', 20),
      type: log.type === 'video' ? 'video' : 'voice',
      direction: log.missed ? 'missed' : log.direction,
      duration: clampStr(log.duration || '00:00', 32),
      timestamp: log.timestamp || Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCallLogFromFirestore(callId: string): Promise<void> {
  const safeId = sanitizeId(callId, 'call');
  const path = `call_logs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'call_logs', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitUpgradeRequestToFirestore(params: {
  uid: string;
  userName: string;
  username: string;
  planId: string;
  planName: string;
  durationDays: number;
  priceLabel: string;
  paymentNote: string;
}): Promise<string> {
  const reqId = sanitizeId(`upg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'upg');
  const path = `upgrade_requests/${reqId}`;
  try {
    await setDoc(doc(db, 'upgrade_requests', reqId), {
      id: reqId,
      uid: sanitizeId(params.uid, 'usr'),
      userName: clampStr(params.userName, 80),
      username: normalizeUsername(params.username),
      planId: sanitizeId(params.planId, 'pkg'),
      planName: clampStr(params.planName, 80),
      durationDays: Math.max(1, Math.min(3650, Math.round(params.durationDays || 30))),
      priceLabel: clampStr(params.priceLabel, 40),
      paymentNote: clampStr(params.paymentNote, 240),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
