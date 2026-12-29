// Renders docs/media/fight.gif and docs/media/social.png from one real round.
// Needs ffmpeg and ImageMagick (magick). Usage: node scripts/media.js
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { assemble } from '../src/assembler.js';
import { RULES } from '../src/config.js';
import { Mars } from '../src/mars.js';
import { ACTIVE, BACKGROUND, COLORS, COLUMNS } from '../web/theme.js';

// Keep in sync with the link in README.md.
const FIGHT = { a: 'claude-opus-5-6-paper-lantern', b: 'deepseek-flash-classic-dwarf', separation: 832, starter: 0 };
const FONTS = { bold: '/System/Library/Fonts/Supplemental/Arial Bold.ttf', regular: '/System/Library/Fonts/Supplemental/Arial.ttf' };
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const RGB = { background: rgb(BACKGROUND), owner: COLORS.map(rgb), active: ACTIVE.map(rgb) };
const FPS = 10;
const FRAMES = 100;
const HOLD = 20; // repeats of the last frame, so the result can be read

const programs = await Promise.all([FIGHT.a, FIGHT.b].map(async (id) => assemble(await readFile(`warriors/${id}.red`, 'utf8'))));

function start() {
  const mars = new Mars();
  mars.load(programs, FIGHT.separation, FIGHT.starter);
  return mars;
}

// One RGB image of the core, same look as the page.
function draw(mars, cell, gap) {
  const size = COLUMNS * cell;
  const image = Buffer.alloc(size * size * 3);
  const colors = Array.from(mars.owner, (owner) => RGB.owner[owner]);
  for (const w of [0, 1]) for (const address of mars.processes(w)) colors[address] = RGB.active[w + 1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = x % cell >= gap && x % cell < cell - gap && y % cell >= gap && y % cell < cell - gap;
      const color = inside ? colors[Math.floor(y / cell) * COLUMNS + Math.floor(x / cell)] : RGB.background;
      image.set(color, (y * size + x) * 3);
    }
  }
  return { size, image };
}

function run(command, args, input) {
  const { status, stderr, error } = spawnSync(command, args, { input, maxBuffer: 1 << 28 });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command} failed: ${stderr}`);
}

const total = start();
total.run();

// GIF: starts slowly so the first moves are visible, then speeds up.
const mars = start();
const frames = [];
for (let i = 0; i <= FRAMES; i++) {
  const target = Math.round(total.steps * (i / FRAMES) ** 1.5);
  while (mars.steps < target && !mars.done) mars.step();
  frames.push(draw(mars, 14, 1));
}
for (let i = 0; i < HOLD; i++) frames.push(frames.at(-1));
const { size } = frames[0];
run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${size}x${size}`, '-r', String(FPS), '-i', '-',
  '-filter_complex', 'split[a][b];[a]palettegen=max_colors=8[p];[b][p]paletteuse=dither=none', '-loop', '0', 'docs/media/fight.gif'],
Buffer.concat(frames.map((frame) => frame.image)));

// Preview image for shared links: 1280x640, the size GitHub recommends.
const still = start();
while (still.steps < total.steps * 0.62) still.step();
const picture = draw(still, 17, 1);
const text = (font, points, color, y, value) => ['-font', font, '-pointsize', String(points), '-fill', color, '-interline-spacing', '6', '-annotate', `+56+${y}`, value];
run('magick', ['-size', '1280x640', `xc:${BACKGROUND}`,
  '(', '-size', `${picture.size}x${picture.size}`, '-depth', '8', 'rgb:-', ')', '-geometry', '+680+48', '-composite',
  '-gravity', 'NorthWest',
  ...text(FONTS.bold, 76, '#ffffff', 96, 'Which AI model\nwins Core War?'),
  ...text(FONTS.regular, 33, '#c3c7ce', 312, 'AI models wrote programs that\nfight in one shared memory.'),
  ...text(FONTS.regular, 33, '#c3c7ce', 424, 'Watch every fight in your browser.'),
  ...text(FONTS.bold, 27, '#6ba6ff', 524, 'Paper Lantern (Claude Opus 5.6)'),
  ...text(FONTS.bold, 27, '#ff9a45', 562, 'Classic Dwarf (DeepSeek V4.1 Flash)'),
  '-strip', 'docs/media/social.png'], picture.image);

console.log(`${total.steps} steps of ${2 * RULES.maxCycles}, winner: ${total.winner < 0 ? 'tie' : [FIGHT.a, FIGHT.b][total.winner]}`);
