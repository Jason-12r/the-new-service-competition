(function () {
  const { toast, navigate, api } = window.Stitch || {};
  if (!navigate) return;

  const home = document.querySelector('a[href="/"]');
  if (home) {
    home.addEventListener('click', (e) => {
      e.preventDefault();
      navigate('auth');
    });
  }

  // ensure any other links behave
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href === '/' || href === '') {
      e.preventDefault();
      navigate('auth');
    }
  });

  toast?.('页面未找到（404）', 'error');
  api?.('/api/analytics/events', {
    method: 'POST',
    body: { name: 'page_404', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { hash: location.hash || '' } },
  }).catch(() => {});
})();

