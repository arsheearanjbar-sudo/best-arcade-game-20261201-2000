// Boot: read the screenshot query (?shot=title|play|over&seed=N), start the loop.
// No network, no build step: this file is the whole entry point the page loads.
import { Game } from './game.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const query = {
  shot: params.get('shot'),
  seed: params.get('seed') ? Number(params.get('seed')) : 1337,
};

const game = new Game(canvas, query);

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
