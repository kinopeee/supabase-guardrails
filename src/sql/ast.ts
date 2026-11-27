/** Small helpers for walking libpg_query parse trees. */

export interface QualifiedName {
  schema: string;
  name: string;
}

export function strVal(node: any): string | undefined {
  if (node == null) return undefined;
  if (typeof node === "string") return node;
  if (node.String) return node.String.sval;
  if (node.sval !== undefined) return node.sval;
  return undefined;
}

export function nameList(list: any[] | undefined): string[] {
  return (list ?? []).map((n) => strVal(n) ?? "").filter((s) => s !== "");
}

export function rangeVarName(rv: any, defaultSchema = "public"): QualifiedName {
  return { schema: rv?.schemaname ?? defaultSchema, name: rv?.relname ?? "" };
}

/** `[schema, name]` or `[name]` lists, as used by DROP statements. */
export function listToName(items: string[], defaultSchema = "public"): QualifiedName {
  if (items.length >= 2) return { schema: items[items.length - 2], name: items[items.length - 1] };
  return { schema: defaultSchema, name: items[0] ?? "" };
}

export function key(q: QualifiedName): string {
  return `${q.schema}.${q.name}`;
}

/** Renders a name the way you would type it in SQL. */
export function display(q: QualifiedName): string {
  return `${ident(q.schema)}.${ident(q.name)}`;
}

export function ident(s: string): string {
  return /^[a-z_][a-z0-9_$]*$/.test(s) ? s : `"${s.replace(/"/g, '""')}"`;
}

/** Depth-first visit of every object in a parse tree. */
export function walk(node: any, visit: (key: string, value: any) => boolean | void): void {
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

export function collectRangeVars(node: any): QualifiedName[] {
  const out: QualifiedName[] = [];
  walk(node, (k, v) => {
    if (k === "RangeVar") out.push(rangeVarName(v));
  });
  return out;
}

export function roleNames(roles: any[] | undefined): string[] {
  if (!roles || roles.length === 0) return ["public"];
  return roles.map((r) => {
    const spec = r.RoleSpec ?? r;
    if (spec.roletype === "ROLESPEC_PUBLIC") return "public";
    if (spec.roletype === "ROLESPEC_CURRENT_USER") return "current_user";
    if (spec.roletype === "ROLESPEC_SESSION_USER") return "session_user";
    return spec.rolename ?? "";
  });
}

function funcName(fc: any): string {
  return nameList(fc?.funcname).join(".");
}

function unwrapSelectAuthCall(node: any): string | undefined {
  // Matches `auth.uid()` and the recommended `(select auth.uid())` form.
  if (node?.FuncCall) return funcName(node.FuncCall);
  const sub = node?.SubLink?.subselect?.SelectStmt;
  if (sub?.targetList?.length === 1 && !sub.fromClause) {
    const val = sub.targetList[0]?.ResTarget?.val;
    if (val?.FuncCall) return funcName(val.FuncCall);
  }
  if (node?.TypeCast) return unwrapSelectAuthCall(node.TypeCast.arg);
  return undefined;
}

function constValue(node: any): string | undefined {
  const c = node?.A_Const ?? node?.TypeCast?.arg?.A_Const;
  if (!c) return undefined;
  if (c.isnull) return "null";
  if (c.boolval) return String(c.boolval.boolval ?? false);
  if (c.ival) return String(c.ival.ival ?? 0);
  if (c.sval) return `'${c.sval.sval ?? ""}'`;
  if (c.fval) return c.fval.fval;
  return undefined;
}

function isTrueConst(node: any): boolean {
  const c = node?.A_Const ?? node?.TypeCast?.arg?.A_Const;
  if (!c) return false;
  if (c.boolval) return c.boolval.boolval === true;
  if (c.sval && node?.TypeCast) return /^(true|t|yes|on|1)$/i.test(c.sval.sval ?? "");
  return false;
}

/** True for expressions that always evaluate to true: `true`, `1 = 1`, `'a' = 'a'`, `true or ...`. */
export function isTautology(node: any): boolean {
  if (node == null) return false;
  if (isTrueConst(node)) return true;
  const e = node.A_Expr;
  if (e && e.kind === "AEXPR_OP" && nameList(e.name).join() === "=") {
    const l = constValue(e.lexpr);
    const r = constValue(e.rexpr);
    if (l !== undefined && l !== "null" && l === r) return true;
  }
  const b = node.BoolExpr;
  if (b) {
    if (b.boolop === "OR_EXPR") return (b.args ?? []).some(isTautology);
    if (b.boolop === "AND_EXPR") return (b.args ?? []).every(isTautology);
  }
  return false;
}

/** Functions that cannot tell who the user is. Any other function call might, so it counts as an identity check. */
const NON_IDENTITY_FUNCS = new Set([
  "lower", "upper", "length", "char_length", "now", "trim", "btrim", "ltrim", "rtrim",
  "substring", "substr", "concat", "date_trunc", "to_char", "abs", "greatest", "least",
  "nullif", "coalesce", "array_length", "cardinality", "left", "right", "replace",
  "storage.filename", "storage.extension", "storage.foldername",
  "pg_catalog.now", "current_date", "current_timestamp",
]);

const IDENTITY_SQL_FUNCS = new Set([
  "SVFOP_CURRENT_USER", "SVFOP_SESSION_USER", "SVFOP_CURRENT_ROLE", "SVFOP_USER",
]);

/** `auth.uid() is not null` / `auth.role() = 'authenticated'` / `auth.jwt() is not null`: proves login, not ownership. */
function isLoginOnlyPredicate(node: any): boolean {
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
    if ((lf === "auth.role" && rv === "'authenticated'") || (rf === "auth.role" && lv === "'authenticated'")) return true;
  }
  return false;
}

export type IdentityCheck = "identity" | "login-only" | "none";

/** Classifies whether a policy expression looks at *which* user is asking. */
export function classifyIdentity(node: any): IdentityCheck {
  if (node == null) return "none";
  let identity = false;
  let loginOnly = false;
  const visitNode = (n: any): void => {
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

export function referencesUserMetadata(node: any): boolean {
  let found = false;
  walk(node, (k, v) => {
    if (found) return false;
    if ((k === "sval" || k === "String") && typeof v === "string" && /^(raw_)?user_meta_?data$/.test(v)) found = true;
    if (k === "String" && v && typeof v.sval === "string" && /^(raw_user_meta_data|user_metadata)$/.test(v.sval)) found = true;
  });
  return found;
}

/** Reads `DefElem` option lists such as function options or view `WITH (...)` options. */
export function defElems(list: any[] | undefined): Array<{ name: string; arg: any }> {
  return (list ?? []).map((o) => o.DefElem ?? o).map((d) => ({ name: d.defname, arg: d.arg }));
}

export function boolOption(arg: any): boolean {
  if (arg == null) return true;
  if (arg.Boolean) return arg.Boolean.boolval === true;
  if (arg.Integer) return (arg.Integer.ival ?? 0) !== 0;
  const s = strVal(arg) ?? arg?.A_Const?.sval?.sval;
  if (typeof s === "string") return /^(true|on|yes|1)$/i.test(s);
  return false;
}
