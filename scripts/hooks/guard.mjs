#!/usr/bin/env node
// Kiro PreToolUse guard (.kiro/hooks/guard-tools.json, matchers "write" and "shell").
// Reads the hook event JSON on stdin: { hook_event_name, cwd, session_id, tool_name, tool_input }.
// Exit 2 + one line on stderr = block the tool call (Kiro returns the reason to the model).
// Exit 0 = allow. V3 tool ids are e.g. write_file, str_replace, execute_bash; the guard does not
// depend on them and inspects tool_input instead, so a renamed tool cannot slip through.
// Self-test: node scripts/hooks/test-hooks.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOME = os.homedir();

function block(reason) {
  process.stderr.write(`guard: blocked — ${reason}\n`);
  process.exit(2);
}

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  raw = '';
}
let ev = null;
try {
  ev = JSON.parse(raw);
} catch {
  ev = null;
}
// Fail closed: this hook is only registered for write and shell tools.
if (!ev || typeof ev !== 'object') block('unreadable hook event (fail closed)');

const input = ev.tool_input && typeof ev.tool_input === 'object' ? ev.tool_input : {};
const cwd = typeof ev.cwd === 'string' && ev.cwd ? ev.cwd : REPO;

// ---- collect path-like strings, command strings and written text from tool_input -----------
const PATH_KEYS =
  /^(path|paths|file|files|file_path|filepath|target|target_file|destination|dest|new_path|old_path|source_path|dir|directory)$/i;
const CMD_KEYS = /^(command|cmd|script)$/i;
const TEXT_KEYS = /^(content|contents|text|new_str|newstr|file_text|insert_text|new_string)$/i;
const paths = [];
const commands = [];
const texts = [];

function walk(value, key, depth) {
  if (depth > 6 || value == null) return;
  if (typeof value === 'string') {
    if (CMD_KEYS.test(key)) commands.push(value);
    else if (PATH_KEYS.test(key)) paths.push(value);
    else if (TEXT_KEYS.test(key)) texts.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const v of value) walk(v, key, depth + 1);
    return;
  }
  if (typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, k, depth + 1);
}
walk(input, '', 0);

// ---- path rules -----------------------------------------------------------------------------
const expandHome = (p) => (p === '~' || p.startsWith('~/') ? path.join(HOME, p.slice(1)) : p);
const SECRET_FILE = /(^|\/)(\.env(\.[^/]+)?|[^/]+\.pem|[^/]+\.key|id_rsa[^/]*|id_ed25519[^/]*)$/i;

function checkPath(p) {
  const abs = path.resolve(cwd, expandHome(p));
  const rel = path.relative(REPO, abs);
  if (rel === '') return; // the repository root itself
  if (rel.startsWith('..') || path.isAbsolute(rel)) block(`path outside the repository: ${p}`);
  const r = rel.split(path.sep).join('/');
  if (SECRET_FILE.test(r)) block(`secret-like file: ${r}`);
  if (r === '.git' || r.startsWith('.git/')) block(`git internals: ${r}`);
  if (r === 'server/data' || r.startsWith('server/data/')) block(`runtime data: ${r}`);
  if (r === 'docs/KIRO_LOG.md') block('docs/KIRO_LOG.md is maintained by the human lead');
  if (r === '.gitignore') {
    for (const t of texts) {
      if (t.split(/\r?\n/).some((line) => /^\s*\/?\.kiro(\/\**)?\s*$|^\s*\/?\.kiro\*/.test(line))) {
        block('.gitignore must never ignore .kiro (it is part of the submission)');
      }
    }
  }
}
for (const p of paths) checkPath(p);

// ---- shell rules ----------------------------------------------------------------------------
const B = '(^|[\\s;&|(`])'; // command boundary
const SHELL_RULES = [
  [new RegExp(`${B}sudo\\s`), 'sudo'],
  [new RegExp(`${B}(docker|podman|kubectl)\\s`), 'container/cluster commands'],
  [new RegExp(`${B}(ssh|scp|sftp|rsync)\\s`), 'remote shell or copy'],
  [/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/, 'piping a download into a shell'],
  [/\bgit\s+(push|remote|config|reset\s+--hard|clean\s+-[a-z]*f)/, 'git push/remote/config/reset --hard/clean -f'],
  [new RegExp(`${B}kiro-cli\\b`), 'recursive kiro-cli'],
  [/\bnpm\s+(publish|login|adduser|token)\b/, 'npm publish/login/token'],
  [/\bchmod\s+(-R\s+)?0?777\b/, 'chmod 777'],
  [/(~|\$HOME|\$\{HOME\}|\/home\/[^/\s]+)\/\.(ssh|hermes|aws|kiro|config\/gh|docker|npmrc)\b/, 'access to credentials or agent config'],
  [/(^|[\s;&|(<>='"])\/etc\//, '/etc'],
  [new RegExp(`${B}(printenv|env)\\s*($|[;&|])`), 'dumping the environment'],
  [new RegExp(`${B}(nc|ncat|netcat|telnet)\\s`), 'raw network tools'],
];

function checkFileOps(cmd) {
  // rm / mv / cp / touch: every operand must stay inside the repository; rm, mv never touch
  // .git, .kiro or the repo root; recursive rm never takes variables or bare globs.
  const re = /(^|[\s;&|(])(rm|mv|cp|touch)\s+([^;&|)]*)/g;
  let m;
  while ((m = re.exec(cmd))) {
    const verb = m[2];
    const words = m[3].trim().split(/\s+/).filter(Boolean);
    const flags = words.filter((w) => w.startsWith('-')).join(' ');
    const operands = words.filter((w) => !w.startsWith('-'));
    const recursive = /(^|\s)-[a-zA-Z]*[rR]|--recursive/.test(flags);
    for (const raw of operands) {
      const op = raw.replace(/^["']|["']$/g, '');
      if (op.includes('$') || op.includes('`')) block(`${verb} with a shell variable or substitution: "${op}"`);
      if (verb === 'rm' && recursive && op.includes('*') && !op.includes('/')) block(`rm -r with a bare glob: "${op}"`);
      const abs = path.resolve(cwd, expandHome(op.replace(/\/\*+$/, '')));
      const rel = path.relative(REPO, abs);
      if (rel.startsWith('..') || path.isAbsolute(rel)) block(`${verb} outside the repository: ${op}`);
      const r = rel.split(path.sep).join('/');
      if (verb === 'rm' || verb === 'mv') {
        if (rel === '') block(`${verb} on the repository root`);
        if (r === '.git' || r.startsWith('.git/') || r === '.kiro' || r.startsWith('.kiro/')) block(`${verb} on ${r}`);
      }
      if (rel !== '') checkPath(op.replace(/\/\*+$/, ''));
    }
  }
}

function checkCd(cmd) {
  const re = /(^|[\s;&|(])cd\s+([^\s;&|)]+)/g;
  let m;
  while ((m = re.exec(cmd))) {
    const abs = path.resolve(cwd, expandHome(m[2]));
    const rel = path.relative(REPO, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) block(`cd outside the repository: ${m[2]}`);
  }
}

function checkRedirects(cmd) {
  // "> file", ">> file", "tee [-a] file": the target must be inside the repo and not protected.
  const re = /(?:[0-9&]?>>?|\btee\s+(?:-a\s+)?)\s*([^\s;&|)]+)/g;
  let m;
  while ((m = re.exec(cmd))) {
    const target = m[1].replace(/^["']|["']$/g, '');
    if (/^&\d$|^\/dev\/(null|stdout|stderr)$/.test(target)) continue;
    checkPath(target);
  }
}

for (const cmd of commands) {
  const c = cmd.replace(/\\\r?\n/g, ' ');
  for (const [re, why] of SHELL_RULES) if (re.test(c)) block(`${why}: ${c.slice(0, 120)}`);
  checkFileOps(c);
  checkCd(c);
  checkRedirects(c);
}

process.exit(0);
