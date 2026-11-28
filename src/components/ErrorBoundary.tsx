import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare readonly props: Readonly<ErrorBoundaryProps>;
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    isQuotaError: false
  };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const rawMsg = error?.message || 'An unexpected error occurred.';
    let friendly = rawMsg;
    let isQuota = rawMsg.toLowerCase().includes('quota exceeded');

    try {
      const parsed = JSON.parse(rawMsg);
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error;
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          isQuota = true;
        }
      }
    } catch {
      // Non-JSON error message
    }

    return {
      hasError: true,
      errorMessage: friendly,
      isQuotaError: isQuota
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[#F7F8FC] dark:bg-[#0B0F1A] p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-2xl p-6 shadow-xl text-center">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-[#1A1D2B] dark:text-slate-100 mb-2">
              {this.state.isQuotaError ? 'Firebase Daily Quota Reached' : 'Something Went Wrong'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-5 break-words">
              {this.state.isQuotaError
                ? 'Your Firestore free-tier daily quota was exceeded. The quota resets tomorrow, or you can upgrade in the Firebase Console.'
                : this.state.errorMessage}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C47FF] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
