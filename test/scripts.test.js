import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble } from '../src/assembler.js';
import { Mars } from '../src/mars.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const node = (script, ...args) => spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], { cwd: root, encoding: 'utf8' });

function tempDir(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kotc-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

function warriors(t, authors) {
  const dir = tempDir(t);
  writeFileSync(path.join(dir, 'one.red'), ';name One\n;author Somebody Else\nJMP 0\n');
  writeFileSync(path.join(dir, 'two.red'), ';name Two\n;author Another Name\nDAT 0\n');
  writeFileSync(path.join(dir, 'authors.json'), JSON.stringify(authors));
  return dir;
}

function tournament(dir) {
  const output = path.join(dir, 'results.json');
  const { status, stderr } = node('tournament.js', dir, output);
  assert.equal(status, 0, stderr);
  return JSON.parse(readFileSync(output, 'utf8'));
}

test('authors.json decides the scoring, not the ;author line', (t) => {
  const same = tournament(warriors(t, { one: 'Model A', two: 'Model A' }));
  assert.deepEqual(same.models, [{ author: 'Model A', wins: 0, ties: 0, losses: 0, rounds: 0, average: 0 }]);
  assert.equal(same.table[0].rounds, 1922); // the program table still counts the fight

  const different = tournament(warriors(t, { one: 'Model A', two: 'Model B' }));
  assert.deepEqual(different.models.map((row) => [row.author, row.average]), [['Model A', 3], ['Model B', 0]]);
});

test('authors.json and the warrior files must match', (t) => {
  const output = path.join(tempDir(t), 'out.json');
  assert.match(node('tournament.js', warriors(t, { one: 'Model A' }), output).stderr, /two\.red has no entry/);
  assert.match(node('tournament.js', warriors(t, { one: 'A', two: 'B', three: 'C' }), output).stderr, /three\.red does not exist/);
});

test('the arena adds submissions without touching the model comparison', (t) => {
  const base = warriors(t, { one: 'Model A', two: 'Model B' });
  const before = tournament(base);
  const arena = tempDir(t);
  const output = path.join(arena, 'arena.json');
  const play = () => node('tournament.js', '--arena', base, arena, output);
  writeFileSync(path.join(arena, 'authors.json'), '{}');
  assert.equal(play().status, 0); // works before the first submission

  writeFileSync(path.join(arena, 'three.red'), ';name Three\nJMP 0\n');
  writeFileSync(path.join(arena, 'authors.json'), '{ "three": "Model A" }');
  const { status, stderr } = play();
  assert.equal(status, 0, stderr);
  const result = JSON.parse(readFileSync(output, 'utf8'));
  assert.deepEqual(result.warriors.map((w) => [w.id, w.submitted]), [['one', false], ['two', false], ['three', true]]);
  assert.ok(result.table.every((row) => row.rounds === 2 * 1922));
  assert.equal(result.models, undefined);
  assert.deepEqual(tournament(base), before);

  writeFileSync(path.join(arena, 'one.red'), 'JMP 0\n');
  writeFileSync(path.join(arena, 'authors.json'), '{ "one": "X", "three": "Model A" }');
  assert.match(play().stderr, /one\.red exists in both/);
});

test('an error in the arena leaves both result files untouched', (t) => {
  const dir = tempDir(t);
  cpSync(warriors(t, { one: 'Model A', two: 'Model B' }), path.join(dir, 'warriors'), { recursive: true });
  for (const folder of ['arena', 'data']) mkdirSync(path.join(dir, folder));
  const run = () => spawnSync(process.execPath, [path.join(root, 'scripts/tournament.js')], { cwd: dir, encoding: 'utf8' });

  writeFileSync(path.join(dir, 'arena/authors.json'), '{ "missing": "X" }');
  const broken = run();
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /missing\.red does not exist/);
  assert.deepEqual(readdirSync(path.join(dir, 'data')), []);

  writeFileSync(path.join(dir, 'arena/authors.json'), '{}');
  assert.equal(run().status, 0);
  assert.deepEqual(readdirSync(path.join(dir, 'data')).sort(), ['arena.json', 'results.json']);
});

test('check.js plays against the model comparison and the arena by default', () => {
  const count = (dir) => readdirSync(path.join(root, dir)).filter((file) => file.endsWith('.red')).length;
  const { stdout } = node('check.js', 'test/fixtures/imp.red');
  assert.equal([...stdout.matchAll(/^vs /gm)].length, count('warriors') + count('arena'));
});

test('a missing, broken or inconsistent authors.json gives a clear message', (t) => {
  const fails = (content, message) => {
    const dir = warriors(t, {});
    const file = path.join(dir, 'authors.json');
    if (content === null) rmSync(file);
    else writeFileSync(file, content);
    const { status, stderr } = node('check.js', path.join(dir, 'one.red'), dir);
    assert.equal(status, 1);
    assert.match(stderr, message);
  };
  fails(null, /^Error: .*authors\.json is missing$/m);
  fails('{ "one": ', /^Error: cannot read .*authors\.json/m);
  fails('[]', /must contain one object/);
  for (const author of ['', ' ', 'Model A ', 7, null]) fails(JSON.stringify({ one: author, two: 'B' }), /author of "one" must be text/);
  fails(JSON.stringify({ one: 'Model A', two: 'model-a' }), /look like the same model/);
  assert.equal(tournament(warriors(t, { one: 'M3.1', two: 'M31' })).models.length, 2); // versions stay distinct

  // Never guesses the output file, never takes an option for a folder.
  for (const args of [['warriors'], ['--arena'], ['--arena', 'x'], ['--arena', 'x', 'y'], ['--help', 'x']]) {
    assert.match(node('tournament.js', ...args).stderr, /^Error: usage/, args.join(' '));
  }
  const empty = node('tournament.js', tempDir(t), path.join(tempDir(t), 'out.json'));
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /^Error: .*authors\.json is missing\n$/);
});

test('the round linked in the README ends as described', () => {
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const link = new URLSearchParams(readme.match(/\/#(a=[^)]+)\)/)[1]);
  const program = (key) => assemble(readFileSync(path.join(root, 'warriors', `${link.get(key)}.red`), 'utf8'));
  const mars = new Mars();
  mars.load([program('a'), program('b')], Number(link.get('d')), Number(link.get('s')));
  assert.equal(mars.run(), 0);
  assert.match(readme, new RegExp(`after ${mars.steps} steps`));
});

test('check.js calls only the checked program invalid', (t) => {
  const file = path.join(tempDir(t), 'broken.red');
  writeFileSync(file, 'MOV');
  const invalid = node('check.js', file);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /^Invalid: line 1: MOV needs an operand$/m);
  const missing = node('check.js', `${file}.gone`);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /^Error: ENOENT/);
});

test('compare-pmars.js rejects bad numbers and seeds that break the generator', () => {
  const compare = (args) => spawnSync(process.execPath, [path.join(root, 'scripts/compare-pmars.js'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, PMARS: path.join(root, 'no-such-pmars') } });
  // 2147483647 is the modulus: this seed and its multiples would only produce zeros.
  for (const args of [['ten'], ['1.5'], [''], ['10', '0'], ['10', '2147483647'], ['10', '4294967294'], ['10', '1', '-5']]) {
    const { status, stderr } = compare(args);
    assert.equal(status, 1, args.join(' '));
    assert.match(stderr, /must be a whole number/, args.join(' '));
  }
  // The largest seed is accepted: the script gets as far as starting pMARS.
  assert.match(compare(['0', '2147483646', '0']).stderr, /ENOENT/);
});

test('check.js skips the checked file itself', () => {
  const { stdout } = node('check.js', 'test/fixtures/dwarf.red', 'test/fixtures');
  assert.deepEqual([...stdout.matchAll(/^vs (\w+)/gm)].map((match) => match[1]), ['Imp', 'Mice']);
});

test('import.py rejects unsafe names and never overwrites', (t) => {
  const dir = tempDir(t);
  for (const folder of ['scripts', 'warriors', 'provenance']) mkdirSync(path.join(dir, folder));
  cpSync(path.join(root, 'scripts/import.py'), path.join(dir, 'scripts/import.py'));
  const run = (slug, names) => spawnSync('python3', [path.join(dir, 'scripts/import.py'), slug, 'note'], {
    encoding: 'utf8', input: names.map((name) => `\`\`\`\n;name ${name}\nJMP 0\n\`\`\``).join('\n'),
  });
  const saved = () => [...readdirSync(path.join(dir, 'warriors')), ...readdirSync(path.join(dir, 'provenance'))];

  for (const slug of ['../evil', 'a/b', '', 'A', '-a']) assert.equal(run(slug, ['X', 'Y']).status, 1, slug);
  assert.match(run('model', ['X', 'x!']).stderr, /both programs/);
  assert.deepEqual(saved(), []);
  assert.ok(!existsSync(path.join(dir, 'evil.md')));

  assert.equal(run('model', ['X', 'Y']).status, 0);
  assert.deepEqual(saved(), ['model-x.red', 'model-y.red', 'model.md']);
  assert.match(run('model', ['Z', 'Y']).stderr, /already exists/);
  assert.deepEqual(saved(), ['model-x.red', 'model-y.red', 'model.md']);
});
