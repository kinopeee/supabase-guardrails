import { parsePlPgSQLSync, parseSync } from "libpg-query";
import type { RawFinding, Severity } from "../types";
import { defElems, display, key, listToName, nameList, strVal, walk, type QualifiedName } from "./ast";
import type { Statement } from "./parser";

export interface DynamicLoc {
  file: string;
  line: number;
  anchor: string;
  ignoreRange: [number, number];
}

export interface DynamicCandidate {
  statement: Statement;
  node: any;
  loc: DynamicLoc;
  kind: "function" | "do";
}

export interface DynamicSqlOptions {
  supabase: boolean;
  exposedSchemas: string[];
}

type Risk = "safe" | "unknown" | "unsafe";
type SqlUseKind = "value" | "like" | "order" | "identifier" | "unknown";

interface ValueInfo {
  risk: Risk;
  /** Function input parameters whose text contributed to this value. */
  sources: Set<string>;
}

interface VarInfo extends ValueInfo {
  typeName: string;
}

type Env = Map<string, VarInfo>;

interface ParamInfo {
  name: string;
  position: number;
  typeName: string;
  signatureType: string;
  textLike: boolean;
  safeType: boolean;
  hasDefault: boolean;
}

interface FunctionDef {
  q: QualifiedName;
  kind: "function" | "do";
  candidate: DynamicCandidate;
  pl: any;
  datums: Array<{ refname: string; typeName: string; defaultVal?: any; lineno?: number }>;
  params: ParamInfo[];
  exposed: boolean;
  dangerousParams: Set<number>;
  dangerousParamSeverity: Map<number, Severity>;
  paramUseKinds: Map<number, Set<SqlUseKind>>;
  searchPath?: string[];
}

interface SqlFunctionDef {
  q: QualifiedName;
  params: ParamInfo[];
  body: string;
  searchPath?: string[];
}

interface Ctx {
  def: FunctionDef;
  findings: RawFinding[];
  helperRegistry?: Map<string, FunctionDef[]>;
  helperReports: Set<string>;
  blockStack: any[];
}

const SAFE: ValueInfo = { risk: "safe", sources: new Set() };
const UNKNOWN: ValueInfo = { risk: "unknown", sources: new Set() };
const RISK_RANK: Record<Risk, number> = { safe: 0, unknown: 1, unsafe: 2 };

const SAFE_TYPE = new Set([
  "int2", "int4", "int8", "smallint", "integer", "bigint",
  "serial", "smallserial", "bigserial", "serial2", "serial4", "serial8",
  "numeric", "decimal", "real", "float4", "float8", "double precision", "money",
  "bool", "boolean", "uuid", "date", "time", "timetz", "timestamp", "timestamptz",
  "timestamp without time zone", "timestamp with time zone", "time without time zone", "time with time zone", "interval",
]);
const TEXT_TYPE = new Set(["text", "varchar", "bpchar", "char", "character", "character varying", "name"]);
const COPY_FUNCS = new Set([
  "lower", "upper", "trim", "btrim", "ltrim", "rtrim", "substr", "substring", "left", "right", "replace",
  "regexp_replace", "translate", "split_part", "reverse", "repeat", "lpad", "rpad", "concat", "concat_ws",
  "array_to_string", "to_char",
]);
const SAFE_NO_ARG_FUNCS = new Set([
  "now", "version", "current_setting", "auth.uid", "auth.role", "auth.email", "auth.jwt",
  "pg_catalog.now", "pg_catalog.version", "txid_current", "gen_random_uuid", "uuid_generate_v4",
]);

let activeSqlFunctions = new Map<string, SqlFunctionDef[]>();
let activeSqlSearchPath: string[] | undefined;
const evaluatingSqlFunctions = new Set<string>();

function cloneValue(v: ValueInfo): ValueInfo {
  return { risk: v.risk, sources: new Set(v.sources) };
}

function combine(...values: ValueInfo[]): ValueInfo {
  let risk: Risk = "safe";
  const sources = new Set<string>();
  for (const v of values) {
    if (RISK_RANK[v.risk] > RISK_RANK[risk]) risk = v.risk;
    for (const s of v.sources) sources.add(s);
  }
  return { risk, sources };
}

function capUnknown(v: ValueInfo): ValueInfo {
  return v.risk === "unsafe" ? { risk: "unknown", sources: new Set(v.sources) } : cloneValue(v);
}

function copyEnv(env: Env): Env {
  const out: Env = new Map();
  for (const [k, v] of env) out.set(k, { ...cloneValue(v), typeName: v.typeName });
  return out;
}

function normalizedType(typeName: string | undefined): string {
  return (typeName ?? "").toLowerCase().replace(/\s+/g, " ").replace(/\(.*\)/, "").replace(/\[\]$/, "").replace(/^pg_catalog\./, "").trim();
}

function typeNameFromTypeName(node: any): string {
  return nameList(node?.names).join(".") || node?.typname || "";
}

function isSafeType(typeName: string): boolean {
  return SAFE_TYPE.has(normalizedType(typeName));
}

function isTextType(typeName: string): boolean {
  return TEXT_TYPE.has(normalizedType(typeName));
}

function variant(node: any): [string, any] {
  if (!node || typeof node !== "object") return ["", undefined];
  const k = Object.keys(node)[0] ?? "";
  return [k, node[k]];
}

function constString(node: any): string | undefined {
  const [k, v] = variant(node);
  if (k === "A_Const" && v?.sval) return v.sval.sval ?? "";
  return undefined;
}

/** Constant-folds fixed SQL text built from literals, concatenation and concat(). */
function constSqlString(node: any): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const [kind, n] = variant(node);
  if (kind === "A_Const") return n?.sval ? (n.sval.sval ?? "") : undefined;
  if (kind === "CollateClause") return constSqlString(n?.arg);
  if (kind === "TypeCast") {
    const typeName = n?.typeName;
    if (typeName?.typmods?.length || typeName?.arrayBounds?.length || (typeName?.typemod ?? -1) >= 0) return undefined;
    const castType = normalizedType(typeNameFromTypeName(typeName));
    return ["text", "varchar", "character varying"].includes(castType) ? constSqlString(n?.arg) : undefined;
  }
  if (kind === "A_Expr") {
    const op = nameList(n.name).join(".").toLowerCase();
    if (op !== "||" && !op.endsWith(".||")) return undefined;
    const left = constSqlString(n.lexpr);
    const right = constSqlString(n.rexpr);
    return left !== undefined && right !== undefined ? left + right : undefined;
  }
  if (kind === "FuncCall") {
    const base = (nameList(n.funcname).map((x) => x.toLowerCase()).pop() ?? "");
    if (base !== "concat" && base !== "concat_ws") return undefined;
    const parts = (n.args ?? []).map((a: any) => constSqlString(a));
    if (parts.some((x: string | undefined) => x === undefined)) return undefined;
    return base === "concat" ? parts.join("") : parts.slice(1).join(parts[0] ?? "");
  }
  return undefined;
}

function columnName(node: any): string | undefined {
  const fields = node?.fields ?? [];
  const last = fields[fields.length - 1];
  return strVal(last)?.toLowerCase();
}

function initialParamValue(p: ParamInfo): ValueInfo {
  const sources = new Set([p.name]);
  if (p.textLike) return { risk: "unsafe", sources };
  if (p.safeType) return { risk: "safe", sources };
  return { risk: "unknown", sources };
}

function lookupVar(name: string | undefined, env: Env): ValueInfo {
  if (!name) return UNKNOWN;
  const v = env.get(name.toLowerCase());
  return v ? cloneValue(v) : UNKNOWN;
}

function evalFormat(args: any[], env: Env, evalNode: (node: any, env: Env) => ValueInfo): ValueInfo {
  const fmt = constSqlString(args[0]);
  if (fmt === undefined) return combine(...args.map((a) => evalNode(a, env)), UNKNOWN);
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
      // A percent sign that is not a conversion is a runtime format() error, not a way for
      // input to enter the SQL text. Treat it as literal text so a broken format string does
      // not become a false SQL-injection finding.
      i++;
      continue;
    }
    const consume = (position?: number): any | undefined => {
      const index = position ?? next;
      const arg = args[index];
      next = index + 1;
      return arg;
    };
    if (m[3]) consume(m[4] ? Number.parseInt(m[4], 10) : undefined);
    const arg = consume(m[1] ? Number.parseInt(m[1], 10) : undefined);
    if (arg) {
      if (m[6] === "s") out = combine(out, evalNode(arg, env));
      // %I quotes an identifier and %L quotes a literal, so those arguments do not carry risk.
    }
    i += m[0].length;
  }
  return out;
}

function inferredType(node: any, env: Env): string {
  const [kind, n] = variant(node);
  if (kind === "TypeCast") return normalizedType(typeNameFromTypeName(n?.typeName));
  if (kind === "CollateClause") return inferredType(n?.arg, env);
  if (kind === "ParamRef") return normalizedType(env.get(`$${n?.number}`)?.typeName);
  if (kind === "ColumnRef") {
    const fields = nameList(n?.fields).map((x) => x.toLowerCase());
    const name = fields.length > 1 ? fields.join(".") : columnName(n);
    return normalizedType(name ? env.get(name)?.typeName : undefined);
  }
  if (kind === "CoalesceExpr") return inferredType((n?.args ?? [])[0], env);
  if (kind === "A_Const") {
    if (n?.ival) return "int4";
    if (n?.fval) return "numeric";
    if (n?.boolval) return "bool";
  }
  return "";
}

function typeFamily(typeName: string): string {
  const t = normalizedType(typeName);
  if (["int2", "int4", "int8", "smallint", "integer", "bigint", "serial", "smallserial", "bigserial", "serial2", "serial4", "serial8"].includes(t)) return "integer";
  if (["numeric", "decimal", "real", "float4", "float8", "double precision", "money"].includes(t)) return "numeric";
  if (TEXT_TYPE.has(t)) return "text";
  return t;
}

function compatibleType(actual: string, expected: string): boolean {
  if (!actual || !expected) return true;
  const a = normalizedType(actual);
  const e = normalizedType(expected);
  if (a === e || typeFamily(a) === typeFamily(e)) return true;
  return typeFamily(a) === "integer" && typeFamily(e) === "numeric";
}

function argumentTypeScore(actual: string, expected: string): number {
  if (!compatibleType(actual, expected)) return -1;
  if (!actual || !expected) return 1;
  if (normalizedType(actual) === normalizedType(expected)) return 3;
  return 2;
}

function resolveOverload<T extends { params: ParamInfo[] }>(defs: T[] | undefined, args: any[], env: Env): T | undefined {
  const sameArity = (defs ?? []).filter((def) => {
    const required = def.params.filter((p) => !p.hasDefault).length;
    return args.length >= required && args.length <= def.params.length;
  });
  if (sameArity.length === 0) return undefined;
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
  const winners = scored.filter((entry) => entry.score === best);
  return winners.length === 1 ? winners[0].def : undefined;
}

function resolveNamedFunction<T extends { q: QualifiedName; params: ParamInfo[] }>(
  functions: Map<string, T[]>,
  parts: string[],
  args: any[],
  env: Env,
  searchPath: string[] | undefined,
): T | undefined {
  if (parts.length === 0) return undefined;
  const name = parts[parts.length - 1];
  if (parts.length >= 2) return resolveOverload(functions.get(`${parts[parts.length - 2]}.${name}`), args, env);
  const inSchema = (schema: string): T | undefined => resolveOverload(functions.get(`${schema}.${name}`), args, env);
  if (searchPath !== undefined) {
    for (const schema of searchPath) {
      if (!schema || schema === "$user") continue;
      const found = inSchema(schema);
      if (found) return found;
    }
    return undefined;
  }
  const publicMatch = inSchema("public");
  if (publicMatch) return publicMatch;
  const matches: T[] = [];
  for (const [k, defs] of functions) {
    if (!k.endsWith(`.${name}`)) continue;
    const found = resolveOverload(defs, args, env);
    if (found) matches.push(found);
  }
  return matches.length === 1 ? matches[0] : undefined;
}

function sqlFunctionLookup(parts: string[], args: any[], env: Env): SqlFunctionDef | undefined {
  return resolveNamedFunction(activeSqlFunctions, parts, args, env, activeSqlSearchPath);
}

/** Evaluates a simple SQL-language function body so copy-only helpers do not hide taint. */
function evalSqlFunction(def: SqlFunctionDef, args: any[], env: Env): ValueInfo {
  const argValues = args.map((a) => evalNode(a, env));
  const fallback = capUnknown(combine(...argValues));
  const id = `${key(def.q)}(${def.params.map((p) => p.signatureType).join(",")})`;
  if (evaluatingSqlFunctions.has(id)) return fallback;
  const target = sqlFunctionTarget(def.body);
  if (!target) return fallback;
  const fnEnv: Env = new Map();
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

function evalNode(node: any, env: Env): ValueInfo {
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
      return combine(...(n.args ?? []).map((a: any) => evalNode(a, env)));
    case "NullIfExpr":
      return evalNode(n.lexpr, env);
    case "MinMaxExpr":
      return combine(...(n.args ?? []).map((a: any) => evalNode(a, env)));
    case "CaseExpr": {
      const values: ValueInfo[] = [];
      for (const w of n.args ?? []) {
        const when = w.CaseWhen ?? w;
        if (when.result) values.push(evalNode(when.result, env));
      }
      if (n.defresult) values.push(evalNode(n.defresult, env));
      // The WHEN comparisons decide which fixed fragment is used; their input bytes are not copied
      // into the result. Deliberately do not evaluate the conditions here.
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
      if (
        n.kind === "AEXPR_OP" &&
        ["=", "<>", "!=", "<", ">", "<=", ">=", "+", "-", "*", "/", "%", "^", "~", "!~", "~*", "!~*"].includes(op)
      ) {
        return SAFE;
      }
      if (n.kind === "AEXPR_NULLIF") return evalNode(n.lexpr, env);
      if (n.kind !== "AEXPR_OP") return SAFE;
      // Unknown operators can be user-defined. Their result does not necessarily copy input text,
      // so warn softly instead of treating it as a clear injection.
      return capUnknown(combine(evalNode(n.lexpr, env), evalNode(n.rexpr, env)));
    }
    case "FuncCall": {
      const parts = nameList(n.funcname).map((x) => x.toLowerCase());
      const full = parts.join(".");
      const base = parts[parts.length - 1] ?? "";
      const args = n.args ?? [];
      if (["quote_literal", "quote_nullable", "quote_ident"].includes(base)) return SAFE;
      if (base === "format") return evalFormat(args, env, evalNode);
      if (base === "concat" || base === "concat_ws") return combine(...args.map((a: any) => evalNode(a, env)));
      if (COPY_FUNCS.has(base)) return combine(...args.map((a: any) => evalNode(a, env)));
      if (args.length === 0 && (SAFE_NO_ARG_FUNCS.has(full) || SAFE_NO_ARG_FUNCS.has(base))) return SAFE;
      if (args.length > 0) {
        const sqlFunction = sqlFunctionLookup(parts, args, env);
        if (sqlFunction) return evalSqlFunction(sqlFunction, args, env);
        // A scalar function can transform its input but cannot make it safe merely by being unknown.
        // Its return type and implementation are not traced here, so keep the taint at medium
        // strength. Only the quote_* and format %I/%L forms above are treated as sanitizers.
        return capUnknown(combine(...args.map((a: any) => evalNode(a, env))));
      }
      return UNKNOWN;
    }
    case "ArrayExpr":
    case "RowExpr":
      return combine(...(n.args ?? n.elements ?? []).map((a: any) => evalNode(a, env)));
    default: {
      // Prefer recall for unusual expression nodes: if a parameter can be copied through them, keep
      // a medium-strength trace. Common boolean/comparison nodes are handled above.
      const values: ValueInfo[] = [];
      walk(n, (k, v) => {
        if (["A_Const", "ColumnRef", "ParamRef", "FuncCall", "TypeCast", "CoalesceExpr", "CaseExpr", "A_Expr"].includes(k)) {
          values.push(evalNode({ [k]: v }, env));
          return false;
        }
        return undefined;
      });
      return values.length ? capUnknown(combine(...values)) : SAFE;
    }
  }
}

const exprCache = new Map<string, any | null>();

/** Splits a PL/pgSQL assignment at its first operator outside strings and comments. */
function splitAssignment(text: string): [string, string] | undefined {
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
  return undefined;
}

function stripAssignment(text: string): string {
  return splitAssignment(text)?.[1].trim() ?? text.trim();
}

function parseExpression(text: string, wholeQuery = false): any | null {
  const key = `${wholeQuery ? "q" : "e"}:${text}`;
  if (exprCache.has(key)) return exprCache.get(key);
  let out: any | null = null;
  try {
    const parsed = parseSync(wholeQuery ? text : `select ${text}`);
    const stmt = (parsed.stmts?.[0]?.stmt as any)?.SelectStmt;
    out = wholeQuery ? stmt : stmt?.targetList?.[0]?.ResTarget?.val ?? null;
  } catch {
    out = null;
  }
  exprCache.set(key, out);
  return out;
}

function sqlFunctionTarget(body: string): any | null {
  const cacheKey = `fn:${body}`;
  if (exprCache.has(cacheKey)) return exprCache.get(cacheKey);
  let out: any | null = null;
  try {
    const parsed = parseSync(body);
    const statements = parsed.stmts ?? [];
    const stmt = (statements[statements.length - 1]?.stmt as any)?.SelectStmt;
    out = stmt?.targetList?.[0]?.ResTarget?.val ?? null;
  } catch {
    out = null;
  }
  exprCache.set(cacheKey, out);
  return out;
}

function evalPlExpr(expr: any, env: Env): ValueInfo {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const whole = parseMode === 0;
  const normalized = parseMode === 3 ? stripAssignment(text) : text;
  const ast = parseExpression(normalized, whole);
  if (!ast) return UNKNOWN;
  if (whole) {
    // A static SQL query is not itself a dynamic SQL string. Values it returns are database data,
    // which is unknown for second-order injection purposes.
    return UNKNOWN;
  }
  return evalNode(ast, env);
}

function statementKind(obj: any): [string, any] {
  return variant(obj);
}

function targetName(stmt: any, exprText: string, datums: FunctionDef["datums"]): string | undefined {
  if (datums[typeof stmt.varno === "number" ? stmt.varno : 0]?.refname) return datums[typeof stmt.varno === "number" ? stmt.varno : 0].refname.toLowerCase();
  const lhs = splitAssignment(exprText)?.[0].trim() ?? "";
  const simple = lhs.match(/^(?:"([^"]+)"|([a-zA-Z_][\w$]*))/);
  return (simple?.[1] ?? simple?.[2])?.toLowerCase();
}

function paramFor(def: FunctionDef, name: string): ParamInfo | undefined {
  return def.params.find((p) => p.name === name || `$${p.position}` === name);
}

function isShadowedLocalTarget(def: FunctionDef, name: string, varno?: number): boolean {
  const indexes = def.datums.map((d, index) => d.refname === name ? index : -1).filter((index) => index >= 0);
  if (indexes.length <= 1) return false;
  return typeof varno === "number" ? varno !== indexes[0] : true;
}

/** Assigns one logical PL/pgSQL variable and keeps a parameter's named and positional aliases together. */
function setVariable(env: Env, def: FunctionDef, name: string, value: ValueInfo): string[] {
  const key = name.toLowerCase();
  const param = paramFor(def, key);
  const names = param ? [param.name, `$${param.position}`, `${def.q.name.toLowerCase()}.${param.name}`] : [key];
  const typeName = env.get(key)?.typeName ?? def.datums.find((d) => names.includes(d.refname))?.typeName ?? "";
  const stored = { ...(isSafeType(typeName) ? SAFE : value), typeName };
  for (const n of names) env.set(n, { ...cloneValue(stored), typeName });
  return names;
}

function targetRefs(target: any, datums: FunctionDef["datums"]): Array<{ name: string; varno?: number }> {
  const row = target?.PLpgSQL_row ?? target?.PLpgSQL_rec ?? target;
  const fields = row?.fields ?? [];
  if (fields.length > 0) {
    return fields
      .map((f: any) => ({
        name: ((typeof f.varno === "number" ? datums[f.varno]?.refname : undefined) ?? f.name ?? "").toLowerCase(),
        varno: typeof f.varno === "number" ? f.varno : 0,
      }))
      .filter((f: { name: string; varno?: number }) => f.name);
  }
  const name = String(row?.refname ?? "").toLowerCase();
  return name && name !== "(unnamed row)" ? [{ name, varno: typeof row?.varno === "number" ? row.varno : 0 }] : [];
}

function assignIntoTarget(target: any, inputEnv: Env, ctx: Ctx, values: ValueInfo[]): FlowResult {
  const env = copyEnv(inputEnv);
  const written = new Set<string>();
  const refs = targetRefs(target, ctx.def.datums);
  refs.forEach((ref, index) => {
    if (isShadowedLocalTarget(ctx.def, ref.name, ref.varno)) return;
    for (const n of setVariable(env, ctx.def, ref.name, values[index] ?? UNKNOWN)) written.add(n);
  });
  return { env, written };
}

function staticSelectValues(expr: any, env: Env): ValueInfo[] {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const ast = parseExpression(text, true);
  const values = (ast?.targetList ?? []).map((t: any) => evalNode(t.ResTarget?.val, env));
  return values.length > 0 ? values : [UNKNOWN];
}

function mergeBranches(base: Env, branches: Array<{ env: Env; written: Set<string> }>): Env {
  const out = copyEnv(base);
  const names = new Set<string>();
  for (const b of branches) for (const n of b.written) names.add(n);
  for (const name of names) {
    const states: ValueInfo[] = [];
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

function functionBody(node: any, kind: "function" | "do"): string {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const arg = options.find((o) => o.name === "as")?.arg;
  return arg?.List?.items?.map((x: any) => strVal(x) ?? "").join("") ?? strVal(arg) ?? "";
}

/** PL/pgSQL statement line numbers are relative to the function body, not to the CREATE statement. */
function lineInFile(def: FunctionDef, plLine: number | undefined): number {
  const body = functionBody(def.candidate.node, def.kind);
  const text = def.candidate.statement.text;
  const at = body ? text.indexOf(body) : -1;
  let bodyLine = 1;
  if (at >= 0) bodyLine = (text.slice(0, at).match(/\n/g) ?? []).length + 1;
  return def.candidate.statement.startLine + bodyLine - 1 + Math.max(1, plLine ?? 1) - 1;
}

function insideSingleQuotedSql(text: string, position: number): boolean {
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

function classifySqlContext(text: string, position: number): SqlUseKind {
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

interface FormatConversion {
  argIndex: number;
  position: number;
  specifier: string;
}

function formatConversions(fmt: string): FormatConversion[] {
  const out: FormatConversion[] = [];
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
    const consume = (position?: number): number => {
      const index = position ?? next;
      next = index + 1;
      return index;
    };
    if (m[3]) consume(m[4] ? Number.parseInt(m[4], 10) : undefined);
    const argNumber = consume(m[1] ? Number.parseInt(m[1], 10) : undefined);
    out.push({ argIndex: argNumber, position: i, specifier: m[6] });
    i += m[0].length;
  }
  return out;
}

function addUseKind(ctx: Ctx, value: ValueInfo, kind: SqlUseKind): void {
  for (const source of value.sources) {
    const param = paramFor(ctx.def, source.toLowerCase());
    if (!param) continue;
    const kinds = ctx.def.paramUseKinds.get(param.position) ?? new Set<SqlUseKind>();
    kinds.add(kind);
    ctx.def.paramUseKinds.set(param.position, kinds);
  }
}

function concatParts(node: any): any[] {
  const [kind, n] = variant(node);
  if (kind !== "A_Expr") return [node];
  const op = nameList(n.name).join(".").toLowerCase();
  if (op !== "||" && !op.endsWith(".||")) return [node];
  return [...concatParts(n.lexpr), ...concatParts(n.rexpr)];
}

function recordExpressionUseKinds(ast: any, env: Env, ctx: Ctx): void {
  if (!ast) return;
  walk(ast, (k, v) => {
    if (k === "FuncCall") {
      const base = (nameList(v.funcname).map((x) => x.toLowerCase()).pop() ?? "");
      if (base === "format") {
        const args = v.args ?? [];
        const fmt = constSqlString(args[0]);
        if (fmt !== undefined) {
          for (const conversion of formatConversions(fmt)) {
            if (conversion.specifier !== "s") continue;
            const arg = args[conversion.argIndex];
            if (!arg) continue;
            addUseKind(ctx, evalNode(arg, env), classifySqlContext(fmt, conversion.position));
          }
        }
      }
      return undefined;
    }
    if (k === "A_Expr") {
      const op = nameList(v.name).join(".").toLowerCase();
      if (op === "||" || op.endsWith(".||")) {
        const parts = concatParts({ A_Expr: v });
        const probe = parts.map((part) => constSqlString(part) ?? "x").join("");
        if (/\b(select|from|where|order\s+by|and|or)\b/i.test(probe)) {
          let sql = "";
          const holes: Array<{ node: any; position: number }> = [];
          for (const part of parts) {
            const fixed = constSqlString(part);
            if (fixed !== undefined) sql += fixed;
            else {
              holes.push({ node: part, position: sql.length });
              sql += "\u0001";
            }
          }
          for (const hole of holes) {
            const [holeKind, holeNode] = variant(hole.node);
            const holeFunc = holeKind === "FuncCall" ? (nameList(holeNode.funcname).map((x) => x.toLowerCase()).pop() ?? "") : "";
            if (holeFunc === "format") continue;
            addUseKind(ctx, evalNode(hole.node, env), classifySqlContext(sql, hole.position));
          }
        }
      }
    }
    return undefined;
  });
}

function paramUseKind(def: FunctionDef, param: ParamInfo): SqlUseKind {
  const kinds = [...(def.paramUseKinds.get(param.position) ?? [])].filter((kind) => kind !== "unknown");
  return kinds.length === 1 ? kinds[0] : "unknown";
}

function usingExample(param: string, like: boolean): string {
  if (like) {
    return [
      `-- Bind the LIKE value separately with USING. Example for ${param}:`,
      `execute $sql$select row_to_json(t) from (select * from your_table where your_column ilike '%' || $1 || '%') t$sql$`,
      `  using ${param};`,
    ].join("\n");
  }
  return [
    `-- Bind values separately with USING. Example for ${param}:`,
    `execute 'select row_to_json(t) from (select * from your_table where your_column = $1) t'`,
    `  using ${param};`,
  ].join("\n");
}

function identifierExample(param: string): string {
  return [
    `-- Quote table or column names with %I, never %s. Example for ${param}:`,
    `execute format('select row_to_json(t) from (select * from %I) t', ${param});`,
  ].join("\n");
}

function orderExample(param: string): string {
  return [
    `-- For sort order or fixed SQL fragments, choose only fixed strings. Example for ${param}:`,
    `v_order := case ${param}`,
    `  when 'name asc' then 'name asc'`,
    `  when 'name desc' then 'name desc'`,
    `  else 'id asc'`,
    `end;`,
  ].join("\n");
}

function fixText(params: ParamInfo[], def: FunctionDef, helperName?: string): string {
  const blocks: string[] = [];
  if (helperName) {
    blocks.push(`-- Do not pass SQL text to ${helperName}.\n-- Run the query inside this function and bind values with USING.`);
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

function blockStarts(def: FunctionDef): any[] {
  const blocks: any[] = [];
  walk(def.pl?.action, (k, v) => {
    if (k === "PLpgSQL_stmt_block") blocks.push(v);
    return undefined;
  });
  return blocks.sort((a, b) => (a.lineno ?? 0) - (b.lineno ?? 0));
}

function datumOwnerBlocks(def: FunctionDef): Map<number, any> {
  const root = def.pl?.action?.PLpgSQL_stmt_block;
  const blocks = blockStarts(def);
  const owners = new Map<number, any>();
  def.datums.forEach((d, index) => {
    if (d.lineno === undefined) {
      owners.set(index, root);
      return;
    }
    owners.set(index, blocks.find((b) => (b.lineno ?? 0) >= d.lineno!) ?? root);
  });
  return owners;
}

function hasShadowedVariableAst(ast: any, ctx: Ctx): boolean {
  const owners = datumOwnerBlocks(ctx.def);
  let shadowed = false;
  walk(ast, (k, v) => {
    if (k !== "ColumnRef") return undefined;
    const name = columnName(v);
    if (!name) return undefined;
    const indexes = ctx.def.datums.map((d, index) => d.refname === name ? index : -1).filter((index) => index >= 0);
    if (indexes.length > 1 && indexes.slice(1).some((index) => ctx.blockStack.includes(owners.get(index)))) shadowed = true;
    return undefined;
  });
  return shadowed;
}

function hasShadowedVariableRef(expr: any, ctx: Ctx): boolean {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const ast = parseExpression(parseMode === 3 ? stripAssignment(text) : text, parseMode === 0);
  return hasShadowedVariableAst(ast, ctx);
}

function reportDynamic(ctx: Ctx, env: Env, stmt: any, queryExpr: any, execKind: string): void {
  // The second pass exists only to find callers of dangerous helper functions. Running the
  // direct EXECUTE check again would duplicate every direct finding.
  if (ctx.helperRegistry) return;
  const value = evalPlExpr(queryExpr, env);
  if (value.risk === "safe") return;
  const sourceNames = [...value.sources];
  const params = ctx.def.params.filter((p) => sourceNames.includes(p.name) || sourceNames.includes(`$${p.position}`));
  const shadowed = params.some((p) => ctx.def.datums.filter((d) => d.refname === p.name || d.refname === `$${p.position}`).length > 1) || hasShadowedVariableRef(queryExpr, ctx);
  const clearText = value.risk === "unsafe" && !shadowed && params.some((p) => p.textLike);
  const exposed = ctx.def.exposed;
  const severity: Severity = clearText && exposed ? "high" : "medium";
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
    fix: fixText(params, ctx.def),
  });
}

function helperMatches(fc: any, env: Env, ctx: Ctx): Array<{ def: FunctionDef; paramIndexes: number[] }> {
  if (!ctx.helperRegistry) return [];
  const parts = nameList(fc.funcname).map((x) => x.toLowerCase());
  const def = resolveNamedFunction(ctx.helperRegistry, parts, fc.args ?? [], env, ctx.def.searchPath);
  return def && def.dangerousParams.size > 0 ? [{ def, paramIndexes: [...def.dangerousParams] }] : [];
}

function scanHelpersInAst(ast: any, env: Env, ctx: Ctx, lineno: number): void {
  if (!ast || !ctx.helperRegistry) return;
  walk(ast, (k, v) => {
    if (k !== "FuncCall") return undefined;
    for (const match of helperMatches(v, env, ctx)) {
      let combined = SAFE;
      const usedIndexes: number[] = [];
      const highSources = new Set<string>();
      let shadowedHighArgument = false;
      for (const index of match.paramIndexes) {
        const argNode = (v.args ?? [])[index];
        if (!argNode) continue;
        const value = evalNode(argNode, env);
        if (value.risk === "safe") continue;
        for (const kind of match.def.paramUseKinds.get(index + 1) ?? []) addUseKind(ctx, value, kind);
        combined = combine(combined, value);
        usedIndexes.push(index);
        if (value.risk === "unsafe" && match.def.dangerousParamSeverity.get(index) === "high") {
          for (const source of value.sources) highSources.add(source);
          if (hasShadowedVariableAst(argNode, ctx)) shadowedHighArgument = true;
        }
      }
      if (usedIndexes.length === 0) continue;
      const sourceNames = [...combined.sources];
      const params = ctx.def.params.filter((p) => sourceNames.includes(p.name) || sourceNames.includes(`$${p.position}`));
      const highParams = ctx.def.params.filter((p) => highSources.has(p.name) || highSources.has(`$${p.position}`));
      const shadowed = shadowedHighArgument || highParams.some((p) => ctx.def.datums.filter((d) => d.refname === p.name || d.refname === `$${p.position}`).length > 1);
      const severity: Severity = ctx.def.exposed && !shadowed && highParams.some((p) => p.textLike) ? "high" : "medium";
      const helperName = display(match.def.q);
      const callerName = ctx.def.kind === "do" ? "anonymous DO block" : display(ctx.def.q);
      const dedupe = `${callerName}|${helperName}|${lineno}`;
      if (ctx.helperReports.has(dedupe)) continue;
      ctx.helperReports.add(dedupe);
      const line = lineInFile(ctx.def, lineno);
      ctx.findings.push({
        ruleId: "dynamic_sql_injection",
        severity,
        file: ctx.def.candidate.loc.file,
        line,
        anchor: `${ctx.def.candidate.loc.anchor}|helper|${helperName}|${usedIndexes.join(",")}`.toLowerCase().replace(/\s+/g, " "),
        ignoreRange: ctx.def.candidate.loc.ignoreRange,
        message: `${ctx.def.kind === "do" ? "This DO block" : `Function ${callerName}`} builds SQL text from ${params.length ? `parameter${params.length === 1 ? "" : "s"} ${params.map((p) => p.name).join(", ")}` : "a value the checker cannot trace"} and passes that string to ${helperName}, where it is executed.`,
        fix: fixText(params, ctx.def, helperName),
      });
    }
    return undefined;
  });
}

function scanPlExpr(expr: any, env: Env, ctx: Ctx, lineno: number): void {
  const text = expr?.PLpgSQL_expr?.query ?? expr?.query ?? "";
  if (!text) return;
  const parseMode = expr?.PLpgSQL_expr?.parseMode ?? expr?.parseMode;
  const whole = parseMode === 0;
  const normalized = parseMode === 3 ? stripAssignment(text) : text;
  const ast = parseExpression(normalized, whole);
  recordExpressionUseKinds(ast, env, ctx);
  scanHelpersInAst(ast, env, ctx, lineno);
}

interface FlowResult {
  env: Env;
  written: Set<string>;
}

function processList(stmts: any[], env: Env, ctx: Ctx): FlowResult {
  let cur = env;
  const written = new Set<string>();
  for (const obj of stmts ?? []) {
    const r = processStmt(obj, cur, ctx);
    cur = r.env;
    for (const w of r.written) written.add(w);
    if (stmtTerminalKind(obj) !== "none") break;
  }
  return { env: cur, written };
}

type TerminalKind = "none" | "return" | "error" | "exit";

function stmtTerminalKind(obj: any): TerminalKind {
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
      const kinds = exceptions.map((item: any) => stmtsTerminalKind((item.PLpgSQL_exception ?? item).action ?? []));
      if (kinds.some((k: TerminalKind) => k === "none")) return "none";
      if (kinds.every((k: TerminalKind) => k === "return")) return "return";
      if (kinds.every((k: TerminalKind) => k === "error")) return "error";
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
      if (kinds.every((k: TerminalKind) => k === "return")) return "return";
      if (kinds.every((k: TerminalKind) => k === "error")) return "error";
      return kinds.every((k: TerminalKind) => k !== "none") ? "exit" : "none";
    }
    case "PLpgSQL_stmt_case": {
      const elseBody = stmt.else_stmts ?? stmt.else_body;
      if (!elseBody) return "none";
      const branches = (stmt.case_when_list ?? stmt.when_clauses ?? []).map((w: any) => (w.PLpgSQL_case_when ?? w.PLpgSQL_when_clause ?? w).stmts ?? []);
      branches.push(elseBody);
      const kinds = branches.map(stmtsTerminalKind);
      if (kinds.every((k: TerminalKind) => k === "return")) return "return";
      if (kinds.every((k: TerminalKind) => k === "error")) return "error";
      return kinds.every((k: TerminalKind) => k !== "none") ? "exit" : "none";
    }
    default:
      return "none";
  }
}

function stmtsTerminalKind(stmts: any[]): TerminalKind {
  if (!stmts || stmts.length === 0) return "none";
  return stmtTerminalKind(stmts[stmts.length - 1]);
}

function stmtsDefinitelyExit(stmts: any[]): boolean {
  return stmtsTerminalKind(stmts) !== "none";
}

function splitLoopBody(stmts: any[]): { full: any[]; conditionalPrefix?: any[] } {
  const full: any[] = [];
  let conditionalPrefix: any[] | undefined;
  for (const obj of stmts ?? []) {
    const [kind, stmt] = statementKind(obj);
    const isExit = kind === "PLpgSQL_stmt_exit" && stmt.is_exit === true;
    if (isExit && stmt.cond && conditionalPrefix === undefined) conditionalPrefix = [...full];
    full.push(obj);
    if (isExit && !stmt.cond) break;
  }
  return { full, conditionalPrefix };
}

function processStmt(obj: any, inputEnv: Env, ctx: Ctx): FlowResult {
  const [kind, stmt] = statementKind(obj);
  if (!kind.startsWith("PLpgSQL_stmt")) return { env: inputEnv, written: new Set() };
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
            written: new Set([...result.written, ...handled.written]),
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
      const written = new Set<string>();
      if (target && !isShadowedLocalTarget(ctx.def, target, typeof stmt.varno === "number" ? stmt.varno : 0)) {
        for (const n of setVariable(env, ctx.def, target, value)) written.add(n);
      }
      return { env, written };
    }
    case "PLpgSQL_stmt_dynexecute": {
      scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      reportDynamic(ctx, inputEnv, stmt, stmt.query, "EXECUTE");
      for (const p of stmt.params ?? []) scanPlExpr(p, inputEnv, ctx, lineno);
      if (!stmt.into || !stmt.target) return { env: inputEnv, written: new Set() };
      return assignIntoTarget(stmt.target, inputEnv, ctx, [UNKNOWN]);
    }
    case "PLpgSQL_stmt_execsql": {
      scanPlExpr(stmt.sqlstmt, inputEnv, ctx, lineno);
      if (stmt.into && stmt.target) return assignIntoTarget(stmt.target, inputEnv, ctx, staticSelectValues(stmt.sqlstmt, inputEnv));
      return { env: inputEnv, written: new Set() };
    }
    case "PLpgSQL_stmt_return_query": {
      if (stmt.dynquery) {
        scanPlExpr(stmt.dynquery, inputEnv, ctx, lineno);
        reportDynamic(ctx, inputEnv, stmt, stmt.dynquery, "RETURN QUERY EXECUTE");
      }
      if (stmt.query) scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      return { env: inputEnv, written: new Set() };
    }
    case "PLpgSQL_stmt_open": {
      if (stmt.dynquery) {
        scanPlExpr(stmt.dynquery, inputEnv, ctx, lineno);
        reportDynamic(ctx, inputEnv, stmt, stmt.dynquery, "OPEN ... FOR EXECUTE");
      }
      if (stmt.query) scanPlExpr(stmt.query, inputEnv, ctx, lineno);
      return { env: inputEnv, written: new Set() };
    }
    case "PLpgSQL_stmt_if": {
      scanPlExpr(stmt.cond, inputEnv, ctx, lineno);
      const branches: Array<{ flow: FlowResult; returns: boolean }> = [];
      const addBranch = (body: any[]): void => {
        branches.push({ flow: processList(body, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(body) });
      };
      addBranch(stmt.then_body ?? []);
      for (const e of stmt.elsif_list ?? []) {
        const elif = e.PLpgSQL_if_elsif ?? e;
        scanPlExpr(elif.cond, inputEnv, ctx, elif.lineno ?? lineno);
        addBranch(elif.stmts ?? []);
      }
      if (stmt.else_body) addBranch(stmt.else_body);
      else branches.push({ flow: { env: copyEnv(inputEnv), written: new Set() }, returns: false });
      const live = branches.filter((b) => !b.returns).map((b) => b.flow);
      const written = new Set([...new Set(live.flatMap((b) => [...b.written]))]);
      if (live.length === 0) return { env: copyEnv(inputEnv), written };
      return { env: mergeBranches(inputEnv, live), written };
    }
    case "PLpgSQL_stmt_case": {
      scanPlExpr(stmt.t_expr, inputEnv, ctx, lineno);
      const branches: Array<{ flow: FlowResult; returns: boolean }> = [];
      for (const w of stmt.case_when_list ?? stmt.when_clauses ?? []) {
        const clause = w.PLpgSQL_case_when ?? w.PLpgSQL_when_clause ?? w;
        scanPlExpr(clause.expr, inputEnv, ctx, clause.lineno ?? lineno);
        const body = clause.stmts ?? [];
        branches.push({ flow: processList(body, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(body) });
      }
      const elseBody = stmt.else_stmts ?? stmt.else_body;
      if (elseBody) branches.push({ flow: processList(elseBody, copyEnv(inputEnv), ctx), returns: stmtsDefinitelyExit(elseBody) });
      else branches.push({ flow: { env: copyEnv(inputEnv), written: new Set() }, returns: false });
      const live = branches.filter((b) => !b.returns).map((b) => b.flow);
      const written = new Set([...new Set(live.flatMap((b) => [...b.written]))]);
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
      const firstExit = parts.conditionalPrefix ? processList(parts.conditionalPrefix, copyEnv(inputEnv), ctx) : undefined;
      const zeroTrip = { env: copyEnv(inputEnv), written: new Set<string>() };
      const entryPaths = [first, ...(firstExit ? [firstExit] : []), ...(kind === "PLpgSQL_stmt_loop" ? [] : [zeroTrip])];
      let merged = mergeBranches(inputEnv, entryPaths);
      let written = new Set([...first.written, ...(firstExit ? firstExit.written : [])]);
      if (first.written.size > 0) {
        // Values assigned near the end of one iteration are visible to statements near the start
        // of the next iteration. Exit paths leave the loop, so only the completed-iteration state
        // feeds that pass; exact duplicates are removed before findings are returned.
        const second = processList(body, copyEnv(first.env), ctx);
        const secondExit = parts.conditionalPrefix ? processList(parts.conditionalPrefix, copyEnv(first.env), ctx) : undefined;
        merged = mergeBranches(inputEnv, [
          first,
          second,
          ...(firstExit ? [firstExit] : []),
          ...(secondExit ? [secondExit] : []),
          ...(kind === "PLpgSQL_stmt_loop" ? [] : [zeroTrip]),
        ]);
        written = new Set([...written, ...second.written, ...(secondExit ? secondExit.written : [])]);
      }
      // Conditional loops may run zero times; bare LOOP always enters, but may still exit early.
      return { env: merged, written };
    }
    default: {
      // Expressions in PERFORM, GET DIAGNOSTICS, cursor arguments and less common statements still
      // get scanned for helper calls. Unknown nested statement lists are processed conservatively.
      for (const value of Object.values(stmt ?? {})) {
        if ((value as any)?.PLpgSQL_expr) scanPlExpr(value, inputEnv, ctx, lineno);
        else if (Array.isArray(value) && value.some((x) => Object.keys(x ?? {})[0]?.startsWith("PLpgSQL_stmt"))) {
          processList(value, inputEnv, ctx);
        }
      }
      return { env: inputEnv, written: new Set() };
    }
  }
}

function inputParams(node: any): ParamInfo[] {
  const out: ParamInfo[] = [];
  let position = 0;
  for (const raw of node?.parameters ?? []) {
    const p = raw.FunctionParameter ?? raw;
    const mode = p.mode ?? "FUNC_PARAM_DEFAULT";
    if (!["FUNC_PARAM_DEFAULT", "FUNC_PARAM_IN", "FUNC_PARAM_INOUT", "FUNC_PARAM_VARIADIC"].includes(mode)) continue;
    position++;
    const typeName = typeNameFromTypeName(p.argType);
    const signatureType = `${normalizedType(typeName)}${p.argType?.arrayBounds?.length ? "[]" : ""}`;
    const name = (p.name ?? `$${position}`).toLowerCase();
    out.push({ name, position, typeName, signatureType, textLike: isTextType(typeName), safeType: isSafeType(typeName), hasDefault: p.defexpr !== undefined });
  }
  return out;
}

export interface FunctionIdentity {
  nameKey: string;
  signature: string;
}

export function createFunctionIdentity(node: any): FunctionIdentity | undefined {
  const q = listToName(nameList(node?.funcname));
  if (!q.name) return undefined;
  const nameKey = key(q);
  return { nameKey, signature: `${nameKey}(${inputParams(node).map((p) => p.signatureType).join(",")})` };
}

export interface DropFunctionTarget {
  nameKey: string;
  signature: string;
  argsUnspecified: boolean;
}

function dropObjectTarget(object: any): DropFunctionTarget | undefined {
  const withArgs = object?.ObjectWithArgs ?? object;
  const q = listToName(nameList(withArgs?.objname));
  if (!q.name) return undefined;
  const args = (withArgs?.objargs ?? []).map((raw: any) => {
    const typeNode = raw?.TypeName ?? raw;
    const typeName = typeNameFromTypeName(typeNode);
    return `${normalizedType(typeName)}${typeNode?.arrayBounds?.length ? "[]" : ""}`;
  });
  const nameKey = key(q);
  return { nameKey, signature: `${nameKey}(${args.join(",")})`, argsUnspecified: withArgs?.args_unspecified === true };
}

export function dropFunctionTargets(node: any): DropFunctionTarget[] {
  if (node?.removeType !== "OBJECT_FUNCTION") return [];
  return (node.objects ?? []).map(dropObjectTarget).filter((t: DropFunctionTarget | undefined): t is DropFunctionTarget => t !== undefined);
}

function datumList(pl: any): Array<{ refname: string; typeName: string; defaultVal?: any; lineno?: number }> {
  return (pl?.datums ?? [])
    .map((d: any) => d.PLpgSQL_var ?? d.PLpgSQL_row ?? d.PLpgSQL_rec)
    .filter(Boolean)
    .map((d: any) => ({ refname: String(d.refname ?? "").toLowerCase(), typeName: d.datatype?.PLpgSQL_type?.typname ?? "", defaultVal: d.default_val, lineno: d.lineno }));
}

function buildEnv(def: FunctionDef): Env {
  const env: Env = new Map();
  for (const d of def.datums) {
    if (!d.refname) continue;
    env.set(d.refname, { risk: "safe", sources: new Set(), typeName: d.typeName });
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
    env.set(d.refname, { ...(isSafeType(d.typeName) ? SAFE : value), typeName: d.typeName });
  }
  return env;
}

function analyzeOne(def: FunctionDef, helperRegistry?: Map<string, FunctionDef[]>): RawFinding[] {
  const findings: RawFinding[] = [];
  const action = def.pl?.action?.PLpgSQL_stmt_block;
  const ctx: Ctx = { def, findings, helperRegistry, helperReports: new Set<string>(), blockStack: action ? [action] : [] };
  const previousSearchPath = activeSqlSearchPath;
  activeSqlSearchPath = def.searchPath;
  try {
    const env = buildEnv(def);
    for (const d of def.datums) {
      if (d.defaultVal) scanPlExpr(d.defaultVal, env, ctx, d.lineno ?? 1);
    }
    if (action) processList(action.body ?? [], env, ctx);
    return findings;
  } finally {
    activeSqlSearchPath = previousSearchPath;
  }
}

function configuredSearchPath(node: any, kind: "function" | "do"): string[] | undefined {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const setting = options.find((o) => o.name === "set" && o.arg?.VariableSetStmt?.name === "search_path")?.arg?.VariableSetStmt;
  if (!setting) return undefined;
  if (setting.kind === "VAR_RESET") return [];
  return (setting.args ?? []).map((arg: any) => (constString(arg) ?? "").toLowerCase());
}

function languageOf(node: any, kind: "function" | "do"): string {
  const options = kind === "function" ? defElems(node?.options) : defElems(node?.args);
  const lang = options.find((o) => o.name === "language");
  return (strVal(lang?.arg) ?? (kind === "do" ? "plpgsql" : "sql")).toLowerCase();
}

function makeSqlFunctionDef(candidate: DynamicCandidate): SqlFunctionDef | undefined {
  if (candidate.kind !== "function" || languageOf(candidate.node, candidate.kind) !== "sql") return undefined;
  let body = functionBody(candidate.node, candidate.kind).trim();
  const returnBody = body.match(/^return\b([\s\S]*)$/i);
  if (returnBody) body = `select ${returnBody[1].trim().replace(/;\s*$/, "")}`;
  if (!/^select\b/i.test(body)) return undefined;
  return {
    q: listToName(nameList(candidate.node.funcname)),
    params: inputParams(candidate.node),
    body,
    searchPath: configuredSearchPath(candidate.node, candidate.kind),
  };
}

function makeDef(candidate: DynamicCandidate, options: DynamicSqlOptions): FunctionDef | undefined {
  const lang = languageOf(candidate.node, candidate.kind);
  if (lang !== "plpgsql") return undefined;
  let parsed: any;
  try {
    parsed = parsePlPgSQLSync(candidate.statement.text);
  } catch {
    return undefined;
  }
  const pl = parsed.plpgsql_funcs?.[0]?.PLpgSQL_function;
  if (!pl?.action) return undefined;
  const q = candidate.kind === "function" ? listToName(nameList(candidate.node.funcname)) : { schema: "", name: "anonymous_do" };
  return {
    q,
    kind: candidate.kind,
    candidate,
    pl,
    datums: datumList(pl),
    params: candidate.kind === "function" ? inputParams(candidate.node) : [],
    exposed: options.supabase && options.exposedSchemas.includes(q.schema),
    dangerousParams: new Set(),
    dangerousParamSeverity: new Map(),
    paramUseKinds: new Map(),
    searchPath: configuredSearchPath(candidate.node, candidate.kind),
  };
}

/**
 * Finds PL/pgSQL dynamic SQL whose text contains caller input. The first pass traces assignments
 * inside each function with the real PL/pgSQL parser. The second pass uses the dangerous helper
 * functions found in the same project and reports callers that pass tainted SQL fragments to them.
 */
function analyzeDynamicSqlWithRegistry(candidates: DynamicCandidate[], options: DynamicSqlOptions): RawFinding[] {
  const parsedDefs = candidates.map((c) => makeDef(c, options)).filter((d): d is FunctionDef => d !== undefined);
  const latestFunctions = new Map<string, FunctionDef>();
  const doBlocks: FunctionDef[] = [];
  for (const def of parsedDefs) {
    if (def.kind === "do") {
      doBlocks.push(def);
      continue;
    }
    const signature = `${key(def.q)}(${def.params.map((p) => p.signatureType).join(",")})`;
    latestFunctions.set(signature, def);
  }
  const defs = [...latestFunctions.values(), ...doBlocks];
  const findings: RawFinding[] = [];
  for (const def of defs) findings.push(...analyzeOne(def));

  const registry = new Map<string, FunctionDef[]>();
  for (const def of defs) {
    if (def.kind !== "function") continue;
    const k = key({ schema: def.q.schema.toLowerCase(), name: def.q.name.toLowerCase() });
    registry.set(k, [...(registry.get(k) ?? []), def]);
  }
  if (registry.size > 0) {
    for (const def of defs) findings.push(...analyzeOne(def, registry));
  }
  const seen = new Set<string>();
  return findings.filter((f) => {
    const k = `${f.file}\0${f.line}\0${f.ruleId}\0${f.severity}\0${f.message}\0${f.anchor}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function analyzeDynamicSql(candidates: DynamicCandidate[], options: DynamicSqlOptions): RawFinding[] {
  const latestSqlFunctions = new Map<string, SqlFunctionDef>();
  for (const candidate of candidates) {
    if (candidate.kind !== "function" || languageOf(candidate.node, candidate.kind) !== "sql") continue;
    const q = listToName(nameList(candidate.node.funcname));
    const params = inputParams(candidate.node);
    const signature = `${key(q)}(${params.map((p) => p.signatureType).join(",")})`;
    const def = makeSqlFunctionDef(candidate);
    if (def) latestSqlFunctions.set(signature, def);
    else latestSqlFunctions.delete(signature);
  }
  const sqlFunctions = new Map<string, SqlFunctionDef[]>();
  for (const def of latestSqlFunctions.values()) {
    const k = key({ schema: def.q.schema.toLowerCase(), name: def.q.name.toLowerCase() });
    sqlFunctions.set(k, [...(sqlFunctions.get(k) ?? []), def]);
  }
  const previous = activeSqlFunctions;
  activeSqlFunctions = sqlFunctions;
  try {
    return analyzeDynamicSqlWithRegistry(candidates, options);
  } finally {
    activeSqlFunctions = previous;
  }
}
