// Standalone ESM Wrapper around src/omr/02_tri_engine_omr_v16.js for Node.js CLI & Codex Unit Testing
import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bootCode = fs.readFileSync(path.join(__dirname, '../ui/01_boot_and_gp_musicxml_parsers.js'), 'utf8');
const tplIdx = bootCode.indexOf('    const RAW_DIGIT_TEMPLATES_B64');
const tplCode = tplIdx >= 0 ? bootCode.slice(tplIdx) : '';
const omrCode = [tplCode, fs.readFileSync(path.join(__dirname, './02_tri_engine_omr_v16.js'), 'utf8')].join(';');

const sandbox = {
  Math, Uint8Array, Uint8ClampedArray, Int32Array, Uint32Array, Float32Array, Float64Array,
  Array, Object, Map, Set, Number, String, Boolean, RegExp, JSON, console,
  window: { atob: (b64) => Buffer.from(b64, 'base64').toString('binary') },
  atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
  document: { createElement: () => ({ getContext: () => null }) }
};
vm.createContext(sandbox);
vm.runInContext(omrCode + ';this.__exports = { runUniversalJsOmrFromRgbaOrGray, classifyJianpuDigit0to7 };', sandbox);

export const { runUniversalJsOmrFromRgbaOrGray, classifyJianpuDigit0to7 } = sandbox.__exports;
