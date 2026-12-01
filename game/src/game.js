// STARWARDEN's state machine and update loop: one rule, learned in ten seconds.
// Fly, aim, shoot. Nothing may touch the beacon. Kills near the beacon pay triple,
// chained kills build a combo, and every wave spends its budget on harder patterns.
import { CONFIG } from './config.js';
import { makeRng, angleTo, clamp, distance } from './rng.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { WaveDirector, updateEnemy, makeEnemy } from './enemies.js';
import { ParticleField } from './particles.js';
import { makePowerup, maybeDrop, updatePowerup, POWERUP_TYPES } from './powerups.js';
import { makeStarfield, renderTitle, renderPlaying, renderGameOver } from './render.js';

export class Game {
  constructor(canvas, query) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.rng = makeRng(query.seed ?? 1337);
    this.input = new Input(canvas);
    this.sound = new SoundBank();
    this.stars = makeStarfield(this.rng, 130);
    this.particles = new ParticleField();
    this.director = new WaveDirector(this.rng);
    this.mode = 'title';
    this.best = 0;
    try {
      this.best = Number(window.localStorage.getItem('starwarden-best') || 0) || 0;
    } catch {
      this.best = 0;
    }
    this.time = 0;
    this.resetRun();
    this.shotMode = query.shot || null;
    if (this.shotMode === 'play') this.setupShotPlay();
    else if (this.shotMode === 'over') this.setupShotOver();
    else if (this.shotMode === 'title') this.mode = 'title';
  }

  resetRun() {
    this.score = 0;
    this.lives = CONFIG.player.startLives;
    this.wave = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.kills = 0;
    this.novas = 1;
    this.tripleTimer = 0;
    this.enemies = [];
    this.bullets = [];
    this.powerups = [];
    this.particles.clear();
    this.deathCause = null;
    this.deathFlash = 0;
    this.waveBannerTimer = 0;
    this.fireTimer = 0;
    this.paused = false;
    this.waveClearTimer = 0;
    this.player = {
      x: CONFIG.width / 2,
      y: CONFIG.height / 2 + 170,
      vx: 0,
      vy: 0,
      aim: -Math.PI / 2,
      radius: CONFIG.player.radius,
      shield: 0,
      thrusting: false,
      invulnerable: 0,
    };
    this.director.startWave(1);
  }

  get enemiesLeft() {
    return this.enemies.length + (this.director.waveDone ? 0 : this.director.budget + this.director.patternLeft);
  }

  // Screenshot mode: a busy mid-action frame, wave 4, score on the board.
  setupShotPlay() {
    this.mode = 'playing';
    this.score = 1840;
    this.lives = 2;
    this.wave = 4;
    this.combo = 5;
    this.comboTimer = 1.8;
    this.novas = 2;
    this.tripleTimer = 6;
    this.kills = 27;
    this.player.x = 300;
    this.player.y = 430;
    this.player.aim = angleTo(300, 430, 620, 260);
    const spots = [
      ['shard', 620, 260], ['darter', 700, 180], ['splitter', 540, 150],
      ['shard', 760, 340], ['bulwark', 420, 210], ['darter', 660, 430],
      ['shard', 350, 120], ['mini', 590, 320], ['shard', 820, 240],
    ];
    for (const [type, x, y] of spots) this.enemies.push(makeEnemy(type, x, y, 4));
    this.bullets.push(
      { x: 380, y: 400, vx: 480, vy: -280, radius: 4 },
      { x: 400, y: 380, vx: 520, vy: -200, radius: 4 },
      { x: 360, y: 415, vx: 430, vy: -330, radius: 4 },
    );
    this.powerups.push(makePowerup(this.rng, 700, 500));
    this.particles.burst(620, 260, '#ff4d6d', 18, 200);
    this.particles.scoreText(620, 230, '+300 BRAVE!', '#ffe95e');
    this.particles.scoreText(540, 130, '+200', '#e8fbff');
    this.director.startWave(4);
    this.director.budget = 7;
    // Let the scene settle for a second of simulated play so motion reads.
    for (let i = 0; i < 45; i++) this.update(1 / 60, true);
    this.mode = 'playing';
    this.waveBannerTimer = 0;
  }

  // Screenshot mode: the game-over screen with a final score.
  setupShotOver() {
    this.mode = 'over';
    this.score = 5230;
    this.wave = 7;
    this.bestCombo = 12;
    this.kills = 96;
    this.deathCause = 'beacon';
    this.particles.burst(480, 320, '#ff7a1a', 40, 320);
    this.particles.burst(480, 320, '#ffc233', 24, 180);
    for (let i = 0; i < 30; i++) this.particles.update(1 / 60);
  }

  startRun() {
    this.resetRun();
    this.mode = 'playing';
    this.sound.ensure();
    this.sound.startMusic();
    this.sound.waveHorn();
    this.waveBannerTimer = 2;
  }

  loseLife(cause) {
    if (this.player.invulnerable > 0) return;
    this.deathFlash = 1;
    this.sound.hurt();
    this.particles.ring(this.player.x, this.player.y, '#ff4d6d', 26);
    if (this.player.shield > 0) {
      // A shield eats the hit instead of a life: the reason is shown, not hidden.
      this.player.shield -= 1;
      this.player.invulnerable = 1.2;
      this.particles.scoreText(this.player.x, this.player.y - 30, 'SHIELD HELD!', '#7bf1a8');
      return;
    }
    this.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.player.invulnerable = 2;
    this.player.x = CONFIG.width / 2;
    this.player.y = CONFIG.height / 2 + 170;
    this.player.vx = 0;
    this.player.vy = 0;
    if (this.lives <= 0) this.endRun(cause);
  }

  endRun(cause) {
    this.mode = 'over';
    this.deathCause = cause;
    this.sound.gameOver();
    this.particles.ring(CONFIG.beacon.x, CONFIG.beacon.y, '#ff7a1a', 40);
    if (this.score > this.best) {
      this.best = this.score;
      try {
        window.localStorage.setItem('starwarden-best', String(this.best));
      } catch {
        // Best score is a nicety; a blocked store must never break the game.
      }
    }
  }

  addScore(base, x, y, brave) {
    const mult = 1 + (this.combo > 0 ? (this.combo - 1) * CONFIG.scoring.comboStep : 0);
    const capped = Math.min(mult, CONFIG.scoring.comboCap);
    const points = Math.round(base * (brave ? CONFIG.scoring.braveMultiplier : 1) * capped);
    this.score += points;
    this.particles.scoreText(x, y - 14, `+${points}${brave ? ' BRAVE!' : ''}`, brave ? '#ffe95e' : '#e8fbff');
    return points;
  }

  detonateNova() {
    if (this.mode !== 'playing' || this.novas <= 0 || this.paused) return;
    this.novas -= 1;
    this.sound.nova();
    this.particles.ring(this.player.x, this.player.y, '#ff4d6d', 48);
    const beacon = CONFIG.beacon;
    for (const enemy of [...this.enemies]) {
      this.killEnemy(enemy, false);
    }
    this.enemies = [];
    this.particles.scoreText(beacon.x, beacon.y - 70, 'NOVA!', '#ff4d6d');
  }

  killEnemy(enemy, awardPoints = true) {
    const idx = this.enemies.indexOf(enemy);
    if (idx >= 0) this.enemies.splice(idx, 1);
    this.particles.burst(enemy.x, enemy.y, enemy.color, enemy.type === 'bulwark' ? 26 : 14, 220);
    this.sound.explode();
    if (enemy.type === 'splitter') {
      for (let i = 0; i < 2; i++) {
        const mini = makeEnemy('mini', enemy.x + (i === 0 ? -14 : 14), enemy.y, this.wave);
        this.enemies.push(mini);
      }
    }
    if (!awardPoints) return;
    this.kills += 1;
    this.combo += 1;
    this.comboTimer = CONFIG.scoring.comboWindow;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const brave = distance(enemy.x, enemy.y, CONFIG.beacon.x, CONFIG.beacon.y) <= CONFIG.scoring.braveRadius;
    this.addScore(enemy.score, enemy.x, enemy.y, brave);
    const drop = maybeDrop(this.rng, enemy.x, enemy.y);
    if (drop) this.powerups.push(drop);
  }

  fireBullet() {
    const p = this.player;
    const spread = this.tripleTimer > 0 ? [-0.16, 0, 0.16] : [0];
    for (const offset of spread) {
      const angle = p.aim + offset;
      this.bullets.push({
        x: p.x + Math.cos(angle) * 20,
        y: p.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * CONFIG.player.bulletSpeed,
        vy: Math.sin(angle) * CONFIG.player.bulletSpeed,
        radius: CONFIG.player.bulletRadius,
      });
    }
    this.sound.shoot();
  }

  update(dt, simulated = false) {
    this.time += dt;
    this.deathFlash = Math.max(0, this.deathFlash - dt * 2.2);
    this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    this.particles.update(dt);
    if (this.mode === 'over') return;
    if (this.mode === 'title') return;

    const input = this.input;

    // Pause, mute and nova are handled before the paused gate, or P could never unpause.
    if (!simulated) {
      if (input.wasPressed('p')) this.paused = !this.paused;
      if (input.wasPressed('m')) this.sound.toggleMute();
      if (input.wasPressed('e') || input.wasPressed('nova')) this.detonateNova();
    }
    if (this.paused) return;

    const p = this.player;
    const cfg = CONFIG.player;

    // Movement: acceleration with drag, so the ship answers the same frame.
    const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    p.thrusting = ax !== 0 || ay !== 0;
    p.vx += ax * cfg.accel * dt;
    p.vy += ay * cfg.accel * dt;
    p.vx *= Math.pow(cfg.drag, dt * 60);
    p.vy *= Math.pow(cfg.drag, dt * 60);
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > cfg.maxSpeed) {
      p.vx = (p.vx / speed) * cfg.maxSpeed;
      p.vy = (p.vy / speed) * cfg.maxSpeed;
    }
    p.x = clamp(p.x + p.vx * dt, 20, CONFIG.width - 20);
    p.y = clamp(p.y + p.vy * dt, 20, CONFIG.height - 20);
    p.aim = angleTo(p.x, p.y, input.mouseX, input.mouseY);
    p.invulnerable = Math.max(0, p.invulnerable - dt);

    this.fireTimer -= dt;
    if (input.firing && this.fireTimer <= 0) {
      this.fireBullet();
      this.fireTimer = cfg.fireInterval;
    }
    this.tripleTimer = Math.max(0, this.tripleTimer - dt);

    // Combo decays if the player stops killing.
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Bullets fly, then die off-screen.
    for (const bullet of this.bullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
    }
    this.bullets = this.bullets.filter(
      (b) => b.x > -20 && b.x < CONFIG.width + 20 && b.y > -20 && b.y < CONFIG.height + 20,
    );

    // Spawn the wave, then steer every enemy at the beacon.
    const spawned = this.director.update(dt, this.wave, this.enemies);
    this.enemies.push(...spawned);
    for (const enemy of [...this.enemies]) {
      const reached = updateEnemy(enemy, dt, this.wave);
      if (reached) {
        // A shard at the beacon costs a life and the shard is gone: clear reason, clear cost.
        this.enemies.splice(this.enemies.indexOf(enemy), 1);
        this.particles.burst(CONFIG.beacon.x, CONFIG.beacon.y, '#ff7a1a', 20, 240);
        this.particles.scoreText(CONFIG.beacon.x, CONFIG.beacon.y - 60, 'BEACON HIT!', '#ff4d6d');
        this.loseLife('beacon');
        if (this.mode !== 'playing') return;
      }
    }

    // Bullet hits: one bullet, one enemy, no double counting.
    for (const bullet of [...this.bullets]) {
      for (const enemy of [...this.enemies]) {
        if (distance(bullet.x, bullet.y, enemy.x, enemy.y) <= bullet.radius + enemy.radius) {
          this.bullets.splice(this.bullets.indexOf(bullet), 1);
          enemy.hp -= 1;
          enemy.flash = 1;
          this.sound.hit();
          if (enemy.hp <= 0) this.killEnemy(enemy);
          break;
        }
      }
    }

    // Enemy rams the ship.
    if (p.invulnerable <= 0) {
      for (const enemy of [...this.enemies]) {
        if (distance(p.x, p.y, enemy.x, enemy.y) <= p.radius + enemy.radius - 2) {
          this.enemies.splice(this.enemies.indexOf(enemy), 1);
          this.particles.burst(enemy.x, enemy.y, enemy.color, 18, 240);
          this.loseLife('ship');
          break;
        }
      }
    }

    // Power-up pickups.
    for (const powerup of [...this.powerups]) {
      if (!updatePowerup(powerup, dt)) {
        this.powerups.splice(this.powerups.indexOf(powerup), 1);
        continue;
      }
      if (distance(p.x, p.y, powerup.x, powerup.y) <= p.radius + powerup.radius) {
        this.powerups.splice(this.powerups.indexOf(powerup), 1);
        this.sound.pickup();
        this.particles.scoreText(p.x, p.y - 28, powerup.label, powerup.color);
        if (powerup.type === 'triple') this.tripleTimer = POWERUP_TYPES.triple.duration;
        else if (powerup.type === 'shield') p.shield = Math.min(2, p.shield + 1);
        else if (powerup.type === 'nova') this.novas = Math.min(3, this.novas + 1);
      }
    }

    // Wave cleared: bonus, a breath, then the next wave, harder.
    if (this.director.waveDone && this.enemies.length === 0) {
      this.waveClearTimer += dt;
      if (this.waveClearTimer > 1.2) {
        this.waveClearTimer = 0;
        this.score += CONFIG.scoring.waveClearBonus;
        this.particles.scoreText(CONFIG.width / 2, 200, `WAVE CLEAR +${CONFIG.scoring.waveClearBonus}`, '#ffe95e');
        this.wave += 1;
        this.director.startWave(this.wave);
        this.waveBannerTimer = 2;
        this.sound.waveHorn();
      }
    } else {
      this.waveClearTimer = 0;
    }
  }

  render() {
    const ctx = this.ctx;
    if (this.mode === 'title') renderTitle(ctx, this.stars, this.time, this.best);
    else if (this.mode === 'over') renderGameOver(ctx, this, this.time);
    else renderPlaying(ctx, this, this.time);
    // Invulnerability blink: the ship flickers while it cannot be hit.
    if (this.mode === 'playing' && this.player.invulnerable > 0 && Math.sin(this.time * 20) > 0) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#40e0ff';
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  frame(dt) {
    const input = this.input;
    if (this.mode === 'title') {
      if (input.wasPressed('enter') || input.mouseDown) this.startRun();
    } else if (this.mode === 'over') {
      if (input.wasPressed('r') || input.wasPressed('enter')) this.startRun();
      if (input.mouseDown) this.startRun();
    } else if (this.mode === 'playing') {
      this.update(dt);
    }
    this.render();
    const status = document.getElementById('status');
    if (status) {
      status.textContent = this.mode === 'playing'
        ? `Score ${this.score}, wave ${this.wave}, ${this.lives} lives.`
        : this.mode === 'over'
          ? `Game over. Final score ${this.score}, wave ${this.wave}.`
          : 'STARWARDEN title screen. Press Enter to launch.';
    }
    input.endFrame();
  }
}
