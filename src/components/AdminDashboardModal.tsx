import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FEATURE_DEFINITIONS,
  IDLE_LOCK_OPTIONS,
  NEWS_THEMES,
  VAULT_THEMES,
  createFeatureMatrix,
  formatRupiah,
  getRemainingDays,
} from '../data/constants';
import type {
  AdminMediaItem,
  AdminOverviewPayload,
  AppSettings,
  ChatThread,
  FeatureKey,
  ManagedUserRecord,
  NewsThemeKey,
  PlanTier,
  SubscriptionPlanOption,
  TierConfig,
  VaultThemeKey,
} from '../types';
import { auth } from '../firebase';
import { saveTierConfigToFirestore } from '../services/firestoreService';
import { apiUrl } from '../utils/api';
import { formatTime } from '../utils/helpers';

type AdminTab = 'overview' | 'users' | 'chats' | 'media' | 'tiers' | 'security';
type UserEditorSection = 'profile' | 'settings' | 'features';
type TierSubTab = 'packages' | 'trial';

interface AdminDashboardModalProps {
  open: boolean;
  adminToken: string | null;
  currentAdminEmail: string;
  onClose: () => void;
  onLogoutAdmin: () => void;
  onToast: (msg: string) => void;
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  open,
  adminToken,
  currentAdminEmail,
  onClose,
  onLogoutAdmin,
  onToast,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // User Management state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'paid' | 'trial' | 'admin' | 'suspended'>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userEditorSection, setUserEditorSection] = useState<UserEditorSection>('profile');
  const [editUserDraft, setEditUserDraft] = useState<ManagedUserRecord | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Chat Inspector state
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatSearch, setChatSearch] = useState('');
  const [confirmDeleteChatId, setConfirmDeleteChatId] = useState<string | null>(null);

  // Media Inspector state
  const [mediaFilter, setMediaFilter] = useState<'all' | AdminMediaItem['mediaType']>('all');
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Tier & Package Manager state
  const [tierDraft, setTierDraft] = useState<TierConfig | null>(null);
  const [tierSubTab, setTierSubTab] = useState<TierSubTab>('packages');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  // Security / Allowlist & Broadcast state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [broadcastTitle, setBroadcastTitle] = useState('Pengumuman MetroBerita');
  const [broadcastMessage, setBroadcastMessage] = useState('');

  const apiCall = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!adminToken) throw new Error('Token Admin tidak tersedia.');
      const res = await fetch(apiUrl(url), {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          ...(options.headers || {}),
        },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          onLogoutAdmin();
        }
        throw new Error(data.error || 'Permintaan Admin gagal.');
      }
      return data;
    },
    [adminToken, onLogoutAdmin]
  );

  const loadOverview = useCallback(async () => {
    if (!open || !adminToken) return;
    setLoading(true);
    try {
      const data = (await apiCall('/api/admin/overview')) as AdminOverviewPayload;
      setOverview(data);
      setTierDraft(data.tierConfig);
      if (data.tierConfig.plans?.length > 0) {
        setExpandedPlanId((prev) => prev || data.tierConfig.plans[0].id);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat data Admin.');
    } finally {
      setLoading(false);
    }
  }, [open, adminToken, apiCall, onToast]);

  useEffect(() => {
    if (open && adminToken) {
      loadOverview();
    }
  }, [open, adminToken, loadOverview]);

  // Sync user draft when selected user changes or overview updates
  useEffect(() => {
    if (!overview || !selectedUserId) {
      setEditUserDraft(null);
      return;
    }
    const found = overview.users.find((u) => u.id === selectedUserId);
    if (found) {
      setEditUserDraft({
        ...found,
        settings: { ...found.settings, gestures: { ...found.settings.gestures } },
        featureOverrides: { ...found.featureOverrides },
      });
    } else {
      setEditUserDraft(null);
    }
    setConfirmDeleteUserId(null);
  }, [overview, selectedUserId]);

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = userSearch.trim().toLowerCase();
    return overview.users.filter((u) => {
      if (userFilter === 'paid' && u.plan !== 'paid') return false;
      if (userFilter === 'trial' && u.plan !== 'trial') return false;
      if (userFilter === 'admin' && !u.isAdmin) return false;
      if (userFilter === 'suspended' && u.status !== 'suspended') return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.identifier.toLowerCase().includes(q)
      );
    });
  }, [overview, userSearch, userFilter]);

  const activeInspectChat: ChatThread | null = useMemo(() => {
    if (!overview || !selectedChatId) return null;
    return overview.chats.find((c) => c.id === selectedChatId) || null;
  }, [overview, selectedChatId]);

  const filteredMedia = useMemo(() => {
    if (!overview) return [];
    if (mediaFilter === 'all') return overview.media;
    return overview.media.filter((m) => m.mediaType === mediaFilter);
  }, [overview, mediaFilter]);

  if (!open || !adminToken) return null;

  // =========================================================================
  // ADMIN MUTATION HANDLERS
  // =========================================================================
  const patchUserDirect = async (
    userId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setSaving(true);
    try {
      const data = await apiCall(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setOverview(data.overview);
      onToast(successMsg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui data user.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserChanges = async (extendDays?: number, expireTrialNow = false) => {
    if (!editUserDraft) return;
    await patchUserDirect(
      editUserDraft.id,
      {
        name: editUserDraft.name,
        bio: editUserDraft.bio,
        pin: editUserDraft.pin,
        plan: editUserDraft.plan,
        status: editUserDraft.status,
        isAdmin: editUserDraft.isAdmin,
        notes: editUserDraft.notes,
        settings: editUserDraft.settings,
        featureOverrides: editUserDraft.featureOverrides,
        ...(extendDays ? { extendDays } : {}),
        ...(expireTrialNow ? { expireTrialNow: true } : {}),
      },
      expireTrialNow
        ? `Masa uji coba ${editUserDraft.name} diakhiri. Menu langganan wajib muncul di perangkat user.`
        : extendDays
        ? `Masa aktif ${editUserDraft.name} diperpanjang +${extendDays} hari!`
        : `Perubahan user & pengaturan ${editUserDraft.name} tersinkron real-time!`
    );
  };

  const handleDeleteUser = async (userId: string, name: string) => {
    setSaving(true);
    try {
      const data = await apiCall(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      setOverview(data.overview);
      setSelectedUserId(null);
      setConfirmDeleteUserId(null);
      onToast(`Akun ${name} telah dihapus.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMessage = async (chatId: string, msgId: string) => {
    try {
      const data = await apiCall(
        `/api/admin/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(msgId)}`,
        { method: 'DELETE' }
      );
      setOverview(data.overview);
      onToast('Pesan/media berhasil dihapus dari histori.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus pesan.');
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    try {
      const data = await apiCall(`/api/admin/chats/${encodeURIComponent(chatId)}`, {
        method: 'DELETE',
      });
      setOverview(data.overview);
      setSelectedChatId(null);
      setConfirmDeleteChatId(null);
      onToast('Ruang obrolan berhasil dihapus.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus obrolan.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      const data = await apiCall(`/api/admin/stories/${encodeURIComponent(storyId)}`, {
        method: 'DELETE',
      });
      setOverview(data.overview);
      onToast('Story pengguna dihapus.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus story.');
    }
  };

  const handleSaveTierConfig = async () => {
    if (!tierDraft) return;
    setSaving(true);
    try {
      const data = await apiCall('/api/admin/config', {
        method: 'PATCH',
        body: JSON.stringify(tierDraft),
      });
      setOverview(data.overview);
      setTierDraft(data.overview.tierConfig);
      if (auth.currentUser) {
        await saveTierConfigToFirestore(data.overview.tierConfig).catch(() => {});
      }
      onToast('Daftar paket, harga, durasi & fitur berhasil disinkronkan ke semua user!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi paket.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddNewPackage = () => {
    if (!tierDraft) return;
    const newId = `pkg_${Date.now().toString(36)}`;
    const newPlan: SubscriptionPlanOption = {
      id: newId,
      name: `Paket Pro Baru ${tierDraft.plans.length + 1}`,
      durationDays: 30,
      price: 59000,
      priceLabel: formatRupiah(59000),
      badge: 'BARU',
      description: 'Paket langganan kustom dengan fitur privasi pilihan.',
      active: true,
      features: createFeatureMatrix(true),
    };
    setTierDraft({
      ...tierDraft,
      plans: [...tierDraft.plans, newPlan],
    });
    setExpandedPlanId(newId);
    onToast('Paket baru ditambahkan ke draft. Klik Simpan untuk menerapkan ke semua user.');
  };

  const updatePlanField = (planId: string, patch: Partial<SubscriptionPlanOption>) => {
    if (!tierDraft) return;
    setTierDraft({
      ...tierDraft,
      plans: tierDraft.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
    });
  };

  const togglePlanFeature = (planId: string, featureKey: FeatureKey, enabled: boolean) => {
    if (!tierDraft) return;
    setTierDraft({
      ...tierDraft,
      plans: tierDraft.plans.map((p) =>
        p.id === planId ? { ...p, features: { ...p.features, [featureKey]: enabled } } : p
      ),
    });
  };

  const setAllPlanFeatures = (planId: string, enabled: boolean) => {
    if (!tierDraft) return;
    setTierDraft({
      ...tierDraft,
      plans: tierDraft.plans.map((p) =>
        p.id === planId ? { ...p, features: createFeatureMatrix(enabled) } : p
      ),
    });
  };

  const handleDeletePlan = (planId: string) => {
    if (!tierDraft) return;
    if (tierDraft.plans.length <= 1) {
      onToast('Minimal harus tersedia 1 paket berbayar.');
      return;
    }
    const nextPlans = tierDraft.plans.filter((p) => p.id !== planId);
    setTierDraft({ ...tierDraft, plans: nextPlans });
    if (expandedPlanId === planId) {
      setExpandedPlanId(nextPlans[0]?.id || null);
    }
    onToast('Paket dihapus dari draft. Klik Simpan untuk menerapkan.');
  };

  const handleResolveUpgrade = async (reqId: string, decision: 'approved' | 'rejected') => {
    try {
      const data = await apiCall(`/api/admin/upgrades/${encodeURIComponent(reqId)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setOverview(data.overview);
      onToast(
        decision === 'approved'
          ? 'Upgrade Pro disetujui & akun user langsung aktif!'
          : 'Permintaan upgrade ditolak.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses permintaan.');
    }
  };

  const handleAddAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) return;
    try {
      const data = await apiCall('/api/admin/allowlist', {
        method: 'POST',
        body: JSON.stringify({ email: newAdminEmail.trim() }),
      });
      setOverview(data.overview);
      setNewAdminEmail('');
      onToast('Email ditambahkan ke daftar akses Admin.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menambah email Admin.');
    }
  };

  const handleRemoveAdminEmail = async (email: string) => {
    try {
      const data = await apiCall('/api/admin/allowlist', {
        method: 'DELETE',
        body: JSON.stringify({ email }),
      });
      setOverview(data.overview);
      onToast(`Akses Admin untuk ${email} dicabut.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mencabut akses Admin.');
    }
  };

  const handleUnblockDevice = async (deviceKey: string, username: string) => {
    try {
      const data = await apiCall(`/api/admin/devices/${encodeURIComponent(deviceKey)}`, {
        method: 'DELETE',
      });
      setOverview(data.overview);
      onToast(`Blokir perangkat milik @${username} berhasil dibuka kembali.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuka blokir perangkat.');
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim()) return;
    try {
      const data = await apiCall('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({ title: broadcastTitle, message: broadcastMessage }),
      });
      setOverview(data.overview);
      setBroadcastMessage('');
      onToast('Broadcast real-time berhasil dikirim ke semua pengguna aktif!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim broadcast.');
    }
  };

  const handleExportChatJson = (chat: ChatThread) => {
    try {
      const blob = new Blob([JSON.stringify(chat, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `admin_chat_${chat.username}_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('Histori obrolan diekspor ke JSON.');
    } catch {
      onToast('Gagal mengekspor histori.');
    }
  };

  const jumpToUsers = (filter: 'all' | 'paid' | 'trial' | 'admin' | 'suspended' = 'all') => {
    setUserFilter(filter);
    setSelectedUserId(null);
    setTab('users');
  };

  const navItems: {
    key: AdminTab;
    label: string;
    shortLabel: string;
    icon: string;
    group: string;
    badge?: number;
    badgeTone?: 'amber' | 'red' | 'slate';
  }[] = [
    {
      key: 'overview',
      label: 'Ringkasan',
      shortLabel: 'Ringkasan',
      icon: '📊',
      group: 'Utama',
      badge: overview?.stats.pendingUpgrades || 0,
      badgeTone: 'amber',
    },
    {
      key: 'users',
      label: 'Kelola User',
      shortLabel: 'User',
      icon: '👥',
      group: 'Pengguna & Paket',
      badge: overview?.stats.totalUsers,
      badgeTone: 'slate',
    },
    {
      key: 'tiers',
      label: 'Paket & Fitur',
      shortLabel: 'Paket',
      icon: '👑',
      group: 'Pengguna & Paket',
    },
    {
      key: 'chats',
      label: 'Histori Chat',
      shortLabel: 'Chat',
      icon: '💬',
      group: 'Moderasi Konten',
      badge: overview?.stats.totalChats,
      badgeTone: 'slate',
    },
    {
      key: 'media',
      label: 'Galeri Media',
      shortLabel: 'Media',
      icon: '🖼️',
      group: 'Moderasi Konten',
      badge: overview?.stats.totalMedia,
      badgeTone: 'slate',
    },
    {
      key: 'security',
      label: 'Keamanan & Perangkat',
      shortLabel: 'Keamanan',
      icon: '🛡️',
      group: 'Keamanan',
      badge: overview?.stats.blockedDevices || 0,
      badgeTone: 'red',
    },
  ];

  const navGroups = ['Utama', 'Pengguna & Paket', 'Moderasi Konten', 'Keamanan'];

  const isSafeMediaSrc = (src?: string | null) =>
    Boolean(src && (src.startsWith('data:image/') || src.startsWith('data:audio/') || src.startsWith('/')));

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 text-slate-100 flex flex-col">
      {/* Compact Top Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-600 text-white font-black flex items-center justify-center shadow shrink-0 text-sm">
            🛡️
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-xs sm:text-sm md:text-base tracking-tight truncate flex items-center gap-2">
              <span>Panel Admin</span>
              <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                LIVE SYNC
              </span>
            </h2>
            <p className="text-[10px] sm:text-[11px] text-slate-400 truncate font-mono">
              {currentAdminEmail}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            title="Segarkan Data"
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold border border-slate-700 transition disabled:opacity-50"
          >
            {loading ? '⏳' : '↻'} <span className="hidden sm:inline">Segarkan</span>
          </button>
          <button
            type="button"
            onClick={onLogoutAdmin}
            title="Kunci Sesi Admin"
            className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-bold border border-red-500/30 transition"
          >
            🔒 <span className="hidden sm:inline">Kunci</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition"
          >
            Tutup
          </button>
        </div>
      </header>

      {/* Mobile Quick 3x2 Menu Grid (All 6 Menus Immediately Visible, Zero Horizontal Scroll!) */}
      <nav className="md:hidden bg-slate-900/95 border-b border-slate-800 px-2.5 py-2 shrink-0">
        <div className="grid grid-cols-3 gap-1.5">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`relative flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-[11px] font-bold transition border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-500 shadow'
                    : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <span>{item.icon}</span>
                <span className="truncate">{item.shortLabel}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded-full tabular-nums font-extrabold ${
                      active
                        ? 'bg-white/25 text-white'
                        : item.badgeTone === 'amber'
                        ? 'bg-amber-500/25 text-amber-300'
                        : item.badgeTone === 'red'
                        ? 'bg-red-500/25 text-red-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Body: Desktop Grouped Sidebar + Active Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-64 bg-slate-900/80 border-r border-slate-800 p-3 gap-4 overflow-y-auto shrink-0">
          {navGroups.map((group) => (
            <div key={group} className="space-y-1">
              <div className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                {group}
              </div>
              {navItems
                .filter((i) => i.group === group)
                .map((item) => {
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTab(item.key)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                        active
                          ? 'bg-blue-600 text-white shadow'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="text-sm">{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums font-extrabold shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : item.badgeTone === 'amber'
                              ? 'bg-amber-500/20 text-amber-300'
                              : item.badgeTone === 'red'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}

          {overview && (
            <div className="mt-auto bg-slate-950/80 border border-slate-800 rounded-2xl p-3 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between text-slate-400">
                <span>Online Sekarang</span>
                <span className="text-emerald-400 font-bold tabular-nums">
                  ● {overview.stats.onlineUsers}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Upgrade Menunggu</span>
                <span className="text-amber-300 font-bold tabular-nums">
                  {overview.stats.pendingUpgrades}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Perangkat Terkunci</span>
                <span className="text-red-300 font-bold tabular-nums">
                  {overview.stats.blockedDevices}
                </span>
              </div>
            </div>
          )}
        </aside>

        {/* Active Panel Content */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-6">
          {!overview ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Memuat data manajemen server...
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW (CLICKABLE COMMAND HUB) */}
              {tab === 'overview' && (
                <div className="space-y-5 max-w-6xl mx-auto">
                  {/* Clickable KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <button
                      type="button"
                      onClick={() => jumpToUsers('all')}
                      className="text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-blue-500/50 rounded-2xl p-3.5 transition"
                    >
                      <div className="text-[11px] font-semibold text-slate-400">Total User</div>
                      <div className="text-2xl font-black text-white mt-1 tabular-nums">
                        {overview.stats.totalUsers}
                      </div>
                      <div className="text-[10px] text-emerald-400 mt-1">
                        ● {overview.stats.onlineUsers} online • Buka →
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpToUsers('paid')}
                      className="text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-3.5 transition"
                    >
                      <div className="text-[11px] font-semibold text-slate-400">Pro / Uji Coba</div>
                      <div className="text-2xl font-black text-amber-400 mt-1 tabular-nums">
                        {overview.stats.paidUsers}
                        <span className="text-sm text-slate-400 font-bold">
                          {' '}
                          / {overview.stats.trialUsers}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Kelola langganan →
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('chats')}
                      className="text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-500/50 rounded-2xl p-3.5 transition"
                    >
                      <div className="text-[11px] font-semibold text-slate-400">Total Pesan</div>
                      <div className="text-2xl font-black text-sky-400 mt-1 tabular-nums">
                        {overview.stats.totalMessages}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {overview.stats.totalChats} ruang chat →
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('media')}
                      className="text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-purple-500/50 rounded-2xl p-3.5 transition"
                    >
                      <div className="text-[11px] font-semibold text-slate-400">Arsip Media</div>
                      <div className="text-2xl font-black text-purple-400 mt-1 tabular-nums">
                        {overview.stats.totalMedia}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        {overview.stats.totalCalls} log panggilan →
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('security')}
                      className="col-span-2 lg:col-span-1 text-left bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-red-500/50 rounded-2xl p-3.5 transition"
                    >
                      <div className="text-[11px] font-semibold text-slate-400">
                        Perangkat Terkunci
                      </div>
                      <div className="text-2xl font-black text-red-400 mt-1 tabular-nums">
                        {overview.stats.blockedDevices}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Kelola blokir HP →
                      </div>
                    </button>
                  </div>

                  {/* Pending Upgrade Requests + Broadcast */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-sm">
                          👑 Permintaan Upgrade Berbayar (Pro)
                        </h3>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          {overview.stats.pendingUpgrades} Menunggu
                        </span>
                      </div>
                      {overview.upgradeRequests.length === 0 ? (
                        <div className="text-xs text-slate-500 py-6 text-center">
                          Belum ada permintaan upgrade.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {overview.upgradeRequests.map((req) => (
                            <div
                              key={req.id}
                              className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-white truncate">
                                  {req.userName}{' '}
                                  <span className="text-slate-400 font-normal">
                                    ({req.identifier})
                                  </span>
                                </div>
                                <div className="text-[11px] text-amber-300 mt-0.5">
                                  {req.planName ||
                                    (req.billingCycle === 'yearly' ? 'Pro Tahunan' : 'Pro Bulanan')}{' '}
                                  ({req.durationDays || (req.billingCycle === 'yearly' ? 365 : 30)}{' '}
                                  hr
                                  {req.priceLabel ? ` • ${req.priceLabel}` : ''}) •{' '}
                                  {req.paymentNote}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {formatTime(req.requestedAt)} •{' '}
                                  <strong className="uppercase">{req.status}</strong>
                                </div>
                              </div>
                              {req.status === 'pending' && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleResolveUpgrade(req.id, 'approved')}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveUpgrade(req.id, 'rejected')}
                                    className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-300 text-[11px] font-bold"
                                  >
                                    Tolak
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Broadcast Panel */}
                    <form
                      onSubmit={handleSendBroadcast}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <h3 className="font-bold text-sm">📣 Broadcast Pengumuman Real-Time</h3>
                      <p className="text-[11px] text-slate-400">
                        Kirim notifikasi langsung ke seluruh pengguna yang sedang online.
                      </p>
                      <input
                        type="text"
                        value={broadcastTitle}
                        onChange={(e) => setBroadcastTitle(e.target.value)}
                        placeholder="Judul Pengumuman"
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <textarea
                        rows={3}
                        required
                        value={broadcastMessage}
                        onChange={(e) => setBroadcastMessage(e.target.value)}
                        placeholder="Tulis pesan pengumuman untuk semua pengguna aktif..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
                      >
                        Kirim Broadcast Sekarang
                      </button>
                    </form>
                  </div>

                  {/* Recent Audit Logs */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                    <h3 className="font-bold text-sm mb-3">🧾 Log Aktivitas Terbaru</h3>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {overview.auditLogs.slice(0, 12).map((log) => (
                        <div
                          key={log.id}
                          className="text-xs flex flex-wrap items-center justify-between gap-2 py-2 border-b border-slate-800/70 last:border-0"
                        >
                          <div>
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 mr-2">
                              {log.action}
                            </span>
                            <span className="font-bold text-white">{log.target}</span>
                            <span className="text-slate-400"> — {log.detail}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {log.actor} • {formatTime(log.timestamp)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: USERS & LIVE SETTINGS EDITOR (RESPONSIVE MASTER-DETAIL) */}
              {tab === 'users' && (
                <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 max-w-7xl mx-auto">
                  {/* Left: User List (hidden on mobile when a user is selected) */}
                  <div
                    className={`bg-slate-900 border border-slate-800 rounded-2xl p-3 flex-col gap-3 max-h-[78vh] ${
                      selectedUserId ? 'hidden lg:flex' : 'flex'
                    }`}
                  >
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="🔍 Cari nama, @username, atau email..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
                      {(
                        [
                          ['all', `Semua (${overview.users.length})`],
                          ['paid', `Pro (${overview.stats.paidUsers})`],
                          ['trial', `Trial (${overview.stats.trialUsers})`],
                          ['admin', 'Admin'],
                          ['suspended', 'Suspend'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setUserFilter(k)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 transition ${
                            userFilter === k
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                      {filteredUsers.length === 0 ? (
                        <div className="text-center text-xs text-slate-500 py-10">
                          Tidak ada user sesuai filter.
                        </div>
                      ) : (
                        filteredUsers.map((u) => {
                          const rem =
                            u.plan === 'paid'
                              ? getRemainingDays(u.paidUntil)
                              : getRemainingDays(u.trialEndsAt);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                setSelectedUserId(u.id);
                                setUserEditorSection('profile');
                              }}
                              className={`w-full text-left p-3 rounded-xl border transition flex items-center gap-3 ${
                                selectedUserId === u.id
                                  ? 'bg-blue-600/20 border-blue-500'
                                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div
                                className={`w-10 h-10 rounded-full ${u.avatarColor} text-white font-bold flex items-center justify-center shrink-0 relative`}
                              >
                                {(u.name[0] || 'U').toUpperCase()}
                                {u.online && (
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950 absolute bottom-0 right-0" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-bold text-white truncate">
                                    {u.name}
                                  </span>
                                  <span
                                    className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                                      u.status === 'suspended'
                                        ? 'bg-red-500/20 text-red-300'
                                        : u.plan === 'paid'
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : 'bg-slate-700 text-slate-300'
                                    }`}
                                  >
                                    {u.status === 'suspended'
                                      ? 'SUSPEND'
                                      : u.plan === 'paid'
                                      ? 'PRO'
                                      : 'TRIAL'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {u.identifier}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                                  <span className="font-mono text-emerald-400">@{u.username}</span>
                                  <span>•</span>
                                  <span>{rem} hr</span>
                                  {u.isAdmin && (
                                    <span className="text-sky-400 font-bold">• ADMIN</span>
                                  )}
                                </div>
                              </div>
                              <span className="text-slate-600 text-sm lg:hidden">›</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right: Selected User Editor (Full width on mobile with Back button) */}
                  <div
                    className={`bg-slate-900 border border-slate-800 rounded-2xl flex-col overflow-hidden max-h-[80vh] ${
                      selectedUserId ? 'flex' : 'hidden lg:flex'
                    }`}
                  >
                    {!editUserDraft ? (
                      <div className="py-24 px-6 text-center space-y-2">
                        <div className="text-3xl">👥</div>
                        <div className="text-sm font-bold text-slate-300">
                          Pilih Pengguna untuk Dikelola
                        </div>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          Ketuk salah satu user di daftar kiri untuk mengubah paket Pro/Trial,
                          auto-lock, tema aplikasi, atau override fitur secara live.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Editor Header + Mobile Back + 1-Tap Quick Actions */}
                        <div className="p-4 border-b border-slate-800 bg-slate-900/95 space-y-3 shrink-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => setSelectedUserId(null)}
                                className="lg:hidden px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white shrink-0"
                              >
                                ← Daftar
                              </button>
                              <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-extrabold text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{editUserDraft.name}</span>
                                  {editUserDraft.isAdmin && (
                                    <span className="text-[9px] bg-sky-500/20 text-sky-300 px-1.5 py-0.5 rounded-full shrink-0">
                                      ADMIN
                                    </span>
                                  )}
                                </h3>
                                <p className="text-[11px] text-slate-400 truncate">
                                  <span className="text-emerald-400 font-mono">
                                    @{editUserDraft.username}
                                  </span>{' '}
                                  • {editUserDraft.identifier}
                                </p>
                              </div>
                            </div>

                            {!editUserDraft.isAdmin && (
                              <div className="shrink-0">
                                {confirmDeleteUserId === editUserDraft.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() =>
                                        handleDeleteUser(editUserDraft.id, editUserDraft.name)
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold"
                                    >
                                      Ya, Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(editUserDraft.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-bold border border-red-500/30"
                                  >
                                    🗑️ Hapus
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* 1-Tap Instant Actions Bar */}
                          {!editUserDraft.isAdmin && (
                            <div className="flex flex-wrap gap-1.5">
                              {editUserDraft.plan !== 'paid' ? (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    patchUserDirect(
                                      editUserDraft.id,
                                      { plan: 'paid', extendDays: 30 },
                                      `${editUserDraft.name} diaktifkan ke Paket Pro (30 hari)!`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold border border-amber-500/30"
                                >
                                  👑 Aktifkan Pro 30 Hr
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    patchUserDirect(
                                      editUserDraft.id,
                                      { plan: 'trial' },
                                      `${editUserDraft.name} dialihkan ke mode Uji Coba.`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold border border-slate-700"
                                >
                                  🧪 Ubah ke Trial
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSaveUserChanges(undefined, true)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-bold border border-rose-500/30"
                              >
                                ⏱️ Akhiri Trial Sekarang
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  patchUserDirect(
                                    editUserDraft.id,
                                    {
                                      status:
                                        editUserDraft.status === 'suspended'
                                          ? 'active'
                                          : 'suspended',
                                    },
                                    editUserDraft.status === 'suspended'
                                      ? `Akun ${editUserDraft.name} diaktifkan kembali.`
                                      : `Akun ${editUserDraft.name} ditangguhkan.`
                                  )
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                                  editUserDraft.status === 'suspended'
                                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/30'
                                    : 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border-red-500/30'
                                }`}
                              >
                                {editUserDraft.status === 'suspended'
                                  ? '✅ Aktifkan Akun'
                                  : '🚫 Suspend Akun'}
                              </button>
                            </div>
                          )}

                          {/* Clean Sub-Tabs Inside User Editor */}
                          <div className="grid grid-cols-3 bg-slate-950 p-1 rounded-xl border border-slate-800">
                            {(
                              [
                                ['profile', '👤 Profil & Paket'],
                                ['settings', '⚙️ Pengaturan App'],
                                ['features', '🎛️ Override Fitur'],
                              ] as const
                            ).map(([k, lbl]) => (
                              <button
                                key={k}
                                type="button"
                                onClick={() => setUserEditorSection(k)}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                                  userEditorSection === k
                                    ? 'bg-blue-600 text-white shadow'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Scrollable Sub-Section Content */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                          {userEditorSection === 'profile' && (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                    Nama Lengkap
                                  </label>
                                  <input
                                    type="text"
                                    value={editUserDraft.name}
                                    onChange={(e) =>
                                      setEditUserDraft({ ...editUserDraft, name: e.target.value })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <label className="block text-[11px] font-semibold text-slate-400">
                                      Username
                                    </label>
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                                      🔒 Permanen
                                    </span>
                                  </div>
                                  <input
                                    type="text"
                                    readOnly
                                    disabled
                                    value={`@${editUserDraft.username}`}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 font-mono opacity-80 cursor-not-allowed"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                    Bio Profil
                                  </label>
                                  <input
                                    type="text"
                                    value={editUserDraft.bio}
                                    onChange={(e) =>
                                      setEditUserDraft({ ...editUserDraft, bio: e.target.value })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                    PIN Vault Rahasia (4 Digit)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={4}
                                    value={editUserDraft.pin}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono tracking-widest"
                                  />
                                </div>
                              </div>

                              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-amber-300">
                                    👑 Langganan &amp; Masa Aktif
                                  </h4>
                                  <span className="text-[11px] text-slate-300">
                                    Sisa:{' '}
                                    <strong className="text-white">
                                      {editUserDraft.plan === 'paid'
                                        ? `${getRemainingDays(editUserDraft.paidUntil)} hari (Pro)`
                                        : `${getRemainingDays(editUserDraft.trialEndsAt)} hari (Trial)`}
                                    </strong>
                                  </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                  <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">
                                      Tipe Paket
                                    </label>
                                    <select
                                      value={editUserDraft.plan}
                                      onChange={(e) =>
                                        setEditUserDraft({
                                          ...editUserDraft,
                                          plan: e.target.value as PlanTier,
                                        })
                                      }
                                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                                    >
                                      <option value="trial">Uji Coba (Trial)</option>
                                      <option value="paid">Berbayar (Pro)</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-slate-400 mb-1">
                                      Status Akun
                                    </label>
                                    <select
                                      value={editUserDraft.status}
                                      onChange={(e) =>
                                        setEditUserDraft({
                                          ...editUserDraft,
                                          status: e.target.value as 'active' | 'suspended',
                                        })
                                      }
                                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                                    >
                                      <option value="active">Aktif</option>
                                      <option value="suspended">Ditangguhkan (Suspend)</option>
                                    </select>
                                  </div>
                                  <div className="flex items-end">
                                    <label className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs cursor-pointer">
                                      <span>Hak Akses Admin</span>
                                      <input
                                        type="checkbox"
                                        checked={editUserDraft.isAdmin}
                                        onChange={(e) =>
                                          setEditUserDraft({
                                            ...editUserDraft,
                                            isAdmin: e.target.checked,
                                          })
                                        }
                                      />
                                    </label>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span className="text-[11px] text-slate-400 mr-1">
                                    Perpanjang cepat:
                                  </span>
                                  {[7, 30, 365].map((days) => (
                                    <button
                                      key={days}
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleSaveUserChanges(days)}
                                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold"
                                    >
                                      +{days} Hari
                                    </button>
                                  ))}
                                </div>

                                {overview.tierConfig.plans?.length > 0 && (
                                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                                    <div className="text-[11px] text-slate-400">
                                      Tetapkan langsung ke paket berbayar{' '}
                                      {editUserDraft.activePlanName && (
                                        <span className="text-amber-300 font-bold">
                                          (Aktif: {editUserDraft.activePlanName})
                                        </span>
                                      )}
                                      :
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {overview.tierConfig.plans.map((pkg) => (
                                        <button
                                          key={pkg.id}
                                          type="button"
                                          disabled={saving}
                                          onClick={() =>
                                            patchUserDirect(
                                              editUserDraft.id,
                                              { assignPlanId: pkg.id },
                                              `${editUserDraft.name} dialihkan ke ${pkg.name} (${pkg.durationDays} hr)!`
                                            )
                                          }
                                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition ${
                                            editUserDraft.activePlanId === pkg.id
                                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                                              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                                          }`}
                                        >
                                          {pkg.name} ({pkg.durationDays} hr • {pkg.priceLabel})
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                  Catatan Internal Admin
                                </label>
                                <textarea
                                  rows={2}
                                  value={editUserDraft.notes || ''}
                                  onChange={(e) =>
                                    setEditUserDraft({ ...editUserDraft, notes: e.target.value })
                                  }
                                  placeholder="Catatan khusus untuk user ini..."
                                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                                />
                              </div>
                            </>
                          )}

                          {userEditorSection === 'settings' && (
                            <div className="space-y-4">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Nama Portal Kamuflase
                                  </label>
                                  <input
                                    type="text"
                                    value={editUserDraft.settings.portalName}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          portalName: e.target.value,
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Warna Portal Berita
                                  </label>
                                  <select
                                    value={editUserDraft.settings.newsTheme}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          newsTheme: e.target.value as NewsThemeKey,
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                  >
                                    {Object.entries(NEWS_THEMES).map(([k, t]) => (
                                      <option key={k} value={k}>
                                        {t.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Tema Ruang Chat Vault
                                  </label>
                                  <select
                                    value={editUserDraft.settings.vaultTheme}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          vaultTheme: e.target.value as VaultThemeKey,
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                  >
                                    {Object.entries(VAULT_THEMES).map(([k, t]) => (
                                      <option key={k} value={k}>
                                        {t.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    Mode Tampilan
                                  </label>
                                  <select
                                    value={editUserDraft.settings.colorMode}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          colorMode: e.target.value as 'dark' | 'light',
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                  >
                                    <option value="dark">Mode Gelap</option>
                                    <option value="light">Mode Terang</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    PIN Decoy (Pengalih)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={4}
                                    value={editUserDraft.settings.decoyPin}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          decoyPin: e.target.value.replace(/\D/g, '').slice(0, 4),
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1">
                                    ⏱️ Auto-Lock Tidak Aktif
                                  </label>
                                  <select
                                    value={editUserDraft.settings.idleLockSeconds}
                                    onChange={(e) =>
                                      setEditUserDraft({
                                        ...editUserDraft,
                                        settings: {
                                          ...editUserDraft.settings,
                                          idleLockSeconds: Number(e.target.value),
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                  >
                                    {IDLE_LOCK_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                {(
                                  [
                                    ['decoyEnabled', 'Mode Decoy'],
                                    ['autoLockOnBlur', 'Auto-Lock Tab'],
                                    ['biometricEnabled', 'Biometrik'],
                                    ['showMicrodot', 'Microdot Stealth'],
                                  ] as [keyof AppSettings, string][]
                                ).map(([k, lbl]) => (
                                  <label
                                    key={k}
                                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] cursor-pointer"
                                  >
                                    <span>{lbl}</span>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(editUserDraft.settings[k])}
                                      onChange={(e) =>
                                        setEditUserDraft({
                                          ...editUserDraft,
                                          settings: {
                                            ...editUserDraft.settings,
                                            [k]: e.target.checked,
                                          },
                                        })
                                      }
                                    />
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          {userEditorSection === 'features' && (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <p className="text-[11px] text-slate-400">
                                  Atur pengecualian fitur khusus untuk user ini di luar aturan paket.
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditUserDraft({ ...editUserDraft, featureOverrides: {} })
                                  }
                                  className="text-[11px] text-sky-400 hover:text-sky-300 font-bold shrink-0"
                                >
                                  Reset ke Default
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {FEATURE_DEFINITIONS.map((f) => {
                                  const currentOverride = editUserDraft.featureOverrides[f.key];
                                  const stateVal =
                                    currentOverride === true
                                      ? 'allow'
                                      : currentOverride === false
                                      ? 'deny'
                                      : 'default';
                                  return (
                                    <div
                                      key={f.key}
                                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800"
                                    >
                                      <span className="text-[11px] font-semibold truncate">
                                        {f.icon} {f.label}
                                      </span>
                                      <select
                                        value={stateVal}
                                        onChange={(e) => {
                                          const next = { ...editUserDraft.featureOverrides };
                                          if (e.target.value === 'allow') next[f.key] = true;
                                          else if (e.target.value === 'deny') next[f.key] = false;
                                          else delete next[f.key];
                                          setEditUserDraft({
                                            ...editUserDraft,
                                            featureOverrides: next,
                                          });
                                        }}
                                        className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-white"
                                      >
                                        <option value="default">Ikuti Paket</option>
                                        <option value="allow">✓ Paksa Buka</option>
                                        <option value="deny">✕ Paksa Kunci</option>
                                      </select>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Sticky Save Footer (Always Visible!) */}
                        <div className="p-3.5 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3 shrink-0">
                          <span className="text-[11px] text-slate-400 hidden sm:inline">
                            Perubahan langsung tersinkron ke perangkat user secara real-time.
                          </span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSaveUserChanges()}
                            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-xs font-extrabold shadow-lg transition disabled:opacity-50"
                          >
                            {saving ? 'Menyimpan...' : '💾 Simpan & Sinkron Live'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CHAT HISTORY INSPECTOR & MODERATION (RESPONSIVE MASTER-DETAIL) */}
              {tab === 'chats' && (
                <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 max-w-7xl mx-auto">
                  {/* Thread list */}
                  <div
                    className={`bg-slate-900 border border-slate-800 rounded-2xl p-3 flex-col gap-2 max-h-[78vh] overflow-y-auto ${
                      selectedChatId ? 'hidden lg:flex' : 'flex'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-300 px-1">
                      Daftar Ruang Obrolan ({overview.chats.length})
                    </div>
                    {overview.chats.length === 0 ? (
                      <div className="text-xs text-slate-500 py-8 text-center">
                        Tidak ada ruang obrolan.
                      </div>
                    ) : (
                      overview.chats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedChatId(c.id);
                            setConfirmDeleteChatId(null);
                          }}
                          className={`w-full text-left p-3 rounded-xl border transition flex items-center gap-3 ${
                            activeInspectChat?.id === c.id
                              ? 'bg-blue-600/20 border-blue-500'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-full ${c.color} text-white font-bold flex items-center justify-center shrink-0`}
                          >
                            {c.avatar}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">{c.name}</div>
                            <div className="text-[10px] text-slate-400">
                              @{c.username} • {c.messages.length} pesan
                            </div>
                          </div>
                          <span className="text-slate-600 text-sm lg:hidden">›</span>
                        </button>
                      ))
                    )}
                  </div>

                  {/* Message History View */}
                  <div
                    className={`bg-slate-900 border border-slate-800 rounded-2xl p-4 flex-col max-h-[80vh] ${
                      selectedChatId ? 'flex' : 'hidden lg:flex'
                    }`}
                  >
                    {!activeInspectChat ? (
                      <div className="py-24 text-center space-y-2">
                        <div className="text-3xl">💬</div>
                        <div className="text-sm font-bold text-slate-300">
                          Pilih Ruang Obrolan
                        </div>
                        <p className="text-xs text-slate-500">
                          Ketuk salah satu obrolan di daftar kiri untuk melihat atau memoderasi
                          histori pesan.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800 shrink-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => setSelectedChatId(null)}
                              className="lg:hidden px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white shrink-0"
                            >
                              ← Daftar
                            </button>
                            <div className="min-w-0">
                              <h3 className="font-extrabold text-sm text-white truncate">
                                {activeInspectChat.name}{' '}
                                {activeInspectChat.isGroup && (
                                  <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded ml-1">
                                    Grup
                                  </span>
                                )}
                              </h3>
                              <p className="text-[11px] text-slate-400">
                                {activeInspectChat.messages.length} pesan • Sementara:{' '}
                                {activeInspectChat.disappearSeconds
                                  ? `${activeInspectChat.disappearSeconds} dtk`
                                  : 'Mati'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              value={chatSearch}
                              onChange={(e) => setChatSearch(e.target.value)}
                              placeholder="Cari pesan..."
                              className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white w-36 sm:w-44"
                            />
                            <button
                              type="button"
                              onClick={() => handleExportChatJson(activeInspectChat)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold"
                            >
                              ⬇️ JSON
                            </button>
                            {confirmDeleteChatId === activeInspectChat.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChat(activeInspectChat.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[11px] font-bold"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteChatId(null)}
                                  className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[11px] font-bold"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteChatId(activeInspectChat.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-bold"
                              >
                                Hapus Chat
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2.5 pt-3 pr-1">
                          {activeInspectChat.messages
                            .filter((m) => {
                              const q = chatSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                (m.content || '').toLowerCase().includes(q) ||
                                (m.senderName || '').toLowerCase().includes(q) ||
                                m.type.toLowerCase().includes(q)
                              );
                            })
                            .map((m) => (
                              <div
                                key={m.id}
                                className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="font-bold text-sky-300">
                                      {m.senderName ||
                                        (m.sender === 'me' ? 'Pengirim' : activeInspectChat.name)}
                                    </span>
                                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                      {m.onceView ? 'ONCE-VIEW' : m.type}
                                    </span>
                                    {m.expiresAt && (
                                      <span className="text-[10px] text-amber-400">
                                        ⏱ Sementara
                                      </span>
                                    )}
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      {formatTime(m.timestamp)}
                                    </span>
                                  </div>

                                  {m.onceView ? (
                                    <div className="text-xs text-emerald-300">
                                      {m.onceOpened
                                        ? '🔒 Konten sekali lihat sudah dibuka & dihancurkan.'
                                        : m.type === 'image' && isSafeMediaSrc(m.content)
                                        ? '🖼️ Foto Sekali Lihat (Belum dibuka)'
                                        : `① Isi Sekali Lihat: ${m.content}`}
                                    </div>
                                  ) : m.type === 'image' && isSafeMediaSrc(m.content) ? (
                                    <div className="space-y-1">
                                      <img
                                        src={m.content!}
                                        alt="Lampiran Chat"
                                        onClick={() => setPreviewImage(m.content!)}
                                        className="max-h-40 rounded-lg border border-slate-700 cursor-pointer"
                                      />
                                      {m.caption && (
                                        <p className="text-xs text-slate-300">{m.caption}</p>
                                      )}
                                    </div>
                                  ) : m.type === 'voice' ? (
                                    <div className="text-xs text-slate-300 space-y-1">
                                      <div>🎤 Pesan Suara ({m.meta?.duration || '0:05'})</div>
                                      {isSafeMediaSrc(m.content) && (
                                        <audio controls src={m.content!} className="h-8 max-w-xs" />
                                      )}
                                    </div>
                                  ) : m.type === 'location' ? (
                                    <div className="text-xs text-rose-300">
                                      📍 {m.content} ({m.meta?.lat?.toFixed(4)},{' '}
                                      {m.meta?.lng?.toFixed(4)}) •{' '}
                                      {m.meta?.liveActive ? 'LIVE AKTIF' : 'Selesai'}
                                    </div>
                                  ) : m.type === 'document' ? (
                                    <div className="text-xs text-amber-300">
                                      📄 {m.meta?.fileName || m.content} ({m.meta?.fileSize || '—'})
                                    </div>
                                  ) : m.type === 'poll' ? (
                                    <div className="text-xs text-indigo-300 space-y-0.5">
                                      <div className="font-bold">📊 {m.content}</div>
                                      {(m.meta?.options || []).map((o, idx) => (
                                        <div key={idx} className="text-[11px] text-slate-400">
                                          • {o.label}: {o.votes} suara
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-200 whitespace-pre-wrap break-words">
                                      {m.content}
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(activeInspectChat.id, m.id)}
                                  className="px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-400 text-[10px] font-bold shrink-0"
                                >
                                  Hapus
                                </button>
                              </div>
                            ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: MEDIA GALLERY INSPECTOR */}
              {tab === 'media' && (
                <div className="space-y-4 max-w-7xl mx-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-sm">
                      🖼️ Arsip Media &amp; Lampiran ({filteredMedia.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'Semua'],
                          ['image', 'Foto'],
                          ['voice', 'Suara'],
                          ['document', 'Dokumen'],
                          ['location', 'Lokasi GPS'],
                          ['once_view', '1x Lihat'],
                          ['story_image', 'Story'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setMediaFilter(k)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                            mediaFilter === k
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredMedia.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl py-16 text-center text-xs text-slate-500">
                      Belum ada media pada kategori ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredMedia.map((item) => {
                        const rawId = item.id.replace(/^(media_|story_)/, '');
                        return (
                          <div
                            key={item.id}
                            className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                                  {item.mediaType.replace('_', ' ')}
                                </span>
                                <span className="text-slate-500 font-mono">
                                  {formatTime(item.timestamp)}
                                </span>
                              </div>

                              {(item.mediaType === 'image' || item.mediaType === 'story_image') &&
                              isSafeMediaSrc(item.content) ? (
                                <img
                                  src={item.content!}
                                  alt={item.caption || 'Media'}
                                  onClick={() => setPreviewImage(item.content!)}
                                  className="w-full h-40 object-cover rounded-xl border border-slate-800 cursor-pointer"
                                />
                              ) : item.mediaType === 'voice' ? (
                                <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-2">
                                  <div className="text-xs font-bold text-emerald-300">
                                    🎤 Pesan Suara • {item.duration || '0:05'}
                                  </div>
                                  {isSafeMediaSrc(item.content) ? (
                                    <audio controls src={item.content!} className="w-full h-8" />
                                  ) : (
                                    <div className="text-[11px] text-slate-500">
                                      Rekaman suara terenkripsi (metadata durasi).
                                    </div>
                                  )}
                                </div>
                              ) : item.mediaType === 'document' ? (
                                <div className="bg-slate-950 rounded-xl p-3 border border-slate-800">
                                  <div className="text-xs font-bold text-amber-300 truncate">
                                    📄 {item.fileName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    Ukuran: {item.fileSize}
                                  </div>
                                </div>
                              ) : item.mediaType === 'location' ? (
                                <div className="bg-slate-950 rounded-xl p-3 border border-slate-800">
                                  <div className="text-xs font-bold text-rose-300">
                                    📍 {item.content}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-400 mt-1">
                                    {item.lat?.toFixed(5)}, {item.lng?.toFixed(5)}
                                  </div>
                                </div>
                              ) : (
                                <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 text-xs text-emerald-300">
                                  {item.onceOpened
                                    ? '🔒 Telah dibuka & dihancurkan'
                                    : item.caption || 'Konten Sekali Lihat'}
                                </div>
                              )}

                              {item.caption && item.mediaType !== 'once_view' && (
                                <p className="text-xs text-slate-300 line-clamp-2">{item.caption}</p>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px]">
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">{item.senderName}</div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  di {item.chatName}
                                </div>
                              </div>
                              {item.source === 'chat' && item.chatId ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(item.chatId!, rawId)}
                                  className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[10px] font-bold shrink-0"
                                >
                                  Hapus
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStory(rawId)}
                                  className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[10px] font-bold shrink-0"
                                >
                                  Hapus Story
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: PACKAGE MANAGER (DURATION, PRICE & FEATURES) + TRIAL SETTINGS */}
              {tab === 'tiers' && tierDraft && (
                <div className="space-y-4 max-w-5xl mx-auto">
                  {/* Top Action Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                    <div>
                      <h3 className="font-extrabold text-sm sm:text-base">
                        👑 Manajemen Paket, Durasi, Harga &amp; Fitur
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Atur pilihan durasi hari, harga paket, dan checklist fitur yang didapat tiap
                        paket. Perubahan langsung tampil di menu langganan user.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveTierConfig}
                      className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-xs font-extrabold shadow-lg transition disabled:opacity-50"
                    >
                      {saving ? 'Menyimpan...' : '💾 Simpan & Sinkron Semua Paket'}
                    </button>
                  </div>

                  {/* Sub-Tab Switcher: Paid Packages vs Trial Settings */}
                  <div className="grid grid-cols-2 bg-slate-900 p-1 rounded-2xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setTierSubTab('packages')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                        tierSubTab === 'packages'
                          ? 'bg-amber-500 text-slate-950 shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      💳 Paket Berbayar ({tierDraft.plans.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTierSubTab('trial')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                        tierSubTab === 'trial'
                          ? 'bg-blue-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🧪 Uji Coba Otomatis ({tierDraft.trialDays} Hari)
                    </button>
                  </div>

                  {/* SUB-TAB A: DYNAMIC PAID PACKAGES (DURATION, PRICE & PER-PLAN FEATURES) */}
                  {tierSubTab === 'packages' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-400">
                          Total <strong className="text-white">{tierDraft.plans.length}</strong>{' '}
                          paket ({tierDraft.plans.filter((p) => p.active).length} tampil ke user)
                        </div>
                        <button
                          type="button"
                          onClick={handleAddNewPackage}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow transition"
                        >
                          + Tambah Paket Baru
                        </button>
                      </div>

                      <div className="space-y-3">
                        {tierDraft.plans.map((pkg) => {
                          const isExpanded = expandedPlanId === pkg.id;
                          const enabledCount = FEATURE_DEFINITIONS.filter(
                            (f) => pkg.features[f.key]
                          ).length;

                          return (
                            <div
                              key={pkg.id}
                              className={`bg-slate-900 rounded-2xl border transition overflow-hidden ${
                                pkg.active
                                  ? isExpanded
                                    ? 'border-amber-500/60'
                                    : 'border-slate-800'
                                  : 'border-slate-800/70 opacity-75'
                              }`}
                            >
                              {/* Package Card Summary Row */}
                              <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedPlanId(isExpanded ? null : pkg.id)
                                  }
                                  className="flex-1 min-w-0 text-left flex items-center gap-3"
                                >
                                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-black text-xs flex flex-col items-center justify-center shrink-0">
                                    <span>{pkg.durationDays}</span>
                                    <span className="text-[8px] font-bold uppercase leading-none">
                                      HARI
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-extrabold text-sm text-white truncate">
                                        {pkg.name}
                                      </span>
                                      {pkg.badge && (
                                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 uppercase">
                                          {pkg.badge}
                                        </span>
                                      )}
                                      {!pkg.active && (
                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
                                          DISSEMBUNYIKAN
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs text-amber-300 font-bold mt-0.5">
                                      {pkg.priceLabel}{' '}
                                      <span className="text-slate-400 font-normal">
                                        • {pkg.durationDays} hari • {enabledCount}/
                                        {FEATURE_DEFINITIONS.length} fitur aktif
                                      </span>
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={pkg.active}
                                      onChange={(e) =>
                                        updatePlanField(pkg.id, { active: e.target.checked })
                                      }
                                      className="accent-emerald-500"
                                    />
                                    <span>Aktif</span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPlanId(isExpanded ? null : pkg.id)
                                    }
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
                                  >
                                    {isExpanded ? 'Tutup ▲' : 'Edit Paket ▼'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePlan(pkg.id)}
                                    className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-bold border border-red-500/30"
                                    title="Hapus Paket"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </div>

                              {/* Expanded Editor: Duration, Price, Promo Badge & Per-Package Features */}
                              {isExpanded && (
                                <div className="p-4 pt-3 border-t border-slate-800 bg-slate-950/60 space-y-4">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                        Nama Paket
                                      </label>
                                      <input
                                        type="text"
                                        value={pkg.name}
                                        onChange={(e) =>
                                          updatePlanField(pkg.id, { name: e.target.value })
                                        }
                                        placeholder="Contoh: Pro Bulanan"
                                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                        Durasi Paket (Hari)
                                      </label>
                                      <input
                                        type="number"
                                        min={1}
                                        max={3650}
                                        value={pkg.durationDays}
                                        onChange={(e) =>
                                          updatePlanField(pkg.id, {
                                            durationDays: Math.max(
                                              1,
                                              parseInt(e.target.value, 10) || 1
                                            ),
                                          })
                                        }
                                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-bold"
                                      />
                                      <div className="flex flex-wrap gap-1 mt-1.5">
                                        {[7, 14, 30, 90, 180, 365].map((d) => (
                                          <button
                                            key={d}
                                            type="button"
                                            onClick={() =>
                                              updatePlanField(pkg.id, { durationDays: d })
                                            }
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                              pkg.durationDays === d
                                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                                            }`}
                                          >
                                            {d} hr
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                        Harga Paket (Rp)
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        step={1000}
                                        value={pkg.price}
                                        onChange={(e) => {
                                          const num = Math.max(
                                            0,
                                            parseInt(e.target.value, 10) || 0
                                          );
                                          updatePlanField(pkg.id, {
                                            price: num,
                                            priceLabel: formatRupiah(num),
                                          });
                                        }}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-bold"
                                      />
                                      <div className="text-[10px] text-amber-300 font-semibold mt-1">
                                        Tampil: {pkg.priceLabel}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                        Label Promo / Badge (Opsional)
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={24}
                                        value={pkg.badge || ''}
                                        onChange={(e) =>
                                          updatePlanField(pkg.id, { badge: e.target.value })
                                        }
                                        placeholder="Contoh: POPULER / HEMAT 32%"
                                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                                      />
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                      Deskripsi Singkat Paket
                                    </label>
                                    <input
                                      type="text"
                                      value={pkg.description}
                                      onChange={(e) =>
                                        updatePlanField(pkg.id, { description: e.target.value })
                                      }
                                      placeholder="Jelaskan keunggulan paket ini..."
                                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                                    />
                                  </div>

                                  {/* Per-Package Feature Checklist */}
                                  <div className="space-y-2.5 pt-2 border-t border-slate-800">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="text-xs font-extrabold text-emerald-300">
                                        ✅ Fitur yang Didapat pada &ldquo;{pkg.name}&rdquo; (
                                        {enabledCount}/{FEATURE_DEFINITIONS.length})
                                      </div>
                                      <div className="flex gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setAllPlanFeatures(pkg.id, true)}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[10px] font-bold"
                                        >
                                          ✓ Aktifkan Semua
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setAllPlanFeatures(pkg.id, false)}
                                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold"
                                        >
                                          Matikan Semua
                                        </button>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {FEATURE_DEFINITIONS.map((f) => {
                                        const checked = Boolean(pkg.features[f.key]);
                                        return (
                                          <label
                                            key={f.key}
                                            className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                                              checked
                                                ? 'bg-emerald-500/10 border-emerald-500/35'
                                                : 'bg-slate-900 border-slate-800 opacity-70'
                                            }`}
                                          >
                                            <div className="min-w-0">
                                              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                                <span>{f.icon}</span>
                                                <span className="truncate">{f.label}</span>
                                              </div>
                                              <div className="text-[10px] text-slate-400 mt-0.5">
                                                {f.desc}
                                              </div>
                                            </div>
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={(e) =>
                                                togglePlanFeature(pkg.id, f.key, e.target.checked)
                                              }
                                              className="w-4 h-4 mt-0.5 accent-emerald-500 shrink-0"
                                            />
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB B: TRIAL SETTINGS (DURATION, LIMIT & FEATURES) */}
                  {tierSubTab === 'trial' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                            Durasi Uji Coba Otomatis User Baru (Hari)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={tierDraft.trialDays}
                            onChange={(e) =>
                              setTierDraft({
                                ...tierDraft,
                                trialDays: Math.max(1, Number(e.target.value) || 7),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                            Maksimal Obrolan Selama Uji Coba
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={tierDraft.trialMaxChats}
                            onChange={(e) =>
                              setTierDraft({
                                ...tierDraft,
                                trialMaxChats: Math.max(1, Number(e.target.value) || 10),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-bold"
                          />
                        </div>
                      </div>

                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-extrabold text-sky-300">
                            🧪 Fitur yang Didapat Selama Masa Uji Coba ({tierDraft.trialDays} Hari)
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setTierDraft({
                                  ...tierDraft,
                                  trialFeatures: createFeatureMatrix(true),
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-sky-300 text-[10px] font-bold"
                            >
                              Buka Semua
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTierDraft({
                                  ...tierDraft,
                                  trialFeatures: createFeatureMatrix(false),
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold"
                            >
                              Kunci Semua
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {FEATURE_DEFINITIONS.map((f) => {
                            const checked = Boolean(tierDraft.trialFeatures[f.key as FeatureKey]);
                            return (
                              <label
                                key={f.key}
                                className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                                  checked
                                    ? 'bg-blue-500/10 border-blue-500/35'
                                    : 'bg-slate-950 border-slate-800 opacity-70'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                    <span>{f.icon}</span>
                                    <span className="truncate">{f.label}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">{f.desc}</div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setTierDraft({
                                      ...tierDraft,
                                      trialFeatures: {
                                        ...tierDraft.trialFeatures,
                                        [f.key]: e.target.checked,
                                      },
                                    })
                                  }
                                  className="w-4 h-4 mt-0.5 accent-blue-500 shrink-0"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: ADMIN ACCESS CONTROL & DEVICE BLOCKING */}
              {tab === 'security' && (
                <div className="space-y-5 max-w-4xl mx-auto">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="font-extrabold text-sm">
                        🛡️ Daftar Email Khusus Admin
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Hanya email terdaftar di bawah ini yang dapat membuka Panel Manajemen Admin
                        dari menu Akun.
                      </p>
                    </div>

                    <form onSubmit={handleAddAdminEmail} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="Tambahkan email admin baru..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shrink-0"
                      >
                        + Tambah Admin
                      </button>
                    </form>

                    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 overflow-hidden">
                      {overview.adminAllowlist.map((email) => (
                        <div
                          key={email}
                          className="px-4 py-3 bg-slate-950/60 flex items-center justify-between gap-3"
                        >
                          <div className="text-xs font-mono text-sky-300 truncate">{email}</div>
                          <button
                            type="button"
                            onClick={() => handleRemoveAdminEmail(email)}
                            className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[10px] font-bold shrink-0"
                          >
                            Cabut Akses
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="text-xs bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-slate-300">
                      Status Kredensial Server:{' '}
                      <strong
                        className={
                          overview.envPasscodeConfigured ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        {overview.envPasscodeConfigured
                          ? 'Menggunakan ADMIN_PASSCODE dari Environment Secrets'
                          : 'Menggunakan kata sandi Admin hasil klaim pertama (hashed scrypt)'}
                      </strong>
                    </div>
                  </div>

                  {/* Registered Devices Anti-Duplicate Registration Lock List */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-sm">
                          📱 Perangkat Terdaftar &amp; Blokir Pendaftaran Ganda
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Perangkat yang sudah pernah mendaftar otomatis diblokir agar tidak bisa
                          mengulang uji coba 7 hari.
                        </p>
                      </div>
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
                        {overview.stats.blockedDevices} Perangkat Terkunci
                      </span>
                    </div>

                    {overview.registeredDevices.length === 0 ? (
                      <div className="text-xs text-slate-500 py-6 text-center bg-slate-950/60 rounded-xl border border-slate-800">
                        Belum ada perangkat baru yang tercatat pada sesi server saat ini.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 overflow-hidden">
                        {overview.registeredDevices.map((dev) => (
                          <div
                            key={dev.deviceKey}
                            className="px-4 py-3 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-bold text-white flex items-center gap-2">
                                <span>{dev.deviceLabel}</span>
                                <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                                  @{dev.username}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {dev.identifier} • Terdaftar: {formatTime(dev.registeredAt)}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 truncate">
                                ID: {dev.deviceId.slice(0, 22)} • FP:{' '}
                                {dev.deviceFingerprint.slice(0, 18)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUnblockDevice(dev.deviceKey, dev.username)}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[11px] font-bold border border-amber-500/30 shrink-0"
                            >
                              Izinkan Ulang Perangkat
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Media Lightbox Preview inside Admin Console */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[110] bg-black/95 flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white text-2xl flex items-center justify-center"
          >
            &times;
          </button>
          <img
            src={previewImage}
            alt="Preview Media"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
