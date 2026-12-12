import http from 'node:http';
import { createRequestHandler } from './src/request-handler.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CaptchaService } from './src/captcha-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const SDK_DIR = path.join(__dirname, 'sdk');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

async function serveStaticFile(res, baseDir, relPath) {
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const baseResolved = path.resolve(baseDir);
  const fullPath = path.resolve(baseResolved, safePath);
  if (fullPath !== baseResolved && !fullPath.startsWith(baseResolved + path.sep)) {
    sendJson(res, 403, { error: 'FORBIDDEN' });
    return;
  }
  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) {
      sendJson(res, 404, { error: 'NOT_FOUND' });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const content = await fs.readFile(fullPath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache, must-revalidate',
    });
    res.end(content);
  } catch {
    sendJson(res, 404, { error: 'NOT_FOUND' });
  }
}

export function createAppHandler(options = {}) {
  const demoMode = options.demoMode ?? process.env.DEMO_MODE !== 'false';
  const siteVerifySecret = options.siteVerifySecret ?? process.env.SITEVERIFY_SECRET ?? null;
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';

  const service = new CaptchaService({
    challengeSecret: process.env.CAPTCHA_CHALLENGE_SECRET
      ? Buffer.from(process.env.CAPTCHA_CHALLENGE_SECRET, 'utf8')
      : undefined,
    passSecret: process.env.CAPTCHA_PASS_SECRET
      ? Buffer.from(process.env.CAPTCHA_PASS_SECRET, 'utf8')
      : undefined,
    ...options.serviceOptions,
  });

  const handler = createRequestHandler({
    service,
    demoMode,
    siteVerifySecret,
    corsOrigin,
    serveSdk: (res, file) => serveStaticFile(res, SDK_DIR, file),
    servePublic: (res, file) => serveStaticFile(res, PUBLIC_DIR, file),
  });

  return { handler, service };
}

export function createAppServer(options = {}) {
  const { handler, service } = createAppHandler(options);
  const server = http.createServer(handler);
  return { server, service };
}

// Start server if executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const isOpenRuntimes = Boolean(
    process.env.OPEN_RUNTIMES_SECRET ||
    process.env.OPEN_RUNTIMES_HOSTNAME ||
    process.env.APPWRITE_SITE_ID ||
    process.env.APPWRITE_FUNCTION_ID
  );
  const host = process.env.HOST || (process.env.PORT || isOpenRuntimes ? '0.0.0.0' : '127.0.0.1');
  const candidatePorts = process.env.PORT
    ? [Number(process.env.PORT)]
    : isOpenRuntimes
      ? [3000]
      : [3080, 3081, 3082, 18080, 0];
  const { server } = createAppServer();

  const tryListen = (idx) => {
    const port = candidatePorts[idx];
    const onError = (err) => {
      if ((err.code === 'EACCES' || err.code === 'EADDRINUSE') && idx + 1 < candidatePorts.length) {
        server.removeListener('listening', onListening);
        tryListen(idx + 1);
      } else {
        throw err;
      }
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`MC Craft CAPTCHA server running at http://${host}:${actualPort}`);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  };

  tryListen(0);
}
