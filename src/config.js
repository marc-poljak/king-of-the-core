// Single source of truth for the rules. Used by CLI, tests and browser.
export const RULES = Object.freeze({
  coreSize: 1024,
  maxLength: 32,
  maxProcesses: 64,
  maxCycles: 10240, // per warrior
  minDistance: 32, // equals maxLength, so warriors never overlap at load time
  maxSourceBytes: 4096,
});
