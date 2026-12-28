// Checks one warrior and plays it against the whole arena field: warriors/ and arena/.
// Usage: node scripts/check.js path/to/warrior.red [opponents-dir ...]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { assemble, disassemble } from '../src/assembler.js';
import { playMatch } from '../src/mars.js';
import { loadWarriors } from './load.js';

const [file, ...folders] = process.argv.slice(2);
const dirs = folders.length ? folders : ['warriors', 'arena'];
if (!file) {
  console.error('Usage: node scripts/check.js path/to/warrior.red [opponents-dir ...]');
  process.exit(2);
}
try {
  const mine = assemble(await readFile(file, 'utf8'));
  console.log(`${mine.name} by ${mine.author}: ${mine.code.length} instructions, start at ${mine.start}`);
  mine.code.forEach((ins, i) => console.log(`${i === mine.start ? '>' : ' '} ${String(i).padStart(2)}  ${disassemble(ins)}`));
  for (const dir of dirs) {
    for (const opponent of await loadWarriors(dir)) {
      if (path.resolve(dir, `${opponent.id}.red`) === path.resolve(file)) continue; // not against itself
      const { wins, ties, losses, rounds } = playMatch(mine, assemble(opponent.source));
      const percent = (n) => `${((100 * n) / rounds).toFixed(1).padStart(5)}%`;
      console.log(`vs ${opponent.name.slice(0, 24).padEnd(24)} win ${percent(wins)}  tie ${percent(ties)}  loss ${percent(losses)}`);
    }
  }
} catch (error) {
  console.error(`Invalid: ${error.message}`);
  process.exit(1);
}
