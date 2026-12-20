import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { mapBcp47ToTesseract, normalizeOcrText } from '../src/capture/ocr.js';
import { formatTemplate, resolveLocaleCode, validateLocaleDir } from '../src/i18n.js';
import { REPO_ROOT } from './helpers.js';

test('web/locales library has 10 valid locales with 100% key and placeholder parity', () => {
  const localesDir = path.join(REPO_ROOT, 'web', 'locales');
  const res = validateLocaleDir(localesDir);
  assert.deepEqual(res.errors, []);
  assert.ok(res.locales.length >= 10, `expected >= 10 locales, got ${res.locales.length}`);
  assert.ok(res.keyCount >= 60, `expected >= 60 translation keys, got ${res.keyCount}`);

  const ar = res.locales.find((l) => l.code === 'ar');
  assert.ok(ar);
  assert.equal(ar.dir, 'rtl');
});

test('resolveLocaleCode maps browser language tags accurately and falls back to en', () => {
  const supported = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'es', 'fr', 'de', 'ru', 'ar'];
  assert.equal(resolveLocaleCode('zh', supported), 'zh-CN');
  assert.equal(resolveLocaleCode('zh-Hans-SG', supported), 'zh-CN');
  assert.equal(resolveLocaleCode('zh-TW', supported), 'zh-TW');
  assert.equal(resolveLocaleCode('zh-HK', supported), 'zh-TW');
  assert.equal(resolveLocaleCode('ja-JP', supported), 'ja');
  assert.equal(resolveLocaleCode('fr-CA', supported), 'fr');
  assert.equal(resolveLocaleCode('ar-SA', supported), 'ar');
  assert.equal(resolveLocaleCode('pt-BR', supported), 'en');
  assert.equal(resolveLocaleCode('', supported), 'en');
});

test('formatTemplate substitutes named placeholders cleanly', () => {
  assert.equal(formatTemplate('{n} results · {ms}ms', { n: 5, ms: 12 }), '5 results · 12ms');
  assert.equal(formatTemplate('Hello {name} {missing}', { name: 'Lumen' }), 'Hello Lumen {missing}');
});

test('mapBcp47ToTesseract and normalizeOcrText support CJK and Japanese kana', () => {
  assert.equal(mapBcp47ToTesseract('auto'), 'chi_sim+eng');
  assert.equal(mapBcp47ToTesseract('zh-Hans-CN'), 'chi_sim+eng');
  assert.equal(mapBcp47ToTesseract('zh-Hant-TW'), 'chi_tra+eng');
  assert.equal(mapBcp47ToTesseract('ja-JP'), 'jpn+eng');
  assert.equal(mapBcp47ToTesseract('ko-KR'), 'kor+eng');
  assert.equal(mapBcp47ToTesseract('ar-SA'), 'ara+eng');
  assert.equal(mapBcp47ToTesseract('en-US'), 'eng');

  assert.equal(
    normalizeOcrText('ロ ー カ ル 優 先 の 第 二 の 脳 Lumen OCR'),
    'ローカル優先の第二の脳 Lumen OCR'
  );
  assert.equal(
    normalizeOcrText('ひ ら が な と 漢 字 test case'),
    'ひらがなと漢字 test case'
  );
});
