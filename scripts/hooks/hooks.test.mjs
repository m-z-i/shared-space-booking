import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { extractFilePaths, normalizeToolEvent, permissionOutput, postToolOutput, runBin } from './lib.mjs';
import { evaluateGuard } from './guard.mjs';
import { changedTypeScriptFiles, qualityGate } from './quality-gate.mjs';
import { formatEdits } from './format-on-edit.mjs';

describe('shared hook contracts', () => {
  it('[NFR-MAINT-003] normalizes Claude, Copilot and legacy edit inputs including JSON toolArgs', () => {
    for (const input of [
      { tool_name: 'Edit', tool_input: { file_path: 'AGENTS.md' } },
      { toolName: 'edit', toolArgs: '{"file_path":"AGENTS.md"}' },
      { toolName: 'edit', toolInput: { file_path: 'AGENTS.md' } },
    ]) {
      expect(normalizeToolEvent(input).toolInput).toEqual({ file_path: 'AGENTS.md' });
    }
    expect(() => normalizeToolEvent({ toolName: 'edit', toolArgs: 'not JSON' })).toThrow();
    expect(() => normalizeToolEvent({})).toThrow();
  });

  it('[NFR-SEC-006] denies secrets and remote destructive operations in each client without executing commands', () => {
    for (const toolName of ['Bash', 'PowerShell', 'powershell', 'run_in_terminal']) {
      expect(
        evaluateGuard({ toolName, toolInput: { command: 'git push --force origin main' } })?.permissionDecision,
      ).toBe('deny');
      expect(evaluateGuard({ toolName, toolInput: { command: 'git push origin main' } })?.permissionDecision).toBe(
        'ask',
      );
      expect(
        evaluateGuard({ toolName, toolInput: { command: 'supabase db reset --linked' } })?.permissionDecision,
      ).toBe('deny');
      expect(evaluateGuard({ toolName, toolInput: { command: 'npm run check' } })).toBeUndefined();
    }
    for (const toolName of ['Read', 'Write', 'Edit', 'apply_patch']) {
      for (const file of [
        '.env',
        '.env.local',
        'subdir/.env.production',
        'backup.key',
        'data.sql.age',
        'data.sql.gz.age',
      ]) {
        expect(evaluateGuard({ toolName, toolInput: { file_path: file } })?.permissionDecision).toBe('deny');
      }
      expect(evaluateGuard({ toolName, toolInput: { file_path: '.env.example' } })).toBeUndefined();
    }
    expect(evaluateGuard({ toolName: 'Read', toolInput: { uri: 'file:///C:/repo/%2Eenv' } })?.permissionDecision).toBe(
      'deny',
    );
    expect(evaluateGuard({ toolName: 'rg', toolInput: { paths: ['.env.local'] } })?.permissionDecision).toBe('deny');
  });

  it('[NFR-SEC-006] emits documented decisions for both clients and fails closed on malformed stdin', () => {
    const output = permissionOutput({ permissionDecision: 'deny', reason: 'Blocked' });
    expect(output.permissionDecision).toBe('deny');
    expect(output.hookSpecificOutput).toEqual({
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: 'Blocked',
    });
    const result = spawnSync(process.execPath, [path.join(import.meta.dirname, 'guard.mjs')], {
      input: '{bad JSON',
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).permissionDecision).toBe('deny');
    expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
  });

  it('[NFR-SEC-006] extracts snake_case paths, URIs and patches without crossing the real repository boundary', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'ssb-hook-paths-'));
    const sibling = `${root}-other`;
    try {
      mkdirSync(sibling);
      writeFileSync(path.join(root, 'file.md'), 'text');
      writeFileSync(path.join(sibling, 'outside.md'), 'text');
      expect(
        extractFilePaths(
          {
            file_path: 'file.md',
            uri: pathToFileURL(path.join(root, 'file.md')).href,
            patch: '*** Begin Patch\n*** Update File: file.md\n@@\n-text\n+new\n*** End Patch',
            files: [{ path: path.join(sibling, 'outside.md') }],
          },
          root,
        ),
      ).toEqual([path.join(root, 'file.md')]);
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(sibling, { recursive: true, force: true });
    }
  });

  it('[NFR-MAINT-003] surfaces formatter failures and missing dependencies without claiming success', () => {
    const calls = [];
    const runner = (bin) => {
      calls.push(bin);
      return { status: 1, stdout: '', stderr: 'formatter failed' };
    };
    const result = formatEdits({ toolName: 'Edit', toolInput: { file_path: 'AGENTS.md' } }, { runner });
    expect(calls).toEqual(['prettier/bin/prettier.cjs']);
    expect(result).toContain('formatter failed');
    const output = postToolOutput(result);
    expect(output.additionalContext).toEqual(output.hookSpecificOutput.additionalContext);
    const missing = runBin('missing-harness-binary', []);
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain('Missing');
  });

  it('[NFR-MAINT-003] parses NUL-delimited git status including renamed and spaced TypeScript paths', () => {
    expect(
      changedTypeScriptFiles(
        ' M src/file with spaces.ts\0R  src/new.tsx\0src/old.tsx\0?? scripts/hooks/new.test.mjs\0' +
          ' M supabase/functions/worker/index.ts\0 D src/deleted.ts\0',
      ),
    ).toEqual(['src/file with spaces.ts', 'src/new.tsx']);
  });

  it('[NFR-MAINT-003] blocks completion on tool failures and prevents stop recursion', () => {
    const runner = () => ({ status: 1, stdout: '', stderr: 'Missing tool' });
    const gitRunner = () => ({ status: 0, stdout: ' M src/changed.ts\0' });
    expect(qualityGate({}, { runner, gitRunner })).toEqual({
      decision: 'block',
      reason: expect.stringContaining('Missing tool'),
    });
    expect(
      qualityGate(
        { stop_hook_active: true },
        {
          gitRunner: () => {
            throw new Error('Must not run a second time');
          },
        },
      ),
    ).toBeUndefined();
    expect(() => qualityGate({}, { gitRunner: () => ({ status: 1 }) })).toThrow('Cannot inspect changed files');
  });
});
