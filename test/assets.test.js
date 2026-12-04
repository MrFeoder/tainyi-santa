import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const css = readFileSync(resolve(root, 'styles.css'), 'utf8');

function localAssets() {
  const images = [...html.matchAll(/src="([^"]+\.(?:svg|png|webp))"/g)].map((m) => m[1]);
  const fonts = [...css.matchAll(/url\(['"]([^'"]+\.woff2)['"]\)/g)].map((m) => m[1]);
  return [...images, ...fonts].filter((p) => !/^https?:/i.test(p));
}

test('все локальные изображения и шрифты из HTML и CSS существуют на диске', () => {
  const assets = localAssets();
  assert.ok(assets.length >= 8, `ожидалось минимум 8 локальных ассетов, найдено ${assets.length}`);
  for (const asset of assets) {
    assert.ok(existsSync(resolve(root, asset)), `отсутствует файл ${asset}`);
  }
});

test('в разметке нет поля контакта и стороннего обработчика форм', () => {
  assert.equal(html.includes('Телефон или адрес'), false);
  assert.equal(html.includes('formsubmit'), false);
});
