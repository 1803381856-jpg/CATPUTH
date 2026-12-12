import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(rootDir, 'build');

fs.rmSync(buildDir, { recursive: true, force: true });
fs.mkdirSync(path.join(buildDir, 'client'), { recursive: true });
fs.mkdirSync(path.join(buildDir, 'assets'), { recursive: true });

fs.copyFileSync(path.join(rootDir, 'server.js'), path.join(buildDir, 'server.js'));
fs.cpSync(path.join(rootDir, 'src'), path.join(buildDir, 'src'), { recursive: true });
fs.cpSync(path.join(rootDir, 'public'), path.join(buildDir, 'public'), { recursive: true });
fs.cpSync(path.join(rootDir, 'sdk'), path.join(buildDir, 'sdk'), { recursive: true });
fs.cpSync(path.join(rootDir, 'assets', 'textures'), path.join(buildDir, 'assets', 'textures'), {
  recursive: true,
});

// Appwrite Sites (SvelteKit SSR adapter) loads `export const handler` from ./build/handler.js
fs.writeFileSync(
  path.join(buildDir, 'handler.js'),
  [
    "import { createAppHandler } from './server.js';",
    '',
    'const { handler: requestHandler } = createAppHandler();',
    '',
    'export function handler(req, res, next) {',
    '  Promise.resolve(requestHandler(req, res)).catch((err) => {',
    "    if (typeof next === 'function' && !res.headersSent) {",
    '      next(err);',
    '    } else if (!res.writableEnded) {',
    '      res.statusCode = 500;',
    '      res.end();',
    '    }',
    '  });',
    '}',
    '',
  ].join('\n'),
  'utf8'
);

// Appwrite's sveltekit/bundle.sh runs `mv /usr/local/build/node_modules/ ./node_modules/`
// so ensure an empty node_modules directory exists for this zero-dependency project.
fs.mkdirSync(path.join(rootDir, 'node_modules'), { recursive: true });

console.log('Built Appwrite Sites SSR bundle in ./build (handler.js)');
