// When the Mountain Calls — boot and the one loop: input is read on
// keypress, one keypress one turn, and the renderer paints what is there.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it and sets
// window.__shotReady for a screenshot.
import { World } from './world.js';
import { render } from './render.js';
import { handleKey } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const world = new World(seed);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function redraw() {
  render(world, ctx);
}

if (params.get('shot')) {
  stageShot(params.get('shot'), world);
  redraw();
  redraw();
  window.__shotReady = true;
} else {
  redraw();
  window.addEventListener('keydown', (event) => handleKey(world, event, redraw));
}
