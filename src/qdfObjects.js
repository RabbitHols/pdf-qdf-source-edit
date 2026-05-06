export function parsePdfObjects(text) {
  var objects = new Map();
  var re = /^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm;
  var match;
  while ((match = re.exec(String(text || '')))) {
    var objectHeader = match[1] + ' 0 obj\n';
    objects.set(match[1] + ' 0 R', {
      id: match[1] + ' 0 R',
      number: Number(match[1]),
      body: match[2],
      bodyStart: match.index + objectHeader.length,
      start: match.index,
      end: re.lastIndex
    });
  }
  return objects;
}
