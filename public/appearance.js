// Runs before first paint (index.html, blocking): sets the theme, accent and spacing this device last saw.
// Plain JS, not bundled. Keep the key and the colours in step with src/lib/appearance.ts.
(function () {
  try {
    var raw = localStorage.getItem('gh.appearance');
    var p = (raw && JSON.parse(raw).prefs) || {};
    var root = document.documentElement;
    var dark =
      p.theme === 'dark' ||
      (p.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) root.setAttribute('data-theme', 'dark');
    if (p.accent === 'blue' || p.accent === 'green' || p.accent === 'ink')
      root.setAttribute('data-accent', p.accent);
    if (p.spacing === 'compact') root.setAttribute('data-spacing', 'compact');
    if (p.theme === 'light' || p.theme === 'dark') {
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i++) {
        metas[i].removeAttribute('media');
        metas[i].setAttribute('content', p.theme === 'dark' ? '#141412' : '#F4F2EE');
      }
    }
  } catch {
    /* storage unavailable: the defaults */
  }
})();
