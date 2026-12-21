import type { RawFinding, Severity, SqlContextKind } from "../types";
import { ruleInfo } from "../rules/catalog";
import {
  boolOption,
  classifyIdentity,
  collectRangeVars,
  defElems,
  display,
  isTautology,
  key,
  listToName,
  nameList,
  rangeVarName,
  referencesUserMetadata,
  roleNames,
  strVal,
  type QualifiedName,
} from "./ast";
import { analyzeDynamicSql, createFunctionIdentity, dropFunctionTargets, type DynamicCandidate } from "./dynamic-sql";
import { parseSql, type Statement } from "./parser";

export interface SqlInput {
  path: string;
  content: string;
  kind: SqlContextKind;
}

export interface SqlOptions {
  /** Apply Supabase API-exposure rules (RLS, views). Off for plain Postgres projects. */
  supabase: boolean;
  exposedSchemas: string[];
  /** `[api] enabled = false` in config.toml: exposure findings are downgraded to low. */
  apiDisabled?: boolean;
}

const API_EXPOSURE_RULES = new Set([
  "rls_disabled_in_public",
  "policy_exists_rls_disabled",
  "rls_enabled_no_policy",
  "rls_policy_always_true",
  "rls_policy_missing_owner_check",
  "rls_references_user_metadata",
  "security_definer_view",
  "auth_users_exposed",
]);

interface Loc {
  file: string;
  line: number;
  anchor: string;
  ignoreRange: [number, number];
}

interface TableInfo {
  q: QualifiedName;
  known: boolean;
  temp: boolean;
  created?: Loc;
  columns: string[];
  ownerColumn?: string;
  rls: boolean;
  rlsEnabledAt?: Loc;
  rlsDisabledAt?: Loc;
  policies: Map<string, PolicyInfo>;
  revoked: Set<string>;
}

interface PolicyInfo {
  loc: Loc;
  cmd: string;
  roles: string[];
  permissive: boolean;
}

interface ViewInfo {
  q: QualifiedName;
  created: Loc;
  securityInvoker: boolean;
  refs: QualifiedName[];
}

interface FunctionInfo {
  q: QualifiedName;
  created: Loc;
  definer: boolean;
  searchPath: boolean;
}

const OWNER_COLUMNS = ["user_id", "owner_id", "author_id", "profile_id", "created_by", "creator_id", "account_id", "uid"];
const SENSITIVE_COLUMN = /(^|_)(e_?mail|phone|mobile|address|password|passwd|ssn|birth(day|date)?|dob|salary|iban|card_number|credit_card|token|secret|api_key|ip_address)(_|$)/i;
const API_ROLES = new Set(["public", "anon", "authenticated"]);

function normalizeAnchor(text: string): string {
  return text.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function ignoreStartFor(lines: string[], startLine: number): number {
  let k = startLine - 1;
  while (k >= 1) {
    const t = lines[k - 1].trim();
    if (t === "" || t.startsWith("--") || t.startsWith("/*") || t.startsWith("*") || t.endsWith("*/")) k--;
    else break;
  }
  return k + 1;
}

function ownerColumnOf(createStmt: any, columns: string[]): string | undefined {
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

function ownerPolicies(t: string, tableName: string, owner: string): string {
  const cond = `(select auth.uid()) = ${owner}`;
  return [
    `create policy "Users can read their own ${tableName}" on ${t}`,
    `  for select to authenticated using (${cond});`,
    `create policy "Users can create their own ${tableName}" on ${t}`,
    `  for insert to authenticated with check (${cond});`,
    `create policy "Users can update their own ${tableName}" on ${t}`,
    `  for update to authenticated using (${cond}) with check (${cond});`,
    `create policy "Users can delete their own ${tableName}" on ${t}`,
    `  for delete to authenticated using (${cond});`,
  ].join("\n");
}

function enableRlsFix(table: TableInfo): string {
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

export function analyzeSql(files: SqlInput[], options: SqlOptions): RawFinding[] {
  const findings: RawFinding[] = [];
  const tables = new Map<string, TableInfo>();
  const views = new Map<string, ViewInfo>();
  const functions = new Map<string, FunctionInfo>();
  const dynamicCandidates: DynamicCandidate[] = [];
  const exposed = new Set(options.exposedSchemas);

  const tableFor = (q: QualifiedName): TableInfo => {
    let t = tables.get(key(q));
    if (!t) {
      t = { q, known: false, temp: false, columns: [], rls: false, policies: new Map(), revoked: new Set() };
      tables.set(key(q), t);
    }
    return t;
  };

  const isExposed = (schema: string, revoked?: Set<string>): boolean =>
    options.supabase && exposed.has(schema) && !(revoked && revoked.has("anon") && revoked.has("authenticated"));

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
        message: `Could not parse this file: ${(err as Error).message}`,
        fix: "Check the SQL syntax. Other checks were skipped for this file.",
        anchor: "parse-error",
        ignoreRange: [1, 1],
      });
      continue;
    }
    const lines = file.content.split("\n");
    const createdHere = new Set<string>();
    const schemasHere = new Set<string>();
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
        ignoreRange: [ignoreStartFor(lines, err.line), err.line],
      });
    }

    const locOf = (s: Statement): Loc => ({
      file: file.path,
      line: s.startLine,
      anchor: normalizeAnchor(s.text),
      ignoreRange: [ignoreStartFor(lines, s.startLine), s.endLine],
    });

    const report = (
      s: Statement | Loc,
      ruleId: string,
      severity: Severity,
      message: string,
      fix: string,
      why?: string,
    ): void => {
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
          const columns = (n.tableElts ?? []).map((e: any) => e.ColumnDef?.colname).filter(Boolean);
          const t: TableInfo = {
            q,
            known: true,
            temp: n.relation?.relpersistence === "t",
            created: locOf(s),
            columns,
            ownerColumn: ownerColumnOf(n, columns),
            rls: false,
            policies: new Map(),
            revoked: new Set(),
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
            policies: new Map(),
            revoked: new Set(),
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
                t.rlsDisabledAt = undefined;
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
                t.columns = t.columns.filter((c) => c !== col);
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
                      `-- guardrails-ignore drop_column: <why this data can be deleted>`,
                    ].join("\n"),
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
              t.columns = t.columns.map((c) => (c === n.subname ? n.newname : c));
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
          const objs: string[][] = (n.objects ?? []).map((o: any) =>
            o.List ? nameList(o.List.items) : [strVal(o) ?? ""],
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
                    `-- guardrails-ignore drop_table: <why this data can be deleted>`,
                  ].join("\n"),
                );
              }
              tables.delete(key(q));
            }
          } else if (n.removeType === "OBJECT_VIEW") {
            for (const items of objs) views.delete(key(listToName(items)));
          } else if (n.removeType === "OBJECT_POLICY") {
            for (const items of objs) {
              // [schema?, table, policy]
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
                  `-- Remove this statement. To reset a local database use: supabase db reset (local only).\n-- If the user confirmed it, add above it: -- guardrails-ignore drop_schema: <reason>`,
                );
              }
              for (const [k, t] of tables) if (t.q.schema === schema) tables.delete(k);
            }
          } else if (n.removeType === "OBJECT_FUNCTION") {
            for (const target of dropFunctionTargets(n)) {
              const matching = dynamicCandidates
                .map((candidate, index) => ({ candidate, index, identity: candidate.kind === "function" ? createFunctionIdentity(candidate.node) : undefined }))
                .filter((entry) => entry.identity !== undefined);
              const remove = new Set<number>();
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
                  `-- Test data belongs in supabase/seed.sql, which only runs on local resets.`,
                ].join("\n"),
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
              `delete from ${display(q)} where <condition that selects only the rows you mean>;`,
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
                `-- Otherwise add a WHERE clause that selects only the rows you mean.`,
              ].join("\n"),
            );
          }
          break;
        }
        case "CreatePolicyStmt": {
          const t = tableFor(rangeVarName(n.table));
          const policy: PolicyInfo = {
            loc: locOf(s),
            cmd: (n.cmd_name ?? "all").toLowerCase(),
            roles: roleNames(n.roles),
            permissive: n.permissive !== false,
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
          const privs: string[] = (n.privileges ?? []).map((p: any) => p.AccessPriv?.priv_name ?? "");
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

  // Final-state checks: these depend on everything the migrations did, in order.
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
          t.ownerColumn
            ? ownerPolicies(name, t.q.name, t.ownerColumn).split("\n").slice(0, 2).join("\n")
            : `create policy "Anyone can read ${t.q.name}" on ${name}\n  for select to anon, authenticated using (true);`,
        ].join("\n"),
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
        fix: `alter table ${name} enable row level security;`,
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
        fix: `-- Add right after the CREATE TABLE (same migration):\n${enableRlsFix(t)}`,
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
      fix: t.ownerColumn
        ? `-- If the app should use this table, add policies (do not disable RLS):\n${ownerPolicies(display(t.q), t.q.name, t.ownerColumn)}`
        : `-- Fine if only server code (service role) uses this table. Otherwise add a policy, e.g.:\ncreate policy "Anyone can read ${t.q.name}" on ${display(t.q)}\n  for select to anon, authenticated using (true);`,
    });
  }

  for (const v of views.values()) {
    if (v.securityInvoker || !isExposed(v.q.schema, tables.get(key(v.q))?.revoked)) continue;
    const fix = `create or replace view ${display(v.q)} with (security_invoker = true) as\n  <same select as before>;\n-- or, for an existing view: alter view ${display(v.q)} set (security_invoker = true);`;
    if (v.refs.some((r) => r.schema === "auth" && r.name === "users")) {
      findings.push({
        ruleId: "auth_users_exposed",
        severity: "high",
        file: v.created.file,
        line: v.created.line,
        anchor: v.created.anchor,
        ignoreRange: v.created.ignoreRange,
        message: `View ${display(v.q)} reads auth.users and lives in an API-exposed schema, so user emails and metadata can be listed by anyone.`,
        fix: `-- Move the view to a private schema, or build a public.profiles table with only shareable columns:\ncreate schema if not exists private;\nalter view ${display(v.q)} set schema private;`,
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
      message:
        protectedRefs.length > 0
          ? `View ${display(v.q)} reads ${protectedRefs.map(display).join(", ")} (protected by RLS) but runs with the view owner's rights, so it bypasses those policies for every visitor.`
          : `View ${display(v.q)} is in an API-exposed schema and runs with the view owner's rights instead of the caller's, so it ignores RLS on the tables it reads.`,
      fix,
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
      fix: `-- Add  set search_path = ''  to the function definition, right after "security definer", and use\n-- fully qualified names inside it (public.my_table, auth.uid()). For an existing function:\nalter function ${display(f.q)} set search_path = '';`,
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

type Reporter = (s: Statement, ruleId: string, severity: Severity, message: string, fix: string, why?: string) => void;

function checkPolicy(
  s: Statement,
  name: string,
  policy: PolicyInfo,
  using: any,
  check: any,
  t: TableInfo,
  report: Reporter,
): void {
  const table = display(t.q);
  if (!policy.permissive) return;
  const apiRoles = policy.roles.filter((r) => API_ROLES.has(r));
  if (apiRoles.length === 0) return;
  const anyone = apiRoles.includes("public") || apiRoles.includes("anon");
  const who = anyone ? "anyone on the internet (no login needed)" : "any signed-in user (and anyone can sign up)";
  const cmd = policy.cmd;
  // ALTER POLICY only changes the clauses it mentions; clauses it leaves out are not re-checked.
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
      `-- Read roles from app_metadata (only your server can set it) instead:\n--   (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'\n-- or keep roles in your own table protected by RLS.`,
    );
  }

  const isStorage = t.q.schema === "storage" && t.q.name === "objects";
  const owner = isStorage ? "owner_id" : t.ownerColumn ?? "user_id";
  const ownerCond = isStorage ? `(select auth.uid())::text = owner_id` : `(select auth.uid()) = ${owner}`;
  const ownerNote = t.ownerColumn || isStorage ? "" : `\n-- (Replace user_id with the column that stores the row's owner.)`;
  const recreate = (forCmd: string): string => {
    const clauses =
      forCmd === "insert"
        ? `with check (${ownerCond})`
        : forCmd === "select" || forCmd === "delete"
          ? `using (${ownerCond})`
          : `using (${ownerCond})\n  with check (${ownerCond})`;
    return `create policy "${name}" on ${table}\n  for ${forCmd} to authenticated\n  ${clauses};${ownerNote}`;
  };

  switch (cmd) {
    case "select": {
      if (!usingKnown || (using && !isTautology(using))) return;
      const sensitive = t.columns.filter((c) => SENSITIVE_COLUMN.test(c));
      report(
        s,
        "rls_policy_always_true",
        sensitive.length > 0 ? "medium" : "low",
        sensitive.length > 0
          ? `Policy "${name}" lets ${who} read every row of ${table}, including ${sensitive.join(", ")}.`
          : `Policy "${name}" lets ${who} read every row of ${table}. Fine for public content; not for private data.`,
        sensitive.length > 0
          ? `-- If only the owner should see these rows:\n${recreate("select")}\n-- If the table must be public, move ${sensitive.join(", ")} to a separate table with stricter policies.`
          : `-- If this data is private, limit reads to the owner:\n${recreate("select")}`,
        sensitive.length > 0
          ? "Anyone covered by this policy can download every row, so personal data like emails or phone numbers can be scraped in one request."
          : "Everyone covered by this policy can read every row: right for public content (usernames, blog posts), wrong for anything private.",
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
          `-- Only let users insert rows they own:\n${recreate("insert")}\n-- A public form (waitlist, contact) may intend this; then add rate limiting or a captcha.`,
        );
      } else if (classifyIdentity(check) === "none" && t.ownerColumn) {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          `Policy "${name}" lets ${who} insert rows into ${table} without checking that ${t.ownerColumn} is their own id.`,
          recreate("insert"),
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
            recreate(cmd),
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
          `-- Only let users ${verb} their own rows:\n${recreate(cmd)}`,
        );
        return;
      }
      const cls = classifyIdentity(using);
      if (cls !== "identity") {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          cls === "login-only"
            ? `Policy "${name}" only checks that the user is logged in, so any user can ${verb} other users' rows in ${table}.`
            : `Policy "${name}" never checks who the user is, so ${who} can ${verb} any matching row in ${table}.`,
          recreate(cmd),
        );
        return;
      }
      if ((cmd === "update" || cmd === "all") && check && isTautology(check)) {
        report(
          s,
          "rls_policy_missing_owner_check",
          "medium",
          `Policy "${name}" has WITH CHECK (true), so users can rewrite their rows to belong to someone else in ${table}.`,
          recreate(cmd),
        );
      }
      return;
    }
    default:
      return;
  }
}

export function whyFor(ruleId: string): string {
  return ruleInfo(ruleId).why;
}
