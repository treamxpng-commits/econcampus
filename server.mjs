import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRecordingsService } from './server-recordings.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const handleApiRequest = createRecordingsService(__dirname);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const PUBLIC_FILES = new Set([
  path.resolve(__dirname, 'index.html'),
  path.resolve(__dirname, 'google13c51b32e2aa42d0.html'),
  path.resolve(__dirname, 'ads.txt'),
  path.resolve(__dirname, 'favicon.ico')
]);

const PUBLIC_DIRS = [
  path.resolve(__dirname, 'css'),
  path.resolve(__dirname, 'js'),
  path.resolve(__dirname, 'public'),
  path.resolve(__dirname, 'src')
];

function isAllowedPublicPath(resolvedPath) {
  if (PUBLIC_FILES.has(resolvedPath)) {
    return true;
  }
  if (resolvedPath === path.resolve(__dirname, 'js', 'logic.test.js')) {
    return false;
  }
  return PUBLIC_DIRS.some((dir) => resolvedPath.startsWith(dir + path.sep));
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/api/')) {
    handleApiRequest(req, res, urlPath);
    return;
  }

  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch (_err) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad request');
    return;
  }

  const relativeClean = path.normalize(decodedPath).replace(/^([/\\])+/, '').replace(/^(\.\.[/\\])+/, '');
  const targetRel = relativeClean === '' ? 'index.html' : relativeClean;
  let resolvedPath = path.resolve(__dirname, targetRel);

  if (!path.extname(resolvedPath) && !fs.existsSync(resolvedPath)) {
    resolvedPath = path.resolve(__dirname, 'index.html');
  }

  if (!isAllowedPublicPath(resolvedPath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      if (!path.extname(targetRel)) {
        const indexFallback = path.resolve(__dirname, 'index.html');
        fs.readFile(indexFallback, (readErr, data) => {
          if (readErr) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('Internal server error');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(data);
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(resolvedPath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal server error');
        return;
      }
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`ECON CAMPUS server running at http://0.0.0.0:${PORT}`);
});
