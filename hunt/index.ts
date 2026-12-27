import { attemptLimit, countingScore, verdicts, type Hunt, type Target, type Attempt, type TargetConfirmation } from '../lib/hunt/contract';
import { fields, login, Problem, viewer, type Viewer } from './auth';
import { judge } from './judge';
import { photo, photoBody, photoCanPublish, purge, serve, stagePhoto, sweepUnreferencedPhotos, transcode } from './photos';

const retention = 30 * 86400000;
const missing = () => new Problem(404, '找不到這筆資料。');
const forbidden = () => new Problem(403, '現在無法執行此操作。');
const targetRemoved = () => new Problem(410, '這個目標已被幹部刪除，這次上傳不計分。請選擇其他目標。');

function schedule(env: Env) {
  return env.DB.prepare('SELECT start,end FROM event').first<NonNullable<Hunt['event']>>();
}

function phase(event: Hunt['event'], now: number): Hunt['phase'] {
  if (!event || now < event.start) return 'waiting';
  if (now < event.end) return 'open';
  return now < event.end + retention ? 'closed' : 'expired';
}

async function state(env: Env, user: Viewer, event: Hunt['event'], status: Hunt['phase']) {
  const result: Hunt = { ...user, event, phase: status, targets: [], attempts: [], ranking: [] };
  if (user.role === 'guest' || (user.self && status === 'waiting')) return Response.json(result);
  const columns = `a.seq,a.member,a.target,a.sent,a.verdict,a.score_tenths / 10.0 AS score,
    CASE WHEN a.source='judging' AND a.sent<? THEN 'judge' ELSE a.source END AS source`;
  const cutoff = Date.now() - 25000;
  const rankingStatement = env.DB.prepare(user.self
    ? 'SELECT id,nickname,solved,total FROM score_ranking ORDER BY total DESC,finished,nickname'
    : `SELECT r.id,r.nickname,solved,total,substr(m.code,-4) AS suffix FROM score_ranking r JOIN members m ON m.id=r.id
          ORDER BY total DESC,finished,r.nickname`);
  const attemptsQuery = `SELECT ${columns} FROM attempts a`;
  const [targets, attempts, ranking] = await env.DB.batch([
    env.DB.prepare('SELECT id,area FROM targets ORDER BY rowid'),
    user.self ? env.DB.prepare(`${attemptsQuery} WHERE a.member=? ORDER BY a.seq DESC`).bind(cutoff, user.self.id)
      : env.DB.prepare(`${attemptsQuery} ORDER BY a.seq DESC`).bind(cutoff),
    rankingStatement,
  ]);
  result.targets = targets.results as Target[];
  result.attempts = attempts.results as Attempt[];
  result.ranking = ranking.results as Hunt['ranking'];
  return Response.json(result);
}

async function removeTarget(req: Request, env: Env, id: string) {
  const { count, last } = await fields(req);
  if (!(count === undefined && last === undefined) &&
      (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 ||
       typeof last !== 'number' || !Number.isSafeInteger(last) || last < 0)) {
    throw new Problem(400, '請重新確認刪除目標。');
  }
  const answers = 'FROM attempts WHERE target=?';
  const saved = await env.DB.prepare(`DELETE FROM targets WHERE id=?
    AND EXISTS (SELECT 1 FROM event WHERE end > unixepoch('subsec') * 1000)
    AND (SELECT COUNT(*) ${answers})=? AND (SELECT COALESCE(MAX(seq),0) ${answers})=?`)
    .bind(id, id, count ?? 0, id, last ?? 0).run();
  if (saved.meta.changes) return Response.json({});
  const current = await env.DB.prepare(`SELECT (SELECT COUNT(*) ${answers}) AS count,
    (SELECT COALESCE(MAX(seq),0) ${answers}) AS last FROM targets WHERE id=?`)
    .bind(id, id, id).first<TargetConfirmation>();
  if (!current) throw missing();
  const event = await schedule(env);
  if (!event || event.end <= Date.now()) throw forbidden();
  return Response.json({ ...current, error: '這個目標的作答紀錄已更新，請重新確認。' }, { status: 409 });
}

async function addTarget(req: Request, env: Env, id: string, area?: string) {
  if (!area || area.length > 80) throw new Problem(400, '請填寫 80 字以內的搜尋範圍。');
  const { key, publishBy } = await stagePhoto(env, 'targets/', await photo(req, env));
  const saved = await env.DB.prepare(`INSERT INTO targets SELECT ?,?,?
    WHERE ${photoCanPublish} ON CONFLICT(id) DO NOTHING`).bind(id, area, key, publishBy).run();
  if (!saved.meta.changes && !await env.DB.prepare('SELECT 1 FROM targets WHERE id=?').bind(id).first()) {
    throw new Error('Target photo publication expired');
  }
  return Response.json({});
}

// When both original files are known, a lossy browser conversion must not
// collapse two different captures into one. Old clients only supply the JPEG.
const duplicatePhoto = `(EXISTS (SELECT 1 FROM attempts WHERE target=? AND jpeg_hash=?
                                AND (original_hash IS NULL OR ? IS NULL))
  OR EXISTS (SELECT 1 FROM attempts WHERE target=? AND original_hash=?))`;
const attemptsUsed = '(SELECT COUNT(*) FROM attempts WHERE member=? AND target=?)';

async function submit(req: Request, env: Env, ctx: ExecutionContext, member: string, target: string, request: string) {
  const previous = env.DB.prepare('SELECT seq FROM attempts WHERE member=? AND request=?').bind(member, request);
  const existing = await previous.first();
  if (existing) return Response.json(existing);
  const reference = await env.DB.prepare('SELECT photo FROM targets WHERE id=?').bind(target).first<string>('photo');
  if (!reference) throw targetRemoved();

  photoBody(req); // Reject missing, oversized or unsupported bodies before buffering.
  const jpeg = await req.arrayBuffer();
  const jpegHash = new Uint8Array(await crypto.subtle.digest('SHA-256', jpeg)).toHex();
  const original = req.headers.get('X-Original-Photo');
  const originalHash = original && /^[0-9a-f]{64}$/.test(original) ? original : null;
  const fingerprints = [target, jpegHash, originalHash, target, originalHash] as const;
  const duplicate = () => new Problem(409, '這張照片已上傳過，未扣除次數。');
  if (await env.DB.prepare(`SELECT ${duplicatePhoto} AS duplicate`).bind(...fingerprints).first('duplicate')) {
    const replay = await previous.first();
    if (replay) return Response.json(replay);
    throw duplicate();
  }
  const bytes = await transcode(new Blob([jpeg]).stream(), env);
  const { key, publishBy } = await stagePhoto(env, `members/${member}/`, bytes);
  if (req.signal.aborted) throw new Problem(499, '連線中斷，這張照片尚未送出。');
  const now = Date.now();
  // Check the cap and both fingerprints in the same write that records the
  // photo. Concurrent uploads have distinct R2 objects; only the winner is judged.
  const seq = await env.DB.prepare(`INSERT INTO attempts(member,target,request,photo,sent,jpeg_hash,original_hash)
     SELECT ?,?,?,?,?,?,? WHERE ${photoCanPublish} AND EXISTS (SELECT 1 FROM members WHERE id=?)
     AND EXISTS (SELECT 1 FROM targets WHERE id=?)
     AND EXISTS (SELECT 1 FROM event WHERE start<=? AND end>?)
     AND NOT ${duplicatePhoto} AND ${attemptsUsed} < ?
     AND NOT EXISTS (SELECT 1 FROM attempts WHERE member=? AND target=? AND sent>?)
     ON CONFLICT(member,request) DO NOTHING RETURNING seq`)
     .bind(member, target, request, key, now, jpegHash, originalHash, publishBy, member, target, now, now,
       ...fingerprints, member, target, attemptLimit, member, target, now - 3000).first<number>('seq');
  if (!seq) {
    const replay = await previous.first();
    if (replay) return Response.json(replay);
    if (!await env.DB.prepare('SELECT 1 FROM targets WHERE id=?').bind(target).first()) throw targetRemoved();
    const refusal = await env.DB.prepare(`SELECT ${duplicatePhoto} AS duplicate, ${attemptsUsed} AS used`)
      .bind(...fingerprints, member, target).first<{ duplicate: number; used: number }>();
    if (refusal?.duplicate) throw duplicate();
    if ((refusal?.used ?? 0) >= attemptLimit) throw new Problem(429, `這題已用完 ${attemptLimit} 次上傳。`);
    throw new Problem(429, '請確認活動仍開放，間隔三秒再上傳。');
  }
  const work = judge(env, seq, reference, bytes);
  ctx.waitUntil(work);
  if (!await work && !await env.DB.prepare('SELECT 1 FROM targets WHERE id=?').bind(target).first()) throw targetRemoved();
  return Response.json({ seq });
}

async function override(req: Request, env: Env, seq: string) {
  const { verdict, score } = await fields(req);
  if (typeof verdict !== 'string' || !Object.hasOwn(verdicts, verdict)) throw new Problem(400, '請選擇結果。');

  // The previous site sends only a verdict. Keep its edits working during rollout.
  let scoreTenths: number | null = null;
  if (verdict === 'wrong') scoreTenths = 0;
  if (score !== undefined && (verdict === 'right' || verdict === 'angle')) {
    if (typeof score !== 'number' || score !== Math.round(score * 10) / 10 || score < 0 || score > 100 ||
        (verdict === 'right') !== (score >= countingScore)) {
      throw new Problem(400, `請填寫 0 到 100 的角度分數，最多一位小數；答對須達 ${countingScore} 分。`);
    }
    scoreTenths = Math.round(score * 10);
  }
  const saved = await env.DB.prepare(`UPDATE attempts SET
    score_tenths=CASE WHEN ? AND verdict=? AND verdict IN ('right','angle') THEN score_tenths ELSE ? END,
    verdict=?,source='officer' WHERE seq=?`)
    .bind(score === undefined, verdict, scoreTenths, verdict, seq).run();
  if (!saved.meta.changes) throw missing();
}

async function route(req: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(req.url);
  const path = url.pathname;
  const post = req.method === 'POST';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!post && req.method !== 'GET') throw missing();
  const event = await schedule(env);
  const status = phase(event, Date.now());
  if (post && ['/join', '/restore', '/admin', '/logout'].includes(path)) {
    return login(req, env, path, !!event && (status === 'waiting' || status === 'open'));
  }
  const user = await viewer(req, env);
  if (!post && path === '/state') return state(env, user, event, status);
  if (user.role === 'guest') throw new Problem(401, '請先登入。');

  const target = path.match(/^\/targets\/([\da-f-]{36})$/);
  if (!post && target) {
    if (user.self && status === 'waiting') throw forbidden();
    return serve(env, await env.DB.prepare('SELECT photo FROM targets WHERE id=?').bind(target[1]).first('photo'));
  }
  const attempt = path.match(/^\/attempts\/(\d+)$/);
  if (!post && attempt) {
    if (status === 'expired') throw missing();
    const row = await env.DB.prepare('SELECT member,photo FROM attempts WHERE seq=?')
      .bind(attempt[1]).first<{ member: string; photo: string }>();
    if (!row || (user.self && user.self.id !== row.member)) throw forbidden();
    return serve(env, row.photo);
  }
  const upload = path.match(/^\/attempts\/([\da-f-]{36})\/([\da-f-]{36})$/);
  if (post && upload && user.self && status === 'open') {
    return submit(req, env, ctx, user.self.id, upload[1], upload[2]);
  }
  if (!post || user.role !== 'officer') throw forbidden();

  const removeTargetPath = path.match(/^\/remove-target\/([\da-f-]{36})$/);
  if (removeTargetPath) {
    if (!event || (status !== 'waiting' && status !== 'open')) throw forbidden();
    return removeTarget(req, env, removeTargetPath[1]);
  }
  if (path === '/event') {
    const { start, end } = await fields(req);
    if (status === 'expired' || typeof start !== 'number' || typeof end !== 'number' ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start ||
      end <= Date.now() - retention || end > 8640000000000000 || start < 0) {
      throw new Problem(400, '請確認活動日期，結束時間需晚於開始時間。');
    }
    await env.DB.prepare('INSERT OR REPLACE INTO event VALUES (1,?,?)').bind(start, end).run();
  } else if (target && event) {
    return addTarget(req, env, target[1], url.searchParams.get('area')?.trim());
  } else if (attempt) {
    await override(req, env, attempt[1]);
  } else {
    const remove = path.match(/^\/remove\/([\da-f-]{36})$/);
    if (!remove) throw missing();
    await env.DB.prepare('DELETE FROM members WHERE id=?').bind(remove[1]).run();
  }
  return Response.json({});
}

export default {
  async fetch(req, env, ctx) {
    if (req.headers.get('Origin') !== env.SITE) return new Response(null, { status: 403 });
    let response: Response;
    try {
      response = await route(req, env, ctx);
    } catch (error) {
      if (!(error instanceof Problem)) console.error({ event: 'hunt_request_failed' });
      const problem = error instanceof Problem ? error : new Problem(503, '服務暫時無法使用，請更新進度後再試。');
      response = Response.json({ error: problem.message }, { status: problem.status });
    }
    response.headers.set('Access-Control-Allow-Origin', env.SITE);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, X-Original-Photo');
    response.headers.set('Vary', 'Origin');
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
  },
  async scheduled(controller, env) {
    const now = controller.scheduledTime;
    if (phase(await schedule(env), now) === 'expired') await purge(env, 'members/');
    await sweepUnreferencedPhotos(env, now);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
      env.DB.prepare('DELETE FROM logins WHERE minute<?').bind(Math.floor(now / 60000)),
    ]);
  },
} satisfies ExportedHandler<Env>;
