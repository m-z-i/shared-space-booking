#!/usr/bin/env node
// Verifies that every locale has exactly the same keys and placeholders as the reference locale (en).
// Usage: npm run i18n:check            (exit 1 on problems)
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
export const LOCALES = ['hu', 'en', 'de', 'fr', 'es'];
const REFERENCE = 'en';
const PLURAL_SUFFIXES = /_(zero|one|two|few|many|other)$/;

/** Flatten nested JSON into dotted keys. */
export function flatten(obj, prefix = '') {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) Object.assign(out, flatten(value, full));
    else out[full] = value;
  }
  return out;
}

/** Plural variants differ per language (CLDR), so compare plural keys by their base name. */
export function normaliseKeys(keys) {
  return new Set(keys.map((k) => k.replace(PLURAL_SUFFIXES, '_#plural')));
}

export function placeholders(text) {
  return [...String(text).matchAll(/\{\{\s*([\w.]+)\s*(?:,[^}]*)?\}\}/g)].map((m) => m[1]).sort();
}

export function compareLocales(dirs) {
  const problems = [];
  const ref = dirs[REFERENCE];
  for (const [lng, namespaces] of Object.entries(dirs)) {
    if (lng === REFERENCE) continue;
    for (const ns of new Set([...Object.keys(ref), ...Object.keys(namespaces)])) {
      const refFlat = ref[ns];
      const flat = namespaces[ns];
      if (!refFlat) {
        problems.push(`${lng}/${ns}.json has no ${REFERENCE} counterpart`);
        continue;
      }
      if (!flat) {
        problems.push(`${lng}/${ns}.json is missing`);
        continue;
      }
      const refKeys = normaliseKeys(Object.keys(refFlat));
      const keys = normaliseKeys(Object.keys(flat));
      for (const k of refKeys) if (!keys.has(k)) problems.push(`${lng}/${ns}: missing key "${k}"`);
      for (const k of keys) if (!refKeys.has(k)) problems.push(`${lng}/${ns}: extra key "${k}"`);
      for (const [key, value] of Object.entries(flat)) {
        if (typeof value !== 'string' || value.trim() === '') {
          problems.push(`${lng}/${ns}: "${key}" is empty or not a string`);
          continue;
        }
        const refValue = refFlat[key] ?? refFlat[key.replace(PLURAL_SUFFIXES, '_other')];
        if (refValue !== undefined && placeholders(refValue).join() !== placeholders(value).join()) {
          problems.push(`${lng}/${ns}: "${key}" placeholders differ from ${REFERENCE}`);
        }
      }
    }
  }
  return problems;
}

function loadDir(dir) {
  const result = {};
  for (const lng of LOCALES) {
    const lngDir = path.join(dir, lng);
    result[lng] = {};
    if (!existsSync(lngDir)) continue;
    for (const file of readdirSync(lngDir).filter((f) => f.endsWith('.json'))) {
      result[lng][file.replace(/\.json$/, '')] = flatten(JSON.parse(readFileSync(path.join(lngDir, file), 'utf8')));
    }
  }
  return result;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  const targets = [path.join(root, 'src', 'locales'), path.join(root, 'supabase', 'functions', '_shared', 'i18n')];
  let problems = [];
  for (const dir of targets.filter(existsSync)) {
    problems = problems.concat(compareLocales(loadDir(dir)).map((p) => `${path.relative(root, dir)}: ${p}`));
  }
  if (problems.length > 0) {
    console.error(`i18n check failed (${problems.length} problem(s)):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`i18n check passed for ${LOCALES.join(', ')}.`);
}
