// render.js — all canvas art, drawn from code (no image files): terrain tiles
// with seeded variation, class-distinct unit silhouettes, range/danger
// overlays, floating combat numbers, projectiles, title panorama, mini-maps.

import { COLS, ROWS, TILE } from './data.js';
import { key } from './pathfinding.js';

const SIDE = {
  player: { main: '#2f6fb4', dark: '#1d4470', light: '#7fb2e5', trim: '#f0c56a' },
  enemy:  { main: '#b03a34', dark: '#71201c', light: '#e58a86', trim: '#3a2a2a' },
};

function seeded(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- terrain
function drawTile(ctx, ch, x, y, time) {
  const px = x * TILE, py = y * TILE;
  const v = seeded(x, y);
  // grass base (river and bridge paint over it)
  ctx.fillStyle = (x + y) % 2 ? '#6d8f4c' : '#759856';
  if (v > 0.72) ctx.fillStyle = '#7fa35e';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = 'rgba(255,255,220,0.10)';
  for (let i = 0; i < 3; i++) {
    const gx = px + 6 + seeded(x, y, i + 1) * (TILE - 12);
    const gy = py + 6 + seeded(x, y, i + 7) * (TILE - 12);
    ctx.fillRect(gx, gy, 5, 2);
  }
  switch (ch) {
    case 'R': {
      ctx.fillStyle = '#c9b183'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = '#b89c6c';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + seeded(x, y, i + 3) * 44 + 5, py + 6 + seeded(x, y, i + 9) * 44, 7, 3.4);
      ctx.strokeStyle = 'rgba(120,95,55,.5)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      break;
    }
    case 'F': {
      const trees = [[16, 34, 15], [38, 30, 18], [28, 44, 13]];
      for (const [tx, ty, s] of trees) {
        ctx.fillStyle = '#5a4030'; ctx.fillRect(px + tx - 2, py + ty, 4, 8);
        for (let tier = 0; tier < 3; tier++) {
          ctx.fillStyle = ['#2e5d33', '#35703c', '#3f8347'][tier];
          const w = s * (1 - tier * 0.24), top = py + ty - 6 - tier * 9;
          ctx.beginPath();
          ctx.moveTo(px + tx - w / 2, top + 12); ctx.lineTo(px + tx, top - 6); ctx.lineTo(px + tx + w / 2, top + 12);
          ctx.closePath(); ctx.fill();
        }
      }
      break;
    }
    case 'H': {
      ctx.fillStyle = '#8a9a58';
      ctx.beginPath(); ctx.ellipse(px + 29, py + 46, 27, 24, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#97a862';
      ctx.beginPath(); ctx.ellipse(px + 29, py + 42, 20, 18, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(90,105,55,.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px + 29, py + 44, 14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.fillStyle = '#6f7f45';
      ctx.beginPath(); ctx.moveTo(px + 12, py + 44); ctx.lineTo(px + 19, py + 34); ctx.lineTo(px + 25, py + 44); ctx.fill();
      break;
    }
    case '~': {
      const g = ctx.createLinearGradient(px, py, px, py + TILE);
      g.addColorStop(0, '#3d7fb8'); g.addColorStop(1, '#2c639a');
      ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(210,238,255,.65)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 13 + i * 16;
        ctx.beginPath();
        for (let dx = 4; dx <= TILE - 4; dx += 4) {
          const yy = wy + Math.sin(time / 420 + (px + dx) / 13 + i * 1.7) * 2.2;
          if (dx === 4) ctx.moveTo(px + dx, yy); else ctx.lineTo(px + dx, yy);
        }
        ctx.stroke();
      }
      break;
    }
    case '=': {
      ctx.fillStyle = '#3d7fb8'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#a67c4e'; ctx.fillRect(px, py + 7, TILE, TILE - 14);
      ctx.fillStyle = '#8f683e';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 11, py + 7, 2.5, TILE - 14);
      ctx.fillStyle = '#6e4f2c';
      ctx.fillRect(px, py + 5, TILE, 4); ctx.fillRect(px, py + TILE - 9, TILE, 4);
      break;
    }
    case 'T': case 'G': {
      ctx.fillStyle = '#9aa0a8'; ctx.fillRect(px + 3, py + 5, TILE - 6, TILE - 8);
      ctx.fillStyle = '#848b94'; ctx.fillRect(px + 3, py + TILE - 14, TILE - 6, 11);
      ctx.strokeStyle = 'rgba(60,66,74,.6)'; ctx.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 3, py + 5 + i * 12); ctx.lineTo(px + TILE - 3, py + 5 + i * 12); ctx.stroke(); }
      ctx.fillStyle = '#aab1ba';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 5 + i * 13, py + 1, 8, 8);
      if (ch === 'G') {
        ctx.fillStyle = '#5a4030'; ctx.fillRect(px + 19, py + 22, 20, 30);
        ctx.strokeStyle = '#3d2b1f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px + 29, py + 22); ctx.lineTo(px + 29, py + 52); ctx.stroke();
        ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(px + 29, py + 17, 4, 0, 7); ctx.fill();
      } else {
        ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(px + 46, py + 6); ctx.lineTo(px + 46, py + 30); ctx.stroke();
        ctx.fillStyle = '#d9a441';
        ctx.beginPath(); ctx.moveTo(px + 46, py + 6); ctx.lineTo(px + 57, py + 10); ctx.lineTo(px + 46, py + 15); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'V': {
      ctx.fillStyle = '#e6d3ac'; ctx.fillRect(px + 13, py + 26, 32, 24);
      ctx.fillStyle = '#a34a38';
      ctx.beginPath(); ctx.moveTo(px + 9, py + 27); ctx.lineTo(px + 29, py + 12); ctx.lineTo(px + 49, py + 27); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4030'; ctx.fillRect(px + 25, py + 37, 8, 13);
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(px + 16, py + 32, 6, 6); ctx.fillRect(px + 37, py + 32, 6, 6);
      break;
    }
    case 'M': {
      ctx.fillStyle = '#7d838d';
      ctx.beginPath(); ctx.moveTo(px + 2, py + 52); ctx.lineTo(px + 29, py + 6); ctx.lineTo(px + 56, py + 52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#686f79';
      ctx.beginPath(); ctx.moveTo(px + 29, py + 6); ctx.lineTo(px + 56, py + 52); ctx.lineTo(px + 29, py + 52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f7fa';
      ctx.beginPath(); ctx.moveTo(px + 21, py + 20); ctx.lineTo(px + 29, py + 6); ctx.lineTo(px + 37, py + 20);
      ctx.lineTo(px + 32, py + 16); ctx.lineTo(px + 29, py + 21); ctx.lineTo(px + 25, py + 16); ctx.closePath(); ctx.fill();
      break;
    }
  }
  ctx.strokeStyle = 'rgba(30,45,25,.20)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------------------------------------------------------------- units
// One silhouette per class, drawn around (cx, cy) with feet near cy+20*scale.
export function drawUnitShape(ctx, unit, cx, cy, scale = 1, time = 0) {
  const c = SIDE[unit.side];
  const s = scale;
  const bob = Math.sin(time / 420 + unit.id * 1.7) * 1.2 * s;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  // shadow
  ctx.fillStyle = 'rgba(20,30,15,.32)';
  ctx.beginPath(); ctx.ellipse(0, 21, 17, 5, 0, 0, 7); ctx.fill();
  const skin = '#f0c8a0';
  const head = (y = -14, hair = unit.hair) => {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, y, 7, 0, 7); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, y - 1.5, 7, Math.PI, 0); ctx.fill();
    ctx.fillRect(-7, y - 2, 3, 7); ctx.fillRect(4, y - 2, 3, 7);
  };
  const robe = (color, trim) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(11, 20); ctx.lineTo(-11, 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-11, 16, 22, 3.4);
  };
  const torso = (color) => {
    ctx.fillStyle = '#3d3d47'; ctx.fillRect(-6, 8, 5, 12); ctx.fillRect(1.5, 8, 5, 12); // legs
    ctx.fillStyle = color; rr(ctx, -8, -8, 16, 18, 4); ctx.fill();
    ctx.fillStyle = c.trim; ctx.fillRect(-8, 5, 16, 3);
  };
  switch (unit.shape) {
    case 'knight': case 'soldier': {
      torso(c.main);
      // shield
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-5, -6); ctx.lineTo(-5, 8); ctx.lineTo(-10.5, 16); ctx.lineTo(-16, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.trim; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = c.trim; ctx.beginPath(); ctx.arc(-10.5, 2, 2.6, 0, 7); ctx.fill();
      // lance / spear
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(11, 16); ctx.lineTo(15, -22); ctx.stroke();
      ctx.fillStyle = '#d7dde6';
      ctx.beginPath(); ctx.moveTo(13, -20); ctx.lineTo(15.5, -29); ctx.lineTo(17.5, -19); ctx.closePath(); ctx.fill();
      head(-14, '#c8ccd4');
      if (unit.shape === 'knight') { // plume
        ctx.fillStyle = c.light;
        ctx.beginPath(); ctx.ellipse(-2, -22, 8, 3.4, -0.5, 0, 7); ctx.fill();
      }
      break;
    }
    case 'rider': {
      // horse
      ctx.fillStyle = '#6e4f33';
      ctx.beginPath(); ctx.ellipse(0, 9, 19, 8.5, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(16, 0, 6, 9, 0.7, 0, 7); ctx.fill(); // neck
      ctx.beginPath(); ctx.ellipse(21, -6, 7, 4, 0.5, 0, 7); ctx.fill(); // head
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(-14, 13, 4, 9); ctx.fillRect(-5, 14, 4, 8); ctx.fillRect(8, 14, 4, 8); ctx.fillRect(15, 12, 4, 10);
      ctx.beginPath(); ctx.moveTo(-18, 4); ctx.quadraticCurveTo(-25, 12, -21, 21); ctx.lineTo(-16, 12); ctx.closePath(); ctx.fill(); // tail
      ctx.fillStyle = c.main; ctx.fillRect(-8, 1, 16, 7); // saddle cloth
      torso(c.main); ctx.translate(0, -9); head(-14);
      ctx.strokeStyle = '#d7dde6'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(19, -12); ctx.stroke();
      break;
    }
    case 'archer': {
      robe(c.dark, c.main);
      ctx.fillStyle = c.main;
      ctx.beginPath(); ctx.moveTo(-8, -19); ctx.lineTo(8, -19); ctx.lineTo(4, -7); ctx.lineTo(-4, -7); ctx.closePath(); ctx.fill(); // hood
      head(-13);
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(13, -2, 15, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,.9)'; ctx.lineWidth = 1.2;
      const bx = 13 + Math.cos(1.25) * 15;
      ctx.beginPath(); ctx.moveTo(bx, -2 - Math.sin(1.25) * 15); ctx.lineTo(bx, -2 + Math.sin(1.25) * 15); ctx.stroke();
      ctx.strokeStyle = '#d7dde6'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
      break;
    }
    case 'mage': case 'darkmage': {
      robe(unit.shape === 'mage' ? '#5b4a8a' : '#33283f', c.main);
      head(-13);
      ctx.fillStyle = unit.shape === 'mage' ? '#4a3a75' : '#241b30';
      ctx.beginPath(); ctx.moveTo(-11, -17); ctx.lineTo(11, -17); ctx.lineTo(2, -34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.trim; ctx.fillRect(-11, -19, 22, 3);
      // tome + orb
      ctx.fillStyle = '#7a3b2e'; ctx.fillRect(-15, 0, 9, 11);
      ctx.fillStyle = '#f3e8cf'; ctx.fillRect(-14, 1.5, 7, 8);
      const glow = 0.65 + Math.sin(time / 240 + unit.id) * 0.35;
      ctx.fillStyle = unit.shape === 'mage' ? `rgba(255,150,60,${glow})` : `rgba(170,110,255,${glow})`;
      ctx.beginPath(); ctx.arc(13, -6, 5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(11.5, -7.5, 1.8, 0, 7); ctx.fill();
      break;
    }
    case 'cleric': {
      robe('#f6efdd', c.main);
      ctx.fillStyle = c.main; ctx.fillRect(-2, -8, 4, 24);
      head(-14);
      ctx.strokeStyle = '#b08a3e'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(13, 18); ctx.lineTo(13, -20); ctx.stroke();
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(13, -23, 4.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(13, -30); ctx.lineTo(13, -16); ctx.moveTo(8.5, -25); ctx.lineTo(17.5, -25); ctx.stroke();
      break;
    }
    case 'brigand': {
      torso('#6b4a35');
      ctx.fillStyle = skin; ctx.fillRect(-13, -7, 5.5, 13); ctx.fillRect(8, -7, 5.5, 13); // bare arms
      head(-14);
      ctx.fillStyle = '#8c322e'; ctx.fillRect(-7, -19, 14, 3.4); // headband
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 12); ctx.lineTo(17, -14); ctx.stroke();
      ctx.fillStyle = '#c9d1db';
      ctx.beginPath(); ctx.moveTo(16, -16); ctx.quadraticCurveTo(27, -12, 25, -2); ctx.quadraticCurveTo(20, -6, 16.5, -5); ctx.closePath(); ctx.fill();
      break;
    }
    case 'wyvern': {
      const flap = Math.sin(time / 190 + unit.id * 2) * 7;
      ctx.fillStyle = '#5d4a6e';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 3, -2);
        ctx.quadraticCurveTo(dir * 22, -16 - flap, dir * 27, -4 - flap);
        ctx.quadraticCurveTo(dir * 18, -2, dir * 20, 6);
        ctx.quadraticCurveTo(dir * 10, 3, dir * 4, 8);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#6e5a80';
      ctx.beginPath(); ctx.ellipse(0, 4, 9, 13, 0, 0, 7); ctx.fill(); // body
      ctx.beginPath(); ctx.ellipse(6, -12, 4.5, 8, 0.5, 0, 7); ctx.fill(); // neck
      ctx.beginPath(); ctx.ellipse(11, -18, 6.5, 3.6, 0.35, 0, 7); ctx.fill(); // head
      ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(12, -19, 1.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#5d4a6e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-2, 15); ctx.quadraticCurveTo(-12, 22, -19, 17); ctx.stroke(); // tail
      ctx.fillStyle = c.main; rr(ctx, -5, -13, 10, 12, 3); ctx.fill(); // rider
      ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -17, 4.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#d7dde6'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(15, 6); ctx.stroke();
      break;
    }
    default: torso(c.main); head(-14);
  }
  ctx.restore();
}

function drawUnit(ctx, unit, S) {
  const cx = unit.px * TILE + TILE / 2 + (unit.lungeX || 0);
  const cy = unit.py * TILE + TILE / 2 + 4 + (unit.lungeY || 0);
  const isSelected = S.selected === unit;
  if (isSelected) {
    ctx.strokeStyle = `rgba(255,215,94,${0.75 + Math.sin(S.time / 160) * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 24, 8, 0, 0, 7); ctx.stroke();
    const ay = cy - 46 + Math.sin(S.time / 200) * 3;
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.moveTo(cx - 8, ay); ctx.lineTo(cx + 8, ay); ctx.lineTo(cx, ay + 11); ctx.closePath(); ctx.fill();
  }
  ctx.save();
  if (unit.acted && unit.side === 'player' && S.phase === 'player') ctx.filter = 'grayscale(0.75) brightness(0.82)';
  if (unit.flash > 0) ctx.filter = 'brightness(2.1) saturate(0.4)';
  drawUnitShape(ctx, unit, cx, cy, 1, S.time);
  ctx.restore();
  // side ribbon + HP bar + badges
  const bw = 40, bx = cx - bw / 2, by = cy + 25;
  ctx.fillStyle = 'rgba(20,16,10,.78)'; rr(ctx, bx - 1.5, by - 1.5, bw + 3, 8, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxhp);
  ctx.fillStyle = frac > 0.5 ? '#57c46a' : frac > 0.25 ? '#e8b93e' : '#e0524a';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 5, 2); ctx.fill(); }
  ctx.fillStyle = SIDE[unit.side].main;
  ctx.beginPath(); ctx.arc(bx - 6, by + 2.5, 4.6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'left';
  ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3;
  const label = `${unit.hp}`;
  ctx.strokeText(label, bx + bw + 3, by + 6); ctx.fillText(label, bx + bw + 3, by + 6);
  if (unit.boss) {
    ctx.font = '15px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('♛', cx + 17, cy - 26);
  }
  if (unit.lord) {
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 19, cy + 14); ctx.lineTo(cx - 19, cy - 30); ctx.stroke();
    ctx.fillStyle = '#2f6fb4';
    const wave = Math.sin(S.time / 260) * 2;
    ctx.beginPath(); ctx.moveTo(cx - 19, cy - 30); ctx.lineTo(cx - 4, cy - 26 + wave); ctx.lineTo(cx - 19, cy - 21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f0c56a'; ctx.beginPath(); ctx.arc(cx - 15, cy - 25.5 + wave / 2, 2, 0, 7); ctx.fill();
  }
  if (unit.poison > 0) {
    ctx.fillStyle = 'rgba(150,80,200,.92)';
    for (let i = 0; i < 3; i++) {
      const bub = Math.sin(S.time / 300 + i * 2.1 + unit.id) * 2.5;
      ctx.beginPath(); ctx.arc(cx + 15 + i * 5 - 5, cy - 18 - i * 4 + bub, 3.2 - i * 0.5, 0, 7); ctx.fill();
    }
    ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center'; ctx.fillStyle = '#e9d5ff';
    ctx.fillText('PSN', cx + 16, cy - 30);
  }
}

// ---------------------------------------------------------------- board
export function drawBoard(ctx, S) {
  const { map } = S;
  ctx.save();
  if (S.shake > 0) {
    const m = S.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, map[y][x], x, y, S.time);

  // danger zone under everything else
  if (S.danger && S.dangerTiles) {
    ctx.fillStyle = 'rgba(255,42,30,.23)';
    for (const k of S.dangerTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  // selected unit: blue movement, red strike ring
  if (S.moveRange) {
    for (const node of S.moveRange.values()) {
      ctx.fillStyle = 'rgba(55,135,255,.34)';
      ctx.fillRect(node.x * TILE + 1, node.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,205,255,.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(node.x * TILE + 2.5, node.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (S.strikeTiles) {
    for (const k of S.strikeTiles) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,48,36,.30)';
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,170,160,.8)'; ctx.lineWidth = 1.4;
      ctx.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  // heal / target rings
  if (S.targetTiles) {
    for (const t of S.targetTiles) {
      ctx.strokeStyle = t.kind === 'heal' ? '#57c46a' : '#ffd75e';
      ctx.lineWidth = 3;
      const pulse = 3 + Math.sin(S.time / 170) * 1.6;
      ctx.beginPath();
      ctx.ellipse(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2 + 18, 24 - pulse, 8.5 - pulse / 3, 0, 0, 7);
      ctx.stroke();
    }
  }
  // path preview dots
  if (S.pathPreview && S.pathPreview.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    for (const p of S.pathPreview.slice(1)) {
      ctx.beginPath(); ctx.arc(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, 4.5, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(30,70,140,.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  // units, back row first
  const units = S.units.filter(u => u.hp > 0).sort((a, b) => a.py - b.py);
  for (const u of units) drawUnit(ctx, u, S);

  // projectiles
  for (const p of S.projectiles) {
    const x = p.x * TILE + TILE / 2, y = p.y * TILE + TILE / 2 - 8;
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8ddc0'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#d7dde6';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(5, -3.4); ctx.lineTo(5, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = p.kind === 'heal' ? 'rgba(120,230,150,.95)' : 'rgba(255,150,60,.95)';
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(x - 2, y - 2, 2.4, 0, 7); ctx.fill();
    }
  }
  // cursor brackets
  if (S.phase === 'player' && !S.over) {
    const cx = S.cursor.x * TILE, cy = S.cursor.y * TILE;
    const inset = 3 + Math.sin(S.time / 220) * 1.6, len = 15;
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      const bx = cx + ox * TILE + (ox ? -inset : inset), by = cy + oy * TILE + (oy ? -inset : inset);
      ctx.beginPath();
      ctx.moveTo(bx + dx * len, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by + dy * len);
      ctx.stroke();
    }
  }
  // floating numbers
  for (const f of S.floats) {
    const x = f.x * TILE + TILE / 2, y = f.y * TILE + 8 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t * 0.85);
    ctx.font = `bold ${f.big ? 34 : 24}px Georgia`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(25,15,5,.85)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
    ctx.globalAlpha = 1;
  }
  // soft vignette
  const vg = ctx.createRadialGradient(406, 290, 330, 406, 290, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,14,24,.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  ctx.restore();
}

// ---------------------------------------------------------------- portraits & maps
export function drawPortrait(canvas, unit) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, unit.side === 'player' ? '#cfe3f7' : '#f7d5cf');
  g.addColorStop(1, '#f3e8cf');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  drawUnitShape(ctx, { ...unit, id: unit.id || 1 }, w / 2, h / 2 + 8, Math.min(w, h) / 62, 900);
}

const MINI_COLORS = { '.': '#759856', R: '#c9b183', F: '#35703c', H: '#97a862', '~': '#3d7fb8', '=': '#a67c4e', T: '#9aa0a8', V: '#e6d3ac', M: '#7d838d', G: '#d9a441' };
export function drawMiniMap(canvas, chapter) {
  const ctx = canvas.getContext('2d');
  const tw = canvas.width / COLS, th = canvas.height / ROWS;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    ctx.fillStyle = MINI_COLORS[chapter.map[y][x]] || '#759856';
    ctx.fillRect(x * tw, y * th, tw + 0.5, th + 0.5);
    if (chapter.map[y][x] === 'F') {
      ctx.fillStyle = '#2e5d33';
      ctx.beginPath(); ctx.moveTo(x * tw + tw / 2, y * th + 2); ctx.lineTo(x * tw + tw - 3, y * th + th - 2); ctx.lineTo(x * tw + 3, y * th + th - 2); ctx.closePath(); ctx.fill();
    }
  }
  const dot = (x, y, color, star) => {
    ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x * tw + tw / 2, y * th + th / 2, star ? 8 : 6.5, 0, 7); ctx.fill(); ctx.stroke();
    if (star) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.fillText('♛', x * tw + tw / 2, y * th + th / 2 + 4); }
  };
  for (const [x, y] of chapter.deploy) dot(x, y, '#2f6fb4');
  for (const [, x, y, , opts] of chapter.enemies) dot(x, y, '#b03a34', opts.boss);
}

// ---------------------------------------------------------------- title art
export function drawTitleArt(canvas, time = 0) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2b3550'); sky.addColorStop(0.45, '#7a5a6e');
  sky.addColorStop(0.72, '#d98a4e'); sky.addColorStop(1, '#e8b36a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // low sun + clouds
  ctx.fillStyle = 'rgba(255,214,140,.95)';
  ctx.beginPath(); ctx.arc(W * 0.5, H * 0.66, 66, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,120,.35)';
  ctx.beginPath(); ctx.arc(W * 0.5, H * 0.66, 104, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(60,50,80,.5)';
  for (let i = 0; i < 7; i++) {
    const cx = seeded(i, 3) * W, cy = 40 + seeded(i, 8) * 190;
    ctx.beginPath(); ctx.ellipse(cx, cy, 90 + seeded(i, 5) * 80, 15, 0, 0, 7); ctx.fill();
  }
  // mountain layers
  const ridge = (base, amp, color, salt) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 32) {
      const y = base - Math.abs(Math.sin(x / 190 + salt)) * amp - seeded(x / 32, salt) * 26;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  };
  ridge(560, 190, '#4a4668', 1);
  ridge(630, 150, '#3c4a4a', 4);
  // castle silhouette with the ashen banner, left
  ctx.fillStyle = '#232a35';
  ctx.fillRect(96, 420, 150, 190);
  ctx.fillRect(78, 372, 44, 238); ctx.fillRect(222, 372, 44, 238);
  for (let i = 0; i < 4; i++) { ctx.fillRect(78 + i * 12, 358, 8, 16); ctx.fillRect(222 + i * 12, 358, 8, 16); }
  ctx.fillStyle = '#ffd75e';
  for (const [wx, wy] of [[96, 420], [240, 420], [130, 480], [200, 500], [165, 540]]) ctx.fillRect(wx, wy, 7, 11);
  ctx.strokeStyle = '#171d28'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(171, 420); ctx.lineTo(171, 300); ctx.stroke();
  const wave = Math.sin(time / 300) * 7;
  ctx.fillStyle = '#2f6fb4';
  ctx.beginPath(); ctx.moveTo(171, 302);
  ctx.quadraticCurveTo(215, 296 + wave, 262, 308 + wave);
  ctx.quadraticCurveTo(215, 322 + wave, 171, 330);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f0c56a'; ctx.beginPath(); ctx.arc(196, 315 + wave / 2, 8, 0, 7); ctx.fill();
  // wyvern silhouette, right
  const wy = 210 + Math.sin(time / 600) * 12, flap = Math.sin(time / 240) * 26;
  ctx.fillStyle = '#2a2438';
  ctx.save(); ctx.translate(1050, wy);
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dir * 85, -46 - flap, dir * 128, -12 - flap);
    ctx.quadraticCurveTo(dir * 70, 2, dir * 62, 22);
    ctx.quadraticCurveTo(dir * 28, 10, 0, 16);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(0, 8, 17, 30, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(24, -22, 19, 9, 0.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2a2438'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-4, 34); ctx.quadraticCurveTo(-34, 58, -58, 48); ctx.stroke();
  ctx.restore();
  // foreground field + pine rows + two tiny armies facing off
  const field = ctx.createLinearGradient(0, 600, 0, H);
  field.addColorStop(0, '#4d6638'); field.addColorStop(1, '#31461f');
  ctx.fillStyle = field; ctx.fillRect(0, 612, W, H - 612);
  for (let i = 0; i < 26; i++) {
    const x = seeded(i, 21) * W, s = 26 + seeded(i, 22) * 44, y = 640 + seeded(i, 23) * 60;
    if (x > 300 && x < 980) continue;
    ctx.fillStyle = '#22331a';
    ctx.beginPath(); ctx.moveTo(x - s / 2, y); ctx.lineTo(x, y - s * 1.7); ctx.lineTo(x + s / 2, y); ctx.closePath(); ctx.fill();
  }
  const army = (x0, color, dir) => {
    for (let i = 0; i < 9; i++) {
      const x = x0 + dir * (i % 3) * 34 + seeded(i, x0) * 8, y = 700 + Math.floor(i / 3) * 30;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y - 16, 6, 0, 7); ctx.fill();
      ctx.fillRect(x - 6, y - 11, 12, 17);
      ctx.strokeStyle = color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + dir * 8, y + 4); ctx.lineTo(x + dir * 13, y - 26); ctx.stroke();
    }
  };
  army(330, '#1d4470', 1);
  army(950, '#71201c', -1);
  // drifting embers
  for (let i = 0; i < 46; i++) {
    const ex = (seeded(i, 31) * W + time / 28 * (0.4 + seeded(i, 32))) % W;
    const ey = H - ((seeded(i, 33) * H + time / 22) % H);
    ctx.fillStyle = `rgba(255,${150 + Math.floor(seeded(i, 34) * 70)},60,${0.35 + seeded(i, 35) * 0.5})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + seeded(i, 36) * 2, 0, 7); ctx.fill();
  }
}
