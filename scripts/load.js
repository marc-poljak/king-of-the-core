import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { assemble } from '../src/assembler.js';

// Loads every *.red file of a directory in a stable order.
export async function loadWarriors(dir) {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.red')).sort();
  return Promise.all(files.map(async (file) => {
    const source = await readFile(path.join(dir, file), 'utf8');
    try {
      const { name, author, strategy, code } = assemble(source);
      return { id: path.basename(file, '.red'), name, author, strategy, length: code.length, source };
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error });
    }
  }));
}
