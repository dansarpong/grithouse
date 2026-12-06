// Runs before each Lighthouse run: puts a signed-in session in storage (same shape the app stores).
module.exports = async (browser, context) => {
  const page = await browser.newPage();
  await page.goto(context.url, { waitUntil: 'domcontentloaded' });
  const supabaseUrl = process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321';
  await page.evaluate((supabaseUrl) => {
    const user = { id: '0190aaaa-0000-7000-8000-0000000000aa', email: 'me@example.test' };
    localStorage.setItem('gh.identity', JSON.stringify(user));
    const key = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
    localStorage.setItem(
      key,
      JSON.stringify({
        access_token: 'lhci.access.token',
        refresh_token: 'lhci-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: user.id,
          email: user.email,
          aud: 'authenticated',
          role: 'authenticated',
          app_metadata: {},
          user_metadata: {},
          created_at: new Date().toISOString(),
        },
      }),
    );
  }, supabaseUrl);
  await page.close();
};
