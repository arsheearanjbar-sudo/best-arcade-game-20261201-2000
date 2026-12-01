// Every pixel STARWARDEN draws: starfield, beacon, ship, enemies, HUD and screens.
// The HUD is drawn on the canvas so a screenshot always shows the whole game:
// score across the top, lives in the top-left corner, wave in the top-right.
import { CONFIG } from './config.js';

const { width, height, palette } = CONFIG;

export function makeStarfield(rng, count) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng() * width,
      y: rng() * height,
      size: rng() * 1.8 + 0.4,
      twinkle: rng() * Math.PI * 2,
      speed: rng() * 0.6 + 0.2,
    });
  }
  return stars;
}

function drawStarfield(ctx, stars, time) {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);
  for (const star of stars) {
    const alpha = 0.35 + 0.4 * Math.abs(Math.sin(time * star.speed + star.twinkle));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = palette.star;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawBeacon(ctx, time, shield, showRingLabel = true) {
  const b = CONFIG.beacon;
  const pulse = 1 + Math.sin(time * 2.4) * 0.06;
  const glow = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, 130 * pulse);
  glow.addColorStop(0, 'rgba(255, 194, 51, 0.5)');
  glow.addColorStop(0.45, 'rgba(255, 122, 26, 0.18)');
  glow.addColorStop(1, 'rgba(255, 122, 26, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 130 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // The brave ring: kills inside it pay triple. It is drawn, not hidden.
  ctx.strokeStyle = 'rgba(255, 194, 51, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(b.x, b.y, CONFIG.scoring.braveRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (showRingLabel) {
    ctx.fillStyle = 'rgba(255, 194, 51, 0.75)';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BRAVE RING  x3', b.x, b.y + CONFIG.scoring.braveRadius + 16);
  }

  // Shield ring the beacon wears while the player has a shield charge.
  if (shield > 0) {
    ctx.strokeStyle = 'rgba(123, 241, 168, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = palette.beaconCore;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.radius * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.radius * 0.55 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.beaconRing;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.radius + 6, time * 0.8, time * 0.8 + Math.PI * 1.5);
  ctx.stroke();
}

function drawShip(ctx, player) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.aim);
  if (player.shield > 0) {
    ctx.strokeStyle = 'rgba(123, 241, 168, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Engine flame, longer while thrusting.
  if (player.thrusting) {
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(-12, 6);
    ctx.lineTo(-22 - Math.random() * 8, 0);
    ctx.lineTo(-12, -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = palette.player;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, 11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, -11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = palette.playerTrim;
  ctx.beginPath();
  ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, enemy) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(enemy.angle);
  const flash = enemy.flash > 0;
  ctx.fillStyle = flash ? '#ffffff' : enemy.color;
  ctx.strokeStyle = flash ? '#ffffff' : enemy.color;
  ctx.lineWidth = 2;
  const r = enemy.radius;
  const spikes = enemy.spikes;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i / (spikes * 2)) * Math.PI * 2;
    const radius = i % 2 === 0 ? r : r * 0.55;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(5, 6, 15, 0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (enemy.maxHp > 1) {
    // Health pips above armored enemies, so a 3-hit kill is never a surprise.
    ctx.fillStyle = 'rgba(232, 251, 255, 0.9)';
    for (let i = 0; i < enemy.maxHp; i++) {
      ctx.fillStyle = i < enemy.hp ? palette.bulwark : 'rgba(232, 251, 255, 0.25)';
      ctx.fillRect(enemy.x - 14 + i * 10, enemy.y - enemy.radius - 12, 8, 4);
    }
  }
}

function drawBullets(ctx, bullets) {
  for (const bullet of bullets) {
    ctx.fillStyle = palette.bullet;
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 233, 94, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bullet.x - bullet.vx * 0.02, bullet.y - bullet.vy * 0.02);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
  }
}

function drawPowerups(ctx, powerups, time) {
  for (const p of powerups) {
    const bob = Math.sin(p.bob) * 3;
    const blink = p.life < 2 ? (Math.sin(time * 12) > 0 ? 1 : 0.25) : 1;
    ctx.globalAlpha = blink;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = 'rgba(5, 6, 15, 0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.type === 'triple' ? '3x' : p.type === 'shield' ? 'S' : 'N', p.x, p.y + bob + 0.5);
    ctx.font = 'bold 10px monospace';
    ctx.fillText(p.label, p.x, p.y + bob + p.radius + 11);
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }
}

function drawParticles(ctx, field) {
  for (const p of field.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  for (const t of field.texts) {
    ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state) {
  // Score, dead center at the top, big enough to read when shrunk.
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.hud;
  ctx.font = 'bold 30px monospace';
  ctx.fillText(String(state.score).padStart(6, '0'), width / 2, 38);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = palette.hudDim;
  ctx.fillText('SCORE', width / 2, 56);

  // Combo meter under the score while it is alive.
  if (state.combo > 1) {
    const mult = (1 + (state.combo - 1) * CONFIG.scoring.comboStep).toFixed(2).replace(/\.?0+$/, '');
    ctx.fillStyle = '#ffe95e';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`COMBO x${mult}  (${state.combo} kills)`, width / 2, 78);
    ctx.fillStyle = 'rgba(255, 233, 94, 0.35)';
    ctx.fillRect(width / 2 - 60, 86, 120, 5);
    ctx.fillStyle = '#ffe95e';
    ctx.fillRect(width / 2 - 60, 86, 120 * (state.comboTimer / CONFIG.scoring.comboWindow), 5);
  }

  // Lives in the top-left corner: one little ship per life.
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.hudDim;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('LIVES', 20, 24);
  for (let i = 0; i < state.lives; i++) {
    const x = 30 + i * 26;
    const y = 44;
    ctx.fillStyle = palette.player;
    ctx.beginPath();
    ctx.moveTo(x + 10, y);
    ctx.lineTo(x - 7, y + 7);
    ctx.lineTo(x - 3, y);
    ctx.lineTo(x - 7, y - 7);
    ctx.closePath();
    ctx.fill();
  }
  if (state.novas > 0) {
    ctx.fillStyle = palette.powerNova;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`NOVA x${state.novas}  [E]`, 20, 72);
  }

  // Wave in the top-right corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.hud;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`WAVE ${state.wave}`, width - 20, 38);
  ctx.fillStyle = palette.hudDim;
  ctx.font = 'bold 12px monospace';
  const remaining = state.enemiesLeft;
  ctx.fillText(remaining > 0 ? `${remaining} HOSTILES LEFT` : 'WAVE CLEAR!', width - 20, 56);
  if (state.tripleTimer > 0) {
    ctx.fillStyle = palette.powerTriple;
    ctx.fillText(`TRIPLE SHOT ${Math.ceil(state.tripleTimer)}s`, width - 20, 74);
  }
}

function drawBanner(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(5, 6, 15, 0.72)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 54px monospace';
  ctx.fillText(title, width / 2, 240);
  ctx.fillStyle = palette.hud;
  ctx.font = '20px monospace';
  let y = 300;
  for (const line of lines) {
    ctx.fillText(line, width / 2, y);
    y += 34;
  }
}

export function renderTitle(ctx, stars, time, best) {
  drawStarfield(ctx, stars, time);
  // No ring label here: the controls text sits where the label would land.
  drawBeacon(ctx, time, 0, false);
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.hud;
  ctx.font = 'bold 64px monospace';
  ctx.fillText('STARWARDEN', width / 2, 150);
  ctx.fillStyle = '#ffc233';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('DEFEND THE LAST BEACON', width / 2, 186);
  ctx.fillStyle = palette.hud;
  ctx.font = '17px monospace';
  ctx.fillText('WASD / arrows to fly  ·  mouse to aim  ·  hold click or SPACE to fire', width / 2, 470);
  ctx.fillText('E or right-click detonates a NOVA bomb  ·  P pauses  ·  M mutes', width / 2, 498);
  ctx.fillStyle = palette.hudDim;
  ctx.font = '15px monospace';
  ctx.fillText('Kills inside the gold BRAVE RING pay TRIPLE. Chain kills to build your combo.', width / 2, 530);
  ctx.fillText('If a shard reaches the beacon, you lose a life. Guard it with your ship.', width / 2, 554);
  if (best > 0) {
    ctx.fillStyle = '#ffe95e';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`BEST SCORE  ${best}`, width / 2, 592);
  }
  if (Math.sin(time * 4) > -0.2) {
    ctx.fillStyle = '#40e0ff';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('CLICK OR PRESS ENTER TO LAUNCH', width / 2, 420);
  }
}

export function renderPlaying(ctx, game, time) {
  drawStarfield(ctx, game.stars, time);
  drawBeacon(ctx, time, game.player.shield);
  drawPowerups(ctx, game.powerups, time);
  drawBullets(ctx, game.bullets);
  for (const enemy of game.enemies) drawEnemy(ctx, enemy);
  drawShip(ctx, game.player);
  drawParticles(ctx, game.particles);
  drawHud(ctx, game);
  if (game.deathFlash > 0) {
    ctx.globalAlpha = game.deathFlash * 0.5;
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  if (game.waveBannerTimer > 0) {
    ctx.globalAlpha = Math.min(1, game.waveBannerTimer);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#40e0ff';
    ctx.font = 'bold 40px monospace';
    ctx.fillText(`WAVE ${game.wave}`, width / 2, 300);
    ctx.globalAlpha = 1;
  }
  if (game.paused) {
    drawBanner(ctx, 'PAUSED', ['Press P to keep flying', 'M mutes the sound'], '#40e0ff');
  }
}

export function renderGameOver(ctx, game, time) {
  drawStarfield(ctx, game.stars, time);
  drawBeacon(ctx, time, 0);
  drawParticles(ctx, game.particles);
  const reason = game.deathCause === 'beacon'
    ? 'A VOID SHARD REACHED THE BEACON'
    : 'YOUR SHIP WAS DESTROYED';
  const lines = [
    reason,
    '',
    `FINAL SCORE   ${game.score}`,
    `WAVE REACHED  ${game.wave}`,
    `BEST COMBO    x${game.bestCombo}`,
    `SHARDS DOWN   ${game.kills}`,
    '',
    'Press R or ENTER to fly again — instant restart',
  ];
  drawBanner(ctx, 'GAME OVER', lines, '#ff4d6d');
  if (game.score >= game.best && game.score > 0) {
    ctx.fillStyle = '#ffe95e';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('★ NEW BEST SCORE ★', width / 2, 560);
  }
}
