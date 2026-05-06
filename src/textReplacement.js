import { inspectQdfPageSourceProgram } from './sourceProgram.js';

export function planQdfTextReplacement(qdf, options) {
  options = options || {};
  var source = inspectQdfPageSourceProgram(qdf, options);
  var findText = String(options.findText ?? options.originalText ?? '');
  var replacementText = String(options.replacementText ?? '');
  var operator = (source.pageSourceProgram.textOperators || []).find(function(item) {
    return item.logicalModel && item.logicalModel.logicalText === findText;
  });
  if (!operator) {
    return {
      ok: false,
      reason: 'source-text-operator-not-found',
      source
    };
  }
  return {
    ok: true,
    source,
    replacements: [{
      start: operator.operandStart,
      end: operator.operatorEnd,
      text: '(' + escapePdfLiteral(replacementText) + ') Tj'
    }]
  };
}

function escapePdfLiteral(text) {
  return String(text || '').replace(/[\\()]/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t');
}
