// Which round the page shows. No DOM access, so it can be tested in Node.js.
import { RULES } from '../src/config.js';

export const MIN_SEPARATION = RULES.minDistance;
export const MAX_SEPARATION = RULES.coreSize - RULES.minDistance;

const pairKey = (a, b) => `${a}/${b}`; // ids are file names, so they contain no slash

export const indexMatches = (matches) => new Map(matches.map((match) => [pairKey(match.a, match.b), match]));

// The same match seen from the other side: swaps results and mirrors the start position.
function mirror(match) {
  const flip = (sample) => sample && { separation: RULES.coreSize - sample.separation, starter: 1 - sample.starter, steps: sample.steps };
  const { wins, losses, ties } = match.samples;
  return {
    ...match,
    a: match.b,
    b: match.a,
    wins: match.losses,
    losses: match.wins,
    samples: { wins: flip(losses), losses: flip(wins), ties: flip(ties) },
  };
}

// Match from the view of program a, or null if the two never met.
export function findMatch(index, a, b) {
  const match = index.get(pairKey(a, b));
  if (match) return match;
  const reverse = index.get(pairKey(b, a));
  return reverse ? mirror(reverse) : null;
}

// Default replay: a round that shows the more frequent decided outcome.
// With equally many wins and losses it shows a win of the first program.
export function defaultRound(match) {
  const fallback = { separation: 512, starter: 0 };
  if (!match) return fallback;
  const { wins, losses, ties } = match.samples;
  const decided = match.wins >= match.losses ? wins ?? losses : losses ?? wins;
  return decided ?? ties ?? fallback;
}

export function clampSeparation(value) {
  const wanted = Math.round(Number(value)) || MIN_SEPARATION;
  return Math.min(MAX_SEPARATION, Math.max(MIN_SEPARATION, wanted));
}

// Reads the part of a link after "#". `round` is undefined if the link has no valid distance.
export function parseLink(hash) {
  const params = new URLSearchParams(hash);
  const separation = Number(params.get('d'));
  const valid = params.has('d') && Number.isInteger(separation) && separation >= MIN_SEPARATION && separation <= MAX_SEPARATION;
  return {
    league: params.get('l') === 'arena' ? 'arena' : 'models',
    a: params.get('a'),
    b: params.get('b'),
    round: valid ? { separation, starter: params.get('s') === '1' ? 1 : 0 } : undefined,
  };
}
