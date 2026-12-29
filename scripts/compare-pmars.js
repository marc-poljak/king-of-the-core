// Compares assembler and simulator with pMARS 0.9.2, built with -DSERVER -DEXT94 -DPERMUTATE.
// pMARS is GPL-2 and not part of this repository.
// Usage: PMARS=/path/to/pmars node scripts/compare-pmars.js [random-pairs] [seed] [probes]
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { assemble, disassemble, MODES, OPCODES } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { Mars, playMatch } from '../src/mars.js';
import { loadWarriors } from './load.js';

const run = promisify(execFile);
const pmars = process.env.PMARS;
if (!pmars) throw new Error('set PMARS to the pmars binary');

// A typo must not turn into "nothing compared, 0 differences".
function integerArgument(position, name, fallback, min, max = Number.MAX_SAFE_INTEGER) {
  const text = process.argv[position];
  if (text === undefined) return fallback;
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < min || value > max) throw new Error(`${name} must be a whole number from ${min} to ${max}: "${text}"`);
  return value;
}
const count = integerArgument(2, 'random-pairs', 100, 0);
const probes = integerArgument(4, 'probes', 500, 0);

// Lehmer generator. A state of 0 (any multiple of the modulus) would stay 0 forever, and a
// larger state would lose precision in the product. So the seed must be 1 to modulus - 1.
const MODULUS = 2147483647;
let state = integerArgument(3, 'seed', 1, 1, MODULUS - 1);
const random = (n) => (state = (state * 48271) % MODULUS) % n;
const rounds = 2 * (RULES.coreSize - 2 * RULES.minDistance + 1);
const flags = ['-s', RULES.coreSize, '-c', RULES.maxCycles, '-p', RULES.maxProcesses, '-l', RULES.maxLength, '-d', RULES.minDistance].map(String);
const dir = await mkdtemp(path.join(tmpdir(), 'cmp-'));
let files = 0;
let failures = 0;
const seen = { wins: 0, losses: 0, ties: 0 };

const toSource = ({ code, start }) => `;redcode-94\n;assert 1\nORG ${start}\n${code.map((ins) => disassemble(ins)).join('\n')}\nEND\n`;

async function save(source) {
  const file = path.join(dir, `${files++}.red`);
  await writeFile(file, source);
  return file;
}

function report(label, mine, theirs, sources = []) {
  if (mine === theirs) return;
  failures++;
  if (failures <= 5) console.log(`DIFFERENT ${label}\n  ours:  ${mine}\n  pMARS: ${theirs}\n${sources.join('\n---\n')}`);
}

// Listing as "OP.MOD mode a mode b" lines plus the start offset.
async function compareAssembler(label, source) {
  const { code, start } = assemble(source);
  const { stdout } = await run(pmars, [...flags, '-r', '1', await save(source)]);
  const listing = [...stdout.matchAll(/^(?:START)?\s+([A-Z]{3})\.([A-Z]{1,2})\s+([#$*@{<}>])\s*(-?\d+),\s*([#$*@{<}>])\s*(-?\d+)\s*$/gm)]
    .map(([, op, modifier, am, a, bm, b]) => `${op === 'CMP' ? 'SEQ' : op}.${modifier} ${am}${a}, ${bm}${b}`);
  const org = stdout.match(/ORG\s+(\S+)/)?.[1];
  const lines = stdout.split('\n').filter((line) => /[A-Z]{3}\.[A-Z]/.test(line));
  const theirStart = org === 'START' ? lines.findIndex((line) => line.startsWith('START')) : Number(org);
  report(`assembler: ${label}`, `${start} | ${code.map((ins) => disassemble(ins)).join(' | ')}`, `${theirStart} | ${listing.join(' | ')}`);
}

async function compareMatch(label, a, b, sources) {
  const [fileA, fileB] = [await save(sources[0]), await save(sources[1])];
  const theirs = run(pmars, ['-b', '-P', ...flags, '-r', String(rounds), fileA, fileB]);
  const { wins, losses, ties } = playMatch(a, b);
  seen.wins += wins; seen.losses += losses; seen.ties += ties;
  const result = (await theirs).stdout.match(/Results:\s+(\d+)\s+(\d+)\s+(\d+)/);
  report(`match: ${label}`, `${wins} ${losses} ${ties}`, result?.slice(1).join(' '), sources);
}

// Probes: short dense programs against a timer that dies at a chosen step. The outcome flips
// if a program dies one step earlier or later, or if the cycle limit is off by one.
const probeRules = { ...RULES, maxCycles: 900 };
const timer = (n) => `DJN.B $0, #${n}\nDAT.F #0, #0`; // dies on its instruction n + 1

async function compareProbe(label) {
  const length = 3 + random(8);
  const small = () => (random(length + 3) - 3 + RULES.coreSize) % RULES.coreSize;
  const code = Array.from({ length }, () => ({ op: random(12) ? 1 + random(OPCODES.length - 1) : 0, mod: random(7), am: random(8), bm: random(8), a: small(), b: small() }));
  const program = { code, start: random(length) };
  const mars = new Mars(probeRules);
  const play = (opponent) => {
    mars.load([program, assemble(opponent)], 512, 0);
    return mars.run();
  };
  play('JMP.B $0, $0');
  const died = mars.counts[0] === 0 ? Math.ceil(mars.steps / 2) : probeRules.maxCycles + 1; // own instruction count
  // The program moves first, so on equal counts it dies first.
  for (const n of [died - 2, died - 1]) {
    if (n < 1) continue;
    const winner = play(timer(n));
    const source = toSource(program);
    const probeFlags = flags.map((flag, i) => (flags[i - 1] === '-c' ? String(probeRules.maxCycles) : flag));
    const { stdout } = await run(pmars, ['-b', '-F', '512', ...probeFlags, '-r', '1', await save(source), await save(timer(n))]);
    const result = stdout.match(/Results:\s+(\d+)\s+(\d+)\s+(\d+)/)?.slice(1).join(' ');
    probeResults[winner === 0 ? 'wins' : winner === 1 ? 'losses' : 'ties']++;
    report(`probe: ${label}, timer ${n}`, winner === 0 ? '1 0 0' : winner === 1 ? '0 1 0' : '0 0 1', result, [source]);
  }
}
const probeResults = { wins: 0, losses: 0, ties: 0 };

const instruction = () => ({
  op: random(OPCODES.length), mod: random(7), am: random(8), bm: random(8),
  a: random(3) ? (random(40) - 20 + RULES.coreSize) % RULES.coreSize : random(RULES.coreSize),
  b: random(3) ? (random(40) - 20 + RULES.coreSize) % RULES.coreSize : random(RULES.coreSize),
});

// Half pure noise, half real warriors with one to three changed instructions (longer fights).
function randomProgram(real) {
  if (random(2)) {
    const code = Array.from({ length: 1 + random(RULES.maxLength) }, instruction);
    return { code, start: random(code.length) };
  }
  const { code, start } = real[random(real.length)];
  const copy = code.map((ins) => ({ ...ins }));
  for (let i = 0; i <= random(3); i++) {
    const at = random(copy.length);
    const field = ['op', 'mod', 'am', 'bm', 'a', 'b'][random(6)];
    copy[at][field] = instruction()[field];
  }
  return { code: copy, start };
}

try {
  const entries = [...await loadWarriors('warriors'), ...await loadWarriors('test/fixtures')];
  const programs = entries.map((entry) => assemble(entry.source));
  for (const entry of entries) await compareAssembler(entry.id, entry.source);
  // Default modifiers: every opcode with every pair of addressing modes, plus single operands.
  const plain = ['DAT 5', 'DAT #5', 'JMP 3', 'JMP @3', 'SPL -1', 'NOP 2'];
  for (const op of OPCODES) for (const am of MODES) for (const bm of MODES) plain.push(`${op} ${am}1, ${bm}2`);
  for (let i = 0; i < plain.length; i += RULES.maxLength) {
    await compareAssembler(`defaults ${i}`, plain.slice(i, i + RULES.maxLength).join('\n'));
  }
  let matches = 0;
  for (let i = 0; i < programs.length; i++) {
    for (let j = i + 1; j < programs.length; j++, matches++) {
      await compareMatch(`${entries[i].id} vs ${entries[j].id}`, programs[i], programs[j], [entries[i].source, entries[j].source]);
    }
  }
  for (let i = 0; i < count; i++) {
    const [a, b] = [randomProgram(programs), randomProgram(programs)];
    const sources = [toSource(a), toSource(b)];
    await compareAssembler(`random ${i}`, sources[0]);
    await compareMatch(`random ${i}`, a, b, sources);
  }
  for (let i = 0; i < probes; i++) await compareProbe(i);
  console.log(`${probes} probes (${probeResults.wins} W, ${probeResults.losses} L, ${probeResults.ties} T)`);
  console.log(`${entries.length + count} programs, ${matches} real and ${count} random matches, ${(matches + count) * rounds} rounds (${seen.wins} W, ${seen.losses} L, ${seen.ties} T): ${failures} differences`);
} finally {
  await rm(dir, { recursive: true });
}
process.exitCode = failures ? 1 : 0;
