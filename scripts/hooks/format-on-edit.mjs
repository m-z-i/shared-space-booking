#!/usr/bin/env node
// PostToolUse hook: formats and lint-fixes files the agent just edited.
// Never blocks; reports remaining lint errors back as a system message.
import path from 'node:path';
import { extractFilePaths, hasNodeModules, readStdinJson, repoRoot, runBin } from './lib.mjs';

const input = await readStdinJson();
const toolName = String(input.tool_name ?? input.toolName ?? '');
if (!/edit|create|replace|write|apply/i.test(toolName) || !hasNodeModules()) process.exit(0);

const files = extractFilePaths(input.tool_input ?? input.toolInput ?? {}).filter(
  (f) =>
    !f.includes(`${path.sep}node_modules${path.sep}`) &&
    !f.includes(`${path.sep}supabase${path.sep}migrations${path.sep}`),
);
if (files.length === 0) process.exit(0);

const prettierable = files.filter((f) => /\.(ts|tsx|js|mjs|cjs|json|md|css|html|ya?ml)$/i.test(f));
const lintable = files.filter(
  (f) => /\.(ts|tsx|js|mjs)$/i.test(f) && !f.includes(`${path.sep}supabase${path.sep}functions${path.sep}`),
);

if (prettierable.length > 0) {
  runBin('prettier/bin/prettier.cjs', ['--write', '--log-level', 'warn', ...prettierable]);
}

if (lintable.length > 0) {
  const result = runBin('eslint/bin/eslint.js', ['--fix', '--no-warn-ignored', ...lintable]);
  const output = (result.stdout + result.stderr).trim();
  if (result.status !== 0 && output) {
    const issues = output
      .split('\n')
      .slice(0, 30)
      .map((line) => line.replace(repoRoot + path.sep, ''))
      .join('\n');
    process.stdout.write(JSON.stringify({ systemMessage: `ESLint issues remain after auto-fix:\n${issues}` }));
  }
}
process.exit(0);
