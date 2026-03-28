import fs from 'node:fs';
import path from 'node:path';

// This script is executed with cwd = frontend/
// Use filesystem paths (not URL pathnames) to avoid Windows drive/encoding issues.
const FRONTEND_DIR = process.cwd();
const ROOT = path.resolve(FRONTEND_DIR, '..'); // repo root
const OUT = path.resolve(FRONTEND_DIR, 'public', 'pages');

const PAGES = [
  { key: '_1', src: path.join(ROOT, '_1', 'code.html'), outDir: path.join(OUT, '_1') },
  { key: '_2', src: path.join(ROOT, '_2', 'code.html'), outDir: path.join(OUT, '_2') },
  { key: '_3', src: path.join(ROOT, '_3', 'code.html'), outDir: path.join(OUT, '_3') },
  { key: '_4', src: path.join(ROOT, '_4', 'code.html'), outDir: path.join(OUT, '_4') },
  { key: '_5', src: path.join(ROOT, '_5', 'code.html'), outDir: path.join(OUT, '_5') },
  { key: '_6', src: path.join(ROOT, '_6', 'code.html'), outDir: path.join(OUT, '_6') },
  { key: '_7', src: path.join(ROOT, '_7', 'code.html'), outDir: path.join(OUT, '_7') },
  { key: '_8', src: path.join(ROOT, '_8', 'code.html'), outDir: path.join(OUT, '_8') },
  { key: '_9', src: path.join(ROOT, '_9', 'code.html'), outDir: path.join(OUT, '_9') },
  { key: '_10', src: path.join(ROOT, '_10', 'code.html'), outDir: path.join(OUT, '_10') },
  { key: '_11', src: path.join(ROOT, '_11', 'code.html'), outDir: path.join(OUT, '_11') },
  { key: '_12', src: path.join(ROOT, '_12', 'code.html'), outDir: path.join(OUT, '_12') },
  { key: '_13', src: path.join(ROOT, '_13', 'code.html'), outDir: path.join(OUT, '_13') },
  { key: '_14', src: path.join(ROOT, '_14', 'code.html'), outDir: path.join(OUT, '_14') },
  { key: 'prompt', src: path.join(ROOT, 'prompt', 'code.html'), outDir: path.join(OUT, 'prompt') },
  { key: '404', src: path.join(ROOT, '404', 'code.html'), outDir: path.join(OUT, '404') }
];

function inject(html, key) {
  const bridgeTag = `<script src="/shared/bridge.js" defer></script>`;
  const pageTag = `<script src="/shared/pages/${key}.js" defer></script>`;
  const tags = `${bridgeTag}\n${pageTag}\n`;

  if (html.includes('/shared/bridge.js')) return html;
  if (html.includes('</body>')) return html.replace('</body>', `${tags}</body>`);
  return `${html}\n${tags}`;
}

fs.mkdirSync(OUT, { recursive: true });

for (const p of PAGES) {
  if (!fs.existsSync(p.src)) {
    // eslint-disable-next-line no-console
    console.warn(`[sync] missing: ${p.src}`);
    continue;
  }
  const html = fs.readFileSync(p.src, 'utf-8');
  const outHtml = inject(html, p.key);
  fs.mkdirSync(p.outDir, { recursive: true });
  fs.writeFileSync(path.join(p.outDir, 'index.html'), outHtml, 'utf-8');
}

// shared assets dir
fs.mkdirSync(path.resolve(FRONTEND_DIR, 'public', 'shared', 'pages'), {
  recursive: true,
});

// eslint-disable-next-line no-console
console.log('[sync] done');

