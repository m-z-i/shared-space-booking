#!/usr/bin/env node
// Stop hook: quick quality gate (typecheck + lint on changed files) before the agent finishes.
// Exit code 2 with stderr asks the agent to continue and fix the problems (only once per stop cycle).
import { spawnSync } from 'node:child_process';
import { hasNodeModules, readStdinJson, repoRoot, runBin } from './lib.mjs';

const input = await readStdinJson();
if (input.stop_hook_active || input.stopHookActive || !hasNodeModules()) process.exit(0);

const git = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: repoRoot, encoding: 'utf8' });
const changed = (git.stdout ?? '')
  .split('\n')
  .map((l) => l.slice(3).trim().replace(/^"|"$/g, ''))
  .filter((f) => /\.(ts|tsx)$/.test(f) && !f.startsWith('supabase/functions/'));
if (changed.length === 0) process.exit(0);

const problems = [];

const tsc = runBin('typescript/bin/tsc', ['-b', '--pretty', 'false'], { timeout: 120_000 });
if (tsc.status !== 0)
  problems.push(`TypeScript errors:\n${(tsc.stdout + tsc.stderr).trim().split('\n').slice(0, 25).join('\n')}`);

const eslint = runBin('eslint/bin/eslint.js', ['--no-warn-ignored', ...changed], { timeout: 120_000 });
if (eslint.status !== 0) {
  problems.push(`ESLint errors:\n${(eslint.stdout + eslint.stderr).trim().split('\n').slice(0, 40).join('\n')}`);
}

if (problems.length > 0) {
  process.stderr.write(
    `Quality gate failed – fix before finishing (or explain why not):\n\n${problems.join('\n\n')}\n`,
  );
  process.exit(2);
}
process.exit(0);
