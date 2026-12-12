import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.js';
import { ITEMS, RECIPE_BY_ID } from '../src/recipes.js';

async function startTestServer(options = {}) {
  const { server, service } = createAppServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    service,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function buildWinningGridFromRecord(record) {
  const recipe = RECIPE_BY_ID[record.recipeId];
  const itemToToken = new Map();
  for (const [token, itemId] of record.tokenToItem.entries()) {
    itemToToken.set(itemId, token);
  }
  const grid = Array(9).fill(null);
  if (recipe.type === 'shapeless') {
    recipe.ingredients.forEach((id, i) => {
      grid[i] = itemToToken.get(id);
    });
  } else {
    for (let r = 0; r < recipe.pattern.length; r++) {
      for (let c = 0; c < recipe.pattern[r].length; c++) {
        const id = recipe.pattern[r][c];
        if (id) grid[r * 3 + c] = itemToToken.get(id);
      }
    }
  }
  return grid;
}

test('challenge API leaks zero item IDs or Chinese names and serves valid PNGs', async (t) => {
  const app = await startTestServer();
  t.after(() => app.close());

  const res = await fetch(`${app.baseUrl}/api/captcha/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ difficulty: 'normal' }),
  });
  assert.equal(res.status, 200);
  const challenge = await res.json();

  assert.ok(challenge.challengeId);
  assert.ok(challenge.challengeToken);
  assert.equal(challenge.palette.length, 8);

  const rawText = JSON.stringify(challenge);
  for (const item of Object.values(ITEMS)) {
    assert.equal(rawText.includes(item.zh), false, `Challenge payload leaked zh name: ${item.zh}`);
    assert.equal(rawText.includes(`"${item.id}"`), false, `Challenge payload leaked item id: ${item.id}`);
  }

  const targetImgRes = await fetch(`${app.baseUrl}${challenge.targetImageUrl}`);
  assert.equal(targetImgRes.status, 200);
  assert.equal(targetImgRes.headers.get('content-type'), 'image/png');
  assert.match(targetImgRes.headers.get('cache-control') || '', /no-store/);
  const targetPng = Buffer.from(await targetImgRes.arrayBuffer());
  assert.deepEqual(targetPng.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

  const slotRes = await fetch(`${app.baseUrl}${challenge.palette[0].imageUrl}`);
  assert.equal(slotRes.status, 200);
  assert.equal(slotRes.headers.get('content-type'), 'image/png');
});

test('full verify + demo login + anti-replay siteverify flow', async (t) => {
  const app = await startTestServer();
  t.after(() => app.close());

  const chRes = await fetch(`${app.baseUrl}/api/captcha/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ difficulty: 'easy' }),
  });
  const ch = await chRes.json();
  const record = app.service.challenges.get(ch.challengeId);
  const winningGrid = buildWinningGridFromRecord(record);

  // Tampered challengeToken fails
  const badSigRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken + 'x',
      grid: winningGrid,
    }),
  });
  assert.equal(badSigRes.status, 400);
  assert.equal((await badSigRes.json()).errorCode, 'INVALID_CHALLENGE_TOKEN');

  // Unknown slot token fails
  const badSlotRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: ['forged_token', null, null, null, null, null, null, null, null],
    }),
  });
  assert.equal(badSlotRes.status, 400);
  assert.equal((await badSlotRes.json()).errorCode, 'UNKNOWN_SLOT_TOKEN');

  // Wrong recipe decrements remainingAttempts
  const wrongGrid = Array(9).fill(ch.palette[0].slotToken);
  const wrongRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: wrongGrid,
    }),
  });
  const wrongBody = await wrongRes.json();
  assert.equal(wrongBody.verified, false);
  assert.equal(wrongBody.errorCode, 'WRONG_RECIPE');
  assert.equal(wrongBody.remainingAttempts, 2);

  // Correct recipe yields passToken
  const okRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: winningGrid,
    }),
  });
  const okBody = await okRes.json();
  assert.equal(okBody.verified, true);
  assert.ok(okBody.passToken);
  assert.ok(okBody.craftResult?.zh);

  // Same challenge cannot be verified twice
  const secondVerify = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: winningGrid,
    }),
  });
  assert.equal(secondVerify.status, 409);
  assert.equal((await secondVerify.json()).errorCode, 'CHALLENGE_CONSUMED');

  // Protected login succeeds once
  const login1 = await fetch(`${app.baseUrl}/api/demo/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Alex', passToken: okBody.passToken }),
  });
  assert.equal(login1.status, 200);
  assert.equal((await login1.json()).ok, true);

  // Replay attack with exact same passToken is blocked
  const loginReplay = await fetch(`${app.baseUrl}/api/demo/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Alex', passToken: okBody.passToken }),
  });
  assert.equal(loginReplay.status, 409);
  assert.equal((await loginReplay.json()).errorCode, 'TOKEN_ALREADY_USED');
});

test('max attempts lockout invalidates challenge after 3 failures', async (t) => {
  const app = await startTestServer({ serviceOptions: { maxAttempts: 3 } });
  t.after(() => app.close());

  const chRes = await fetch(`${app.baseUrl}/api/captcha/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ difficulty: 'hard' }),
  });
  const ch = await chRes.json();
  const wrongGrid = Array(9).fill(ch.palette[0].slotToken);

  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(`${app.baseUrl}/api/captcha/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: ch.challengeId,
        challengeToken: ch.challengeToken,
        grid: wrongGrid,
      }),
    });
    const body = await r.json();
    assert.equal(body.verified, false);
    assert.equal(body.remainingAttempts, 3 - attempt);
    if (attempt === 3) {
      assert.equal(body.errorCode, 'MAX_ATTEMPTS_EXCEEDED');
    }
  }

  // 4th attempt returns 409 consumed even with valid grid
  const record = app.service.challenges.get(ch.challengeId);
  const winningGrid = buildWinningGridFromRecord(record);
  const lockedRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: winningGrid,
    }),
  });
  assert.equal(lockedRes.status, 409);
  assert.equal((await lockedRes.json()).errorCode, 'CHALLENGE_CONSUMED');
});

test('expiration and rate limiting protections behave properly', async (t) => {
  const app = await startTestServer({
    serviceOptions: {
      challengeTtlMs: 30,
      passTokenTtlMs: 30,
      rateLimitMax: 4,
      rateLimitWindowMs: 5000,
    },
  });
  t.after(() => app.close());

  const chRes = await fetch(`${app.baseUrl}/api/captcha/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ difficulty: 'easy' }),
  });
  const ch = await chRes.json();
  const record = app.service.challenges.get(ch.challengeId);
  const winningGrid = buildWinningGridFromRecord(record);

  await new Promise((r) => setTimeout(r, 60));

  const expiredRes = await fetch(`${app.baseUrl}/api/captcha/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId: ch.challengeId,
      challengeToken: ch.challengeToken,
      grid: winningGrid,
    }),
  });
  assert.equal(expiredRes.status, 410);
  assert.equal((await expiredRes.json()).errorCode, 'CHALLENGE_EXPIRED');

  // Exhaust rate limit (already used 1 challenge call, limit=4)
  let limited = false;
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${app.baseUrl}/api/captcha/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ difficulty: 'easy' }),
    });
    if (r.status === 429) {
      limited = true;
      break;
    }
  }
  assert.equal(limited, true);
});

test('missing static files return clean 404 JSON without crashing', async (t) => {
  const app = await startTestServer();
  t.after(() => app.close());

  const res = await fetch(`${app.baseUrl}/favicon.ico`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.error, 'NOT_FOUND');
});
