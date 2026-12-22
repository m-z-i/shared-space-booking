#!/usr/bin/env node
// Requirement traceability: which FR/NFR/BR IDs from docs/requirements are referenced by tests?
// Usage: npm run trace            (report only)
//        npm run trace -- --strict (exit 1 if an Approved/Implemented MVP requirement has no test)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const ID = /\b(?:FR|NFR)-[A-Z0-9]+-\d{3}\b|\bBR-\d{3}\b/g;

function walk(dir, filter, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

/** Parse requirement headings/table rows: returns Map<id, { status, release }>. */
export function parseRequirements(markdown) {
  const result = new Map();
  const heading =
    /^###\s+((?:FR|NFR)-[A-Z0-9]+-\d{3})[^\n]*\n+\|[^\n]*\n\|[^\n]*\n\|\s*([A-Za-z]+)\s*\|\s*[A-Za-z]+\s*\|\s*([A-Za-z0-9]+)\s*\|/gm;
  for (const m of markdown.matchAll(heading)) result.set(m[1], { status: m[2], release: m[3] });
  const row = /^\|\s*((?:NFR-[A-Z0-9]+-\d{3})|(?:BR-\d{3}))\s*\|.*\|\s*([A-Za-z]+)\s*\|\s*$/gm;
  for (const m of markdown.matchAll(row)) if (!result.has(m[1])) result.set(m[1], { status: m[2], release: 'MVP' });
  return result;
}

export function referencedIds(text) {
  return new Set(text.match(ID) ?? []);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  const strict = process.argv.includes('--strict');
  const reqFiles = walk(path.join(root, 'docs', 'requirements'), (f) => f.endsWith('.md'));
  const requirements = new Map();
  for (const f of reqFiles)
    for (const [id, meta] of parseRequirements(readFileSync(f, 'utf8'))) requirements.set(id, meta);

  const testFiles = [
    ...walk(path.join(root, 'src'), (f) => /\.test\.(ts|tsx)$/.test(f)),
    ...walk(path.join(root, 'scripts'), (f) => /\.test\.mjs$/.test(f)),
    path.join(root, 'scripts', 'db-lite-test.mjs'), // production-seed checks
    ...walk(path.join(root, 'supabase', 'functions'), (f) => /\.test\.ts$/.test(f)),
    ...walk(path.join(root, 'supabase', 'tests'), (f) => f.endsWith('.sql')),
    ...walk(path.join(root, 'e2e'), (f) => /\.spec\.ts$/.test(f)),
  ];
  const covered = new Map();
  for (const f of testFiles) {
    for (const id of referencedIds(readFileSync(f, 'utf8'))) {
      if (!covered.has(id)) covered.set(id, []);
      covered.get(id).push(path.relative(root, f).replaceAll('\\', '/'));
    }
  }

  const rows = [...requirements.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  const uncovered = rows.filter(([id]) => !covered.has(id));
  const unknown = [...covered.keys()].filter((id) => !requirements.has(id));

  console.log(`Requirements: ${rows.length}, covered by tests: ${rows.length - uncovered.length}`);
  console.log('\nUncovered:');
  for (const [id, meta] of uncovered) console.log(`  ${id.padEnd(14)} ${meta.status.padEnd(11)} ${meta.release}`);
  if (unknown.length) console.log(`\nIDs referenced in tests but not found in docs: ${unknown.join(', ')}`);

  const mustCover = uncovered.filter(([, m]) => m.release === 'MVP' && ['Implemented'].includes(m.status));
  if (strict && mustCover.length > 0) {
    console.error(`\n${mustCover.length} implemented MVP requirement(s) without tests.`);
    process.exit(1);
  }
}
