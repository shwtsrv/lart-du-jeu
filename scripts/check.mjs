import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(repo, 'dist');
const origin = 'http://exhibition.test';
const pages = new Map();
const assets = new Set();
const scriptVersions = new Map();
const images = new Set();
const sources = [];
const navigation = [];
function checkPalette(pathname, source) {
  if (pathname !== '/theme.css') return;
  for (const [token, pigment] of [['linen', '#F2ECE1'], ['midnight', '#1C1C1C'], ['burgundy', '#800020']]) {
    assert.match(source, new RegExp(`--${token}:\\s*${pigment}\\b`, 'i'), pathname + ' is missing ' + token);
  }
}

function label(url) {
  return url.pathname === '/' ? '/index.html' : url.pathname;
}

function localUrl(reference, base) {
  const url = new URL(reference, base);
  return url.origin === origin ? url : null;
}

async function inspect(url) {
  const pathname = label(url);
  if (pathname.endsWith('.js')) {
    if (!scriptVersions.has(pathname)) scriptVersions.set(pathname, url.search);
    assert.equal(url.search, scriptVersions.get(pathname), 'Inconsistent script URL version: ' + pathname);
  }
  if (assets.has(pathname)) return;
  const filename = path.join(dist, decodeURIComponent(pathname));
  assert.ok(filename.startsWith(dist + path.sep), 'Reference escapes dist: ' + url);
  const file = await fs.stat(filename).catch(() => null);
  assert.ok(file?.isFile(), 'Missing local file: ' + pathname);
  assets.add(pathname);

  const extension = path.extname(filename);
  if (/^\.(?:css|html|js|svg)$/.test(extension) && !pathname.startsWith('/assets/vendor/')) {
    checkPalette(pathname, await fs.readFile(filename, 'utf8'));
  }
  if (/^\.(?:avif|gif|jpe?g|png|webp)$/.test(extension)) images.add(pathname);
  if (extension === '.html') await inspectPage(url, await fs.readFile(filename, 'utf8'));
  if (extension === '.css') await inspectStyle(url, await fs.readFile(filename, 'utf8'));
  if (extension === '.js' && !pathname.startsWith('/assets/vendor/')) {
    await inspectScript(url, await fs.readFile(filename, 'utf8'));
  }
}

async function follow(reference, base) {
  if (!reference || reference.startsWith('#')) return;
  const url = localUrl(reference, base);
  if (url) await inspect(url);
}

async function inspectPage(url, html) {
  const contents = html.replace(/<!--[\s\S]*?-->/g, '');
  const ids = new Set();
  pages.set(label(url), ids);
  const tags = contents.matchAll(/<([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi);
  const references = [];
  let themeToggles = 0;
  for (const [, tag, attributes] of tags) {
    const values = Object.fromEntries([...attributes.matchAll(/(?:^|\s)([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
      .map(([, name, double, single, bare]) => [name, double ?? single ?? bare]));
    if (label(url) === '/index.html') {
      if (tag === 'html') assert.equal(values['data-theme'], 'light');
      if (/\bdata-theme-toggle\b/.test(attributes)) {
        assert.equal(tag, 'button');
        assert.equal(values.type, 'button');
        assert.equal(values['aria-pressed'], 'false');
        assert.ok(values['aria-label'], 'The theme toggle needs an accessible name');
        themeToggles++;
      }
    }
    if (values.name === 'theme-color') assert.equal(values.content, '#F2ECE1');
    if (values.id) {
      assert.ok(!ids.has(values.id), label(url) + ' has duplicate ID: ' + values.id);
      ids.add(values.id);
    }
    for (const attribute of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for']) {
      if (values[attribute]) references.push(...values[attribute].trim().split(/\s+/));
    }
    for (const attribute of ['src', 'href']) {
      const reference = values[attribute];
      if (!reference) continue;
      const target = localUrl(reference, url);
      if (!target) continue;
      if (target.hash && (tag === 'a' || tag === 'use')) navigation.push({ from: url, target });
      await inspect(target);
    }
  }
  for (const id of references) assert.ok(ids.has(id), label(url) + ' has a missing ID reference: ' + id);
  for (const style of contents.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) await inspectStyle(url, style[1]);

  if (label(url) === '/index.html') {
    assert.equal(themeToggles, 1, 'The exhibition needs one theme toggle');
    for (const [, key] of contents.matchAll(/\bdata-(?:inspect|preview)="([^"]+)"/g)) checkArtifact(key);
  }
}

async function inspectStyle(url, css) {
  const contents = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, double, single, bare, , imported] of contents.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]+))\s*\)|@import\s+(['"])([^'"]+)\4/g)) {
    await follow((double ?? single ?? bare ?? imported).trim(), url);
  }
}

async function inspectScript(url, source) {
  sources.push(source);
  const documentBase = new URL('/index.html', origin);
  for (const [, , file] of source.matchAll(/\b(?:fetch|new URL)\(\s*(['"])([^'"]+)\1/g)) {
    await follow(file, documentBase);
  }
  for (const [, imports] of source.matchAll(/\bimportScripts\(([^)]+)\)/g)) {
    for (const [, , file] of imports.matchAll(/(['"])([^'"]+)\1/g)) await follow(file, url);
  }
  for (const [, , file] of source.matchAll(/\bimage\s*:\s*(['"])([^'"]+)\1/g)) {
    await follow('assets/' + file, documentBase);
  }
}

const artifactKeys = new Set();
function checkArtifact(key) {
  assert.ok(artifactKeys.has(key), 'Missing artifact: ' + key);
}

for (const filename of ['exhibition-runtime.js', 'exhibition-content.js']) {
  const source = await fs.readFile(path.join(dist, filename), 'utf8');
  for (const [, quoted, bare] of source.matchAll(/^\s*(?:['"]([^'"]+)['"]|([\w-]+)):\s*\{\s*['"]?title['"]?:/gm)) {
    artifactKeys.add(quoted ?? bare);
  }
}

for (const filename of ['index.html', 'typography.html']) await inspect(new URL('/' + filename, origin));
for (const { from, target } of navigation) {
  assert.ok(pages.get(label(target))?.has(decodeURIComponent(target.hash.slice(1))),
    label(from) + ' has a broken anchor or SVG reference: ' + target.pathname + target.hash);
}
for (const source of sources) {
  for (const [, works] of source.matchAll(/\bworks:\s*\[(.+?)\]\s*\}/g)) {
    for (const [, key] of works.matchAll(/\['([^']+)'\s*,/g)) checkArtifact(key);
  }
}

const credits = JSON.parse(await fs.readFile(path.join(dist, 'assets/image-credits.json'), 'utf8'));
const credited = new Set();
const slugs = new Set();
for (const { file, slug, title, url, image, credit } of credits) {
  assert.ok(slug && title && credit, 'Incomplete image credit: ' + file);
  assert.ok(!slugs.has(slug), 'Duplicate image credit slug: ' + slug);
  slugs.add(slug);
  assert.ok(new URL(url).protocol === 'https:', 'Invalid credit source: ' + file);
  if (image) assert.ok(new URL(image).protocol === 'https:', 'Invalid image source: ' + file);
  const pathname = '/assets/' + file;
  assert.ok(images.has(pathname), 'Image credit points to an unused or missing file: ' + file);
  assert.ok(!credited.has(pathname), 'Duplicate credit for: ' + file);
  credited.add(pathname);
}
assert.deepEqual(credited, images, 'Every exhibited image must have a credit');

for await (const filename of fs.glob('**/*', { cwd: dist })) {
  if (!/\.(?:avif|css|gif|html|jpe?g|js|otf|png|svg|ttf|webp|woff2?)$/i.test(filename)) continue;
  const pathname = '/' + filename.split(path.sep).join('/');
  assert.ok(assets.has(pathname), 'Unreferenced site file: ' + pathname);
}

let scripts = 0;
for await (const filename of fs.glob(['dist/**/*.js', 'scripts/**/*.mjs'], { cwd: repo, exclude: ['dist/assets/vendor/**'] })) {
  const result = spawnSync(process.execPath, ['--check', filename], { cwd: repo, stdio: 'inherit' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, 'Syntax check failed: ' + filename);
  scripts++;
}

console.log('Verified ' + pages.size + ' pages, ' + assets.size + ' local files, ' + navigation.length +
  ' anchors and SVG references, artifact and accessibility targets, ' + credits.length + ' image credits, the unified palette, and ' + scripts + ' script syntax checks.');
