import type {
  BellSchedule,
  GeneralSettings,
  LessonLog,
  MemoScratchpad,
  PromptTemplate,
  SubjectConfig,
  SubjectProgressRecord,
  TodoItem,
} from '../types/workspace';

export const DEFAULT_BELL_SCHEDULES: BellSchedule[] = [
  {
    id: 'sched-normal',
    name: '通常',
    periods: [
      { period: 1, start: '09:05', end: '09:55' },
      { period: 2, start: '10:05', end: '10:55' },
      { period: 3, start: '11:05', end: '11:55' },
      { period: 4, start: '12:05', end: '12:55' },
      { period: 5, start: '13:40', end: '14:30' },
      { period: 6, start: '14:40', end: '15:30' },
    ],
  },
  {
    id: 'sched-short',
    name: '短縮',
    periods: [
      { period: 1, start: '08:50', end: '09:30' },
      { period: 2, start: '09:40', end: '10:20' },
      { period: 3, start: '10:30', end: '11:10' },
      { period: 4, start: '11:20', end: '12:00' },
      { period: 5, start: '12:45', end: '13:25' },
      { period: 6, start: '13:35', end: '14:15' },
    ],
  },
  {
    id: 'sched-quiz',
    name: '小テスト',
    periods: [
      { period: 1, start: '09:05', end: '09:50' },
      { period: 2, start: '10:00', end: '10:45' },
      { period: 3, start: '10:55', end: '11:40' },
      { period: 4, start: '11:50', end: '12:35' },
      { period: 5, start: '13:20', end: '14:05' },
      { period: 6, start: '14:15', end: '15:00' },
    ],
  },
];

export const SAMPLE_GENERAL_SETTINGS: GeneralSettings = {
  bellSchedules: DEFAULT_BELL_SCHEDULES,
  activeScheduleId: 'sched-normal',
  quickLinks: [
    { id: 'ql-claude', label: 'Claude', url: 'https://claude.ai', icon: 'lightbulb' },
    { id: 'ql-drive', label: 'Google Drive', url: 'https://drive.google.com', icon: 'folder' },
    { id: 'ql-classroom', label: 'Classroom', url: 'https://classroom.google.com', icon: 'users' },
    { id: 'ql-onedrive', label: 'OneDrive / Excel', url: 'https://onedrive.live.com', icon: 'file' },
  ],
  timetable: [
    {
      id: 'tt-mon-1',
      day: '月',
      period: 1,
      subject: '高1-A 情報Ⅰ',
      links: [
        { id: 'l-m1-1', label: 'Classroom', url: 'https://classroom.google.com' },
        { id: 'l-m1-2', label: '教材スライド', url: 'https://drive.google.com' },
      ],
    },
    {
      id: 'tt-mon-3',
      day: '月',
      period: 3,
      subject: '高2理 情報Ⅱ',
      links: [
        { id: 'l-m3-1', label: 'Colab実習', url: 'https://colab.research.google.com' },
        { id: 'l-m3-2', label: 'Drive', url: 'https://drive.google.com' },
      ],
    },
    {
      id: 'tt-tue-2',
      day: '火',
      period: 2,
      subject: '高1-B 情報Ⅰ',
      links: [
        { id: 'l-t2-1', label: 'Classroom', url: 'https://classroom.google.com' },
      ],
    },
    {
      id: 'tt-tue-5',
      day: '火',
      period: 5,
      subject: '中3 技術・情報',
      links: [
        { id: 'l-t5-1', label: 'タイピング練習', url: 'https://classroom.google.com' },
      ],
    },
    {
      id: 'tt-wed-2',
      day: '水',
      period: 2,
      subject: '高2理 情報Ⅱ',
      links: [
        { id: 'l-w2-1', label: 'Classroom', url: 'https://classroom.google.com' },
        { id: 'l-w2-2', label: '評価シート', url: 'https://docs.google.com/spreadsheets' },
      ],
    },
    {
      id: 'tt-thu-1',
      day: '木',
      period: 1,
      subject: '高1-C 情報Ⅰ',
      links: [
        { id: 'l-th1-1', label: 'Classroom', url: 'https://classroom.google.com' },
      ],
    },
    {
      id: 'tt-thu-4',
      day: '木',
      period: 4,
      subject: '高1-A 情報Ⅰ',
      links: [
        { id: 'l-th4-1', label: 'Drive', url: 'https://drive.google.com' },
      ],
    },
    {
      id: 'tt-fri-3',
      day: '金',
      period: 3,
      subject: '高2文 情報演習',
      links: [
        { id: 'l-f3-1', label: 'Classroom', url: 'https://classroom.google.com' },
        { id: 'l-f3-2', label: '提出フォーム', url: 'https://docs.google.com/forms' },
      ],
    },
  ],
};

export const SAMPLE_TODOS: TodoItem[] = [
  {
    id: 'todo-1',
    text: '高1 情報Ⅰ「2進数と情報量」小テストの採点',
    category: '採点・評価',
    done: false,
    pinned: true,
    createdAt: Date.now() - 3600_000 * 5,
  },
  {
    id: 'todo-2',
    text: '高2理 情報Ⅱ Pythonデータ分析実習の配布ノートブック確認',
    category: '授業準備',
    done: false,
    pinned: false,
    createdAt: Date.now() - 3600_000 * 3,
  },
  {
    id: 'todo-3',
    text: '情報科会議の資料をGoogleドライブへアップロード',
    category: '校務',
    done: false,
    pinned: false,
    createdAt: Date.now() - 3600_000,
  },
];

export const SAMPLE_PROMPTS: PromptTemplate[] = [
  {
    id: 'pr-1',
    title: 'Pythonコード課題のルーブリック作成',
    category: '評価・採点',
    body: `あなたは日本の高校情報科の熟練教員です。
以下の条件で、生徒の提出プログラムを評価するための4段階ルーブリック（A/B/C/D）を作成してください。

- 対象学年：{{対象学年}}
- 単元名：{{単元名}}
- 課題内容：{{課題内容}}
- 観点：知識・技能 / 思考・判断・表現 / 主体的に学習に取り組む態度`,
    createdAt: Date.now() - 86400_000 * 3,
  },
  {
    id: 'pr-2',
    title: '50分授業の展開案・発問設計',
    category: '授業設計',
    body: `{{対象学年}}の「{{単元名}}」について、50分授業の構成案を作成してください。

- 導入（5分）：生徒の身近な生活と結びつく問いかけ
- 展開（35分）：ペアワークまたはハンズオン演習を含む活動
- まとめ（10分）：確認クイズ3問と振り返りシートの設問
- 特に意識したいポイント：{{指導の重点}}`,
    createdAt: Date.now() - 86400_000 * 2,
  },
  {
    id: 'pr-3',
    title: '生徒提出物への個別フィードバック文生成',
    category: 'フィードバック',
    body: `{{対象学年}}の生徒が「{{単元名}}」の課題で提出した内容に対して、前向きで具体的なフィードバックコメント（120字程度）を3パターン作成してください。

- 良い点：{{良い点}}
- 改善アドバイス：{{改善点}}`,
    createdAt: Date.now() - 86400_000,
  },
];

export const SAMPLE_LESSON_LOGS: LessonLog[] = [
  {
    id: 'log-1',
    date: new Date().toISOString().slice(0, 10),
    className: '高1-A',
    unit: 'データの表現と2進数',
    note: '基数変換の計算問題で桁上がりにつまずく生徒が数名。次回冒頭で5分復習を入れる。',
    createdAt: Date.now() - 7200_000,
  },
  {
    id: 'log-2',
    date: new Date().toISOString().slice(0, 10),
    className: '高2理',
    unit: '情報Ⅱ：回帰分析と相関',
    note: 'pandasでのCSV読み込みまで全員完了。散布図の読み取りワークが活発だった。',
    createdAt: Date.now() - 3600_000,
  },
];

export const SAMPLE_MEMO: MemoScratchpad = {
  content: '・放課後 PC教室3のChromebook充電確認\n・次回テスト範囲：教科書p.42〜p.68',
  updatedAt: Date.now(),
};

export const SAMPLE_SUBJECTS: SubjectConfig[] = [
  {
    id: 'subj-info1',
    name: '高1 情報Ⅰ',
    classes: ['高1-A', '高1-B', '高1-C'],
    icon: 'book',
    createdAt: Date.now() - 86400_000 * 10,
  },
  {
    id: 'subj-info2',
    name: '高2理 情報Ⅱ',
    classes: ['高2-理1', '高2-理2'],
    icon: 'flask',
    createdAt: Date.now() - 86400_000 * 9,
  },
  {
    id: 'subj-jh3',
    name: '中3 技術・情報',
    classes: ['中3-1', '中3-2'],
    icon: 'pen',
    createdAt: Date.now() - 86400_000 * 8,
  },
];

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const SAMPLE_PROGRESS_RECORDS: SubjectProgressRecord[] = [
  {
    id: 'prog-1',
    subjectId: 'subj-info1',
    date: TODAY_ISO,
    className: '高1-A',
    lessonNo: '第8回',
    unit: 'データの表現と2進数（基数変換）',
    status: '完了',
    note: '演習プリントp.12まで完了。次回は文字コードから。',
    createdAt: Date.now() - 7200_000,
  },
  {
    id: 'prog-2',
    subjectId: 'subj-info1',
    date: TODAY_ISO,
    className: '高1-B',
    lessonNo: '第8回',
    unit: 'データの表現と2進数（基数変換）',
    status: '途中',
    note: '2進数→10進数は終了、16進数は次回冒頭10分で扱う。',
    createdAt: Date.now() - 5400_000,
  },
  {
    id: 'prog-3',
    subjectId: 'subj-info1',
    date: TODAY_ISO,
    className: '高1-C',
    lessonNo: '第7回',
    unit: '情報量とビット・バイト',
    status: '完了',
    note: '祝日分1コマ遅れ。次回第8回を実施。',
    createdAt: Date.now() - 3600_000,
  },
  {
    id: 'prog-4',
    subjectId: 'subj-info2',
    date: TODAY_ISO,
    className: '高2-理1',
    lessonNo: '第6回',
    unit: 'Pythonによる回帰分析と相関',
    status: '完了',
    note: 'Colab上で散布図と相関係数の算出まで確認済み。',
    createdAt: Date.now() - 1800_000,
  },
];

export const INFO_UNIT_PLAN_PRESET = [
  { lessonNo: '第1回', unit: '情報社会の特質と情報モラル・知的財産権', hours: '1', description: 'デジタル社会のルールと著作権・肖像権の基本' },
  { lessonNo: '第2回', unit: 'メディアリテラシーと情報の信憑性評価', hours: '1', description: 'ファクトチェックの手法と情報発信の責任' },
  { lessonNo: '第3回', unit: 'コンピュータの構成と5大装置の動作原理', hours: '1', description: 'CPU・メモリ・ストレージ・入出力装置' },
  { lessonNo: '第4回', unit: 'データのディジタル化と基数変換（2進数・16進数）', hours: '1', description: 'ビットとバイト、10進数との相互変換実習' },
  { lessonNo: '第5回', unit: '画像・音声データの表現と圧縮技術', hours: '1', description: '画素・階調・標本化・量子化・符号化' },
  { lessonNo: '第6回', unit: '情報通信ネットワークとインターネットの構造', hours: '1', description: 'LAN・WAN、IPアドレス、ルータ、DNS' },
  { lessonNo: '第7回', unit: '情報セキュリティと暗号化技術', hours: '1', description: '共通鍵・公開鍵暗号、パスワード管理、マルウェア対策' },
  { lessonNo: '第8回', unit: 'アルゴリズムの基礎と流れ図（順次・分岐・反復）', hours: '1', description: 'アルゴリズムのトレースとフローチャート記述' },
  { lessonNo: '第9回', unit: 'プログラミング実践① 変数と条件分岐', hours: '1', description: '基本構文の実装とコンパイル・実行' },
  { lessonNo: '第10回', unit: 'プログラミング実践② ループ処理と配列', hours: '1', description: 'リスト構造の活用と探索・整列アルゴリズム' },
  { lessonNo: '第11回', unit: 'データの収集・整理とスプレッドシート分析', hours: '1', description: '散布図・相関・回帰分析を用いた課題解決' },
  { lessonNo: '第12回', unit: '情報デザインとプレゼンテーション発表・評価', hours: '1', description: '視覚的伝達の工夫と相互ルーブリック評価' },
];

export const SOUGOU_UNIT_PLAN_PRESET = [
  { lessonNo: '第1回', unit: '探究ガイダンスとテーマ検討', hours: '1', description: '探究プロセスの把握と関心分野のブレインストーミング' },
  { lessonNo: '第2回', unit: '問いの具体化とリサーチクエスチョンの設定', hours: '1', description: '「なぜ」「どのように」を深掘りする仮説の設定' },
  { lessonNo: '第3回', unit: '情報収集と先行事例・統計データの調査', hours: '1', description: '信頼性の高い学術・公的データ収集の手法' },
  { lessonNo: '第4回', unit: '情報整理・分析とマインドマップ作成', hours: '1', description: '収集した要素の関連付けと課題の構造化' },
  { lessonNo: '第5回', unit: '中間報告とピアレビュー（グループ内討議）', hours: '1', description: '進捗の共有と他者視点からのフィードバック' },
  { lessonNo: '第6回', unit: '解決策・提言の立案とスライド資料作成', hours: '1', description: '根拠に基づく提案とスライドデザイン' },
  { lessonNo: '第7回', unit: '探究成果ポスターセッション・発表会', hours: '1', description: '発表と質疑応答、ルーブリック評価' },
  { lessonNo: '第8回', unit: '探究プロセスの振り返りとポートフォリオまとめ', hours: '1', description: '学びの自己評価と今後の学習課題の明確化' },
];

export const GENERAL_UNIT_PLAN_PRESET = [
  { lessonNo: '第1回', unit: 'オリエンテーション・シラバス説明と学習目標', hours: '1', description: '年間の学習の流れ、評価規準、提出物の確認' },
  { lessonNo: '第2回', unit: '基礎単元① 基本概念の理解と要点整理', hours: '1', description: '教科書の基本事項の確認と例題演習' },
  { lessonNo: '第3回', unit: '基礎単元② 基本問題の演習と解法の定着', hours: '1', description: 'ワークシートを用いた個別・ペア演習' },
  { lessonNo: '第4回', unit: '応用単元① 発展的課題と実践的アプローチ', hours: '1', description: '複合的な思考力を養う応用問題' },
  { lessonNo: '第5回', unit: '応用単元② グループワークと協働的検討', hours: '1', description: '意見交換と多角的な視点の共有' },
  { lessonNo: '第6回', unit: '小テスト・振り返りとつまずきポイントの解消', hours: '1', description: '理解度チェックと弱点補強解説' },
  { lessonNo: '第7回', unit: '総合演習と定期考査対策まとめ', hours: '1', description: '頻出パターンの確認と総まとめ問題' },
  { lessonNo: '第8回', unit: '考査返却・解説と次期目標シート作成', hours: '1', description: '採点結果の分析と次期学習計画の策定' },
];
