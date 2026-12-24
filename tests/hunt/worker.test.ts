import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { localHunt, simulateJudge } from '../../scripts/local_hunt';
import type { Hunt } from '../../lib/hunt/contract';

const origin = 'http://127.0.0.1:3000';
const minute = 60_000;
const photo = await sharp('public/images/generated/hero-1280.webp').jpeg()
  .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 45/1 0/1' } }).toBuffer();

test('the simulator rejects requests missing any required OpenAI input', async () => {
  const judge = simulateJudge('local-test-key');
  const choice = { type: 'string', enum: ['yes', 'no', 'uncertain'] };
  const image = (await sharp(photo).resize(32).webp().toBuffer()).toString('base64');
  const images = (data: string) => [{ role: 'user', content: Array.from({ length: 2 }, () =>
    ({ type: 'input_image', detail: 'high', image_url: `data:image/webp;base64,${data}` })) }];
  const body = {
    model: 'gpt-6-luna', reasoning: { effort: 'low' }, store: false, max_output_tokens: 2000,
    instructions: 'Compare the same physical object and its viewing angle.',
    input: images(image),
    text: { format: {
      type: 'json_schema', name: 'photo_match', strict: true,
      schema: { type: 'object', properties: { object: choice, angle: choice },
        required: ['object', 'angle'], additionalProperties: false },
    } },
  };
  const send = (payload: object, authorization?: string) => judge.fetch(new Request('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authorization && { Authorization: authorization }) },
    body: JSON.stringify(payload),
  }));
  const auth = 'Bearer local-test-key';
  assert.deepEqual([
    (await send({ input: images('') })).status,
    (await send(body)).status,
    (await send({ ...body, model: undefined }, auth)).status,
    (await send({ ...body, text: undefined }, auth)).status,
    (await send({ ...body, instructions: undefined }, auth)).status,
    (await send({ ...body, input: images('') }, auth)).status,
    (await send({ ...body, max_output_tokens: 128 }, auth)).status,
    judge.calls(),
  ], [401, 401, 400, 400, 400, 400, 400, 0]);
  assert.equal((await send(body, auth)).status, 200);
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
  assert.equal((await first.request(`/attempts/${target}/${crypto.randomUUID()}`, photo)).status, 429);
  assert.equal(calls(), 1);
  assert.deepEqual((await first.state()).attempts.map(a => a.verdict), ['right']);
  const second = await join('B');
  assert.equal((await second.request('/attempts/1')).status, 403);
  assert.deepEqual((await second.state()).attempts, []);
  for (const member of [second, await join('C'), await join('D')]) {
    await member.post(`/attempts/${target}/${crypto.randomUUID()}`, photo);
  }
  assert.equal(calls(), 4);
  const { attempts } = await officer.state();
  assert.deepEqual(attempts.map(a => a.verdict), ['review', 'wrong', 'angle', 'right']);
  const stored = await officer.request(`/attempts/${attempts[0].seq}`);
  const image = await sharp(await stored.arrayBuffer()).metadata();
  assert.equal(image.width, 960);
  assert.equal(image.exif, undefined);
  await officer.post('/attempts/2', { verdict: 'right' });
  const tied = [['Z', 1], ['B', 1]];
  assert.deepEqual((await second.state()).ranking.slice(0, 2).map(r => [r.nickname, r.solved]), tied, 'member finish order');
  assert.deepEqual((await officer.state()).ranking.slice(0, 2).map(r => [r.nickname, r.solved]), tied, 'officer finish order');
  await officer.post('/attempts/1', { verdict: 'wrong' });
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

test('30 simultaneous uploads record the expected verdicts in each of five rounds', async t => {
  const { join, officer, addTarget, calls } = await event(t);
  const members = await Promise.all(Array.from({ length: 30 }, (_, i) => join(`M${i}`)));
  for (let round = 1; round <= 5; round++) {
    const id = await addTarget();
    await Promise.all(members.map(member => member.post(`/attempts/${id}/${crypto.randomUUID()}`, photo)));
    const results = (await officer.state()).attempts.filter(a => a.target === id);
    assert.equal(results.length, 30);
    assert.equal(new Set(results.map(a => a.member)).size, 30);
    assert.equal(results.filter(a => a.source === 'judge').length, 30);
    assert.equal(calls(), round * 30);
    const expected = round % 2 ? [8, 8, 7, 7] : [7, 7, 8, 8];
    const counts = ['right', 'angle', 'wrong', 'review'].map(verdict => results.filter(a => a.verdict === verdict).length);
    assert.deepEqual(counts, expected, `round ${round}: right, angle, wrong, review`);
    t.diagnostic(`round ${round}: 30 distinct members; ${counts[0]} right, ${counts[1]} angle, ${counts[2]} wrong, ${counts[3]} expected reviews; 0 unexpected`);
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
  await db.batch(keys.map((key, i) => db.prepare(`INSERT INTO attempts(member,target,request,photo,sent)
    VALUES (?,?,?,?,?)`).bind(ids[i % 30], targets[i % 20], crypto.randomUUID(), key, sent)));
  await db.prepare("UPDATE attempts SET verdict='right',source='judge'").run();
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
  await later.post(`/attempts/${target}/${crypto.randomUUID()}`, photo);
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
      const result = await phone.request(path, photo, { 'x-storage-fault': fault });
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
      if (fault === `after:${kind}`) await phone.post(path, photo);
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
    for (const player of players) await player.post(`/attempts/${target}/${crypto.randomUUID()}`, photo);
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
