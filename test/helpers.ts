import * as fs from "node:fs";
import * as path from "node:path";
import { checkTargets } from "../src/check";
import { defaultConfig, type Config } from "../src/config";
import type { Finding } from "../src/types";

export const FIXTURES = path.join(__dirname, "fixtures");

export interface Expectation {
  file: string;
  line: number;
  ruleId: string;
  severity?: string;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (fs.statSync(abs).isDirectory()) out.push(...walk(abs));
    else out.push(abs);
  }
  return out;
}

/** Reads `expect: rule_id[:severity]` markers from every file in a fixture project. */
export function readExpectations(dir: string): Expectation[] {
  const out: Expectation[] = [];
  for (const abs of walk(dir)) {
    const rel = path.relative(dir, abs).split(path.sep).join("/");
    fs.readFileSync(abs, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const m of line.matchAll(/expect:\s*([a-z_]+)(?::(high|medium|low))?/g)) {
          out.push({ file: rel, line: i + 1, ruleId: m[1], severity: m[2] });
        }
      });
  }
  return out;
}

export async function checkFixture(name: string, config?: Partial<Config>): Promise<Finding[]> {
  const dir = path.join(FIXTURES, name);
  const res = await checkTargets(["."], dir, { config: { ...defaultConfig(dir), ...config } });
  return res.findings;
}

export function key(f: { file: string; line: number; ruleId: string }): string {
  return `${f.file}:${f.line} ${f.ruleId}`;
}
