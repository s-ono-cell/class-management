import { fiscalYear, ymdOf } from './archive';

/** 年度の導入前に作られたデータは、この年度のものとして扱う */
export const LEGACY_FY = 2026;
export const fyOf = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 2000 && v <= 2200 ? v : LEGACY_FY);
export const currentFy = () => fiscalYear(ymdOf(Date.now()));
export const fyLabel = (fy: number) => `${fy}年度`;
