import { GraduationCap, LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginScreen() {
  const { signInWithGoogle, isSigningIn, authError } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-[#F0F4F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="h-[3px] w-full grid grid-cols-4" aria-hidden="true">
        <div className="bg-[#4285F4]" />
        <div className="bg-[#EA4335]" />
        <div className="bg-[#FBBC04]" />
        <div className="bg-[#34A853]" />
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#1A73E8] text-white shrink-0">
              <GraduationCap className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                授業ワークスペース
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Firebase クラウド同期ワークスペース
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Googleアカウントでログインすると、時間割・時程設定・やることリスト・メモ・授業進捗データがFirebaseに保存され、どの端末からでも同じ環境を利用できます。
          </p>

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 leading-relaxed"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={isSigningIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-[#1A73E8] hover:bg-[#1765CC] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{isSigningIn ? 'ログイン中...' : 'Googleでログイン'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
