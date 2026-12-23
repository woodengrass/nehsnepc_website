import type { Hunt } from '../lib/hunt/contract';

export class Problem extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function fields(req: Request) {
  if (req.headers.get('content-type') !== 'application/json' ||
      !(Number(req.headers.get('content-length')) > 0 && Number(req.headers.get('content-length')) <= 2048)) {
    throw new Problem(400, '請確認輸入格式。');
  }
  const data = await req.json<Record<string, unknown>>().catch(() => null);
  if (!data || typeof data !== 'object') throw new Problem(400, '請確認輸入格式。');
  return data;
}

function cookieName(env: Env) {
  return env.SITE.startsWith('https:') ? '__Host-hunt' : 'local-hunt';
}

function cookie(req: Request, env: Env) {
  return req.headers.get('cookie')?.split(/;\s*/).find(c => c.startsWith(`${cookieName(env)}=`))?.split('=')[1] ?? '';
}

function sessionResponse(env: Env, token: string, seconds: number) {
  const secure = env.SITE.startsWith('https:') ? '; Secure' : '';
  return Response.json({}, { headers: {
    'Set-Cookie': `${cookieName(env)}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${seconds}${secure}`,
  } });
}

export type Viewer = Pick<Hunt, 'role' | 'self'>;

export async function viewer(req: Request, env: Env): Promise<Viewer> {
  const token = cookie(req, env);
  const row = token && await env.DB.prepare(`SELECT s.member AS id, m.nickname, m.code FROM sessions s
    LEFT JOIN members m ON m.id=s.member WHERE token=? AND expires>?`)
    .bind(token, Date.now()).first<NonNullable<Hunt['self']>>();
  if (!row) return { role: 'guest' };
  return row.id === null ? { role: 'officer' } : { role: 'member', self: row };
}

const invalid = () => new Problem(401, '密碼或個人代碼不正確。');

async function checkPassword(input: unknown, secret: string, minimum: number) {
  if (typeof input !== 'string' || !secret || secret.length < minimum) throw invalid();
  const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  if (!crypto.subtle.timingSafeEqual(await digest(input), await digest(secret))) throw invalid();
}

function loginSource(address: string | null) {
  if (!address?.includes(':')) return address;
  // Parse both compressed and expanded addresses before taking the network.
  const host = URL.parse(`http://[${address}]/`)?.hostname;
  if (!host) return address;
  const [head, tail] = host.slice(1, -1).split('::');
  const words = head ? head.split(':') : [];
  if (tail !== undefined) {
    const suffix = tail ? tail.split(':') : [];
    words.push(...Array<string>(8 - words.length - suffix.length).fill('0'), ...suffix);
  }
  return `${words.slice(0, 4).join(':')}::/64`;
}

function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), n => alphabet[n & 31]).join('');
}

export async function login(req: Request, env: Env, path: string, canJoin: boolean) {
  if (path === '/logout') {
    await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(cookie(req, env)).run();
    return sessionResponse(env, '', 0);
  }
  const data = await fields(req);
  // Separate lanes for officers, joining and recovery. Allow a whole class on one NAT.
  const minute = Math.floor(Date.now() / 60000);
  const bucket = `${path}:${loginSource(req.headers.get('CF-Connecting-IP'))}`;
  const tries = await env.DB.prepare(`INSERT INTO logins VALUES (?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET minute=excluded.minute,
    tries=CASE WHEN minute=excluded.minute THEN tries+1 ELSE 1 END RETURNING tries`)
    .bind(bucket, minute).first<number>('tries');
  if (!tries || tries > (path === '/admin' ? 10 : 120)) throw new Problem(429, '登入太頻繁，請稍等一分鐘。');

  const token = crypto.randomUUID();
  const seconds = path === '/admin' ? 43200 : 31 * 86400;
  const expires = Date.now() + seconds * 1000;
  if (path === '/admin') {
    await checkPassword(data.password, env.ADMIN_PASSWORD, 12);
    if (env.ADMIN_PASSWORD === env.EVENT_PASSWORD) throw invalid();
    await env.DB.prepare('INSERT INTO sessions VALUES (?,NULL,?)').bind(token, expires).run();
  } else if (path === '/restore') {
    const code = String(data.code).replace(/[-\s]/g, '').toUpperCase();
    const saved = await env.DB.prepare('INSERT INTO sessions SELECT ?,id,? FROM members WHERE code=?')
      .bind(token, expires, code).run();
    if (!saved.meta.changes) throw invalid();
  } else {
    await checkPassword(data.password, env.EVENT_PASSWORD, 6);
    if (!canJoin) throw new Problem(403, '現在無法加入活動。');
    const name = typeof data.nickname === 'string' ? data.nickname.normalize('NFKC').trim() : '';
    if (!name || name.length > 20 || /[\p{Cc}\p{Cf}]/u.test(name)) throw new Problem(400, '請輸入 1 至 20 字的暱稱。');
    const id = crypto.randomUUID();
    const [joined] = await env.DB.batch([
      env.DB.prepare('INSERT INTO members VALUES (?,?,?) ON CONFLICT(nickname) DO NOTHING').bind(id, name, newCode()),
      env.DB.prepare('INSERT INTO sessions SELECT ?,id,? FROM members WHERE id=?').bind(token, expires, id),
    ]);
    if (!joined.meta.changes) throw new Problem(409, '這個暱稱已有人使用，請換一個或用代碼找回進度。');
  }
  return sessionResponse(env, token, seconds);
}
