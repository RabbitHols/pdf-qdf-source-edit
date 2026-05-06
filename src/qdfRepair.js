export function applyQdfPatch(qdf, patch) {
  var replacements = Array.isArray(patch) ? patch : patch && patch.replacements || [];
  return repairQdfXref(repairQdfStreamLengths(applyTextReplacements(String(qdf || ''), replacements)));
}

export function repairQdfStreamLengths(qdf) {
  qdf = String(qdf || '');
  var replacements = [];
  var indirectLengths = new Map();
  var objects = [];
  var objectRe = /^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm;
  var match;
  while ((match = objectRe.exec(qdf))) {
    var header = match[1] + ' 0 obj\n';
    var bodyStart = match.index + header.length;
    var body = match[2];
    objects.push({ number: Number(match[1]), body, bodyStart, bodyEnd: bodyStart + body.length });

    var streamMatch = /\nstream\n([\s\S]*?)\nendstream/.exec(body);
    if (!streamMatch) continue;

    var streamLength = streamMatch[1].length;
    var lengthRef = /\/Length\s+(\d+)\s+0\s+R/.exec(body);
    if (lengthRef) {
      indirectLengths.set(Number(lengthRef[1]), String(streamLength));
      continue;
    }

    var directLength = /\/Length\s+(\d+)/.exec(body);
    if (directLength) {
      replacements.push({
        start: bodyStart + directLength.index + directLength[0].lastIndexOf(directLength[1]),
        end: bodyStart + directLength.index + directLength[0].length,
        text: String(streamLength)
      });
    }
  }

  objects.forEach(function(object) {
    if (!indirectLengths.has(object.number)) return;
    if (!/^\s*\d+\s*$/.test(object.body)) return;
    replacements.push({
      start: object.bodyStart,
      end: object.bodyEnd,
      text: indirectLengths.get(object.number)
    });
  });

  return applyTextReplacements(qdf, replacements);
}

export function repairQdfXref(qdf) {
  qdf = String(qdf || '');
  var xrefStart = qdf.lastIndexOf('\nxref\n');
  if (xrefStart < 0) return qdf;
  var body = qdf.slice(0, xrefStart + 1);
  var tail = qdf.slice(xrefStart + 1);
  var trailerMatch = /\ntrailer\s*<<[\s\S]*?>>/.exec(tail);
  var sizeMatch = /\/Size\s+(\d+)/.exec(tail);
  if (!trailerMatch || !sizeMatch) return qdf;

  var offsets = new Map();
  var objectRe = /^(\d+) 0 obj\n/gm;
  var match;
  while ((match = objectRe.exec(body))) offsets.set(Number(match[1]), match.index);

  var declaredSize = Number(sizeMatch[1]);
  var maxObjectNumber = Math.max.apply(null, Array.from(offsets.keys()).concat([0]));
  var size = Math.max(Number.isFinite(declaredSize) ? declaredSize : 0, maxObjectNumber + 1);
  if (!Number.isFinite(size) || size < 1) return qdf;

  var lines = ['xref', '0 ' + size, '0000000000 65535 f '];
  for (var objectNumber = 1; objectNumber < size; objectNumber += 1) {
    var offset = offsets.get(objectNumber);
    if (Number.isFinite(offset)) lines.push(String(offset).padStart(10, '0') + ' 00000 n ');
    else lines.push('0000000000 65535 f ');
  }
  var xref = lines.join('\n') + '\n';
  var trailer = tail.slice(trailerMatch.index + 1)
    .replace(/\/Size\s+\d+/, '/Size ' + size)
    .replace(/startxref\n\d+/, 'startxref\n' + body.length);
  return body + xref + trailer;
}

export function applyTextReplacements(text, replacements) {
  return (replacements || []).slice().sort(function(a, b) {
    return b.start - a.start;
  }).reduce(function(current, replacement) {
    return current.slice(0, replacement.start) + String(replacement.text || '') + current.slice(replacement.end);
  }, String(text || ''));
}
