// ui.js — every DOM panel around the canvas: unit card, combat forecast,
// turn-order chips, battle log, phase banners, action menu, level-up and
// result cards, chapter select and the company roster. main.js owns the rules
// and passes click handlers in through initUI().

import { CHAPTERS, CLASSES, COMPANY, TERRAIN } from './data.js';
import { S, living } from './state.js';
import { drawPortrait, drawMiniMap } from './render.js';

const $ = id => document.getElementById(id);
let H = {}; // handlers from main.js

export function initUI(handlers) {
  H = handlers;
  $('btn-continue').onclick = () => H.continueCampaign();
  $('btn-chapters').onclick = () => showScreen('chapters');
  $('btn-how').onclick = () => showScreen('how');
  $('btn-back-title').onclick = () => showScreen('title');
  $('btn-back-how').onclick = () => showScreen('title');
  $('btn-end').onclick = () => H.endTurn();
  $('btn-danger').onclick = () => H.toggleDanger();
  $('btn-mute').onclick = () => H.toggleMute();
  $('btn-quit').onclick = () => H.quitToMenu();
}

export function showScreen(name) {
  S.screen = name;
  for (const n of ['title', 'chapters', 'how', 'battle']) {
    $('screen-' + n).classList.toggle('hidden', n !== name);
  }
  if (name === 'chapters') renderChapterSelect();
  if (name === 'title') {
    const next = Math.min(S.campaign.unlocked, CHAPTERS.length);
    $('btn-continue').textContent = S.campaign.wins > 0 || next > 1
      ? `Continue — ${CHAPTERS[next - 1].title.split('·')[1].trim()}`
      : 'Begin the campaign';
  }
}

export function renderChapterSelect() {
  const wrap = $('chapter-cards');
  wrap.innerHTML = '';
  $('campaign-note').textContent = S.campaign.wins
    ? `Campaign victories: ${S.campaign.wins} · the fallen do not return`
    : 'Progress, levels and losses save automatically';
  CHAPTERS.forEach((ch, i) => {
    const locked = i + 1 > S.campaign.unlocked;
    const card = document.createElement('div');
    card.className = 'chapter-card' + (locked ? ' locked' : '');
    card.innerHTML = `<canvas width="392" height="196"></canvas>
      <div class="cc-body"><h3>${ch.title}</h3>
      <div class="cc-obj">⚑ ${ch.objectiveText}</div>
      <p>${ch.intro}</p>
      <div class="cc-meta"><span>${ch.enemies.length} enemies${ch.reinforcements ? ' + reinforcements' : ''}</span>
      <span>${locked ? '🔒 Locked' : '▶ Play'}</span></div></div>`;
    drawMiniMap(card.querySelector('canvas'), ch);
    if (!locked) card.onclick = () => H.playChapter(i);
    wrap.appendChild(card);
  });
  const strip = $('roster-strip');
  strip.innerHTML = '';
  for (const c of COMPANY) {
    const record = S.campaign.roster[c.name];
    const chip = document.createElement('div');
    chip.className = 'roster-chip' + (record.alive ? '' : ' dead');
    chip.innerHTML = `<canvas width="92" height="92"></canvas>
      <div><div class="rc-name">${c.name}${c.lord ? ' ⚑' : ''}</div>
      <div class="rc-sub">${CLASSES[c.cls].name} · Lv ${record.level}</div>
      <div class="rc-sub">${record.alive ? c.blurb : 'Fallen — gone for good.'}</div></div>`;
    drawPortrait(chip.querySelector('canvas'), {
      name: c.name, cls: c.cls, side: 'player', shape: CLASSES[c.cls].shape, hair: c.hair, id: 3,
    });
    strip.appendChild(chip);
  }
}

// ---------------------------------------------------------------- battle HUD
export function renderBattleHead() {
  const ch = CHAPTERS[S.chapterIdx];
  $('chapter-label').textContent = ch.title;
  let objective = '⚑ ' + ch.objectiveText;
  if (ch.objective === 'defend') objective += ` · survive to turn ${ch.defendTurns}`;
  objective += ` · enemies left: ${living('enemy').length}`;
  $('objective-label').textContent = objective;
  const pill = $('turn-pill');
  pill.textContent = `Turn ${S.turn} · ${S.phase === 'player' ? 'Your phase' : 'Enemy phase'}`;
  pill.classList.toggle('enemy', S.phase === 'enemy');
  $('btn-danger').classList.toggle('on', S.danger);
}

export function renderUnitCard(unit) {
  const el = $('unit-card');
  if (!unit) {
    el.innerHTML = `<div class="uc-name" style="font-size:19px">No unit selected</div>
      <div class="fc-empty">Click a blue companion to order them, or any enemy to inspect its range and stats.</div>`;
    return;
  }
  const terrain = TERRAIN[S.map[unit.y][unit.x]];
  const tags = [];
  if (unit.lord) tags.push('⚑ Banner-bearer — can seize');
  if (unit.boss) tags.push('♛ Boss');
  if (unit.poison > 0) tags.push('☠ Poisoned (−3 HP/turn)');
  if (unit.flying) tags.push('🪽 Flying — ignores terrain');
  if (unit.acted && unit.side === 'player') tags.push('Already acted');
  el.innerHTML = `
    <div class="uc-head"><canvas width="116" height="116"></canvas>
      <div><div class="uc-name">${unit.name}</div>
      <div class="uc-class">${unit.className} · Lv ${unit.level}${unit.side === 'player' ? ` · XP ${unit.xp}/100` : ''}</div>
      <div class="uc-class">${unit.weapon.name} · range ${unit.weapon.min}–${unit.weapon.max} · move ${unit.mov}</div></div>
      <div class="uc-hp">HP ${unit.hp}/${unit.maxhp}<div class="uc-class">on ${terrain.name}${terrain.avoid ? ` (+${terrain.avoid} avoid)` : ''}</div></div>
    </div>
    <div class="hpbar ${unit.hp / unit.maxhp <= 0.3 ? 'low' : ''}"><i style="width:${unit.hp / unit.maxhp * 100}%"></i></div>
    <div class="stat-grid">
      <div><span>${unit.weapon.magic ? 'Mag' : 'Str'}</span><b>${unit.pow}</b></div>
      <div><span>Skl</span><b>${unit.skl}</b></div>
      <div><span>Spd</span><b>${unit.spd}</b></div>
      <div><span>Def</span><b>${unit.def}</b></div>
      <div><span>Res</span><b>${unit.res}</b></div>
      <div><span>Lck</span><b>${unit.lck}</b></div>
      <div><span>Tonics</span><b>${unit.side === 'player' ? unit.tonics : '—'}</b></div>
      <div><span>Hit</span><b>${unit.weapon.hit}</b></div>
      <div><span>Might</span><b>${unit.weapon.might}</b></div>
      <div><span>Crit</span><b>${unit.weapon.crit}</b></div>
    </div>
    <div class="uc-tags">${tags.join(' · ')}</div>`;
  drawPortrait(el.querySelector('canvas'), unit);
}

function fcLine(who, line, hpAfter) {
  if (!line) return `<div class="fc-row"><span class="fc-who">${who}</span><span class="fc-nums fc-empty">cannot counter</span></div>`;
  return `<div class="fc-row"><span class="fc-who">${who}</span>
    <span class="fc-nums"><b>${line.dmg}</b> dmg${line.strikes > 1 ? ' <b>×2</b>' : ''} · <b>${line.hit}%</b> hit · <b>${line.crit}%</b> crit${line.effective ? ' · <b style="color:#b5541e">EFFECTIVE!</b>' : ''}</span>
    <span>→ ${hpAfter} HP</span></div>`;
}

export function renderForecast(att, def, fc, note = '') {
  const el = $('forecast-card');
  if (!att || !def || !fc) {
    el.innerHTML = `<h4>COMBAT FORECAST</h4>
      <div class="fc-empty">Select a companion, move into range, then hover a foe — exact damage, hit, crit and the counterattack appear here before you commit.</div>
      <div class="fc-note">Swords ▸ axes ▸ lances ▸ swords (+10 hit, +1 dmg). Speed +4 strikes twice. Bows deal triple might to flyers.</div>`;
    return;
  }
  const defAfter = Math.max(0, def.hp - fc.att.dmg * fc.att.strikes);
  const attAfter = fc.counter ? Math.max(0, att.hp - fc.counter.dmg * fc.counter.strikes) : att.hp;
  el.innerHTML = `<h4>COMBAT FORECAST — ${att.weapon.name} vs ${def.weapon.name}</h4>
    ${fcLine(att.name + ' ⚔', fc.att, defAfter)}
    <div class="fc-vs">— counterattack —</div>
    ${fcLine(def.name + ' 🛡', fc.counter, attAfter)}
    <div class="fc-note">${note || (defAfter === 0 ? `A clean hit fells ${def.name}.` : attAfter === 0 ? `⚠ The counter could fell ${att.name}!` : 'Terrain avoid and the weapon triangle are already counted.')}</div>`;
}

export function renderHealForecast(healer, target, amount) {
  $('forecast-card').innerHTML = `<h4>HEAL FORECAST — ${healer.weapon.name}</h4>
    <div class="fc-row"><span class="fc-who">${healer.name} ✚</span>
    <span class="fc-nums">restores <b>${amount}</b> HP${target.poison ? ' and cures poison' : ''}</span>
    <span>→ ${Math.min(target.maxhp, target.hp + amount)} HP</span></div>
    <div class="fc-note">Healing earns ${healer.name} steady XP. No counterattack — staves are kind.</div>`;
}

export function renderTurnOrder() {
  const chip = u => `<span class="to-chip ${u.side} ${u.acted ? 'acted' : ''} ${u.hp <= 0 ? 'dead' : ''}">${u.lord ? '⚑ ' : ''}${u.boss ? '♛ ' : ''}${u.name} ${u.hp > 0 ? u.hp : ''}</span>`;
  $('turn-order').innerHTML = `<h4>TURN ORDER — ${S.phase === 'player' ? 'YOUR PHASE' : 'ENEMY PHASE'}</h4>
    <div class="to-row">${S.units.filter(u => u.side === 'player').map(chip).join('')}</div>
    <div class="to-row" style="margin-top:5px">${S.units.filter(u => u.side === 'enemy' && u.hp > 0).map(chip).join('')}</div>`;
}

export function log(message, cls = '') {
  S.log.unshift({ message, cls });
  S.log = S.log.slice(0, 30);
  $('battle-log').innerHTML = `<h4>BATTLE LOG</h4>` +
    S.log.slice(0, 6).map(l => `<div class="${l.cls}">${l.message}</div>`).join('');
}

let bannerTimer = null;
export function showBanner(text, enemy = false, ms = 1150) {
  const banner = $('phase-banner');
  if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
  $('phase-banner-text').textContent = text;
  banner.classList.toggle('enemy', enemy);
  banner.classList.remove('hidden');
  const span = $('phase-banner-text');
  span.style.animation = 'none'; void span.offsetWidth; span.style.animation = '';
  if (ms > 0) bannerTimer = setTimeout(() => banner.classList.add('hidden'), ms);
}
export function hideBanner() { $('phase-banner').classList.add('hidden'); }

export function showActionMenu(x, y, actions) {
  const menu = $('action-menu');
  menu.innerHTML = '';
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.innerHTML = `${a.label}${a.hint ? `<small>${a.hint}</small>` : ''}`;
    btn.onclick = ev => { ev.stopPropagation(); H.action(a.id); };
    menu.appendChild(btn);
  }
  menu.style.left = Math.min(x, 812 - 190) + 'px';
  menu.style.top = Math.min(y, 580 - actions.length * 42 - 16) + 'px';
  menu.classList.remove('hidden');
}
export function hideActionMenu() { $('action-menu').classList.add('hidden'); }

const STAT_NAMES = { hp: 'HP', pow: 'Power', skl: 'Skill', spd: 'Speed', def: 'Defence', res: 'Resistance', lck: 'Luck' };
export function showLevelUp(unit, gains, onDone) {
  const card = $('levelup-card');
  card.innerHTML = `<h3>LEVEL UP!</h3>
    <p style="font-size:19px;margin-top:4px">${unit.name} reached <b>level ${unit.level}</b></p>
    <div class="gains">${Object.entries(gains).map(([s, g]) =>
      `<div>${STAT_NAMES[s]} <b>+${g} ↑</b></div>`).join('')}</div>
    <button class="btn btn-gold" id="btn-levelup-ok">Onward</button>`;
  card.classList.remove('hidden');
  $('btn-levelup-ok').onclick = () => { card.classList.add('hidden'); onDone(); };
}

export function showResult(win, title, body, buttons) {
  const card = $('result-card');
  card.innerHTML = `<h3>${win ? '🏆 ' : '💀 '}${title}</h3><p>${body}</p>
    <div>${buttons.map((b, i) => `<button class="btn ${i === 0 ? 'btn-gold' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div>`;
  card.classList.remove('hidden');
  card.querySelectorAll('button').forEach(btn => {
    btn.onclick = () => { card.classList.add('hidden'); buttons[Number(btn.dataset.i)].fn(); };
  });
}
export function hideResult() { $('result-card').classList.add('hidden'); $('levelup-card').classList.add('hidden'); }

export function renderResultSummary(title, lines) {
  $('forecast-card').innerHTML = `<h4>${title}</h4>` +
    lines.map(l => `<div class="fc-row"><span class="fc-nums">${l}</span></div>`).join('');
}
