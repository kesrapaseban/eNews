import React, { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'px-2.5 py-1 rounded-full news-bg-primary text-white text-[10px] font-bold flex items-center gap-1 shadow-sm hover:opacity-90 active:scale-95 transition'
            : 'w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-[0.98] transition'
        }
        title="Instal Aplikasi MetroBerita"
      >
        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
        <span>{compact ? 'Instal' : 'Instal Aplikasi (Android / Desktop)'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'px-2.5 py-1 rounded-full news-bg-soft news-text-primary text-[10px] font-bold flex items-center gap-1 hover:opacity-90 transition'
              : 'w-full flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 transition'
          }
          title="Instal MetroBerita di iPhone"
        >
          <span>📲</span>
          <span>{compact ? 'Instal iOS' : 'Pasang di Layar Utama iPhone'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl text-slate-100">
              <div className="flex items-center gap-3 mb-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="MetroBerita"
                  className="w-11 h-11 rounded-xl shadow-md"
                />
                <div>
                  <h3 className="text-sm font-extrabold text-white">Pasang MetroBerita di iPhone</h3>
                  <p className="text-[11px] text-slate-400">Tampil layar penuh seperti aplikasi iOS</p>
                </div>
              </div>
              <ol className="space-y-2 text-xs text-slate-300 leading-relaxed list-decimal pl-4">
                <li>
                  Ketuk tombol <strong className="text-white">Bagikan (Share)</strong> di bilah bawah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong className="text-white">Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Ketuk <strong className="text-white">Tambah</strong> di pojok kanan atas.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 text-xs font-bold text-white transition"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[95] flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 shadow-lg">
      <span className="h-2 w-2 rounded-full bg-slate-950 animate-pulse" />
      Mode Offline — Menampilkan data tersimpan
    </div>
  );
};
