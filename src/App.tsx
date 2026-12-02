/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { AuthScreen } from './components/AuthScreen';
import { NewsPortalScreen } from './components/NewsPortalScreen';
import { PinOverlay } from './components/PinOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AdminAuthModal, UpgradeProModal } from './components/SubscriptionModals';
import { VaultChatView } from './components/VaultChatView';
import { VaultHubScreen } from './components/VaultHubScreen';
import {
  CallOverlayModal,
  ChatRowOptionsModal,
  ConfirmDialogModal,
  EditProfileModal,
  GestureGuideModal,
  ImageLightboxModal,
  LiveLocationModal,
  MsgActionModal,
  NewsSettingsModal,
  OnceViewModal,
  PollCreateModal,
  StarredMessagesModal,
  StoryCreateModal,
  StoryViewerModal,
  ThemeTemplateModal,
  UserSearchModal,
  VaultSettingsModal,
} from './components/VaultModals';
import {
  CAMOUFLAGE_HEADLINES,
  CAMOUFLAGE_HEADLINES_BY_STYLE,
  NEWS_ARTICLES,
  NEWS_THEMES,
  VAULT_THEMES,
  formatIdleLockLabel,
  getDefaultCallLogs,
  getDefaultChats,
  getDefaultDecoyCallLogs,
  getDefaultDecoyChats,
  getDefaultSettings,
  getDefaultStories,
  getDefaultTierConfig,
  hasFeatureAccess,
  isTrialExpired,
} from './data/constants';
import type {
  ActiveCallState,
  AppSettings,
  CallLogItem,
  CamouflageHeadline,
  ChatMessage,
  ChatThread,
  ColorMode,
  ConfirmDialogState,
  DirectoryUser,
  FeatureKey,
  NewsArticle,
  NewsThemeKey,
  PushBannerItem,
  ReplyRef,
  ScreenName,
  StoryItem,
  TierConfig,
  UserProfile,
  VaultTab,
  VaultThemeKey,
  WallpaperPattern,
} from './types';
import { auth } from './firebase';
import {
  addCallLogToFirestore,
  createOrEnsureChatInFirestore,
  getUserProfileFromFirestore,
  persistMessageToFirestore,
  publishStoryToFirestore,
  signOutFirebase,
  subscribeToCallLogs,
  subscribeToChatMessages,
  subscribeToPublicDirectory,
  subscribeToStories,
  subscribeToTierConfig,
  subscribeToUserChats,
  syncProfileAndSettingsToFirestore,
} from './services/firestoreService';
import { apiUrl, getWebSocketUrl, isNativeApp } from './utils/api';
import { copyTextToClipboard, generateUniqueId, playSubtlePing } from './utils/helpers';
import {
  initNativeShell,
  registerNativeAppListeners,
  syncNativeStatusBar,
  triggerNativeHaptic,
} from './utils/nativeBridge';

const STORAGE_USER_KEY = 'warta_stealth_user_v3';
const STORAGE_SETTINGS_KEY = 'warta_stealth_settings_v3';
const STORAGE_BOOKMARKS_KEY = 'warta_stealth_bookmarks_v3';
const STORAGE_DECOY_CHATS_KEY = 'warta_stealth_decoy_chats_v3';
const STORAGE_DECOY_CALLS_KEY = 'warta_stealth_decoy_calls_v3';

function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Persisted Local Identity & Preferences
  const [user, setUser] = useState<UserProfile | null>(() => safeLoad<UserProfile | null>(STORAGE_USER_KEY, null));
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = safeLoad<Partial<AppSettings>>(STORAGE_SETTINGS_KEY, {});
    const def = getDefaultSettings();
    return {
      ...def,
      ...loaded,
      gestures: { ...def.gestures, ...(loaded.gestures || {}) },
    };
  });
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    safeLoad<string[]>(STORAGE_BOOKMARKS_KEY, ['n1'])
  );

  // Navigation & Mode State
  const [screen, setScreen] = useState<ScreenName>(() => (user ? 'news' : 'auth'));
  const [isDecoyMode, setIsDecoyMode] = useState(false);
  const [vaultTab, setVaultTab] = useState<VaultTab>('chats');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [pinOverlayOpen, setPinOverlayOpen] = useState(false);

  // Server-Authoritative Real-Time Data (Main Vault)
  const [chats, setChats] = useState<ChatThread[]>(() => getDefaultChats());
  const [stories, setStories] = useState<StoryItem[]>(() => getDefaultStories());
  const [callLogs, setCallLogs] = useState<CallLogItem[]>(() => getDefaultCallLogs());
  const [tierConfig, setTierConfig] = useState<TierConfig>(() => getDefaultTierConfig());
  const [onlinePeers, setOnlinePeers] = useState<DirectoryUser[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [connectedCount, setConnectedCount] = useState(1);
  const [wsConnected, setWsConnected] = useState(false);
  const [, setTrialCheckTick] = useState(0);

  // In-memory Bearer session tokens (NEVER stored in localStorage/sessionStorage)
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [adminDashboardOpen, setAdminDashboardOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [lockedFeatureKey, setLockedFeatureKey] = useState<FeatureKey | null>(null);
  const [adminNoticeBanner, setAdminNoticeBanner] = useState<{ title: string; message: string } | null>(null);

  // Isolated Local Decoy State (Never synced to server)
  const [decoyChats, setDecoyChats] = useState<ChatThread[]>(() =>
    safeLoad<ChatThread[]>(STORAGE_DECOY_CHATS_KEY, getDefaultDecoyChats())
  );
  const [decoyCallLogs, setDecoyCallLogs] = useState<CallLogItem[]>(() =>
    safeLoad<CallLogItem[]>(STORAGE_DECOY_CALLS_KEY, getDefaultDecoyCallLogs())
  );

  // Typing status per chatId
  const [typingByChat, setTypingByChat] = useState<Record<string, string | null>>({});

  // Push Notification Banners & Toast
  const [pushBanners, setPushBanners] = useState<PushBannerItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Active Chat Interaction State
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  const [selectedChatRowId, setSelectedChatRowId] = useState<string | null>(null);
  const [onceViewMsg, setOnceViewMsg] = useState<ChatMessage | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // Modals State
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [newsSettingsOpen, setNewsSettingsOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [vaultSettingsOpen, setVaultSettingsOpen] = useState(false);
  const [starredOpen, setStarredOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [storyCreateOpen, setStoryCreateOpen] = useState(false);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    desc: '',
    onYes: null,
  });

  // Active Voice/Video Call State
  const [callState, setCallState] = useState<ActiveCallState>({
    active: false,
    type: 'voice',
    chatId: null,
    connected: false,
    seconds: 0,
    muted: false,
    speaker: false,
    disguised: false,
  });
  const callTimerRef = useRef<number | null>(null);
  const callConnectTimerRef = useRef<number | null>(null);

  // Refs for WebSocket & Latest State inside Callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(generateUniqueId('cli'));
  const pendingOutboxRef = useRef<Record<string, unknown>[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const screenRef = useRef(screen);
  const isDecoyRef = useRef(isDecoyMode);
  const activeChatIdRef = useRef(activeChatId);
  const settingsRef = useRef(settings);
  const userRef = useRef(user);
  const userTokenRef = useRef(userToken);
  const chatsRef = useRef(chats);
  const adminDashboardOpenRef = useRef(adminDashboardOpen);

  screenRef.current = screen;
  isDecoyRef.current = isDecoyMode;
  activeChatIdRef.current = activeChatId;
  settingsRef.current = settings;
  userRef.current = user;
  userTokenRef.current = userToken;
  chatsRef.current = chats;
  adminDashboardOpenRef.current = adminDashboardOpen;

  // Toast helper
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Camouflaged Push Notification Banner + Optional Native OS Notification
  const showCamouflagedPush = useCallback((muted = false) => {
    const curSettings = settingsRef.current;
    const style = curSettings.notifStyle || 'mixed';
    const pool: CamouflageHeadline[] =
      style === 'mixed'
        ? CAMOUFLAGE_HEADLINES
        : CAMOUFLAGE_HEADLINES_BY_STYLE[style] || CAMOUFLAGE_HEADLINES;
    const fakeNews = pool[Math.floor(Math.random() * pool.length)];
    const bannerId = generateUniqueId('push');

    setPushBanners((prev) => [...prev, { ...fakeNews, id: bannerId }]);
    if (!muted) playSubtlePing();

    // Auto-dismiss after 5.5s
    window.setTimeout(() => {
      setPushBanners((prev) =>
        prev.map((b) => (b.id === bannerId ? { ...b, exiting: true } : b))
      );
      window.setTimeout(() => {
        setPushBanners((prev) => prev.filter((b) => b.id !== bannerId));
      }, 280);
    }, 5500);

    // Native OS Notification if granted
    const portal = curSettings.portalName || 'MetroBerita';
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(`${portal} • ${fakeNews.cat}`, { body: fakeNews.title });
        n.onclick = () => {
          window.focus();
          setScreen('news');
          const art = NEWS_ARTICLES.find((a) => a.id === fakeNews.articleId) || NEWS_ARTICLES[0];
          setActiveArticle(art);
        };
      } catch {
        // Ignore notification errors in restricted iframes
      }
    }
  }, []);

  // Send WebSocket Event with Offline Queue Support
  const sendWsEvent = useCallback((type: string, payload: unknown) => {
    const packet = { type, payload };
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(packet));
    } else {
      pendingOutboxRef.current.push(packet);
    }
  }, []);

  // =========================================================================
  // REAL-TIME WEBSOCKET CONNECTION WITH AUTO-RECONNECT & IDEMPOTENT SYNC
  // =========================================================================
  useEffect(() => {
    let unmounted = false;

    const connectWs = () => {
      if (unmounted) return;
      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        // Announce presence if logged in (include verified session token for authoritative sync)
        if (userRef.current) {
          ws.send(
            JSON.stringify({
              type: 'presence:announce',
              payload: {
                ...userRef.current,
                token: userTokenRef.current,
                settings: settingsRef.current,
              },
            })
          );
        }
        // Flush pending offline outbox
        while (pendingOutboxRef.current.length > 0) {
          const item = pendingOutboxRef.current.shift();
          if (item) ws.send(JSON.stringify(item));
        }
      };

      ws.onmessage = (ev) => {
        try {
          const { type, payload } = JSON.parse(ev.data);
          switch (type) {
            case 'init': {
              if (payload.clientId) clientIdRef.current = payload.clientId;
              if (Array.isArray(payload.chats)) setChats(payload.chats);
              if (Array.isArray(payload.stories)) setStories(payload.stories);
              if (Array.isArray(payload.callLogs)) setCallLogs(payload.callLogs);
              if (payload.tierConfig) setTierConfig(payload.tierConfig);
              if (Array.isArray(payload.onlinePeers)) setOnlinePeers(payload.onlinePeers);
              if (Array.isArray(payload.directoryUsers)) setDirectoryUsers(payload.directoryUsers);
              if (typeof payload.connectedCount === 'number') {
                setConnectedCount(payload.connectedCount);
              }
              break;
            }

            case 'presence:update': {
              if (Array.isArray(payload.onlinePeers)) setOnlinePeers(payload.onlinePeers);
              if (Array.isArray(payload.directoryUsers)) setDirectoryUsers(payload.directoryUsers);
              if (typeof payload.connectedCount === 'number') {
                setConnectedCount(payload.connectedCount);
              }
              break;
            }

            case 'chat:created': {
              const newChat = payload as ChatThread;
              setChats((prev) => (prev.some((c) => c.id === newChat.id) ? prev : [newChat, ...prev]));
              break;
            }

            case 'chat:updated': {
              const { chatId, patch } = payload;
              setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, ...patch } : c)));
              break;
            }

            case 'chat:deleted': {
              const { chatId } = payload;
              setChats((prev) => prev.filter((c) => c.id !== chatId));
              if (activeChatIdRef.current === chatId) setActiveChatId(null);
              break;
            }

            case 'chats:wiped': {
              setChats([]);
              setActiveChatId(null);
              break;
            }

            case 'msg:created': {
              const { chatId, message, originClientId } = payload as {
                chatId: string;
                message: ChatMessage;
                originClientId?: string;
              };
              const isFromSelfClient = originClientId === clientIdRef.current;
              const isViewingThisChat =
                screenRef.current === 'vault' &&
                !isDecoyRef.current &&
                activeChatIdRef.current === chatId;

              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== chatId) return c;
                  // Idempotency check
                  if (c.messages.some((m) => m.id === message.id)) {
                    return {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === message.id ? { ...m, status: message.status || 'delivered' } : m
                      ),
                    };
                  }
                  return {
                    ...c,
                    unread: isFromSelfClient || isViewingThisChat ? c.unread : (c.unread || 0) + 1,
                    messages: [...c.messages, message],
                  };
                })
              );

              if (!isFromSelfClient) {
                const targetChat = chatsRef.current.find((c) => c.id === chatId);
                if (isViewingThisChat) {
                  if (!targetChat?.muted) playSubtlePing();
                  sendWsEvent('msg:read', { chatId, readerClientId: clientIdRef.current });
                } else {
                  // Disguise real incoming message as a News Breaking Push Notification!
                  showCamouflagedPush(!!targetChat?.muted);
                }
              }
              break;
            }

            case 'msg:read_receipt': {
              const { chatId } = payload;
              setChats((prev) =>
                prev.map((c) =>
                  c.id === chatId
                    ? { ...c, messages: c.messages.map((m) => ({ ...m, status: 'read' })) }
                    : c
                )
              );
              break;
            }

            case 'msg:updated': {
              const { chatId, msgId, patch } = payload;
              setChats((prev) =>
                prev.map((c) =>
                  c.id === chatId
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === msgId ? { ...m, ...patch } : m
                        ),
                      }
                    : c
                )
              );
              break;
            }

            case 'msg:deleted': {
              const { chatId, msgId } = payload;
              setChats((prev) =>
                prev.map((c) =>
                  c.id === chatId
                    ? { ...c, messages: c.messages.filter((m) => m.id !== msgId) }
                    : c
                )
              );
              break;
            }

            case 'msgs:purged': {
              const removedList = payload as { chatId: string; msgIds: string[] }[];
              setChats((prev) =>
                prev.map((c) => {
                  const found = removedList.find((r) => r.chatId === c.id);
                  if (!found) return c;
                  const idSet = new Set(found.msgIds);
                  return { ...c, messages: c.messages.filter((m) => !idSet.has(m.id)) };
                })
              );
              break;
            }

            case 'typing:status': {
              const { chatId, isTyping, senderName } = payload;
              setTypingByChat((prev) => ({
                ...prev,
                [chatId]: isTyping ? `${senderName || 'Kontak'} sedang mengetik...` : null,
              }));
              break;
            }

            case 'story:created': {
              const st = payload as StoryItem;
              setStories((prev) => (prev.some((s) => s.id === st.id) ? prev : [st, ...prev]));
              break;
            }

            case 'story:deleted': {
              const { storyId } = payload || {};
              if (storyId) setStories((prev) => prev.filter((s) => s.id !== storyId));
              break;
            }

            case 'tier:config_updated': {
              if (payload?.tierConfig) {
                setTierConfig(payload.tierConfig);
                showToast('Konfigurasi fitur paket telah diperbarui oleh Admin.');
              }
              break;
            }

            case 'user:sync_authoritative': {
              if (payload?.user) {
                setUser((prev) => (prev ? { ...prev, ...payload.user } : payload.user));
              }
              if (payload?.tierConfig) setTierConfig(payload.tierConfig);
              break;
            }

            case 'user:admin_updated': {
              if (payload?.user) {
                const updated = payload.user as UserProfile;
                if (updated.status === 'suspended') {
                  setUser(null);
                  setUserToken(null);
                  setAdminToken(null);
                  setAdminDashboardOpen(false);
                  setActiveChatId(null);
                  setScreen('auth');
                  showToast(payload.notice || 'Akun Anda telah ditangguhkan oleh Administrator.');
                  break;
                }
                setUser((prev) => (prev ? { ...prev, ...updated } : updated));
              }
              if (payload?.settings) {
                setSettings((prev) => ({
                  ...prev,
                  ...payload.settings,
                  gestures: { ...prev.gestures, ...(payload.settings.gestures || {}) },
                }));
              }
              if (payload?.notice) showToast(payload.notice);
              break;
            }

            case 'admin:broadcast': {
              if (payload?.message) {
                setAdminNoticeBanner({
                  title: payload.title || 'Pengumuman Admin',
                  message: payload.message,
                });
                playSubtlePing();
              }
              break;
            }

            case 'call:logged': {
              const log = payload as CallLogItem;
              setCallLogs((prev) => (prev.some((l) => l.id === log.id) ? prev : [log, ...prev]));
              break;
            }

            case 'call:cleared': {
              setCallLogs([]);
              break;
            }

            case 'push:disguised_event': {
              const { chatId, message } = payload as { chatId: string; message: ChatMessage };
              const isViewing =
                screenRef.current === 'vault' &&
                !isDecoyRef.current &&
                activeChatIdRef.current === chatId;

              setChats((prev) =>
                prev.map((c) => {
                  if (c.id !== chatId) return c;
                  if (c.messages.some((m) => m.id === message.id)) return c;
                  return {
                    ...c,
                    unread: isViewing ? c.unread : (c.unread || 0) + 1,
                    messages: [...c.messages, message],
                  };
                })
              );

              if (!isViewing) {
                const targetChat = chatsRef.current.find((c) => c.id === chatId);
                showCamouflagedPush(!!targetChat?.muted);
              } else {
                playSubtlePing();
              }
              break;
            }

            default:
              break;
          }
        } catch (err) {
          console.error('[WS] Message error:', err);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!unmounted) {
          reconnectTimerRef.current = window.setTimeout(connectWs, 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [sendWsEvent, showCamouflagedPush]);

  // Announce user presence when profile or token changes
  useEffect(() => {
    if (user && wsConnected) {
      sendWsEvent('presence:announce', {
        ...user,
        token: userToken,
        settings: settingsRef.current,
      });
    }
  }, [user, userToken, wsConnected, sendWsEvent]);

  // Firebase Auth Readiness & Authenticated Firestore Real-Time Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseAuthReady(true);
      if (fbUser) {
        try {
          const loaded = await getUserProfileFromFirestore(fbUser.uid);
          if (loaded) {
            setUser(loaded.profile);
            setSettings((prev) => ({
              ...prev,
              ...loaded.settings,
              gestures: { ...prev.gestures, ...(loaded.settings.gestures || {}) },
            }));
          }
        } catch {
          // Handled by structured Firestore error logger
        }
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore onSnapshot listeners ONLY when auth is ready and user is authenticated
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const unsubs = [
      subscribeToTierConfig((cfg) => setTierConfig(cfg)),
      subscribeToPublicDirectory((dirUsers) => {
        if (dirUsers.length > 0) {
          setDirectoryUsers((prev) => {
            const byUsername = new Map<string, DirectoryUser>();
            prev.forEach((u) => byUsername.set(u.username, u));
            dirUsers.forEach((u) => byUsername.set(u.username, u));
            return Array.from(byUsername.values());
          });
        }
      }),
      subscribeToStories((fsStories) => {
        if (fsStories.length > 0) setStories(fsStories);
      }),
      subscribeToCallLogs(uid, (fsLogs) => {
        if (fsLogs.length > 0) setCallLogs(fsLogs);
      }),
      subscribeToUserChats(uid, (fsChats) => {
        if (fsChats.length === 0) return;
        setChats((prev) => {
          const existingMap = new Map(prev.map((c) => [c.id, c]));
          const merged = fsChats.map((fc) => {
            const ex = existingMap.get(fc.id);
            return ex ? { ...fc, messages: ex.messages } : fc;
          });
          const fsIds = new Set(fsChats.map((c) => c.id));
          return [...merged, ...prev.filter((c) => !fsIds.has(c.id))];
        });
      }),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseAuthReady, firebaseUser]);

  // Subscribe to active chat messages in Firestore when authenticated
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser || !activeChatId || isDecoyMode) return;
    const unsub = subscribeToChatMessages(activeChatId, firebaseUser.uid, (fsMsgs) => {
      if (fsMsgs.length === 0) return;
      setChats((prev) =>
        prev.map((c) => (c.id === activeChatId ? { ...c, messages: fsMsgs } : c))
      );
    });
    return () => unsub();
  }, [firebaseAuthReady, firebaseUser, activeChatId, isDecoyMode]);

  // Sync profile & settings edits to server AND Firebase Firestore
  const syncUserToServer = useCallback(
    (profilePatch?: Partial<UserProfile>, settingsPatch?: Partial<AppSettings>) => {
      if (firebaseUser) {
        void syncProfileAndSettingsToFirestore(
          firebaseUser.uid,
          profilePatch,
          settingsPatch,
          settingsRef.current
        ).catch(() => {});
      }
      if (!userToken) return;
      fetch(apiUrl('/api/user/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ profilePatch, settingsPatch }),
      }).catch(() => {
        // ignore transient sync failures
      });
    },
    [userToken, firebaseUser]
  );

  const openUpgradeForFeature = useCallback((featureKey: FeatureKey | null = null) => {
    setLockedFeatureKey(featureKey);
    setUpgradeModalOpen(true);
  }, []);

  const handleOpenAdminEntry = useCallback(() => {
    if (adminToken) {
      setAdminDashboardOpen(true);
    } else {
      setAdminAuthOpen(true);
    }
  }, [adminToken]);

  const handleLogoutAdmin = useCallback(() => {
    if (adminToken) {
      fetch(apiUrl('/api/admin/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    setAdminDashboardOpen(false);
    showToast('Sesi Panel Manajemen Admin dikunci.');
  }, [adminToken, showToast]);

  // =========================================================================
  // LOCAL PERSISTENCE & DYNAMIC THEME / CSS VARIABLE ENGINE
  // =========================================================================
  useEffect(() => {
    try {
      if (user) {
        const { password: _omitted, ...safeUser } = user;
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(safeUser));
      } else {
        localStorage.removeItem(STORAGE_USER_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS_KEY, JSON.stringify(bookmarkedIds));
    } catch {
      // ignore
    }
  }, [bookmarkedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DECOY_CHATS_KEY, JSON.stringify(decoyChats));
    } catch {
      // ignore
    }
  }, [decoyChats]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DECOY_CALLS_KEY, JSON.stringify(decoyCallLogs));
    } catch {
      // ignore
    }
  }, [decoyCallLogs]);

  // Apply Dynamic Theme Tokens to :root & document title
  useEffect(() => {
    const root = document.documentElement;
    const isDark = settings.colorMode === 'dark';
    const nt = NEWS_THEMES[settings.newsTheme] || NEWS_THEMES.navy;

    root.style.setProperty('--news-primary', nt.primary);
    root.style.setProperty('--news-primary-hover', nt.hover);
    if (!isDark) {
      root.style.setProperty('--news-soft', nt.soft);
      root.style.setProperty('--news-soft-border', nt.border);
      root.style.setProperty('--news-soft-text', nt.softText);
    } else {
      root.style.removeProperty('--news-soft');
      root.style.removeProperty('--news-soft-border');
      root.style.removeProperty('--news-soft-text');
    }

    const chosenVt = VAULT_THEMES[settings.vaultTheme] || VAULT_THEMES.emeraldDark;
    const vt = isDark
      ? settings.vaultTheme === 'cleanLight'
        ? VAULT_THEMES.emeraldDark
        : chosenVt
      : {
          ...VAULT_THEMES.cleanLight,
          bubbleMe: chosenVt.bubbleMe === '#202c33' ? '#0f766e' : chosenVt.bubbleMe,
          accent: chosenVt.accent === '#10b981' ? '#0d9488' : chosenVt.accent,
          accentText: '#ffffff',
        };

    root.style.setProperty('--vault-bg', vt.bg);
    root.style.setProperty('--vault-surface', vt.surface);
    root.style.setProperty('--vault-surface-2', vt.surface2);
    root.style.setProperty('--vault-border', vt.border);
    root.style.setProperty('--vault-bubble-me', vt.bubbleMe);
    root.style.setProperty('--vault-bubble-them', vt.bubbleThem);
    root.style.setProperty('--vault-accent', vt.accent);
    root.style.setProperty('--vault-accent-text', vt.accentText);
    root.style.setProperty('--vault-text', vt.text);
    root.style.setProperty('--vault-muted', vt.muted);
    root.style.setProperty('--vault-wall-dot', vt.wallDot);

    const portal = settings.portalName || 'MetroBerita';
    document.title = `${portal} — Berita Terkini Indonesia`;
    const metaTheme = document.getElementById('theme-color-meta');
    if (metaTheme) {
      metaTheme.setAttribute('content', screen === 'vault' ? vt.surface : nt.primary);
    }
  }, [settings, screen]);

  // =========================================================================
  // PANIC HIDE, AUTO-LOCK ON TAB BLUR, DOUBLE-ESC & IDLE TIMER
  // =========================================================================
  const triggerDisguisedPushSimulation = useCallback(
    (customSecretMessage?: string, targetChatId = 'c1') => {
      if (!userRef.current) {
        showToast('Silakan masuk/daftar terlebih dahulu.');
        return;
      }
      const secretTexts = [
        'Pesan rahasia baru: Jadi ketemu jam 8 malam di tempat biasa?',
        'Aku baru kirim info penting, cek chat ya kalau sudah aman.',
        'Jangan lupa balas pesan ini pakai mode sekali lihat 🔒',
        'Dokumen proyek sudah aman di tangan tim.',
      ];
      const realText =
        customSecretMessage || secretTexts[Math.floor(Math.random() * secretTexts.length)];

      const simulatedMsg: ChatMessage = {
        id: generateUniqueId('m'),
        sender: 'them',
        senderName: 'Raka Pratama',
        type: 'text',
        content: realText,
        timestamp: Date.now(),
        status: 'delivered',
        reactions: [],
      };

      sendWsEvent('push:disguised', { chatId: targetChatId, message: simulatedMsg });
    },
    [sendWsEvent, showToast]
  );

  const panicHideToNews = useCallback(
    (testPush = false) => {
      setActiveChatId(null);
      setIsDecoyMode(false);
      setReplyingTo(null);
      setPinOverlayOpen(false);
      setActiveStory(null);
      setEditProfileOpen(false);
      setUserSearchOpen(false);
      setNewsSettingsOpen(false);
      setThemeModalOpen(false);
      setVaultSettingsOpen(false);
      setStoryCreateOpen(false);
      setPollModalOpen(false);
      setStarredOpen(false);
      setSelectedChatRowId(null);
      setSelectedMsg(null);
      setOnceViewMsg(null);
      setLightboxSrc(null);
      setLocationModalOpen(false);

      setScreen('news');
      triggerNativeHaptic('medium');

      if (testPush) {
        showToast('Kembali ke berita... Notifikasi kamuflase masuk dalam 3 detik.');
        window.setTimeout(() => {
          triggerDisguisedPushSimulation();
        }, 3000);
      }
    },
    [showToast, triggerDisguisedPushSimulation]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && screenRef.current === 'vault' && settingsRef.current.autoLockOnBlur) {
        panicHideToNews(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Initialize native Capacitor mobile shell (Android APK / iPhone IPA)
    initNativeShell();
    const removeNativeListeners = registerNativeAppListeners({
      onBackButton: () => {
        if (activeChatIdRef.current) {
          setActiveChatId(null);
          setReplyingTo(null);
          return true;
        }
        if (screenRef.current === 'vault') {
          panicHideToNews(false);
          return true;
        }
        return false;
      },
      onBackground: () => {
        if (screenRef.current === 'vault' && settingsRef.current.autoLockOnBlur) {
          panicHideToNews(false);
        }
      },
    });

    const trackActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const activityEvents: (keyof DocumentEventMap)[] = [
      'click',
      'keydown',
      'touchstart',
      'pointerdown',
      'touchmove',
      'wheel',
      'input',
    ];
    activityEvents.forEach((ev) =>
      document.addEventListener(ev, trackActivity, { passive: true })
    );

    let lastEsc = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && screenRef.current === 'vault' && !adminDashboardOpenRef.current) {
        const now = Date.now();
        if (now - lastEsc < 500) panicHideToNews(false);
        lastEsc = now;
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Precision idle auto-lock (supports 5s+), trial expiry check & decoy disappearing sweep
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      setDecoyChats((prev) =>
        prev.map((c) => ({
          ...c,
          messages: c.messages.filter((m) => !m.expiresAt || m.expiresAt > now),
        }))
      );
      if (
        screenRef.current === 'vault' &&
        userRef.current &&
        userRef.current.plan === 'trial' &&
        isTrialExpired(userRef.current)
      ) {
        setTrialCheckTick((t) => t + 1);
      }
      const idleSec = settingsRef.current.idleLockSeconds;
      if (
        screenRef.current === 'vault' &&
        !adminDashboardOpenRef.current &&
        idleSec > 0 &&
        now - lastActivityRef.current >= idleSec * 1000
      ) {
        panicHideToNews(false);
        showToast(`Ruang privat dikunci otomatis (${formatIdleLockLabel(idleSec)} tidak aktif).`);
      }
    }, 500);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      removeNativeListeners();
      activityEvents.forEach((ev) => document.removeEventListener(ev, trackActivity));
      document.removeEventListener('keydown', onKeyDown);
      window.clearInterval(intervalId);
    };
  }, [panicHideToNews, showToast]);

  // =========================================================================
  // ACTIVE COLLECTION HELPERS (REAL VS DECOY)
  // =========================================================================
  const activeChatsCollection = isDecoyMode ? decoyChats : chats;
  const activeCallLogsCollection = isDecoyMode ? decoyCallLogs : callLogs;
  const activeChat = activeChatsCollection.find((c) => c.id === activeChatId) || null;
  const selectedChatRow = activeChatsCollection.find((c) => c.id === selectedChatRowId) || null;
  const totalUnreadMain = chats.reduce((acc, c) => acc + (c.unread || 0), 0);

  const openConfirm = (title: string, desc: string, onYes: () => void) => {
    setConfirmDialog({ open: true, title, desc, onYes });
  };

  // =========================================================================
  // ACTIONS: THEME, NEWS, AUTH, PROFILE, SETTINGS
  // =========================================================================
  const handleSetColorMode = (mode: ColorMode) => {
    const nextVaultTheme: VaultThemeKey =
      mode === 'light'
        ? settings.vaultTheme || 'cleanLight'
        : settings.vaultTheme === 'cleanLight'
        ? 'emeraldDark'
        : settings.vaultTheme;
    setSettings((prev) => ({
      ...prev,
      colorMode: mode,
      vaultTheme: nextVaultTheme,
    }));
    syncUserToServer(undefined, { colorMode: mode, vaultTheme: nextVaultTheme });
    showToast(mode === 'dark' ? '🌙 Mode Gelap diaktifkan' : '☀️ Mode Terang diaktifkan');
  };

  const handleToggleColorMode = () => {
    handleSetColorMode(settings.colorMode === 'dark' ? 'light' : 'dark');
  };

  const handleUnlockVaultDirect = (asDecoy: boolean) => {
    if (asDecoy && !hasFeatureAccess(user, 'decoyMode', tierConfig)) {
      setPinOverlayOpen(false);
      setIsDecoyMode(false);
      setScreen('vault');
      openUpgradeForFeature('decoyMode');
      showToast('Mode Decoy (PIN Pengalih) khusus untuk pengguna Berbayar Pro.');
      return;
    }
    setIsDecoyMode(asDecoy);
    setActiveChatId(null);
    setActiveArticle(null);
    setPinOverlayOpen(false);
    setVaultTab('chats');
    lastActivityRef.current = Date.now();
    setScreen('vault');
  };

  const handleToggleBookmark = (articleId: string) => {
    setBookmarkedIds((prev) => {
      if (prev.includes(articleId)) {
        showToast('Artikel dihapus dari daftar tersimpan');
        return prev.filter((id) => id !== articleId);
      }
      showToast('Artikel disimpan 🔖');
      return [articleId, ...prev];
    });
  };

  const handleOpenChat = (chatId: string) => {
    setActiveChatId(chatId);
    setReplyingTo(null);
    if (isDecoyMode) {
      setDecoyChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unread: 0 } : c)));
    } else {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unread: 0 } : c)));
      sendWsEvent('msg:read', { chatId, readerClientId: clientIdRef.current });
    }
  };

  // =========================================================================
  // ACTIONS: MESSAGING (TEXT, IMAGE, VOICE, GIF, DOC, POLL, LOCATION, ONCE-VIEW)
  // =========================================================================
  const handleSendMessage = (payload: Partial<ChatMessage>) => {
    if (!activeChat || !user) return;

    const msg: ChatMessage = {
      id: generateUniqueId('m'),
      sender: 'me',
      senderUserId: user.id,
      senderName: user.name,
      type: payload.type || 'text',
      content: payload.content ?? null,
      caption: payload.caption,
      meta: payload.meta,
      timestamp: Date.now(),
      status: 'sent',
      reactions: [],
      onceView: !!payload.onceView,
      onceOpened: false,
      replyTo: replyingTo ? { ...replyingTo } : null,
      expiresAt: activeChat.disappearSeconds
        ? Date.now() + activeChat.disappearSeconds * 1000
        : null,
    };

    setReplyingTo(null);

    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) => (c.id === activeChat.id ? { ...c, messages: [...c.messages, msg] } : c))
      );
    } else {
      // Optimistic local insert + server-authoritative broadcast
      setChats((prev) =>
        prev.map((c) => (c.id === activeChat.id ? { ...c, messages: [...c.messages, msg] } : c))
      );
      sendWsEvent('msg:send', {
        chatId: activeChat.id,
        message: msg,
        originClientId: clientIdRef.current,
      });
      if (firebaseUser) {
        const peer = directoryUsers.find((u) => u.username === activeChat.username);
        const participants = peer ? [firebaseUser.uid, peer.id] : [firebaseUser.uid];
        void createOrEnsureChatInFirestore({
          chatId: activeChat.id,
          ownerId: firebaseUser.uid,
          participantIds: participants,
          name: activeChat.name,
          avatarColor: activeChat.color,
          peerUsername: activeChat.username,
          disappearSeconds: activeChat.disappearSeconds,
        })
          .then(() =>
            persistMessageToFirestore({
              chatId: activeChat.id,
              participantIds: participants,
              msg,
              senderUid: firebaseUser.uid,
              senderName: user.name,
            })
          )
          .catch(() => {});
      }
    }
  };

  const handleCycleDisappearing = (turnOff = false) => {
    if (!activeChat) return;
    const steps = [0, 15, 60];
    const nextSec = turnOff
      ? 0
      : steps[(steps.indexOf(activeChat.disappearSeconds || 0) + 1) % steps.length];

    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) => (c.id === activeChat.id ? { ...c, disappearSeconds: nextSec } : c))
      );
    } else {
      setChats((prev) =>
        prev.map((c) => (c.id === activeChat.id ? { ...c, disappearSeconds: nextSec } : c))
      );
      sendWsEvent('chat:update', { chatId: activeChat.id, patch: { disappearSeconds: nextSec } });
    }
    showToast(nextSec ? `Pesan sementara: ${nextSec} detik` : 'Pesan sementara dimatikan');
  };

  const handleCloseOnceView = () => {
    if (!onceViewMsg || !activeChat) {
      setOnceViewMsg(null);
      return;
    }
    const targetMsgId = onceViewMsg.id;
    const targetChatId = activeChat.id;
    setOnceViewMsg(null);

    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === targetMsgId ? { ...m, onceOpened: true, content: '' } : m
                ),
              }
            : c
        )
      );
    } else {
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === targetMsgId ? { ...m, onceOpened: true, content: '' } : m
                ),
              }
            : c
        )
      );
      sendWsEvent('msg:once_opened', { chatId: targetChatId, msgId: targetMsgId });
    }
    showToast('Pesan sekali lihat telah dihancurkan.');
  };

  const handleVotePoll = (msgId: string, optIndex: number) => {
    if (!activeChat || !user) return;
    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) => {
          if (c.id !== activeChat.id) return c;
          return {
            ...c,
            messages: c.messages.map((m) => {
              if (m.id !== msgId || !m.meta?.options?.[optIndex]) return m;
              const options = m.meta.options.map((opt, idx) => {
                if (idx !== optIndex) return opt;
                const voters = opt.voters ? [...opt.voters] : [];
                const already = voters.includes(user.id);
                return {
                  ...opt,
                  voters: already ? voters.filter((v) => v !== user.id) : [...voters, user.id],
                  votes: already ? Math.max(0, opt.votes - 1) : opt.votes + 1,
                  myVote: !already,
                };
              });
              return { ...m, meta: { ...m.meta, options } };
            }),
          };
        })
      );
    } else {
      sendWsEvent('msg:poll_vote', {
        chatId: activeChat.id,
        msgId,
        optIndex,
        voterId: user.id,
      });
    }
  };

  const handleStopLiveLocation = (msgId: string) => {
    if (!activeChat) return;
    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === msgId && m.meta
                    ? { ...m, meta: { ...m.meta, liveActive: false } }
                    : m
                ),
              }
            : c
        )
      );
    } else {
      sendWsEvent('msg:location_stop', { chatId: activeChat.id, msgId });
    }
    showToast('Berbagi lokasi live dihentikan.');
  };

  // =========================================================================
  // ACTIONS: CHAT ROW & MESSAGE QUICK ACTIONS
  // =========================================================================
  const updateChatMeta = (chatId: string, patch: Partial<ChatThread>, toastText: string) => {
    if (isDecoyMode) {
      setDecoyChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, ...patch } : c)));
    } else {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, ...patch } : c)));
      sendWsEvent('chat:update', { chatId, patch });
    }
    setSelectedChatRowId(null);
    showToast(toastText);
  };

  const handleDeleteChatRow = (chatId: string) => {
    setSelectedChatRowId(null);
    openConfirm(
      'Hapus Obrolan Ini?',
      'Seluruh riwayat pesan di obrolan ini akan dihapus permanen.',
      () => {
        if (isDecoyMode) {
          setDecoyChats((prev) => prev.filter((c) => c.id !== chatId));
        } else {
          setChats((prev) => prev.filter((c) => c.id !== chatId));
          sendWsEvent('chat:delete', { chatId });
        }
        showToast('Obrolan dihapus.');
      }
    );
  };

  const handleStartChatWithDirectoryUser = (dirUser: DirectoryUser) => {
    const existing = activeChatsCollection.find((c) => c.username === dirUser.username);
    if (existing) {
      setUserSearchOpen(false);
      handleOpenChat(existing.id);
      return;
    }
    if (
      !isDecoyMode &&
      !hasFeatureAccess(user, 'unlimitedChats', tierConfig) &&
      chats.length >= tierConfig.trialMaxChats
    ) {
      setUserSearchOpen(false);
      openUpgradeForFeature('unlimitedChats');
      showToast(`Kuota Uji Coba maksimal ${tierConfig.trialMaxChats} obrolan aktif.`);
      return;
    }
    const newChat: ChatThread = {
      id: generateUniqueId('c'),
      name: dirUser.name,
      username: dirUser.username,
      avatar: dirUser.name[0].toUpperCase(),
      color: dirUser.color,
      online: dirUser.online,
      isGroup: false,
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [
        {
          id: generateUniqueId('m_welcome'),
          sender: 'them',
          senderName: dirUser.name,
          type: 'text',
          content: `Halo! Saya ${dirUser.name} (@${dirUser.username}). Saluran obrolan terenkripsi kita sudah siap 🔒`,
          timestamp: Date.now(),
          status: 'read',
          reactions: [],
        },
      ],
    };
    if (isDecoyMode) {
      setDecoyChats((prev) => [newChat, ...prev]);
    } else {
      setChats((prev) => [newChat, ...prev]);
      sendWsEvent('chat:create', newChat);
      if (firebaseUser) {
        void createOrEnsureChatInFirestore({
          chatId: newChat.id,
          ownerId: firebaseUser.uid,
          participantIds: [firebaseUser.uid, dirUser.id],
          name: newChat.name,
          avatarColor: newChat.color,
          peerUsername: newChat.username,
        }).catch(() => {});
      }
    }
    setUserSearchOpen(false);
    handleOpenChat(newChat.id);
  };

  const handleAddManualContact = (name: string, phone: string, isGroup: boolean) => {
    if (
      !isDecoyMode &&
      !hasFeatureAccess(user, 'unlimitedChats', tierConfig) &&
      chats.length >= tierConfig.trialMaxChats
    ) {
      setUserSearchOpen(false);
      openUpgradeForFeature('unlimitedChats');
      showToast(`Kuota Uji Coba maksimal ${tierConfig.trialMaxChats} obrolan aktif.`);
      return;
    }
    const colors = ['bg-emerald-600', 'bg-indigo-600', 'bg-rose-600', 'bg-amber-600', 'bg-teal-600'];
    const newChat: ChatThread = {
      id: generateUniqueId('c'),
      name,
      username: phone.replace(/^@/, '') || name.toLowerCase().replace(/\s+/g, '_'),
      avatar: name[0].toUpperCase(),
      color: colors[Math.floor(Math.random() * colors.length)],
      online: true,
      isGroup,
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [],
    };
    if (isDecoyMode) {
      setDecoyChats((prev) => [newChat, ...prev]);
    } else {
      setChats((prev) => [newChat, ...prev]);
      sendWsEvent('chat:create', newChat);
    }
    setUserSearchOpen(false);
    handleOpenChat(newChat.id);
  };

  // =========================================================================
  // ACTIONS: VOICE & VIDEO CALLS + DISGUISE CALL
  // =========================================================================
  const startCall = (chatId: string, type: 'voice' | 'video') => {
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);

    setCallState({
      active: true,
      type,
      chatId,
      connected: false,
      seconds: 0,
      muted: false,
      speaker: false,
      disguised: false,
    });

    callConnectTimerRef.current = window.setTimeout(() => {
      setCallState((prev) => (prev.active ? { ...prev, connected: true } : prev));
      callTimerRef.current = window.setInterval(() => {
        setCallState((prev) => (prev.active ? { ...prev, seconds: prev.seconds + 1 } : prev));
      }, 1000);
    }, 1800);
  };

  const endCall = () => {
    if (!callState.active) return;
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);

    const { chatId, seconds, type } = callState;
    setCallState({
      active: false,
      type: 'voice',
      chatId: null,
      connected: false,
      seconds: 0,
      muted: false,
      speaker: false,
      disguised: false,
    });

    if (!chatId) return;
    const targetChat = activeChatsCollection.find((c) => c.id === chatId);
    if (!targetChat) return;

    const callTypeLabel = type === 'video' ? '📹 Video Call' : '📞 Voice Call';
    const durFormatted = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
      seconds % 60
    ).padStart(2, '0')}`;
    const durText = seconds > 0 ? `berlangsung ${durFormatted}` : 'dibatalkan';

    const callMsg: ChatMessage = {
      id: generateUniqueId('m_call'),
      sender: 'me',
      senderUserId: user?.id,
      type: 'call_log',
      content: `${callTypeLabel} ${durText}`,
      timestamp: Date.now(),
    };

    const logEntry: CallLogItem = {
      id: generateUniqueId('cl'),
      chatId: targetChat.id,
      name: targetChat.name,
      avatar: targetChat.avatar,
      color: targetChat.color,
      type,
      direction: 'outgoing',
      missed: seconds === 0,
      duration: seconds > 0 ? durFormatted : 'Dibatalkan',
      timestamp: Date.now(),
    };

    if (isDecoyMode) {
      setDecoyChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, messages: [...c.messages, callMsg] } : c))
      );
      setDecoyCallLogs((prev) => [logEntry, ...prev]);
    } else {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, messages: [...c.messages, callMsg] } : c))
      );
      setCallLogs((prev) => [logEntry, ...prev]);
      sendWsEvent('msg:send', {
        chatId,
        message: callMsg,
        originClientId: clientIdRef.current,
      });
      sendWsEvent('call:log', logEntry);
      if (firebaseUser) {
        void addCallLogToFirestore(logEntry, firebaseUser.uid).catch(() => {});
      }
    }
  };

  // =========================================================================
  // ACTIONS: STORIES, EXPORT BACKUP, PANIC WIPE, LOGOUT
  // =========================================================================
  const handlePublishStory = (text: string, image: string | null, bg: string) => {
    if (!user) return;
    const newStory: StoryItem = {
      id: generateUniqueId('st'),
      isMine: true,
      authorId: user.id,
      name: user.name,
      avatar: (user.name[0] || 'S').toUpperCase(),
      color: user.avatarColor || 'bg-emerald-600',
      time: 'baru saja',
      createdAt: Date.now(),
      text,
      image,
      bg,
      viewed: false,
    };
    setStories((prev) => [newStory, ...prev]);
    if (!isDecoyMode) {
      sendWsEvent('story:create', newStory);
      if (firebaseUser) {
        void publishStoryToFirestore(newStory, firebaseUser.uid).catch(() => {});
      }
    }
    setStoryCreateOpen(false);
    showToast('Status terenkripsi diterbitkan (24 jam).');
  };

  const handleExportBackup = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        profile: { name: user?.name, username: user?.username },
        chatsCount: chats.length,
        chats,
      };
      if (!hasFeatureAccess(user, 'backupExport', tierConfig)) {
        openUpgradeForFeature('backupExport');
        showToast('Ekspor Backup JSON khusus untuk pengguna Berbayar Pro.');
        return;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shadowchat_backup_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Backup chat berhasil diunduh!');
    } catch {
      showToast('Gagal mengekspor backup.');
    }
  };

  const handleRequestBrowserNotification = () => {
    if (!('Notification' in window)) {
      showToast('Browser tidak mendukung notifikasi sistem.');
      return;
    }
    Notification.requestPermission()
      .then((perm) => {
        if (perm === 'granted') showToast('Notifikasi perangkat aktif (mode kamuflase berita).');
        else showToast('Izin notifikasi ditolak browser.');
      })
      .catch(() => showToast('Gagal meminta izin notifikasi.'));
  };

  const callPeerChat = activeChatsCollection.find((c) => c.id === callState.chatId) || null;
  const portalName = settings.portalName || 'MetroBerita';
  const portalLetter = portalName[0].toUpperCase();
  const mustSubscribeNow = Boolean(
    screen === 'vault' && !isDecoyMode && user && isTrialExpired(user)
  );

  // Sync native Android/iOS status bar with active screen & color mode
  useEffect(() => {
    syncNativeStatusBar(screen, settings.colorMode === 'dark');
  }, [screen, settings.colorMode]);

  const runningNativeMobile = isNativeApp();

  return (
    <div className="flex items-center justify-center w-full h-[100dvh] bg-[#0f172a]">
      {/* Desktop Side Helper (hidden inside real Android APK / iPhone IPA) */}
      {!runningNativeMobile && (
      <aside className="hidden xl:flex flex-col gap-4 w-72 mr-8 text-slate-200">
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-sm tracking-wide uppercase text-sky-400">
              Panduan Uji Coba Pro
            </h2>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                wsConnected
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {wsConnected ? `WS Live (${connectedCount})` : 'Menghubungkan...'}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed mb-3">
            Aplikasi menyamar sebagai portal berita <strong>{portalName}</strong> dengan sinkronisasi
            WebSocket real-time antar perangkat Android, iPhone, dan desktop. Semua notifikasi pesan
            baru tampil sebagai <em>Berita Terkini</em>.
          </p>
          <div className="space-y-2.5 text-xs">
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700/80">
              <div className="font-semibold text-amber-300 mb-0.5">1. PIN Utama &amp; PIN Pengalih</div>
              <p className="text-slate-400">
                PIN Utama:{' '}
                <code className="text-white bg-slate-700 px-1 rounded">{user?.pin || '1234'}</code>
                <br />
                PIN Decoy (Palsu):{' '}
                <code className="text-white bg-slate-700 px-1 rounded">
                  {settings.decoyPin || '0000'}
                </code>
              </p>
            </div>
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700/80">
              <div className="font-semibold text-emerald-300 mb-0.5">2. Gesture Rahasia ke Chat</div>
              <ul className="text-slate-400 list-disc pl-4 space-y-1">
                <li>
                  <strong>Ketuk 3x cepat</strong> logo portal berita
                </li>
                <li>
                  <strong>Tahan 1.2 detik</strong> label <em>BREAKING</em>
                </li>
                <li>Ketik PIN di kolom cari berita</li>
                <li>
                  Atau <strong>ketuk 2x</strong> tanggal berita
                </li>
              </ul>
            </div>
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700/80">
              <div className="font-semibold text-sky-300 mb-0.5">3. Tes Notifikasi Kamuflase</div>
              <p className="text-slate-400 mb-2">
                Kirim event pesan masuk lintas perangkat berwujud notifikasi berita sesuai pengaturan.
              </p>
              <button
                type="button"
                onClick={() => triggerDisguisedPushSimulation()}
                className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-500 active:scale-95 transition text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5"
              >
                <span>🔔</span> Simulasi Pesan Masuk
              </button>
            </div>
            {user && (
              <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-300">Status Paket Aktif</span>
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase ${
                      user.isAdmin
                        ? 'bg-sky-500/20 text-sky-300'
                        : user.plan === 'paid'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {user.isAdmin ? 'ADMIN' : user.plan === 'paid' ? 'PRO BERBAYAR' : 'UJI COBA'}
                  </span>
                </div>
                {user.plan !== 'paid' && !user.isAdmin && (
                  <button
                    type="button"
                    onClick={() => openUpgradeForFeature(null)}
                    className="w-full py-1.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs transition"
                  >
                    👑 Upgrade ke Paket Pro
                  </button>
                )}
                {user.isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAdminEntry}
                    className="w-full py-1.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs transition"
                  >
                    🛡️ Buka Panel Manajemen Admin
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
      )}

      {/* Main Cross-Platform Mobile App Shell */}
      <div id="app-shell" className={settings.colorMode === 'dark' ? 'mode-dark' : ''}>
        {/* Top Push Notification Banner (Camouflaged as News) */}
        <div className="absolute top-3 left-3 right-3 z-[90] pointer-events-none flex flex-col gap-2">
          {pushBanners.map((b) => (
            <div
              key={b.id}
              onClick={() => {
                setPushBanners((prev) => prev.filter((item) => item.id !== b.id));
                if (screen === 'vault') setScreen('news');
                const art = NEWS_ARTICLES.find((a) => a.id === b.articleId) || NEWS_ARTICLES[0];
                setActiveArticle(art);
              }}
              className={`pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3 shadow-2xl flex items-start gap-3 cursor-pointer ${
                b.exiting ? 'notif-exit' : 'notif-enter'
              }`}
            >
              <div className="w-9 h-9 rounded-xl news-bg-primary text-white font-serif-news font-black text-lg flex items-center justify-center shrink-0 shadow-sm">
                {portalLetter}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold news-text-primary tracking-wide">
                    {portalName} • {b.cat}
                  </span>
                  <span className="text-[10px] text-slate-400">baru saja</span>
                </div>
                <p className="text-xs font-bold text-slate-900 leading-snug mt-0.5 line-clamp-2">
                  {b.title}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Admin Broadcast Notice Banner */}
        {adminNoticeBanner && (
          <div className="absolute top-3 left-3 right-3 z-[92] bg-indigo-950/95 border border-indigo-400/50 text-white rounded-2xl p-3 shadow-2xl flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-sky-300">
                📣 {adminNoticeBanner.title}
              </div>
              <p className="text-xs text-slate-100 mt-0.5 leading-snug">
                {adminNoticeBanner.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdminNoticeBanner(null)}
              className="text-slate-300 hover:text-white text-base leading-none px-1"
            >
              &times;
            </button>
          </div>
        )}

        {/* SCREEN 1: AUTHENTICATION */}
        {screen === 'auth' && (
          <AuthScreen
            portalName={portalName}
            onAuthSuccess={({ token, user: newUser, settings: srvSettings, tierConfig: srvTier, message }) => {
              setUserToken(token);
              setUser(newUser);
              if (srvSettings) {
                setSettings((prev) => ({
                  ...prev,
                  ...srvSettings,
                  gestures: { ...prev.gestures, ...(srvSettings.gestures || {}) },
                }));
              }
              if (srvTier) setTierConfig(srvTier);
              setScreen('news');
              showToast(message);
            }}
          />
        )}

        {/* SCREEN 2: NEWS PORTAL (CAMOUFLAGE HOME SCREEN) */}
        {screen === 'news' && (
          <NewsPortalScreen
            settings={settings}
            userPin={user?.pin || '1234'}
            totalUnread={totalUnreadMain}
            hasDisguisedCall={callState.active && callState.disguised}
            bookmarkedIds={bookmarkedIds}
            activeArticle={activeArticle}
            onSelectArticle={setActiveArticle}
            onToggleBookmark={handleToggleBookmark}
            onToggleColorMode={handleToggleColorMode}
            onTriggerPushSim={() => triggerDisguisedPushSimulation()}
            onOpenPinOverlay={() => setPinOverlayOpen(true)}
            onUnlockVaultDirect={handleUnlockVaultDirect}
            onReturnToActiveCall={() =>
              setCallState((prev) => ({ ...prev, disguised: false }))
            }
            onCopyLink={() =>
              copyTextToClipboard(window.location.href, (ok) =>
                showToast(ok ? 'Tautan artikel disalin' : 'Tidak dapat menyalin tautan.')
              )
            }
          />
        )}

        {/* PIN UNLOCK OVERLAY */}
        <PinOverlay
          open={pinOverlayOpen}
          expectedPin={user?.pin || '1234'}
          settings={settings}
          onClose={() => setPinOverlayOpen(false)}
          onUnlock={handleUnlockVaultDirect}
          onToast={showToast}
        />

        {/* SCREEN 3: HIDDEN CHAT VAULT */}
        {screen === 'vault' && user && (
          <section className="absolute inset-0 z-40 vault-bg flex flex-col">
            {!activeChat ? (
              <VaultHubScreen
                user={user}
                settings={settings}
                tierConfig={tierConfig}
                isDecoyMode={isDecoyMode}
                vaultTab={vaultTab}
                chats={activeChatsCollection}
                stories={stories}
                callLogs={activeCallLogsCollection}
                wsConnected={wsConnected}
                connectedCount={connectedCount}
                onSwitchTab={setVaultTab}
                onToggleColorMode={handleToggleColorMode}
                onOpenUserSearch={() => setUserSearchOpen(true)}
                onOpenStarred={() => setStarredOpen(true)}
                onPanicHide={panicHideToNews}
                onOpenChat={handleOpenChat}
                onOpenChatRowOptions={setSelectedChatRowId}
                onOpenCreateStory={() => setStoryCreateOpen(true)}
                onOpenStoryViewer={(st) => {
                  setStories((prev) =>
                    prev.map((s) => (s.id === st.id ? { ...s, viewed: true } : s))
                  );
                  setActiveStory({ ...st, viewed: true });
                }}
                onDirectCallFromLog={(chatId, type) => {
                  const target =
                    activeChatsCollection.find((c) => c.id === chatId) || activeChatsCollection[0];
                  if (!target) {
                    showToast('Kontak tidak ditemukan.');
                    return;
                  }
                  setActiveChatId(target.id);
                  startCall(target.id, type);
                }}
                onConfirmClearCallLogs={() =>
                  openConfirm(
                    'Bersihkan Log Panggilan?',
                    'Seluruh riwayat panggilan suara dan video akan dihapus permanen.',
                    () => {
                      if (isDecoyMode) setDecoyCallLogs([]);
                      else {
                        setCallLogs([]);
                        sendWsEvent('call:clear', {});
                      }
                      showToast('Riwayat panggilan dibersihkan.');
                    }
                  )
                }
                onOpenEditProfile={() => setEditProfileOpen(true)}
                onOpenVaultSettings={() => setVaultSettingsOpen(true)}
                onOpenNewsSettings={() => setNewsSettingsOpen(true)}
                onOpenThemeTemplate={() => setThemeModalOpen(true)}
                onOpenGestureGuide={() => setGuideOpen(true)}
                onOpenUpgradeModal={(featureKey = null) => openUpgradeForFeature(featureKey)}
                onOpenAdminPanel={handleOpenAdminEntry}
                onRequestBrowserNotif={handleRequestBrowserNotification}
                onConfirmLogout={() =>
                  openConfirm(
                    'Keluar dari Akun?',
                    'Anda harus masuk kembali untuk mengakses portal berita dan ruang chat terenkripsi.',
                    () => {
                      void signOutFirebase();
                      setUser(null);
                      setUserToken(null);
                      setAdminToken(null);
                      setAdminDashboardOpen(false);
                      setActiveChatId(null);
                      setScreen('auth');
                      showToast('Anda telah keluar dari akun.');
                    }
                  )
                }
              />
            ) : (
              <VaultChatView
                chat={activeChat}
                user={user}
                tierConfig={tierConfig}
                currentUserId={user.id}
                wallpaper={settings.wallpaper}
                typingLabel={typingByChat[activeChat.id] || null}
                replyingTo={replyingTo}
                onCancelReply={() => setReplyingTo(null)}
                onBack={() => {
                  setActiveChatId(null);
                  setReplyingTo(null);
                }}
                onPanicHide={() => panicHideToNews(false)}
                onCycleDisappearing={handleCycleDisappearing}
                onStartCall={(type) => startCall(activeChat.id, type)}
                onSendMessage={handleSendMessage}
                onTypingChange={(isTyping) => {
                  if (!isDecoyMode) {
                    sendWsEvent('typing:update', {
                      chatId: activeChat.id,
                      isTyping,
                      senderName: user.name,
                    });
                  }
                }}
                onOpenOnceView={setOnceViewMsg}
                onOpenLightbox={setLightboxSrc}
                onVotePoll={handleVotePoll}
                onStopLiveLocation={handleStopLiveLocation}
                onOpenLocationModal={() => setLocationModalOpen(true)}
                onOpenPollModal={() => setPollModalOpen(true)}
                onOpenMsgActions={setSelectedMsg}
                onFeatureLocked={(feat) => openUpgradeForFeature(feat)}
              />
            )}
          </section>
        )}

        {/* ALL MODALS & OVERLAYS */}
        <OnceViewModal msg={onceViewMsg} onCloseDestroy={handleCloseOnceView} />

        <ImageLightboxModal src={lightboxSrc} onClose={() => setLightboxSrc(null)} />

        <LiveLocationModal
          open={locationModalOpen}
          onClose={() => setLocationModalOpen(false)}
          onConfirmSend={(coords, duration) => {
            setLocationModalOpen(false);
            handleSendMessage({
              type: 'location',
              content: coords.name,
              meta: { lat: coords.lat, lng: coords.lng, duration, liveActive: true },
            });
          }}
        />

        <CallOverlayModal
          call={callState}
          peerChat={callPeerChat}
          onToggleMute={() => {
            setCallState((prev) => {
              const next = !prev.muted;
              showToast(next ? 'Mikrofon dibisukan' : 'Mikrofon aktif');
              return { ...prev, muted: next };
            });
          }}
          onToggleSpeaker={() => {
            setCallState((prev) => {
              const next = !prev.speaker;
              showToast(next ? 'Speaker aktif' : 'Mode earpiece');
              return { ...prev, speaker: next };
            });
          }}
          onToggleVideo={() => {
            if (callState.type !== 'video' && !hasFeatureAccess(user, 'videoCall', tierConfig)) {
              openUpgradeForFeature('videoCall');
              showToast('Video Call khusus untuk pengguna Berbayar Pro.');
              return;
            }
            setCallState((prev) => ({
              ...prev,
              type: prev.type === 'video' ? 'voice' : 'video',
            }));
          }}
          onDisguiseCall={() => {
            if (!hasFeatureAccess(user, 'videoCall', tierConfig)) {
              openUpgradeForFeature('videoCall');
              showToast('Mode Samarkan Panggilan khusus untuk pengguna Berbayar Pro.');
              return;
            }
            setCallState((prev) => ({ ...prev, disguised: true }));
            setScreen('news');
            showToast('Panggilan disamarkan di latar belakang.');
          }}
          onEndCall={endCall}
        />

        {user && (
          <EditProfileModal
            open={editProfileOpen}
            user={user}
            onClose={() => setEditProfileOpen(false)}
            onSave={(patch) => {
              setUser((prev) => (prev ? { ...prev, ...patch } : prev));
              syncUserToServer(patch);
              setEditProfileOpen(false);
              showToast('Profil berhasil diperbarui!');
            }}
          />
        )}

        {user && (
          <UserSearchModal
            open={userSearchOpen}
            currentUsername={user.username}
            onlinePeers={onlinePeers}
            directoryUsers={directoryUsers}
            onClose={() => setUserSearchOpen(false)}
            onCopyMyId={() =>
              copyTextToClipboard(`@${user.username}`, (ok) =>
                showToast(ok ? `Username @${user.username} disalin!` : 'Gagal menyalin.')
              )
            }
            onStartChatWithUser={handleStartChatWithDirectoryUser}
            onAddManualContact={handleAddManualContact}
          />
        )}

        <NewsSettingsModal
          open={newsSettingsOpen}
          settings={settings}
          onClose={() => setNewsSettingsOpen(false)}
          onSave={(patch) => {
            setSettings((prev) => ({ ...prev, ...patch }));
            syncUserToServer(undefined, patch);
            setNewsSettingsOpen(false);
            showToast(`Portal berita "${patch.portalName || settings.portalName}" diperbarui!`);
          }}
        />

        <ThemeTemplateModal
          open={themeModalOpen}
          settings={settings}
          onClose={() => setThemeModalOpen(false)}
          onSetColorMode={handleSetColorMode}
          onSelectNewsTheme={(key: NewsThemeKey) => {
            setSettings((prev) => ({ ...prev, newsTheme: key }));
            syncUserToServer(undefined, { newsTheme: key });
          }}
          onSelectVaultTheme={(key: VaultThemeKey) => {
            const nextMode: ColorMode = key === 'cleanLight' ? 'light' : 'dark';
            setSettings((prev) => ({
              ...prev,
              vaultTheme: key,
              colorMode: nextMode,
            }));
            syncUserToServer(undefined, { vaultTheme: key, colorMode: nextMode });
          }}
          onSelectWallpaper={(pattern: WallpaperPattern) => {
            setSettings((prev) => ({ ...prev, wallpaper: pattern }));
            syncUserToServer(undefined, { wallpaper: pattern });
          }}
        />

        <VaultSettingsModal
          open={vaultSettingsOpen}
          settings={settings}
          onClose={() => setVaultSettingsOpen(false)}
          onOpenShortcut={(target) => {
            setVaultSettingsOpen(false);
            if (target === 'profile') setEditProfileOpen(true);
            else if (target === 'news') {
              if (hasFeatureAccess(user, 'customThemes', tierConfig)) setNewsSettingsOpen(true);
              else openUpgradeForFeature('customThemes');
            } else {
              if (hasFeatureAccess(user, 'customThemes', tierConfig)) setThemeModalOpen(true);
              else openUpgradeForFeature('customThemes');
            }
          }}
          onChangeMainPin={(oldPin, newPin) => {
            const currentPin = user?.pin || '1234';
            if (oldPin !== currentPin) {
              showToast('PIN lama tidak sesuai!');
              return false;
            }
            if (!/^\d{4}$/.test(newPin)) {
              showToast('PIN baru harus 4 digit angka!');
              return false;
            }
            if (newPin === settings.decoyPin) {
              showToast('PIN utama tidak boleh sama dengan PIN Decoy!');
              return false;
            }
            setUser((prev) => (prev ? { ...prev, pin: newPin } : prev));
            syncUserToServer({ pin: newPin });
            showToast('PIN Utama berhasil diubah!');
            return true;
          }}
          onSaveDecoyPin={(val) => {
            if (!hasFeatureAccess(user, 'decoyMode', tierConfig)) {
              openUpgradeForFeature('decoyMode');
              return;
            }
            if (!/^\d{4}$/.test(val)) {
              showToast('PIN Decoy harus 4 digit angka!');
              return;
            }
            if (val === user?.pin) {
              showToast('PIN Decoy harus berbeda dengan PIN Utama!');
              return;
            }
            setSettings((prev) => ({ ...prev, decoyPin: val }));
            syncUserToServer(undefined, { decoyPin: val });
            showToast(`PIN Pengalih (Decoy) disimpan: ${val}`);
          }}
          onUpdateSecuritySettings={(patch) => {
            lastActivityRef.current = Date.now();
            setSettings((prev) => ({ ...prev, ...patch }));
            syncUserToServer(undefined, patch);
            if (typeof patch.idleLockSeconds === 'number') {
              showToast(
                patch.idleLockSeconds > 0
                  ? `Auto-Lock aktif: ${formatIdleLockLabel(patch.idleLockSeconds)} tidak aktif.`
                  : 'Auto-Lock tidak aktif dimatikan.'
              );
            } else {
              showToast('Pengaturan keamanan disimpan.');
            }
          }}
          onExportBackup={handleExportBackup}
          onConfirmPanicWipe={() =>
            openConfirm(
              'Hapus Semua Jejak Chat?',
              'Semua obrolan rahasia akan dihapus permanen dan langsung kembali ke portal berita.',
              () => {
                setChats([]);
                sendWsEvent('chats:wipe', {});
                panicHideToNews(false);
                showToast('Semua riwayat chat telah dibersihkan.');
              }
            )
          }
          onTestDisguisedPush={() => {
            setVaultSettingsOpen(false);
            panicHideToNews(true);
          }}
        />

        <StoryViewerModal story={activeStory} onClose={() => setActiveStory(null)} />

        <StoryCreateModal
          open={storyCreateOpen}
          onClose={() => setStoryCreateOpen(false)}
          onPublish={handlePublishStory}
        />

        <PollCreateModal
          open={pollModalOpen}
          onClose={() => setPollModalOpen(false)}
          onSubmitPoll={(question, options) => {
            setPollModalOpen(false);
            handleSendMessage({
              type: 'poll',
              content: question,
              meta: {
                options: options.map((label) => ({ label, votes: 0, voters: [], myVote: false })),
              },
            });
          }}
        />

        <StarredMessagesModal
          open={starredOpen}
          chats={activeChatsCollection}
          onClose={() => setStarredOpen(false)}
          onJumpToChat={(chatId) => {
            setStarredOpen(false);
            handleOpenChat(chatId);
          }}
        />

        <ChatRowOptionsModal
          chat={selectedChatRow}
          onClose={() => setSelectedChatRowId(null)}
          onPin={() =>
            selectedChatRow &&
            updateChatMeta(
              selectedChatRow.id,
              { pinned: !selectedChatRow.pinned },
              !selectedChatRow.pinned ? 'Obrolan disematkan' : 'Pin dilepas'
            )
          }
          onMute={() =>
            selectedChatRow &&
            updateChatMeta(
              selectedChatRow.id,
              { muted: !selectedChatRow.muted },
              !selectedChatRow.muted ? 'Notifikasi obrolan dibisukan' : 'Notifikasi obrolan aktif'
            )
          }
          onArchive={() =>
            selectedChatRow &&
            updateChatMeta(
              selectedChatRow.id,
              { archived: !selectedChatRow.archived },
              !selectedChatRow.archived ? 'Obrolan diarsipkan' : 'Dikembalikan dari arsip'
            )
          }
          onDelete={() => selectedChatRow && handleDeleteChatRow(selectedChatRow.id)}
        />

        <MsgActionModal
          msg={selectedMsg}
          onClose={() => setSelectedMsg(null)}
          onReact={(emoji) => {
            if (!selectedMsg || !activeChat) return;
            if (isDecoyMode) {
              setDecoyChats((prev) =>
                prev.map((c) =>
                  c.id === activeChat.id
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === selectedMsg.id
                            ? {
                                ...m,
                                reactions: m.reactions?.includes(emoji)
                                  ? m.reactions.filter((r) => r !== emoji)
                                  : [...(m.reactions || []), emoji],
                              }
                            : m
                        ),
                      }
                    : c
                )
              );
            } else {
              sendWsEvent('msg:react', { chatId: activeChat.id, msgId: selectedMsg.id, emoji });
            }
            setSelectedMsg(null);
          }}
          onReply={() => {
            if (!selectedMsg || !activeChat || !user) return;
            const isMe = selectedMsg.senderUserId
              ? selectedMsg.senderUserId === user.id
              : selectedMsg.sender === 'me';
            setReplyingTo({
              id: selectedMsg.id,
              senderName: isMe ? 'Anda' : activeChat.name,
              preview: selectedMsg.onceView
                ? 'Pesan Sekali Lihat'
                : selectedMsg.type === 'text'
                ? selectedMsg.content || ''
                : `[${selectedMsg.type.toUpperCase()}]`,
            });
            setSelectedMsg(null);
          }}
          onStar={() => {
            if (!selectedMsg || !activeChat) return;
            const nextStarred = !selectedMsg.starred;
            if (isDecoyMode) {
              setDecoyChats((prev) =>
                prev.map((c) =>
                  c.id === activeChat.id
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === selectedMsg.id ? { ...m, starred: nextStarred } : m
                        ),
                      }
                    : c
                )
              );
            } else {
              sendWsEvent('msg:star', { chatId: activeChat.id, msgId: selectedMsg.id });
            }
            showToast(nextStarred ? 'Pesan dibintangi ⭐' : 'Bintang pesan dihapus');
            setSelectedMsg(null);
          }}
          onCopy={() => {
            if (selectedMsg && selectedMsg.type === 'text' && !selectedMsg.onceView && selectedMsg.content) {
              copyTextToClipboard(selectedMsg.content, (ok) =>
                showToast(ok ? 'Teks pesan disalin!' : 'Tidak dapat menyalin teks.')
              );
            } else {
              showToast('Jenis pesan ini tidak dapat disalin.');
            }
            setSelectedMsg(null);
          }}
          onDelete={() => {
            if (!selectedMsg || !activeChat) return;
            if (isDecoyMode) {
              setDecoyChats((prev) =>
                prev.map((c) =>
                  c.id === activeChat.id
                    ? { ...c, messages: c.messages.filter((m) => m.id !== selectedMsg.id) }
                    : c
                )
              );
            } else {
              sendWsEvent('msg:delete', { chatId: activeChat.id, msgId: selectedMsg.id });
            }
            setSelectedMsg(null);
          }}
        />

        <GestureGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

        <UpgradeProModal
          open={upgradeModalOpen || mustSubscribeNow}
          user={user}
          tierConfig={tierConfig}
          lockedFeatureKey={mustSubscribeNow ? null : lockedFeatureKey}
          userToken={userToken}
          forcedExpired={mustSubscribeNow}
          onClose={() => {
            if (!mustSubscribeNow) setUpgradeModalOpen(false);
          }}
          onBackToNews={() => {
            setUpgradeModalOpen(false);
            panicHideToNews(false);
          }}
          onLogout={() => {
            setUpgradeModalOpen(false);
            setUser(null);
            setUserToken(null);
            setAdminToken(null);
            setAdminDashboardOpen(false);
            setActiveChatId(null);
            setScreen('auth');
            showToast('Anda telah keluar dari akun.');
          }}
          onUpgraded={(updatedUser, msg) => {
            setUser(updatedUser);
            setUpgradeModalOpen(false);
            showToast(msg);
          }}
          onToast={showToast}
        />

        <ConfirmDialogModal
          dialog={confirmDialog}
          onCancel={() => setConfirmDialog({ open: false, title: '', desc: '', onYes: null })}
        />

        {/* Floating Toast */}
        {toastMsg && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-[95] bg-slate-900/95 text-white text-xs font-medium px-4 py-2 rounded-full shadow-xl border border-slate-700 whitespace-nowrap">
            {toastMsg}
          </div>
        )}
      </div>

      {/* Fullscreen Admin Auth Modal & Admin Management Console */}
      <AdminAuthModal
        open={adminAuthOpen}
        defaultEmail={user?.identifier}
        onClose={() => setAdminAuthOpen(false)}
        onAuthenticated={({
          adminToken: nextAdminToken,
          userToken: nextUserToken,
          user: adminUser,
          settings: srvSettings,
          tierConfig: srvTier,
          message,
        }) => {
          setAdminToken(nextAdminToken);
          if (nextUserToken) setUserToken(nextUserToken);
          if (adminUser) {
            setUser(adminUser);
            setAdminEmail(adminUser.identifier);
          }
          if (srvSettings) {
            setSettings((prev) => ({
              ...prev,
              ...srvSettings,
              gestures: { ...prev.gestures, ...(srvSettings.gestures || {}) },
            }));
          }
          if (srvTier) setTierConfig(srvTier);
          if (screen === 'auth') setScreen('news');
          setAdminAuthOpen(false);
          setAdminDashboardOpen(true);
          showToast(message);
        }}
      />

      <AdminDashboardModal
        open={adminDashboardOpen}
        adminToken={adminToken}
        currentAdminEmail={adminEmail || user?.identifier || ''}
        onClose={() => setAdminDashboardOpen(false)}
        onLogoutAdmin={handleLogoutAdmin}
        onToast={showToast}
      />

      <OfflineIndicator />
    </div>
  );
}
