import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
      message: error.message || '予期しないエラーが発生しました。',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  override render() {
    if (this.state.hasError) {
      let friendlyDetail = 'データの読み書き中に問題が発生しました。再読み込みをお試しください。';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error?.includes('Quota exceeded')) {
          friendlyDetail =
            'Firestoreの無料枠の1日あたりの利用上限に達しました。翌日のリセット後に再度お試しください。';
        } else if (parsed.error?.includes('permission') || parsed.error?.includes('Missing')) {
          friendlyDetail =
            'アクセス権限の確認中にエラーが発生しました。ログイン状態をご確認のうえ再読み込みしてください。';
        }
      } catch {
        // Non-JSON error
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F0F4F9] dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                エラーが発生しました
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {friendlyDetail}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-[#1A73E8] text-white hover:bg-[#1765CC] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ページを再読み込み</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
