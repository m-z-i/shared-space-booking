// Shared helpers for agent hook scripts (no dependencies, cross-platform).
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..');

export async function readStdinJson() {
  if (process.stdin.isTTY) return {};
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/** Emit a PreToolUse permission decision and exit. */
export function respond({ permissionDecision, reason }) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision,
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

export function hasNodeModules() {
  return existsSync(path.join(repoRoot, 'node_modules'));
}

/** Run a package binary through node directly (avoids npx/.cmd differences on Windows). */
export function runBin(relativeBin, args, options = {}) {
  const bin = path.join(repoRoot, 'node_modules', relativeBin);
  if (!existsSync(bin)) return { status: 0, stdout: '', stderr: '', skipped: true };
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: options.timeout ?? 60_000,
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', skipped: false };
}

/** Collect file paths mentioned in an edit tool's input. */
export function extractFilePaths(toolInput) {
  const found = new Set();
  const visit = (value, key) => {
    if (typeof value === 'string') {
      if (/^(filePath|path|file|uri)$/i.test(key ?? '')) found.add(value.replace(/^file:\/\/\/?/, ''));
    } else if (Array.isArray(value)) {
      value.forEach((v) => visit(v, key));
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, k);
    }
  };
  visit(toolInput);
  return [...found]
    .map((p) => path.resolve(repoRoot, decodeURIComponent(p)))
    .filter((p) => p.startsWith(repoRoot) && existsSync(p));
}
