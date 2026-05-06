import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  applyQdfPatch,
  inspectQdfPageSourceProgram,
  planQdfTextReplacement
} from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const qdf = await readFile(join(here, 'simple-qdf.pdf'), 'utf8');

const source = inspectQdfPageSourceProgram(qdf, { pageNum: 1 });
console.log(source.pageSourceProgram.textOperators.map((operator) => operator.logicalModel.logicalText));

const plan = planQdfTextReplacement(qdf, {
  pageNum: 1,
  findText: 'Hello from QDF example',
  replacementText: 'Hello from patched QDF'
});

if (!plan.ok) {
  throw new Error(plan.reason || 'Could not plan QDF replacement.');
}

const patched = applyQdfPatch(qdf, plan);
console.log(patched.includes('(Hello from patched QDF) Tj'));
