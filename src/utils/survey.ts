import type { CustomerSurvey } from '../types';

export interface SurveyRatingBucket {
  rating: 1 | 2 | 3 | 4 | 5;
  count: number;
  percent: number;
}

export interface SurveyStats {
  total: number;
  average: number;
  breakdown: SurveyRatingBucket[];
}

export function computeSurveyStats(surveys: ReadonlyArray<CustomerSurvey>): SurveyStats {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let total = 0;

  for (const item of surveys) {
    const raw = Math.round(Number(item?.rating));
    if (!Number.isFinite(raw) || raw < 1 || raw > 5) continue;
    counts[raw] += 1;
    sum += raw;
    total += 1;
  }

  const average = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;
  const breakdown: SurveyRatingBucket[] = ([5, 4, 3, 2, 1] as const).map((rating) => ({
    rating,
    count: counts[rating],
    percent: total > 0 ? Math.round((counts[rating] / total) * 100) : 0,
  }));

  return { total, average, breakdown };
}
