// Runs once per URL before the Lighthouse runs: the signed-in session, seeded from the app itself.
const seedSession = require('./lhci-session.cjs');

module.exports = (browser, context) => seedSession(browser, context.url);
