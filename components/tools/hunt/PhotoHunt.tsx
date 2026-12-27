'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, HuntRequestError, preparePhoto, progress, request } from '@/lib/hunt/client';
import { attemptLimit, countingScore, verdicts, type Attempt, type Hunt, type Target, type TargetConfirmation, type Verdict } from '@/lib/hunt/contract';
import styles from './hunt.module.css';

type Refresh = () => Promise<void>;
const phases = { waiting: '尚未開始', open: '活動進行中', closed: '活動已結束', expired: '活動已結束，社員照片已到期' };
const number = (n: number) => String(n).padStart(2, '0');
const date = (ms: number) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16);
const time = (ms: number) => date(ms).slice(5).replace('T', ' ');
function result(a: Attempt) {
  if (a.source === 'judging') return '比對中…';
  const label = verdicts[a.verdict];
  return a.score != null ? `${label} · 角度 ${a.score} 分` : a.verdict === 'review' ? label : `${label} · 未評分`;
}

function HuntForm({ children, label, submit, refresh, clear = false }: {
  children: ReactNode;
  label: string;
  submit: (data: FormData) => Promise<void>;
  refresh: Refresh;
  clear?: boolean;
}) {
  const active = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (active.current) return;
    active.current = true;
    const form = e.currentTarget;
    setSending(true);
    setError('');
    try {
      await submit(new FormData(form));
      if (clear) form.reset();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作未完成，請重試。');
    } finally {
      active.current = false;
      setSending(false);
    }
  }
  return (
    <form onSubmit={send}>
      <fieldset disabled={sending}>
        {children}
        <button className={styles.action}>{sending ? '處理中，請稍候…' : label}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function Login({ refresh }: { refresh: Refresh }) {
  const [mode, setMode] = useState('join');
  return (
    <section className={styles.login}>
      <div>
        <h2>在校園裡，找到同一個角度。</h2>
        <p>依照照片和搜尋範圍找出目標。物品相同且角度達 {countingScore} 分才計分，每題取最高有效分數。每題最多上傳 {attemptLimit} 張不同照片，每次請間隔三秒。</p>
        <p className={styles.note}>暱稱會列在排行榜上。請避開人臉與個資，照片交由 OpenAI 比對，只有本人與幹部可在本站查看。社員照片於活動結束 30 天後刪除。</p>
      </div>
      <div>
        <div className={styles.tabs}>
          {Object.entries({ join: '首次參加', restore: '找回進度', admin: '幹部登入' }).map(([id, label]) =>
            <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}
        </div>
        <HuntForm key={mode} label={mode === 'join' ? '加入活動' : mode === 'admin' ? '進入管理' : '恢復登入'}
          submit={data => request(`/${mode}`, Object.fromEntries(data))} refresh={refresh}>
          {mode === 'join' && <label>暱稱<input required name="nickname" maxLength={20} autoComplete="nickname" /></label>}
          {mode === 'restore'
            ? <label>個人代碼<input required name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} /></label>
            : <label>{mode === 'join' ? '活動密碼' : '幹部密碼'}<input required type="password" name="password" autoComplete="current-password" /></label>}
        </HuntForm>
      </div>
    </section>
  );
}

function Photo({ path, alt }: { path: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <button onClick={() => setFailed(false)}>{alt}載入失敗，點此重試</button>;
  // Only the browser has the session cookie; the Next image proxy cannot fetch these.
  // eslint-disable-next-line @next/next/no-img-element
  return <img crossOrigin="use-credentials" src={api + path} alt={alt}
    onError={() => setFailed(true)} loading="lazy" decoding="async" />;
}

function Upload({ target, refresh, onTargetRemoved }: {
  target?: Target; refresh: Refresh; onTargetRemoved?: (message: string) => void;
}) {
  const id = useRef('');
  async function upload(data: FormData) {
    const file = data.get('photo');
    if (!(file instanceof File) || !file.size) throw new Error('請先選擇照片。');
    const photo = await preparePhoto(file);
    id.current ||= crypto.randomUUID();
    const path = target ? `/attempts/${target.id}/${id.current}`
      : `/targets/${id.current}?area=${encodeURIComponent(String(data.get('area')))}`;
    try {
      // Hash the selected file before browser-specific resizing and JPEG encoding.
      const original = target ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
        byte => byte.toString(16).padStart(2, '0')).join('') : undefined;
      await request(path, photo, original);
    } catch (error) {
      if (!(error instanceof HuntRequestError) || error.status !== 410 || !onTargetRemoved) throw error;
      onTargetRemoved(error.message);
    }
    id.current = '';
  }
  return (
    <HuntForm submit={upload} refresh={refresh} clear label={target ? '上傳比對' : '新增目標'}>
      {!target && <label>搜尋範圍<input name="area" required maxLength={80} placeholder="例：圖書館一樓走廊" /></label>}
      <label>{target ? '拍照或選擇照片' : '選擇目標照片'}
        <input name="photo" type="file" accept="image/*" required onChange={() => { id.current = ''; }} />
      </label>
    </HuntForm>
  );
}

function Member({ hunt, refresh }: { hunt: Hunt; refresh: Refresh }) {
  const self = hunt.self!;
  const [message, setMessage] = useState('');
  const rank = hunt.ranking.find(row => row.id === self.id);
  return (
    <>
      <div className={styles.identity}>
        <div className={styles.row}>
          <strong>{self.nickname}</strong>
          {hunt.phase !== 'waiting' && <span>總分 {rank?.total ?? 0} 分 · 已完成 {rank?.solved ?? 0} / {hunt.targets.length}</span>}
        </div>
        <code aria-label="我的個人代碼">{self.code.match(/.{4}/g)?.join('-')}</code>
        <p>請截圖保存個人代碼，換手機或領獎時出示。勿分享給他人。</p>
      </div>
      {message && <p role="alert">{message}</p>}
      {hunt.phase === 'waiting' ? <p>活動開始後，這裡會自動顯示目標。</p> : <>
        <details className={styles.rank}>
          <summary>排行榜 · {hunt.ranking.length} 人</summary>
          <ol>{hunt.ranking.map((r, i) => (
            <li key={r.id} className={styles.row}>
              <span>{number(i + 1)}　{r.nickname}</span><span>{r.total} 分</span>
            </li>
          ))}</ol>
          <p className={styles.note}>每題最高有效分數加總，同分時先達到該總分者優先。</p>
        </details>
        <div className={styles.targets}>
          {hunt.targets.map((target, i) => {
            const attempts = hunt.attempts.filter(a => a.target === target.id);
            const latest = attempts[0];
            const available = Math.max(0, attemptLimit - attempts.length);
            const scores = attempts.flatMap(a => a.score == null ? [] : [a.score]);
            return (
              <article key={target.id} aria-labelledby={target.id}>
                <h2 id={target.id}><span>{number(i + 1)}</span>{target.area}</h2>
                <Photo path={`/targets/${target.id}`} alt={`目標：${target.area}`} />
                <p role="status">{latest ? result(latest) : '尚未作答'}</p>
                <p>本題最高角度分數：{scores.length ? `${Math.max(...scores)} 分` : '—'}</p>
                {hunt.phase === 'open' && <>
                  <p>本題剩餘 {available} 次上傳</p>
                  {available > 0 && <Upload target={target} refresh={refresh} onTargetRemoved={setMessage} />}
                </>}
                {latest && <details>
                  <summary>我的紀錄 · {attempts.length} 次</summary>
                  {attempts.map(a => <figure key={a.seq}>
                    <figcaption>{time(a.sent)}　{result(a)}{a.source === 'officer' && '（幹部判定）'}</figcaption>
                    {hunt.phase !== 'expired' && <Photo path={`/attempts/${a.seq}`} alt="我上傳的照片" />}
                  </figure>)}
                </details>}
              </article>
            );
          })}
          {!hunt.targets.length && <p>幹部尚未新增目標。</p>}
        </div>
      </>}
    </>
  );
}

function ReviewDecision({ attempt, refresh }: { attempt: Attempt; refresh: Refresh }) {
  const [verdict, setVerdict] = useState(attempt.verdict);
  const needsScore = verdict === 'right' || verdict === 'angle';
  return (
    <HuntForm label="儲存判定" refresh={refresh} submit={data => request(`/attempts/${attempt.seq}`, {
      verdict, score: needsScore ? Number(data.get('score')) : verdict === 'wrong' ? 0 : null,
    })}>
      <label>判定結果
        <select name="verdict" value={verdict} onChange={e => setVerdict(e.target.value as Verdict)}>
          {Object.entries(verdicts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {needsScore && <label>角度分數
        <input name="score" type="number" inputMode="decimal" step="0.1" required
          min={verdict === 'right' ? countingScore : 0} max={verdict === 'right' ? 100 : countingScore - 0.1}
          defaultValue={attempt.score ?? ''} />
      </label>}
    </HuntForm>
  );
}

function Review({ attempt, target, expired, refresh }: {
  attempt: Attempt; target: Target; expired: boolean; refresh: Refresh;
}) {
  return (
    <article className={styles.review} aria-label={`${target.area}：${result(attempt)}`}>
      <h3>{target.area} · {result(attempt)}</h3>
      <p className={styles.note}>{time(attempt.sent)}　{attempt.source === 'officer' ? '幹部判定' : '社員上傳'}</p>
      {!expired && <>
        <div className={styles.compare}>
          <figure><figcaption>目標</figcaption><Photo path={`/targets/${target.id}`} alt={`目標：${target.area}`} /></figure>
          <figure><figcaption>社員作品</figcaption><Photo path={`/attempts/${attempt.seq}`} alt="社員作品" /></figure>
        </div>
        <ReviewDecision key={`${attempt.verdict}:${attempt.score}`} attempt={attempt} refresh={refresh} />
      </>}
    </article>
  );
}

function Officer({ hunt, refresh }: { hunt: Hunt; refresh: Refresh }) {
  const { event, ranking, targets, attempts } = hunt;
  const expired = hunt.phase === 'expired';
  const canRemoveTarget = hunt.phase === 'waiting' || hunt.phase === 'open';
  const [error, setError] = useState('');
  async function remove(id: string, name: string) {
    if (!confirm(`確定刪除「${name}」及所有照片與進度？無法復原。`)) return;
    setError('');
    try {
      await request(`/remove/${id}`);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function deleteTarget(target: Target) {
    setError('');
    const answers = attempts.filter(attempt => attempt.target === target.id);
    let confirmation: TargetConfirmation = { count: answers.length, last: answers[0]?.seq ?? 0 };
    for (;;) {
      if (confirmation.count &&
          !confirm(`確定刪除「${target.area}」？將一併刪除 ${confirmation.count} 筆作答紀錄與照片，無法復原。`)) return;
      try {
        await request(`/remove-target/${target.id}`, confirmation);
        await refresh();
        return;
      } catch (e) {
        if (e instanceof HuntRequestError && e.confirmation) {
          confirmation = e.confirmation;
          continue;
        }
        setError((e as Error).message);
        return;
      }
    }
  }
  return (
    <div className={styles.officer}>
      <div>
        {!expired && <details open={!event} key={event ? 'saved' : 'new'}>
          <summary>活動時間（台灣）</summary>
          <HuntForm refresh={refresh} label="儲存時間" submit={data => request('/event', {
            start: Date.parse(`${data.get('start')}:00+08:00`),
            end: Date.parse(`${data.get('end')}:00+08:00`),
          })}>
            <label>開始時間<input name="start" type="datetime-local" required defaultValue={event ? date(event.start) : ''} /></label>
            <label>結束時間<input name="end" type="datetime-local" required defaultValue={event ? date(event.end) : ''} /></label>
          </HuntForm>
        </details>}
        {event && <details open={!ranking.length} key={ranking.length ? 'live' : 'setup'}>
          <summary>目標照片 · {targets.length}</summary>
          {!expired && <Upload refresh={refresh} />}
          {targets.map(target => <figure key={target.id}>
            <figcaption>{target.area}</figcaption>
            <Photo path={`/targets/${target.id}`} alt={`目標：${target.area}`} />
            {canRemoveTarget && <button className={styles.remove} aria-label={`刪除目標：${target.area}`}
              onClick={() => deleteTarget(target)}>刪除目標</button>}
          </figure>)}
        </details>}
      </div>
      <section>
        <h2>參加名單 · {ranking.length}</h2>
        {error && <p role="alert">{error}</p>}
        {ranking.map((member, i) => {
          const work = attempts.filter(a => a.member === member.id);
          const pending = work.filter(a => a.verdict === 'review' && a.source !== 'judging').length;
          return (
            <details key={member.id}>
              <summary>{number(i + 1)}　{member.nickname}　{member.total} 分 · {member.solved} / {targets.length}
                {pending > 0 && <strong>　待確認 {pending}</strong>}
              </summary>
              <p>領獎核對 · 代碼末四碼 {member.suffix}</p>
              {work.map(a => <Review key={a.seq} attempt={a} refresh={refresh} expired={expired}
                target={targets.find(t => t.id === a.target)!} />)}
              <button className={styles.remove} aria-label={`刪除${member.nickname}`}
                onClick={() => remove(member.id, member.nickname)}>刪除參加者</button>
            </details>
          );
        })}
      </section>
    </div>
  );
}

export default function PhotoHunt() {
  const [hunt, setHunt] = useState<Hunt>();
  const [error, setError] = useState('');
  const generation = useRef(0);
  const loading = useRef(false);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    loading.current = true;
    try {
      const data = await progress();
      if (current === generation.current) {
        setHunt(data);
        setError('');
      }
    } catch (e) {
      if (current === generation.current) setError((e as Error).message);
    } finally {
      if (current === generation.current) loading.current = false;
    }
  }, []);
  useEffect(() => {
    const update = () => { if (!document.hidden && !loading.current) void refresh(); };
    update();
    const timer = setInterval(update, 28000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);
  return (
    <main className={styles.hunt}>
      <header>
        <Link href="/tools">← 工具索引　/　PHOTO HUNT</Link>
        <h1>拍目標物</h1>
        <div className={styles.row}>
          <div>
            {hunt && <strong>{hunt.role === 'officer' && '幹部管理 · '}{phases[hunt.phase]}</strong>}
            {hunt?.event && <p className={styles.note}>{time(hunt.event.start)} — {time(hunt.event.end)}（台灣）</p>}
          </div>
          <div className={styles.row}>
            <button onClick={() => refresh()}>更新進度</button>
            {hunt && hunt.role !== 'guest' && <button onClick={async () => {
              try {
                await request('/logout');
                setHunt(previous => previous && {
                  role: 'guest', event: previous.event, phase: previous.phase, targets: [], attempts: [], ranking: [],
                });
                // refresh advances the generation before fetching, invalidating any signed-in response.
                await refresh();
              } catch (e) {
                setError((e as Error).message);
              }
            }}>登出</button>}
          </div>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      {!hunt && !error && <p>正在讀取活動…</p>}
      {hunt?.role === 'guest' && <Login refresh={refresh} />}
      {hunt?.role === 'officer' && <Officer hunt={hunt} refresh={refresh} />}
      {hunt?.role === 'member' && <Member hunt={hunt} refresh={refresh} />}
    </main>
  );
}
