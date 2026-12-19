import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkText } from '../src/chunk.js';

test('chunkText respects size + overlap and preserves adjacent overlap', () => {
  const paras = Array.from({ length: 12 }, (_, i) => `Paragraph ${i}: ` + 'alpha beta gamma '.repeat(18));
  const text = paras.join('\n\n');
  const size = 250;
  const overlap = 40;
  const chunks = chunkText(text, { size, overlap });

  assert.ok(chunks.length > 3);
  for (const c of chunks) {
    assert.ok(c.length <= size + overlap, `chunk too long: ${c.length}`);
    assert.ok(c.trim().length > 0);
  }

  // Adjacent chunk should start with tail of previous block's content
  const second = chunks[1];
  const firstTail = chunks[0].slice(-20);
  assert.ok(second.includes(firstTail), 'expected overlap tail from previous chunk');
});

test('chunkText splits long Chinese text by sentence punctuation', () => {
  const sentence = '这是一个用于测试中文长段落切分的完整句子。';
  const longPara = sentence.repeat(20);
  const chunks = chunkText(longPara, { size: 120, overlap: 20 });

  assert.ok(chunks.length > 2);
  for (const c of chunks) {
    assert.ok(c.length <= 140);
  }
  assert.ok(chunks[0].endsWith('。'));
});

test('chunkText returns empty array for blank input', () => {
  assert.deepEqual(chunkText('   \n\n\t  '), []);
});
