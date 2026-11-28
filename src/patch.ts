import * as fs from "node:fs";
import * as path from "node:path";

export interface PatchedFile {
  /** Path after a rename; this is the path PostToolUse should inspect. */
  filePath: string;
  /** Reconstructed post-patch content when the patch could be applied. */
  content?: string;
  deleted?: boolean;
}

interface Chunk {
  context?: string;
  oldLines: string[];
  newLines: string[];
  eof: boolean;
}

function readLines(file: string): string[] {
  const lines = file.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

function findSequence(lines: string[], pattern: string[], start: number, eof = false): number {
  if (pattern.length === 0) return start;
  const first = eof ? Math.max(start, lines.length - pattern.length) : start;
  for (let i = first; i + pattern.length <= lines.length; i++) {
    if (pattern.every((line, j) => lines[i + j] === line)) return i;
    if (eof) break;
  }
  return -1;
}

function applyChunks(current: string, chunks: Chunk[]): string | undefined {
  const lines = readLines(current);
  let cursor = 0;
  for (const chunk of chunks) {
    if (chunk.context) {
      let index = lines.findIndex((line, i) => i >= cursor && line === chunk.context);
      if (index < 0) index = lines.findIndex((line, i) => i >= cursor && line.includes(chunk.context as string));
      if (index < 0) return undefined;
      cursor = index + 1;
    }
    if (chunk.oldLines.length === 0) {
      // In the apply_patch format, a hunk with only additions appends at EOF; middle-file
      // insertions must include context lines, which make oldLines non-empty.
      lines.splice(lines.length, 0, ...chunk.newLines);
      cursor = lines.length;
      continue;
    }
    const index = findSequence(lines, chunk.oldLines, cursor, chunk.eof);
    if (index < 0) return undefined;
    lines.splice(index, chunk.oldLines.length, ...chunk.newLines);
    cursor = index + chunk.newLines.length;
  }
  return `${lines.join("\n")}\n`;
}

function parseChunks(lines: string[]): Chunk[] {
  const chunks: Chunk[] = [];
  let current: Chunk | undefined;
  const flush = () => {
    if (current && (current.oldLines.length || current.newLines.length || current.context)) chunks.push(current);
  };
  for (const line of lines) {
    if (line === "*** End of File") {
      current ??= { oldLines: [], newLines: [], eof: false };
      current.eof = true;
      continue;
    }
    if (line.startsWith("@@")) {
      flush();
      current = { context: line.length > 2 ? line.slice(2).trim() : undefined, oldLines: [], newLines: [], eof: false };
      continue;
    }
    current ??= { oldLines: [], newLines: [], eof: false };
    const marker = line[0];
    const text = line.slice(1);
    if (marker === "+") current.newLines.push(text);
    else if (marker === "-") current.oldLines.push(text);
    else if (marker === " ") {
      current.oldLines.push(text);
      current.newLines.push(text);
    }
  }
  flush();
  return chunks;
}

function readExisting(root: string, file: string): string {
  try {
    return fs.readFileSync(path.resolve(root, file), "utf8");
  } catch {
    return "";
  }
}

/** Parses Devin/Codex-style apply_patch input. Unified diffs are intentionally not guessed. */
export function parseApplyPatch(patch: string, root: string): PatchedFile[] {
  if (!patch.includes("*** Begin Patch")) return [];
  const lines = patch.split("\n");
  const files: PatchedFile[] = [];
  for (let i = 0; i < lines.length; i++) {
    const add = lines[i].match(/^\*\*\* Add File: (.+)$/);
    if (add) {
      const body: string[] = [];
      while (++i < lines.length && !lines[i].startsWith("*** ")) {
        if (lines[i].startsWith("+")) body.push(lines[i].slice(1));
      }
      files.push({ filePath: add[1].trim(), content: `${body.join("\n")}\n` });
      i--;
      continue;
    }
    const del = lines[i].match(/^\*\*\* Delete File: (.+)$/);
    if (del) {
      files.push({ filePath: del[1].trim(), deleted: true });
      continue;
    }
    const update = lines[i].match(/^\*\*\* Update File: (.+)$/);
    if (!update) continue;
    const sourcePath = update[1].trim();
    let filePath = sourcePath;
    if (lines[i + 1]?.startsWith("*** Move to: ")) {
      filePath = lines[i + 1].slice("*** Move to: ".length).trim();
      i++;
    }
    const body: string[] = [];
    while (++i < lines.length && !lines[i].startsWith("*** ")) body.push(lines[i]);
    files.push({ filePath, content: applyChunks(readExisting(root, sourcePath), parseChunks(body)) });
    i--;
  }
  return files;
}
