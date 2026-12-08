import type { SubjectConfig } from '../types/workspace';

export const SUBJECT_COLORS: { hex: string; label: string }[] = [
  { hex: '#EF4444', label: '赤' },
  { hex: '#F97316', label: 'オレンジ' },
  { hex: '#EAB308', label: '黄' },
  { hex: '#22C55E', label: '緑' },
  { hex: '#14B8A6', label: 'ティール' },
  { hex: '#06B6D4', label: '水色' },
  { hex: '#3B82F6', label: '青' },
  { hex: '#8B5CF6', label: '紫' },
  { hex: '#EC4899', label: 'ピンク' },
  { hex: '#64748B', label: 'グレー' },
];

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function hexToRgba(hex: string, alpha: number): string {
  if (!HEX_COLOR_RE.test(hex)) return 'transparent';
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** 時間割のコマ名（教科名＋クラス名）から、最も長く一致する教科の色を返す */
export function findSubjectColor(slotSubject: string, subjects: SubjectConfig[]): string | undefined {
  let best: SubjectConfig | undefined;
  for (const s of subjects) {
    if (!s.color) continue;
    if (slotSubject === s.name || slotSubject.startsWith(s.name)) {
      if (!best || s.name.length > best.name.length) best = s;
    }
  }
  return best?.color;
}
