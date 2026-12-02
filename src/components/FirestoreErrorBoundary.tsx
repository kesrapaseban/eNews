import React from 'react';

interface State {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'Terjadi kesalahan pada koneksi database.';
    const isQuota = raw.toLowerCase().includes('quota exceeded');
    return {
      hasError: true,
      message: isQuota
        ? 'Kuota harian gratis Firebase Firestore telah tercapai. Kuota akan direset otomatis keesokan harinya.'
        : raw,
      isQuotaError: isQuota,
    };
  }

  componentDidCatch(error: Error) {
    console.error('FirestoreErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center text-2xl">
            {this.state.isQuotaError ? '⏳' : '🛡️'}
          </div>
          <h2 className="text-base font-extrabold text-white">
            {this.state.isQuotaError ? 'Batas Kuota Database Tercapai' : 'Gangguan Sinkronisasi Database'}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '', isQuotaError: false });
              window.location.reload();
            }}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
          >
            Muat Ulang Aplikasi
          </button>
        </div>
      </div>
    );
  }
}
