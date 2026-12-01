// Enemy types and the wave director: patterns escalate in a readable way.
// Every enemy flies at the beacon; the player is the only thing between them and it.
// Shards drift straight in. Darters zigzag fast. Splitters break into minis on death.
// Bulwarks take three hits and shrug off the first.
import { CONFIG } from './config.js';
import { angleTo, clamp, distance, pick, range } from './rng.js';

export const ENEMY_TYPES = {
  shard: { radius: 14, speed: 55, hp: 1, score: 100, color: '#ff4d6d', spikes: 4 },
  darter: { radius: 11, speed: 135, hp: 1, score: 150, color: '#ff9f1c', spikes: 3 },
  splitter: { radius: 20, speed: 42, hp: 2, score: 200, color: '#c77dff', spikes: 6 },
  mini: { radius: 8, speed: 110, hp: 1, score: 50, color: '#e0aaff', spikes: 3 },
  bulwark: { radius: 26, speed: 30, hp: 3, score: 300, color: '#7bf1a8', spikes: 8 },
};

export function makeEnemy(type, x, y, wave) {
  const def = ENEMY_TYPES[type];
  const speedBonus = Math.min(CONFIG.waves.maxSpeedBonus, (wave - 1) * CONFIG.waves.speedPerWave);
  return {
    type,
    x, y,
    vx: 0, vy: 0,
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed + speedBonus,
    score: def.score,
    color: def.color,
    spikes: def.spikes,
    angle: 0,
    spin: range(Math.random, -1.6, 1.6),
    zigPhase: Math.random() * Math.PI * 2,
    age: 0,
    flash: 0,
  };
}

// Spawn just outside one edge, aimed at the beacon.
export function spawnAtEdge(rng, type, wave) {
  const { width, height } = CONFIG;
  const side = Math.floor(rng() * 4);
  const margin = 30;
  let x;
  let y;
  if (side === 0) { x = range(rng, 0, width); y = -margin; }
  else if (side === 1) { x = width + margin; y = range(rng, 0, height); }
  else if (side === 2) { x = range(rng, 0, width); y = height + margin; }
  else { x = -margin; y = range(rng, 0, height); }
  return makeEnemy(type, x, y, wave);
}

export function updateEnemy(enemy, dt, wave) {
  const beacon = CONFIG.beacon;
  enemy.age += dt;
  enemy.angle += enemy.spin * dt;
  enemy.flash = Math.max(0, enemy.flash - dt * 6);
  const toBeacon = angleTo(enemy.x, enemy.y, beacon.x, beacon.y);
  let steer = toBeacon;
  if (enemy.type === 'darter') {
    // Darters weave side to side so a straight shot rarely lands.
    steer = toBeacon + Math.sin(enemy.age * 5 + enemy.zigPhase) * 0.7;
  }
  if (enemy.type === 'mini') {
    steer = toBeacon + Math.sin(enemy.age * 7 + enemy.zigPhase) * 0.35;
  }
  const speed = enemy.speed * (enemy.type === 'darter' && Math.sin(enemy.age * 5) > 0.6 ? 1.5 : 1);
  enemy.vx = Math.cos(steer) * speed;
  enemy.vy = Math.sin(steer) * speed;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  return distance(enemy.x, enemy.y, beacon.x, beacon.y) <= beacon.hitRadius;
}

// The wave director: spends a budget on readable patterns, one at a time.
export class WaveDirector {
  constructor(rng) {
    this.rng = rng;
    this.budget = 0;
    this.timer = 0;
    this.pattern = null;
    this.patternLeft = 0;
    this.spawnedThisWave = 0;
  }

  startWave(wave) {
    this.budget = CONFIG.waves.baseBudget + (wave - 1) * CONFIG.waves.budgetPerWave;
    this.timer = 0.6;
    this.pattern = null;
    this.patternLeft = 0;
    this.spawnedThisWave = 0;
  }

  // Returns new enemies spawned this frame (possibly none).
  update(dt, wave, enemies) {
    const out = [];
    this.timer -= dt;
    if (this.budget <= 0 && this.patternLeft <= 0) return out;
    if (this.timer > 0) return out;
    this.timer = CONFIG.waves.spawnInterval * (wave >= 5 ? 0.7 : 1);

    if (this.patternLeft <= 0) {
      const unlocked = ['shard'];
      if (wave >= 2) unlocked.push('darter');
      if (wave >= 3) unlocked.push('splitter');
      if (wave >= 4) unlocked.push('bulwark');
      const kind = pick(this.rng, ['ring', 'stream', 'flank', 'mixed']);
      const cost = kind === 'ring' ? 5 : kind === 'stream' ? 4 : kind === 'flank' ? 4 : 3;
      if (this.budget < cost) {
        out.push(spawnAtEdge(this.rng, pick(this.rng, unlocked), wave));
        this.budget -= 1;
        this.spawnedThisWave += 1;
        return out;
      }
      this.pattern = kind;
      this.patternLeft = cost;
      this.budget -= cost;
    }

    const unlocked = ['shard'];
    if (wave >= 2) unlocked.push('darter');
    if (wave >= 3) unlocked.push('splitter');
    if (wave >= 4) unlocked.push('bulwark');
    const type = pick(this.rng, unlocked);
    if (this.pattern === 'ring') {
      // A full ring closes in from every side at once.
      const angle = (this.patternLeft / 5) * Math.PI * 2 + this.rng() * 0.4;
      const cx = CONFIG.width / 2;
      const cy = CONFIG.height / 2;
      const r = 520;
      out.push(makeEnemy(type, cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, wave));
    } else if (this.pattern === 'stream') {
      // A stream pours in from one edge, one after another.
      const edge = Math.floor(this.rng() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = range(this.rng, 120, 840); y = -30; }
      else if (edge === 1) { x = 990; y = range(this.rng, 100, 540); }
      else if (edge === 2) { x = range(this.rng, 120, 840); y = 670; }
      else { x = -30; y = range(this.rng, 100, 540); }
      out.push(makeEnemy(type, x, y, wave));
    } else if (this.pattern === 'flank') {
      // Two fast ones from opposite sides, at the same moment.
      const a = spawnAtEdge(this.rng, 'darter', wave);
      const b = spawnAtEdge(this.rng, 'darter', wave);
      b.x = CONFIG.width - a.x;
      b.y = CONFIG.height - a.y;
      out.push(a, b);
      this.patternLeft -= 1;
    } else {
      out.push(spawnAtEdge(this.rng, type, wave));
    }
    this.patternLeft -= 1;
    this.spawnedThisWave += 1;
    return out;
  }

  get waveDone() {
    return this.budget <= 0 && this.patternLeft <= 0;
  }
}

export function clampToArena(entity, margin) {
  entity.x = clamp(entity.x, margin, CONFIG.width - margin);
  entity.y = clamp(entity.y, margin, CONFIG.height - margin);
}
