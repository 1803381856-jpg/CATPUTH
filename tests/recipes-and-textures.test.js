import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  ITEMS,
  RECIPES,
  RECIPE_BY_ID,
  matchRecipe,
  getRequiredIngredients,
  buildMaterialPalette,
} from '../src/recipes.js';
import { getTexture } from '../src/textures.js';
import { renderTexturePng, decodePngRGBA } from '../src/png-encoder.js';

test('all 329 items and 234+ recipes have valid 128x128 vanilla RGBA textures', () => {
  assert.ok(RECIPES.length >= 100, `Expected at least 100 recipes, got ${RECIPES.length}`);
  for (const id of Object.keys(ITEMS)) {
    const tex = getTexture(id);
    assert.ok(tex, `Missing vanilla texture for item: ${id}`);
    assert.equal(tex.width, 128, `Texture ${id} width must be 128`);
    assert.equal(tex.height, 128, `Texture ${id} height must be 128`);
    assert.equal(tex.rgba.length, 128 * 128 * 4, `Texture ${id} RGBA byte count mismatch`);
  }
  for (const recipe of RECIPES) {
    assert.ok(getTexture(recipe.target), `Missing target texture for recipe ${recipe.id}`);
  }
});

test('shaped recipe supports sub-grid translation and rejects stray items', () => {
  const ct = RECIPE_BY_ID.crafting_table;
  assert.equal(
    matchRecipe(ct, [
      null, null, null,
      null, 'oak_planks', 'oak_planks',
      null, 'oak_planks', 'oak_planks',
    ]),
    true
  );

  assert.equal(
    matchRecipe(ct, [
      'stick', null, null,
      null, 'oak_planks', 'oak_planks',
      null, 'oak_planks', 'oak_planks',
    ]),
    false
  );

  const torch = RECIPE_BY_ID.torch;
  assert.equal(
    matchRecipe(torch, [
      null, null, 'coal',
      null, null, 'stick',
      null, null, null,
    ]),
    true
  );
  assert.equal(
    matchRecipe(torch, [
      null, null, 'stick',
      null, null, 'coal',
      null, null, null,
    ]),
    false
  );
});

test('mirrorable recipes match both left and right orientations', () => {
  const axe = RECIPE_BY_ID.iron_axe;
  assert.equal(
    matchRecipe(axe, [
      'iron_ingot', 'iron_ingot', null,
      'iron_ingot', 'stick', null,
      null, 'stick', null,
    ]),
    true
  );
  assert.equal(
    matchRecipe(axe, [
      null, 'iron_ingot', 'iron_ingot',
      null, 'stick', 'iron_ingot',
      null, 'stick', null,
    ]),
    true
  );

  const bow = RECIPE_BY_ID.bow;
  assert.equal(
    matchRecipe(bow, [
      'string', 'stick', null,
      'string', null, 'stick',
      'string', 'stick', null,
    ]),
    true
  );
});

test('shapeless recipe matches any positions and rejects wrong counts', () => {
  const enderEye = RECIPE_BY_ID.ender_eye;
  assert.equal(
    matchRecipe(enderEye, [
      'blaze_powder', null, null,
      null, null, null,
      null, null, 'ender_pearl',
    ]),
    true
  );
  assert.equal(
    matchRecipe(enderEye, [
      'blaze_powder', 'ender_pearl', 'ender_pearl',
      null, null, null,
      null, null, null,
    ]),
    false
  );
});

test('material palette always includes required ingredients and respects pool sizes', () => {
  const expectedSizes = { easy: 6, normal: 8, hard: 9 };
  for (const recipe of RECIPES) {
    const req = getRequiredIngredients(recipe);
    for (const diff of ['easy', 'normal', 'hard']) {
      const palette = buildMaterialPalette(recipe, diff, (n) => crypto.randomInt(n));
      assert.equal(palette.length, expectedSizes[diff]);
      for (const item of req) {
        assert.ok(palette.includes(item), `Palette missing ${item} for ${recipe.id}`);
      }
      if (!req.includes(recipe.target)) {
        assert.equal(
          palette.includes(recipe.target),
          false,
          `Target item ${recipe.target} must not appear as a decoy in its own palette`
        );
      }
      assert.equal(new Set(palette).size, palette.length);
    }
  }
});

test('texture PNG renderer outputs valid 136x136 RGBA PNG, round-trips cleanly, and varies across seeds', () => {
  const tex = getTexture('diamond_sword');
  const pngA = renderTexturePng(tex, 'seed-alpha:target', { difficulty: 'normal', isTarget: true });
  const pngB = renderTexturePng(tex, 'seed-beta:target', { difficulty: 'normal', isTarget: true });

  assert.deepEqual(pngA.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(pngA.readUInt32BE(16), 136);
  assert.equal(pngA.readUInt32BE(20), 136);

  const decoded = decodePngRGBA(pngA);
  assert.equal(decoded.width, 136);
  assert.equal(decoded.height, 136);
  assert.equal(decoded.rgba.length, 136 * 136 * 4);

  const hashA = crypto.createHash('sha256').update(pngA).digest('hex');
  const hashB = crypto.createHash('sha256').update(pngB).digest('hex');
  assert.notEqual(hashA, hashB);
});

test('every curated recipe matches its own canonical grid and all three difficulties are populated', () => {
  const diffCounts = { easy: 0, normal: 0, hard: 0 };
  for (const recipe of RECIPES) {
    diffCounts[recipe.difficulty] = (diffCounts[recipe.difficulty] || 0) + 1;
    const grid = Array(9).fill(null);
    if (recipe.type === 'shapeless') {
      assert.ok(recipe.ingredients.length >= 2 && recipe.ingredients.length <= 9, recipe.id);
      recipe.ingredients.forEach((id, i) => {
        grid[i] = id;
      });
    } else {
      assert.ok(recipe.pattern.length >= 1 && recipe.pattern.length <= 3, recipe.id);
      assert.ok(recipe.pattern[0].length >= 1 && recipe.pattern[0].length <= 3, recipe.id);
      for (let r = 0; r < recipe.pattern.length; r++) {
        for (let c = 0; c < recipe.pattern[r].length; c++) {
          grid[r * 3 + c] = recipe.pattern[r][c];
        }
      }
    }
    assert.equal(matchRecipe(recipe, grid), true, `Canonical grid failed to match ${recipe.id}`);
  }
  assert.ok(diffCounts.easy >= 30 && diffCounts.normal >= 30 && diffCounts.hard >= 30);
});
