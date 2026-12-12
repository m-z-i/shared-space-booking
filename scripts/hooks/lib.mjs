// Shared helpers for agent hook scripts (no dependencies, cross-platform).
import { existsSync, realpathSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const repoRoot = path.resolve(import.meta.dirname, '..', '..');

export async function readStdinJson() {
  if (process.stdin.isTTY) throw new Error('Hook requires JSON on stdin.');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) throw new Error('Hook input is empty.');
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    throw new Error('Hook input is not valid JSON.');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Hook input must be an object.');
  return input;
}

export function normalizeToolEvent(input) {
  const toolName = input.tool_name ?? input.toolName;
  if (typeof toolName !== 'string' || !toolName) throw new Error('Hook input is missing tool name.');
  let toolInput = input.tool_input ?? input.toolArgs ?? input.toolInput;
  if (typeof toolInput === 'string' && !/^\*\*\* Begin Patch/m.test(toolInput)) {
    try {
      toolInput = JSON.parse(toolInput);
    } catch {
      throw new Error('Hook tool arguments are not valid JSON.');
    }
  }
  if (toolInput === undefined || toolInput === null) throw new Error('Hook input is missing tool arguments.');
  if (typeof toolInput !== 'object' && typeof toolInput !== 'string') {
    throw new Error('Hook tool arguments must be an object or patch.');
  }
  return { toolName, toolInput, cwd: input.cwd ?? repoRoot };
}

// One hook source serves both clients; each consumes its documented fields.
export function permissionOutput({ permissionDecision, reason }) {
  return {
    permissionDecision,
    permissionDecisionReason: reason,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision,
      permissionDecisionReason: reason,
    },
  };
}

export function postToolOutput(message) {
  return {
    additionalContext: message,
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: message },
  };
}

export function stopOutput(reason) {
  return { decision: 'block', reason };
}

export function isMain(url) {
  return Boolean(process.argv[1]) && url === pathToFileURL(path.resolve(process.argv[1])).href;
}

export async function runHook(event, handler) {
  let output;
  try {
    output = await handler(await readStdinJson());
  } catch (error) {
    const reason = `Harness ${event} failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
    process.stderr.write(`${reason}\n`);
    output =
      event === 'PreToolUse'
        ? permissionOutput({ permissionDecision: 'deny', reason })
        : event === 'Stop'
          ? stopOutput(reason)
          : postToolOutput(reason);
  }
  if (output) process.stdout.write(JSON.stringify(output));
}

/** Run a package binary through node directly (avoids npx/.cmd differences on Windows). */
export function runBin(relativeBin, args, options = {}) {
  const bin = path.join(repoRoot, 'node_modules', relativeBin);
  if (!existsSync(bin)) return { status: 1, stdout: '', stderr: `Missing installed tool: ${relativeBin}. Run npm ci.` };
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: options.timeout ?? 45_000,
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: `${result.stderr ?? ''}${result.error ? `\nTool execution failed: ${result.error.message}` : ''}`,
  };
}

export function mentionedFilePaths(toolInput) {
  const found = new Set();
  const visit = (value, key) => {
    if (typeof value === 'string') {
      if (/^(file_?paths?|paths?|file|uri)$/i.test(key ?? '')) found.add(value);
      for (const match of value.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)\r?$/gm)) {
        found.add(match[1].trim());
      }
    } else if (Array.isArray(value)) {
      value.forEach((v) => visit(v, key));
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, k);
    }
  };
  visit(toolInput);
  return [...found];
}

export function isInside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export function extractFilePaths(toolInput, root = repoRoot, cwd = root) {
  const realRoot = realpathSync(root);
  const files = mentionedFilePaths(toolInput).map((file) =>
    file.startsWith('file:') ? fileURLToPath(file) : path.resolve(cwd, file),
  );
  return [
    ...new Set(
      files
        .filter((file) => isInside(root, file) && existsSync(file))
        .map((file) => realpathSync(file))
        .filter((file) => isInside(realRoot, file) && statSync(file).isFile()),
    ),
  ];
}
