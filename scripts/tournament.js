// Plays both rankings. Output is deterministic: same files, same results.
// Usage: node scripts/tournament.js                                    both, default folders
//        node scripts/tournament.js warriors-dir output.json           model comparison only
//        node scripts/tournament.js --arena warriors-dir arena-dir output.json
import { writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { assemble } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { playMatch } from '../src/mars.js';
import { loadWarriors } from './load.js';

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    // Check every file of both rankings first, so an error never leaves only one of them updated.
    const field = await loadArena('warriors', 'arena');
    await modelComparison('warriors', 'data/results.json');
    await openArena(field, 'data/arena.json');
  } else if (args[0] === '--arena' && args.length === 4) await openArena(await loadArena(args[1], args[2]), args[3]);
  else if (!args[0].startsWith('-') && args.length === 2) await modelComparison(...args);
  else throw new Error('usage: tournament.js [warriors-dir output.json | --arena warriors-dir arena-dir output.json]');
}

// Ranking 1: programs written by models under identical conditions, run by the maintainer.
async function modelComparison(dir, output) {
  const warriors = await loadWarriors(dir);
  const played = await roundRobin(warriors);

  // The program table counts every match, so all programs face the same field.
  // The model table skips matches between two warriors of the same author.
  const authorOf = new Map(warriors.map((w) => [w.id, w.author]));
  const matches = played.map(({ a, b, ...result }) => ({ a, b, scored: authorOf.get(a) !== authorOf.get(b), ...result }));
  const table = programTable(warriors, matches);
  const authors = [...new Set(warriors.map((w) => w.author))];
  const models = rank(authors.map((author) => ({ author, ...total(matches.filter((m) => m.scored), warriors.filter((w) => w.author === author).map((w) => w.id)) })));

  await save(output, { rules: RULES, warriors, table, models, matches });
  console.log(`Model comparison (${output})`);
  for (const row of models) console.log(`${row.author.padEnd(32)} ${row.rounds ? `${row.average.toFixed(3)} points per round` : 'no fights against other models'}`);
  console.log('');
  print(table);
}

// Arena field: submissions plus the programs of ranking 1 as opponents.
async function loadArena(modelDir, arenaDir) {
  const warriors = [
    ...(await loadWarriors(modelDir)).map((w) => ({ ...w, submitted: false })),
    ...(await loadWarriors(arenaDir)).map((w) => ({ ...w, submitted: true })),
  ];
  const ids = new Set();
  for (const { id } of warriors) {
    if (ids.has(id)) throw new Error(`${id}.red exists in both ${modelDir} and ${arenaDir}`);
    ids.add(id);
  }
  return warriors;
}

// Ranking 2. No model table, because nobody can check which model wrote a submission or how
// much help it had.
async function openArena(warriors, output) {
  const matches = await roundRobin(warriors);
  const table = programTable(warriors, matches);
  await save(output, { rules: RULES, warriors, table, matches });
  console.log(`\nOpen arena (${output}), ${warriors.filter((w) => w.submitted).length} submissions`);
  print(table);
}

async function roundRobin(warriors) {
  if (warriors.length < 2) throw new Error('need at least two warriors');
  const pairs = [];
  for (let i = 0; i < warriors.length; i++) for (let j = i + 1; j < warriors.length; j++) pairs.push([warriors[i], warriors[j]]);
  const results = await playAll(pairs.map(([a, b]) => [a.source, b.source]));
  return pairs.map(([a, b], k) => ({ a: a.id, b: b.id, ...results[k] }));
}

const programTable = (warriors, matches) => rank(warriors.map((w) => ({ id: w.id, ...total(matches, [w.id]) })));
const save = (file, data) => writeFile(file, `${JSON.stringify(data, null, 1)}\n`);

function print(table) {
  for (const row of table) console.log(`${row.id.padEnd(32)} ${row.average.toFixed(3)}  W ${row.wins}  T ${row.ties}  L ${row.losses}`);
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
      if (next >= jobs.length) return;
      const index = next++;
      const [a, b] = jobs[index];
      worker.postMessage({ index, a, b });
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

if (isMainThread) {
  await main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  });
} else parentPort.on('message', ({ index, a, b }) => parentPort.postMessage({ index, result: playMatch(assemble(a), assemble(b)) }));
