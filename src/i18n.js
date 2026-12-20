import fs from 'node:fs';
import path from 'node:path';

export function resolveLocaleCode(input, supportedCodes = ['en']) {
  const list = Array.isArray(supportedCodes) && supportedCodes.length > 0 ? supportedCodes : ['en'];
  const fallback = list.includes('en') ? 'en' : list[0];
  if (!input || typeof input !== 'string') return fallback;

  const raw = input.trim().replace(/_/g, '-');
  if (!raw) return fallback;
  const lower = raw.toLowerCase();

  // Exact case-insensitive match first
  const exact = list.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;

  // Chinese script/region mapping
  if (lower === 'zh' || lower.startsWith('zh-hans') || lower === 'zh-sg' || lower === 'zh-my') {
    if (list.includes('zh-CN')) return 'zh-CN';
  }
  if (lower.startsWith('zh-hant') || lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo') {
    if (list.includes('zh-TW')) return 'zh-TW';
  }

  // Primary language subtag match (e.g. ja-JP -> ja, fr-CA -> fr)
  const primary = lower.split('-')[0];
  const primaryMatch = list.find((c) => c.toLowerCase() === primary || c.toLowerCase().split('-')[0] === primary);
  if (primaryMatch) return primaryMatch;

  return fallback;
}

export function formatTemplate(template, vars = {}) {
  return String(template ?? '').replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null
      ? String(vars[key])
      : full
  );
}

function extractPlaceholders(str) {
  const set = new Set();
  const re = /\{([a-zA-Z0-9_]+)\}/g;
  let m;
  while ((m = re.exec(String(str || ''))) !== null) {
    set.add(m[1]);
  }
  return [...set].sort();
}

export function validateLocaleDir(localesDir) {
  const errors = [];
  const locales = [];

  const manifestPath = path.join(localesDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { errors: [`Missing manifest.json in ${localesDir}`], locales: [] };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return { errors: [`Invalid manifest.json: ${err?.message || err}`], locales: [] };
  }

  if (!Array.isArray(manifest.locales) || manifest.locales.length === 0) {
    return { errors: ['manifest.json must contain a non-empty "locales" array'], locales: [] };
  }

  const basePath = path.join(localesDir, 'en.json');
  if (!fs.existsSync(basePath)) {
    return { errors: ['Missing base locale file en.json'], locales: [] };
  }

  let baseDict;
  try {
    baseDict = JSON.parse(fs.readFileSync(basePath, 'utf8'));
  } catch (err) {
    return { errors: [`Invalid en.json: ${err?.message || err}`], locales: [] };
  }

  const baseKeys = Object.keys(baseDict).sort();
  const basePlaceholders = new Map(baseKeys.map((k) => [k, extractPlaceholders(baseDict[k]).join(',')]));

  const seenCodes = new Set();
  for (const entry of manifest.locales) {
    if (!entry || typeof entry.code !== 'string' || !entry.code.trim()) {
      errors.push('manifest.json contains locale entry with missing "code"');
      continue;
    }
    const code = entry.code.trim();
    if (seenCodes.has(code)) {
      errors.push(`Duplicate locale code in manifest.json: ${code}`);
      continue;
    }
    seenCodes.add(code);

    if (entry.dir !== 'ltr' && entry.dir !== 'rtl') {
      errors.push(`Locale ${code} must specify dir: "ltr" or "rtl"`);
    }
    if (!entry.nativeName || !entry.name) {
      errors.push(`Locale ${code} must specify both "name" and "nativeName"`);
    }

    const filePath = path.join(localesDir, `${code}.json`);
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing locale file: ${code}.json`);
      continue;
    }

    let dict;
    try {
      dict = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in ${code}.json: ${err?.message || err}`);
      continue;
    }

    const keys = Object.keys(dict).sort();
    for (const k of baseKeys) {
      if (!Object.prototype.hasOwnProperty.call(dict, k)) {
        errors.push(`Locale ${code}.json is missing key: ${k}`);
        continue;
      }
      if (typeof dict[k] !== 'string' || dict[k].trim().length === 0) {
        errors.push(`Locale ${code}.json has empty/non-string value for key: ${k}`);
        continue;
      }
      const actualPh = extractPlaceholders(dict[k]).join(',');
      if (actualPh !== basePlaceholders.get(k)) {
        errors.push(
          `Locale ${code}.json key "${k}" placeholders [${actualPh}] do not match en.json [${basePlaceholders.get(k)}]`
        );
      }
    }
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(baseDict, k)) {
        errors.push(`Locale ${code}.json has unknown extra key: ${k}`);
      }
    }

    locales.push({ code, name: entry.name, nativeName: entry.nativeName, dir: entry.dir });
  }

  return { errors, locales, keyCount: baseKeys.length };
}
