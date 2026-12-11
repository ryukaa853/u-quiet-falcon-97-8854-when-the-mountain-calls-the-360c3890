// When the Mountain Calls — the renderer: ASCII map on canvas, a side panel
// naming the seed, the region, the quest, the clue and the gear, and the
// title / game-over screens.
import { COLS, ROWS, T, PLAYER_MAX_HP, FOES, GEAR, CREDITS, regionAt } from './config.js';

const CELL_W = 11;
const CELL_H = 17;
const MAP_X = 10;
const MAP_Y = 44;
const PANEL_X = 946;
const PANEL_W = 324;
const FONT = '15px "DejaVu Sans Mono", "Courier New", monospace';

const COLORS = {
  floor: '#9a8f7a',
  floorDark: '#4a4238',
  wall: '#6b5a44',
  scree: '#b08d4f',
  chasm: '#3a6ea5',
  camp: '#7ddc7d',
  shrine: '#e8d27a',
  relic: '#ffd700',
  decoy: '#c9a86a',
  idol: '#d46ad4',
  player: '#ffe14d',
  item: '#5ad1e6',
  log: '#c9bda6',
  dim: '#6a6258',
  hp: '#e05252',
  hpBack: '#3a2a2a',
};

function tileColor(world, x, y) {
  const t = world.tile(x, y);
  const dark = world.isDark(x, y) && !world.player.gear.has('t');
  switch (t) {
    case T.WALL: return COLORS.wall;
    case T.SCREE: return dark ? COLORS.floorDark : COLORS.scree;
    case T.CHASM: return COLORS.chasm;
    case T.FLOOR: return dark ? COLORS.floorDark : COLORS.floor;
    default: return COLORS.floor;
  }
}

export function render(world, ctx) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = '#14100c';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';

  // Header: title, seed, region, quest.
  ctx.fillStyle = '#e8d9b0';
  ctx.font = 'bold 20px "DejaVu Sans Mono", "Courier New", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', MAP_X, 10);
  ctx.font = '14px "DejaVu Sans Mono", "Courier New", monospace';
  ctx.fillStyle = '#c9bda6';
  const region = regionAt(world.player.x, world.player.y);
  ctx.fillText(`seed ${world.seed}   region ${region}/9   ${world.quest.name}   turn ${world.turn}`, 420, 14);

  // The map.
  ctx.font = FONT;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const px = MAP_X + x * CELL_W;
      const py = MAP_Y + y * CELL_H;
      let ch = world.tile(x, y);
      let color = tileColor(world, x, y);
      const fk = `${x},${y}`;
      const feat = world.features.get(fk);
      if (feat) {
        ch = feat;
        color = feat === T.CAMP ? COLORS.camp : feat === T.SHRINE ? COLORS.shrine
          : feat === T.RELIC ? COLORS.relic : feat === T.DECOY ? COLORS.decoy : COLORS.idol;
      }
      if (world.items.has(fk)) {
        ch = world.items.get(fk);
        color = COLORS.item;
      }
      const foe = world.foes.find((f) => f.x === x && f.y === y);
      if (foe) {
        ch = foe.glyph;
        color = foe.pacified ? '#7a8a7a' : FOES[foe.glyph].color;
      }
      if (world.player.x === x && world.player.y === y) {
        ch = '@';
        color = COLORS.player;
      }
      // Region borders, faint.
      if (x % 28 === 0 || y % 14 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fillRect(px, py, CELL_W, CELL_H);
      }
      ctx.fillStyle = color;
      ctx.fillText(ch, px + 1, py + 1);
    }
  }

  // Side panel.
  const px = PANEL_X;
  let py = MAP_Y;
  ctx.fillStyle = '#e8d9b0';
  ctx.font = 'bold 16px "DejaVu Sans Mono", "Courier New", monospace';
  ctx.fillText('THE PASS', px, py);
  py += 26;
  ctx.font = '14px "DejaVu Sans Mono", "Courier New", monospace';
  // HP bar.
  ctx.fillStyle = COLORS.hpBack;
  ctx.fillRect(px, py, 200, 14);
  ctx.fillStyle = COLORS.hp;
  ctx.fillRect(px, py, Math.max(0, (200 * world.player.hp) / PLAYER_MAX_HP), 14);
  ctx.fillStyle = '#f0e6d0';
  ctx.fillText(`HP ${world.player.hp}/${PLAYER_MAX_HP}`, px + 208, py - 1);
  py += 26;
  ctx.fillStyle = '#c9bda6';
  const gear = world.gearList();
  ctx.fillText(`Gear: ${gear.length > 0 ? gear.join(', ') : 'none'}`, px, py);
  py += 22;
  ctx.fillText(`Quest: ${world.quest.name}`, px, py);
  py += 22;
  ctx.fillText(world.questDone ? 'Status: DONE — return to camp!' : 'Status: underway', px, py);
  py += 30;
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText('CLUE', px, py);
  py += 22;
  ctx.fillStyle = '#c9bda6';
  wrapText(ctx, world.clueRead ? world.clueText : 'Not found yet. The clue stone waits in region 2.', px, py, PANEL_W, 18);
  py += 66;
  ctx.fillStyle = '#e8d9b0';
  ctx.fillText('LOG', px, py);
  py += 22;
  ctx.fillStyle = COLORS.log;
  for (const line of world.log.slice(-4)) {
    py += wrapText(ctx, line, px, py, PANEL_W, 18) * 18 + 4;
  }
  // Encounter prompt.
  if (world.phase === 'prompt' && world.prompt) {
    const def = FOES[world.prompt.foe.glyph];
    py += 10;
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 15px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText(`A ${def.name} bars the way!`, px, py);
    py += 24;
    ctx.font = '14px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillStyle = '#f0e6d0';
    const labels = { f: '[F] Fight', c: '[C] Charm it', t: '[T] Scare with torch', d: '[D] Dodge past' };
    for (const c of world.prompt.choices) {
      ctx.fillText(labels[c], px, py);
      py += 20;
    }
  }

  // Footer: controls and credits.
  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px "DejaVu Sans Mono", "Courier New", monospace';
  ctx.fillText('Move: arrows / WASD / hjkl (diagonals yubn)   Wait: .   Restart: R', MAP_X, H - 26);
  ctx.fillText(CREDITS, MAP_X, H - 10);

  // Title screen.
  if (world.phase === 'title') {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 34px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', 240, 220);
    ctx.fillStyle = '#e8d9b0';
    ctx.font = '18px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText('An ASCII roguelike in a nine-region mountain pass.', 300, 280);
    ctx.fillText(`Seed ${world.seed} — Quest: ${world.quest.name}.`, 300, 312);
    ctx.fillText('Find the clue stone, gather gear, finish the quest,', 300, 344);
    ctx.fillText('then come home through a pass that has changed.', 300, 368);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('Press any key to set out.  Arrows / WASD to move.', 300, 420);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText(CREDITS, 300, 470);
  }

  // Run over.
  if (world.phase === 'over' && world.outcome) {
    ctx.fillStyle = 'rgba(10, 8, 6, 0.85)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = world.outcome.win ? '#7ddc7d' : '#e05252';
    ctx.font = 'bold 30px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText(world.outcome.title, 300, 240);
    ctx.fillStyle = '#e8d9b0';
    ctx.font = '18px "DejaVu Sans Mono", "Courier New", monospace';
    ctx.fillText(world.outcome.detail, 300, 300);
    ctx.fillText(`Quest: ${world.outcome.quest}   Turns: ${world.outcome.turns}   Foes slain: ${world.outcome.kills}`, 300, 340);
    ctx.fillText(`HP left: ${world.outcome.hp}/${PLAYER_MAX_HP}   Gear: ${world.outcome.gear.join(', ') || 'none'}`, 300, 372);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('Press R to climb again.', 300, 420);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(' ');
  let line = '';
  let yy = y;
  let count = 0;
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
      count++;
    } else {
      line = test;
    }
  }
  if (line !== '') {
    ctx.fillText(line, x, yy);
    count++;
  }
  return count;
}
