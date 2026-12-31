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
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const PUBLIC_FILES = new Set([
  path.resolve(__dirname, 'index.html'),
  path.resolve(__dirname, 'google13c51b32e2aa42d0.html'),
  path.resolve(__dirname, 'ads.txt'),
  path.resolve(__dirname, 'favicon.ico'),
  path.resolve(__dirname, 'manifest.webmanifest'),
  path.resolve(__dirname, 'sw.js')
]);

const PUBLIC_DIRS = [
  path.resolve(__dirname, 'css'),
  path.resolve(__dirname, 'js'),
  path.resolve(__dirname, 'public'),
  path.resolve(__dirname, 'src', 'assets')
];

const BLOCKED_PUBLIC_PREFIXES = [
  path.resolve(__dirname, 'public', 'assets', 'aistudio') + path.sep
];

function isHttpsReq(req) {
  const proto = String((req && req.headers && req.headers['x-forwarded-proto']) || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return proto === 'https';
}

function isLocalHost(host) {
  const clean = String(host || '').split(':')[0].trim().toLowerCase();
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '0.0.0.0' || clean === '::1';
}

function buildSecurityHeaders(req) {
  const https = isHttpsReq(req);
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Content-Security-Policy': https
      ? "object-src 'none'; base-uri 'self'; upgrade-insecure-requests;"
      : "object-src 'none'; base-uri 'self';"
  };
  if (https) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}

function isAllowedPublicPath(resolvedPath) {
  if (PUBLIC_FILES.has(resolvedPath)) {
    return true;
  }
  const baseName = path.basename(resolvedPath).toLowerCase();
  if (baseName.endsWith('.test.js') || baseName.startsWith('.')) {
    return false;
  }
  if (BLOCKED_PUBLIC_PREFIXES.some((prefix) => resolvedPath.startsWith(prefix))) {
    return false;
  }
  return PUBLIC_DIRS.some((dir) => resolvedPath.startsWith(dir + path.sep));
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const urlPath = rawUrl.split('?')[0];

  // Enforce HTTPS behind reverse proxies in production (never break local HTTP dev)
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if ((process.env.NODE_ENV === 'production' || process.env.FORCE_HTTPS === '1') && fwdProto === 'http' && host && !isLocalHost(host)) {
    res.writeHead(308, { Location: `https://${host}${rawUrl}` });
    res.end();
    return;
  }

  const securityHeaders = buildSecurityHeaders(req);

  if (urlPath.startsWith('/api/')) {
    Object.entries(securityHeaders).forEach(([k, v]) => {
      if (k !== 'Content-Security-Policy') {
        res.setHeader(k, v);
      }
    });
    handleApiRequest(req, res, urlPath);
    return;
  }

  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch (_err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
    res.end('Bad request');
    return;
  }

  if (decodedPath.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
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
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      if (!path.extname(targetRel)) {
        const indexFallback = path.resolve(__dirname, 'index.html');
        fs.readFile(indexFallback, (readErr, data) => {
          if (readErr) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
            res.end('Internal server error');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...securityHeaders });
          res.end(data);
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(resolvedPath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders });
        res.end('Internal server error');
        return;
      }
      const extraHeaders = path.basename(resolvedPath) === 'sw.js'
        ? { 'Cache-Control': 'no-cache, no-store, must-revalidate', 'Service-Worker-Allowed': '/' }
        : (ext === '.webmanifest' ? { 'Cache-Control': 'public, max-age=3600' } : {});
      res.writeHead(200, { 'Content-Type': contentType, ...securityHeaders, ...extraHeaders });
      res.end(data);
    });
  });
});

// Trigger daily database backup at boot and every 24 hours
if (typeof handleApiRequest.runDailyBackup === 'function') {
  handleApiRequest.runDailyBackup().catch(() => {});
  const backupInterval = setInterval(() => {
    handleApiRequest.runDailyBackup().catch(() => {});
  }, 24 * 60 * 60 * 1000);
  if (typeof backupInterval.unref === 'function') {
    backupInterval.unref();
  }
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`ECON CAMPUS server listening on port ${PORT}`);
});
