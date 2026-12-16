/**
 * Dedicated Same-Origin ONNX Web Worker for Nara Mini v1
 * Eliminates Safari / WebKit `TypeError: Blob loading failed` from blob: workers.
 */
'use strict';

let encoderSession = null;
let decoderSession = null;
let voiceMeta = null;
const styleCache = new Map();

function repeatAxis2(srcData, dims, durations) {
  const C = dims[1];
  const T = dims[2];
  let totalFrames = 0;
  const durs = new Int32Array(T);
  for (let t = 0; t < T; t++) {
    const d = Math.max(1, Math.round(Number(durations[t])));
    durs[t] = d;
    totalFrames += d;
  }
  if (totalFrames < 1 || totalFrames > 20000) {
    throw new Error('Invalid predicted duration sum: ' + totalFrames);
  }
  const out = new Float32Array(C * totalFrames);
  for (let c = 0; c < C; c++) {
    const srcOff = c * T;
    let dstPos = c * totalFrames;
    for (let t = 0; t < T; t++) {
      const val = srcData[srcOff + t];
      const rep = durs[t];
      for (let r = 0; r < rep; r++) out[dstPos++] = val;
    }
  }
  return { data: out, dims: [1, C, totalFrames] };
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      if (!self.ort) {
        self.importScripts(msg.ortScriptUrl);
        self.ort.env.wasm.wasmPaths = msg.wasmBaseUrl;
        self.ort.env.wasm.numThreads = Number(msg.numThreads || 1);
        self.ort.env.wasm.proxy = false;
      }
      if (encoderSession && encoderSession.release) await encoderSession.release().catch(() => {});
      if (decoderSession && decoderSession.release) await decoderSession.release().catch(() => {});
      styleCache.clear();
      voiceMeta = msg.voiceMeta;
      const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      encoderSession = await self.ort.InferenceSession.create(new Uint8Array(msg.encBuf), opts);
      decoderSession = await self.ort.InferenceSession.create(new Uint8Array(msg.decBuf), opts);
      self.postMessage({ id: msg.id, ok: true });
    } else if (msg.type === 'synth') {
      const tokens = msg.tokens;
      if (!tokens.length) {
        const empty = new Float32Array(2400);
        self.postMessage({ id: msg.id, ok: true, pcm: empty.buffer }, [empty.buffer]);
        return;
      }
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < voiceMeta.centers.length; i++) {
        const diff = Math.abs(voiceMeta.centers[i] - tokens.length);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      let styleVec = styleCache.get(bestIdx);
      if (!styleVec) {
        styleVec = Float32Array.from(voiceMeta.styles[bestIdx]);
        styleCache.set(bestIdx, styleVec);
      }
      const styleTensor = new self.ort.Tensor('float32', styleVec, [1, styleVec.length]);
      const tokenIds = new BigInt64Array(tokens.length + 2);
      tokenIds[0] = 0n;
      for (let i = 0; i < tokens.length; i++) tokenIds[i + 1] = BigInt(tokens[i]);
      tokenIds[tokens.length + 1] = 0n;
      const tokensTensor = new self.ort.Tensor('int64', tokenIds, [1, tokenIds.length]);

      const encOut = await encoderSession.run({ tokens: tokensTensor, style: styleTensor });
      tokensTensor.dispose();

      const durations = encOut.durations.data;
      const repProsody = repeatAxis2(encOut.prosody.data, encOut.prosody.dims, durations);
      const repText = repeatAxis2(encOut.text.data, encOut.text.dims, durations);
      encOut.durations.dispose();
      encOut.prosody.dispose();
      encOut.text.dispose();

      const pTensor = new self.ort.Tensor('float32', repProsody.data, repProsody.dims);
      const tTensor = new self.ort.Tensor('float32', repText.data, repText.dims);
      const decOut = await decoderSession.run({ prosody: pTensor, text: tTensor, style: styleTensor });
      pTensor.dispose();
      tTensor.dispose();
      styleTensor.dispose();

      const firstKey = Object.keys(decOut)[0];
      const raw = decOut[firstKey].data;
      const clipped = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        const v = raw[i];
        clipped[i] = Number.isFinite(v) ? (v > 1 ? 1 : (v < -1 ? -1 : v)) : 0;
      }
      decOut[firstKey].dispose();
      self.postMessage({ id: msg.id, ok: true, pcm: clipped.buffer }, [clipped.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: (err && err.message) ? err.message : String(err) });
  }
};
