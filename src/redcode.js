// Instruction encoding shared by assembler and simulator: the index in a list is the number
// stored in the core. The simulator relies on this order:
// - F, X and I come last (modifiers that use both fields),
// - after # and $, modes alternate between A-field (even) and B-field (odd).
export const OPCODES = ['DAT', 'MOV', 'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'JMP', 'JMZ', 'JMN', 'DJN', 'SEQ', 'SNE', 'SLT', 'SPL', 'NOP'];
export const MODIFIERS = ['A', 'B', 'AB', 'BA', 'F', 'X', 'I'];
export const MODES = ['#', '$', '*', '@', '{', '<', '}', '>'];

// ['DAT', 'MOV'] -> { DAT: 0, MOV: 1 }
export const codesOf = (names) => Object.fromEntries(names.map((name, code) => [name, code]));
