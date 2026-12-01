import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.dirname(path.dirname(__dirname));

const input = fs.readFileSync('/dev/stdin', 'utf8');
let eventData;

try {
  eventData = JSON.parse(input);
} catch (e) {
  if (['write', 'shell'].includes(eventData?.tool_name)) {
    console.error('Failed to parse hook event');
    process.exit(2);
  }
  process.exit(0);
}

const { tool_name, tool_input } = eventData;
if (!['write', 'shell'].includes(tool_name)) {
  process.exit(0);
}

function collectPaths(obj, paths = []) {
  if (!obj || typeof obj !== 'object') return paths;
  for (const [key, value] of Object.entries(obj)) {
    if (key === 'command' || key === 'cmd') {
      paths.push(value);
    } else if (typeof value === 'string' && (key.includes('path') || key === 'target' || key === 'destination')) {
      paths.push(value);
    } else if (typeof value === 'object') {
      collectPaths(value, paths);
    }
  }
  return paths;
}

const paths = collectPaths(tool_input);

for (const pathOrCmd of paths) {
  if (typeof pathOrCmd !== 'string') continue;
  
  let resolved;
  try {
    resolved = path.resolve(rootDir, pathOrCmd);
  } catch (e) {
    continue;
  }
  
  if (!resolved.startsWith(rootDir + '/') && resolved !== rootDir) {
    console.error('Path outside repo: ' + pathOrCmd);
    process.exit(2);
  }
  
  const rel = path.relative(rootDir, resolved);
  if (rel.includes('.env') || rel.includes('.env.') || rel.endsWith('.pem') || rel.endsWith('.key')) {
    console.error('Forbidden path: ' + pathOrCmd);
    process.exit(2);
  }
  if (rel.startsWith('server/data') || rel.startsWith('.git')) {
    console.error('Forbidden path: ' + pathOrCmd);
    process.exit(2);
  }
  if (rel === 'docs/KIRO_LOG.md') {
    console.error('Forbidden path: ' + pathOrCmd);
    process.exit(2);
  }
  if (rel === '.gitignore') {
    if (pathOrCmd.includes('.kiro')) {
      console.error('.gitignore cannot ignore .kiro');
      process.exit(2);
    }
  }
}

const commands = paths.filter(p => typeof p === 'string' && (p.includes(' ') || p.includes('\"') || p.includes("'")));
const commandStrings = typeof tool_input === 'object' ? (tool_input.command || tool_input.cmd || '') : '';

for (const cmd of [commandStrings, ...commands]) {
  const lower = cmd.toLowerCase();
  if (lower.includes('sudo ') || lower.includes('docker ') || lower.includes('ssh ') || lower.includes('scp ')) {
    console.error('Forbidden command: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('curl ') && lower.includes('| sh')) {
    console.error('Forbidden command pattern: curl ... | sh');
    process.exit(2);
  }
  if (lower.includes('wget ') && lower.includes('| sh')) {
    console.error('Forbidden command pattern: wget ... | sh');
    process.exit(2);
  }
  if (lower.includes('git push') || lower.includes('git remote') || lower.includes('git config')) {
    console.error('Forbidden git operation: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('kiro-cli ')) {
    console.error('Forbidden command: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('npm publish')) {
    console.error('Forbidden command: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('chmod 777')) {
    console.error('Forbidden permission change: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('rm -rf /') || (lower.includes('rm -rf') && !cmd.includes(rootDir) && cmd.length > 10)) {
    console.error('Dangerous rm -rf command: ' + cmd);
    process.exit(2);
  }
  if (lower.includes('~/.ssh') || lower.includes('~/.hermes') || lower.includes('~/.aws')) {
    console.error('Forbidden system directory access: ' + cmd);
    process.exit(2);
  }
}

process.exit(0);