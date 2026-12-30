// Saves each paid step of a run on disk, so a run that crashes or stops picks
// up where it was instead of paying for the same work again. Used by the run
// scripts (RUN_CACHE_DIR); without it every step simply runs.
// Files are kept for 2 days at most and removed once the draft is made.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const KEEP_MS = 2 * 864e5;

// Files past their time are deleted, whichever product they belong to.
async function clearOld(dir) {
  for (const f of await readdir(dir).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    const file = path.join(dir, f);
    const info = await stat(file).catch(() => null);
    if (info && Date.now() - info.mtimeMs > KEEP_MS) await rm(file, { force: true });
  }
}

export async function openCheckpoint(product, { dir = process.env.RUN_CACHE_DIR, version = '' } = {}) {
  if (!dir) return { step: (_name, run) => run(), clear: async () => {} };
  await mkdir(dir, { recursive: true });
  await clearOld(dir);
  const key = createHash('sha256').update(JSON.stringify([product.name, product.asin || '', version])).digest('hex').slice(0, 24);
  const files = new Set();
  return {
    async step(name, run) {
      const file = path.join(dir, `${key}-${name}.json`);
      files.add(file);
      try {
        return JSON.parse(await readFile(file, 'utf8'));
      } catch {
        // Not saved yet, or unreadable: run the step.
      }
      const result = await run();
      await writeFile(file, JSON.stringify(result ?? null)).catch(() => {});
      return result;
    },
    async clear() {
      await Promise.all([...files].map((f) => rm(f, { force: true })));
    },
  };
}
