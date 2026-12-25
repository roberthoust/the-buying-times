// Reads the site's own data files (src/data) inside API functions.
// Located from this file, not process.cwd(): on Vercel the working directory
// is /var/task but the project's files are under /var/task/client. The files
// must also be listed for the function in vercel.json (includeFiles).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');

export const readData = async (name) => JSON.parse(await readFile(path.join(DATA, name), 'utf8'));

// Every JSON file in a folder of src/data, such as "verdicts".
export async function readDataFolder(folder) {
  const files = (await readdir(path.join(DATA, folder))).filter((f) => f.endsWith('.json'));
  return Promise.all(files.map((f) => readData(path.join(folder, f))));
}
