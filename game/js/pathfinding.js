// pathfinding.js — Dijkstra movement ranges over terrain costs, attack-range
// rings, and the enemy "danger zone" (every tile any enemy could strike).
// Units block: you may pass through allies, never through enemies, and you
// may only stop on an empty tile.

import { COLS, ROWS, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(map, x, y) { return TERRAIN[map[y][x]]; }

export function moveCost(map, unit, x, y) {
  if (unit.flying) return 1;
  let cost = terrainAt(map, x, y).cost;
  if (cost >= 99) return 99;
  // Cavalry pay extra in woods and hills — roads and bridges are their home.
  if (unit.cls === 'cavalier' && (map[y][x] === 'F' || map[y][x] === 'H')) cost += 1;
  return cost;
}

// Returns Map key -> {x, y, cost, prev} for every tile the unit can stop on
// (including its start), plus parent links so a path can be replayed.
export function movementRange(map, units, unit) {
  const occupied = new Map();
  for (const u of units) if (u.hp > 0 && u !== unit) occupied.set(key(u.x, u.y), u);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = moveCost(map, unit, nx, ny);
      if (step >= 99) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.side !== unit.side) continue; // enemies wall you off
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x: nx, y: ny, cost, prev: key(cur.x, cur.y) };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Cannot stop on an ally's tile.
  for (const [k, node] of [...best]) {
    const occ = occupied.get(k);
    if (occ && !(node.x === unit.x && node.y === unit.y)) best.delete(k);
  }
  return best;
}

export function pathTo(range, x, y) {
  const path = [];
  let node = range.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? range.get(node.prev) : null;
  }
  return path;
}

// Every tile within [min,max] Manhattan range of any of the given origins.
export function ringTiles(origins, min, max) {
  const out = new Set();
  for (const o of origins) {
    for (let dx = -max; dx <= max; dx++) {
      for (let dy = -max; dy <= max; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < min || d > max) continue;
        const x = o.x + dx, y = o.y + dy;
        if (inBounds(x, y)) out.add(key(x, y));
      }
    }
  }
  return out;
}

// Red strike tiles shown while a unit is selected: everywhere it could attack
// from any tile it can reach, minus the blue movement tiles themselves.
export function attackTilesFrom(map, units, unit, range) {
  const origins = [...range.values()];
  const ring = ringTiles(origins, unit.weapon.min, unit.weapon.max);
  for (const k of range.keys()) ring.delete(k);
  return ring;
}

// The danger zone: union over living enemies of (their movement + weapon ring).
export function dangerZone(map, units) {
  const danger = new Set();
  for (const e of units) {
    if (e.side !== 'enemy' || e.hp <= 0) continue;
    const range = movementRange(map, units, e);
    for (const k of ringTiles([...range.values()], e.weapon.min, e.weapon.max)) danger.add(k);
  }
  return danger;
}
