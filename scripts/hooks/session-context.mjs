#!/usr/bin/env node
// Kiro SessionStart hook: prints a short orientation (stdout is added to the agent's context).
// Always exits 0 and never prints more than 40 lines.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (...args) => {
  const r = spawnSync('git', args, { cwd: REPO, encoding: 'utf8', timeout: 5000 });
  return r.status === 0 ? r.stdout.trimEnd() : '';
};

const out = [];
try {
  out.push(`Repository: ghost-pager · branch ${git('branch', '--show-current') || '(detached)'}`);
  const status = git('status', '--short').split('\n').filter(Boolean);
  out.push(`Working tree: ${status.length ? `${status.length} changed path(s)` : 'clean'}`);
  out.push(...status.slice(0, 20).map((l) => `  ${l}`));
  const log = git('log', '-5', '--oneline').split('\n').filter(Boolean);
  if (log.length) out.push('Last commits:', ...log.map((l) => `  ${l}`));

  const tasksFile = path.join(REPO, '.kiro', 'specs', 'ghost-pager', 'tasks.md');
  if (fs.existsSync(tasksFile)) {
    const lines = fs.readFileSync(tasksFile, 'utf8').split('\n');
    const open = lines.filter((l) => /^\s*- \[ \]/.test(l));
    const done = lines.filter((l) => /^\s*- \[x\]/i.test(l));
    const firstTop = lines.find((l) => /^- \[ \]/.test(l));
    out.push(`Spec tasks: ${done.length} done, ${open.length} open (including sub-tasks)`);
    if (firstTop) out.push(`Next top-level task: ${firstTop.replace(/^- \[ \]\s*/, '').trim()}`);
  }
} catch (err) {
  out.push(`session-context: ${err.message}`);
}
console.log(out.slice(0, 40).join('\n'));
process.exit(0);
