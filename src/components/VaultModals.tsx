import React, { useEffect, useRef, useState } from 'react';
import {
  ALL_NEWS_CATEGORIES,
  AVATAR_COLORS,
  GLOBAL_DIRECTORY_USERS,
  IDLE_LOCK_OPTIONS,
  NEWS_THEMES,
  STORY_GRADIENTS,
  VAULT_THEMES,
} from '../data/constants';
import type {
  ActiveCallState,
  AppSettings,
  ChatMessage,
  ChatThread,
  ColorMode,
  ConfirmDialogState,
  DirectoryUser,
  NewsThemeKey,
  NotifStyle,
  StoryItem,
  UserProfile,
  VaultThemeKey,
  WallpaperPattern,
} from '../types';
import { formatTime } from '../utils/helpers';

/* ========================================================================= */
/* 1. ONCE-VIEW SECURE VIEWER                                                */
/* ========================================================================= */
export const OnceViewModal: React.FC<{
  msg: ChatMessage | null;
  onCloseDestroy: () => void;
}> = ({ msg, onCloseDestroy }) => {
  if (!msg) return null;
  return (
    <div className="absolute inset-0 z-[80] bg-black flex flex-col text-white">
      <div className="px-4 py-3 bg-gradient-to-b from-black/90 to-transparent flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full border border-emerald-400 text-emerald-400 flex items-center justify-center text-xs font-bold">
            1
          </span>
          <div>
            <div className="text-xs font-bold">Mode Sekali Lihat</div>
            <div className="text-[10px] text-slate-400">
              Hancur otomatis saat ditutup • Anti-Simpan
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseDestroy}
          className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
        >
          Tutup &amp; Hapus
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        {msg.type === 'image' && msg.content ? (
          <img
            src={msg.content}
            alt="Foto Sekali Lihat"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[70vh] rounded-2xl object-contain shadow-2xl"
          />
        ) : (
          <div className="bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 max-w-xs shadow-2xl">
            <div className="text-3xl mb-3">🔐</div>
            <p className="text-base font-semibold text-white leading-relaxed">{msg.content}</p>
          </div>
        )}
      </div>
      <div className="p-4 text-center text-[10px] text-slate-500">
        🔒 Dilindungi Enkripsi End-to-End • Tidak disimpan di galeri perangkat
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 2. IMAGE LIGHTBOX                                                         */
/* ========================================================================= */
export const ImageLightboxModal: React.FC<{
  src: string | null;
  onClose: () => void;
}> = ({ src, onClose }) => {
  if (!src) return null;
  return (
    <div className="absolute inset-0 z-[80] bg-black/95 flex flex-col text-white">
      <div className="px-4 py-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-300">Pratinjau Gambar</span>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-lg"
        >
          &times;
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center p-4">
        <img
          src={src}
          alt="Preview"
          referrerPolicy="no-referrer"
          className="max-w-full max-h-full rounded-xl object-contain"
        />
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 3. LIVE LOCATION PICKER MODAL                                             */
/* ========================================================================= */
export const LiveLocationModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirmSend: (coords: { lat: number; lng: number; name: string }, duration: string) => void;
}> = ({ open, onClose, onConfirmSend }) => {
  const [duration, setDuration] = useState('15 menit');
  const [coords, setCoords] = useState({
    lat: -6.1862,
    lng: 106.8341,
    name: 'Jakarta Pusat, DKI Jakarta',
  });

  useEffect(() => {
    if (!open) return;
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            name: 'Lokasi GPS Anda Saat Ini',
          });
        },
        () => {
          // Keep Central Jakarta fallback
        }
      );
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[75] bg-slate-950/90 backdrop-blur flex items-end justify-center p-3">
      <div className="bg-[#111b21] border border-slate-700 w-full rounded-3xl p-4 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <span>📍</span> Bagikan Lokasi Real-Time
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl leading-none"
          >
            &times;
          </button>
        </div>

        <div className="relative h-40 rounded-2xl bg-slate-800 overflow-hidden border border-slate-700 mb-3">
          <svg className="w-full h-full opacity-40" viewBox="0 0 400 200" preserveAspectRatio="none">
            <path
              d="M0 40 H400 M0 100 H400 M0 160 H400 M80 0 V200 M190 0 V200 M310 0 V200"
              stroke="#64748b"
              strokeWidth="2"
            />
            <path d="M20 190 Q 150 90 380 20" stroke="#0ea5e9" strokeWidth="5" fill="none" opacity="0.6" />
            <path d="M0 130 L 400 70" stroke="#f59e0b" strokeWidth="4" fill="none" opacity="0.5" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative flex items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-emerald-500/40 radar-ring absolute" />
              <div className="w-4 h-4 rounded-full bg-emerald-400 border-2 border-white shadow-lg relative z-10" />
            </div>
          </div>
          <div className="absolute bottom-2 left-2 right-2 bg-slate-900/85 backdrop-blur px-3 py-1.5 rounded-xl text-[10px] text-slate-200 flex items-center justify-between">
            <span className="truncate">{coords.name}</span>
            <span className="font-mono text-emerald-400 tabular-nums shrink-0 ml-2">
              {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
            </span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 mb-2 font-medium">Durasi Berbagi Live GPS:</div>
        <div className="grid grid-cols-3 gap-2 mb-4">
          {['15 menit', '1 jam', '8 jam'].map((dur) => (
            <button
              key={dur}
              type="button"
              onClick={() => setDuration(dur)}
              className={`py-2 rounded-xl text-xs transition ${
                duration === dur
                  ? 'bg-emerald-600 text-white font-bold'
                  : 'bg-slate-800 text-slate-300 font-semibold'
              }`}
            >
              {dur}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onConfirmSend(coords, duration)}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg"
        >
          Kirim Lokasi Real-Time Sekarang
        </button>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 4. VOICE & VIDEO CALL FULL-SCREEN OVERLAY                                 */
/* ========================================================================= */
export const CallOverlayModal: React.FC<{
  call: ActiveCallState;
  peerChat: ChatThread | null;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onToggleVideo: () => void;
  onDisguiseCall: () => void;
  onEndCall: () => void;
}> = ({
  call,
  peerChat,
  onToggleMute,
  onToggleSpeaker,
  onToggleVideo,
  onDisguiseCall,
  onEndCall,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [hasCameraStream, setHasCameraStream] = useState(false);

  useEffect(() => {
    let active = true;
    const startCamera = async () => {
      if (!call.active || call.type !== 'video') {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        setHasCameraStream(false);
        return;
      }
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user' },
            audio: false,
          });
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
          setHasCameraStream(true);
        }
      } catch {
        setHasCameraStream(false);
      }
    };
    startCamera();
    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [call.active, call.type]);

  if (!call.active || call.disguised) return null;

  const formattedTime = `${String(Math.floor(call.seconds / 60)).padStart(2, '0')}:${String(
    call.seconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className="absolute inset-0 z-[85] bg-gradient-to-b from-slate-900 via-[#0d1f22] to-slate-950 text-white flex flex-col justify-between p-6 overflow-hidden">
      {/* Video Background Stage */}
      {call.type === 'video' && (
        <div className="absolute inset-0 z-0">
          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-teal-950 to-slate-900 flex flex-col items-center justify-center">
            <div className="w-28 h-28 rounded-full bg-emerald-600/30 border-2 border-emerald-400/50 flex items-center justify-center text-4xl font-bold anim-float">
              {peerChat?.avatar || 'R'}
            </div>
            <span className="mt-3 text-xs text-emerald-300/80 bg-black/30 px-3 py-1 rounded-full">
              Video Terenkripsi HD • {call.connected ? formattedTime : 'Menghubungkan...'}
            </span>
          </div>

          {/* Local Camera PiP */}
          <div className="absolute top-16 right-4 w-24 h-36 rounded-2xl bg-slate-900 border-2 border-white/20 overflow-hidden shadow-2xl flex items-center justify-center">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${hasCameraStream ? '' : 'hidden'}`}
            />
            {!hasCameraStream && (
              <div className="text-center p-2">
                <div className="text-2xl">👤</div>
                <div className="text-[9px] text-slate-400 mt-1">Kamera Anda</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Call Header */}
      <div className="relative z-10 flex items-center justify-between pt-2">
        <div className="flex items-center gap-1.5 bg-black/35 backdrop-blur px-3 py-1 rounded-full text-[10px] text-emerald-300 font-semibold">
          <span>🔒</span> Terenkripsi E2EE
        </div>
        <button
          type="button"
          onClick={onDisguiseCall}
          className="px-3 py-1.5 rounded-full bg-red-600/90 hover:bg-red-600 text-[11px] font-bold flex items-center gap-1 shadow"
        >
          <span>📰</span> Samarkan
        </button>
      </div>

      {/* Voice Caller Center Info */}
      <div
        className={`relative z-10 flex flex-col items-center text-center my-auto ${
          call.type === 'video' ? 'opacity-0 pointer-events-none' : ''
        }`}
      >
        <div className="relative mb-5">
          <div className="w-28 h-28 rounded-full bg-emerald-500/20 radar-ring absolute inset-0" />
          <div className="w-28 h-28 rounded-full bg-emerald-600 text-white text-4xl font-bold flex items-center justify-center relative z-10 shadow-2xl border-4 border-emerald-400/30">
            {peerChat?.avatar || 'R'}
          </div>
        </div>
        <h3 className="text-2xl font-bold tracking-tight">{peerChat?.name || 'Kontak'}</h3>
        <p className="text-sm text-emerald-400 mt-1 font-medium tabular-nums">
          {call.connected
            ? formattedTime
            : call.type === 'video'
            ? 'Memulai Video Call...'
            : 'Memanggil Voice Call...'}
        </p>
      </div>

      {/* Call Controls */}
      <div className="relative z-10 bg-black/45 backdrop-blur-md border border-white/10 rounded-3xl p-4 flex items-center justify-around">
        <button
          type="button"
          onClick={onToggleMute}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            call.muted ? 'bg-white text-slate-950' : 'bg-white/10 hover:bg-white/20'
          }`}
          title="Bisukan"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onToggleSpeaker}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            call.speaker ? 'bg-white text-slate-950' : 'bg-white/10 hover:bg-white/20'
          }`}
          title="Speaker"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            call.type === 'video' ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 hover:bg-white/20'
          }`}
          title="Kamera"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path d="m22 8-6 4 6 4V8Z" />
            <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onEndCall}
          className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-500 active:scale-90 flex items-center justify-center shadow-lg shadow-red-600/40 transition"
          title="Akhiri Panggilan"
        >
          <svg className="w-6 h-6 rotate-[135deg]" fill="currentColor" viewBox="0 0 24 24">
            <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
          </svg>
        </button>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 5. EDIT PROFILE MODAL                                                     */
/* ========================================================================= */
export const EditProfileModal: React.FC<{
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onSave: (updated: Partial<UserProfile>) => void;
}> = ({ open, user, onClose, onSave }) => {
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio);
  const [identifier, setIdentifier] = useState(user.identifier);
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || 'bg-emerald-600');
  const [avatarPhoto, setAvatarPhoto] = useState<string | null>(user.avatarPhoto);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setName(user.name);
      setUsername(user.username);
      setBio(user.bio);
      setIdentifier(user.identifier);
      setAvatarColor(user.avatarColor || 'bg-emerald-600');
      setAvatarPhoto(user.avatarPhoto);
    }
  }, [open, user]);

  if (!open) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') setAvatarPhoto(ev.target.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onSave({
      name: cleanName,
      bio: bio.trim() || 'Tersedia',
      identifier: identifier.trim(),
      avatarColor,
      avatarPhoto,
    });
  };

  return (
    <div className="absolute inset-0 z-[78] bg-slate-950/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full max-h-[88%] overflow-y-auto no-scrollbar rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <span>👤</span> Edit Profil Pengguna
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="flex flex-col items-center gap-2.5 pb-2">
            <div
              className={`w-20 h-20 rounded-full ${avatarColor} text-white font-bold text-3xl flex items-center justify-center overflow-hidden shadow-lg border-2 border-white/20`}
            >
              {avatarPhoto ? (
                <img src={avatarPhoto} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                (name.trim()[0] || 'U').toUpperCase()
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-semibold"
              >
                📷 Upload Foto
              </button>
              <button
                type="button"
                onClick={() => setAvatarPhoto(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
              >
                Gunakan Inisial
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoUpload}
            />
            <div className="flex gap-2 mt-1">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setAvatarColor(c);
                    setAvatarPhoto(null);
                  }}
                  className={`w-6 h-6 rounded-full ${c} border-2 transition ${
                    avatarColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Nama Tampilan</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-slate-400 font-semibold">
                Username Unik (Permanen)
              </label>
              <span className="text-[10px] text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded font-semibold">
                🔒 Tidak dapat diubah
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-slate-500 font-bold">@</span>
              <input
                type="text"
                value={username}
                readOnly
                disabled
                className="w-full bg-slate-900/90 border border-slate-700 rounded-xl pl-8 pr-3.5 py-2.5 text-slate-400 font-mono cursor-not-allowed"
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Username didaftarkan saat pembuatan akun agar mudah dicari dan tidak bisa diedit.
            </p>
          </div>
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Bio / Status</label>
            <input
              type="text"
              maxLength={80}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tersedia • Enkripsi aktif"
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1 font-semibold">Email / Nomor HP</label>
            <input
              required
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg transition"
          >
            Simpan Perubahan Profil
          </button>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 6. GLOBAL USER SEARCH & MANUAL CONTACT MODAL                              */
/* ========================================================================= */
export const UserSearchModal: React.FC<{
  open: boolean;
  currentUsername: string;
  onlinePeers: DirectoryUser[];
  directoryUsers: DirectoryUser[];
  onClose: () => void;
  onCopyMyId: () => void;
  onStartChatWithUser: (dirUser: DirectoryUser) => void;
  onAddManualContact: (name: string, phone: string, isGroup: boolean) => void;
}> = ({
  open,
  currentUsername,
  onlinePeers,
  directoryUsers,
  onClose,
  onCopyMyId,
  onStartChatWithUser,
  onAddManualContact,
}) => {
  const [query, setQuery] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualGroup, setManualGroup] = useState(false);

  if (!open) return null;

  // Merge live WebSocket peers + registered server users + static directory (excluding self)
  const mergedDirectory: DirectoryUser[] = [];
  const seen = new Set<string>();
  onlinePeers.forEach((p) => {
    if (p.username !== currentUsername && !seen.has(p.username)) {
      seen.add(p.username);
      mergedDirectory.push(p);
    }
  });
  directoryUsers.forEach((u) => {
    if (u.username !== currentUsername && !seen.has(u.username)) {
      seen.add(u.username);
      mergedDirectory.push(u);
    }
  });
  GLOBAL_DIRECTORY_USERS.forEach((u) => {
    if (u.username !== currentUsername && !seen.has(u.username)) {
      seen.add(u.username);
      mergedDirectory.push(u);
    }
  });

  const q = query.trim().toLowerCase();
  const matches = mergedDirectory.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q)
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    onAddManualContact(manualName.trim(), manualPhone.trim(), manualGroup);
    setManualName('');
    setManualPhone('');
    setManualGroup(false);
    setManualOpen(false);
  };

  return (
    <div className="absolute inset-0 z-[77] bg-slate-950/90 backdrop-blur flex flex-col text-white">
      <div className="bg-[#111b21] px-4 py-3 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-slate-800 text-slate-300"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <div>
            <h3 className="font-bold text-sm">Pencarian User &amp; Kontak</h3>
            <p className="text-[10px] text-slate-400">
              Temukan pengguna via @username, nama, atau no HP
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCopyMyId}
          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 text-[10px] font-bold"
        >
          Salin ID Saya
        </button>
      </div>

      <div className="p-3 bg-[#0b141a] border-b border-slate-800 shrink-0 space-y-2.5">
        <div className="relative">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik @username, nama, atau 0812..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#1f2c34] text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>

        <div className="bg-[#18242b] border border-slate-700/80 rounded-xl px-3 py-2 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base">🆔</span>
            <div className="truncate">
              <span className="text-slate-400">ID Anda: </span>
              <strong className="text-emerald-400">@{currentUsername}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="text-sky-400 font-bold text-[10px] hover:underline shrink-0"
          >
            + Tambah Manual
          </button>
        </div>

        {manualOpen && (
          <form
            onSubmit={handleManualSubmit}
            className="bg-slate-900 border border-slate-700 rounded-xl p-3 space-y-2"
          >
            <div className="text-[11px] font-bold text-white">Buat Kontak / Grup Manual</div>
            <input
              required
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Nama kontak atau nama grup..."
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="@username / No HP"
                className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
              />
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 px-2">
                <input
                  type="checkbox"
                  checked={manualGroup}
                  onChange={(e) => setManualGroup(e.target.checked)}
                  className="accent-emerald-500"
                />
                Grup
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              Tambahkan &amp; Chat
            </button>
          </form>
        )}
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2 bg-[#0b141a]">
        {matches.length === 0 ? (
          <div className="text-center py-10 px-4">
            <div className="text-3xl mb-2">🔍</div>
            <div className="text-xs font-bold text-slate-300">
              User &ldquo;{query}&rdquo; tidak ditemukan di direktori
            </div>
            <p className="text-[11px] text-slate-400 mt-1 mb-3">
              Anda bisa menambahkan kontak secara manual.
            </p>
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              + Tambah Manual
            </button>
          </div>
        ) : (
          <>
            <div className="text-[10px] font-bold text-slate-400 uppercase px-1 mb-1">
              Direktori Pengguna Terenkripsi ({matches.length})
            </div>
            {matches.map((u) => (
              <div
                key={u.id}
                className="bg-[#111b21] border border-slate-800 rounded-2xl p-3 flex items-center gap-3"
              >
                <div
                  className={`w-11 h-11 rounded-full ${u.color} text-white font-bold text-base flex items-center justify-center shrink-0 relative`}
                >
                  {u.name[0]}
                  {u.online && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#111b21] absolute bottom-0 right-0" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-xs text-white truncate">{u.name}</span>
                    {u.verified && (
                      <span className="text-[10px] text-sky-400" title="Terverifikasi">
                        ✓
                      </span>
                    )}
                    {u.isLivePeer && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                        LIVE
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-emerald-400 font-medium">
                    @{u.username} • {u.phone}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">{u.bio}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartChatWithUser(u)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0 active:scale-95 transition"
                >
                  Chat
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 7. NEWS SETTINGS & CAMOUFLAGE MODAL                                       */
/* ========================================================================= */
export const NewsSettingsModal: React.FC<{
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (patch: Partial<AppSettings>) => void;
}> = ({ open, settings, onClose, onSave }) => {
  const [portalName, setPortalName] = useState(settings.portalName);
  const [notifStyle, setNotifStyle] = useState<NotifStyle>(settings.notifStyle);
  const [activeCategories, setActiveCategories] = useState<string[]>(settings.activeCategories);
  const [showMicrodot, setShowMicrodot] = useState(settings.showMicrodot);
  const [gestures, setGestures] = useState(settings.gestures);

  useEffect(() => {
    if (open) {
      setPortalName(settings.portalName);
      setNotifStyle(settings.notifStyle);
      setActiveCategories(settings.activeCategories);
      setShowMicrodot(settings.showMicrodot);
      setGestures(settings.gestures);
    }
  }, [open, settings]);

  if (!open) return null;

  const toggleCat = (cat: string) => {
    setActiveCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSave = () => {
    const safeGestures = { ...gestures };
    if (
      !safeGestures.tripleTap &&
      !safeGestures.longPress &&
      !safeGestures.searchPin &&
      !safeGestures.doubleDate
    ) {
      safeGestures.tripleTap = true;
    }
    onSave({
      portalName: portalName.trim() || 'MetroBerita',
      notifStyle,
      activeCategories: activeCategories.length ? activeCategories : ['Nasional', 'Ekonomi'],
      showMicrodot,
      gestures: safeGestures,
    });
  };

  return (
    <div className="absolute inset-0 z-[78] bg-slate-950/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full max-h-[88%] overflow-y-auto no-scrollbar rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <span>📰</span> Pengaturan Berita &amp; Kamuflase
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1.5 font-semibold">
              Nama Portal Berita Kamuflase
            </label>
            <div className="grid grid-cols-2 gap-2 mb-2">
              {['MetroBerita', 'WartaNusantara', 'JurnalEkonomi', 'InfoTekno'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPortalName(preset)}
                  className={`py-2 px-2.5 rounded-xl border text-left font-bold transition ${
                    portalName === preset
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-800 border-slate-600 text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={portalName}
              onChange={(e) => setPortalName(e.target.value)}
              placeholder="Atau ketik nama portal kustom..."
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5 font-semibold">
              Gaya Push Notifikasi Kamuflase
            </label>
            <select
              value={notifStyle}
              onChange={(e) => setNotifStyle(e.target.value as NotifStyle)}
              className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2.5 text-white focus:outline-none"
            >
              <option value="mixed">Acak (Berita Utama Campuran)</option>
              <option value="economy">Fokus Ekonomi &amp; IHSG</option>
              <option value="weather">Fokus Info Cuaca BMKG</option>
              <option value="tech">Fokus Pembaruan Teknologi</option>
              <option value="traffic">Fokus Info Lalu Lintas</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1.5 font-semibold">
              Kategori Berita Ditampilkan
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_NEWS_CATEGORIES.map((cat) => {
                const checked = activeCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className={`px-3 py-1.5 rounded-xl border cursor-pointer flex items-center gap-1.5 font-semibold ${
                      checked
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-800 border-slate-600 text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCat(cat)}
                      className="accent-emerald-500"
                    />
                    <span>{cat}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-800/70 p-3 rounded-2xl border border-slate-700 space-y-2">
            <div className="font-bold text-emerald-400 text-[11px] uppercase">
              Kustomisasi Gesture Rahasia
            </div>
            <label className="flex items-center justify-between">
              <span>Ketuk 3x cepat logo berita</span>
              <input
                type="checkbox"
                checked={gestures.tripleTap}
                onChange={(e) => setGestures({ ...gestures, tripleTap: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Tahan 1.2 dtk banner BREAKING</span>
              <input
                type="checkbox"
                checked={gestures.longPress}
                onChange={(e) => setGestures({ ...gestures, longPress: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Ketik PIN di kolom pencarian berita</span>
              <input
                type="checkbox"
                checked={gestures.searchPin}
                onChange={(e) => setGestures({ ...gestures, searchPin: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between">
              <span>Ketuk 2x tanggal di header berita</span>
              <input
                type="checkbox"
                checked={gestures.doubleDate}
                onChange={(e) => setGestures({ ...gestures, doubleDate: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
          </div>

          <label className="flex items-center justify-between bg-slate-800/70 p-3 rounded-2xl border border-slate-700">
            <div>
              <div className="font-bold text-white">Titik Mikro Pesan Baru</div>
              <div className="text-[10px] text-slate-400">
                Titik kecil di sudut logo saat ada chat belum dibaca
              </div>
            </div>
            <input
              type="checkbox"
              checked={showMicrodot}
              onChange={(e) => setShowMicrodot(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <button
            type="button"
            onClick={handleSave}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg"
          >
            Simpan Pengaturan Berita
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 8. THEME TEMPLATE & WALLPAPER MODAL                                       */
/* ========================================================================= */
export const ThemeTemplateModal: React.FC<{
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSetColorMode: (mode: ColorMode) => void;
  onSelectNewsTheme: (key: NewsThemeKey) => void;
  onSelectVaultTheme: (key: VaultThemeKey) => void;
  onSelectWallpaper: (pattern: WallpaperPattern) => void;
}> = ({
  open,
  settings,
  onClose,
  onSetColorMode,
  onSelectNewsTheme,
  onSelectVaultTheme,
  onSelectWallpaper,
}) => {
  if (!open) return null;
  const isDark = settings.colorMode === 'dark';

  return (
    <div className="absolute inset-0 z-[78] bg-slate-950/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full max-h-[88%] overflow-y-auto no-scrollbar rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <span>🎨</span> Warna Template &amp; Tema
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>

        <div className="space-y-5 text-xs">
          <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-3 flex items-center justify-between">
            <div>
              <div className="font-bold text-white">Mode Gelap / Terang</div>
              <div className="text-[10px] text-slate-400">
                Berlaku untuk portal berita &amp; ruang chat
              </div>
            </div>
            <div className="grid grid-cols-2 bg-slate-900 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => onSetColorMode('light')}
                className={`px-2.5 py-1 rounded-lg text-[11px] ${
                  !isDark ? 'font-bold bg-emerald-500 text-slate-950' : 'font-semibold text-slate-400'
                }`}
              >
                ☀️ Terang
              </button>
              <button
                type="button"
                onClick={() => onSetColorMode('dark')}
                className={`px-2.5 py-1 rounded-lg text-[11px] ${
                  isDark ? 'font-bold bg-emerald-500 text-slate-950' : 'font-semibold text-slate-400'
                }`}
              >
                🌙 Gelap
              </button>
            </div>
          </div>

          <div>
            <div className="font-bold text-slate-300 mb-2">1. Warna Template Portal Berita</div>
            <div className="grid grid-cols-5 gap-2">
              {(Object.entries(NEWS_THEMES) as [NewsThemeKey, (typeof NEWS_THEMES)[NewsThemeKey]][]).map(
                ([key, t]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectNewsTheme(key)}
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition ${
                      settings.newsTheme === key
                        ? 'border-white bg-slate-800'
                        : 'border-slate-700 bg-slate-900/60'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full shadow" style={{ background: t.swatch }} />
                    <span className="text-[10px] font-semibold">{t.label}</span>
                  </button>
                )
              )}
            </div>
          </div>

          <div>
            <div className="font-bold text-slate-300 mb-2">2. Warna Template Ruang Chat</div>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                Object.entries(VAULT_THEMES) as [
                  VaultThemeKey,
                  (typeof VAULT_THEMES)[VaultThemeKey],
                ][]
              ).map(([key, t]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectVaultTheme(key)}
                  className={`p-2.5 rounded-2xl border text-left transition ${
                    settings.vaultTheme === key
                      ? 'border-emerald-400 bg-slate-800'
                      : 'border-slate-700 bg-slate-900/70'
                  }`}
                >
                  <div className="flex gap-1.5 mb-1.5">
                    {t.preview.map((col, idx) => (
                      <span
                        key={idx}
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ background: col }}
                      />
                    ))}
                  </div>
                  <div className="font-bold text-xs text-white">{t.name}</div>
                  <div className="text-[10px] text-slate-400">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-bold text-slate-300 mb-2">3. Corak Wallpaper Chat</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['dots', 'Titik Halus'],
                  ['lines', 'Diagonal'],
                  ['plain', 'Polos'],
                ] as [WallpaperPattern, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectWallpaper(key)}
                  className={`py-2 rounded-xl border ${
                    settings.wallpaper === key
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                      : 'bg-slate-800 border-slate-600 text-slate-300 font-semibold'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
          >
            Selesai &amp; Terapkan
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 9. VAULT SETTINGS (EDIT PIN, DECOY, BIOMETRICS, BACKUP, PANIC WIPE)       */
/* ========================================================================= */
export const VaultSettingsModal: React.FC<{
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onOpenShortcut: (target: 'profile' | 'news' | 'theme') => void;
  onChangeMainPin: (oldPin: string, newPin: string) => boolean;
  onSaveDecoyPin: (pin: string) => void;
  onUpdateSecuritySettings: (patch: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onConfirmPanicWipe: () => void;
  onTestDisguisedPush: () => void;
}> = ({
  open,
  settings,
  onClose,
  onOpenShortcut,
  onChangeMainPin,
  onSaveDecoyPin,
  onUpdateSecuritySettings,
  onExportBackup,
  onConfirmPanicWipe,
  onTestDisguisedPush,
}) => {
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [decoyPinInput, setDecoyPinInput] = useState(settings.decoyPin || '0000');

  useEffect(() => {
    if (open) {
      setOldPin('');
      setNewPin('');
      setDecoyPinInput(settings.decoyPin || '0000');
    }
  }, [open, settings.decoyPin]);

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[75] bg-slate-950/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full max-h-[88%] overflow-y-auto no-scrollbar rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-base flex items-center gap-2">
            <span>⚙️</span> Pengaturan Privasi &amp; PIN
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Quick Shortcuts */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onOpenShortcut('profile')}
              className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1 border border-slate-700"
            >
              <span className="text-lg">👤</span>
              <span className="text-[10px] font-bold">Edit Profil</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShortcut('news')}
              className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1 border border-slate-700"
            >
              <span className="text-lg">📰</span>
              <span className="text-[10px] font-bold">Atur Berita</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenShortcut('theme')}
              className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1 border border-slate-700"
            >
              <span className="text-lg">🎨</span>
              <span className="text-[10px] font-bold">Warna Tema</span>
            </button>
          </div>

          {/* Edit Primary PIN */}
          <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700 space-y-2">
            <div className="font-bold text-emerald-400 flex items-center justify-between">
              <span>🔐 Edit PIN Utama (4 Digit)</span>
              <span className="text-[10px] bg-emerald-500/20 px-2 py-0.5 rounded">Aktif</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="PIN Lama"
                className="bg-slate-900 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="PIN Baru"
                className="bg-slate-900 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (onChangeMainPin(oldPin, newPin)) {
                  setOldPin('');
                  setNewPin('');
                }
              }}
              className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl"
            >
              Simpan PIN Utama
            </button>
          </div>

          {/* Decoy Mode */}
          <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-amber-300">🎭 Mode PIN Pengalih (Decoy)</div>
                <div className="text-[10px] text-slate-400">
                  PIN palsu membuka chat samaran jika dipaksa buka
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.decoyEnabled}
                onChange={(e) => onUpdateSecuritySettings({ decoyEnabled: e.target.checked })}
                className="w-4 h-4 accent-amber-400"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={decoyPinInput}
                onChange={(e) => setDecoyPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="PIN Decoy (4 angka)"
                className="flex-1 bg-slate-900 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
              <button
                type="button"
                onClick={() => onSaveDecoyPin(decoyPinInput)}
                className="px-4 py-2 bg-amber-500 text-slate-950 font-bold rounded-xl"
              >
                Simpan
              </button>
            </div>
          </div>

          {/* Security Toggles */}
          <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700 space-y-2.5">
            <label className="flex items-center justify-between">
              <div>
                <div className="font-bold text-white">🪪 Kunci Biometrik (Face ID)</div>
                <div className="text-[10px] text-slate-400">
                  Aktifkan tombol buka biometrik di layar PIN
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.biometricEnabled}
                onChange={(e) => onUpdateSecuritySettings({ biometricEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between">
              <div>
                <div className="font-bold text-white">Kunci Otomatis Pindah Tab</div>
                <div className="text-[10px] text-slate-400">
                  Langsung kembali ke berita jika keluar layar
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoLockOnBlur}
                onChange={(e) => onUpdateSecuritySettings({ autoLockOnBlur: e.target.checked })}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <div className="pt-1.5 border-t border-slate-700/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">⏱️ Auto-Lock Tidak Aktif</div>
                  <div className="text-[10px] text-slate-400">
                    Kunci otomatis ke berita jika lupa menutup (mulai 5 detik)
                  </div>
                </div>
                <select
                  value={String(settings.idleLockSeconds || 0)}
                  onChange={(e) =>
                    onUpdateSecuritySettings({ idleLockSeconds: parseInt(e.target.value, 10) || 0 })
                  }
                  className="bg-slate-900 border border-slate-600 rounded-lg px-2 py-1.5 text-[11px] text-white shrink-0"
                >
                  {IDLE_LOCK_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[0, 5, 15, 30, 60, 300].map((sec) => {
                  const active = (settings.idleLockSeconds || 0) === sec;
                  const opt = IDLE_LOCK_OPTIONS.find((o) => o.value === sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSecuritySettings({ idleLockSeconds: sec })}
                      className={`py-1 rounded-lg text-[10px] font-bold border transition ${
                        active
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-slate-900/90 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {opt?.shortLabel || `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Backup & Panic Wipe */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="py-2.5 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-300 font-bold"
            >
              💾 Ekspor Backup
            </button>
            <button
              type="button"
              onClick={onConfirmPanicWipe}
              className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-400 font-bold"
            >
              ☢️ Hapus Semua Chat
            </button>
          </div>

          <button
            type="button"
            onClick={onTestDisguisedPush}
            className="w-full py-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold"
          >
            🔔 Keluar &amp; Tes Notifikasi Kamuflase (3 dtk)
          </button>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 10. STORY VIEWER & CREATOR                                                */
/* ========================================================================= */
export const StoryViewerModal: React.FC<{
  story: StoryItem | null;
  onClose: () => void;
}> = ({ story, onClose }) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!story) return;
    setProgress(0);
    const t1 = window.setTimeout(() => setProgress(100), 40);
    const t2 = window.setTimeout(onClose, 4600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [story, onClose]);

  if (!story) return null;

  return (
    <div
      className={`absolute inset-0 z-[82] bg-gradient-to-br ${story.bg} flex flex-col text-white`}
    >
      <div className="p-3 flex flex-col gap-2 z-10">
        <div className="w-full h-1 bg-white/25 rounded-full overflow-hidden">
          <div
            className="h-full bg-white"
            style={{
              width: `${progress}%`,
              transition: progress === 100 ? 'width 4.5s linear' : 'none',
            }}
          />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
              {story.avatar}
            </div>
            <div>
              <div className="text-xs font-bold leading-tight">{story.name}</div>
              <div className="text-[10px] text-white/75">{story.time} • 🔒 E2EE</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/35 hover:bg-black/55 flex items-center justify-center text-lg leading-none"
          >
            &times;
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
        {story.image && (
          <img
            src={story.image}
            alt="Story"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[55vh] rounded-2xl object-contain shadow-2xl border border-white/15"
          />
        )}
        <p className="text-xl font-bold leading-relaxed drop-shadow-md">{story.text}</p>
      </div>

      <div className="p-4 text-center text-[10px] text-white/70">
        Status terenkripsi otomatis hilang dalam 24 jam
      </div>
    </div>
  );
};

export const StoryCreateModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onPublish: (text: string, image: string | null, bg: string) => void;
}> = ({ open, onClose, onPublish }) => {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [bg, setBg] = useState(STORY_GRADIENTS[0]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') setPhoto(ev.target.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onPublish(text.trim(), photo, bg);
    setText('');
    setPhoto(null);
  };

  return (
    <div className="absolute inset-0 z-[80] bg-slate-950/90 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm">✨ Buat Status Privat (24 Jam)</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          {photo && (
            <div className="relative">
              <img
                src={photo}
                alt="Draft Story"
                className="w-full max-h-40 object-cover rounded-2xl border border-slate-600"
              />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 text-white text-xs font-bold"
              >
                &times;
              </button>
            </div>
          )}
          <textarea
            required
            rows={3}
            maxLength={160}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Tulis status atau keterangan foto terenkripsi..."
            className="w-full bg-slate-800 border border-slate-600 rounded-2xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-600 text-[11px] font-semibold text-emerald-400"
            >
              🖼️ Lampirkan Foto
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhoto}
            />
            <div className="flex gap-2 justify-center">
              {STORY_GRADIENTS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setBg(g)}
                  className={`w-7 h-7 rounded-full bg-gradient-to-br ${g} border-2 ${
                    bg === g ? 'border-white scale-110' : 'border-transparent'
                  }`}
                />
              ))}
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
          >
            Terbitkan Status
          </button>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 11. POLL CREATOR MODAL                                                    */
/* ========================================================================= */
export const PollCreateModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSubmitPoll: (question: string, options: string[]) => void;
}> = ({ open, onClose, onSubmitPoll }) => {
  const [question, setQuestion] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = [opt1.trim(), opt2.trim(), opt3.trim()].filter(Boolean);
    if (!question.trim() || opts.length < 2) return;
    onSubmitPoll(question.trim(), opts);
    setQuestion('');
    setOpt1('');
    setOpt2('');
    setOpt3('');
  };

  return (
    <div className="absolute inset-0 z-[78] bg-slate-950/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-[#111b21] border border-slate-700 w-full rounded-3xl p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm">📊 Buat Polling Interaktif</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
            &times;
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          <input
            required
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Pertanyaan polling..."
            className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2.5 text-white focus:outline-none"
          />
          <input
            required
            type="text"
            value={opt1}
            onChange={(e) => setOpt1(e.target.value)}
            placeholder="Opsi 1 (misal: Jam 19.00)"
            className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none"
          />
          <input
            required
            type="text"
            value={opt2}
            onChange={(e) => setOpt2(e.target.value)}
            placeholder="Opsi 2 (misal: Jam 20.30)"
            className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none"
          />
          <input
            type="text"
            value={opt3}
            onChange={(e) => setOpt3(e.target.value)}
            placeholder="Opsi 3 (opsional)"
            className="w-full bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-white focus:outline-none"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold mt-2"
          >
            Kirim Polling ke Chat
          </button>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 12. STARRED MESSAGES MODAL                                                */
/* ========================================================================= */
export const StarredMessagesModal: React.FC<{
  open: boolean;
  chats: ChatThread[];
  onClose: () => void;
  onJumpToChat: (chatId: string) => void;
}> = ({ open, chats, onClose, onJumpToChat }) => {
  if (!open) return null;

  const starredItems: { chat: ChatThread; msg: ChatMessage }[] = [];
  chats.forEach((c) => {
    c.messages.forEach((m) => {
      if (m.starred) starredItems.push({ chat: c, msg: m });
    });
  });

  return (
    <div className="absolute inset-0 z-[77] bg-slate-950/90 backdrop-blur flex flex-col text-white">
      <div className="bg-[#111b21] px-4 py-3 border-b border-slate-800 flex items-center justify-between shrink-0">
        <h3 className="font-bold text-sm flex items-center gap-2">
          <span>⭐</span> Pesan Berbintang
        </h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-xl">
          &times;
        </button>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-2.5 bg-[#0b141a]">
        {starredItems.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-400">
            Belum ada pesan berbintang.
            <br />
            Ketuk 2x pesan di chat untuk membintangi.
          </div>
        ) : (
          starredItems.map(({ chat, msg }) => (
            <div
              key={`${chat.id}_${msg.id}`}
              onClick={() => onJumpToChat(chat.id)}
              className="bg-[#111b21] border border-slate-800 rounded-2xl p-3 cursor-pointer hover:bg-slate-800/70 transition"
            >
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="font-bold text-emerald-400">{chat.name}</span>
                <span className="text-slate-400 tabular-nums">{formatTime(msg.timestamp)} ★</span>
              </div>
              <p className="text-xs text-slate-200 line-clamp-3">
                {msg.type === 'text' ? msg.content : `[${msg.type.toUpperCase()}]`}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 13. CHAT ROW OPTIONS MODAL (PIN / MUTE / ARCHIVE / DELETE)                */
/* ========================================================================= */
export const ChatRowOptionsModal: React.FC<{
  chat: ChatThread | null;
  onClose: () => void;
  onPin: () => void;
  onMute: () => void;
  onArchive: () => void;
  onDelete: () => void;
}> = ({ chat, onClose, onPin, onMute, onArchive, onDelete }) => {
  if (!chat) return null;
  return (
    <div
      className="absolute inset-0 z-[76] bg-black/60 flex items-center justify-center p-6"
      onClick={onClose}
    >
      <div
        className="bg-[#18242b] border border-slate-700 rounded-2xl p-3 w-64 text-white shadow-2xl space-y-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-1.5 text-xs font-bold text-emerald-400 border-b border-slate-700 mb-1 truncate">
          {chat.name}
        </div>
        <button
          type="button"
          onClick={onPin}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs flex items-center gap-2"
        >
          📌 {chat.pinned ? 'Lepas Pin' : 'Sematkan Obrolan'}
        </button>
        <button
          type="button"
          onClick={onMute}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs flex items-center gap-2"
        >
          🔕 {chat.muted ? 'Bunyikan Notifikasi' : 'Bisukan Notifikasi'}
        </button>
        <button
          type="button"
          onClick={onArchive}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs flex items-center gap-2"
        >
          📦 {chat.archived ? 'Kembalikan dari Arsip' : 'Arsipkan Obrolan'}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-red-500/20 text-xs text-red-400 flex items-center gap-2"
        >
          🗑️ Hapus Obrolan
        </button>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 14. MESSAGE QUICK ACTION / REACTION POPOVER                               */
/* ========================================================================= */
export const MsgActionModal: React.FC<{
  msg: ChatMessage | null;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onStar: () => void;
  onCopy: () => void;
  onDelete: () => void;
}> = ({ msg, onClose, onReact, onReply, onStar, onCopy, onDelete }) => {
  if (!msg) return null;
  return (
    <div
      className="absolute inset-0 z-[72] bg-black/50 flex items-center justify-center p-6"
      onClick={onClose}
    >
      <div
        className="bg-[#18242b] border border-slate-700 rounded-2xl p-3 w-64 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-around text-xl pb-2.5 border-b border-slate-700 mb-2">
          {['❤️', '😂', '😮', '👍', '🔥'].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact(emoji)}
              className="hover:scale-125 transition"
            >
              {emoji}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onReply}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs font-medium flex items-center gap-2"
        >
          ↩️ Balas Pesan
        </button>
        <button
          type="button"
          onClick={onStar}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs font-medium flex items-center gap-2"
        >
          ⭐ {msg.starred ? 'Hapus Bintang' : 'Bintangi Pesan'}
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-700/60 text-xs font-medium flex items-center gap-2"
        >
          📋 Salin Teks
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-red-500/20 text-xs font-medium text-red-400 flex items-center gap-2"
        >
          🗑️ Hapus Pesan
        </button>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 15. GESTURE GUIDE MODAL & CUSTOM CONFIRM DIALOG                           */
/* ========================================================================= */
export const GestureGuideModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-[75] bg-slate-950/80 backdrop-blur flex items-center justify-center p-5">
      <div className="bg-white w-full rounded-3xl p-5 text-slate-900 shadow-2xl">
        <h3 className="font-bold text-base mb-2 flex items-center gap-2">
          <span>🕵️</span> Panduan Akses Rahasia
        </h3>
        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
          Untuk menjaga privasi total, halaman utama hanya menampilkan berita dan setiap notifikasi
          pesan baru menyamar sebagai <strong>Berita Terkini</strong>.
        </p>
        <div className="space-y-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 mb-4">
          <div>
            <strong>1. Ketuk 3x Cepat:</strong> Ketuk logo portal berita di pojok kiri atas.
          </div>
          <div>
            <strong>2. Tekan &amp; Tahan:</strong> Tahan kotak <em>BREAKING</em> selama 1.2 detik.
          </div>
          <div>
            <strong>3. Pencarian Berita:</strong> Ketik 4 digit PIN Anda di kolom cari berita lalu
            tekan Cari.
          </div>
          <div>
            <strong>4. Ketuk 2x Tanggal:</strong> Ketuk 2x pada teks tanggal di bawah logo.
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 news-bg-primary text-white font-bold text-xs rounded-xl"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
};

export const ConfirmDialogModal: React.FC<{
  dialog: ConfirmDialogState;
  onCancel: () => void;
}> = ({ dialog, onCancel }) => {
  if (!dialog.open) return null;
  return (
    <div className="absolute inset-0 z-[92] bg-black/70 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-[#18242b] border border-slate-600 rounded-3xl p-5 w-full max-w-xs text-white shadow-2xl">
        <h4 className="font-bold text-sm mb-1.5">{dialog.title}</h4>
        <p className="text-xs text-slate-300 leading-relaxed mb-4">{dialog.desc}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2 rounded-xl bg-slate-700 text-xs font-bold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = dialog.onYes;
              onCancel();
              if (fn) fn();
            }}
            className="flex-1 py-2 rounded-xl bg-red-600 text-xs font-bold"
          >
            Ya, Lanjutkan
          </button>
        </div>
      </div>
    </div>
  );
};
