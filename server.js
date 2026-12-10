// Tiny static file server (no dependencies) so the page can load its ES modules.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

export function resolvePublicPath(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const relative = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
  const allowed = relative === "index.html" || relative.startsWith("src/");
  const full = path.join(root, relative);
  if (!allowed || !full.startsWith(root + path.sep) || !(path.extname(full) in types)) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  const headers = {
    "Content-Security-Policy": "default-src 'self'",
    "X-Content-Type-Options": "nosniff",
  };
  try {
    const file = resolvePublicPath(req.url);
    if (!file) throw new Error("not found");
    const body = await readFile(file);
    res.writeHead(200, { ...headers, "Content-Type": types[path.extname(file)] });
    res.end(body);
  } catch {
    res.writeHead(404, { ...headers, "Content-Type": "text/plain" });
    res.end("Not found");
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  server.listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port}`));
}
