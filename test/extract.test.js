import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { extractFile } from '../src/extract.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('extractFile handles HTML, Markdown, binary files, and unsupported extensions', async () => {
  const dir = createTempDir('extract');
  try {
    const htmlPath = path.join(dir, 'page.html');
    await fs.writeFile(
      htmlPath,
      '<!doctype html><html><head><title>Lumen &amp; Docs</title><style>body{color:red}</style></head><body><script>alert(1)</script><p>Hello&nbsp;<b>World</b> &lt;local&gt;</p></body></html>',
      'utf8'
    );
    const html = await extractFile(htmlPath);
    assert.equal(html.title, 'Lumen & Docs');
    assert.equal(html.text, 'Hello World <local>');

    const mdPath = path.join(dir, 'note.md');
    await fs.writeFile(mdPath, '\n# Second Brain Design\n\nOffline notes are fast.\n', 'utf8');
    const md = await extractFile(mdPath);
    assert.equal(md.title, 'Second Brain Design');
    assert.ok(md.text.includes('Offline notes are fast.'));

    const binPath = path.join(dir, 'bin.txt');
    await fs.writeFile(binPath, Buffer.from([0x48, 0x65, 0x00, 0x6c, 0x6f]));
    assert.equal(await extractFile(binPath), null);

    const imgPath = path.join(dir, 'photo.png');
    await fs.writeFile(imgPath, 'not really a png', 'utf8');
    assert.equal(await extractFile(imgPath), null);

    const fmPath = path.join(dir, 'frontmatter.md');
    await fs.writeFile(
      fmPath,
      '---\ntitle: "Custom Frontmatter Title"\n# yaml comment should be ignored\n---\n\n# Body Heading\n\nContent here.\n',
      'utf8'
    );
    const fm = await extractFile(fmPath);
    assert.equal(fm.title, 'Custom Frontmatter Title');

    const mdxPath = path.join(dir, 'guide.mdx');
    await fs.writeFile(mdxPath, '# MDX Guide\n\nComponent docs.\n', 'utf8');
    const mdx = await extractFile(mdxPath);
    assert.equal(mdx.title, 'guide.mdx');
    assert.ok(mdx.text.includes('MDX Guide'));
  } finally {
    removeTempDir(dir);
  }
});
