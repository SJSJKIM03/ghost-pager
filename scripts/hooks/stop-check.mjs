import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cwd = process.cwd();
const rootDir = path.dirname(path.dirname(__dirname));
const args = process.argv.slice(2);
const reportOnly = args.includes('--report-only');

const hash = createHash('md5').update('session_id').digest('hex').substring(0, 8);
const counterFile = path.join('/tmp', 'stop-check-' + hash + '.count');

if (reportOnly) {
  console.log('stop-check: report-only mode');
  process.exit(0);
}

try {
  const pkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    process.exit(0);
  }
  
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (!pkg.scripts || !pkg.scripts.test) {
    process.exit(0);
  }
  
  const status = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8', cwd: rootDir });
  const hasChanges = status.stdout.split('\n').some(line => 
    line.match(/^\s*[AM]/) && (
      line.includes('app/') || 
      line.includes('server/') || 
      line.includes('shared/') || 
      line.includes('e2e/')
    )
  );
  
  if (!hasChanges) {
    process.exit(0);
  }
  
  let counter = 0;
  try {
    counter = parseInt(fs.readFileSync(counterFile, 'utf8'), 10) || 0;
  } catch (e) {
    // New counter
  }
  
  if (counter >= 2) {
    console.log('stop-check: limit reached, skipping');
    fs.writeFileSync(counterFile, '0');
    process.exit(0);
  }
  
  console.log('stop-check: running typecheck...');
  const typecheck = spawnSync('npm', ['run', 'typecheck', '--', '--silent'], { 
    encoding: 'utf8',
    cwd: rootDir,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 120000
  });
  
  if (typecheck.status !== 0) {
    const lines = (typecheck.stderr || typecheck.stdout).toString().split('\n').slice(-60);
    console.error('typecheck failed:\n' + lines.join('\n'));
    fs.writeFileSync(counterFile, String(counter + 1));
    process.exit(1);
  }
  
  console.log('stop-check: running tests...');
  const test = spawnSync('npm', ['test', '--', '--silent'], { 
    encoding: 'utf8',
    cwd: rootDir,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 120000
  });
  
  if (test.status !== 0) {
    const lines = (test.stderr || test.stdout).toString().split('\n').slice(-60);
    console.error('tests failed:\n' + lines.join('\n'));
    fs.writeFileSync(counterFile, String(counter + 1));
    process.exit(1);
  }
  
  console.log('stop-check: typecheck ok, tests passed');
  fs.writeFileSync(counterFile, '0');
  process.exit(0);
} catch (e) {
  console.error('stop-check error: ' + e.message);
  process.exit(1);
}