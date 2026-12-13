import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, UserRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  clearBrief,
  generateBrief,
  loadBrief,
  loadSecretaryConfig,
  localBrief,
  saveBrief,
  saveSecretaryConfig,
  type CachedBrief,
  type SecretaryConfig,
  type SecretaryInput,
} from '../lib/secretary';

const friendlyError = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e);
  if (/403|permission|not enabled|has not been used|API.*disabled|SERVICE_DISABLED|PERMISSION_DENIED/i.test(m))
    return '準備中です。Firebaseコンソールの「AI Logic」で Gemini Developer API を有効にしてください。';
  if (/NOT_FOUND 試したモデル/.test(m))
    return `使えるモデルがありませんでした（${m.replace('NOT_FOUND ', '')}）。しばらくしてから「更新」するか、設定でモデル名を変えてください。`;
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return '無料枠の上限に達しました。しばらくしてから「更新」してください。';
  return `生成できませんでした: ${m.replace(/\s+/g, ' ').slice(0, 600)}`;
};

interface Props {
  input: SecretaryInput;
  /** カレンダーの読み込みが終わっているか（予定を含めて生成するため） */
  ready: boolean;
  isSettingsMode: boolean;
}

export function SecretaryCard({ input, ready, isSettingsMode }: Props) {
  const { isDemo } = useAuth();
  const [cfg, setCfg] = useState<SecretaryConfig>(loadSecretaryConfig);
  const [brief, setBrief] = useState<CachedBrief | null>(() => loadBrief(input.todayKey));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef(input);
  inputRef.current = input;
  const tried = useRef(false);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const { text, model, ms } = await generateBrief(inputRef.current, cfg);
      const b = { date: inputRef.current.todayKey, text, at: Date.now(), model, ms };
      saveBrief(b);
      setBrief(b);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  // 1日1回、データがそろったら自動で作成（体験版・失敗後・設定オフでは自動実行しない）
  useEffect(() => {
    if (!cfg.enabled || isDemo || brief || !ready || tried.current) return;
    tried.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.enabled, isDemo, brief, ready]);

  const update = (patch: Partial<SecretaryConfig>) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    saveSecretaryConfig(next);
  };

  const fallback = useMemo(() => localBrief(input), [input]);
  const text = brief?.text ?? fallback;
  const when = brief ? new Date(brief.at) : null;

  if (!cfg.enabled && !isSettingsMode) return null;

  return (
    <section className="rounded-2xl bg-gradient-to-br from-violet-50 to-indigo-50 dark:from-violet-950/40 dark:to-indigo-950/30 ring-1 ring-violet-200 dark:ring-violet-900/60 shadow-md overflow-hidden">
      <div className="flex items-center gap-1.5 px-5 pt-4 pb-1">
        <UserRound className="w-4 h-4 text-violet-500" />
        <h3 className="text-xs font-bold tracking-wide text-violet-700 dark:text-violet-300">秘書</h3>
        <span className="flex-1" />
        {when && !loading && (
          <span className="text-[10px] text-slate-400 tabular-nums">
            {when.getHours()}:{String(when.getMinutes()).padStart(2, '0')} 作成
          </span>
        )}
        {cfg.enabled && !isDemo && (
          <button
            type="button"
            onClick={() => {
              clearBrief();
              setBrief(null);
              void run();
            }}
            disabled={loading}
            title="最新の情報で作り直す"
            aria-label="ブリーフを更新"
            className="p-1 rounded text-slate-500 hover:text-violet-600 hover:bg-white/60 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
      <div className="px-5 pb-5 pt-1 space-y-2">
        {cfg.enabled && (
          <p className="whitespace-pre-wrap text-xl font-medium leading-relaxed text-slate-900 dark:text-slate-50">
            {loading && !brief ? '作成中…' : text}
          </p>
        )}
        {cfg.enabled && brief?.model && (
          <p className="text-[10px] text-slate-400">
            {brief.model}
            {brief.ms ? ` ・ ${(brief.ms / 1000).toFixed(1)}秒` : ''}
          </p>
        )}
        {cfg.enabled && isDemo && <p className="text-[11px] text-slate-500">体験版ではAIを使わず、決まった形の要約を表示しています。</p>}
        {error && <p className="text-[11px] text-amber-700 dark:text-amber-400">{error}（下は、AIを使わない要約です）</p>}

        {isSettingsMode && (
          <div className="mt-2 rounded-md border border-dashed border-violet-300 dark:border-violet-800 p-2 text-[11px] space-y-1.5 text-slate-600 dark:text-slate-300">
            <p className="font-medium">秘書の設定（この端末に保存）</p>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={cfg.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
              秘書を表示する
            </label>
            <p className="text-slate-500">
              AIに送る内容: 日付・時間割（科目・時刻・リンクの表示名）・授業進捗（クラス・単元・説明）・予定/校務の件数と時刻・受信箱の件数。URL、生徒・保護者の記録は送りません。
            </p>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={cfg.sendEventTitles} onChange={(e) => update({ sendEventTitles: e.target.checked })} />
              カレンダー予定のタイトルも送る
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={cfg.sendTaskTitles} onChange={(e) => update({ sendTaskTitles: e.target.checked })} />
              校務タスクのタイトルも送る
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={cfg.sendProgressNotes} onChange={(e) => update({ sendProgressNotes: e.target.checked })} />
              授業進捗のメモ欄も送る（個人情報が入る場合は、オフのままにしてください）
            </label>
            <label className="flex items-center gap-1.5">
              モデル
              <input
                value={cfg.model}
                onChange={(e) => update({ model: e.target.value })}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 w-44 text-[11px]"
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
