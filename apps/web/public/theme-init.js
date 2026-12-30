// Apply the saved theme before first paint. A file, not an inline script, so the site's
// Content-Security-Policy (script-src 'self') allows it. Keep in step with src/lib/theme.ts.
(function () {
  var t;
  try {
    t = localStorage.getItem('plannerpromax:theme');
  } catch (e) {}
  // Save System on the first visit; explicit choices always win on later visits.
  if (t !== 'light' && t !== 'dark' && t !== 'system') {
    t = 'system';
    try {
      localStorage.setItem('plannerpromax:theme', t);
    } catch (e) {}
  }
  try {
    var d = t === 'dark' || (t === 'system' && !!window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement;
    r.classList.toggle('dark', d);
    r.style.colorScheme = d ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', d ? '#0f0f11' : '#fbfbf9');
  } catch (e) {}
})();
