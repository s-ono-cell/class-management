import { Timestamp } from 'firebase/firestore';

const UID = 'demo-user';

function iso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 体験版の初回データ（校務タスク・単元計画）。時間割・教科・進捗などは既存のサンプル投入で補う */
export function seedDemoStore(put: (path: string, data: Record<string, unknown>) => void) {
  const now = Timestamp.now();

  const tasks: [string, string, string, string, number, string][] = [
    ['担任・学級', '三者面談の日程調整表を配布', 'todo', 'important', 3, '希望日時を回収して来週中に確定'],
    ['担任・学級', '学級通信 第5号', 'doing', 'normal', 5, ''],
    ['校務分掌 (教務・探究)', '探究活動 中間報告会の会場確認', 'doing', 'important', 2, '体育館か視聴覚室。機材の事前確認も'],
    ['校務分掌 (教務・探究)', '成績処理システムの入力締切', 'todo', 'urgent', 1, '全クラス分を提出'],
    ['校務分掌 (教務・探究)', '時間割変更の周知', 'done', 'normal', -2, ''],
    ['部活動 (情報研究部)', 'コンテスト参加申込', 'review', 'important', 6, '顧問印が必要'],
    ['部活動 (情報研究部)', 'PC室の備品点検', 'todo', 'normal', 12, ''],
    ['私学行事・入試広報', '学校説明会 資料のレビュー', 'review', 'urgent', 0, '広報担当へ回付'],
    ['私学行事・入試広報', '体験授業の教材準備', 'todo', 'normal', 15, ''],
    ['運営委員会・会議', '運営委員会 提出議題のまとめ', 'doing', 'normal', 4, ''],
    ['運営委員会・会議', '前回議事録の確認', 'done', 'normal', -5, ''],
  ];
  tasks.forEach(([category, title, status, priority, off, note], i) => {
    put(`users/${UID}/staffTasks/demo-task-${i + 1}`, {
      ownerId: UID,
      title,
      category,
      status,
      priority,
      dueDate: iso(off),
      note,
      order: i + 1,
      ...(status === 'done' ? { completedAt: now } : {}),
      createdAt: now,
      updatedAt: now,
    });
  });

  const units: [string, string, string, string][] = [
    ['単元1', '情報社会と私たち', '4', '情報の特性、メディアリテラシー、情報モラル'],
    ['単元2', '情報デザイン', '6', 'ピクトグラム、Webページ、UIの考え方'],
    ['単元3', 'データの表現と2進数', '6', '基数変換・文字コード・画像と音のデジタル化'],
    ['単元4', 'アルゴリズムとプログラミング', '10', '順次・分岐・反復、関数、探索とソート'],
    ['単元5', 'ネットワークとセキュリティ', '6', 'プロトコル、暗号、認証'],
    ['単元6', 'データの活用', '8', '表計算・統計・データベースの基礎'],
  ];
  units.forEach(([lessonNo, unit, hours, description], i) => {
    put(`users/${UID}/unitPlans/demo-unit-${i + 1}`, {
      ownerId: UID,
      subjectId: 'subj-info1',
      order: i + 1,
      lessonNo,
      unit,
      hours,
      description,
      createdAt: now,
      updatedAt: now,
    });
  });

  // 去年の今頃に完了したタスク（「去年の今頃」の表示用）
  const ly = new Date();
  ly.setFullYear(ly.getFullYear() - 1);
  ly.setDate(ly.getDate() + 3);
  const lyTs = Timestamp.fromMillis(ly.getTime());
  [['校務分掌 (教務・探究)', '期末考査の問題原稿 提出'], ['担任・学級', '冬休みの課題・連絡プリント配布']].forEach(([category, title], i) => {
    put(`users/${UID}/staffTasks/demo-lastyear-${i + 1}`, {
      ownerId: UID, title, category, status: 'done', priority: 'normal', dueDate: '', note: '',
      order: 100 + i, completedAt: lyTs, createdAt: lyTs, updatedAt: lyTs,
    });
  });

  const m = new Date().getMonth() + 1;
  const recs: [string, string, number, string][] = [
    ['学校説明会 資料作成', '私学行事・入試広報', m, 'mid'],
    ['三者面談の準備', '担任・学級', m === 12 ? 1 : m + 1, 'early'],
    ['探究 年度末発表会', '校務分掌 (教務・探究)', 2, 'late'],
    ['入試広報 体験授業', '私学行事・入試広報', 8, 'mid'],
  ];
  recs.forEach(([title, category, month, period], i) => {
    put(`users/${UID}/staffRecurring/demo-rec-${i + 1}`, {
      ownerId: UID, title, category, month, period, note: '', lastAddedYear: 0, createdAt: now, updatedAt: now,
    });
  });

  put(`users/${UID}/staffNotes/demo-note-1`, {
    ownerId: UID, kind: 'meeting', title: '運営委員会 提案: 冬季講習の日程', date: iso(4),
    body: '■ 提案内容（何を・なぜ）\n冬季講習を12/25〜27に実施したい。受験直前の補習ニーズが高いため。\n\n■ 根拠・準備した資料\n昨年度の参加率、希望調査の結果\n\n■ 結果（採用 / 修正 / 見送り）と理由\n（会議後に記入）\n\n■ 次にやること（かんばんへ転記）\n- 教務へ時間割案を確認\n', createdAt: now, updatedAt: now,
  });
  put(`users/${UID}/staffNotes/demo-note-2`, {
    ownerId: UID, kind: 'handover', title: '情報研究部 引き継ぎ', date: '',
    body: '■ 概要\n週2回活動。PC室を使用。\n\n■ 年間の流れ\n- 6月 コンテスト申込\n- 11月 文化祭展示\n\n■ 注意点\n- PC室の鍵は職員室で貸出\n', createdAt: now, updatedAt: now,
  });

  // 「あとで」受信箱（放置日数の表示例として古い項目を含める）
  const DAY = 86400000;
  [
    ['名簿の修正（欠席者の欄）', '山田先生', 4],
    ['体験授業のアンケート用紙を印刷', '', 1],
    ['プリンタ室の鍵を返却', '生徒（情報研究部）', 0],
  ].forEach(([text, from, ago], i) => {
    put(`users/${UID}/inboxItems/demo-inbox-${i + 1}`, {
      ownerId: UID, text, from, createdAt: Timestamp.fromMillis(Date.now() - Number(ago) * DAY),
    });
  });

  // 今日の定型カード（URLはダミー）
  const card = (id: string, title: string, links: { label: string; url: string }[], weekdays: number[], startDate: string, endDate: string, once: boolean, order: number) =>
    put(`users/${UID}/todayCards/${id}`, {
      ownerId: UID, title, links, weekdays, startDate, endDate, once, doneDate: '', order, createdAt: now, updatedAt: now,
    });
  const d0 = new Date();
  const isoOff = (off: number) => {
    const x = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + off);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  card('demo-card-1', '出席簿の確認（朝のうちに）', [
    { label: '2年A組 出席簿', url: 'https://example.com/attendance/a?date={date8}' },
    { label: '2年B組 出席簿', url: 'https://example.com/attendance/b?date={date8}' },
    { label: '欠席連絡（2学年）', url: 'https://example.com/contact?date={date}&grade=2' },
  ], [1, 2, 3, 4, 5], '', '', false, 1);
  card('demo-card-2', '成績入力（期間中）', [{ label: '成績入力画面', url: 'https://example.com/grades' }], [], isoOff(-3), isoOff(14), true, 2);

  // 校務やること・ファイルリンク
  ['無線APのファームウェア更新計画', '生徒用Chromebookの貸出台帳を更新', '新入生アカウントの発行リスト作成'].forEach((text, i) => {
    put(`users/${UID}/staffTodos/demo-stodo-${i + 1}`, { ownerId: UID, text, done: i === 2, createdAt: Timestamp.fromMillis(Date.now() - (3 - i) * 1000), updatedAt: now });
  });
  [
    ['ネットワーク管理', 'ネットワーク構成図', 'https://drive.google.com/drive/folders/demo'],
    ['ネットワーク管理', 'AP設置場所一覧', 'https://docs.google.com/spreadsheets/d/demo'],
    ['ネットワーク管理', '無線チャネル', 'https://docs.google.com/presentation/d/demo'],
    ['生徒端末・アカウント', '端末管理台帳', 'https://docs.google.com/spreadsheets/d/demo2'],
    ['生徒端末・アカウント', 'アカウント発行手順', 'https://docs.google.com/document/d/demo'],
  ].forEach(([group, label, url], i) => {
    put(`users/${UID}/staffLinks/demo-slink-${i + 1}`, { ownerId: UID, group, label, url, createdAt: Timestamp.fromMillis(Date.now() - (5 - i) * 1000), updatedAt: now });
  });

  // 任意タイトルのコマ（教科に連動しない予定・リンク付き）
  put(`users/${UID}/timetableSlots/demo-slot-meeting`, {
    ownerId: UID, day: '水', period: 5, subject: '職員会議',
    links: [{ id: 'demo-slot-link-1', label: '議事メモ', url: 'https://docs.google.com' }],
    createdAt: now, updatedAt: now,
  });

  // 朝（0限）の枠: 朝にやることへのリンク（URLはダミー）
  ['月', '火', '水', '木', '金'].forEach((day, i) => {
    put(`users/${UID}/timetableSlots/demo-slot-morning-${i + 1}`, {
      ownerId: UID, day, period: 0, subject: '朝',
      links: [
        { id: `demo-morning-a-${i}`, label: '出席簿', url: 'https://example.com/attendance' },
        { id: `demo-morning-b-${i}`, label: '欠席連絡', url: 'https://example.com/contact' },
      ],
      createdAt: now, updatedAt: now,
    });
  });

  const logs: [number, string, string, string, string, string[], string, boolean][] = [
    [-1, '高1', 'A組', 'T.S', 'student', ['面談', '学習'], '情報Ⅰの課題提出が遅れがち。放課後に10分の個別フォローを実施し、次回の提出日を本人と確認。', true],
    [-3, '高1', 'B組', '12番', 'parent', ['保護者連絡', '欠席・遅刻'], '欠席連絡の電話。体調不良で2日間休み。復帰後に授業プリントを渡す。', false],
    [-6, '高2', '理1', 'M.K', 'student', ['進路'], '情報系学部の志望相談。オープンキャンパス情報を共有。', true],
    [-9, '高1', 'C組', 'Y.N', 'other', ['生活'], 'PC室での機器の扱いについて注意。本人は理解した様子。', false],
  ];
  logs.forEach(([off, grade, className, initials, kind, tags, body, followUp], i) => {
    put(`users/${UID}/studentLogs/demo-log-${i + 1}`, {
      ownerId: UID, date: iso(off), grade, className, initials, kind, tags, body, followUp, createdAt: now, updatedAt: now,
    });
  });
}
