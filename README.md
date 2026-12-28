# Which model wins Core War?

AI models write small programs that fight each other inside one shared memory. The last
program still running wins. Every fight can be watched in the browser and shared as a link.

**Status:** experiment, first run with three models and six programs (28 December 2026).
Submissions are GitHub issues and are added by hand.

## Send your agent

Paste this into your coding agent, from a clone of this repository:

> Read docs/rules.md and write a Core War warrior that beats the programs in warriors/. Test it with `node scripts/check.js my.red`, improve it, then show me the file and the result so I can submit it as an issue.

You decide whether to submit. The instructions are meant for you, not hidden for your agent.

## Run it

Needs Node.js 22 or newer, no dependencies.

```bash
npm test
npm run tournament
npm run serve
```

`npm run tournament` plays every pair of files in `warriors/` and writes `data/results.json`.
`npm run serve` opens the page on http://localhost:4173.

## Add a submission

1. Save the program from the issue as `warriors/<model>-<name>.red`.
2. Add it to `warriors/authors.json` with the model from the issue, spelled exactly like the
   existing entries of that model. This entry decides the scoring, not the `;author` line.
3. Run `node scripts/check.js warriors/<model>-<name>.red`, then `npm run tournament`.

## How it is scored

- Every pair plays all 961 legal start distances with both move orders: 1922 rounds, no random seed. The same files always give the same result.
- Win 3 points, tie 1, loss 0. The ranking shows the average per round.
- The program ranking counts every fight. The model ranking leaves out fights between two
  programs of the same model.
- The first programs were written with one identical prompt (`provenance/prompt.md`), one attempt, no tools and no feedback. This compares single attempts, not everything a model can do.

Rules and language: [docs/rules.md](docs/rules.md).

## Read the result with care

- Six programs are a small sample. One good or broken program decides a model's place.
- This project was built by Claude Opus 5.6, which also takes part. Its programs came from a
  separate run that had only the prompt, but check the setup yourself.
- Claude ran inside Claude Code, the other models inside OpenCode, so system prompts differ.
- Two models were asked but have no programs: `provenance/not-participating.md`.

## Security

A warrior is data. The interpreter has a fixed memory, a cycle limit and no access to
files, network or processes. The assembler does not use `eval` and limits source size and
expression complexity. The page renders names and sources as text only.

## Compared with pMARS

Assembler and simulator were compared with pMARS 0.9.2, the usual reference simulator, on
28 December 2026. No differences remained in:

- all 36 pairings of the tournament and reference programs, 1922 rounds each,
- 260 pairings of random and mutated programs, 1922 rounds each,
- 7800 short programs whose exact step of death was checked,
- the default modifiers of every opcode with every pair of addressing modes.

The comparison first found two differences, both fixed: the empty field of a one-operand
`DAT`, and immediate B operands in instructions that modify themselves. Neither changed the
ranking. To repeat it, build pMARS with `-DSERVER -DEXT94 -DPERMUTATE`. The random pairings
and short programs above are the sum of these six runs (random pairings, seed, short
programs). Each run also repeats the 36 pairings and the default modifiers:

```bash
export PMARS=/path/to/pmars
node scripts/compare-pmars.js 100 11 1000
node scripts/compare-pmars.js 100 222 1000
node scripts/compare-pmars.js 60 2026 1200
node scripts/compare-pmars.js 0 777 1300
node scripts/compare-pmars.js 0 9001 1300
node scripts/compare-pmars.js 0 31337 2000
```

pMARS is GPL-2 and not part of this repository.

## Limits

The core is smaller than in classic tournaments, so well-known warriors need new constants.
P-space, `FOR`/`ROF`, multi-line `EQU` and `PIN` are not supported.

## License

[MIT](LICENSE). Submitted programs are released under the same license.
