import React, { useEffect, useMemo, useState } from 'react';
import { FEATURE_DEFINITIONS, getRemainingDays, isTrialExpired } from '../data/constants';
import type { AppSettings, FeatureKey, TierConfig, UserProfile } from '../types';
import { apiUrl } from '../utils/api';

interface UpgradeProModalProps {
  open: boolean;
  user: UserProfile | null;
  tierConfig: TierConfig;
  lockedFeatureKey: FeatureKey | null;
  userToken: string | null;
  forcedExpired?: boolean;
  onClose: () => void;
  onBackToNews?: () => void;
  onLogout?: () => void;
  onUpgraded: (updatedUser: UserProfile, msg: string) => void;
  onToast: (msg: string) => void;
}

export const UpgradeProModal: React.FC<UpgradeProModalProps> = ({
  open,
  user,
  tierConfig,
  lockedFeatureKey,
  userToken,
  forcedExpired = false,
  onClose,
  onBackToNews,
  onLogout,
  onUpgraded,
  onToast,
}) => {
  const activePlans = useMemo(
    () => (tierConfig.plans || []).filter((p) => p.active),
    [tierConfig.plans]
  );
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [paymentNote, setPaymentNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open || activePlans.length === 0) return;
    if (!selectedPlanId || !activePlans.some((p) => p.id === selectedPlanId)) {
      const preferred =
        activePlans.find((p) => p.badge?.toUpperCase().includes('POPULER')) ||
        activePlans.find((p) => p.durationDays === 30) ||
        activePlans[0];
      if (preferred) setSelectedPlanId(preferred.id);
    }
  }, [open, activePlans, selectedPlanId]);

  if (!open || !user) return null;

  const selectedPlan =
    activePlans.find((p) => p.id === selectedPlanId) || activePlans[0] || null;
  const isPaid = user.plan === 'paid' && (!user.paidUntil || user.paidUntil > Date.now());
  const trialExpired = isTrialExpired(user);
  const isLockedWall = forcedExpired && trialExpired && !isPaid;
  const remainingDays = isPaid
    ? getRemainingDays(user.paidUntil)
    : getRemainingDays(user.trialEndsAt);
  const lockedFeature = lockedFeatureKey
    ? FEATURE_DEFINITIONS.find((f) => f.key === lockedFeatureKey)
    : null;

  const submitUpgrade = async (instant: boolean) => {
    if (!userToken) {
      onToast('Sesi login diperlukan untuk memproses paket. Silakan masuk ulang.');
      return;
    }
    if (!selectedPlan) {
      onToast('Belum ada paket langganan aktif yang tersedia.');
      return;
    }
    setLoading(true);
    setPendingNotice(null);
    try {
      const res = await fetch(apiUrl('/api/subscription/upgrade'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          planId: selectedPlan.id,
          instant,
          paymentNote: paymentNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || 'Gagal memproses permintaan upgrade.');
        return;
      }
      if (data.status === 'approved' && data.user) {
        onUpgraded(data.user, data.message || 'Paket Pro aktif!');
        setPaymentNote('');
        onClose();
      } else {
        const msg = data.message || 'Permintaan upgrade dikirim ke Admin.';
        onToast(msg);
        setPaymentNote('');
        if (isLockedWall) {
          setPendingNotice(
            'Permintaan verifikasi pembayaran Anda telah dikirim ke Admin. Anda dapat menunggu persetujuan Admin atau pilih Aktivasi Instan di atas.'
          );
        } else {
          onClose();
        }
      }
    } catch {
      onToast('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="absolute inset-0 z-[80] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLockedWall) onClose();
      }}
    >
      <div className="w-full max-w-[392px] max-h-[92%] overflow-y-auto no-scrollbar rounded-3xl bg-slate-900 text-slate-100 border border-slate-700 shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 p-5 text-white relative">
          {!isLockedWall && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center text-lg leading-none"
            >
              &times;
            </button>
          )}
          <div className="inline-flex items-center gap-1.5 bg-black/25 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-2">
            <span>{isLockedWall ? '⏳' : '👑'}</span>
            <span>
              {isPaid
                ? user.activePlanName || 'Status Paket Pro Aktif'
                : isLockedWall
                ? `Masa Uji Coba ${tierConfig.trialDays} Hari Berakhir`
                : 'Pilih Paket Berlangganan'}
            </span>
          </div>
          <h3 className="text-lg font-extrabold leading-tight">
            {isLockedWall
              ? 'Masa Uji Coba Habis — Wajib Berlangganan'
              : lockedFeature
              ? `Fitur "${lockedFeature.label}" Membutuhkan Paket Pro`
              : isPaid
              ? 'Status Langganan Pro Anda Aktif'
              : 'Pilih Durasi & Fitur Paket Pro Anda'}
          </h3>
          <p className="text-xs text-white/90 mt-1 leading-relaxed">
            {isPaid
              ? `Paket ${user.activePlanName || 'Pro Berbayar'} aktif (${remainingDays} hari tersisa). Anda juga dapat memperpanjang atau ganti paket di bawah.`
              : isLockedWall || trialExpired
              ? `Masa uji coba ${tierConfig.trialDays} hari Anda telah berakhir. Pilih paket di bawah untuk kembali membuka ruang chat terenkripsi.`
              : `Akun Anda sedang dalam Uji Coba ${tierConfig.trialDays} Hari (${remainingDays} hari tersisa).`}
          </p>
        </div>

        <div className="p-4 space-y-4">
          {lockedFeature && !isPaid && !isLockedWall && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 flex items-start gap-2.5">
              <span className="text-lg">{lockedFeature.icon}</span>
              <div>
                <div className="text-xs font-bold text-amber-300">{lockedFeature.label}</div>
                <div className="text-[11px] text-slate-300 mt-0.5">{lockedFeature.desc}</div>
              </div>
            </div>
          )}

          {pendingNotice && (
            <div className="bg-sky-500/15 border border-sky-400/40 rounded-2xl p-3 text-[11px] text-sky-200 leading-relaxed">
              {pendingNotice}
            </div>
          )}

          {/* Dynamic Subscription Plans Picker */}
          {activePlans.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                1. Pilih Paket &amp; Durasi
              </div>
              <div className="grid grid-cols-2 gap-2">
                {activePlans.map((plan) => {
                  const isSelected = selectedPlan?.id === plan.id;
                  const count = FEATURE_DEFINITIONS.filter((f) => plan.features[f.key]).length;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`p-3 rounded-2xl border text-left transition relative ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/15 shadow-lg'
                          : 'border-slate-700 bg-slate-800/60 hover:border-slate-500'
                      }`}
                    >
                      {plan.badge && (
                        <span className="absolute -top-2 right-2 bg-emerald-500 text-slate-950 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase">
                          {plan.badge}
                        </span>
                      )}
                      <div className="text-[10px] font-extrabold uppercase text-slate-300 truncate">
                        {plan.name}
                      </div>
                      <div className="text-sm font-black text-white mt-0.5">{plan.priceLabel}</div>
                      <div className="text-[10px] text-amber-300 font-semibold mt-0.5">
                        Aktif {plan.durationDays} hari
                      </div>
                      <div className="text-[9px] text-slate-400 mt-0.5">
                        {count}/{FEATURE_DEFINITIONS.length} fitur privasi
                      </div>
                    </button>
                  );
                })}
              </div>
              {selectedPlan?.description && (
                <p className="text-[11px] text-slate-300 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                  {selectedPlan.description}
                </p>
              )}
            </div>
          )}

          {/* Dynamic Features Included in Selected Plan */}
          {selectedPlan && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-slate-800/70 text-[10px] font-extrabold uppercase tracking-wide text-slate-200">
                <span>2. Fitur Didapat: {selectedPlan.name}</span>
                <span className="text-amber-400">{selectedPlan.durationDays} Hari</span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {FEATURE_DEFINITIONS.map((f) => {
                  const included = Boolean(selectedPlan.features[f.key]);
                  const isTarget = lockedFeatureKey === f.key;
                  return (
                    <div
                      key={f.key}
                      className={`flex items-center justify-between px-3 py-2 text-[11px] ${
                        isTarget ? 'bg-amber-500/10' : ''
                      } ${!included ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="shrink-0">{f.icon}</span>
                        <span className="truncate font-medium text-slate-200">{f.label}</span>
                      </div>
                      <span className="font-extrabold shrink-0">
                        {included ? (
                          <span className="text-emerald-400">✓ Termasuk</span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Checkout / Activation Actions */}
          {selectedPlan && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Catatan / Referensi Pembayaran (Opsional)
                </label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Contoh: Transfer BCA #10293 / QRIS"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => submitUpgrade(true)}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 active:scale-[0.98] text-slate-950 font-extrabold text-xs shadow-lg transition disabled:opacity-50"
                >
                  {loading
                    ? 'Memproses...'
                    : `⚡ Aktifkan ${selectedPlan.name} (${selectedPlan.priceLabel})`}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => submitUpgrade(false)}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] border border-slate-700 transition disabled:opacity-50"
                >
                  📨 Ajukan Verifikasi Pembayaran ke Admin
                </button>
              </div>
            </div>
          )}

          {isLockedWall && (
            <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
              {onBackToNews && (
                <button
                  type="button"
                  onClick={onBackToNews}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition"
                >
                  📰 Kembali ke Berita
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-semibold border border-red-500/30 transition"
                >
                  Keluar Akun
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdminAuthModalProps {
  open: boolean;
  defaultEmail?: string;
  onClose: () => void;
  onAuthenticated: (payload: {
    adminToken: string;
    userToken?: string;
    user?: UserProfile;
    settings?: AppSettings;
    tierConfig?: TierConfig;
    message: string;
  }) => void;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  open,
  defaultEmail,
  onClose,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState(defaultEmail || '');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [needsClaim, setNeedsClaim] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [ownerHint, setOwnerHint] = useState('');
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setPasscode('');
    setConfirmPasscode('');
    if (defaultEmail) setEmail(defaultEmail);

    let cancelled = false;
    setChecking(true);
    fetch(apiUrl(`/api/admin/status?email=${encodeURIComponent(defaultEmail || '')}`))
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setNeedsClaim(Boolean(data.needsFirstRunClaim));
        setEnvConfigured(Boolean(data.envPasscodeConfigured));
        setOwnerHint(data.primaryOwnerHint || '');
        if (!defaultEmail && data.primaryOwnerHint) {
          setEmail(data.primaryOwnerHint);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Gagal memeriksa status autentikasi Admin.');
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, defaultEmail]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Masukkan email Admin yang terdaftar.');
      return;
    }

    if (needsClaim) {
      if (passcode.length < 6) {
        setError('Kata sandi Admin minimal 6 karakter.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Konfirmasi kata sandi Admin tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsFirstRunClaim) {
          setNeedsClaim(true);
        }
        setError(data.error || 'Autentikasi Admin gagal.');
        return;
      }
      onAuthenticated({
        adminToken: data.adminToken,
        userToken: data.userToken,
        user: data.user,
        settings: data.settings,
        tierConfig: data.tierConfig,
        message: data.message || 'Masuk ke Panel Manajemen Admin!',
      });
    } catch {
      setError('Gagal menghubungi server autentikasi Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 text-slate-100 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-6 py-5 border-b border-slate-700/80 flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/15 px-2.5 py-0.5 rounded-full mb-2">
              <span>🛡️</span>
              <span>Akses Terbatas • Khusus Admin</span>
            </div>
            <h3 className="text-base font-extrabold text-white">
              {needsClaim ? 'Setup Awal Kata Sandi Admin' : 'Verifikasi Panel Manajemen Admin'}
            </h3>
            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
              {needsClaim
                ? 'Tentukan kata sandi khusus Admin untuk mengklaim dan mengunci akses halaman manajemen.'
                : 'Hanya user Admin terdaftar yang dapat melihat histori chat, media, dan pengaturan pengguna.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl leading-none px-1"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {checking ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Memeriksa konfigurasi keamanan server...
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Email Admin Terdaftar
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={ownerHint || 'admin@email.com'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {ownerHint && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Admin utama default: <span className="text-sky-300 font-mono">{ownerHint}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {needsClaim ? 'Buat Kata Sandi Admin Baru (Min. 6 karakter)' : 'Kata Sandi Admin'}
                </label>
                <input
                  type="password"
                  required
                  minLength={needsClaim ? 6 : 1}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {needsClaim && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Konfirmasi Kata Sandi Admin
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Ulangi kata sandi Admin"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {!envConfigured && needsClaim && (
                <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl leading-relaxed">
                  <strong>Catatan Keamanan:</strong> Kata sandi ini akan di-hash di server. Anda juga
                  dapat menetapkan rahasia <code className="font-mono">ADMIN_PASSCODE</code> di
                  panel Secrets sebelum deployment.
                </div>
              )}

              {error && (
                <div className="text-xs text-red-300 bg-red-500/15 border border-red-500/40 px-3 py-2 rounded-xl">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-bold text-sm shadow-lg transition disabled:opacity-50"
              >
                {submitting
                  ? 'Memverifikasi...'
                  : needsClaim
                  ? '🔐 Simpan & Buka Panel Admin'
                  : '🔓 Masuk ke Panel Manajemen Admin'}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
