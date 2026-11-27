import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { loadModule, parseSync, scanSync } from "libpg-query";

export interface Statement {
  /** The parse tree node, e.g. `{ CreateStmt: {...} }` unwrapped to its single key. */
  type: string;
  node: any;
  text: string;
  startLine: number;
  endLine: number;
}

export interface ParseError {
  line: number;
  message: string;
  text: string;
}

export interface ParsedSql {
  statements: Statement[];
  errors: ParseError[];
}

let loaded: Promise<void> | null = null;

function wasmPath(): string {
  const candidates = [
    path.join(__dirname, "libpg-query.wasm"),
    path.join(__dirname, "..", "dist", "libpg-query.wasm"),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return createRequire(__filename).resolve("libpg-query/wasm/libpg-query.wasm");
}

export function initParser(): Promise<void> {
  if (!loaded) loaded = loadModule({ wasm: fs.readFileSync(wasmPath()) });
  return loaded;
}

/** Maps UTF-8 byte offsets (what libpg_query reports) to JS string offsets. */
function byteToCharMapper(sql: string): (byte: number) => number {
  const buf = Buffer.from(sql, "utf8");
  if (buf.length === sql.length) return (b) => b;
  const map = new Uint32Array(buf.length + 1);
  let byte = 0;
  for (let i = 0; i < sql.length; i++) {
    const code = sql.codePointAt(i)!;
    const len = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    for (let k = 0; k < len; k++) map[byte + k] = i;
    byte += len;
    if (code >= 0x10000) i++;
  }
  map[buf.length] = sql.length;
  return (b) => map[Math.min(b, buf.length)];
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

export function lineAt(starts: number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Skips whitespace and SQL comments so a statement's line points at its first keyword. */
function skipTrivia(sql: string, i: number, end: number): number {
  while (i < end) {
    const c = sql[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f") {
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

function unwrap(stmt: any): { type: string; node: any } {
  const type = Object.keys(stmt ?? {})[0] ?? "Unknown";
  return { type, node: stmt?.[type] ?? {} };
}

function trimTrailing(sql: string, start: number, end: number): number {
  let e = end;
  while (e > start && /[\s;]/.test(sql[e - 1])) e--;
  return e;
}

function parseChunk(sql: string, offset: number, starts: number[], out: ParsedSql): void {
  const toChar = byteToCharMapper(sql);
  const result = parseSync(sql);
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
      endLine: lineAt(starts, offset + Math.max(s, e - 1)),
    });
  }
}

/** Splits SQL on top-level semicolons using the Postgres scanner (handles quotes and $$ bodies). */
function splitStatements(sql: string): Array<{ start: number; end: number }> {
  const toChar = byteToCharMapper(sql);
  const tokens = scanSync(sql).tokens;
  const parts: Array<{ start: number; end: number }> = [];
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

export function parseSql(sql: string): ParsedSql {
  const out: ParsedSql = { statements: [], errors: [] };
  if (skipTrivia(sql, 0, sql.length) >= sql.length) return out;
  const starts = lineStarts(sql);
  try {
    parseChunk(sql, 0, starts, out);
    return out;
  } catch {
    // Fall through to statement-by-statement parsing so one bad statement
    // does not hide problems in the rest of the file.
  }
  let parts: Array<{ start: number; end: number }>;
  try {
    parts = splitStatements(sql);
  } catch (err) {
    out.errors.push({ line: 1, message: (err as Error).message, text: sql.slice(0, 200) });
    return out;
  }
  for (const part of parts) {
    const chunk = sql.slice(part.start, part.end);
    if (!chunk.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, "").trim()) continue;
    const sub: ParsedSql = { statements: [], errors: [] };
    try {
      parseChunk(chunk, part.start, starts, sub);
      out.statements.push(...sub.statements);
    } catch (err) {
      const s = skipTrivia(sql, part.start, part.end);
      out.errors.push({
        line: lineAt(starts, s),
        message: (err as Error).message,
        text: sql.slice(s, trimTrailing(sql, s, part.end)),
      });
    }
  }
  return out;
}
