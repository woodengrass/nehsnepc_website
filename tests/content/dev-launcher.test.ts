import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

test('dev launcher binds Keystatic local mode to loopback for both environment sources', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dev-launcher-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const launcher = join(root, 'scripts', 'dev_with_article_images.mjs');
  mkdirSync(dirname(launcher), { recursive: true });
  copyFileSync(new URL('../../scripts/dev_with_article_images.mjs', import.meta.url), launcher);

  // pnpm layout: the real package lives in the store and node_modules/next
  // is a symlink to it; @next/env sits beside the real package only, never
  // hoisted at node_modules/@next.
  const store = join(root, 'node_modules', '.pnpm', 'next-test', 'node_modules');
  const realNext = join(store, 'next');
  const nextBin = join(realNext, 'dist', 'bin', 'next');
  mkdirSync(dirname(nextBin), { recursive: true });
  const nextRequire = createRequire(import.meta.resolve('next/package.json'));
  const envPackage = dirname(nextRequire.resolve('@next/env/package.json'));
  mkdirSync(join(store, '@next'), { recursive: true });
  symlinkSync(envPackage, join(store, '@next', 'env'), 'junction');
  mkdirSync(join(root, 'node_modules'), { recursive: true });
  symlinkSync(realNext, join(root, 'node_modules', 'next'), 'junction');
  writeFileSync(nextBin, `
    require('@next/env').loadEnvConfig(process.cwd(), true);
    const args = process.argv.slice(2);
    const hostFlag = args.indexOf('--hostname');
    console.log(JSON.stringify({
      hostname: hostFlag === -1 ? 'wildcard' : args[hostFlag + 1],
      localMode: process.env.NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE === '1'
    }));
  `);

  const launch = (localMode?: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: 'development' };
    delete env.ADMIN_MODE;
    delete env.NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE;
    // Drop the runner's NODE_PATH: it exposes .pnpm/node_modules/@next and
    // would mask the symlinked-next lookup that `pnpm dev` performs without it.
    delete env.NODE_PATH;
    if (localMode !== undefined) env.NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE = localMode;
    const output = execFileSync(process.execPath, [launcher], { cwd: root, env, encoding: 'utf8' });
    const result = output.split('\n').find((line) => line.startsWith('{'));
    assert.ok(result, output);
    return JSON.parse(result);
  };
  assert.deepEqual(launch('1'), { hostname: '127.0.0.1', localMode: true }, 'process environment enables local mode');
  writeFileSync(join(root, '.env.local'), 'NEXT_PUBLIC_KEYSTATIC_LOCAL_MODE=1\n');
  assert.deepEqual(launch(), { hostname: '127.0.0.1', localMode: true }, '.env.local enables local mode');
  assert.deepEqual(launch('0'), { hostname: 'wildcard', localMode: false }, 'process environment overrides .env.local');
});
