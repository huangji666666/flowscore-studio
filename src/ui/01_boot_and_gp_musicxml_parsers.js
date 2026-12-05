// OpenScoreFlow Runtime Compatibility Polyfills (Chromium 80+ / Safari 13.1+ / Firefox 74+ / WebView / file://)
(function installOsfCompatPolyfills(globalScope) {
  if (typeof globalThis === 'undefined') {
    globalScope.globalThis = globalScope;
  }

  if (typeof globalScope.structuredClone !== 'function') {
    globalScope.structuredClone = function structuredClonePolyfill(value, seen) {
      if (value === null || typeof value !== 'object') return value;
      const visited = seen || new WeakMap();
      if (visited.has(value)) return visited.get(value);
      if (value instanceof Date) return new Date(value.getTime());
      if (value instanceof RegExp) return new RegExp(value.source, value.flags);
      if (value instanceof ArrayBuffer) return value.slice(0);
      if (ArrayBuffer.isView(value)) {
        if (value instanceof DataView) {
          return new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
        }
        return new value.constructor(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      }
      if (Array.isArray(value)) {
        const arr = new Array(value.length);
        visited.set(value, arr);
        for (let i = 0; i < value.length; i++) {
          if (i in value) arr[i] = structuredClonePolyfill(value[i], visited);
        }
        return arr;
      }
      if (value instanceof Map) {
        const map = new Map();
        visited.set(value, map);
        value.forEach((v, k) => {
          map.set(structuredClonePolyfill(k, visited), structuredClonePolyfill(v, visited));
        });
        return map;
      }
      if (value instanceof Set) {
        const set = new Set();
        visited.set(value, set);
        value.forEach((v) => {
          set.add(structuredClonePolyfill(v, visited));
        });
        return set;
      }
      const out = {};
      visited.set(value, out);
      const keys = Object.keys(value);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const prop = value[k];
        if (typeof prop === 'function' || typeof prop === 'symbol') continue;
        out[k] = structuredClonePolyfill(prop, visited);
      }
      return out;
    };
  }

  function atPolyfill(n) {
    const len = this.length >>> 0;
    let k = Math.trunc(Number(n)) || 0;
    if (k < 0) k += len;
    if (k < 0 || k >= len) return undefined;
    return this[k];
  }

  const atTargets = [
    Array,
    String,
    typeof Int8Array !== 'undefined' ? Int8Array : null,
    typeof Uint8Array !== 'undefined' ? Uint8Array : null,
    typeof Uint8ClampedArray !== 'undefined' ? Uint8ClampedArray : null,
    typeof Int16Array !== 'undefined' ? Int16Array : null,
    typeof Uint16Array !== 'undefined' ? Uint16Array : null,
    typeof Int32Array !== 'undefined' ? Int32Array : null,
    typeof Uint32Array !== 'undefined' ? Uint32Array : null,
    typeof Float32Array !== 'undefined' ? Float32Array : null,
    typeof Float64Array !== 'undefined' ? Float64Array : null
  ];
  for (let i = 0; i < atTargets.length; i++) {
    const ctor = atTargets[i];
    if (ctor && ctor.prototype && typeof ctor.prototype.at !== 'function') {
      Object.defineProperty(ctor.prototype, 'at', {
        value: atPolyfill,
        writable: true,
        configurable: true
      });
    }
  }

  if (typeof Array.prototype.findLast !== 'function') {
    Object.defineProperty(Array.prototype, 'findLast', {
      value: function findLast(predicate, thisArg) {
        for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
          const val = this[i];
          if (predicate.call(thisArg, val, i, this)) return val;
        }
        return undefined;
      },
      writable: true,
      configurable: true
    });
  }

  if (typeof Array.prototype.findLastIndex !== 'function') {
    Object.defineProperty(Array.prototype, 'findLastIndex', {
      value: function findLastIndex(predicate, thisArg) {
        for (let i = (this.length >>> 0) - 1; i >= 0; i--) {
          if (predicate.call(thisArg, this[i], i, this)) return i;
        }
        return -1;
      },
      writable: true,
      configurable: true
    });
  }

  if (typeof Object.hasOwn !== 'function') {
    Object.hasOwn = function hasOwn(obj, prop) {
      return Object.prototype.hasOwnProperty.call(Object(obj), prop);
    };
  }

  if (typeof String.prototype.replaceAll !== 'function') {
    Object.defineProperty(String.prototype, 'replaceAll', {
      value: function replaceAll(search, replacement) {
        if (search instanceof RegExp) {
          if (!search.global) throw new TypeError('String.prototype.replaceAll called with a non-global RegExp');
          return this.replace(search, replacement);
        }
        const str = String(this);
        const find = String(search);
        if (typeof replacement === 'function') {
          const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return str.replace(new RegExp(escaped, 'g'), replacement);
        }
        return str.split(find).join(String(replacement));
      },
      writable: true,
      configurable: true
    });
  }

  function replaceChildrenPolyfill() {
    while (this.firstChild) this.removeChild(this.firstChild);
    for (let i = 0; i < arguments.length; i++) {
      const node = arguments[i];
      this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
    }
  }
  if (typeof Element !== 'undefined' && typeof Element.prototype.replaceChildren !== 'function') {
    Element.prototype.replaceChildren = replaceChildrenPolyfill;
  }
  if (typeof DocumentFragment !== 'undefined' && typeof DocumentFragment.prototype.replaceChildren !== 'function') {
    DocumentFragment.prototype.replaceChildren = replaceChildrenPolyfill;
  }

  function osfRandomId() {
    try {
      if (globalScope.crypto && typeof globalScope.crypto.randomUUID === 'function') {
        return globalScope.crypto.randomUUID();
      }
    } catch (_) {}
    try {
      if (globalScope.crypto && typeof globalScope.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        globalScope.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }
    } catch (_) {}
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  globalScope.osfRandomId = osfRandomId;
  try {
    if (globalScope.crypto && typeof globalScope.crypto.randomUUID !== 'function') {
      Object.defineProperty(globalScope.crypto, 'randomUUID', {
        value: osfRandomId,
        configurable: true
      });
    }
  } catch (_) {}

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const probeDialog = document.createElement('dialog');
    if (typeof probeDialog.showModal !== 'function') {
      const dialogProto =
        typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype
          ? HTMLDialogElement.prototype
          : HTMLElement.prototype;
      if (!('open' in probeDialog)) {
        Object.defineProperty(dialogProto, 'open', {
          get() { return this.hasAttribute('open'); },
          set(v) {
            if (v) this.setAttribute('open', '');
            else this.removeAttribute('open');
          },
          configurable: true
        });
      }
      if (typeof dialogProto.show !== 'function') {
        dialogProto.show = function show() {
          this.setAttribute('open', '');
        };
      }
      if (typeof dialogProto.showModal !== 'function') {
        dialogProto.showModal = function showModal() {
          this.setAttribute('open', '');
        };
      }
      if (typeof dialogProto.close !== 'function') {
        dialogProto.close = function close(returnValue) {
          if (returnValue !== undefined) this.returnValue = String(returnValue);
          if (this.hasAttribute('open')) {
            this.removeAttribute('open');
            try {
              this.dispatchEvent(new Event('close'));
            } catch (_) {}
          }
        };
      }
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
