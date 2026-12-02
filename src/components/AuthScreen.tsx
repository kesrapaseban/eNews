import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import type { AppSettings, TierConfig, UserProfile } from '../types';
import {
  completeFirebaseUserRegistration,
  getUserProfileFromFirestore,
  normalizeUsername,
  signInWithGoogleFirebase,
} from '../services/firestoreService';
import { apiUrl } from '../utils/api';
import { getDeviceIdentity } from '../utils/device';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthResultPayload {
  token: string;
  user: UserProfile;
  settings?: AppSettings;
  tierConfig?: TierConfig;
  message: string;
}

interface DeviceBlockedInfo {
  blocked: boolean;
  username?: string;
  message?: string;
}

interface AuthScreenProps {
  portalName: string;
  onAuthSuccess: (payload: AuthResultPayload) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ portalName, onAuthSuccess }) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPin, setRegPin] = useState('1234');
  const [regError, setRegError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deviceInfo, setDeviceInfo] = useState<{
    deviceId: string;
    deviceFingerprint: string;
    deviceLabel: string;
  } | null>(null);
  const [deviceBlocked, setDeviceBlocked] = useState<DeviceBlockedInfo | null>(null);
  const [checkingDevice, setCheckingDevice] = useState(false);
  const [googlePendingUser, setGooglePendingUser] = useState<FirebaseUser | null>(null);
  const [googleUsername, setGoogleUsername] = useState('');
  const [googlePin, setGooglePin] = useState('1234');
  const [googleError, setGoogleError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  const brandLetter = (portalName || 'MetroBerita')[0].toUpperCase();

  useEffect(() => {
    let cancelled = false;

    const verifyDeviceStatus = async () => {
      setCheckingDevice(true);
      try {
        const identity = await getDeviceIdentity();
        if (cancelled) return;
        setDeviceInfo(identity);

        const res = await fetch(apiUrl('/api/auth/device-check'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: identity.deviceId,
            deviceFingerprint: identity.deviceFingerprint,
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data.blocked) {
          setDeviceBlocked({
            blocked: true,
            username: data.username,
            message:
              data.message ||
              'Perangkat ini sudah pernah digunakan untuk mendaftar. Pendaftaran akun baru diblokir.',
          });
        } else {
          setDeviceBlocked(null);
        }
      } catch {
        // Ignore transient check failure; server still enforces on submit
      } finally {
        if (!cancelled) setCheckingDevice(false);
      }
    };

    verifyDeviceStatus();

    return () => {
      cancelled = true;
    };
  }, [authMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
        return;
      }
      onAuthSuccess({
        token: data.token,
        user: data.user,
        settings: data.settings,
        tierConfig: data.tierConfig,
        message: data.message || 'Selamat datang kembali!',
      });
    } catch {
      setLoginError('Gagal terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deviceBlocked?.blocked) {
      setRegError(
        deviceBlocked.message ||
          'Perangkat ini sudah pernah dipakai mendaftar. Silakan masuk dengan akun terdaftar.'
      );
      return;
    }

    const cleanUsername = regUsername.trim().replace(/^@/, '').toLowerCase();
    const pin = regPin.trim();

    if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
      setRegError(
        'Username wajib diisi (3–24 karakter: huruf kecil, angka, titik, atau garis bawah).'
      );
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setRegError('PIN rahasia harus terdiri dari 4 angka.');
      return;
    }
    setRegError('');
    setSubmitting(true);
    try {
      const identity = deviceInfo || (await getDeviceIdentity());
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          username: cleanUsername,
          identifier: regIdentifier.trim(),
          password: regPassword,
          pin,
          deviceId: identity.deviceId,
          deviceFingerprint: identity.deviceFingerprint,
          deviceLabel: identity.deviceLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data.deviceBlocked) {
          setDeviceBlocked({
            blocked: true,
            username: data.username,
            message: data.error,
          });
        }
        setRegError(data.error || 'Pendaftaran gagal.');
        return;
      }
      onAuthSuccess({
        token: data.token,
        user: data.user,
        settings: data.settings,
        tierConfig: data.tierConfig,
        message: data.message || 'Akun Uji Coba Pro 7 Hari berhasil dibuat!',
      });
    } catch {
      setRegError('Gagal terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleError('');
    setLoginError('');
    setRegError('');
    setGoogleLoading(true);
    try {
      const fbUser = await signInWithGoogleFirebase();
      const existing = await getUserProfileFromFirestore(fbUser.uid);
      if (existing) {
        onAuthSuccess({
          token: await fbUser.getIdToken(),
          user: existing.profile,
          settings: existing.settings,
          message: `Selamat datang kembali, ${existing.profile.name}! (Cloud Firestore aktif)`,
        });
        return;
      }
      const suggested = normalizeUsername(
        (fbUser.email || fbUser.displayName || 'user').split('@')[0]
      );
      setGoogleUsername(suggested.length >= 3 ? suggested : `user_${fbUser.uid.slice(0, 6).toLowerCase()}`);
      setGooglePin('1234');
      setGooglePendingUser(fbUser);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setGoogleError(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCompleteGoogleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googlePendingUser) return;
    setGoogleError('');
    setGoogleLoading(true);
    try {
      const identity = deviceInfo || (await getDeviceIdentity());
      const { profile, settings } = await completeFirebaseUserRegistration({
        firebaseUser: googlePendingUser,
        name: googlePendingUser.displayName || 'Pengguna',
        username: googleUsername,
        pin: googlePin,
        deviceId: identity.deviceId,
        deviceFingerprint: identity.deviceFingerprint,
        deviceLabel: identity.deviceLabel,
      });
      const idToken = await googlePendingUser.getIdToken();
      setGooglePendingUser(null);
      onAuthSuccess({
        token: idToken,
        user: profile,
        settings,
        message: `Akun @${profile.username} tersimpan di Firebase Firestore! Uji Coba Pro 7 Hari aktif.`,
      });
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Gagal menyimpan profil ke Firestore.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const isRegistrationLocked = Boolean(deviceBlocked?.blocked);

  return (
    <section
      id="screen-auth"
      className="absolute inset-0 z-50 bg-white flex flex-col overflow-y-auto no-scrollbar text-slate-900"
    >
      <div className="news-gradient-auth text-white px-6 pt-11 pb-7 rounded-b-[2rem] shadow-lg">
        <div className="flex items-center gap-2.5 mb-3.5">
          <div className="w-10 h-10 rounded-xl bg-white news-text-primary flex items-center justify-center font-serif-news font-black text-2xl shadow">
            {brandLetter}
          </div>
          <div>
            <h1 className="font-serif-news font-bold text-xl tracking-tight leading-none">
              {portalName}
            </h1>
            <p className="text-[11px] text-white/80 mt-0.5">Portal Berita Terpercaya &amp; Aktual</p>
          </div>
        </div>
        <h2 className="text-xl font-bold mt-2">
          {authMode === 'login' ? 'Masuk ke Akun Pembaca' : 'Daftar & Uji Coba Pro 7 Hari'}
        </h2>
        <p className="text-xs text-white/85 mt-1 leading-relaxed">
          {authMode === 'login'
            ? 'Akses berita personalisasi, simpan artikel, dan sinkronisasi lintas perangkat Android & iPhone.'
            : 'Pendaftar baru otomatis mendapatkan akses Uji Coba Pro selama 7 hari penuh. Satu perangkat hanya berlaku untuk satu pendaftaran.'}
        </p>
      </div>

      <div className="px-6 py-5 flex-1 flex flex-col">
        {/* Firebase Google Cloud Auth Button or First-Time Username Onboarding */}
        {googlePendingUser ? (
          <form
            onSubmit={handleCompleteGoogleOnboarding}
            className="mb-4 p-4 rounded-2xl bg-slate-900 text-white border border-slate-700 space-y-3 shadow-lg"
          >
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                ☁️ Firebase Firestore • Lengkapi Profil Baru
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Masuk sebagai <strong className="text-white">{googlePendingUser.email}</strong>.
                Tentukan username permanen &amp; PIN rahasia 4 digit Anda.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Username Permanen (tidak bisa diubah)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                  @
                </span>
                <input
                  type="text"
                  required
                  value={googleUsername}
                  onChange={(e) => setGoogleUsername(normalizeUsername(e.target.value))}
                  placeholder="username_anda"
                  className="w-full pl-7 pr-3 py-2 rounded-xl bg-slate-800 border border-slate-600 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                PIN Rahasia 4 Digit (Untuk Membuka Chat)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={googlePin}
                onChange={(e) => setGooglePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-600 text-white text-center tracking-[0.6em] font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            {googleError && (
              <div className="text-[11px] text-red-200 bg-red-500/20 border border-red-500/40 px-3 py-2 rounded-xl">
                {googleError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setGooglePendingUser(null);
                  setGoogleError('');
                }}
                className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={googleLoading}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition disabled:opacity-50"
              >
                {googleLoading ? 'Menyimpan...' : 'Simpan & Aktifkan Uji Coba 7 Hari'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mb-4 space-y-2">
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 active:scale-[0.98] shadow-sm flex items-center justify-center gap-2.5 text-xs font-bold text-slate-800 transition disabled:opacity-50"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>
                {googleLoading ? 'Menghubungkan Google...' : 'Lanjutkan dengan Google (Cloud Firestore)'}
              </span>
            </button>
            {googleError && (
              <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {googleError}
              </div>
            )}
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              <span>atau gunakan akun lokal</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
          </div>
        )}

        {/* Auth Tabs */}
        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setLoginError('');
            }}
            className={`py-2 text-xs font-bold rounded-lg transition ${
              authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setRegError('');
            }}
            className={`py-2 text-xs font-bold rounded-lg transition ${
              authMode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Daftar Baru
          </button>
        </div>

        {/* Login Form */}
        {authMode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email atau Nomor HP
              </label>
              <input
                type="text"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder="nama@email.com / 0812..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Kata Sandi</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
              />
            </div>
            {loginError && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {loginError}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 news-bg-primary hover:opacity-95 active:scale-[0.98] text-white font-bold text-sm rounded-xl shadow-md transition disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : 'Masuk Sekarang'}
            </button>

            <div className="pt-3 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-500">
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className="font-bold news-text-primary hover:underline"
                >
                  Daftar &amp; Uji Coba Pro 7 Hari
                </button>
              </p>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            {isRegistrationLocked && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <span className="text-lg leading-none">🚫</span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-red-800">
                      Pendaftaran Diblokir pada Perangkat Ini
                    </div>
                    <p className="text-[11px] text-red-700 mt-0.5 leading-relaxed">
                      {deviceBlocked?.message ||
                        'Perangkat ini sudah pernah digunakan untuk mendaftar akun sebelumnya dan tidak dapat mendaftar uji coba ulang.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition"
                >
                  Masuk dengan Akun Terdaftar
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                disabled={isRegistrationLocked}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-600">
                  Username Unik <span className="text-red-500">*</span>
                </label>
                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                  🔒 Permanen
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-sm">@</span>
                <input
                  type="text"
                  required
                  disabled={isRegistrationLocked}
                  minLength={3}
                  maxLength={24}
                  value={regUsername}
                  onChange={(e) =>
                    setRegUsername(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_.]/g, '')
                        .slice(0, 24)
                    )
                  }
                  placeholder="budi_santoso"
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                Agar mudah dicari pengguna lain. <strong>Username tidak dapat diubah</strong> setelah
                mendaftar.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email atau Nomor HP
              </label>
              <input
                type="text"
                required
                disabled={isRegistrationLocked}
                value={regIdentifier}
                onChange={(e) => setRegIdentifier(e.target.value)}
                placeholder="budi@email.com / 0812..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kata Sandi Akun
              </label>
              <input
                type="password"
                required
                disabled={isRegistrationLocked}
                minLength={4}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Minimal 4 karakter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            <div className="bg-slate-900 text-white p-3 rounded-xl border border-slate-700">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <span>🔐</span> Kode PIN Akses Privat (4 Digit)
                </label>
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-semibold">
                  Otomatis Uji Coba Pro 7 Hari
                </span>
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="[0-9]{4}"
                required
                disabled={isRegistrationLocked}
                value={regPin}
                onChange={(e) => setRegPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Contoh: 1234"
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-white text-center tracking-[0.6em] font-bold text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            {regError && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {regError}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting || checkingDevice || isRegistrationLocked}
              className="w-full py-3 news-bg-primary hover:opacity-95 active:scale-[0.98] text-white font-bold text-sm rounded-xl shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {checkingDevice
                ? 'Memeriksa perangkat...'
                : isRegistrationLocked
                ? 'Perangkat Diblokir untuk Pendaftaran Baru'
                : submitting
                ? 'Mendaftarkan...'
                : 'Daftar & Aktifkan Uji Coba Pro 7 Hari'}
            </button>
          </form>
        )}

        <div className="mt-auto pt-4 space-y-2.5">
          <PWAInstallButton />
          <div className="text-center text-[10px] text-slate-400">
            Kompatibel iOS &amp; Android • Proteksi Perangkat &amp; Enkripsi E2EE Aktif
          </div>
        </div>
      </div>
    </section>
  );
};
