// Checks the built site against the download budgets. npm run check:size builds first, then runs this.
//
// "First load" is what every visitor downloads before anything shows: the JavaScript named in
// dist/index.html (the entry file and the files it preloads). Every other .js file is fetched only when a
// topic that needs it is opened.
//
// The budgets were set from the measured build of 2026-12-15 with some headroom (docs/BASELINE.md).
// Raise one only with a reason written in docs/DECISIONS.md.

import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const KB = 1024;
const BUDGET = {
  firstLoadJs: 170 * KB, // gzipped
  css: 20 * KB, // gzipped
  lazyChunk: 48 * KB, // gzipped, each file fetched on demand
};

const gz = (file) => gzipSync(readFileSync(`dist/${file}`), { level: 9 }).length;
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`;

const html = readFileSync('dist/index.html', 'utf8');
const first = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((match) => match[1]);
const css = [...html.matchAll(/href="\/(assets\/[^"]+\.css)"/g)].map((match) => match[1]);
const lazy = readdirSync('dist/assets')
  .filter((name) => name.endsWith('.js'))
  .map((name) => `assets/${name}`)
  .filter((file) => !first.includes(file));

const firstTotal = first.reduce((sum, file) => sum + gz(file), 0);
const cssTotal = css.reduce((sum, file) => sum + gz(file), 0);
const lazySizes = lazy.map((file) => ({ file, size: gz(file) })).sort((a, b) => b.size - a.size);
const allJs = firstTotal + lazySizes.reduce((sum, chunk) => sum + chunk.size, 0);

const problems = [];
if (first.length === 0) problems.push('dist/index.html names no JavaScript file: was the site built?');
if (firstTotal > BUDGET.firstLoadJs) problems.push(`first-load JavaScript is ${kb(firstTotal)}, over the ${kb(BUDGET.firstLoadJs)} budget`);
if (cssTotal > BUDGET.css) problems.push(`CSS is ${kb(cssTotal)}, over the ${kb(BUDGET.css)} budget`);
for (const chunk of lazySizes) {
  if (chunk.size > BUDGET.lazyChunk) problems.push(`${chunk.file} is ${kb(chunk.size)}, over the ${kb(BUDGET.lazyChunk)} budget for one on-demand file`);
}

console.log(`First-load JavaScript (gzipped): ${kb(firstTotal)} of ${kb(BUDGET.firstLoadJs)}   [${first.length} file(s)]`);
for (const file of first) console.log(`    ${kb(gz(file)).padStart(9)}  ${file}`);
console.log(`CSS (gzipped):                   ${kb(cssTotal)} of ${kb(BUDGET.css)}`);
console.log(`On-demand files:                 ${lazy.length}, largest ${lazySizes[0] ? `${kb(lazySizes[0].size)} (${lazySizes[0].file})` : 'none'}, budget ${kb(BUDGET.lazyChunk)} each`);
console.log(`All JavaScript (gzipped):        ${kb(allJs)}`);

if (problems.length) {
  console.error(`\nOVER BUDGET:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log('\nWithin budget.');
