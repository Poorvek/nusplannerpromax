// Apply the saved theme before first paint. A file, not an inline script, so the site's
// Content-Security-Policy (script-src 'self') allows it. Keep in step with src/lib/theme.ts.
(function () {
  try {
    var t = localStorage.getItem('plannerpromax:theme');
    // Light unless dark or System was chosen.
    var d = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement;
    if (d) r.classList.add('dark');
    r.style.colorScheme = d ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', d ? '#1a1a1b' : '#fbfbf9');
  } catch (e) {}
})();
