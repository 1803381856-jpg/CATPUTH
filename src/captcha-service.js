import crypto from 'node:crypto';
import {
  ITEMS,
  RECIPE_BY_ID,
  getRecipesForDifficulty,
  buildMaterialPalette,
  matchRecipe,
} from './recipes.js';
import { getTexture } from './textures.js';
import { renderTexturePng } from './png-encoder.js';

function base64UrlEncode(bufOrStr) {
  return Buffer.from(bufOrStr)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export class CaptchaService {
  constructor(options = {}) {
    this.challengeSecret = options.challengeSecret || crypto.randomBytes(32);
    this.passSecret = options.passSecret || crypto.randomBytes(32);
    this.challengeTtlMs = options.challengeTtlMs ?? 180_000; // 3 minutes
    this.passTokenTtlMs = options.passTokenTtlMs ?? 120_000; // 2 minutes
    this.maxAttempts = options.maxAttempts ?? 3;
    this.rateLimitWindowMs = options.rateLimitWindowMs ?? 60_000;
    this.rateLimitMax = options.rateLimitMax ?? 60;
    this.maxActiveChallenges = options.maxActiveChallenges ?? 5000;

    this.challenges = new Map();
    this.usedPassNonces = new Map();
    this.rateBuckets = new Map();
    this.stats = {
      issued: 0,
      passed: 0,
      failed: 0,
      replaysBlocked: 0,
    };
  }

  _sign(payloadObj, secret) {
    const encoded = base64UrlEncode(JSON.stringify(payloadObj));
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(encoded).digest()
    );
    return `${encoded}.${sig}`;
  }

  _verifySigned(token, secret) {
    if (typeof token !== 'string') return null;
    const dot = token.indexOf('.');
    if (dot <= 0 || dot === token.length - 1) return null;
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);

    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(encoded).digest()
    );
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    try {
      return JSON.parse(base64UrlDecode(encoded).toString('utf8'));
    } catch {
      return null;
    }
  }

  _prune(now = Date.now()) {
    for (const [id, rec] of this.challenges) {
      if (rec.expiresAt <= now) {
        this.challenges.delete(id);
      }
    }
    for (const [jti, exp] of this.usedPassNonces) {
      if (exp <= now) {
        this.usedPassNonces.delete(jti);
      }
    }
    const cutoff = now - this.rateLimitWindowMs;
    for (const [ip, timestamps] of this.rateBuckets) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) {
        this.rateBuckets.delete(ip);
      } else {
        this.rateBuckets.set(ip, kept);
      }
    }
  }

  checkRateLimit(clientKey = 'unknown', now = Date.now()) {
    const cutoff = now - this.rateLimitWindowMs;
    const list = (this.rateBuckets.get(clientKey) || []).filter((t) => t > cutoff);
    if (list.length >= this.rateLimitMax) {
      this.rateBuckets.set(clientKey, list);
      return false;
    }
    list.push(now);
    this.rateBuckets.set(clientKey, list);
    return true;
  }

  createChallenge(options = {}, clientKey = 'unknown') {
    const now = Date.now();
    this._prune(now);

    if (!this.checkRateLimit(clientKey, now)) {
      return {
        error: true,
        status: 429,
        errorCode: 'RATE_LIMITED',
        message: '请求过于频繁，请稍后再试',
      };
    }

    if (this.challenges.size >= this.maxActiveChallenges) {
      // Evict oldest challenge if at capacity
      const oldestKey = this.challenges.keys().next().value;
      if (oldestKey) this.challenges.delete(oldestKey);
    }

    const difficulty = ['easy', 'normal', 'hard', 'mixed'].includes(options.difficulty)
      ? options.difficulty
      : 'normal';

    let poolRecipes = getRecipesForDifficulty(difficulty);
    if (options.avoidRecipeId && poolRecipes.length > 1) {
      poolRecipes = poolRecipes.filter((r) => r.id !== options.avoidRecipeId);
    }
    const recipe = poolRecipes[crypto.randomInt(poolRecipes.length)];

    const effectiveDifficulty = difficulty === 'mixed' ? recipe.difficulty : difficulty;
    const materialIds = buildMaterialPalette(recipe, effectiveDifficulty, (max) =>
      crypto.randomInt(max)
    );

    const tokenToItem = new Map();
    const palette = [];
    for (const itemId of materialIds) {
      const slotToken = crypto.randomBytes(6).toString('hex');
      tokenToItem.set(slotToken, itemId);
      palette.push({ slotToken });
    }

    const challengeId = crypto.randomUUID();
    const visualSeed = crypto.randomBytes(8).toString('hex');
    const expiresAt = now + this.challengeTtlMs;

    const record = {
      id: challengeId,
      recipeId: recipe.id,
      difficulty: effectiveDifficulty,
      tokenToItem,
      visualSeed,
      createdAt: now,
      expiresAt,
      attempts: 0,
      maxAttempts: this.maxAttempts,
      consumed: false,
      spriteCache: new Map(),
    };
    this.challenges.set(challengeId, record);
    this.stats.issued += 1;

    const challengeToken = this._sign(
      { cid: challengeId, exp: expiresAt, seed: visualSeed },
      this.challengeSecret
    );

    return {
      error: false,
      challengeId,
      challengeToken,
      difficulty: effectiveDifficulty,
      recipeType: recipe.type,
      allowMirror: recipe.allowMirror,
      expiresAt,
      maxAttempts: this.maxAttempts,
      targetImageUrl: `/api/captcha/sprite/${challengeId}/target.png`,
      palette: palette.map((p) => ({
        slotToken: p.slotToken,
        imageUrl: `/api/captcha/sprite/${challengeId}/${p.slotToken}.png`,
      })),
    };
  }

  getSpritePng(challengeId, tokenName) {
    const now = Date.now();
    const record = this.challenges.get(challengeId);
    if (!record || record.expiresAt <= now) {
      return null;
    }

    if (record.spriteCache.has(tokenName)) {
      return record.spriteCache.get(tokenName);
    }

    const isTarget = tokenName === 'target';
    let itemId;
    if (isTarget) {
      const recipe = RECIPE_BY_ID[record.recipeId];
      itemId = recipe?.target;
    } else {
      itemId = record.tokenToItem.get(tokenName);
    }

    const texture = itemId ? getTexture(itemId) : null;
    if (!texture) {
      return null;
    }

    const pngBuffer = renderTexturePng(
      texture,
      `${record.visualSeed}:${tokenName}`,
      { difficulty: record.difficulty, isTarget }
    );
    record.spriteCache.set(tokenName, pngBuffer);
    return pngBuffer;
  }

  verifyChallenge({ challengeId, challengeToken, grid }, clientKey = 'unknown') {
    const now = Date.now();
    this._prune(now);

    if (!this.checkRateLimit(`verify:${clientKey}`, now)) {
      return {
        verified: false,
        status: 429,
        errorCode: 'RATE_LIMITED',
        message: '验证请求过于频繁，请稍后再试',
      };
    }

    const tokenPayload = this._verifySigned(challengeToken, this.challengeSecret);
    if (!tokenPayload || tokenPayload.cid !== challengeId) {
      return {
        verified: false,
        status: 400,
        errorCode: 'INVALID_CHALLENGE_TOKEN',
        message: '验证凭证签名无效',
      };
    }

    if (tokenPayload.exp <= now) {
      this.challenges.delete(challengeId);
      return {
        verified: false,
        status: 410,
        errorCode: 'CHALLENGE_EXPIRED',
        message: '验证题目已超时，请刷新重试',
      };
    }

    const record = this.challenges.get(challengeId);
    if (!record) {
      return {
        verified: false,
        status: 404,
        errorCode: 'CHALLENGE_NOT_FOUND',
        message: '验证题目不存在或已失效，请刷新',
      };
    }
    if (record.expiresAt <= now) {
      this.challenges.delete(challengeId);
      return {
        verified: false,
        status: 410,
        errorCode: 'CHALLENGE_EXPIRED',
        message: '验证题目已超时，请刷新重试',
      };
    }
    if (record.consumed) {
      return {
        verified: false,
        status: 409,
        errorCode: 'CHALLENGE_CONSUMED',
        message: '该验证题目已作废，请刷新获取新题',
      };
    }
    if (!Array.isArray(grid) || grid.length !== 9) {
      return {
        verified: false,
        status: 400,
        errorCode: 'INVALID_GRID',
        message: '合成格数据格式错误（需为 3×3 九格数组）',
      };
    }

    const canonicalGrid = [];
    for (const cell of grid) {
      if (cell === null || cell === undefined || cell === '') {
        canonicalGrid.push(null);
        continue;
      }
      if (typeof cell !== 'string' || !record.tokenToItem.has(cell)) {
        return {
          verified: false,
          status: 400,
          errorCode: 'UNKNOWN_SLOT_TOKEN',
          message: '包含无效的材料槽位凭证',
        };
      }
      canonicalGrid.push(record.tokenToItem.get(cell));
    }

    const recipe = RECIPE_BY_ID[record.recipeId];
    const matched = matchRecipe(recipe, canonicalGrid);

    if (!matched) {
      record.attempts += 1;
      this.stats.failed += 1;
      const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);
      if (remainingAttempts <= 0) {
        record.consumed = true;
      }
      return {
        verified: false,
        status: 200,
        errorCode: remainingAttempts > 0 ? 'WRONG_RECIPE' : 'MAX_ATTEMPTS_EXCEEDED',
        remainingAttempts,
        message:
          remainingAttempts > 0
            ? `合成配方不正确，还可尝试 ${remainingAttempts} 次`
            : '错误次数过多，本题已作废，请刷新题目',
      };
    }

    record.consumed = true;
    this.stats.passed += 1;
    const solveTimeMs = Math.max(0, now - record.createdAt);
    const passExpiresAt = now + this.passTokenTtlMs;
    const passToken = this._sign(
      {
        jti: crypto.randomBytes(12).toString('hex'),
        cid: challengeId,
        rid: recipe.id,
        diff: record.difficulty,
        iat: now,
        exp: passExpiresAt,
        ms: solveTimeMs,
      },
      this.passSecret
    );

    const targetItem = ITEMS[recipe.target];
    return {
      verified: true,
      status: 200,
      passToken,
      expiresAt: passExpiresAt,
      solveTimeMs,
      craftResult: {
        id: recipe.id,
        zh: targetItem.zh,
        en: targetItem.en,
      },
    };
  }

  siteVerify({ passToken }) {
    const now = Date.now();
    this._prune(now);

    if (!passToken || typeof passToken !== 'string') {
      return {
        success: false,
        status: 400,
        errorCode: 'MISSING_PASS_TOKEN',
        message: '缺少验证通行令牌 passToken',
      };
    }

    const payload = this._verifySigned(passToken, this.passSecret);
    if (!payload || !payload.jti || !payload.exp) {
      return {
        success: false,
        status: 400,
        errorCode: 'INVALID_PASS_TOKEN',
        message: '通行令牌签名无效或格式错误',
      };
    }

    if (payload.exp <= now) {
      return {
        success: false,
        status: 410,
        errorCode: 'PASS_TOKEN_EXPIRED',
        message: '通行令牌已过期，请重新完成合成验证',
      };
    }

    if (this.usedPassNonces.has(payload.jti)) {
      this.stats.replaysBlocked += 1;
      return {
        success: false,
        status: 409,
        errorCode: 'TOKEN_ALREADY_USED',
        message: '检测到重放攻击：该通行令牌已被消费使用',
      };
    }

    // Consume nonce atomically so it cannot be replayed
    this.usedPassNonces.set(payload.jti, payload.exp);

    return {
      success: true,
      status: 200,
      challengeId: payload.cid,
      recipeId: payload.rid,
      difficulty: payload.diff,
      solveTimeMs: payload.ms,
      verifiedAt: now,
    };
  }

  getStats() {
    this._prune();
    return {
      ...this.stats,
      activeChallenges: this.challenges.size,
      activePassNonces: this.usedPassNonces.size,
    };
  }
}
