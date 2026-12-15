const norm = (t: string) => t.normalize('NFKC').replace(/[\s　()（）・,、_-]/g, '').toLowerCase();

/** 時間割のコマ名（例: 「総合 中3B」）から、授業進捗の教科とクラスを探す */
export function matchSubject<T extends { name: string; classes: string[] }>(slotName: string, subjects: T[]): { sub: T; cls: string | null } | null {
  const n = norm(slotName);
  const exact = subjects.find((s) => norm(s.name) === n);
  const cands = subjects.filter((s) => norm(s.name) && n.includes(norm(s.name))).sort((a, b) => norm(b.name).length - norm(a.name).length);
  const sub = exact ?? cands[0];
  if (!sub) return null;
  const cls = sub.classes.filter((c) => norm(c) && n.includes(norm(c))).sort((a, b) => norm(b).length - norm(a).length)[0] ?? null;
  return { sub, cls };
}
