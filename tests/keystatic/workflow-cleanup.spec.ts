import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const script = path.resolve('scripts/test_admin_workflow.ts');
const tsx = path.resolve('node_modules/tsx/dist/cli.mjs');
const sentinels = [
  'content/articles/keystatic-verify.mdx',
  'content/articles/keystatic-verify-invalid.mdx',
  'assets/articles/keystatic-verify/source.jpg',
  'public/images/generated/articles/keystatic-verify/fallback.jpg',
  'public/images/generated/articles.manifest.json',
  '.next/BUILD_ID'
];

for (const busyPort of [false, true]) {
  test(`workflow preflight preserves existing files when ${busyPort ? 'the port is busy' : 'a fixture exists'}`, async () => {
    const cwd = mkdtempSync(path.join(tmpdir(), 'keystatic-workflow-'));
    const server = createServer((socket) => socket.end());
    try {
      for (const file of sentinels) {
        mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
        writeFileSync(path.join(cwd, file), file);
      }
      if (busyPort) {
        await new Promise<void>((resolve, reject) => {
          server.once('error', reject);
          server.listen(3101, '127.0.0.1', resolve);
        });
      }
      const { code, stderr } = await new Promise<{ code: number | null; stderr: string }>((resolve, reject) => {
        const child = spawn(process.execPath, [tsx, script], { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        child.stderr.setEncoding('utf8').on('data', (text) => { stderr += text; });
        child.once('error', reject);
        child.once('close', (code) => resolve({ code, stderr }));
      });
      expect(code).toBe(1);
      expect(stderr).toContain(busyPort ? 'port 3101 already bound' : 'refusing to overwrite');
      for (const file of sentinels) {
        expect(readFileSync(path.join(cwd, file), 'utf8'), file).toBe(file);
      }
    } finally {
      if (server.listening) server.close();
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}
