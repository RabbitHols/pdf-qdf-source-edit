import { parseContentStreamOperators } from './contentStream.js';
import { parsePdfObjects } from './qdfObjects.js';

export function inspectQdfPageSourceProgram(qdf, options) {
  var objects = parsePdfObjects(qdf);
  var pageNum = getRequestedPageNumber(options);
  var page = findPageObject(objects, pageNum);
  if (!page) throw new Error('Could not find page ' + pageNum + ' object with /Contents.');

  var contentRefs = getPageContentsRefs(page.body);
  var contentObjects = contentRefs.map(function(ref) { return objects.get(ref); }).filter(Boolean);
  if (!contentObjects.length || contentObjects.length !== contentRefs.length) {
    throw new Error('Could not resolve page content objects.');
  }

  var contentStreams = contentObjects.map(function(object, index) {
    var stream = getStreamInfo(object);
    var operators = parseContentStreamOperators(stream.text);
    var textOperators = operators.filter(isTextShowOperator).map(function(operator, operatorIndex) {
      return {
        type: 'TextOperator',
        index: operatorIndex,
        operator: operator.operator,
        operands: operator.operands,
        operandStart: stream.start + operator.operandStart,
        operatorStart: stream.start + operator.operatorStart,
        operatorEnd: stream.start + operator.operatorEnd,
        contentStreamRef: stream.ref,
        logicalModel: {
          logicalText: getTextOperatorLogicalText(operator),
          logicalLength: Array.from(getTextOperatorLogicalText(operator)).length,
          spaceMarkers: []
        }
      };
    });
    return {
      type: 'ContentStreamProgram',
      index,
      ref: stream.ref,
      byteRange: { start: stream.start, end: stream.end },
      operatorCount: operators.length,
      textOperatorCount: textOperators.length,
      operators,
      textOperators
    };
  });

  var textOperators = contentStreams.reduce(function(all, stream) {
    return all.concat(stream.textOperators);
  }, []).map(function(operator, index) {
    return Object.assign({}, operator, { index });
  });

  return {
    qdf,
    page,
    pageNumber: pageNum,
    resourcesRef: getRef(page.body, '/Resources') || page.id,
    contentsRef: contentRefs.join(', '),
    fontResourcePatchTarget: null,
    pageSourceProgram: {
      type: 'PageSourceProgram',
      pageNum,
      pageObject: page.id,
      resourcesRef: getRef(page.body, '/Resources') || page.id,
      contentRefs,
      unsupportedFeatures: [],
      contentStreams,
      operatorCount: contentStreams.reduce(function(total, stream) { return total + stream.operatorCount; }, 0),
      textOperators
    },
    textOperatorCount: textOperators.length
  };
}

function getRequestedPageNumber(options) {
  var page = Number(options && (options.pageNum ?? options.page) || 1);
  return Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
}

function findPageObject(objects, pageNum) {
  var pages = Array.from(objects.values()).filter(function(object) {
    return /\/Type\s*\/Page\b/.test(object.body) && getPageContentsRefs(object.body).length;
  });
  return pages[Math.max(pageNum - 1, 0)] || null;
}

function getPageContentsRefs(body) {
  var direct = getRef(body, '/Contents');
  if (direct) return [direct];
  var arrayMatch = /\/Contents\s*\[([\s\S]*?)\]/.exec(body);
  if (!arrayMatch) return [];
  var refs = [];
  var refRe = /(\d+)\s+0\s+R/g;
  var match;
  while ((match = refRe.exec(arrayMatch[1]))) refs.push(match[1] + ' 0 R');
  return refs;
}

function getRef(body, key) {
  var match = new RegExp(escapeRegExp(key) + '\\s+(\\d+)\\s+0\\s+R').exec(body);
  return match ? match[1] + ' 0 R' : '';
}

function getStreamInfo(object) {
  var match = /\nstream\n([\s\S]*?)\nendstream/.exec(object.body);
  if (!match) return { text: '', start: 0, end: 0, ref: object.id || '' };
  var start = object.bodyStart + match.index + match[0].indexOf(match[1]);
  return {
    text: match[1],
    start,
    end: start + match[1].length,
    ref: object.id || ''
  };
}

function isTextShowOperator(operator) {
  return operator && (operator.operator === 'Tj' || operator.operator === 'TJ' || operator.operator === '\'' || operator.operator === '"');
}

function getTextOperatorLogicalText(operator) {
  if (!operator) return '';
  if (operator.operator === 'TJ') {
    return (operator.operands || []).filter(function(operand) {
      return operand.type === 'literalString' || operand.type === 'hexString';
    }).map(decodeTextOperand).join('');
  }
  var operand = (operator.operands || []).find(function(item) {
    return item.type === 'literalString' || item.type === 'hexString';
  });
  return decodeTextOperand(operand);
}

function decodeTextOperand(operand) {
  if (!operand) return '';
  if (operand.type === 'literalString') return decodePdfLiteralValue(operand.value || '');
  if (operand.type === 'hexString') return decodeHexValue(operand.value || '');
  return '';
}

function decodePdfLiteralValue(value) {
  return String(value || '').replace(/\\([nrtbf()\\])/g, function(match, ch) {
    if (ch === 'n') return '\n';
    if (ch === 'r') return '\r';
    if (ch === 't') return '\t';
    if (ch === 'b') return '\b';
    if (ch === 'f') return '\f';
    return ch;
  });
}

function decodeHexValue(value) {
  var hex = String(value || '').replace(/\s+/g, '');
  if (hex.length % 2) hex += '0';
  var out = '';
  for (var i = 0; i < hex.length; i += 2) {
    var code = parseInt(hex.slice(i, i + 2), 16);
    if (Number.isFinite(code)) out += String.fromCharCode(code);
  }
  return out;
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
