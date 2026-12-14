// ai.js — enemy decision-making. Each enemy scores every (destination, target)
// pair it can reach: expected damage, kill shots, soft-target preference
// (clerics and archers first), counterattack risk and terrain cover all count.
// 'guard' units hold their post until a foe is in reach, 'aggro' units advance
// on the nearest companion, 'hunter' units never stop coming.

import { movementRange, pathTo, manhattan, key } from './pathfinding.js';
import { forecast, expectedDamage, terrainBonus } from './combat.js';

const SOFT = { cleric: 8, archer: 5, mage: 5, cavalier: 2 };

export function chooseAction(map, units, unit) {
  const range = movementRange(map, units, unit);
  const dests = [...range.values()];
  const players = units.filter(u => u.side === 'player' && u.hp > 0);
  if (!players.length) return { kind: 'wait', dest: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }] };
  // 'aggro' units hold until a companion comes within their aggro radius,
  // so the opening deploy is never punished before the player has moved.
  if (unit.ai === 'aggro' && Math.min(...players.map(p => manhattan(unit.x, unit.y, p.x, p.y))) > 5) {
    return { kind: 'wait', dest: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }] };
  }

  // Healers mend the most wounded ally they can reach, else keep their distance.
  if (unit.weapon.heal) {
    let best = null;
    for (const dest of dests) {
      for (const ally of units) {
        if (ally.side !== 'enemy' || ally.hp <= 0 || ally === unit) continue;
        const missing = ally.maxhp - ally.hp;
        if (missing < 4) continue;
        const d = manhattan(dest.x, dest.y, ally.x, ally.y);
        if (d < 1 || d > 2) continue;
        const score = missing * 2 - dest.cost;
        if (!best || score > best.score) best = { score, dest, target: ally };
      }
    }
    if (best) return finish(range, best.dest, 'heal', best.target);
  }

  // Score every attack the unit could make this turn.
  let best = null;
  for (const dest of dests) {
    const cover = terrainBonus(map, unit, dest.x, dest.y).avoid / 10;
    for (const target of players) {
      const d = manhattan(dest.x, dest.y, target.x, target.y);
      if (d < unit.weapon.min || d > unit.weapon.max) continue;
      const fc = forecast(map, unit, target, dest.x, dest.y);
      const dealt = expectedDamage(fc.att);
      const taken = expectedDamage(fc.counter);
      let score = dealt * 2.2 - taken * 1.5 + cover + fc.att.hit / 25;
      if (fc.att.dmg * fc.att.strikes >= target.hp) score += 45 + fc.att.hit * 0.5; // kill shot
      if (dealt >= target.hp) score += 30;
      score += SOFT[target.cls] || 0;
      if (target.lord) score += 6;
      score += (1 - target.hp / target.maxhp) * 10;      // finish the wounded
      if (unit.weapon.poison && !target.poison) score += 7;
      // Ranged units hate ending their turn next to a healthy melee foe.
      if (unit.weapon.min > 1) {
        for (const p of players) {
          if (p.weapon.max === 1 && manhattan(dest.x, dest.y, p.x, p.y) === 1) score -= 9;
        }
      }
      if (!best || score > best.score) best = { score, dest, target };
    }
  }
  if (best) return finish(range, best.dest, 'attack', best.target);

  // No attack available. Guards hold; the wounded seek a fort; the rest advance.
  if (unit.ai === 'guard') {
    return { kind: 'wait', dest: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }] };
  }
  let bestDest = null;
  for (const dest of dests) {
    const nearest = Math.min(...players.map(p => manhattan(dest.x, dest.y, p.x, p.y)));
    const cover = terrainBonus(map, unit, dest.x, dest.y);
    let score = -nearest * 3 + cover.avoid / 8 + cover.def;
    if (unit.hp < unit.maxhp * 0.45 && cover.heal > 0) score += 14; // fall back and mend
    if (nearest <= unit.weapon.max + 1) score += 2;                   // threaten next turn
    if (!bestDest || score > bestDest.score) bestDest = { score, dest };
  }
  return finish(range, bestDest.dest, 'advance', null);
}

function finish(range, dest, kind, target) {
  return { kind, dest: { x: dest.x, y: dest.y }, path: pathTo(range, dest.x, dest.y), target };
}

// Tiles an enemy could strike next turn — used to warn via the danger zone
// and to keep ranged player units honest. (pathfinding.dangerZone unions these.)
export function threatTiles(map, units, unit) {
  const range = movementRange(map, units, unit);
  const out = new Set();
  for (const dest of range.values()) {
    for (let dx = -unit.weapon.max; dx <= unit.weapon.max; dx++) {
      for (let dy = -unit.weapon.max; dy <= unit.weapon.max; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d >= unit.weapon.min && d <= unit.weapon.max) out.add(key(dest.x + dx, dest.y + dy));
      }
    }
  }
  return out;
}
