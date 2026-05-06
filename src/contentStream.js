export function parseContentStreamOperators(streamText) {
  var tokens = tokenizeContentStream(String(streamText || ''));
  var operations = [];
  var operands = [];
  tokens.forEach(function(token) {
    if (token.type === 'operator') {
      operations.push({
        operator: token.value,
        operands: operands.slice(),
        start: operands.length ? operands[0].start : token.start,
        operandStart: operands.length ? operands[0].start : token.start,
        operatorStart: token.start,
        operatorEnd: token.end,
        end: token.end
      });
      operands = [];
      return;
    }
    operands.push(token);
  });
  return operations;
}

function tokenizeContentStream(text) {
  var tokens = [];
  var index = 0;
  while (index < text.length) {
    var ch = text[index];
    if (/\s/.test(ch)) {
      index += 1;
      continue;
    }
    if (ch === '%') {
      index = skipLineComment(text, index + 1);
      continue;
    }
    if (ch === '(') {
      var literal = readLiteralString(text, index);
      tokens.push(literal);
      index = literal.end;
      continue;
    }
    if (ch === '<' && text[index + 1] !== '<') {
      var hex = readHexString(text, index);
      tokens.push(hex);
      index = hex.end;
      continue;
    }
    if (ch === '[' || ch === ']') {
      tokens.push({ type: 'delimiter', value: ch, start: index, end: index + 1 });
      index += 1;
      continue;
    }
    var word = readBareToken(text, index);
    tokens.push(word);
    index = word.end;
  }
  return tokens;
}

function skipLineComment(text, index) {
  while (index < text.length && text[index] !== '\n' && text[index] !== '\r') index += 1;
  return index;
}

function readLiteralString(text, start) {
  var depth = 1;
  var index = start + 1;
  var value = '';
  while (index < text.length && depth > 0) {
    var ch = text[index];
    if (ch === '\\') {
      value += ch + (text[index + 1] || '');
      index += 2;
      continue;
    }
    if (ch === '(') depth += 1;
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        index += 1;
        break;
      }
    }
    value += ch;
    index += 1;
  }
  return { type: 'literalString', value, raw: text.slice(start, index), start, end: index };
}

function readHexString(text, start) {
  var end = text.indexOf('>', start + 1);
  if (end < 0) end = text.length - 1;
  return {
    type: 'hexString',
    value: text.slice(start + 1, end).replace(/\s+/g, ''),
    raw: text.slice(start, end + 1),
    start,
    end: end + 1
  };
}

function readBareToken(text, start) {
  var end = start;
  while (end < text.length && !/\s/.test(text[end]) && !/[()[\]<>%]/.test(text[end])) end += 1;
  var value = text.slice(start, end);
  return {
    type: isContentOperator(value) ? 'operator' : 'operand',
    value,
    raw: value,
    start,
    end
  };
}

function isContentOperator(value) {
  return value === 'Tj' || value === 'TJ' || value === '\'' || value === '"' ||
    value === 'BT' || value === 'ET' || value === 'Tf' || value === 'Td' ||
    value === 'TD' || value === 'Tm' || value === 'T*' || value === 'cm' ||
    value === 'q' || value === 'Q' || value === 're' || value === 'f' ||
    value === 'F' || value === 'f*' || value === 'S' || value === 's' ||
    value === 'n' || value === 'w' || value === 'rg' || value === 'RG';
}
