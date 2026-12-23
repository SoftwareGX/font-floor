import { readdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";

const TYPES = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2",
};

/** Every HTML file below the folder as a path, index.html as its folder. */
export async function findPages(root) {
  const names = await readdir(root, { recursive: true });
  return names
    .filter((name) => name.endsWith(".html"))
    .map((name) => `/${name.split(sep).join("/")}`.replace(/\/index\.html$/, "/"))
    .sort();
}

async function locate(root, url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }
  for (const candidate of [path, `${path}.html`, `${path}/index.html`]) {
    const file = resolve(join(root, candidate));
    const inside = relative(root, file);
    if (inside.startsWith("..") || isAbsolute(inside)) return null;
    if ((await stat(file).catch(() => null))?.isFile()) return file;
  }
  return null;
}

/** Serves the folder on this computer only. */
export async function serve(folder) {
  const root = resolve(folder);
  const server = createServer(async (request, response) => {
    const file = await locate(root, request.url);
    if (!file) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    response.end(await readFile(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
