// When the Mountain Calls — configuration: grid, regions, tiles, creatures, gear.
export const COLS = 84;
export const ROWS = 42;
export const REGION_W = 28;
export const REGION_H = 14;
export const PLAYER_MAX_HP = 20;

// Tile glyphs.
export const T = {
  WALL: '#',
  FLOOR: '.',
  SCREE: ',',
  CHASM: '=',
  CAMP: 'E',
  SHRINE: 'S',
  RELIC: 'r',
  DECOY: 'x',
  IDOL: 'I',
  TORCH: 't',
  ROPE: 'l',
  BOOTS: 'b',
  PICK: 'p',
  CHARM: 'c',
};

// Region of a tile (1..9, row-major).
export function regionAt(x, y) {
  return Math.floor(y / REGION_H) * 3 + Math.floor(x / REGION_W) + 1;
}
export function regionRect(n) {
  const rx = (n - 1) % 3;
  const ry = Math.floor((n - 1) / 3);
  return { x0: rx * REGION_W, y0: ry * REGION_H, x1: rx * REGION_W + REGION_W - 1, y1: ry * REGION_H + REGION_H - 1 };
}

export const QUESTS = {
  relic: { name: 'Recover the Relic', verb: 'recover the true relic' },
  curse: { name: 'Break the Curse', verb: 'break the cursed idol' },
  beast: { name: 'Drive Out the Beast', verb: 'slay the beast of the pass' },
};

export const GEAR = {
  t: { name: 'Torch', blurb: 'light for the dark hollow' },
  l: { name: 'Rope', blurb: 'cross the chasm' },
  b: { name: 'Boots', blurb: 'tread the scree safely' },
  p: { name: 'Pick', blurb: '+1 damage' },
  c: { name: 'Charm', blurb: 'pacify a foe, break the curse safely' },
};

export const FOES = {
  g: { name: 'mountain goat', glyph: 'g', hp: 3, atk: 1, color: '#e8b04b' },
  s: { name: 'rock sprite', glyph: 's', hp: 5, atk: 2, color: '#c96a5a' },
  B: { name: 'great beast', glyph: 'B', hp: 9, atk: 2, color: '#ff5a4e' },
};

export const CREDITS = 'ASCII only, no borrowed art. An original roguelike built by an AI agent for make.fun.';
