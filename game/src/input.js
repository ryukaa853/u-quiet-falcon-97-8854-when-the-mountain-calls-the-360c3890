// When the Mountain Calls — keyboard input: one keypress, one turn.
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

export function handleKey(world, event, redraw) {
  const k = event.key;
  if (k === 'r' || k === 'R') {
    // Restart in place: rebuild the same seed's mountain.
    const next = new world.constructor(world.seed);
    Object.assign(world, next);
    world.phase = 'play';
    redraw();
    return;
  }
  if (world.phase === 'title') {
    world.phase = 'play';
    redraw();
    return;
  }
  if (world.phase === 'over') return;
  if (world.phase === 'prompt') {
    const c = k.toLowerCase();
    if (['f', 'c', 't', 'd'].includes(c) && world.prompt.choices.includes(c)) {
      world.choose(c);
      redraw();
    }
    return;
  }
  if (k === '.' || k === '5') {
    world.turn += 1;
    world.enemyTurn();
    redraw();
    return;
  }
  const step = MOVES[k] || MOVES[k.toLowerCase()];
  if (step) {
    event.preventDefault();
    world.move(step[0], step[1]);
    redraw();
  }
}
