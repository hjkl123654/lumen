import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createOcr, normalizeOcrText } from '../src/capture/ocr.js';
import { createTempDir, removeTempDir } from './helpers.js';

test('normalizeOcrText removes inter-character CJK spaces while preserving English spacing', () => {
  assert.equal(normalizeOcrText('本 地 优 先 的 Lumen OCR'), '本地优先的 Lumen OCR');
  assert.equal(normalizeOcrText('  测 试 ， 内 容  \n\n\n  Hello World  '), '测试，内容\n\nHello World');
});

test('Windows OCR recognizes bilingual synthetic PNG', async (t) => {
  if (process.platform !== 'win32') {
    t.skip('Windows-only OCR integration test');
    return;
  }

  const dir = createTempDir('ocr');
  const imgPath = path.join(dir, 'sample.png');
  const psPath = path.join(dir, 'gen.ps1');

  const psScript = `
param([string]$OutPath)
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 900, 220
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.TextRenderingHint = 'AntiAlias'
$g.DrawString('Lumen OCR test 2026', (New-Object System.Drawing.Font 'Segoe UI', 32), [System.Drawing.Brushes]::Black, 20, 20)
$g.DrawString('本地优先的第二大脑', (New-Object System.Drawing.Font 'Microsoft YaHei', 32), [System.Drawing.Brushes]::Black, 20, 110)
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
`;

  const ocr = await createOcr();
  try {
    if (ocr.engine === 'unsupported') {
      t.skip('OCR engine unsupported in this environment');
      return;
    }

    await fs.writeFile(psPath, '\uFEFF' + psScript, 'utf8');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', psPath, '-OutPath', imgPath]);

    const recognized = await ocr.recognize(imgPath);
    if (ocr.engine === 'unsupported') {
      t.skip(`OCR engine unsupported in this environment: ${ocr.reason || 'unavailable'}`);
      return;
    }
    assert.ok(recognized, 'expected non-empty OCR output');
    assert.ok(recognized.includes('Lumen'), `expected "Lumen" in: ${recognized}`);

    const hasZh = (() => {
      try {
        const out = execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]; ([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -like "zh-Hans*" } | Measure-Object).Count',
          ],
          { encoding: 'utf8' }
        );
        return Number(out.trim()) > 0;
      } catch {
        return false;
      }
    })();

    if (hasZh) {
      assert.ok(recognized.includes('第二大脑'), `expected "第二大脑" in: ${recognized}`);
    }
  } finally {
    await ocr.close();
    removeTempDir(dir);
  }
});
