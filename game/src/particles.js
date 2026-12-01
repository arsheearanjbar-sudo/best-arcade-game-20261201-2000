// Particles and floating score text: the juice that makes a hit feel like a hit.
import { range } from './rng.js';

export class ParticleField {
  constructor() {
    this.particles = [];
    this.texts = [];
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = range(Math.random, speed * 0.3, speed);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: range(Math.random, 0.35, 0.8),
        maxLife: 0.8,
        size: range(Math.random, 2, 5),
        color,
      });
    }
  }

  ring(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * 260,
        vy: Math.sin(angle) * 260,
        life: 0.6,
        maxLife: 0.6,
        size: 4,
        color,
      });
    }
  }

  scoreText(x, y, text, color) {
    this.texts.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.y -= 42 * dt;
      t.life -= dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  clear() {
    this.particles = [];
    this.texts = [];
  }
}
