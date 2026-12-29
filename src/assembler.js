// Redcode assembler (ICWS'94 subset: no P-space, no FOR/ROF, no macros).
// Input is untrusted: no eval, bounded source size, bounded expression depth.
import { RULES } from './config.js';
import { codesOf, MODES, MODIFIERS, OPCODES } from './redcode.js';

export { MODES, MODIFIERS, OPCODES };

const OP = new Map(Object.entries(codesOf(OPCODES)));
OP.set('CMP', OP.get('SEQ')); // historical alias
const DIRECTIVES = new Set(['ORG', 'END', 'EQU']);
const MAX_DEPTH = 16;
const MAX_EVALUATIONS = 2000; // per program; stops exponential EQU chains

// Sources come from strangers and end up in terminals: no escape sequences, no text direction tricks.
const printable = (text) => text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ');

export class AssemblyError extends Error {
  constructor(message, line) {
    super(printable(line ? `line ${line}: ${message}` : message));
    this.name = 'AssemblyError';
    this.line = line;
  }
}

const mod = (n, m) => ((n % m) + m) % m;
const isReserved = (word) => OP.has(word.toUpperCase()) || DIRECTIVES.has(word.toUpperCase());

function defaultModifier(op, aMode, bMode) {
  switch (op) {
    case 'DAT': case 'NOP': return 'F';
    case 'MOV': case 'SEQ': case 'SNE':
      return aMode === '#' ? 'AB' : bMode === '#' ? 'B' : 'I';
    case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'MOD':
      return aMode === '#' ? 'AB' : bMode === '#' ? 'B' : 'F';
    case 'SLT': return aMode === '#' ? 'AB' : 'B';
    default: return 'B'; // JMP JMZ JMN DJN SPL
  }
}

// Recursive descent over + - * / % and parentheses. Labels resolve relative to
// `context.here`. `context.budget` is shared by all expressions of a program.
function evaluate(text, context, depth = 0) {
  const { symbols, here, line, budget } = context;
  if (++budget.used > MAX_EVALUATIONS) throw new AssemblyError('expressions too complex', line);
  if (depth > MAX_DEPTH) throw new AssemblyError('expression nested too deeply', line);
  const tokens = text.match(/\d+|[A-Za-z_]\w*|[-+*/%()]|\S/g) ?? [];
  let pos = 0;
  let nesting = 0;

  function primary() {
    const token = tokens[pos++];
    if (token === undefined) throw new AssemblyError('missing operand value', line);
    if (/^\d+$/.test(token)) return Number(token);
    if (token === '-' || token === '+') {
      let sign = token === '-' ? -1 : 1;
      while (tokens[pos] === '-' || tokens[pos] === '+') sign *= tokens[pos++] === '-' ? -1 : 1;
      return sign * primary();
    }
    if (token === '(') {
      if (++nesting > MAX_DEPTH) throw new AssemblyError('expression nested too deeply', line);
      const value = sum();
      if (tokens[pos++] !== ')') throw new AssemblyError('missing )', line);
      nesting--;
      return value;
    }
    if (/^[A-Za-z_]/.test(token)) {
      const symbol = symbols.get(token);
      if (!symbol) throw new AssemblyError(`unknown symbol "${token}"`, line);
      return symbol.kind === 'label'
        ? symbol.address - here
        : evaluate(symbol.text, context, depth + 1);
    }
    throw new AssemblyError(`unexpected "${token}"`, line);
  }
  function product() {
    let value = primary();
    while (['*', '/', '%'].includes(tokens[pos])) {
      const operator = tokens[pos++];
      const right = primary();
      if (operator !== '*' && right === 0) throw new AssemblyError('division by zero in expression', line);
      value = operator === '*' ? value * right : operator === '/' ? Math.trunc(value / right) : value % right;
    }
    return value;
  }
  function sum() {
    let value = product();
    while (tokens[pos] === '+' || tokens[pos] === '-') value = tokens[pos++] === '+' ? value + product() : value - product();
    return value;
  }

  const value = sum();
  if (pos !== tokens.length) throw new AssemblyError(`unexpected "${tokens[pos]}"`, line);
  if (!Number.isSafeInteger(value)) throw new AssemblyError('value out of range', line);
  return value;
}

function parseOperand(text, line) {
  const trimmed = text.trim();
  if (!trimmed) throw new AssemblyError('empty operand', line);
  return MODES.includes(trimmed[0]) ? { mode: trimmed[0], text: trimmed.slice(1) } : { mode: '$', text: trimmed };
}

// Reads ;name, ;author and ;strategy. Several ;strategy lines are joined.
function readMeta(text, meta) {
  const comment = text.match(/^\s*;\s*(name|author|strategy)\s+(.+)$/i);
  if (!comment) return;
  const key = comment[1].toLowerCase();
  const value = printable(comment[2]).trim().slice(0, 200);
  meta[key] = key === 'strategy' && meta.strategy ? `${meta.strategy} ${value}` : value;
}

// Leading words that are not opcodes or directives are labels.
function splitLabels(text) {
  const labels = [];
  let rest = text;
  for (;;) {
    const word = rest.match(/^([A-Za-z_]\w*):?(?=\s|$)/);
    if (!word || isReserved(word[1])) return { labels, rest };
    labels.push(word[1]);
    rest = rest.slice(word[0].length).trim();
  }
}

function parseStatement(text, line) {
  const statement = text.match(/^([A-Za-z]+)(?:\s*\.\s*([A-Za-z]+))?(?:\s+|(?=[#$*@{<}>])|$)(.*)$/);
  if (!statement) throw new AssemblyError(`cannot parse "${text.slice(0, 40)}"`, line);
  return { word: statement[1].toUpperCase(), modifier: statement[2]?.toUpperCase(), operands: statement[3].trim() };
}

// First pass: collects metadata, symbols and instructions with unresolved operands.
function parse(source, rules) {
  const meta = { name: 'unnamed', author: 'unknown', strategy: '' };
  const symbols = new Map([['CORESIZE', { kind: 'equ', text: String(rules.coreSize) }]]);
  const instructions = [];
  let labels = [];
  let entry = null;

  // Gives all waiting labels the same meaning.
  const define = (value, line) => {
    for (const name of labels) {
      if (symbols.has(name)) throw new AssemblyError(`symbol "${name}" defined twice`, line);
      symbols.set(name, value);
    }
    labels = [];
  };

  for (const [i, text] of source.split(/\r?\n/).entries()) {
    const line = i + 1;
    readMeta(text, meta);
    const { labels: found, rest } = splitLabels(text.replace(/;.*$/, '').trim());
    labels.push(...found);
    if (!rest) continue;

    const { word, modifier, operands } = parseStatement(rest, line);
    if (word === 'EQU') {
      if (!labels.length) throw new AssemblyError('EQU needs a name', line);
      define({ kind: 'equ', text: operands }, line);
      continue;
    }
    if (word === 'ORG') { entry = { text: operands, line }; continue; }
    if (word === 'END') {
      if (operands) entry = { text: operands, line };
      break;
    }
    if (!OP.has(word)) throw new AssemblyError(`unknown opcode "${word}"`, line);
    if (modifier && !MODIFIERS.includes(modifier)) throw new AssemblyError(`unknown modifier ".${modifier}"`, line);

    define({ kind: 'label', address: instructions.length }, line);
    if (instructions.length >= rules.maxLength) throw new AssemblyError(`more than ${rules.maxLength} instructions`, line);
    instructions.push({ op: OPCODES[OP.get(word)], modifier, operands, line });
  }
  // Labels after the last instruction point one past the end.
  define({ kind: 'label', address: instructions.length });
  if (!instructions.length) throw new AssemblyError('no instructions');
  return { meta, symbols, instructions, entry };
}

function parseOperands({ op, operands, line }) {
  const empty = { mode: '$', text: '0' };
  const parts = operands ? operands.split(',') : [];
  if (parts.length > 2) throw new AssemblyError('too many operands', line);
  if (!parts.length) {
    if (op !== 'NOP' && op !== 'DAT') throw new AssemblyError(`${op} needs an operand`, line);
    return [empty, empty];
  }
  const [first, second] = parts.map((part) => parseOperand(part, line));
  if (second) return [first, second];
  // A lone DAT operand is the B-field; the A-field becomes #0, as in pMARS.
  return op === 'DAT' ? [{ mode: '#', text: '0' }, first] : [first, empty];
}

export function assemble(source, rules = RULES) {
  if (new TextEncoder().encode(source).length > rules.maxSourceBytes) {
    throw new AssemblyError(`source larger than ${rules.maxSourceBytes} bytes`);
  }
  const { meta, symbols, instructions, entry } = parse(source, rules);

  // Second pass: all symbols are known, so operands can be resolved.
  const budget = { used: 0 };
  const code = instructions.map((instruction, here) => {
    const { op, modifier, line } = instruction;
    const [a, b] = parseOperands(instruction);
    const context = { symbols, here, line, budget };
    return {
      op: OP.get(op),
      mod: MODIFIERS.indexOf(modifier ?? defaultModifier(op, a.mode, b.mode)),
      am: MODES.indexOf(a.mode),
      a: mod(evaluate(a.text, context), rules.coreSize),
      bm: MODES.indexOf(b.mode),
      b: mod(evaluate(b.text, context), rules.coreSize),
    };
  });

  const start = entry ? evaluate(entry.text, { symbols, here: 0, line: entry.line, budget }) : 0;
  if (start < 0 || start >= code.length) throw new AssemblyError('start address outside the program', entry?.line);
  return { ...meta, code, start };
}

export function disassemble({ op, mod: modifier, am, a, bm, b }, coreSize = RULES.coreSize) {
  const signed = (n) => (n > coreSize / 2 ? n - coreSize : n);
  return `${OPCODES[op]}.${MODIFIERS[modifier]} ${MODES[am]}${signed(a)}, ${MODES[bm]}${signed(b)}`;
}
