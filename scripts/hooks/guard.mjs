#!/usr/bin/env node
// PreToolUse hook: blocks or asks before dangerous commands and secret access.
import { isMain, mentionedFilePaths, normalizeToolEvent, permissionOutput, runHook } from './lib.mjs';
import { fileURLToPath } from 'node:url';

/** @type {{ pattern: RegExp, decision: 'deny' | 'ask', reason: string }[]} */
const commandRules = [
  {
    pattern: /git\s+push\b[^"]*(--force\b|\s-f\b|--force-with-lease)/i,
    decision: 'deny',
    reason: 'Force-push is not allowed from agent sessions.',
  },
  { pattern: /--no-verify\b/i, decision: 'deny', reason: 'Bypassing git hooks (--no-verify) is not allowed.' },
  {
    pattern: /supabase\s+db\s+push\b/i,
    decision: 'deny',
    reason: 'Remote migrations run only via the CI deploy workflow.',
  },
  {
    pattern: /supabase\s+db\s+reset\b[^"]*--linked/i,
    decision: 'deny',
    reason: 'Resetting a remote Supabase database is destructive.',
  },
  {
    pattern: /supabase\s+(link|secrets\s+set|functions\s+deploy)\b/i,
    decision: 'ask',
    reason: 'This command touches a remote Supabase project.',
  },
  { pattern: /\bdrop\s+(table|schema|database)\b/i, decision: 'ask', reason: 'DROP statement detected.' },
  {
    pattern: /git\s+reset\s+--hard|git\s+clean\s+-[a-z]*f/i,
    decision: 'ask',
    reason: 'Discards local work irreversibly.',
  },
  {
    pattern: /\brm\s+-[a-z]*r[a-z]*f|\brm\s+-[a-z]*f[a-z]*r|Remove-Item\b[^"]*-Recurse/i,
    decision: 'ask',
    reason: 'Recursive delete detected.',
  },
  { pattern: /git\s+push\b/i, decision: 'ask', reason: 'Pushing to the remote requires confirmation.' },
  {
    pattern: /(cat|type|Get-Content|gc|more|less)\s+[^"|;]*\.env(?!\.example)\b/i,
    decision: 'deny',
    reason: 'Reading .env files (secrets) is not allowed.',
  },
];

export function evaluateGuard({ toolName, toolInput }) {
  const isTerminal = /terminal|shell|bash|powershell|exec|command/i.test(toolName);
  const isFileTool = /read|file|edit|create|replace|write|apply|view|grep|glob|search|rg/i.test(toolName);
  if (isTerminal) {
    if (typeof toolInput?.command !== 'string') throw new Error('Terminal hook input is missing command.');
    const command = toolInput.command;
    for (const rule of commandRules) {
      if (rule.pattern.test(command)) {
        return { permissionDecision: rule.decision, reason: rule.reason };
      }
    }
  }

  if (
    isFileTool &&
    mentionedFilePaths(toolInput).some((file) => {
      const filename = file.startsWith('file:') ? fileURLToPath(file) : file;
      const basename = filename.replaceAll('\\', '/').split('/').at(-1);
      return (
        (/^\.env(?:\.|$)/i.test(basename) && basename !== '.env.example') ||
        /\.(?:key|pem|sql(?:\.gz)?\.age|dump)$/i.test(basename)
      );
    })
  ) {
    return { permissionDecision: 'deny', reason: 'Access to secret files (.env, keys, encrypted dumps) is blocked.' };
  }
}

if (isMain(import.meta.url)) {
  await runHook('PreToolUse', (input) => {
    const decision = evaluateGuard(normalizeToolEvent(input));
    return decision ? permissionOutput(decision) : undefined;
  });
}
