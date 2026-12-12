import { ITEMS, RECIPES } from './recipes.js';
import { getTexture } from './textures.js';
import { renderTexturePng } from './png-encoder.js';

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 16 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const err = new Error('Invalid JSON');
    err.status = 400;
    throw err;
  }
}

export function createRequestHandler({ service, demoMode, siteVerifySecret, corsOrigin, serveSdk, servePublic }) {
  return async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    // Basic CORS headers for embeddable SDK support
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      // 1. Health Check
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'mc-craft-captcha',
          recipesCount: RECIPES.length,
          itemsCount: Object.keys(ITEMS).length,
          stats: service.getStats(),
        });
        return;
      }

      // 2. Issue Challenge
      if (method === 'POST' && pathname === '/api/captcha/challenge') {
        const body = await readJsonBody(req);
        const result = service.createChallenge(
          {
            difficulty: body.difficulty,
            avoidRecipeId: body.avoidRecipeId,
          },
          getClientIp(req)
        );
        if (result.error) {
          sendJson(res, result.status, result);
          return;
        }
        sendJson(res, 200, result);
        return;
      }

      // 3. Dynamic Perturbed Sprite PNG
      const spriteMatch = /^\/api\/captcha\/sprite\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9]+)\.png$/.exec(pathname);
      if (method === 'GET' && spriteMatch) {
        const [, challengeId, tokenName] = spriteMatch;
        const png = service.getSpritePng(challengeId, tokenName);
        if (!png) {
          sendJson(res, 404, { errorCode: 'SPRITE_NOT_FOUND', message: '图形资源不存在或已过期' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': png.length,
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          'Pragma': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(png);
        return;
      }

      // 4. Verify User 3x3 Crafting Solution
      if (method === 'POST' && pathname === '/api/captcha/verify') {
        const body = await readJsonBody(req);
        const result = service.verifyChallenge(
          {
            challengeId: body.challengeId,
            challengeToken: body.challengeToken,
            grid: body.grid,
          },
          getClientIp(req)
        );
        sendJson(res, result.status || 200, result);
        return;
      }

      // 5. Server-to-Server PassToken Siteverify (Single-use anti-replay)
      if (method === 'POST' && pathname === '/api/captcha/siteverify') {
        const body = await readJsonBody(req);
        if (siteVerifySecret) {
          const provided = req.headers['x-api-key'] || body.secret;
          if (provided !== siteVerifySecret) {
            sendJson(res, 401, { success: false, errorCode: 'UNAUTHORIZED_SECRET' });
            return;
          }
        }
        const result = service.siteVerify({ passToken: body.passToken });
        sendJson(res, result.status || 200, result);
        return;
      }

      // 6. Stats endpoint
      if (method === 'GET' && pathname === '/api/captcha/stats') {
        sendJson(res, 200, service.getStats());
        return;
      }

      // 7. Demo Protected Endpoint + Reference Compendium (Disable via DEMO_MODE=false in prod)
      if (demoMode) {
        if (method === 'POST' && pathname === '/api/demo/login') {
          const body = await readJsonBody(req);
          const username = typeof body.username === 'string' ? body.username.trim() : '';
          if (!username) {
            sendJson(res, 400, { ok: false, errorCode: 'MISSING_USERNAME', message: '请输入玩家用户名' });
            return;
          }
          const verification = service.siteVerify({ passToken: body.passToken });
          if (!verification.success) {
            sendJson(res, verification.status || 403, {
              ok: false,
              errorCode: verification.errorCode,
              message: `安全验证未通过：${verification.message}`,
              verification,
            });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            message: `欢迎回来，${username}！合成验证已通过并完成一次性令牌核销。`,
            user: { username },
            verification,
          });
          return;
        }

        if (method === 'GET' && pathname === '/api/demo/catalog') {
          sendJson(res, 200, {
            recipes: RECIPES.map((r) => ({
              id: r.id,
              zh: ITEMS[r.target].zh,
              en: ITEMS[r.target].en,
              difficulty: r.difficulty,
              type: r.type,
              allowMirror: r.allowMirror,
              targetPreview: `/api/demo/ref-sprite/${r.target}.png`,
              pattern:
                r.type === 'shaped'
                  ? r.pattern.map((row) =>
                      row.map((cell) =>
                        cell
                          ? {
                              id: cell,
                              zh: ITEMS[cell].zh,
                              preview: `/api/demo/ref-sprite/${cell}.png`,
                            }
                          : null
                      )
                    )
                  : null,
              ingredients:
                r.type === 'shapeless'
                  ? r.ingredients.map((cell) => ({
                      id: cell,
                      zh: ITEMS[cell].zh,
                      preview: `/api/demo/ref-sprite/${cell}.png`,
                    }))
                  : null,
            })),
          });
          return;
        }

        const refMatch = /^\/api\/demo\/ref-sprite\/([a-z0-9_]+)\.png$/.exec(pathname);
        if (method === 'GET' && refMatch) {
          const itemId = refMatch[1];
          const texture = getTexture(itemId);
          if (!texture) {
            sendJson(res, 404, { error: 'NOT_FOUND' });
            return;
          }
          const png = renderTexturePng(texture, `ref:${itemId}`, { perturb: false });
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Content-Length': png.length,
            'Cache-Control': 'public, max-age=3600',
          });
          res.end(png);
          return;
        }
      }

      // 8. SDK & Static Web Files
      if (method === 'GET' && pathname.startsWith('/sdk/')) {
        await serveSdk(res, pathname.slice('/sdk/'.length));
        return;
      }

      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        await servePublic(res, 'index.html');
        return;
      }

      if (method === 'GET' && pathname.startsWith('/')) {
        await servePublic(res, pathname.slice(1));
        return;
      }

      sendJson(res, 404, { errorCode: 'NOT_FOUND', message: 'Endpoint not found' });
    } catch (err) {
      const status = err.status || 500;
      sendJson(res, status, {
        errorCode: status === 413 ? 'PAYLOAD_TOO_LARGE' : status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR',
        message: err.message || 'Server error',
      });
    }
  };
}
