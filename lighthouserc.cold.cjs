// Lighthouse CI for a cold first visit: no service worker, no caches (see scripts/lhci-seed-cold.cjs).
const base = require('./lighthouserc.cjs');

module.exports = {
  ci: {
    ...base.ci,
    collect: { ...base.ci.collect, puppeteerScript: './scripts/lhci-seed-cold.cjs' },
    upload: { target: 'filesystem', outputDir: '.lighthouseci-cold' },
  },
};
