// miniForestCamp · tools/build.mjs
// Собирает ES-модули в классический IIFE-бандл (для file://) и делает
// автономный miniForestCamp-standalone.html со встроенными CSS, шрифтами и JS.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const kb = (n) => (n / 1024).toFixed(0) + ' КБ';

await mkdir(path.join(ROOT, 'dist'), { recursive: true });
console.log('Сборка «Лесной кордон»…');
const result = await build({
  absWorkingDir: ROOT,
  entryPoints: ['js/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  sourcemap: false,
  outfile: 'dist/miniForestCamp.bundle.js',
  logLevel: 'warning',
  banner: { js: '/* miniForestCamp — Лесной кордон. Собрано из ES-модулей; работает без сервера. */' },
});
if (result.errors && result.errors.length) { console.error(result.errors); process.exit(1); }
const bundle = await read('dist/miniForestCamp.bundle.js');

// ---- standalone ---------------------------------------------------------------
const html = await read('index.html');
let index = html.replace(/^[ \t]*<link rel="(?:apple-touch-icon|manifest)"[^>]*>\r?\n?/gm, '');
const files = ['index.html', 'manifest.webmanifest', 'assets/icon-180.png', 'assets/icon-192.png',
  'assets/icon-512.png', 'dist/miniForestCamp.bundle.js', 'css/fonts.css', 'css/style.css'];
let css = '';
for (const file of ['fonts.css', 'style.css']) {
  let text = await read('css/' + file);
  if (file === 'fonts.css') {
    const fontDir = path.join(ROOT, 'assets', 'fonts');
    const cache = new Map();
    for (const [, name] of text.matchAll(/url\(['"]?\.\.\/assets\/fonts\/([^"')]+\.woff2)/g)) {
      if (cache.has(name)) continue;
      files.push('assets/fonts/' + name);
      const data = await readFile(path.join(fontDir, name));
      cache.set(name, 'data:font/woff2;base64,' + data.toString('base64'));
    }
    text = text.replace(/url\(["']?\.\.\/assets\/fonts\/([^"')]+)["']?\)/g, (m, name) => {
      if (!cache.has(name)) throw new Error('Не найден шрифт: ' + name);
      return "url('" + cache.get(name) + "')";
    });
  }
  css += '\n/* ===== ' + file + ' ===== */\n' + text;
}
css = css.replace(/<\/style/gi, '<\\/style');
const links = index.match(/^[ \t]*<link rel="stylesheet"[^>]*\/?>\r?\n?/gm) || [];
if (!links.length) throw new Error('В index.html не найдены подключения CSS');
index = index.replace(/^[ \t]*<link rel="stylesheet"[^>]*\/?>\r?\n?/gm, '');
index = index.replace('</head>', () => '  <!-- Единый стиль: fonts.css + style.css; шрифты встроены как data URI -->\n  <style>\n' + css + '\n  </style>\n</head>');

const scriptRe = /^[ \t]*<script src="\.\/dist\/miniForestCamp\.bundle\.js"[^>]*><\/script>\r?\n?/m;
if (!scriptRe.test(index)) throw new Error('В index.html не найдена ссылка на dist/miniForestCamp.bundle.js');
const inlineBundle = bundle.replace(/<\/script/gi, '<\\/script');
index = index.replace(scriptRe, () => '<script>\n' + inlineBundle + '\n</script>\n');

const leftovers = index.match(/(?:src|href)="\.\/(?:css|js|dist|assets)\/[^"]*"/g);
if (leftovers) throw new Error('Standalone всё ещё ссылается на локальные файлы: ' + leftovers.join(', '));
if (/url\(["']?\.\.\/assets\//.test(index)) throw new Error('Standalone всё ещё содержит относительный url() шрифта');

const standalonePath = path.join(ROOT, 'miniForestCamp-standalone.html');
await writeFile(standalonePath, index, 'utf8');

// Новая версия только при изменении ресурсов или логики офлайн-запуска.
const worker = await read('tools/service-worker.js');
const hash = createHash('sha256').update(worker);
for (const file of files) hash.update(file).update(await readFile(path.join(ROOT, file)));
const version = hash.digest('hex').slice(0, 20);
await writeFile(path.join(ROOT, 'sw.js'),
  `const version = '${version}';\nconst files = ${JSON.stringify(files, null, 2)};\n${worker}`);
const info = {
  builtAt: new Date().toISOString(),
  bundleBytes: Buffer.byteLength(bundle),
  standaloneBytes: Buffer.byteLength(index),
  indexBytes: Buffer.byteLength(html),
  cssBytes: Buffer.byteLength(css),
};
await writeFile(path.join(ROOT, 'dist', 'build-info.json'), JSON.stringify(info, null, 2) + '\n', 'utf8');
console.log('  dist/miniForestCamp.bundle.js   ' + kb(info.bundleBytes));
console.log('  miniForestCamp-standalone.html  ' + kb(info.standaloneBytes) + '  (один файл, без сети и сервера)');
console.log('  index.html + css/ + dist/       ' + kb(info.indexBytes) + ' + CSS ' + kb(info.cssBytes));
console.log('Готово. Открывайте index.html или miniForestCamp-standalone.html двойным щелчком.');
