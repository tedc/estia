#!/usr/bin/env node
// Serves the static export of a tool (apps/<tool>/out) on this computer, as GitHub Pages would:
// `node scripts/serve-static.mjs apps/orario/out 3212 [/base-path]`. No dependencies; only for
// trying a build and for the end-to-end tests, never for production.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const [dir = 'out', port = '3200', basePath = ''] = process.argv.slice(2);
const root = resolve(dir);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function fileFor(urlPath) {
  if (basePath && !urlPath.startsWith(basePath)) return null;
  const rest = decodeURIComponent(urlPath.slice(basePath.length) || '/');
  const path = normalize(join(root, rest));
  if (!path.startsWith(root)) return null;
  if (existsSync(path) && statSync(path).isDirectory()) {
    const index = join(path, 'index.html');
    return existsSync(index) ? index : null;
  }
  return existsSync(path) ? path : null;
}

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const file = fileFor(url.pathname);
  const found = file ?? join(root, '404.html');
  response.writeHead(file ? 200 : 404, {
    'content-type': TYPES[extname(found)] ?? 'application/octet-stream',
  });
  createReadStream(found).pipe(response);
}).listen(Number(port), () => {
  process.stdout.write(`Serving ${root} on http://localhost:${port}${basePath}/\n`);
});
