#!/usr/bin/env node
// PostToolUse hook: formats and lint-fixes files the agent just edited.
// Reports failures as additional context without blocking a completed edit.
import path from 'node:path';
import { extractFilePaths, isMain, normalizeToolEvent, postToolOutput, repoRoot, runBin, runHook } from './lib.mjs';

export function formatEdits({ toolName, toolInput, cwd = repoRoot }, { runner = runBin } = {}) {
  if (!/edit|create|replace|write|apply/i.test(toolName)) return;
  const files = extractFilePaths(toolInput, repoRoot, cwd).filter(
    (f) =>
      !f.includes(`${path.sep}node_modules${path.sep}`) &&
      !f.includes(`${path.sep}supabase${path.sep}migrations${path.sep}`),
  );
  const prettierable = files.filter((f) => /\.(ts|tsx|js|mjs|cjs|json|md|css|html|ya?ml)$/i.test(f));
  const lintable = files.filter(
    (f) => /\.(ts|tsx|js|mjs)$/i.test(f) && !f.includes(`${path.sep}supabase${path.sep}functions${path.sep}`),
  );
  const problems = [];
  const run = (label, bin, args) => {
    const result = runner(bin, args);
    if (result.status !== 0) {
      const issues = (result.stdout + result.stderr)
        .trim()
        .split('\n')
        .slice(0, 30)
        .map((line) => line.replaceAll(repoRoot + path.sep, ''))
        .join('\n');
      problems.push(`${label} failed:\n${issues || `Exited with status ${result.status}.`}`);
    }
  };

  if (prettierable.length > 0) {
    run('Prettier', 'prettier/bin/prettier.cjs', ['--write', '--log-level', 'warn', ...prettierable]);
  }
  if (lintable.length > 0) {
    run('ESLint', 'eslint/bin/eslint.js', ['--fix', '--no-warn-ignored', ...lintable]);
  }
  if (problems.length > 0) return problems.join('\n\n');
}

if (isMain(import.meta.url)) {
  await runHook('PostToolUse', (input) => {
    const message = formatEdits(normalizeToolEvent(input));
    return message ? postToolOutput(message) : undefined;
  });
}
