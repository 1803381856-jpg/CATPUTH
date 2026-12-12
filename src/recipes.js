import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.join(__dirname, 'recipes-data.json');
const DATA = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

/**
 * Minecraft Crafting Recipe & Item Definitions + Accurate Grid Matcher.
 * Backed by 234 curated official Java Edition crafting recipes and 329 vanilla textures.
 */

export const ITEMS = DATA.items;
export const MATERIAL_POOL_IDS = DATA.materialPoolIds;
export const CORE_DECOYS = DATA.coreDecoys;
export const RECIPES = DATA.recipes;
export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

/**
 * Extract unique required ingredient IDs for a recipe.
 */
export function getRequiredIngredients(recipe) {
  const set = new Set();
  if (recipe.type === 'shapeless') {
    for (const id of recipe.ingredients) {
      if (id) set.add(id);
    }
  } else {
    for (const row of recipe.pattern) {
      for (const cell of row) {
        if (cell) set.add(cell);
      }
    }
  }
  return [...set];
}

/**
 * Mirror a 2D pattern horizontally.
 */
function mirrorPattern(pattern) {
  return pattern.map((row) => [...row].reverse());
}

/**
 * Check if a 3x3 grid (length-9 array of item IDs or null) matches a single 2D pattern at any valid offset,
 * ensuring all cells outside the pattern bounding box are null.
 */
function matchesShapedVariant(pattern, grid9) {
  const pRows = pattern.length;
  const pCols = pattern[0].length;
  const maxDr = 3 - pRows;
  const maxDc = 3 - pCols;

  for (let dr = 0; dr <= maxDr; dr++) {
    for (let dc = 0; dc <= maxDc; dc++) {
      let ok = true;
      for (let r = 0; r < 3 && ok; r++) {
        for (let c = 0; c < 3 && ok; c++) {
          const submitted = grid9[r * 3 + c] ?? null;
          const inBounds = r >= dr && r < dr + pRows && c >= dc && c < dc + pCols;
          const expected = inBounds ? (pattern[r - dr][c - dc] ?? null) : null;
          if (submitted !== expected) {
            ok = false;
          }
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

/**
 * Match a submitted 3x3 grid (9-element array of canonical item IDs or null) against a recipe.
 */
export function matchRecipe(recipe, grid9) {
  if (!Array.isArray(grid9) || grid9.length !== 9) return false;

  if (recipe.type === 'shapeless') {
    const expectedCounts = new Map();
    for (const item of recipe.ingredients) {
      expectedCounts.set(item, (expectedCounts.get(item) || 0) + 1);
    }
    const actualCounts = new Map();
    for (const cell of grid9) {
      if (cell !== null && cell !== undefined) {
        actualCounts.set(cell, (actualCounts.get(cell) || 0) + 1);
      }
    }
    if (expectedCounts.size !== actualCounts.size) return false;
    for (const [k, v] of expectedCounts) {
      if (actualCounts.get(k) !== v) return false;
    }
    return true;
  }

  if (matchesShapedVariant(recipe.pattern, grid9)) {
    return true;
  }
  if (recipe.allowMirror) {
    return matchesShapedVariant(mirrorPattern(recipe.pattern), grid9);
  }
  return false;
}

/**
 * Pick recipes matching requested difficulty.
 * 'easy': easy recipes
 * 'normal': easy + normal recipes
 * 'hard': normal + hard recipes
 * 'mixed': all recipes
 */
export function getRecipesForDifficulty(difficulty = 'normal') {
  if (difficulty === 'easy') {
    return RECIPES.filter((r) => r.difficulty === 'easy');
  }
  if (difficulty === 'hard') {
    return RECIPES.filter((r) => r.difficulty === 'normal' || r.difficulty === 'hard');
  }
  if (difficulty === 'mixed') {
    return RECIPES;
  }
  return RECIPES.filter((r) => r.difficulty === 'easy' || r.difficulty === 'normal');
}

/**
 * Build a shuffled palette of unique material item IDs containing all required ingredients plus decoys.
 */
export function buildMaterialPalette(recipe, difficulty = 'normal', randInt) {
  const poolTargetSize = difficulty === 'easy' ? 6 : difficulty === 'hard' ? 9 : 8;
  const required = getRequiredIngredients(recipe);
  const chosen = new Set(required);
  // Never place the crafted target itself into the decoy pool
  const excludedTarget = chosen.has(recipe.target) ? null : recipe.target;

  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // 1. Gather prioritized plausible decoys from required ingredients
  const prioritized = [];
  for (const req of required) {
    const info = ITEMS[req];
    if (info && Array.isArray(info.decoys)) {
      for (const d of info.decoys) {
        if (!chosen.has(d) && d !== excludedTarget && MATERIAL_POOL_IDS.includes(d)) {
          prioritized.push(d);
        }
      }
    }
  }

  for (const d of shuffle(prioritized)) {
    if (chosen.size >= poolTargetSize) break;
    chosen.add(d);
  }

  // 2. Fill next from recognizable core Minecraft materials
  const corePool = shuffle(
    CORE_DECOYS.filter((id) => !chosen.has(id) && id !== excludedTarget)
  );
  for (const id of corePool) {
    if (chosen.size >= poolTargetSize) break;
    chosen.add(id);
  }

  // 3. Fallback to full material pool if still needed
  const remaining = shuffle(
    MATERIAL_POOL_IDS.filter((id) => !chosen.has(id) && id !== excludedTarget)
  );
  for (const id of remaining) {
    if (chosen.size >= poolTargetSize) break;
    chosen.add(id);
  }

  return shuffle([...chosen]);
}
