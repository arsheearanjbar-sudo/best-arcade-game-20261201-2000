// Power-ups: rare drops that reward diving into danger to grab them.
// TRIPLE triples the shot for 10 seconds. SHIELD blocks one hit. NOVA clears the screen.
import { CONFIG } from './config.js';
import { pick, range } from './rng.js';

export const POWERUP_TYPES = {
  triple: { color: '#40e0ff', label: 'TRIPLE SHOT', duration: 10 },
  shield: { color: '#7bf1a8', label: 'SHIELD UP', duration: 0 },
  nova: { color: '#ff4d6d', label: 'NOVA BOMB +1', duration: 0 },
};

export function makePowerup(rng, x, y) {
  const type = pick(rng, ['triple', 'triple', 'shield', 'nova']);
  return {
    type,
    x, y,
    radius: 15,
    color: POWERUP_TYPES[type].color,
    label: POWERUP_TYPES[type].label,
    age: 0,
    life: 9,
    bob: range(rng, 0, Math.PI * 2),
  };
}

export function updatePowerup(powerup, dt) {
  powerup.age += dt;
  powerup.life -= dt;
  powerup.bob += dt * 3;
  return powerup.life > 0;
}

export function maybeDrop(rng, x, y) {
  // One drop in eight kills, only ever near where the kill happened.
  if (rng() < 0.125) return makePowerup(rng, x, y);
  return null;
}
