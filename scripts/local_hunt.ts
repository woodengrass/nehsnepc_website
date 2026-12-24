import { randomInt, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import sharp from 'sharp';

const choice = { type: 'string', enum: ['yes', 'no', 'uncertain'] };
const photoFormat = {
  type: 'json_schema', name: 'photo_match', strict: true,
  schema: { type: 'object', properties: { object: choice, angle: choice },
    required: ['object', 'angle'], additionalProperties: false },
};

async function validImage(item: { type?: string; detail?: string; image_url?: string } | null) {
  if (item?.type !== 'input_image' || item.detail !== 'high' || typeof item.image_url !== 'string') return false;
  const encoded = item.image_url.match(/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
  if (!encoded) return false;
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded) return false;
  const metadata = await sharp(bytes).metadata().catch(() => null);
  return metadata?.format === 'webp';
}

export function simulateJudge(key: string) {
  let calls = 0;
  return {
    calls: () => calls,
    async fetch(req: Pick<Request, 'method' | 'url' | 'json'> & { headers: Pick<Headers, 'get'> }) {
      if (req.url !== 'https://api.openai.com/v1/responses') return new Response(null, { status: 403 });
      if (req.headers.get('Authorization') !== `Bearer ${key}`) return new Response(null, { status: 401 });
      if (req.method !== 'POST' || req.headers.get('Content-Type') !== 'application/json') {
        return new Response(null, { status: 400 });
      }
      const body = await req.json().catch(() => null) as {
        model?: string; store?: boolean; instructions?: string;
        reasoning?: { effort?: string }; max_output_tokens?: number;
        input?: { role?: string; content?: Parameters<typeof validImage>[0][] }[];
        text?: { format?: unknown };
      } | null;
      const message = body?.input?.[0];
      if (body?.model !== 'gpt-6-luna' || body.reasoning?.effort !== 'low' || body.store !== false ||
          !((body.max_output_tokens ?? 0) >= 2000) ||
          typeof body.instructions !== 'string' || !body.instructions.trim() ||
          !isDeepStrictEqual(body.text?.format, photoFormat) ||
          !Array.isArray(body.input) || body.input.length !== 1 || message?.role !== 'user' ||
          !Array.isArray(message.content) || message.content.length !== 2 ||
          !(await Promise.all(message.content.map(validImage))).every(Boolean)) {
        return new Response(null, { status: 400 });
      }
      const result = [
        { object: 'yes', angle: 'yes' },
        { object: 'yes', angle: 'no' },
        { object: 'no', angle: 'no' },
        null,
      ][calls++ % 4];
      if (!result) return new Response(null, { status: 429 });
      return Response.json({
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(result) }] }],
      });
    },
  };
}

// Only the local runtime intercepts outbound traffic. No simulation flag or
// alternate AI endpoint exists in the deployable module.
export async function localHunt(site: string, port = 0, persist = false, wrap?: (entry: string) => string) {
  const admin = randomUUID().slice(0, 18);
  const alphabet = 'acdefhkmnprtuvwxy34679';
  const password = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  // Use the standalone Vite build. See hunt/local-worker-build.adr.md.
  const bundle = 'hunt/.cloudflare/output/v1/workers/default';
  const config = JSON.parse(await readFile(`${bundle}/worker.config.json`, 'utf8'));
  const entry = String(config.manifest.mainModule);
  const scriptPath = `${bundle}/bundle/${entry}`;
  const worker = wrap ? { modules: [
    { type: 'ESModule' as const, path: 'faults.js', contents: wrap(`./${entry}`) },
    { type: 'ESModule' as const, path: entry, contents: await readFile(scriptPath, 'utf8') },
  ] } : { scriptPath, modules: true as const };
  const key = randomUUID();
  const judge = simulateJudge(key);
  const runtime = new Miniflare({
    ...convertV4MiniflareOptions({
      ...worker,
      compatibilityDate: config.compatibilityDate,
      host: '127.0.0.1', port, cf: false,
      bindings: { SITE: site, ADMIN_PASSWORD: admin, EVENT_PASSWORD: password, OPENAI_API_KEY: key },
      d1Databases: ['DB'], r2Buckets: ['PHOTOS'], images: { binding: 'IMAGES' },
      outboundService: judge.fetch,
    }),
    resourcePersistencePath: persist ? '.agent/hunt-data' : undefined,
    logRequests: false,
  });
  try {
    const db = await runtime.getD1Database('DB');
    const migrations = 'hunt/migrations';
    await db.prepare('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)').run();
    for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
      if (await db.prepare('SELECT name FROM local_migrations WHERE name=?').bind(name).first()) continue;
      const sql = await readFile(`${migrations}/${name}`, 'utf8');
      // The original migration had no triggers; later migrations separate statements with blank lines.
      const statements = sql.split(name === '0001_event.sql' ? ';' : /;\n(?:\n|$)/).filter(sql => sql.trim());
      await db.batch([...statements.map(sql => db.prepare(sql)),
        db.prepare('INSERT INTO local_migrations VALUES (?)').bind(name)]);
    }
    return { runtime, admin, password, url: (await runtime.ready).origin, calls: judge.calls };
  } catch (error) {
    await runtime.dispose();
    throw error;
  }
}

async function start() {
  const { url, runtime, admin, password } = await localHunt('http://127.0.0.1:3000', 8787, true);
  console.log(`${url} · 僅限本機模擬：答對 → 角度 → 錯誤 → 額度不足（循環）`);
  console.log(`本次本機幹部密碼：${admin}\n本次本機活動密碼：${password}`);
  const worker = await runtime.getWorker();
  const timer = setInterval(() => worker.scheduled().catch(console.error), 5 * 60000);
  const stop = () => {
    clearInterval(timer);
    return runtime.dispose();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (import.meta.main) await start();
