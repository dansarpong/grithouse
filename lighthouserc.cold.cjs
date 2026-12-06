// Lighthouse CI for a cold first visit: nothing has registered a service worker or filled a
// cache (see scripts/lhci-seed-cold.cjs). One run, because LHCI reuses the browser and a second
// run would find the first one's service worker and caches; pessimistic so a bad run fails.
const base = require('./lighthouserc.cjs');

const pessimistic = (options) => ['error', { ...options, aggregationMethod: 'pessimistic' }];

module.exports = {
  ci: {
    ...base.ci,
    collect: {
      ...base.ci.collect,
      numberOfRuns: 1,
      puppeteerScript: './scripts/lhci-seed-cold.cjs',
    },
    assert: {
      assertions: {
        'categories:performance': pessimistic({ minScore: 0.9 }),
        'categories:accessibility': pessimistic({ minScore: 1 }),
        'categories:best-practices': pessimistic({ minScore: 0.95 }),
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci-cold' },
  },
};
