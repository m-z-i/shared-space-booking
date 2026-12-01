#!/usr/bin/env node
// PreToolUse hook: blocks or asks before dangerous commands and secret access.
// Input: JSON on stdin ({ tool_name, tool_input, ... }). Output: hookSpecificOutput permission decision.
import { readStdinJson, respond } from './lib.mjs';

const input = await readStdinJson();
const toolName = String(input.tool_name ?? input.toolName ?? '');
const toolInput = input.tool_input ?? input.toolInput ?? {};
const text = JSON.stringify(toolInput);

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

const secretPath = /(^|[\\/"])\.env(\.(?!example)[\w.-]+)?"|[\\/"](age|backup)[\w-]*\.key"|\.sql\.age"/i;

const isTerminal = /terminal|shell|bash|powershell|exec|run_in_terminal|command/i.test(toolName);
const isFileTool = /read|file|edit|create|replace|write/i.test(toolName);

if (isTerminal) {
  const command = String(toolInput.command ?? text);
  for (const rule of commandRules) {
    if (rule.pattern.test(command)) {
      respond({ permissionDecision: rule.decision, reason: rule.reason });
    }
  }
}

if (isFileTool && secretPath.test(text)) {
  respond({ permissionDecision: 'deny', reason: 'Access to secret files (.env, keys, encrypted dumps) is blocked.' });
}

process.exit(0);
