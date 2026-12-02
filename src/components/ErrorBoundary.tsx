import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed.error) {
          friendly = `Akses data (${parsed.path || 'sistem'}) dibatasi atau gagal diproses: ${parsed.error}`;
        }
      } catch {
        // Bukan JSON error
      }

      return (
        <div className="min-h-screen bg-[#F4F8F7] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E3ECE9] p-6 shadow-sm text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center text-red-600 mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-[#243331]">Terjadi Gangguan Sistem</h1>
            <p className="mt-2 text-sm text-[#71817E] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F75] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#064A45] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
