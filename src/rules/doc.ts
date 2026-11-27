import { RULES, type RuleCategory } from "./catalog";
import { RULE_EXAMPLES, type RuleExample } from "./examples";

const CATEGORY_TITLES: Record<RuleCategory, string> = {
  "access-control": "Access control (RLS, policies, views)",
  functions: "Functions",
  destructive: "Destructive SQL",
  secrets: "Keys and secrets",
  commands: "Agent shell commands (hooks only)",
  parser: "Parser",
};

function lang(example: RuleExample): string {
  switch (example.kind) {
    case "sql":
      return "sql";
    case "env":
      return "dotenv";
    case "code":
      return "tsx";
    case "shell":
      return "bash";
    default: {
      const unreachable: never = example;
      return unreachable;
    }
  }
}

function where(example: RuleExample): string {
  switch (example.kind) {
    case "sql":
      return "";
    case "env":
    case "code":
      return ` (\`${example.file}\`)`;
    case "shell":
      return "";
    default: {
      const unreachable: never = example;
      return unreachable;
    }
  }
}

/** Renders docs/rules.md. Regenerate with `npm run docs`. */
export function renderRulesDoc(): string {
  const out: string[] = [];
  out.push(
    "# Rules",
    "",
    "<!-- Generated from src/rules/catalog.ts and src/rules/examples.ts by `npm run docs`. Do not edit by hand. -->",
    "",
    "Every example below is checked by the test suite: the **Bad** version must be reported and the **Good** version must not.",
    "",
    "**Severities.** `high` means a real problem that agent hooks block and CI fails on by default. `medium` is reported and shown to the agent, but does not block (it is often right, sometimes intentional). `low` is information.",
    "",
    "Rule IDs match [Supabase splinter](https://github.com/supabase/splinter) (the lints behind the dashboard's Security Advisor) where one exists, so a finding here and an advisor warning on your live database mean the same thing.",
    "",
    "To accept a finding on purpose, put a comment on the line above it. A reason is required:",
    "",
    "```sql",
    "-- guardrails-ignore rls_policy_always_true: product catalog is public on purpose",
    'create policy "Anyone can read products" on public.products for select using (true);',
    "```",
    "",
    "| Rule | Max severity | splinter |",
    "| --- | --- | --- |",
  );
  for (const r of RULES) out.push(`| [\`${r.id}\`](#${r.id}) | ${r.severity} | ${r.splinter ? `\`${r.splinter}\`` : ""} |`);

  const categories = [...new Set(RULES.map((r) => r.category))];
  for (const category of categories) {
    out.push("", `## ${CATEGORY_TITLES[category]}`);
    for (const r of RULES.filter((x) => x.category === category)) {
      const ex = RULE_EXAMPLES[r.id];
      out.push("", `### ${r.id}`, "", `**${r.title}.** Severity: ${r.severity}${r.splinter ? `. splinter: \`${r.splinter}\`` : ""}.`);
      if (r.severityNote) out.push("", `Severity detail: ${r.severityNote}`);
      out.push("", `Why: ${r.why}`, "", r.details);
      if (ex) {
        out.push("", `Bad${where(ex)}:`, "", `\`\`\`${lang(ex)}`, ex.bad, "```", "", `Good${where(ex)}:`, "", `\`\`\`${lang(ex)}`, ex.good, "```");
        if (ex.note) out.push("", ex.note);
      }
    }
  }
  out.push("");
  return out.join("\n");
}
