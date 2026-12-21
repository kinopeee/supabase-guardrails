import * as fs from "node:fs";
import * as path from "node:path";

function locate(lines: string[], pattern: string[], start: number, eof = false): number {
  if (!pattern.length) return lines.length;
  const last = lines.length - pattern.length;
  for (const normalize of [(s: string) => s, (s: string) => s.trimEnd(), (s: string) => s.trim()]) {
    for (let i = eof ? last : start; i >= start && i <= last; i++) {
      if (pattern.every((line, j) => normalize(line) === normalize(lines[i + j]))) return i;
    }
  }
  throw new Error("Cannot reconstruct apply_patch: context did not match");
}

function update(text: string, body: string[]): string {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const result: string[] = [];
  let cursor = 0;
  for (let i = 0; i < body.length;) {
    let start = cursor;
    if (body[i].startsWith("@@")) {
      const anchor = body[i++].slice(2).trimStart();
      if (anchor) start = locate(lines, [anchor], cursor) + 1;
    }
    const before: string[] = [];
    const after: string[] = [];
    while (i < body.length && !body[i].startsWith("@@") && body[i] !== "*** End of File") {
      const line = body[i++] || " ";
      if (!" +-".includes(line[0])) throw new Error("Invalid apply_patch line");
      if (line[0] !== "+") before.push(line.slice(1));
      if (line[0] !== "-") after.push(line.slice(1));
    }
    if (!before.length && !after.length) throw new Error("Empty apply_patch hunk");
    const eof = body[i] === "*** End of File";
    if (eof) i++;
    const at = locate(lines, before, start, eof);
    if (at > cursor) result.push(lines.slice(cursor, at).join("\n"));
    if (after.length) result.push(after.join("\n"));
    cursor = at + before.length;
  }
  if (cursor < lines.length) result.push(lines.slice(cursor).join("\n"));
  return result.join("\n") + "\n";
}

/** Reconstruct the whole patch in memory. A null entry removes a migration from replay. */
export function patchFiles(command: string, cwd: string): Map<string, string | null> {
  const lines = command.trim().split(/\r?\n/);
  if (lines.shift() !== "*** Begin Patch" || lines.pop() !== "*** End Patch") throw new Error("Invalid apply_patch envelope");
  const files = new Map<string, string | null>();
  for (let i = 0; i < lines.length;) {
    const header = /^\*\*\* (Add|Update|Delete) File: (.+)$/.exec(lines[i++]);
    if (!header) throw new Error("Invalid apply_patch header");
    const file = path.resolve(cwd, header[2]);
    if (header[1] === "Delete") {
      files.set(file, null);
      continue;
    }
    let target = file;
    if (lines[i]?.startsWith("*** Move to: ")) target = path.resolve(cwd, lines[i++].slice(13));
    const start = i;
    while (i < lines.length && (!lines[i].startsWith("*** ") || lines[i] === "*** End of File")) i++;
    const body = lines.slice(start, i);
    if (header[1] === "Add") {
      if (body.some(line => !line.startsWith("+"))) throw new Error("Invalid apply_patch addition");
      files.set(file, body.map(line => line.slice(1)).join("\n") + "\n");
    } else {
      const current = files.has(file) ? files.get(file) : fs.readFileSync(file, "utf8");
      if (current == null) throw new Error("Missing apply_patch source");
      if (target !== file) files.set(file, null);
      files.set(target, update(current, body));
    }
  }
  return files;
}
