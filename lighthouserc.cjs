// Lighthouse CI on the built app, Today screen, default mobile throttling.
// The app opens signed in from a seeded local session so Today (not sign-in) is what's measured.
module.exports = {
  ci: {
    collect: {
      startServerCommand: 'pnpm preview',
      startServerReadyPattern: 'Local',
      url: ['http://localhost:4173/'],
      numberOfRuns: 2,
      chromeFlags: '--no-sandbox --headless=new',
      puppeteerScript: './scripts/lhci-seed.cjs',
      settings: { disableStorageReset: true },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 0.95 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci' },
  },
};
