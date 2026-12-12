#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { isMain } from './hooks/lib.mjs';

export function playwrightCommand(platform = process.platform) {
  return platform === 'win32'
    ? {
        command: process.env.ComSpec ?? 'cmd.exe',
        args: ['/d', '/s', '/c', 'npx -y @playwright/mcp@latest --isolated'],
      }
    : { command: 'npx', args: ['-y', '@playwright/mcp@latest', '--isolated'] };
}

if (isMain(import.meta.url)) {
  const { command, args } = playwrightCommand();
  const child = spawn(command, args, { stdio: 'inherit' });
  child.on('error', (error) => {
    process.stderr.write(`Playwright MCP failed to start: ${error.message}\n`);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    if (signal) process.stderr.write(`Playwright MCP terminated by ${signal}.\n`);
    process.exitCode = code ?? 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => child.kill(signal));
  }
}
