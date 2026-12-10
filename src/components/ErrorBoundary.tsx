import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado no Hybrid Pulse.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Hybrid Pulse ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'Não foi possível concluir a sincronização com a nuvem. Tente recarregar o aplicativo.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) {
          friendlyMessage = `Erro de sincronização: ${parsed.error}`;
        }
      } catch {
        // Not a JSON FirestoreErrorInfo string
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F8FA] dark:bg-[#0A0F12] p-6">
          <div className="max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] space-y-4 text-center">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Algo saiu do ritmo
            </h1>
            <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar Hybrid Pulse</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
