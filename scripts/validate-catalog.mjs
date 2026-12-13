import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const catalogPath = path.join(rootDir, 'catalog.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

let hasErrors = false;
function fail(msg) {
  console.error(`ERROR: ${msg}`);
  hasErrors = true;
}

if (catalog.schemaVersion !== 1) fail('catalog.schemaVersion must be 1');
if (!Array.isArray(catalog.packs) || catalog.packs.length === 0) fail('catalog.packs must be a non-empty array');

const validCategories = new Set((catalog.categories || []).map((c) => c.id));
const seenPackIds = new Set();

for (const pack of catalog.packs || []) {
  if (!pack.id || !/^[a-z0-9-]+$/.test(pack.id)) fail(`Invalid pack id: ${pack.id}`);
  if (seenPackIds.has(pack.id)) fail(`Duplicate pack id: ${pack.id}`);
  seenPackIds.add(pack.id);

  if (!validCategories.has(pack.category)) fail(`Unknown category "${pack.category}" in pack ${pack.id}`);
  if (!pack.name || !pack.description || !pack.version || !pack.file) {
    fail(`Pack ${pack.id} is missing required metadata fields`);
    continue;
  }

  const fileAbs = path.join(rootDir, pack.file);
  if (!fs.existsSync(fileAbs)) {
    fail(`Pack file not found: ${pack.file}`);
    continue;
  }

  const stat = fs.statSync(fileAbs);
  if (stat.size !== pack.sizeBytes) {
    fail(`Pack ${pack.id} sizeBytes mismatch: catalog=${pack.sizeBytes}, actual=${stat.size}`);
  }

  const data = JSON.parse(fs.readFileSync(fileAbs, 'utf8'));
  if (data.id !== pack.id) fail(`Pack file ${pack.file} id mismatch (${data.id} != ${pack.id})`);
  if (!Array.isArray(data.words) || data.words.length === 0) {
    fail(`Pack ${pack.id} words must be a non-empty array`);
    continue;
  }
  if (data.words.length !== pack.wordCount) {
    fail(`Pack ${pack.id} wordCount mismatch: catalog=${pack.wordCount}, actual=${data.words.length}`);
  }

  const seenTerms = new Set();
  for (let i = 0; i < data.words.length; i++) {
    const w = data.words[i];
    if (!w.term || typeof w.term !== 'string') fail(`${pack.id}[${i}]: missing term`);
    if (!w.meaningZh || typeof w.meaningZh !== 'string') fail(`${pack.id}[${i}]: missing meaningZh`);
    const key = String(w.term).toLowerCase();
    if (seenTerms.has(key)) fail(`${pack.id}: duplicate term "${w.term}"`);
    seenTerms.add(key);
  }
}

if (hasErrors) {
  process.exit(1);
}

console.log(`Catalog valid! Verified ${catalog.packs.length} wordbook packs.`);
