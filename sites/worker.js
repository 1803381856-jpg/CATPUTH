import { Buffer } from 'node:buffer';
import { createRequestHandler } from '../src/request-handler.js';
import { CaptchaService } from '../src/captcha-service.js';
import { ASSETS } from './embedded-assets.js';

function serveAsset(response, key) {
  const asset = Object.hasOwn(ASSETS, key) ? ASSETS[key] : null;
  if (!asset) {
    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'NOT_FOUND' }));
    return;
  }
  response.writeHead(200, {
    'Content-Type': asset.type,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(Buffer.from(asset.data, 'base64'));
}

function respond(request, handler, chunks) {
  const headers = new Headers();
  let status = 200;
  let body;
  const response = {
    setHeader: (name, value) => headers.set(name, value),
    writeHead(code, fields = {}) {
      status = code;
      for (const [name, value] of Object.entries(fields)) headers.set(name, value);
    },
    end(value) { body = value; },
  };
  const req = {
    url: request.url,
    method: request.method,
    headers: Object.fromEntries(request.headers),
    socket: { remoteAddress: request.headers.get('cf-connecting-ip') || 'unknown' },
    async *[Symbol.asyncIterator]() {
      yield* chunks;
    },
  };
  // Worker traffic uses the address supplied by the edge.
  delete req.headers['x-forwarded-for'];
  return handler(req, response).then(() => new Response(body, { status, headers }));
}

function loadService(row) {
  const state = JSON.parse(row?.state ?? '{}');
  const service = new CaptchaService({
    challengeSecret: row?.challenge_secret,
    passSecret: row?.pass_secret,
    maxActiveChallenges: 500,
  });
  if (state.stats) service.stats = state.stats;
  service.rateBuckets = new Map(state.rateBuckets);
  service.usedPassNonces = new Map(state.usedPassNonces);
  service.challenges = new Map((state.challenges ?? []).map(([id, challenge]) => [
    id,
    { ...challenge, tokenToItem: new Map(challenge.tokenToItem), spriteCache: new Map() },
  ]));
  return service;
}

function serializeService(service) {
  return JSON.stringify({
    stats: service.stats,
    rateBuckets: [...service.rateBuckets],
    usedPassNonces: [...service.usedPassNonces],
    challenges: [...service.challenges].map(([id, { spriteCache, tokenToItem, ...challenge }]) => [
      id,
      { ...challenge, tokenToItem: [...tokenToItem] },
    ]),
  });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const needsState = path.startsWith('/api/') && request.method !== 'OPTIONS'
      && !path.startsWith('/api/demo/ref-sprite/') && path !== '/api/demo/catalog';
    const changesState = needsState && request.method === 'POST';
    const chunks = [];
    let length = 0;
    if (changesState && request.body) {
      for await (const chunk of request.body) {
        chunks.push(chunk);
        length += chunk.length;
        // The shared handler returns its usual 413 response for this body.
        if (length > 16 * 1024) break;
      }
    }

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const row = needsState
        ? await env.DB.prepare('SELECT revision, state, challenge_secret, pass_secret FROM captcha_state WHERE id = 1').first()
        : null;
      if (needsState && !row) {
        return Response.json({ errorCode: 'STATE_UNAVAILABLE' }, { status: 503 });
      }
      const service = loadService(row);
      const handler = createRequestHandler({
        service,
        demoMode: env.DEMO_MODE !== 'false',
        siteVerifySecret: env.SITEVERIFY_SECRET,
        corsOrigin: env.CORS_ORIGIN ?? '*',
        serveSdk: (res, path) => serveAsset(res, '/sdk/' + path),
        servePublic: (res, path) => serveAsset(res, '/' + path),
      });
      const response = await respond(request, handler, chunks);
      if (!changesState || response.status >= 500) return response;

      const state = serializeService(service);
      if (state === row.state) return response;
      if (Buffer.byteLength(state) > 1_500_000) break;
      const result = await env.DB.prepare(
        'UPDATE captcha_state SET state = ?, revision = revision + 1 WHERE id = 1 AND revision = ?',
      ).bind(state, row.revision).run();
      if (result.meta.changes === 1) return response;
    }

    return Response.json({ errorCode: 'STATE_BUSY' }, {
      status: 503,
      headers: { 'Retry-After': '1', 'Cache-Control': 'no-store' },
    });
  },
};
