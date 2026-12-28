// Warrior names and sources are untrusted: only textContent, never innerHTML.
import { assemble } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { Mars } from '../src/mars.js';

const $ = (id) => document.getElementById(id);
const COLUMNS = 32;
const CELL = 640 / COLUMNS;
const COLORS = ['#23262b', '#2f6fd6', '#d9660a'];
const ACTIVE = ['', '#d6e6ff', '#ffe9c9'];
const SPEEDS = [1, 2, 4, 8, 16, 32, 64, 160, 400, 1000]; // instructions per frame

const data = await fetch('data/results.json').then((response) => {
  if (!response.ok) throw new Error(`results.json: HTTP ${response.status}`);
  return response.json();
}).catch((error) => {
  $('status').textContent = `Could not load the results (${error.message}).`;
  throw error;
});
const byId = new Map(data.warriors.map((w) => [w.id, { ...w, program: assemble(w.source) }]));
const mars = new Mars();
const context = $('core').getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let state;
let playing = !reducedMotion;

function element(tag, text, props = {}) {
  return Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, props);
}

function findMatch(a, b) {
  const match = data.matches.find((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a));
  if (!match) return null;
  if (match.a === a) return match;
  // Same match seen from the other side: swap results and mirror the start position.
  const flip = (s) => s && { separation: RULES.coreSize - s.separation, starter: 1 - s.starter, steps: s.steps };
  const { wins, losses, ties } = match.samples;
  return { ...match, wins: match.losses, losses: match.wins, samples: { wins: flip(losses), losses: flip(wins), ties: flip(ties) } };
}

// Default replay: a round that shows the more frequent decided outcome.
// With equally many wins and losses it shows a win of the first program.
function defaultRound(a, b) {
  const match = findMatch(a, b);
  const sample = match && (match.wins >= match.losses ? match.samples.wins ?? match.samples.losses : match.samples.losses ?? match.samples.wins);
  return sample ?? match?.samples.ties ?? { separation: 512, starter: 0 };
}

function open(a, b, round = defaultRound(a, b)) {
  state = { a, b, d: round.separation, s: round.starter };
  history.replaceState(null, '', `#${new URLSearchParams(state)}`);
  $('pick-a').value = a;
  $('pick-b').value = b;
  $('distance').value = state.d;
  $('starter').value = state.s;
  for (const [side, id] of [['a', a], ['b', b]]) {
    const w = byId.get(id);
    $(`info-${side}`).textContent = `${w.author}. ${w.strategy}`;
  }
  const match = findMatch(a, b);
  const percent = (n) => `${((100 * n) / match.rounds).toFixed(1)}%`;
  $('match').textContent = match
    ? `Over all ${match.rounds} rounds: ${byId.get(a).name} wins ${percent(match.wins)}, ties ${percent(match.ties)}, ${byId.get(b).name} wins ${percent(match.losses)}.`
    : 'A program against itself is not part of the tournament.';
  restart();
}

function restart() {
  mars.load([byId.get(state.a).program, byId.get(state.b).program], state.d, state.s);
  setPlaying(!reducedMotion);
  draw();
}

function setPlaying(value) {
  playing = value;
  $('play').textContent = playing ? 'Pause' : 'Play';
}

function draw() {
  for (let i = 0; i < RULES.coreSize; i++) paint(i, COLORS[mars.owner[i]]);
  for (const w of [0, 1]) for (const address of mars.processes(w)) paint(address, ACTIVE[w + 1]);
  const names = [state.a, state.b].map((id) => byId.get(id).name);
  $('status').textContent = !mars.done ? `Step ${mars.steps}` : mars.winner < 0 ? `Tie after ${mars.steps} steps` : `${names[mars.winner]} wins after ${mars.steps} steps`;
  $('counts').textContent = `Processes: blue ${mars.counts[0]}, orange ${mars.counts[1]}`;
}

function paint(i, color) {
  context.fillStyle = color;
  context.fillRect((i % COLUMNS) * CELL + 1, Math.floor(i / COLUMNS) * CELL + 1, CELL - 2, CELL - 2);
}

function advance(steps) {
  for (let i = 0; i < steps && !mars.done; i++) mars.step();
  if (mars.done) setPlaying(false);
  draw();
}

function frame() {
  if (playing) advance(SPEEDS[$('speed').value]);
  requestAnimationFrame(frame);
}

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const [a, b] = [params.get('a'), params.get('b')];
  if (!byId.has(a) || !byId.has(b)) return false;
  const separation = Number(params.get('d'));
  const valid = params.has('d') && Number.isInteger(separation) && separation >= RULES.minDistance && separation <= RULES.coreSize - RULES.minDistance;
  open(a, b, valid ? { separation, starter: params.get('s') === '1' ? 1 : 0 } : undefined);
  return true;
}

function fillTable(table, headings, rows) {
  const head = element('tr');
  head.append(...headings.map((heading) => element('th', heading, { scope: 'col' })));
  const body = element('tbody');
  for (const cells of rows) {
    const row = element('tr');
    row.append(...cells.map((content) => {
      const cell = element('td');
      cell.append(content);
      return cell;
    }));
    body.append(row);
  }
  const thead = element('thead');
  thead.append(head);
  table.replaceChildren(thead, body);
}

const share = (n, total) => `${((100 * n) / total).toFixed(1)}%`;
// A model without fights against other models has no score yet.
const scoreCells = (row) => !row.rounds ? ['–', '–', '–', '–'] : [row.average.toFixed(2), share(row.wins, row.rounds), share(row.ties, row.rounds), share(row.losses, row.rounds)];
fillTable($('models'), ['Model', 'Points', 'Win', 'Tie', 'Loss'], data.models.map((row) => [row.author, ...scoreCells(row)]));
fillTable($('table'), ['Program', 'Model', 'Points', 'Win', 'Tie', 'Loss'], data.table.map((row) => [byId.get(row.id).name, byId.get(row.id).author, ...scoreCells(row)]));
const order = data.table.map((row) => row.id);
fillTable($('matrix'), ['', ...order.map((id) => byId.get(id).name)], order.map((a) => [byId.get(a).name, ...order.map((b) => {
  if (a === b) return '–';
  const match = findMatch(a, b);
  const button = element('button', share(match.wins, match.rounds), { type: 'button', title: `Watch ${byId.get(a).name} vs ${byId.get(b).name}` });
  button.addEventListener('click', () => { open(a, b); $('core').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' }); });
  return button;
})]));
for (const id of order) {
  const w = byId.get(id);
  const details = element('details');
  details.append(element('summary', `${w.name} (${w.author}, ${w.length} instructions)`), element('pre', w.source));
  $('sources').append(details);
  for (const pick of ['pick-a', 'pick-b']) $(pick).append(element('option', `${w.name} (${w.author})`, { value: id }));
}
if (data.warriors.every((w) => w.author === 'reference')) {
  $('notice').textContent = 'Preview with classic reference programs. No AI model has competed yet.';
  $('notice').hidden = false;
}

for (const id of ['pick-a', 'pick-b']) $(id).addEventListener('change', () => open($('pick-a').value, $('pick-b').value));
$('distance').addEventListener('change', () => {
  const wanted = Math.round(Number($('distance').value)) || RULES.minDistance;
  open(state.a, state.b, { separation: Math.min(RULES.coreSize - RULES.minDistance, Math.max(RULES.minDistance, wanted)), starter: state.s });
});
$('starter').addEventListener('change', () => open(state.a, state.b, { separation: state.d, starter: Number($('starter').value) }));
$('play').addEventListener('click', () => {
  const start = !playing;
  if (mars.done) restart();
  setPlaying(start);
});
$('step').addEventListener('click', () => { setPlaying(false); advance(1); });
$('restart').addEventListener('click', restart);
$('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('share').textContent = 'Copied';
  } catch {
    $('share').textContent = 'Copy the address bar';
  }
  setTimeout(() => { $('share').textContent = 'Copy link'; }, 1500);
});
addEventListener('hashchange', readHash);
if (!readHash()) open(order[0], order[1]);
requestAnimationFrame(frame);
