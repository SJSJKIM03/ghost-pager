import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.dirname(path.dirname(__dirname));

const codebookPath = path.join(rootDir, 'shared/codebook/codebook.json');
const lorePath = path.join(rootDir, '.kiro/steering/pager-lore.md');

let codebook;
try {
  codebook = JSON.parse(fs.readFileSync(codebookPath, 'utf8'));
} catch (e) {
  console.error('codebook.json: invalid JSON');
  console.error(e.message);
  process.exit(1);
}

if (!Array.isArray(codebook)) {
  console.error('codebook.json: must be an array');
  process.exit(1);
}

const validMechanisms = ['sound', 'strokes', 'shape', 'mixed'];
const validStatuses = ['sourced', 'folk'];
const validMoods = new Set(['happy', 'sad', 'angry', 'neutral', 'romantic', 'playful', 'urgent']);
const codePattern = /^[0-9*#]{1,20}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const entries = Array.isArray(codebook) ? codebook : [];
const sources = new Map();

if (codebook.sources && typeof codebook.sources === 'object') {
  for (const [id, source] of Object.entries(codebook.sources)) {
    sources.set(id, source);
  }
}

let hasErrors = false;
const seenCodes = new Set();
const usedSources = new Set();

for (let i = 0; i < entries.length; i++) {
  const entry = entries[i];
  const idx = i + 1;
  
  if (!entry.code) {
    console.error('Entry ' + idx + ': missing code field');
    hasErrors = true;
    continue;
  }
  
  if (seenCodes.has(entry.code)) {
    console.error('Entry ' + idx + ': duplicate code ' + entry.code);
    hasErrors = true;
  }
  seenCodes.add(entry.code);
  
  if (!codePattern.test(entry.code)) {
    console.error('Entry ' + idx + ': code "' + entry.code + '" does not match ^[0-9*#]{1,20}$');
    hasErrors = true;
  }
  
  if (!entry.korean) {
    console.error('Entry ' + idx + ': missing korean field');
    hasErrors = true;
  }
  
  if (!entry.english) {
    console.error('Entry ' + idx + ': missing english field');
    hasErrors = true;
  }
  
  if (!entry.mechanism || !validMechanisms.includes(entry.mechanism)) {
    console.error('Entry ' + idx + ': invalid mechanism "' + entry.mechanism + '"');
    hasErrors = true;
  }
  
  if (!entry.status || !validStatuses.includes(entry.status)) {
    console.error('Entry ' + idx + ': invalid status "' + entry.status + '"');
    hasErrors = true;
  }
  
  if (entry.moods) {
    if (!Array.isArray(entry.moods)) {
      console.error('Entry ' + idx + ': moods must be an array');
      hasErrors = true;
    } else {
      for (const mood of entry.moods) {
        if (!validMoods.has(mood)) {
          console.error('Entry ' + idx + ': invalid mood "' + mood + '"');
          hasErrors = true;
        }
      }
    }
  }
  
  if (entry.status === 'sourced') {
    if (!entry.sources || !Array.isArray(entry.sources) || entry.sources.length === 0) {
      console.error('Entry ' + idx + ': sourced entry must have at least one source');
      hasErrors = true;
    } else {
      for (const sourceId of entry.sources) {
        usedSources.add(sourceId);
        if (!sources.has(sourceId)) {
          console.error('Entry ' + idx + ': unknown source id "' + sourceId + '"');
          hasErrors = true;
        }
      }
    }
  }
  
  if (entry.sources) {
    for (const sourceId of entry.sources) {
      const source = sources.get(sourceId);
      if (source && source.url) {
        if (!source.url.startsWith('http://') && !source.url.startsWith('https://')) {
          console.error('Entry ' + idx + ': source url must start with http:// or https://');
          hasErrors = true;
        }
        if (source.accessed && !datePattern.test(source.accessed)) {
          console.error('Entry ' + idx + ': source accessed must be YYYY-MM-DD');
          hasErrors = true;
        }
      }
    }
  }
}

const usedSourceIds = new Set();
for (const entry of entries) {
  if (entry.sources) {
    for (const sourceId of entry.sources) {
      usedSourceIds.add(sourceId);
    }
  }
}

for (const sourceId of sources.keys()) {
  if (!usedSourceIds.has(sourceId)) {
    console.error('Unused source id: ' + sourceId);
    hasErrors = true;
  }
}

if (hasErrors) {
  process.exit(1);
}

console.log('codebook ok: ' + entries.length + ' entries, ' + sources.size + ' sources');
process.exit(0);