(function initOmrTemplateEngine(globalScope) {
  let loaded = false;
  let failed = false;
  let rawBytes = null;
  let manifest = null;
  let payloadOffset = 0;
  const normCache = new Map();

  function b64ToUint8(b64) {
    const clean = b64.replace(/\s+/g, '');
    const binStr = atob(clean);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
    return bytes;
  }

  function ensureLoaded() {
    if (loaded) return !failed;
    loaded = true;
    try {
      const el = typeof document !== 'undefined' ? document.getElementById('osf-asset-omr') : null;
      if (!el || !el.textContent || el.textContent.trim().length < 24) {
        failed = true;
        return false;
      }
      rawBytes = b64ToUint8(el.textContent);
      const magic = String.fromCharCode(...rawBytes.slice(0, 8));
      if (magic !== 'OSF27OMR') { failed = true; return false; }
      const dv = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
      const hdrLen = dv.getUint32(8, true);
      manifest = JSON.parse(new TextDecoder().decode(rawBytes.subarray(12, 12 + hdrLen)));
      payloadOffset = 12 + hdrLen;
      return true;
    } catch (_) {
      failed = true;
      return false;
    }
  }

  function getNormalizedKernel(idx) {
    if (normCache.has(idx)) return normCache.get(idx);
    const e = manifest.entries[idx];
    const slice = rawBytes.subarray(payloadOffset + e.offset, payloadOffset + e.offset + e.byteLength);
    const n = slice.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += slice[i];
    const mean = sum / n;
    let varSum = 0;
    const vec = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const d = slice[i] - mean;
      vec[i] = d;
      varSum += d * d;
    }
    const inv = varSum > 1e-4 ? (1 / Math.sqrt(varSum)) : 0;
    for (let i = 0; i < n; i++) vec[i] *= inv;
    normCache.set(idx, vec);
    return vec;
  }

  function resampleToSize(grayBuf, srcW, srcH, dstSize) {
    const out = new Float32Array(dstSize * dstSize);
    let sum = 0;
    for (let y = 0; y < dstSize; y++) {
      const sy = Math.min(srcH - 1, Math.floor((y + 0.5) * srcH / dstSize));
      for (let x = 0; x < dstSize; x++) {
        const sx = Math.min(srcW - 1, Math.floor((x + 0.5) * srcW / dstSize));
        const v = grayBuf[sy * srcW + sx] || 0;
        out[y * dstSize + x] = v;
        sum += v;
      }
    }
    const mean = sum / out.length;
    let varSum = 0;
    for (let i = 0; i < out.length; i++) {
      out[i] -= mean;
      varSum += out[i] * out[i];
    }
    const inv = varSum > 1e-4 ? (1 / Math.sqrt(varSum)) : 0;
    for (let i = 0; i < out.length; i++) out[i] *= inv;
    return out;
  }

  function classifyPatch(grayBuf, srcW, srcH, candidateLabels = null) {
    if (!ensureLoaded() || !manifest || srcW < 4 || srcH < 4) return null;
    const sz = manifest.size || 44;
    const patch = resampleToSize(grayBuf, srcW, srcH, sz);
    const allowed = candidateLabels ? new Set(candidateLabels) : null;
    let bestLabel = null;
    let bestScore = -1;
    for (let i = 0; i < manifest.entries.length; i++) {
      const e = manifest.entries[i];
      if (allowed && !allowed.has(e.label)) continue;
      const kern = getNormalizedKernel(i);
      let dot = 0;
      for (let k = 0; k < patch.length; k++) dot += patch[k] * kern[k];
      if (dot > bestScore) {
        bestScore = dot;
        bestLabel = e.label;
      }
    }
    return bestLabel ? { label: bestLabel, confidence: Math.max(0, Math.min(1, bestScore)) } : null;
  }

  function getStatus() {
    const ok = ensureLoaded();
    return {
      ready: ok,
      kernelCount: ok && manifest ? manifest.entries.length : 0,
      classes: ok && manifest ? manifest.classes.length : 0
    };
  }

  globalScope.OmrTemplateEngine = {
    ensureLoaded,
    classifyPatch,
    getStatus
  };
})(typeof window !== 'undefined' ? window : globalThis);
