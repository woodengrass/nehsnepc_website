import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from './index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'nehs-photo-hunt',
    entrypoint,
    compatibilityDate: '2026-12-17',
    domains: ['hunt-api.nehsnepc.com'],
    workersDev: false,
    previewUrls: false,
    observability: { enabled: true, traces: { enabled: true } },
    triggers: [triggers.scheduled({ schedule: '*/5 * * * *' })],
    env: {
      SITE: bindings.text('https://www.nehsnepc.com'),
      DB: bindings.d1({ name: 'nehs-hunt', id: process.env.HUNT_D1_ID }),
      PHOTOS: bindings.r2({ name: 'nehs-hunt-photos' }),
      IMAGES: bindings.images(),
      ADMIN_PASSWORD: bindings.secret(),
      EVENT_PASSWORD: bindings.secret(),
      OPENAI_API_KEY: bindings.secret(),
    },
  },
});
