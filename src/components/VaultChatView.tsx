import React, { useEffect, useRef, useState } from 'react';
import { ANIMATED_GIFS, EMOJIS, ENCRYPTED_SAMPLE_PHOTO_SVG, hasFeatureAccess } from '../data/constants';
import type {
  ChatMessage,
  ChatThread,
  FeatureKey,
  ReplyRef,
  TierConfig,
  UserProfile,
  WallpaperPattern,
} from '../types';
import { escapeRegExp, formatTime, playSubtlePing } from '../utils/helpers';

interface VaultChatViewProps {
  chat: ChatThread;
  user: UserProfile;
  tierConfig: TierConfig;
  currentUserId: string;
  wallpaper: WallpaperPattern;
  typingLabel: string | null;
  replyingTo: ReplyRef | null;
  onCancelReply: () => void;
  onBack: () => void;
  onPanicHide: () => void;
  onCycleDisappearing: (turnOff?: boolean) => void;
  onStartCall: (type: 'voice' | 'video') => void;
  onSendMessage: (payload: Partial<ChatMessage>) => void;
  onTypingChange: (isTyping: boolean) => void;
  onOpenOnceView: (msg: ChatMessage) => void;
  onOpenLightbox: (src: string) => void;
  onVotePoll: (msgId: string, optIndex: number) => void;
  onStopLiveLocation: (msgId: string) => void;
  onOpenLocationModal: () => void;
  onOpenPollModal: () => void;
  onOpenMsgActions: (msg: ChatMessage) => void;
  onFeatureLocked: (feature: FeatureKey) => void;
}

export const VaultChatView: React.FC<VaultChatViewProps> = ({
  chat,
  user,
  tierConfig,
  currentUserId,
  wallpaper,
  typingLabel,
  replyingTo,
  onCancelReply,
  onBack,
  onPanicHide,
  onCycleDisappearing,
  onStartCall,
  onSendMessage,
  onTypingChange,
  onOpenOnceView,
  onOpenLightbox,
  onVotePoll,
  onStopLiveLocation,
  onOpenLocationModal,
  onOpenPollModal,
  onOpenMsgActions,
  onFeatureLocked,
}) => {
  const canOnceView = hasFeatureAccess(user, 'onceView', tierConfig);
  const canDisappearing = hasFeatureAccess(user, 'disappearing', tierConfig);
  const canVideoCall = hasFeatureAccess(user, 'videoCall', tierConfig);
  const canLiveLocation = hasFeatureAccess(user, 'liveLocation', tierConfig);
  const canPolls = hasFeatureAccess(user, 'polls', tierConfig);
  const canPrivacyBlur = hasFeatureAccess(user, 'privacyBlur', tierConfig);

  const [textInput, setTextInput] = useState('');
  const [onceViewDraft, setOnceViewDraft] = useState(false);
  const [privacyBlurred, setPrivacyBlurred] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [activeDrawer, setActiveDrawer] = useState<'emoji' | 'gif' | 'attach' | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

  // Voice Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recordTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Hidden file input refs
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageOnceRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.messages.length, chat.id]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const wallpaperClass =
    wallpaper === 'lines'
      ? 'chat-wallpaper-lines'
      : wallpaper === 'plain'
      ? 'chat-wallpaper-plain'
      : 'chat-wallpaper';

  const searchQ = inChatSearch.trim().toLowerCase();
  const matchCount = searchQ
    ? chat.messages.filter(
        (m) => m.type === 'text' && !m.onceView && (m.content || '').toLowerCase().includes(searchQ)
      ).length
    : 0;

  const handleInputChange = (val: string) => {
    setTextInput(val);
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (val.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => onTypingChange(false), 2500);
    }
  };

  const handleSendText = () => {
    const trimmed = textInput.trim();
    if (!trimmed) return;
    setTextInput('');
    onTypingChange(false);
    onSendMessage({
      type: 'text',
      content: trimmed,
      onceView: onceViewDraft,
    });
    if (onceViewDraft) setOnceViewDraft(false);
    setActiveDrawer(null);
  };

  const triggerImagePicker = (asOnceView: boolean) => {
    pendingImageOnceRef.current = asOnceView;
    imageInputRef.current?.click();
  };

  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string') {
        onSendMessage({
          type: 'image',
          content: result,
          onceView: pendingImageOnceRef.current || onceViewDraft,
        });
        if (onceViewDraft) setOnceViewDraft(false);
        pendingImageOnceRef.current = false;
        setActiveDrawer(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDocFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeStr = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    onSendMessage({
      type: 'document',
      content: file.name,
      meta: { fileName: file.name, fileSize: sizeStr },
    });
    setActiveDrawer(null);
    e.target.value = '';
  };

  const handleSendSampleEncryptedPhoto = () => {
    onSendMessage({
      type: 'image',
      content: ENCRYPTED_SAMPLE_PHOTO_SVG,
      caption: 'Foto cepat terenkripsi 🔒',
      onceView: onceViewDraft,
    });
    if (onceViewDraft) setOnceViewDraft(false);
    setActiveDrawer(null);
  };

  const startVoiceRecording = async () => {
    setActiveDrawer(null);
    setIsRecording(true);
    setRecordSeconds(0);
    audioChunksRef.current = [];

    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        mr.start();
        mediaRecorderRef.current = mr;
      }
    } catch {
      mediaRecorderRef.current = null;
    }
  };

  const cancelVoiceRecording = () => {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    if (mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
  };

  const stopAndSendVoiceRecording = () => {
    const durSec = Math.max(1, recordSeconds);
    const durLabel = `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`;
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    setIsRecording(false);

    const mr = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    if (mr && mr.state !== 'inactive') {
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        mr.stream.getTracks().forEach((t) => t.stop());
        const reader = new FileReader();
        reader.onloadend = () => {
          onSendMessage({
            type: 'voice',
            content: typeof reader.result === 'string' ? reader.result : null,
            meta: { duration: durLabel },
          });
        };
        reader.readAsDataURL(blob);
      };
      mr.stop();
    } else {
      onSendMessage({
        type: 'voice',
        content: null,
        meta: { duration: durLabel },
      });
    }
  };

  const playVoiceNote = (msg: ChatMessage) => {
    if (playingVoiceId === msg.id) {
      setPlayingVoiceId(null);
      return;
    }
    setPlayingVoiceId(msg.id);
    if (msg.content) {
      const audio = new Audio(msg.content);
      audio.play().catch(() => {});
      audio.onended = () => setPlayingVoiceId(null);
    } else {
      playSubtlePing();
      window.setTimeout(() => setPlayingVoiceId(null), 2200);
    }
  };

  const renderHighlightedText = (text: string) => {
    if (!searchQ) return text;
    const parts = text.split(new RegExp(`(${escapeRegExp(searchQ)})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === searchQ ? (
        <mark key={idx} className="search-hl">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const recFormatted = `${String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:${String(
    recordSeconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Conversation Header */}
      <header className="vault-surface px-2 py-2.5 border-b flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-full hover:bg-white/10 vault-text-muted"
            aria-label="Kembali ke daftar chat"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <div
            className={`w-9 h-9 rounded-full ${chat.color} text-white font-bold text-sm flex items-center justify-center shrink-0 relative`}
          >
            {chat.avatar}
            {chat.online && (
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#111b21] absolute bottom-0 right-0" />
            )}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate">{chat.name}</div>
            <div className="text-[10px] vault-accent-text truncate">
              {typingLabel || (chat.online ? 'online' : 'terakhir dilihat baru saja')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* In-Chat Search Toggle */}
          <button
            type="button"
            onClick={() => {
              if (inChatSearchOpen) {
                setInChatSearchOpen(false);
                setInChatSearch('');
              } else {
                setInChatSearchOpen(true);
              }
            }}
            className="p-1.5 rounded-full hover:bg-white/10 vault-text-muted"
            title="Cari pesan dalam obrolan"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </button>

          {/* Anti-Intip Privacy Blur Toggle */}
          <button
            type="button"
            onClick={() =>
              canPrivacyBlur ? setPrivacyBlurred((prev) => !prev) : onFeatureLocked('privacyBlur')
            }
            className={`p-1.5 rounded-full hover:bg-white/10 relative ${
              privacyBlurred ? 'text-sky-400' : 'vault-text-muted'
            }`}
            title={
              canPrivacyBlur
                ? 'Mode Anti-Intip (Buramkan Chat)'
                : 'Mode Anti-Intip (Khusus Paket Pro)'
            }
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <line x1="1" x2="23" y1="1" y2="23" />
            </svg>
          </button>

          {/* Disappearing Message Timer */}
          <button
            type="button"
            onClick={() =>
              canDisappearing ? onCycleDisappearing(false) : onFeatureLocked('disappearing')
            }
            className="p-1.5 rounded-full hover:bg-white/10 vault-text-muted relative"
            title={
              canDisappearing
                ? 'Pesan Sementara (Self-Destruct)'
                : 'Pesan Sementara (Khusus Paket Pro)'
            }
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2 2" />
              <path d="M5 3 2 6M22 6l-3-3" />
            </svg>
            {chat.disappearSeconds > 0 ? (
              <span className="absolute top-0 right-0 text-[8px] font-bold bg-amber-500 text-slate-950 px-1 rounded-full tabular-nums">
                {chat.disappearSeconds}d
              </span>
            ) : (
              !canDisappearing && (
                <span className="absolute -top-0.5 -right-0.5 text-[7px] font-black bg-amber-500 text-slate-950 px-0.5 rounded">
                  PRO
                </span>
              )
            )}
          </button>

          {/* Voice Call */}
          <button
            type="button"
            onClick={() => onStartCall('voice')}
            className="p-1.5 rounded-full hover:bg-white/10"
            title="Voice Call"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
          </button>

          {/* Video Call */}
          <button
            type="button"
            onClick={() => (canVideoCall ? onStartCall('video') : onFeatureLocked('videoCall'))}
            className="p-1.5 rounded-full hover:bg-white/10 relative"
            title={canVideoCall ? 'Video Call' : 'Video Call (Khusus Paket Pro)'}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path d="m22 8-6 4 6 4V8Z" />
              <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
            </svg>
            {!canVideoCall && (
              <span className="absolute -top-0.5 -right-0.5 text-[7px] font-black bg-amber-500 text-slate-950 px-0.5 rounded">
                PRO
              </span>
            )}
          </button>

          {/* Quick Panic Hide */}
          <button
            type="button"
            onClick={onPanicHide}
            className="ml-0.5 px-2 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold"
            title="Sembunyikan ke Berita"
          >
            📰
          </button>
        </div>
      </header>

      {/* In-Chat Search Bar */}
      {inChatSearchOpen && (
        <div className="vault-surface border-b px-3 py-2 flex items-center gap-2 shrink-0">
          <input
            type="text"
            autoFocus
            value={inChatSearch}
            onChange={(e) => setInChatSearch(e.target.value)}
            placeholder="Cari kata dalam percakapan ini..."
            className="flex-1 vault-surface-2 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <span className="text-[10px] vault-text-muted font-mono tabular-nums">
            {searchQ ? `${matchCount} cocok` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setInChatSearchOpen(false);
              setInChatSearch('');
            }}
            className="text-slate-400 hover:text-white px-1 text-base"
          >
            &times;
          </button>
        </div>
      )}

      {/* Disappearing Mode Banner */}
      {chat.disappearSeconds > 0 && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-3 py-1.5 text-[10px] text-amber-300 flex items-center justify-between">
          <span>
            ⏱️ Pesan sementara aktif: pesan baru otomatis terhapus dalam {chat.disappearSeconds}{' '}
            detik.
          </span>
          <button
            type="button"
            onClick={() => onCycleDisappearing(true)}
            className="underline font-semibold"
          >
            Matikan
          </button>
        </div>
      )}

      {/* Privacy Blur Banner */}
      {privacyBlurred && (
        <div className="bg-sky-500/20 border-b border-sky-500/40 px-3 py-1.5 text-[10px] text-sky-300 flex items-center justify-between">
          <span>🛡️ Mode Anti-Intip Aktif — Layar chat diburamkan</span>
          <button
            type="button"
            onClick={() => setPrivacyBlurred(false)}
            className="underline font-bold"
          >
            Tampilkan
          </button>
        </div>
      )}

      {/* Messages Container */}
      <div
        className={`flex-1 overflow-y-auto no-scrollbar ${wallpaperClass} px-3 py-3 space-y-2.5 ${
          privacyBlurred ? 'privacy-blur' : ''
        }`}
      >
        <div className="flex justify-center my-1">
          <span className="vault-surface text-[10px] text-amber-300/90 px-3 py-1 rounded-full border text-center">
            🔒 Pesan &amp; panggilan terenkripsi End-to-End. Notifikasi disamarkan.
          </span>
        </div>

        {chat.messages.map((m) => {
          const isMe = m.senderUserId ? m.senderUserId === currentUserId : m.sender === 'me';

          if (m.type === 'call_log') {
            return (
              <div key={m.id} className="flex justify-center my-1">
                <span className="vault-surface text-[10px] vault-text-muted px-3 py-1 rounded-full border">
                  {m.content} • {formatTime(m.timestamp)}
                </span>
              </div>
            );
          }

          return (
            <div key={m.id} className="flex flex-col">
              <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                <div
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onOpenMsgActions(m);
                  }}
                  onDoubleClick={() => onOpenMsgActions(m)}
                  className={`max-w-[82%] rounded-2xl px-3 py-2 shadow-sm relative group ${
                    isMe
                      ? 'vault-bubble-me rounded-tr-sm'
                      : 'vault-bubble-them rounded-tl-sm border vault-border'
                  }`}
                >
                  {/* Group / Peer sender name */}
                  {!isMe && chat.isGroup && m.senderName && (
                    <div className="text-[10px] font-bold text-emerald-400 mb-0.5">
                      {m.senderName}
                    </div>
                  )}

                  {/* Quoted Reply */}
                  {m.replyTo && (
                    <div className="bg-black/20 border-l-2 border-emerald-400 rounded-md px-2 py-1 mb-1.5 text-[10px]">
                      <div className="font-bold text-emerald-300">{m.replyTo.senderName}</div>
                      <div className="opacity-80 truncate">{m.replyTo.preview}</div>
                    </div>
                  )}

                  {/* Message Body by Type */}
                  {m.onceView ? (
                    m.onceOpened ? (
                      <div className="flex items-center gap-2 py-0.5 opacity-60 italic text-xs">
                        <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[10px]">
                          ✓
                        </span>
                        <span>
                          {m.type === 'image' ? 'Foto' : 'Pesan'} sekali lihat telah dibuka
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenOnceView(m)}
                        className="flex items-center gap-2.5 py-1 pr-2 text-left group"
                      >
                        <span className="w-7 h-7 rounded-full border-2 border-dashed border-emerald-400 text-emerald-300 flex items-center justify-center text-xs font-extrabold group-hover:scale-105 transition">
                          1
                        </span>
                        <div>
                          <div className="text-xs font-bold text-emerald-300">
                            {m.type === 'image' ? 'Foto Sekali Lihat' : 'Pesan Rahasia 1x Lihat'}
                          </div>
                          <div className="text-[10px] opacity-80">Ketuk untuk membuka</div>
                        </div>
                      </button>
                    )
                  ) : m.type === 'image' && m.content ? (
                    <div className="cursor-pointer" onClick={() => onOpenLightbox(m.content!)}>
                      <img
                        src={m.content}
                        alt="Foto Terenkripsi"
                        referrerPolicy="no-referrer"
                        className="rounded-xl max-h-52 w-full object-cover mb-1 bg-black/20"
                      />
                      {m.caption && <p className="text-xs mt-1">{m.caption}</p>}
                    </div>
                  ) : m.type === 'voice' ? (
                    <div className="flex items-center gap-2.5 min-w-[175px] py-0.5">
                      <button
                        type="button"
                        onClick={() => playVoiceNote(m)}
                        className="w-8 h-8 rounded-full vault-accent-bg flex items-center justify-center shrink-0 active:scale-90 transition"
                      >
                        {playingVoiceId === m.id ? '⏸' : '▶'}
                      </button>
                      <div className="flex-1">
                        <div
                          className={`flex items-center gap-0.5 h-5 ${
                            playingVoiceId === m.id ? 'animate-pulse' : ''
                          }`}
                        >
                          {[40, 70, 50, 90, 60, 100, 45, 80, 55, 75, 35, 65, 50, 85, 40].map(
                            (h, idx) => (
                              <span
                                key={idx}
                                className="flex-1 bg-emerald-300/75 rounded-full transition-all"
                                style={{ height: `${h}%` }}
                              />
                            )
                          )}
                        </div>
                        <div className="text-[10px] opacity-80 mt-0.5 flex justify-between">
                          <span>Pesan Suara</span>
                          <span className="font-mono tabular-nums">
                            {m.meta?.duration || '0:05'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : m.type === 'gif' ? (
                    (() => {
                      const g = ANIMATED_GIFS.find((x) => x.id === m.content) || ANIMATED_GIFS[0];
                      return (
                        <div
                          className={`w-36 h-28 rounded-xl bg-gradient-to-br ${g.bg} text-white flex flex-col items-center justify-center relative overflow-hidden shadow-inner`}
                        >
                          <span className="absolute top-1.5 left-1.5 bg-black/40 text-[8px] font-extrabold px-1.5 py-0.5 rounded">
                            GIF
                          </span>
                          <div className={`text-4xl ${g.anim}`}>{g.icon}</div>
                          <div className="text-[11px] font-black tracking-wider mt-1 drop-shadow">
                            {g.sub}
                          </div>
                        </div>
                      );
                    })()
                  ) : m.type === 'location' ? (
                    <div className="w-52">
                      <div className="relative h-24 rounded-xl bg-slate-800 overflow-hidden border border-white/10 mb-1.5">
                        <svg
                          className="w-full h-full opacity-40"
                          viewBox="0 0 240 120"
                          preserveAspectRatio="none"
                        >
                          <path
                            d="M0 30 H240 M0 70 H240 M60 0 V120 M140 0 V120"
                            stroke="#94a3b8"
                            strokeWidth="1.5"
                          />
                          <path
                            d="M10 110 Q 100 50 230 15"
                            stroke="#38bdf8"
                            strokeWidth="3.5"
                            fill="none"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          {m.meta?.liveActive && (
                            <div className="w-8 h-8 rounded-full bg-emerald-500/40 radar-ring absolute" />
                          )}
                          <div
                            className={`w-3.5 h-3.5 rounded-full ${
                              m.meta?.liveActive ? 'bg-emerald-400' : 'bg-slate-400'
                            } border-2 border-white relative z-10`}
                          />
                        </div>
                        <span
                          className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            m.meta?.liveActive
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {m.meta?.liveActive ? '● LIVE GPS' : 'Lokasi Berakhir'}
                        </span>
                      </div>
                      <div className="text-xs font-bold leading-tight">{m.content}</div>
                      <div className="text-[10px] opacity-80 font-mono mt-0.5 tabular-nums">
                        {m.meta?.lat?.toFixed(4)}, {m.meta?.lng?.toFixed(4)} •{' '}
                        {m.meta?.duration || '15 mnt'}
                      </div>
                      {m.meta?.liveActive && isMe && (
                        <button
                          type="button"
                          onClick={() => onStopLiveLocation(m.id)}
                          className="mt-1.5 w-full py-1 rounded-lg bg-red-500/20 text-red-300 text-[10px] font-bold hover:bg-red-500/30"
                        >
                          Hentikan Berbagi Live
                        </button>
                      )}
                    </div>
                  ) : m.type === 'document' ? (
                    <div className="flex items-center gap-2.5 bg-black/20 p-2 rounded-xl min-w-[180px]">
                      <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center text-lg shrink-0">
                        📄
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">
                          {m.meta?.fileName || 'Dokumen.pdf'}
                        </div>
                        <div className="text-[10px] opacity-75">
                          {m.meta?.fileSize || '128 KB'} • Terenkripsi
                        </div>
                      </div>
                    </div>
                  ) : m.type === 'poll' ? (
                    (() => {
                      const opts = m.meta?.options || [];
                      const totalVotes = opts.reduce((acc, o) => acc + (o.votes || 0), 0);
                      return (
                        <div className="w-56">
                          <div className="text-xs font-bold mb-2 flex items-center gap-1.5">
                            <span>📊</span> {m.content}
                          </div>
                          <div className="space-y-1.5">
                            {opts.map((opt, idx) => {
                              const pct =
                                totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                              const votedByMe = opt.voters
                                ? opt.voters.includes(currentUserId)
                                : !!opt.myVote;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => onVotePoll(m.id, idx)}
                                  className={`w-full text-left bg-black/20 hover:bg-black/30 rounded-xl p-2 relative overflow-hidden border transition ${
                                    votedByMe ? 'border-emerald-400' : 'border-white/10'
                                  }`}
                                >
                                  <div
                                    className="absolute inset-y-0 left-0 bg-emerald-400/25 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <div className="relative z-10 flex items-center justify-between text-[11px] gap-2">
                                    <span className="font-semibold truncate">
                                      {votedByMe ? '✅ ' : ''}
                                      {opt.label}
                                    </span>
                                    <span className="font-mono text-[10px] opacity-80 shrink-0 tabular-nums">
                                      {opt.votes} ({pct}%)
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="text-[9px] opacity-70 mt-1.5 tabular-nums">
                            {totalVotes} suara • Ketuk untuk memilih
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                      {renderHighlightedText(m.content || '')}
                    </p>
                  )}

                  {/* Footer Meta */}
                  <div className="flex items-center justify-end gap-0.5 mt-1">
                    {m.starred && <span className="text-[9px] text-amber-300 mr-0.5">★</span>}
                    {m.expiresAt && (
                      <span className="text-[9px] text-amber-300 mr-1" title="Pesan sementara">
                        ⏱
                      </span>
                    )}
                    <span className="text-[9px] opacity-75 tabular-nums">
                      {formatTime(m.timestamp)}
                    </span>
                    {isMe && (
                      <span
                        className={`text-[10px] ml-1 ${
                          m.status === 'read' ? 'text-sky-300' : 'opacity-70'
                        }`}
                      >
                        {m.status === 'sent' ? '✓' : '✓✓'}
                      </span>
                    )}
                  </div>

                  {/* Quick Action Hover Button */}
                  <button
                    type="button"
                    onClick={() => onOpenMsgActions(m)}
                    className={`opacity-0 group-hover:opacity-100 absolute -top-2 ${
                      isMe ? '-left-6' : '-right-6'
                    } w-5 h-5 rounded-full bg-slate-800 text-slate-300 text-[10px] flex items-center justify-center transition`}
                    title="Opsi Pesan"
                  >
                    ⋯
                  </button>
                </div>
              </div>

              {/* Reactions */}
              {m.reactions && m.reactions.length > 0 && (
                <div
                  className={`flex gap-1 -mt-2 relative z-10 ${
                    isMe ? 'justify-end mr-1' : 'justify-start ml-1'
                  }`}
                >
                  <span className="vault-surface border px-1.5 py-0.5 rounded-full text-[11px] shadow">
                    {m.reactions.join(' ')}
                  </span>
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Reply Preview Bar */}
      {replyingTo && (
        <div className="vault-surface border-t px-3 py-2 flex items-center justify-between">
          <div className="border-l-4 border-emerald-500 pl-2.5 min-w-0">
            <div className="text-[11px] font-bold vault-accent-text">
              Membalas {replyingTo.senderName}
            </div>
            <div className="text-xs vault-text-muted truncate">{replyingTo.preview}</div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="vault-text-muted hover:text-white p-1 text-lg leading-none"
          >
            &times;
          </button>
        </div>
      )}

      {/* Once-View Draft Indicator */}
      {onceViewDraft && (
        <div className="bg-emerald-950/90 border-t border-emerald-700/50 px-3 py-1.5 flex items-center justify-between text-[11px] text-emerald-300">
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-full border border-emerald-400 flex items-center justify-center text-[9px] font-bold">
              1
            </span>
            <strong>Mode Sekali Lihat Aktif:</strong> Pesan/foto hancur setelah dibuka.
          </span>
          <button
            type="button"
            onClick={() => setOnceViewDraft(false)}
            className="text-emerald-200 underline text-[10px]"
          >
            Batal
          </button>
        </div>
      )}

      {/* Emoji / GIF / Attachment Drawers */}
      {activeDrawer && (
        <div className="vault-surface border-t max-h-64 overflow-y-auto no-scrollbar shrink-0">
          {activeDrawer === 'emoji' && (
            <div className="p-3">
              <div className="text-[10px] font-bold vault-text-muted uppercase mb-2">
                Emoticon &amp; Reaksi
              </div>
              <div className="grid grid-cols-8 gap-1.5 text-xl">
                {EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleInputChange(textInput + em)}
                    className="p-1.5 rounded-lg hover:bg-slate-800/50 active:scale-125 transition"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeDrawer === 'gif' && (
            <div className="p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold vault-text-muted uppercase">
                  GIF Animasi Ekspresif
                </span>
                <span className="text-[10px] vault-accent-text">Ketuk untuk kirim</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ANIMATED_GIFS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSendMessage({ type: 'gif', content: g.id });
                      setActiveDrawer(null);
                    }}
                    className={`h-20 rounded-xl bg-gradient-to-br ${g.bg} flex flex-col items-center justify-center relative overflow-hidden active:scale-95 transition shadow`}
                  >
                    <div className={`text-2xl ${g.anim}`}>{g.icon}</div>
                    <div className="text-[9px] font-black text-white mt-0.5">{g.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeDrawer === 'attach' && (
            <div className="p-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <button
                  type="button"
                  onClick={() => triggerImagePicker(false)}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-purple-600/20 border border-purple-500/40 text-purple-400 flex items-center justify-center group-active:scale-90 transition text-xl">
                    🖼️
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Gambar</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    canOnceView ? triggerImagePicker(true) : onFeatureLocked('onceView')
                  }
                  className="flex flex-col items-center gap-1.5 group relative"
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center group-active:scale-90 transition font-bold text-sm relative">
                    <span className="w-6 h-6 rounded-full border-2 border-dashed border-emerald-400 flex items-center justify-center">
                      1
                    </span>
                    {!canOnceView && (
                      <span className="absolute -top-1 -right-1 text-[8px] font-black bg-amber-500 text-slate-950 px-1 rounded">
                        PRO
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Foto 1x Lihat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawer(null);
                    if (canLiveLocation) onOpenLocationModal();
                    else onFeatureLocked('liveLocation');
                  }}
                  className="flex flex-col items-center gap-1.5 group relative"
                >
                  <div className="w-12 h-12 rounded-2xl bg-rose-600/20 border border-rose-500/40 text-rose-400 flex items-center justify-center group-active:scale-90 transition text-xl relative">
                    📍
                    {!canLiveLocation && (
                      <span className="absolute -top-1 -right-1 text-[8px] font-black bg-amber-500 text-slate-950 px-1 rounded">
                        PRO
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Lokasi Live</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawer(null);
                    docInputRef.current?.click();
                  }}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-amber-600/20 border border-amber-500/40 text-amber-400 flex items-center justify-center group-active:scale-90 transition text-xl">
                    📄
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Dokumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawer(null);
                    if (canPolls) onOpenPollModal();
                    else onFeatureLocked('polls');
                  }}
                  className="flex flex-col items-center gap-1.5 group relative"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-400 flex items-center justify-center group-active:scale-90 transition text-xl relative">
                    📊
                    {!canPolls && (
                      <span className="absolute -top-1 -right-1 text-[8px] font-black bg-amber-500 text-slate-950 px-1 rounded">
                        PRO
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Polling</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendSampleEncryptedPhoto}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-sky-600/20 border border-sky-500/40 text-sky-400 flex items-center justify-center group-active:scale-90 transition text-xl">
                    📷
                  </div>
                  <span className="text-[10px] vault-text-muted font-medium">Foto Cepat</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelected}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar"
        className="hidden"
        onChange={handleDocFileSelected}
      />

      {/* Voice Recording Bar vs Chat Input Bar */}
      {isRecording ? (
        <div className="vault-surface border-t px-3 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={cancelVoiceRecording}
            className="px-2.5 py-1.5 rounded-lg bg-red-500/20 text-red-400 text-xs font-semibold"
          >
            Batal
          </button>
          <div className="flex items-center gap-2 flex-1 justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <span className="text-xs font-mono font-bold tabular-nums">{recFormatted}</span>
            <div className="flex items-center gap-0.5 h-5 ml-1">
              {[0, 0.15, 0.3, 0.45, 0.6].map((delay, i) => (
                <span
                  key={i}
                  className={`w-1 ${i % 2 === 1 ? 'h-5' : i === 2 ? 'h-4' : 'h-3'} bg-emerald-400 rounded-full wave-bar`}
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={stopAndSendVoiceRecording}
            className="px-3.5 py-1.5 rounded-full vault-accent-bg font-bold text-xs flex items-center gap-1"
          >
            Kirim ➤
          </button>
        </div>
      ) : (
        <div className="vault-surface px-2.5 py-2 border-t flex items-end gap-1.5 shrink-0">
          <div className="flex-1 vault-surface-2 rounded-2xl px-2 py-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'emoji' ? null : 'emoji'))}
              className="p-1.5 vault-text-muted hover:text-emerald-400 transition"
              title="Emoticon"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" />
                <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                <line x1="9" x2="9.01" y1="9" y2="9" />
                <line x1="15" x2="15.01" y1="9" y2="9" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'gif' ? null : 'gif'))}
              className="px-1.5 py-0.5 rounded border border-slate-500 text-[9px] font-extrabold vault-text-muted hover:border-emerald-400 hover:text-emerald-400 transition"
              title="Kirim GIF"
            >
              GIF
            </button>

            <input
              type="text"
              value={textInput}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendText();
                }
              }}
              placeholder="Ketik pesan..."
              className="flex-1 bg-transparent text-xs placeholder-slate-400 px-1.5 py-1 focus:outline-none min-w-0"
            />

            <button
              type="button"
              onClick={() =>
                canOnceView ? setOnceViewDraft((prev) => !prev) : onFeatureLocked('onceView')
              }
              className={
                onceViewDraft
                  ? 'w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center text-[10px] font-extrabold transition shrink-0'
                  : 'w-6 h-6 rounded-full border border-dashed border-slate-400 vault-text-muted flex items-center justify-center text-[10px] font-bold hover:border-emerald-400 hover:text-emerald-400 transition shrink-0 relative'
              }
              title={
                canOnceView
                  ? 'Mode Sekali Lihat (Once View)'
                  : 'Mode Sekali Lihat (Khusus Paket Pro)'
              }
            >
              1
              {!canOnceView && (
                <span className="absolute -top-1.5 -right-1.5 w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer((d) => (d === 'attach' ? null : 'attach'))}
              className="p-1.5 vault-text-muted hover:text-emerald-400 transition"
              title="Lampiran: Gambar, Dokumen, Polling, Lokasi"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (textInput.trim()) handleSendText();
              else startVoiceRecording();
            }}
            className="w-10 h-10 rounded-full vault-accent-bg active:scale-90 flex items-center justify-center shadow-lg transition shrink-0"
            title={textInput.trim() ? 'Kirim Pesan' : 'Rekam Pesan Suara'}
          >
            {textInput.trim() ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.3} viewBox="0 0 24 24">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" x2="12" y1="19" y2="22" />
              </svg>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
