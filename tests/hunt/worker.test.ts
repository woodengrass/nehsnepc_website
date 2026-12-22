import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { localHunt } from '../../scripts/local_hunt';
import type { Hunt } from '../../lib/hunt/contract';

const origin = 'http://127.0.0.1:3000';
const minute = 60_000;
const photo = await sharp('public/images/generated/hero-1280.webp').jpeg()
  .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 45/1 0/1' } }).toBuffer();

async function event(t: TestContext, start = Date.now() - minute) {
  const local = await localHunt(origin);
  t.after(() => local.runtime.dispose());
  const end = Date.now() + 2 * minute;
  function phone() {
    let cookie = '';
    function request(path: string, data?: object) {
      return fetch(local.url + path, {
        method: data ? 'POST' : 'GET',
        headers: { origin, cookie, 'Content-Type': Buffer.isBuffer(data) ? 'image/jpeg' : 'application/json' },
        body: Buffer.isBuffer(data) ? new Uint8Array(data) : JSON.stringify(data),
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
  const first = await join('A');
  assert.equal((await first.request(path)).status, 403);
  assert.deepEqual((await first.state()).targets, []);
  assert.equal((await phone().request('/join', { password, nickname: ' A ' })).status, 409);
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
  assert.deepEqual((await second.state()).ranking.slice(0, 2).map(r => [r.nickname, r.solved]), [['A', 1], ['B', 1]]);
  await officer.post('/attempts/1', { verdict: 'wrong' });
  await first.post(send, photo);
  assert.equal((await first.state()).ranking[0].nickname, 'B');
  assert.equal((await first.state()).attempts[0].verdict, 'wrong');
  assert.equal(calls(), 4);
});

test('30 simultaneous uploads have exactly one verdict each in each of five rounds', async t => {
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
    t.diagnostic(`round ${round}: 30 distinct members, 30 completed judgements`);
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
