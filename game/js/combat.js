// combat.js — the numbers behind every fight: weapon triangle, hit / crit /
// damage forecasts, strike order (with follow-up doubles and counterattacks),
// XP awards and level-up growth rolls. Pure functions; main.js animates them.

import { TERRAIN } from './data.js';
import { manhattan } from './pathfinding.js';

const BEATS = { sword: 'axe', axe: 'lance', lance: 'sword' };

export function triangleBonus(att, def) {
  if (BEATS[att.weapon.kind] === def.weapon.kind) return { hit: 10, dmg: 1 };
  if (BEATS[def.weapon.kind] === att.weapon.kind) return { hit: -10, dmg: -1 };
  return { hit: 0, dmg: 0 };
}

export function terrainBonus(map, unit, x = unit.x, y = unit.y) {
  if (unit.flying) return { avoid: 0, def: 0, heal: 0 };
  const t = TERRAIN[map[y][x]];
  return { avoid: t.avoid, def: t.def, heal: t.heal };
}

export function avoidOf(map, unit, x, y) {
  return unit.spd * 2 + unit.lck + terrainBonus(map, unit, x, y).avoid;
}

// One side's line in a forecast: damage per strike, strikes, hit %, crit %.
export function strikeLine(map, att, def, attX = att.x, attY = att.y, defX = def.x, defY = def.y) {
  const tri = triangleBonus(att, def);
  let might = att.weapon.might;
  if (att.weapon.antiFlyer && def.flying) might *= 3;
  const guard = att.weapon.magic ? def.res : def.def + terrainBonus(map, def, defX, defY).def;
  const dmg = Math.max(0, att.pow + might + tri.dmg - guard);
  let hit = att.weapon.hit + att.skl * 2 + att.lck + tri.hit - avoidOf(map, def, defX, defY);
  // Archers on a hill shoot truer.
  if (att.weapon.kind === 'bow' && map[attY][attX] === 'H') hit += 10;
  hit = Math.max(0, Math.min(100, hit));
  const crit = Math.max(0, Math.min(100, Math.floor(att.skl / 2) + att.weapon.crit - def.lck));
  const strikes = att.spd - def.spd >= 4 ? 2 : 1;
  return { dmg, hit, crit, strikes, effective: !!(att.weapon.antiFlyer && def.flying) };
}

export function canCounter(att, def) {
  const d = manhattan(att.x, att.y, def.x, def.y);
  return d >= def.weapon.min && d <= def.weapon.max && def.weapon.kind !== 'staff';
}

export function forecast(map, att, def, attX = att.x, attY = att.y) {
  return {
    att: strikeLine(map, att, def, attX, attY),
    counter: canCounter({ ...att, x: attX, y: attY }, def) ? strikeLine(map, def, att, def.x, def.y, attX, attY) : null,
  };
}

// Expected damage of a strike line — the AI's favourite number.
export function expectedDamage(line) {
  if (!line) return 0;
  const critMult = 1 + (line.crit / 100) * 2;
  return line.dmg * line.strikes * (line.hit / 100) * critMult;
}

// Resolve a whole exchange into an ordered list of strike events for main.js
// to animate: attacker, defender counter (if able and alive), follow-ups.
export function resolveCombat(map, att, def, rng = Math.random) {
  const fc = forecast(map, att, def);
  const events = [];
  const roll = (who, target, line) => {
    const hit = rng() * 100 < line.hit;
    const crit = hit && rng() * 100 < line.crit;
    const dmg = hit ? line.dmg * (crit ? 3 : 1) : 0;
    events.push({ who, target, hit, crit, dmg, poison: !!(hit && who.weapon.poison && dmg > 0) });
    return dmg;
  };
  let defHp = def.hp, attHp = att.hp;
  defHp -= roll(att, def, fc.att);
  if (defHp > 0 && fc.counter) attHp -= roll(def, att, fc.counter);
  if (defHp > 0 && attHp > 0 && fc.att.strikes > 1) defHp -= roll(att, def, fc.att);
  if (defHp > 0 && attHp > 0 && fc.counter && fc.counter.strikes > 1) attHp -= roll(def, att, fc.counter);
  return events;
}

// XP: chip damage teaches a little, a kill teaches a lot, bosses most of all.
// Healing earns steady XP so Mira keeps pace with the front line.
export function xpFor(att, def, killed) {
  if (def.side === att.side) return 18; // healing an ally
  const levelGap = def.level - att.level;
  let xp = killed ? 34 + levelGap * 4 : 11 + levelGap * 2;
  if (killed && def.boss) xp += 26;
  return Math.max(4, Math.min(100, xp));
}

// Roll a level-up against class growths; returns {stat: gain} for the card.
export function rollLevelUp(unit, rng = Math.random) {
  const gains = {};
  for (const stat of ['hp', 'pow', 'skl', 'spd', 'def', 'res', 'lck']) {
    if (rng() * 100 < unit.growth[stat]) gains[stat] = 1;
  }
  if (Object.keys(gains).length === 0) gains.hp = 1; // never an empty level
  return gains;
}

export function applyLevelUp(unit, gains) {
  unit.level += 1;
  for (const [stat, gain] of Object.entries(gains)) {
    if (stat === 'hp') { unit.maxhp += gain; unit.hp += gain; }
    else unit[stat] += gain;
  }
}
