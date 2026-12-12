#!/usr/bin/env node
// Stop hook: quick quality gate (typecheck + lint on changed files) before the agent finishes.
// A documented Stop decision blocks completion once per stop cycle.
import { spawnSync } from 'node:child_process';
import { isMain, repoRoot, runBin, runHook, stopOutput } from './lib.mjs';

export function changedTypeScriptFiles(status) {
  const entries = status.split('\0');
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.length < 4) continue;
    const flags = entry.slice(0, 2);
    const file = entry.slice(3);
    if (/[RC]/.test(flags)) i++;
    if (!flags.includes('D') && /\.(ts|tsx)$/.test(file) && !file.startsWith('supabase/functions/')) {
      files.push(file);
    }
  }
  return [...new Set(files)];
}

export function qualityGate(input, { gitRunner = spawnSync, runner = runBin } = {}) {
  if (input.stop_hook_active === true || input.stopHookActive === true) return;
  const git = gitRunner('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 10_000,
  });
  if (git.error || git.status !== 0) throw new Error('Cannot inspect changed files for the quality gate.');
  const changed = changedTypeScriptFiles(git.stdout ?? '');
  if (changed.length === 0) return;
  const problems = [];
  for (const [label, bin, args] of [
    ['TypeScript', 'typescript/bin/tsc', ['-b', '--pretty', 'false']],
    ['ESLint', 'eslint/bin/eslint.js', ['--no-warn-ignored', ...changed]],
  ]) {
    const result = runner(bin, args, { timeout: 60_000 });
    if (result.status !== 0) {
      const output = (result.stdout + result.stderr).trim().split('\n').slice(0, 30).join('\n');
      problems.push(`${label} failed:\n${output || `Exited with status ${result.status}.`}`);
    }
  }
  if (problems.length > 0) {
    return stopOutput(`Quality gate failed - fix before finishing (or explain why not):\n\n${problems.join('\n\n')}`);
  }
}

if (isMain(import.meta.url)) await runHook('Stop', qualityGate);
