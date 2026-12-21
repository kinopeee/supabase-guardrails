import { activeFindings, failing } from "./check";
import { RULES_BY_ID } from "./rules/catalog";
import { SEVERITY_RANK, type Finding, type Severity } from "./types";

const useColor = (): boolean => !!process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string, s: string): string => (useColor() ? `\x1b[${code}m${s}\x1b[0m` : s);
const SEV_LABEL: Record<Severity, string> = { high: "HIGH", medium: "MEDIUM", low: "LOW" };
const SEV_COLOR: Record<Severity, string> = { high: "1;31", medium: "1;33", low: "2" };

function indent(text: string, pad: string): string {
  return text
    .split("\n")
    .map((l) => pad + l)
    .join("\n");
}

export interface Summary {
  high: number;
  medium: number;
  low: number;
  ignored: number;
  baselined: number;
}

export function summarize(findings: Finding[]): Summary {
  const s: Summary = { high: 0, medium: 0, low: 0, ignored: 0, baselined: 0 };
  for (const f of findings) {
    if (f.ignored) s.ignored++;
    else if (f.baselined) s.baselined++;
    else s[f.severity]++;
  }
  return s;
}

export function formatText(findings: Finding[], opts: { failOn: Severity; filesChecked: number; minSeverity?: Severity }): string {
  const min = SEVERITY_RANK[opts.minSeverity ?? "low"];
  const active = activeFindings(findings);
  const shown = active.filter((f) => SEVERITY_RANK[f.severity] >= min);
  const out: string[] = [];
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
    for (const f of ignored) out.push(paint("2", `  ${f.file}:${f.line} ${f.ruleId}: "${f.ignored!.reason}"`));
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

export function formatJson(findings: Finding[], opts: { failOn: Severity; filesChecked: number }): string {
  return JSON.stringify(
    { summary: summarize(findings), failOn: opts.failOn, filesChecked: opts.filesChecked, findings },
    null,
    2,
  );
}

function escapeData(s: string): string {
  return s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

function escapeProp(s: string): string {
  return escapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
}

/**
 * GitHub Actions workflow commands: inline PR annotations.
 * `pathPrefix` makes paths repo-relative when the check runs in a subdirectory.
 */
export function formatGithub(findings: Finding[], pathPrefix = ""): string {
  const level: Record<Severity, string> = { high: "error", medium: "warning", low: "notice" };
  const prefix = pathPrefix && !pathPrefix.endsWith("/") ? `${pathPrefix}/` : pathPrefix;
  return activeFindings(findings)
    .map((f) => {
      const title = `${SEV_LABEL[f.severity]} ${f.ruleId}`;
      const body = `${f.message}\nWhy: ${f.why}\nFix:\n${f.fix}`;
      return `::${level[f.severity]} file=${escapeProp(prefix + f.file)},line=${f.line},title=${escapeProp(title)}::${escapeData(body)}`;
    })
    .join("\n");
}

export function formatMarkdownSummary(findings: Finding[], failOn: Severity): string {
  const s = summarize(findings);
  const active = activeFindings(findings);
  const lines = [
    `## Supabase Guardrails`,
    "",
    `**${s.high} high**, ${s.medium} medium, ${s.low} low${s.ignored ? `, ${s.ignored} ignored with a reason` : ""}${s.baselined ? `, ${s.baselined} in baseline` : ""}. Fails on: \`${failOn}\`.`,
    "",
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
    for (const f of ignored) lines.push(`- \`${f.file}:${f.line}\` \`${f.ruleId}\`: ${f.ignored!.reason}`);
    lines.push("", "</details>", "");
  }
  lines.push(
    "Tip: also run Supabase's own Security Advisor against a real database (`supabase db advisors`), which sees things a static check cannot.",
  );
  return lines.join("\n");
}

/** Message for the AI agent when a hook blocks or warns. Written so the agent can fix and retry. */
export function formatAgentMessage(
  findings: Finding[],
  ctx: { action: "blocked" | "warning"; target: string; what: string; showFile?: boolean },
): string {
  const list = findings
    .slice()
    .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.line - b.line)
    .slice(0, 6);
  const level = list.every(f => f.severity === "high") ? "high-severity " : "";
  const problems = `${list.length} ${level}database safety problem${list.length === 1 ? "" : "s"}`;
  const next =
    ctx.what === "command" || ctx.what === "SQL"
      ? "Nothing was executed. Follow the fix below: retry only with the corrected version, or stop and tell the user if the fix says the agent should not run this."
      : `Nothing was written. Fix the problem${list.length === 1 ? "" : "s"} below and retry right away; keep the rest of your change as it is.`;
  const head =
    ctx.action === "blocked"
      ? `supabase-guardrails BLOCKED this ${ctx.what} (${ctx.target}): ${problems}. ${next}`
      : `supabase-guardrails found ${list.length} possible database safety problem${list.length === 1 ? "" : "s"} in ${ctx.target}. The ${ctx.what} went through. Unless the user asked for exactly this, fix it now using the snippet below.`;
  const body = list.map((f, i) => {
    const line = f.line > 0 ? `line ${f.line}` : "";
    const where = ctx.showFile ? ` (${f.file}${line ? `, ${line}` : ""})` : line ? ` (${line})` : "";
    return [
      `${i + 1}. [${SEV_LABEL[f.severity]}] ${f.ruleId}${where}: ${f.message}`,
      `   Why it matters: ${f.why}`,
      `   Fix:`,
      indent(f.fix, "     "),
      ...(f.ignoreProblem ? [`   Note: ${f.ignoreProblem}`] : []),
    ].join("\n");
  });
  const tail =
    ctx.what === "command"
      ? "Do not try to work around this check. If the user explicitly wants this, tell them what it does and let them run it themselves."
      : "Do not disable RLS or this check to make the error go away. Only if the user has explicitly confirmed this exact behavior, put the comment `-- guardrails-ignore <rule_id>: <the user's reason>` on the line above the statement (use // in code files), and tell the user you did.";
  return [head, "", ...body, "", tail].join("\n");
}

export function formatUserMessage(findings: Finding[], action: "blocked" | "warning"): string {
  const top = findings.slice().sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])[0];
  if (!top) return "";
  const more = findings.length > 1 ? ` (+${findings.length - 1} more)` : "";
  const verb = action === "blocked" ? "blocked" : "flagged";
  return `supabase-guardrails ${verb}: ${top.message} [${top.ruleId}]${more}. The agent was told how to fix it.`;
}

export function ruleDocs(ruleId: string): string | undefined {
  const r = RULES_BY_ID.get(ruleId);
  if (!r) return undefined;
  return [
    `${r.id} (${r.severity}${r.severityNote ? `; ${r.severityNote}` : ""})`,
    r.title,
    r.splinter ? `Supabase Security Advisor equivalent: ${r.splinter}` : "",
    "",
    `Why: ${r.why}`,
    "",
    r.details,
  ]
    .filter((l, i) => l !== "" || i > 1)
    .join("\n");
}
