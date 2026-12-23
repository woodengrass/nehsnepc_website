export const verdicts = {
  right: '答對了',
  angle: '東西對了，角度再調整',
  wrong: '不是這個',
  review: '等幹部確認',
};
export type Verdict = keyof typeof verdicts;
export type Target = { id: string; area: string };
export type Attempt = {
  seq: number;
  member: string;
  target: string;
  sent: number;
  verdict: Verdict;
  source: 'judging' | 'judge' | 'officer';
};
export type Hunt = {
  role: 'guest' | 'officer' | 'member';
  self?: { id: string; nickname: string; code: string };
  event: { start: number; end: number } | null;
  phase: 'waiting' | 'open' | 'closed' | 'expired';
  targets: Target[];
  attempts: Attempt[];
  ranking: { id: string; nickname: string; solved: number; suffix?: string }[];
  revision?: number;
};

export type HuntUpdate = Pick<Hunt, 'attempts' | 'ranking'> & { revision: number };
export type TargetConfirmation = { count: number; last: number };
