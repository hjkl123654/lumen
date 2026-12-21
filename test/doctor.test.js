import assert from 'node:assert/strict';
import test from 'node:test';
import { runDoctor } from '../src/doctor.js';
import { createTempDir, removeTempDir, REPO_ROOT } from './helpers.js';

test('runDoctor reports healthy core checks and covers all 8 diagnostics', async () => {
  const home = createTempDir('doctor');
  try {
    const res = await runDoctor({ customHome: home, rootDir: REPO_ROOT });
    assert.equal(res.ok, true);
    const names = res.checks.map((c) => c.name);
    assert.deepEqual(names, [
      'node',
      'home',
      'sqlite',
      'semantic',
      'ocr',
      'ollama',
      'plugins',
      'extension',
    ]);
    assert.equal(res.checks.find((c) => c.name === 'node').status, 'pass');
    assert.equal(res.checks.find((c) => c.name === 'sqlite').status, 'pass');
    assert.equal(res.checks.find((c) => c.name === 'home').status, 'pass');
    assert.equal(res.checks.find((c) => c.name === 'extension').status, 'pass');
  } finally {
    removeTempDir(home);
  }
});
