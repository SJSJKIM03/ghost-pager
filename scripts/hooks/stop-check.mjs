#!/usr/bin/env node
// Kiro Stop / PostTaskExecution hook: typecheck + unit/property tests when source files changed.
//   Stop (default): on failure print the tail of the output to stderr and exit 1, which makes
//     Kiro start another turn to fix it — at most 2 times per session (counter in os.tmpdir()).
//   --report-only (PostTaskExecution): run the same checks, print one line, always exit 0.
// Skips quietly (exit 0) when there is no package.json/test script or no relevant change.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const reportOnly = process.argv.includes('--report-only');
const MAX_RETRIES = 2;
const TOTAL_BUDGET_MS = 240_000;

let ev = {};
try {
  const raw = fs.readFileSync(0, 'utf8');
  ev = raw.trim() ? JSON.parse(raw) : {};
} catch {
  ev = {};
}
const sessionId = String(ev.session_id ?? 'no-session').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'no-session';
const counterFile = path.join(os.tmpdir(), `ghost-pager-stop-check-${sessionId}.count`);

function done(code, line, toStderr = false) {
  (toStderr ? process.stderr : process.stdout).write(`${line}\n`);
  process.exit(code);
}

const pkgFile = path.join(REPO, 'package.json');
if (!fs.existsSync(pkgFile)) done(0, 'stop-check: skipped (no package.json yet)');
let pkg;
try {
  pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
} catch {
  done(reportOnly ? 0 : 1, 'stop-check: package.json is not valid JSON', !reportOnly);
}
if (!pkg?.scripts?.test) done(0, 'stop-check: skipped (no test script)');

const st = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: REPO, encoding: 'utf8' });
const changed = (st.stdout || '')
  .split('\n')
  .filter(Boolean)
  .map((l) => l.slice(3).split(' -> ').pop())
  .filter((p) => /^(app|server|shared|e2e)\//.test(p) || /^(package\.json|tsconfig.*\.json|vite(st)?\.config\.ts)$/.test(p));
if (changed.length === 0 && !reportOnly) done(0, 'stop-check: skipped (no source changes)');

let tries = 0;
try {
  tries = Number.parseInt(fs.readFileSync(counterFile, 'utf8'), 10) || 0;
} catch {
  tries = 0;
}
if (!reportOnly && tries >= MAX_RETRIES) {
  done(0, `stop-check: still failing after ${MAX_RETRIES} automatic retries — leaving it for the human lead`);
}

const started = Date.now();
function run(args) {
  const left = Math.max(10_000, TOTAL_BUDGET_MS - (Date.now() - started));
  const r = spawnSync('npm', args, { cwd: REPO, encoding: 'utf8', timeout: left, env: { ...process.env, CI: '1', FORCE_COLOR: '0' } });
  const output = `${r.stdout || ''}${r.stderr || ''}`;
  return { ok: r.status === 0, output, timedOut: r.error?.code === 'ETIMEDOUT' };
}

const steps = [];
if (pkg.scripts.typecheck) steps.push(['typecheck', ['run', 'typecheck', '--silent']]);
steps.push(['tests', ['test', '--silent']]);

for (const [name, args] of steps) {
  const r = run(args);
  if (!r.ok) {
    const tail = r.output.trimEnd().split('\n').slice(-60).join('\n');
    const msg = `stop-check: ${name} ${r.timedOut ? 'timed out' : 'failed'}`;
    if (reportOnly) done(0, `${msg} (report only)`);
    fs.writeFileSync(counterFile, String(tries + 1));
    done(1, `${msg} — fix this before finishing (attempt ${tries + 1}/${MAX_RETRIES}):\n${tail}`, true);
  }
  if (name === 'tests') {
    const m = r.output.match(/Tests\s+(\d+)\s+passed/);
    try {
      fs.rmSync(counterFile, { force: true });
    } catch {
      /* ignore */
    }
    done(0, `stop-check: ${pkg.scripts.typecheck ? 'typecheck ok, ' : ''}${m ? `${m[1]} tests passed` : 'tests passed'}`);
  }
}
