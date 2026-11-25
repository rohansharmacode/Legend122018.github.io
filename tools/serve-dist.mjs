/*
 * A small static file server for the end-to-end tests and for measuring the built site.
 *
 *   node tools/serve-dist.mjs <folder> <port>
 *
 * "astro preview" allows one running copy for each project, so two test runs in one
 * checkout cannot both use it. This server has no such limit and no dependencies.
 * Like GitHub Pages, it sends text files with gzip when the browser accepts it,
 * and it answers a missing path with 404.html.
 * It listens on 127.0.0.1 only. Do not use it to host the site.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createGzip } from 'node:zlib';

const [folder = 'dist', portText = '4399'] = process.argv.slice(2);
const root = resolve(folder);
const port = Number(portText);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const COMPRESSED = new Set(['.html', '.css', '.js', '.mjs', '.json', '.xml', '.txt', '.svg']);

/** The file for a request path, or null when there is none inside the folder. */
async function findFile(urlPath) {
  let path;
  try {
    path = normalize(decodeURIComponent(urlPath));
  } catch {
    return null;
  }
  let file = join(root, path);
  if (file !== root && !file.startsWith(root + sep)) {
    return null;
  }
  try {
    let info = await stat(file);
    if (info.isDirectory()) {
      file = join(file, 'index.html');
      info = await stat(file);
    }
    return info.isFile() ? file : null;
  } catch {
    return null;
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let status = 200;
  let file = await findFile(url.pathname);
  if (!file) {
    status = 404;
    file = await findFile('/404.html');
  }
  if (!file) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  const extension = extname(file);
  const headers = {
    'content-type': TYPES[extension] ?? 'application/octet-stream',
    // GitHub Pages caches every file for ten minutes.
    'cache-control': 'max-age=600',
  };
  const gzip =
    COMPRESSED.has(extension) && String(request.headers['accept-encoding'] ?? '').includes('gzip');
  if (gzip) {
    headers['content-encoding'] = 'gzip';
    headers.vary = 'Accept-Encoding';
  }
  response.writeHead(status, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => response.destroy());
  if (gzip) {
    stream.pipe(createGzip()).pipe(response);
  } else {
    stream.pipe(response);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}`);
});
