import * as path from "node:path";
import type { RawFinding } from "../types";

export const PUBLIC_ENV_PREFIXES = [
  "NEXT_PUBLIC_",
  "VITE_",
  "EXPO_PUBLIC_",
  "REACT_APP_",
  "NUXT_PUBLIC_",
  "GATSBY_",
  "VUE_APP_",
  "PUBLIC_",
];

const CODE_EXTENSIONS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro"]);
const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const SB_SECRET_RE = /\bsb_secret_[A-Za-z0-9_-]{16,}/g;
/** Names that clearly describe a server-only secret. `PUBLISHABLE`/`ANON` keys are public by design. */
const SECRET_NAME_RE = /(SERVICE_ROLE|SECRET|PRIVATE_KEY|PASSWORD|PASSWD|DATABASE_URL|DB_URL|POSTGRES_URL)/;
const SAFE_NAME_RE = /(PUBLISHABLE|ANON_KEY|_ANON$|PUBLIC_KEY|SITE_KEY)/;
const SERVER_SECRET_REF_RE = /(SERVICE_ROLE|SB_SECRET|SUPABASE_SECRET)/;
const KNOWN_SECRET_VALUES: Array<{ re: RegExp; label: string }> = [
  { re: /^sk_live_[A-Za-z0-9]{10,}/, label: "a Stripe live secret key" },
  { re: /^sk_test_[A-Za-z0-9]{10,}/, label: "a Stripe test secret key" },
  { re: /^rk_live_[A-Za-z0-9]{10,}/, label: "a Stripe restricted key" },
  { re: /^sk-ant-[A-Za-z0-9_-]{10,}/, label: "an Anthropic API key" },
  { re: /^sk-(proj-)?[A-Za-z0-9_-]{20,}/, label: "an OpenAI API key" },
  { re: /^gh[pousr]_[A-Za-z0-9]{20,}/, label: "a GitHub token" },
  { re: /^xox[abposr]-[A-Za-z0-9-]{10,}/, label: "a Slack token" },
  { re: /^AKIA[0-9A-Z]{16}$/, label: "an AWS access key" },
  { re: /^postgres(ql)?:\/\/[^:\s]+:[^@\s]+@/, label: "a database URL with a password" },
];

export interface JwtInfo {
  role?: string;
  ref?: string;
  iss?: string;
}

export function decodeJwt(token: string): JwtInfo | undefined {
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  try {
    const json = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const payload = JSON.parse(json);
    return typeof payload === "object" && payload ? payload : undefined;
  } catch {
    return undefined;
  }
}

/** Returns a description when the value is a Supabase key that must stay secret. */
export function supabaseSecretKind(value: string): string | undefined {
  if (/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(value)) return "a Supabase secret key (sb_secret_...)";
  const m = value.match(/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  if (m) {
    const info = decodeJwt(value);
    if (info?.role === "service_role") return "a Supabase service_role key (its JWT role claim is service_role)";
  }
  return undefined;
}

/** The public local-development keys printed by `supabase start` use this issuer. */
export function isLocalDemoKey(value: string): boolean {
  return decodeJwt(value)?.iss === "supabase-demo";
}

const DEMO_NOTE =
  " This is Supabase's well-known local development key, so it only works on your machine, but code or config that holds it will hold your real key in production.";

export function isEnvFile(file: string): boolean {
  return /^\.env(\..+)?$/.test(path.basename(file));
}

export function isCodeFile(file: string): boolean {
  return CODE_EXTENSIONS.has(path.extname(file));
}

export function publicPrefix(name: string): string | undefined {
  return PUBLIC_ENV_PREFIXES.find((p) => name.startsWith(p));
}

function stripEnvValue(raw: string): string {
  let v = raw.trim();
  if (v.startsWith("#")) return "";
  if ((v.startsWith('"') && v.includes('"', 1)) || (v.startsWith("'") && v.includes("'", 1))) {
    const q = v[0];
    v = v.slice(1, v.indexOf(q, 1));
  } else {
    v = v.replace(/\s+#.*$/, "");
  }
  return v.trim();
}

export interface ProjectHints {
  /** Vite / CRA / Expo projects: everything under src/ runs in the browser. */
  clientSourceDirs: string[];
}

function isClientFile(file: string, content: string, hints: ProjectHints): boolean {
  if (/(^|\/)supabase\/functions\//.test(file)) return false;
  if (/(^|\/)(pages\/api|app\/api)\//.test(file)) return false;
  if (/\.(server|api)\.[jt]sx?$/.test(file) || /(^|\/)\+(page|layout)\.server\.[jt]s$|(^|\/)\+server\.[jt]s$/.test(file)) return false;
  if (/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*["']use client["']/.test(content)) return true;
  if (/\.(vue|svelte)$/.test(file)) return true;
  return hints.clientSourceDirs.some((dir) => file.startsWith(dir.endsWith("/") ? dir : `${dir}/`));
}

const SERVICE_KEY_FIX =
  "1. Rotate the key now in the Supabase dashboard (Project Settings > API keys); assume it is leaked.\n" +
  "2. Put the new key in a server-only variable, e.g. SUPABASE_SERVICE_ROLE_KEY=... in .env.local (no NEXT_PUBLIC_/VITE_ prefix).\n" +
  "3. Use it only in server code (route handlers, server actions, Edge Functions). In the browser use the anon/publishable key with RLS.";

export function scanSecrets(
  file: string,
  content: string,
  hints: ProjectHints,
  isGitignored?: () => boolean | undefined,
): RawFinding[] {
  const findings: RawFinding[] = [];
  const lines = content.split("\n");
  const env = isEnvFile(file);
  const code = isCodeFile(file);
  const sql = file.endsWith(".sql");
  if (!env && !code && !sql) return findings;

  const push = (line: number, ruleId: string, message: string, fix: string, severity: RawFinding["severity"] = "high"): void => {
    const text = lines[line - 1] ?? "";
    findings.push({
      ruleId,
      severity,
      file,
      line,
      message,
      fix,
      anchor: `${ruleId}:${text.trim().replace(/\s+/g, " ")}`,
      ignoreRange: [Math.max(1, line - 1), line],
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
      const sbSecret = value ? supabaseSecretKind(value) : undefined;
      const known = value ? KNOWN_SECRET_VALUES.find((k) => k.re.test(value)) : undefined;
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
      push(firstSecretLine, "env_file_not_gitignored", `${path.basename(file)} contains a secret key but is not listed in .gitignore, so it can be committed.`, `Add this line to .gitignore:\n${path.basename(file)}\nIf it was already committed, rotate the key.`, "medium");
    }
    return findings;
  }

  // Code and SQL files: literal keys.
  lines.forEach((text, i) => {
    for (const m of text.matchAll(JWT_RE)) {
      if (decodeJwt(m[0])?.role === "service_role") {
        const demo = isLocalDemoKey(m[0]);
        push(
          i + 1,
          "service_role_key_exposed",
          `A Supabase service_role key is hard-coded here (the JWT's role claim is service_role). Anyone with access to this ${sql ? "migration" : "code"} or your git history can bypass all RLS.${demo ? DEMO_NOTE : ""}`,
          sql ? `${SERVICE_KEY_FIX}\n4. In SQL, read secrets from Supabase Vault instead: (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')` : SERVICE_KEY_FIX,
          demo ? "medium" : "high",
        );
      }
    }
    for (const _m of text.matchAll(SB_SECRET_RE)) {
      push(i + 1, "service_role_key_exposed", `A Supabase secret key (sb_secret_...) is hard-coded here. Anyone with access to this file or your git history can bypass all RLS.`, SERVICE_KEY_FIX);
    }
  });
  if (sql) return findings;

  // Environment variable references in code.
  const client = isClientFile(file, content, hints);
  const refRe = /(?:process\.env|import\.meta\.env)(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\])/g;
  lines.forEach((text, i) => {
    for (const m of text.matchAll(refRe)) {
      const name = m[1] ?? m[2];
      const prefix = publicPrefix(name);
      if (prefix && SECRET_NAME_RE.test(name) && !SAFE_NAME_RE.test(name)) {
        push(i + 1, "secret_in_public_env", `This code reads ${name}: the ${prefix} prefix means the value is bundled into the browser JavaScript${SERVER_SECRET_REF_RE.test(name) ? ", and a service role key bypasses all RLS" : ""}.`, `Rename the variable to ${name.slice(prefix.length)} (no ${prefix} prefix), read it only in server code, and rotate the key if it was ever deployed.`);
      } else if (!prefix && client && SERVER_SECRET_REF_RE.test(name)) {
        push(i + 1, "service_role_key_in_client", `Client-side code reads ${name}. It is undefined in the browser, and adding a public prefix to "fix" that would publish a key that bypasses RLS.`, `Move this privileged call into server code (a route handler, server action or Edge Function) and call that from the browser.\nIn the browser, create the client with the anon/publishable key and rely on RLS policies.`, "medium");
      }
    }
  });
  return findings;
}
