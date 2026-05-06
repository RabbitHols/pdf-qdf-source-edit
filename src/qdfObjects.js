import { inflateSync } from 'zlib';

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

export function decompressQdfStreams(qdf) {
  var text = String(qdf || '');
  var objects = parsePdfObjects(text);
  var replacements = [];
  for (var [ref, obj] of objects) {
    var body = obj.body;
    if (body.includes('/Filter /FlateDecode')) {
      var streamMatch = body.match(/\/Filter \/FlateDecode[\s\S]*?stream\n([\s\S]*?)\nendstream/);
      if (streamMatch) {
        var compressedData = streamMatch[1];
        try {
          var decompressed = inflateSync(Buffer.from(compressedData, 'binary')).toString('binary');
          var newBody = body.replace(/\/Filter \/FlateDecode\s*/, '').replace(/stream\n[\s\S]*?\nendstream/, 'stream\n' + decompressed + '\nendstream');
          replacements.push({
            start: obj.start,
            end: obj.end,
            text: obj.id.split(' ')[0] + ' 0 obj\n' + newBody + '\nendobj'
          });
        } catch (e) {
          // Skip if decompression fails
        }
      }
    }
  }
  // Apply replacements in reverse order
  replacements.sort((a, b) => b.start - a.start);
  for (var repl of replacements) {
    text = text.slice(0, repl.start) + repl.text + text.slice(repl.end);
  }
  return text;
}
