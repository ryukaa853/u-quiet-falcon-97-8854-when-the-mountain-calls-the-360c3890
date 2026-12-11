// When the Mountain Calls — screenshot scenes. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the
// autopilot in world.js, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { World } from './world.js';

const PLAY_STEPS = 300;
const RETURN_STEPS = 40;
const END_LIMIT_STEPS = 900;

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title screen over a fresh pass.
 * play: mid-game, stopped the moment an ordinary encounter opens its choice.
 * return: the quest done, the avalanche fallen, a few steps into the way home.
 * end: the run's end, victory or death, with its outcome.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.phase = 'play';
    for (let i = 0; i < PLAY_STEPS; i += 1) {
      if (world.phase === 'over') break;
      const r = world.autoStep();
      if (world.phase === 'prompt') break;
      if (r === 'wait') break;
    }
    return;
  }
  if (name === 'return') {
    world.phase = 'play';
    for (let i = 0; i < END_LIMIT_STEPS; i += 1) {
      if (world.phase === 'over') break;
      if (world.questDone && world.avalancheDone) break;
      world.autoStep();
    }
    for (let i = 0; i < RETURN_STEPS; i += 1) {
      if (world.phase === 'over') break;
      if (world.phase === 'prompt') {
        world.autoStep();
        continue;
      }
      world.autoStep();
    }
    return;
  }
  if (name === 'end') {
    world.phase = 'play';
    for (let i = 0; i < END_LIMIT_STEPS; i += 1) {
      if (world.phase === 'over') break;
      world.autoStep();
    }
    return;
  }
  // start (and anything else): the title screen.
  world.phase = 'title';
}

export function newWorldForShot(seed) {
  return new World(seed);
}
