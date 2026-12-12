import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ITEMS } from './recipes.js';
import { decodePngRGBA } from './png-encoder.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEXTURES_DIR = path.resolve(__dirname, '..', 'assets', 'textures');

const TEXTURE_CACHE = new Map();

export function getTexture(itemId) {
  if (!ITEMS[itemId]) return null;
  if (TEXTURE_CACHE.has(itemId)) {
    return TEXTURE_CACHE.get(itemId);
  }
  const filePath = path.join(TEXTURES_DIR, `${itemId}.png`);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const decoded = decodePngRGBA(fs.readFileSync(filePath));
  TEXTURE_CACHE.set(itemId, decoded);
  return decoded;
}

export function getLoadedTextureCount() {
  return TEXTURE_CACHE.size;
}
