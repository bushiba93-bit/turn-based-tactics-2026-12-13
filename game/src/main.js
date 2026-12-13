// Emberfall Tactics — a complete turn-based tactics campaign in one module.
// Five heroes, five enemy kinds, terrain that matters, skills on cooldown,
// a scoring enemy AI, combat forecasts, XP and levels, three maps that end.
// No assets, no network: every sprite is drawn, every sound is synthesised.
// ?seed=N fixes the dice. ?shot=title|play|battle|victory stages screenshots.

const W = 1280, H = 800, COLS = 12, ROWS = 9, TILE = 72;
const BX = 24, BY = 96;                 // board origin
const PX = 912, PW = 344;               // side panel
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

// ---------- data ----------
const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0 },
  'R': { name: 'Road', cost: 1, def: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, note: '+2 DEF, slow' },
  'H': { name: 'Hill', cost: 2, def: 1, atk: 1, note: '+1 ATK +1 DEF, slow' },
  '~': { name: 'River', cost: 99, def: 0, note: 'impassable' },
  '=': { name: 'Bridge', cost: 1, def: 0 },
  '+': { name: 'Fort', cost: 1, def: 3, heal: 4, note: '+3 DEF, heals 4/turn' },
  'M': { name: 'Mountain', cost: 99, def: 0, note: 'impassable' },
  'S': { name: 'Ruins', cost: 1, def: 2, note: '+2 DEF' },
};
const CLASSES = {
  knight:  { name: 'Knight',  hp: 27, move: 4, rmin: 1, rmax: 1, atk: 9,  def: 4, color: '#4f83cc', trim: '#dbe7f5', skill: 'Cleave',       cd: 3, skillText: 'Hit every adjacent enemy' },
  archer:  { name: 'Archer',  hp: 18, move: 4, rmin: 2, rmax: 3, atk: 8,  def: 2, color: '#4da35e', trim: '#e3f2d8', skill: 'Piercing Shot', cd: 3, skillText: 'Shoot through a line of 4' },
  mage:    { name: 'Mage',    hp: 16, move: 4, rmin: 1, rmax: 2, atk: 11, def: 1, color: '#8a5fc0', trim: '#f0e4ff', skill: 'Fireball',     cd: 4, skillText: 'Blast a cross within 3' },
  cleric:  { name: 'Cleric',  hp: 19, move: 4, rmin: 1, rmax: 1, atk: 5,  def: 2, color: '#e8e3d5', trim: '#c9a227', skill: 'Mend',         cd: 2, skillText: 'Heal an ally within 2 by 11' },
  cavalry: { name: 'Cavalry', hp: 23, move: 6, rmin: 1, rmax: 1, atk: 8,  def: 3, color: '#c96a3b', trim: '#ffe3cf', skill: 'Charge',       cd: 2, skillText: '+5 damage if moved 3+ tiles' },
  goblin:  { name: 'Goblin',  hp: 14, move: 5, rmin: 1, rmax: 1, atk: 7,  def: 1, color: '#6d8f3f', trim: '#2e3d1c' },
  brute:   { name: 'Orc Brute', hp: 31, move: 3, rmin: 1, rmax: 1, atk: 11, def: 3, color: '#7a4a3a', trim: '#3a2119' },
  darkarcher: { name: 'Dark Archer', hp: 16, move: 4, rmin: 2, rmax: 3, atk: 8, def: 1, color: '#4a4a66', trim: '#c9c9e8' },
  shaman:  { name: 'Shaman',  hp: 17, move: 4, rmin: 1, rmax: 2, atk: 9,  def: 1, color: '#9c4a6e', trim: '#ffd7e8' },
  warlord: { name: 'Warlord', hp: 44, move: 4, rmin: 1, rmax: 2, atk: 12, def: 4, color: '#8c2f2f', trim: '#ffd27d' },
};
const LEVELS = [
  {
    name: 'Chapter I — Ember Ford', objective: 'Rout every enemy. Hold the bridge, use the forest.',
    map: [
      '....F..~.F..',
      '.F....H~....',
      '....F..~..F.',
      '..H....=....',
      '.R.R.RR=R.R.',
      '....F..~....',
      '..F....~.H..',
      '....H..~..F.',
      '.F.....~....',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 6], ['cavalry', 1, 3]],
    foes: [['goblin', 9, 2], ['goblin', 10, 5], ['darkarcher', 11, 3], ['goblin', 8, 6], ['brute', 10, 4], ['goblin', 9, 7]],
  },
  {
    name: 'Chapter II — The Sunken Ruins', objective: 'Rout every enemy. The shaman mends its allies — fell it first.',
    map: [
      '..F..MM..F..',
      '.S...MM...S.',
      '....F....F..',
      '.H..S..S..H.',
      '.......+....',
      '.F..S..S..F.',
      '....F....F..',
      '.S...MM...S.',
      '..F..MM..F..',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 6], ['cavalry', 1, 3]],
    foes: [['brute', 9, 4], ['shaman', 11, 4], ['darkarcher', 10, 1], ['darkarcher', 10, 7], ['goblin', 8, 2], ['goblin', 8, 6], ['brute', 10, 4]],
  },
  {
    name: 'Chapter III — Ashen Keep', objective: 'Defeat the Warlord and his guard. Forts heal whoever holds them.',
    map: [
      '.F...MM...F.',
      '....HMMH....',
      '..F......F..',
      '.H..S++S..H.',
      '.....++.....',
      '.H..S++S..H.',
      '..F......F..',
      '....HMMH....',
      '.F...MM...F.',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 6], ['cavalry', 1, 3]],
    foes: [['warlord', 10, 4], ['brute', 9, 3], ['brute', 9, 5], ['shaman', 11, 2], ['darkarcher', 11, 6], ['goblin', 8, 1], ['goblin', 8, 7], ['darkarcher', 10, 0]],
  },
];

// ---------- state ----------
let screen = 'title';        // title | intro | play | victory | defeat | campaign
let levelIdx = 0, turn = 1, phase = 'player';   // phase: player | enemy
let grid = [], units = [], heroes = [];          // heroes persist across chapters
let selected = null, reachable = new Map(), hover = { x: -1, y: -1 }, cursor = { x: 1, y: 4 };
let mode = 'idle';           // idle | moved (choose action) | skill (choose target)
let logLines = [], banner = null, bannerT = 0, help = false, muted = false;
let stats = { turns: 0, kills: 0, deaths: 0, heals: 0 };
let floaters = [], particles = [], queue = [], time = 0, shake = 0;
let nextId = 1;

function makeUnit(cls, side, x, y, carry) {
  const c = CLASSES[cls];
  const u = {
    id: nextId++, cls, side, x, y, px: x, py: y,
    maxHp: c.hp, hp: c.hp, atk: c.atk, def: c.def,
    lvl: 1, xp: 0, cd: 0, moved: false, acted: false, movedDist: 0,
    alive: true, flash: 0, lungeX: 0, lungeY: 0, bob: rng() * 6.28,
  };
  if (carry) { u.maxHp = carry.maxHp; u.hp = Math.min(carry.maxHp, carry.hp + Math.ceil(carry.maxHp / 2)); u.atk = carry.atk; u.def = carry.def; u.lvl = carry.lvl; u.xp = carry.xp; }
  return u;
}
function loadLevel(idx, fresh) {
  levelIdx = idx; turn = 1; phase = 'player'; selected = null; mode = 'idle';
  grid = LEVELS[idx].map.map(r => r.split(''));
  const carry = fresh ? [] : heroes;
  units = LEVELS[idx].heroes.map(([cls, x, y], i) => makeUnit(cls, 'hero', x, y, carry[i]));
  heroes = units.slice();
  for (const [cls, x, y] of LEVELS[idx].foes) units.push(makeUnit(cls, 'foe', x, y));
  logLines = [LEVELS[idx].objective];
  cursor = { x: units[0].x, y: units[0].y };
}
function log(s) { logLines.unshift(s); logLines = logLines.slice(0, 6); statusEl.textContent = s; }
const alive = side => units.filter(u => u.alive && (!side || u.side === side));
const unitAt = (x, y) => units.find(u => u.alive && u.x === x && u.y === y);
const terrainAt = (x, y) => TERRAIN[grid[y][x]];
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

// ---------- movement & combat maths ----------
function computeReachable(u) {
  const c = CLASSES[u.cls];
  const best = new Map([[key(u.x, u.y), { cost: 0, path: [{ x: u.x, y: u.y }] }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curBest = best.get(key(cur.x, cur.y));
    if (!curBest || cur.cost > curBest.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (t.cost > 90) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;              // cannot pass enemies
      const cost = cur.cost + t.cost;
      if (cost > c.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { cost, path: [...curBest.path, { x: nx, y: ny }] });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  for (const [k] of best) { const [x, y] = k.split(',').map(Number); const o = unitAt(x, y); if (o && o !== u) best.delete(k); }
  return best;
}
function damageOf(att, def, bonus = 0) {
  const hill = terrainAt(att.x, att.y).atk || 0;
  return Math.max(1, att.atk + hill + bonus - def.def - (terrainAt(def.x, def.y).def || 0));
}
function canHit(att, def) { const d = dist(att, def), c = CLASSES[att.cls]; return d >= c.rmin && d <= c.rmax; }
function forecast(att, def, bonus = 0) {
  const dmg = damageOf(att, def, bonus);
  const counter = def.hp > dmg && canHit(def, att) ? damageOf(def, att) : 0;
  return { dmg, counter, kill: dmg >= def.hp, counterKill: counter >= att.hp };
}
function gainXp(u, n) {
  if (u.side !== 'hero' || !u.alive) return;
  u.xp += n;
  if (u.xp >= 100) {
    u.xp -= 100; u.lvl++; u.maxHp += 3; u.hp = Math.min(u.maxHp, u.hp + 8); u.atk += 1;
    if (u.lvl % 2 === 0) u.def += 1;
    addFloater(u, 'LEVEL UP!', '#ffd27d', 22); burst(u, '#ffd27d', 22); sfx('level');
    log(`${CLASSES[u.cls].name} reached level ${u.lvl}!`);
  }
}

// ---------- effects & audio ----------
function tileCX(x) { return BX + x * TILE + TILE / 2; }
function tileCY(y) { return BY + y * TILE + TILE / 2; }
function addFloater(u, text, color = '#fff', size = 20) {
  floaters.push({ x: tileCX(u.px), y: tileCY(u.py) - 34, text, color, size, t: 0 });
}
function burst(u, color, n = 14, spread = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.28, v = 30 + rng() * spread;
    particles.push({ x: tileCX(u.px), y: tileCY(u.py), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.5 + rng() * 0.5, color, r: 2 + rng() * 3 });
  }
}
let audioCtx = null;
function sfx(kind) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    const notes = { hit: [160, 90], crit: [320, 70], heal: [523, 784], level: [523, 659, 784], select: [440], move: [330], death: [220, 110, 55], win: [523, 659, 784, 1046], lose: [392, 330, 262], fire: [90, 60], turn: [392, 523] }[kind] || [440];
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = kind === 'hit' || kind === 'fire' ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f, t0 + i * 0.09);
      g.gain.setValueAtTime(0.12, t0 + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.09 + 0.22);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + i * 0.09); o.stop(t0 + i * 0.09 + 0.24);
    });
  } catch (e) { /* audio is optional */ }
}

// ---------- animation queue ----------
function enqueue(dur, update, done) { queue.push({ t: 0, dur, update, done }); }
function wait(dur) { enqueue(dur, null, null); }
const busy = () => queue.length > 0;

function animateMove(u, path, done) {
  if (path.length < 2) { if (done) done(); return; }
  let seg = 0;
  const stepSeg = () => {
    if (seg >= path.length - 1) { u.px = u.x; u.py = u.y; if (done) done(); return; }
    const a = path[seg], b = path[seg + 1]; seg++;
    enqueue(0.13, k => { u.px = a.x + (b.x - a.x) * k; u.py = a.y + (b.y - a.y) * k; }, stepSeg);
  };
  sfx('move'); stepSeg();
}
function applyDamage(att, def, bonus = 0, label = '') {
  const crit = rng() < 0.1;
  let dmg = damageOf(att, def, bonus) + ri(-1, 1);
  if (crit) dmg = Math.round(dmg * 1.5);
  dmg = Math.max(1, dmg);
  def.hp -= dmg; def.flash = 0.25;
  addFloater(def, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffb347' : '#ff6b5e', crit ? 26 : 21);
  burst(def, crit ? '#ffb347' : '#e8e3d5', crit ? 20 : 12);
  sfx(crit ? 'crit' : 'hit'); if (crit) shake = Math.max(shake, 5);
  log(`${CLASSES[att.cls].name} ${label || 'hits'} ${CLASSES[def.cls].name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  if (def.hp <= 0 && def.alive) {
    def.alive = false; def.hp = 0;
    burst(def, CLASSES[def.cls].color, 30, 170); sfx('death');
    log(`${CLASSES[def.cls].name} has fallen!`);
    if (def.side === 'foe') { stats.kills++; gainXp(att, 55); } else stats.deaths++;
  } else gainXp(att, 25);
  return dmg;
}
function animateAttack(att, def, bonus, label, done) {
  const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
  const ranged = dist(att, def) > 1;
  if (ranged) {
    const p = { x: tileCX(att.px), y: tileCY(att.py) - 10, tx: tileCX(def.px), ty: tileCY(def.py) - 10, t: 0, color: att.cls === 'mage' || att.cls === 'shaman' ? '#c99aff' : '#ffe9b0' };
    particles.push({ proj: p, t: 0, life: 0.3 });
    enqueue(0.3, k => { p.t = k; }, () => { applyDamage(att, def, bonus, label); wait(0.25); if (done) enqueue(0.01, null, done); });
  } else {
    enqueue(0.16, k => { att.lungeX = dx * 18 * Math.sin(k * Math.PI); att.lungeY = dy * 18 * Math.sin(k * Math.PI); },
      () => { att.lungeX = att.lungeY = 0; applyDamage(att, def, bonus, label); wait(0.28); if (done) enqueue(0.01, null, done); });
  }
}
function doAttack(att, def, bonus = 0, label = '', done) {
  animateAttack(att, def, bonus, label, () => {
    if (def.alive && att.alive && canHit(def, att)) {
      log(`${CLASSES[def.cls].name} counterattacks!`);
      animateAttack(def, att, 0, 'counters', done);
    } else if (done) done();
  });
}
function endUnit(u) {
  u.acted = true; u.moved = true;
  if (selected === u) { selected = null; mode = 'idle'; reachable = new Map(); }
  checkEnd();
}
function checkEnd() {
  if (screen !== 'play') return true;
  if (alive('foe').length === 0) {
    screen = levelIdx >= LEVELS.length - 1 ? 'campaign' : 'victory';
    sfx('win'); log('Victory!');
    return true;
  }
  if (alive('hero').length === 0) { screen = 'defeat'; sfx('lose'); return true; }
  return false;
}

// ---------- skills ----------
function skillTargets(u) {
  // returns list of {x,y} tiles the player may click for the skill
  const out = [];
  if (u.cls === 'cleric') {
    for (const a of alive('hero')) if (dist(u, a) <= 2 && a.hp < a.maxHp) out.push({ x: a.x, y: a.y });
  } else if (u.cls === 'cavalry') {
    for (const f of alive('foe')) if (dist(u, f) === 1) out.push({ x: f.x, y: f.y });
  } else if (u.cls === 'archer') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      for (let i = 1; i <= 4; i++) { const x = u.x + dx * i, y = u.y + dy * i; if (inBoard(x, y) && unitAt(x, y)?.side === 'foe') out.push({ x, y }); }
  } else if (u.cls === 'mage') {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
      if (Math.abs(x - u.x) + Math.abs(y - u.y) <= 3 && Math.abs(x - u.x) + Math.abs(y - u.y) >= 1) out.push({ x, y });
  }
  return out;
}
function useSkill(u, tx, ty) {
  u.cd = CLASSES[u.cls].cd;
  const finish = () => endUnit(u);
  if (u.cls === 'knight') {
    const foes = alive('foe').filter(f => dist(u, f) === 1);
    log(`Knight uses Cleave!`); shake = Math.max(shake, 4);
    enqueue(0.3, k => { u.lungeX = Math.sin(k * 6.28) * 8; }, () => {
      u.lungeX = 0;
      foes.forEach(f => applyDamage(u, f, -1, 'cleaves'));
      wait(0.3); enqueue(0.01, null, finish);
    });
  } else if (u.cls === 'archer') {
    const dx = Math.sign(tx - u.x), dy = Math.sign(ty - u.y);
    const foes = [];
    for (let i = 1; i <= 4; i++) { const o = unitAt(u.x + dx * i, u.y + dy * i); if (o?.side === 'foe') foes.push(o); }
    log('Archer uses Piercing Shot!');
    let i = 0; const next = () => { if (i >= foes.length) { finish(); return; } animateAttack(u, foes[i++], 0, 'pierces', next); };
    next();
  } else if (u.cls === 'mage') {
    log('Mage casts Fireball!'); sfx('fire'); shake = Math.max(shake, 7);
    const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: tx + dx, y: ty + dy }));
    for (const c of cells) if (inBoard(c.x, c.y)) burst({ px: c.x, py: c.y }, '#ff9a3d', 16, 120);
    enqueue(0.35, null, () => {
      for (const c of cells) { const o = inBoard(c.x, c.y) && unitAt(c.x, c.y); if (o && o !== u) applyDamage(u, o, o.side === 'hero' ? -4 : 1, 'burns'); }
      wait(0.3); enqueue(0.01, null, finish);
    });
  } else if (u.cls === 'cleric') {
    const a = unitAt(tx, ty);
    if (a) {
      const healed = Math.min(11, a.maxHp - a.hp);
      a.hp += healed; stats.heals += healed;
      addFloater(a, '+' + healed, '#7de08a', 22); burst(a, '#7de08a', 18, 80); sfx('heal');
      log(`Cleric mends ${CLASSES[a.cls].name} for ${healed}.`);
      gainXp(u, 35);
    }
    wait(0.3); enqueue(0.01, null, finish);
  } else if (u.cls === 'cavalry') {
    const f = unitAt(tx, ty);
    const bonus = u.movedDist >= 3 ? 5 : 0;
    log(bonus ? 'Cavalry charges with full momentum!' : 'Cavalry strikes (move 3+ first for +5).');
    if (f) doAttack(u, f, bonus, 'charges', finish); else finish();
  }
}

// ---------- enemy AI ----------
function aiPlan(u) {
  const reach = computeReachable(u);
  let best = null;
  const consider = (score, x, y, target, heal) => { if (!best || score > best.score) best = { score, x, y, target, heal }; };
  for (const [k, info] of reach) {
    const [x, y] = k.split(',').map(Number);
    const tDef = terrainAt(x, y).def || 0;
    const nearest = Math.min(...alive('hero').map(h => Math.abs(h.x - x) + Math.abs(h.y - y)));
    let base = tDef * 2.2 - nearest * 0.55 + (terrainAt(x, y).heal ? 3 : 0);
    if (u.cls === 'shaman') {
      for (const a of alive('foe')) {
        if (a !== u && a.hp < a.maxHp - 3 && Math.abs(a.x - x) + Math.abs(a.y - y) <= 2)
          consider(base + Math.min(9, a.maxHp - a.hp) * 1.6, x, y, a, true);
      }
    }
    const ghost = { ...u, x, y };
    for (const h of alive('hero')) {
      if (!canHit(ghost, h)) continue;
      const f = forecast(ghost, h);
      let s = base + f.dmg * 2.1 + (f.kill ? 26 : 0) - f.counter * 1.15 - (f.counterKill ? 18 : 0);
      if (h.cls === 'cleric' || h.cls === 'mage') s += 3;          // hunt the fragile
      if (h.hp <= f.dmg + 3) s += 5;                                // finish the wounded
      consider(s, x, y, h, false);
    }
    consider(base - 0.01, x, y, null, false);                       // advance / hold
  }
  return { plan: best, reach };
}
function enemyTurn() {
  phase = 'enemy'; selected = null; mode = 'idle';
  showBanner('Enemy Turn');
  const foes = alive('foe');
  let i = 0;
  const next = () => {
    if (checkEnd()) return;
    if (i >= foes.length) { startPlayerTurn(); return; }
    const u = foes[i++];
    if (!u.alive) { next(); return; }
    const { plan, reach } = aiPlan(u);
    const info = reach.get(key(plan.x, plan.y));
    const fromX = u.x, fromY = u.y;
    u.x = plan.x; u.y = plan.y; u.movedDist = Math.abs(plan.x - fromX) + Math.abs(plan.y - fromY);
    animateMove(u, info ? info.path : [{ x: u.x, y: u.y }], () => {
      if (plan.heal && plan.target?.alive) {
        const healed = Math.min(9, plan.target.maxHp - plan.target.hp);
        plan.target.hp += healed;
        addFloater(plan.target, '+' + healed, '#7de08a', 20); burst(plan.target, '#7de08a', 14, 70); sfx('heal');
        log(`Shaman mends ${CLASSES[plan.target.cls].name} for ${healed}.`);
        wait(0.3); enqueue(0.01, null, next);
      } else if (plan.target?.alive) {
        doAttack(u, plan.target, 0, 'hits', next);
      } else { wait(0.12); enqueue(0.01, null, next); }
    });
  };
  wait(0.55); enqueue(0.01, null, next);
}
function startPlayerTurn() {
  turn++; stats.turns++;
  phase = 'player';
  for (const u of alive()) {
    u.moved = false; u.acted = false; u.movedDist = 0;
    if (u.cd > 0) u.cd--;
    const heal = terrainAt(u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) { u.hp = Math.min(u.maxHp, u.hp + heal); addFloater(u, '+' + heal, '#7de08a', 17); }
  }
  showBanner('Your Turn — ' + turn);
  sfx('turn');
  const first = alive('hero').find(u => !u.acted);
  if (first) cursor = { x: first.x, y: first.y };
}
function showBanner(text) { banner = text; bannerT = 1.15; }

// ---------- rendering ----------
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, size = 16, color = '#f2ead8', align = 'left', bold = false) {
  ctx.font = `${bold ? '700 ' : ''}${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
const TILE_COLORS = { '.': ['#7fae56', '#76a34f'], 'R': ['#c2a878', '#b89e6c'], 'F': ['#5d8f47', '#54853f'], 'H': ['#a8a06b', '#9d955f'], '~': ['#3f7fae', '#38749f'], '=': ['#a97c50', '#9c7147'], '+': ['#b8b0a0', '#aaa28e'], 'M': ['#8b8fa3', '#7d8198'], 'S': ['#9a9478', '#8f896c'] };
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function drawTile(x, y) {
  const ch = grid[y][x], px = BX + x * TILE, py = BY + y * TILE;
  const [a, b] = TILE_COLORS[ch];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);
  const h1 = hash2(x, y), h2 = hash2(y + 40, x + 9);
  ctx.save(); ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
  if (ch === '.' || ch === 'F') {  // grass tufts
    ctx.strokeStyle = 'rgba(46,84,32,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + hash2(x * 3 + i, y) * 52, gy = py + 14 + hash2(x, y * 3 + i) * 46;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 9); ctx.stroke();
    }
  }
  if (ch === 'F') {
    for (const [ox, oy, s] of [[20, 44, 1], [48, 38, 1.2], [34, 56, 0.85]]) {
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(px + ox - 3, py + oy - 8, 6, 12);
      ctx.fillStyle = '#2f5d2a';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 34 * s); ctx.lineTo(px + ox - 15 * s, py + oy - 6); ctx.lineTo(px + ox + 15 * s, py + oy - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a7034';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - 40 * s); ctx.lineTo(px + ox - 11 * s, py + oy - 16 * s); ctx.lineTo(px + ox + 11 * s, py + oy - 16 * s); ctx.closePath(); ctx.fill();
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = '#8d8552';
    ctx.beginPath(); ctx.moveTo(px + 6, py + 58); ctx.lineTo(px + 36, py + 18); ctx.lineTo(px + 66, py + 58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5ad7d';
    ctx.beginPath(); ctx.moveTo(px + 36, py + 18); ctx.lineTo(px + 48, py + 38); ctx.lineTo(px + 30, py + 40); ctx.closePath(); ctx.fill();
  }
  if (ch === 'M') {
    ctx.fillStyle = '#6d7186';
    ctx.beginPath(); ctx.moveTo(px - 4, py + 72); ctx.lineTo(px + 30, py + 8); ctx.lineTo(px + 58, py + 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#585c70';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 72); ctx.lineTo(px + 54, py + 22); ctx.lineTo(px + 78, py + 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eef1f8';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 8); ctx.lineTo(px + 39, py + 24); ctx.lineTo(px + 31, py + 28); ctx.lineTo(px + 23, py + 23); ctx.closePath(); ctx.fill();
  }
  if (ch === '~') {
    ctx.strokeStyle = 'rgba(220,240,255,.6)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20, off = Math.sin(time * 1.6 + x + i * 2) * 4;
      ctx.beginPath(); ctx.moveTo(px + 8 + off, wy); ctx.quadraticCurveTo(px + 24 + off, wy - 6, px + 40 + off, wy); ctx.quadraticCurveTo(px + 52 + off, wy + 5, px + 64 + off, wy); ctx.stroke();
    }
  }
  if (ch === '=') {
    ctx.fillStyle = '#8a6238';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 2, py + 6 + i * 14, TILE - 4, 9);
    ctx.fillStyle = '#6e4c28'; ctx.fillRect(px + 6, py, 6, TILE); ctx.fillRect(px + TILE - 12, py, 6, TILE);
  }
  if (ch === '+') {
    ctx.fillStyle = '#98917c'; ctx.fillRect(px + 12, py + 22, 48, 40);
    ctx.fillStyle = '#7e7765';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 12 + i * 13, py + 12, 9, 12);
    ctx.fillStyle = '#5d5747'; ctx.fillRect(px + 30, py + 40, 12, 22);
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(px + 36, py + 12); ctx.lineTo(px + 52, py + 17); ctx.lineTo(px + 36, py + 22); ctx.closePath(); ctx.fill();
  }
  if (ch === 'S') {
    ctx.fillStyle = '#7d775c';
    ctx.fillRect(px + 12, py + 18, 10, 38); ctx.fillRect(px + 48, py + 26, 10, 30); ctx.fillRect(px + 8, py + 12, 20, 8);
    ctx.fillStyle = '#6b654e'; ctx.fillRect(px + 26, py + 52, 22, 8);
  }
  if (ch === 'R') {
    ctx.fillStyle = 'rgba(120,96,58,.5)';
    ctx.beginPath(); ctx.ellipse(px + 18 + h1 * 36, py + 18 + h2 * 36, 7, 4, 0.4, 0, 6.29); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(30,40,20,.18)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}
function drawUnit(u) {
  const c = CLASSES[u.cls];
  const cx = tileCX(u.px) + u.lungeX, cy = tileCY(u.py) + u.lungeY + Math.sin(time * 2.4 + u.bob) * 1.6;
  const done = u.side === 'hero' && u.acted && phase === 'player';
  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // team ring + shadow
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 7, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5e4d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 23, 8, 0, 0, 6.29); ctx.stroke();
  if (u.cls === 'cavalry') {  // horse
    ctx.fillStyle = '#8a5a36';
    ctx.beginPath(); ctx.ellipse(cx, cy + 8, 24, 13, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 22, cy - 4, 10, 7, -0.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 5;
    for (const lx of [-16, -6, 10, 18]) { ctx.beginPath(); ctx.moveTo(cx + lx, cy + 16); ctx.lineTo(cx + lx, cy + 27); ctx.stroke(); }
    ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 23, cy + 2); ctx.quadraticCurveTo(cx - 32, cy + 12, cx - 28, cy + 24); ctx.stroke();
  }
  // body
  const bodyY = u.cls === 'cavalry' ? cy - 12 : cy + 4;
  ctx.fillStyle = u.flash > 0 ? '#ffffff' : c.color;
  ctx.beginPath();
  ctx.moveTo(cx - 14, bodyY + 22); ctx.quadraticCurveTo(cx - 15, bodyY - 8, cx, bodyY - 10);
  ctx.quadraticCurveTo(cx + 15, bodyY - 8, cx + 14, bodyY + 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.trim; ctx.fillRect(cx - 14, bodyY + 12, 28, 4);
  // head
  ctx.fillStyle = u.flash > 0 ? '#fff' : (u.side === 'foe' ? '#9db87a' : '#f2c894');
  ctx.beginPath(); ctx.arc(cx, bodyY - 18, 10.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#26221c';
  ctx.beginPath(); ctx.arc(cx - 3.5, bodyY - 18, 1.6, 0, 6.29); ctx.arc(cx + 3.5, bodyY - 18, 1.6, 0, 6.29); ctx.fill();
  // class gear
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  if (u.cls === 'knight' || u.cls === 'warlord') {
    ctx.fillStyle = u.cls === 'warlord' ? '#4a4a55' : '#c8d2de';
    ctx.beginPath(); ctx.arc(cx, bodyY - 20, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, bodyY - 21, 22, 4);
    ctx.strokeStyle = u.cls === 'warlord' ? '#ff5e4d' : '#57b6ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, bodyY - 31); ctx.quadraticCurveTo(cx + 8, bodyY - 36, cx + 12, bodyY - 28); ctx.stroke();
    ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 3.4;   // sword
    ctx.beginPath(); ctx.moveTo(cx + 15, bodyY + 8); ctx.lineTo(cx + 26, bodyY - 14); ctx.stroke();
    ctx.fillStyle = c.trim;                              // shield
    ctx.beginPath(); ctx.moveTo(cx - 22, bodyY - 4); ctx.lineTo(cx - 11, bodyY - 4); ctx.lineTo(cx - 11, bodyY + 10); ctx.quadraticCurveTo(cx - 16, bodyY + 17, cx - 22, bodyY + 10); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'archer' || u.cls === 'darkarcher') {
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(cx, bodyY - 19, 12.5, Math.PI * 0.85, Math.PI * 2.15); ctx.arc(cx, bodyY - 17, 9.5, Math.PI * 2.1, Math.PI * 0.9, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4;    // bow
    ctx.beginPath(); ctx.arc(cx + 19, bodyY, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx + 19 + Math.cos(-1.25) * 15, bodyY + Math.sin(-1.25) * 15); ctx.lineTo(cx + 19 + Math.cos(1.25) * 15, bodyY + Math.sin(1.25) * 15); ctx.stroke();
  } else if (u.cls === 'mage' || u.cls === 'shaman') {
    ctx.fillStyle = c.color;                              // tall hat
    ctx.beginPath(); ctx.moveTo(cx - 13, bodyY - 24); ctx.lineTo(cx + 3, bodyY - 52); ctx.lineTo(cx + 13, bodyY - 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.trim; ctx.fillRect(cx - 14, bodyY - 26, 28, 4);
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4;    // staff
    ctx.beginPath(); ctx.moveTo(cx + 17, bodyY + 20); ctx.lineTo(cx + 20, bodyY - 26); ctx.stroke();
    ctx.fillStyle = u.cls === 'mage' ? '#c99aff' : '#ff8fb8';
    ctx.beginPath(); ctx.arc(cx + 20, bodyY - 30, 6 + Math.sin(time * 4 + u.bob) * 1.2, 0, 6.29); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.fillStyle = '#f5f0e0';
    ctx.beginPath(); ctx.arc(cx, bodyY - 19, 12.5, Math.PI * 0.85, Math.PI * 2.15); ctx.arc(cx, bodyY - 17, 9.5, Math.PI * 2.1, Math.PI * 0.9, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(cx + 17, bodyY + 20); ctx.lineTo(cx + 17, bodyY - 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, bodyY - 16); ctx.lineTo(cx + 24, bodyY - 16); ctx.stroke();
  } else if (u.cls === 'cavalry') {
    ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 3.4;    // lance
    ctx.beginPath(); ctx.moveTo(cx + 12, bodyY + 10); ctx.lineTo(cx + 34, bodyY - 16); ctx.stroke();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.moveTo(cx + 26, bodyY - 9); ctx.lineTo(cx + 34, bodyY - 16); ctx.lineTo(cx + 33, bodyY - 4); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'goblin') {
    ctx.fillStyle = '#9db87a';                            // ears
    ctx.beginPath(); ctx.moveTo(cx - 9, bodyY - 22); ctx.lineTo(cx - 22, bodyY - 28); ctx.lineTo(cx - 10, bodyY - 14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 9, bodyY - 22); ctx.lineTo(cx + 22, bodyY - 28); ctx.lineTo(cx + 10, bodyY - 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 3;      // dagger
    ctx.beginPath(); ctx.moveTo(cx + 14, bodyY + 8); ctx.lineTo(cx + 24, bodyY - 4); ctx.stroke();
  } else if (u.cls === 'brute') {
    ctx.fillStyle = '#e8e3d5';                            // tusks
    ctx.beginPath(); ctx.moveTo(cx - 6, bodyY - 11); ctx.lineTo(cx - 8, bodyY - 18); ctx.lineTo(cx - 2, bodyY - 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 6, bodyY - 11); ctx.lineTo(cx + 8, bodyY - 18); ctx.lineTo(cx + 2, bodyY - 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 6;      // club
    ctx.beginPath(); ctx.moveTo(cx + 15, bodyY + 10); ctx.lineTo(cx + 28, bodyY - 16); ctx.stroke();
  }
  // HP bar
  const bw = 46, bx = cx - bw / 2, by = cy + 31;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#5ec95e' : frac > 0.25 ? '#e8b93d' : '#e04a3a';
  ctx.fillRect(bx, by, bw * frac, 6);
  text(`${u.hp}`, cx, by + 3, 10, '#fff', 'center', true);
  if (u.side === 'hero' && u.lvl > 1) text('Lv' + u.lvl, cx + 26, cy - 26, 12, '#ffd27d', 'center', true);
  if (u.side === 'hero' && u.cd === 0 && !u.acted && phase === 'player') {
    ctx.fillStyle = '#ffd27d'; ctx.beginPath(); ctx.arc(cx - 24, cy - 26, 4.5, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

let buttons = [];
function button(x, y, w, h, label, action, opts = {}) {
  const dis = opts.disabled;
  const hov = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = dis ? '#3a352c' : hov ? '#8a5a2b' : '#5d4326';
  rr(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = dis ? '#55504a' : '#c9a227'; ctx.lineWidth = 1.6; rr(x, y, w, h, 9); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 17, dis ? '#8a8578' : '#ffe9b0', 'center', true);
  if (!dis) buttons.push({ x, y, w, h, action });
}
function wrap(s, x, y, maxW, size = 15, color = '#e8dfc8', lh = 20) {
  ctx.font = `${size}px Georgia, serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(line, x, yy, size, color); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(line, x, yy, size, color);
  return yy + lh;
}
function unitCard(u, x, y, w) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(x, y, w, 118, 10); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5e4d'; ctx.lineWidth = 1.6; rr(x, y, w, 118, 10); ctx.stroke();
  text(`${c.name}${u.side === 'hero' ? '  Lv' + u.lvl : ''}`, x + 14, y + 20, 19, '#ffe9b0', 'left', true);
  text(`HP ${u.hp}/${u.maxHp}`, x + w - 14, y + 20, 16, '#fff', 'right', true);
  ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x + 14, y + 34, w - 28, 9);
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#5ec95e' : u.hp / u.maxHp > 0.25 ? '#e8b93d' : '#e04a3a';
  ctx.fillRect(x + 14, y + 34, (w - 28) * clamp(u.hp / u.maxHp, 0, 1), 9);
  text(`ATK ${u.atk}   DEF ${u.def}   MOVE ${c.move}   RANGE ${c.rmin === c.rmax ? c.rmin : c.rmin + '–' + c.rmax}`, x + 14, y + 60, 15.5, '#e8dfc8');
  const t = terrainAt(u.x, u.y);
  text(`On ${t.name}${t.note ? ' (' + t.note + ')' : ''}`, x + 14, y + 82, 14.5, '#b8c9a8');
  if (u.side === 'hero') {
    text(u.cd > 0 ? `✦ ${c.skill} — ready in ${u.cd} turn${u.cd > 1 ? 's' : ''}` : `✦ ${c.skill} ready (Q): ${c.skillText}`, x + 14, y + 103, 14, u.cd > 0 ? '#9a9484' : '#ffd27d');
  } else if (u.cls === 'shaman') text('✦ Mends wounded allies', x + 14, y + 103, 14, '#ffb8d0');
  else if (u.cls === 'warlord') text('✦ Boss — strikes at range 1–2', x + 14, y + 103, 14, '#ffb0a0');
}
function drawPanel() {
  ctx.fillStyle = '#241c14'; ctx.fillRect(PX - 12, BY - 8, PW + 24, ROWS * TILE + 16);
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 1.6; ctx.strokeRect(PX - 12, BY - 8, PW + 24, ROWS * TILE + 16);
  let y = BY + 8;
  text(LEVELS[levelIdx].name, PX, y + 10, 18, '#ffe9b0', 'left', true); y += 30;
  text(`Turn ${turn}   ·   ${phase === 'player' ? 'Your move' : 'Enemy moving…'}   ·   Foes left: ${alive('foe').length}`, PX, y + 8, 15, '#cfc4a8'); y += 26;
  y = wrap(LEVELS[levelIdx].objective, PX, y + 8, PW, 14, '#a8b89a', 18) + 2;
  const focus = (hover.x >= 0 && unitAt(hover.x, hover.y)) || selected;
  if (focus) { unitCard(focus, PX, y, PW); y += 128; }
  else { text('Select a hero (blue ring).', PX, y + 14, 15, '#cfc4a8'); text('Gold dot = skill ready. Tab cycles heroes.', PX, y + 36, 14, '#9a9484'); y += 56; }
  // forecast
  const foe = hover.x >= 0 ? unitAt(hover.x, hover.y) : null;
  if (selected && foe?.side === 'foe' && canHit(selected, foe) && phase === 'player') {
    const f = forecast(selected, foe);
    ctx.fillStyle = 'rgba(120,30,20,.45)'; rr(PX, y, PW, 62, 10); ctx.fill();
    ctx.strokeStyle = '#ff8a75'; rr(PX, y, PW, 62, 10); ctx.stroke();
    text(`⚔ ${CLASSES[selected.cls].name} → ${CLASSES[foe.cls].name}: ${f.dmg} dmg${f.kill ? ' — KILL!' : ''}`, PX + 14, y + 20, 16, '#ffd9d0', 'left', true);
    text(f.counter ? `Counter: ${f.counter} dmg${f.counterKill ? ' — you would fall!' : ''}` : 'No counterattack.', PX + 14, y + 43, 15, '#f2c4b8');
    y += 72;
  } else if (mode === 'skill' && selected) {
    ctx.fillStyle = 'rgba(90,70,10,.5)'; rr(PX, y, PW, 44, 10); ctx.fill();
    text(`✦ ${CLASSES[selected.cls].skill}: pick a gold tile (Esc cancels)`, PX + 14, y + 22, 15, '#ffd27d', 'left', true);
    y += 54;
  }
  // roster
  text('— Company —', PX, y + 8, 14, '#9a9484'); y += 24;
  for (const h of heroes) {
    const c = CLASSES[h.cls];
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(PX + 8, y + 8, 6, 0, 6.29); ctx.fill();
    text(h.alive ? `${c.name} Lv${h.lvl}` : `${c.name} — fallen`, PX + 22, y + 8, 14.5, h.alive ? (h.acted ? '#8a8578' : '#f2ead8') : '#7a5a52');
    text(h.alive ? `${h.hp}/${h.maxHp}${h.cd === 0 && !h.acted ? '  ✦' : ''}` : '✝', PX + PW, y + 8, 14.5, '#cfc4a8', 'right');
    y += 21;
  }
  y += 6;
  const canAct = screen === 'play' && phase === 'player' && !busy() && selected && !selected.acted;
  button(PX, y, 166, 42, selected ? `✦ ${CLASSES[selected.cls].skill} (Q)` : '✦ Skill (Q)', () => trySkill(), { disabled: !canAct || selected.cd > 0, size: 15 });
  button(PX + 178, y, 166, 42, 'Wait (Space)', () => { if (selected) { endUnit(selected); } }, { disabled: !canAct, size: 15 });
  y += 52;
  button(PX, y, 166, 44, 'End Turn (E) ▶', () => { if (phase === 'player' && !busy()) enemyTurn(); }, { disabled: screen !== 'play' || phase !== 'player' || busy(), size: 16 });
  button(PX + 178, y, 80, 44, 'Help (H)', () => { help = !help; }, { size: 15 });
  button(PX + 266, y, 78, 44, muted ? '🔇 (M)' : '🔊 (M)', () => { muted = !muted; }, { size: 15 });
  y += 56;
  for (const line of logLines.slice(0, 4)) y = wrap('· ' + line, PX, y + 6, PW, 13.5, '#b8ae96', 17);
}
function drawBoard() {
  ctx.fillStyle = '#1d1710'; ctx.fillRect(BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);
  // highlights
  if (screen === 'play' && phase === 'player' && selected && !busy()) {
    if (mode === 'skill') {
      for (const t of skillTargets(selected)) {
        ctx.fillStyle = 'rgba(255,210,80,.4)'; ctx.fillRect(BX + t.x * TILE + 2, BY + t.y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#ffd27d'; ctx.lineWidth = 2.4; ctx.strokeRect(BX + t.x * TILE + 3, BY + t.y * TILE + 3, TILE - 6, TILE - 6);
      }
      if (selected.cls === 'mage' && hover.x >= 0) {
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = hover.x + dx, y = hover.y + dy;
          if (inBoard(x, y)) { ctx.fillStyle = 'rgba(255,110,40,.45)'; ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4); }
        }
      }
    } else {
      for (const [k] of reachable) {
        const [x, y] = k.split(',').map(Number);
        ctx.fillStyle = 'rgba(70,150,255,.34)'; ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4);
      }
      const c = CLASSES[selected.cls];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = Math.abs(x - selected.x) + Math.abs(y - selected.y);
        if (d >= c.rmin && d <= c.rmax) { ctx.fillStyle = 'rgba(255,80,60,.20)'; ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4); }
      }
      const hp = hover.x >= 0 && reachable.get(key(hover.x, hover.y));
      if (hp && hp.path.length > 1) {
        ctx.fillStyle = '#fff';
        for (const p of hp.path.slice(1)) { ctx.beginPath(); ctx.arc(tileCX(p.x), tileCY(p.y), 6, 0, 6.29); ctx.fill(); }
      }
    }
    ctx.strokeStyle = '#ffd27d'; ctx.lineWidth = 3;
    ctx.strokeRect(BX + selected.x * TILE + 3, BY + selected.y * TILE + 3, TILE - 6, TILE - 6);
  }
  if (hover.x >= 0 && screen === 'play') {
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.strokeRect(BX + hover.x * TILE + 1.5, BY + hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  for (const u of [...alive()].sort((a, b) => a.py - b.py)) drawUnit(u);
  // particles & floaters
  for (const p of particles) {
    if (p.proj) {
      const q = p.proj, x = q.x + (q.tx - q.x) * q.t, y = q.y + (q.ty - q.y) * q.t - Math.sin(q.t * Math.PI) * 46;
      ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.29); ctx.fill();
      ctx.strokeStyle = q.color; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (q.tx - q.x) * 0.06, y - (q.ty - q.y) * 0.06 + 4); ctx.stroke();
    } else {
      ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const f of floaters) {
    ctx.globalAlpha = clamp(1.4 - f.t, 0, 1);
    text(f.text, f.x, f.y - f.t * 44, f.size, f.color, 'center', true);
    ctx.globalAlpha = 1;
  }
}
function drawTop() {
  ctx.fillStyle = '#1d1710'; ctx.fillRect(0, 0, W, 80);
  text('⚔ EMBERFALL TACTICS', 28, 40, 30, '#ffd27d', 'left', true);
  text('Three maps · five heroes · terrain, skills & a cunning foe', 470, 42, 16, '#b8ae96');
  text(screen === 'play' ? `${LEVELS[levelIdx].name.split('—')[0].trim()} · Turn ${turn}` : '', W - 28, 40, 17, '#e8dfc8', 'right', true);
  ctx.fillStyle = '#0f0c08'; ctx.fillRect(0, H - 44, W, 44);
  text('Click hero → blue tiles move · red tiles = attack range · click foe to strike · Q skill · Tab next hero · E end turn · Arrows + Enter also work', W / 2, H - 22, 15, '#a89c80', 'center');
}
function overlayPanel(w, h) {
  ctx.fillStyle = 'rgba(10,8,5,.62)'; ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = '#2a2116'; rr(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2.4; rr(x, y, w, h, 16); ctx.stroke();
  return { x, y };
}
function drawScreens() {
  if (screen === 'title') {
    ctx.fillStyle = 'rgba(10,8,5,.55)'; ctx.fillRect(0, 0, W, H);
    text('EMBERFALL', W / 2, 168, 92, '#ffd27d', 'center', true);
    text('T A C T I C S', W / 2, 240, 44, '#f2ead8', 'center', true);
    text('Lead five heroes across the ford, the ruins and the Ashen Keep.', W / 2, 296, 20, '#e8dfc8', 'center');
    text('Move on blue, strike in red, hold forests and forts, mind the counterattack —', W / 2, 326, 17, '#b8ae96', 'center');
    text('and fell the shaman before it mends the Warlord’s guard.', W / 2, 350, 17, '#b8ae96', 'center');
    button(W / 2 - 150, 392, 300, 60, '▶  Begin the Campaign', () => { stats = { turns: 0, kills: 0, deaths: 0, heals: 0 }; loadLevel(0, true); screen = 'intro'; sfx('turn'); }, { size: 20 });
    button(W / 2 - 150, 466, 300, 48, 'How to Play (H)', () => { help = true; }, { size: 17 });
    text('Knight · Archer · Mage · Cleric · Cavalry — each with a skill on cooldown', W / 2, 552, 16, '#9a9484', 'center');
  } else if (screen === 'intro') {
    const { x, y } = overlayPanel(680, 380);
    text(LEVELS[levelIdx].name, W / 2, y + 66, 34, '#ffd27d', 'center', true);
    wrap(LEVELS[levelIdx].objective, x + 60, y + 122, 560, 18, '#e8dfc8', 26);
    const foes = LEVELS[levelIdx].foes.map(f => CLASSES[f[0]].name);
    const counts = {}; foes.forEach(f => counts[f] = (counts[f] || 0) + 1);
    text('Enemy force: ' + Object.entries(counts).map(([n, c]) => `${c}× ${n}`).join(' · '), W / 2, y + 196, 16, '#ffb0a0', 'center');
    text('Your company carries its levels onward; wounds mend halfway between maps.', W / 2, y + 230, 15, '#b8ae96', 'center');
    button(W / 2 - 130, y + 268, 260, 56, '⚔  To Battle', () => { screen = 'play'; showBanner('Your Turn — 1'); sfx('turn'); }, { size: 20 });
  } else if (screen === 'victory') {
    const { y } = overlayPanel(620, 340);
    text('✦ VICTORY ✦', W / 2, y + 74, 48, '#ffd27d', 'center', true);
    text(`${LEVELS[levelIdx].name} is yours, in ${turn} turns.`, W / 2, y + 130, 19, '#e8dfc8', 'center');
    text(`Foes felled so far: ${stats.kills} · Heroes fallen: ${stats.deaths} · Healing done: ${stats.heals}`, W / 2, y + 166, 16, '#b8ae96', 'center');
    button(W / 2 - 150, y + 208, 300, 56, 'March On ▶', () => { loadLevel(levelIdx + 1, false); screen = 'intro'; }, { size: 19 });
  } else if (screen === 'defeat') {
    const { y } = overlayPanel(620, 340);
    text('THE COMPANY FALLS', W / 2, y + 74, 42, '#ff8a75', 'center', true);
    text(`The ember fades on turn ${turn} of ${LEVELS[levelIdx].name}.`, W / 2, y + 130, 18, '#e8dfc8', 'center');
    text('Tip: forests and forts blunt blows; check the counterattack forecast.', W / 2, y + 164, 15, '#b8ae96', 'center');
    button(W / 2 - 260, y + 208, 250, 54, '↻ Retry Chapter', () => { loadLevel(levelIdx, levelIdx === 0); screen = 'intro'; }, { size: 18 });
    button(W / 2 + 10, y + 208, 250, 54, 'Restart Campaign', () => { stats = { turns: 0, kills: 0, deaths: 0, heals: 0 }; loadLevel(0, true); screen = 'intro'; }, { size: 18 });
  } else if (screen === 'campaign') {
    const { y } = overlayPanel(700, 430);
    text('✦ THE EMBER ENDURES ✦', W / 2, y + 70, 44, '#ffd27d', 'center', true);
    text('The Warlord has fallen and the Ashen Keep is quiet at last.', W / 2, y + 120, 19, '#e8dfc8', 'center');
    const grade = stats.deaths === 0 && stats.turns <= 24 ? 'S' : stats.deaths <= 1 ? 'A' : stats.deaths <= 3 ? 'B' : 'C';
    text(`Campaign grade:  ${grade}`, W / 2, y + 182, 34, '#ffe9b0', 'center', true);
    text(`Total turns: ${stats.turns + turn} · Foes felled: ${stats.kills} · Heroes fallen: ${stats.deaths} · Healing: ${stats.heals}`, W / 2, y + 232, 17, '#cfc4a8', 'center');
    text(heroes.map(h => `${CLASSES[h.cls].name} Lv${h.lvl}`).join(' · '), W / 2, y + 266, 16, '#a8b89a', 'center');
    button(W / 2 - 150, y + 308, 300, 56, '↻ Play Again', () => { stats = { turns: 0, kills: 0, deaths: 0, heals: 0 }; loadLevel(0, true); screen = 'intro'; }, { size: 19 });
  }
  if (help) {
    const { x, y } = overlayPanel(760, 560);
    text('How to Play', W / 2, y + 48, 34, '#ffd27d', 'center', true);
    const lines = [
      'Goal: rout every enemy on each of the three maps. Heroes keep levels between maps.',
      'Select a hero: blue tiles are where they can move (forest/hill cost 2, rivers and',
      'mountains block). Red tiles are their attack range from where they stand.',
      'After moving, click a foe in range to attack — the panel forecasts damage and the',
      'counterattack. Archers cannot hit adjacent foes; mages strike at range 1–2.',
      'Skills (Q, gold dot = ready): Knight Cleave · Archer Piercing Shot · Mage Fireball',
      '(mind friendly fire!) · Cleric Mend · Cavalry Charge (+5 after moving 3+ tiles).',
      'Terrain: Forest +2 DEF · Hill +1 ATK/DEF · Ruins +2 DEF · Fort +3 DEF and heals 4.',
      'The enemy AI hunts your fragile heroes and finishes the wounded — screen them',
      'with the Knight, and kill shamans before they mend their allies.',
      'Keys: Arrows/WASD cursor · Enter select · Tab next hero · Q skill · Space wait ·',
      'E end turn · Esc cancel · H help · M mute. Mouse and touch work throughout.',
    ];
    lines.forEach((l, i) => text(l, x + 48, y + 98 + i * 30, 16.5, '#e8dfc8'));
    button(W / 2 - 100, y + 486, 200, 48, 'Close (Esc)', () => { help = false; }, { size: 17 });
  }
  if (banner && bannerT > 0 && screen === 'play') {
    ctx.globalAlpha = clamp(bannerT / 0.4, 0, 1);
    ctx.fillStyle = 'rgba(20,14,8,.78)'; rr(W / 2 - 240, 330, 480, 74, 14); ctx.fill();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2; rr(W / 2 - 240, 330, 480, 74, 14); ctx.stroke();
    text(banner, W / 2, 368, 36, banner.startsWith('Enemy') ? '#ff8a75' : '#ffd27d', 'center', true);
    ctx.globalAlpha = 1;
  }
}

// ---------- input ----------
const mouse = { x: -1, y: -1 };
let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  view.scale = Math.min(innerWidth / W, innerHeight / H);
  view.ox = (innerWidth - W * view.scale) / 2;
  view.oy = (innerHeight - H * view.scale) / 2;
  ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
}
addEventListener('resize', resize); resize();
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - view.ox) / view.scale, y: (e.clientY - r.top - view.oy) / view.scale };
}
function tileFrom(p) {
  const x = Math.floor((p.x - BX) / TILE), y = Math.floor((p.y - BY) / TILE);
  return inBoard(x, y) ? { x, y } : { x: -1, y: -1 };
}
function selectUnit(u) {
  selected = u; mode = u.moved ? 'moved' : 'idle';
  reachable = u.moved ? new Map() : computeReachable(u);
  cursor = { x: u.x, y: u.y };
  sfx('select');
}
function trySkill() {
  const u = selected;
  if (!u || u.acted || u.cd > 0 || busy() || phase !== 'player' || screen !== 'play') return;
  if (u.cls === 'knight') {
    if (alive('foe').some(f => dist(u, f) === 1)) useSkill(u, u.x, u.y);
    else log('Cleave needs an adjacent enemy.');
    return;
  }
  if (skillTargets(u).length === 0) { log(`${CLASSES[u.cls].skill}: no valid target in reach.`); return; }
  mode = 'skill';
}
function clickTile(tx, ty) {
  if (screen !== 'play' || phase !== 'player' || busy() || help) return;
  const occ = unitAt(tx, ty);
  if (mode === 'skill' && selected) {
    if (skillTargets(selected).some(t => t.x === tx && t.y === ty)) { const u = selected; mode = 'idle'; useSkill(u, tx, ty); }
    else mode = selected.moved ? 'moved' : 'idle';
    return;
  }
  if (selected && occ?.side === 'foe' && canHit(selected, occ)) {
    const u = selected;
    doAttack(u, occ, 0, 'hits', () => endUnit(u));
    return;
  }
  if (occ?.side === 'hero' && !occ.acted) {
    if (occ === selected && selected.moved) endUnit(selected);
    else if (occ !== selected) selectUnit(occ);
    return;
  }
  if (selected && !selected.moved && reachable.has(key(tx, ty)) && !(tx === selected.x && ty === selected.y)) {
    const u = selected, info = reachable.get(key(tx, ty));
    u.moved = true; u.movedDist = info.path.length - 1;
    u.x = tx; u.y = ty; mode = 'moved'; reachable = new Map();
    cursor = { x: tx, y: ty };
    animateMove(u, info.path, () => {
      const foes = alive('foe').filter(f => canHit(u, f));
      log(foes.length ? `${CLASSES[u.cls].name} can strike ${foes.map(f => CLASSES[f.cls].name).join(', ')} — or Wait.` : `${CLASSES[u.cls].name} moved. Q for skill, Space to wait.`);
    });
    return;
  }
  if (selected && tx === selected.x && ty === selected.y && selected.moved) { endUnit(selected); return; }
  if (!occ) { selected = null; mode = 'idle'; reachable = new Map(); }
}
canvas.addEventListener('pointermove', e => {
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y;
  hover = tileFrom(p);
  if (hover.x >= 0) cursor = { ...hover };
});
canvas.addEventListener('pointerdown', e => {
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y;
  for (const b of buttons) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  const t = tileFrom(p);
  if (t.x >= 0) { hover = t; cursor = { ...t }; clickTile(t.x, t.y); }
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'h') { help = !help; return; }
  if (k === 'm') { muted = !muted; return; }
  if (k === 'escape') { help = false; if (mode === 'skill') mode = selected?.moved ? 'moved' : 'idle'; else { selected = null; reachable = new Map(); } return; }
  if (screen === 'title' && (k === 'enter' || k === ' ')) { stats = { turns: 0, kills: 0, deaths: 0, heals: 0 }; loadLevel(0, true); screen = 'intro'; return; }
  if (screen === 'intro' && (k === 'enter' || k === ' ')) { screen = 'play'; showBanner('Your Turn — 1'); return; }
  if (screen !== 'play' || help) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    cursor.x = clamp(cursor.x + moves[k][0], 0, COLS - 1);
    cursor.y = clamp(cursor.y + moves[k][1], 0, ROWS - 1);
    hover = { ...cursor };
  } else if (k === 'enter') clickTile(cursor.x, cursor.y);
  else if (k === 'tab') {
    e.preventDefault();
    const ready = alive('hero').filter(u => !u.acted);
    if (ready.length) selectUnit(ready[(ready.indexOf(selected) + 1) % ready.length]);
  }
  else if (k === 'q') trySkill();
  else if (k === ' ') { if (selected && !busy()) endUnit(selected); }
  else if (k === 'e') { if (phase === 'player' && !busy()) enemyTurn(); }
});

// ---------- screenshot staging ----------
function place(u, x, y, hp) { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; }
function stageShot(name) {
  if (name === 'play') {
    loadLevel(0, true); screen = 'play'; turn = 3; stats.turns = 2;
    const [knight, archer, mage, cleric, cavalry] = heroes;
    place(knight, 7, 4, 21); place(archer, 5, 4); place(mage, 4, 6); place(cleric, 5, 6); place(cavalry, 6, 3);
    const foes = alive('foe');
    place(foes[4], 8, 4, 24); place(foes[0], 9, 3, 9); place(foes[1], 9, 6); place(foes[2], 10, 4); place(foes[3], 8, 6, 11); place(foes[5], 10, 7);
    knight.lvl = 2; archer.xp = 60;
    selectUnit(archer); hover = { x: 8, y: 4 }; cursor = { x: 8, y: 4 };
    log('Archer lines up the Orc Brute on the bridge.');
    log('Knight holds the bridge in the forest’s shadow.');
  } else if (name === 'battle') {
    loadLevel(1, true); screen = 'play'; turn = 5; stats.turns = 4; stats.kills = 6;
    const [knight, archer, mage, cleric, cavalry] = heroes;
    place(knight, 6, 4, 18); place(archer, 4, 3); place(mage, 5, 5, 13); place(cleric, 4, 6); place(cavalry, 6, 6, 17);
    knight.lvl = 3; mage.lvl = 2; cavalry.lvl = 2;
    const foes = alive('foe');
    place(foes[0], 8, 4, 20); place(foes[6], 8, 5, 26); place(foes[4], 7, 3, 8); place(foes[5], 7, 6); place(foes[1], 10, 4, 12); place(foes[2], 9, 2); place(foes[3], 9, 7);
    selectUnit(mage); mode = 'skill'; hover = { x: 8, y: 4 }; cursor = { x: 8, y: 4 };
    log('Mage readies Fireball — two brutes in the blast.');
    log('The shaman mends its allies; fell it first.');
  } else if (name === 'victory') {
    loadLevel(2, true); screen = 'campaign'; turn = 9;
    stats = { turns: 17, kills: 21, deaths: 0, heals: 34 };
    heroes.forEach((h, i) => { h.lvl = [4, 3, 4, 3, 3][i]; place(h, 5 + (i % 3), 3 + i, h.maxHp - 4); });
    alive('foe').forEach(f => { f.alive = false; });
  } else {
    loadLevel(0, true); screen = 'title';
  }
}
const shot = params.get('shot');
if (shot) stageShot(shot); else loadLevel(0, true);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  if (queue.length) {
    const job = queue[0]; job.t += dt;
    const k = clamp(job.t / job.dur, 0, 1);
    if (job.update) job.update(k);
    if (k >= 1) { queue.shift(); if (job.done) job.done(); }
  }
  for (const u of units) if (u.flash > 0) u.flash -= dt;
  floaters = floaters.filter(f => (f.t += dt) < 1.3);
  particles = particles.filter(p => {
    p.t += dt;
    if (!p.proj) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
    return p.t < p.life;
  });
  if (bannerT > 0) bannerT -= dt;
  shake = Math.max(0, shake - dt * 26);
  buttons = [];
  ctx.save();
  ctx.fillStyle = '#14100d'; ctx.fillRect(-view.ox / view.scale, -view.oy / view.scale, innerWidth / view.scale, innerHeight / view.scale);
  if (shake > 0) ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
  drawTop();
  drawBoard();
  if (screen === 'play' || screen === 'victory' || screen === 'defeat') drawPanel();
  drawScreens();
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
