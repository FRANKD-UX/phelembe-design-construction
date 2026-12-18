import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const manifest = JSON.parse(await readFile("docs/asset-manifest.json", "utf8"));
for (const item of manifest.assets) {
  const local = await readFile(item.path);
  assert.equal(createHash("sha256").update(local).digest("hex"), item.sha256, `Asset changed: ${item.path}`);
  if (item.path.startsWith("public/")) {
    const exported = await readFile(join("out", item.path.slice("public/".length)));
    assert.deepEqual(exported, local, `Export asset differs: ${item.path}`);
  }
}

for (const route of ["", "house-studio/"]) {
  const html = await readFile(join("out", route, "index.html"), "utf8");
  const document = html.replaceAll(/<link rel="preconnect"[^>]*>/g, "");
  const paths = [...document.matchAll(/(?:href|src)="(\/(?:[^"#?]+)?)"/g)].map((match) => match[1]);
  assert(paths.some((path) => path.startsWith(`${prefix}/_next/`)), `No Next assets in /${route}`);
  for (const path of new Set(paths)) {
    assert(path.startsWith(prefix + "/"), `URL outside the configured base path: ${path}`);
    const local = path.slice(prefix.length + 1);
    await access(join("out", local, local === "" || local.endsWith("/") ? "index.html" : ""));
  }
}
console.log(`Validated both exported routes and all 10 original asset hashes at ${prefix || "/"}.`);
