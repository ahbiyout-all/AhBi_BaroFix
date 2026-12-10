import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';

interface Props {
  children: ReactNode;
  modalName: string;
  onClose: () => void;
  lang: 'KO' | 'EN';
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ModalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ModalErrorBoundary] Error caught in modal ${this.props.modalName}:`, error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      const isKo = this.props.lang === 'KO';
      return (
        <div className="p-6 bg-slate-900 text-slate-100 rounded-2xl border border-rose-500/30 shadow-2xl flex flex-col items-center text-center max-w-md mx-auto my-auto space-y-4">
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-400">
            <AlertTriangle className="w-8 h-8 animate-pulse" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-rose-300">
              {isKo ? '모달 모듈 로딩 중 오류 발생' : 'Error Rendering Modal Module'}
            </h3>
            <p className="text-xs text-slate-400 font-mono">
              {this.props.modalName}
            </p>
          </div>
          <div className="w-full p-2.5 bg-black/40 rounded-xl border border-white/5 text-[11px] font-mono text-slate-400 text-left overflow-x-auto max-h-24">
            {this.state.error?.message || (isKo ? '알 수 없는 모듈 오류' : 'Unknown module error')}
          </div>
          <div className="flex items-center gap-2 w-full pt-2">
            <button
              onClick={this.handleRetry}
              className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isKo ? '다시 시도' : 'Retry'}</span>
            </button>
            <button
              onClick={this.props.onClose}
              className="py-2 px-3 bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isKo ? '닫기' : 'Close'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
