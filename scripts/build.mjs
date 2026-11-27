// Bundles the CLI into dist/cli.cjs (+ the parser's WASM) so the Cursor/Claude plugin and the
// GitHub Action can run it with plain `node`, without `npm install`.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const check = process.argv.includes("--check");
const outDir = check ? mkdtempSync(join(tmpdir(), "sbg-build-")) : join(root, "dist");

mkdirSync(outDir, { recursive: true });
await build({
  entryPoints: [join(root, "src/cli.ts")],
  outfile: join(outDir, "cli.cjs"),
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  minify: false,
  legalComments: "none",
  banner: { js: "#!/usr/bin/env node" },
  define: { __VERSION__: JSON.stringify(pkg.version) },
  logLevel: "warning",
});
copyFileSync(require.resolve("libpg-query/wasm/libpg-query.wasm"), join(outDir, "libpg-query.wasm"));

if (check) {
  const hash = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const stale = ["cli.cjs", "libpg-query.wasm"].filter((f) => {
    try {
      return hash(join(outDir, f)) !== hash(join(root, "dist", f));
    } catch {
      return true;
    }
  });
  rmSync(outDir, { recursive: true, force: true });
  if (stale.length) {
    console.error(`dist/ is out of date (${stale.join(", ")}). Run: npm run build`);
    process.exit(1);
  }
  console.log("dist/ is up to date.");
} else {
  console.log(`Built dist/cli.cjs (v${pkg.version}).`);
}
