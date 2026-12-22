import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';

// Only the local runtime intercepts outbound traffic. No simulation flag or
// alternate AI endpoint exists in the deployable module.
export async function localHunt(site: string, port = 0, persist = false) {
  const admin = randomUUID().slice(0, 18);
  const password = randomUUID().slice(0, 13);
  // Use the standalone Vite build. See hunt/local-worker-build.adr.md.
  const bundle = 'hunt/.cloudflare/output/v1/workers/default';
  const config = JSON.parse(await readFile(`${bundle}/worker.config.json`, 'utf8'));
  let calls = 0;
  const runtime = new Miniflare({
    ...convertV4MiniflareOptions({
      scriptPath: `${bundle}/bundle/${config.manifest.mainModule}`, modules: true,
      compatibilityDate: config.compatibilityDate,
      host: '127.0.0.1', port, cf: false,
      bindings: { SITE: site, ADMIN_PASSWORD: admin, EVENT_PASSWORD: password, OPENAI_API_KEY: randomUUID() },
      d1Databases: ['DB'], r2Buckets: ['PHOTOS'], images: { binding: 'IMAGES' },
      async outboundService(req) {
        if (req.url !== 'https://api.openai.com/v1/responses') return new Response(null, { status: 403 });
        const { input } = await req.json() as { input: { content: { image_url?: string }[] }[] };
        const images = input[0].content.filter(item => item.image_url?.startsWith('data:image/webp;base64,'));
        if (images.length !== 2) return new Response(null, { status: 400 });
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
    }),
    resourcePersistencePath: persist ? '.agent/hunt-data' : undefined,
    logRequests: false,
  });
  try {
    const db = await runtime.getD1Database('DB');
    const schema = await readFile('hunt/migrations/0001_event.sql', 'utf8');
    await db.batch(schema.split(';').filter(sql => sql.trim()).map(sql => db.prepare(sql)));
    return { runtime, admin, password, url: (await runtime.ready).origin, calls: () => calls };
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
