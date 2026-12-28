// Round robin over all warriors. Output is deterministic: same files, same results.json.
// Usage: node scripts/tournament.js [warriors-dir] [output.json]
import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { assemble } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { playMatch } from '../src/mars.js';
import { loadWarriors } from './load.js';

if (isMainThread) {
  await main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  });
} else parentPort.on('message', ({ index, a, b }) => parentPort.postMessage({ index, result: playMatch(assemble(a), assemble(b)) }));

async function main() {
  const [dir = 'warriors', output = 'data/results.json'] = process.argv.slice(2);
  const warriors = await loadWarriors(dir);
  if (warriors.length < 2) throw new Error(`need at least two warriors in ${dir}`);

  const pairs = [];
  for (let i = 0; i < warriors.length; i++) for (let j = i + 1; j < warriors.length; j++) pairs.push([i, j]);
  const results = await playAll(pairs.map(([i, j]) => [warriors[i].source, warriors[j].source]));

  // The program table counts every match, so all programs face the same field.
  // The model table skips matches between two warriors of the same author.
  const matches = pairs.map(([i, j], k) => ({
    a: warriors[i].id, b: warriors[j].id, scored: warriors[i].author !== warriors[j].author, ...results[k],
  }));
  const table = rank(warriors.map((w) => ({ id: w.id, ...total(matches, [w.id]) })));
  const authors = [...new Set(warriors.map((w) => w.author))];
  const models = rank(authors.map((author) => ({ author, ...total(matches.filter((m) => m.scored), warriors.filter((w) => w.author === author).map((w) => w.id)) })));

  await writeFile(output, `${JSON.stringify({ rules: RULES, warriors, table, models, matches }, null, 1)}\n`);
  for (const row of models) console.log(`${row.author.padEnd(28)} ${row.rounds ? `${row.average.toFixed(3)} points per round` : 'no fights against other models'}`);
  console.log('');
  for (const row of table) console.log(`${row.id.padEnd(28)} ${row.average.toFixed(3)}  W ${row.wins}  T ${row.ties}  L ${row.losses}`);
}

function total(matches, ids) {
  const sum = { wins: 0, ties: 0, losses: 0, rounds: 0 };
  for (const match of matches) {
    for (const [side, won, lost] of [['a', 'wins', 'losses'], ['b', 'losses', 'wins']]) {
      if (!ids.includes(match[side])) continue;
      sum.wins += match[won];
      sum.losses += match[lost];
      sum.ties += match.ties;
      sum.rounds += match.rounds;
    }
  }
  return { ...sum, average: sum.rounds ? (3 * sum.wins + sum.ties) / sum.rounds : 0 };
}

function rank(rows) {
  return rows.sort((x, y) => y.average - x.average || (x.id ?? x.author).localeCompare(y.id ?? y.author));
}

function playAll(jobs) {
  return new Promise((resolve, reject) => {
    const results = new Array(jobs.length);
    let next = 0;
    let finished = 0;
    const size = Math.min(jobs.length, Math.max(1, Math.floor(availableParallelism() / 2)));
    const workers = Array.from({ length: size }, () => new Worker(fileURLToPath(import.meta.url)));
    const stop = () => workers.forEach((worker) => worker.terminate());
    const feed = (worker) => {
      if (next < jobs.length) worker.postMessage({ index: next, a: jobs[next][0], b: jobs[next++][1] });
    };
    for (const worker of workers) {
      worker.on('error', (error) => { stop(); reject(error); });
      worker.on('message', ({ index, result }) => {
        results[index] = result;
        if (++finished === jobs.length) { stop(); resolve(results); } else feed(worker);
      });
      feed(worker);
    }
  });
}
