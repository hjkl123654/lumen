import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLocaleDir } from '../src/i18n.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'LICENSE',
  'README.md',
  'README.zh-CN.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  'CODE_OF_CONDUCT.md',
  '.github/workflows/ci.yml',
  '.github/workflows/release.yml',
  '.gitignore',
  'web/locales/manifest.json',
  'web/locales/en.json',
  'extension/manifest.json',
];

const JS_DIRS = [
  'bin',
  'src',
  'web',
  'extension',
  'scripts',
  'desktop',
  'examples/plugins',
  'test',
];

const REQUIRED_PKG_FIELDS = [
  'name',
  'version',
  'bin',
  'engines',
  'license',
  'keywords',
  'files',
];

const errors = [];

function collectJsFiles(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const results = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const child = path.join(full, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsFiles(path.relative(ROOT, child)));
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      results.push(child);
    }
  }
  return results;
}

// 1. Check required community & repo files
for (const rel of REQUIRED_FILES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${rel}`);
  }
}

// 2. Check package.json required fields
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const field of REQUIRED_PKG_FIELDS) {
    if (!pkg[field]) {
      errors.push(`package.json missing required field: ${field}`);
    }
  }
  if (Array.isArray(pkg.files) && pkg.files.some((f) => f.includes('.demo-home') || f.includes('.test-tmp'))) {
    errors.push('package.json "files" must not include temporary directories');
  }
} catch (err) {
  errors.push(`Invalid package.json: ${err?.message || err}`);
}

// 3. Check all JS/MJS syntax via node --check
const jsFiles = JS_DIRS.flatMap(collectJsFiles);
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).trim() : err?.message;
    errors.push(`Syntax check failed for ${path.relative(ROOT, file)}: ${stderr}`);
  }
}

// 4. Lightweight pure-Node SVG safety/integrity check for brand/*.svg
const brandDir = path.join(ROOT, 'brand');
if (!fs.existsSync(brandDir)) {
  errors.push('Missing brand/ directory');
} else {
  const svgs = fs.readdirSync(brandDir).filter((n) => n.endsWith('.svg'));
  if (svgs.length === 0) {
    errors.push('No SVG files found in brand/');
  }
  for (const name of svgs) {
    const content = fs.readFileSync(path.join(brandDir, name), 'utf8').trim();
    if (!content.startsWith('<svg')) {
      errors.push(`brand/${name} does not start with <svg`);
    }
    if (!content.endsWith('</svg>')) {
      errors.push(`brand/${name} does not end with </svg>`);
    }
    if (/<script\b/i.test(content)) {
      errors.push(`brand/${name} contains forbidden <script> tag`);
    }
    if (/<image\b[^>]*href\s*=\s*["']https?:/i.test(content)) {
      errors.push(`brand/${name} references an external HTTP image`);
    }
  }
}

// 5. Validate MV3 browser extension manifest
try {
  const extDir = path.join(ROOT, 'extension');
  const manifestPath = path.join(extDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.manifest_version !== 3) {
    errors.push('extension/manifest.json must use manifest_version 3');
  }
  for (const [size, rel] of Object.entries(manifest.icons || {})) {
    const iconFile = path.join(extDir, rel);
    if (!fs.existsSync(iconFile)) {
      errors.push(`extension/manifest.json missing icon (${size}): ${rel}`);
    }
  }
  for (const host of manifest.host_permissions || []) {
    try {
      const u = new URL(String(host).replace(/\/\*$/, '/'));
      if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
        errors.push(`extension/manifest.json host_permissions must stay loopback-only: ${host}`);
      }
    } catch {
      errors.push(`extension/manifest.json invalid host_permissions entry: ${host}`);
    }
  }
} catch (err) {
  errors.push(`Invalid extension/manifest.json: ${err?.message || err}`);
}

// 6. Check version parity across package.json, desktop/package.json, and extension/manifest.json
try {
  const rootVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const desktopVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8')).version;
  const extVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8')).version;
  if (rootVer !== desktopVer || rootVer !== extVer) {
    errors.push(`Version mismatch: package.json=${rootVer}, desktop/package.json=${desktopVer}, extension/manifest.json=${extVer}`);
  }
} catch (err) {
  errors.push(`Version parity check failed: ${err?.message || err}`);
}

if (errors.length > 0) {
  console.error('Release check failed:');
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}

const localeCheck = validateLocaleDir(path.join(ROOT, 'web', 'locales'));
if (localeCheck.errors.length > 0) {
  console.error('Locale library check failed:');
  for (const e of localeCheck.errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}

console.log(
  `Release check passed: ${REQUIRED_FILES.length} repo files, ${jsFiles.length} JS/MJS files, ${localeCheck.locales.length} locales (${localeCheck.keyCount} keys each), brand SVGs, and package.json.`
);
