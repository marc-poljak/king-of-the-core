// Warrior names and sources are untrusted: only textContent, never innerHTML.
import { assemble } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { Mars } from '../src/mars.js';
import { clampSeparation, defaultRound, findMatch, indexMatches, MAX_SEPARATION, MIN_SEPARATION, parseLink } from './replay.js';
import { ACTIVE, COLORS, COLUMNS } from './theme.js';

const $ = (id) => document.getElementById(id);
const CELL = 640 / COLUMNS;
const SPEEDS = [1, 2, 4, 8, 16, 32, 64, 160, 400, 1000]; // instructions per frame

const LEAGUES = {
  models: {
    file: 'data/results.json',
    about: 'Every model got the same prompt and one attempt, without testing. Only programs from these controlled runs are in this ranking.',
  },
  arena: {
    file: 'data/arena.json',
    about: 'Anyone can enter, human or AI, and may test and improve as often as they like. The programs from the model comparison are the first opponents. Authors are shown as stated by the sender.',
  },
};

async function load({ file }) {
  const response = await fetch(file);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.json();
}
async function loadAll() {
  const keys = Object.keys(LEAGUES);
  try {
    const files = await Promise.all(keys.map((key) => load(LEAGUES[key])));
    return Object.fromEntries(keys.map((key, i) => [key, files[i]]));
  } catch (error) {
    $('result').textContent = `Could not load the results (${error.message}).`;
    throw error;
  }
}
const results = await loadAll();
let league; // 'models' or 'arena'
let data;
let byId;
let matchIndex;
const mars = new Mars();
const context = $('core').getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let state;
let playing = !reducedMotion;

function element(tag, text, props = {}) {
  return Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, props);
}

function open(a, b, round = defaultRound(findMatch(matchIndex, a, b))) {
  state = { a, b, d: round.separation, s: round.starter };
  history.replaceState(null, '', `#${new URLSearchParams(league === 'arena' ? { l: league, ...state } : state)}`);
  $('pick-a').value = a;
  $('pick-b').value = b;
  $('distance').value = state.d;
  $('starter').value = state.s;
  for (const [side, id] of [['a', a], ['b', b]]) {
    const w = byId.get(id);
    $(`info-${side}`).textContent = `${w.author}. ${w.strategy}`;
  }
  const match = findMatch(matchIndex, a, b);
  $('match').textContent = match
    ? `Over all ${match.rounds} rounds: ${byId.get(a).name} wins ${share(match.wins, match.rounds)}, ties ${share(match.ties, match.rounds)}, ${byId.get(b).name} wins ${share(match.losses, match.rounds)}.`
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

function resultText() {
  if (mars.winner < 0) return `Tie after ${mars.steps} steps`;
  const winner = [state.a, state.b][mars.winner];
  return `${byId.get(winner).name} wins after ${mars.steps} steps`;
}

function draw() {
  for (let i = 0; i < RULES.coreSize; i++) paint(i, COLORS[mars.owner[i]]);
  for (const w of [0, 1]) for (const address of mars.processes(w)) paint(address, ACTIVE[w + 1]);
  // Only #result is a live region. Screen readers would otherwise announce every frame.
  $('steps').textContent = mars.done ? '' : `Step ${mars.steps}`;
  $('result').textContent = mars.done ? resultText() : '';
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
  const link = parseLink(location.hash.slice(1));
  const changed = useLeague(link.league);
  if (byId.has(link.a) && byId.has(link.b)) open(link.a, link.b, link.round);
  else if (changed) openDefault();
}

const openDefault = () => open(data.table[0].id, data.table[1].id);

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

const label = (w) => `${w.name} (${w.author})`;

function noticeText() {
  if (data.warriors.every((w) => w.author === 'reference')) return 'Preview with classic reference programs. No AI model has competed yet.';
  if (league === 'arena' && !data.warriors.some((w) => w.submitted)) return 'No submissions yet. Be the first to beat these programs.';
  return '';
}

function renderHeader() {
  for (const key of Object.keys(LEAGUES)) $(`show-${key}`).setAttribute('aria-pressed', String(key === league));
  $('about').textContent = LEAGUES[league].about;
  const notice = noticeText();
  $('notice').textContent = notice;
  $('notice').hidden = !notice;
}

// The arena has no ranking by model.
function renderModelRanking() {
  $('model-ranking').hidden = !data.models;
  if (data.models) fillTable($('models'), ['Model', 'Points', 'Win', 'Tie', 'Loss'], data.models.map((row) => [row.author, ...scoreCells(row)]));
}

function renderProgramRanking() {
  const arena = league === 'arena';
  fillTable(
    $('table'),
    ['Program', arena ? 'Author' : 'Model', ...(arena ? ['Entry'] : []), 'Points', 'Win', 'Tie', 'Loss'],
    data.table.map((row) => {
      const w = byId.get(row.id);
      return [w.name, w.author, ...(arena ? [w.submitted ? 'submission' : 'model comparison'] : []), ...scoreCells(row)];
    }),
  );
}

function matchButton(a, b) {
  const match = findMatch(matchIndex, a, b);
  const button = element('button', share(match.wins, match.rounds), { type: 'button', title: `Watch ${byId.get(a).name} vs ${byId.get(b).name}` });
  button.addEventListener('click', () => {
    open(a, b);
    $('core').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  });
  return button;
}

function renderMatrix(order) {
  const name = (id) => byId.get(id).name;
  fillTable($('matrix'), ['', ...order.map(name)], order.map((a) => [name(a), ...order.map((b) => (a === b ? '–' : matchButton(a, b)))]));
}

function renderPickers(order) {
  for (const pick of ['pick-a', 'pick-b']) $(pick).replaceChildren(...order.map((id) => element('option', label(byId.get(id)), { value: id })));
}

function renderSources(order) {
  $('sources').replaceChildren(...order.map((id) => {
    const w = byId.get(id);
    const details = element('details');
    details.append(element('summary', `${w.name} (${w.author}, ${w.length} instructions)`), element('pre', w.source));
    return details;
  }));
}

// Shows one of the two rankings. Returns false if it is already on screen.
function useLeague(next) {
  if (next === league) return false;
  league = next;
  data = results[league];
  byId = new Map(data.warriors.map((w) => [w.id, { ...w, program: assemble(w.source) }]));
  matchIndex = indexMatches(data.matches);

  const order = data.table.map((row) => row.id);
  renderHeader();
  renderModelRanking();
  renderProgramRanking();
  renderMatrix(order);
  renderPickers(order);
  renderSources(order);
  return true;
}

for (const key of Object.keys(LEAGUES)) $(`show-${key}`).addEventListener('click', () => {
  if (!useLeague(key)) return;
  // Keep the fight on screen if both programs are also in the other ranking.
  if (byId.has(state.a) && byId.has(state.b)) open(state.a, state.b, { separation: state.d, starter: state.s });
  else openDefault();
});
for (const id of ['pick-a', 'pick-b']) $(id).addEventListener('change', () => open($('pick-a').value, $('pick-b').value));
$('distance').addEventListener('change', () => {
  open(state.a, state.b, { separation: clampSeparation($('distance').value), starter: state.s });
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
$('speed').max = SPEEDS.length - 1;
$('distance').min = MIN_SEPARATION;
$('distance').max = MAX_SEPARATION;
addEventListener('hashchange', readHash);
readHash();
requestAnimationFrame(frame);
