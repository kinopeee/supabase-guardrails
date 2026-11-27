export type Severity = "high" | "medium" | "low";

export const SEVERITY_RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3 };

export interface Finding {
  ruleId: string;
  severity: Severity;
  /** Path relative to the working directory, using forward slashes. */
  file: string;
  line: number;
  /** What is wrong, specific to this occurrence. */
  message: string;
  /** Why it is dangerous, in one beginner-friendly sentence. */
  why: string;
  /** Copy-pasteable fix (usually SQL) or a short instruction. */
  fix: string;
  /** Stable identity used by the baseline (does not depend on line numbers). */
  fingerprint: string;
  ignored?: { reason: string };
  baselined?: boolean;
  /** Set when an ignore comment exists but is unusable (for example, no reason given). */
  ignoreProblem?: string;
}

/** A finding before ignore comments, fingerprints and severity overrides are applied. */
export interface RawFinding {
  ruleId: string;
  severity: Severity;
  file: string;
  line: number;
  message: string;
  why?: string;
  fix: string;
  /** Text used to build the fingerprint (normalized statement or line). */
  anchor: string;
  /** Lines (inclusive) where an ignore comment for this finding is honored. */
  ignoreRange: [number, number];
}

export type SqlContextKind = "migration" | "seed" | "adhoc";

export interface SourceFile {
  /** Path relative to cwd (forward slashes). */
  path: string;
  content: string;
}
