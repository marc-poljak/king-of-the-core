import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, disassemble, AssemblyError, OPCODES } from '../src/assembler.js';
import { Mars, playMatch } from '../src/mars.js';
import { RULES } from '../src/config.js';

const IMP = ';name Imp\nMOV 0, 1';
const SITTER = 'JMP 0';
const SUICIDE = 'DAT 0, 0';
const DWARF = 'ORG start\nbomb DAT #0, #0\nstart ADD #4, bomb\nMOV bomb, @bomb\nJMP start\nEND';

// Loads `source` as warrior 0 against a passive opponent and executes n of its instructions.
function runSolo(source, n = 1) {
  const mars = new Mars();
  mars.load([assemble(source), assemble(SITTER)], 512, 0);
  for (let i = 0; i < n; i++) { mars.step(); mars.step(); }
  return mars;
}
const cell = (mars, i) => disassemble({ op: mars.op[i], mod: mars.mod[i], am: mars.am[i], a: mars.a[i], bm: mars.bm[i], b: mars.b[i] });

test('default modifiers follow ICWS 94', () => {
  const cases = [
    ['MOV 0, 1', 'MOV.I $0, $1'], ['MOV #1, 2', 'MOV.AB #1, $2'], ['MOV 1, #2', 'MOV.B $1, #2'],
    ['ADD 1, 2', 'ADD.F $1, $2'], ['ADD #1, 2', 'ADD.AB #1, $2'], ['SLT 1, 2', 'SLT.B $1, $2'],
    ['SLT #1, 2', 'SLT.AB #1, $2'], ['JMP 3', 'JMP.B $3, $0'], ['CMP 1, 2', 'SEQ.I $1, $2'],
    ['DAT 5', 'DAT.F #0, $5'], ['NOP', 'NOP.F $0, $0'], ['SPL -1', 'SPL.B $-1, $0'],
  ];
  for (const [source, expected] of cases) assert.equal(disassemble(assemble(source).code[0]), expected, source);
});

test('labels, EQU, expressions and ORG', () => {
  const warrior = assemble('step EQU (2+2)*3\nORG go\nx DAT 0, 0\ngo: ADD.AB #step, x\nJMP go, <-step');
  assert.equal(warrior.start, 1);
  assert.equal(disassemble(warrior.code[1]), 'ADD.AB #12, $-1');
  assert.equal(disassemble(warrior.code[2]), 'JMP.B $-1, <-12');
});

test('bad input is rejected with an AssemblyError', () => {
  const bad = [
    '', 'FOO 1, 2', 'MOV.Q 1, 2', 'MOV', 'MOV 1, 2, 3', 'JMP nowhere', 'MOV 1/0, 2', 'x DAT 0\nx DAT 0',
    'a EQU b\nb EQU a\nJMP a', 'ORG 5\nJMP 0', 'MOV (1, 2', 'JMP process.exit()', 'JMP 99999999999999999999',
    'JMP 0\n'.repeat(RULES.maxLength + 1), `;${'x'.repeat(RULES.maxSourceBytes)}\nJMP 0`, `JMP ${'('.repeat(500)}1`,
  ];
  for (const source of bad) assert.throws(() => assemble(source), AssemblyError, source.slice(0, 40));
});

test('exponential EQU chains are stopped by the evaluation budget', () => {
  const chain = Array.from({ length: 14 }, (_, i) => `e${i} EQU ${Array(20).fill(`e${i + 1}`).join('+')}`).join('\n');
  assert.throws(() => assemble(`${chain}\ne14 EQU 1\nJMP e0`), /too complex/);
});

test('the evaluation budget is exact and shared by the whole program', () => {
  // Counts work instead of time. Evaluations of `JMP y`: operand 1, y 1, 40 times x with its
  // 48 e (1 + 48 each), the extra e, and 1 for the empty B operand.
  const terms = (name, n) => Array(n).fill(name).join('+');
  const program = (extra, jumps = 1) => `e EQU 1\nx EQU ${terms('e', 48)}\ny EQU ${terms('x', 40)}+${terms('e', extra)}\n${'JMP y\n'.repeat(jumps)}`;
  const evaluations = (extra) => 1 + 1 + 40 * (1 + 48) + extra + 1;
  assert.equal(evaluations(37), 2000);
  assert.equal(assemble(program(37)).code[0].a, (40 * 48 + 37) % RULES.coreSize);
  assert.throws(() => assemble(program(38)), /too complex/);
  assert.throws(() => assemble(program(37, 2)), /line 5: expressions too complex/);
});

test('names and messages contain no control characters', () => {
  const esc = String.fromCharCode(27);
  const warrior = assemble(`;name Good${esc}[2J\u202eName\n;author A${esc}]0;x\u0007\nJMP 0`);
  assert.equal(warrior.name, 'Good [2J Name');
  assert.equal(warrior.author, 'A ]0;x');
  assert.throws(() => assemble(`JMP ${esc}[31m`), (error) => error instanceof AssemblyError && !error.message.includes(esc));
});

test('MOV modifiers', () => {
  const cases = { A: 'DAT.F $1, $4', B: 'DAT.F $3, $2', AB: 'DAT.F $3, $1', BA: 'DAT.F $2, $4', F: 'DAT.F $1, $2', X: 'DAT.F $2, $1', I: 'NOP.F $1, $2' };
  for (const [modifier, expected] of Object.entries(cases)) {
    assert.equal(cell(runSolo(`MOV.${modifier} 1, 2\nNOP 1, 2\nDAT 3, 4`), 2), expected, modifier);
  }
});

test('arithmetic modifiers and wrap-around', () => {
  const cases = { 'ADD.A': [13, 20], 'ADD.B': [10, 25], 'ADD.AB': [10, 23], 'ADD.BA': [15, 20], 'ADD.F': [13, 25], 'ADD.X': [15, 23], 'SUB.F': [7, 15], 'MUL.F': [30, 100], 'DIV.F': [3, 4], 'MOD.F': [1, 0] };
  for (const [op, [a, b]] of Object.entries(cases)) {
    const mars = runSolo(`${op} 1, 2\nDAT 3, 5\nDAT 10, 20`);
    assert.deepEqual([mars.a[2], mars.b[2]], [a, b], op);
  }
  assert.equal(runSolo('SUB.AB #5, 1\nDAT 0, 3').b[1], RULES.coreSize - 2);
});

test('division by zero kills the process but still writes the other field', () => {
  const mars = new Mars();
  mars.load([assemble('DIV.F 1, 2\nDAT 0, 5\nDAT 10, 20'), assemble(SITTER)], 512, 0);
  mars.step();
  assert.equal(mars.winner, 1);
  assert.deepEqual([mars.a[2], mars.b[2]], [10, 4]);
});

test('addressing modes: indirect, pre-decrement, post-increment', () => {
  // Pointer in cell 1 (A=2, B=3); source is cell 0 itself through #.
  const target = (mode) => {
    const mars = runSolo(`MOV.AB #77, ${mode}1\nDAT 2, 3\nDAT 0, 0\nDAT 0, 0\nDAT 0, 0`);
    return { hit: [1, 2, 3, 4].find((i) => mars.b[i] === 77), a: mars.a[1], b: mars.b[1] };
  };
  assert.deepEqual(target('*'), { hit: 3, a: 2, b: 3 });
  assert.deepEqual(target('@'), { hit: 4, a: 2, b: 3 });
  assert.deepEqual(target('{'), { hit: 2, a: 1, b: 3 });
  assert.deepEqual(target('<'), { hit: 3, a: 2, b: 2 });
  assert.deepEqual(target('}'), { hit: 3, a: 3, b: 3 });
  assert.deepEqual(target('>'), { hit: 4, a: 2, b: 4 });
});

test('conditional jumps and skips', () => {
  // Address of the next instruction after executing cell 0
  const next = (source) => runSolo(source).processes(0)[0];
  assert.equal(next('JMZ.B 5, 1\nDAT 1, 0'), 5);
  assert.equal(next('JMZ.F 5, 1\nDAT 1, 0'), 1);
  assert.equal(next('JMN.F 5, 1\nDAT 1, 0'), 5);
  assert.equal(next('JMN.F 5, 1\nDAT 0, 0'), 1);
  assert.equal(next('DJN.B 5, 1\nDAT 0, 1'), 1);
  assert.equal(next('DJN.B 5, 1\nDAT 0, 2'), 5);
  assert.equal(next('SEQ.I 1, 2\nDAT 1, 1\nDAT 1, 1'), 2);
  assert.equal(next('SNE.I 1, 2\nDAT 1, 1\nDAT 1, 1'), 1);
  assert.equal(next('SNE.F 1, 2\nDAT 1, 1\nDAT 1, 2'), 2);
  assert.equal(next('SLT.AB #1, 1\nDAT 0, 2'), 2);
  assert.equal(next('SLT.AB #2, 1\nDAT 0, 2'), 1);
});

test('immediate B is read before the A operand changes the cell, as in pMARS', () => {
  // {0 decrements the A-field of the instruction itself (0 -> 1023) before B is used.
  const mars = runSolo('ADD.A {0, #3\nDAT 7, 7');
  // Target A-field is 0 (register) plus the A-field of cell 1023 (empty, 0).
  assert.equal(mars.a[0], 0);
});

test('SPL queues the next cell first and respects the process limit', () => {
  assert.deepEqual(runSolo('SPL 5').processes(0), [1, 5]);
  assert.equal(runSolo('SPL 0\nJMP -1', 500).counts[0], RULES.maxProcesses);
});

test('known fights', () => {
  assert.equal(playMatch(assemble(SITTER), assemble(SUICIDE)).losses, 0);
  assert.equal(playMatch(assemble(SITTER), assemble(SUICIDE)).ties, 0);
  // Two imps chase each other forever.
  const imps = playMatch(assemble(IMP), assemble(IMP));
  assert.equal(imps.ties, imps.rounds);
  assert.equal(imps.rounds, 1922);
  // A Dwarf bombs every 4th cell, so it hits a one-cell sitter at a quarter of all distances.
  const dwarf = playMatch(assemble(DWARF), assemble(SITTER));
  assert.equal(dwarf.losses, 0);
  assert.ok(Math.abs(dwarf.wins / dwarf.rounds - 0.25) < 0.01, `win rate ${dwarf.wins / dwarf.rounds}`);
});

test('a match is deterministic and symmetric', () => {
  const [a, b] = [assemble(DWARF), assemble(IMP)];
  const forward = playMatch(a, b);
  assert.deepEqual(playMatch(a, b), forward);
  const backward = playMatch(b, a);
  assert.deepEqual([backward.wins, backward.losses, backward.ties], [forward.losses, forward.wins, forward.ties]);
});

test('random programs never escape the core or the cycle limit', () => {
  let state = 1;
  const random = (n) => (state = (state * 48271) % 2147483647) % n;
  for (let i = 0; i < 300; i++) {
    const make = () => ({ start: 0, code: Array.from({ length: 1 + random(32) }, () => ({ op: random(OPCODES.length), mod: random(7), am: random(8), a: random(1024), bm: random(8), b: random(1024) })) });
    const mars = new Mars();
    mars.load([make(), make()], 32 + random(961), random(2));
    mars.run();
    assert.ok(mars.steps <= 2 * RULES.maxCycles);
    for (let c = 0; c < 1024; c++) {
      assert.ok(mars.a[c] >= 0 && mars.a[c] < 1024 && mars.b[c] >= 0 && mars.b[c] < 1024);
      assert.ok(mars.op[c] < 16 && mars.mod[c] < 7 && mars.am[c] < 8 && mars.bm[c] < 8);
    }
  }
});
