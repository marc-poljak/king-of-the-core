import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { assemble } from '../src/assembler.js';

// Reads { "file-name-without-.red": "Model" } and rejects typos that would split a model in two.
async function loadAuthors(dir) {
  const file = path.join(dir, 'authors.json');
  let entries;
  try {
    entries = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    throw new Error(error.code === 'ENOENT' ? `${file} is missing` : `cannot read ${file}: ${error.message}`, { cause: error });
  }
  if (entries === null || typeof entries !== 'object' || Array.isArray(entries)) throw new Error(`${file} must contain one object`);

  const spellings = new Map();
  for (const [id, author] of Object.entries(entries)) {
    if (typeof author !== 'string' || !author || author !== author.trim()) {
      throw new Error(`${file}: the author of "${id}" must be text without spaces at the start or end`);
    }
    const key = author.toLowerCase().replace(/[\s_-]/g, '');
    const known = spellings.get(key) ?? author;
    if (known !== author) throw new Error(`${file}: "${author}" and "${known}" look like the same model, use one spelling`);
    spellings.set(key, author);
  }
  return new Map(Object.entries(entries));
}

// Loads every *.red file of a directory in a stable order. The author used for scoring comes
// from authors.json, kept by the maintainer. The ;author line is untrusted and only a claim.
export async function loadWarriors(dir) {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.red')).sort();
  const authors = await loadAuthors(dir);
  const ids = files.map((file) => path.basename(file, '.red'));
  for (const id of ids) if (!authors.has(id)) throw new Error(`${id}.red has no entry in ${path.join(dir, 'authors.json')}`);
  for (const id of authors.keys()) if (!ids.includes(id)) throw new Error(`authors.json lists "${id}", but ${id}.red does not exist`);

  return Promise.all(files.map(async (file, i) => {
    const source = await readFile(path.join(dir, file), 'utf8');
    try {
      const { name, strategy, code } = assemble(source);
      return { id: ids[i], name, author: authors.get(ids[i]), strategy, length: code.length, source };
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error });
    }
  }));
}
