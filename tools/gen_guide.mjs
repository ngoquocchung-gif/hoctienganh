// Sinh docs/HUONG_DAN_SU_DUNG.md từ cùng nội dung với màn Hướng dẫn trong app (src/guide.js).
//   node tools/gen_guide.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const Guide = createRequire(import.meta.url)(resolve(here, '../src/guide.js'));
const out = resolve(here, '../docs/HUONG_DAN_SU_DUNG.md');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Guide.toMarkdown() + '\n');
console.log('wrote', out);
