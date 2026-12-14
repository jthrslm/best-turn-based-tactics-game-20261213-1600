// state.js — the single mutable game state, unit construction from class
// tables, chapter setup, and campaign persistence in localStorage
// (unlocked chapters, companion levels/stats, permanent deaths).

import { CHAPTERS, CLASSES, COMPANY, WEAPONS, ENEMY_NAMES } from './data.js';

const SAVE_KEY = 'ashen-banner-save-v1';

export const S = {
  screen: 'title',          // title | chapters | how | battle
  chapterIdx: 0,
  map: null,
  units: [],
  turn: 1,
  phase: 'player',          // player | enemy
  busy: false,              // animation / AI running: input locked
  over: false,
  cursor: { x: 1, y: 4 },
  selected: null,           // unit being ordered
  mode: 'idle',             // idle | move | menu | target | forecast
  moveRange: null,          // Map from pathfinding.movementRange
  strikeTiles: null,        // Set of red tiles for the selected unit
  danger: false,
  dangerTiles: null,
  hoverTarget: null,        // enemy/ally under cursor for forecast
  pendingAction: null,      // 'attack' | 'heal'
  origin: null,             // where the selected unit stood before moving (cancel)
  log: [],
  floats: [],               // floating damage/heal numbers {x,y,text,color,t}
  projectiles: [],          // arrows / magic bolts in flight
  shake: 0,
  time: 0,
  shot: 0,                  // screenshot staging mode (?shot=1..4), 0 = normal play
  campaign: loadCampaign(),
  snapshot: null,           // campaign copy at chapter start (defeat restores it)
};

function freshCampaign() {
  const roster = {};
  for (const c of COMPANY) roster[c.name] = { level: 1, xp: 0, alive: true, bonus: {} };
  return { unlocked: 1, roster, wins: 0 };
}

export function loadCampaign() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.roster) return parsed;
    }
  } catch { /* private mode etc: play unsaved */ }
  return freshCampaign();
}

export function saveCampaign() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.campaign)); } catch { /* unsaved */ }
}

export function resetCampaign() {
  S.campaign = freshCampaign();
  saveCampaign();
}

let nextId = 1;
export function makeUnit({ name, cls, side, x, y, level = 1, weapon, lord, boss, ai, hair }) {
  const c = CLASSES[cls];
  const unit = {
    id: nextId++, name, cls, side, x, y, level,
    className: c.name, shape: c.shape, flying: !!c.flying, mov: c.mov,
    weapon: WEAPONS[weapon || c.weapon],
    growth: c.growth, lord: !!lord, boss: !!boss, ai: ai || 'aggro',
    hair: hair || '#3a2a1a',
    maxhp: c.base.hp, hp: c.base.hp,
    pow: c.base.pow, skl: c.base.skl, spd: c.base.spd,
    def: c.base.def, res: c.base.res, lck: c.base.lck,
    xp: 0, acted: false, poison: 0, tonics: 3,
    px: x, py: y,           // render position (tweened during movement)
    lunge: 0, flash: 0,     // combat animation offsets
  };
  // Enemy levels are baked in as flat growth so later chapters bite harder.
  if (side === 'enemy' && level > 1) {
    const n = level - 1;
    unit.maxhp += Math.round(n * 1.2); unit.hp = unit.maxhp;
    unit.pow += Math.floor(n * 0.6); unit.skl += Math.floor(n * 0.6);
    unit.spd += Math.floor(n * 0.6); unit.def += Math.floor(n * 0.6);
    unit.res += Math.floor(n * 0.4); unit.lck += Math.floor(n * 0.3);
  }
  if (boss) { unit.maxhp += 6; unit.hp += 6; unit.pow += 1; unit.def += 1; unit.res += 1; }
  return unit;
}

// Apply a companion's saved campaign record (level, stat bonuses, death).
function applyRecord(unit, record) {
  unit.level = record.level;
  unit.xp = record.xp;
  for (const [stat, gain] of Object.entries(record.bonus || {})) {
    if (stat === 'hp') { unit.maxhp += gain; unit.hp += gain; }
    else unit[stat] += gain;
  }
}

export function startChapter(idx) {
  const ch = CHAPTERS[idx];
  S.chapterIdx = idx;
  S.map = ch.map;
  S.turn = 1;
  S.phase = 'player';
  S.busy = false;
  S.over = false;
  S.selected = null;
  S.mode = 'idle';
  S.danger = false;
  S.dangerTiles = null;
  S.log = [];
  S.floats = [];
  S.projectiles = [];
  S.snapshot = JSON.parse(JSON.stringify(S.campaign));
  S.units = [];
  COMPANY.forEach((c, i) => {
    const record = S.campaign.roster[c.name];
    if (!record || !record.alive) return; // permadeath: they do not return
    const [x, y] = ch.deploy[i];
    const unit = makeUnit({ name: c.name, cls: c.cls, side: 'player', x, y, lord: c.lord, hair: c.hair, weapon: c.weapon });
    applyRecord(unit, record);
    S.units.push(unit);
  });
  ch.enemies.forEach(([cls, x, y, level, opts], i) => {
    S.units.push(makeUnit({
      name: opts.name || ENEMY_NAMES[i % ENEMY_NAMES.length], cls, side: 'enemy',
      x, y, level, boss: opts.boss, ai: opts.ai, weapon: opts.weapon,
    }));
  });
  const lord = S.units.find(u => u.lord) || S.units[0];
  S.cursor = { x: lord.x, y: lord.y };
  return ch;
}

export function spawnReinforcements(ch, turn) {
  const spawned = [];
  for (const wave of ch.reinforcements || []) {
    if (wave.turn !== turn) continue;
    for (const [cls, x, y, level, opts] of wave.units) {
      if (S.units.some(u => u.hp > 0 && u.x === x && u.y === y)) continue;
      const unit = makeUnit({
        name: opts.name || 'Reinforcement', cls, side: 'enemy',
        x, y, level, boss: opts.boss, ai: opts.ai, weapon: opts.weapon,
      });
      S.units.push(unit);
      spawned.push(unit);
    }
  }
  return spawned;
}

// Commit the battle outcome to the campaign: survivors keep XP/levels/growth,
// the fallen stay fallen. Called on victory only; defeat restores snapshot.
export function commitVictory() {
  for (const c of COMPANY) {
    const unit = S.units.find(u => u.side === 'player' && u.name === c.name);
    const record = S.campaign.roster[c.name];
    if (!unit) continue;
    if (unit.hp <= 0) { record.alive = false; continue; }
    record.level = unit.level;
    record.xp = unit.xp;
    const base = CLASSES[c.cls].base;
    record.bonus = {
      hp: unit.maxhp - base.hp, pow: unit.pow - base.pow, skl: unit.skl - base.skl,
      spd: unit.spd - base.spd, def: unit.def - base.def, res: unit.res - base.res,
      lck: unit.lck - base.lck,
    };
  }
  S.campaign.unlocked = Math.min(CHAPTERS.length, Math.max(S.campaign.unlocked, S.chapterIdx + 2));
  S.campaign.wins += 1;
  saveCampaign();
}

export function restoreSnapshot() {
  if (S.snapshot) { S.campaign = S.snapshot; saveCampaign(); }
}

export const living = side => S.units.filter(u => u.side === side && u.hp > 0);
export const unitAt = (x, y) => S.units.find(u => u.hp > 0 && u.x === x && u.y === y);
