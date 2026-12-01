import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.dirname(path.dirname(__dirname));

const branch = spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8', cwd: rootDir });
const branchOut = branch.stdout.trim() || '(detached)';

const status = spawnSync('git', ['status', '--short'], { encoding: 'utf8', cwd: rootDir });
const statusLines = status.stdout.trim().split('\n').slice(0, 20);

const log = spawnSync('git', ['log', '-5', '--oneline'], { encoding: 'utf8', cwd: rootDir });
const commits = log.stdout.trim().split('\n').slice(0, 5);

let uncheckedCount = 0;
let firstUnchecked = '';
try {
  const tasksPath = path.join(rootDir, '.kiro/specs/ghost-pager/tasks.md');
  const content = fs.readFileSync(tasksPath, 'utf8');
  const lines = content.split('\n');
  for (const line of lines) {
    if (line.startsWith('- [ ] ')) {
      uncheckedCount++;
      if (!firstUnchecked) firstUnchecked = line;
    }
  }
} catch (e) {
  // tasks.md not found, ignore
}

const output = [
  'Branch: ' + branchOut,
  '',
  'Git status (first 20 lines):',
  ...statusLines,
  '',
  'Last 5 commits:',
  ...commits,
  '',
  'Unchecked tasks: ' + uncheckedCount
];

if (firstUnchecked) {
  output.push('First unchecked: ' + firstUnchecked);
}

console.log(output.slice(0, 40).join('\n'));
process.exit(0);