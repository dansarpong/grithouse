// A first visit that nothing has warmed. LHCI uses one browser for all runs of a URL and calls
// this once, so the session is seeded from a file on the same origin that isn't the app:
// loading the app here would register its service worker and precache it, and Lighthouse
// would then measure a repeat visit. The cold config runs once for the same reason.
const seedSession = require('./lhci-session.cjs');

module.exports = (browser, context) => seedSession(browser, new URL('/icon.svg', context.url).href);
