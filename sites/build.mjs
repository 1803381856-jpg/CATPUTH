import { readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { extname } from 'node:path';

const read = (path) => readFileSync(path, 'utf8');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
};

const assets = Object.fromEntries(['public', 'sdk'].flatMap((dir) =>
  readdirSync(dir).map((file) => [
    (dir === 'sdk' ? '/sdk/' : '/') + file,
    { type: mime[extname(file)], data: readFileSync(dir + '/' + file).toString('base64') },
  ]),
));
const textures = Object.fromEntries(readdirSync('assets/textures').map((file) => [
  file.slice(0, -4),
  readFileSync('assets/textures/' + file).toString('base64'),
]));

function workerModule(path) {
  // Keep platform imports and inline the project's first-party ES modules.
  return read(path).replace(/^import\s+[\s\S]*?\sfrom\s+'([^']+)';\r?\n/gm,
    (statement, source) => source.startsWith('.') ? '' : statement);
}

const recipes = workerModule('src/recipes.js').slice(workerModule('src/recipes.js').indexOf('/**'));
const worker = [
  'const DATA = ' + read('src/recipes-data.json') + ';',
  'const ASSETS = ' + JSON.stringify(assets) + ';',
  'const TEXTURES = ' + JSON.stringify(textures) + ';',
  recipes,
  workerModule('src/png-encoder.js'),
  `const textureCache = new Map();
function getTexture(id) {
  if (!Object.hasOwn(TEXTURES, id)) return null;
  if (!textureCache.has(id)) textureCache.set(id, decodePngRGBA(Buffer.from(TEXTURES[id], 'base64')));
  return textureCache.get(id);
}`,
  workerModule('src/captcha-service.js'),
  workerModule('src/request-handler.js'),
  workerModule('sites/worker.js'),
].join('\n');

mkdirSync('dist/server', { recursive: true });
mkdirSync('dist/.openai', { recursive: true });
writeFileSync('dist/server/index.js', worker);
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
