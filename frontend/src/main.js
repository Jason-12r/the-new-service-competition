const ROUTES = {
  auth: '/pages/_12/index.html',
  factory: '/pages/_2/index.html',
  workbench: '/pages/_1/index.html',
  results: '/pages/_3/index.html',
  'task-trace': '/pages/_4/index.html',
  'tasks-archive': '/pages/_8/index.html',
  merchants: '/pages/_5/index.html',
  products: '/pages/_6/index.html',
  campaigns: '/pages/_7/index.html',
  favorites: '/pages/_9/index.html',
  analytics: '/pages/_14/index.html',
  'deep-analytics': '/pages/_11/index.html',
  settings: '/pages/_10/index.html',
  'prompt-lab': '/pages/prompt/index.html',
  status: '/pages/_13/index.html',
  404: '/pages/404/index.html',
};

function getPageFromHash() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const page = raw.split('?')[0] || 'auth';
  return ROUTES[page] ? page : 'auth';
}

function setActive(page) {
  document.querySelectorAll('a[data-page]').forEach((a) => {
    a.classList.toggle('active', a.getAttribute('data-page') === page);
  });
}

function setFrame(page) {
  const frame = document.getElementById('frame');
  frame.src = ROUTES[page];
  setActive(page);
  document.getElementById('status').textContent = `Loaded: ${page}`;
}

window.addEventListener('hashchange', () => setFrame(getPageFromHash()));

document.getElementById('btn-refresh').addEventListener('click', () => {
  const frame = document.getElementById('frame');
  frame.src = frame.src;
});

document.getElementById('btn-open').addEventListener('click', () => {
  const page = getPageFromHash();
  window.open(ROUTES[page], '_blank', 'noopener,noreferrer');
});

// Bridge from embedded pages to host navigation
window.addEventListener('message', (event) => {
  if (!event?.data || typeof event.data !== 'object') return;
  if (event.data.type === 'NAVIGATE' && typeof event.data.page === 'string') {
    location.hash = `#/${event.data.page}`;
  }
});

setFrame(getPageFromHash());

