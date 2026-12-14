// data.js — every static table of Ashen Banner: terrain, weapons, unit classes,
// the six companions, and the three chapters (maps, rosters, objectives).
// No logic lives here; combat.js / pathfinding.js / ai.js read these tables.

export const COLS = 14;
export const ROWS = 10;
export const TILE = 58;

// Terrain: move cost per class of movement, avoid/defence bonuses, healing.
// cost 99 = impassable. Flyers pay 1 everywhere and take no terrain bonus.
export const TERRAIN = {
  '.': { name: 'Plain',   cost: 1,  avoid: 0,  def: 0, heal: 0 },
  'R': { name: 'Road',    cost: 1,  avoid: 0,  def: 0, heal: 0 },
  'F': { name: 'Forest',  cost: 2,  avoid: 20, def: 0, heal: 0 },
  'H': { name: 'Hill',    cost: 2,  avoid: 15, def: 1, heal: 0 },
  '~': { name: 'River',   cost: 99, avoid: 0,  def: 0, heal: 0 },
  '=': { name: 'Bridge',  cost: 1,  avoid: 0,  def: 0, heal: 0 },
  'T': { name: 'Fort',    cost: 2,  avoid: 20, def: 2, heal: 3 },
  'V': { name: 'Village', cost: 1,  avoid: 10, def: 0, heal: 2 },
  'M': { name: 'Peak',    cost: 99, avoid: 0,  def: 0, heal: 0 },
  'G': { name: 'Gate',    cost: 1,  avoid: 20, def: 2, heal: 3 },
};

// Weapons: might, hit %, crit %, range band, kind for the weapon triangle.
// kind: sword > axe > lance > sword; bow/tome/staff stand outside it.
export const WEAPONS = {
  ironSword:  { name: 'Iron Sword',  kind: 'sword', might: 6,  hit: 90, crit: 0,  min: 1, max: 1 },
  steelLance: { name: 'Steel Lance', kind: 'lance', might: 9,  hit: 80, crit: 0,  min: 1, max: 1 },
  ironAxe:    { name: 'Iron Axe',    kind: 'axe',   might: 8,  hit: 75, crit: 0,  min: 1, max: 1 },
  killerAxe:  { name: 'Killer Axe',  kind: 'axe',   might: 10, hit: 70, crit: 25, min: 1, max: 1 },
  longbow:    { name: 'Longbow',     kind: 'bow',   might: 7,  hit: 85, crit: 5,  min: 2, max: 3, antiFlyer: true },
  shortbow:   { name: 'Shortbow',    kind: 'bow',   might: 6,  hit: 90, crit: 0,  min: 2, max: 2, antiFlyer: true },
  venomBow:   { name: 'Venom Bow',   kind: 'bow',   might: 5,  hit: 85, crit: 0,  min: 2, max: 2, antiFlyer: true, poison: true },
  emberTome:  { name: 'Ember Tome',  kind: 'tome',  might: 8,  hit: 90, crit: 5,  min: 1, max: 2, magic: true },
  gloomTome:  { name: 'Gloom Tome',  kind: 'tome',  might: 10, hit: 80, crit: 10, min: 1, max: 2, magic: true },
  dawnStaff:  { name: 'Dawn Staff',  kind: 'staff', might: 4,  hit: 95, crit: 0,  min: 1, max: 2, magic: true, heal: 12 },
  talon:      { name: 'Wyvern Talon',kind: 'lance', might: 9,  hit: 85, crit: 5,  min: 1, max: 1 },
};

// Unit classes: base stats, growth rates (%), movement, silhouette key for render.js.
// stats: hp, pow (str or mag), skl, spd, def, res, lck
export const CLASSES = {
  bannerKnight: { name: 'Banner Knight', weapon: 'steelLance', mov: 5, shape: 'knight',
    base: { hp: 27, pow: 9, skl: 8, spd: 7, def: 10, res: 4, lck: 6 },
    growth: { hp: 80, pow: 55, skl: 50, spd: 45, def: 55, res: 30, lck: 40 } },
  cavalier: { name: 'Cavalier', weapon: 'ironSword', mov: 7, shape: 'rider',
    base: { hp: 25, pow: 8, skl: 9, spd: 10, def: 8, res: 4, lck: 7 },
    growth: { hp: 75, pow: 50, skl: 55, spd: 60, def: 40, res: 30, lck: 45 } },
  archer: { name: 'Archer', weapon: 'longbow', mov: 5, shape: 'archer',
    base: { hp: 23, pow: 8, skl: 12, spd: 10, def: 6, res: 4, lck: 8 },
    growth: { hp: 65, pow: 55, skl: 70, spd: 60, def: 30, res: 30, lck: 50 } },
  mage: { name: 'Ember Mage', weapon: 'emberTome', mov: 5, shape: 'mage',
    base: { hp: 22, pow: 10, skl: 9, spd: 9, def: 5, res: 8, lck: 6 },
    growth: { hp: 60, pow: 65, skl: 55, spd: 55, def: 25, res: 55, lck: 40 } },
  cleric: { name: 'Cleric', weapon: 'dawnStaff', mov: 5, shape: 'cleric',
    base: { hp: 23, pow: 8, skl: 8, spd: 9, def: 6, res: 10, lck: 9 },
    growth: { hp: 65, pow: 50, skl: 50, spd: 55, def: 30, res: 65, lck: 60 } },
  brigand: { name: 'Brigand', weapon: 'ironAxe', mov: 5, shape: 'brigand',
    base: { hp: 25, pow: 9, skl: 5, spd: 6, def: 5, res: 2, lck: 3 },
    growth: { hp: 80, pow: 55, skl: 35, spd: 40, def: 35, res: 20, lck: 30 } },
  soldier: { name: 'Soldier', weapon: 'steelLance', mov: 5, shape: 'soldier',
    base: { hp: 23, pow: 8, skl: 7, spd: 7, def: 8, res: 3, lck: 4 },
    growth: { hp: 75, pow: 50, skl: 45, spd: 45, def: 50, res: 25, lck: 35 } },
  darkMage: { name: 'Gloom Acolyte', weapon: 'gloomTome', mov: 5, shape: 'darkmage',
    base: { hp: 20, pow: 10, skl: 8, spd: 8, def: 4, res: 8, lck: 4 },
    growth: { hp: 60, pow: 60, skl: 50, spd: 50, def: 25, res: 55, lck: 30 } },
  venomArcher: { name: 'Venom Archer', weapon: 'venomBow', mov: 5, shape: 'archer',
    base: { hp: 20, pow: 7, skl: 10, spd: 9, def: 5, res: 4, lck: 5 },
    growth: { hp: 65, pow: 50, skl: 60, spd: 55, def: 30, res: 30, lck: 40 } },
  wyvern: { name: 'Wyvern Rider', weapon: 'talon', mov: 7, shape: 'wyvern', flying: true,
    base: { hp: 26, pow: 10, skl: 8, spd: 9, def: 9, res: 3, lck: 4 },
    growth: { hp: 80, pow: 55, skl: 50, spd: 50, def: 50, res: 25, lck: 35 } },
};

// The company. Rowan is the lord: if he falls the battle is lost; only he can seize.
export const COMPANY = [
  { name: 'Rowan', cls: 'bannerKnight', lord: true,  hair: '#7a4a21', blurb: 'The banner-bearer. Seizes gates.' },
  { name: 'Sable', cls: 'cavalier',     hair: '#2b2b33', blurb: 'Seven tiles of flank and fury.' },
  { name: 'Wren',  cls: 'archer',       hair: '#b5541e', blurb: 'Longbow. Wyverns beware.' },
  { name: 'Ilya',  cls: 'mage',         hair: '#d8d3c3', blurb: 'Ember magic melts armour.' },
  { name: 'Mira',  cls: 'cleric',       hair: '#e3b341', blurb: 'Heals 12+ and cures poison.' },
  { name: 'Bram',  cls: 'brigand',      hair: '#4a3220', blurb: 'A reformed raider, axe first.', weapon: 'killerAxe' },
];

// Chapters. Map rows are 14 wide, 10 tall. Enemy entries: [class, x, y, level, opts]
// opts: { boss, ai: 'aggro'|'guard'|'hunter', name, weapon }
export const CHAPTERS = [
  {
    id: 'ember-ford',
    title: 'Chapter 1 · Ember Ford',
    objective: 'rout',
    objectiveText: 'Rout the raiders — defeat every enemy',
    intro: 'Raiders hold the far bank of the Ashwater. Cross by the bridges, keep Wren on the hill, and do not let the venom archer pick your line apart.',
    map: [
      '....FF....~~.F',
      '..F....H..~~..',
      '....FF....==.F',
      '.H......F.~~..',
      '....RRRRRR==T.',
      '..F.R....F~~..',
      '....R..H..~~.F',
      '.F..R.....~~..',
      '....R..FF.~~.H',
      '....RR....~~..',
    ],
    deploy: [[1, 4], [1, 5], [2, 3], [2, 6], [1, 6], [2, 4]],
    enemies: [
      ['brigand', 8, 3, 1, { ai: 'aggro' }],
      ['brigand', 8, 6, 1, { ai: 'aggro' }],
      ['soldier', 10, 2, 1, { ai: 'guard' }],
      ['soldier', 10, 4, 2, { ai: 'guard' }],
      ['venomArcher', 12, 3, 1, { ai: 'guard' }],
      ['darkMage', 12, 8, 2, { ai: 'guard' }],
      ['brigand', 13, 4, 3, { ai: 'guard', boss: true, name: 'Hask', weapon: 'killerAxe' }],
    ],
  },
  {
    id: 'gate-of-cinders',
    title: 'Chapter 2 · Gate of Cinders',
    objective: 'seize',
    objectiveText: 'Seize the gate — Rowan must end his move on the gate',
    intro: 'The cinder garrison walls the pass. Wyverns patrol the peaks where no foot soldier can follow. Break the gate guard, then put Rowan on the gate itself.',
    map: [
      '...FF...M..F..',
      '..F....FM....T',
      '....H..FM..F..',
      '.F.....FM.....',
      '....RRRRG..H..',
      '..H.R...M.....',
      '....R..FM..F..',
      '.F..R...M....V',
      '....R..FM..H..',
      '...FF...M.....',
    ],
    deploy: [[1, 4], [1, 5], [2, 3], [2, 6], [1, 6], [2, 4]],
    enemies: [
      ['soldier', 7, 3, 2, { ai: 'aggro' }],
      ['brigand', 7, 6, 2, { ai: 'aggro' }],
      ['wyvern', 8, 1, 2, { ai: 'aggro' }],
      ['wyvern', 8, 8, 2, { ai: 'aggro' }],
      ['soldier', 9, 4, 2, { ai: 'guard' }],
      ['venomArcher', 11, 2, 2, { ai: 'guard' }],
      ['darkMage', 11, 6, 3, { ai: 'guard' }],
      ['soldier', 11, 4, 3, { ai: 'guard', boss: true, name: 'Captain Vess' }],
    ],
  },
  {
    id: 'last-light',
    title: 'Chapter 3 · Last Light',
    objective: 'defend',
    defendTurns: 6,
    objectiveText: 'Defend the fort for 6 turns — or rout the attackers',
    intro: 'Night falls on the wayfort and the gloom host comes for its beacon. Hold the walls until dawn (turn 6) — reinforcements will test every side.',
    map: [
      'F...FF....FF.F',
      '...H......H...',
      '..F...TT...F..',
      '.....TTTT.....',
      '.H...TGGT...H.',
      '.....TTTT.....',
      '..F...TT...F..',
      '...H......H...',
      'F...FF....FF.F',
      '......RR......',
    ],
    deploy: [[6, 4], [5, 5], [7, 5], [6, 3], [7, 4], [5, 4]],
    enemies: [
      ['brigand', 1, 1, 3, { ai: 'hunter' }],
      ['brigand', 12, 1, 3, { ai: 'hunter' }],
      ['darkMage', 6, 0, 4, { ai: 'hunter' }],
      ['soldier', 1, 8, 3, { ai: 'hunter' }],
      ['soldier', 12, 8, 3, { ai: 'hunter' }],
      ['wyvern', 0, 4, 4, { ai: 'hunter' }],
      ['wyvern', 13, 4, 4, { ai: 'hunter' }],
      ['venomArcher', 6, 9, 3, { ai: 'hunter' }],
    ],
    reinforcements: [
      { turn: 3, units: [
        ['brigand', 0, 0, 5, { ai: 'hunter' }],
        ['darkMage', 13, 0, 5, { ai: 'hunter' }],
        ['soldier', 6, 9, 5, { ai: 'hunter' }],
      ] },
      { turn: 5, units: [
        ['wyvern', 0, 9, 5, { ai: 'hunter', boss: true, name: 'The Gloom Herald' }],
        ['brigand', 13, 9, 5, { ai: 'hunter' }],
      ] },
    ],
  },
];

export const ENEMY_NAMES = ['Raider', 'Garrison', 'Acolyte', 'Sellsword', 'Marauder', 'Sentinel'];
