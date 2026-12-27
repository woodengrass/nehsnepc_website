export const verdicts = {
  right: '答對了',
  angle: '東西對了，角度再調整',
  wrong: '不是這個',
  review: '等幹部確認',
};
export type Verdict = keyof typeof verdicts;
export const attemptLimit = 5;
export const countingScore = 50;
export type Target = { id: string; area: string };
export type Attempt = {
  seq: number;
  member: string;
  target: string;
  sent: number;
  verdict: Verdict;
  score: number | null;
  source: 'judging' | 'judge' | 'officer';
};
export type Hunt = {
  role: 'guest' | 'officer' | 'member';
  self?: { id: string; nickname: string; code: string };
  event: { start: number; end: number } | null;
  phase: 'waiting' | 'open' | 'closed' | 'expired';
  targets: Target[];
  attempts: Attempt[];
  ranking: { id: string; nickname: string; solved: number; total: number; suffix?: string }[];
};

export type TargetConfirmation = { count: number; last: number };
