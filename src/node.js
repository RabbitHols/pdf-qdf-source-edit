import { inflateSync } from 'node:zlib';
import { parsePdfObjects } from './qdfObjects.js';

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
          // Skip streams that are marked FlateDecode but cannot be inflated.
        }
      }
    }
  }
  replacements.sort((a, b) => b.start - a.start);
  for (var repl of replacements) {
    text = text.slice(0, repl.start) + repl.text + text.slice(repl.end);
  }
  return text;
}
