import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const root = resolve("out");
const port = Number(process.env.PORT ?? 4173);
const contentTypes = {
  ".css": "text/css", ".html": "text/html; charset=utf-8", ".js": "text/javascript",
  ".json": "application/json", ".txt": "text/plain", ".webp": "image/webp",
  ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml",
};

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (prefix && url.pathname === prefix) {
      response.writeHead(308, { location: prefix + "/" }).end();
      return;
    }
    if (!url.pathname.startsWith(prefix + "/")) {
      response.writeHead(404).end();
      return;
    }
    const pathname = decodeURIComponent(url.pathname.slice(prefix.length));
    const file = resolve(join(root, pathname.endsWith("/") ? pathname + "index.html" : pathname));
    if (!file.startsWith(root + sep)) {
      response.writeHead(404).end();
      return;
    }
    const contents = await readFile(file);
    response.writeHead(200, { "content-type": contentTypes[extname(file)] ?? "application/octet-stream" });
    response.end(contents);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () => console.log(`Static preview at http://127.0.0.1:${port}${prefix}/`));
