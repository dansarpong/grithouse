// Same signed-in session as lhci-seed.cjs, but with the service worker, its caches and the HTTP
// cache gone, so Lighthouse measures a first visit that nothing has warmed.
const seed = require('./lhci-seed.cjs');

module.exports = async (browser, context) => {
  await seed(browser, context);
  const page = await browser.newPage();
  await page.goto(context.url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) {
      await registration.unregister();
    }
    for (const key of await caches.keys()) await caches.delete(key);
  });
  const cdp = await page.createCDPSession();
  await cdp.send('Network.clearBrowserCache');
  await page.close();
};
