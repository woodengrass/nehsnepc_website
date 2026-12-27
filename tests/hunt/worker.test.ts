import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import sharp from 'sharp';
import { decisionPrompt, decisionQuestions, localHunt, migrateHunt, simulateJudge } from '../../scripts/local_hunt';
import type { Hunt } from '../../lib/hunt/contract';

const origin = 'http://127.0.0.1:3000';
const minute = 60_000;
const photo = await sharp('public/images/generated/hero-1280.webp').jpeg()
  .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 45/1 0/1' } }).toBuffer();

function distinctPhoto(index: number) {
  return sharp({ create: { width: 64, height: 64, channels: 3,
    background: { r: index, g: 110, b: 255 - index } } }).jpeg().toBuffer();
}

test('only five recorded photos are allowed, even when the last slot races', async t => {
  const { join, addTarget, runtime, calls } = await event(t);
  const player = await join('First');
  const other = await join('Second');
  const target = await addTarget();
  const db = await runtime.getD1Database('DB');
  const upload = () => `/attempts/${target}/${crypto.randomUUID()}`;
  const original = await distinctPhoto(20);
  await player.post(upload(), original);
  for (const member of [player, other]) {
    const duplicate = await member.request(upload(), original);
    assert.equal(duplicate.status, 409);
    assert.match((await duplicate.json()).error, /已上傳過，未扣除次數/);
  }
  assert.equal(calls(), 1);
  assert.equal((await other.state()).attempts.length, 0);
  assert.equal((await player.request(upload(), await distinctPhoto(40))).status, 429);
  for (const color of [60, 80, 100]) {
    await db.prepare('UPDATE attempts SET sent=sent-3001').run();
    await player.post(upload(), await distinctPhoto(color));
  }
  assert.deepEqual((await player.state()).attempts.map(a => a.verdict), ['review', 'wrong', 'angle', 'right']);
  await db.prepare('UPDATE attempts SET sent=sent-3001').run();
  const contenders = await Promise.all([120, 140, 160].map(distinctPhoto));
  const slots = await Promise.all(contenders.map(image => player.request(upload(), image)));
  assert.deepEqual(slots.map(r => r.status).sort(), [200, 429, 429]);
  for (const refused of slots.filter(r => !r.ok)) assert.match((await refused.json()).error, /已用完 5 次/);
  await db.prepare('UPDATE attempts SET sent=sent-3001').run();
  assert.equal((await player.request(upload(), await distinctPhoto(180))).status, 429);
  assert.equal((await player.state()).attempts.length, 5);
  assert.equal(calls(), 5);
});

test('two browsers selecting the same original cannot both record it for one target', async t => {
  const { join, addTarget, calls, officer } = await event(t);
  const [first, second] = await Promise.all([join('First'), join('Second')]);
  const target = await addTarget();
  const fingerprint = { 'X-Original-Photo': randomBytes(32).toString('hex') };
  const race = await Promise.all([first, second].map(async (member, i) =>
    member.request(`/attempts/${target}/${crypto.randomUUID()}`, await distinctPhoto(40 + i * 20), fingerprint)));
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
  assert.equal(calls(), 1);
  assert.equal((await officer.state()).attempts.length, 1);
  const [next, sharedJpeg] = race[0].ok ? [second, 40] : [first, 60];
  const distinct = await next.request(`/attempts/${target}/${crypto.randomUUID()}`, await distinctPhoto(sharedJpeg),
    { 'X-Original-Photo': randomBytes(32).toString('hex') });
  assert.equal(distinct.status, 200, 'distinct originals may collapse to the same resized JPEG');
  const otherTarget = await addTarget();
  const other = await second.request(`/attempts/${otherTarget}/${crypto.randomUUID()}`, await distinctPhoto(60), fingerprint);
  assert.equal(other.status, 200, 'fingerprints are scoped to the target');
});

test('best counting scores set the ranking and lower later scores leave ties alone', async t => {
  const { join, addTarget, officer, runtime } = await event(t);
  const target = await addTarget();
  const secondTarget = await addTarget();
  const first = await join('Zulu');
  const second = await join('Alpha');
  for (const [i, player] of [first, second, first, second].entries()) {
    await player.post(`/attempts/${i < 2 ? target : secondTarget}/${crypto.randomUUID()}`, await distinctPhoto(i));
  }
  const frame = async () => (await officer.state()).ranking.map(row => [row.nickname, row.total]);
  const [pending, wrong, angle, right] = (await officer.state()).attempts;
  assert.deepEqual([right, angle, wrong, pending].map(a => [a.verdict, a.score]),
    [['right', 72.5], ['angle', 49.9], ['wrong', 0], ['review', null]]);
  assert.deepEqual(await frame(), [['Zulu', 72.5], ['Alpha', 0]]);
  await officer.post(`/attempts/${angle.seq}`, { verdict: 'right', score: 72.5 });
  assert.deepEqual(await frame(), [['Zulu', 72.5], ['Alpha', 72.5]]);
  const db = await runtime.getD1Database('DB');
  await db.prepare('UPDATE attempts SET sent=sent-3001').run();
  await first.post(`/attempts/${target}/${crypto.randomUUID()}`, await distinctPhoto(11));
  const later = (await first.state()).attempts[0];
  await officer.post(`/attempts/${later.seq}`, { verdict: 'right', score: 50 });
  assert.deepEqual(await frame(), [['Zulu', 72.5], ['Alpha', 72.5]]);
  await officer.post(`/attempts/${pending.seq}`, { verdict: 'right', score: 65.1 });
  assert.deepEqual(await frame(), [['Alpha', 137.6], ['Zulu', 72.5]]);
  assert.equal((await officer.request(`/attempts/${pending.seq}`, { verdict: 'right', score: 49.9 })).status, 400);
  assert.deepEqual(await frame(), [['Alpha', 137.6], ['Zulu', 72.5]]);
  await officer.post(`/attempts/${pending.seq}`, { verdict: 'review', score: null });
  assert.deepEqual(await frame(), [['Zulu', 72.5], ['Alpha', 72.5]]);
  await officer.post(`/attempts/${right.seq}`, { verdict: 'wrong', score: 0 });
  assert.deepEqual(await frame(), [['Alpha', 72.5], ['Zulu', 50]], '50 counts when it is the best score');
});

test('the simulator rejects requests missing any required OpenAI input', async () => {
  const judge = simulateJudge('local-test-key');
  const image = (await sharp(photo).resize(32).webp().toBuffer()).toString('base64');
  const part = (data: string) => ({ type: 'input_image', detail: 'high', image_url: `data:image/webp;base64,${data}` });
  const body = {
    model: 'gpt-6-luna', questions: decisionQuestions,
    input: [{ role: 'user', content: [decisionPrompt, part(image), part(image)] }],
  };
  const send = (payload: object, authorization?: string) => judge.fetch(new Request('https://api.openai.com/v1/decisions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authorization && { Authorization: authorization }) },
    body: JSON.stringify(payload),
  }));
  const auth = 'Bearer local-test-key';
  assert.deepEqual([
    (await send({ input: [] })).status,
    (await send(body)).status,
    (await send({ ...body, model: undefined }, auth)).status,
    (await send({ ...body, questions: [...decisionQuestions].reverse() }, auth)).status,
    (await send({ ...body, input: [{ role: 'user', content: [part(image), part(image)] }] }, auth)).status,
    (await send({ ...body, input: [{ role: 'user', content: [decisionPrompt, part(image), part('')] }] }, auth)).status,
    (await send({ ...body, max_output_tokens: 128 }, auth)).status,
    judge.calls(),
  ], [401, 401, 400, 400, 400, 400, 400, 0]);
  assert.equal((await send(body, auth)).status, 200);
});

test('scoring migration preserves a scheduled event and its old answers without inventing points', async t => {
  const local = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: 'export default { fetch() { return new Response(); } }', d1Databases: ['DB'],
  }));
  t.after(() => local.dispose());
  const db = await local.getD1Database('DB');
  await migrateHunt(db, '0002');
  const start = Date.parse('2026-12-30T14:10:00+08:00');
  const end = Date.parse('2026-12-30T15:00:00+08:00');
  await db.batch([
    db.prepare('INSERT INTO event VALUES (1,?,?)').bind(start, end),
    db.prepare("INSERT INTO members VALUES ('m','舊社員','old-code')"),
    db.prepare("INSERT INTO targets VALUES ('t','教室','targets/t')"),
    db.prepare("INSERT INTO sessions VALUES ('old-session','m',?)").bind(end),
    db.prepare(`INSERT INTO attempts(member,target,request,photo,sent,verdict,source) VALUES
      ('m','t','one','members/m/one',?,'right','judge'),('m','t','two','members/m/two',?,'review','judging')`)
      .bind(start, start + 3000),
  ]);
  const original = (await db.prepare('SELECT * FROM attempts ORDER BY seq').all()).results;
  await migrateHunt(db);
  assert.deepEqual(await db.prepare('SELECT start,end FROM event').first(), { start, end });
  assert.equal(await db.prepare("SELECT member FROM sessions WHERE token='old-session'").first('member'), 'm');
  assert.equal(await db.prepare("SELECT photo FROM targets WHERE id='t'").first('photo'), 'targets/t');
  assert.deepEqual((await db.prepare('SELECT * FROM attempts ORDER BY seq').all()).results,
    original.map(row => ({ ...row, score_tenths: null, jpeg_hash: null, original_hash: null })));
  assert.equal(await db.prepare('SELECT solved FROM ranking').first('solved'), 1, 'old Worker can still read the board');
  assert.deepEqual(await db.prepare('SELECT nickname,solved,total FROM score_ranking').first(),
    { nickname: '舊社員', solved: 1, total: 0 });
  await db.prepare("UPDATE attempts SET verdict='wrong',source='officer' WHERE seq=1").run();
  await db.prepare("INSERT INTO attempts(member,target,request,photo,sent) VALUES ('m','t','three','members/m/three',?)")
    .bind(start + 6000).run();
  assert.equal(await db.prepare('SELECT COUNT(*) AS count FROM attempts').first('count'), 3, 'old Worker can still write');
});

async function event(t: TestContext, start = Date.now() - minute, wrap?: (entry: string) => string) {
  const local = await localHunt(origin, 0, false, wrap);
  t.after(() => local.runtime.dispose());
  const end = Date.now() + 2 * minute;
  function phone() {
    let cookie = '';
    function request(path: string, data?: object, extra?: Record<string, string>, signal?: AbortSignal) {
      return fetch(local.url + path, {
        method: data ? 'POST' : 'GET',
        headers: { origin, cookie, 'Content-Type': Buffer.isBuffer(data) ? 'image/jpeg' : 'application/json', ...extra },
        body: Buffer.isBuffer(data) ? new Uint8Array(data) : JSON.stringify(data),
        signal,
      });
    }
    async function post(path: string, data: object) {
      const response = await request(path, data);
      assert.equal(response.status, 200, `${path}: ${await response.text()}`);
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    }
    const state = async (): Promise<Hunt> => (await request('/state')).json();
    return { request, post, state, cookie: () => cookie };
  }
  const officer = phone();
  await officer.post('/admin', { password: local.admin });
  await officer.post('/event', { start, end });
  async function addTarget() {
    const id = crypto.randomUUID();
    await officer.post(`/targets/${id}?area=campus`, photo);
    return id;
  }
  async function join(nickname: string) {
    const member = phone();
    await member.post('/join', { nickname, password: local.password });
    return member;
  }
  return { ...local, phone, join, officer, addTarget, end };
}

test('opening, membership, private originals, unique names, retries and a failed judge', async t => {
  const { phone, join, officer, addTarget, password, calls, end } = await event(t, Date.now() + minute);
  const target = await addTarget();
  const path = `/targets/${target}`;
  const first = await join('Z');
  assert.equal((await first.request(path)).status, 403);
  assert.deepEqual((await first.state()).targets, []);
  assert.equal((await phone().request('/join', { password, nickname: ' Z ' })).status, 409);
  await officer.post('/event', { start: Date.now() - minute, end });
  assert.equal((await phone().request(path)).status, 401);
  const targetPhoto = await first.request(path);
  assert.ok((await sharp(photo).metadata()).exif?.includes(Buffer.from('25880400', 'hex'))); // GPS IFD
  assert.equal((await sharp(await targetPhoto.arrayBuffer()).metadata()).exif, undefined);
  const send = `/attempts/${target}/${crypto.randomUUID()}`;
  await Promise.all([first.post(send, photo), first.post(send, photo)]);
  assert.equal((await first.request(`/attempts/${target}/${crypto.randomUUID()}`, photo)).status, 409);
  assert.equal(calls(), 1);
  assert.deepEqual((await first.state()).attempts.map(a => a.verdict), ['right']);
  const second = await join('B');
  assert.equal((await second.request('/attempts/1')).status, 403);
  assert.deepEqual((await second.state()).attempts, []);
  for (const [i, member] of [second, await join('C'), await join('D')].entries()) {
    await member.post(`/attempts/${target}/${crypto.randomUUID()}`, await sharp(photo).flop().modulate({ hue: (i + 1) * 35 }).jpeg().toBuffer());
  }
  assert.equal(calls(), 4);
  const { attempts } = await officer.state();
  assert.deepEqual(attempts.map(a => a.verdict), ['review', 'wrong', 'angle', 'right']);
  const stored = await officer.request(`/attempts/${attempts[0].seq}`);
  const image = await sharp(await stored.arrayBuffer()).metadata();
  assert.equal(image.width, 960);
  assert.equal(image.exif, undefined);
  await officer.post('/attempts/2', { verdict: 'right', score: 72.5 });
  const tied = [['Z', 1], ['B', 1]];
  assert.deepEqual((await second.state()).ranking.slice(0, 2).map(r => [r.nickname, r.solved]), tied, 'member finish order');
  assert.deepEqual((await officer.state()).ranking.slice(0, 2).map(r => [r.nickname, r.solved]), tied, 'officer finish order');
  await officer.post('/attempts/1', { verdict: 'wrong', score: 0 });
  await first.post(send, photo);
  assert.equal((await first.state()).ranking[0].nickname, 'B');
  assert.equal((await first.state()).attempts[0].verdict, 'wrong');
  assert.equal(calls(), 4);
});

test('joining accepts a six-character secret while five characters and a short officer secret are refused', async t => {
  const { phone } = await event(t, undefined, entry => `
    import worker from ${JSON.stringify(entry)};
    export default {
      fetch(req, env, ctx) {
        return worker.fetch(req, {
          ...env,
          EVENT_PASSWORD: req.headers.get('x-test-event-secret') ?? env.EVENT_PASSWORD,
          ADMIN_PASSWORD: req.headers.get('x-test-admin-secret') ?? env.ADMIN_PASSWORD,
        }, ctx);
      },
    };
  `);
  const member = phone();
  const good = await member.request('/join', { nickname: 'Six', password: 'f6m3x9' }, { 'x-test-event-secret': 'f6m3x9' });
  const short = await member.request('/join', { nickname: 'Five', password: 'f6m3x' }, { 'x-test-event-secret': 'f6m3x' });
  const shortAdmin = 'f6m3x9c7k4d';
  const validAdmin = `${shortAdmin}v`;
  const rejected = await member.request('/admin', { password: shortAdmin }, { 'x-test-admin-secret': shortAdmin });
  const officer = await member.request('/admin', { password: validAdmin }, { 'x-test-admin-secret': validAdmin });
  assert.deepEqual([good.status, short.status, rejected.status, officer.status], [200, 401, 401, 200]);
});

test('join, restore and officer login limits share an IPv6 /64 and keep other networks separate', async t => {
  const { phone, runtime } = await event(t);
  const viewer = phone();
  const db = await runtime.getD1Database('DB');
  for (const [lane, limit] of [['join', 120], ['restore', 120], ['admin', 10]] as const) {
    const ipv6 = (ip: string) => viewer.request(`/${lane}`, { code: 'wrong', password: 'wrong' }, { 'CF-Connecting-IP': ip });
    const first = await ipv6('2001:0DB8:0005:0000:abcd:0:0:1');
    assert.equal(first.status, 401);
    await db.prepare('UPDATE logins SET tries=?, minute=? WHERE bucket LIKE ?')
      .bind(limit, Math.floor(Date.now() / 60_000), `/${lane}:%`).run();
    const same = await ipv6('2001:db8:5::2');
    const different = await ipv6('2001:db8:5:1::3');
    assert.deepEqual([same.status, different.status], [429, 401], lane);
  }
  const ipv4 = (ip: string) => viewer.request('/join', { password: 'wrong' }, { 'CF-Connecting-IP': ip });
  assert.equal((await ipv4('192.0.2.8')).status, 401);
  await db.prepare("UPDATE logins SET tries=120, minute=? WHERE bucket='/join:192.0.2.8'")
    .bind(Math.floor(Date.now() / 60_000)).run();
  assert.deepEqual([(await ipv4('192.0.2.8')).status, (await ipv4('192.0.2.9')).status], [429, 401]);
});

test('30 simultaneous uploads record the expected scores in each of five rounds', async t => {
  const { join, officer, addTarget, calls } = await event(t);
  const members = await Promise.all(Array.from({ length: 30 }, (_, i) => join(`M${i}`)));
  const images = await Promise.all(members.map((_, i) => distinctPhoto(i * 7)));
  const cycle = ['right:72.5', 'angle:49.9', 'wrong:0', 'review:null', 'right:86.2', 'review:null', 'review:null', 'review:null'];
  for (let round = 1; round <= 5; round++) {
    const id = await addTarget();
    await Promise.all(members.map((member, i) => member.post(`/attempts/${id}/${crypto.randomUUID()}`, images[i])));
    const results = (await officer.state()).attempts.filter(a => a.target === id);
    assert.equal(results.length, 30);
    assert.equal(new Set(results.map(a => a.member)).size, 30);
    assert.equal(results.filter(a => a.source === 'judge').length, 30);
    assert.equal(calls(), round * 30);
    const expected = members.map((_, i) => cycle[((round - 1) * 30 + i) % cycle.length]);
    assert.deepEqual(results.map(a => `${a.verdict}:${a.score}`).sort(), expected.sort(), `round ${round}: verdicts and scores`);
    t.diagnostic(`round ${round}: all 30 scores and verdicts match; 0 unexpected failures`);
  }
});

test('scheduled cleanup removes member objects at end + 30 days and preserves targets', async t => {
  const { join, addTarget, end, runtime } = await event(t);
  const member = await join('E');
  await member.post(`/attempts/${await addTarget()}/${crypto.randomUUID()}`, photo);
  const worker = await runtime.getWorker();
  const bucket = await runtime.getR2Bucket('PHOTOS');
  const cutoff = end + 30 * 24 * 60 * minute;
  await worker.scheduled({ scheduledTime: new Date(cutoff - 1) });
  assert.equal((await bucket.list()).objects.length, 2);
  await worker.scheduled({ scheduledTime: new Date(cutoff) });
  const keys = (await bucket.list()).objects.map(o => o.key);
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^targets\//);
});

// Run the real bundled handlers against Miniflare D1/R2. Fail an operation either
// before it executes or after storage commits but before the handler sees its result.
function storageFaults(entry: string) {
  return `
import worker from ${JSON.stringify(entry)};

function faultEnvironment(req, env) {
  const fault = req.headers.get('x-storage-fault');
  const scheduledTime = Number(req.headers.get('x-scheduled-time'));
  if (!fault && !scheduledTime) return env;
  const wrap = (binding, label, methods) => new Proxy(binding, {
    get(target, method) {
      if (!methods.includes(method)) return Reflect.get(target, method);
      return async (...args) => {
        if (fault === 'before:' + label(method)) throw new Error(fault);
        if (fault === 'race:get' && method === 'get') await removeDuringUpload();
        const result = await target[method](...args);
        if (fault === 'race:put' && method === 'put') await removeDuringUpload();
        if (fault === 'after:' + label(method)) throw new Error(fault);
        if (fault === 'disconnect:put' && method === 'put') {
          await scheduler.wait(15000);
          throw new Error('test upload did not disconnect');
        }
        if (fault === 'sweep:put' && method === 'put') {
          await worker.scheduled({ scheduledTime: Date.now() }, env);
          if (!await env.PHOTOS.head(args[0])) throw new Error('sweep removed an in-progress upload');
        }
        return result;
      };
    },
  });
  async function removeDuringUpload() {
    const id = new URL(req.url).pathname.split('/')[2];
    const url = new URL('/remove-target/' + id, req.url);
    const headers = { origin: env.SITE, cookie: req.headers.get('x-race-officer'), 'content-type': 'application/json' };
    const run = body => {
      const json = JSON.stringify(body);
      return worker.fetch(new Request(url, { method: 'POST', body: json,
        headers: { ...headers, 'content-length': String(json.length) } }), env, {});
    };
    const first = await run({});
    const status = first.status === 409 ? (await run(await first.json())).status : first.status;
    if (status !== 200) throw new Error('Could not remove target during the upload: ' + status);
  }
  const DB = {
    batch: env.DB.batch.bind(env.DB),
    prepare(sql) {
      const operations = {
        'SELECT seq FROM attempts': 'replay',
        'SELECT photo FROM targets WHERE id=': 'reference',
        'INSERT INTO attempts': 'attempt',
        'INSERT INTO targets': 'target',
        'UPDATE attempts SET verdict=': 'judge',
        'DELETE FROM members': 'remove',
        'DELETE FROM targets': 'remove-target',
        'SELECT key AS photo': 'references',
      };
      const prefix = Object.keys(operations).find(prefix => sql.trimStart().startsWith(prefix));
      const label = () => operations[prefix];
      // Advance D1's clock along with the synthetic scheduled event or simulate
      // an INSERT that reached D1 after the publication window had closed.
      const clock = scheduledTime && label() === 'references' ? scheduledTime
        : fault === 'expire:' + label() ? Date.now() + 120000 : 0;
      const statement = env.DB.prepare(clock ? sql.replace("unixepoch('subsec') * 1000", String(clock)) : sql);
      if (!prefix || !fault?.endsWith(':' + label())) return statement;
      return {
        first: wrap(statement, label, ['first']).first,
        bind: (...args) => wrap(statement.bind(...args), label, ['first', 'run', 'all']),
      };
    },
  };
  const IMAGES = fault === 'images:quota' ? {
    input() { throw Object.assign(new Error('Images quota'), { code: 9422 }); },
  } : env.IMAGES;
  const PHOTOS = wrap(env.PHOTOS, method => method, ['put', 'get', 'list', 'delete']);
  return { ...env, DB, IMAGES, PHOTOS };
}

export default {
  async fetch(req, env, ctx) {
    const bindings = faultEnvironment(req, env);
    if (new URL(req.url).pathname !== '/test-scheduled') return worker.fetch(req, bindings, ctx);
    try {
      await worker.scheduled({ scheduledTime: Number(req.headers.get('x-scheduled-time')) }, bindings);
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
`;
}

function meterStorage(entry: string) {
  return `
import worker from ${JSON.stringify(entry)};
export default {
  async fetch(req, env, ctx) {
    if (!req.headers.has('x-meter')) return worker.fetch(req, env, ctx);
    const started = performance.now();
    const counts = { read: 0, written: 0, d1: 0, get: 0, put: 0, list: 0, delete: 0, images: 0 };
    const statements = new WeakMap();
    function count(result) {
      counts.read += result.meta.rows_read;
      counts.written += result.meta.rows_written;
      return result;
    }
    function statement(sql) {
      function bind(inner) {
        const wrapped = {
          bind: (...args) => bind(inner.bind(...args)),
          all: async () => { counts.d1++; return count(await inner.all()); },
          run: async () => { counts.d1++; return count(await inner.run()); },
          async first(column) {
            counts.d1++;
            const row = count(await inner.all()).results[0];
            return column ? row?.[column] ?? null : row ?? null;
          },
        };
        statements.set(wrapped, inner);
        return wrapped;
      }
      return bind(env.DB.prepare(sql));
    }
    const DB = {
      prepare: statement,
      async batch(queries) {
        counts.d1++;
        return (await env.DB.batch(queries.map(query => statements.get(query)))).map(count);
      },
    };
    const PHOTOS = new Proxy(env.PHOTOS, {
      get(target, method) {
        return (...args) => { counts[method]++; return target[method](...args); };
      },
    });
    const IMAGES = { input(body) { counts.images++; return env.IMAGES.input(body); } };
    const bindings = { ...env, DB, PHOTOS, IMAGES };
    let result;
    if (new URL(req.url).pathname === '/test-scheduled') {
      await worker.scheduled({ scheduledTime: Date.now() + 10 * 60000 }, bindings);
      result = new Response(null, { status: 204 });
    } else {
      result = await worker.fetch(req, bindings, ctx);
    }
    result.headers.set('x-meter', JSON.stringify({ ...counts, wall: performance.now() - started }));
    return result;
  },
};
`;
}

test('measure the Paid event budget and keep member history reads bounded at 1,000 attempts', async t => {
  const { runtime, officer, join, phone, password, addTarget, end } = await event(t, undefined, meterStorage);
  const members = await Promise.all(Array.from({ length: 30 }, (_, i) => join(`Budget ${i}`)));
  const member = members[0];
  const targets = await Promise.all(Array.from({ length: 20 }, () => addTarget()));
  const ids = await Promise.all(members.map(async member => (await member.state()).self!.id));
  const db = await runtime.getD1Database('DB');
  const bucket = await runtime.getR2Bucket('PHOTOS');
  const sent = Date.now() - minute;
  const keys = Array.from({ length: 1000 }, (_, i) => `members/${ids[i % 30]}/${crypto.randomUUID()}`);
  await db.batch(keys.map((key, i) => db.prepare(`INSERT INTO attempts(member,target,request,photo,sent,verdict,source,score_tenths)
    VALUES (?,?,?,?,?,'right','judge',725)`).bind(ids[i % 30], targets[Math.floor(i / 30) % 20], crypto.randomUUID(), key, sent)));
  for (let i = 0; i < keys.length; i += 25) {
    await Promise.all(keys.slice(i, i + 25).map(key => bucket.put(key, 'seed photo')));
  }
  const metered = async (player: typeof officer, path: string, status: number, body?: object) => {
    const response = await player.request(path, body, { 'x-meter': '1' });
    const metrics = JSON.parse(response.headers.get('x-meter')!) as {
      read: number; written: number; d1: number; get: number; put: number; list: number; delete: number;
      images: number; wall: number;
    };
    assert.equal(response.status, status, `${path}: ${response.status}`);
    return { response, metrics };
  };
  const initialMember = await member.state();
  const initialOfficer = await officer.state();
  assert.equal(initialOfficer.attempts.length, 1000);
  const ownSeq = initialMember.attempts[0].seq;
  const override = await metered(officer, `/attempts/${ownSeq}`, 200, { verdict: 'wrong' });
  const memberFull = await metered(member, '/state', 200);
  const officerFull = await metered(officer, '/state', 200);
  const oldRanking = await db.prepare('SELECT id,nickname,solved FROM ranking ORDER BY solved DESC,finished,nickname').all();
  const newRanking = await db.prepare('SELECT id,nickname,solved,total FROM score_ranking ORDER BY total DESC,finished,nickname').all();
  assert.ok(newRanking.meta.rows_read <= oldRanking.meta.rows_read, 'scoring does not add ranking reads on the same workload');
  const current = await memberFull.response.json() as Hunt;
  assert.equal(current.attempts.find(attempt => attempt.seq === ownSeq)?.verdict, 'wrong');
  assert.ok(current.attempts.every(attempt => attempt.member === initialMember.self?.id));
  const image = await metered(member, `/attempts/${ownSeq}`, 200);
  const cron = await metered(officer, '/test-scheduled', 204);
  const noisy = await sharp(randomBytes(1280 * 1280 * 3), {
    raw: { width: 1280, height: 1280, channels: 3 },
  }).jpeg({ quality: 95 }).toBuffer();
  const submit = await metered(member, `/attempts/${targets[0]}/${crypto.randomUUID()}`, 200, noisy);
  const create = await metered(officer, `/targets/${crypto.randomUUID()}?area=new`, 200, noisy);
  const transient = phone();
  const login = await metered(transient, '/join', 200, { nickname: 'Spare', password });
  const targetDeletion = await metered(officer, `/remove-target/${targets[19]}`, 409, {});
  const remove = await metered(officer, `/remove-target/${targets[19]}`, 200, await targetDeletion.response.json());

  const metrics = {
    memberFull: memberFull.metrics, officerFull: officerFull.metrics,
    override: override.metrics, image: image.metrics, cron: cron.metrics, submit: submit.metrics,
    create: create.metrics, login: login.metrics, deletePrompt: targetDeletion.metrics, remove: remove.metrics,
  };
  t.diagnostic(`D1/R2 operation metadata and local Worker wall ms: ${JSON.stringify(metrics)}`);
  assert.ok(memberFull.metrics.read + 500 < officerFull.metrics.read, 'member history must not scan all attempts');
  assert.equal(memberFull.metrics.written + officerFull.metrics.written, 0);

  const perScreen = Math.ceil(8 * 3600 / 28);
  const refreshes = 32 * perScreen;
  const uploads = 1000;
  const runs = 288; // Every five minutes for the full UTC day.
  const photoReads = 2 * (32 * 20 + 3 * uploads); // Each permitted viewer loads each photo twice.
  const requests = refreshes + 2 * (uploads * 2 + 20 * 3 + 32) + 2 * uploads + 40 + photoReads + runs + 32;
  const reads = ((perScreen + 1) * 30 + uploads) * memberFull.metrics.read +
    ((perScreen + 1) * 2 + uploads + 40) * officerFull.metrics.read + runs * cron.metrics.read +
    photoReads * image.metrics.read + uploads * (submit.metrics.read + override.metrics.read) +
    20 * (create.metrics.read + targetDeletion.metrics.read + remove.metrics.read) + 32 * login.metrics.read;
  const writes = uploads * (submit.metrics.written + override.metrics.written) + runs * cron.metrics.written +
    20 * (create.metrics.written + remove.metrics.written) + 32 * login.metrics.written;
  t.diagnostic(`projected day: ${reads} D1 rows read, ${writes} rows written, ${requests} Worker requests`);
  assert.ok(reads > refreshes && reads <= 25_000_000_000, `D1 reads: ${reads}`);
  assert.ok(writes > uploads && writes <= 50_000_000, `D1 writes: ${writes}`);
  assert.ok(requests <= 10_000_000, `Worker requests: ${requests}`);

  const r2ClassA = uploads + 20 + runs * (cron.metrics.list + 1);
  const r2ClassB = photoReads + uploads * submit.metrics.get;
  const maxSubrequests = Math.max(submit.metrics.d1 + submit.metrics.get + submit.metrics.put + submit.metrics.images + 1,
    cron.metrics.d1 + cron.metrics.list + 4);
  t.diagnostic(`projected R2: ${r2ClassA} Class A, ${r2ClassB} Class B; ${maxSubrequests} subrequests with sweep margin`);
  assert.ok(maxSubrequests <= 10_000);
  assert.ok(r2ClassA <= 1_000_000 && r2ClassB <= 10_000_000);

  // The clock alone must open the event without another write.
  const start = Date.now() + 1000;
  await officer.post('/event', { start, end });
  const waiting = await member.state();
  assert.equal(waiting.phase, 'waiting');
  while (Date.now() < start) await new Promise(resolve => setTimeout(resolve, start - Date.now()));
  const opening = await metered(member, '/state', 200);
  assert.equal((await opening.response.json()).phase, 'open');
});

async function storageEvent(t: TestContext) {
  const current = await event(t, undefined, storageFaults);
  const bucket = await current.runtime.getR2Bucket('PHOTOS');
  const keys = async () => (await bucket.list()).objects.map(item => item.key).sort();
  const sweep = async (fault?: string, age = 11 * minute) => current.officer.request('/test-scheduled', undefined, {
    'x-scheduled-time': String(Date.now() + age),
    ...(fault && { 'x-storage-fault': fault }),
  });
  return { ...current, keys, sweep };
}

test('target deletion rechecks the exact answers the officer confirmed', async t => {
  const { addTarget, officer, join, keys, sweep } = await storageEvent(t);
  const target = await addTarget();
  const member = await join('Player');
  const remove = `/remove-target/${target}`;
  assert.equal((await member.request(remove, {})).status, 403);
  await member.post(`/attempts/${target}/${crypto.randomUUID()}`, photo);
  const stale = await officer.request(remove, {});
  assert.equal(stale.status, 409);
  const confirmation = await stale.json();
  assert.equal(confirmation.count, 1);
  assert.equal((await member.state()).ranking[0].solved, 1);
  const later = await join('Later');
  await later.post(`/attempts/${target}/${crypto.randomUUID()}`, await distinctPhoto(9));
  const reconfirm = await officer.request(remove, confirmation);
  assert.equal(reconfirm.status, 409);
  const current = await reconfirm.json();
  assert.equal(current.count, 2);
  const lost = await officer.request(remove, current, { 'x-storage-fault': 'after:remove-target' });
  assert.equal(lost.status, 503);
  assert.deepEqual((await member.state()).targets, []);
  assert.deepEqual((await member.state()).attempts, []);
  assert.equal((await member.state()).ranking[0].solved, 0);
  const closedTarget = await addTarget();
  await officer.post('/event', { start: Date.now() - 2 * minute, end: Date.now() - minute });
  assert.equal((await officer.request(`/remove-target/${closedTarget}`, {})).status, 403);
  assert.equal((await sweep()).status, 204);
  assert.equal((await keys()).length, 1);
  assert.equal((await officer.request(`/targets/${closedTarget}`)).status, 200);
});

for (const fault of ['race:put', 'race:get']) {
  test(`target deletion racing ${fault === 'race:put' ? 'storage' : 'judging'} reports the removal`, async t => {
    const { addTarget, officer, join, keys, sweep } = await storageEvent(t);
    const target = await addTarget();
    const member = await join('Player');
    const upload = await member.request(`/attempts/${target}/${crypto.randomUUID()}`, photo, {
      'x-storage-fault': fault, 'x-race-officer': officer.cookie(),
    });
    assert.equal(upload.status, 410);
    assert.match((await upload.json()).error, /目標已被幹部刪除/);
    const state = await member.state();
    assert.deepEqual(state.targets, []);
    assert.deepEqual(state.attempts, []);
    assert.equal(state.ranking[0].solved, 0);
    assert.equal((await sweep()).status, 204);
    assert.deepEqual(await keys(), []);
  });
}

test('the member can distinguish Images quota exhaustion from a broken photo', async t => {
  const { addTarget, join } = await storageEvent(t);
  const target = await addTarget();
  const member = await join('Player');
  const upload = `/attempts/${target}/${crypto.randomUUID()}`;
  const quota = await member.request(upload, photo, { 'x-storage-fault': 'images:quota' });
    const invalid = await member.request(upload, Buffer.from('not an image'));
  assert.equal(quota.status, 503);
  assert.match((await quota.json()).error, /額度/);
  assert.equal(invalid.status, 415);
  assert.deepEqual((await member.state()).attempts, []);
});

for (const kind of ['attempt', 'target'] as const) {
  const storageSteps = kind === 'attempt'
    ? ['before:replay', 'before:reference', 'before:put', 'after:put', 'before:attempt',
      'after:attempt', 'before:get', 'before:judge', 'after:judge', 'sweep:put', 'expire:attempt']
    : ['before:put', 'after:put', 'before:target', 'after:target', 'sweep:put', 'expire:target'];
  for (const fault of storageSteps) {
    test(`${kind} photos after ${fault}`, async t => {
      const { addTarget, join, officer, keys, sweep } = await storageEvent(t);
      const target = await addTarget();
      const keeper = await join('Keeper');
      await keeper.post(`/attempts/${target}/${crypto.randomUUID()}`, photo);
      const expected = await keys();
      const phone = kind === 'attempt' ? await join('Uploader') : officer;
      const id = crypto.randomUUID();
      const path = kind === 'attempt' ? `/attempts/${target}/${id}` : `/targets/${id}?area=new`;
      const image = await distinctPhoto(32);
      const result = await phone.request(path, image, { 'x-storage-fault': fault });
      const succeeds = fault === 'before:get' || fault === 'sweep:put';
      const status = succeeds ? 200 : fault === 'expire:attempt' ? 429 : 503;
      assert.equal(result.status, status, `${fault}: ${await result.text()}`);
      const recorded = succeeds || fault === `after:${kind}` || fault.endsWith(':judge');
      const state = await phone.state();
      const added = kind === 'attempt' ? state.attempts[0]?.seq : state.targets.find(t => t.id === id)?.id;
      assert.equal(added !== undefined, recorded, 'D1 reference');
      if (fault === 'before:get') assert.equal(state.attempts[0].verdict, 'review');
      if (recorded) {
        const addedKeys = (await keys()).filter(key => !expected.includes(key));
        assert.equal(addedKeys.length, 1);
        expected.push(addedKeys[0]);
      }
      if (fault === `after:${kind}`) await phone.post(path, image);
      assert.equal((await sweep()).status, 204);
      assert.deepEqual(await keys(), expected.sort(), 'R2 retains exactly the photos with D1 references');
      if (recorded) {
        assert.equal((await phone.request(`/${kind === 'attempt' ? 'attempts' : 'targets'}/${added}`)).status, 200);
      }
    });
  }
}

test('a phone disconnecting after R2 writes leaves no unreferenced upload', async t => {
  const { addTarget, join, keys, sweep } = await storageEvent(t);
  const target = await addTarget();
  const player = await join('Disconnect');
  const original = await keys();
  const controller = new AbortController();
  const response = player.request(`/attempts/${target}/${crypto.randomUUID()}`, photo,
    { 'x-storage-fault': 'disconnect:put' }, controller.signal);
  const disconnected = assert.rejects(response, { name: 'AbortError' });
  try {
    const deadline = Date.now() + 5000;
    while ((await keys()).length === original.length && Date.now() < deadline) {
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    assert.equal((await keys()).length, original.length + 1, 'R2 wrote before disconnect');
    assert.equal((await sweep(undefined, 0)).status, 204);
    assert.equal((await keys()).length, original.length + 1, 'sweep preserves the live upload');
  } finally {
    controller.abort();
    await disconnected;
  }
  assert.deepEqual((await player.state()).attempts, []);
  assert.equal((await sweep()).status, 204);
  assert.deepEqual(await keys(), original);
});

for (const fault of ['before:remove', 'after:remove', 'before:list', 'before:references', 'before:delete', 'after:delete']) {
  test(`participant photos after ${fault}`, async t => {
    const { addTarget, join, officer, keys, sweep } = await storageEvent(t);
    const target = await addTarget();
    const players = [await join('Keeper'), await join('Remove me')];
    for (const [i, player] of players.entries()) await player.post(`/attempts/${target}/${crypto.randomUUID()}`, await distinctPhoto(i));
    const id = (await players[1].state()).self!.id;
    const original = await keys();
    const removed = fault !== 'before:remove';
    const removalFault = fault.endsWith(':remove');
    assert.equal((await officer.request(`/remove/${id}`, {}, removalFault ? { 'x-storage-fault': fault } : undefined)).status,
      removalFault ? 503 : 200);
    assert.equal((await players[1].state()).role, removed ? 'guest' : 'member', 'D1 deletion revokes access');
    if (!removalFault) assert.equal((await sweep(fault)).status, 503, 'scheduled storage fault fired');
    assert.equal((await sweep()).status, 204);
    assert.deepEqual(await keys(), removed ? original.filter(key => !key.startsWith(`members/${id}/`)) : original);
  });
}
