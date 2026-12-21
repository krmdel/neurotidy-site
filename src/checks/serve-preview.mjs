#!/usr/bin/env node
// Local static server that mirrors deploy/shell markdown negotiation for verification.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { markdown404, markdownPathFor } from "../templates/markdown.mjs";

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../dist");
const PORT = Number(process.env.PORT || 4173);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
};

function parseAccept(header) {
  return String(header || "").split(",").map((part) => {
    const [type, ...params] = part.trim().split(";");
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    return { type: type.trim().toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
  }).filter((x) => x.type);
}
function wantsMarkdown(accept) {
  const parts = parseAccept(accept);
  const md = parts.find((p) => p.type === "text/markdown");
  if (!md || md.q <= 0) return false;
  const html = parts.find((p) => p.type === "text/html");
  if (html && html.q > md.q) return false;
  return true;
}

function resolveFile(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const full = path.join(DIST, p);
  if (existsSync(full) && statSync(full).isFile()) return full;
  if (!path.extname(p)) {
    const asDir = path.join(DIST, p, "index.html");
    if (existsSync(asDir)) return asDir;
    const asHtml = path.join(DIST, `${p}.html`);
    if (existsSync(asHtml)) return asHtml;
  }
  return null;
}

createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const send = (status, body, headers) => {
    res.writeHead(status, { Vary: "Accept", ...headers });
    res.end(body);
  };

  if (wantsMarkdown(req.headers.accept) && !url.pathname.startsWith("/go/")) {
    const mdRel = markdownPathFor(url.pathname).slice(1);
    const mdFile = path.join(DIST, mdRel);
    if (existsSync(mdFile)) return send(200, readFileSync(mdFile), { "Content-Type": "text/markdown; charset=utf-8" });
    const htmlFile = resolveFile(url.pathname);
    if (!htmlFile) return send(404, markdown404({ url: url.pathname }), { "Content-Type": "text/markdown; charset=utf-8" });
  }

  const file = resolveFile(url.pathname);
  if (!file) {
    const notFound = path.join(DIST, "404.html");
    return send(404, existsSync(notFound) ? readFileSync(notFound) : "Not found", { "Content-Type": "text/html; charset=utf-8" });
  }
  const ext = path.extname(file);
  send(200, readFileSync(file), { "Content-Type": types[ext] || "application/octet-stream" });
}).listen(PORT, "127.0.0.1", () => console.log(`preview http://127.0.0.1:${PORT}`));
