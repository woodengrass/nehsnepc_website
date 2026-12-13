import { mock } from 'node:test';

// Next prerenders the home page's two current-year labels at build time.
mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 13, 12) });
