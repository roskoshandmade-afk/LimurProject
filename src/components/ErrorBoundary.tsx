import React from 'react';
import { clearLocalAppCache } from '../utils/storage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  details: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      details: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Непредвиденная ошибка интерфейса',
      details: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[LI.MUR PROJECT][ErrorBoundary] Caught render error:', error, info);
    if (info?.componentStack && !this.state.details.includes(info.componentStack)) {
      this.setState((prev) => ({
        ...prev,
        details: [error?.stack || '', info.componentStack].filter(Boolean).join('\n\n'),
      }));
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetLocalCache = async () => {
    clearLocalAppCache();
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const names = await window.caches.keys();
        await Promise.all(names.map((name) => window.caches.delete(name)));
      }
    } catch {
      // Ignore cache API errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white p-4 text-[#0A0A0A] sm:p-6">
          <div className="w-full max-w-lg border-2 border-[#0A0A0A] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#0A0A0A] pb-3">
              <span className="text-xs font-bold tracking-[0.16em] text-[#0A0A0A]">
                LI.MUR PROJECT
              </span>
              <span className="border border-[#DC2626] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                Ошибка рендера
              </span>
            </div>

            <h1 className="mt-4 text-lg font-bold tracking-tight text-[#0A0A0A]">
              Не удалось отобразить экран
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#525252]">
              Произошла непредвиденная ошибка интерфейса. Ваши данные в облаке Supabase в
              безопасности и не будут удалены при сбросе локального кэша.
            </p>

            <div className="mt-3 border border-[#D4D4D4] bg-[#F4F4F4] p-3 font-mono text-[11px] leading-relaxed text-[#DC2626] break-words">
              {this.state.message}
            </div>

            {this.state.details && (
              <details className="mt-3 border border-[#D4D4D4] bg-white p-2.5 text-[11px] text-[#525252]">
                <summary className="cursor-pointer font-semibold text-[#0A0A0A]">
                  Технические подробности
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] leading-snug text-[#525252]">
                  {this.state.details}
                </pre>
              </details>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[42px] flex-1 bg-[#0A0A0A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626]"
              >
                Перезагрузить
              </button>
              <button
                type="button"
                onClick={() => {
                  void this.handleResetLocalCache();
                }}
                className="min-h-[42px] flex-1 border border-[#0A0A0A] bg-white px-4 py-2 text-xs font-semibold text-[#0A0A0A] transition-colors hover:bg-[#F4F4F4]"
              >
                Сбросить локальный кэш
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
