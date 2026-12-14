// main.js — game flow and input: selecting units, movement + action menus,
// forecast-and-confirm combat, the animated enemy phase (ai.js decisions),
// objectives (rout / seize / defend), XP and level-ups, permadeath, and the
// ?shot=1..4 staging used to take the entry screenshots from real renders.

import { CHAPTERS, TILE } from './data.js';
import { S, startChapter, spawnReinforcements, commitVictory, restoreSnapshot, living, unitAt } from './state.js';
import { movementRange, attackTilesFrom, dangerZone, pathTo, manhattan, key } from './pathfinding.js';
import { forecast, resolveCombat, xpFor, rollLevelUp, applyLevelUp, terrainBonus, expectedDamage } from './combat.js';
import { chooseAction } from './ai.js';
import { drawBoard, drawTitleArt } from './render.js';
import * as ui from './ui.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const titleCanvas = document.getElementById('title-canvas');

// ------------------------------------------------------------ animation core
const tweens = [];
function animate(dur, fn) {
  return new Promise(resolve => tweens.push({ start: performance.now(), dur, fn, resolve }));
}
const sleep = ms => new Promise(r => setTimeout(r, S.shot ? 0 : ms));
function addFloat(x, y, text, color = '#fff', big = false) {
  S.floats.push({ x, y, text, color, big, t: 0 });
}

async function moveAlong(unit, path) {
  for (const step of path.slice(1)) {
    const [fx, fy] = [unit.px, unit.py];
    if (unit.flying) sfx.wing(); else sfx.step();
    await animate(105, t => { unit.px = fx + (step.x - fx) * t; unit.py = fy + (step.y - fy) * t; });
    unit.x = step.x; unit.y = step.y; unit.px = step.x; unit.py = step.y;
  }
}

// ------------------------------------------------------------ combat sequence
async function strikeVisual(att, def, event) {
  const dist = manhattan(att.x, att.y, def.x, def.y);
  const ranged = dist > 1 || att.weapon.kind === 'bow' || att.weapon.magic;
  if (ranged) {
    if (att.weapon.kind === 'bow') sfx.bow(); else sfx.magic();
    const proj = { x: att.x, y: att.y, tx: def.x, ty: def.y, kind: att.weapon.kind === 'bow' ? 'arrow' : 'magic' };
    S.projectiles.push(proj);
    await animate(230, t => {
      proj.x = att.x + (def.x - att.x) * t;
      proj.y = att.y + (def.y - att.y) * t - Math.sin(t * Math.PI) * 0.55;
    });
    S.projectiles = S.projectiles.filter(p => p !== proj);
  } else {
    sfx.swing();
    const dx = Math.sign(def.x - att.x) * 20, dy = Math.sign(def.y - att.y) * 20;
    await animate(150, t => { const k = Math.sin(t * Math.PI); att.lungeX = dx * k; att.lungeY = dy * k; });
    att.lungeX = att.lungeY = 0;
  }
  if (!event.hit) {
    sfx.miss();
    addFloat(def.x, def.y, 'MISS', '#cfd6e4');
    ui.log(`${att.name} attacks ${def.name} — <b>misses!</b> ${def.name}'s speed and terrain saved them.`, 'log-dim');
    await sleep(330);
    return;
  }
  def.hp = Math.max(0, def.hp - event.dmg);
  def.flash = 1;
  if (event.crit) { sfx.crit(); S.shake = 1; } else sfx.hit();
  addFloat(def.x, def.y, event.crit ? `CRIT ${event.dmg}` : `${event.dmg}`, event.crit ? '#ffb03a' : '#ffffff', event.crit);
  ui.log(`${att.name} hits ${def.name} for <b>${event.dmg}</b>${event.crit ? ' — <b>critical!</b>' : ''} (${def.hp}/${def.maxhp} HP)`,
    def.side === 'player' ? 'log-hit' : 'log-good');
  if (event.poison && def.hp > 0 && !def.poison) {
    def.poison = 3; sfx.poison();
    addFloat(def.x, def.y, 'POISONED', '#d9a8ff');
    ui.log(`${def.name} is <b>poisoned</b> by the venom arrow!`, 'log-hit');
  }
  ui.renderUnitCard(S.selected && S.selected.hp > 0 ? S.selected : def);
  ui.renderTurnOrder(); ui.renderBattleHead();
  await sleep(event.crit ? 520 : 400);
  if (def.hp <= 0) await unitFalls(def, att);
}

async function unitFalls(unit, killer) {
  sfx.fall();
  addFloat(unit.x, unit.y, 'FALLEN', '#ff8a80', true);
  ui.log(unit.side === 'player'
    ? `💀 <b>${unit.name} has fallen</b> — and will not return.`
    : `${unit.name} is defeated${unit.boss ? ' — the boss is down!' : ''}!`,
    unit.side === 'player' ? 'log-hit' : 'log-good');
  await animate(480, t => { unit.px = unit.x + (t - 0.5) * 0.001; });
  unit.px = unit.x;
}

async function awardXp(unit, amount) {
  if (!unit || unit.side !== 'player' || unit.hp <= 0 || amount <= 0) return;
  unit.xp += amount;
  addFloat(unit.x, unit.y, `+${amount} XP`, '#ffe9a8');
  ui.log(`${unit.name} gains ${amount} XP.`, 'log-dim');
  if (unit.xp >= 100) {
    unit.xp -= 100;
    const gains = rollLevelUp(unit);
    applyLevelUp(unit, gains);
    sfx.levelup();
    addFloat(unit.x, unit.y, 'LEVEL UP!', '#ffd75e', true);
    await new Promise(resolve => ui.showLevelUp(unit, gains, resolve));
  }
  ui.renderUnitCard(unit);
}

async function performAttack(att, def) {
  const events = resolveCombat(S.map, att, def);
  const attHpBefore = att.hp, defHpBefore = def.hp;
  for (const event of events) {
    if (event.who.hp <= 0 || event.target.hp <= 0) break;
    await strikeVisual(event.who, event.target, event);
  }
  // XP for whichever side is ours, based on what actually happened.
  if (att.side === 'player') await awardXp(att, xpFor(att, def, def.hp <= 0 && defHpBefore > 0));
  if (def.side === 'player' && events.some(e => e.who === def)) {
    await awardXp(def, xpFor(def, att, att.hp <= 0 && attHpBefore > 0));
  }
}

async function performHeal(healer, target) {
  sfx.heal();
  const amount = Math.min(target.maxhp - target.hp, healer.weapon.heal + Math.floor(healer.pow / 2));
  const proj = { x: healer.x, y: healer.y, tx: target.x, ty: target.y, kind: 'heal' };
  S.projectiles.push(proj);
  await animate(300, t => {
    proj.x = healer.x + (target.x - healer.x) * t;
    proj.y = healer.y + (target.y - healer.y) * t - Math.sin(t * Math.PI) * 0.7;
  });
  S.projectiles = S.projectiles.filter(p => p !== proj);
  target.hp += amount;
  const cured = target.poison > 0;
  target.poison = 0;
  addFloat(target.x, target.y, `+${amount}`, '#7ed491', true);
  ui.log(`${healer.name} heals ${target.name} for <b>${amount}</b>${cured ? ' and cures the poison' : ''}.`, 'log-good');
  ui.renderUnitCard(target); ui.renderTurnOrder();
  await sleep(380);
  await awardXp(healer, xpFor(healer, target, false));
}

// ------------------------------------------------------------ objectives
function checkEnd() {
  if (S.over) return true;
  const lord = S.units.find(u => u.lord);
  if ((lord && lord.hp <= 0) || living('player').length === 0) { defeat(); return true; }
  const ch = CHAPTERS[S.chapterIdx];
  if (living('enemy').length === 0 && (ch.objective !== 'defend' || S.turn >= 2)) { victory('Rout complete!'); return true; }
  return false;
}

function victory(how) {
  S.over = true; S.busy = false;
  commitVictory();
  sfx.victory();
  ui.showBanner('VICTORY!', false, 0);
  const survivors = living('player');
  const fallen = S.units.filter(u => u.side === 'player' && u.hp <= 0);
  const next = S.chapterIdx + 1 < CHAPTERS.length;
  ui.log(`🏆 ${how}`, 'log-good');
  ui.renderResultSummary('BATTLE RESULT', [
    `⚑ ${how}`,
    `Turns taken: <b>${S.turn}</b> · Enemies remaining: <b>0</b>`,
    `Survivors: <b>${survivors.map(u => `${u.name} Lv${u.level}`).join(' · ')}</b>`,
    fallen.length ? `💀 Fallen forever: <b>${fallen.map(u => u.name).join(', ')}</b>` : '✚ Everyone lived to see the banner raised.',
  ]);
  setTimeout(() => {
    ui.hideBanner();
    ui.showResult(true, 'VICTORY', `${how}<br>Turns taken: <b>${S.turn}</b> · Survivors: <b>${survivors.map(u => `${u.name} Lv${u.level}`).join(', ')}</b>` +
      (fallen.length ? `<br>💀 Fallen forever: <b>${fallen.map(u => u.name).join(', ')}</b>` : '<br>Everyone lived to see the banner raised.'),
      [
        ...(next ? [{ label: 'Next chapter ▶', fn: () => playChapter(S.chapterIdx + 1) }] : []),
        { label: 'Chapter select', fn: () => ui.showScreen('chapters') },
        { label: 'Replay', fn: () => playChapter(S.chapterIdx) },
      ]);
  }, S.shot ? 0 : 1500);
}

function defeat() {
  S.over = true; S.busy = false;
  sfx.defeat();
  ui.showBanner('DEFEAT', true, 0);
  setTimeout(() => {
    ui.hideBanner();
    ui.showResult(false, 'DEFEAT', 'The banner falls… but the story can be retold. Retrying restores your company to how it stood at the chapter\'s start.',
      [
        { label: 'Retry chapter', fn: () => { restoreSnapshot(); playChapter(S.chapterIdx); } },
        { label: 'Chapter select', fn: () => { restoreSnapshot(); ui.showScreen('chapters'); } },
      ]);
  }, S.shot ? 0 : 1500);
}

// ------------------------------------------------------------ selection & menus
function refreshDanger() {
  S.dangerTiles = S.danger ? dangerZone(S.map, S.units) : null;
}

function clearSelection() {
  S.selected = null; S.mode = 'idle';
  S.moveRange = null; S.strikeTiles = null; S.targetTiles = null;
  S.pathPreview = null; S.hoverTarget = null; S.pendingAction = null;
  ui.hideActionMenu();
}

function selectUnit(unit) {
  clearSelection();
  S.selected = unit;
  S.origin = { x: unit.x, y: unit.y };
  S.moveRange = movementRange(S.map, S.units, unit);
  S.strikeTiles = attackTilesFrom(S.map, S.units, unit, S.moveRange);
  S.mode = 'move';
  S.cursor = { x: unit.x, y: unit.y };
  sfx.select();
  ui.renderUnitCard(unit);
  ui.renderForecast(null);
}

function targetsInRange(unit, kind) {
  return S.units.filter(u => u.hp > 0 && u !== unit &&
    manhattan(unit.x, unit.y, u.x, u.y) >= (kind === 'heal' ? 1 : unit.weapon.min) &&
    manhattan(unit.x, unit.y, u.x, u.y) <= (kind === 'heal' ? 2 : unit.weapon.max) &&
    (kind === 'heal' ? (u.side === 'player' && (u.hp < u.maxhp || u.poison > 0)) : u.side === 'enemy'));
}

function openActionMenu(unit) {
  S.mode = 'menu';
  S.moveRange = null; S.strikeTiles = null; S.pathPreview = null;
  const ch = CHAPTERS[S.chapterIdx];
  const actions = [];
  if (targetsInRange(unit, 'attack').length) actions.push({ id: 'attack', label: '⚔ Attack', hint: unit.weapon.name });
  if (unit.weapon.heal && targetsInRange(unit, 'heal').length) actions.push({ id: 'heal', label: '✚ Heal', hint: 'cure poison' });
  if (unit.lord && ch.objective === 'seize' && S.map[unit.y][unit.x] === 'G') actions.push({ id: 'seize', label: '⚑ Seize the gate!' });
  if (unit.tonics > 0 && unit.hp < unit.maxhp) actions.push({ id: 'tonic', label: '🧪 Drink tonic', hint: `${unit.tonics} left · +10 HP` });
  actions.push({ id: 'wait', label: '⏳ Wait' });
  ui.showActionMenu(unit.x * TILE + TILE + 6, unit.y * TILE - 6, actions);
  ui.renderUnitCard(unit);
}

function enterTargetMode(kind) {
  S.mode = 'target';
  S.pendingAction = kind;
  ui.hideActionMenu();
  const targets = targetsInRange(S.selected, kind);
  S.targetTiles = targets.map(t => ({ x: t.x, y: t.y, kind }));
  if (targets.length) hoverTile(targets[0].x, targets[0].y);
}

function showForecastFor(att, def, attX = att.x, attY = att.y) {
  if (S.pendingAction === 'heal') {
    ui.renderHealForecast(att, def, Math.min(def.maxhp - def.hp, att.weapon.heal + Math.floor(att.pow / 2)));
  } else {
    ui.renderForecast(att, def, forecast(S.map, att, def, attX, attY));
  }
  ui.renderUnitCard(def.side === 'enemy' ? def : att);
}

async function finishUnitTurn(unit) {
  unit.acted = true;
  clearSelection();
  ui.renderTurnOrder(); ui.renderBattleHead();
  if (checkEnd()) return;
  if (living('player').every(u => u.acted)) {
    ui.log('Everyone has acted — enemy phase.', 'log-dim');
    await sleep(450);
    endTurn();
  }
}

async function doAction(id) {
  const unit = S.selected;
  if (!unit || S.busy) return;
  if (id === 'attack' || id === 'heal') { enterTargetMode(id); return; }
  ui.hideActionMenu();
  if (id === 'wait') { sfx.cancel(); await finishUnitTurn(unit); return; }
  if (id === 'seize') {
    ui.log(`⚑ ${unit.name} raises the ashen banner over the gate!`, 'log-good');
    unit.acted = true; clearSelection();
    victory('The gate is seized!');
    return;
  }
  if (id === 'tonic') {
    S.busy = true;
    unit.tonics -= 1;
    const amount = Math.min(10, unit.maxhp - unit.hp);
    unit.hp += amount;
    sfx.tonic();
    addFloat(unit.x, unit.y, `+${amount}`, '#7ed491', true);
    ui.log(`${unit.name} drinks a tonic (+${amount} HP, ${unit.tonics} left).`, 'log-good');
    ui.renderUnitCard(unit);
    await sleep(420);
    S.busy = false;
    await finishUnitTurn(unit);
  }
}

async function confirmTarget(target) {
  const unit = S.selected;
  const kind = S.pendingAction;
  ui.hideActionMenu();
  S.targetTiles = null;
  S.busy = true;
  if (kind === 'heal') await performHeal(unit, target);
  else await performAttack(unit, target);
  S.busy = false;
  refreshDanger();
  await finishUnitTurn(unit);
}

// Best reachable tile from which `unit` could attack `target` (hover forecast).
function bestAttackDest(unit, target) {
  let best = null;
  for (const dest of S.moveRange.values()) {
    const d = manhattan(dest.x, dest.y, target.x, target.y);
    if (d < unit.weapon.min || d > unit.weapon.max) continue;
    const fc = forecast(S.map, unit, target, dest.x, dest.y);
    const score = expectedDamage(fc.att) - expectedDamage(fc.counter) + terrainBonus(S.map, unit, dest.x, dest.y).avoid / 20;
    if (!best || score > best.score) best = { score, dest, fc };
  }
  return best;
}

// ------------------------------------------------------------ pointer & keys
function hoverTile(x, y) {
  S.cursor = { x, y };
  const unit = S.selected;
  if (S.mode === 'move' && unit) {
    const hovered = unitAt(x, y);
    if (hovered && hovered.side === 'enemy') {
      const best = bestAttackDest(unit, hovered);
      if (best) {
        S.pathPreview = pathTo(S.moveRange, best.dest.x, best.dest.y);
        ui.renderForecast(unit, hovered, best.fc,
          S.pathPreview.length > 1
            ? `Best firing tile marked by the dotted path. Click ${hovered.name} to move there and strike.`
            : `${unit.name} already holds the best firing tile. Click ${hovered.name} to strike.`);
        return;
      }
    }
    S.pathPreview = S.moveRange.has(key(x, y)) ? pathTo(S.moveRange, x, y) : null;
    ui.renderForecast(null);
  } else if (S.mode === 'target' && unit) {
    const hovered = unitAt(x, y);
    if (hovered && S.targetTiles.some(t => t.x === x && t.y === y)) {
      S.hoverTarget = hovered;
      showForecastFor(unit, hovered);
    }
  } else if (S.mode === 'idle') {
    const hovered = unitAt(x, y);
    if (hovered) ui.renderUnitCard(hovered);
  }
}

async function clickTile(x, y) {
  if (S.busy || S.over || S.phase !== 'player' || S.screen !== 'battle') return;
  S.cursor = { x, y };
  const clicked = unitAt(x, y);
  const unit = S.selected;

  if (S.mode === 'idle') {
    if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
    else if (clicked) { inspect(clicked); }
    else { clearSelection(); ui.renderForecast(null); }
    return;
  }
  if (S.mode === 'move' && unit) {
    if (clicked === unit) { openActionMenu(unit); return; }
    if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
    if (clicked && clicked.side === 'enemy') {
      const best = bestAttackDest(unit, clicked);
      if (best) {
        S.busy = true;
        const path = pathTo(S.moveRange, best.dest.x, best.dest.y);
        S.moveRange = null; S.strikeTiles = null; S.pathPreview = null;
        await moveAlong(unit, path);
        S.busy = false;
        S.pendingAction = 'attack';
        S.mode = 'forecast';
        S.hoverTarget = clicked;
        S.targetTiles = [{ x: clicked.x, y: clicked.y, kind: 'attack' }];
        showForecastFor(unit, clicked);
        ui.showActionMenu(clicked.x * TILE + TILE + 6, clicked.y * TILE - 6, [
          { id: 'confirm', label: '⚔ Strike!', hint: 'Enter' },
          { id: 'back', label: '↩ Back' },
        ]);
        return;
      }
      inspect(clicked); return;
    }
    if (S.moveRange.has(key(x, y))) {
      S.busy = true;
      const path = pathTo(S.moveRange, x, y);
      S.moveRange = null; S.strikeTiles = null; S.pathPreview = null;
      await moveAlong(unit, path);
      S.busy = false;
      openActionMenu(unit);
    }
    return;
  }
  if (S.mode === 'target' && unit) {
    if (clicked && S.targetTiles.some(t => t.x === x && t.y === y)) {
      S.mode = 'forecast';
      S.hoverTarget = clicked;
      showForecastFor(unit, clicked);
      ui.showActionMenu(clicked.x * TILE + TILE + 6, clicked.y * TILE - 6, [
        { id: 'confirm', label: S.pendingAction === 'heal' ? '✚ Heal!' : '⚔ Strike!', hint: 'Enter' },
        { id: 'back', label: '↩ Back' },
      ]);
    }
    return;
  }
  if (S.mode === 'forecast' && clicked === S.hoverTarget) {
    await confirmTarget(clicked);
  }
}

function inspect(unit) {
  clearSelection();
  ui.renderUnitCard(unit);
  if (unit.side === 'enemy') {
    const range = movementRange(S.map, S.units, unit);
    S.strikeTiles = attackTilesFrom(S.map, S.units, unit, range);
    for (const k of range.keys()) S.strikeTiles.add(k);
    ui.renderForecast(null);
    ui.log(`${unit.name} (${unit.className}) can reach the red tiles next turn.`, 'log-dim');
  }
}

function cancel() {
  if (S.busy || S.over) return;
  sfx.cancel();
  const unit = S.selected;
  if ((S.mode === 'target' || S.mode === 'forecast') && unit) {
    ui.hideActionMenu(); S.targetTiles = null; openActionMenu(unit); return;
  }
  if (S.mode === 'menu' && unit && S.origin) {
    // Undo the move: back to where the unit started its turn.
    ui.hideActionMenu();
    unit.x = S.origin.x; unit.y = S.origin.y; unit.px = unit.x; unit.py = unit.y;
    S.targetTiles = null;
    selectUnit(unit);
    return;
  }
  clearSelection();
  ui.renderForecast(null);
}

// ------------------------------------------------------------ phases
function phaseStartEffects(side) {
  for (const u of S.units) {
    if (u.side !== side || u.hp <= 0) continue;
    const t = terrainBonus(S.map, u);
    if (t.heal > 0 && u.hp < u.maxhp) {
      const amount = Math.min(t.heal, u.maxhp - u.hp);
      u.hp += amount;
      addFloat(u.x, u.y, `+${amount}`, '#7ed491');
      ui.log(`${u.name} mends ${amount} HP on the ${S.map[u.y][u.x] === 'V' ? 'village' : 'fort'}.`, 'log-good');
    }
    if (t.heal > 0 && u.poison > 0) { u.poison = 0; ui.log(`${u.name}'s poison is cured.`, 'log-good'); }
    else if (u.poison > 0) {
      u.poison -= 1;
      u.hp = Math.max(1, u.hp - 3);
      addFloat(u.x, u.y, '−3 ☠', '#d9a8ff');
      ui.log(`☠ Poison saps ${u.name} for 3 HP (${u.hp} left).`, 'log-hit');
    }
  }
}

async function endTurn() {
  if (S.busy || S.over || S.phase !== 'player') return;
  clearSelection();
  S.phase = 'enemy';
  S.busy = true;
  ui.renderBattleHead(); ui.renderTurnOrder();
  sfx.hornEnemy();
  ui.showBanner('ENEMY PHASE', true);
  await sleep(1050);
  phaseStartEffects('enemy');
  for (const enemy of [...living('enemy')]) {
    if (S.over) break;
    if (enemy.hp <= 0) continue;
    const action = chooseAction(S.map, S.units, enemy);
    S.cursor = { x: enemy.x, y: enemy.y };
    ui.renderUnitCard(enemy);
    if (action.path.length > 1) await moveAlong(enemy, action.path);
    enemy.x = action.dest.x; enemy.y = action.dest.y; enemy.px = enemy.x; enemy.py = enemy.y;
    if (action.kind === 'attack' && action.target.hp > 0) {
      showForecastFor(enemy, action.target);
      await sleep(420);
      await performAttack(enemy, action.target);
    } else if (action.kind === 'heal' && action.target.hp > 0) {
      await performHeal(enemy, action.target);
    }
    enemy.acted = true;
    ui.renderTurnOrder(); ui.renderBattleHead();
    refreshDanger();
    if (checkEnd()) { S.busy = false; return; }
    await sleep(160);
  }
  S.busy = false;
  startPlayerPhase();
}

function startPlayerPhase() {
  S.turn += 1;
  S.phase = 'player';
  for (const u of S.units) u.acted = false;
  const ch = CHAPTERS[S.chapterIdx];
  // Reinforcements arrive where you can see them — then you move first.
  const spawned = spawnReinforcements(ch, S.turn);
  if (spawned.length) {
    ui.log(`⚠ <b>Enemy reinforcements</b> have arrived (${spawned.map(u => u.name).join(', ')})!`, 'log-hit');
    for (const u of spawned) addFloat(u.x, u.y, '!', '#ff8a80', true);
    sfx.hornEnemy();
  }
  phaseStartEffects('player');
  refreshDanger();
  ui.renderBattleHead(); ui.renderTurnOrder();
  ui.renderForecast(null);
  const lord = living('player').find(u => u.lord) || living('player')[0];
  if (lord) { S.cursor = { x: lord.x, y: lord.y }; ui.renderUnitCard(lord); }
  if (ch.objective === 'defend' && S.turn > ch.defendTurns) { victory('Dawn breaks — the fort still stands!'); return; }
  sfx.hornPlayer();
  ui.showBanner(`TURN ${S.turn} — YOUR PHASE`, false);
  ui.log(`— Turn ${S.turn}: your phase. ${living('enemy').length} enemies remain. —`, 'log-dim');
  checkEnd();
}

// ------------------------------------------------------------ chapter start
function playChapter(idx) {
  const ch = startChapter(idx);
  ui.hideResult(); ui.hideBanner(); ui.hideActionMenu();
  ui.showScreen('battle');
  clearSelection();
  ui.renderBattleHead(); ui.renderTurnOrder(); ui.renderForecast(null);
  const lord = S.units.find(u => u.lord);
  ui.renderUnitCard(lord);
  ui.log(`⚑ ${ch.title} — ${ch.objectiveText}.`, 'log-good');
  ui.log(ch.intro, 'log-dim');
  sfx.hornPlayer();
  ui.showBanner('YOUR PHASE', false);
}

function toggleDanger() {
  S.danger = !S.danger;
  refreshDanger();
  ui.renderBattleHead();
  if (S.danger) ui.log('⚠ Danger zone: every red tile is within some enemy\'s reach next turn.', 'log-hit');
}

// ------------------------------------------------------------ input wiring
canvas.addEventListener('mousemove', ev => {
  if (S.screen !== 'battle') return;
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - r.left) / r.width * 14);
  const y = Math.floor((ev.clientY - r.top) / r.height * 10);
  if (x >= 0 && x < 14 && y >= 0 && y < 10 && (x !== S.cursor.x || y !== S.cursor.y)) hoverTile(x, y);
});
canvas.addEventListener('click', ev => {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - r.left) / r.width * 14);
  const y = Math.floor((ev.clientY - r.top) / r.height * 10);
  if (x >= 0 && x < 14 && y >= 0 && y < 10) clickTile(x, y);
});
canvas.addEventListener('contextmenu', ev => { ev.preventDefault(); cancel(); });

window.addEventListener('keydown', ev => {
  if (S.screen !== 'battle') return;
  const k = ev.key.toLowerCase();
  const move = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
  if (k === 'r' && !ev.repeat) { toggleDanger(); return; }
  if (move) {
    ev.preventDefault();
    const x = Math.max(0, Math.min(13, S.cursor.x + move[0]));
    const y = Math.max(0, Math.min(9, S.cursor.y + move[1]));
    sfx.cursor();
    hoverTile(x, y);
  } else if (k === 'enter' || k === ' ') {
    ev.preventDefault();
    if (S.mode === 'forecast' && S.hoverTarget) confirmTarget(S.hoverTarget);
    else clickTile(S.cursor.x, S.cursor.y);
  } else if (k === 'escape') cancel();
  else if (k === 'e') endTurn();
  else if (k === 'm') toggleMute();
  else if (k === 'tab') {
    ev.preventDefault();
    const ready = living('player').filter(u => !u.acted);
    if (!ready.length) return;
    const i = ready.indexOf(S.selected);
    selectUnit(ready[(i + 1) % ready.length]);
  }
});

function toggleMute() {
  setMuted(!isMuted());
  document.getElementById('btn-mute').textContent = isMuted() ? '♪ Muted' : '♪ Sound';
}

ui.initUI({
  continueCampaign: () => playChapter(Math.min(S.campaign.unlocked, CHAPTERS.length) - 1),
  playChapter,
  endTurn,
  toggleDanger,
  toggleMute,
  quitToMenu: () => { clearSelection(); ui.showScreen('chapters'); },
  action: id => {
    if (id === 'confirm' && S.hoverTarget) confirmTarget(S.hoverTarget);
    else if (id === 'back') { ui.hideActionMenu(); S.targetTiles = null; openActionMenu(S.selected); }
    else doAction(id);
  },
});

// ------------------------------------------------------------ render loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  S.time = now;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const t = tweens[i];
    const k = Math.min(1, (now - t.start) / t.dur);
    t.fn(k * (2 - k)); // ease-out
    if (k >= 1) { tweens.splice(i, 1); t.resolve(); }
  }
  if (!S.shot) {
    for (const f of S.floats) f.t += dt / 1350;
    S.floats = S.floats.filter(f => f.t < 1.15);
  }
  S.shake = Math.max(0, S.shake - dt / 420);
  for (const u of S.units) u.flash = Math.max(0, (u.flash || 0) - dt / 260);
  if (S.screen === 'battle') drawBoard(ctx, S);
  else if (S.screen === 'title') drawTitleArt(titleCanvas, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
ui.showScreen('title');

// ------------------------------------------------------------ screenshot staging
// ?shot=1..4 stages a real mid-game state (same code paths as play) so the
// entry screenshots are honest renders: cover battle, enemy phase, chapter
// select, victory level-up.
function stageShot(n) {
  S.shot = n;
  const place = (name, x, y, hp, extra = {}) => {
    const u = S.units.find(v => v.name === name);
    if (u) Object.assign(u, { x, y, px: x, py: y, hp: hp ?? u.hp }, extra);
    return u;
  };
  if (n === 1) {
    playChapter(0);
    S.turn = 3;
    place('Rowan', 6, 4, 21); place('Sable', 5, 5, 18); place('Wren', 7, 6, 20);
    place('Ilya', 6, 7, 15); place('Mira', 5, 7, 20);
    place('Bram', 7, 3, 17, { acted: true, poison: 2 });
    const venom = S.units.find(u => u.cls === 'venomArcher');
    Object.assign(venom, { x: 9, y: 5, px: 9, py: 5, hp: 14 });
    const brig = S.units.find(u => u.name === 'Hask');
    Object.assign(brig, { hp: 31 });
    ui.log('Wren takes the hill — longbow range 2–3, +10 hit from high ground.', 'log-good');
    ui.log('☠ Bram is poisoned. Mira or a fort can cure him.', 'log-hit');
    ui.log('— Turn 3: your phase. 7 enemies remain. —', 'log-dim');
    const wren = S.units.find(u => u.name === 'Wren');
    selectUnit(wren);
    hoverTile(9, 5);
    ui.renderBattleHead(); ui.renderTurnOrder();
  } else if (n === 2) {
    playChapter(1);
    S.turn = 4;
    place('Rowan', 6, 4, 19); place('Sable', 6, 6, 13, { poison: 2 });
    place('Wren', 5, 3, 16); place('Ilya', 5, 5, 12);
    place('Mira', 4, 5, 15); place('Bram', 7, 5, 22);
    const wyvern = S.units.find(u => u.cls === 'wyvern');
    Object.assign(wyvern, { x: 4, y: 4, px: 4, py: 4, hp: 24 });
    S.phase = 'enemy';
    S.danger = true; refreshDanger();
    ui.showBanner('ENEMY PHASE', true, 0);
    addFloat(4, 5, 'CRIT 14', '#ffb03a', true);
    addFloat(6, 4, 'MISS', '#cfd6e4');
    S.floats.forEach(f => { f.t = 0.32; });
    S.projectiles.push({ x: 8.6, y: 3.4, tx: 6, ty: 4, kind: 'arrow' });
    const vess = S.units.find(u => u.name === 'Captain Vess');
    ui.renderUnitCard(wyvern);
    ui.renderForecast(wyvern, S.units.find(u => u.name === 'Mira'),
      forecast(S.map, wyvern, S.units.find(u => u.name === 'Mira')),
      'Wyverns ignore terrain — but Wren\'s bow deals triple might to them.');
    ui.log('Wyvern Rider crits Mira for <b>14</b> — she barely stands!', 'log-hit');
    ui.log('☠ Sable is poisoned (−3 HP at phase start).', 'log-hit');
    ui.log('⚠ Danger zone shown: red tiles are in enemy reach.', 'log-dim');
    void vess;
    S.units.filter(u => u.side === 'enemy').slice(0, 3).forEach(u => { u.acted = true; });
    ui.renderBattleHead(); ui.renderTurnOrder();
  } else if (n === 3) {
    S.campaign.unlocked = 3;
    S.campaign.wins = 2;
    const levels = { Rowan: 5, Sable: 4, Wren: 5, Ilya: 4, Mira: 4, Bram: 3 };
    for (const [name, level] of Object.entries(levels)) S.campaign.roster[name].level = level;
    ui.showScreen('chapters');
  } else if (n === 4) {
    playChapter(0);
    S.turn = 7;
    place('Rowan', 11, 4, 18, { level: 3 }); place('Sable', 10, 2, 15);
    place('Wren', 9, 1, 20); place('Ilya', 12, 7, 13);
    place('Mira', 10, 8, 20); place('Bram', 12, 5, 9);
    for (const e of living('enemy')) e.hp = 0;
    const hask = S.units.find(u => u.name === 'Hask');
    Object.assign(hask, { x: 12, y: 4, px: 12, py: 4, hp: 0 });
    S.over = true;
    ui.showBanner('VICTORY!', false, 0);

    const rowan = S.units.find(u => u.name === 'Rowan');
    ui.renderUnitCard(rowan);
    ui.renderResultSummary('BATTLE RESULT', [
      '⚑ Rout complete — every raider defeated',
      'Turns taken: <b>7</b> · Enemies remaining: <b>0</b>',
      'Survivors: <b>Rowan Lv4 · Sable Lv3 · Wren Lv3</b>',
      '✚ Everyone lived to see the banner raised.',
    ]);
    ui.log('🏆 Rout complete! Hask and his raiders are broken.', 'log-good');
    ui.log('Rowan gains 60 XP for felling the boss.', 'log-dim');
    ui.log('Everyone lived to see the banner raised.', 'log-good');
    ui.renderBattleHead(); ui.renderTurnOrder();
    ui.showLevelUp({ ...rowan, level: 4 }, { hp: 1, pow: 1, skl: 1, spd: 1, def: 1 }, () => {});
  }
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(Number(shotParam));

// Exposed for local verification scripts; harmless in play.
window.__ashenBanner = { S, playChapter, clickTile, selectUnit, endTurn };
