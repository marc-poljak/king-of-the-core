// MARS: executes two warriors in one core, following the ICWS'94 draft
// (in-register evaluation) as implemented by pMARS. No I/O, fixed-size arrays, bounded cycles.
import { RULES } from './config.js';
import { codesOf, MODES, MODIFIERS, OPCODES } from './redcode.js';

const { DAT, MOV, ADD, SUB, MUL, DIV, MOD, JMP, JMZ, JMN, DJN, SEQ, SNE, SLT, SPL } = codesOf(OPCODES);
const { A: mA, B: mB, AB: mAB, BA: mBA, F: mF, X: mX, I: mI } = codesOf(MODIFIERS);
// Indirect modes: * @ { < } >  (even index: via A-field, odd index: via B-field)
const { '#': IMMEDIATE, $: DIRECT, '{': PRE_DECREMENT_A, '<': PRE_DECREMENT_B, '}': POST_INCREMENT_A, '>': POST_INCREMENT_B } = codesOf(MODES);

export class Mars {
  constructor(rules = RULES) {
    this.rules = rules;
    const n = rules.coreSize;
    this.op = new Uint8Array(n);
    this.mod = new Uint8Array(n);
    this.am = new Uint8Array(n);
    this.bm = new Uint8Array(n);
    this.a = new Int32Array(n);
    this.b = new Int32Array(n);
    this.owner = new Uint8Array(n); // 0 = nobody, 1/2 = warrior that wrote the cell last
    this.queues = [new Int32Array(rules.maxProcesses), new Int32Array(rules.maxProcesses)];
    this.heads = [0, 0];
    this.counts = [0, 0];
  }

  // Warrior 0 loads at address 0, warrior 1 at `separation`. `first` moves first.
  load(warriors, separation, first = 0) {
    const { coreSize, minDistance } = this.rules;
    if (separation < minDistance || separation > coreSize - minDistance) throw new RangeError('separation out of range');
    this.op.fill(DAT);
    this.mod.fill(mF);
    this.am.fill(DIRECT);
    this.bm.fill(DIRECT);
    this.a.fill(0);
    this.b.fill(0);
    this.owner.fill(0);
    warriors.forEach((warrior, w) => {
      const base = w === 0 ? 0 : separation;
      warrior.code.forEach((ins, i) => {
        const at = (base + i) % coreSize;
        this.op[at] = ins.op;
        this.mod[at] = ins.mod;
        this.am[at] = ins.am;
        this.bm[at] = ins.bm;
        this.a[at] = ins.a;
        this.b[at] = ins.b;
        this.owner[at] = w + 1;
      });
      this.queues[w][0] = (base + warrior.start) % coreSize;
      this.heads[w] = 0;
      this.counts[w] = 1;
    });
    this.turn = first;
    this.steps = 0;
  }

  get done() {
    return this.counts[0] === 0 || this.counts[1] === 0 || this.steps >= 2 * this.rules.maxCycles;
  }

  // 0 or 1 = winning warrior, -1 = tie or still running
  get winner() {
    if (this.counts[0] === 0) return 1;
    if (this.counts[1] === 0) return 0;
    return -1;
  }

  processes(w) {
    return Array.from({ length: this.counts[w] }, (_, i) => this.queues[w][(this.heads[w] + i) % this.rules.maxProcesses]);
  }

  run() {
    while (!this.done) this.step();
    return this.winner;
  }

  // Executes one instruction of the warrior whose turn it is; returns its address.
  step() {
    const { op, mod, am, bm, a, b, owner } = this;
    const n = this.rules.coreSize;
    const max = this.rules.maxProcesses;
    const w = this.turn;
    const queue = this.queues[w];
    const pc = queue[this.heads[w]];
    this.heads[w] = (this.heads[w] + 1) % max;
    this.counts[w]--;
    this.turn = 1 - w;
    this.steps++;

    // Instruction register: copied before operands are evaluated.
    const iop = op[pc];
    const imod = mod[pc];
    const iam = am[pc];
    const ibm = bm[pc];
    const ia = a[pc];
    const ib = b[pc];
    const me = w + 1;

    // A operand
    let pa = pc;
    let post = -1;
    if (iam !== IMMEDIATE) {
      pa = (pc + ia) % n;
      if (iam !== DIRECT) {
        const field = iam & 1 ? b : a;
        const via = pa;
        if (iam === PRE_DECREMENT_A || iam === PRE_DECREMENT_B) { field[via] = (field[via] + n - 1) % n; owner[via] = me; }
        pa = (via + field[via]) % n;
        if (iam === POST_INCREMENT_A || iam === POST_INCREMENT_B) post = via;
      }
    }
    const aop = op[pa], amod = mod[pa], aam = am[pa], abm = bm[pa], aa = a[pa], ab = b[pa];
    if (post >= 0) {
      const field = iam & 1 ? b : a;
      field[post] = (field[post] + 1) % n;
      owner[post] = me;
    }

    // B operand
    let pb = pc;
    post = -1;
    if (ibm !== IMMEDIATE) {
      pb = (pc + ib) % n;
      if (ibm !== DIRECT) {
        const field = ibm & 1 ? b : a;
        const via = pb;
        if (ibm === PRE_DECREMENT_A || ibm === PRE_DECREMENT_B) { field[via] = (field[via] + n - 1) % n; owner[via] = me; }
        pb = (via + field[via]) % n;
        if (ibm === POST_INCREMENT_A || ibm === POST_INCREMENT_B) post = via;
      }
    }
    const bop = op[pb], bmod = mod[pb], bam = am[pb], bbm = bm[pb];
    // Immediate B uses the instruction register, not the cell the A operand may just have
    // changed. The ICWS'94 text differs here; this follows pMARS.
    const ba = ibm === IMMEDIATE ? ia : a[pb];
    const bb = ibm === IMMEDIATE ? ib : b[pb];
    if (post >= 0) {
      const field = ibm & 1 ? b : a;
      field[post] = (field[post] + 1) % n;
      owner[post] = me;
    }

    let next = (pc + 1) % n;
    let alive = true;

    switch (iop) {
      case DAT:
        alive = false;
        break;
      case MOV:
        switch (imod) {
          case mA: a[pb] = aa; break;
          case mB: b[pb] = ab; break;
          case mAB: b[pb] = aa; break;
          case mBA: a[pb] = ab; break;
          case mF: a[pb] = aa; b[pb] = ab; break;
          case mX: b[pb] = aa; a[pb] = ab; break;
          case mI: op[pb] = aop; mod[pb] = amod; am[pb] = aam; bm[pb] = abm; a[pb] = aa; b[pb] = ab; break;
        }
        owner[pb] = me;
        break;
      case ADD: case SUB: case MUL: case DIV: case MOD: {
        // Which source value goes into the A- and B-field of the target (-1: untouched)
        let toA = -1;
        let toB = -1;
        switch (imod) {
          case mA: toA = aa; break;
          case mB: toB = ab; break;
          case mAB: toB = aa; break;
          case mBA: toA = ab; break;
          case mX: toA = ab; toB = aa; break;
          default: toA = aa; toB = ab; // F and I
        }
        if (toA >= 0) {
          if (toA === 0 && (iop === DIV || iop === MOD)) alive = false;
          else { a[pb] = arithmetic(iop, ba, toA, n); owner[pb] = me; }
        }
        if (toB >= 0) {
          if (toB === 0 && (iop === DIV || iop === MOD)) alive = false;
          else { b[pb] = arithmetic(iop, bb, toB, n); owner[pb] = me; }
        }
        break;
      }
      case JMP:
        next = pa;
        break;
      case JMZ:
        if (isZero(imod, ba, bb)) next = pa;
        break;
      case JMN:
        if (!isZero(imod, ba, bb)) next = pa;
        break;
      case DJN: {
        let da = ba;
        let db = bb;
        const useA = imod === mA || imod === mBA || imod >= mF;
        const useB = imod === mB || imod === mAB || imod >= mF;
        if (useA) { da = (ba + n - 1) % n; a[pb] = (a[pb] + n - 1) % n; }
        if (useB) { db = (bb + n - 1) % n; b[pb] = (b[pb] + n - 1) % n; }
        owner[pb] = me;
        if (!isZero(imod, da, db)) next = pa;
        break;
      }
      case SEQ: case SNE: {
        let equal;
        switch (imod) {
          case mA: equal = aa === ba; break;
          case mB: equal = ab === bb; break;
          case mAB: equal = aa === bb; break;
          case mBA: equal = ab === ba; break;
          case mF: equal = aa === ba && ab === bb; break;
          case mX: equal = aa === bb && ab === ba; break;
          default: equal = aop === bop && amod === bmod && aam === bam && abm === bbm && aa === ba && ab === bb;
        }
        if (equal === (iop === SEQ)) next = (pc + 2) % n;
        break;
      }
      case SLT: {
        let less;
        switch (imod) {
          case mA: less = aa < ba; break;
          case mB: less = ab < bb; break;
          case mAB: less = aa < bb; break;
          case mBA: less = ab < ba; break;
          case mX: less = aa < bb && ab < ba; break;
          default: less = aa < ba && ab < bb;
        }
        if (less) next = (pc + 2) % n;
        break;
      }
      case SPL:
        this.enqueue(w, next);
        next = pa;
        break;
      default: // NOP
    }

    if (alive) this.enqueue(w, next);
    return pc;
  }

  enqueue(w, address) {
    const max = this.rules.maxProcesses;
    if (this.counts[w] >= max) return;
    this.queues[w][(this.heads[w] + this.counts[w]) % max] = address;
    this.counts[w]++;
  }
}

function arithmetic(op, target, source, n) {
  switch (op) {
    case ADD: return (target + source) % n;
    case SUB: return (target - source + n) % n;
    case MUL: return (target * source) % n;
    case DIV: return Math.trunc(target / source);
    default: return target % source;
  }
}

function isZero(modifier, a, b) {
  if (modifier === mA || modifier === mBA) return a === 0;
  if (modifier === mB || modifier === mAB) return b === 0;
  return a === 0 && b === 0;
}

// Plays every legal separation with both move orders. No randomness, no seed.
export function playMatch(first, second, rules = RULES) {
  const mars = new Mars(rules);
  const result = { wins: 0, losses: 0, ties: 0, rounds: 0, samples: {} };
  for (let separation = rules.minDistance; separation <= rules.coreSize - rules.minDistance; separation++) {
    for (let starter = 0; starter < 2; starter++) {
      mars.load([first, second], separation, starter);
      const winner = mars.run();
      const key = winner === 0 ? 'wins' : winner === 1 ? 'losses' : 'ties';
      result[key]++;
      result.rounds++;
      // Keep the longest decided round of each kind as the replay to show.
      const best = result.samples[key];
      if (!best || mars.steps > best.steps) result.samples[key] = { separation, starter, steps: mars.steps };
    }
  }
  return result;
}
