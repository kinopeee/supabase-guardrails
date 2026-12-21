#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/@pgsql/types/types.js
var require_types = __commonJS({
  "node_modules/@pgsql/types/types.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
  }
});

// node_modules/@pgsql/types/enums.js
var require_enums = __commonJS({
  "node_modules/@pgsql/types/enums.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
  }
});

// node_modules/@pgsql/types/index.js
var require_types2 = __commonJS({
  "node_modules/@pgsql/types/index.js"(exports2) {
    "use strict";
    var __createBinding = exports2 && exports2.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __exportStar = exports2 && exports2.__exportStar || function(m, exports3) {
      for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports3, p)) __createBinding(exports3, m, p);
    };
    Object.defineProperty(exports2, "__esModule", { value: true });
    __exportStar(require_types(), exports2);
    __exportStar(require_enums(), exports2);
  }
});

// node_modules/libpg-query/wasm/libpg-query.js
var require_libpg_query = __commonJS({
  "node_modules/libpg-query/wasm/libpg-query.js"(exports2, module2) {
    var PgQueryModule = (() => {
      var _scriptName = globalThis.document?.currentScript?.src;
      return async function(moduleArg = {}) {
        var Module = moduleArg;
        var ENVIRONMENT_IS_WEB = !!globalThis.window;
        var ENVIRONMENT_IS_WORKER = !!globalThis.WorkerGlobalScope;
        var ENVIRONMENT_IS_NODE = globalThis.process?.versions?.node && globalThis.process?.type != "renderer";
        if (ENVIRONMENT_IS_NODE && typeof __dirname == "undefined") ENVIRONMENT_IS_NODE = false;
        if (ENVIRONMENT_IS_WORKER && !globalThis.self?.location) ENVIRONMENT_IS_WORKER = false;
        if (!Module["compiledWasm"]) {
          var instantiateFromAsset = instantiateAsync;
          instantiateAsync = async (...args) => {
            var result = await instantiateFromAsset(...args);
            Module["compiledWasm"] = result.module;
            return result;
          };
        } else {
          Module["instantiateWasm"] = (imports, receive) => {
            try {
              receive(new WebAssembly.Instance(Module["compiledWasm"], imports));
              initRuntime();
              run = () => {
              };
              Module["readySync"] = true;
            } catch (error) {
              Module["initError"] = error;
              throw error;
            }
          };
        }
        var programArgs = [];
        var thisProgram = "./this.program";
        var quit_ = (status, toThrow) => {
          throw toThrow;
        };
        if (typeof __filename != "undefined") {
          _scriptName = __filename;
        } else if (ENVIRONMENT_IS_WORKER) {
          _scriptName = self.location.href;
        }
        var scriptDirectory = "";
        function locateFile(path12) {
          if (Module["locateFile"]) {
            return Module["locateFile"](path12, scriptDirectory);
          }
          return scriptDirectory + path12;
        }
        var readAsync, readBinary;
        if (ENVIRONMENT_IS_NODE) {
          var fs11 = require("node:fs");
          scriptDirectory = __dirname + "/";
          readBinary = (filename) => {
            filename = isFileURI(filename) ? new URL(filename) : filename;
            var ret = fs11.readFileSync(filename);
            return ret;
          };
          readAsync = async (filename, binary = true) => {
            filename = isFileURI(filename) ? new URL(filename) : filename;
            var ret = fs11.readFileSync(filename, binary ? void 0 : "utf8");
            return ret;
          };
          if (process.argv.length > 1) {
            thisProgram = process.argv[1].replace(/\\/g, "/");
          }
          programArgs = process.argv.slice(2);
          quit_ = (status, toThrow) => {
            process.exitCode = status;
            throw toThrow;
          };
        } else if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
          try {
            scriptDirectory = new URL(".", _scriptName).href;
          } catch {
          }
          {
            if (ENVIRONMENT_IS_WORKER) {
              readBinary = (url) => {
                var xhr = new XMLHttpRequest();
                xhr.open("GET", url, false);
                xhr.responseType = "arraybuffer";
                xhr.send(null);
                return new Uint8Array(xhr.response);
              };
            }
            readAsync = async (url) => {
              var response = await fetch(url, { credentials: "same-origin" });
              if (response.ok) {
                return response.arrayBuffer();
              }
              throw new Error(response.status + " : " + response.url);
            };
          }
        } else {
        }
        var out = console.log.bind(console);
        var err = console.error.bind(console);
        var wasmBinary;
        var ABORT = false;
        var EXITSTATUS;
        var isFileURI = (filename) => filename.startsWith("file://");
        class EmscriptenEH {
        }
        class EmscriptenSjLj extends EmscriptenEH {
        }
        var runtimeInitialized = false;
        function getMemoryBuffer() {
          return wasmMemory.buffer;
        }
        function updateMemoryViews() {
          if (HEAP8?.buffer?.resizable) return;
          var b = getMemoryBuffer();
          HEAP8 = new Int8Array(b);
          HEAP16 = new Int16Array(b);
          Module["HEAPU8"] = HEAPU8 = new Uint8Array(b);
          HEAPU16 = new Uint16Array(b);
          HEAP32 = new Int32Array(b);
          Module["HEAPU32"] = HEAPU32 = new Uint32Array(b);
          HEAPF32 = new Float32Array(b);
          HEAPF64 = new Float64Array(b);
          HEAP64 = new BigInt64Array(b);
          HEAPU64 = new BigUint64Array(b);
        }
        function preRun() {
          var preRun2 = Module["preRun"];
          if (preRun2) {
            if (typeof preRun2 == "function") preRun2 = [preRun2];
            onPreRuns.push(...preRun2);
          }
          callRuntimeCallbacks(onPreRuns);
        }
        function initRuntime() {
          runtimeInitialized = true;
          if (!Module["noFSInit"] && !FS.initialized) FS.init();
          TTY.init();
          wasmExports["A"]();
          FS.ignorePermissions = false;
        }
        function postRun() {
          var postRun2 = Module["postRun"];
          if (postRun2) {
            if (typeof postRun2 == "function") postRun2 = [postRun2];
            onPostRuns.push(...postRun2);
          }
          callRuntimeCallbacks(onPostRuns);
        }
        function abort(what) {
          Module["onAbort"]?.(what);
          what = `Aborted(${what})`;
          err(what);
          ABORT = true;
          what += ". Build with -sASSERTIONS for more info.";
          var e = new WebAssembly.RuntimeError(what);
          throw e;
        }
        var wasmBinaryFile;
        function findWasmBinary() {
          return locateFile("libpg-query.wasm");
        }
        function getBinarySync(file) {
          if (readBinary) {
            return readBinary(file);
          }
          throw "both async and sync fetching of the wasm failed";
        }
        async function getWasmBinary(binaryFile) {
          if (!wasmBinary) {
            try {
              var response = await readAsync(binaryFile);
              return new Uint8Array(response);
            } catch {
            }
          }
          return getBinarySync(binaryFile);
        }
        async function instantiateArrayBuffer(binaryFile, imports) {
          try {
            var binary = await getWasmBinary(binaryFile);
            var instance = await WebAssembly.instantiate(binary, imports);
            return instance;
          } catch (reason) {
            err(`failed to asynchronously prepare wasm: ${reason}`);
            abort(reason);
          }
        }
        async function instantiateAsync(binary, binaryFile, imports) {
          if (!binary && !ENVIRONMENT_IS_NODE) {
            try {
              var response = fetch(binaryFile, { credentials: "same-origin" });
              var instantiationResult = await WebAssembly.instantiateStreaming(response, imports);
              return instantiationResult;
            } catch (reason) {
              err(`wasm streaming compile failed: ${reason}`);
              err("falling back to ArrayBuffer instantiation");
            }
          }
          return instantiateArrayBuffer(binaryFile, imports);
        }
        function getWasmImports() {
          var imports = { a: wasmImports };
          return imports;
        }
        async function createWasm() {
          function receiveInstance(instance) {
            wasmExports = instance.exports;
            assignWasmExports(wasmExports);
            updateMemoryViews();
            return wasmExports;
          }
          function receiveInstantiationResult(result2) {
            return receiveInstance(result2["instance"]);
          }
          var info = getWasmImports();
          var instantiateWasm = Module["instantiateWasm"];
          if (instantiateWasm) {
            return new Promise((resolve10) => {
              instantiateWasm(info, (inst) => resolve10(receiveInstance(inst)));
            });
          }
          wasmBinaryFile ??= findWasmBinary();
          var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
          var exports3 = receiveInstantiationResult(result);
          return exports3;
        }
        class ExitStatus {
          name = "ExitStatus";
          constructor(status) {
            this.message = `Program terminated with exit(${status})`;
            this.status = status;
          }
        }
        var HEAP16;
        var HEAP32;
        var HEAP64;
        var HEAP8;
        var HEAPF32;
        var HEAPF64;
        var HEAPU16;
        var HEAPU32;
        var HEAPU64;
        var HEAPU8;
        var callRuntimeCallbacks = (callbacks) => {
          while (callbacks.length > 0) {
            callbacks.shift()(Module);
          }
        };
        var onPostRuns = [];
        var onPreRuns = [];
        function getValue(ptr, type = "i8") {
          if (type.endsWith("*")) type = "*";
          switch (type) {
            case "i1":
              return HEAP8[ptr];
            case "i8":
              return HEAP8[ptr];
            case "i16":
              return HEAP16[ptr >> 1];
            case "i32":
              return HEAP32[ptr >> 2];
            case "i64":
              return HEAP64[ptr >> 3];
            case "float":
              return HEAPF32[ptr >> 2];
            case "double":
              return HEAPF64[ptr >> 3];
            case "*":
              return HEAPU32[ptr >> 2];
            default:
              abort(`invalid type for getValue: ${type}`);
          }
        }
        var noExitRuntime = true;
        var stackRestore = (val) => __emscripten_stack_restore(val);
        var stackSave = () => _emscripten_stack_get_current();
        var UTF8Decoder = globalThis.TextDecoder && new TextDecoder();
        var findStringEnd = (heapOrArray, idx, maxBytesToRead, ignoreNul) => {
          var maxIdx = idx + maxBytesToRead;
          if (ignoreNul) return maxIdx;
          while (heapOrArray[idx] && !(idx >= maxIdx)) ++idx;
          return idx;
        };
        var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead, ignoreNul) => {
          var endPtr = findStringEnd(heapOrArray, idx, maxBytesToRead, ignoreNul);
          if (endPtr - idx > 16 && heapOrArray.buffer && UTF8Decoder) {
            return UTF8Decoder.decode(heapOrArray.subarray(idx, endPtr));
          }
          var str = "";
          while (idx < endPtr) {
            var u0 = heapOrArray[idx++];
            if (!(u0 & 128)) {
              str += String.fromCharCode(u0);
              continue;
            }
            var u1 = heapOrArray[idx++] & 63;
            if ((u0 & 224) == 192) {
              str += String.fromCharCode((u0 & 31) << 6 | u1);
              continue;
            }
            var u2 = heapOrArray[idx++] & 63;
            if ((u0 & 240) == 224) {
              u0 = (u0 & 15) << 12 | u1 << 6 | u2;
            } else {
              u0 = (u0 & 7) << 18 | u1 << 12 | u2 << 6 | heapOrArray[idx++] & 63;
            }
            if (u0 < 65536) {
              str += String.fromCharCode(u0);
            } else {
              var ch = u0 - 65536;
              str += String.fromCharCode(55296 | ch >> 10, 56320 | ch & 1023);
            }
          }
          return str;
        };
        var UTF8ToString = (ptr, maxBytesToRead, ignoreNul) => ptr ? UTF8ArrayToString(HEAPU8, ptr, maxBytesToRead, ignoreNul) : "";
        var ___assert_fail = (condition, filename, line, func) => abort(`Assertion failed: ${UTF8ToString(condition)}, at: ` + [filename ? UTF8ToString(filename) : "unknown filename", line, func ? UTF8ToString(func) : "unknown function"]);
        var __abort_js = () => abort("");
        var runtimeKeepaliveCounter = 0;
        var __emscripten_runtime_keepalive_clear = () => {
          noExitRuntime = false;
          runtimeKeepaliveCounter = 0;
        };
        var __emscripten_throw_longjmp = () => {
          throw new EmscriptenSjLj();
        };
        var timers = {};
        var handleException = (e) => {
          if (e instanceof ExitStatus || e == "unwind") {
            return EXITSTATUS;
          }
          quit_(1, e);
        };
        var keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0;
        var _proc_exit = (code) => {
          EXITSTATUS = code;
          if (!keepRuntimeAlive()) {
            Module["onExit"]?.(code);
            ABORT = true;
          }
          quit_(code, new ExitStatus(code));
        };
        var exitJS = (status, implicit) => {
          EXITSTATUS = status;
          _proc_exit(status);
        };
        var _exit = exitJS;
        var maybeExit = () => {
          if (!keepRuntimeAlive()) {
            try {
              _exit(EXITSTATUS);
            } catch (e) {
              handleException(e);
            }
          }
        };
        var callUserCallback = (func) => {
          if (ABORT) {
            return;
          }
          try {
            return func();
          } catch (e) {
            handleException(e);
          } finally {
            maybeExit();
          }
        };
        var _emscripten_get_now = () => performance.now();
        var __setitimer_js = (which, timeout_ms) => {
          if (timers[which]) {
            clearTimeout(timers[which].id);
            delete timers[which];
          }
          if (!timeout_ms) return 0;
          var id = setTimeout(() => {
            delete timers[which];
            callUserCallback(() => __emscripten_timeout(which, _emscripten_get_now()));
          }, timeout_ms);
          timers[which] = { id, timeout_ms };
          return 0;
        };
        var getHeapMax = () => 1073741824;
        var alignMemory = (size, alignment) => Math.ceil(size / alignment) * alignment;
        var growMemory = (size) => {
          var oldHeapSize = wasmMemory.buffer.byteLength;
          var pages = (size - oldHeapSize + 65535) / 65536 | 0;
          try {
            wasmMemory.grow(pages);
            updateMemoryViews();
            return 1;
          } catch (e) {
          }
        };
        var _emscripten_resize_heap = (requestedSize) => {
          var oldSize = HEAPU8.length;
          requestedSize >>>= 0;
          var maxHeapSize = getHeapMax();
          if (requestedSize > maxHeapSize) {
            return false;
          }
          for (var cutDown = 1; cutDown <= 4; cutDown *= 2) {
            var overGrownHeapSize = oldSize * (1 + 0.2 / cutDown);
            overGrownHeapSize = Math.min(overGrownHeapSize, requestedSize + 100663296);
            var newSize = Math.min(maxHeapSize, alignMemory(Math.max(requestedSize, overGrownHeapSize), 65536));
            var replacement = growMemory(newSize);
            if (replacement) {
              return true;
            }
          }
          return false;
        };
        var PATH = { isAbs: (path12) => path12.charAt(0) === "/", splitPath: (filename) => {
          var splitPathRe = /^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/;
          return splitPathRe.exec(filename).slice(1);
        }, normalizeArray: (parts, allowAboveRoot) => {
          var up = 0;
          for (var i = parts.length - 1; i >= 0; i--) {
            var last = parts[i];
            if (last === ".") {
              parts.splice(i, 1);
            } else if (last === "..") {
              parts.splice(i, 1);
              up++;
            } else if (up) {
              parts.splice(i, 1);
              up--;
            }
          }
          if (allowAboveRoot) {
            for (; up; up--) {
              parts.unshift("..");
            }
          }
          return parts;
        }, normalize: (path12) => {
          var isAbsolute6 = PATH.isAbs(path12), trailingSlash = path12.slice(-1) === "/";
          path12 = PATH.normalizeArray(path12.split("/").filter((p) => !!p), !isAbsolute6).join("/");
          if (!path12 && !isAbsolute6) {
            path12 = ".";
          }
          if (path12 && trailingSlash) {
            path12 += "/";
          }
          return (isAbsolute6 ? "/" : "") + path12;
        }, dirname: (path12) => {
          var result = PATH.splitPath(path12), root = result[0], dir = result[1];
          if (!root && !dir) {
            return ".";
          }
          if (dir) {
            dir = dir.slice(0, -1);
          }
          return root + dir;
        }, basename: (path12) => path12 && path12.match(/([^\/]+|\/)\/*$/)[1], join: (...paths) => PATH.normalize(paths.join("/")), join2: (l, r) => PATH.normalize(l + "/" + r) };
        var initRandomFill = () => {
          if (ENVIRONMENT_IS_NODE) {
            var nodeCrypto = require("node:crypto");
            return (view) => (nodeCrypto.randomFillSync(view), 0);
          }
          return (view) => (crypto.getRandomValues(view), 0);
        };
        var randomFill = (view) => (randomFill = initRandomFill())(view);
        var PATH_FS = { resolve: (...args) => {
          var resolvedPath = "", resolvedAbsolute = false;
          for (var i = args.length - 1; i >= -1 && !resolvedAbsolute; i--) {
            var path12 = i >= 0 ? args[i] : FS.cwd();
            if (typeof path12 != "string") {
              throw new TypeError("Arguments to path.resolve must be strings");
            } else if (!path12) {
              return "";
            }
            resolvedPath = path12 + "/" + resolvedPath;
            resolvedAbsolute = PATH.isAbs(path12);
          }
          resolvedPath = PATH.normalizeArray(resolvedPath.split("/").filter((p) => !!p), !resolvedAbsolute).join("/");
          return (resolvedAbsolute ? "/" : "") + resolvedPath || ".";
        }, relative: (from, to) => {
          from = PATH_FS.resolve(from).slice(1);
          to = PATH_FS.resolve(to).slice(1);
          function trim(arr) {
            var start = 0;
            for (; start < arr.length; start++) {
              if (arr[start] !== "") break;
            }
            var end = arr.length - 1;
            for (; end >= 0; end--) {
              if (arr[end] !== "") break;
            }
            if (start > end) return [];
            return arr.slice(start, end - start + 1);
          }
          var fromParts = trim(from.split("/"));
          var toParts = trim(to.split("/"));
          var length = Math.min(fromParts.length, toParts.length);
          var samePartsLength = length;
          for (var i = 0; i < length; i++) {
            if (fromParts[i] !== toParts[i]) {
              samePartsLength = i;
              break;
            }
          }
          var outputParts = [];
          for (var i = samePartsLength; i < fromParts.length; i++) {
            outputParts.push("..");
          }
          outputParts = outputParts.concat(toParts.slice(samePartsLength));
          return outputParts.join("/");
        } };
        var FS_stdin_getChar_buffer = [];
        var lengthBytesUTF8 = (str) => {
          var len = 0;
          for (var i = 0; i < str.length; ++i) {
            var c = str.charCodeAt(i);
            if (c <= 127) {
              len++;
            } else if (c <= 2047) {
              len += 2;
            } else if (c >= 55296 && c <= 57343) {
              len += 4;
              ++i;
            } else {
              len += 3;
            }
          }
          return len;
        };
        var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
          if (!(maxBytesToWrite > 0)) return 0;
          var startIdx = outIdx;
          var endIdx = outIdx + maxBytesToWrite - 1;
          for (var i = 0; i < str.length; ++i) {
            var u = str.codePointAt(i);
            if (u <= 127) {
              if (outIdx >= endIdx) break;
              heap[outIdx++] = u;
            } else if (u <= 2047) {
              if (outIdx + 1 >= endIdx) break;
              heap[outIdx++] = 192 | u >> 6;
              heap[outIdx++] = 128 | u & 63;
            } else if (u <= 65535) {
              if (outIdx + 2 >= endIdx) break;
              heap[outIdx++] = 224 | u >> 12;
              heap[outIdx++] = 128 | u >> 6 & 63;
              heap[outIdx++] = 128 | u & 63;
            } else {
              if (outIdx + 3 >= endIdx) break;
              heap[outIdx++] = 240 | u >> 18;
              heap[outIdx++] = 128 | u >> 12 & 63;
              heap[outIdx++] = 128 | u >> 6 & 63;
              heap[outIdx++] = 128 | u & 63;
              i++;
            }
          }
          heap[outIdx] = 0;
          return outIdx - startIdx;
        };
        var intArrayFromString = (stringy, dontAddNull, length) => {
          var len = length > 0 ? length : lengthBytesUTF8(stringy) + 1;
          var u8array = new Array(len);
          var numBytesWritten = stringToUTF8Array(stringy, u8array, 0, u8array.length);
          if (dontAddNull) u8array.length = numBytesWritten;
          return u8array;
        };
        var FS_stdin_getChar = () => {
          if (!FS_stdin_getChar_buffer.length) {
            var result = null;
            if (ENVIRONMENT_IS_NODE) {
              var BUFSIZE = 256;
              var buf = Buffer.alloc(BUFSIZE);
              var bytesRead = 0;
              var fd = process.stdin.fd;
              try {
                bytesRead = fs11.readSync(fd, buf, 0, BUFSIZE);
              } catch (e) {
                if (e.toString().includes("EOF")) bytesRead = 0;
                else throw e;
              }
              if (bytesRead > 0) {
                result = buf.slice(0, bytesRead).toString("utf-8");
              }
            } else if (globalThis.window?.prompt) {
              result = window.prompt("Input: ");
              if (result !== null) {
                result += "\n";
              }
            } else {
            }
            if (!result) {
              return null;
            }
            FS_stdin_getChar_buffer = intArrayFromString(result, true);
          }
          return FS_stdin_getChar_buffer.shift();
        };
        var TTY = { ttys: [], init() {
        }, shutdown() {
        }, register(dev, ops) {
          TTY.ttys[dev] = { input: [], output: [], ops };
          FS.registerDevice(dev, TTY.stream_ops);
        }, stream_ops: { open(stream) {
          var tty = TTY.ttys[stream.node.rdev];
          if (!tty) {
            throw new FS.ErrnoError(43);
          }
          stream.tty = tty;
          stream.seekable = false;
        }, close(stream) {
          stream.tty.ops.fsync(stream.tty);
        }, fsync(stream) {
          stream.tty.ops.fsync(stream.tty);
        }, read(stream, buffer, offset, length, pos) {
          if (!stream.tty || !stream.tty.ops.get_char) {
            throw new FS.ErrnoError(60);
          }
          var bytesRead = 0;
          for (var i = 0; i < length; i++) {
            var result;
            try {
              result = stream.tty.ops.get_char(stream.tty);
            } catch (e) {
              throw new FS.ErrnoError(29);
            }
            if (result === void 0 && bytesRead === 0) {
              throw new FS.ErrnoError(6);
            }
            if (result === null || result === void 0) break;
            bytesRead++;
            buffer[offset + i] = result;
          }
          if (bytesRead) {
            stream.node.atime = Date.now();
          }
          return bytesRead;
        }, write(stream, buffer, offset, length, pos) {
          if (!stream.tty || !stream.tty.ops.put_char) {
            throw new FS.ErrnoError(60);
          }
          try {
            for (var i = 0; i < length; i++) {
              stream.tty.ops.put_char(stream.tty, buffer[offset + i]);
            }
          } catch (e) {
            throw new FS.ErrnoError(29);
          }
          if (length) {
            stream.node.mtime = stream.node.ctime = Date.now();
          }
          return i;
        } }, default_tty_ops: { get_char(tty) {
          return FS_stdin_getChar();
        }, put_char(tty, val) {
          if (val === null || val === 10) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val);
          }
        }, fsync(tty) {
          if (tty.output?.length > 0) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        }, ioctl_tcgets(tty) {
          return { c_iflag: 25856, c_oflag: 5, c_cflag: 191, c_lflag: 35387, c_cc: [3, 28, 127, 21, 4, 0, 1, 0, 17, 19, 26, 0, 18, 15, 23, 22, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
        }, ioctl_tcsets(tty, optional_actions, data) {
          return 0;
        }, ioctl_tiocgwinsz(tty) {
          return [24, 80];
        } }, default_tty1_ops: { put_char(tty, val) {
          if (val === null || val === 10) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val);
          }
        }, fsync(tty) {
          if (tty.output?.length > 0) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        } } };
        var mmapAlloc = (size) => {
          abort();
        };
        var MEMFS = { ops_table: null, mount(mount) {
          return MEMFS.createNode(null, "/", 16895, 0);
        }, createNode(parent, name, mode, dev) {
          if (FS.isBlkdev(mode) || FS.isFIFO(mode)) {
            throw new FS.ErrnoError(63);
          }
          MEMFS.ops_table ||= { dir: { node: { getattr: MEMFS.node_ops.getattr, setattr: MEMFS.node_ops.setattr, lookup: MEMFS.node_ops.lookup, mknod: MEMFS.node_ops.mknod, rename: MEMFS.node_ops.rename, unlink: MEMFS.node_ops.unlink, rmdir: MEMFS.node_ops.rmdir, readdir: MEMFS.node_ops.readdir, symlink: MEMFS.node_ops.symlink }, stream: { llseek: MEMFS.stream_ops.llseek } }, file: { node: { getattr: MEMFS.node_ops.getattr, setattr: MEMFS.node_ops.setattr }, stream: { llseek: MEMFS.stream_ops.llseek, read: MEMFS.stream_ops.read, write: MEMFS.stream_ops.write, mmap: MEMFS.stream_ops.mmap, msync: MEMFS.stream_ops.msync } }, link: { node: { getattr: MEMFS.node_ops.getattr, setattr: MEMFS.node_ops.setattr, readlink: MEMFS.node_ops.readlink }, stream: {} }, chrdev: { node: { getattr: MEMFS.node_ops.getattr, setattr: MEMFS.node_ops.setattr }, stream: FS.chrdev_stream_ops } };
          var node = FS.createNode(parent, name, mode, dev);
          if (FS.isDir(node.mode)) {
            node.node_ops = MEMFS.ops_table.dir.node;
            node.stream_ops = MEMFS.ops_table.dir.stream;
            node.contents = {};
          } else if (FS.isFile(node.mode)) {
            node.node_ops = MEMFS.ops_table.file.node;
            node.stream_ops = MEMFS.ops_table.file.stream;
            node.usedBytes = 0;
            node.contents = MEMFS.emptyFileContents ??= new Uint8Array(0);
          } else if (FS.isLink(node.mode)) {
            node.node_ops = MEMFS.ops_table.link.node;
            node.stream_ops = MEMFS.ops_table.link.stream;
          } else if (FS.isChrdev(node.mode)) {
            node.node_ops = MEMFS.ops_table.chrdev.node;
            node.stream_ops = MEMFS.ops_table.chrdev.stream;
          }
          node.atime = node.mtime = node.ctime = Date.now();
          if (parent) {
            parent.contents[name] = node;
            parent.atime = parent.mtime = parent.ctime = node.atime;
          }
          return node;
        }, getFileDataAsTypedArray(node) {
          return node.contents.subarray(0, node.usedBytes);
        }, expandFileStorage(node, newCapacity) {
          var prevCapacity = node.contents.length;
          if (prevCapacity >= newCapacity) return;
          var CAPACITY_DOUBLING_MAX = 1024 * 1024;
          newCapacity = Math.max(newCapacity, prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2 : 1.125) >>> 0);
          if (prevCapacity) newCapacity = Math.max(newCapacity, 256);
          var oldContents = MEMFS.getFileDataAsTypedArray(node);
          node.contents = new Uint8Array(newCapacity);
          node.contents.set(oldContents);
        }, resizeFileStorage(node, newSize) {
          if (node.usedBytes == newSize) return;
          var oldContents = node.contents;
          node.contents = new Uint8Array(newSize);
          node.contents.set(oldContents.subarray(0, Math.min(newSize, node.usedBytes)));
          node.usedBytes = newSize;
        }, node_ops: { getattr(node) {
          var attr = {};
          attr.dev = FS.isChrdev(node.mode) ? node.id : 1;
          attr.ino = node.id;
          attr.mode = node.mode;
          attr.nlink = 1;
          attr.uid = 0;
          attr.gid = 0;
          attr.rdev = node.rdev;
          if (FS.isDir(node.mode)) {
            attr.size = 4096;
          } else if (FS.isFile(node.mode)) {
            attr.size = node.usedBytes;
          } else if (FS.isLink(node.mode)) {
            attr.size = node.link.length;
          } else {
            attr.size = 0;
          }
          attr.atime = new Date(node.atime);
          attr.mtime = new Date(node.mtime);
          attr.ctime = new Date(node.ctime);
          attr.blksize = 4096;
          attr.blocks = Math.ceil(attr.size / attr.blksize);
          return attr;
        }, setattr(node, attr) {
          for (const key2 of ["mode", "atime", "mtime", "ctime"]) {
            if (attr[key2] != null) {
              node[key2] = attr[key2];
            }
          }
          if (attr.size !== void 0) {
            MEMFS.resizeFileStorage(node, attr.size);
          }
        }, lookup(parent, name) {
          if (!MEMFS.doesNotExistError) {
            MEMFS.doesNotExistError = new FS.ErrnoError(44);
            MEMFS.doesNotExistError.stack = "<generic error, no stack>";
          }
          throw MEMFS.doesNotExistError;
        }, mknod(parent, name, mode, dev) {
          return MEMFS.createNode(parent, name, mode, dev);
        }, rename(old_node, new_dir, new_name) {
          var new_node;
          try {
            new_node = FS.lookupNode(new_dir, new_name);
          } catch (e) {
          }
          if (new_node) {
            if (FS.isDir(old_node.mode)) {
              for (var i in new_node.contents) {
                throw new FS.ErrnoError(55);
              }
            }
            FS.hashRemoveNode(new_node);
          }
          delete old_node.parent.contents[old_node.name];
          new_dir.contents[new_name] = old_node;
          old_node.name = new_name;
          new_dir.ctime = new_dir.mtime = old_node.parent.ctime = old_node.parent.mtime = Date.now();
        }, unlink(parent, name) {
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        }, rmdir(parent, name) {
          var node = FS.lookupNode(parent, name);
          for (var i in node.contents) {
            throw new FS.ErrnoError(55);
          }
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        }, readdir(node) {
          return [".", "..", ...Object.keys(node.contents)];
        }, symlink(parent, newname, oldpath) {
          var node = MEMFS.createNode(parent, newname, 511 | 40960, 0);
          node.link = oldpath;
          return node;
        }, readlink(node) {
          if (!FS.isLink(node.mode)) {
            throw new FS.ErrnoError(28);
          }
          return node.link;
        } }, stream_ops: { read(stream, buffer, offset, length, position) {
          var contents = stream.node.contents;
          if (position >= stream.node.usedBytes) return 0;
          var size = Math.min(stream.node.usedBytes - position, length);
          buffer.set(contents.subarray(position, position + size), offset);
          return size;
        }, write(stream, buffer, offset, length, position, canOwn) {
          if (buffer.buffer === HEAP8.buffer) {
            canOwn = false;
          }
          if (!length) return 0;
          var node = stream.node;
          node.mtime = node.ctime = Date.now();
          if (canOwn) {
            node.contents = buffer.subarray(offset, offset + length);
            node.usedBytes = length;
          } else if (node.usedBytes === 0 && position === 0) {
            node.contents = buffer.slice(offset, offset + length);
            node.usedBytes = length;
          } else {
            MEMFS.expandFileStorage(node, position + length);
            node.contents.set(buffer.subarray(offset, offset + length), position);
            node.usedBytes = Math.max(node.usedBytes, position + length);
          }
          return length;
        }, llseek(stream, offset, whence) {
          var position = offset;
          if (whence === 1) {
            position += stream.position;
          } else if (whence === 2) {
            if (FS.isFile(stream.node.mode)) {
              position += stream.node.usedBytes;
            }
          }
          if (position < 0) {
            throw new FS.ErrnoError(28);
          }
          return position;
        }, mmap(stream, length, position, prot, flags) {
          if (!FS.isFile(stream.node.mode)) {
            throw new FS.ErrnoError(43);
          }
          var ptr;
          var allocated;
          var contents = stream.node.contents;
          if (!(flags & 2) && contents.buffer === HEAP8.buffer) {
            allocated = false;
            ptr = contents.byteOffset;
          } else {
            allocated = true;
            ptr = mmapAlloc(length);
            if (!ptr) {
              throw new FS.ErrnoError(48);
            }
            if (contents) {
              if (position > 0 || position + length < contents.length) {
                if (contents.subarray) {
                  contents = contents.subarray(position, position + length);
                } else {
                  contents = Array.prototype.slice.call(contents, position, position + length);
                }
              }
              HEAP8.set(contents, ptr);
            }
          }
          return { ptr, allocated };
        }, msync(stream, buffer, offset, length, mmapFlags) {
          MEMFS.stream_ops.write(stream, buffer, 0, length, offset, false);
          return 0;
        } } };
        var FS_modeStringToFlags = (str) => {
          if (typeof str != "string") return str;
          var flagModes = { r: 0, "r+": 2, w: 512 | 64 | 1, "w+": 512 | 64 | 2, a: 1024 | 64 | 1, "a+": 1024 | 64 | 2 };
          var flags = flagModes[str];
          if (typeof flags == "undefined") {
            throw new Error(`Unknown file open mode: ${str}`);
          }
          return flags;
        };
        var FS_fileDataToTypedArray = (data) => {
          if (typeof data == "string") {
            data = intArrayFromString(data, true);
          }
          if (!data.subarray) {
            data = new Uint8Array(data);
          }
          return data;
        };
        var FS_getMode = (canRead, canWrite) => {
          var mode = 0;
          if (canRead) mode |= 292 | 73;
          if (canWrite) mode |= 146;
          return mode;
        };
        var asyncLoad = async (url) => {
          var arrayBuffer = await readAsync(url);
          return new Uint8Array(arrayBuffer);
        };
        var FS_createDataFile = (...args) => FS.createDataFile(...args);
        var getUniqueRunDependency = (id) => id;
        var dependenciesPromise = null;
        var resolveRunDependencies = async () => dependenciesPromise;
        var runDependencies = 0;
        var dependenciesPromiseResolve = null;
        var removeRunDependency = (id) => {
          runDependencies--;
          Module["monitorRunDependencies"]?.(runDependencies);
          if (!runDependencies) {
            dependenciesPromiseResolve();
          }
        };
        var addRunDependency = (id) => {
          if (!runDependencies) {
            dependenciesPromise = new Promise((resolve10) => dependenciesPromiseResolve = resolve10);
          }
          runDependencies++;
          Module["monitorRunDependencies"]?.(runDependencies);
        };
        var preloadPlugins = [];
        var FS_handledByPreloadPlugin = async (byteArray, fullname) => {
          if (typeof Browser != "undefined") Browser.init();
          for (var plugin of preloadPlugins) {
            if (plugin["canHandle"](fullname)) {
              return plugin["handle"](byteArray, fullname);
            }
          }
          return byteArray;
        };
        var FS_preloadFile = async (parent, name, url, canRead, canWrite, dontCreateFile, canOwn, preFinish) => {
          var fullname = name ? PATH_FS.resolve(PATH.join2(parent, name)) : parent;
          var dep = getUniqueRunDependency(`cp ${fullname}`);
          addRunDependency(dep);
          try {
            var byteArray = url;
            if (typeof url == "string") {
              byteArray = await asyncLoad(url);
            }
            byteArray = await FS_handledByPreloadPlugin(byteArray, fullname);
            preFinish?.();
            if (!dontCreateFile) {
              FS_createDataFile(parent, name, byteArray, canRead, canWrite, canOwn);
            }
          } finally {
            removeRunDependency(dep);
          }
        };
        var FS_createPreloadedFile = (parent, name, url, canRead, canWrite, onload, onerror, dontCreateFile, canOwn, preFinish) => {
          FS_preloadFile(parent, name, url, canRead, canWrite, dontCreateFile, canOwn, preFinish).then(onload).catch(onerror);
        };
        var FS = { root: null, mounts: [], devices: {}, streams: [], nextInode: 1, nameTable: null, currentPath: "/", initialized: false, ignorePermissions: true, filesystems: null, syncFSRequests: 0, ErrnoError: class {
          name = "ErrnoError";
          constructor(errno) {
            this.errno = errno;
          }
        }, FSStream: class {
          shared = {};
          get object() {
            return this.node;
          }
          set object(val) {
            this.node = val;
          }
          get isRead() {
            return (this.flags & 2097155) !== 1;
          }
          get isWrite() {
            return (this.flags & 2097155) !== 0;
          }
          get isAppend() {
            return this.flags & 1024;
          }
          get flags() {
            return this.shared.flags;
          }
          set flags(val) {
            this.shared.flags = val;
          }
          get position() {
            return this.shared.position;
          }
          set position(val) {
            this.shared.position = val;
          }
        }, FSNode: class {
          node_ops = {};
          stream_ops = {};
          readMode = 292 | 73;
          writeMode = 146;
          mounted = null;
          constructor(parent, name, mode, rdev) {
            if (!parent) {
              parent = this;
            }
            this.parent = parent;
            this.mount = parent.mount;
            this.id = FS.nextInode++;
            this.name = name;
            this.mode = mode;
            this.rdev = rdev;
            this.atime = this.mtime = this.ctime = Date.now();
          }
          get read() {
            return (this.mode & this.readMode) === this.readMode;
          }
          set read(val) {
            val ? this.mode |= this.readMode : this.mode &= ~this.readMode;
          }
          get write() {
            return (this.mode & this.writeMode) === this.writeMode;
          }
          set write(val) {
            val ? this.mode |= this.writeMode : this.mode &= ~this.writeMode;
          }
          get isFolder() {
            return FS.isDir(this.mode);
          }
          get isDevice() {
            return FS.isChrdev(this.mode);
          }
          addListener(cb, exclusive = false) {
            var entry = { cb, exclusive };
            var listeners = this.listeners ??= /* @__PURE__ */ new Set();
            listeners.add(entry);
            return { listeners, entry };
          }
          notifyListeners(flags) {
            if (!this.listeners) return;
            var excl;
            for (var entry of this.listeners) {
              if (entry.exclusive) (excl ||= []).push(entry);
              else entry.cb(flags);
            }
            if (excl) {
              var i = (this.exclTurn || 0) % excl.length;
              this.exclTurn = i + 1;
              excl[i].cb(flags);
            }
          }
        }, lookupPath(path12, opts = {}) {
          if (!path12) {
            throw new FS.ErrnoError(44);
          }
          opts.follow_mount ??= true;
          if (!PATH.isAbs(path12)) {
            path12 = FS.cwd() + "/" + path12;
          }
          linkloop: for (var nlinks = 0; nlinks < 40; nlinks++) {
            var parts = path12.split("/").filter((p) => !!p);
            var current = FS.root;
            var current_path = "/";
            for (var i = 0; i < parts.length; i++) {
              var islast = i === parts.length - 1;
              if (islast && opts.parent) {
                break;
              }
              if (parts[i] === ".") {
                continue;
              }
              if (parts[i] === "..") {
                current_path = PATH.dirname(current_path);
                if (FS.isRoot(current)) {
                  path12 = current_path + "/" + parts.slice(i + 1).join("/");
                  nlinks--;
                  continue linkloop;
                } else {
                  current = current.parent;
                }
                continue;
              }
              current_path = PATH.join2(current_path, parts[i]);
              try {
                current = FS.lookupNode(current, parts[i]);
              } catch (e) {
                if (e?.errno === 44 && islast && opts.noent_okay) {
                  return { path: current_path };
                }
                throw e;
              }
              if (FS.isMountpoint(current) && (!islast || opts.follow_mount)) {
                current = current.mounted.root;
              }
              if (FS.isLink(current.mode) && (!islast || opts.follow)) {
                if (!current.node_ops.readlink) {
                  throw new FS.ErrnoError(52);
                }
                var link = current.node_ops.readlink(current);
                if (!PATH.isAbs(link)) {
                  link = PATH.dirname(current_path) + "/" + link;
                }
                path12 = link + "/" + parts.slice(i + 1).join("/");
                continue linkloop;
              }
            }
            return { path: current_path, node: current };
          }
          throw new FS.ErrnoError(32);
        }, getPath(node) {
          var path12;
          while (true) {
            if (FS.isRoot(node)) {
              var mount = node.mount.mountpoint;
              if (!path12) return mount;
              return mount[mount.length - 1] !== "/" ? `${mount}/${path12}` : mount + path12;
            }
            path12 = path12 ? `${node.name}/${path12}` : node.name;
            node = node.parent;
          }
        }, hashName(parentid, name) {
          var hash = 0;
          for (var i = 0; i < name.length; i++) {
            hash = (hash << 5) - hash + name.charCodeAt(i) | 0;
          }
          return (parentid + hash >>> 0) % FS.nameTable.length;
        }, hashAddNode(node) {
          var hash = FS.hashName(node.parent.id, node.name);
          node.name_next = FS.nameTable[hash];
          FS.nameTable[hash] = node;
        }, hashRemoveNode(node) {
          var hash = FS.hashName(node.parent.id, node.name);
          if (FS.nameTable[hash] === node) {
            FS.nameTable[hash] = node.name_next;
          } else {
            var current = FS.nameTable[hash];
            while (current) {
              if (current.name_next === node) {
                current.name_next = node.name_next;
                break;
              }
              current = current.name_next;
            }
          }
        }, lookupNode(parent, name) {
          var errCode = FS.mayLookup(parent);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          var hash = FS.hashName(parent.id, name);
          for (var node = FS.nameTable[hash]; node; node = node.name_next) {
            var nodeName = node.name;
            if (node.parent.id === parent.id && nodeName === name) {
              return node;
            }
          }
          return FS.lookup(parent, name);
        }, createNode(parent, name, mode, rdev) {
          var node = new FS.FSNode(parent, name, mode, rdev);
          FS.hashAddNode(node);
          return node;
        }, destroyNode(node) {
          FS.hashRemoveNode(node);
        }, isRoot(node) {
          return node === node.parent;
        }, isMountpoint(node) {
          return !!node.mounted;
        }, isFile(mode) {
          return (mode & 61440) === 32768;
        }, isDir(mode) {
          return (mode & 61440) === 16384;
        }, isLink(mode) {
          return (mode & 61440) === 40960;
        }, isChrdev(mode) {
          return (mode & 61440) === 8192;
        }, isBlkdev(mode) {
          return (mode & 61440) === 24576;
        }, isFIFO(mode) {
          return (mode & 61440) === 4096;
        }, isSocket(mode) {
          return (mode & 49152) === 49152;
        }, flagsToPermissionString(flag) {
          var perms = ["r", "w", "rw"][flag & 3];
          if (flag & 512) {
            perms += "w";
          }
          return perms;
        }, nodePermissions(node, perms) {
          if (FS.ignorePermissions) {
            return 0;
          }
          if (perms.includes("r") && !(node.mode & 292)) {
            return 2;
          }
          if (perms.includes("w") && !(node.mode & 146)) {
            return 2;
          }
          if (perms.includes("x") && !(node.mode & 73)) {
            return 2;
          }
          return 0;
        }, mayLookup(dir) {
          if (!FS.isDir(dir.mode)) return 54;
          var errCode = FS.nodePermissions(dir, "x");
          if (errCode) return errCode;
          if (!dir.node_ops.lookup) return 2;
          return 0;
        }, mayCreate(dir, name) {
          if (!FS.isDir(dir.mode)) {
            return 54;
          }
          try {
            var node = FS.lookupNode(dir, name);
            return 20;
          } catch (e) {
          }
          return FS.nodePermissions(dir, "wx");
        }, mayDelete(dir, name, isdir) {
          var node;
          try {
            node = FS.lookupNode(dir, name);
          } catch (e) {
            return e.errno;
          }
          var errCode = FS.nodePermissions(dir, "wx");
          if (errCode) {
            return errCode;
          }
          if (isdir) {
            if (!FS.isDir(node.mode)) {
              return 54;
            }
            if (FS.isRoot(node) || FS.getPath(node) === FS.cwd()) {
              return 10;
            }
          } else if (FS.isDir(node.mode)) {
            return 31;
          }
          return 0;
        }, mayOpen(node, flags) {
          if (!node) {
            return 44;
          }
          if (FS.isLink(node.mode)) {
            return 32;
          }
          var mode = FS.flagsToPermissionString(flags);
          if (FS.isDir(node.mode)) {
            if (mode !== "r" || flags & (512 | 64)) {
              return 31;
            }
          }
          return FS.nodePermissions(node, mode);
        }, checkOpExists(op, err2) {
          if (!op) {
            throw new FS.ErrnoError(err2);
          }
          return op;
        }, MAX_OPEN_FDS: 4096, nextfd() {
          for (var fd = 0; fd <= FS.MAX_OPEN_FDS; fd++) {
            if (!FS.streams[fd]) {
              return fd;
            }
          }
          throw new FS.ErrnoError(33);
        }, getStreamChecked(fd) {
          var stream = FS.getStream(fd);
          if (!stream) {
            throw new FS.ErrnoError(8);
          }
          return stream;
        }, getStream: (fd) => FS.streams[fd], createStream(stream, fd = -1) {
          stream = Object.assign(new FS.FSStream(), stream);
          if (fd == -1) {
            fd = FS.nextfd();
          }
          stream.fd = fd;
          FS.streams[fd] = stream;
          return stream;
        }, closeStream(fd) {
          FS.streams[fd] = null;
        }, dupStream(origStream, fd = -1) {
          var stream = FS.createStream(origStream, fd);
          stream.stream_ops?.dup?.(stream);
          return stream;
        }, doSetAttr(stream, node, attr) {
          var setattr = stream?.stream_ops.setattr;
          var arg = setattr ? stream : node;
          setattr ??= node.node_ops.setattr;
          FS.checkOpExists(setattr, 63);
          try {
            setattr(arg, attr);
          } catch (e) {
            if (e instanceof RangeError) {
              throw new FS.ErrnoError(22);
            }
            throw e;
          }
        }, chrdev_stream_ops: { open(stream) {
          var device = FS.getDevice(stream.node.rdev);
          stream.stream_ops = device.stream_ops;
          stream.stream_ops.open?.(stream);
        }, llseek() {
          throw new FS.ErrnoError(70);
        } }, major: (dev) => dev >> 8, minor: (dev) => dev & 255, makedev: (ma, mi) => ma << 8 | mi, registerDevice(dev, ops) {
          FS.devices[dev] = { stream_ops: ops };
        }, getDevice: (dev) => FS.devices[dev], getMounts(mount) {
          var mounts = [];
          var check = [mount];
          while (check.length) {
            var m = check.pop();
            mounts.push(m);
            check.push(...m.mounts);
          }
          return mounts;
        }, syncfs(populate, callback) {
          if (typeof populate == "function") {
            callback = populate;
            populate = false;
          }
          FS.syncFSRequests++;
          if (FS.syncFSRequests > 1) {
            err(`warning: ${FS.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`);
          }
          var mounts = FS.getMounts(FS.root.mount);
          var completed = 0;
          function doCallback(errCode) {
            FS.syncFSRequests--;
            return callback(errCode);
          }
          function done(errCode) {
            if (errCode) {
              if (!done.errored) {
                done.errored = true;
                return doCallback(errCode);
              }
              return;
            }
            if (++completed >= mounts.length) {
              doCallback(null);
            }
          }
          for (var mount of mounts) {
            if (mount.type.syncfs) {
              mount.type.syncfs(mount, populate, done);
            } else {
              done(null);
            }
          }
        }, mount(type, opts, mountpoint) {
          var root = mountpoint === "/";
          var pseudo = !mountpoint;
          var node;
          if (root && FS.root) {
            throw new FS.ErrnoError(10);
          } else if (!root && !pseudo) {
            var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
            mountpoint = lookup.path;
            node = lookup.node;
            if (FS.isMountpoint(node)) {
              throw new FS.ErrnoError(10);
            }
            if (!FS.isDir(node.mode)) {
              throw new FS.ErrnoError(54);
            }
          }
          var mount = { type, opts, mountpoint, mounts: [] };
          var mountRoot = type.mount(mount);
          mountRoot.mount = mount;
          mount.root = mountRoot;
          if (root) {
            FS.root = mountRoot;
          } else if (node) {
            node.mounted = mount;
            if (node.mount) {
              node.mount.mounts.push(mount);
            }
          }
          return mountRoot;
        }, unmount(mountpoint) {
          var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
          if (!FS.isMountpoint(lookup.node)) {
            throw new FS.ErrnoError(28);
          }
          var node = lookup.node;
          var mount = node.mounted;
          var mounts = FS.getMounts(mount);
          for (var [hash, current] of Object.entries(FS.nameTable)) {
            while (current) {
              var next = current.name_next;
              if (mounts.includes(current.mount)) {
                FS.destroyNode(current);
              }
              current = next;
            }
          }
          node.mounted = null;
          var idx = node.mount.mounts.indexOf(mount);
          node.mount.mounts.splice(idx, 1);
        }, lookup(parent, name) {
          return parent.node_ops.lookup(parent, name);
        }, mknod(path12, mode, dev) {
          var lookup = FS.lookupPath(path12, { parent: true });
          var parent = lookup.node;
          var name = PATH.basename(path12);
          if (!name) {
            throw new FS.ErrnoError(28);
          }
          if (name === "." || name === "..") {
            throw new FS.ErrnoError(20);
          }
          var errCode = FS.mayCreate(parent, name);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!parent.node_ops.mknod) {
            throw new FS.ErrnoError(63);
          }
          return parent.node_ops.mknod(parent, name, mode, dev);
        }, statfs(path12) {
          return FS.statfsNode(FS.lookupPath(path12, { follow: true }).node);
        }, statfsStream(stream) {
          return FS.statfsNode(stream.node);
        }, statfsNode(node) {
          var rtn = { bsize: 4096, frsize: 4096, blocks: 1e6, bfree: 5e5, bavail: 5e5, files: FS.nextInode, ffree: FS.nextInode - 1, fsid: 42, flags: 2, namelen: 255 };
          if (node.node_ops.statfs) {
            Object.assign(rtn, node.node_ops.statfs(node.mount.opts.root));
          }
          return rtn;
        }, create(path12, mode = 438) {
          mode &= 4095;
          mode |= 32768;
          return FS.mknod(path12, mode, 0);
        }, mkdir(path12, mode = 511) {
          mode &= 511 | 512;
          mode |= 16384;
          return FS.mknod(path12, mode, 0);
        }, mkdirTree(path12, mode) {
          var dirs = path12.split("/");
          var d = "";
          for (var dir of dirs) {
            if (!dir) continue;
            if (d || PATH.isAbs(path12)) d += "/";
            d += dir;
            try {
              FS.mkdir(d, mode);
            } catch (e) {
              if (e.errno != 20) throw e;
            }
          }
        }, mkdev(path12, mode, dev) {
          if (typeof dev == "undefined") {
            dev = mode;
            mode = 438;
          }
          mode |= 8192;
          return FS.mknod(path12, mode, dev);
        }, symlink(oldpath, newpath) {
          if (!PATH_FS.resolve(oldpath)) {
            throw new FS.ErrnoError(44);
          }
          var lookup = FS.lookupPath(newpath, { parent: true });
          var parent = lookup.node;
          if (!parent) {
            throw new FS.ErrnoError(44);
          }
          var newname = PATH.basename(newpath);
          var errCode = FS.mayCreate(parent, newname);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!parent.node_ops.symlink) {
            throw new FS.ErrnoError(63);
          }
          return parent.node_ops.symlink(parent, newname, oldpath);
        }, link(oldpath, newpath, flags) {
          var lookup = FS.lookupPath(newpath, { parent: true });
          var parent = lookup.node;
          if (!parent) {
            throw new FS.ErrnoError(44);
          }
          var newname = PATH.basename(newpath);
          var errCode = FS.mayCreate(parent, newname);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!parent.node_ops.link) {
            throw new FS.ErrnoError(34);
          }
          return parent.node_ops.link(parent, newname, oldpath, flags);
        }, rename(old_path, new_path) {
          var old_dirname = PATH.dirname(old_path);
          var new_dirname = PATH.dirname(new_path);
          var old_name = PATH.basename(old_path);
          var new_name = PATH.basename(new_path);
          var lookup, old_dir, new_dir;
          lookup = FS.lookupPath(old_path, { parent: true });
          old_dir = lookup.node;
          lookup = FS.lookupPath(new_path, { parent: true });
          new_dir = lookup.node;
          if (!old_dir || !new_dir) throw new FS.ErrnoError(44);
          if (old_dir.mount !== new_dir.mount) {
            throw new FS.ErrnoError(75);
          }
          var old_node = FS.lookupNode(old_dir, old_name);
          var relative9 = PATH_FS.relative(old_path, new_dirname);
          if (relative9.charAt(0) !== ".") {
            throw new FS.ErrnoError(28);
          }
          relative9 = PATH_FS.relative(new_path, old_dirname);
          if (relative9.charAt(0) !== ".") {
            throw new FS.ErrnoError(55);
          }
          var new_node;
          try {
            new_node = FS.lookupNode(new_dir, new_name);
          } catch (e) {
          }
          if (old_node === new_node) {
            return;
          }
          var isdir = FS.isDir(old_node.mode);
          var errCode = FS.mayDelete(old_dir, old_name, isdir);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          errCode = new_node ? FS.mayDelete(new_dir, new_name, isdir) : FS.mayCreate(new_dir, new_name);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!old_dir.node_ops.rename) {
            throw new FS.ErrnoError(63);
          }
          if (FS.isMountpoint(old_node) || new_node && FS.isMountpoint(new_node)) {
            throw new FS.ErrnoError(10);
          }
          if (new_dir !== old_dir) {
            errCode = FS.nodePermissions(old_dir, "w");
            if (errCode) {
              throw new FS.ErrnoError(errCode);
            }
          }
          FS.hashRemoveNode(old_node);
          try {
            old_dir.node_ops.rename(old_node, new_dir, new_name);
            old_node.parent = new_dir;
          } catch (e) {
            throw e;
          } finally {
            FS.hashAddNode(old_node);
          }
        }, rmdir(path12) {
          var lookup = FS.lookupPath(path12, { parent: true });
          var parent = lookup.node;
          var name = PATH.basename(path12);
          var node = FS.lookupNode(parent, name);
          var errCode = FS.mayDelete(parent, name, true);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!parent.node_ops.rmdir) {
            throw new FS.ErrnoError(63);
          }
          if (FS.isMountpoint(node)) {
            throw new FS.ErrnoError(10);
          }
          parent.node_ops.rmdir(parent, name);
          FS.destroyNode(node);
        }, readdir(path12) {
          var lookup = FS.lookupPath(path12, { follow: true });
          var node = lookup.node;
          var readdir = FS.checkOpExists(node.node_ops.readdir, 54);
          return readdir(node);
        }, unlink(path12) {
          var lookup = FS.lookupPath(path12, { parent: true });
          var parent = lookup.node;
          if (!parent) {
            throw new FS.ErrnoError(44);
          }
          var name = PATH.basename(path12);
          var node = FS.lookupNode(parent, name);
          var errCode = FS.mayDelete(parent, name, false);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          if (!parent.node_ops.unlink) {
            throw new FS.ErrnoError(63);
          }
          if (FS.isMountpoint(node)) {
            throw new FS.ErrnoError(10);
          }
          parent.node_ops.unlink(parent, name);
          FS.destroyNode(node);
        }, readlink(path12) {
          var lookup = FS.lookupPath(path12);
          var link = lookup.node;
          if (!link) {
            throw new FS.ErrnoError(44);
          }
          if (!link.node_ops.readlink) {
            throw new FS.ErrnoError(28);
          }
          return link.node_ops.readlink(link);
        }, stat(path12, dontFollow) {
          var lookup = FS.lookupPath(path12, { follow: !dontFollow });
          var node = lookup.node;
          var getattr = FS.checkOpExists(node.node_ops.getattr, 63);
          return getattr(node);
        }, fstat(fd) {
          var stream = FS.getStreamChecked(fd);
          var node = stream.node;
          var getattr = stream.stream_ops.getattr;
          var arg = getattr ? stream : node;
          getattr ??= node.node_ops.getattr;
          FS.checkOpExists(getattr, 63);
          return getattr(arg);
        }, lstat(path12) {
          return FS.stat(path12, true);
        }, doChmod(stream, node, mode, dontFollow) {
          FS.doSetAttr(stream, node, { mode: mode & 4095 | node.mode & ~4095, ctime: Date.now(), dontFollow });
        }, chmod(path12, mode, dontFollow) {
          var node;
          if (typeof path12 == "string") {
            var lookup = FS.lookupPath(path12, { follow: !dontFollow });
            node = lookup.node;
          } else {
            node = path12;
          }
          FS.doChmod(null, node, mode, dontFollow);
        }, lchmod(path12, mode) {
          FS.chmod(path12, mode, true);
        }, fchmod(fd, mode) {
          var stream = FS.getStreamChecked(fd);
          FS.doChmod(stream, stream.node, mode, false);
        }, doChown(stream, node, dontFollow) {
          FS.doSetAttr(stream, node, { timestamp: Date.now(), dontFollow });
        }, chown(path12, uid, gid, dontFollow) {
          var node;
          if (typeof path12 == "string") {
            var lookup = FS.lookupPath(path12, { follow: !dontFollow });
            node = lookup.node;
          } else {
            node = path12;
          }
          FS.doChown(null, node, dontFollow);
        }, lchown(path12, uid, gid) {
          FS.chown(path12, uid, gid, true);
        }, fchown(fd, uid, gid) {
          var stream = FS.getStreamChecked(fd);
          FS.doChown(stream, stream.node, false);
        }, doTruncate(stream, node, len) {
          if (FS.isDir(node.mode)) {
            throw new FS.ErrnoError(31);
          }
          if (!FS.isFile(node.mode)) {
            throw new FS.ErrnoError(28);
          }
          var errCode = FS.nodePermissions(node, "w");
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          FS.doSetAttr(stream, node, { size: len, timestamp: Date.now() });
        }, truncate(path12, len) {
          if (len < 0) {
            throw new FS.ErrnoError(28);
          }
          var node;
          if (typeof path12 == "string") {
            var lookup = FS.lookupPath(path12, { follow: true });
            node = lookup.node;
          } else {
            node = path12;
          }
          FS.doTruncate(null, node, len);
        }, ftruncate(fd, len) {
          var stream = FS.getStreamChecked(fd);
          if (len < 0 || (stream.flags & 2097155) === 0) {
            throw new FS.ErrnoError(28);
          }
          FS.doTruncate(stream, stream.node, len);
        }, utime(path12, atime, mtime, dontFollow) {
          var lookup = FS.lookupPath(path12, { follow: !dontFollow });
          FS.doSetAttr(null, lookup.node, { atime, mtime, dontFollow });
        }, open(path12, flags, mode = 438) {
          if (path12 === "") {
            throw new FS.ErrnoError(44);
          }
          flags = FS_modeStringToFlags(flags);
          if (flags & 64) {
            mode = mode & 4095 | 32768;
          } else {
            mode = 0;
          }
          var node;
          var isDirPath;
          if (typeof path12 == "object") {
            node = path12;
          } else {
            isDirPath = path12.endsWith("/");
            var lookup = FS.lookupPath(path12, { follow: !(flags & 131072), noent_okay: true });
            node = lookup.node;
            path12 = lookup.path;
          }
          var created = false;
          if (flags & 64) {
            if (node) {
              if (flags & 128) {
                throw new FS.ErrnoError(20);
              }
            } else if (isDirPath) {
              throw new FS.ErrnoError(31);
            } else {
              node = FS.mknod(path12, mode | 511, 0);
              created = true;
            }
          }
          if (!node) {
            throw new FS.ErrnoError(44);
          }
          if (FS.isChrdev(node.mode)) {
            flags &= ~512;
          }
          if (flags & 65536 && !FS.isDir(node.mode)) {
            throw new FS.ErrnoError(54);
          }
          if (!created) {
            var errCode = FS.mayOpen(node, flags);
            if (errCode) {
              throw new FS.ErrnoError(errCode);
            }
          }
          if (flags & 512 && !created) {
            FS.truncate(node, 0);
          }
          flags &= ~(128 | 512 | 131072);
          var stream = FS.createStream({ node, path: FS.getPath(node), flags, seekable: true, position: 0, stream_ops: node.stream_ops, ungotten: [], error: false });
          if (stream.stream_ops.open) {
            stream.stream_ops.open(stream);
          }
          if (created) {
            FS.chmod(node, mode & 511);
          }
          return stream;
        }, close(stream) {
          if (FS.isClosed(stream)) {
            throw new FS.ErrnoError(8);
          }
          if (stream.getdents) stream.getdents = null;
          stream.node?.notifyListeners(32);
          try {
            if (stream.stream_ops.close) {
              stream.stream_ops.close(stream);
            }
          } catch (e) {
            throw e;
          } finally {
            FS.closeStream(stream.fd);
          }
          stream.fd = null;
        }, isClosed(stream) {
          return stream.fd === null;
        }, llseek(stream, offset, whence) {
          if (FS.isClosed(stream)) {
            throw new FS.ErrnoError(8);
          }
          if (!stream.seekable || !stream.stream_ops.llseek) {
            throw new FS.ErrnoError(70);
          }
          if (whence != 0 && whence != 1 && whence != 2) {
            throw new FS.ErrnoError(28);
          }
          stream.position = stream.stream_ops.llseek(stream, offset, whence);
          stream.ungotten = [];
          return stream.position;
        }, read(stream, buffer, offset, length, position) {
          if (length < 0 || position < 0) {
            throw new FS.ErrnoError(28);
          }
          if (FS.isClosed(stream)) {
            throw new FS.ErrnoError(8);
          }
          if ((stream.flags & 2097155) === 1) {
            throw new FS.ErrnoError(8);
          }
          if (FS.isDir(stream.node.mode)) {
            throw new FS.ErrnoError(31);
          }
          if (!stream.stream_ops.read) {
            throw new FS.ErrnoError(28);
          }
          var seeking = typeof position != "undefined";
          if (!seeking) {
            position = stream.position;
          } else if (!stream.seekable) {
            throw new FS.ErrnoError(70);
          }
          var bytesRead = stream.stream_ops.read(stream, buffer, offset, length, position);
          if (!seeking) stream.position += bytesRead;
          return bytesRead;
        }, write(stream, buffer, offset, length, position, canOwn) {
          if (length < 0 || position < 0) {
            throw new FS.ErrnoError(28);
          }
          if (FS.isClosed(stream)) {
            throw new FS.ErrnoError(8);
          }
          if ((stream.flags & 2097155) === 0) {
            throw new FS.ErrnoError(8);
          }
          if (FS.isDir(stream.node.mode)) {
            throw new FS.ErrnoError(31);
          }
          if (!stream.stream_ops.write) {
            throw new FS.ErrnoError(28);
          }
          if (stream.seekable && stream.flags & 1024) {
            FS.llseek(stream, 0, 2);
          }
          var seeking = typeof position != "undefined";
          if (!seeking) {
            position = stream.position;
          } else if (!stream.seekable) {
            throw new FS.ErrnoError(70);
          }
          var bytesWritten = stream.stream_ops.write(stream, buffer, offset, length, position, canOwn);
          if (!seeking) stream.position += bytesWritten;
          return bytesWritten;
        }, mmap(stream, length, position, prot, flags) {
          if ((prot & 2) !== 0 && (flags & 2) === 0 && (stream.flags & 2097155) !== 2) {
            throw new FS.ErrnoError(2);
          }
          if ((stream.flags & 2097155) === 1) {
            throw new FS.ErrnoError(2);
          }
          if (!stream.stream_ops.mmap) {
            throw new FS.ErrnoError(43);
          }
          if (!length) {
            throw new FS.ErrnoError(28);
          }
          return stream.stream_ops.mmap(stream, length, position, prot, flags);
        }, msync(stream, buffer, offset, length, mmapFlags) {
          if (!stream.stream_ops.msync) {
            return 0;
          }
          return stream.stream_ops.msync(stream, buffer, offset, length, mmapFlags);
        }, ioctl(stream, cmd, arg) {
          if (!stream.stream_ops.ioctl) {
            throw new FS.ErrnoError(59);
          }
          return stream.stream_ops.ioctl(stream, cmd, arg);
        }, readFile(path12, opts = {}) {
          opts.flags = opts.flags ?? 0;
          opts.encoding = opts.encoding ?? "binary";
          if (opts.encoding !== "utf8" && opts.encoding !== "binary") {
            abort(`Invalid encoding type "${opts.encoding}"`);
          }
          var stream = FS.open(path12, opts.flags);
          var stat = FS.stat(path12);
          var length = stat.size;
          var buf = new Uint8Array(length);
          FS.read(stream, buf, 0, length, 0);
          if (opts.encoding === "utf8") {
            buf = UTF8ArrayToString(buf);
          }
          FS.close(stream);
          return buf;
        }, writeFile(path12, data, opts = {}) {
          opts.flags = opts.flags ?? 577;
          var stream = FS.open(path12, opts.flags, opts.mode);
          data = FS_fileDataToTypedArray(data);
          FS.write(stream, data, 0, data.byteLength, void 0, opts.canOwn);
          FS.close(stream);
        }, cwd: () => FS.currentPath, chdir(path12) {
          var lookup = FS.lookupPath(path12, { follow: true });
          if (lookup.node === null) {
            throw new FS.ErrnoError(44);
          }
          if (!FS.isDir(lookup.node.mode)) {
            throw new FS.ErrnoError(54);
          }
          var errCode = FS.nodePermissions(lookup.node, "x");
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
          FS.currentPath = lookup.path;
        }, createDefaultDirectories() {
          FS.mkdir("/tmp");
          FS.mkdir("/home");
          FS.mkdir("/home/web_user");
        }, createDefaultDevices() {
          FS.mkdir("/dev");
          FS.registerDevice(FS.makedev(1, 3), { read: () => 0, write: (stream, buffer, offset, length, pos) => length, llseek: () => 0 });
          FS.mkdev("/dev/null", FS.makedev(1, 3));
          TTY.register(FS.makedev(5, 0), TTY.default_tty_ops);
          TTY.register(FS.makedev(6, 0), TTY.default_tty1_ops);
          FS.mkdev("/dev/tty", FS.makedev(5, 0));
          FS.mkdev("/dev/tty1", FS.makedev(6, 0));
          var randomBuffer = new Uint8Array(1024), randomLeft = 0;
          var randomByte = () => {
            if (randomLeft === 0) {
              randomFill(randomBuffer);
              randomLeft = randomBuffer.byteLength;
            }
            return randomBuffer[--randomLeft];
          };
          FS.createDevice("/dev", "random", randomByte);
          FS.createDevice("/dev", "urandom", randomByte);
          FS.mkdir("/dev/shm");
          FS.mkdir("/dev/shm/tmp");
        }, createSpecialDirectories() {
          FS.mkdir("/proc");
          var proc_self = FS.mkdir("/proc/self");
          FS.mkdir("/proc/self/fd");
          FS.mount({ mount() {
            var node = FS.createNode(proc_self, "fd", 16895, 73);
            node.stream_ops = { llseek: MEMFS.stream_ops.llseek };
            node.node_ops = { lookup(parent, name) {
              var fd = +name;
              var stream = FS.getStreamChecked(fd);
              var ret = { parent: null, mount: { mountpoint: "fake" }, node_ops: { readlink: () => stream.path }, id: fd + 1 };
              ret.parent = ret;
              return ret;
            }, readdir() {
              return Array.from(FS.streams.entries()).filter(([k, v]) => v).map(([k, v]) => k.toString());
            } };
            return node;
          } }, {}, "/proc/self/fd");
        }, createStandardStreams(input, output, error) {
          if (input) {
            FS.createDevice("/dev", "stdin", input);
          } else {
            FS.symlink("/dev/tty", "/dev/stdin");
          }
          if (output) {
            FS.createDevice("/dev", "stdout", null, output);
          } else {
            FS.symlink("/dev/tty", "/dev/stdout");
          }
          if (error) {
            FS.createDevice("/dev", "stderr", null, error);
          } else {
            FS.symlink("/dev/tty1", "/dev/stderr");
          }
          var stdin = FS.open("/dev/stdin", 0);
          var stdout = FS.open("/dev/stdout", 1);
          var stderr = FS.open("/dev/stderr", 1);
        }, staticInit() {
          FS.nameTable = new Array(4096);
          FS.mount(MEMFS, {}, "/");
          FS.createDefaultDirectories();
          FS.createDefaultDevices();
          FS.createSpecialDirectories();
          FS.filesystems = { MEMFS };
        }, init(input, output, error) {
          FS.initialized = true;
          input ??= Module["stdin"];
          output ??= Module["stdout"];
          error ??= Module["stderr"];
          FS.createStandardStreams(input, output, error);
        }, quit() {
          FS.initialized = false;
          for (var stream of FS.streams) {
            if (stream) {
              FS.close(stream);
            }
          }
        }, findObject(path12, dontResolveLastLink) {
          var ret = FS.analyzePath(path12, dontResolveLastLink);
          if (!ret.exists) {
            return null;
          }
          return ret.object;
        }, analyzePath(path12, dontResolveLastLink) {
          try {
            var lookup = FS.lookupPath(path12, { follow: !dontResolveLastLink });
            path12 = lookup.path;
          } catch (e) {
          }
          var ret = { isRoot: false, exists: false, error: 0, name: null, path: null, object: null, parentExists: false, parentPath: null, parentObject: null };
          try {
            var lookup = FS.lookupPath(path12, { parent: true });
            ret.parentExists = true;
            ret.parentPath = lookup.path;
            ret.parentObject = lookup.node;
            ret.name = PATH.basename(path12);
            lookup = FS.lookupPath(path12, { follow: !dontResolveLastLink });
            ret.exists = true;
            ret.path = lookup.path;
            ret.object = lookup.node;
            ret.name = lookup.node.name;
            ret.isRoot = lookup.path === "/";
          } catch (e) {
            ret.error = e.errno;
          }
          return ret;
        }, createPath(parent, path12, canRead, canWrite) {
          parent = typeof parent == "string" ? parent : FS.getPath(parent);
          var parts = path12.split("/").reverse();
          while (parts.length) {
            var part = parts.pop();
            if (!part) continue;
            var current = PATH.join2(parent, part);
            try {
              FS.mkdir(current);
            } catch (e) {
              if (e.errno != 20) throw e;
            }
            parent = current;
          }
          return current;
        }, createFile(parent, name, properties, canRead, canWrite) {
          var path12 = PATH.join2(typeof parent == "string" ? parent : FS.getPath(parent), name);
          var mode = FS_getMode(canRead, canWrite);
          return FS.create(path12, mode);
        }, createDataFile(parent, name, data, canRead, canWrite, canOwn) {
          var path12 = name;
          if (parent) {
            parent = typeof parent == "string" ? parent : FS.getPath(parent);
            path12 = name ? PATH.join2(parent, name) : parent;
          }
          var mode = FS_getMode(canRead, canWrite);
          var node = FS.create(path12, mode);
          if (data) {
            data = FS_fileDataToTypedArray(data);
            FS.chmod(node, mode | 146);
            var stream = FS.open(node, 577);
            FS.write(stream, data, 0, data.length, 0, canOwn);
            FS.close(stream);
            FS.chmod(node, mode);
          }
        }, createDevice(parent, name, input, output) {
          var path12 = PATH.join2(typeof parent == "string" ? parent : FS.getPath(parent), name);
          var mode = FS_getMode(!!input, !!output);
          FS.createDevice.major ??= 64;
          var dev = FS.makedev(FS.createDevice.major++, 0);
          FS.registerDevice(dev, { open(stream) {
            stream.seekable = false;
          }, close(stream) {
            if (output?.buffer?.length) {
              output(10);
            }
          }, read(stream, buffer, offset, length, pos) {
            var bytesRead = 0;
            for (var i = 0; i < length; i++) {
              var result;
              try {
                result = input();
              } catch (e) {
                throw new FS.ErrnoError(29);
              }
              if (result === void 0 && bytesRead === 0) {
                throw new FS.ErrnoError(6);
              }
              if (result === null || result === void 0) break;
              bytesRead++;
              buffer[offset + i] = result;
            }
            if (bytesRead) {
              stream.node.atime = Date.now();
            }
            return bytesRead;
          }, write(stream, buffer, offset, length, pos) {
            for (var i = 0; i < length; i++) {
              try {
                output(buffer[offset + i]);
              } catch (e) {
                throw new FS.ErrnoError(29);
              }
            }
            if (length) {
              stream.node.mtime = stream.node.ctime = Date.now();
            }
            return i;
          } });
          return FS.mkdev(path12, mode, dev);
        }, forceLoadFile(obj) {
          if (obj.isDevice || obj.isFolder || obj.link || obj.contents) return true;
          if (globalThis.XMLHttpRequest) {
            abort("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.");
          } else {
            try {
              obj.contents = readBinary(obj.url);
            } catch (e) {
              throw new FS.ErrnoError(29);
            }
          }
        }, createLazyFile(parent, name, url, canRead, canWrite) {
          class LazyUint8Array {
            lengthKnown = false;
            chunks = [];
            get(idx) {
              if (idx > this.length - 1 || idx < 0) {
                return void 0;
              }
              var chunkOffset = idx % this.chunkSize;
              var chunkNum = idx / this.chunkSize | 0;
              return this.getter(chunkNum)[chunkOffset];
            }
            setDataGetter(getter) {
              this.getter = getter;
            }
            cacheLength() {
              var xhr = new XMLHttpRequest();
              xhr.open("HEAD", url, false);
              xhr.send(null);
              if (!(xhr.status >= 200 && xhr.status < 300 || xhr.status === 304)) abort("Couldn't load " + url + ". Status: " + xhr.status);
              var datalength = Number(xhr.getResponseHeader("Content-length"));
              var header;
              var hasByteServing = (header = xhr.getResponseHeader("Accept-Ranges")) && header === "bytes";
              var usesGzip = (header = xhr.getResponseHeader("Content-Encoding")) && header === "gzip";
              var chunkSize = 1024 * 1024;
              if (!hasByteServing) chunkSize = datalength;
              var doXHR = (from, to) => {
                if (from > to) abort(`invalid range (${from}, ${to}) or no bytes requested!`);
                if (to > datalength - 1) abort(`only ${datalength} bytes available! programmer error!`);
                var xhr2 = new XMLHttpRequest();
                xhr2.open("GET", url, false);
                if (datalength !== chunkSize) xhr2.setRequestHeader("Range", "bytes=" + from + "-" + to);
                xhr2.responseType = "arraybuffer";
                if (xhr2.overrideMimeType) {
                  xhr2.overrideMimeType("text/plain; charset=x-user-defined");
                }
                xhr2.send(null);
                if (!(xhr2.status >= 200 && xhr2.status < 300 || xhr2.status === 304)) abort("Couldn't load " + url + ". Status: " + xhr2.status);
                if (xhr2.response !== void 0) {
                  return new Uint8Array(xhr2.response || []);
                }
                return intArrayFromString(xhr2.responseText ?? "", true);
              };
              var lazyArray2 = this;
              lazyArray2.setDataGetter((chunkNum) => {
                var start = chunkNum * chunkSize;
                var end = (chunkNum + 1) * chunkSize - 1;
                end = Math.min(end, datalength - 1);
                if (typeof lazyArray2.chunks[chunkNum] == "undefined") {
                  lazyArray2.chunks[chunkNum] = doXHR(start, end);
                }
                if (typeof lazyArray2.chunks[chunkNum] == "undefined") abort("doXHR failed!");
                return lazyArray2.chunks[chunkNum];
              });
              if (usesGzip || !datalength) {
                chunkSize = datalength = 1;
                datalength = this.getter(0).length;
                chunkSize = datalength;
                out("LazyFiles on gzip forces download of the whole file when length is accessed");
              }
              this._length = datalength;
              this._chunkSize = chunkSize;
              this.lengthKnown = true;
            }
            get length() {
              if (!this.lengthKnown) {
                this.cacheLength();
              }
              return this._length;
            }
            get chunkSize() {
              if (!this.lengthKnown) {
                this.cacheLength();
              }
              return this._chunkSize;
            }
          }
          if (globalThis.XMLHttpRequest) {
            if (!ENVIRONMENT_IS_WORKER) abort("Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc");
            var lazyArray = new LazyUint8Array();
            var properties = { isDevice: false, contents: lazyArray };
          } else {
            var properties = { isDevice: false, url };
          }
          var node = FS.createFile(parent, name, properties, canRead, canWrite);
          if (properties.contents) {
            node.contents = properties.contents;
          } else if (properties.url) {
            node.contents = null;
            node.url = properties.url;
          }
          Object.defineProperties(node, { usedBytes: { get: function() {
            return this.contents.length;
          } } });
          var stream_ops = {};
          for (const [key2, fn] of Object.entries(node.stream_ops)) {
            stream_ops[key2] = (...args) => {
              FS.forceLoadFile(node);
              return fn(...args);
            };
          }
          function writeChunks(stream, buffer, offset, length, position) {
            var contents = stream.node.contents;
            if (position >= contents.length) return 0;
            var size = Math.min(contents.length - position, length);
            if (contents.slice) {
              for (var i = 0; i < size; i++) {
                buffer[offset + i] = contents[position + i];
              }
            } else {
              for (var i = 0; i < size; i++) {
                buffer[offset + i] = contents.get(position + i);
              }
            }
            return size;
          }
          stream_ops.read = (stream, buffer, offset, length, position) => {
            FS.forceLoadFile(node);
            return writeChunks(stream, buffer, offset, length, position);
          };
          stream_ops.mmap = (stream, length, position, prot, flags) => {
            FS.forceLoadFile(node);
            var ptr = mmapAlloc(length);
            if (!ptr) {
              throw new FS.ErrnoError(48);
            }
            writeChunks(stream, HEAP8, ptr, length, position);
            return { ptr, allocated: true };
          };
          node.stream_ops = stream_ops;
          return node;
        } };
        var SYSCALLS = { currentUmask: 18, calculateAt(dirfd, path12, allowEmpty) {
          if (PATH.isAbs(path12)) {
            return path12;
          }
          var dir;
          if (dirfd === -100) {
            dir = FS.cwd();
          } else {
            var dirstream = SYSCALLS.getStreamFromFD(dirfd);
            dir = dirstream.path;
          }
          if (path12.length == 0) {
            if (!allowEmpty) {
              throw new FS.ErrnoError(44);
            }
            return dir;
          }
          return dir + "/" + path12;
        }, writeStat(buf, stat) {
          HEAPU32[buf >> 2] = stat.dev;
          HEAPU32[buf + 4 >> 2] = stat.mode;
          HEAPU32[buf + 8 >> 2] = stat.nlink;
          HEAPU32[buf + 12 >> 2] = stat.uid;
          HEAPU32[buf + 16 >> 2] = stat.gid;
          HEAPU32[buf + 20 >> 2] = stat.rdev;
          HEAP64[buf + 24 >> 3] = BigInt(stat.size);
          HEAP32[buf + 32 >> 2] = 4096;
          HEAP32[buf + 36 >> 2] = stat.blocks;
          var atime = stat.atime.getTime();
          var mtime = stat.mtime.getTime();
          var ctime = stat.ctime.getTime();
          HEAP64[buf + 40 >> 3] = BigInt(Math.floor(atime / 1e3));
          HEAPU32[buf + 48 >> 2] = atime % 1e3 * 1e3 * 1e3;
          HEAP64[buf + 56 >> 3] = BigInt(Math.floor(mtime / 1e3));
          HEAPU32[buf + 64 >> 2] = mtime % 1e3 * 1e3 * 1e3;
          HEAP64[buf + 72 >> 3] = BigInt(Math.floor(ctime / 1e3));
          HEAPU32[buf + 80 >> 2] = ctime % 1e3 * 1e3 * 1e3;
          HEAP64[buf + 88 >> 3] = BigInt(stat.ino);
          return 0;
        }, writeStatFs(buf, stats) {
          HEAPU32[buf + 4 >> 2] = stats.bsize;
          HEAPU32[buf + 60 >> 2] = stats.bsize;
          HEAP64[buf + 8 >> 3] = BigInt(stats.blocks);
          HEAP64[buf + 16 >> 3] = BigInt(stats.bfree);
          HEAP64[buf + 24 >> 3] = BigInt(stats.bavail);
          HEAP64[buf + 32 >> 3] = BigInt(stats.files);
          HEAP64[buf + 40 >> 3] = BigInt(stats.ffree);
          HEAPU32[buf + 48 >> 2] = stats.fsid;
          HEAPU32[buf + 64 >> 2] = stats.flags;
          HEAPU32[buf + 56 >> 2] = stats.namelen;
        }, doMsync(addr, stream, len, flags, offset) {
          if (!FS.isFile(stream.node.mode)) {
            throw new FS.ErrnoError(43);
          }
          if (flags & 2) {
            return 0;
          }
          var buffer = HEAPU8.subarray(addr, addr + len);
          FS.msync(stream, buffer, offset, len, flags);
        }, getStreamFromFD(fd) {
          var stream = FS.getStreamChecked(fd);
          return stream;
        }, varargs: void 0, getStr(ptr) {
          var ret = UTF8ToString(ptr);
          return ret;
        } };
        function _fd_close(fd) {
          try {
            var stream = SYSCALLS.getStreamFromFD(fd);
            FS.close(stream);
            return 0;
          } catch (e) {
            if (typeof FS == "undefined" || !(e.name === "ErrnoError")) throw e;
            return e.errno;
          }
        }
        var doReadv = (stream, iov, iovcnt, offset) => {
          var ret = 0;
          for (var i = 0; i < iovcnt; i++) {
            var ptr = HEAPU32[iov >> 2];
            var len = HEAPU32[iov + 4 >> 2];
            iov += 8;
            try {
              var curr = FS.read(stream, HEAP8, ptr, len, offset);
            } catch (e) {
              if (ret > 0 && e instanceof FS.ErrnoError && (e.errno == 6 || e.errno == 6)) {
                break;
              }
              throw e;
            }
            if (curr < 0) return -1;
            ret += curr;
            if (curr < len) break;
            if (typeof offset != "undefined") {
              offset += curr;
            }
          }
          return ret;
        };
        function _fd_read(fd, iov, iovcnt, pnum) {
          try {
            var stream = SYSCALLS.getStreamFromFD(fd);
            var num = doReadv(stream, iov, iovcnt);
            HEAPU32[pnum >> 2] = num;
            return 0;
          } catch (e) {
            if (typeof FS == "undefined" || !(e.name === "ErrnoError")) throw e;
            return e.errno;
          }
        }
        var INT53_MAX = 9007199254740992;
        var INT53_MIN = -9007199254740992;
        var bigintToI53Checked = (num) => num < INT53_MIN || num > INT53_MAX ? NaN : Number(num);
        function _fd_seek(fd, offset, whence, newOffset) {
          offset = bigintToI53Checked(offset);
          try {
            if (isNaN(offset)) return 22;
            var stream = SYSCALLS.getStreamFromFD(fd);
            FS.llseek(stream, offset, whence);
            HEAP64[newOffset >> 3] = BigInt(stream.position);
            if (stream.getdents && offset === 0 && whence === 0) stream.getdents = null;
            return 0;
          } catch (e) {
            if (typeof FS == "undefined" || !(e.name === "ErrnoError")) throw e;
            return e.errno;
          }
        }
        var doWritev = (stream, iov, iovcnt, offset) => {
          if (iovcnt == 1) {
            return FS.write(stream, HEAP8, HEAPU32[iov >> 2], HEAPU32[iov + 4 >> 2], offset);
          }
          var total = 0;
          for (var i = 0, p = iov; i < iovcnt; i++, p += 8) {
            total += HEAPU32[p + 4 >> 2];
          }
          var view = new Uint8Array(total);
          var voff = 0;
          for (var i = 0; i < iovcnt; i++, iov += 8) {
            var ptr = HEAPU32[iov >> 2];
            var len = HEAPU32[iov + 4 >> 2];
            view.set(HEAPU8.subarray(ptr, ptr + len), voff);
            voff += len;
          }
          return FS.write(stream, view, 0, total, offset);
        };
        function _fd_write(fd, iov, iovcnt, pnum) {
          try {
            var stream = SYSCALLS.getStreamFromFD(fd);
            var num = doWritev(stream, iov, iovcnt);
            HEAPU32[pnum >> 2] = num;
            return 0;
          } catch (e) {
            if (typeof FS == "undefined" || !(e.name === "ErrnoError")) throw e;
            return e.errno;
          }
        }
        var wasmTableMirror = [];
        var getWasmTableEntry = (funcPtr) => {
          var func = wasmTableMirror[funcPtr];
          if (!func) {
            wasmTableMirror[funcPtr] = func = wasmTable.get(funcPtr);
          }
          return func;
        };
        var stringToUTF8 = (str, outPtr, maxBytesToWrite) => stringToUTF8Array(str, HEAPU8, outPtr, maxBytesToWrite);
        FS.createPreloadedFile = FS_createPreloadedFile;
        FS.preloadFile = FS_preloadFile;
        FS.staticInit();
        {
          if (Module["noExitRuntime"]) noExitRuntime = Module["noExitRuntime"];
          if (Module["print"]) out = Module["print"];
          if (Module["printErr"]) err = Module["printErr"];
          if (Module["arguments"]) programArgs = Module["arguments"];
          if (Module["thisProgram"]) thisProgram = Module["thisProgram"];
          var preInit = Module["preInit"];
          if (preInit) {
            if (typeof preInit == "function") Module["preInit"] = preInit = [preInit];
            while (preInit.length > 0) {
              preInit.shift()();
            }
          }
        }
        Module["getValue"] = getValue;
        Module["UTF8ToString"] = UTF8ToString;
        Module["stringToUTF8"] = stringToUTF8;
        Module["lengthBytesUTF8"] = lengthBytesUTF8;
        var _wasm_parse_query, _malloc, _free, _wasm_parse_query_raw, _wasm_free_parse_result, _wasm_parse_plpgsql, _wasm_parse_query_detailed, _wasm_free_detailed_result, _wasm_fingerprint, _wasm_normalize_query, _wasm_scan, _wasm_free_string, __emscripten_timeout, _setThrew, __emscripten_stack_restore, _emscripten_stack_get_current, memory, __indirect_function_table, wasmMemory, wasmTable;
        function assignWasmExports(wasmExports2) {
          _wasm_parse_query = Module["_wasm_parse_query"] = wasmExports2["B"];
          _malloc = Module["_malloc"] = wasmExports2["C"];
          _free = Module["_free"] = wasmExports2["E"];
          _wasm_parse_query_raw = Module["_wasm_parse_query_raw"] = wasmExports2["F"];
          _wasm_free_parse_result = Module["_wasm_free_parse_result"] = wasmExports2["G"];
          _wasm_parse_plpgsql = Module["_wasm_parse_plpgsql"] = wasmExports2["H"];
          _wasm_parse_query_detailed = Module["_wasm_parse_query_detailed"] = wasmExports2["I"];
          _wasm_free_detailed_result = Module["_wasm_free_detailed_result"] = wasmExports2["J"];
          _wasm_fingerprint = Module["_wasm_fingerprint"] = wasmExports2["K"];
          _wasm_normalize_query = Module["_wasm_normalize_query"] = wasmExports2["L"];
          _wasm_scan = Module["_wasm_scan"] = wasmExports2["M"];
          _wasm_free_string = Module["_wasm_free_string"] = wasmExports2["N"];
          __emscripten_timeout = wasmExports2["O"];
          _setThrew = wasmExports2["P"];
          __emscripten_stack_restore = wasmExports2["Q"];
          _emscripten_stack_get_current = wasmExports2["R"];
          memory = wasmMemory = wasmExports2["z"];
          __indirect_function_table = wasmTable = wasmExports2["D"];
        }
        var wasmImports = { k: ___assert_fail, u: __abort_js, t: __emscripten_runtime_keepalive_clear, m: __emscripten_throw_longjmp, l: __setitimer_js, n: _emscripten_resize_heap, j: _exit, r: _fd_close, o: _fd_read, p: _fd_seek, q: _fd_write, e: invoke_i, a: invoke_ii, b: invoke_iii, g: invoke_iiii, i: invoke_iiiii, y: invoke_iiiiii, f: invoke_v, c: invoke_vi, x: invoke_vii, d: invoke_viii, h: invoke_viiii, v: invoke_viiiii, w: invoke_viiiiiiiiiiiii, s: _proc_exit };
        function invoke_iiiiii(index, a1, a2, a3, a4, a5) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)(a1, a2, a3, a4, a5);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_iii(index, a1, a2) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)(a1, a2);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_ii(index, a1) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)(a1);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_vi(index, a1) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_i(index) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)();
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_v(index) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)();
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_viii(index, a1, a2, a3) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1, a2, a3);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_viiii(index, a1, a2, a3, a4) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1, a2, a3, a4);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_iiiii(index, a1, a2, a3, a4) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)(a1, a2, a3, a4);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_iiii(index, a1, a2, a3) {
          var sp = stackSave();
          try {
            return getWasmTableEntry(index)(a1, a2, a3);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_vii(index, a1, a2) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1, a2);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_viiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        function invoke_viiiii(index, a1, a2, a3, a4, a5) {
          var sp = stackSave();
          try {
            getWasmTableEntry(index)(a1, a2, a3, a4, a5);
          } catch (e) {
            stackRestore(sp);
            if (!(e instanceof EmscriptenEH)) throw e;
            _setThrew(1, 0);
          }
        }
        async function run() {
          preRun();
          if (runDependencies) {
            await resolveRunDependencies();
          }
          var setStatus = Module["setStatus"];
          if (setStatus) {
            setStatus("Running...");
            await new Promise((resolve10) => setTimeout(resolve10, 1));
            setTimeout(setStatus, 1, "");
          }
          if (ABORT) return;
          initRuntime();
          Module["onRuntimeInitialized"]?.();
          postRun();
        }
        var wasmExports;
        wasmExports = await createWasm();
        await run();
        ;
        return Module;
      };
    })();
    if (typeof exports2 === "object" && typeof module2 === "object") {
      module2.exports = PgQueryModule;
      module2.exports.default = PgQueryModule;
    } else if (typeof define === "function" && define["amd"]) define([], () => PgQueryModule);
  }
});

// node_modules/libpg-query/wasm/index.cjs
var require_wasm = __commonJS({
  "node_modules/libpg-query/wasm/index.cjs"(exports2) {
    "use strict";
    var __createBinding = exports2 && exports2.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __exportStar = exports2 && exports2.__exportStar || function(m, exports3) {
      for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports3, p)) __createBinding(exports3, m, p);
    };
    var __importDefault = exports2 && exports2.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.scan = exports2.normalize = exports2.fingerprint = exports2.parsePlPgSQL = exports2.parse = exports2.SqlError = void 0;
    exports2.hasSqlDetails = hasSqlDetails;
    exports2.formatSqlError = formatSqlError;
    exports2.loadModule = loadModule2;
    exports2.parseSync = parseSync3;
    exports2.parsePlPgSQLSync = parsePlPgSQLSync2;
    exports2.fingerprintSync = fingerprintSync;
    exports2.normalizeSync = normalizeSync;
    exports2.scanSync = scanSync2;
    __exportStar(require_types2(), exports2);
    var SqlError = class extends Error {
      sqlDetails;
      constructor(message, details) {
        super(message);
        this.name = "SqlError";
        this.sqlDetails = details;
      }
    };
    exports2.SqlError = SqlError;
    function hasSqlDetails(error) {
      return error instanceof SqlError && error.sqlDetails !== void 0;
    }
    function formatSqlError(error, query, options = {}) {
      const { showPosition = true, showQuery = true, color = false, maxQueryLength } = options;
      const lines = [];
      const red = color ? "\x1B[31m" : "";
      const yellow = color ? "\x1B[33m" : "";
      const reset = color ? "\x1B[0m" : "";
      lines.push(`${red}Error: ${error.message}${reset}`);
      if (error.sqlDetails) {
        const { cursorPosition, fileName, functionName, lineNumber } = error.sqlDetails;
        if (cursorPosition !== void 0 && cursorPosition >= 0) {
          lines.push(`Position: ${cursorPosition}`);
        }
        if (fileName || functionName || lineNumber) {
          const details = [];
          if (fileName)
            details.push(`file: ${fileName}`);
          if (functionName)
            details.push(`function: ${functionName}`);
          if (lineNumber)
            details.push(`line: ${lineNumber}`);
          lines.push(`Source: ${details.join(", ")}`);
        }
        if (showQuery && showPosition && cursorPosition !== void 0 && cursorPosition >= 0) {
          let displayQuery = query;
          let adjustedPosition = cursorPosition;
          if (maxQueryLength && query.length > maxQueryLength) {
            const start = Math.max(0, cursorPosition - Math.floor(maxQueryLength / 2));
            const end = Math.min(query.length, start + maxQueryLength);
            displayQuery = (start > 0 ? "..." : "") + query.substring(start, end) + (end < query.length ? "..." : "");
            adjustedPosition = cursorPosition - start + (start > 0 ? 3 : 0);
          }
          lines.push(displayQuery);
          lines.push(" ".repeat(adjustedPosition) + `${yellow}^${reset}`);
        }
      } else if (showQuery) {
        let displayQuery = query;
        if (maxQueryLength && query.length > maxQueryLength) {
          displayQuery = query.substring(0, maxQueryLength) + "...";
        }
        lines.push(`Query: ${displayQuery}`);
      }
      return lines.join("\n");
    }
    var libpg_query_js_1 = __importDefault(require_libpg_query());
    var wasmModule;
    var compiledWasm;
    var loading;
    var failures = 0;
    var LARGE_HEAP_BYTES = 512 * 1024 * 1024;
    var largeFailures = 0;
    var memoryLimitError;
    var largeHeapYield;
    function createSync(module3) {
      const options = {
        compiledWasm: module3
      };
      (0, libpg_query_js_1.default)(options).catch(() => {
      });
      if (!options.readySync) {
        throw new Error("Could not start a fresh WASM instance", { cause: options.initError });
      }
      return options;
    }
    function instantiate() {
      if (loading)
        return loading;
      const promise = Promise.resolve().then(async () => {
        while (!wasmModule && largeHeapYield)
          await largeHeapYield;
        if (!wasmModule) {
          wasmModule = compiledWasm ? createSync(compiledWasm) : await (0, libpg_query_js_1.default)();
          compiledWasm = wasmModule.compiledWasm;
        }
      }).finally(() => {
        loading = void 0;
      });
      loading = promise;
      promise.catch(() => {
      });
      return promise;
    }
    instantiate();
    function invalidateModule(error) {
      if (wasmModule.HEAPU8.length > LARGE_HEAP_BYTES) {
        largeHeapYield ??= new Promise((resolve10) => setTimeout(() => {
          largeHeapYield = void 0;
          resolve10();
        }, 0));
        if (++largeFailures === 1) {
          queueMicrotask(() => {
            largeFailures = 0;
            memoryLimitError = void 0;
          });
        } else {
          memoryLimitError = new Error("WASM memory limit hit repeatedly in one synchronous run; yield (await) before retrying", { cause: error });
        }
      }
      failures++;
      wasmModule = void 0;
    }
    function isStackOverflow(error) {
      return error instanceof RangeError && /call stack/i.test(error.message) || error.name === "InternalError" && /too much recursion/i.test(error.message);
    }
    function stackDepthError(cause) {
      const message = "stack depth limit exceeded";
      void cause.stack;
      return Object.assign(new SqlError(message, { message, cursorPosition: 0 }), { cause });
    }
    function callWasm(fn) {
      const proc = globalThis.process;
      const exitCode = proc?.exitCode;
      try {
        return fn();
      } catch (error) {
        if (proc)
          proc.exitCode = exitCode;
        if (error instanceof Error) {
          invalidateModule(error);
          if (isStackOverflow(error))
            throw stackDepthError(error);
          throw error;
        }
        const reason = typeof error === "object" && error !== null ? error.message ?? error.constructor?.name : error;
        const cause = typeof error === "object" && error !== null && "name" in error && error.name === "ExitStatus" ? { ...error } : error;
        const wrapped = new Error(`libpg_query terminated (${reason}), most likely out of WASM memory; parse large inputs in smaller pieces`, { cause });
        invalidateModule(wrapped);
        throw wrapped;
      }
    }
    function outOfMemoryError() {
      const error = new Error("libpg_query ran out of WASM memory (heap limit is WASM_MAXIMUM_MEMORY, 1 GiB); parse large inputs in smaller pieces");
      invalidateModule(error);
      return error;
    }
    function plpgsqlError(message) {
      if (message === "out of memory")
        return outOfMemoryError();
      if (message === "stack depth limit exceeded" || message.startsWith("memory exhausted at or near ")) {
        return new SqlError(message);
      }
      return new Error(message);
    }
    function ensureLoaded() {
      if (wasmModule)
        return;
      if (memoryLimitError)
        throw memoryLimitError;
      if (!compiledWasm)
        throw new Error("WASM module not initialized. Call `loadModule()` first.");
      wasmModule = createSync(compiledWasm);
    }
    async function loadModule2(...args) {
      const wasm = args[0]?.wasm;
      if (wasm !== void 0) {
        const module3 = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
        await loading?.catch(() => {
        });
        if (largeHeapYield)
          await largeHeapYield;
        wasmModule = createSync(module3);
        compiledWasm = module3;
      }
      while (!wasmModule)
        await instantiate();
    }
    function awaitInit(fn) {
      return (async (...args) => {
        while (!wasmModule)
          await instantiate();
        return fn(...args);
      });
    }
    var SURROGATE = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g;
    function stringToPtr(str) {
      ensureLoaded();
      if (typeof str !== "string") {
        throw new TypeError(`Expected a string, got ${typeof str}`);
      }
      if (str.includes("\0")) {
        throw new Error("Query must not contain a NUL (U+0000) character");
      }
      const wellFormed = str.replace(SURROGATE, (s) => s.length === 2 ? s : "\uFFFD");
      const size = wasmModule.lengthBytesUTF8(wellFormed) + 1;
      const ptr = wasmModule._malloc(size);
      if (!ptr) {
        throw new Error("Failed to allocate memory for query");
      }
      wasmModule.stringToUTF8(wellFormed, ptr, size);
      return ptr;
    }
    function ptrToString(ptr) {
      ensureLoaded();
      if (typeof ptr !== "number") {
        throw new TypeError(`Expected a number, got ${typeof ptr}`);
      }
      return wasmModule.UTF8ToString(ptr);
    }
    function callDetailed(query, operation) {
      const queryPtr = stringToPtr(query);
      const failuresBefore = failures;
      let resultPtr = 0;
      try {
        resultPtr = callWasm(() => wasmModule[operation](queryPtr));
        if (!resultPtr)
          throw outOfMemoryError();
        if (wasmModule.getValue(resultPtr, "i32")) {
          const readString = (offset) => {
            const ptr = wasmModule.getValue(resultPtr + offset, "i32");
            return ptr ? wasmModule.UTF8ToString(ptr) : void 0;
          };
          const message = readString(4) ?? "Unknown error";
          if (message === "out of memory")
            throw outOfMemoryError();
          const lineno = wasmModule.getValue(resultPtr + 16, "i32");
          const cursorpos = wasmModule.getValue(resultPtr + 20, "i32");
          const context = readString(24);
          throw new SqlError(message, {
            message,
            cursorPosition: cursorpos > 0 ? cursorpos - 1 : 0,
            fileName: readString(12),
            functionName: readString(8),
            lineNumber: lineno > 0 ? lineno : void 0,
            ...context !== void 0 ? { context } : {}
          });
        }
        return wasmModule.UTF8ToString(wasmModule.getValue(resultPtr + 28, "i32"));
      } finally {
        if (failures === failuresBefore) {
          wasmModule._free(queryPtr);
          if (resultPtr) {
            wasmModule._wasm_free_detailed_result(resultPtr);
          }
        }
      }
    }
    exports2.parse = awaitInit(async (query) => {
      if (query === null || query === void 0) {
        throw new Error("Query cannot be null or undefined");
      }
      if (query === "") {
        throw new Error("Query cannot be empty");
      }
      const queryPtr = stringToPtr(query);
      const failuresBefore = failures;
      let resultPtr = 0;
      try {
        resultPtr = callWasm(() => wasmModule._wasm_parse_query_raw(queryPtr));
        if (!resultPtr) {
          throw new Error("Failed to parse query: memory allocation failed");
        }
        const parseTreePtr = wasmModule.getValue(resultPtr, "i32");
        const stderrBufferPtr = wasmModule.getValue(resultPtr + 4, "i32");
        const errorPtr = wasmModule.getValue(resultPtr + 8, "i32");
        if (errorPtr) {
          const messagePtr = wasmModule.getValue(errorPtr, "i32");
          const funcnamePtr = wasmModule.getValue(errorPtr + 4, "i32");
          const filenamePtr = wasmModule.getValue(errorPtr + 8, "i32");
          const lineno = wasmModule.getValue(errorPtr + 12, "i32");
          const cursorpos = wasmModule.getValue(errorPtr + 16, "i32");
          const message = messagePtr ? wasmModule.UTF8ToString(messagePtr) : "Unknown error";
          const funcname = funcnamePtr ? wasmModule.UTF8ToString(funcnamePtr) : void 0;
          const filename = filenamePtr ? wasmModule.UTF8ToString(filenamePtr) : void 0;
          if (message === "out of memory")
            throw outOfMemoryError();
          throw new SqlError(message, {
            message,
            cursorPosition: cursorpos > 0 ? cursorpos - 1 : 0,
            // Convert to 0-based
            fileName: filename,
            functionName: funcname,
            lineNumber: lineno > 0 ? lineno : void 0
          });
        }
        if (!parseTreePtr) {
          throw new Error("libpg_query returned no parse tree: out of WASM memory (heap limit is WASM_MAXIMUM_MEMORY, 1 GiB); parse large inputs in smaller pieces");
        }
        const parseTreeStr = wasmModule.UTF8ToString(parseTreePtr);
        return JSON.parse(parseTreeStr);
      } finally {
        if (failures === failuresBefore) {
          wasmModule._free(queryPtr);
          if (resultPtr) {
            wasmModule._wasm_free_parse_result(resultPtr);
          }
        }
      }
    });
    exports2.parsePlPgSQL = awaitInit(async (query) => {
      const queryPtr = stringToPtr(query);
      const failuresBefore = failures;
      let resultPtr = 0;
      try {
        resultPtr = callWasm(() => wasmModule._wasm_parse_plpgsql(queryPtr));
        const resultStr = ptrToString(resultPtr);
        if (!resultStr.startsWith("{"))
          throw plpgsqlError(resultStr);
        return JSON.parse(resultStr);
      } finally {
        if (failures === failuresBefore) {
          wasmModule._free(queryPtr);
          if (resultPtr) {
            wasmModule._wasm_free_string(resultPtr);
          }
        }
      }
    });
    exports2.fingerprint = awaitInit(async (query) => {
      return callDetailed(query, "_wasm_fingerprint");
    });
    exports2.normalize = awaitInit(async (query) => {
      return callDetailed(query, "_wasm_normalize_query");
    });
    function parseSync3(query) {
      ensureLoaded();
      if (query === null || query === void 0) {
        throw new Error("Query cannot be null or undefined");
      }
      if (query === "") {
        throw new Error("Query cannot be empty");
      }
      const queryPtr = stringToPtr(query);
      const failuresBefore = failures;
      let resultPtr = 0;
      try {
        resultPtr = callWasm(() => wasmModule._wasm_parse_query_raw(queryPtr));
        if (!resultPtr) {
          throw new Error("Failed to parse query: memory allocation failed");
        }
        const parseTreePtr = wasmModule.getValue(resultPtr, "i32");
        const stderrBufferPtr = wasmModule.getValue(resultPtr + 4, "i32");
        const errorPtr = wasmModule.getValue(resultPtr + 8, "i32");
        if (errorPtr) {
          const messagePtr = wasmModule.getValue(errorPtr, "i32");
          const funcnamePtr = wasmModule.getValue(errorPtr + 4, "i32");
          const filenamePtr = wasmModule.getValue(errorPtr + 8, "i32");
          const lineno = wasmModule.getValue(errorPtr + 12, "i32");
          const cursorpos = wasmModule.getValue(errorPtr + 16, "i32");
          const message = messagePtr ? wasmModule.UTF8ToString(messagePtr) : "Unknown error";
          const funcname = funcnamePtr ? wasmModule.UTF8ToString(funcnamePtr) : void 0;
          const filename = filenamePtr ? wasmModule.UTF8ToString(filenamePtr) : void 0;
          if (message === "out of memory")
            throw outOfMemoryError();
          throw new SqlError(message, {
            message,
            cursorPosition: cursorpos > 0 ? cursorpos - 1 : 0,
            // Convert to 0-based
            fileName: filename,
            functionName: funcname,
            lineNumber: lineno > 0 ? lineno : void 0
          });
        }
        if (!parseTreePtr) {
          throw new Error("libpg_query returned no parse tree: out of WASM memory (heap limit is WASM_MAXIMUM_MEMORY, 1 GiB); parse large inputs in smaller pieces");
        }
        const parseTreeStr = wasmModule.UTF8ToString(parseTreePtr);
        return JSON.parse(parseTreeStr);
      } finally {
        if (failures === failuresBefore) {
          wasmModule._free(queryPtr);
          if (resultPtr) {
            wasmModule._wasm_free_parse_result(resultPtr);
          }
        }
      }
    }
    function parsePlPgSQLSync2(query) {
      const queryPtr = stringToPtr(query);
      const failuresBefore = failures;
      let resultPtr = 0;
      try {
        resultPtr = callWasm(() => wasmModule._wasm_parse_plpgsql(queryPtr));
        const resultStr = ptrToString(resultPtr);
        if (!resultStr.startsWith("{"))
          throw plpgsqlError(resultStr);
        return JSON.parse(resultStr);
      } finally {
        if (failures === failuresBefore) {
          wasmModule._free(queryPtr);
          if (resultPtr) {
            wasmModule._wasm_free_string(resultPtr);
          }
        }
      }
    }
    function fingerprintSync(query) {
      return callDetailed(query, "_wasm_fingerprint");
    }
    function normalizeSync(query) {
      return callDetailed(query, "_wasm_normalize_query");
    }
    exports2.scan = awaitInit(async (query) => {
      return JSON.parse(callDetailed(query, "_wasm_scan"));
    });
    function scanSync2(query) {
      return JSON.parse(callDetailed(query, "_wasm_scan"));
    }
  }
});

// src/cli.ts
var fs10 = __toESM(require("node:fs"));
var path11 = __toESM(require("node:path"));

// src/check.ts
var import_node_crypto = require("node:crypto");
var fs4 = __toESM(require("node:fs"));
var path5 = __toESM(require("node:path"));

// src/config.ts
var fs = __toESM(require("node:fs"));
var path = __toESM(require("node:path"));
var CONFIG_FILE = "supabase-guardrails.json";
var DEFAULT_BASELINE_FILE = ".supabase-guardrails-baseline.json";
function defaultConfig(dir) {
  return { ignorePaths: [], rules: {}, failOn: "high", baseline: DEFAULT_BASELINE_FILE, notifyExistingDynamicSql: false, notifyExistingDynamicSqlIncludeBaseline: false, dir };
}
function loadConfig(start, stopAt) {
  let dir = path.resolve(start);
  const stop = stopAt ? path.resolve(stopAt) : path.parse(dir).root;
  for (; ; ) {
    const file = path.join(dir, CONFIG_FILE);
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      return {
        ...defaultConfig(dir),
        ...raw,
        ignorePaths: raw.ignorePaths ?? [],
        rules: raw.rules ?? {},
        dir
      };
    }
    if (dir === stop || path.dirname(dir) === dir) break;
    dir = path.dirname(dir);
  }
  return defaultConfig(path.resolve(stopAt ?? start));
}
function globToRegExp(glob) {
  let g = glob.replace(/\\/g, "/").replace(/^\.\//, "");
  if (g.endsWith("/")) g += "**";
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        const slash = g[i + 2] === "/";
        re += slash ? "(?:.*/)?" : ".*";
        i += slash ? 2 : 1;
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const anchored = g.includes("/") ? `^${re}` : `(?:^|/)${re}`;
  return new RegExp(`${anchored}(?:/.*)?$`);
}
function isIgnoredPath(absFile, config) {
  if (config.ignorePaths.length === 0) return false;
  const rel2 = path.relative(config.dir, absFile).split(path.sep).join("/");
  if (rel2.startsWith("..")) return false;
  return config.ignorePaths.some((g) => globToRegExp(g).test(rel2));
}

// src/project.ts
var import_node_child_process = require("node:child_process");
var fs2 = __toESM(require("node:fs"));
var path3 = __toESM(require("node:path"));

// src/secrets/scan.ts
var path2 = __toESM(require("node:path"));
var PUBLIC_ENV_PREFIXES = [
  "NEXT_PUBLIC_",
  "VITE_",
  "EXPO_PUBLIC_",
  "REACT_APP_",
  "NUXT_PUBLIC_",
  "GATSBY_",
  "VUE_APP_",
  "PUBLIC_"
];
var CODE_EXTENSIONS = /* @__PURE__ */ new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro"]);
var JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
var SB_SECRET_RE = /\bsb_secret_[A-Za-z0-9_-]{16,}/g;
var SECRET_NAME_RE = /(SERVICE_ROLE|SECRET|PRIVATE_KEY|PASSWORD|PASSWD|DATABASE_URL|DB_URL|POSTGRES_URL)/;
var SAFE_NAME_RE = /(PUBLISHABLE|ANON_KEY|_ANON$|PUBLIC_KEY|SITE_KEY)/;
var SERVER_SECRET_REF_RE = /(SERVICE_ROLE|SB_SECRET|SUPABASE_SECRET)/;
var KNOWN_SECRET_VALUES = [
  { re: /^sk_live_[A-Za-z0-9]{10,}/, label: "a Stripe live secret key" },
  { re: /^sk_test_[A-Za-z0-9]{10,}/, label: "a Stripe test secret key" },
  { re: /^rk_live_[A-Za-z0-9]{10,}/, label: "a Stripe restricted key" },
  { re: /^sk-ant-[A-Za-z0-9_-]{10,}/, label: "an Anthropic API key" },
  { re: /^sk-(proj-)?[A-Za-z0-9_-]{20,}/, label: "an OpenAI API key" },
  { re: /^gh[pousr]_[A-Za-z0-9]{20,}/, label: "a GitHub token" },
  { re: /^xox[abposr]-[A-Za-z0-9-]{10,}/, label: "a Slack token" },
  { re: /^AKIA[0-9A-Z]{16}$/, label: "an AWS access key" },
  { re: /^postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/, label: "a database URL with a password" }
];
function decodeJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return void 0;
  try {
    const json = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const payload = JSON.parse(json);
    return typeof payload === "object" && payload ? payload : void 0;
  } catch {
    return void 0;
  }
}
function supabaseSecretKind(value) {
  if (/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(value)) return "a Supabase secret key (sb_secret_...)";
  const m = value.match(/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  if (m) {
    const info = decodeJwt(value);
    if (info?.role === "service_role") return "a Supabase service_role key (its JWT role claim is service_role)";
  }
  return void 0;
}
function isLocalDemoKey(value) {
  return decodeJwt(value)?.iss === "supabase-demo";
}
var DEMO_NOTE = " This is Supabase's well-known local development key, so it only works on your machine, but code or config that holds it will hold your real key in production.";
function isEnvFile(file) {
  return /^\.env(\..+)?$/.test(path2.basename(file));
}
function isCodeFile(file) {
  return CODE_EXTENSIONS.has(path2.extname(file));
}
function publicPrefix(name) {
  return PUBLIC_ENV_PREFIXES.find((p) => name.startsWith(p));
}
function stripEnvValue(raw) {
  let v = raw.trim();
  if (v.startsWith("#")) return "";
  if (v.startsWith('"') && v.includes('"', 1) || v.startsWith("'") && v.includes("'", 1)) {
    const q = v[0];
    v = v.slice(1, v.indexOf(q, 1));
  } else {
    v = v.replace(/\s+#.*$/, "");
  }
  return v.trim();
}
function isClientFile(file, content, hints) {
  if (/(^|\/)supabase\/functions\//.test(file)) return false;
  if (/(^|\/)(pages\/api|app\/api)\//.test(file)) return false;
  if (/\.(server|api)\.[jt]sx?$/.test(file) || /(^|\/)\+(page|layout)\.server\.[jt]s$|(^|\/)\+server\.[jt]s$/.test(file)) return false;
  if (/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*["']use client["']/.test(content)) return true;
  if (/\.(vue|svelte)$/.test(file)) return true;
  return hints.clientSourceDirs.some((dir) => file.startsWith(dir.endsWith("/") ? dir : `${dir}/`));
}
var SERVICE_KEY_FIX = "1. Rotate the key now in the Supabase dashboard (Project Settings > API keys); assume it is leaked.\n2. Put the new key in a server-only variable, e.g. SUPABASE_SERVICE_ROLE_KEY=... in .env.local (no NEXT_PUBLIC_/VITE_ prefix).\n3. Use it only in server code (route handlers, server actions, Edge Functions). In the browser use the anon/publishable key with RLS.";
function scanSecrets(file, content, hints, isGitignored) {
  const findings = [];
  const lines = content.split("\n");
  const env = isEnvFile(file);
  const code = isCodeFile(file);
  const sql = file.endsWith(".sql");
  if (!env && !code && !sql) return findings;
  const push = (line, ruleId, message, fix, severity = "high") => {
    const text = lines[line - 1] ?? "";
    findings.push({
      ruleId,
      severity,
      file,
      line,
      message,
      fix,
      anchor: `${ruleId}:${text.trim().replace(/\s+/g, " ")}`,
      ignoreRange: [Math.max(1, line - 1), line]
    });
  };
  if (env) {
    let holdsServerSecret = false;
    let firstSecretLine = 0;
    lines.forEach((text, i) => {
      const m = text.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) return;
      const name = m[1];
      const value = stripEnvValue(m[2]);
      const prefix = publicPrefix(name);
      const sbSecret = value ? supabaseSecretKind(value) : void 0;
      const known = value ? KNOWN_SECRET_VALUES.find((k) => k.re.test(value)) : void 0;
      if (prefix) {
        if (sbSecret) {
          const demo = isLocalDemoKey(value);
          push(i + 1, "service_role_key_exposed", `${name} holds ${sbSecret}, and ${prefix} variables are bundled into the browser JavaScript.${demo ? DEMO_NOTE : ""}`, SERVICE_KEY_FIX, demo ? "medium" : "high");
        } else if (known) {
          push(i + 1, "secret_in_public_env", `${name} holds ${known.label}, but ${prefix} variables are visible to every visitor of your site.`, `Rename it without the ${prefix} prefix (e.g. ${name.slice(prefix.length)}) and use it only in server code. Rotate the key, since it may already be public.`);
        } else if (SECRET_NAME_RE.test(name) && !SAFE_NAME_RE.test(name)) {
          push(i + 1, "secret_in_public_env", `${name} looks like a secret, but the ${prefix} prefix makes it visible to every visitor of your site.`, `Rename it to ${name.slice(prefix.length)} (no ${prefix} prefix) and read it only in server code.`);
        }
      } else if (sbSecret || known) {
        holdsServerSecret = true;
        firstSecretLine ||= i + 1;
      }
    });
    if (holdsServerSecret && !/\.example$|\.sample$|\.template$/.test(file) && isGitignored?.() === false) {
      push(firstSecretLine, "env_file_not_gitignored", `${path2.basename(file)} contains a secret key but is not listed in .gitignore, so it can be committed.`, `Add this line to .gitignore:
${path2.basename(file)}
If it was already committed, rotate the key.`, "medium");
    }
    return findings;
  }
  lines.forEach((text, i) => {
    for (const m of text.matchAll(JWT_RE)) {
      if (decodeJwt(m[0])?.role === "service_role") {
        const demo = isLocalDemoKey(m[0]);
        push(
          i + 1,
          "service_role_key_exposed",
          `A Supabase service_role key is hard-coded here (the JWT's role claim is service_role). Anyone with access to this ${sql ? "migration" : "code"} or your git history can bypass all RLS.${demo ? DEMO_NOTE : ""}`,
          sql ? `${SERVICE_KEY_FIX}
4. In SQL, read secrets from Supabase Vault instead: (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')` : SERVICE_KEY_FIX,
          demo ? "medium" : "high"
        );
      }
    }
    for (const _m of text.matchAll(SB_SECRET_RE)) {
      push(i + 1, "service_role_key_exposed", `A Supabase secret key (sb_secret_...) is hard-coded here. Anyone with access to this file or your git history can bypass all RLS.`, SERVICE_KEY_FIX);
    }
  });
  if (sql) return findings;
  const client = isClientFile(file, content, hints);
  const refRe = /(?:process\.env|import\.meta\.env)(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\])/g;
  lines.forEach((text, i) => {
    for (const m of text.matchAll(refRe)) {
      const name = m[1] ?? m[2];
      const prefix = publicPrefix(name);
      if (prefix && SECRET_NAME_RE.test(name) && !SAFE_NAME_RE.test(name)) {
        push(i + 1, "secret_in_public_env", `This code reads ${name}: the ${prefix} prefix means the value is bundled into the browser JavaScript${SERVER_SECRET_REF_RE.test(name) ? ", and a service role key bypasses all RLS" : ""}.`, `Rename the variable to ${name.slice(prefix.length)} (no ${prefix} prefix), read it only in server code, and rotate the key if it was ever deployed.`);
      } else if (!prefix && client && SERVER_SECRET_REF_RE.test(name)) {
        push(i + 1, "service_role_key_in_client", `Client-side code reads ${name}. It is undefined in the browser, and adding a public prefix to "fix" that would publish a key that bypasses RLS.`, `Move this privileged call into server code (a route handler, server action or Edge Function) and call that from the browser.
In the browser, create the client with the anon/publishable key and rely on RLS policies.`, "medium");
      }
    }
  });
  return findings;
}

// src/project.ts
var SKIP_DIRS = /* @__PURE__ */ new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".output",
  ".svelte-kit",
  ".vercel",
  ".turbo",
  ".cache",
  "coverage",
  "out",
  "vendor",
  ".expo",
  "ios",
  "android",
  ".venv",
  "venv",
  "__pycache__"
]);
var MAX_FILE_BYTES = 512 * 1024;
function toPosix(p) {
  return p.split(path3.sep).join("/");
}
function apiSection(supabaseRoot) {
  const file = path3.join(supabaseRoot, "supabase", "config.toml");
  if (!fs2.existsSync(file)) return void 0;
  const toml = fs2.readFileSync(file, "utf8");
  return toml.match(/^\[api\]\s*$([\s\S]*?)(?=^\[|$(?![\s\S]))/m)?.[1];
}
function readApiDisabled(supabaseRoot) {
  return /^\s*enabled\s*=\s*false\b/m.test(apiSection(supabaseRoot) ?? "");
}
function readExposedSchemas(supabaseRoot) {
  const m = apiSection(supabaseRoot)?.match(/^\s*schemas\s*=\s*\[([^\]]*)\]/m);
  if (!m) return ["public"];
  const schemas = [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]).filter((s) => s !== "graphql_public");
  return schemas.length ? schemas : ["public"];
}
function findSupabaseRoot(dir, stopAt) {
  let d = path3.resolve(dir);
  const stop = path3.resolve(stopAt);
  for (; ; ) {
    if (fs2.existsSync(path3.join(d, "supabase")) && fs2.statSync(path3.join(d, "supabase")).isDirectory()) return d;
    if (d === stop || path3.dirname(d) === d) return void 0;
    d = path3.dirname(d);
  }
}
function nestedSupabaseRoots(root, maxDepth = 3, maxDirs = 2e3) {
  const out = [];
  let seen = 0;
  const visit = (dir, depth) => {
    if (++seen > maxDirs) return;
    let entries = [];
    try {
      entries = fs2.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const sub = entries.filter((e) => e.isDirectory()).map((e) => e.name);
    if (sub.includes("supabase")) out.push(dir);
    if (depth >= maxDepth) return;
    for (const name of sub) {
      if (SKIP_DIRS.has(name) || name.startsWith(".") || name === "supabase") continue;
      visit(path3.join(dir, name), depth + 1);
    }
  };
  visit(path3.resolve(root), 0);
  return out;
}
function listDir(dir) {
  try {
    return fs2.readdirSync(dir);
  } catch {
    return [];
  }
}
function migrationFiles(supabaseRoot) {
  const dir = path3.join(supabaseRoot, "supabase", "migrations");
  return listDir(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => path3.join(dir, f));
}
function groupSqlFiles(sqlFiles) {
  const groups = [];
  const byMigrationsDir = /* @__PURE__ */ new Map();
  for (const abs of sqlFiles) {
    const posix = toPosix(abs);
    const mig = posix.match(/^(.*)\/supabase\/migrations\/[^/]+\.sql$/);
    if (mig) {
      const root = mig[1];
      let g = byMigrationsDir.get(root);
      if (!g) {
        g = { files: [], supabaseRoot: path3.resolve(root) };
        byMigrationsDir.set(root, g);
        groups.push(g);
      }
      g.files.push({ abs, kind: "migration" });
      continue;
    }
    const isSeed = /(^|\/)seed[^/]*\.sql$/.test(posix) || /\/supabase\/seeds?\//.test(posix);
    const sbRoot = posix.match(/^(.*)\/supabase\//)?.[1];
    groups.push({ files: [{ abs, kind: isSeed ? "seed" : "migration" }], supabaseRoot: sbRoot ? path3.resolve(sbRoot) : void 0 });
  }
  for (const g of groups) g.files.sort((a, b) => path3.basename(a.abs).localeCompare(path3.basename(b.abs)));
  return groups;
}
function gitFiles(root) {
  const r = (0, import_node_child_process.spawnSync)("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || r.error) return void 0;
  return r.stdout.split("\0").filter(Boolean).map((f) => path3.join(root, f));
}
function walkFiles(root, maxDepth = 12) {
  const out = [];
  const visit = (d, depth) => {
    if (depth > maxDepth) return;
    for (const name of listDir(d)) {
      if (SKIP_DIRS.has(name)) continue;
      const abs = path3.join(d, name);
      let st;
      try {
        st = fs2.lstatSync(abs);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) visit(abs, depth + 1);
      else out.push(abs);
    }
  };
  visit(root, 0);
  return out;
}
function envFiles(root) {
  return walkFiles(root, 4).filter((f) => isEnvFile(f));
}
function discoverFiles(targets, cwd) {
  const all = /* @__PURE__ */ new Set();
  for (const t of targets) {
    const abs = path3.resolve(cwd, t);
    if (!fs2.existsSync(abs)) continue;
    if (fs2.statSync(abs).isFile()) {
      all.add(abs);
      continue;
    }
    const listed = gitFiles(abs) ?? walkFiles(abs);
    for (const f of listed) {
      if (toPosix(path3.relative(abs, f)).split("/").some((seg) => SKIP_DIRS.has(seg))) continue;
      all.add(f);
    }
    for (const f of envFiles(abs)) all.add(f);
  }
  const sqlFiles = [];
  const otherFiles = [];
  for (const f of [...all].sort()) {
    let size = 0;
    try {
      size = fs2.statSync(f).size;
    } catch {
      continue;
    }
    if (size > MAX_FILE_BYTES) continue;
    if (f.endsWith(".sql")) sqlFiles.push(f);
    else if (isEnvFile(f) || isCodeFile(f) && !/\.min\.[cm]?js$/.test(f)) otherFiles.push(f);
  }
  return { sqlFiles, otherFiles };
}
function isSupabaseProject(root) {
  if (fs2.existsSync(path3.join(root, "supabase"))) return true;
  const pkg = path3.join(root, "package.json");
  if (fs2.existsSync(pkg)) {
    try {
      const json = JSON.parse(fs2.readFileSync(pkg, "utf8"));
      const deps = { ...json.dependencies, ...json.devDependencies };
      return Object.keys(deps).some((d) => d.startsWith("@supabase/"));
    } catch {
      return false;
    }
  }
  return false;
}
function projectHints(root, cwd) {
  const clientSourceDirs = [];
  const candidates = [root, ...listDir(root).map((d) => path3.join(root, d)), ...listDir(path3.join(root, "apps")).map((d) => path3.join(root, "apps", d))];
  for (const dir of candidates) {
    const pkgFile = path3.join(dir, "package.json");
    if (!fs2.existsSync(pkgFile)) continue;
    let deps = {};
    try {
      const json = JSON.parse(fs2.readFileSync(pkgFile, "utf8"));
      deps = { ...json.dependencies, ...json.devDependencies };
    } catch {
      continue;
    }
    const spa = "vite" in deps || "react-scripts" in deps || "expo" in deps;
    const ssr = "next" in deps || "@sveltejs/kit" in deps || "nuxt" in deps || "astro" in deps || "@remix-run/node" in deps;
    if (spa && !ssr) {
      const rel2 = toPosix(path3.relative(cwd, path3.join(dir, "src")));
      clientSourceDirs.push(rel2 === "" ? "src" : rel2);
    }
  }
  return { clientSourceDirs };
}
function isGitIgnored(absFile) {
  const r = (0, import_node_child_process.spawnSync)("git", ["check-ignore", "-q", absFile], { cwd: path3.dirname(absFile) });
  if (r.error) return void 0;
  if (r.status === 0) return true;
  if (r.status === 1) return false;
  return void 0;
}

// src/rules/catalog.ts
var RULES = [
  {
    id: "rls_disabled_in_public",
    title: "Table in an API-exposed schema without Row Level Security",
    severity: "high",
    category: "access-control",
    splinter: "0013_rls_disabled_in_public",
    why: "Supabase serves every table in the public schema over its REST API, and the anon key that unlocks that API is shipped inside your website, so without RLS anyone can read, change, or delete every row.",
    details: "Row Level Security (RLS) is the switch that makes Postgres check a policy for every row a user tries to read or write. In Supabase, tables in the `public` schema (and any other schema listed under `[api] schemas` in `supabase/config.toml`) are reachable from the browser. With RLS off, the only thing between the internet and your data is the anon key, which is public by design. Enable RLS in the same migration that creates the table, then add policies that describe who may do what."
  },
  {
    id: "policy_exists_rls_disabled",
    title: "Policies were written but RLS is not enabled",
    severity: "high",
    category: "access-control",
    splinter: "0007_policy_exists_rls_disabled",
    why: "Policies do nothing until RLS is enabled on the table, so the rules you wrote are silently ignored and the table is wide open.",
    details: "`CREATE POLICY` only describes rules; `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` turns them on. This is an easy mistake because everything looks right when you read the migration."
  },
  {
    id: "rls_enabled_no_policy",
    title: "RLS is enabled but the table has no policies",
    severity: "low",
    category: "access-control",
    splinter: "0008_rls_enabled_no_policy",
    why: 'This is safe (nobody can use the table through the API), but your app will see empty results, and the tempting "fix" of disabling RLS would expose the table.',
    details: "With RLS on and no policies, every API request is denied. That is correct for tables only your server touches with the service role. If your app needs the data, add a policy instead of disabling RLS."
  },
  {
    id: "rls_policy_always_true",
    title: "Policy that allows everything (USING (true) / WITH CHECK (true))",
    severity: "high",
    severityNote: "high for UPDATE/DELETE/ALL; medium for INSERT, and for SELECT on tables with personal-looking columns (email, phone, ...); low for other SELECT policies (public read is often intentional).",
    category: "access-control",
    splinter: "0024_rls_policy_always_true",
    why: "A policy whose condition is always true gives every user (and for `anon`/default roles, every visitor) the same power over every row, which is the same as having no RLS.",
    details: '`USING (true)` means "this policy matches every row". For SELECT that can be intentional (a public blog). For UPDATE, DELETE or ALL it lets any visitor or any signed-up user modify or delete everyone\'s data. A permissive policy without a USING clause behaves the same way. Remember that anyone can sign up, so `TO authenticated` does not make a true-policy safe.'
  },
  {
    id: "rls_policy_missing_owner_check",
    title: "Write policy that never checks who the user is",
    severity: "medium",
    category: "access-control",
    why: "The policy only checks that someone is logged in (or nothing about the user at all), so any signed-up user can change or delete rows that belong to other people.",
    details: "Policies for UPDATE, DELETE and ALL should compare the row's owner to the current user, for example `(select auth.uid()) = user_id`. Checks like `auth.role() = 'authenticated'` or `auth.uid() is not null` only prove the user is signed in, and anyone can sign up. This is reported as medium because team-shared tables sometimes do this on purpose."
  },
  {
    id: "rls_references_user_metadata",
    title: "Policy trusts user_metadata",
    severity: "high",
    category: "access-control",
    splinter: "0015_rls_references_user_metadata",
    why: "Users can edit their own user_metadata from the browser, so a policy that reads it (for example to check a role) can be bypassed by anyone.",
    details: "`auth.jwt() -> 'user_metadata'` and `auth.users.raw_user_meta_data` are writable by the user through `supabase.auth.updateUser()`. Store roles and permissions in `app_metadata` (only the server can change it) or in your own table protected by RLS."
  },
  {
    id: "security_definer_view",
    title: "View in an exposed schema that bypasses RLS",
    severity: "high",
    severityNote: "high when the view reads a table protected by RLS; medium otherwise.",
    category: "access-control",
    splinter: "0010_security_definer_view",
    why: "Views run with the permissions of their owner (usually an admin), so a view in the public schema can hand every row of an RLS-protected table to any visitor.",
    details: "Since Postgres 15 you can create views with `WITH (security_invoker = true)` so they respect the RLS policies of the person querying them. Without it, the view ignores RLS on the tables it reads."
  },
  {
    id: "auth_users_exposed",
    title: "View exposes auth.users to the API",
    severity: "high",
    category: "access-control",
    splinter: "0002_auth_users_exposed",
    why: "auth.users holds every user's email, phone and login metadata, and a view over it in the public schema publishes that list to anyone with your anon key.",
    details: "Keep `auth.users` private. If your app needs public profile data, create a `public.profiles` table with only the columns you want to share, enable RLS on it, and fill it with a trigger."
  },
  {
    id: "function_search_path_mutable",
    title: "SECURITY DEFINER function without a fixed search_path",
    severity: "medium",
    severityNote: "Medium like Supabase's Security Advisor (WARN): it is a hardening gap that needs another mistake to exploit, so hooks warn instead of blocking.",
    category: "functions",
    splinter: "0011_function_search_path_mutable",
    why: "A SECURITY DEFINER function runs with its owner's (admin) rights, and without a fixed search_path a caller can trick it into running their own look-alike tables or functions with those rights.",
    details: "Add `set search_path = ''` to the function definition and write fully qualified names inside it (`public.profiles`, `auth.uid()`). Supabase's Security Advisor flags every function with a mutable search_path as a warning; this checker only reports SECURITY DEFINER functions, where a hijack runs with admin rights."
  },
  {
    id: "dynamic_sql_injection",
    title: "Dynamic SQL executes caller input",
    severity: "high",
    severityNote: "high when a text argument clearly reaches EXECUTE in an API-exposed schema, including through a dangerous helper in the same project; medium when the source or schema exposure is uncertain. For overloaded helpers, every matching function must execute unsafe input for a high finding. An unqualified call with SET search_path FROM CURRENT or TO DEFAULT is at most medium.",
    category: "functions",
    why: "This function runs caller-controlled text as SQL, so input can read rows the caller should not see or change data.",
    details: "PL/pgSQL can build a SQL string and run it with EXECUTE, RETURN QUERY EXECUTE, or OPEN ... FOR EXECUTE. Values must be passed separately with USING. Table and column names must be quoted with format %I, or better, chosen from fixed allowed strings. Concatenating text arguments, or using format %s for them, lets the caller change the SQL itself."
  },
  {
    id: "drop_table",
    title: "DROP TABLE",
    severity: "high",
    category: "destructive",
    why: "Dropping a table deletes all of its rows permanently, and an already-deployed app that still uses the table will start failing.",
    details: "Migrations run against your real (production) database. If the table really must go, back it up first and get explicit confirmation. A safer pattern is to rename it, ship the app change, and drop it later."
  },
  {
    id: "drop_column",
    title: "DROP COLUMN",
    severity: "high",
    category: "destructive",
    why: "Dropping a column permanently deletes that data for every row, and code that still reads the column breaks immediately.",
    details: "Remove all uses of the column from your app first, deploy, and only then drop it in a later migration. Renaming it first (`..._deprecated`) is an easy, reversible step."
  },
  {
    id: "drop_schema",
    title: "DROP SCHEMA / DROP DATABASE",
    severity: "high",
    category: "destructive",
    why: "Dropping a schema or database deletes every table, function and row inside it in one statement.",
    details: "This is almost never what an app migration should do. If you are resetting a local database, use `supabase db reset` locally instead."
  },
  {
    id: "truncate",
    title: "TRUNCATE",
    severity: "high",
    category: "destructive",
    why: "TRUNCATE instantly deletes every row in the table and cannot be undone without a backup.",
    details: "If you need to remove test data, delete only the rows you mean with a WHERE clause, or do it in `supabase/seed.sql` for local development."
  },
  {
    id: "delete_without_where",
    title: "DELETE without WHERE",
    severity: "high",
    category: "destructive",
    why: "A DELETE with no WHERE clause removes every row in the table.",
    details: "Add a WHERE clause that selects exactly the rows you mean. If you truly want an empty table, back it up and get explicit confirmation first."
  },
  {
    id: "update_without_where",
    title: "UPDATE without WHERE",
    severity: "medium",
    severityNote: "high when run directly against a database (psql or MCP); medium inside migration files, where backfills are common.",
    category: "destructive",
    why: "An UPDATE with no WHERE clause overwrites the column in every row, and the old values are gone.",
    details: "For backfills of a new column, `where new_column is null` makes the statement safe to re-run. For anything else, add a WHERE clause that selects exactly the rows you mean."
  },
  {
    id: "service_role_key_exposed",
    title: "Supabase service_role / secret key exposed",
    severity: "high",
    category: "secrets",
    why: "The service_role (or sb_secret_) key skips every RLS policy, so anyone who sees it can read, change and delete all of your data.",
    details: "The checker decodes Supabase JWT keys and only reports keys whose `role` claim is `service_role` (or new-style `sb_secret_...` keys). The anon key (`role: anon`) and `sb_publishable_...` keys are meant to be public and are never reported. Keep the secret key in server-only environment variables and rotate it in the Supabase dashboard if it was ever committed or shipped to a browser."
  },
  {
    id: "secret_in_public_env",
    title: "Secret stored in a browser-exposed environment variable",
    severity: "high",
    category: "secrets",
    why: "Variables starting with NEXT_PUBLIC_, VITE_, EXPO_PUBLIC_, PUBLIC_ or REACT_APP_ are copied into the JavaScript sent to every visitor, so a secret stored there is public.",
    details: "Rename the variable without the public prefix (for example `SUPABASE_SERVICE_ROLE_KEY`) and only read it in server code: API routes, server actions, or Supabase Edge Functions."
  },
  {
    id: "service_role_key_in_client",
    title: "Client-side code reads a server-only secret",
    severity: "medium",
    category: "secrets",
    why: 'Browser code cannot safely hold a secret key; this usually leads to someone "fixing" it by adding a NEXT_PUBLIC_/VITE_ prefix, which publishes the key.',
    details: "Move the privileged call to the server (a route handler, server action or Edge Function) and call that from the browser. Use the anon/publishable key in the browser together with RLS."
  },
  {
    id: "env_file_not_gitignored",
    title: "Env file with secrets is not gitignored",
    severity: "medium",
    category: "secrets",
    why: "An env file holding a secret key that is not in .gitignore will end up in your git history, where it stays even after you delete it.",
    details: "Add the file to `.gitignore` (for example `.env*.local` or `.env`). If it was already committed, rotate the key."
  },
  {
    id: "remote_db_reset",
    title: "Resetting the linked (remote) database",
    severity: "high",
    category: "commands",
    why: "`supabase db reset --linked` (or `--db-url`) deletes every table and row in your hosted database and rebuilds it from migrations.",
    details: "Agent hooks block this command. If the user really wants a remote reset, they should run it themselves after taking a backup. Local resets (`supabase db reset` without flags) are allowed."
  },
  {
    id: "unsafe_db_push",
    title: "Pushing migrations with high-severity problems",
    severity: "high",
    category: "commands",
    why: "`supabase db push` applies your migrations to the live database, so a missing RLS or a destructive statement goes straight to production.",
    details: "Agent hooks run the checker over `supabase/migrations` before `supabase db push` and block the push while high-severity findings remain. `--dry-run` is always allowed."
  },
  {
    id: "migration_file_deleted",
    title: "Deleting a migration file",
    severity: "medium",
    category: "commands",
    why: "If that migration already ran on your database, deleting the file makes your project history disagree with the real database, and later pushes or resets can break.",
    details: "To undo a change that is already applied, write a new migration that reverses it. Deleting a migration that was never applied is fine; the hook asks for confirmation."
  },
  {
    id: "sql_parse_error",
    title: "SQL could not be parsed",
    severity: "low",
    category: "parser",
    why: "The checker could not read this statement, so it was not checked.",
    details: "The file is parsed with the real PostgreSQL parser (libpg_query). If the SQL is valid Postgres but still fails, please open an issue."
  }
];
var RULES_BY_ID = new Map(RULES.map((r) => [r.id, r]));
function ruleInfo(id) {
  const info = RULES_BY_ID.get(id);
  if (!info) throw new Error(`Unknown rule: ${id}`);
  return info;
}

// src/sql/ast.ts
function strVal(node) {
  if (node == null) return void 0;
  if (typeof node === "string") return node;
  if (node.String) return node.String.sval;
  if (node.sval !== void 0) return node.sval;
  return void 0;
}
function nameList(list) {
  return (list ?? []).map((n) => strVal(n) ?? "").filter((s) => s !== "");
}
function rangeVarName(rv, defaultSchema = "public") {
  return { schema: rv?.schemaname ?? defaultSchema, name: rv?.relname ?? "" };
}
function listToName(items, defaultSchema = "public") {
  if (items.length >= 2) return { schema: items[items.length - 2], name: items[items.length - 1] };
  return { schema: defaultSchema, name: items[0] ?? "" };
}
function key(q) {
  return `${q.schema}.${q.name}`;
}
function display(q) {
  return `${ident(q.schema)}.${ident(q.name)}`;
}
function ident(s) {
  return /^[a-z_][a-z0-9_$]*$/.test(s) ? s : `"${s.replace(/"/g, '""')}"`;
}
function walk(node, visit) {
  if (node == null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (visit(k, v) === false) continue;
    walk(v, visit);
  }
}
function collectRangeVars(node) {
  const out = [];
  walk(node, (k, v) => {
    if (k === "RangeVar") out.push(rangeVarName(v));
  });
  return out;
}
function roleNames(roles) {
  if (!roles || roles.length === 0) return ["public"];
  return roles.map((r) => {
    const spec = r.RoleSpec ?? r;
    if (spec.roletype === "ROLESPEC_PUBLIC") return "public";
    if (spec.roletype === "ROLESPEC_CURRENT_USER") return "current_user";
    if (spec.roletype === "ROLESPEC_SESSION_USER") return "session_user";
    return spec.rolename ?? "";
  });
}
function funcName(fc) {
  return nameList(fc?.funcname).join(".");
}
function unwrapSelectAuthCall(node) {
  if (node?.FuncCall) return funcName(node.FuncCall);
  const sub = node?.SubLink?.subselect?.SelectStmt;
  if (sub?.targetList?.length === 1 && !sub.fromClause) {
    const val = sub.targetList[0]?.ResTarget?.val;
    if (val?.FuncCall) return funcName(val.FuncCall);
  }
  if (node?.TypeCast) return unwrapSelectAuthCall(node.TypeCast.arg);
  return void 0;
}
function constValue(node) {
  const c = node?.A_Const ?? node?.TypeCast?.arg?.A_Const;
  if (!c) return void 0;
  if (c.isnull) return "null";
  if (c.boolval) return String(c.boolval.boolval ?? false);
  if (c.ival) return String(c.ival.ival ?? 0);
  if (c.sval) return `'${c.sval.sval ?? ""}'`;
  if (c.fval) return c.fval.fval;
  return void 0;
}
function isTrueConst(node) {
  const c = node?.A_Const ?? node?.TypeCast?.arg?.A_Const;
  if (!c) return false;
  if (c.boolval) return c.boolval.boolval === true;
  if (c.sval && node?.TypeCast) return /^(true|t|yes|on|1)$/i.test(c.sval.sval ?? "");
  return false;
}
function isTautology(node) {
  if (node == null) return false;
  if (isTrueConst(node)) return true;
  const e = node.A_Expr;
  if (e && e.kind === "AEXPR_OP" && nameList(e.name).join() === "=") {
    const l = constValue(e.lexpr);
    const r = constValue(e.rexpr);
    if (l !== void 0 && l !== "null" && l === r) return true;
  }
  const b = node.BoolExpr;
  if (b) {
    if (b.boolop === "OR_EXPR") return (b.args ?? []).some(isTautology);
    if (b.boolop === "AND_EXPR") return (b.args ?? []).every(isTautology);
  }
  return false;
}
var NON_IDENTITY_FUNCS = /* @__PURE__ */ new Set([
  "lower",
  "upper",
  "length",
  "char_length",
  "now",
  "trim",
  "btrim",
  "ltrim",
  "rtrim",
  "substring",
  "substr",
  "concat",
  "date_trunc",
  "to_char",
  "abs",
  "greatest",
  "least",
  "nullif",
  "coalesce",
  "array_length",
  "cardinality",
  "left",
  "right",
  "replace",
  "storage.filename",
  "storage.extension",
  "storage.foldername",
  "pg_catalog.now",
  "current_date",
  "current_timestamp"
]);
var IDENTITY_SQL_FUNCS = /* @__PURE__ */ new Set([
  "SVFOP_CURRENT_USER",
  "SVFOP_SESSION_USER",
  "SVFOP_CURRENT_ROLE",
  "SVFOP_USER"
]);
function isLoginOnlyPredicate(node) {
  const nt = node?.NullTest;
  if (nt && nt.nulltesttype === "IS_NOT_NULL") {
    const f = unwrapSelectAuthCall(nt.arg);
    return f === "auth.uid" || f === "auth.jwt" || f === "auth.email";
  }
  const e = node?.A_Expr;
  if (e && e.kind === "AEXPR_OP" && nameList(e.name).join() === "=") {
    const lf = unwrapSelectAuthCall(e.lexpr);
    const rf = unwrapSelectAuthCall(e.rexpr);
    const lv = constValue(e.lexpr);
    const rv = constValue(e.rexpr);
    if (lf === "auth.role" && rv === "'authenticated'" || rf === "auth.role" && lv === "'authenticated'") return true;
  }
  return false;
}
function classifyIdentity(node) {
  if (node == null) return "none";
  let identity = false;
  let loginOnly = false;
  const visitNode = (n) => {
    if (n == null || typeof n !== "object" || identity) return;
    if (Array.isArray(n)) {
      n.forEach(visitNode);
      return;
    }
    if (isLoginOnlyPredicate(n)) {
      loginOnly = true;
      return;
    }
    if (n.FuncCall) {
      const name = funcName(n.FuncCall);
      if (!NON_IDENTITY_FUNCS.has(name)) {
        identity = true;
        return;
      }
    }
    if (n.SQLValueFunction && IDENTITY_SQL_FUNCS.has(n.SQLValueFunction.op)) {
      identity = true;
      return;
    }
    for (const v of Object.values(n)) visitNode(v);
  };
  visitNode(node);
  if (identity) return "identity";
  return loginOnly ? "login-only" : "none";
}
function referencesUserMetadata(node) {
  let found = false;
  walk(node, (k, v) => {
    if (found) return false;
    if ((k === "sval" || k === "String") && typeof v === "string" && /^(raw_)?user_meta_?data$/.test(v)) found = true;
    if (k === "String" && v && typeof v.sval === "string" && /^(raw_user_meta_data|user_metadata)$/.test(v.sval)) found = true;
  });
  return found;
}
function defElems(list) {
  return (list ?? []).map((o) => o.DefElem ?? o).map((d) => ({ name: d.defname, arg: d.arg }));
}
function boolOption(arg) {
  if (arg == null) return true;
  if (arg.Boolean) return arg.Boolean.boolval === true;
  if (arg.Integer) return (arg.Integer.ival ?? 0) !== 0;
  const s = strVal(arg) ?? arg?.A_Const?.sval?.sval;
  if (typeof s === "string") return /^(true|on|yes|1)$/i.test(s);
  return false;
}

// src/sql/dynamic-sql.ts
var import_libpg_query = __toESM(require_wasm());
var SAFE = { risk: "safe", sources: /* @__PURE__ */ new Set() };
var UNKNOWN = { risk: "unknown", sources: /* @__PURE__ */ new Set() };
var RISK_RANK = { safe: 0, unknown: 1, unsafe: 2 };
var SAFE_TYPE = /* @__PURE__ */ new Set([
  "int2",
  "int4",
  "int8",
  "smallint",
  "integer",
  "bigint",
  "serial",
  "smallserial",
  "bigserial",
  "serial2",
  "serial4",
  "serial8",
  "numeric",
  "decimal",
  "real",
  "float4",
  "float8",
  "double precision",
  "money",
  "bool",
  "boolean",
  "uuid",
  "date",
  "time",
  "timetz",
  "timestamp",
  "timestamptz",
  "timestamp without time zone",
  "timestamp with time zone",
  "time without time zone",
  "time with time zone",
  "interval"
]);
var TEXT_TYPE = /* @__PURE__ */ new Set(["text", "varchar", "bpchar", "char", "character", "character varying", "name"]);
var COPY_FUNCS = /* @__PURE__ */ new Set([
  "lower",
  "upper",
  "trim",
  "btrim",
  "ltrim",
  "rtrim",
  "substr",
  "substring",
  "left",
  "right",
  "replace",
  "regexp_replace",
  "translate",
  "split_part",
  "reverse",
  "repeat",
  "lpad",
  "rpad",
  "concat",
  "concat_ws",
  "array_to_string",
  "to_char"
]);
var SAFE_NO_ARG_FUNCS = /* @__PURE__ */ new Set([
  "now",
  "version",
  "current_setting",
  "auth.uid",
  "auth.role",
  "auth.email",
  "auth.jwt",
  "pg_catalog.now",
  "pg_catalog.version",
  "txid_current",
  "gen_random_uuid",
  "uuid_generate_v4"
]);
var activeFunctions = /* @__PURE__ */ new Map();
var activeSqlSearchPath;
var evaluatingSqlFunctions = /* @__PURE__ */ new Set();
function cloneValue(v) {
  return { risk: v.risk, sources: new Set(v.sources) };
}
function combine(...values) {
  let risk = "safe";
  const sources = /* @__PURE__ */ new Set();
  for (const v of values) {
    if (RISK_RANK[v.risk] > RISK_RANK[risk]) risk = v.risk;
    for (const s of v.sources) sources.add(s);
  }
  return { risk, sources };
}
function capUnknown(v) {
  return v.risk === "unsafe" ? { risk: "unknown", sources: new Set(v.sources) } : cloneValue(v);
}
function copyEnv(env) {
  const out = /* @__PURE__ */ new Map();
  for (const [k, v] of env) out.set(k, { ...cloneValue(v), typeName: v.typeName });
  return out;
}
function normalizedType(typeName) {
  return (typeName ?? "").toLowerCase().replace(/\s+/g, " ").replace(/\(.*\)/, "").replace(/\[\]$/, "").replace(/^pg_catalog\./, "").trim();
}
function typeNameFromTypeName(node) {
  return nameList(node?.names).join(".") || node?.typname || "";
}
function isSafeType(typeName) {
  return SAFE_TYPE.has(normalizedType(typeName));
}
function isTextType(typeName) {
  return TEXT_TYPE.has(normalizedType(typeName));
}
function variant(node) {
  if (!node || typeof node !== "object") return ["", void 0];
  const k = Object.keys(node)[0] ?? "";
  return [k, node[k]];
}
function constString(node) {
  const [k, v] = variant(node);
  if (k === "A_Const" && v?.sval) return v.sval.sval ?? "";
  return void 0;
}
function constSqlString(node) {
  if (!node || typeof node !== "object") return void 0;
  const [kind, n] = variant(node);
  if (kind === "A_Const") return n?.sval ? n.sval.sval ?? "" : void 0;
  if (kind === "CollateClause") return constSqlString(n?.arg);
  if (kind === "TypeCast") {
    const typeName = n?.typeName;
    if (typeName?.typmods?.length || typeName?.arrayBounds?.length || (typeName?.typemod ?? -1) >= 0) return void 0;
    const castType = normalizedType(typeNameFromTypeName(typeName));
    return ["text", "varchar", "character varying"].includes(castType) ? constSqlString(n?.arg) : void 0;
  }
  if (kind === "A_Expr") {
    const op = nameList(n.name).join(".").toLowerCase();
    if (op !== "||" && !op.endsWith(".||")) return void 0;
    const left = constSqlString(n.lexpr);
    const right = constSqlString(n.rexpr);
    return left !== void 0 && right !== void 0 ? left + right : void 0;
  }
  if (kind === "FuncCall") {
    const base = nameList(n.funcname).map((x) => x.toLowerCase()).pop() ?? "";
    if (base !== "concat" && base !== "concat_ws") return void 0;
    const parts = (n.args ?? []).map((a) => constSqlString(a));
    if (parts.some((x) => x === void 0)) return void 0;
    return base === "concat" ? parts.join("") : parts.slice(1).join(parts[0] ?? "");
  }
  return void 0;
}
function columnName(node) {
  const fields = node?.fields ?? [];
  const last = fields[fields.length - 1];
  return strVal(last)?.toLowerCase();
}
function initialParamValue(p) {
  const sources = /* @__PURE__ */ new Set([p.name]);
  if (p.textLike) return { risk: "unsafe", sources };
  if (p.safeType) return { risk: "safe", sources };
  return { risk: "unknown", sources };
}
function lookupVar(name, env) {
  if (!name) return UNKNOWN;
  const v = env.get(name.toLowerCase());
  return v ? cloneValue(v) : UNKNOWN;
}
function evalFormat(args, env, evalNode2) {
  const fmt = constSqlString(args[0]);
  if (fmt === void 0) return combine(...args.map((a) => evalNode2(a, env)), UNKNOWN);
  let out = SAFE;
  let next = 1;
  let i = 0;
  while (i < fmt.length) {
    if (fmt[i] !== "%") {
      i++;
      continue;
    }
    if (fmt[i + 1] === "%") {
      i += 2;
      continue;
    }
    const m = fmt.slice(i).match(/^%(\d+\$)?(-)?(?:(\*)(\d+\$)?|([1-9]\d*))?([sIL])/);
    if (!m) {
      i++;
      continue;
    }
    const consume = (position) => {
      const index = position ?? next;
      const arg2 = args[index];
      next = index + 1;
      return arg2;
    };
    if (m[3]) consume(m[4] ? Number.parseInt(m[4], 10) : void 0);
    const arg = consume(m[1] ? Number.parseInt(m[1], 10) : void 0);
    if (arg) {
      if (m[6] === "s") out = combine(out, evalNode2(arg, env));
    }
    i += m[0].length;
  }
  return out;
}
function inferredType(node, env) {
  const [kind, n] = variant(node);
  if (kind === "TypeCast") return normalizedType(typeNameFromTypeName(n?.typeName));
  if (kind === "CollateClause") return inferredType(n?.arg, env);
  if (kind === "ParamRef") return normalizedType(env.get(`$${n?.number}`)?.typeName);
  if (kind === "ColumnRef") {
    const fields = nameList(n?.fields).map((x) => x.toLowerCase());
    const name = fields.length > 1 ? fields.join(".") : columnName(n);
    return normalizedType(name ? env.get(name)?.typeName : void 0);
  }
  if (kind === "CoalesceExpr") return inferredType((n?.args ?? [])[0], env);
  if (kind === "A_Const") {
    if (n?.ival) return "int4";
    if (n?.fval) return "numeric";
    if (n?.boolval) return "bool";
  }
  return "";
}
function typeFamily(typeName) {
  const t = normalizedType(typeName);
  if (["int2", "int4", "int8", "smallint", "integer", "bigint", "serial", "smallserial", "bigserial", "serial2", "serial4", "serial8"].includes(t)) return "integer";
  if (["numeric", "decimal", "real", "float4", "float8", "double precision", "money"].includes(t)) return "numeric";
  if (TEXT_TYPE.has(t)) return "text";
  return t;
}
function compatibleType(actual, expected) {
  if (!actual || !expected) return true;
  const a = normalizedType(actual);
  const e = normalizedType(expected);
  if (a === e || typeFamily(a) === typeFamily(e)) return true;
  return typeFamily(a) === "integer" && typeFamily(e) === "numeric";
}
function argumentTypeScore(actual, expected) {
  if (!compatibleType(actual, expected)) return -1;
  if (!actual || !expected) return 1;
  if (normalizedType(actual) === normalizedType(expected)) return 3;
  return 2;
}
function bestOverloads(defs, args, env) {
  const sameArity = (defs ?? []).filter((def) => {
    const required = def.params.filter((p) => !p.hasDefault).length;
    return args.length >= required && args.length <= def.params.length;
  });
  if (sameArity.length === 0) return [];
  const scored = sameArity.map((def) => {
    let score = 0;
    for (let i = 0; i < args.length; i++) {
      const part = argumentTypeScore(inferredType(args[i], env), def.params[i]?.typeName ?? "");
      if (part < 0) return { def, score: -1 };
      score += part;
    }
    return { def, score };
  }).filter((entry) => entry.score >= 0);
  const best = Math.max(...scored.map((entry) => entry.score), -1);
  return scored.filter((entry) => entry.score === best).map((entry) => entry.def);
}
function resolveFunctions(parts, args, env, searchPath) {
  if (!parts.length) return [];
  const name = parts[parts.length - 1];
  const inSchema = (schema) => bestOverloads(activeFunctions.get(`${schema}.${name}`), args, env);
  if (parts.length >= 2) return inSchema(parts[parts.length - 2]);
  if (Array.isArray(searchPath)) {
    const visible = /* @__PURE__ */ new Map();
    for (const schema of searchPath) {
      if (!schema || schema === "$user") continue;
      for (const def of activeFunctions.get(`${schema}.${name}`) ?? []) {
        const signature = def.params.map((p) => p.signatureType).join(",");
        if (!visible.has(signature)) visible.set(signature, def);
      }
    }
    return bestOverloads([...visible.values()], args, env);
  }
  if (searchPath === void 0) {
    const publicMatches = inSchema("public");
    if (publicMatches.length) return publicMatches;
  }
  const matches = [];
  for (const [k, defs] of activeFunctions) {
    if (k.endsWith(`.${name}`)) matches.push(...bestOverloads(defs, args, env));
  }
  return matches;
}
function sqlFunctionLookup(parts, args, env) {
  if (parts.length === 1 && activeSqlSearchPath === "dynamic") return void 0;
  const matches = resolveFunctions(parts, args, env, activeSqlSearchPath);
  return matches.length === 1 ? matches[0].sql : void 0;
}
function evalSqlFunction(def, args, env) {
  const argValues = args.map((a) => evalNode(a, env));
  const fallback = capUnknown(combine(...argValues));
  const id = `${key(def.q)}(${def.params.map((p) => p.signatureType).join(",")})`;
  if (evaluatingSqlFunctions.has(id)) return fallback;
  const target = sqlFunctionTarget(def.body);
  if (!target) return fallback;
  const fnEnv = /* @__PURE__ */ new Map();
  def.params.forEach((p, index) => {
    const value = index < argValues.length ? argValues[index] : UNKNOWN;
    const stored = { ...cloneValue(value), typeName: p.typeName };
    for (const name of [p.name, `$${p.position}`]) fnEnv.set(name, { ...cloneValue(stored), typeName: p.typeName });
  });
  evaluatingSqlFunctions.add(id);
  const previousSearchPath = activeSqlSearchPath;
  activeSqlSearchPath = def.searchPath ?? previousSearchPath;
  try {
    return evalNode(target, fnEnv);
  } finally {
    activeSqlSearchPath = previousSearchPath;
    evaluatingSqlFunctions.delete(id);
  }
}
function evalNode(node, env) {
  if (!node || typeof node !== "object") return SAFE;
  const [kind, n] = variant(node);
  switch (kind) {
    case "A_Const":
    case "SQLValueFunction":
    case "SetToDefault":
      return SAFE;
    case "ParamRef":
      return lookupVar(`$${n.number}`, env);
    case "ColumnRef": {
      const fields = nameList(n?.fields).map((x) => x.toLowerCase());
      if (fields.length > 1) return lookupVar(fields.join("."), env);
      return lookupVar(columnName(n), env);
    }
    case "TypeCast": {
      if (isSafeType(typeNameFromTypeName(n.typeName))) return SAFE;
      return evalNode(n.arg, env);
    }
    case "CollateClause":
      return evalNode(n.arg, env);
    case "CoalesceExpr":
      return combine(...(n.args ?? []).map((a) => evalNode(a, env)));
    case "NullIfExpr":
      return evalNode(n.lexpr, env);
    case "MinMaxExpr":
      return combine(...(n.args ?? []).map((a) => evalNode(a, env)));
    case "CaseExpr": {
      const values = [];
      for (const w of n.args ?? []) {
        const when = w.CaseWhen ?? w;
        if (when.result) values.push(evalNode(when.result, env));
      }
      if (n.defresult) values.push(evalNode(n.defresult, env));
      return values.length ? combine(...values) : SAFE;
    }
    case "BoolExpr":
    case "NullTest":
    case "BooleanTest":
      return SAFE;
    case "SubLink":
      return n.subselect ? UNKNOWN : SAFE;
    case "A_Expr": {
      const op = nameList(n.name).join(".").toLowerCase();
      if (op === "||" || op.endsWith(".||")) return combine(evalNode(n.lexpr, env), evalNode(n.rexpr, env));
      if (n.kind === "AEXPR_OP" && ["=", "<>", "!=", "<", ">", "<=", ">=", "+", "-", "*", "/", "%", "^", "~", "!~", "~*", "!~*"].includes(op)) {
        return SAFE;
      }
      if (n.kind === "AEXPR_NULLIF") return evalNode(n.lexpr, env);
      if (n.kind !== "AEXPR_OP") return SAFE;
      return capUnknown(combine(evalNode(n.lexpr, env), evalNode(n.rexpr, env)));
    }
    case "FuncCall": {
      const parts = nameList(n.funcname).map((x) => x.toLowerCase());
      const full = parts.join(".");
      const base = parts[parts.length - 1] ?? "";
      const args = n.args ?? [];
      if (["quote_literal", "quote_nullable", "quote_ident"].includes(base)) return SAFE;
      if (base === "format") return evalFormat(args, env, evalNode);
      if (base === "concat" || base === "concat_ws") return combine(...args.map((a) => evalNode(a, env)));
      if (COPY_FUNCS.has(base)) return combine(...args.map((a) => evalNode(a, env)));
      if (args.length === 0 && (SAFE_NO_ARG_FUNCS.has(full) || SAFE_NO_ARG_FUNCS.has(base))) return SAFE;
      if (args.length > 0) {
        const sqlFunction = sqlFunctionLookup(parts, args, env);
        if (sqlFunction) return evalSqlFunction(sqlFunction, args, env);
        return capUnknown(combine(...args.map((a) => evalNode(a, env))));
      }
      return UNKNOWN;
    }
    case "ArrayExpr":
    case "RowExpr":
      return combine(...(n.args ?? n.elements ?? []).map((a) => evalNode(a, env)));
    default: {
      const values = [];
      walk(n, (k, v) => {
        if (["A_Const", "ColumnRef", "ParamRef", "FuncCall", "TypeCast", "CoalesceExpr", "CaseExpr", "A_Expr"].includes(k)) {
          values.push(evalNode({ [k]: v }, env));
          return false;
        }
        return void 0;
      });
      return values.length ? capUnknown(combine(...values)) : SAFE;
    }
  }
}
var exprCache = /* @__PURE__ */ new Map();
function splitAssignment(text) {
  let single = false;
  let double = false;
  let lineComment = false;
  let blockDepth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (lineComment) {
      if (c === "\n") lineComment = false;
      continue;
    }
    if (blockDepth > 0) {
      if (c === "/" && n === "*") {
        blockDepth++;
        i++;
      } else if (c === "*" && n === "/") {
        blockDepth--;
        i++;
      }
      continue;
    }
    if (single) {
      if (c === "'" && n === "'") i++;
      else if (c === "'") single = false;
      continue;
    }
    if (double) {
      if (c === '"' && n === '"') i++;
      else if (c === '"') double = false;
      continue;
    }
    if (c === "-" && n === "-") {
      lineComment = true;
      i++;
    } else if (c === "/" && n === "*") {
      blockDepth = 1;
      i++;
    } else if (c === "'") single = true;
    else if (c === '"') double = true;
    else if (c === ":" && n === "=") return [text.slice(0, i), text.slice(i + 2)];
    else if (c === "=") return [text.slice(0, i), text.slice(i + 1)];
  }
  return void 0;
}
function stripAssignment(text) {
  return splitAssignment(text)?.[1].trim() ?? text.trim();
}
function parseExpression(text, wholeQuery = false) {
  const key2 = `${wholeQuery ? "q" : "e"}:${text}`;
  if (exprCache.has(key2)) return exprCache.get(key2);
  let out = null;
  try {
    const parsed = (0, import_libpg_query.parseSync)(wholeQuery ? text : `select ${text}`);
    const stmt = parsed.stmts?.[0]?.stmt?.SelectStmt;
    out = wholeQuery ? stmt : stmt?.targetList?.[0]?.ResTarget?.val ?? null;
  } catch {
    out = null;
  }
  exprCache.set(key2, out);
  return out;
}
function sqlFunctionTarget(body) {
  const cacheKey = `fn:${body}`;
  if (exprCache.has(cacheKey)) return exprCache.get(cacheKey);
  let out = null;
  try {
    const parsed = (0, import_libpg_query.parseSync)(body);
    const statements = parsed.stmts ?? [];
    const stmt = statements[statements.length - 1]?.stmt?.SelectStmt;
    out = stmt?.targetList?.[0]?.ResTarget?.val ?? null;
  } catch {
    out = null;
  }
  exprCache.set(cacheKey, out);
  return out;
}
function evalPlExpr(expr, env) {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const whole = parseMode === 0;
  const normalized = parseMode === 3 ? stripAssignment(text) : text;
  const ast = parseExpression(normalized, whole);
  if (!ast) return UNKNOWN;
  if (whole) {
    return UNKNOWN;
  }
  return evalNode(ast, env);
}
function statementKind(obj) {
  return variant(obj);
}
function targetName(stmt, exprText, datums) {
  if (datums[typeof stmt.varno === "number" ? stmt.varno : 0]?.refname) return datums[typeof stmt.varno === "number" ? stmt.varno : 0].refname.toLowerCase();
  const lhs = splitAssignment(exprText)?.[0].trim() ?? "";
  const simple = lhs.match(/^(?:"([^"]+)"|([a-zA-Z_][\w$]*))/);
  return (simple?.[1] ?? simple?.[2])?.toLowerCase();
}
function paramFor(def, name) {
  return def.params.find((p) => p.name === name || `$${p.position}` === name);
}
function isShadowedLocalTarget(def, name, varno) {
  const indexes = def.datums.map((d, index) => d.refname === name ? index : -1).filter((index) => index >= 0);
  if (indexes.length <= 1) return false;
  return typeof varno === "number" ? varno !== indexes[0] : true;
}
function setVariable(env, def, name, value) {
  const key2 = name.toLowerCase();
  const param = paramFor(def, key2);
  const names = param ? [param.name, `$${param.position}`, `${def.q.name.toLowerCase()}.${param.name}`] : [key2];
  const typeName = env.get(key2)?.typeName ?? def.datums.find((d) => names.includes(d.refname))?.typeName ?? "";
  const stored = { ...isSafeType(typeName) ? SAFE : value, typeName };
  for (const n of names) env.set(n, { ...cloneValue(stored), typeName });
  return names;
}
function targetRefs(target, datums) {
  const row = target?.PLpgSQL_row ?? target?.PLpgSQL_rec ?? target;
  const fields = row?.fields ?? [];
  if (fields.length > 0) {
    return fields.map((f) => ({
      name: ((typeof f.varno === "number" ? datums[f.varno]?.refname : void 0) ?? f.name ?? "").toLowerCase(),
      varno: typeof f.varno === "number" ? f.varno : 0
    })).filter((f) => f.name);
  }
  const name = String(row?.refname ?? "").toLowerCase();
  return name && name !== "(unnamed row)" ? [{ name, varno: typeof row?.varno === "number" ? row.varno : 0 }] : [];
}
function assignIntoTarget(target, inputEnv, ctx, values) {
  const env = copyEnv(inputEnv);
  const written = /* @__PURE__ */ new Set();
  const refs = targetRefs(target, ctx.def.datums);
  refs.forEach((ref, index) => {
    if (isShadowedLocalTarget(ctx.def, ref.name, ref.varno)) return;
    for (const n of setVariable(env, ctx.def, ref.name, values[index] ?? UNKNOWN)) written.add(n);
  });
  return { env, written };
}
function staticSelectValues(expr, env) {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const ast = parseExpression(text, true);
  const values = (ast?.targetList ?? []).map((t) => evalNode(t.ResTarget?.val, env));
  return values.length > 0 ? values : [UNKNOWN];
}
function mergeBranches(base, branches) {
  const out = copyEnv(base);
  const names = /* @__PURE__ */ new Set();
  for (const b of branches) for (const n of b.written) names.add(n);
  for (const name of names) {
    const states = [];
    let unwritten = 0;
    for (const b of branches) {
      if (b.written.has(name)) states.push(b.env.get(name) ?? UNKNOWN);
      else unwritten++;
    }
    if (unwritten > 0) states.push(base.get(name) ?? UNKNOWN);
    const merged = combine(...states);
    const typeName = base.get(name)?.typeName ?? branches.find((b) => b.env.has(name))?.env.get(name)?.typeName ?? "";
    out.set(name, { ...merged, typeName });
  }
  return out;
}
function functionBody(node, kind) {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const arg = options.find((o) => o.name === "as")?.arg;
  return arg?.List?.items?.map((x) => strVal(x) ?? "").join("") ?? strVal(arg) ?? "";
}
function lineInFile(def, plLine) {
  const body = functionBody(def.candidate.node, def.kind);
  const text = def.candidate.statement.text;
  const at = body ? text.indexOf(body) : -1;
  let bodyLine = 1;
  if (at >= 0) bodyLine = (text.slice(0, at).match(/\n/g) ?? []).length + 1;
  return def.candidate.statement.startLine + bodyLine - 1 + Math.max(1, plLine ?? 1) - 1;
}
function insideSingleQuotedSql(text, position) {
  let single = false;
  for (let i = 0; i < position; i++) {
    if (text[i] !== "'") continue;
    if (single && text[i + 1] === "'") {
      i++;
      continue;
    }
    single = !single;
  }
  return single;
}
function classifySqlContext(text, position) {
  const before = text.slice(0, position).toLowerCase();
  if (insideSingleQuotedSql(text, position)) {
    const quote = before.lastIndexOf("'");
    const beforeQuote = before.slice(Math.max(0, quote - 100), quote);
    return /\bi?like\s*$/.test(beforeQuote) ? "like" : "value";
  }
  const matches = [...before.matchAll(/\b(select|from|where|order\s+by|group\s+by|join|limit|offset)\b/g)];
  const last = (matches[matches.length - 1]?.[1] ?? "").replace(/\s+/g, " ");
  if (last === "order by") return "order";
  const tail = before.slice(matches.length ? (matches[matches.length - 1]?.index ?? 0) + matches[matches.length - 1][0].length : 0);
  const simpleNames = /^[\s\w."*,]+$/.test(tail);
  if ((last === "from" || last === "join" || last === "select") && simpleNames) return "identifier";
  return "unknown";
}
function formatConversions(fmt) {
  const out = [];
  let next = 1;
  let i = 0;
  while (i < fmt.length) {
    if (fmt[i] !== "%") {
      i++;
      continue;
    }
    if (fmt[i + 1] === "%") {
      i += 2;
      continue;
    }
    const m = fmt.slice(i).match(/^%(\d+\$)?(-)?(?:(\*)(\d+\$)?|([1-9]\d*))?([sIL])/);
    if (!m) {
      i++;
      continue;
    }
    const consume = (position) => {
      const index = position ?? next;
      next = index + 1;
      return index;
    };
    if (m[3]) consume(m[4] ? Number.parseInt(m[4], 10) : void 0);
    const argNumber = consume(m[1] ? Number.parseInt(m[1], 10) : void 0);
    out.push({ argIndex: argNumber, position: i, specifier: m[6] });
    i += m[0].length;
  }
  return out;
}
function addUseKind(ctx, value, kind) {
  for (const source of value.sources) {
    const param = paramFor(ctx.def, source.toLowerCase());
    if (!param) continue;
    const kinds = ctx.def.paramUseKinds.get(param.position) ?? /* @__PURE__ */ new Set();
    kinds.add(kind);
    ctx.def.paramUseKinds.set(param.position, kinds);
  }
}
function concatParts(node) {
  const [kind, n] = variant(node);
  if (kind !== "A_Expr") return [node];
  const op = nameList(n.name).join(".").toLowerCase();
  if (op !== "||" && !op.endsWith(".||")) return [node];
  return [...concatParts(n.lexpr), ...concatParts(n.rexpr)];
}
function recordExpressionUseKinds(ast, env, ctx) {
  if (!ast) return;
  walk(ast, (k, v) => {
    if (k === "FuncCall") {
      const base = nameList(v.funcname).map((x) => x.toLowerCase()).pop() ?? "";
      if (base === "format") {
        const args = v.args ?? [];
        const fmt = constSqlString(args[0]);
        if (fmt !== void 0) {
          for (const conversion of formatConversions(fmt)) {
            if (conversion.specifier !== "s") continue;
            const arg = args[conversion.argIndex];
            if (!arg) continue;
            addUseKind(ctx, evalNode(arg, env), classifySqlContext(fmt, conversion.position));
          }
        }
      }
      return void 0;
    }
    if (k === "A_Expr") {
      const op = nameList(v.name).join(".").toLowerCase();
      if (op === "||" || op.endsWith(".||")) {
        const parts = concatParts({ A_Expr: v });
        const probe = parts.map((part) => constSqlString(part) ?? "x").join("");
        if (/\b(select|from|where|order\s+by|and|or)\b/i.test(probe)) {
          let sql = "";
          const holes = [];
          for (const part of parts) {
            const fixed = constSqlString(part);
            if (fixed !== void 0) sql += fixed;
            else {
              holes.push({ node: part, position: sql.length });
              sql += "";
            }
          }
          for (const hole of holes) {
            const [holeKind, holeNode] = variant(hole.node);
            const holeFunc = holeKind === "FuncCall" ? nameList(holeNode.funcname).map((x) => x.toLowerCase()).pop() ?? "" : "";
            if (holeFunc === "format") continue;
            addUseKind(ctx, evalNode(hole.node, env), classifySqlContext(sql, hole.position));
          }
        }
      }
    }
    return void 0;
  });
}
function paramUseKind(def, param) {
  const kinds = [...def.paramUseKinds.get(param.position) ?? []].filter((kind) => kind !== "unknown");
  return kinds.length === 1 ? kinds[0] : "unknown";
}
function usingExample(param, like) {
  if (like) {
    return [
      `-- Bind the LIKE value separately with USING. Example for ${param}:`,
      `execute $sql$select row_to_json(t) from (select * from your_table where your_column ilike '%' || $1 || '%') t$sql$`,
      `  using ${param};`
    ].join("\n");
  }
  return [
    `-- Bind values separately with USING. Example for ${param}:`,
    `execute 'select row_to_json(t) from (select * from your_table where your_column = $1) t'`,
    `  using ${param};`
  ].join("\n");
}
function identifierExample(param) {
  return [
    `-- Quote table or column names with %I, never %s. Example for ${param}:`,
    `execute format('select row_to_json(t) from (select * from %I) t', ${param});`
  ].join("\n");
}
function orderExample(param) {
  return [
    `-- For sort order or fixed SQL fragments, choose only fixed strings. Example for ${param}:`,
    `v_order := case ${param}`,
    `  when 'name asc' then 'name asc'`,
    `  when 'name desc' then 'name desc'`,
    `  else 'id asc'`,
    `end;`
  ].join("\n");
}
function fixText(params, def, helperName) {
  const blocks = [];
  if (helperName) {
    blocks.push(`-- Do not pass SQL text to ${helperName}.
-- Run the query inside this function and bind values with USING.`);
  }
  if (params.length === 0) {
    blocks.push([usingExample("p_input", false), identifierExample("p_input"), orderExample("p_input")].join("\n\n"));
  }
  for (const param of params) {
    const kind = paramUseKind(def, param);
    if (kind === "like") blocks.push(usingExample(param.name, true));
    else if (kind === "value") blocks.push(usingExample(param.name, false));
    else if (kind === "order") blocks.push(orderExample(param.name));
    else if (kind === "identifier") blocks.push(identifierExample(param.name));
    else blocks.push([usingExample(param.name, false), identifierExample(param.name), orderExample(param.name)].join("\n\n"));
  }
  return blocks.join("\n\n");
}
function blockStarts(def) {
  const blocks = [];
  walk(def.pl?.action, (k, v) => {
    if (k === "PLpgSQL_stmt_block") blocks.push(v);
    return void 0;
  });
  return blocks.sort((a, b) => (a.lineno ?? 0) - (b.lineno ?? 0));
}
function datumOwnerBlocks(def) {
  const root = def.pl?.action?.PLpgSQL_stmt_block;
  const blocks = blockStarts(def);
  const owners = /* @__PURE__ */ new Map();
  def.datums.forEach((d, index) => {
    if (d.lineno === void 0) {
      owners.set(index, root);
      return;
    }
    owners.set(index, blocks.find((b) => (b.lineno ?? 0) >= d.lineno) ?? root);
  });
  return owners;
}
function hasShadowedVariableAst(ast, ctx) {
  const owners = datumOwnerBlocks(ctx.def);
  let shadowed = false;
  walk(ast, (k, v) => {
    if (k !== "ColumnRef") return void 0;
    const name = columnName(v);
    if (!name) return void 0;
    const indexes = ctx.def.datums.map((d, index) => d.refname === name ? index : -1).filter((index) => index >= 0);
    if (indexes.length > 1 && indexes.slice(1).some((index) => ctx.blockStack.includes(owners.get(index)))) shadowed = true;
    return void 0;
  });
  return shadowed;
}
function hasShadowedVariableRef(expr, ctx) {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const ast = parseExpression(parseMode === 3 ? stripAssignment(text) : text, parseMode === 0);
  return hasShadowedVariableAst(ast, ctx);
}
function reportDynamic(ctx, env, stmt, queryExpr, execKind) {
  if (ctx.scanHelpers) return;
  const value = evalPlExpr(queryExpr, env);
  if (value.risk === "safe") return;
  const sourceNames = [...value.sources];
  const params = ctx.def.params.filter((p) => sourceNames.includes(p.name) || sourceNames.includes(`$${p.position}`));
  const shadowed = params.some((p) => ctx.def.datums.filter((d) => d.refname === p.name || d.refname === `$${p.position}`).length > 1) || hasShadowedVariableRef(queryExpr, ctx);
  const clearText = value.risk === "unsafe" && !shadowed && params.some((p) => p.textLike);
  const exposed = ctx.def.exposed;
  const severity = clearText && exposed ? "high" : "medium";
  for (const p of params) {
    const index = p.position - 1;
    ctx.def.dangerousParams.add(index);
    if (severity === "high" || !ctx.def.dangerousParamSeverity.has(index)) ctx.def.dangerousParamSeverity.set(index, severity);
  }
  const where = ctx.def.kind === "do" ? "This DO block" : `Function ${display(ctx.def.q)}`;
  const who = params.length > 0 ? `parameter${params.length === 1 ? "" : "s"} ${params.map((p) => p.name).join(", ")}` : "a value the checker cannot trace";
  const message = `${where} builds SQL text with ${who} and runs it with ${execKind} without quoting or binding that input.`;
  const line = lineInFile(ctx.def, stmt.lineno);
  const anchor = `${ctx.def.candidate.loc.anchor}|dynamic|${execKind}|${queryExpr?.PLpgSQL_expr?.query ?? ""}`.toLowerCase().replace(/\s+/g, " ");
  ctx.findings.push({
    ruleId: "dynamic_sql_injection",
    severity,
    file: ctx.def.candidate.loc.file,
    line,
    anchor,
    ignoreRange: ctx.def.candidate.loc.ignoreRange,
    message,
    fix: fixText(params, ctx.def)
  });
}
function scanHelpersInAst(ast, env, ctx, lineno) {
  if (!ast || !ctx.scanHelpers) return;
  walk(ast, (k, v) => {
    if (k !== "FuncCall") return void 0;
    const parts = nameList(v.funcname).map((x) => x.toLowerCase());
    const matches = resolveFunctions(parts, v.args ?? [], env, ctx.def.searchPath);
    const indexes = /* @__PURE__ */ new Set();
    for (const match of matches) {
      for (const index of match.executor?.dangerousParams ?? []) indexes.add(index);
    }
    if (!indexes.size) return void 0;
    const usedIndexes = [];
    const sources = /* @__PURE__ */ new Set();
    const highTargets = /* @__PURE__ */ new Set();
    const params = ctx.def.params;
    for (const index of indexes) {
      const arg = v.args?.[index];
      if (!arg) continue;
      const targets = matches.filter((m) => m.executor?.dangerousParams.has(index));
      const value = evalNode(arg, env);
      if (value.risk === "safe") continue;
      usedIndexes.push(index);
      for (const source of value.sources) sources.add(source);
      const inputs2 = params.filter((p) => value.sources.has(p.name) || value.sources.has(`$${p.position}`));
      const shadowed = inputs2.some((p) => ctx.def.datums.filter((d) => d.refname === p.name || d.refname === `$${p.position}`).length > 1);
      const high = value.risk === "unsafe" && inputs2.some((p) => p.textLike) && !shadowed && !hasShadowedVariableAst(arg, ctx);
      for (const target of targets) {
        for (const kind of target.executor?.paramUseKinds.get(index + 1) ?? []) addUseKind(ctx, value, kind);
        if (high && target.executor?.dangerousParamSeverity.get(index) === "high") highTargets.add(target);
      }
    }
    if (!usedIndexes.length) return void 0;
    const inputs = params.filter((p) => sources.has(p.name) || sources.has(`$${p.position}`));
    const uncertainPath = parts.length === 1 && (ctx.def.searchPath === "dynamic" || matches.some((m) => m.q.schema !== matches[0].q.schema));
    const certain = !uncertainPath && highTargets.size === matches.length;
    const helperName = uncertainPath ? parts[0] : display(matches[0].q);
    const callerName = ctx.def.kind === "do" ? "anonymous DO block" : display(ctx.def.q);
    const dedupe = `${callerName}|${helperName}|${lineno}`;
    const severity = ctx.def.exposed && certain ? "high" : "medium";
    const previous = ctx.helperReports.get(dedupe);
    if (previous && (previous.severity === "high" || severity === "medium")) return void 0;
    ctx.helperReports.set(dedupe, {
      ruleId: "dynamic_sql_injection",
      severity,
      file: ctx.def.candidate.loc.file,
      line: lineInFile(ctx.def, lineno),
      anchor: `${ctx.def.candidate.loc.anchor}|helper|${helperName}|${usedIndexes.join(",")}`.toLowerCase().replace(/\s+/g, " "),
      ignoreRange: ctx.def.candidate.loc.ignoreRange,
      message: `${ctx.def.kind === "do" ? "This DO block" : `Function ${callerName}`} builds SQL text from ${inputs.length ? `parameter${inputs.length === 1 ? "" : "s"} ${inputs.map((p) => p.name).join(", ")}` : "a value the checker cannot trace"} and passes that string to ${helperName}, where it ${certain ? "is" : "may be"} executed.`,
      fix: fixText(inputs, ctx.def, helperName)
    });
    return void 0;
  });
}
function scanPlExpr(expr, env, ctx, lineno) {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  if (!text) return;
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const whole = parseMode === 0;
  const normalized = parseMode === 3 ? stripAssignment(text) : text;
  const ast = parseExpression(normalized, whole);
  recordExpressionUseKinds(ast, env, ctx);
  scanHelpersInAst(ast, env, ctx, lineno);
}
function processList(stmts, env, ctx) {
  let cur = env;
  const written = /* @__PURE__ */ new Set();
  for (const obj of stmts ?? []) {
    const r = processStmt(obj, cur, ctx);
    cur = r.env;
    for (const w of r.written) written.add(w);
    if (stmtTerminalKind(obj) !== "none") break;
  }
  return { env: cur, written };
}
function stmtTerminalKind(obj) {
  const [kind, stmt] = statementKind(obj);
  switch (kind) {
    case "PLpgSQL_stmt_return":
      return "return";
    case "PLpgSQL_stmt_raise":
      return (stmt.elog_level ?? 0) >= 21 ? "error" : "none";
    case "PLpgSQL_stmt_block": {
      const inner = stmtsTerminalKind(stmt.body ?? []);
      if (inner === "none" || inner === "return") return inner;
      const exceptions = stmt.exceptions?.PLpgSQL_exception_block?.exc_list ?? [];
      if (exceptions.length === 0) return inner;
      if (inner === "exit") return "none";
      const kinds = exceptions.map((item) => stmtsTerminalKind((item.PLpgSQL_exception ?? item).action ?? []));
      if (kinds.some((k) => k === "none")) return "none";
      if (kinds.every((k) => k === "return")) return "return";
      if (kinds.every((k) => k === "error")) return "error";
      return "exit";
    }
    case "PLpgSQL_stmt_if": {
      if (!stmt.else_body) return "none";
      const branches = [stmt.then_body ?? [], stmt.else_body ?? []];
      for (const e of stmt.elsif_list ?? []) {
        const elif = e.PLpgSQL_if_elsif ?? e;
        branches.splice(branches.length - 1, 0, elif.stmts ?? []);
      }
      const kinds = branches.map(stmtsTerminalKind);
      if (kinds.every((k) => k === "return")) return "return";
      if (kinds.every((k) => k === "error")) return "error";
      return kinds.every((k) => k !== "none") ? "exit" : "none";
    }
    case "PLpgSQL_stmt_case": {
      const elseBody = stmt.else_stmts ?? stmt.else_body;
      if (!elseBody) return "none";
      const branches = (stmt.case_when_list ?? stmt.when_clauses ?? []).map((w) => (w.PLpgSQL_case_when ?? w.PLpgSQL_when_clause ?? w).stmts ?? []);
      branches.push(elseBody);
      const kinds = branches.map(stmtsTerminalKind);
      if (kinds.every((k) => k === "return")) return "return";
      if (kinds.every((k) => k === "error")) return "error";
      return kinds.every((k) => k !== "none") ? "exit" : "none";
    }
    default:
      return "none";
  }
}
function stmtsTerminalKind(stmts) {
  if (!stmts || stmts.length === 0) return "none";
  return stmtTerminalKind(stmts[stmts.length - 1]);
}
function stmtsDefinitelyExit(stmts) {
  return stmtsTerminalKind(stmts) !== "none";
}
function splitLoopBody(stmts) {
  const full = [];
  let conditionalPrefix;
  for (const obj of stmts ?? []) {
    const [kind, stmt] = statementKind(obj);
    const isExit = kind === "PLpgSQL_stmt_exit" && stmt.is_exit === true;
    if (isExit && stmt.cond && conditionalPrefix === void 0) conditionalPrefix = [...full];
    full.push(obj);
    if (isExit && !stmt.cond) break;
  }
  return { full, conditionalPrefix };
}
function processStmt(obj, inputEnv, ctx) {
  const [kind, stmt] = statementKind(obj);
  if (!kind.startsWith("PLpgSQL_stmt")) return { env: inputEnv, written: /* @__PURE__ */ new Set() };
  const lineno = stmt?.lineno ?? 1;
  switch (kind) {
    case "PLpgSQL_stmt_block": {
      ctx.blockStack.push(stmt);
      try {
        let result = processList(stmt.body ?? [], copyEnv(inputEnv), ctx);
        const exceptions = stmt.exceptions?.PLpgSQL_exception_block?.exc_list ?? [];
        for (const item of exceptions) {
          const exception = item.PLpgSQL_exception ?? item;
          const handled = processList(exception.action ?? [], copyEnv(result.env), ctx);
          result = {
            env: mergeBranches(inputEnv, [result, handled]),
            written: /* @__PURE__ */ new Set([...result.written, ...handled.written])
          };
        }
        return result;
      } finally {
        ctx.blockStack.pop();
      }
    }
    case "PLpgSQL_stmt_assign": {
      scanPlExpr(stmt.expr, inputEnv, ctx, lineno);
      const text = stmt.expr?.PLpgSQL_expr?.query ?? "";
      const target = targetName(stmt, text, ctx.def.datums);
      const value = evalPlExpr(stmt.expr, inputEnv);
      const env = copyEnv(inputEnv);
      const written = /* @__PURE__ */ new Set();
      if (target && !isShadowedLocalTarget(ctx.def, target, typeof stmt.varno === "number" ? stmt.varno : 0)) {
        for (const n of setVariable(env, ctx.def, target, value)) written.add(n);
      }
      return { env, written };
    }
    case "PLpgSQL_stmt_dynexecute": {
      scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      reportDynamic(ctx, inputEnv, stmt, stmt.query, "EXECUTE");
      for (const p of stmt.params ?? []) scanPlExpr(p, inputEnv, ctx, lineno);
      if (!stmt.into || !stmt.target) return { env: inputEnv, written: /* @__PURE__ */ new Set() };
      return assignIntoTarget(stmt.target, inputEnv, ctx, [UNKNOWN]);
    }
    case "PLpgSQL_stmt_execsql": {
      scanPlExpr(stmt.sqlstmt, inputEnv, ctx, lineno);
      if (stmt.into && stmt.target) return assignIntoTarget(stmt.target, inputEnv, ctx, staticSelectValues(stmt.sqlstmt, inputEnv));
      return { env: inputEnv, written: /* @__PURE__ */ new Set() };
    }
    case "PLpgSQL_stmt_return_query": {
      if (stmt.dynquery) {
        scanPlExpr(stmt.dynquery, inputEnv, ctx, lineno);
        reportDynamic(ctx, inputEnv, stmt, stmt.dynquery, "RETURN QUERY EXECUTE");
      }
      if (stmt.query) scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      return { env: inputEnv, written: /* @__PURE__ */ new Set() };
    }
    case "PLpgSQL_stmt_open": {
      if (stmt.dynquery) {
        scanPlExpr(stmt.dynquery, inputEnv, ctx, lineno);
        reportDynamic(ctx, inputEnv, stmt, stmt.dynquery, "OPEN ... FOR EXECUTE");
      }
      if (stmt.query) scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      return { env: inputEnv, written: /* @__PURE__ */ new Set() };
    }
    case "PLpgSQL_stmt_if": {
      scanPlExpr(stmt.cond, inputEnv, ctx, lineno);
      const branches = [];
      const addBranch = (body) => {
        branches.push({ flow: processList(body, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(body) });
      };
      addBranch(stmt.then_body ?? []);
      for (const e of stmt.elsif_list ?? []) {
        const elif = e.PLpgSQL_if_elsif ?? e;
        scanPlExpr(elif.cond, inputEnv, ctx, elif.lineno ?? lineno);
        addBranch(elif.stmts ?? []);
      }
      if (stmt.else_body) addBranch(stmt.else_body);
      else branches.push({ flow: { env: copyEnv(inputEnv), written: /* @__PURE__ */ new Set() }, returns: false });
      const live = branches.filter((b) => !b.returns).map((b) => b.flow);
      const written = /* @__PURE__ */ new Set([...new Set(live.flatMap((b) => [...b.written]))]);
      if (live.length === 0) return { env: copyEnv(inputEnv), written };
      return { env: mergeBranches(inputEnv, live), written };
    }
    case "PLpgSQL_stmt_case": {
      scanPlExpr(stmt.t_expr, inputEnv, ctx, lineno);
      const branches = [];
      for (const w of stmt.case_when_list ?? stmt.when_clauses ?? []) {
        const clause = w.PLpgSQL_case_when ?? w.PLpgSQL_when_clause ?? w;
        scanPlExpr(clause.expr, inputEnv, ctx, clause.lineno ?? lineno);
        const body = clause.stmts ?? [];
        branches.push({ flow: processList(body, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(body) });
      }
      const elseBody = stmt.else_stmts ?? stmt.else_body;
      if (elseBody) branches.push({ flow: processList(elseBody, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(elseBody) });
      else branches.push({ flow: { env: copyEnv(inputEnv), written: /* @__PURE__ */ new Set() }, returns: false });
      const live = branches.filter((b) => !b.returns).map((b) => b.flow);
      const written = /* @__PURE__ */ new Set([...new Set(live.flatMap((b) => [...b.written]))]);
      if (live.length === 0) return { env: copyEnv(inputEnv), written };
      return { env: mergeBranches(inputEnv, live), written };
    }
    case "PLpgSQL_stmt_loop":
    case "PLpgSQL_stmt_while":
    case "PLpgSQL_stmt_fori":
    case "PLpgSQL_stmt_forq":
    case "PLpgSQL_stmt_fors":
    case "PLpgSQL_stmt_forc":
    case "PLpgSQL_stmt_foreach_a": {
      scanPlExpr(stmt.cond, inputEnv, ctx, lineno);
      scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      scanPlExpr(stmt.expr, inputEnv, ctx, lineno);
      const parts = splitLoopBody(stmt.body ?? []);
      const body = parts.full;
      const first = processList(body, copyEnv(inputEnv), ctx);
      const firstExit = parts.conditionalPrefix ? processList(parts.conditionalPrefix, copyEnv(inputEnv), ctx) : void 0;
      const zeroTrip = { env: copyEnv(inputEnv), written: /* @__PURE__ */ new Set() };
      const entryPaths = [first, ...firstExit ? [firstExit] : [], ...kind === "PLpgSQL_stmt_loop" ? [] : [zeroTrip]];
      let merged = mergeBranches(inputEnv, entryPaths);
      let written = /* @__PURE__ */ new Set([...first.written, ...firstExit ? firstExit.written : []]);
      if (first.written.size > 0) {
        const second = processList(body, copyEnv(first.env), ctx);
        const secondExit = parts.conditionalPrefix ? processList(parts.conditionalPrefix, copyEnv(first.env), ctx) : void 0;
        merged = mergeBranches(inputEnv, [
          first,
          second,
          ...firstExit ? [firstExit] : [],
          ...secondExit ? [secondExit] : [],
          ...kind === "PLpgSQL_stmt_loop" ? [] : [zeroTrip]
        ]);
        written = /* @__PURE__ */ new Set([...written, ...second.written, ...secondExit ? secondExit.written : []]);
      }
      return { env: merged, written };
    }
    default: {
      for (const value of Object.values(stmt ?? {})) {
        if (value?.PLpgSQL_expr) scanPlExpr(value, inputEnv, ctx, lineno);
        else if (Array.isArray(value) && value.some((x) => Object.keys(x ?? {})[0]?.startsWith("PLpgSQL_stmt"))) {
          processList(value, inputEnv, ctx);
        }
      }
      return { env: inputEnv, written: /* @__PURE__ */ new Set() };
    }
  }
}
function inputParams(node) {
  const out = [];
  let position = 0;
  for (const raw of node?.parameters ?? []) {
    const p = raw.FunctionParameter ?? raw;
    const mode = p.mode ?? "FUNC_PARAM_DEFAULT";
    if (!["FUNC_PARAM_DEFAULT", "FUNC_PARAM_IN", "FUNC_PARAM_INOUT", "FUNC_PARAM_VARIADIC"].includes(mode)) continue;
    position++;
    const typeName = typeNameFromTypeName(p.argType);
    const signatureType = `${normalizedType(typeName)}${p.argType?.arrayBounds?.length ? "[]" : ""}`;
    const name = (p.name ?? `$${position}`).toLowerCase();
    out.push({ name, position, typeName, signatureType, textLike: isTextType(typeName), safeType: isSafeType(typeName), hasDefault: p.defexpr !== void 0 });
  }
  return out;
}
function createFunctionIdentity(node) {
  const q = listToName(nameList(node?.funcname));
  if (!q.name) return void 0;
  const nameKey = key(q);
  return { nameKey, signature: `${nameKey}(${inputParams(node).map((p) => p.signatureType).join(",")})` };
}
function dropObjectTarget(object) {
  const withArgs = object?.ObjectWithArgs ?? object;
  const q = listToName(nameList(withArgs?.objname));
  if (!q.name) return void 0;
  const args = (withArgs?.objargs ?? []).map((raw) => {
    const typeNode = raw?.TypeName ?? raw;
    const typeName = typeNameFromTypeName(typeNode);
    return `${normalizedType(typeName)}${typeNode?.arrayBounds?.length ? "[]" : ""}`;
  });
  const nameKey = key(q);
  return { nameKey, signature: `${nameKey}(${args.join(",")})`, argsUnspecified: withArgs?.args_unspecified === true };
}
function dropFunctionTargets(node) {
  if (node?.removeType !== "OBJECT_FUNCTION") return [];
  return (node.objects ?? []).map(dropObjectTarget).filter((t) => t !== void 0);
}
function datumList(pl) {
  return (pl?.datums ?? []).map((d) => d.PLpgSQL_var ?? d.PLpgSQL_row ?? d.PLpgSQL_rec).filter(Boolean).map((d) => ({ refname: String(d.refname ?? "").toLowerCase(), typeName: d.datatype?.PLpgSQL_type?.typname ?? "", defaultVal: d.default_val, lineno: d.lineno }));
}
function buildEnv(def) {
  const env = /* @__PURE__ */ new Map();
  for (const d of def.datums) {
    if (!d.refname) continue;
    env.set(d.refname, { risk: "safe", sources: /* @__PURE__ */ new Set(), typeName: d.typeName });
  }
  for (const p of def.params) {
    const typeName = def.datums.find((d) => d.refname === p.name || d.refname === `$${p.position}`)?.typeName ?? p.typeName;
    p.typeName = typeName || p.typeName;
    p.textLike = isTextType(p.typeName);
    p.safeType = isSafeType(p.typeName);
    const v = initialParamValue(p);
    env.set(p.name, { ...v, typeName: p.typeName });
    env.set(`$${p.position}`, { ...cloneValue(v), typeName: p.typeName });
    env.set(`${def.q.name.toLowerCase()}.${p.name}`, { ...cloneValue(v), typeName: p.typeName });
  }
  for (const d of def.datums) {
    if (!d.refname || !d.defaultVal || def.params.some((p) => p.name === d.refname || `$${p.position}` === d.refname)) continue;
    const value = evalPlExpr(d.defaultVal, env);
    env.set(d.refname, { ...isSafeType(d.typeName) ? SAFE : value, typeName: d.typeName });
  }
  return env;
}
function analyzeOne(def, scanHelpers = false) {
  const findings = [];
  const action = def.pl?.action?.PLpgSQL_stmt_block;
  const ctx = { def, findings, scanHelpers, helperReports: /* @__PURE__ */ new Map(), blockStack: action ? [action] : [] };
  const previousSearchPath = activeSqlSearchPath;
  activeSqlSearchPath = def.searchPath;
  try {
    const env = buildEnv(def);
    for (const d of def.datums) {
      if (d.defaultVal) scanPlExpr(d.defaultVal, env, ctx, d.lineno ?? 1);
    }
    if (action) processList(action.body ?? [], env, ctx);
    return scanHelpers ? [...ctx.helperReports.values()] : findings;
  } finally {
    activeSqlSearchPath = previousSearchPath;
  }
}
function configuredSearchPath(node, kind) {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const setting = options.find((o) => o.name === "set" && o.arg?.VariableSetStmt?.name === "search_path")?.arg?.VariableSetStmt;
  if (!setting) return void 0;
  if (setting.kind !== "VAR_SET_VALUE") return "dynamic";
  return (setting.args ?? []).map((arg) => (constString(arg) ?? "").toLowerCase());
}
function languageOf(node, kind) {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const lang = options.find((o) => o.name === "language");
  return (strVal(lang?.arg) ?? (kind === "do" ? "plpgsql" : "sql")).toLowerCase();
}
function makeSqlFunctionDef(candidate) {
  if (candidate.kind !== "function" || languageOf(candidate.node, candidate.kind) !== "sql") return void 0;
  let body = functionBody(candidate.node, candidate.kind).trim();
  const returnBody = body.match(/^return\b([\s\S]*)$/i);
  if (returnBody) body = `select ${returnBody[1].trim().replace(/;\s*$/, "")}`;
  if (!/^select\b/i.test(body)) return void 0;
  return {
    q: listToName(nameList(candidate.node.funcname)),
    params: inputParams(candidate.node),
    body,
    searchPath: configuredSearchPath(candidate.node, candidate.kind)
  };
}
function makeDef(candidate, options) {
  const lang = languageOf(candidate.node, candidate.kind);
  if (lang !== "plpgsql") return void 0;
  let parsed;
  try {
    parsed = (0, import_libpg_query.parsePlPgSQLSync)(candidate.statement.text);
  } catch {
    return void 0;
  }
  const pl = parsed.plpgsql_funcs?.[0]?.PLpgSQL_function;
  if (!pl?.action) return void 0;
  const q = candidate.kind === "function" ? listToName(nameList(candidate.node.funcname)) : { schema: "", name: "anonymous_do" };
  return {
    q,
    kind: candidate.kind,
    candidate,
    pl,
    datums: datumList(pl),
    params: candidate.kind === "function" ? inputParams(candidate.node) : [],
    exposed: options.supabase && options.exposedSchemas.includes(q.schema),
    dangerousParams: /* @__PURE__ */ new Set(),
    dangerousParamSeverity: /* @__PURE__ */ new Map(),
    paramUseKinds: /* @__PURE__ */ new Map(),
    searchPath: configuredSearchPath(candidate.node, candidate.kind)
  };
}
function analyzeDynamicSql(candidates, options) {
  const latest = /* @__PURE__ */ new Map();
  const blocks = [];
  for (const candidate of candidates) {
    if (candidate.kind === "do") blocks.push(candidate);
    else {
      const identity = createFunctionIdentity(candidate.node);
      if (identity) latest.set(identity.signature, candidate);
    }
  }
  const registry = /* @__PURE__ */ new Map();
  const defs = [];
  for (const candidate of [...latest.values(), ...blocks]) {
    const executor = makeDef(candidate, options);
    if (executor) defs.push(executor);
    if (candidate.kind === "do") continue;
    const sql = makeSqlFunctionDef(candidate);
    const q = listToName(nameList(candidate.node.funcname));
    const params = executor?.params ?? sql?.params ?? inputParams(candidate.node);
    const k = key({ schema: q.schema.toLowerCase(), name: q.name.toLowerCase() });
    const overloads = registry.get(k) ?? [];
    overloads.push({ q, params, sql, executor });
    registry.set(k, overloads);
  }
  const previous = activeFunctions;
  activeFunctions = registry;
  try {
    const findings = defs.flatMap((def) => analyzeOne(def));
    if (defs.some((def) => def.dangerousParams.size)) {
      for (const def of defs) findings.push(...analyzeOne(def, true));
    }
    const seen = /* @__PURE__ */ new Set();
    return findings.filter((f) => {
      const k = `${f.file}\0${f.line}\0${f.ruleId}\0${f.severity}\0${f.message}\0${f.anchor}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  } finally {
    activeFunctions = previous;
  }
}

// src/sql/parser.ts
var fs3 = __toESM(require("node:fs"));
var import_node_module = require("node:module");
var path4 = __toESM(require("node:path"));
var import_libpg_query2 = __toESM(require_wasm());
var loaded = null;
function wasmPath() {
  const candidates = [
    path4.join(__dirname, "libpg-query.wasm"),
    path4.join(__dirname, "..", "dist", "libpg-query.wasm")
  ];
  for (const c of candidates) if (fs3.existsSync(c)) return c;
  return (0, import_node_module.createRequire)(__filename).resolve("libpg-query/wasm/libpg-query.wasm");
}
function initParser() {
  if (!loaded) loaded = (0, import_libpg_query2.loadModule)({ wasm: fs3.readFileSync(wasmPath()) });
  return loaded;
}
function byteToCharMapper(sql) {
  const buf = Buffer.from(sql, "utf8");
  if (buf.length === sql.length) return (b) => b;
  const map = new Uint32Array(buf.length + 1);
  let byte = 0;
  for (let i = 0; i < sql.length; i++) {
    const code = sql.codePointAt(i);
    const len = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    for (let k = 0; k < len; k++) map[byte + k] = i;
    byte += len;
    if (code >= 65536) i++;
  }
  map[buf.length] = sql.length;
  return (b) => map[Math.min(b, buf.length)];
}
function lineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}
function lineAt(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}
function skipTrivia(sql, i, end) {
  while (i < end) {
    const c = sql[i];
    if (c === " " || c === "	" || c === "\n" || c === "\r" || c === "\f") {
      i++;
    } else if (c === "-" && sql[i + 1] === "-") {
      while (i < end && sql[i] !== "\n") i++;
    } else if (c === "/" && sql[i + 1] === "*") {
      let depth = 1;
      i += 2;
      while (i < end && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (sql[i] === "*" && sql[i + 1] === "/") {
          depth--;
          i += 2;
        } else i++;
      }
    } else break;
  }
  return i;
}
function unwrap(stmt) {
  const type = Object.keys(stmt ?? {})[0] ?? "Unknown";
  return { type, node: stmt?.[type] ?? {} };
}
function trimTrailing(sql, start, end) {
  let e = end;
  while (e > start && /[\s;]/.test(sql[e - 1])) e--;
  return e;
}
function parseChunk(sql, offset, starts, out) {
  const toChar = byteToCharMapper(sql);
  const result = (0, import_libpg_query2.parseSync)(sql);
  for (const raw of result.stmts ?? []) {
    const byteStart = raw.stmt_location ?? 0;
    const charStart = toChar(byteStart);
    const charEnd = raw.stmt_len ? toChar(byteStart + raw.stmt_len) : sql.length;
    const s = skipTrivia(sql, charStart, charEnd);
    const e = trimTrailing(sql, s, charEnd);
    const { type, node } = unwrap(raw.stmt);
    out.statements.push({
      type,
      node,
      text: sql.slice(s, e),
      startLine: lineAt(starts, offset + s),
      endLine: lineAt(starts, offset + Math.max(s, e - 1))
    });
  }
}
function splitStatements(sql) {
  const toChar = byteToCharMapper(sql);
  const tokens = (0, import_libpg_query2.scanSync)(sql).tokens;
  const parts = [];
  let start = 0;
  for (const t of tokens) {
    if (t.text === ";") {
      const end = toChar(t.end);
      parts.push({ start, end });
      start = end;
    }
  }
  if (sql.slice(start).trim()) parts.push({ start, end: sql.length });
  return parts;
}
function parseSql(sql) {
  const out = { statements: [], errors: [] };
  if (skipTrivia(sql, 0, sql.length) >= sql.length) return out;
  const starts = lineStarts(sql);
  try {
    parseChunk(sql, 0, starts, out);
    return out;
  } catch {
  }
  let parts;
  try {
    parts = splitStatements(sql);
  } catch (err) {
    out.errors.push({ line: 1, message: err.message, text: sql.slice(0, 200) });
    return out;
  }
  for (const part of parts) {
    const chunk = sql.slice(part.start, part.end);
    if (!chunk.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, "").trim()) continue;
    const sub = { statements: [], errors: [] };
    try {
      parseChunk(chunk, part.start, starts, sub);
      out.statements.push(...sub.statements);
    } catch (err) {
      const s = skipTrivia(sql, part.start, part.end);
      out.errors.push({
        line: lineAt(starts, s),
        message: err.message,
        text: sql.slice(s, trimTrailing(sql, s, part.end))
      });
    }
  }
  return out;
}

// src/sql/analyzer.ts
var API_EXPOSURE_RULES = /* @__PURE__ */ new Set([
  "rls_disabled_in_public",
  "policy_exists_rls_disabled",
  "rls_enabled_no_policy",
  "rls_policy_always_true",
  "rls_policy_missing_owner_check",
  "rls_references_user_metadata",
  "security_definer_view",
  "auth_users_exposed"
]);
var OWNER_COLUMNS = ["user_id", "owner_id", "author_id", "profile_id", "created_by", "creator_id", "account_id", "uid"];
var SENSITIVE_COLUMN = /(^|_)(e_?mail|phone|mobile|address|password|passwd|ssn|birth(day|date)?|dob|salary|iban|card_number|credit_card|token|secret|api_key|ip_address)(_|$)/i;
var API_ROLES = /* @__PURE__ */ new Set(["public", "anon", "authenticated"]);
function normalizeAnchor(text) {
  return text.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}
function ignoreStartFor(lines, startLine) {
  let k = startLine - 1;
  while (k >= 1) {
    const t = lines[k - 1].trim();
    if (t === "" || t.startsWith("--") || t.startsWith("/*") || t.startsWith("*") || t.endsWith("*/")) k--;
    else break;
  }
  return k + 1;
}
function ownerColumnOf(createStmt, columns) {
  for (const elt of createStmt.tableElts ?? []) {
    const col = elt.ColumnDef;
    if (!col) continue;
    for (const c of col.constraints ?? []) {
      const con = c.Constraint;
      if (con?.contype === "CONSTR_FOREIGN" && con.pktable?.schemaname === "auth" && con.pktable?.relname === "users") {
        return col.colname;
      }
    }
  }
  for (const elt of createStmt.tableElts ?? []) {
    const con = elt.Constraint;
    if (con?.contype === "CONSTR_FOREIGN" && con.pktable?.schemaname === "auth" && con.pktable?.relname === "users") {
      const fk = nameList(con.fk_attrs);
      if (fk.length === 1) return fk[0];
    }
  }
  return OWNER_COLUMNS.find((c) => columns.includes(c));
}
function ownerPolicies(t, tableName, owner) {
  const cond = `(select auth.uid()) = ${owner}`;
  return [
    `create policy "Users can read their own ${tableName}" on ${t}`,
    `  for select to authenticated using (${cond});`,
    `create policy "Users can create their own ${tableName}" on ${t}`,
    `  for insert to authenticated with check (${cond});`,
    `create policy "Users can update their own ${tableName}" on ${t}`,
    `  for update to authenticated using (${cond}) with check (${cond});`,
    `create policy "Users can delete their own ${tableName}" on ${t}`,
    `  for delete to authenticated using (${cond});`
  ].join("\n");
}
function enableRlsFix(table) {
  const t = display(table.q);
  const lines = [`alter table ${t} enable row level security;`, ""];
  if (table.ownerColumn) {
    lines.push(`-- Each user can only see and change their own rows:`);
    lines.push(ownerPolicies(t, table.q.name, table.ownerColumn));
  } else {
    lines.push(`-- Then add only the access your app needs. Example: everyone may read, nobody may write via the API:`);
    lines.push(`create policy "Anyone can read ${table.q.name}" on ${t}`);
    lines.push(`  for select to anon, authenticated using (true);`);
    lines.push(`-- For per-user data, add an owner column and compare it to auth.uid():`);
    lines.push(`--   alter table ${t} add column user_id uuid references auth.users default auth.uid();`);
  }
  return lines.join("\n");
}
function analyzeSql(files, options) {
  const findings = [];
  const tables = /* @__PURE__ */ new Map();
  const views = /* @__PURE__ */ new Map();
  const functions = /* @__PURE__ */ new Map();
  const dynamicCandidates = [];
  const exposed = new Set(options.exposedSchemas);
  const tableFor = (q) => {
    let t = tables.get(key(q));
    if (!t) {
      t = { q, known: false, temp: false, columns: [], rls: false, policies: /* @__PURE__ */ new Map(), revoked: /* @__PURE__ */ new Set() };
      tables.set(key(q), t);
    }
    return t;
  };
  const isExposed = (schema, revoked) => options.supabase && exposed.has(schema) && !(revoked && revoked.has("anon") && revoked.has("authenticated"));
  for (const file of files) {
    let parsed;
    try {
      parsed = parseSql(file.content);
    } catch (err) {
      findings.push({
        ruleId: "sql_parse_error",
        severity: "low",
        file: file.path,
        line: 1,
        message: `Could not parse this file: ${err.message}`,
        fix: "Check the SQL syntax. Other checks were skipped for this file.",
        anchor: "parse-error",
        ignoreRange: [1, 1]
      });
      continue;
    }
    const lines = file.content.split("\n");
    const createdHere = /* @__PURE__ */ new Set();
    const schemasHere = /* @__PURE__ */ new Set();
    const destructiveApplies = file.kind !== "seed";
    for (const err of parsed.errors) {
      findings.push({
        ruleId: "sql_parse_error",
        severity: "low",
        file: file.path,
        line: err.line,
        message: `This statement could not be parsed, so it was not checked: ${err.message}.`,
        fix: "Check the statement for a typo or a missing semicolon. Valid PostgreSQL should parse.",
        anchor: normalizeAnchor(err.text),
        ignoreRange: [ignoreStartFor(lines, err.line), err.line]
      });
    }
    const locOf = (s) => ({
      file: file.path,
      line: s.startLine,
      anchor: normalizeAnchor(s.text),
      ignoreRange: [ignoreStartFor(lines, s.startLine), s.endLine]
    });
    const report = (s, ruleId, severity, message, fix, why) => {
      const loc = "type" in s ? locOf(s) : s;
      findings.push({ ruleId, severity, message, fix, why, file: loc.file, line: loc.line, anchor: loc.anchor, ignoreRange: loc.ignoreRange });
    };
    for (const s of parsed.statements) {
      const n = s.node;
      switch (s.type) {
        case "CreateStmt": {
          const q = rangeVarName(n.relation);
          const existing = tables.get(key(q));
          if (existing?.known && n.if_not_exists) break;
          const columns = (n.tableElts ?? []).map((e) => e.ColumnDef?.colname).filter(Boolean);
          const t = {
            q,
            known: true,
            temp: n.relation?.relpersistence === "t",
            created: locOf(s),
            columns,
            ownerColumn: ownerColumnOf(n, columns),
            rls: false,
            policies: /* @__PURE__ */ new Map(),
            revoked: /* @__PURE__ */ new Set()
          };
          tables.set(key(q), t);
          createdHere.add(key(q));
          break;
        }
        case "CreateTableAsStmt": {
          if (n.objtype !== "OBJECT_TABLE") break;
          const q = rangeVarName(n.into?.rel);
          tables.set(key(q), {
            q,
            known: true,
            temp: n.into?.rel?.relpersistence === "t",
            created: locOf(s),
            columns: [],
            rls: false,
            policies: /* @__PURE__ */ new Map(),
            revoked: /* @__PURE__ */ new Set()
          });
          createdHere.add(key(q));
          break;
        }
        case "CreateSchemaStmt":
          schemasHere.add(n.schemaname);
          break;
        case "AlterTableStmt": {
          const q = rangeVarName(n.relation);
          if (n.objtype === "OBJECT_VIEW") {
            const v = views.get(key(q));
            for (const c of n.cmds ?? []) {
              const cmd = c.AlterTableCmd;
              if (cmd?.subtype === "AT_SetRelOptions" && v) {
                for (const opt of defElems(cmd.def?.List?.items ?? cmd.def)) {
                  if (opt.name === "security_invoker") v.securityInvoker = boolOption(opt.arg);
                }
              }
            }
            break;
          }
          if (n.objtype !== "OBJECT_TABLE") break;
          const t = tableFor(q);
          for (const c of n.cmds ?? []) {
            const cmd = c.AlterTableCmd;
            if (!cmd) continue;
            switch (cmd.subtype) {
              case "AT_EnableRowSecurity":
                t.rls = true;
                t.rlsEnabledAt = locOf(s);
                t.rlsDisabledAt = void 0;
                break;
              case "AT_DisableRowSecurity":
                t.rls = false;
                t.rlsDisabledAt = locOf(s);
                break;
              case "AT_AddColumn": {
                const col = cmd.def?.ColumnDef?.colname;
                if (col) {
                  t.columns.push(col);
                  if (!t.ownerColumn && OWNER_COLUMNS.includes(col)) t.ownerColumn = col;
                }
                break;
              }
              case "AT_DropColumn": {
                const col = cmd.name;
                t.columns = t.columns.filter((c2) => c2 !== col);
                if (destructiveApplies && !createdHere.has(key(q)) && !t.temp) {
                  report(
                    s,
                    "drop_column",
                    "high",
                    `Drops column ${col} from ${display(q)}: every value in that column is deleted permanently.`,
                    [
                      `-- 1) Remove every use of "${col}" from your app and deploy that first.`,
                      `-- 2) Prefer a reversible rename now, and drop it in a later migration:`,
                      `alter table ${display(q)} rename column ${col} to ${col}_deprecated;`,
                      `-- If the user confirmed the data can be deleted, keep the DROP and add above it:`,
                      `-- guardrails-ignore drop_column: <why this data can be deleted>`
                    ].join("\n")
                  );
                }
                break;
              }
              default:
                break;
            }
          }
          break;
        }
        case "RenameStmt": {
          if (n.renameType === "OBJECT_TABLE" && n.relation) {
            const from = rangeVarName(n.relation);
            const t = tables.get(key(from));
            if (t) {
              tables.delete(key(from));
              t.q = { schema: from.schema, name: n.newname };
              tables.set(key(t.q), t);
            }
          } else if (n.renameType === "OBJECT_COLUMN" && n.relation) {
            const t = tables.get(key(rangeVarName(n.relation)));
            if (t) {
              t.columns = t.columns.map((c) => c === n.subname ? n.newname : c);
              if (t.ownerColumn === n.subname) t.ownerColumn = n.newname;
            }
          }
          break;
        }
        case "AlterObjectSchemaStmt": {
          if (n.objectType === "OBJECT_TABLE" && n.relation) {
            const from = rangeVarName(n.relation);
            const t = tables.get(key(from));
            if (t) {
              tables.delete(key(from));
              t.q = { schema: n.newschema, name: from.name };
              tables.set(key(t.q), t);
            }
          }
          break;
        }
        case "DropStmt": {
          const objs = (n.objects ?? []).map(
            (o) => o.List ? nameList(o.List.items) : [strVal(o) ?? ""]
          );
          if (n.removeType === "OBJECT_TABLE") {
            for (const items of objs) {
              const q = listToName(items);
              const t = tables.get(key(q));
              if (destructiveApplies && !createdHere.has(key(q)) && !t?.temp) {
                report(
                  s,
                  "drop_table",
                  "high",
                  `Drops table ${display(q)}${n.behavior === "DROP_CASCADE" ? " with CASCADE (dependent views and foreign keys go too)" : ""}: all of its rows are deleted permanently.`,
                  [
                    `-- Safer: rename the table now and drop it later, once nothing uses it:`,
                    `alter table ${display(q)} rename to ${q.name}_deprecated;`,
                    `-- If the user confirmed the data can be deleted (and you have a backup), keep the DROP and add above it:`,
                    `-- guardrails-ignore drop_table: <why this data can be deleted>`
                  ].join("\n")
                );
              }
              tables.delete(key(q));
            }
          } else if (n.removeType === "OBJECT_VIEW") {
            for (const items of objs) views.delete(key(listToName(items)));
          } else if (n.removeType === "OBJECT_POLICY") {
            for (const items of objs) {
              const policy = items[items.length - 1];
              const q = listToName(items.slice(0, -1));
              tables.get(key(q))?.policies.delete(policy);
            }
          } else if (n.removeType === "OBJECT_SCHEMA") {
            for (const items of objs) {
              const schema = items[0];
              if (destructiveApplies && !schemasHere.has(schema)) {
                report(
                  s,
                  "drop_schema",
                  "high",
                  `Drops schema ${schema}${n.behavior === "DROP_CASCADE" ? " with CASCADE" : ""}: every table and row inside it is deleted.`,
                  `-- Remove this statement. To reset a local database use: supabase db reset (local only).
-- If the user confirmed it, add above it: -- guardrails-ignore drop_schema: <reason>`
                );
              }
              for (const [k, t] of tables) if (t.q.schema === schema) tables.delete(k);
            }
          } else if (n.removeType === "OBJECT_FUNCTION") {
            for (const target of dropFunctionTargets(n)) {
              const matching = dynamicCandidates.map((candidate, index) => ({ candidate, index, identity: candidate.kind === "function" ? createFunctionIdentity(candidate.node) : void 0 })).filter((entry) => entry.identity !== void 0);
              const remove = /* @__PURE__ */ new Set();
              if (target.argsUnspecified) {
                const sameName = matching.filter((entry) => entry.identity?.nameKey === target.nameKey);
                const signatures = new Set(sameName.map((entry) => entry.identity?.signature));
                if (signatures.size === 1) for (const entry of sameName) remove.add(entry.index);
              } else {
                for (const entry of matching) if (entry.identity?.signature === target.signature) remove.add(entry.index);
              }
              for (const index of [...remove].sort((a, b) => b - a)) dynamicCandidates.splice(index, 1);
            }
          }
          break;
        }
        case "DropdbStmt":
          if (destructiveApplies) {
            report(s, "drop_schema", "high", `Drops the whole database ${n.dbname}.`, `-- Remove this statement. Never drop the database from a migration.`);
          }
          break;
        case "TruncateStmt":
          for (const rv of n.relations ?? []) {
            const q = rangeVarName(rv.RangeVar ?? rv);
            if (destructiveApplies && !createdHere.has(key(q)) && !tables.get(key(q))?.temp) {
              report(
                s,
                "truncate",
                "high",
                `Empties table ${display(q)}: every row is deleted permanently.`,
                [
                  `-- Delete only the rows you mean:`,
                  `delete from ${display(q)} where <condition>;`,
                  `-- Test data belongs in supabase/seed.sql, which only runs on local resets.`
                ].join("\n")
              );
            }
          }
          break;
        case "DeleteStmt": {
          const q = rangeVarName(n.relation);
          if (destructiveApplies && !n.whereClause && !createdHere.has(key(q)) && !tables.get(key(q))?.temp) {
            report(
              s,
              "delete_without_where",
              "high",
              `Deletes every row in ${display(q)} (there is no WHERE clause).`,
              `delete from ${display(q)} where <condition that selects only the rows you mean>;`
            );
          }
          break;
        }
        case "UpdateStmt": {
          const q = rangeVarName(n.relation);
          if (destructiveApplies && !n.whereClause && !createdHere.has(key(q)) && !tables.get(key(q))?.temp) {
            const col = n.targetList?.[0]?.ResTarget?.name ?? "column";
            report(
              s,
              "update_without_where",
              file.kind === "adhoc" ? "high" : "medium",
              `Overwrites ${col} in every row of ${display(q)} (there is no WHERE clause).`,
              [
                `-- Backfilling a new column? Only touch rows that are not filled yet (safe to re-run):`,
                `update ${display(q)} set ${col} = <value> where ${col} is null;`,
                `-- Otherwise add a WHERE clause that selects only the rows you mean.`
              ].join("\n")
            );
          }
          break;
        }
        case "CreatePolicyStmt": {
          const t = tableFor(rangeVarName(n.table));
          const policy = {
            loc: locOf(s),
            cmd: (n.cmd_name ?? "all").toLowerCase(),
            roles: roleNames(n.roles),
            permissive: n.permissive !== false
          };
          t.policies.set(n.policy_name, policy);
          checkPolicy(s, n.policy_name, policy, n.qual, n.with_check, t, report);
          break;
        }
        case "AlterPolicyStmt": {
          const t = tableFor(rangeVarName(n.table));
          const existing = t.policies.get(n.policy_name);
          if (!existing) break;
          if (n.roles) existing.roles = roleNames(n.roles);
          checkPolicy(s, n.policy_name, existing, n.qual, n.with_check, t, report);
          break;
        }
        case "GrantStmt": {
          if (n.objtype !== "OBJECT_TABLE" || n.targtype !== "ACL_TARGET_OBJECT") break;
          const privs = (n.privileges ?? []).map((p) => p.AccessPriv?.priv_name ?? "");
          const coversSelect = privs.length === 0 || privs.includes("select");
          if (!coversSelect) break;
          const roles = roleNames(n.grantees);
          for (const o of n.objects ?? []) {
            const q = rangeVarName(o.RangeVar ?? o);
            const t = tableFor(q);
            for (const r of roles) {
              if (n.is_grant) t.revoked.delete(r);
              else t.revoked.add(r);
            }
          }
          break;
        }
        case "ViewStmt": {
          const q = rangeVarName(n.view);
          let securityInvoker = false;
          for (const opt of defElems(n.options)) {
            if (opt.name === "security_invoker") securityInvoker = boolOption(opt.arg);
          }
          views.set(key(q), { q, created: locOf(s), securityInvoker, refs: collectRangeVars(n.query) });
          break;
        }
        case "CreateFunctionStmt": {
          const names = nameList(n.funcname);
          const q = listToName(names);
          let definer = false;
          let searchPath = false;
          for (const opt of defElems(n.options)) {
            if (opt.name === "security") definer = boolOption(opt.arg);
            if (opt.name === "set" && opt.arg?.VariableSetStmt?.name === "search_path") searchPath = true;
          }
          functions.set(key(q), { q, created: locOf(s), definer, searchPath });
          dynamicCandidates.push({ statement: s, node: n, loc: locOf(s), kind: "function" });
          break;
        }
        case "DoStmt":
          dynamicCandidates.push({ statement: s, node: n, loc: locOf(s), kind: "do" });
          break;
        case "AlterFunctionStmt": {
          const q = listToName(nameList(n.func?.objname));
          const f = functions.get(key(q));
          if (!f) break;
          for (const opt of defElems(n.actions)) {
            if (opt.name === "security") f.definer = boolOption(opt.arg);
            if (opt.name === "set" && opt.arg?.VariableSetStmt?.name === "search_path") {
              f.searchPath = opt.arg.VariableSetStmt.kind !== "VAR_RESET";
            }
          }
          break;
        }
        default:
          break;
      }
    }
  }
  for (const t of tables.values()) {
    if (t.temp || !isExposed(t.q.schema, t.revoked)) continue;
    const name = display(t.q);
    if (!t.rls && t.rlsDisabledAt) {
      findings.push({
        ruleId: "rls_disabled_in_public",
        severity: "high",
        file: t.rlsDisabledAt.file,
        line: t.rlsDisabledAt.line,
        anchor: t.rlsDisabledAt.anchor,
        ignoreRange: t.rlsDisabledAt.ignoreRange,
        message: `Turns Row Level Security off for ${name}, so the table is open to anyone with your anon key.`,
        fix: [
          `-- Remove the DISABLE statement. If the app could not see its data, add a policy instead:`,
          `alter table ${name} enable row level security;`,
          t.ownerColumn ? ownerPolicies(name, t.q.name, t.ownerColumn).split("\n").slice(0, 2).join("\n") : `create policy "Anyone can read ${t.q.name}" on ${name}
  for select to anon, authenticated using (true);`
        ].join("\n")
      });
      continue;
    }
    if (!t.known || !t.created || t.rls) continue;
    if (t.policies.size > 0) {
      findings.push({
        ruleId: "policy_exists_rls_disabled",
        severity: "high",
        file: t.created.file,
        line: t.created.line,
        anchor: t.created.anchor,
        ignoreRange: t.created.ignoreRange,
        message: `${name} has ${t.policies.size} polic${t.policies.size === 1 ? "y" : "ies"} (${[...t.policies.keys()].map((p) => `"${p}"`).join(", ")}) but RLS is never enabled, so the policies are ignored and the table is open.`,
        fix: `alter table ${name} enable row level security;`
      });
    } else {
      findings.push({
        ruleId: "rls_disabled_in_public",
        severity: "high",
        file: t.created.file,
        line: t.created.line,
        anchor: t.created.anchor,
        ignoreRange: t.created.ignoreRange,
        message: `Table ${name} is created in the API-exposed "${t.q.schema}" schema without Row Level Security (RLS).`,
        fix: `-- Add right after the CREATE TABLE (same migration):
${enableRlsFix(t)}`
      });
    }
  }
  for (const t of tables.values()) {
    if (!t.known || t.temp || !t.rls || t.policies.size > 0 || !t.rlsEnabledAt) continue;
    if (!isExposed(t.q.schema, t.revoked)) continue;
    findings.push({
      ruleId: "rls_enabled_no_policy",
      severity: "low",
      file: t.rlsEnabledAt.file,
      line: t.rlsEnabledAt.line,
      anchor: t.rlsEnabledAt.anchor,
      ignoreRange: t.rlsEnabledAt.ignoreRange,
      message: `${display(t.q)} has RLS enabled but no policies, so the API can neither read nor write it.`,
      fix: t.ownerColumn ? `-- If the app should use this table, add policies (do not disable RLS):
${ownerPolicies(display(t.q), t.q.name, t.ownerColumn)}` : `-- Fine if only server code (service role) uses this table. Otherwise add a policy, e.g.:
create policy "Anyone can read ${t.q.name}" on ${display(t.q)}
  for select to anon, authenticated using (true);`
    });
  }
  for (const v of views.values()) {
    if (v.securityInvoker || !isExposed(v.q.schema, tables.get(key(v.q))?.revoked)) continue;
    const fix = `create or replace view ${display(v.q)} with (security_invoker = true) as
  <same select as before>;
-- or, for an existing view: alter view ${display(v.q)} set (security_invoker = true);`;
    if (v.refs.some((r) => r.schema === "auth" && r.name === "users")) {
      findings.push({
        ruleId: "auth_users_exposed",
        severity: "high",
        file: v.created.file,
        line: v.created.line,
        anchor: v.created.anchor,
        ignoreRange: v.created.ignoreRange,
        message: `View ${display(v.q)} reads auth.users and lives in an API-exposed schema, so user emails and metadata can be listed by anyone.`,
        fix: `-- Move the view to a private schema, or build a public.profiles table with only shareable columns:
create schema if not exists private;
alter view ${display(v.q)} set schema private;`
      });
      continue;
    }
    const protectedRefs = v.refs.filter((r) => tables.get(key(r))?.rls);
    findings.push({
      ruleId: "security_definer_view",
      severity: protectedRefs.length > 0 ? "high" : "medium",
      file: v.created.file,
      line: v.created.line,
      anchor: v.created.anchor,
      ignoreRange: v.created.ignoreRange,
      message: protectedRefs.length > 0 ? `View ${display(v.q)} reads ${protectedRefs.map(display).join(", ")} (protected by RLS) but runs with the view owner's rights, so it bypasses those policies for every visitor.` : `View ${display(v.q)} is in an API-exposed schema and runs with the view owner's rights instead of the caller's, so it ignores RLS on the tables it reads.`,
      fix
    });
  }
  findings.push(...analyzeDynamicSql(dynamicCandidates, { supabase: options.supabase, exposedSchemas: options.exposedSchemas }));
  for (const f of functions.values()) {
    if (!f.definer || f.searchPath) continue;
    findings.push({
      ruleId: "function_search_path_mutable",
      severity: "medium",
      file: f.created.file,
      line: f.created.line,
      anchor: f.created.anchor,
      ignoreRange: f.created.ignoreRange,
      message: `SECURITY DEFINER function ${display(f.q)} does not pin search_path, so callers can hijack which tables and functions it uses.`,
      fix: `-- Add  set search_path = ''  to the function definition, right after "security definer", and use
-- fully qualified names inside it (public.my_table, auth.uid()). For an existing function:
alter function ${display(f.q)} set search_path = '';`
    });
  }
  if (options.apiDisabled) {
    for (const f of findings) {
      if (!API_EXPOSURE_RULES.has(f.ruleId)) continue;
      f.severity = "low";
      f.message += " (The Data API is disabled in supabase/config.toml, so this matters only if your hosted project has it on.)";
    }
  }
  return findings;
}
function checkPolicy(s, name, policy, using, check, t, report) {
  const table = display(t.q);
  if (!policy.permissive) return;
  const apiRoles = policy.roles.filter((r) => API_ROLES.has(r));
  if (apiRoles.length === 0) return;
  const anyone = apiRoles.includes("public") || apiRoles.includes("anon");
  const who = anyone ? "anyone on the internet (no login needed)" : "any signed-in user (and anyone can sign up)";
  const cmd = policy.cmd;
  const isAlter = s.type === "AlterPolicyStmt";
  if (isAlter && using == null && check == null) return;
  const usingKnown = !isAlter || using != null;
  const checkKnown = !isAlter || check != null;
  if (referencesUserMetadata(using) || referencesUserMetadata(check)) {
    report(
      s,
      "rls_references_user_metadata",
      "high",
      `Policy "${name}" on ${table} reads user_metadata, which every user can edit for themselves.`,
      `-- Read roles from app_metadata (only your server can set it) instead:
--   (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
-- or keep roles in your own table protected by RLS.`
    );
  }
  const isStorage = t.q.schema === "storage" && t.q.name === "objects";
  const owner = isStorage ? "owner_id" : t.ownerColumn ?? "user_id";
  const ownerCond = isStorage ? `(select auth.uid())::text = owner_id` : `(select auth.uid()) = ${owner}`;
  const ownerNote = t.ownerColumn || isStorage ? "" : `
-- (Replace user_id with the column that stores the row's owner.)`;
  const recreate = (forCmd) => {
    const clauses = forCmd === "insert" ? `with check (${ownerCond})` : forCmd === "select" || forCmd === "delete" ? `using (${ownerCond})` : `using (${ownerCond})
  with check (${ownerCond})`;
    return `create policy "${name}" on ${table}
  for ${forCmd} to authenticated
  ${clauses};${ownerNote}`;
  };
  switch (cmd) {
    case "select": {
      if (!usingKnown || using && !isTautology(using)) return;
      const sensitive = t.columns.filter((c) => SENSITIVE_COLUMN.test(c));
      report(
        s,
        "rls_policy_always_true",
        sensitive.length > 0 ? "medium" : "low",
        sensitive.length > 0 ? `Policy "${name}" lets ${who} read every row of ${table}, including ${sensitive.join(", ")}.` : `Policy "${name}" lets ${who} read every row of ${table}. Fine for public content; not for private data.`,
        sensitive.length > 0 ? `-- If only the owner should see these rows:
${recreate("select")}
-- If the table must be public, move ${sensitive.join(", ")} to a separate table with stricter policies.` : `-- If this data is private, limit reads to the owner:
${recreate("select")}`,
        sensitive.length > 0 ? "Anyone covered by this policy can download every row, so personal data like emails or phone numbers can be scraped in one request." : "Everyone covered by this policy can read every row: right for public content (usernames, blog posts), wrong for anything private."
      );
      return;
    }
    case "insert": {
      if (!checkKnown) return;
      if (!check || isTautology(check)) {
        report(
          s,
          "rls_policy_always_true",
          "medium",
          `Policy "${name}" lets ${who} insert any row into ${table}, including rows that claim to belong to someone else.`,
          `-- Only let users insert rows they own:
${recreate("insert")}
-- A public form (waitlist, contact) may intend this; then add rate limiting or a captcha.`
        );
      } else if (classifyIdentity(check) === "none" && t.ownerColumn) {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          `Policy "${name}" lets ${who} insert rows into ${table} without checking that ${t.ownerColumn} is their own id.`,
          recreate("insert")
        );
      }
      return;
    }
    case "update":
    case "delete":
    case "all": {
      const verb = cmd === "delete" ? "delete" : cmd === "update" ? "change" : "read, change and delete";
      if (!usingKnown) {
        if (check && isTautology(check) && cmd !== "delete") {
          report(
            s,
            "rls_policy_missing_owner_check",
            "medium",
            `Policy "${name}" has WITH CHECK (true), so users can rewrite their rows to belong to someone else in ${table}.`,
            recreate(cmd)
          );
        }
        return;
      }
      if (!using || isTautology(using)) {
        report(
          s,
          "rls_policy_always_true",
          "high",
          `Policy "${name}" lets ${who} ${verb} every row of ${table}${using ? "" : " (a permissive policy without USING matches every row)"}.`,
          `-- Only let users ${verb} their own rows:
${recreate(cmd)}`
        );
        return;
      }
      const cls = classifyIdentity(using);
      if (cls !== "identity") {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          cls === "login-only" ? `Policy "${name}" only checks that the user is logged in, so any user can ${verb} other users' rows in ${table}.` : `Policy "${name}" never checks who the user is, so ${who} can ${verb} any matching row in ${table}.`,
          recreate(cmd)
        );
        return;
      }
      if ((cmd === "update" || cmd === "all") && check && isTautology(check)) {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          `Policy "${name}" has WITH CHECK (true), so users can rewrite their rows to belong to someone else in ${table}.`,
          recreate(cmd)
        );
      }
      return;
    }
    default:
      return;
  }
}

// src/types.ts
var SEVERITY_RANK = { low: 1, medium: 2, high: 3 };

// src/check.ts
var IGNORE_RE = /(?:--|\/\/|#|\/\*|<!--)\s*guardrails-ignore\s+([a-z0-9_]+(?:\s*,\s*[a-z0-9_]+)*)\s*(?::\s*(.*?))?\s*(?:\*\/|-->)?\s*$/i;
function parseIgnoreDirectives(content) {
  const out = /* @__PURE__ */ new Map();
  content.split("\n").forEach((line, i) => {
    const m = line.match(IGNORE_RE);
    if (m) out.set(i + 1, { rules: m[1].split(",").map((r) => r.trim().toLowerCase()), reason: (m[2] ?? "").trim() });
  });
  return out;
}
function activeFindings(findings) {
  return findings.filter((f) => !f.ignored && !f.baselined);
}
function failing(findings, failOn) {
  return activeFindings(findings).filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[failOn]);
}
function loadBaseline(config) {
  const file = path5.resolve(config.dir, config.baseline);
  if (!fs4.existsSync(file)) return /* @__PURE__ */ new Set();
  try {
    const json = JSON.parse(fs4.readFileSync(file, "utf8"));
    return new Set((json.findings ?? []).map((f) => f.fingerprint));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function readFile(abs, overrides) {
  if (overrides?.has(abs)) return overrides.get(abs);
  try {
    return fs4.readFileSync(abs, "utf8");
  } catch {
    return void 0;
  }
}
function fingerprintFor(base, occurrence) {
  return (0, import_node_crypto.createHash)("sha1").update(`${base}\0${occurrence}`).digest("hex").slice(0, 16);
}
async function runCheck(opts) {
  await initParser();
  const cwd = path5.resolve(opts.cwd);
  const config = opts.config ?? loadConfig(cwd);
  const rel2 = (abs) => toPosix(path5.relative(cwd, abs)) || path5.basename(abs);
  const contents = /* @__PURE__ */ new Map();
  const include = (abs) => !isIgnoredPath(abs, config);
  const sqlFiles = new Set(opts.sqlFiles.filter(include));
  const otherFiles = new Set(opts.otherFiles.filter(include));
  for (const abs of opts.overrides?.keys() ?? []) {
    if (!include(abs)) continue;
    if (abs.endsWith(".sql")) sqlFiles.add(abs);
    else otherFiles.add(abs);
  }
  const raw = [];
  const projectSupabase = config.supabase ?? isSupabaseProject(cwd);
  for (const group of groupSqlFiles([...sqlFiles])) {
    const inputs = group.files.map((f) => {
      const content = readFile(f.abs, opts.overrides);
      if (content === void 0) return void 0;
      contents.set(rel2(f.abs), content);
      return { path: rel2(f.abs), content, kind: opts.adhocFiles?.has(f.abs) ? "adhoc" : f.kind };
    }).filter((x) => x !== void 0);
    const supabase = config.supabase ?? (group.supabaseRoot ? true : projectSupabase);
    const exposedSchemas = config.exposedSchemas ?? (group.supabaseRoot ? readExposedSchemas(group.supabaseRoot) : ["public"]);
    const apiDisabled = !opts.remoteTarget && group.supabaseRoot !== void 0 && readApiDisabled(group.supabaseRoot);
    raw.push(...analyzeSql(inputs, { supabase, exposedSchemas, apiDisabled }));
    for (const input of inputs) raw.push(...scanSecrets(input.path, input.content, { clientSourceDirs: [] }));
  }
  if (otherFiles.size > 0) {
    const hints = projectHints(cwd, cwd);
    for (const abs of otherFiles) {
      const content = readFile(abs, opts.overrides);
      if (content === void 0) continue;
      contents.set(rel2(abs), content);
      raw.push(...scanSecrets(rel2(abs), content, hints, () => isGitIgnored(abs)));
    }
  }
  const only = opts.onlyFiles ? new Set([...opts.onlyFiles].map(rel2)) : void 0;
  const baseline = opts.useBaseline === false ? /* @__PURE__ */ new Set() : loadBaseline(config);
  const directivesCache = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Map();
  const findings = [];
  for (const r of raw) {
    const override = config.rules[r.ruleId];
    if (override === "off") continue;
    const severity = override ?? r.severity;
    const base = `${r.ruleId}\0${r.file}\0${r.anchor}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const fingerprint = fingerprintFor(base, n);
    if (only && !only.has(r.file)) continue;
    const finding = {
      ruleId: r.ruleId,
      severity,
      file: r.file,
      line: r.line,
      message: r.message,
      why: r.why ?? RULES_BY_ID.get(r.ruleId)?.why ?? "",
      fix: r.fix,
      fingerprint
    };
    let directives = directivesCache.get(r.file);
    if (!directives) {
      directives = parseIgnoreDirectives(contents.get(r.file) ?? "");
      directivesCache.set(r.file, directives);
    }
    for (let line = r.ignoreRange[0]; line <= r.ignoreRange[1]; line++) {
      const d = directives.get(line);
      if (!d || !d.rules.includes(r.ruleId)) continue;
      if (d.reason.length >= 3) finding.ignored = { reason: d.reason };
      else finding.ignoreProblem = `An ignore comment for ${r.ruleId} was found on line ${line}, but it has no reason. Write it as: -- guardrails-ignore ${r.ruleId}: <why this is safe>`;
      break;
    }
    if (baseline.has(fingerprint)) finding.baselined = true;
    else if (opts.localBaseline && baseline.size && config.dir !== cwd) {
      const local = toPosix(path5.relative(config.dir, path5.resolve(cwd, r.file)));
      if (!local.startsWith("../") && !path5.isAbsolute(local)) {
        const localBase = `${r.ruleId}\0${local}\0${r.anchor}`;
        const localPrint = fingerprintFor(localBase, n);
        if (baseline.has(localPrint)) finding.baselined = true;
      }
    }
    findings.push(finding);
  }
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return { findings, config, filesChecked: sqlFiles.size + otherFiles.size };
}
async function checkTargets(targets, cwd, extra = {}) {
  const config = extra.config ?? loadConfig(cwd);
  const { sqlFiles, otherFiles } = discoverFiles(targets.length ? targets : ["."], cwd);
  return runCheck({ cwd, sqlFiles, otherFiles, config, ...extra });
}

// src/doctor.ts
var import_node_child_process2 = require("node:child_process");
var fs5 = __toESM(require("node:fs"));
var path6 = __toESM(require("node:path"));
function readJson(file) {
  try {
    return { value: JSON.parse(fs5.readFileSync(file, "utf8")), malformed: false };
  } catch {
    return { value: void 0, malformed: true };
  }
}
function collectCommands(value, out = []) {
  if (Array.isArray(value)) {
    for (const v of value) collectCommands(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "command" && typeof v === "string") out.push(v);
      else collectCommands(v, out);
    }
  }
  return out;
}
function inGitRepo(cwd) {
  try {
    (0, import_node_child_process2.execFileSync)("git", ["rev-parse", "--is-inside-work-tree"], { cwd, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}
function tracked(cwd, rel2) {
  try {
    (0, import_node_child_process2.execFileSync)("git", ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", rel2], { cwd, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}
function nodeTarget(command, cwd) {
  const expanded = command.replace(/\$\{CLAUDE_PROJECT_DIR\}|\$CLAUDE_PROJECT_DIR/g, cwd).replace(/\$\{CURSOR_PROJECT_DIR\}|\$CURSOR_PROJECT_DIR/g, cwd);
  const m = expanded.match(/(?:^|\s)node\s+(?:"([^"]+)"|'([^']+)'|([^\s]+))/);
  const target = m?.[1] ?? m?.[2] ?? m?.[3];
  if (!target) return void 0;
  return path6.resolve(cwd, target);
}
function rel(cwd, file) {
  return path6.relative(cwd, file).split(path6.sep).join("/");
}
function ignoresVendor(cwd) {
  const file = path6.join(cwd, ".gitignore");
  if (!fs5.existsSync(file)) return false;
  return fs5.readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.trim()).some((line) => /^\/?\.supabase-guardrails\/?$/.test(line));
}
function hookTarget(cwd, command) {
  let target = nodeTarget(command, cwd);
  if (command.includes(".supabase-guardrails/hook.cjs")) target = path6.join(cwd, ".supabase-guardrails", "hook.cjs");
  if (command.includes(".supabase-guardrails/cli.cjs")) target = path6.join(cwd, ".supabase-guardrails", "cli.cjs");
  return target;
}
function checkLauncherTarget(cwd, command) {
  const out = [];
  if (/\bnpx\b/.test(command) && command.includes("supabase-guardrails")) {
    out.push({
      level: "FAIL",
      message: `hook command uses npx. It needs a version published to npm, and npx may be slow or unavailable in cloud agents. Fix: run init without --hook-command and commit .supabase-guardrails/.`
    });
    return out;
  }
  const target = hookTarget(cwd, command);
  if (!target) {
    out.push({ level: "WARN", message: `could not verify custom hook command "${command}". Fix: make sure it works in a fresh clone without npm install.` });
    return out;
  }
  const targetRel = rel(cwd, target);
  if (!fs5.existsSync(target)) {
    out.push({ level: "FAIL", message: `${targetRel || target} does not exist. Fix: run supabase-guardrails init and commit the generated hook files.` });
    return out;
  }
  const vendorDir = path6.join(cwd, ".supabase-guardrails");
  const usesProjectLauncher = target === path6.join(vendorDir, "hook.cjs") || target === path6.join(vendorDir, "cli.cjs");
  if (usesProjectLauncher) {
    for (const name of ["cli.cjs", "libpg-query.wasm"]) {
      if (!fs5.existsSync(path6.join(vendorDir, name))) {
        out.push({
          level: "FAIL",
          message: `.supabase-guardrails/${name} is missing in a fresh clone. Fix: run supabase-guardrails init without --no-vendor and commit .supabase-guardrails/. If this project intentionally uses --no-vendor, npm install must run before agents start.`
        });
      }
    }
  } else if (targetRel.includes("node_modules/")) {
    out.push({
      level: "FAIL",
      message: `${targetRel} is inside node_modules, which is absent in a fresh clone. Fix: run supabase-guardrails init without --no-vendor and commit .supabase-guardrails/.`
    });
  }
  return out;
}
function inspectProject(cwd, options = {}) {
  const items = [];
  const untracked = [];
  const modified = [];
  const major = Number(process.versions.node.split(".")[0]);
  if (major >= 18) items.push({ level: "OK", message: `Node.js ${process.versions.node} satisfies the required >=18.` });
  else items.push({ level: "FAIL", message: `Node.js ${process.versions.node} is too old. Fix: use Node.js 18 or newer.` });
  const codex = path6.join(cwd, ".codex", "hooks.json");
  const configs = [codex, path6.join(cwd, ".cursor", "hooks.json"), path6.join(cwd, ".claude", "settings.json")];
  const existing = configs.filter((file) => fs5.existsSync(file));
  const commands = [];
  for (const file of existing) {
    const parsed = readJson(file);
    if (parsed.malformed) {
      items.push({ level: "FAIL", message: `${rel(cwd, file)} is not valid JSON. Fix: correct the file, then run supabase-guardrails doctor again.` });
    }
    const ours = collectCommands(parsed.value ?? {}).filter((command) => command.includes("supabase-guardrails") || command.includes(".supabase-guardrails"));
    if (file === codex && ours.length) {
      items.push({ level: "WARN", message: "Codex skips hooks until you trust the project and review and trust the hook in /hooks. Doctor cannot verify trust." });
    }
    commands.push(...ours);
  }
  if (existing.length === 0) {
    items.push({ level: "FAIL", message: "no hook settings file was found. Fix: run supabase-guardrails init and commit .cursor/hooks.json, .claude/settings.json or .codex/hooks.json." });
  } else if (commands.length === 0) {
    items.push({ level: "FAIL", message: "the existing hook settings have no supabase-guardrails hook command. Fix: run supabase-guardrails init." });
  } else {
    items.push({ level: "OK", message: `found ${commands.length} supabase-guardrails hook command${commands.length === 1 ? "" : "s"}.` });
  }
  const directTargets = [];
  for (const command of [...new Set(commands)]) {
    items.push(...checkLauncherTarget(cwd, command));
    const target = hookTarget(cwd, command);
    if (!target || !fs5.existsSync(target)) continue;
    const targetRel = rel(cwd, target);
    const insideProject = targetRel !== ".." && !targetRel.startsWith("../") && !path6.isAbsolute(targetRel);
    if (insideProject && !targetRel.includes("node_modules/")) directTargets.push(targetRel);
  }
  const git = inGitRepo(cwd);
  if (!git) {
    items.push({ level: "FAIL", message: "this folder is not a git repository. Fix: commit the hook settings and .supabase-guardrails/ so cloud agents receive them." });
  } else {
    const mustTrack = existing.map((file) => rel(cwd, file));
    mustTrack.push(...directTargets);
    const vendorDir = path6.join(cwd, ".supabase-guardrails");
    if (fs5.existsSync(vendorDir)) {
      for (const name of ["hook.cjs", "cli.cjs", "libpg-query.wasm", "version.json"]) {
        const file = path6.join(vendorDir, name);
        if (fs5.existsSync(file)) mustTrack.push(rel(cwd, file));
      }
    }
    const files = [...new Set(mustTrack)];
    if (options.untrackedAsNext && files.length) {
      for (const flags of [[], ["--cached"]]) {
        const args = ["--literal-pathspecs", "diff", ...flags, "--relative", "--no-renames", "--name-only", "-z", "--", ...files];
        const changed = new Set((0, import_node_child_process2.execFileSync)("git", args, { cwd, encoding: "utf8" }).split("\0"));
        modified.push(...files.filter((file) => changed.has(file)));
      }
    }
    for (const file of files) {
      if (tracked(cwd, file)) items.push({ level: "OK", message: `${file} is tracked by git.` });
      else if (options.untrackedAsNext) untracked.push(file);
      else items.push({ level: "FAIL", message: `${file} is not tracked by git. Fix: git add ${file} and commit it.` });
    }
  }
  if (ignoresVendor(cwd)) {
    items.push({ level: "FAIL", message: ".gitignore ignores .supabase-guardrails/. Fix: remove that ignore rule, or add a negation for the files, then commit them." });
  }
  const unique = items.filter((item, index) => items.findIndex((other) => other.level === item.level && other.message === item.message) === index);
  const problems = unique.filter((item) => item.level === "FAIL").length;
  const lines = unique.map((item) => `${item.level} ${item.message}`);
  lines.push(problems === 0 ? "doctor: no problems found." : `doctor: ${problems} problem${problems === 1 ? "" : "s"} found.`);
  return { lines, problems, untracked, modified };
}
function shellQuote(file) {
  return /^[A-Za-z0-9_./-]+$/.test(file) ? file : `'${file.replace(/'/g, `'\\''`)}'`;
}
function runDoctor(cwd, options = {}) {
  const result = inspectProject(cwd, options);
  const summary = result.lines[result.lines.length - 1];
  for (const line of result.lines.slice(0, -1)) console.log(line);
  const pending = /* @__PURE__ */ new Set([...result.untracked, ...result.modified]);
  if (pending.size > 0) {
    const paths = [...pending].sort().map(shellQuote).join(" ");
    console.log(`Next: commit these files so hooks work in a fresh clone: git --literal-pathspecs add -- ${paths} && git --literal-pathspecs commit -m "Add database guardrails" -- ${paths}`);
  }
  if (summary) console.log(summary);
  return result.problems === 0 ? 0 : 1;
}

// src/hooks.ts
var import_node_crypto2 = require("node:crypto");
var fs8 = __toESM(require("node:fs"));
var os = __toESM(require("node:os"));
var path9 = __toESM(require("node:path"));

// src/codex.ts
var fs6 = __toESM(require("node:fs"));
var path7 = __toESM(require("node:path"));
function locate(lines, pattern, start, eof = false) {
  if (!pattern.length) return lines.length;
  const last = lines.length - pattern.length;
  for (const normalize2 of [(s) => s, (s) => s.trimEnd(), (s) => s.trim()]) {
    for (let i = eof ? last : start; i >= start && i <= last; i++) {
      if (pattern.every((line, j) => normalize2(line) === normalize2(lines[i + j]))) return i;
    }
  }
  return -1;
}
function update(text, body) {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const result = [];
  const appends = [];
  let cursor = 0;
  let search = 0;
  for (let i = 0; i < body.length; ) {
    if (body[i].startsWith("@@")) {
      const anchor = body[i++].slice(2).trimStart();
      if (anchor) {
        search = locate(lines, [anchor], search) + 1;
        if (!search) throw new Error("Cannot reconstruct apply_patch: anchor did not match");
      }
    }
    const before = [];
    const after = [];
    while (i < body.length && !body[i].startsWith("@@") && body[i] !== "*** End of File") {
      const line = body[i++] || " ";
      if (!" +-".includes(line[0])) throw new Error("Invalid apply_patch line");
      if (line[0] !== "+") before.push(line.slice(1));
      if (line[0] !== "-") after.push(line.slice(1));
    }
    if (!before.length && !after.length) throw new Error("Empty apply_patch hunk");
    const eof = body[i] === "*** End of File";
    if (eof) i++;
    if (!before.length) {
      appends.push(after.join("\n"));
      continue;
    }
    let at = locate(lines, before, search, eof);
    if (at < 0 && before.at(-1) === "") {
      before.pop();
      if (after.at(-1) === "") after.pop();
      at = locate(lines, before, search, eof);
    }
    if (at < 0) throw new Error("Cannot reconstruct apply_patch: context did not match");
    if (at > cursor) result.push(lines.slice(cursor, at).join("\n"));
    if (after.length) result.push(after.join("\n"));
    cursor = at + before.length;
    search = cursor;
  }
  if (cursor < lines.length) result.push(lines.slice(cursor).join("\n"));
  return result.concat(appends).join("\n") + "\n";
}
function inProject(root, file, changes) {
  const rel2 = path7.relative(root, file);
  if (path7.isAbsolute(rel2) || rel2 === ".." || rel2.startsWith(".." + path7.sep)) return false;
  let current = root;
  for (const part of rel2.split(path7.sep)) {
    current = path7.join(current, part);
    const stat = fs6.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) break;
    if (stat.isSymbolicLink()) return false;
    if (current !== file && !stat.isDirectory()) return changes?.get(current) === null;
    if (current === file && !stat.isFile()) return false;
  }
  return true;
}
function patchFiles(command, cwd, root) {
  const renamed = /* @__PURE__ */ new Set();
  const lines = command.trim().split(/\r?\n/);
  if (lines.shift() !== "*** Begin Patch" || lines.pop() !== "*** End Patch") throw new Error("Invalid apply_patch envelope");
  const files = /* @__PURE__ */ new Map();
  for (let i = 0; i < lines.length; ) {
    const header = /^\*\*\* (Add|Update|Delete) File: (.+)$/.exec(lines[i++]);
    if (!header) throw new Error("Invalid apply_patch header");
    const file = path7.resolve(cwd, header[2]);
    if (header[1] === "Delete") {
      if (inProject(root, file, files)) files.set(file, null);
      continue;
    }
    let target = file;
    if (lines[i]?.startsWith("*** Move to: ")) target = path7.resolve(cwd, lines[i++].slice(13));
    const start = i;
    while (i < lines.length && (!lines[i].startsWith("*** ") || lines[i] === "*** End of File")) i++;
    if (!inProject(root, file, files) || target !== file && !inProject(root, target, files)) {
      process.stderr.write("supabase-guardrails: skipped patch path outside the project or through a link\n");
      continue;
    }
    const body = lines.slice(start, i);
    if (header[1] === "Add") {
      if (body.some((line) => !line.startsWith("+"))) throw new Error("Invalid apply_patch addition");
      files.set(file, body.map((line) => line.slice(1)).join("\n") + "\n");
    } else {
      const current = files.has(file) ? files.get(file) : fs6.readFileSync(file, "utf8");
      if (current == null) throw new Error("Missing apply_patch source");
      if (target !== file) {
        files.set(file, null);
        if (path7.dirname(target) === path7.dirname(file) && target.endsWith(".sql")) renamed.add(file);
      }
      files.set(target, update(current, body));
    }
  }
  return { files, renamed };
}
function codexRoot(cwd) {
  for (let dir = cwd; ; dir = path7.dirname(dir)) {
    if (fs6.existsSync(path7.join(dir, ".git"))) return dir;
    if (path7.dirname(dir) === dir) return cwd;
  }
}
function* shellPatches(command) {
  const header = /(?:^|&&|\|\||;)[ \t]*apply_patch[ \t]+<<[ \t]*(['"]?)(\w+)\1[ \t]*\r?\n/gm;
  for (const match of command.matchAll(header)) {
    const start = match.index + match[0].length;
    if (!command.startsWith("*** Begin Patch", start)) continue;
    const end = new RegExp("^" + match[2] + "\r?$", "m").exec(command.slice(start));
    if (!end) continue;
    const body = command.slice(start, start + end.index).trimEnd();
    if (body.endsWith("*** End Patch")) yield { body, prefix: command.slice(0, match.index) };
  }
}

// src/report.ts
var useColor = () => !!process.stdout.isTTY && !process.env.NO_COLOR;
var paint = (code, s) => useColor() ? `\x1B[${code}m${s}\x1B[0m` : s;
var SEV_LABEL = { high: "HIGH", medium: "MEDIUM", low: "LOW" };
var SEV_COLOR = { high: "1;31", medium: "1;33", low: "2" };
function indent(text, pad) {
  return text.split("\n").map((l) => pad + l).join("\n");
}
function summarize(findings) {
  const s = { high: 0, medium: 0, low: 0, ignored: 0, baselined: 0 };
  for (const f of findings) {
    if (f.ignored) s.ignored++;
    else if (f.baselined) s.baselined++;
    else s[f.severity]++;
  }
  return s;
}
function formatText(findings, opts) {
  const min = SEVERITY_RANK[opts.minSeverity ?? "low"];
  const active = activeFindings(findings);
  const shown = active.filter((f) => SEVERITY_RANK[f.severity] >= min);
  const out = [];
  for (const f of shown) {
    out.push(`${paint("1", `${f.file}:${f.line}`)}  ${paint(SEV_COLOR[f.severity], SEV_LABEL[f.severity])}  ${paint("36", f.ruleId)}`);
    out.push(indent(f.message, "  "));
    out.push(indent(`Why: ${f.why}`, "  "));
    out.push(paint("2", "  Fix:"));
    out.push(indent(f.fix, "    "));
    if (f.ignoreProblem) out.push(paint("33", indent(f.ignoreProblem, "  ")));
    out.push("");
  }
  const ignored = findings.filter((f) => f.ignored);
  if (ignored.length) {
    out.push(paint("2", `Ignored with a reason (${ignored.length}):`));
    for (const f of ignored) out.push(paint("2", `  ${f.file}:${f.line} ${f.ruleId}: "${f.ignored.reason}"`));
    out.push("");
  }
  const s = summarize(findings);
  const fails = failing(findings, opts.failOn);
  const parts = [`${s.high} high`, `${s.medium} medium`, `${s.low} low`];
  const extra = [s.ignored ? `${s.ignored} ignored` : "", s.baselined ? `${s.baselined} in baseline` : ""].filter(Boolean);
  out.push(`${opts.filesChecked} file${opts.filesChecked === 1 ? "" : "s"} checked: ${parts.join(", ")}${extra.length ? ` (${extra.join(", ")})` : ""}.`);
  if (fails.length) {
    out.push(paint("1;31", `Failed: ${fails.length} finding${fails.length === 1 ? "" : "s"} at or above "${opts.failOn}".`));
  } else if (active.length === 0) {
    out.push(paint("32", "No problems found."));
  } else {
    out.push(paint("32", `Passed (nothing at or above "${opts.failOn}").`));
  }
  return out.join("\n");
}
function formatJson(findings, opts) {
  return JSON.stringify(
    { summary: summarize(findings), failOn: opts.failOn, filesChecked: opts.filesChecked, findings },
    null,
    2
  );
}
function escapeData(s) {
  return s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}
function escapeProp(s) {
  return escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
}
function formatGithub(findings, pathPrefix = "") {
  const level = { high: "error", medium: "warning", low: "notice" };
  const prefix = pathPrefix && !pathPrefix.endsWith("/") ? `${pathPrefix}/` : pathPrefix;
  return activeFindings(findings).map((f) => {
    const title = `${SEV_LABEL[f.severity]} ${f.ruleId}`;
    const body = `${f.message}
Why: ${f.why}
Fix:
${f.fix}`;
    return `::${level[f.severity]} file=${escapeProp(prefix + f.file)},line=${f.line},title=${escapeProp(title)}::${escapeData(body)}`;
  }).join("\n");
}
function formatMarkdownSummary(findings, failOn) {
  const s = summarize(findings);
  const active = activeFindings(findings);
  const lines = [
    `## Supabase Guardrails`,
    "",
    `**${s.high} high**, ${s.medium} medium, ${s.low} low${s.ignored ? `, ${s.ignored} ignored with a reason` : ""}${s.baselined ? `, ${s.baselined} in baseline` : ""}. Fails on: \`${failOn}\`.`,
    ""
  ];
  if (active.length) {
    lines.push("| Severity | Location | Rule | Problem |", "| --- | --- | --- | --- |");
    for (const f of active) {
      lines.push(`| ${SEV_LABEL[f.severity]} | \`${f.file}:${f.line}\` | \`${f.ruleId}\` | ${f.message.replace(/\|/g, "\\|")} |`);
    }
    lines.push("");
  }
  const ignored = findings.filter((f) => f.ignored);
  if (ignored.length) {
    lines.push("<details><summary>Ignored with a reason (review these)</summary>", "");
    for (const f of ignored) lines.push(`- \`${f.file}:${f.line}\` \`${f.ruleId}\`: ${f.ignored.reason}`);
    lines.push("", "</details>", "");
  }
  lines.push(
    "Tip: also run Supabase's own Security Advisor against a real database (`supabase db advisors`), which sees things a static check cannot."
  );
  return lines.join("\n");
}
function formatAgentMessage(findings, ctx) {
  const list = findings.slice().sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.line - b.line).slice(0, 6);
  const level = list.every((f) => f.severity === "high") ? "high-severity " : "";
  const problems = `${list.length} ${level}database safety problem${list.length === 1 ? "" : "s"}`;
  const next = ctx.what === "command" || ctx.what === "SQL" ? "Nothing was executed. Follow the fix below: retry only with the corrected version, or stop and tell the user if the fix says the agent should not run this." : `Nothing was written. Fix the problem${list.length === 1 ? "" : "s"} below and retry right away; keep the rest of your change as it is.`;
  const head = ctx.action === "blocked" ? `supabase-guardrails BLOCKED this ${ctx.what} (${ctx.target}): ${problems}. ${next}` : `supabase-guardrails found ${list.length} possible database safety problem${list.length === 1 ? "" : "s"} in ${ctx.target}. The ${ctx.what} went through. Unless the user asked for exactly this, fix it now using the snippet below.`;
  const body = list.map((f, i) => {
    const line = f.line > 0 ? `line ${f.line}` : "";
    const where = ctx.showFile ? ` (${f.file}${line ? `, ${line}` : ""})` : line ? ` (${line})` : "";
    return [
      `${i + 1}. [${SEV_LABEL[f.severity]}] ${f.ruleId}${where}: ${f.message}`,
      `   Why it matters: ${f.why}`,
      `   Fix:`,
      indent(f.fix, "     "),
      ...f.ignoreProblem ? [`   Note: ${f.ignoreProblem}`] : []
    ].join("\n");
  });
  const tail = ctx.what === "command" ? "Do not try to work around this check. If the user explicitly wants this, tell them what it does and let them run it themselves." : "Do not disable RLS or this check to make the error go away. Only if the user has explicitly confirmed this exact behavior, put the comment `-- guardrails-ignore <rule_id>: <the user's reason>` on the line above the statement (use // in code files), and tell the user you did.";
  return [head, "", ...body, "", tail].join("\n");
}
function formatUserMessage(findings, action) {
  const top = findings.slice().sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])[0];
  if (!top) return "";
  const more = findings.length > 1 ? ` (+${findings.length - 1} more)` : "";
  const verb = action === "blocked" ? "blocked" : "flagged";
  return `supabase-guardrails ${verb}: ${top.message} [${top.ruleId}]${more}. The agent was told how to fix it.`;
}
function ruleDocs(ruleId) {
  const r = RULES_BY_ID.get(ruleId);
  if (!r) return void 0;
  return [
    `${r.id} (${r.severity}${r.severityNote ? `; ${r.severityNote}` : ""})`,
    r.title,
    r.splinter ? `Supabase Security Advisor equivalent: ${r.splinter}` : "",
    "",
    `Why: ${r.why}`,
    "",
    r.details
  ].filter((l, i) => l !== "" || i > 1).join("\n");
}

// src/shell.ts
var fs7 = __toESM(require("node:fs"));
var path8 = __toESM(require("node:path"));
var SQL_KEYWORDS = /\b(drop|truncate|delete|update|alter|create|grant|revoke|insert)\b/i;
var COMMAND_LABEL = "(shell command)";
function commandFinding(ruleId, message, fix) {
  const info = ruleInfo(ruleId);
  return { ruleId, severity: info.severity, file: COMMAND_LABEL, line: 0, message, why: info.why, fix, fingerprint: ruleId };
}
function migrationDeletion(target) {
  return commandFinding(
    "migration_file_deleted",
    `Deletes migration file(s): ${target}`,
    "If the migration was already applied (locally or remotely), keep the file and write a new migration that reverses it.\nIf it was never applied anywhere, deleting it is fine."
  );
}
function decide(findings, failOn) {
  const active = activeFindings(findings);
  if (active.some((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[failOn])) return "deny";
  if (active.some((f) => f.severity === "medium")) return "ask";
  return "allow";
}
function extractSql(command, cwd) {
  const out = [];
  let rest = command;
  for (const m of command.matchAll(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n([\s\S]*?)\n\s*\2\b/g)) {
    out.push(m[3]);
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g)) {
    const s = m[1] !== void 0 ? m[1].replace(/\\(["\\$`])/g, "$1") : m[2];
    if (SQL_KEYWORDS.test(s) && /\s/.test(s.trim())) out.push(s);
  }
  for (const m of rest.matchAll(/(?:^|\s)(?:-f|--file(?:=|\s+))\s*([^\s;&|]+\.sql)\b/g)) {
    const file = path8.resolve(cwd, m[1].replace(/^['"]|['"]$/g, ""));
    try {
      out.push(fs7.readFileSync(file, "utf8"));
    } catch {
    }
  }
  return out.filter((s) => SQL_KEYWORDS.test(s));
}
async function analyzeSqlText(sql, cwd, config, mode) {
  if (mode.kind === "adhoc") {
    const virtual2 = path8.join(cwd, "__guardrails_adhoc__.sql");
    const res2 = await runCheck({
      cwd,
      sqlFiles: [],
      otherFiles: [],
      config: { ...config, ignorePaths: [] },
      overrides: /* @__PURE__ */ new Map([[virtual2, sql]]),
      onlyFiles: /* @__PURE__ */ new Set([virtual2]),
      adhocFiles: /* @__PURE__ */ new Set([virtual2]),
      useBaseline: false
    });
    return res2.findings.map((f) => ({ ...f, file: mode.label }));
  }
  const existing = migrationFiles(mode.supabaseRoot);
  const virtual = path8.join(mode.supabaseRoot, "supabase", "migrations", "99999999999999_guardrails_pending.sql");
  const res = await runCheck({
    cwd,
    sqlFiles: existing,
    remoteTarget: mode.remoteTarget,
    otherFiles: [],
    config,
    overrides: /* @__PURE__ */ new Map([[virtual, sql]]),
    onlyFiles: /* @__PURE__ */ new Set([virtual]),
    useBaseline: false
  });
  return res.findings.map((f) => ({ ...f, file: mode.label }));
}
var CD_FLAGS = String.raw`(?:-[LPe@]+[ \t]+)*(?:--[ \t]+)?`;
var CD_STRICT = new RegExp(String.raw`(?:^|&&|;|\|\|)\s*cd\s+${CD_FLAGS}("[^"]+"|'[^']+'|[^\s;&|]+)`, "g");
var CD_LOOSE = new RegExp(String.raw`(?:(?:^|&&|;|\||\n|\(|\{)\s*(?:cd|pushd)\s+${CD_FLAGS}|\bgit\s+-C\s+)("[^"]+"|'[^']+'|[^\s;&|)}]+)`, "g");
function cdTarget(raw) {
  const target = raw.replace(/^["']|["']$/g, "");
  return target === "-" || target.startsWith("~") || target.includes("$") ? void 0 : target;
}
function visitedDirs(command, cwd) {
  const dirs = [cwd];
  let dir = cwd;
  for (const m of command.matchAll(CD_STRICT)) {
    const target = cdTarget(m[1]);
    if (target === void 0) continue;
    dir = path8.resolve(dir, target);
    dirs.push(dir);
  }
  return dirs;
}
function possibleDirs(command, cwd, max = 64) {
  const targets = [...command.matchAll(CD_LOOSE)].map((m) => cdTarget(m[1])).filter((t) => t !== void 0);
  const dirs = /* @__PURE__ */ new Set([cwd]);
  let chain = cwd;
  for (const target of targets) {
    dirs.add(path8.resolve(cwd, target));
    chain = path8.resolve(chain, target);
    dirs.add(chain);
  }
  const seen = /* @__PURE__ */ new Set([cwd]);
  for (const target of targets) {
    for (const from of [...seen]) {
      if (dirs.size >= max && seen.size >= max) break;
      const next = path8.resolve(from, target);
      seen.add(next);
      if (dirs.size < max) dirs.add(next);
    }
  }
  return [...dirs];
}
function effectiveCwd(command, cwd) {
  const dirs = visitedDirs(command, cwd);
  return dirs[dirs.length - 1];
}
function migrationWriteTarget(command, cwd, resolveRelative) {
  for (const match of command.matchAll(/(?:>>?|\btee\s+(?:-a\s+)?)\s*['"]?([^\s'";&|]+\.sql)/g)) {
    const target = path8.resolve(cwd, match[1]);
    const append = match[0].startsWith(">>") || /^tee\s+-a\s/.test(match[0]);
    if (resolveRelative && /\/supabase\/migrations\/[^/]+\.sql$/.test(toPosix(target))) return { target, append };
    if (/supabase\/migrations\/.+\.sql$/.test(match[1])) return { target, append };
  }
  return void 0;
}
async function analyzeCommand(command, hookCwd, config, projectRoot2) {
  const findings = [];
  const cmd = command.replace(/\\\n/g, " ");
  const cwd = effectiveCwd(cmd, hookCwd);
  if (/\bsupabase\s+(?:[^\n;&|]*\s)?db\s+reset\b/.test(cmd) && /--(linked|db-url)\b/.test(cmd)) {
    findings.push(
      commandFinding(
        "remote_db_reset",
        "This command resets your remote Supabase database: all tables and rows are deleted.",
        "Do not run this from the agent. Reset only the local database with:\n  supabase db reset\nIf the user really wants a remote reset, they should take a backup and run it themselves."
      )
    );
  }
  if (/\bsupabase\s+(?:[^\n;&|]*\s)?db\s+push\b/.test(cmd) && !/--dry-run\b/.test(cmd)) {
    const root = findSupabaseRoot(cwd, path8.parse(cwd).root);
    if (root) {
      const res = await runCheck({ cwd: projectRoot2 ?? cwd, localBaseline: !!projectRoot2, sqlFiles: migrationFiles(root), otherFiles: [], config, remoteTarget: true });
      const blocking = activeFindings(res.findings).filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn]);
      if (blocking.length > 0) {
        const list = blocking.slice(0, 8).map((f) => `  - ${f.file}:${f.line} ${f.ruleId}: ${f.message}`).join("\n");
        findings.push(
          commandFinding(
            "unsafe_db_push",
            `Your migrations still contain ${blocking.length} high-severity problem${blocking.length === 1 ? "" : "s"}, and db push would apply them to the live database:
${list}`,
            "Fix the migrations first (run: npx supabase-guardrails check supabase/migrations for copy-paste fixes), then push again.\nYou can always preview with: supabase db push --dry-run"
          )
        );
      }
    }
  }
  const deleted = cmd.match(/\b(?:rm|git\s+rm|unlink|del)\b[^;&|\n]*?\bsupabase\/migrations\/[^\s;&|]*/);
  if (deleted) {
    findings.push(migrationDeletion(deleted[0].trim()));
  }
  const write = migrationWriteTarget(cmd, cwd, !!projectRoot2);
  if (write) {
    const { target, append } = write;
    const root = findSupabaseRoot(path8.dirname(target), path8.parse(target).root);
    const sql = extractSql(cmd, cwd).join(";\n");
    if (root && sql.trim()) {
      if (projectRoot2 && path8.dirname(target) === path8.join(root, "supabase", "migrations")) {
        let content = sql;
        if (append && inProject(projectRoot2, target) && fs7.existsSync(target)) {
          content = fs7.readFileSync(target, "utf8") + sql;
        }
        const res = await runCheck({
          cwd: projectRoot2,
          config,
          localBaseline: true,
          sqlFiles: migrationFiles(root),
          otherFiles: [],
          overrides: /* @__PURE__ */ new Map([[target, content]]),
          onlyFiles: /* @__PURE__ */ new Set([target])
        });
        findings.push(...activeFindings(res.findings));
      } else {
        const label = toPosix(path8.relative(cwd, target));
        findings.push(...await analyzeSqlText(sql, cwd, config, { kind: "migration", label, supabaseRoot: root }));
      }
    }
  } else if (/\b(psql|pgcli)\b|\bsupabase\b[^\n]*\bdb\b|\bdb\s+query\b/.test(cmd)) {
    const sql = extractSql(cmd, cwd).join(";\n");
    if (sql.trim()) findings.push(...await analyzeSqlText(sql, cwd, config, { kind: "adhoc", label: COMMAND_LABEL }));
  }
  return { decision: decide(findings, config.failOn), findings };
}

// src/hooks.ts
var CURSOR_PRE_EVENTS = /* @__PURE__ */ new Set(["preToolUse", "beforeShellExecution", "beforeMCPExecution"]);
function detectDialect(payload, hint) {
  if (hint === "codex") return "codex";
  if (payload?.cursor_version || /^(preToolUse|postToolUse|beforeShellExecution|beforeMCPExecution|afterFileEdit)$/.test(payload?.hook_event_name ?? "")) {
    return "cursor";
  }
  if (/^(PreToolUse|PostToolUse|PostToolUseFailure)$/.test(payload?.hook_event_name ?? "")) return "claude";
  return hint === "cursor" ? "cursor" : "claude";
}
function parseMaybeJson(v) {
  if (typeof v !== "string") return v ?? {};
  try {
    return JSON.parse(v);
  } catch {
    return {};
  }
}
function applyEdits(current, edits) {
  let text = current;
  for (const e of edits) {
    if (typeof e.old_string !== "string" || typeof e.new_string !== "string") return void 0;
    if (e.old_string === "") {
      text = e.new_string + text;
      continue;
    }
    if (!text.includes(e.old_string)) return void 0;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}
function sqlToolName(name) {
  const m = name.match(/(execute_sql|apply_migration)$/);
  return m ? m[1] : void 0;
}
function normalize(payload, dialect, root) {
  const event = payload.hook_event_name ?? "";
  const tool = payload.tool_name ?? "";
  const input = parseMaybeJson(payload.tool_input);
  if (dialect === "codex") {
    if (event !== "PreToolUse") return { kind: "none" };
    if (tool === "apply_patch") return { kind: "patch", patch: patchFiles(input.command, path9.resolve(payload.cwd || process.cwd()), root) };
    if (tool !== "Bash" && !/^mcp__.+__(execute_sql|apply_migration)$/.test(tool)) return { kind: "none" };
  }
  const isPost = /^(postToolUse|PostToolUse|PostToolUseFailure)$/.test(event);
  if (event === "beforeShellExecution") return { kind: "shell", command: payload.command ?? "", cwd: payload.cwd || void 0 };
  if (event === "beforeMCPExecution") {
    const t2 = sqlToolName(tool);
    return t2 && typeof input.query === "string" ? { kind: "sql", tool: t2, sql: input.query, migrationName: input.name } : { kind: "none" };
  }
  if (event === "afterFileEdit") return { kind: "none" };
  const filePath = input.file_path ?? input.path ?? input.target_file;
  if (/^(Write|Edit|MultiEdit|StrReplace)$/.test(tool) && filePath) {
    if (isPost) return { kind: "postwrite", filePath };
    if (typeof input.content === "string") return { kind: "write", filePath, content: input.content };
    const abs = path9.resolve(root, filePath);
    let current = "";
    try {
      current = fs8.readFileSync(abs, "utf8");
    } catch {
      current = "";
    }
    const edits = Array.isArray(input.edits) ? input.edits : [input];
    const next = applyEdits(current, edits);
    return next === void 0 ? { kind: "none" } : { kind: "write", filePath, content: next };
  }
  if (tool === "Bash" || tool === "Shell") {
    if (isPost) return { kind: "postshell" };
    if (typeof input.command === "string") {
      return { kind: "shell", command: input.command, cwd: input.cwd || input.working_directory || void 0 };
    }
  }
  const t = sqlToolName(tool);
  if (t && !isPost && typeof input.query === "string") return { kind: "sql", tool: t, sql: input.query, migrationName: input.name };
  return { kind: "none" };
}
function projectRoot(payload, filePath) {
  const roots = Array.isArray(payload.workspace_roots) ? payload.workspace_roots : [];
  if (filePath && path9.isAbsolute(filePath)) {
    const match = roots.filter((r) => filePath.startsWith(r.endsWith(path9.sep) ? r : r + path9.sep)).sort((a, b) => b.length - a.length)[0];
    if (match) return match;
  }
  return roots[0] || process.env.CURSOR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
}
function isCheckable(file) {
  return file.endsWith(".sql") || isEnvFile(file) || isCodeFile(file);
}
async function checkFile(abs, root, content) {
  const config = loadConfig(path9.dirname(abs), root);
  if (isIgnoredPath(abs, config)) return [];
  const overrides = content === void 0 ? void 0 : /* @__PURE__ */ new Map([[abs, content]]);
  const sqlFiles = [];
  const otherFiles = [];
  if (abs.endsWith(".sql")) {
    if (/\/supabase\/migrations\/[^/]+\.sql$/.test(toPosix(abs))) {
      const sbRoot = findSupabaseRoot(path9.dirname(abs), root);
      if (sbRoot) sqlFiles.push(...migrationFiles(sbRoot));
    }
    if (!overrides) sqlFiles.push(abs);
  } else if (!overrides) {
    otherFiles.push(abs);
  }
  const res = await runCheck({ cwd: root, sqlFiles, otherFiles, config, overrides, onlyFiles: /* @__PURE__ */ new Set([abs]) });
  return activeFindings(res.findings);
}
function configFor(dir, root) {
  const rel2 = path9.relative(root, dir);
  const inside = rel2 === "" || !rel2.startsWith("..") && !path9.isAbsolute(rel2);
  return inside ? loadConfig(dir, root) : loadConfig(root, root);
}
async function checkWatchedFiles(files, root) {
  const byDir = /* @__PURE__ */ new Map();
  for (const f of files) byDir.set(path9.dirname(f), [...byDir.get(path9.dirname(f)) ?? [], f]);
  const out = [];
  for (const [dir, group] of byDir) {
    const config = configFor(dir, root);
    const wanted = group.filter((f) => !isIgnoredPath(f, config));
    if (wanted.length === 0) continue;
    const sqlFiles = wanted.filter((f) => f.endsWith(".sql"));
    const otherFiles = wanted.filter((f) => !f.endsWith(".sql"));
    const res = await runCheck({ cwd: root, sqlFiles, otherFiles, config, onlyFiles: new Set(wanted) });
    out.push(...activeFindings(res.findings));
  }
  return out;
}
function stateDir() {
  if (process.env.SUPABASE_GUARDRAILS_STATE_DIR) return process.env.SUPABASE_GUARDRAILS_STATE_DIR;
  const uid = typeof process.getuid === "function" ? `-${process.getuid()}` : "";
  return path9.join(os.tmpdir(), `supabase-guardrails-hooks${uid}`);
}
function ensureStateDir() {
  const dir = stateDir();
  fs8.mkdirSync(dir, { recursive: true, mode: 448 });
  if (!process.env.SUPABASE_GUARDRAILS_STATE_DIR && typeof process.getuid === "function") {
    const st = fs8.lstatSync(dir);
    if (!st.isDirectory() || st.uid !== process.getuid()) throw new Error(`${dir} is not owned by the current user`);
    if (st.mode & 63) fs8.chmodSync(dir, 448);
  }
  return dir;
}
var MAX_HASHED_BYTES = 512 * 1024;
function findingKey(f) {
  return `${f.ruleId}\0${f.message}`;
}
function watchedFiles(dirs, migrationsOnly = false) {
  const out = {};
  for (const dir of dirs) {
    let names = [];
    try {
      names = fs8.readdirSync(dir);
    } catch {
    }
    const envs = migrationsOnly ? [] : names.filter((n) => isEnvFile(n)).map((n) => path9.join(dir, n));
    const files = [...envs, ...migrationFiles(dir)];
    for (const f of files) {
      try {
        const st = fs8.statSync(f);
        if (!st.isFile()) continue;
        const sha1 = st.size <= MAX_HASHED_BYTES ? (0, import_node_crypto2.createHash)("sha1").update(fs8.readFileSync(f)).digest("hex") : "";
        out[f] = [st.mtimeMs, st.size, sha1];
      } catch {
      }
    }
  }
  return out;
}
function snapshotPath(toolUseId) {
  return path9.join(stateDir(), (0, import_node_crypto2.createHash)("sha1").update(`${toolUseId}:snapshot`).digest("hex"));
}
async function saveShellSnapshot(payload, root, cwd, command) {
  if (!payload.tool_use_id) return;
  try {
    const dirs = /* @__PURE__ */ new Set([path9.resolve(root), ...nestedSupabaseRoots(root)]);
    for (const start of [cwd, ...possibleDirs(command.replace(/\\\n/g, " "), cwd)]) {
      dirs.add(start);
      const sb = findSupabaseRoot(start, root);
      if (sb) dirs.add(sb);
    }
    const files = watchedFiles([...dirs]);
    const known = (await checkWatchedFiles(Object.keys(files), root)).map((f) => [f.fingerprint, findingKey(f), f.severity, path9.dirname(path9.resolve(root, f.file))]);
    const snapshot = { root, dirs: [...dirs], files, known };
    ensureStateDir();
    fs8.writeFileSync(snapshotPath(payload.tool_use_id), JSON.stringify(snapshot), { mode: 384 });
  } catch (err) {
    process.stderr.write(`supabase-guardrails: could not record files before the command: ${err?.message ?? String(err)}
`);
  }
}
function takeShellSnapshot(payload) {
  if (!payload.tool_use_id) return void 0;
  const file = snapshotPath(payload.tool_use_id);
  try {
    const snapshot = JSON.parse(fs8.readFileSync(file, "utf8"));
    fs8.rmSync(file, { force: true });
    return snapshot;
  } catch {
    return void 0;
  }
}
function noticePath(sessionKey, root) {
  return path9.join(stateDir(), `notice-${(0, import_node_crypto2.createHash)("sha1").update(`${sessionKey}:${root}:dynamic-sql-notice`).digest("hex")}`);
}
function claimNotice(sessionKey, root) {
  try {
    ensureStateDir();
    fs8.writeFileSync(noticePath(sessionKey, root), "", { flag: "wx", mode: 384 });
    return true;
  } catch {
    return false;
  }
}
async function existingDynamicSqlNotice(root, excludeFile, config, payload) {
  if (!config.notifyExistingDynamicSql) return void 0;
  const sessionKey = String(payload.session_id ?? payload.conversation_id ?? "unknown-session");
  if (fs8.existsSync(noticePath(sessionKey, root))) return void 0;
  const { sqlFiles } = discoverFiles(["."], root);
  if (sqlFiles.length === 0) return void 0;
  const excludeRel = toPosix(path9.relative(root, excludeFile));
  const res = await runCheck({ cwd: root, sqlFiles, otherFiles: [], config, useBaseline: true });
  const findings = res.findings.filter(
    (f) => f.ruleId === "dynamic_sql_injection" && !f.ignored && (config.notifyExistingDynamicSqlIncludeBaseline || !f.baselined) && f.file !== excludeRel
  );
  if (findings.length === 0) return void 0;
  if (!claimNotice(sessionKey, root)) return void 0;
  const shown = findings.slice(0, 5).map((f) => `${f.file}:${f.line}`).join(", ");
  const more = findings.length > 5 ? ` and ${findings.length - 5} more` : "";
  return `Separate from this change, dynamic_sql_injection findings remain in ${shown}${more}. Whether to fix them depends on the request, but mention in the PR description that they remain.`;
}
async function checkPatch({ files, renamed }, root) {
  const groups = /* @__PURE__ */ new Map();
  const warnings = [];
  const findings = [];
  for (const [file, content] of files) {
    if (!isCheckable(file)) continue;
    const dir = path9.dirname(file);
    if (!groups.has(dir)) groups.set(dir, /* @__PURE__ */ new Map());
    if (content === null) {
      if (renamed.has(file)) continue;
      if (/\/supabase\/migrations\/[^/]+\.sql$/.test(toPosix(file))) {
        const config = configFor(dir, root);
        if (isIgnoredPath(file, config)) continue;
        const deletion = migrationDeletion(toPosix(path9.relative(root, file)));
        const list = decide([deletion], config.failOn) === "deny" ? findings : warnings;
        list.push(deletion);
      }
      continue;
    }
    groups.get(dir).set(file, content);
  }
  for (const [dir, overrides] of groups) {
    const config = configFor(dir, root);
    const sb = toPosix(dir).endsWith("/supabase/migrations") ? findSupabaseRoot(dir, root) : void 0;
    const existing = sb ? migrationFiles(sb).filter((file) => inProject(root, file)) : [];
    const sqlFiles = existing.filter((file) => !files.has(file));
    const res = await runCheck({ cwd: root, config, localBaseline: true, overrides, sqlFiles, otherFiles: [] });
    const active = activeFindings(res.findings);
    if (!active.length) continue;
    const previous = [...overrides.keys()].filter((file) => fs8.existsSync(file));
    const known = /* @__PURE__ */ new Map();
    if (existing.length || previous.length) {
      const before = await runCheck({
        cwd: root,
        config,
        localBaseline: true,
        sqlFiles: [...existing, ...previous.filter((file) => file.endsWith(".sql"))],
        otherFiles: previous.filter((file) => !file.endsWith(".sql"))
      });
      for (const f of activeFindings(before.findings)) known.set(f.fingerprint, SEVERITY_RANK[f.severity]);
    }
    for (const f of active) {
      const blocking = SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn] || f.ignoreProblem;
      const touched = overrides.has(path9.resolve(root, f.file));
      const unchanged = (known.get(f.fingerprint) ?? -1) >= SEVERITY_RANK[f.severity];
      if (unchanged && !(blocking && touched)) continue;
      if (blocking) findings.push(f);
      else if (f.severity === "medium") warnings.push(f);
    }
  }
  const target = [...files.keys()].map((file) => toPosix(path9.relative(root, file))).join(", ");
  if (!findings.length && warnings.length) return { phase: "pre", decision: "ask", findings: warnings, target, what: "edit" };
  const showFile = files.size > 1 || findings.some((f) => !files.has(path9.resolve(root, f.file)));
  const notice = warnings.length ? codexAdvice(warnings) : void 0;
  return { phase: "pre", decision: findings.length ? "deny" : "allow", findings, target, what: "edit", showFile, notice };
}
async function evaluate(action, root, payload, dialect) {
  switch (action.kind) {
    case "patch":
      return checkPatch(action.patch, root);
    case "write": {
      const abs = path9.resolve(root, action.filePath);
      if (!isCheckable(abs)) return void 0;
      const config = loadConfig(path9.dirname(abs), root);
      const findings = await checkFile(abs, root, action.content);
      const blocking = findings.filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn] || f.ignoreProblem);
      return { phase: "pre", decision: blocking.length ? "deny" : "allow", findings: blocking, target: toPosix(path9.relative(root, abs)), what: payload.tool_name === "Write" ? "write" : "edit" };
    }
    case "postwrite": {
      const abs = path9.resolve(root, action.filePath);
      if (!isCheckable(abs) || !fs8.existsSync(abs)) return void 0;
      const findings = (await checkFile(abs, root, void 0)).filter((f) => f.severity !== "low");
      const config = loadConfig(path9.dirname(abs), root);
      const notice = abs.endsWith(".sql") ? await existingDynamicSqlNotice(root, abs, config, payload) : void 0;
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: toPosix(path9.relative(root, abs)), what: "write", notice };
    }
    case "shell": {
      const cwd = [action.cwd, payload.cwd].find((d) => typeof d === "string" && path9.isAbsolute(d)) ?? root;
      const config = configFor(cwd, root);
      const gitRoot = dialect === "codex" && fs8.existsSync(path9.join(root, ".git")) ? root : void 0;
      const verdict = await analyzeCommand(action.command, cwd, config, gitRoot);
      if (dialect === "codex" && verdict.decision !== "deny") {
        for (const { body, prefix } of shellPatches(action.command)) {
          try {
            const patchCwd = effectiveCwd(prefix.replaceAll("\n", ";"), cwd);
            const patch = await checkPatch(patchFiles(body, patchCwd, root), root);
            if (patch.decision === "deny") return patch;
            if (patch.decision === "ask") {
              verdict.decision = "ask";
              verdict.findings.push(...patch.findings);
            }
          } catch (err) {
            process.stderr.write(`supabase-guardrails: skipped shell patch: ${String(err)}
`);
          }
        }
      }
      if (dialect === "claude" && verdict.decision !== "deny" && payload.hook_event_name === "PreToolUse") {
        await saveShellSnapshot(payload, root, cwd, action.command);
      }
      return {
        phase: "pre",
        decision: verdict.decision,
        findings: activeFindings(verdict.findings),
        target: action.command.slice(0, 120),
        what: "command",
        showFile: dialect === "codex" && verdict.findings.some((f) => f.line > 0 && f.file.endsWith(".sql"))
      };
    }
    case "postshell": {
      const before = takeShellSnapshot(payload);
      if (!before) return void 0;
      const created = nestedSupabaseRoots(before.root).filter((d) => !before.dirs.includes(d));
      const after = { ...watchedFiles(created, true), ...watchedFiles(before.dirs) };
      const changed = [.../* @__PURE__ */ new Set([...Object.keys(before.files), ...Object.keys(after)])].filter((f) => {
        const was = before.files[f];
        const now2 = after[f];
        return !was || !now2 || was[0] !== now2[0] || was[1] !== now2[1] || was[2] !== now2[2];
      });
      if (changed.length === 0) return void 0;
      const touched = new Set(changed.map((f) => path9.dirname(f)));
      const recheck = Object.keys(after).filter((f) => touched.has(path9.dirname(f)));
      const now = await checkWatchedFiles(recheck, before.root);
      const rank = (sev) => sev ? SEVERITY_RANK[sev] : SEVERITY_RANK.high;
      const known = before.known ?? [];
      const knownPrints = new Map(known.map((k) => [k[0], k[2]]));
      const nowPrints = new Set(now.map((f) => f.fingerprint));
      const gone = /* @__PURE__ */ new Map();
      for (const [print, key2, sev, dir] of known) {
        if (nowPrints.has(print) || !touched.has(dir)) continue;
        gone.set(key2, [...gone.get(key2) ?? [], rank(sev)]);
      }
      const fresh = [];
      const bySeverity = [...now].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
      for (const f of bySeverity) {
        if (knownPrints.has(f.fingerprint)) {
          if (SEVERITY_RANK[f.severity] > rank(knownPrints.get(f.fingerprint))) fresh.push(f);
          continue;
        }
        const ranks = gone.get(findingKey(f)) ?? [];
        ranks.sort((a, b) => a - b);
        const i = ranks.findIndex((r) => r >= SEVERITY_RANK[f.severity]);
        if (i >= 0) ranks.splice(i, 1);
        else fresh.push(f);
      }
      const findings = fresh.filter((f) => f.severity !== "low");
      const files = [...new Set(findings.map((f) => f.file))];
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: `${files.join(", ")} (changed by the shell command)`, what: "write", showFile: true };
    }
    case "sql": {
      const cwd = dialect === "codex" ? path9.resolve(payload.cwd || root) : root;
      const config = dialect === "codex" ? configFor(cwd, root) : loadConfig(root);
      const mcpConfig = { ...config, supabase: config.supabase ?? true };
      const label = action.tool === "apply_migration" ? `(MCP apply_migration${action.migrationName ? `: ${action.migrationName}` : ""})` : "(MCP execute_sql)";
      const sbRoot = findSupabaseRoot(cwd, root);
      const findings = action.tool === "apply_migration" && sbRoot ? await analyzeSqlText(action.sql, root, mcpConfig, { kind: "migration", label, supabaseRoot: sbRoot, remoteTarget: true }) : await analyzeSqlText(action.sql, root, mcpConfig, { kind: "adhoc", label });
      const active = activeFindings(findings);
      const decision = decide(active, config.failOn);
      return {
        phase: "pre",
        decision: decision === "ask" && dialect !== "codex" ? "allow" : decision,
        findings: dialect === "codex" && decision === "deny" ? active : active.filter((f) => f.severity !== "low"),
        target: label,
        what: "SQL"
      };
    }
    default:
      return void 0;
  }
}
var DEDUPE_WINDOW_MS = 12e4;
function claimOnce(payload, phase) {
  const id = payload.tool_use_id;
  if (!id) return true;
  const dir = stateDir();
  const lock = path9.join(dir, (0, import_node_crypto2.createHash)("sha1").update(`${id}:${phase}`).digest("hex"));
  try {
    ensureStateDir();
    if (Math.random() < 0.05) {
      const cutoff = Date.now() - 36e5;
      for (const f of fs8.readdirSync(dir)) {
        if (f.startsWith("notice-")) continue;
        const p = path9.join(dir, f);
        if (fs8.statSync(p).mtimeMs < cutoff) fs8.rmSync(p, { force: true });
      }
    }
    fs8.writeFileSync(lock, "", { flag: "wx" });
    return true;
  } catch (err) {
    if (err.code !== "EEXIST") return true;
    try {
      if (Date.now() - fs8.statSync(lock).mtimeMs > DEDUPE_WINDOW_MS) {
        fs8.writeFileSync(lock, "");
        return true;
      }
    } catch {
      return true;
    }
    return false;
  }
}
function codexAdvice(findings) {
  return findings.map((f) => {
    const where = f.line > 0 ? ` ${f.file}:${f.line}` : "";
    return `[${f.ruleId}]${where} ${f.message}
${f.why}
${f.fix}`;
  }).join("\n\n");
}
function render(dialect, event, outcome) {
  const isPreEvent = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
  if (!outcome || outcome.decision === "allow" || outcome.findings.length === 0) {
    if (outcome?.phase === "post" && outcome.notice) {
      if (dialect === "cursor") return { stdout: JSON.stringify({ additional_context: outcome.notice }), exitCode: 0, decision: "context" };
      const hookEventName = event === "PostToolUseFailure" ? event : "PostToolUse";
      return { stdout: JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: outcome.notice } }), exitCode: 0, decision: "context" };
    }
    if (dialect === "cursor") return { stdout: isPreEvent ? JSON.stringify({ permission: "allow" }) : "{}", exitCode: 0, decision: "allow" };
    return { stdout: "", exitCode: 0, decision: "allow" };
  }
  if (outcome.phase === "post") {
    const hasHigh = outcome.findings.some((f) => f.severity === "high");
    let msg = formatAgentMessage(outcome.findings, { action: "warning", target: outcome.target, what: "write", showFile: outcome.showFile });
    if (outcome.notice) msg += `

${outcome.notice}`;
    if (dialect === "cursor") return { stdout: JSON.stringify({ additional_context: msg }), exitCode: 0, decision: "context" };
    const hookEventName = event === "PostToolUseFailure" ? event : "PostToolUse";
    const out = { hookSpecificOutput: { hookEventName, additionalContext: msg } };
    if (hasHigh) Object.assign(out, { decision: "block", reason: msg });
    return { stdout: JSON.stringify(out), exitCode: 0, decision: "context" };
  }
  const action = outcome.decision === "deny" ? "blocked" : "warning";
  let agentMessage = formatAgentMessage(outcome.findings, { action, target: outcome.target, what: outcome.what, showFile: outcome.showFile });
  if (outcome.notice) agentMessage += `

${outcome.notice}`;
  const userMessage = formatUserMessage(outcome.findings, action);
  if (dialect === "codex" && outcome.decision === "ask") {
    const additionalContext = codexAdvice(outcome.findings);
    return {
      stdout: JSON.stringify({ systemMessage: userMessage, hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext } }),
      exitCode: 0,
      decision: "context"
    };
  }
  if (dialect === "cursor") {
    const permission = outcome.decision === "ask" && event === "preToolUse" ? "allow" : outcome.decision;
    return {
      stdout: JSON.stringify({ permission, user_message: agentMessage, agent_message: agentMessage }),
      exitCode: 0,
      decision: permission
    };
  }
  return {
    stdout: JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: outcome.decision,
        permissionDecisionReason: outcome.decision === "deny" ? agentMessage : userMessage
      }
    }),
    exitCode: 0,
    decision: outcome.decision
  };
}
function failOpen(dialect, event, err) {
  const message = `supabase-guardrails hook error (the action was allowed): ${err?.message ?? String(err)}`;
  process.stderr.write(`${message}
`);
  if (dialect === "cursor") {
    const pre = !event || CURSOR_PRE_EVENTS.has(event);
    return { stdout: pre ? JSON.stringify({ permission: "allow" }) : "{}", exitCode: 0, decision: "error" };
  }
  return { stdout: JSON.stringify({ systemMessage: message }), exitCode: 0, decision: "error" };
}
function log(file, entry) {
  if (!file) return;
  try {
    fs8.appendFileSync(file, `${JSON.stringify({ ts: (/* @__PURE__ */ new Date()).toISOString(), ...entry })}
`);
  } catch {
  }
}
async function runHook(stdin, opts = {}) {
  const started = performance.now();
  let payload = {};
  let dialect = detectDialect({}, opts.hint);
  let event = "";
  try {
    payload = stdin.trim() ? JSON.parse(stdin) : {};
    dialect = detectDialect(payload, opts.hint);
    event = payload.hook_event_name ?? "";
    const pre = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
    const filePath = parseMaybeJson(payload.tool_input)?.file_path;
    const root = dialect === "codex" ? codexRoot(path9.resolve(payload.cwd || process.cwd())) : projectRoot(payload, typeof filePath === "string" ? filePath : void 0);
    const action = normalize(payload, dialect, root);
    const phase = event === "beforeShellExecution" ? "shell" : pre ? "pre" : "post";
    if (action.kind === "none" || dialect !== "codex" && !claimOnce(payload, phase)) {
      return render(dialect, event, void 0);
    }
    const outcome = await evaluate(action, root, payload, dialect);
    const result = render(dialect, event, outcome);
    log(opts.logFile, {
      dialect,
      event,
      tool: payload.tool_name ?? (event === "beforeShellExecution" ? "Shell" : void 0),
      target: outcome?.target,
      decision: result.decision,
      rules: outcome?.findings.map((f) => `${f.severity}:${f.ruleId}`) ?? [],
      ms: Math.round(performance.now() - started)
    });
    return result;
  } catch (err) {
    log(opts.logFile, { dialect, event, decision: "error", error: String(err), ms: Math.round(performance.now() - started) });
    return failOpen(dialect, event, err);
  }
}

// src/init.ts
var fs9 = __toESM(require("node:fs"));
var path10 = __toESM(require("node:path"));

// src/version.ts
var VERSION = true ? "0.3.0" : "0.0.0-dev";

// src/init.ts
var START = "<!-- supabase-guardrails:start -->";
var END = "<!-- supabase-guardrails:end -->";
function templatesDir() {
  const candidates = [path10.join(__dirname, "..", "templates"), path10.join(__dirname, "..", "..", "templates")];
  const found = candidates.find((c) => fs9.existsSync(path10.join(c, "agent-rules.md")));
  if (!found) throw new Error("templates/ folder not found next to the CLI");
  return found;
}
function readJson2(file) {
  if (!fs9.existsSync(file)) return {};
  const text = fs9.readFileSync(file, "utf8").trim();
  return text ? JSON.parse(text) : {};
}
function writeJson(file, data) {
  fs9.mkdirSync(path10.dirname(file), { recursive: true });
  fs9.writeFileSync(file, `${JSON.stringify(data, null, 2)}
`);
}
function hookLauncher(cwd, override) {
  void cwd;
  if (override) return override;
  return "node .supabase-guardrails/hook.cjs";
}
function cursorHooksConfig(launcher) {
  const command = `${launcher} hook cursor`;
  return {
    version: 1,
    hooks: {
      preToolUse: [{ command, matcher: "Write|MCP:.*(execute_sql|apply_migration)", timeout: 15 }],
      postToolUse: [{ command, matcher: "Write", timeout: 15 }],
      beforeShellExecution: [{ command, matcher: "supabase|psql|pgcli|migrations", timeout: 15 }]
    }
  };
}
function claudeHooksConfig(launcher) {
  const command = `${launcher} hook claude`;
  const entry = (matcher) => ({ matcher, hooks: [{ type: "command", command, timeout: 15 }] });
  return {
    hooks: {
      PreToolUse: [entry("Write|Edit|MultiEdit|Bash|mcp__.*(execute_sql|apply_migration)")],
      // Bash: a command can rewrite a migration or env file (sed -i, python); those are re-checked afterwards.
      PostToolUse: [entry("Write|Edit|MultiEdit|Bash")],
      // A command that exits non-zero fires this event instead of PostToolUse.
      PostToolUseFailure: [entry("Bash")]
    }
  };
}
function copyIfChanged(source, target) {
  const next = fs9.readFileSync(source);
  if (fs9.existsSync(target) && fs9.readFileSync(target).equals(next)) return false;
  fs9.mkdirSync(path10.dirname(target), { recursive: true });
  if (path10.resolve(source) !== path10.resolve(target)) fs9.copyFileSync(source, target);
  else fs9.writeFileSync(target, next);
  return true;
}
function distDir() {
  const candidates = [__dirname, path10.join(__dirname, "..", "dist")];
  const found = candidates.find((dir) => fs9.existsSync(path10.join(dir, "cli.cjs")) && fs9.existsSync(path10.join(dir, "libpg-query.wasm")));
  if (!found) throw new Error("dist/cli.cjs and dist/libpg-query.wasm were not found next to the CLI");
  return found;
}
function vendorLauncher(cwd, tpl) {
  const dir = path10.join(cwd, ".supabase-guardrails");
  const target = path10.join(dir, "hook.cjs");
  const existed = fs9.existsSync(target);
  const changed = copyIfChanged(path10.join(tpl, "hook.cjs"), target);
  const versionFile = path10.join(dir, "version.json");
  const versionText = `${JSON.stringify({ version: VERSION }, null, 2)}
`;
  let versionChanged = false;
  if (!fs9.existsSync(versionFile) || fs9.readFileSync(versionFile, "utf8") !== versionText) {
    fs9.mkdirSync(dir, { recursive: true });
    fs9.writeFileSync(versionFile, versionText);
    versionChanged = true;
  }
  if (!existed) return "created";
  return changed || versionChanged ? "updated" : "unchanged";
}
function vendorRuntime(cwd) {
  const source = distDir();
  const dir = path10.join(cwd, ".supabase-guardrails");
  const existed = fs9.existsSync(path10.join(dir, "cli.cjs")) && fs9.existsSync(path10.join(dir, "libpg-query.wasm"));
  let changed = false;
  for (const name of ["cli.cjs", "libpg-query.wasm"]) {
    changed = copyIfChanged(path10.join(source, name), path10.join(dir, name)) || changed;
  }
  if (!existed) return "created";
  return changed ? "updated" : "unchanged";
}
function removeVendoredRuntime(cwd) {
  let removed = false;
  for (const name of ["cli.cjs", "libpg-query.wasm"]) {
    const file = path10.join(cwd, ".supabase-guardrails", name);
    if (!fs9.existsSync(file)) continue;
    fs9.rmSync(file, { force: true });
    removed = true;
  }
  return removed;
}
function gitignoreIgnoresVendor(cwd) {
  const file = path10.join(cwd, ".gitignore");
  if (!fs9.existsSync(file)) return false;
  return fs9.readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.trim()).some((line) => /^\/?\.supabase-guardrails\/?$/.test(line));
}
function isOursCommand(command) {
  return String(command ?? "").includes("supabase-guardrails");
}
function projectVendoredTarget(prefix, cwd) {
  const target = /^\s*node\s+(\S+)\s*$/.exec(prefix)?.[1]?.replace(/["']/g, "");
  if (!target) return false;
  const projectChecker = path10.resolve(cwd, ".supabase-guardrails", "cli.cjs");
  if (path10.isAbsolute(target)) {
    if (path10.resolve(target) === projectChecker) return true;
    const dir = path10.dirname(target);
    return path10.basename(target) === "cli.cjs" && fs9.existsSync(dir) && fs9.realpathSync(dir) === path10.dirname(projectChecker);
  }
  let rootedByProjectVar = false;
  let normalized = target.replace(/^\$\{?(?:CLAUDE_PROJECT_DIR|CURSOR_PROJECT_DIR)\}?/, () => {
    rootedByProjectVar = true;
    return "";
  });
  if (rootedByProjectVar) normalized = normalized.replace(/^\//, "");
  return normalized === ".supabase-guardrails/cli.cjs" || normalized === "./.supabase-guardrails/cli.cjs";
}
function upgradeLegacyLauncher(command, launcher, cwd) {
  const hookAt = command.search(/\bhook\s+(cursor|claude)\b/);
  if (hookAt < 0) return command;
  const prefix = command.slice(0, hookAt);
  const legacyNodeModules = /^\s*node\s+(?:"[^"]*node_modules\/supabase-guardrails\/dist\/cli\.cjs"|'[^']*node_modules\/supabase-guardrails\/dist\/cli\.cjs'|\S*node_modules\/supabase-guardrails\/dist\/cli\.cjs)\s*$/.test(prefix);
  const directVendored = projectVendoredTarget(prefix, cwd);
  const legacyNpx = /^\s*npx\s+(?:--?\S+\s+)*\S*supabase-guardrails\S*\s*$/.test(prefix);
  if (!legacyNodeModules && !directVendored && !legacyNpx) return command;
  return `${launcher} ${command.slice(hookAt)}`;
}
function mergeCursorHooks(file, launcher) {
  const cwd = path10.dirname(path10.dirname(file));
  const current = readJson2(file);
  const wanted = cursorHooksConfig(launcher);
  current.version ??= 1;
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries(wanted.hooks)) {
    const list = current.hooks[event] ??= [];
    let found = false;
    for (const h of list) {
      if (!isOursCommand(h.command)) continue;
      found = true;
      const next = upgradeLegacyLauncher(String(h.command), launcher, cwd);
      if (next !== h.command) {
        h.command = next;
        changed = true;
      }
    }
    if (found) continue;
    list.push(...entries);
    changed = true;
  }
  if (changed) writeJson(file, current);
  return changed;
}
var OLD_CLAUDE_MATCHERS = { PostToolUse: ["Write|Edit|MultiEdit"] };
function mergeClaudeHooks(file, launcher) {
  const cwd = path10.dirname(path10.dirname(file));
  const current = readJson2(file);
  const wanted = claudeHooksConfig(launcher);
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries(wanted.hooks)) {
    const list = current.hooks[event] ??= [];
    const isOurs = (h) => isOursCommand(h.command);
    const ours = list.filter((m) => (m.hooks ?? []).some(isOurs));
    if (ours.length > 0) {
      for (const m of ours) {
        for (const h of m.hooks ?? []) {
          if (!isOurs(h)) continue;
          const next = upgradeLegacyLauncher(String(h.command), launcher, cwd);
          if (next !== h.command) {
            h.command = next;
            changed = true;
          }
        }
        if (!OLD_CLAUDE_MATCHERS[event]?.includes(m.matcher)) continue;
        if (m.hooks.every(isOurs)) {
          m.matcher = entries[0].matcher;
        } else {
          list.push({ ...entries[0], hooks: m.hooks.filter(isOurs) });
          m.hooks = m.hooks.filter((h) => !isOurs(h));
        }
        changed = true;
      }
      continue;
    }
    list.push(...entries);
    changed = true;
  }
  if (changed) writeJson(file, current);
  return changed;
}
function upsertBlock(file, block) {
  const wrapped = `${START}
${block.trim()}
${END}
`;
  if (!fs9.existsSync(file)) {
    fs9.writeFileSync(file, wrapped);
    return "created";
  }
  const text = fs9.readFileSync(file, "utf8");
  const s = text.indexOf(START);
  const e = text.indexOf(END);
  const next = s >= 0 && e > s ? text.slice(0, s) + wrapped.trimEnd() + text.slice(e + END.length) : `${text.trimEnd()}

${wrapped}`;
  if (next === text) return "unchanged";
  fs9.writeFileSync(file, next);
  return "updated";
}
function runInit(cwd, flags) {
  const chosen = ["cursor", "claude", "codex", "rules", "ci"].filter((k) => flags[k]);
  const all = chosen.length === 0;
  const want = (k) => all && k !== "codex" || chosen.includes(k);
  const customLauncher = typeof flags["hook-command"] === "string" ? flags["hook-command"] : void 0;
  const vendor = flags["no-vendor"] !== true && !customLauncher;
  const launcher = hookLauncher(cwd, customLauncher);
  const tpl = templatesDir();
  const rules = fs9.readFileSync(path10.join(tpl, "agent-rules.md"), "utf8");
  const done = [];
  const hookCommands = [];
  if (!customLauncher && (want("cursor") || want("claude") || want("codex"))) {
    const launcherState = vendorLauncher(cwd, tpl);
    if (launcherState !== "unchanged") done.push(`.supabase-guardrails/hook.cjs and version.json (${launcherState})`);
    if (vendor) {
      const state = vendorRuntime(cwd);
      if (state !== "unchanged") done.push(`.supabase-guardrails/cli.cjs and libpg-query.wasm (${state})`);
    } else if (flags["no-vendor"] === true && removeVendoredRuntime(cwd)) {
      done.push(".supabase-guardrails/cli.cjs and libpg-query.wasm (removed for --no-vendor)");
    }
  }
  if (want("cursor")) {
    hookCommands.push(`${launcher} hook cursor`);
    if (mergeCursorHooks(path10.join(cwd, ".cursor", "hooks.json"), launcher)) done.push(".cursor/hooks.json (agent hooks)");
    const mdc = path10.join(cwd, ".cursor", "rules", "supabase-db-safety.mdc");
    if (!fs9.existsSync(mdc)) {
      fs9.mkdirSync(path10.dirname(mdc), { recursive: true });
      fs9.writeFileSync(mdc, `---
description: Database safety rules for Supabase/Postgres (RLS, migrations, secrets)
alwaysApply: true
---

${rules}`);
      done.push(".cursor/rules/supabase-db-safety.mdc (agent rules)");
    }
  }
  if (want("codex")) {
    const file = path10.join(cwd, ".codex", "hooks.json");
    const current = readJson2(file);
    current.hooks ??= {};
    const groups = current.hooks.PreToolUse ??= [];
    const codexLauncher = customLauncher ?? 'node "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"/.supabase-guardrails/hook.cjs';
    const command = `${codexLauncher} hook codex`;
    hookCommands.push(command);
    if (!groups.some((group) => group.hooks?.some((h) => h.command === command))) {
      groups.push({
        matcher: "^(Bash|apply_patch|mcp__.+__(execute_sql|apply_migration))$",
        hooks: [{ type: "command", command, timeout: 5 }]
      });
      writeJson(file, current);
      done.push(".codex/hooks.json (agent hooks)");
    }
  }
  if (want("claude")) {
    const claudeLauncher = launcher.startsWith("node .supabase-guardrails/") ? launcher.replace("node .supabase-guardrails/", 'node "$CLAUDE_PROJECT_DIR"/.supabase-guardrails/') : launcher.startsWith("node node_modules/") ? launcher.replace("node node_modules/", 'node "$CLAUDE_PROJECT_DIR"/node_modules/') : launcher;
    hookCommands.push(`${claudeLauncher} hook claude`);
    if (mergeClaudeHooks(path10.join(cwd, ".claude", "settings.json"), claudeLauncher)) done.push(".claude/settings.json (agent hooks)");
  }
  if (want("rules")) {
    for (const name of ["AGENTS.md", "CLAUDE.md"]) {
      const r = upsertBlock(path10.join(cwd, name), rules);
      if (r !== "unchanged") done.push(`${name} (database safety rules, ${r})`);
    }
  }
  if (want("ci")) {
    const wf = path10.join(cwd, ".github", "workflows", "supabase-guardrails.yml");
    if (!fs9.existsSync(wf)) {
      fs9.mkdirSync(path10.dirname(wf), { recursive: true });
      fs9.copyFileSync(path10.join(tpl, "github-workflow.yml"), wf);
      done.push(".github/workflows/supabase-guardrails.yml (CI)");
    }
  }
  if (done.length === 0) console.log("Everything is already set up. Nothing changed.");
  else {
    console.log("supabase-guardrails is set up:");
    for (const d of done) console.log(`  + ${d}`);
  }
  for (const command of hookCommands) console.log(`Hooks run: ${command}`);
  if (vendor && hookCommands.length) {
    console.log("Commit .supabase-guardrails/ so hooks work in a fresh clone. Cursor Cloud Agents can run the vendored checker. Codex cloud cannot run local command hooks.");
  } else if (hookCommands.length && !customLauncher) {
    console.log("Using --no-vendor: hooks need npm install before agents start. Cloud agents often do not run it.");
  }
  if (launcher.includes("npx") || launcher.includes("node_modules/")) {
    console.log("Warning: this hook command needs a published npm package or node_modules. It will not work in a clone until install has run.");
  }
  if (gitignoreIgnoresVendor(cwd)) {
    console.log("Warning: .gitignore ignores .supabase-guardrails/. Remove that rule or add a negation, then commit the hook files.");
  }
  console.log("Next: npx supabase-guardrails check    (existing project with many findings? run `baseline` first)");
  console.log("\nChecking the setup:");
  runDoctor(cwd, { untrackedAsNext: true });
  return 0;
}

// src/cli.ts
var HELP = `supabase-guardrails ${VERSION}
Database-safety checks for Supabase/Postgres apps built with AI agents.

Usage:
  supabase-guardrails check [paths...]   Check migrations, SQL, env files and app code (default: .)
      --format text|json|github           Output format (github = PR annotations + job summary)
      --fail-on high|medium|low           Exit 1 when findings at/above this severity remain (default: high)
      --min-severity high|medium|low      Hide findings below this severity in text output
      --no-baseline                       Report findings that are in the baseline too
  supabase-guardrails baseline [paths...] Record current findings so only new ones are reported
  supabase-guardrails init [--cursor] [--claude] [--codex] [--rules] [--ci] [--no-vendor]
                                          Add agent hooks, agent rules and a CI workflow to this project
                                          (default: vendor the checker in .supabase-guardrails)
  supabase-guardrails doctor               Check that hooks work in a fresh clone
  supabase-guardrails explain <rule>      Explain a rule for beginners
  supabase-guardrails rules               List all rules
  supabase-guardrails hook [cursor|claude|codex] [--log file]
                                          Run as an agent hook (reads the hook JSON on stdin)

Inline ignore (needs a reason):  -- guardrails-ignore drop_table: replaced by orders_v2, data migrated
Docs: https://github.com/kinopeee/supabase-guardrails#readme`;
function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== void 0) out.flags[k] = v;
      else if (["format", "fail-on", "min-severity", "log", "hook-command"].includes(k) && argv[i + 1] && !argv[i + 1].startsWith("--")) {
        out.flags[k] = argv[++i];
      } else out.flags[k] = true;
    } else if (a === "-h") out.flags.help = true;
    else out._.push(a);
  }
  return out;
}
function severityFlag(v, fallback) {
  if (typeof v === "string" && v in SEVERITY_RANK) return v;
  if (v !== void 0 && v !== true) throw new Error(`Invalid severity "${v}". Use high, medium or low.`);
  return fallback;
}
function readStdin(timeoutMs) {
  return new Promise((resolve10) => {
    if (process.stdin.isTTY) return resolve10("");
    let data = "";
    const timer = setTimeout(() => resolve10(data), timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => data += c);
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve10(data);
    });
    process.stdin.on("error", () => resolve10(data));
  });
}
async function main(argv) {
  const args = parseArgs(argv);
  const [command, ...rest] = args._;
  const cwd = process.cwd();
  if (args.flags.version) {
    console.log(VERSION);
    return 0;
  }
  if (!command || args.flags.help || command === "help") {
    console.log(HELP);
    return command || args.flags.help ? 0 : 0;
  }
  switch (command) {
    case "check": {
      const config = loadConfig(cwd);
      const failOn = severityFlag(args.flags["fail-on"], config.failOn);
      const format = args.flags.format ?? "text";
      const result = await checkTargets(rest, cwd, { config, useBaseline: !args.flags["no-baseline"] });
      if (format === "json") console.log(formatJson(result.findings, { failOn, filesChecked: result.filesChecked }));
      else if (format === "github") {
        const workspace = process.env.GITHUB_WORKSPACE;
        const rel2 = workspace ? path11.relative(workspace, cwd).split(path11.sep).join("/") : "";
        const annotations = formatGithub(result.findings, rel2.startsWith("..") ? "" : rel2);
        if (annotations) console.log(annotations);
        console.log(formatText(result.findings, { failOn, filesChecked: result.filesChecked, minSeverity: "medium" }));
        if (process.env.GITHUB_STEP_SUMMARY) {
          fs10.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${formatMarkdownSummary(result.findings, failOn)}
`);
        }
      } else {
        const min = severityFlag(args.flags["min-severity"], "low");
        console.log(formatText(result.findings, { failOn, filesChecked: result.filesChecked, minSeverity: min }));
        if (result.filesChecked === 0) {
          console.log("No SQL, env or app code files found. Run this in your project folder, or pass a path.");
        }
      }
      return failing(result.findings, failOn).length > 0 ? 1 : 0;
    }
    case "baseline": {
      const config = loadConfig(cwd);
      const result = await checkTargets(rest, cwd, { config, useBaseline: false });
      const entries = result.findings.filter((f) => !f.ignored).map((f) => ({ ruleId: f.ruleId, severity: f.severity, file: f.file, line: f.line, fingerprint: f.fingerprint, message: f.message }));
      const file = path11.resolve(config.dir, config.baseline);
      fs10.writeFileSync(file, `${JSON.stringify({ version: 1, tool: "supabase-guardrails", createdAt: (/* @__PURE__ */ new Date()).toISOString(), findings: entries }, null, 2)}
`);
      console.log(`Saved ${entries.length} existing finding${entries.length === 1 ? "" : "s"} to ${path11.relative(cwd, file) || file}.`);
      console.log("From now on `check`, the hooks and CI only report new problems. Commit this file, and fix baselined findings over time.");
      return 0;
    }
    case "hook": {
      const input = await readStdin(5e3);
      const logFile = args.flags.log || process.env.SUPABASE_GUARDRAILS_LOG || void 0;
      const result = await runHook(input, { hint: rest[0], logFile });
      if (result.stdout) process.stdout.write(`${result.stdout}
`);
      return result.exitCode;
    }
    case "init":
      return runInit(cwd, args.flags);
    case "doctor":
      return runDoctor(cwd);
    case "explain": {
      const doc = rest[0] ? ruleDocs(rest[0]) : void 0;
      if (!doc) {
        console.error(rest[0] ? `Unknown rule "${rest[0]}". Run: supabase-guardrails rules` : "Usage: supabase-guardrails explain <rule>");
        return 2;
      }
      console.log(doc);
      return 0;
    }
    case "rules": {
      for (const r of RULES) console.log(`${r.id.padEnd(32)} ${r.severity.padEnd(7)} ${r.title}${r.splinter ? `  [splinter ${r.splinter}]` : ""}`);
      return 0;
    }
    default:
      console.error(`Unknown command "${command}".

${HELP}`);
      return 2;
  }
}
main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(`supabase-guardrails: ${err?.stack ?? err}`);
    process.exitCode = 2;
  }
);
