import assert from 'node:assert/strict';
import {
  applyQdfPatch,
  inspectQdfPageSourceProgram,
  parseContentStreamOperators,
  parsePdfObjects,
  planQdfTextReplacement
} from '../src/index.js';
import {
  decompressQdfStreams
} from '../src/node.js';

const contentStream = [
  'BT',
  '/F1 12 Tf',
  '10 20 Td',
  '(Hello) Tj',
  '[(A) 120 (B)] TJ',
  "(World) '",
  '2 3 (Bang) "',
  'ET'
].join('\n');

const qdf = [
  '%PDF-1.7',
  '1 0 obj',
  '<< /Type /Catalog /Pages 2 0 R >>',
  'endobj',
  '2 0 obj',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  'endobj',
  '3 0 obj',
  '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  'endobj',
  '4 0 obj',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  'endobj',
  '5 0 obj',
  `<< /Length ${contentStream.length} >>`,
  'stream',
  contentStream,
  'endstream',
  'endobj',
  'xref',
  '0 0',
  'trailer',
  '<< /Root 1 0 R /Size 6 >>',
  'startxref',
  '0',
  '%%EOF'
].join('\n');

const streamA = [
  'BT',
  '/F1 12 Tf',
  '0 0 Td',
  '(One\\(1\\)) Tj',
  'ET'
].join('\n');

const streamB = [
  'BT',
  '/F1 12 Tf',
  '0 0 Td',
  '<54776f> Tj',
  'ET'
].join('\n');

const qdfWithContentsArrayAndIndirectLength = [
  '%PDF-1.7',
  '1 0 obj',
  '<< /Type /Catalog /Pages 2 0 R >>',
  'endobj',
  '2 0 obj',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  'endobj',
  '3 0 obj',
  '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents [5 0 R 6 0 R] >>',
  'endobj',
  '4 0 obj',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  'endobj',
  '5 0 obj',
  '<< /Length 7 0 R >>',
  'stream',
  streamA,
  'endstream',
  'endobj',
  '6 0 obj',
  `<< /Length ${streamB.length} >>`,
  'stream',
  streamB,
  'endstream',
  'endobj',
  '7 0 obj',
  '0',
  'endobj',
  'xref',
  '0 0',
  'trailer',
  '<< /Root 1 0 R /Size 8 >>',
  'startxref',
  '0',
  '%%EOF'
].join('\n');

{
  const objects = parsePdfObjects(qdf);
  assert.equal(objects.size, 5);
  assert.equal(objects.get('3 0 R').number, 3);
  assert.match(objects.get('5 0 R').body, /\(Hello\) Tj/);
}

{
  const operators = parseContentStreamOperators(contentStream);
  assert.deepEqual(
    operators.filter((operator) => ['Tj', 'TJ', '\'', '"'].includes(operator.operator)).map((operator) => operator.operator),
    ['Tj', 'TJ', '\'', '"']
  );
  assert.equal(operators.find((operator) => operator.operator === 'Tj').operands[0].value, 'Hello');
  assert.equal(operators.find((operator) => operator.operator === 'TJ').operands.some((operand) => operand.value === '120'), true);
}

{
  const operators = parseContentStreamOperators('[(A\\)B) -40 <43>] TJ');
  assert.equal(operators[0].operator, 'TJ');
  assert.equal(operators[0].operands[1].value, 'A\\)B');
  assert.equal(operators[0].operands[3].value, '43');
}

{
  const result = inspectQdfPageSourceProgram(qdf, { pageNum: 1 });
  assert.equal(result.pageNumber, 1);
  assert.equal(result.textOperatorCount, 4);
  assert.deepEqual(
    result.pageSourceProgram.textOperators.map((operator) => operator.operator),
    ['Tj', 'TJ', '\'', '"']
  );
  assert.equal(
    result.pageSourceProgram.textOperators.map((operator) => operator.logicalModel.logicalText).join('|'),
    'Hello|AB|World|Bang'
  );
}

{
  const result = inspectQdfPageSourceProgram(qdfWithContentsArrayAndIndirectLength, { pageNum: 1 });
  assert.equal(result.pageSourceProgram.contentStreams.length, 2);
  assert.deepEqual(
    result.pageSourceProgram.textOperators.map((operator) => operator.logicalModel.logicalText),
    ['One(1)', 'Two']
  );
}

{
  const plan = planQdfTextReplacement(qdf, {
    pageNum: 1,
    originalText: 'Hello',
    replacementText: 'Ciao'
  });
  assert.equal(plan.ok, true);
  const patched = applyQdfPatch(qdf, plan);
  assert.match(patched, /\(Ciao\) Tj/);
  assert.doesNotMatch(patched, /\(Hello\) Tj/);
  assert.match(patched, /\/Length\s+\d+/);
}

{
  const patched = applyQdfPatch(qdfWithContentsArrayAndIndirectLength, [{
    start: qdfWithContentsArrayAndIndirectLength.indexOf('(One\\(1\\)) Tj'),
    end: qdfWithContentsArrayAndIndirectLength.indexOf('(One\\(1\\)) Tj') + '(One\\(1\\)) Tj'.length,
    text: '(Three) Tj'
  }]);
  assert.match(patched, /7 0 obj\n\d+\nendobj/);
  assert.match(patched, /xref\n0 8/);
  assert.match(patched, /startxref\n\d+/);
}

{
  const decompressed = decompressQdfStreams(qdf);
  assert.equal(decompressed, qdf); // No compressed streams in this QDF
}

console.log('pdf-qdf-source-edit package tests passed');
