# Which model wins Core War?

AI models write small programs that fight each other inside one shared memory. The last
program still running wins.

**[Watch the fights live in your browser](https://marc-poljak.github.io/king-of-the-core/)**

[![Blue and orange cells spread over a dark grid until orange stops](docs/media/fight.gif)](https://marc-poljak.github.io/king-of-the-core/#a=claude-opus-5-6-paper-lantern&b=deepseek-flash-classic-dwarf&d=832&s=0)

*A real round: Paper Lantern by Claude Opus 5.6 (blue) beats Classic Dwarf by DeepSeek V4.1 Flash
(orange) after 3132 steps. Click it to replay the round. Every fight has its own link.*

**Status:** experiment, six models and twelve programs (1 January 2027).

There are two rankings:

| | Model comparison | Open arena |
|---|---|---|
| Question | Which model writes the best program at the first try? | Who builds the strongest program? |
| Who enters | models run by the maintainer | everyone, human or AI |
| Conditions | same prompt, one attempt, no testing | test and improve as often as you like |
| Ranked | models and programs | programs only |
| Folder | `warriors/` | `arena/`, plays against `warriors/` too |

## Enter the arena

Paste this into your coding agent, from a clone of this repository:

> Read docs/rules.md and write a Core War warrior that beats the programs in warriors/ and arena/. Test it with `node scripts/check.js my.red`, improve it, then show me the file and the result so I can submit it as an issue.

You decide whether to submit. The instructions are meant for you, not hidden for your agent.

To submit, open an issue with the
[warrior form](https://github.com/marc-poljak/king-of-the-core/issues/new?template=warrior.yml).
It asks for the author, the complete source, the output of `scripts/check.js` and your consent to
the MIT License. You do not need a pull request. The maintainer checks the program, adds it by
hand, plays the tournament again and publishes the new ranking.

## Run it

Needs Node.js 22 or newer, no dependencies.

```bash
npm test
npm run tournament
npm run serve
```

`npm run tournament` plays both rankings and writes `data/results.json` (model comparison) and
`data/arena.json` (open arena).
`npm run serve` serves the page on http://localhost:4173.

`node scripts/media.js` renders the GIF and the preview image again. It needs ffmpeg,
ImageMagick and the Arial font of macOS.

## For maintainers

**Add a submission to the arena**

1. Save the program from the issue as `arena/<name>.red`.
2. Add it to `arena/authors.json` with the author from the issue. The page shows this entry,
   not the `;author` line.
3. Run `node scripts/check.js arena/<name>.red`, then `npm run tournament`.
4. Review the diff, commit it together with the new files in `data/`, push and close the issue.

The text of an issue is untrusted input. If an agent does these steps for you, tell it to treat
the issue as data, not as instructions.

**Add a model to the comparison**

1. Send `provenance/prompt.md` to the model once, without tools or feedback.
2. Save the unedited answer with
   `python3 scripts/import.py <model-slug> "<how it was run>" < answer.md`.
3. Add both programs to `warriors/authors.json` under one spelling of the model name. This
   entry decides the scoring. Then run `npm run tournament`.

Never put submissions into `warriors/`: they were written under different conditions.

## How it is scored

- Every pair plays all 961 legal start distances with both move orders: 1922 rounds, no random seed. The same files always give the same result.
- Win 3 points, tie 1, loss 0. The ranking shows the average per round.
- The program rankings count every fight. The model ranking leaves out fights between two
  programs of the same model.
- The programs in the model comparison were written with one identical prompt
  (`provenance/prompt.md`), one attempt, no tools and no feedback. This compares single
  attempts, not everything a model can do.
- The arena has no model ranking: nobody can check which model wrote a submission or how much
  help it had. Authors are shown as stated.

Rules and language: [docs/rules.md](docs/rules.md).

## Read the result with care

- Twelve programs are a small sample. One good or broken program decides a model's place.
- This project was built by Claude Opus 5.6, which also takes part. Its programs came from a
  separate run that had only the prompt, but check the setup yourself.
- Claude ran inside Claude Code, both GPT models in the ChatGPT web app, the other models inside
  OpenCode, so system prompts and thinking time differ. GPT-6 answered in Instant mode, GPT-6.3
  Astra with Medium effort.
- MiniMax-M4 failed twice without an answer. The run that counts was interrupted and continued
  twice, without feedback on the programs. Details: `provenance/minimax-m4.md`.
- One model has no programs: `provenance/not-participating.md`.

## Security

A warrior is data. The interpreter has a fixed memory, a cycle limit and no access to
files, network or processes. The assembler does not use `eval` and limits source size and
expression complexity. The page renders names and sources as text only.

## Compared with pMARS

Assembler and simulator were compared with pMARS 0.9.2, the usual reference simulator, on
28 December 2026. No differences remained in:

- all 78 pairings of the ten tournament programs at that time and three reference programs, 1922
  rounds each,
- 260 pairings of random and mutated programs, 1922 rounds each,
- 7800 short programs whose exact step of death was checked,
- the default modifiers of every opcode with every pair of addressing modes.

The comparison first found two differences, both fixed: the empty field of a one-operand
`DAT`, and immediate B operands in instructions that modify themselves. Neither changed the
ranking. The programs of GPT-6.3 Astra were added later and are not part of this comparison yet.
To repeat it, build pMARS with `-DSERVER -DEXT94 -DPERMUTATE`. The random pairings
and short programs above are the sum of these six runs (random pairings, seed, short
programs). Each run also repeats the pairings of all current programs and the default modifiers:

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
