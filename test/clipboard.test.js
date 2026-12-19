import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { ClipboardWatcher, shouldCapture } from '../src/capture/clipboard.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('shouldCapture filters secrets, passwords, and tiny strings while allowing notes and code', () => {
  assert.equal(shouldCapture('abc').ok, false);
  assert.equal(shouldCapture('-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAK').ok, false);
  assert.equal(shouldCapture('ghp_' + 'a1B2c3D4e5F6'.repeat(4)).ok, false);
  assert.equal(shouldCapture('sk-' + '1234567890abcdefghij').ok, false);
  assert.equal(shouldCapture('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.sgn123456789').ok, false);
  assert.equal(shouldCapture('Xk9#mP2$vL7q').ok, false);

  assert.equal(shouldCapture('今天下午三点开会讨论 Lumen 搜索架构').ok, true);
  assert.equal(shouldCapture('Remember to benchmark FTS5 trigram latency').ok, true);
  assert.equal(shouldCapture('const sum = (a, b) => a + b;').ok, true);
});

test('ClipboardWatcher deduplicates, rejects secrets, and writes timestamped daily markdown', async () => {
  const dir = createTempDir('clip');
  const watcher = new ClipboardWatcher({
    dir,
    readText: async () => null,
    now: () => new Date(2026, 11, 18, 20, 45, 10),
  });

  try {
    const first = await watcher.handleText('Lumen local-first second brain note');
    assert.ok(first);
    assert.equal(watcher.captured, 1);

    // Duplicate ignored
    const dup = await watcher.handleText('Lumen local-first second brain note');
    assert.equal(dup, null);
    assert.equal(watcher.captured, 1);

    // Secret ignored
    const secret = await watcher.handleText('Xk9#mP2$vL7q');
    assert.equal(secret, null);
    assert.equal(watcher.captured, 1);

    const content = await fs.readFile(first, 'utf8');
    assert.ok(content.includes('# Clipboard — 2026-12-18'));
    assert.ok(content.includes('## 20:45:10'));
    assert.ok(content.includes('Lumen local-first second brain note'));
  } finally {
    watcher.stop();
    removeTempDir(dir);
  }
});
