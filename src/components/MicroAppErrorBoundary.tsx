import * as React from 'react';
import { RefreshCw, Terminal, ShieldAlert } from 'lucide-react';
import { kernelBus } from '../services/kernelBus';

export interface MicroAppErrorBoundaryProps {
  moduleId: string;
  moduleName: string;
  children: React.ReactNode;
  onReset?: () => void;
}

export interface MicroAppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

export class MicroAppErrorBoundary extends React.Component<MicroAppErrorBoundaryProps, MicroAppErrorBoundaryState> {
  constructor(props: MicroAppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  public static getDerivedStateFromError(error: Error): MicroAppErrorBoundaryState {
    return { hasError: true, error, errorInfo: null };
  }

  public override componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({ errorInfo });
    console.error(`[MicroAppErrorBoundary] Fault trapped in module '${this.props.moduleId}':`, error, errorInfo);

    kernelBus.updateHealth(this.props.moduleId, {
      status: 'error',
      lastError: error.message || 'Unknown runtime error in micro-app container',
    });
  }

  public handleRetry = (): void => {
    kernelBus.updateHealth(this.props.moduleId, {
      status: 'healthy',
      lastError: undefined,
    });
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full min-h-[380px] p-6 rounded-xl bg-slate-900/90 border border-red-500/40 text-slate-100 flex flex-col justify-between shadow-2xl backdrop-blur-md">
          <div className="space-y-4">
            <div className="flex items-center space-x-3 text-red-400 border-b border-red-500/20 pb-3">
              <ShieldAlert className="w-6 h-6 text-red-500 animate-pulse" />
              <div>
                <h3 className="font-bold text-lg tracking-wide text-red-400">
                  모듈 크래시 방어 트랩 (Micro-App Fault Isolated)
                </h3>
                <p className="text-xs text-slate-400">
                  독립 컴파일 모듈 [<span className="text-amber-300 font-mono">{this.props.moduleName}</span>]에서 격리된 예외가 발생했습니다. 대시보드 코어는 안전하게 보호됩니다.
                </p>
              </div>
            </div>

            <div className="bg-slate-950 p-4 rounded-lg border border-red-950 font-mono text-xs text-red-300 overflow-x-auto space-y-2 max-h-48 custom-scrollbar">
              <div className="flex items-center space-x-2 text-slate-400 text-[11px] border-b border-slate-800 pb-1">
                <Terminal className="w-3.5 h-3.5" />
                <span>FAULT LOG STACK TRACE:</span>
              </div>
              <p className="font-semibold text-red-400">{this.state.error?.toString()}</p>
              {this.state.errorInfo?.componentStack && (
                <pre className="text-[10px] text-slate-500 leading-relaxed whitespace-pre-wrap">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2 text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span>Core Host Shell: Operational (0% Crash Propagation)</span>
            </div>

            <button
              onClick={this.handleRetry}
              className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-bold text-xs rounded-lg transition-all duration-200 shadow-md active:scale-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 animate-spin-hover" />
              <span>모듈 자가 재부팅 (Restart Module)</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
