import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble } from '../src/assembler.js';
import { Mars } from '../src/mars.js';
import { clampSeparation, defaultRound, findMatch, indexMatches, parseLink } from '../web/replay.js';

const round = (separation, starter, steps) => ({ separation, starter, steps });
const MATCH = { a: 'x', b: 'y', wins: 5, losses: 2, ties: 1, rounds: 8, samples: { wins: round(100, 0, 7), losses: round(200, 1, 8), ties: round(300, 0, 9) } };

test('a match can be read from both sides', () => {
  const index = indexMatches([MATCH]);
  assert.equal(findMatch(index, 'x', 'y'), MATCH);
  assert.deepEqual(findMatch(index, 'y', 'x'), {
    a: 'y', b: 'x', wins: 2, losses: 5, ties: 1, rounds: 8,
    samples: { wins: round(824, 0, 8), losses: round(924, 1, 7), ties: round(724, 1, 9) },
  });
  assert.equal(findMatch(index, 'x', 'x'), null);
  assert.equal(findMatch(index, 'x', 'z'), null);
});

test('missing samples stay missing when a match is mirrored', () => {
  const index = indexMatches([{ ...MATCH, losses: 0, ties: 0, samples: { wins: round(100, 0, 7) } }]);
  assert.deepEqual(findMatch(index, 'y', 'x').samples, { wins: undefined, losses: round(924, 1, 7), ties: undefined });
});

test('stored samples end as promised from both sides', () => {
  const { warriors, matches } = JSON.parse(readFileSync(new URL('../data/results.json', import.meta.url), 'utf8'));
  const programs = new Map(warriors.map((w) => [w.id, assemble(w.source)]));
  const index = indexMatches(matches);
  const winners = { wins: 0, losses: 1, ties: -1 };
  const mars = new Mars();
  for (const { a, b } of matches) {
    for (const [first, second] of [[a, b], [b, a]]) {
      for (const [kind, sample] of Object.entries(findMatch(index, first, second).samples)) {
        if (!sample) continue;
        mars.load([programs.get(first), programs.get(second)], sample.separation, sample.starter);
        assert.equal(mars.run(), winners[kind], `${first} vs ${second}: ${kind}`);
        assert.equal(mars.steps, sample.steps);
      }
    }
  }
});

test('the default round shows the more frequent decided outcome', () => {
  const { samples } = MATCH;
  assert.equal(defaultRound(MATCH), samples.wins);
  assert.equal(defaultRound({ ...MATCH, losses: 6 }), samples.losses);
  assert.equal(defaultRound({ ...MATCH, losses: 5 }), samples.wins);
  assert.equal(defaultRound({ wins: 0, losses: 0, samples: { ties: samples.ties } }), samples.ties);
  assert.deepEqual(defaultRound(null), { separation: 512, starter: 0 });
});

test('links are validated', () => {
  assert.deepEqual(parseLink('l=arena&a=x&b=y&d=832&s=1'), { league: 'arena', a: 'x', b: 'y', round: { separation: 832, starter: 1 } });
  assert.deepEqual(parseLink(''), { league: 'models', a: null, b: null, round: undefined });
  assert.equal(parseLink('l=other').league, 'models');
  assert.equal(parseLink('d=100&s=7').round.starter, 0);
  for (const d of ['32', '992']) assert.equal(parseLink(`d=${d}`).round.separation, Number(d));
  for (const d of ['', '31', '993', '100.5', 'x', '-100']) assert.equal(parseLink(`d=${d}`).round, undefined, d);
});

test('a typed distance is rounded and kept in range', () => {
  const cases = { '': 32, abc: 32, 5: 32, 100.6: 101, 5000: 992, '-3': 32 };
  for (const [typed, expected] of Object.entries(cases)) assert.equal(clampSeparation(typed), expected, typed);
});
