import React, { useState } from 'react';
import { getRemainingDays, hasFeatureAccess, isTrialExpired } from '../data/constants';
import type {
  AppSettings,
  CallFilter,
  CallLogItem,
  ChatFilter,
  ChatThread,
  FeatureKey,
  StoryItem,
  TierConfig,
  UserProfile,
  VaultTab,
} from '../types';
import { formatTime } from '../utils/helpers';

interface VaultHubScreenProps {
  user: UserProfile;
  settings: AppSettings;
  tierConfig: TierConfig;
  isDecoyMode: boolean;
  vaultTab: VaultTab;
  chats: ChatThread[];
  stories: StoryItem[];
  callLogs: CallLogItem[];
  wsConnected: boolean;
  connectedCount: number;
  onSwitchTab: (tab: VaultTab) => void;
  onToggleColorMode: () => void;
  onOpenUserSearch: () => void;
  onOpenStarred: () => void;
  onPanicHide: (testPush?: boolean) => void;
  onOpenChat: (chatId: string) => void;
  onOpenChatRowOptions: (chatId: string) => void;
  onOpenCreateStory: () => void;
  onOpenStoryViewer: (story: StoryItem) => void;
  onDirectCallFromLog: (chatId: string, type: 'voice' | 'video') => void;
  onConfirmClearCallLogs: () => void;
  onOpenEditProfile: () => void;
  onOpenVaultSettings: () => void;
  onOpenNewsSettings: () => void;
  onOpenThemeTemplate: () => void;
  onOpenGestureGuide: () => void;
  onOpenUpgradeModal: (featureKey?: FeatureKey | null) => void;
  onOpenAdminPanel: () => void;
  onRequestBrowserNotif: () => void;
  onConfirmLogout: () => void;
}

export const VaultHubScreen: React.FC<VaultHubScreenProps> = ({
  user,
  settings,
  tierConfig,
  isDecoyMode,
  vaultTab,
  chats,
  stories,
  callLogs,
  wsConnected,
  connectedCount,
  onSwitchTab,
  onToggleColorMode,
  onOpenUserSearch,
  onOpenStarred,
  onPanicHide,
  onOpenChat,
  onOpenChatRowOptions,
  onOpenCreateStory,
  onOpenStoryViewer,
  onDirectCallFromLog,
  onConfirmClearCallLogs,
  onOpenEditProfile,
  onOpenVaultSettings,
  onOpenNewsSettings,
  onOpenThemeTemplate,
  onOpenGestureGuide,
  onOpenUpgradeModal,
  onOpenAdminPanel,
  onRequestBrowserNotif,
  onConfirmLogout,
}) => {
  const [vaultSearch, setVaultSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [callFilter, setCallFilter] = useState<CallFilter>('all');

  const isPaid = user.plan === 'paid' || !!user.isAdmin;
  const trialExpired = isTrialExpired(user);
  const remainingDays = isPaid
    ? getRemainingDays(user.paidUntil)
    : getRemainingDays(user.trialEndsAt);
  const canCustomThemes = hasFeatureAccess(user, 'customThemes', tierConfig);
  const canVideoCall = hasFeatureAccess(user, 'videoCall', tierConfig);

  const isDark = settings.colorMode === 'dark';

  // Badges
  const totalUnreadChats = chats.reduce((acc, c) => acc + (c.unread || 0), 0);
  const unseenStories = isDecoyMode ? 0 : stories.filter((s) => !s.viewed).length;
  const missedCallsCount = callLogs.filter((l) => l.missed).length;

  // Filtered chats
  const filteredChats = chats
    .filter((c) => {
      const q = vaultSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.username && c.username.toLowerCase().includes(q));
      if (!matchSearch) return false;
      if (chatFilter === 'archived') return !!c.archived;
      if (c.archived) return false;
      if (chatFilter === 'unread') return (c.unread || 0) > 0;
      if (chatFilter === 'group') return !!c.isGroup;
      return true;
    })
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  // Filtered call logs
  const filteredCalls = callLogs.filter((log) => {
    if (callFilter === 'missed') return !!log.missed;
    if (callFilter === 'video') return log.type === 'video';
    return true;
  });

  // Stories split
  const myLatestStory = stories.find((s) => s.isMine || s.name === user.name);
  const recentStories = stories.filter((s) => !s.viewed);
  const viewedStories = stories.filter((s) => s.viewed);

  const renderUserAvatar = (sizeClass: string, textClass: string) => (
    <div
      className={`${sizeClass} rounded-full ${user.avatarColor || 'bg-emerald-600'} text-white font-bold ${textClass} flex items-center justify-center overflow-hidden shrink-0 shadow relative`}
    >
      {user.avatarPhoto ? (
        <img src={user.avatarPhoto} alt={user.name} className="w-full h-full object-cover" />
      ) : (
        (user.name?.[0] || 'U').toUpperCase()
      )}
    </div>
  );

  const getChatPreview = (c: ChatThread): { preview: string; timeStr: string } => {
    const lastMsg = c.messages[c.messages.length - 1];
    if (!lastMsg) return { preview: 'Belum ada pesan', timeStr: '' };
    const timeStr = formatTime(lastMsg.timestamp);
    if (lastMsg.onceView) {
      return {
        preview: lastMsg.onceOpened ? '🔒 Pesan sekali lihat dibuka' : '① Pesan Sekali Lihat',
        timeStr,
      };
    }
    if (lastMsg.type === 'image') return { preview: '🖼️ Foto', timeStr };
    if (lastMsg.type === 'voice')
      return { preview: `🎤 Pesan suara (${lastMsg.meta?.duration || '0:05'})`, timeStr };
    if (lastMsg.type === 'gif') return { preview: '🎞️ GIF Animasi', timeStr };
    if (lastMsg.type === 'location') return { preview: '📍 Lokasi Real-Time', timeStr };
    if (lastMsg.type === 'document')
      return { preview: `📄 ${lastMsg.meta?.fileName || 'Dokumen'}`, timeStr };
    if (lastMsg.type === 'poll') return { preview: `📊 Polling: ${lastMsg.content}`, timeStr };
    return { preview: lastMsg.content || '', timeStr };
  };

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Vault Header */}
      <header className="vault-surface px-3.5 py-2.5 border-b flex items-center justify-between shrink-0">
        <div
          onClick={() => onSwitchTab('account')}
          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
        >
          {renderUserAvatar('w-9 h-9', 'text-sm')}
          <div className="min-w-0">
            <h2 className="font-bold text-sm leading-none flex items-center gap-1.5 truncate">
              <span>ShadowChat</span>
              <span
                className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase ${
                  user.isAdmin
                    ? 'bg-sky-500/20 text-sky-300'
                    : isPaid
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-slate-700/80 text-slate-300'
                }`}
              >
                {user.isAdmin ? 'ADMIN' : isPaid ? 'PRO' : 'UJI COBA'}
              </span>
            </h2>
            <p className="text-[10px] vault-text-muted mt-0.5 truncate">
              @{user.username || 'user'} •{' '}
              {wsConnected ? `Sinkron (${connectedCount} aktif)` : 'Menghubungkan...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleColorMode}
            className="w-8 h-8 rounded-full vault-surface-2 hover:opacity-90 flex items-center justify-center text-sm"
            title="Mode Gelap / Terang"
          >
            {isDark ? '☀️' : '🌙'}
          </button>

          <button
            type="button"
            onClick={onOpenUserSearch}
            className="w-8 h-8 rounded-full vault-surface-2 hover:opacity-90 flex items-center justify-center vault-accent-text"
            title="Cari User & Mulai Chat"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <line x1="19" x2="19" y1="8" y2="14" />
              <line x1="22" x2="16" y1="11" y2="11" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onOpenStarred}
            className="w-8 h-8 rounded-full vault-surface-2 hover:opacity-90 flex items-center justify-center text-amber-400"
            title="Pesan Berbintang"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => onPanicHide(false)}
            className="px-2.5 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold flex items-center gap-1 shadow active:scale-95 transition"
            title="Sembunyikan cepat ke halaman berita"
          >
            <span>📰</span>
          </button>
        </div>
      </header>

      {/* TAB 1: CHATS */}
      {vaultTab === 'chats' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-3 pt-2.5 pb-1.5 vault-bg shrink-0">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={vaultSearch}
                  onChange={(e) => setVaultSearch(e.target.value)}
                  placeholder="Cari chat, pesan, atau @user..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl vault-surface-2 text-xs placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <svg
                  className="w-4 h-4 text-slate-400 absolute left-3 top-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </div>
              <button
                type="button"
                onClick={onOpenUserSearch}
                className="px-3 py-2 rounded-xl vault-accent-bg text-[11px] font-bold shrink-0 active:scale-95 transition"
              >
                Cari User
              </button>
            </div>
          </div>

          <div className="px-3 py-2 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {(
              [
                ['all', 'Semua'],
                ['unread', 'Belum Dibaca'],
                ['group', 'Grup'],
                ['archived', 'Diarsipkan'],
              ] as [ChatFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChatFilter(key)}
                className={`px-3 py-1 rounded-full text-[11px] shrink-0 transition ${
                  chatFilter === key
                    ? 'font-bold vault-accent-bg'
                    : 'font-semibold vault-surface-2 vault-text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-800/30">
            {filteredChats.length === 0 ? (
              <div className="text-center py-12 px-4 text-xs vault-text-muted">
                Tidak ada obrolan di kategori ini.
              </div>
            ) : (
              filteredChats.map((c) => {
                const { preview, timeStr } = getChatPreview(c);
                return (
                  <div
                    key={c.id}
                    onClick={() => onOpenChat(c.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onOpenChatRowOptions(c.id);
                    }}
                    className="px-4 py-3 flex items-center gap-3 hover:bg-white/5 active:bg-white/10 cursor-pointer transition group"
                  >
                    <div
                      className={`w-12 h-12 rounded-full ${c.color} text-white font-bold text-lg flex items-center justify-center shrink-0 relative`}
                    >
                      {c.avatar}
                      {c.online && (
                        <span className="w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0b141a] absolute bottom-0 right-0" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-sm truncate flex items-center gap-1">
                          {c.name}
                          {c.isGroup && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-white/10 vault-text-muted">
                              Grup
                            </span>
                          )}
                        </h4>
                        <span
                          className={`text-[10px] shrink-0 tabular-nums ${
                            c.unread ? 'vault-accent-text font-bold' : 'vault-text-muted'
                          }`}
                        >
                          {timeStr}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-0.5 gap-2">
                        <p className="text-xs vault-text-muted truncate">{preview}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          {c.pinned && (
                            <span className="text-[10px]" title="Disematkan">
                              📌
                            </span>
                          )}
                          {c.muted && (
                            <span className="text-[10px]" title="Dibisukan">
                              🔕
                            </span>
                          )}
                          {c.unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full vault-accent-bg font-extrabold text-[10px] flex items-center justify-center tabular-nums">
                              {c.unread}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenChatRowOptions(c.id);
                            }}
                            className="w-6 h-6 rounded-full hover:bg-white/10 flex items-center justify-center vault-text-muted text-xs"
                            title="Opsi Obrolan"
                          >
                            ⋮
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STATUS / STORY */}
      {vaultTab === 'status' && (
        <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm">Status &amp; Story Privat</h3>
              <p className="text-[11px] vault-text-muted">
                Terenkripsi E2EE • Otomatis hilang dalam 24 jam
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCreateStory}
              className="px-3 py-1.5 rounded-xl vault-accent-bg text-[11px] font-bold active:scale-95 transition shadow"
            >
              + Buat Status
            </button>
          </div>

          <div
            onClick={onOpenCreateStory}
            className="vault-surface border rounded-2xl p-3 flex items-center gap-3 cursor-pointer hover:opacity-95 transition"
          >
            <div className="relative shrink-0">
              {renderUserAvatar('w-12 h-12', 'text-lg')}
              <span className="w-5 h-5 rounded-full vault-accent-bg border-2 border-[#111b21] flex items-center justify-center text-xs font-black absolute -bottom-0.5 -right-0.5">
                +
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-xs">Status Saya</div>
              <div className="text-[11px] vault-text-muted truncate">
                {myLatestStory
                  ? `${myLatestStory.time} • "${myLatestStory.text}"`
                  : 'Ketuk untuk menambah pembaruan teks atau foto'}
              </div>
            </div>
          </div>

          {isDecoyMode ? (
            <div className="text-center py-12 text-xs vault-text-muted">
              Belum ada pembaruan status terbaru dari kontak.
            </div>
          ) : stories.length === 0 ? (
            <div className="text-center py-10 text-xs vault-text-muted">
              Belum ada status aktif dalam 24 jam terakhir.
            </div>
          ) : (
            <div className="space-y-3">
              {recentStories.length > 0 && (
                <>
                  <div className="text-[10px] font-bold vault-accent-text uppercase tracking-wider px-1">
                    Pembaruan Terbaru ({recentStories.length})
                  </div>
                  <div className="space-y-2">
                    {recentStories.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => onOpenStoryViewer(st)}
                        className="vault-surface border rounded-2xl p-3 flex items-center gap-3 cursor-pointer hover:opacity-95 transition"
                      >
                        <div className="w-12 h-12 rounded-full shrink-0 story-ring">
                          <div
                            className={`w-full h-full rounded-full ${st.color} text-white font-bold text-sm flex items-center justify-center overflow-hidden border-2 border-[#0b141a]`}
                          >
                            {st.image ? (
                              <img src={st.image} alt={st.name} className="w-full h-full object-cover" />
                            ) : (
                              st.avatar
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs truncate">{st.name}</span>
                            <span className="text-[10px] vault-text-muted shrink-0">{st.time}</span>
                          </div>
                          <p className="text-[11px] vault-text-muted truncate mt-0.5">
                            {st.image ? '📷 ' : ''}
                            {st.text}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {viewedStories.length > 0 && (
                <>
                  <div className="text-[10px] font-bold vault-text-muted uppercase tracking-wider px-1 pt-2">
                    Sudah Dilihat ({viewedStories.length})
                  </div>
                  <div className="space-y-2 opacity-80">
                    {viewedStories.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => onOpenStoryViewer(st)}
                        className="vault-surface border rounded-2xl p-3 flex items-center gap-3 cursor-pointer hover:opacity-95 transition"
                      >
                        <div className="w-12 h-12 rounded-full shrink-0 border-2 border-slate-500 p-0.5">
                          <div
                            className={`w-full h-full rounded-full ${st.color} text-white font-bold text-sm flex items-center justify-center overflow-hidden border-2 border-[#0b141a]`}
                          >
                            {st.image ? (
                              <img src={st.image} alt={st.name} className="w-full h-full object-cover" />
                            ) : (
                              st.avatar
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs truncate">{st.name}</span>
                            <span className="text-[10px] vault-text-muted shrink-0">{st.time}</span>
                          </div>
                          <p className="text-[11px] vault-text-muted truncate mt-0.5">
                            {st.image ? '📷 ' : ''}
                            {st.text}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LOG PANGGILAN */}
      {vaultTab === 'calls' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="px-3.5 pt-3 pb-2 flex items-center justify-between shrink-0">
            <div>
              <h3 className="font-bold text-sm">Log Panggilan</h3>
              <p className="text-[11px] vault-text-muted">
                Riwayat Voice Call &amp; Video Call terenkripsi
              </p>
            </div>
            <button
              type="button"
              onClick={onConfirmClearCallLogs}
              className="px-2.5 py-1 rounded-lg vault-surface-2 text-[10px] font-semibold text-red-400 hover:opacity-90"
            >
              Bersihkan
            </button>
          </div>

          <div className="px-3.5 pb-2 flex gap-2 shrink-0">
            {(
              [
                ['all', 'Semua'],
                ['missed', 'Tak Terjawab'],
                ['video', 'Video Call'],
              ] as [CallFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCallFilter(key)}
                className={`px-3 py-1 rounded-full text-[11px] ${
                  callFilter === key
                    ? 'font-bold vault-accent-bg'
                    : 'font-semibold vault-surface-2 vault-text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-slate-800/30">
            {filteredCalls.length === 0 ? (
              <div className="text-center py-12 px-4 text-xs vault-text-muted">
                Belum ada riwayat panggilan pada filter ini.
              </div>
            ) : (
              filteredCalls.map((log) => (
                <div
                  key={log.id}
                  className="px-3.5 py-3 flex items-center gap-3 hover:bg-white/5 transition"
                >
                  <div
                    className={`w-11 h-11 rounded-full ${log.color || 'bg-emerald-600'} text-white font-bold text-base flex items-center justify-center shrink-0`}
                  >
                    {log.avatar || log.name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`font-bold text-xs truncate ${log.missed ? 'text-red-400' : ''}`}>
                      {log.name}
                    </div>
                    <div className="text-[10px] vault-text-muted flex items-center gap-1.5 mt-0.5">
                      {log.missed ? (
                        <span className="text-red-400 font-bold">↙ Tak terjawab</span>
                      ) : log.direction === 'incoming' ? (
                        <span className="text-emerald-400">↙ Masuk</span>
                      ) : (
                        <span className="text-sky-400">↗ Keluar</span>
                      )}
                      <span>•</span>
                      <span>{log.type === 'video' ? 'Video Call' : 'Voice Call'}</span>
                      <span>•</span>
                      <span className="tabular-nums">{log.duration}</span>
                    </div>
                    <div className="text-[9px] vault-text-muted opacity-80 mt-0.5 tabular-nums">
                      {formatTime(log.timestamp)} • 🔒 E2EE
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDirectCallFromLog(log.chatId, 'voice')}
                      className="w-8 h-8 rounded-full vault-surface-2 hover:opacity-80 flex items-center justify-center vault-accent-text"
                      title="Voice Call"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        canVideoCall
                          ? onDirectCallFromLog(log.chatId, 'video')
                          : onOpenUpgradeModal('videoCall')
                      }
                      className="w-8 h-8 rounded-full vault-surface-2 hover:opacity-80 flex items-center justify-center vault-accent-text relative"
                      title={canVideoCall ? 'Video Call' : 'Video Call (Khusus Pro)'}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
                        <path d="m22 8-6 4 6 4V8Z" />
                        <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
                      </svg>
                      {!canVideoCall && (
                        <span className="absolute -top-1 -right-1 text-[7px] font-black bg-amber-500 text-slate-950 px-1 rounded">
                          PRO
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AKUN (EXCLUSIVE TO HIDDEN CHAT VAULT) */}
      {vaultTab === 'account' && (
        <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-3.5">
          <div className="vault-surface rounded-2xl p-4 border shadow-sm flex items-center gap-3.5">
            {renderUserAvatar('w-14 h-14', 'text-xl')}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold truncate text-sm">{user.name}</h3>
                <span className="text-[10px] vault-accent-text">✓</span>
              </div>
              <p className="text-[11px] font-semibold vault-accent-text truncate">
                @{user.username}
              </p>
              <p className="text-[11px] vault-text-muted truncate mt-0.5">
                {user.bio || user.identifier}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="px-3 py-1.5 rounded-xl vault-surface-2 hover:opacity-90 text-[11px] font-bold shrink-0 transition"
            >
              ✏️ Edit
            </button>
          </div>

          {/* Subscription / Tier Status Card */}
          <div
            className={`rounded-2xl p-4 border shadow-sm space-y-2.5 ${
              isPaid
                ? 'bg-gradient-to-br from-amber-500/15 via-emerald-500/10 to-slate-900/60 border-amber-500/35'
                : 'bg-gradient-to-br from-slate-800/80 to-slate-900/90 border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm">{isPaid ? '👑' : '🧪'}</span>
                  <span className="text-xs font-extrabold">
                    {user.isAdmin
                      ? 'Akses Penuh Administrator'
                      : isPaid
                      ? 'Paket Berbayar (Pro Aktif)'
                      : trialExpired
                      ? 'Masa Uji Coba Berakhir'
                      : 'Paket Uji Coba (Trial)'}
                  </span>
                </div>
                <p className="text-[11px] vault-text-muted mt-0.5 leading-snug">
                  {isPaid
                    ? `Seluruh fitur privasi terbuka • ${remainingDays || 30} hari tersisa`
                    : trialExpired
                    ? 'Upgrade ke Pro untuk membuka kembali semua fitur privasi.'
                    : `Sisa ${remainingDays} hari uji coba • Kuota ${chats.length}/${tierConfig.trialMaxChats} obrolan`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenUpgradeModal(null)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 active:scale-95 transition ${
                  isPaid
                    ? 'vault-surface-2 vault-accent-text'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow'
                }`}
              >
                {isPaid ? 'Detail Pro' : 'Upgrade Pro'}
              </button>
            </div>
          </div>

          {/* Admin-Only Management Panel Button (ONLY VISIBLE FOR DESIGNATED ADMINS) */}
          {user.isAdmin && !isDecoyMode && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="w-full rounded-2xl p-4 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white border border-blue-400/40 shadow-lg flex items-center justify-between text-left active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-lg shrink-0">
                  🛡️
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <span>Panel Manajemen Admin</span>
                    <span className="text-[9px] bg-white/20 px-1.5 py-0.5 rounded uppercase">
                      Khusus Admin
                    </span>
                  </div>
                  <div className="text-[10px] text-blue-100 mt-0.5 truncate">
                    Histori chat, galeri media, pengaturan user, paket Trial &amp; Pro
                  </div>
                </div>
              </div>
              <span className="text-sm font-bold shrink-0">›</span>
            </button>
          )}

          <div className="vault-surface rounded-2xl p-3.5 border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-lg">{isDark ? '🌙' : '☀️'}</span>
              <div>
                <div className="text-xs font-bold">Mode Tampilan (Gelap / Terang)</div>
                <div className="text-[11px] vault-text-muted">
                  Saat ini: {isDark ? 'Mode Gelap' : 'Mode Terang'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleColorMode}
              className="px-3 py-1.5 rounded-xl vault-accent-bg text-[11px] font-bold active:scale-95 transition"
            >
              Ubah Mode
            </button>
          </div>

          <div className="vault-surface rounded-2xl border divide-y divide-slate-800/30 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">👤</span>
                <div>
                  <div className="text-xs font-bold">Edit Profil &amp; Foto</div>
                  <div className="text-[10px] vault-text-muted">
                    Ubah nama, @username, bio, &amp; avatar
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <button
              type="button"
              onClick={onOpenVaultSettings}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">🔐</span>
                <div>
                  <div className="text-xs font-bold">Edit PIN, Mode Decoy &amp; Keamanan</div>
                  <div className="text-[10px] vault-text-muted">
                    PIN utama, PIN pengalih, Face ID, auto-lock, backup
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <button
              type="button"
              onClick={() =>
                canCustomThemes ? onOpenNewsSettings() : onOpenUpgradeModal('customThemes')
              }
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">📰</span>
                <div>
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <span>Pengaturan Berita &amp; Kamuflase</span>
                    {!canCustomThemes && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
                        PRO
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] vault-text-muted">
                    Nama portal, kategori berita, notif, &amp; gesture
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <button
              type="button"
              onClick={() =>
                canCustomThemes ? onOpenThemeTemplate() : onOpenUpgradeModal('customThemes')
              }
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">🎨</span>
                <div>
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <span>Warna Template &amp; Wallpaper</span>
                    {!canCustomThemes && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
                        PRO
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] vault-text-muted">
                    Kustomisasi warna portal berita &amp; ruang chat
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <button
              type="button"
              onClick={onOpenStarred}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">⭐</span>
                <div>
                  <div className="text-xs font-bold">Pesan Berbintang</div>
                  <div className="text-[10px] vault-text-muted">
                    Lihat pesan penting yang Anda simpan
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <button
              type="button"
              onClick={() => onPanicHide(true)}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">🔔</span>
                <div>
                  <div className="text-xs font-bold">Tes Push Notifikasi Kamuflase</div>
                  <div className="text-[10px] vault-text-muted">
                    Kembali ke berita &amp; simulasikan pesan masuk
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-bold text-amber-400">Uji</span>
            </button>

            <button
              type="button"
              onClick={onOpenGestureGuide}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">🕵️</span>
                <div>
                  <div className="text-xs font-bold">Panduan Gesture Rahasia</div>
                  <div className="text-[10px] vault-text-muted">
                    Cara membuka ruang chat dari halaman berita
                  </div>
                </div>
              </div>
              <span className="vault-text-muted text-xs">›</span>
            </button>

            <div className="px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-lg">📱</span>
                <div>
                  <div className="text-xs font-bold">Notifikasi Browser (OS)</div>
                  <div className="text-[10px] vault-text-muted">
                    Aktifkan izin notifikasi perangkat
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestBrowserNotif}
                className="px-2.5 py-1 vault-surface-2 text-[11px] font-semibold rounded-lg"
              >
                Aktifkan
              </button>
            </div>

            <button
              type="button"
              onClick={onConfirmLogout}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-red-500/10 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">🚪</span>
                <div>
                  <div className="text-xs font-bold text-red-400">Keluar Akun</div>
                  <div className="text-[10px] vault-text-muted">
                    Kunci sesi dan kembali ke layar login
                  </div>
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* VAULT BOTTOM NAVIGATION BAR (4 TABS) */}
      <nav className="vault-surface border-t px-1 py-2 grid grid-cols-4 items-center shrink-0">
        <button
          type="button"
          onClick={() => onSwitchTab('chats')}
          className={`flex flex-col items-center gap-0.5 relative py-0.5 ${
            vaultTab === 'chats' ? 'vault-accent-text font-bold' : 'vault-text-muted'
          }`}
        >
          <div className="relative">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {totalUnreadChats > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full vault-accent-bg text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {totalUnreadChats > 9 ? '9+' : totalUnreadChats}
              </span>
            )}
          </div>
          <span className="text-[10px]">Chat</span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('status')}
          className={`flex flex-col items-center gap-0.5 relative py-0.5 ${
            vaultTab === 'status' ? 'vault-accent-text font-bold' : 'vault-text-muted'
          }`}
        >
          <div className="relative">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" strokeDasharray="12 4" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            {unseenStories > 0 && (
              <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-400" />
            )}
          </div>
          <span className="text-[10px]">Status</span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('calls')}
          className={`flex flex-col items-center gap-0.5 relative py-0.5 ${
            vaultTab === 'calls' ? 'vault-accent-text font-bold' : 'vault-text-muted'
          }`}
        >
          <div className="relative">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
            {missedCallsCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {missedCallsCount}
              </span>
            )}
          </div>
          <span className="text-[10px]">Panggilan</span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('account')}
          className={`flex flex-col items-center gap-0.5 relative py-0.5 ${
            vaultTab === 'account' ? 'vault-accent-text font-bold' : 'vault-text-muted'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4" />
            <path d="M20 21a8 8 0 1 0-16 0" />
          </svg>
          <span className="text-[10px]">Akun</span>
        </button>
      </nav>
    </div>
  );
};
