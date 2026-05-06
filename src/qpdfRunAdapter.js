import { createQpdfRunner } from 'qpdf-run';

export async function runQpdfBytes(options) {
  if (!options || !options.inputs || !options.outputName) {
    throw new Error('qpdf runner requires inputs and outputName.');
  }
  if (!options.workerUrl || !options.qpdfJsUrl || !options.wasmUrl) {
    throw new Error('runQpdfBytes requires workerUrl, qpdfJsUrl, and wasmUrl. Pass bundler-resolved qpdf-run asset URLs from the host app.');
  }
  var qpdf = await createQpdfRunner({
    env: 'browser',
    workerUrl: options.workerUrl,
    qpdfJsUrl: options.qpdfJsUrl,
    wasmUrl: options.wasmUrl,
    timeoutMs: options.timeoutMs || 20000
  });
  try {
    var result = await qpdf.run({
      inputs: options.inputs,
      args: options.args,
      outputs: [options.outputName]
    });
    return result.outputs[options.outputName];
  } finally {
    await qpdf.destroy();
  }
}
