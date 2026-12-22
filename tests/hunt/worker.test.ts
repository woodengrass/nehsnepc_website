import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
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
    model: 'gpt-5.4-mini-2026-03-17', store: false, max_output_tokens: 128,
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
    judge.calls(),
  ], [401, 401, 400, 400, 400, 400, 0]);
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
    return { request, post, state };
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
        const result = await target[method](...args);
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
  return { ...env, DB, PHOTOS: wrap(env.PHOTOS, method => method, ['put', 'get', 'list', 'delete']) };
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
