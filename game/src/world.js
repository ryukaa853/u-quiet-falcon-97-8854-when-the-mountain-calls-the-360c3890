// When the Mountain Calls — the world: a seeded nine-region mountain pass,
// the quest, the gear, the encounters and the return journey. Pure logic:
// no DOM here, so the same code runs in the browser and in a Node trial.
import { COLS, ROWS, REGION_W, REGION_H, T, PLAYER_MAX_HP, QUESTS, GEAR, FOES, regionAt, regionRect } from './config.js';
import { RNG } from './random.js';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const DIAG = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

function key(x, y) {
  return `${x},${y}`;
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = new RNG(seed);
    this.turn = 0;
    this.kills = 0;
    this.log = [];
    this.phase = 'title'; // title | play | prompt | over
    this.prompt = null; // { foe, choices }
    this.questKey = ['relic', 'curse', 'beast'][this.rng.int(3)];
    this.quest = QUESTS[this.questKey];
    this.clueRead = false;
    this.trueShrine = 0;
    this.questDone = false;
    this.avalancheDone = false;
    this.outcome = null; // { win, title, detail }
    this.cause = '';
    this.grid = [];
    this.items = new Map(); // "x,y" -> gear glyph
    this.features = new Map(); // "x,y" -> glyph (camp, shrine, relic, decoy, idol)
    this.foes = [];
    this.player = { x: 0, y: 0, hp: PLAYER_MAX_HP, gear: new Set() };
    this.darkRegion = 8;
    this.build();
  }

  // ---- generation ----
  build() {
    for (let y = 0; y < ROWS; y += 1) this.grid.push(new Array(COLS).fill(T.WALL));
    // Carve each region's interior.
    for (let n = 1; n <= 9; n += 1) {
      const r = regionRect(n);
      for (let y = r.y0 + 1; y < r.y1; y += 1) {
        for (let x = r.x0 + 1; x < r.x1; x += 1) this.grid[y][x] = T.FLOOR;
      }
    }
    // Passes: one gap in every shared border, placed by the seed.
    this.gaps = [];
    this.gapTiles = new Set();
    for (let ry = 0; ry < 3; ry += 1) {
      for (let rx = 0; rx < 2; rx += 1) {
        const gy = ry * REGION_H + 1 + this.rng.int(REGION_H - 2);
        const bx = rx * REGION_W + REGION_W - 1;
        this.grid[gy][bx] = T.FLOOR;
        this.grid[gy][bx + 1] = T.FLOOR;
        this.gaps.push({ x: bx, y: gy, dir: 'h', open: true });
        this.gapTiles.add(key(bx, gy));
        this.gapTiles.add(key(bx + 1, gy));
      }
    }
    for (let ry = 0; ry < 2; ry += 1) {
      for (let rx = 0; rx < 3; rx += 1) {
        const gx = rx * REGION_W + 1 + this.rng.int(REGION_W - 2);
        const by = ry * REGION_H + REGION_H - 1;
        this.grid[by][gx] = T.FLOOR;
        this.grid[by + 1][gx] = T.FLOOR;
        this.gaps.push({ x: gx, y: by, dir: 'v', open: true });
        this.gapTiles.add(key(gx, by));
        this.gapTiles.add(key(gx, by + 1));
      }
    }
    // Pillars: a few stone blocks inside regions, never on a pass.
    for (let n = 1; n <= 9; n += 1) {
      const r = regionRect(n);
      const count = 2 + this.rng.int(3);
      for (let i = 0; i < count; i += 1) {
        const px = r.x0 + 3 + this.rng.int(REGION_W - 6);
        const py = r.y0 + 3 + this.rng.int(REGION_H - 6);
        this.grid[py][px] = T.WALL;
        if (this.rng.chance(0.5)) this.grid[py][px + 1] = T.WALL;
      }
    }
    // Scree patches in regions 4 and 7.
    for (const n of [4, 7]) {
      const r = regionRect(n);
      for (let i = 0; i < 26; i += 1) {
        const x = r.x0 + 2 + this.rng.int(REGION_W - 4);
        const y = r.y0 + 2 + this.rng.int(REGION_H - 4);
        if (this.grid[y][x] === T.FLOOR) this.grid[y][x] = T.SCREE;
      }
    }
    // The chasm: a vertical band across region 6, crossed only with rope.
    {
      const r = regionRect(6);
      const cx = r.x0 + 8 + this.rng.int(10);
      for (let y = r.y0 + 1; y < r.y1; y += 1) {
        if (this.grid[y][cx] === T.FLOOR) this.grid[y][cx] = T.CHASM;
      }
      this.chasmX = cx;
    }
    // Base camp in region 1.
    {
      const r = regionRect(1);
      const cx = r.x0 + 4;
      const cy = r.y0 + 3;
      this.features.set(key(cx, cy), T.CAMP);
      this.player.x = cx;
      this.player.y = cy + 1;
      this.camp = { x: cx, y: cy };
    }
    // The clue stone in region 2.
    {
      const r = regionRect(2);
      const cx = r.x0 + REGION_W - 5;
      const cy = r.y0 + 4;
      this.features.set(key(cx, cy), T.SHRINE);
      this.shrine = { x: cx, y: cy };
    }
    // Gear, laid out so each tool arrives before the danger it answers.
    const gearSpots = [
      { glyph: T.TORCH, region: 3 },
      { glyph: T.BOOTS, region: 4 },
      { glyph: T.ROPE, region: 5 },
      { glyph: T.CHARM, region: 6 },
      { glyph: T.PICK, region: 7 },
    ];
    for (const g of gearSpots) {
      const spot = this.freeSpotIn(g.region);
      this.items.set(key(spot.x, spot.y), g.glyph);
    }
    // The quest's target in region 9; relic shrines in 4, 7 and 9.
    if (this.questKey === 'relic') {
      const shrines = [4, 7, 9].sort(() => this.rng.next() - 0.5);
      this.trueShrine = shrines[0];
      for (const n of shrines) {
        const spot = this.freeSpotIn(n);
        this.features.set(key(spot.x, spot.y), n === this.trueShrine ? T.RELIC : T.DECOY);
        if (n === this.trueShrine) this.relicSpot = spot;
      }
      this.clueText = `The stone reads: the true relic sleeps in region ${this.trueShrine}. The other shrines hold cold stone.`;
    } else if (this.questKey === 'curse') {
      const spot = this.freeSpotIn(9);
      this.features.set(key(spot.x, spot.y), T.IDOL);
      this.idolSpot = spot;
      this.clueText = 'The stone reads: the idol in region 9 holds the curse. A charm breaks it clean; bare hands pay in blood.';
    } else {
      const spot = this.freeSpotIn(9);
      this.foes.push({ glyph: 'B', x: spot.x, y: spot.y, hp: FOES.B.hp, maxHp: FOES.B.hp, pacified: false, region: 9 });
      this.beastSpot = spot;
      this.clueText = 'The stone reads: the beast nests in region 9. Bring a pick and a full belly of courage.';
    }
    // Ordinary foes: goats everywhere, sprites deeper in.
    for (let n = 3; n <= 8; n += 1) {
      for (let i = 0; i < 2; i += 1) {
        const spot = this.freeSpotIn(n);
        this.foes.push({ glyph: 'g', x: spot.x, y: spot.y, hp: FOES.g.hp, maxHp: FOES.g.hp, pacified: false, region: n });
      }
    }
    for (const n of [6, 8, 9]) {
      const spot = this.freeSpotIn(n);
      this.foes.push({ glyph: 's', x: spot.x, y: spot.y, hp: FOES.s.hp, maxHp: FOES.s.hp, pacified: false, region: n });
    }
    this.say(`Seed ${this.seed}. Quest: ${this.quest.name}. Find the clue stone in region 2.`);
  }

  freeSpotIn(region) {
    const r = regionRect(region);
    for (let tries = 0; tries < 200; tries += 1) {
      const x = r.x0 + 2 + this.rng.int(REGION_W - 4);
      const y = r.y0 + 2 + this.rng.int(REGION_H - 4);
      if (this.grid[y][x] !== T.FLOOR) continue;
      if (this.features.has(key(x, y)) || this.items.has(key(x, y))) continue;
      if (this.foes.some((f) => f.x === x && f.y === y)) continue;
      if (x === this.player.x && y === this.player.y) continue;
      return { x, y };
    }
    return { x: r.x0 + 2, y: r.y0 + 2 };
  }

  // ---- queries ----
  say(text) {
    this.log.push(text);
    if (this.log.length > 6) this.log.shift();
  }
  tile(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return T.WALL;
    return this.grid[y][x];
  }
  foeAt(x, y) {
    return this.foes.find((f) => f.x === x && f.y === y && !f.pacified) || null;
  }
  pacifiedAt(x, y) {
    return this.foes.find((f) => f.x === x && f.y === y && f.pacified) || null;
  }
  isDark(x, y) {
    return regionAt(x, y) === this.darkRegion;
  }
  // Can the player step onto (x, y)? Chasm needs rope; walls never.
  passable(x, y) {
    const t = this.tile(x, y);
    if (t === T.WALL) return false;
    if (t === T.CHASM && !this.player.gear.has('l')) return false;
    return true;
  }
  gearList() {
    return [...this.player.gear].map((g) => GEAR[g].name);
  }

  // ---- turns ----
  // Try to move the player by (dx, dy). Returns what happened.
  move(dx, dy) {
    if (this.phase !== 'play') return 'idle';
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    const foe = this.foeAt(nx, ny);
    if (foe) {
      this.openPrompt(foe);
      return 'prompt';
    }
    if (!this.passable(nx, ny)) {
      const t = this.tile(nx, ny);
      if (t === T.CHASM) this.say('A chasm gapes. A rope would span it.');
      else this.say('Stone. No way through.');
      return 'blocked';
    }
    this.player.x = nx;
    this.player.y = ny;
    this.afterStep();
    return 'moved';
  }

  afterStep() {
    this.turn += 1;
    const { x, y } = this.player;
    const k = key(x, y);
    // Scree bites without boots.
    if (this.tile(x, y) === T.SCREE && !this.player.gear.has('b')) {
      this.hurt(1, 'the scree');
      if (this.phase === 'over') return;
    }
    // The dark hollow: stumbling without a torch.
    if (this.isDark(x, y) && !this.player.gear.has('t') && this.rng.chance(0.25)) {
      this.hurt(1, 'the dark');
      if (this.phase === 'over') return;
    }
    // Pick up gear.
    if (this.items.has(k)) {
      const g = this.items.get(k);
      this.items.delete(k);
      this.player.gear.add(g);
      this.say(`Picked up the ${GEAR[g].name} — ${GEAR[g].blurb}.`);
    }
    // Read the clue stone by stepping beside it.
    if (!this.clueRead) {
      for (const [dx, dy] of [...DIRS, ...DIAG]) {
        if (this.features.get(key(x + dx, y + dy)) === T.SHRINE) {
          this.clueRead = true;
          this.say(this.clueText);
          break;
        }
      }
    }
    // Quest targets.
    const f = this.features.get(k);
    if (f === T.RELIC) {
      this.features.delete(k);
      this.say('The true relic! Warm as a held coal. Now get back to camp.');
      this.completeQuest();
    } else if (f === T.DECOY) {
      this.features.delete(k);
      this.say('A false relic — cold stone. It crumbles in your hand.');
      this.hurt(3, 'a false relic');
      if (this.phase === 'over') return;
    } else if (f === T.IDOL) {
      this.features.delete(k);
      if (this.player.gear.has('c')) {
        this.say('The charm drinks the curse. The idol splits clean.');
      } else {
        this.say('You break the idol bare-handed. The curse bites as it dies.');
        this.hurt(5, 'the curse');
        if (this.phase === 'over') return;
      }
      this.completeQuest();
    }
    if (this.phase === 'over') return;
    // Home again, quest done: the run ends in victory.
    if (this.questDone && x === this.camp.x && y === this.camp.y) {
      this.endRun(true, 'You made it back to camp.');
      return;
    }
    this.enemyTurn();
  }

  completeQuest() {
    this.questDone = true;
    this.avalanche();
  }

  // The return journey: the mountain changes under you.
  avalanche() {
    if (this.avalancheDone) return;
    this.avalancheDone = true;
    // Rockfall blocks the pass between regions 2 and 3.
    const gap = this.gaps.find((g) => g.dir === 'h' && g.y < REGION_H && g.x === 2 * REGION_W - 1);
    if (gap && gap.open) {
      gap.open = false;
      this.grid[gap.y][gap.x] = T.WALL;
      this.grid[gap.y][gap.x + 1] = T.WALL;
    }
    // A new shortcut opens between regions 4 and 7, at a fresh spot.
    const r4 = regionRect(4);
    const nx = r4.x0 + 3 + this.rng.int(REGION_W - 6);
    const by = 2 * REGION_H - 1;
    this.grid[by][nx] = T.FLOOR;
    this.grid[by + 1][nx] = T.FLOOR;
    this.gaps.push({ x: nx, y: by, dir: 'v', open: true });
    // Fresh scree where the rock fell.
    for (let i = 0; i < 12; i += 1) {
      const x = 2 + this.rng.int(COLS - 4);
      const y = 2 + this.rng.int(ROWS - 4);
      if (this.grid[y][x] === T.FLOOR) this.grid[y][x] = T.SCREE;
    }
    this.say('AVALANCHE! Rockfall blocks a pass; a new way opens below. The mountain has changed.');
  }

  openPrompt(foe) {
    const choices = ['f'];
    // The beast is too mighty for the charm: it must be fought.
    if (this.player.gear.has('c') && foe.glyph !== 'B') choices.push('c');
    if (this.player.gear.has('t') && foe.glyph === 'g') choices.push('t');
    choices.push('d');
    this.phase = 'prompt';
    this.prompt = { foe, choices };
    const def = FOES[foe.glyph];
    this.say(`A ${def.name} bars the way! [F]ight, ${choices.includes('c') ? '[C]harm, ' : ''}${choices.includes('t') ? '[T]orch, ' : ''}[D]odge past.`);
  }

  // Resolve the open encounter choice. `choice` is 'f' | 'c' | 't' | 'd'.
  choose(choice) {
    if (this.phase !== 'prompt' || !this.prompt) return;
    const { foe } = this.prompt;
    const def = FOES[foe.glyph];
    if (choice === 'f') {
      const dmg = 2 + (this.player.gear.has('p') ? 1 : 0);
      foe.hp -= dmg;
      this.say(`You strike the ${def.name} for ${dmg}.`);
      if (foe.hp <= 0) {
        this.foes = this.foes.filter((f) => f !== foe);
        this.kills += 1;
        this.say(`The ${def.name} falls.`);
        if (this.questKey === 'beast' && foe.glyph === 'B') {
          this.say('The beast is driven out! Now get back to camp.');
          this.completeQuest();
        }
      }
    } else if (choice === 'c' && this.player.gear.has('c')) {
      if (foe.glyph === 'B') {
        this.say('The beast shakes off the charm. It must be fought.');
        return; // the prompt stays open
      }
      foe.pacified = true;
      this.say(`The charm hums. The ${def.name} settles and lets you pass.`);
    } else if (choice === 't' && this.player.gear.has('t') && foe.glyph === 'g') {
      // The goat flees three tiles away from the player.
      let fx = foe.x;
      let fy = foe.y;
      for (let i = 0; i < 3; i += 1) {
        const dx = Math.sign(fx - this.player.x);
        const dy = Math.sign(fy - this.player.y);
        const tx = fx + dx;
        const ty = fy + dy;
        if (this.passable(tx, ty) && !this.foeAt(tx, ty) && !(tx === this.player.x && ty === this.player.y)) {
          fx = tx;
          fy = ty;
        } else break;
      }
      foe.x = fx;
      foe.y = fy;
      this.say('The torchlight sends the goat skittering away.');
    } else if (choice === 'd') {
      // Dodge: step to a random free neighbour, no attack either way.
      const free = DIRS.map(([dx, dy]) => [this.player.x + dx, this.player.y + dy])
        .filter(([nx, ny]) => this.passable(nx, ny) && !this.foeAt(nx, ny));
      if (free.length > 0) {
        const [nx, ny] = free[this.rng.int(free.length)];
        this.player.x = nx;
        this.player.y = ny;
        this.say('You slip past, heart hammering.');
      } else {
        this.say('No room to dodge!');
      }
    } else {
      return; // invalid choice for this encounter
    }
    this.prompt = null;
    this.phase = 'play';
    this.turn += 1;
    if (this.phase !== 'over') this.enemyTurn();
  }

  enemyTurn() {
    for (const foe of [...this.foes]) {
      if (foe.pacified) continue;
      const dx = this.player.x - foe.x;
      const dy = this.player.y - foe.y;
      const dist = Math.abs(dx) + Math.abs(dy);
      const def = FOES[foe.glyph];
      if (dist === 1) {
        this.hurt(def.atk, `a ${def.name}`);
        if (this.phase === 'over') return;
        continue;
      }
      // Chase when close, wander otherwise.
      const range = foe.glyph === 'B' ? 5 : foe.glyph === 's' ? 3 : 2;
      let step = null;
      if (dist <= range) {
        const opts = DIRS.map(([ox, oy]) => [foe.x + ox, foe.y + oy])
          .filter(([nx, ny]) => this.passable(nx, ny) && !this.foeAt(nx, ny) && !(nx === this.player.x && ny === this.player.y) && !this.gapTiles.has(key(nx, ny)));
        opts.sort((a, b) => (Math.abs(a[0] - this.player.x) + Math.abs(a[1] - this.player.y))
          - (Math.abs(b[0] - this.player.x) + Math.abs(b[1] - this.player.y)));
        step = opts[0] || null;
      } else if (this.rng.chance(0.5)) {
        const [ox, oy] = DIRS[this.rng.int(4)];
        const nx = foe.x + ox;
        const ny = foe.y + oy;
        if (this.passable(nx, ny) && !this.foeAt(nx, ny) && !(nx === this.player.x && ny === this.player.y) && !this.gapTiles.has(key(nx, ny))) step = [nx, ny];
      }
      if (step) {
        foe.x = step[0];
        foe.y = step[1];
      }
    }
  }

  hurt(n, cause) {
    this.player.hp -= n;
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.cause = cause;
      this.endRun(false, `Slain by ${cause} on turn ${this.turn}.`);
    }
  }

  endRun(win, detail) {
    this.phase = 'over';
    this.outcome = {
      win,
      title: win ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU',
      detail,
      turns: this.turn,
      kills: this.kills,
      hp: this.player.hp,
      gear: this.gearList(),
      quest: this.quest.name,
    };
  }

  // ---- pathfinding (for the autopilot and for staging) ----
  // BFS from (sx, sy) to the nearest tile satisfying `goal`. Returns the
  // first step [dx, dy] or null. With throughFoes, foe tiles are walkable:
  // stepping onto one opens the fight, which is how a foe barring the
  // only way is cleared.
  bfs(sx, sy, goal, throughFoes = false) {
    const seen = new Set([key(sx, sy)]);
    const queue = [[sx, sy, null]];
    while (queue.length > 0) {
      const [x, y, first] = queue.shift();
      if (goal(x, y) && !(x === sx && y === sy)) return first;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const k = key(nx, ny);
        if (seen.has(k)) continue;
        if (!this.passable(nx, ny)) continue;
        // Foes block the route: the autopilot walks around them and only
        // fights one when it must (see autoStep). A foe shadowing the
        // player can never wall the path off, because foes only chase
        // from close by.
        if (!throughFoes && this.foeAt(nx, ny)) continue;
        seen.add(k);
        queue.push([nx, ny, first || [dx, dy]]);
      }
    }
    return null;
  }

  // The autopilot: one step of honest play. Returns 'prompt' | 'moved' |
  // 'blocked' | 'over' | 'wait'.
  autoStep() {
    if (this.phase === 'over') return 'over';
    if (this.phase === 'prompt') {
      const { foe, choices } = this.prompt;
      let c = 'f';
      if (foe.glyph !== 'B' && choices.includes('c')) c = 'c';
      else if (foe.glyph !== 'B' && this.player.hp <= 4 && choices.includes('t')) c = 't';
      this.choose(c);
      return this.phase === 'over' ? 'over' : 'prompt';
    }
    if (this.phase === 'title') this.phase = 'play';
    // Objective tiles: clue, then uncollected gear, then the quest target,
    // then home.
    const tiles = this.objectiveTiles();
    if (tiles.length === 0) return 'wait';
    // Stall detector: a foe mirroring the player can hold the route for
    // turns on end without ever standing adjacent. Two signs: the player
    // shuttles between the same tiles (A-B-A-B), or the distance to the
    // objective stops shrinking. Either way, go aggressive: path through
    // foes and fight (or charm) the one in the way.
    this._hist = this._hist || [];
    this._hist.push(key(this.player.x, this.player.y));
    if (this._hist.length > 6) this._hist.shift();
    const h = this._hist;
    const n = h.length;
    const oscillating = n >= 4 && h[n - 1] === h[n - 3] && h[n - 2] === h[n - 4];
    this._osc = oscillating ? (this._osc ?? 0) + 1 : 0;
    const d0 = Math.min(...tiles.map(([x, y]) => Math.abs(x - this.player.x) + Math.abs(y - this.player.y)));
    if (d0 >= (this._lastD ?? Infinity)) this._stall = (this._stall ?? 0) + 1;
    else this._stall = 0;
    this._lastD = d0;
    const aggressive = (this._osc ?? 0) >= 2 || (this._stall ?? 0) >= 8;
    // A foe in the way gets fought when the player is healthy, when it is
    // the beast, or when the run has stalled on it; hurt and the player
    // walks around instead, saving blood for the quest.
    for (const [dx, dy] of DIRS) {
      const foe = this.foeAt(this.player.x + dx, this.player.y + dy);
      if (foe && (aggressive || this.player.hp > 8 || foe.glyph === 'B')) {
        return this.move(dx, dy);
      }
    }
    // Face the beast: step into it to open the fight.
    const beast = this.foes.find((f) => f.glyph === 'B');
    if (beast && !this.questDone && this.questKey === 'beast'
      && Math.abs(beast.x - this.player.x) + Math.abs(beast.y - this.player.y) === 1) {
      return this.move(beast.x - this.player.x, beast.y - this.player.y);
    }
    const set = new Set(tiles.map(([x, y]) => key(x, y)));
    let step = this.bfs(this.player.x, this.player.y, (x, y) => set.has(key(x, y)), aggressive);
    if (!step) {
      // No route (a foe bars the only way): push greedily toward the
      // nearest objective tile; a bumped foe opens the fight.
      let best = null;
      let bestD = Infinity;
      for (const [tx, ty] of tiles) {
        const d = Math.abs(tx - this.player.x) + Math.abs(ty - this.player.y);
        if (d < bestD) {
          bestD = d;
          best = [tx, ty];
        }
      }
      const opts = DIRS.map(([dx, dy]) => [dx, dy, Math.abs(best[0] - (this.player.x + dx)) + Math.abs(best[1] - (this.player.y + dy))])
        .filter(([dx, dy]) => this.passable(this.player.x + dx, this.player.y + dy));
      opts.sort((a, b) => a[2] - b[2]);
      step = opts.length > 0 ? [opts[0][0], opts[0][1]] : null;
      if (!step) return 'wait';
      return this.move(step[0], step[1]);
    }
    // If the step bumps a foe, move() opens the prompt; the next autoStep
    // resolves it.
    const r = this.move(step[0], step[1]);
    return r;
  }

  // The tiles the autopilot is heading for right now.
  objectiveTiles() {
    if (!this.clueRead) {
      const out = [];
      for (const [dx, dy] of [...DIRS, ...DIAG]) out.push([this.shrine.x + dx, this.shrine.y + dy]);
      return out;
    }
    if (this.items.size > 0) {
      return [...this.items.keys()].map((k) => k.split(',').map(Number));
    }
    if (!this.questDone) {
      if (this.questKey === 'relic') {
        for (const [k, v] of this.features) if (v === T.RELIC) return [k.split(',').map(Number)];
        return [];
      }
      if (this.questKey === 'curse') {
        for (const [k, v] of this.features) if (v === T.IDOL) return [k.split(',').map(Number)];
        return [];
      }
      const b = this.foes.find((f) => f.glyph === 'B');
      if (!b) return [];
      const out = [];
      for (const [dx, dy] of DIRS) out.push([b.x + dx, b.y + dy]);
      return out;
    }
    return [[this.camp.x, this.camp.y]];
  }
}
