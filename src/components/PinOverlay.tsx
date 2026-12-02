import React, { useState } from 'react';
import type { AppSettings } from '../types';

interface PinOverlayProps {
  open: boolean;
  expectedPin: string;
  settings: AppSettings;
  onClose: () => void;
  onUnlock: (asDecoy: boolean) => void;
  onToast: (msg: string) => void;
}

export const PinOverlay: React.FC<PinOverlayProps> = ({
  open,
  expectedPin,
  settings,
  onClose,
  onUnlock,
  onToast,
}) => {
  const [pinBuffer, setPinBuffer] = useState('');
  const [shakeError, setShakeError] = useState(false);

  if (!open) return null;

  const pressKey = (digit: string) => {
    if (pinBuffer.length >= 4) return;
    const next = pinBuffer + digit;
    setPinBuffer(next);

    if (next.length === 4) {
      const decoyPin = settings.decoyPin || '0000';
      if (next === expectedPin) {
        window.setTimeout(() => {
          setPinBuffer('');
          onUnlock(false);
        }, 120);
      } else if (settings.decoyEnabled && next === decoyPin) {
        window.setTimeout(() => {
          setPinBuffer('');
          onUnlock(true);
        }, 120);
      } else {
        setShakeError(true);
        window.setTimeout(() => {
          setShakeError(false);
          setPinBuffer('');
        }, 420);
      }
    }
  };

  const handleBackspace = () => {
    setPinBuffer((prev) => prev.slice(0, -1));
  };

  const handleBiometric = () => {
    if (!settings.biometricEnabled) return;
    onToast('🪪 Memindai Face ID / Sidik Jari...');
    window.setTimeout(() => {
      setPinBuffer('');
      onUnlock(false);
      onToast('Verifikasi Biometrik berhasil!');
    }, 600);
  };

  const handleCancel = () => {
    setPinBuffer('');
    onClose();
  };

  return (
    <div
      id="pin-overlay"
      className="absolute inset-0 z-[70] bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-white"
    >
      <button
        type="button"
        onClick={handleCancel}
        className="absolute top-5 right-5 text-slate-400 hover:text-white text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-800/80"
      >
        Batal
      </button>

      <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mb-3 text-emerald-400">
        <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>

      <h3 className="font-bold text-lg">Akses Ruang Privat</h3>
      <p className="text-xs text-slate-400 mt-1 mb-5">
        Masukkan 4 digit PIN atau gunakan Biometrik
      </p>

      {/* PIN Dots */}
      <div className={`flex gap-4 mb-6 ${shakeError ? 'shake-error' : ''}`}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`w-3.5 h-3.5 rounded-full border-2 transition ${
              i < pinBuffer.length
                ? 'bg-emerald-400 border-emerald-400 scale-110'
                : 'border-slate-500'
            }`}
          />
        ))}
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-3.5 w-64">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => pressKey(digit)}
            className="h-14 rounded-2xl bg-slate-800/90 hover:bg-slate-700 active:scale-90 text-xl font-bold transition"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={handleBiometric}
          className={`h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-400 flex flex-col items-center justify-center transition ${
            settings.biometricEnabled ? '' : 'invisible'
          }`}
          title="Face ID / Sidik Jari"
        >
          <span className="text-lg leading-none">🪪</span>
          <span className="text-[9px] font-bold mt-0.5">Face ID</span>
        </button>

        <button
          type="button"
          onClick={() => pressKey('0')}
          className="h-14 rounded-2xl bg-slate-800/90 hover:bg-slate-700 active:scale-90 text-xl font-bold transition"
        >
          0
        </button>

        <button
          type="button"
          onClick={handleBackspace}
          className="h-14 rounded-2xl bg-slate-800/60 hover:bg-slate-700 active:scale-90 flex items-center justify-center text-slate-300"
          aria-label="Hapus digit"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path d="m21 4-11 0-7 8 7 8h11a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z" />
            <path d="m18 9-6 6M12 9l6 6" />
          </svg>
        </button>
      </div>

      <p className="text-[11px] text-slate-500 mt-5 text-center">
        PIN Utama: {expectedPin}
        {settings.decoyEnabled ? ` • PIN Pengalih: ${settings.decoyPin || '0000'}` : ''}
      </p>
    </div>
  );
};
