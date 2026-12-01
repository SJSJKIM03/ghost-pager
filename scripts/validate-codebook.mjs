#!/usr/bin/env node
// Validates shared/codebook/codebook.json against the schema in .kiro/steering/pager-lore.md.
// Usage: node scripts/validate-codebook.mjs [path/to/codebook.json]
// Prints "codebook ok: N entries, M sources" (exit 0) or every problem (exit 1).
// Used by the codebook-on-save hook and the lore-keeper agent. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(repoRoot, 'shared', 'codebook', 'codebook.json');

const MECHANISMS = new Set(['sound', 'strokes', 'shape', 'mixed']);
const STATUSES = new Set(['sourced', 'folk']);
const MOODS = new Set([
  'love', 'miss', 'hurry', 'urgent', 'come', 'onmyway', 'friends',
  'cheer', 'luck', 'fun', 'busy', 'angry', 'goodbye', 'thanks',
]);
const CODE_RE = /^[0-9*#]{1,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ENTRY_KEYS = new Set(['code', 'ko', 'en', 'mechanism', 'why', 'moods', 'status', 'sources', 'note']);

const problems = [];
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isValidDate = (s) => DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

let book;
try {
  book = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (err) {
  console.error(`codebook: cannot read or parse ${path.relative(repoRoot, file)}: ${err.message}`);
  process.exit(1);
}

if (!book || typeof book !== 'object' || Array.isArray(book)) {
  console.error('codebook: top level must be an object { version, updated, sources, entries }');
  process.exit(1);
}
if (!Number.isInteger(book.version) || book.version < 1) problems.push('version must be a positive integer');
if (!isStr(book.updated) || !isValidDate(book.updated)) problems.push('updated must be YYYY-MM-DD');

const sources =
  book.sources && typeof book.sources === 'object' && !Array.isArray(book.sources) ? book.sources : null;
if (!sources) problems.push('sources must be an object map { id: {title, publisher, url, accessed} }');
const entries = Array.isArray(book.entries) ? book.entries : null;
if (!entries) problems.push('entries must be an array');

for (const [id, s] of Object.entries(sources ?? {})) {
  const at = `source "${id}"`;
  if (!ID_RE.test(id)) problems.push(`${at}: id must be kebab-case`);
  if (!s || typeof s !== 'object') {
    problems.push(`${at}: must be an object`);
    continue;
  }
  for (const k of ['title', 'publisher', 'url', 'accessed']) if (!isStr(s[k])) problems.push(`${at}: missing ${k}`);
  if (isStr(s.url) && !/^https?:\/\/[^\s/]+\.[^\s]+$/.test(s.url)) problems.push(`${at}: url must be http(s)://host/...`);
  if (isStr(s.accessed) && !isValidDate(s.accessed)) problems.push(`${at}: accessed must be YYYY-MM-DD`);
}

const seen = new Map();
const used = new Set();
(entries ?? []).forEach((e, i) => {
  const at = `entry #${i + 1}${e && isStr(e.code) ? ` (${e.code})` : ''}`;
  if (!e || typeof e !== 'object' || Array.isArray(e)) {
    problems.push(`${at}: must be an object`);
    return;
  }
  if (!isStr(e.code) || !CODE_RE.test(e.code)) problems.push(`${at}: code must match ^[0-9*#]{1,20}$`);
  else if (seen.has(e.code)) problems.push(`${at}: duplicate code (also entry #${seen.get(e.code)})`);
  else seen.set(e.code, i + 1);
  if (!isStr(e.ko)) problems.push(`${at}: missing ko`);
  if (!isStr(e.en)) problems.push(`${at}: missing en`);
  if (!MECHANISMS.has(e.mechanism)) problems.push(`${at}: mechanism must be one of ${[...MECHANISMS].join('|')}`);
  if (!e.why || typeof e.why !== 'object' || !isStr(e.why.en) || !isStr(e.why.ko)) {
    problems.push(`${at}: why must be { en, ko }`);
  }
  if (!Array.isArray(e.moods) || e.moods.length === 0) problems.push(`${at}: moods must be a non-empty array`);
  else for (const m of e.moods) if (!MOODS.has(m)) problems.push(`${at}: unknown mood "${m}"`);
  if (!STATUSES.has(e.status)) problems.push(`${at}: status must be sourced|folk`);
  if (!Array.isArray(e.sources)) problems.push(`${at}: sources must be an array`);
  else {
    if (e.status === 'sourced' && e.sources.length === 0) problems.push(`${at}: sourced entry needs at least one source`);
    for (const id of e.sources) {
      used.add(id);
      if (!sources || !Object.hasOwn(sources, id)) problems.push(`${at}: unknown source id "${id}"`);
    }
  }
  if (e.note !== undefined && !isStr(e.note)) problems.push(`${at}: note must be a non-empty string when present`);
  const extra = Object.keys(e).filter((k) => !ENTRY_KEYS.has(k));
  if (extra.length) problems.push(`${at}: unknown field(s) ${extra.join(', ')}`);
});

for (const id of Object.keys(sources ?? {})) if (!used.has(id)) problems.push(`source "${id}": not used by any entry`);

if (problems.length) {
  console.error(`codebook: ${problems.length} problem(s) in ${path.relative(repoRoot, file)}`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`codebook ok: ${entries.length} entries, ${Object.keys(sources).length} sources`);
