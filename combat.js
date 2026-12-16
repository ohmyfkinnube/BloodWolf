// ==================== v0.7 橫卷潑墨 × 4格菱形選單 × 我敵交替輪次 × 適性係數 × 快慢刀 QTE ====================
// ==================== v0.8 高精度水墨圖資載入器（宣紙底色 multiply 無縫融入畫布） ====================
const CombatAssets = (() => {
  const imgs = {};
  const manifest = {
    bg_steppe: 'assets/bg_steppe.jpg',
    hero: 'assets/hero.jpg',
    friend: 'assets/friend.jpg',
    heroine: 'assets/heroine.jpg',
    e_boss: 'assets/e_boss.jpg',
    e_archer: 'assets/e_archer.jpg',
    e_shield: 'assets/e_shield.jpg',
  };
  Object.entries(manifest).forEach(([key, src]) => {
    const im = new Image();
    im.src = src;
    imgs[key] = im;
  });
  function get(key) {
    const im = imgs[key];
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }
  return { get };
})();

const CombatCanvas = {
  c: null,
  ctx: null,
  slashes: [],
  particles: [],
  t: 0,
  camX: 0,
  targetCamX: 0,
  rafId: null,
};

const DEBUFF_META = {
  stun: { label: '暈眩', cls: 'debuff-stun' },
  armorBreak: { label: '破甲', cls: 'debuff-armorBreak' },
  bleed: { label: '流血', cls: 'debuff-bleed' },
  seal: { label: '封技', cls: 'debuff-seal' },
  burn: { label: '灼傷', cls: 'debuff-burn' },
  blind: { label: '目盲', cls: 'debuff-blind' },
  bloodMark: { label: '血印', cls: 'debuff-bloodMark' },
};

const APT_META = {
  good: { label: '★擅長', cls: 'apt-good', winMin: 0.44, winMax: 0.86, dmgReduce: 0.72, counterMult: 1.35, weakMult: 1.65 },
  normal: { label: '○標準', cls: 'apt-normal', winMin: 0.52, winMax: 0.82, dmgReduce: 0.52, counterMult: 1.0, weakMult: 1.50 },
  weak: { label: '△不擅長', cls: 'apt-weak', winMin: 0.60, winMax: 0.78, dmgReduce: 0.28, counterMult: 0.65, weakMult: 1.25 },
};

function makeEmptyDebuffs() {
  return { stun: 0, armorBreak: 0, bleed: 0, seal: 0, burn: 0, blind: 0, bloodMark: 0 };
}

function initCombatParticles() {
  CombatCanvas.particles = Array.from({ length: 56 }, () => ({
    x: Math.random() * 1600,
    y: Math.random() * 900,
    r: 1 + Math.random() * 2.4,
    vx: -0.5 - Math.random() * 0.9,
    vy: 0.4 + Math.random() * 1.0,
    a: 0.25 + Math.random() * 0.5,
  }));
}

function resizeCombatCanvas() {
  const c = $('#combat-canvas');
  if (!c) return;
  CombatCanvas.c = c;
  CombatCanvas.ctx = c.getContext('2d');
  c.width = window.innerWidth;
  c.height = window.innerHeight;
  if (CombatCanvas.particles.length === 0) initCombatParticles();
  if (!CombatCanvas.rafId) loopCombatCanvas();
}

function renderDebuffBadges(debuffs) {
  const tags = [];
  Object.entries(debuffs).forEach(([key, turns]) => {
    if (turns > 0 && DEBUFF_META[key]) {
      tags.push(`<span class="debuff-tag ${DEBUFF_META[key].cls}">${DEBUFF_META[key].label}(${turns})</span>`);
    }
  });
  return tags.length > 0 ? `<div class="debuff-row">${tags.join('')}</div>` : '';
}

function getHeroWeapon(hero) {
  return GAME_DATA.weapons[hero.weaponId] || GAME_DATA.weapons.steppe_saber;
}

function getHeroPassives(hero) {
  return hero.slots.map((id) => GAME_DATA.skillPool[id]).filter((s) => s && s.kind === 'passive');
}

function getHeroActiveSkills(hero) {
  return hero.slots.map((id) => GAME_DATA.skillPool[id]).filter((s) => s && s.kind === 'active');
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function spawnSlash(nx, ny, color = '#9e221b', heavy = false) {
  InkVFX.spawnSlash(nx, ny, color, heavy);
}

function setCombatLog(msg) {
  const el = $('#combat-log');
  if (el) el.textContent = msg;
}

function showCombatBanner(text, ms = 900) {
  const b = $('#combat-banner');
  if (!b) return;
  b.textContent = text;
  b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), ms);
}

function toCnRound(num) {
  const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (num <= 10) return map[num];
  if (num < 20) return `十${map[num - 10]}`;
  return String(num);
}

async function showStageCallout(mainText, subText, ms = 820, isBattleStart = false) {
  const el = $('#stage-callout');
  if (!el) return;
  $('#callout-main').textContent = mainText;
  $('#callout-sub').textContent = subText;
  el.classList.toggle('is-battle-start', isBattleStart);
  el.classList.remove('hidden');
  SoundFX.drum(isBattleStart ? 78 : 115, isBattleStart ? 0.36 : 0.22, isBattleStart ? 0.32 : 0.22);
  await wait(ms);
  el.classList.add('hidden');
}

// ==================== 開戰初始化 ====================
function startCombat(tactic = 'fire_raid', tacticLabel = '枯骨峽夜襲戰') {
  const roleInfo = GAME_DATA.roles[State.role] || GAME_DATA.roles.warrior;
  const roleApt = {
    warrior: { guardApt: 'good', dodgeApt: 'normal', weaponId: 'steppe_saber' },
    ranged: { guardApt: 'weak', dodgeApt: 'good', weaponId: 'persia_oil_blade' },
    healer: { guardApt: 'normal', dodgeApt: 'normal', weaponId: 'healer_needles' },
  }[State.role] || { guardApt: 'good', dodgeApt: 'normal', weaponId: 'steppe_saber' };

  const party = GAME_DATA.combatPartyDefs.map((def) => ({
    ...def,
    guardApt: def.id === 'hero' ? roleApt.guardApt : def.guardApt,
    dodgeApt: def.id === 'hero' ? roleApt.dodgeApt : def.dodgeApt,
    weaponId: def.id === 'hero' ? roleApt.weaponId : def.weaponId,
    slots: [...def.slots],
    hp: def.baseHp + (def.id === 'hero' ? roleInfo.bonusHp : 0),
    maxHp: def.baseHp + (def.id === 'hero' ? roleInfo.bonusHp : 0),
    atk: def.baseAtk + (def.id === 'hero' ? roleInfo.bonusAtk : 0),
    actedThisRound: false,
    actingNow: false,
    debuffs: makeEmptyDebuffs(),
    curX: def.x,
    curY: def.y,
    targetX: def.x,
    targetY: def.y,
    animOffset: { x: 0, y: 0 },
  }));

  const enemies = GAME_DATA.combatEnemyDefs.map((def) => ({
    ...def,
    hp: tactic === 'fire_raid' ? Math.round(def.baseHp * 0.9) : def.baseHp,
    maxHp: def.baseHp,
    actedThisRound: false,
    actionsLeft: 1,
    isBonusAction: false,
    weakTurns: 0,
    weakMult: 1.5,
    intentIdx: 0,
    nextIntent: null,
    debuffs: makeEmptyDebuffs(),
    curX: def.x,
    curY: def.y,
    targetX: def.x,
    targetY: def.y,
    animOffset: { x: 0, y: 0 },
  }));

  State.combat = {
    tactic,
    tacticLabel,
    themeId: 'steppe',
    round: 1,
    busy: false,
    energy: 4 + (tactic === 'decapitate' ? 2 : 0),
    energyCap: 10,
    selectedHeroId: 'hero',
    targetEnemyId: 'e_boss',
    pendingAction: null, // { category, id, name, targetMode } — 全部 4 格統一目標確認流程
    subMenu: null, // 'attack' | 'tactic' | 'item' | 'formation' | null
    partyAtkBuff: 1.0,
    partyDmgReduceBuff: 0,
    items: GAME_DATA.combatItems.map((it) => ({ ...it })),
    formations: GAME_DATA.combatFormations.map((f) => ({ ...f, left: f.limit })),
    buildHeroId: 'hero',
    party,
    enemies,
  };

  switchScreen('screen-combat');
  resizeCombatCanvas();
  beginNewRound(true);
}

function rollEnemyIntents() {
  const cb = State.combat;
  cb.enemies.forEach((e) => {
    if (e.hp <= 0) return;
    if (State.difficulty === 'hard') {
      // 困難模式：出招模式不固定（隨機抽取）
      e.nextIntent = e.pattern[Math.floor(Math.random() * e.pattern.length)];
    } else {
      e.nextIntent = e.pattern[e.intentIdx % e.pattern.length];
      e.intentIdx += 1;
    }
  });
}

// 依場上存活敵人數分配本回合敵方行動次數（確保單體 BOSS 或只剩 1~2 敵時依然維持「我→敵」緊湊交替）
function allocateEnemyRoundActions() {
  const cb = State.combat;
  const alive = cb.enemies.filter((e) => e.hp > 0);
  cb.enemies.forEach((e) => {
    e.actionsLeft = 0;
    e.actedThisRound = true;
    e.isBonusAction = false;
  });
  if (alive.length === 0) return;

  const targetTotal = Math.min(3, cb.party.filter((u) => u.hp > 0).length);
  if (alive.length >= 3) {
    alive.forEach((e) => { e.actionsLeft = 1; e.actedThisRound = false; });
  } else if (alive.length === 2) {
    const sorted = [...alive].sort((a, b) => (b.isBoss ? 1 : 0) - (a.isBoss ? 1 : 0) || b.hp - a.hp);
    sorted[0].actionsLeft = Math.max(1, targetTotal - 1);
    sorted[1].actionsLeft = 1;
    sorted.forEach((e) => { e.actedThisRound = false; });
  } else {
    const sole = alive[0];
    sole.actionsLeft = sole.isBoss ? targetTotal : Math.min(2, targetTotal);
    sole.actedThisRound = false;
  }
}

function getNextActingEnemy() {
  const cb = State.combat;
  return cb.enemies.find((e) => e.hp > 0 && e.actionsLeft > 0) || null;
}

function getAvailableHeroes() {
  const cb = State.combat;
  return cb.party.filter((u) => u.hp > 0 && !u.actedThisRound && u.debuffs.stun === 0);
}

function updateFormationPositions() {
  const cb = State.combat;
  if (!cb) return;

  // 1. 敵方陣位：下一拍要出手的敵人（NEXT）永遠自動移到敵方最前線，並拉開橫向間距避免手機重疊
  const isCompact = window.innerHeight <= 540 || window.innerWidth <= 960;
  const nextEnemy = getNextActingEnemy();
  const enemySlots = isCompact
    ? [
        { x: 0.64, y: 0.66 }, // 最前線（NEXT 焦點）
        { x: 0.77, y: 0.56 }, // 中線（拉高錯開）
        { x: 0.89, y: 0.75 }, // 後線（拉低錯開）
      ]
    : [
        { x: 0.65, y: 0.66 },
        { x: 0.78, y: 0.59 },
        { x: 0.89, y: 0.73 },
      ];
  const aliveEnemies = cb.enemies.filter((e) => e.hp > 0);
  const orderedEnemies = [
    ...(nextEnemy ? [nextEnemy] : []),
    ...aliveEnemies.filter((e) => e !== nextEnemy && !e.actedThisRound),
    ...aliveEnemies.filter((e) => e !== nextEnemy && e.actedThisRound),
  ];
  orderedEnemies.forEach((e, idx) => {
    const slot = enemySlots[Math.min(idx, enemySlots.length - 1)];
    e.targetX = slot.x;
    e.targetY = slot.y;
  });

  // 2. 我方陣位：大幅拉開三人橫縱距離（手機版不再黏在一起）
  const readySlots = isCompact
    ? [
        { x: 0.28, y: 0.66 },
        { x: 0.17, y: 0.78 },
        { x: 0.08, y: 0.56 },
      ]
    : [
        { x: 0.29, y: 0.66 },
        { x: 0.19, y: 0.76 },
        { x: 0.11, y: 0.58 },
      ];
  const rearSlots = [
    { x: 0.08, y: 0.58 },
    { x: 0.11, y: 0.76 },
    { x: 0.06, y: 0.68 },
  ];
  let rIdx = 0;
  let bIdx = 0;
  cb.party.forEach((u) => {
    if (u.hp <= 0) return;
    if (u.actingNow) {
      u.targetX = 0.37;
      u.targetY = 0.66;
    } else if (u.actedThisRound) {
      const s = rearSlots[bIdx++ % rearSlots.length];
      u.targetX = s.x;
      u.targetY = s.y;
    } else {
      const s = readySlots[rIdx++ % readySlots.length];
      u.targetX = s.x;
      u.targetY = s.y;
    }
  });
}

async function beginNewRound(isFirst = false) {
  const cb = State.combat;
  cb.busy = true;
  cb.subMenu = null;
  cb.pendingAction = null;
  cb.partyAtkBuff = 1.0;
  cb.partyDmgReduceBuff = 0;

  if (!isFirst) {
    // 回合末異常與弱點遞減
    cb.party.forEach((u) => {
      if (u.hp > 0 && u.debuffs.bleed > 0) u.hp = Math.max(1, u.hp - 10);
      Object.keys(u.debuffs).forEach((k) => { if (u.debuffs[k] > 0) u.debuffs[k] -= 1; });
      u.actedThisRound = false;
      u.actingNow = false;
    });
    cb.enemies.forEach((e) => {
      if (e.hp > 0 && e.debuffs.bleed > 0) e.hp = Math.max(0, e.hp - 16);
      if (e.hp > 0 && e.debuffs.burn > 0) e.hp = Math.max(0, e.hp - 18);
      Object.keys(e.debuffs).forEach((k) => { if (e.debuffs[k] > 0) e.debuffs[k] -= 1; });
      if (e.weakTurns > 0) e.weakTurns -= 1;
      e.actedThisRound = false;
    });
    if (checkBattleEnd()) return;
  }

  allocateEnemyRoundActions();
  rollEnemyIntents();
  selectFirstAvailableHero();
  focusNextEnemyTarget();
  updateFormationPositions();
  renderCombatUI();

  // 開場遭遇敵人先跳巨幅「戰」字，接著每回合開始皆跳「第 X 回合」水墨橫幅提示
  if (isFirst) {
    await showStageCallout('戰', cb.tacticLabel || '枯骨峽夜襲戰', 900, true);
  }
  await showStageCallout(`第 ${toCnRound(cb.round)} 回合`, '我敵交替・請點選待命角色出手', 760, false);

  cb.busy = false;
  setCombatLog(`第 ${cb.round} 回合開始！我方 3 人與敵方各 1 動（我→敵交替）。堅守／閃躲 0 費，完美 QTE 即時 ＋2 能量！`);
  renderCombatUI();
}

function selectFirstAvailableHero() {
  const cb = State.combat;
  const avail = getAvailableHeroes();
  if (avail.length > 0) {
    cb.selectedHeroId = avail[0].id;
    updateCameraFollow();
  }
}

function focusNextEnemyTarget() {
  const cb = State.combat;
  const nextE = getNextActingEnemy();
  if (nextE) {
    cb.targetEnemyId = nextE.id;
  } else {
    const aliveE = cb.enemies.find((e) => e.hp > 0);
    if (aliveE) cb.targetEnemyId = aliveE.id;
  }
}

function updateCameraFollow() {
  const cb = State.combat;
  if (!cb) return;
  const hero = cb.party.find((u) => u.id === cb.selectedHeroId);
  if (!hero) return;
  // 視角柔和跟隨選中角色（左右輕微平移）
  CombatCanvas.targetCamX = (0.24 - hero.targetX) * 200;
}

function selectHero(heroId) {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  const u = cb.party.find((p) => p.id === heroId);
  if (!u || u.hp <= 0) return;

  // 若正處於「我方目標確認」流程，點擊合法的我方隊友直接執行！
  if (cb.pendingAction) {
    const mode = cb.pendingAction.targetMode;
    if (mode === 'ally_single' || mode === 'ally_all' || (mode === 'self' && heroId === cb.selectedHeroId)) {
      confirmPendingAction(heroId);
      return;
    }
    return;
  }

  if (u.actedThisRound || u.debuffs.stun > 0) return;
  cb.selectedHeroId = heroId;
  cb.subMenu = null;
  updateCameraFollow();
  SoundFX.click();
  renderCombatUI();
}

function cycleHero(dir = 1) {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  const avail = getAvailableHeroes();
  if (avail.length <= 1) return;
  const idx = avail.findIndex((u) => u.id === cb.selectedHeroId);
  const next = avail[(idx + dir + avail.length) % avail.length];
  selectHero(next.id);
}

function selectTargetEnemy(enemyId) {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  const e = cb.enemies.find((x) => x.id === enemyId);
  if (!e || e.hp <= 0) return;
  cb.targetEnemyId = enemyId;

  // 若正處於「敵方目標確認」流程，點選敵人直接確認執行！
  if (cb.pendingAction && (cb.pendingAction.targetMode === 'enemy_single' || cb.pendingAction.targetMode === 'enemy_all')) {
    confirmPendingAction(enemyId);
    return;
  }

  SoundFX.click();
  renderCombatUI();
}

function startTargetPick(category, id, name, targetMode) {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  cb.pendingAction = { category, id, name, targetMode };
  cb.subMenu = null;
  SoundFX.click();
  const modeHint = {
    enemy_single: '請點擊目標敵人確認施放',
    enemy_all: '請點擊任一敵人確認（全體生效）',
    ally_single: '請點擊欲指定之我方隊友確認',
    ally_all: '請點擊我方任一隊友確認（全隊生效）',
    self: '請點擊當前行動角色自己確認執行',
  }[targetMode] || '請點擊高亮目標確認';
  setCombatLog(`【${name}】${modeHint}（按 ESC 或點取消返回）`);
  renderCombatUI();
}

function confirmPendingAction(targetId) {
  const cb = State.combat;
  if (!cb || !cb.pendingAction) return;
  const act = cb.pendingAction;
  cb.pendingAction = null;
  performHeroAction(act.category, act.id, targetId);
}

function cancelTargetPick() {
  const cb = State.combat;
  if (!cb || !cb.pendingAction) return;
  const prevCat = cb.pendingAction.category;
  cb.pendingAction = null;
  cb.subMenu = prevCat;
  SoundFX.click();
  renderCombatUI();
}

function attemptFlee() {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  const hasBoss = cb.enemies.some((e) => e.hp > 0 && e.isBoss);
  if (hasBoss) {
    showToast('BOSS 戰無法逃跑！');
    SoundFX.hit();
    return;
  }
  SoundFX.whoosh();
  showToast('成功撤離戰場，返回歐亞輿圖。');
  enterMap();
}

// 水墨兵器 LOGO SVG（攻擊：交鋒長刀／堅守：玄鐵盾紋／閃躲：流風羽刃）
const INK_EMBLEMS = {
  attack: {
    title: '拔刀・蓄勢',
    svg: `<svg viewBox="0 0 100 100" fill="none" stroke="#1f1a16" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 82 L78 18" stroke="#9e221b" stroke-width="6"/>
      <path d="M78 18 L60 22 L74 36 Z" fill="#9e221b" stroke="none"/>
      <path d="M24 64 L38 78" stroke="#1f1a16" stroke-width="6"/>
      <path d="M16 44 Q48 20 84 56" stroke="#1f1a16" stroke-width="3" stroke-dasharray="6 5"/>
    </svg>`,
  },
  guard: {
    title: '橫刃・堅守',
    svg: `<svg viewBox="0 0 100 100" fill="none" stroke="#1f1a16" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M50 14 L80 26 V52 C80 70 66 82 50 88 C34 82 20 70 20 52 V26 Z" fill="rgba(44,110,88,0.16)" stroke="#2c6e58" stroke-width="5"/>
      <path d="M50 24 V78 M32 46 H68" stroke="#1f1a16" stroke-width="4"/>
    </svg>`,
  },
  dodge: {
    title: '流風・閃躲',
    svg: `<svg viewBox="0 0 100 100" fill="none" stroke="#1f1a16" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 68 Q46 58 82 24" stroke="#b88224" stroke-width="6"/>
      <path d="M22 44 Q50 38 76 18" stroke="#1f1a16" stroke-width="3.5"/>
      <path d="M30 80 Q58 72 86 46" stroke="#9e221b" stroke-width="3.5" stroke-dasharray="6 5"/>
    </svg>`,
  },
};

// ==================== 攻／守／閃 QTE（水墨兵器 LOGO 緩衝 → 清晰金色完美區 → 超大印章判定回饋） ====================
function runActionQTE(label, aptLevel = 'normal', actionKind = 'attack') {
  return new Promise(async (resolve) => {
    if (State.assistMode) {
      resolve('perfect');
      return;
    }

    const apt = APT_META[aptLevel] || APT_META.normal;
    const emblem = INK_EMBLEMS[actionKind] || INK_EMBLEMS.attack;
    const overlay = $('#qte-overlay');
    const introBox = $('#qte-intro-logo');
    const stageBox = $('#qte-stage-ring');
    const stampBox = $('#qte-judge-stamp');
    const perfectBand = $('#qte-perfect-band');
    const lbl = $('#qte-label');
    const speedTag = $('#qte-speed-tag');
    const ring = $('#qte-ring');
    const hitBtn = $('#btn-qte-hit');

    // 困難模式隨機啟動「魂系快慢刀」變速曲線
    let tempo = 'standard';
    if (State.difficulty === 'hard') {
      const pool = ['fast', 'delayed', 'standard'];
      tempo = pool[Math.floor(Math.random() * pool.length)];
    }

    // 階段 1：先跳出水墨風兵器 LOGO（540ms 緩衝，不再突兀）
    overlay.classList.remove('hidden');
    stageBox.classList.add('hidden');
    stampBox.classList.add('hidden');
    introBox.classList.remove('hidden');
    $('#qte-emblem-svg').innerHTML = emblem.svg;
    $('#qte-intro-title').textContent = emblem.title;
    $('#qte-intro-sub').textContent = `${label}｜適性 ${apt.label}`;
    SoundFX.whoosh();
    await wait(540);

    // 階段 2：切換為像素精準對齊的目標金帶收束環（完全改用 px 直徑，零視差！）
    introBox.classList.add('hidden');
    stageBox.classList.remove('hidden');

    const startDiam = 248; // 初始外徑 px
    const endDiam = 76;    // 終點內徑 px
    const spanDiam = startDiam - endDiam;

    // 計算完美區間對應的「外圓直徑」與「內圓直徑」
    const perfOuterDiam = startDiam - apt.winMin * spanDiam;
    const perfInnerDiam = startDiam - apt.winMax * spanDiam;
    const bandWidth = Math.max(10, Math.round((perfOuterDiam - perfInnerDiam) / 2));

    perfectBand.style.width = `${Math.round(perfOuterDiam)}px`;
    perfectBand.style.height = `${Math.round(perfOuterDiam)}px`;
    perfectBand.style.borderWidth = `${bandWidth}px`;

    const targetRing = $('#qte-target-ring');
    const midDiam = Math.round((perfOuterDiam + perfInnerDiam) / 2);
    if (targetRing) {
      targetRing.style.width = `${midDiam}px`;
      targetRing.style.height = `${midDiam}px`;
    }

    const tempoLabel = tempo === 'fast'
      ? '【魂系快刀】較快收束！'
      : tempo === 'delayed'
        ? '【魂系慢刀】前段緩慢停頓 → 尾段加速！'
        : `白圈變金時，在【畫面任意處點左鍵】或按 [SPACE]（適性：${apt.label}）`;

    lbl.textContent = label;
    speedTag.textContent = tempoLabel;
    ring.classList.remove('in-perfect');
    hitBtn.classList.remove('in-perfect');
    hitBtn.textContent = '等待…';
    ring.style.transform = 'none';
    ring.style.width = `${startDiam}px`;
    ring.style.height = `${startDiam}px`;
    SoundFX.drum(tempo === 'fast' ? 210 : 140, 0.12, 0.16);
    await wait(220);

    // 放慢到友善節奏：一般 1.45 秒、慢刀 1.75 秒、快刀 1.05 秒
    const totalMs = tempo === 'fast' ? 1050 : tempo === 'delayed' ? 1750 : 1450;

    const result = await new Promise((res) => {
      let done = false;
      const start = performance.now();

      function finish(outcome) {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey);
        overlay.removeEventListener('pointerdown', onPointerDown);
        hitBtn.onclick = null;
        hitBtn.classList.remove('in-perfect');
        res(outcome);
      }

      function computeProgress(rawP) {
        if (tempo === 'delayed') {
          return rawP < 0.55 ? rawP * 0.45 : 0.2475 + ((rawP - 0.55) / 0.45) * 0.7525;
        }
        return rawP;
      }

      function evaluate() {
        const rawP = Math.min(1, (performance.now() - start) / totalMs);
        const p = computeProgress(rawP);
        if (p >= apt.winMin && p <= apt.winMax) finish('perfect');
        else if (p >= apt.winMin - 0.14 && p <= apt.winMax + 0.12) finish('good');
        else finish('miss');
      }

      function onKey(ev) {
        if (ev.code === 'Space') {
          ev.preventDefault();
          evaluate();
        }
      }

      function onPointerDown(ev) {
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        ev.preventDefault();
        evaluate();
      }

      window.addEventListener('keydown', onKey);
      overlay.addEventListener('pointerdown', onPointerDown);

      function anim(now) {
        if (done) return;
        const rawP = (now - start) / totalMs;
        if (rawP >= 1) {
          finish('miss');
          return;
        }
        const p = computeProgress(rawP);
        const curDiam = Math.round(startDiam - p * spanDiam);
        ring.style.width = `${curDiam}px`;
        ring.style.height = `${curDiam}px`;
        // 進入完美金帶瞬間點亮金光並切換按鈕提示「按！」
        if (p >= apt.winMin && p <= apt.winMax) {
          ring.classList.add('in-perfect');
          hitBtn.classList.add('in-perfect');
          hitBtn.textContent = '按！';
        } else {
          ring.classList.remove('in-perfect');
          hitBtn.classList.remove('in-perfect');
          hitBtn.textContent = p < apt.winMin ? '等待…' : '錯過';
        }
        requestAnimationFrame(anim);
      }
      requestAnimationFrame(anim);
    });

    // 階段 3：超大書法判定回饋印章（完美／普通／失誤一目了然）
    stageBox.classList.add('hidden');
    stampBox.className = `qte-judge-stamp ${result}`;
    const wordEl = $('#qte-judge-word');
    const subEl = $('#qte-judge-sub');
    const flash = $('#parry-flash');

    if (result === 'perfect') {
      SoundFX.parry();
      if (flash) { flash.classList.add('active'); setTimeout(() => flash.classList.remove('active'), 240); }
      wordEl.textContent = '完 美 ！';
      subEl.textContent = actionKind === 'attack'
        ? '⚡ 即時 ＋2 能量・觸發【先發制人】'
        : actionKind === 'guard'
          ? '⚡ 即時 ＋1 能量・堅守強化'
          : '⚡ 即時 ＋1 能量・無傷閃避＋弱點暴露';
    } else if (result === 'good') {
      SoundFX.click();
      wordEl.textContent = '普 通';
      subEl.textContent = '基本生效（未觸發完美加成）';
    } else {
      SoundFX.hit();
      wordEl.textContent = '失 誤';
      subEl.textContent = '時機偏差・威力或防禦減弱';
    }

    await wait(480);
    overlay.classList.add('hidden');
    stampBox.classList.add('hidden');
    resolve(result);
  });
}

function gainEnergyImmediate(amount) {
  const cb = State.combat;
  const before = cb.energy;
  cb.energy = Math.min(cb.energyCap, cb.energy + amount);
  const gained = cb.energy - before;
  if (gained > 0) SoundFX.merge(2);
  return gained;
}

// ==================== 我方單拍動作 → 立刻接敵方單拍動作（我→敵交替） ====================
async function performHeroAction(actionType, payload = null, explicitTargetId = null) {
  const cb = State.combat;
  if (!cb || cb.busy) return;
  const hero = cb.party.find((u) => u.id === cb.selectedHeroId);
  if (!hero || hero.hp <= 0 || hero.actedThisRound) return;

  cb.busy = true;
  cb.subMenu = null;
  cb.pendingAction = null;

  // 檢查是否為不消耗本輪行動的「掠陣突襲／援護」（直接發動，發動完仍可繼續操作當前角色！）
  if (actionType === 'formation') {
    const fm = cb.formations.find((f) => f.id === payload);
    if (fm && fm.freeTurn) {
      fm.left = Math.max(0, fm.left - 1);
      if (fm.id === 'reserve_oil') {
        cb.enemies.forEach((e) => {
          if (e.hp > 0) {
            e.hp = Math.max(0, e.hp - 26);
            e.hitFlash = 1.0;
            e.debuffs.burn = Math.max(e.debuffs.burn, 2);
            InkVFX.spawnFire(e.curX, e.curY);
            InkVFX.spawnFloatText(e.curX, e.curY, '-26 灼傷', 'crit');
          }
        });
        SoundFX.drum(125, 0.25, 0.28);
        showCombatBanner('掠陣突襲・馬拉蓋火油罐！', 950);
        setCombatLog('場外隊友巴圖閃入擲出火油罐！敵全體受 26 傷並附【灼傷】（不消耗本拍行動）。');
      } else if (fm.id === 'reserve_wall') {
        cb.partyDmgReduceBuff = 0.35;
        SoundFX.insight();
        showCombatBanner('掠陣援護・騎士鐵壁（本回全隊減傷35%）', 950);
        setCombatLog('場外歐洲爵士援護進場！本回合我方全體承受傷害 －35%（不消耗本拍行動）。');
      }
      cb.busy = false;
      if (checkBattleEnd()) return;
      renderCombatUI();
      return;
    }
  }

  // 確認行動：角色立刻跨步移至隊伍最前列，準備交鋒！
  hero.actingNow = true;
  updateFormationPositions();
  renderCombatUI();
  await wait(240);

  try {
    const nextEnemy = getNextActingEnemy();
    const wep = getHeroWeapon(hero);
    const passives = getHeroPassives(hero);

    let heroStance = null; // { type: 'guard', qte, hero }
    let preemptReduction = 0; // 先發制人降低敵方本次傷害

  if (actionType === 'attack') {
    const sk = GAME_DATA.skillPool[payload];
    if (!sk || sk.cost > cb.energy) { hero.actingNow = false; cb.busy = false; renderCombatUI(); return; }
    cb.energy -= sk.cost;

    const qte = await runActionQTE(`${hero.shortName}・${sk.name}`, 'normal', 'attack');
    hero.animOffset.x = 60;

    const chosenId = explicitTargetId || cb.targetEnemyId;
    const targets = sk.scope === 'aoe'
      ? cb.enemies.filter((e) => e.hp > 0)
      : [cb.enemies.find((e) => e.id === chosenId && e.hp > 0) || cb.enemies.find((e) => e.hp > 0)].filter(Boolean);

    let totalDmg = 0;
    let reactionHit = false;
    let killCount = 0;

    targets.forEach((t) => {
      const wasAlive = t.hp > 0;
      let mult = sk.mult * (qte === 'perfect' ? 1.25 : qte === 'good' ? 1.0 : 0.8);
      if (sk.cost <= 2 && passives.some((p) => p.id === 'p_flowing')) mult *= 1.35;
      const debuffCnt = Object.values(t.debuffs).filter((v) => v > 0).length;
      if (passives.some((p) => p.id === 'p_toxic')) mult *= (1 + debuffCnt * 0.14);
      if (wep.dmgBonusOnDebuff && t.debuffs[wep.dmgBonusOnDebuff.key] > 0) mult *= wep.dmgBonusOnDebuff.mult;
      if (t.debuffs.armorBreak > 0) mult *= 1.25;
      if (t.weakTurns > 0) {
        mult *= t.weakMult;
        if (sk.bonusOnWeak) mult *= sk.bonusOnWeak;
      }

      const armorMit = sk.ignoreArmor ? 1.0 : (1 - t.armor);
      const dmg = Math.round(hero.atk * mult * cb.partyAtkBuff * armorMit);
      t.hp = Math.max(0, t.hp - dmg);
      t.hitFlash = 1.0;
      totalDmg += dmg;

      // 依招式類型觸發專屬水墨特效
      if (sk.id === 'bow_volley' || sk.id === 'fire_rain') {
        InkVFX.spawnArrow(hero.curX, hero.curY, t.curX, t.curY, hero.colorHex);
        if (sk.id === 'fire_rain') InkVFX.spawnFire(t.curX, t.curY);
      } else if (sk.id === 'jade_thrust' || sk.id === 'taixu_pierce') {
        InkVFX.spawnPierce(t.curX, t.curY, '#2e7d6b');
      } else {
        InkVFX.spawnSlash(t.curX, t.curY - 0.08, hero.colorHex, sk.cost >= 4 || qte === 'perfect');
      }

      const isBig = qte === 'perfect' || t.weakTurns > 0;
      InkVFX.spawnFloatText(t.curX, t.curY, `-${dmg}${t.weakTurns > 0 ? ' 弱點!' : ''}`, isBig ? 'crit' : 'dmg');

      if (t.debuffs.bloodMark > 0) {
        const healV = Math.round(dmg * 0.25);
        hero.hp = Math.min(hero.maxHp, hero.hp + healV);
        InkVFX.spawnFloatText(hero.curX, hero.curY, `+${healV}`, 'heal');
      }
      if (sk.applyDebuff) t.debuffs[sk.applyDebuff] = Math.max(t.debuffs[sk.applyDebuff], 2);
      if (wep.applyDebuff) t.debuffs[wep.applyDebuff] = Math.max(t.debuffs[wep.applyDebuff], 2);
      if (wep.lowCostBurn && sk.cost <= 2) t.debuffs.burn = Math.max(t.debuffs.burn, 2);

      // 異常化學反應：【流血】＋【灼傷】＝「血火焚身」
      if (t.hp > 0 && t.debuffs.bleed > 0 && t.debuffs.burn > 0) {
        t.hp = Math.max(0, t.hp - 40);
        t.debuffs.bleed = 0;
        t.debuffs.burn = 0;
        reactionHit = true;
        InkVFX.spawnFire(t.curX, t.curY);
        InkVFX.spawnFloatText(t.curX, t.curY - 0.06, '血火焚身 -40!', 'crit');
      }

      if (wasAlive && t.hp <= 0) killCount += 1;
    });

    if (wep.healOnAct) healLowestAlly(wep.healOnAct, true);
    let bonusGain = 0;
    if (qte === 'perfect') {
      bonusGain += 2;
      InkVFX.triggerInkFreeze(12);
      if (nextEnemy && nextEnemy.hp > 0) {
        preemptReduction = 0.35 + (wep.extraPreemptReduce || 0);
      }
    }
    if (killCount > 0) {
      bonusGain += killCount * 2;
      showCombatBanner(`斬殺敵將！額外 ＋${killCount * 2} 內息！`, 950);
    }
    const gained = bonusGain > 0 ? gainEnergyImmediate(bonusGain) : 0;
    if (gained > 0) InkVFX.spawnFloatText(hero.curX, hero.curY - 0.04, `⚡+${gained} 內息`, 'energy');

    SoundFX.hit();
    const preemptText = preemptReduction > 0 ? `｜【先發制人】敵傷 -${Math.round(preemptReduction * 100)}%` : '';
    const energyText = gained > 0 ? `｜⚡即時 +${gained} 能` : '';
    const killText = killCount > 0 ? `｜斬殺 ${killCount} 敵！` : '';
    const boomText = reactionHit ? '｜【血火焚身】引爆！' : '';
    if (preemptReduction > 0 && killCount === 0) showCombatBanner(`先發制人！即時 +${gained} 能`, 850);
    setCombatLog(`${hero.shortName}【${sk.name}】造成 ${totalDmg} 傷${killText}${preemptText}${energyText}${boomText}`);
    renderCombatUI();
    await wait(320);
    hero.animOffset.x = 0;
  } else if (actionType === 'tactic') {
    if (payload === 'guard') {
      const qte = await runActionQTE(`${hero.shortName}・堅守前排`, hero.guardApt, 'guard');
      hero.animOffset.x = 70;
      if (wep.healOnAct) healLowestAlly(wep.healOnAct, true);
      let gained = 0;
      if (qte === 'perfect') {
        gained = gainEnergyImmediate(1);
        if (gained > 0) InkVFX.spawnFloatText(hero.curX, hero.curY - 0.04, `⚡+${gained} 內息`, 'energy');
      }
      heroStance = { type: 'guard', qte, hero };
      const specHint = hero.guardApt === 'good' ? '（擅長堅守・可觸發反擊暈眩）' : '（僅具減傷效果）';
      setCombatLog(`${hero.shortName} 跨前排【堅守】${specHint}${gained > 0 ? `｜即時 +${gained} 能` : ''}`);
      renderCombatUI();
      await wait(240);
    } else if (payload === 'lure') {
      const qte = await runActionQTE(`${hero.shortName}・側翼誘敵`, hero.dodgeApt, 'dodge');
      hero.animOffset.x = -24;
      hero.animOffset.y = -22;
      let gained = 0;
      if (qte === 'perfect') {
        gained = gainEnergyImmediate(1);
        if (gained > 0) InkVFX.spawnFloatText(hero.curX, hero.curY - 0.04, `⚡+${gained} 內息`, 'energy');
      }
      heroStance = { type: 'lure', qte, hero };
      setCombatLog(`${hero.shortName} 施展【誘敵】${qte === 'perfect' ? `（完美！無傷閃避並掛弱點｜⚡+${gained} 能）` : '（時機失準，小心敵人轉火隊友！）'}`);
      renderCombatUI();
      await wait(240);
    } else if (payload === 'spec_hero') {
      cb.energy = Math.max(0, cb.energy - 1);
      const t = cb.enemies.find((e) => e.id === explicitTargetId && e.hp > 0) || cb.enemies.find((e) => e.hp > 0);
      if (t) {
        t.debuffs.armorBreak = Math.max(t.debuffs.armorBreak, 2);
        preemptReduction = 0.3;
        InkVFX.spawnPierce(t.curX, t.curY, '#b88b35');
        InkVFX.spawnFloatText(t.curX, t.curY, '奇謀破勢・破甲!', 'status');
        SoundFX.insight();
        setCombatLog(`${hero.shortName} 施展專屬策應【奇謀破勢】：${t.shortName} 陷入【破甲】且敵下拍傷害 －30%！`);
      }
      renderCombatUI();
      await wait(280);
    } else if (payload === 'spec_friend') {
      cb.energy = Math.max(0, cb.energy - 1);
      cb.partyAtkBuff = 1.25;
      SoundFX.insight();
      showCombatBanner('草原疾風鼓舞！全隊傷害 ＋25%', 850);
      setCombatLog(`${hero.shortName} 施展專屬策應【草原疾風鼓舞】：本回合我方所有攻擊傷害 ＋25%！`);
      renderCombatUI();
      await wait(280);
    } else if (payload === 'spec_heroine') {
      cb.energy = Math.max(0, cb.energy - 1);
      const ally = cb.party.find((p) => p.id === explicitTargetId && p.hp > 0) || hero;
      ally.hp = Math.min(ally.maxHp, ally.hp + 32);
      Object.keys(ally.debuffs).forEach((k) => { ally.debuffs[k] = 0; });
      InkVFX.spawnFloatText(ally.curX, ally.curY, '+32 解控', 'heal');
      SoundFX.insight();
      setCombatLog(`${hero.shortName} 施展專屬策應【拂柳解圍】：為 ${ally.shortName} 回復 32 氣血並解除負面狀態！`);
      renderCombatUI();
      await wait(280);
    }
  } else if (actionType === 'formation' && payload === 'regroup') {
    hero.hp = Math.min(hero.maxHp, hero.hp + 24);
    const g = gainEnergyImmediate(1);
    InkVFX.spawnFloatText(hero.curX, hero.curY, `+24 ⚡+${g}`, 'heal');
    SoundFX.insight();
    setCombatLog(`${hero.shortName} 執行【陣型輪轉・退後調息】，回復 24 氣血並即時 ＋${g} 內息。`);
    renderCombatUI();
    await wait(280);
  } else if (actionType === 'item') {
    const item = cb.items.find((it) => it.id === payload);
    if (!item || item.count <= 0) { hero.actingNow = false; cb.busy = false; renderCombatUI(); return; }
    item.count -= 1;
    if (item.kind === 'heal') {
      const targetAlly = cb.party.find((p) => p.id === explicitTargetId && p.hp > 0) || hero;
      targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + item.value);
      InkVFX.spawnFloatText(targetAlly.curX, targetAlly.curY, `+${item.value}`, 'heal');
      SoundFX.insight();
      setCombatLog(`${hero.shortName} 對 ${targetAlly.shortName} 使用【${item.name}】，回復 ${item.value} 氣血！`);
    } else if (item.kind === 'aoe_burn') {
      cb.enemies.forEach((e) => {
        if (e.hp > 0) {
          e.hp = Math.max(0, e.hp - item.value);
          e.hitFlash = 1.0;
          e.debuffs.burn = Math.max(e.debuffs.burn, 2);
          InkVFX.spawnFire(e.curX, e.curY);
          InkVFX.spawnFloatText(e.curX, e.curY, `-${item.value} 灼傷`, 'dmg');
        }
      });
      SoundFX.drum(130, 0.22, 0.25);
      setCombatLog(`${hero.shortName} 投擲【${item.name}】，全體敵人受 ${item.value} 傷並陷入【灼傷】！`);
    } else if (item.kind === 'cleanse') {
      cb.party.forEach((u) => {
        if (u.hp > 0) {
          u.hp = Math.min(u.maxHp, u.hp + 22);
          u.debuffs.seal = 0; u.debuffs.blind = 0; u.debuffs.armorBreak = 0;
          InkVFX.spawnFloatText(u.curX, u.curY, '+22 解控', 'heal');
        }
      });
      SoundFX.insight();
      setCombatLog(`${hero.shortName} 使用【${item.name}】，全隊回復 22 氣血並解除負面狀態！`);
    }
    renderCombatUI();
    await wait(320);
  }

  hero.actedThisRound = true;
  if (checkBattleEnd()) { hero.actingNow = false; hero.animOffset = { x: 0, y: 0 }; return; }

  // 立刻輪到敵方下一拍（我 → 敵 交替）
  const actingEnemy = getNextActingEnemy();
  if (actingEnemy) {
    await resolveSingleEnemyTurn(actingEnemy, heroStance, preemptReduction);
  }

  // 完成行動：撤回後線，並將下一拍敵人自動推進至敵方最前線！
  hero.actingNow = false;
  hero.animOffset = { x: 0, y: 0 };
  updateFormationPositions();
  if (checkBattleEnd()) return;

  // 若我方本輪已無人可行動，讓剩餘未動敵人依序動完後刷新下一輪
  const remainingHeroes = getAvailableHeroes();
  if (remainingHeroes.length === 0) {
    let leftEnemy = getNextActingEnemy();
    while (leftEnemy && !checkBattleEnd()) {
      updateFormationPositions();
      renderCombatUI();
      await wait(220);
      await resolveSingleEnemyTurn(leftEnemy, null, 0);
      leftEnemy = getNextActingEnemy();
    }
    if (checkBattleEnd()) return;
    cb.round += 1;
    beginNewRound(false);
    return;
  }

  cb.busy = false;
  selectFirstAvailableHero();
  focusNextEnemyTarget();
  updateFormationPositions();
  renderCombatUI();
  } catch (err) {
    console.error('[BloodWolf Combat Error]', err);
    hero.actingNow = false;
    hero.animOffset = { x: 0, y: 0 };
    cb.busy = false;
    updateFormationPositions();
    setCombatLog(`戰鬥結算發生異常已自動恢復：${err.message}`);
    renderCombatUI();
  }
}

async function resolveSingleEnemyTurn(enemy, heroStance, preemptReduction) {
  const cb = State.combat;
  enemy.actionsLeft = Math.max(0, enemy.actionsLeft - 1);
  if (enemy.actionsLeft === 0) enemy.actedThisRound = true;

  if (enemy.debuffs.stun > 0) {
    showCombatBanner(`${enemy.shortName} 暈眩跳過此拍！`, 750);
    setCombatLog(`${enemy.name} 處於【暈眩】，本拍無法出手！`);
    renderCombatUI();
    await wait(420);
    return;
  }

  const intent = enemy.nextIntent || enemy.pattern[0];
  enemy.animOffset.x = -58;
  renderCombatUI();

  // 若為補位多動（殘餘雜兵急躁反撲），追加拍傷害降至 ×0.8；同時套用掠陣鐵壁減傷
  const bonusScale = (!enemy.isBoss && enemy.isBonusAction) ? 0.8 : 1.0;
  let baseDmg = Math.round(intent.dmg * bonusScale * (1 - preemptReduction) * (1 - cb.partyDmgReduceBuff));
  if (enemy.debuffs.blind > 0 && Math.random() < 0.45) baseDmg = Math.round(baseDmg * 0.35);

  // 若該敵人本回合還有剩餘動數，立刻幫它換下一拍意圖
  if (enemy.actionsLeft > 0) {
    enemy.isBonusAction = true;
    enemy.nextIntent = State.difficulty === 'hard'
      ? enemy.pattern[Math.floor(Math.random() * enemy.pattern.length)]
      : enemy.pattern[(enemy.intentIdx++) % enemy.pattern.length];
  }

  const aliveAllies = cb.party.filter((u) => u.hp > 0);
  if (aliveAllies.length === 0) return;

  if (heroStance && heroStance.type === 'guard') {
    const h = heroStance.hero;
    const apt = APT_META[h.guardApt];
    const passives = getHeroPassives(h);
    const wallBonus = passives.some((p) => p.id === 'p_ironwall') ? 1.4 : 1.0;

    // 堅守：替全隊擋住【廣域】或單體傷，減傷依角色堅守適性決定
    const reduce = Math.min(0.88, apt.dmgReduce + (heroStance.qte === 'perfect' ? 0.15 : 0));
    const taken = Math.max(2, Math.round(baseDmg * (1 - reduce)));
    h.hp = Math.max(0, h.hp - taken);

    // 僅「★擅長堅守」的角色在完美堅守時才觸發防守反擊＋暈眩；其餘角色僅能減傷
    if (heroStance.qte === 'perfect' && h.guardApt === 'good') {
      const counterDmg = Math.round(32 * apt.counterMult * wallBonus);
      enemy.hp = Math.max(0, enemy.hp - counterDmg);
      enemy.hitFlash = 1.0;
      enemy.debuffs.stun = 1;
      InkVFX.spawnGuardWave(h.curX, h.curY);
      InkVFX.spawnSlash(enemy.curX, enemy.curY - 0.08, '#e6b85c', true);
      InkVFX.triggerInkFreeze(12);
      InkVFX.spawnFloatText(enemy.curX, enemy.curY, `反擊 -${counterDmg} 暈眩!`, 'crit');
      showCombatBanner(`防守反擊！${enemy.shortName} 暈眩！`, 900);
      setCombatLog(`${h.shortName}（擅長堅守）完美扛下【${intent.label}】（僅損 ${taken} 血），反擊造成 ${counterDmg} 傷並使其【暈眩】！`);
    } else {
      h.hitFlash = 1.0;
      InkVFX.spawnGuardWave(h.curX, h.curY);
      InkVFX.spawnFloatText(h.curX, h.curY, `減傷 -${taken}`, 'dmg');
      SoundFX.hit();
      setCombatLog(`${h.shortName} 前排堅守減傷，承受 ${taken} 傷（${h.guardApt === 'good' ? '未觸發完美反擊' : '非擅長堅守角，僅具減傷效果'}）。`);
    }
  } else if (heroStance && heroStance.type === 'lure') {
    const h = heroStance.hero;
    const apt = APT_META[h.dodgeApt];
    if (heroStance.qte === 'perfect') {
      // 誘敵 QTE 完美成功：無傷閃避＋觸發 2 回合【弱點暴露】
      enemy.weakTurns = 2;
      enemy.weakMult = apt.weakMult;
      InkVFX.triggerInkFreeze(10);
      InkVFX.spawnFloatText(enemy.curX, enemy.curY, `弱點暴露 ×${apt.weakMult}!`, 'crit');
      showCombatBanner(`誘敵成功！無傷閃避＋弱點暴露 ×${apt.weakMult}！`, 950);
      setCombatLog(`${h.shortName} 誘敵完美閃避【${intent.label}】，${enemy.name} 陷入 2 回合【弱點暴露（承傷×${apt.weakMult}）】！`);
    } else {
      // 誘敵 QTE 失敗懲罰：敵人識破誘敵，隨機改打我方任一存活隊友！
      const rndTarget = aliveAllies[Math.floor(Math.random() * aliveAllies.length)];
      rndTarget.hp = Math.max(0, rndTarget.hp - baseDmg);
      rndTarget.hitFlash = 1.0;
      if (intent.debuff) rndTarget.debuffs[intent.debuff] = Math.max(rndTarget.debuffs[intent.debuff], 2);
      InkVFX.spawnSlash(rndTarget.curX, rndTarget.curY - 0.08, '#9e221b', false);
      InkVFX.spawnFloatText(rndTarget.curX, rndTarget.curY, `誘敵失敗 -${baseDmg}`, 'dmg');
      SoundFX.hit();
      setCombatLog(`${h.shortName} 誘敵失手！${enemy.name} 識破意圖，隨機改擊 ${rndTarget.shortName} 造成 ${baseDmg} 傷！`);
    }
  } else {
    // 沒有堅守／閃躲（我方本拍選擇攻擊或道具）
    if (intent.kind === 'aoe') {
      aliveAllies.forEach((u) => {
        u.hp = Math.max(0, u.hp - baseDmg);
        if (intent.debuff && Math.random() < 0.5) u.debuffs[intent.debuff] = Math.max(u.debuffs[intent.debuff], 2);
      });
      SoundFX.hit();
      setCombatLog(`${enemy.name} 施展【${intent.label}】，我方全體受 ${baseDmg} 傷！`);
    } else {
      const target = aliveAllies[Math.floor(Math.random() * aliveAllies.length)];
      target.hp = Math.max(0, target.hp - baseDmg);
      if (intent.debuff) target.debuffs[intent.debuff] = Math.max(target.debuffs[intent.debuff], 2);
      SoundFX.hit();
      setCombatLog(`${enemy.name} 以【${intent.label}】襲擊 ${target.shortName}，造成 ${baseDmg} 傷！`);
    }
  }

  renderCombatUI();
  await wait(440);
  enemy.animOffset.x = 0;
}

function healLowestAlly(amount, cleanse = false) {
  const alive = State.combat.party.filter((p) => p.hp > 0).sort((a, b) => a.hp - b.hp);
  if (alive.length === 0) return;
  const t = alive[0];
  t.hp = Math.min(t.maxHp, t.hp + amount);
  if (cleanse) { t.debuffs.seal = 0; t.debuffs.blind = 0; }
}

function checkBattleEnd() {
  const cb = State.combat;
  if (cb.enemies.every((e) => e.hp <= 0)) {
    cb.busy = true;
    showCombatBanner('枯骨峽夜襲大捷！', 2000);
    SoundFX.insight();
    setCombatLog('勝利！全數殲滅海都先鋒。可點右上角「兵器／心格」換流派或回輿圖再戰。');
    renderCombatUI();
    return true;
  }
  if (cb.party.every((u) => u.hp <= 0)) {
    cb.busy = true;
    showCombatBanner('全軍覆沒・重整旗鼓', 2000);
    setCombatLog('戰敗！建議依敵方【單體／廣域】預告，派擅長閃躲或堅守的隊友賺能量與易傷。');
    renderCombatUI();
    return true;
  }
  return false;
}

// ==================== UI 渲染（橫卷極簡 ＋ 角色身旁 4 格菱形選單 ＋ 敵方頭頂意圖） ====================
function renderCombatUI() {
  const cb = State.combat;
  if (!cb) return;

  const theme = GAME_DATA.regionalThemes[cb.themeId];
  $('#theme-label').textContent = theme.name;
  const diffNames = { easy: '簡單', normal: '一般', hard: '困難(快慢刀)' };
  $('#combat-diff-label').textContent = diffNames[State.difficulty];
  $('#combat-assist-label').textContent = State.assistMode ? '開' : '關';
  $('#combat-round-badge').textContent = `第 ${cb.round} 回合`;

  const nextEnemy = getNextActingEnemy();
  const availHeroes = getAvailableHeroes();
  $('#combat-phase-text').textContent = cb.busy
    ? '交鋒結算中…'
    : `我方輪次（尚餘 ${availHeroes.length} 人未動）｜下拍敵手：${nextEnemy ? nextEnemy.shortName : '無'}`;

  // 1. 我方 3 人畫布血條 ＋ 選中頭頂箭頭 ＋ 統一目標確認高亮
  const pWrap = $('#party-hud');
  pWrap.innerHTML = '';
  const W = CombatCanvas.c ? CombatCanvas.c.width : window.innerWidth;
  const camShiftPct = (CombatCanvas.camX / W) * 100;
  const pending = cb.pendingAction;

  cb.party.forEach((u) => {
    const isSel = !cb.busy && u.id === cb.selectedHeroId && !u.actedThisRound && u.hp > 0;
    const isAllyPick = Boolean(
      pending && !cb.busy && u.hp > 0 && (
        pending.targetMode === 'ally_single' ||
        pending.targetMode === 'ally_all' ||
        (pending.targetMode === 'self' && u.id === cb.selectedHeroId)
      )
    );
    const el = document.createElement('div');
    el.className = 'stage-plate';
    if (u.hp <= 0) el.classList.add('dead');
    else if (u.actedThisRound) el.classList.add('acted');
    if (isSel) el.classList.add('selected');
    if (isAllyPick) el.classList.add('ally-pickable');

    el.dataset.unitId = u.id;
    el.style.left = `calc(${u.curX * 100}% + ${camShiftPct}%)`;
    el.style.top = `${(u.curY + 0.025) * 100}%`;
    const allyReticleText = pending
      ? (pending.targetMode === 'self' ? '點擊確認(自身)' : pending.targetMode === 'ally_all' ? '全隊確認' : '點擊指定')
      : '';
    el.innerHTML = `
      <div class="unit-hitbox" title="${isAllyPick ? `點擊確認【${pending.name}】` : `點擊切換操作 ${u.name}`}"></div>
      ${isAllyPick ? `<div class="target-reticle">${allyReticleText}</div>` : (isSel ? `<div class="hero-select-arrow"><span>行動中</span></div>` : '')}
      <div class="plate-name">
        <span style="color:${u.colorHex}">● ${u.shortName}</span>
        <span>${Math.max(0, u.hp)}/${u.maxHp}</span>
      </div>
      <div class="plate-hp"><div class="plate-hp-fill" style="width:${Math.max(0, u.hp / u.maxHp) * 100}%"></div></div>
      ${u.hp <= 0 ? '<div class="plate-action-tag">陣亡</div>' : u.actedThisRound ? '<div class="plate-action-tag" style="color:#6c6358">本輪已動</div>' : ''}
      ${renderDebuffBadges(u.debuffs)}
    `;
    el.onclick = () => selectHero(u.id);
    pWrap.appendChild(el);
  });

  // 2. 敵方 1～3 人血條 ＋ 頭頂清晰意圖（選取敵方目標時亮起紅金鎖定準星！）
  const eWrap = $('#enemy-hud');
  eWrap.innerHTML = '';
  const pickBanner = $('#target-pick-banner');
  if (pickBanner) {
    if (pending && !cb.busy) {
      pickBanner.classList.remove('hidden');
      const labels = {
        enemy_single: `【${pending.name}】請點擊目標敵人確認`,
        enemy_all: `【${pending.name}】點擊任一敵人確認（全體生效）`,
        ally_single: `【${pending.name}】請點擊我方目標隊友確認`,
        ally_all: `【${pending.name}】點擊我方任一隊友確認（全隊生效）`,
        self: `【${pending.name}】請點擊自己確認執行`,
      };
      $('#target-pick-text').textContent = labels[pending.targetMode] || `請點擊高亮目標確認【${pending.name}】`;
    } else {
      pickBanner.classList.add('hidden');
    }
  }

  cb.enemies.forEach((e) => {
    if (e.hp <= 0) return;
    const isNext = nextEnemy && nextEnemy.id === e.id;
    const isTarget = cb.targetEnemyId === e.id;
    const isPickable = Boolean(pending && !cb.busy && (pending.targetMode === 'enemy_single' || pending.targetMode === 'enemy_all'));
    const el = document.createElement('div');
    el.className = `stage-plate enemy-plate ${isTarget ? 'targeted' : ''} ${isPickable ? 'pickable' : ''}`;
    el.dataset.unitId = e.id;
    el.style.left = `calc(${e.curX * 100}% + ${camShiftPct}%)`;
    el.style.top = `${(e.curY + 0.025) * 100}%`;

    let intentText = '';
    if (e.actionsLeft <= 0) intentText = '本輪已動';
    else if (e.debuffs.stun > 0) intentText = '【暈眩中】';
    else if (State.difficulty === 'hard') intentText = isNext ? `NEXT・【？】未知(餘${e.actionsLeft}動)` : `【？】未知(餘${e.actionsLeft}動)`;
    else intentText = `${isNext ? 'NEXT・' : ''}${e.nextIntent ? e.nextIntent.label : ''}${e.actionsLeft > 1 ? ` (×${e.actionsLeft})` : ''}`;

    el.innerHTML = `
      <div class="unit-hitbox" title="${isPickable ? `點擊確認【${pending.name}】` : `點擊鎖定目標：${e.name}`}"></div>
      ${isPickable ? `<div class="target-reticle">${pending.targetMode === 'enemy_all' ? '全體鎖定' : '點擊確認'}</div>` : ''}
      <div class="enemy-overhead-intent">
        ${e.weakTurns > 0 ? `<div class="weakpoint-pill">弱點暴露 ×${e.weakMult} (${e.weakTurns}回)</div>` : ''}
        <div class="intent-chip ${isNext ? 'next-up' : e.actionsLeft <= 0 ? 'acted-chip' : ''}">${intentText}</div>
      </div>
      <div class="plate-name">
        <span style="color:#8c231c">${e.isBoss ? '★ ' : ''}${e.shortName}</span>
        <span>${e.hp}/${e.maxHp}</span>
      </div>
      <div class="plate-hp"><div class="plate-hp-fill" style="background:#b5281e;width:${(e.hp / e.maxHp) * 100}%"></div></div>
      ${renderDebuffBadges(e.debuffs)}
    `;
    el.onclick = () => selectTargetEnemy(e.id);
    eWrap.appendChild(el);
  });

  // 3. 角色身旁「4 格菱形選單」（手把友善 ABXY / WASD）
  const diamond = $('#diamond-menu');
  const drawer = $('#sub-drawer');
  const activeHero = cb.party.find((u) => u.id === cb.selectedHeroId);

  if (cb.busy || cb.pendingAction || !activeHero || activeHero.hp <= 0 || activeHero.actedThisRound) {
    diamond.classList.add('hidden');
    drawer.classList.add('hidden');
  } else {
    diamond.classList.remove('hidden');
    const isCompact = window.innerHeight <= 540 || window.innerWidth <= 960;
    const partyRightEdge = Math.max(...cb.party.filter((p) => p.hp > 0).map((p) => p.targetX)) * 100;
    const safeMinLeft = partyRightEdge + (isCompact ? 8 : 9);
    const followLeft = activeHero.targetX * 100 + (isCompact ? 11 : 12);
    const anchorLeftPct = Math.min(isCompact ? 46 : 49, Math.max(safeMinLeft, followLeft) + camShiftPct);
    const anchorTopPct = Math.max(30, Math.min(68, (activeHero.targetY - 0.12) * 100));
    diamond.style.left = `${anchorLeftPct}%`;
    diamond.style.top = `${anchorTopPct}%`;

    const fleeBtn = $('#btn-flee-battle');
    const hasBoss = cb.enemies.some((e) => e.hp > 0 && e.isBoss);
    if (fleeBtn) {
      fleeBtn.disabled = hasBoss;
      fleeBtn.textContent = hasBoss ? '逃跑(禁)' : '逃跑';
    }
    let orbsHtml = '';
    for (let i = 0; i < cb.energyCap; i++) {
      orbsHtml += `<div class="orb-v2 ${i < cb.energy ? 'solid' : ''}"></div>`;
    }
    diamond.innerHTML = `
      <div class="diamond-energy-header">
        <div class="diamond-energy-top">
          <span style="color:${activeHero.colorHex}">${activeHero.shortName}</span>
          <span>內息 <strong>${cb.energy} / ${cb.energyCap}</strong></span>
        </div>
        <div class="energy-orbs-v2">${orbsHtml}</div>
      </div>
      <button class="diamond-btn pos-top" id="dm-atk">
        <span class="key-cap">W</span>
        <strong>技</strong>
        <span class="apt-tag" style="color:#9e221b">武學招式</span>
      </button>
      <button class="diamond-btn pos-left" id="dm-tactic">
        <span class="key-cap">A</span>
        <strong>策</strong>
        <span class="apt-tag" style="color:#1e7a4c">堅守／誘敵</span>
      </button>
      <button class="diamond-btn pos-right" id="dm-item">
        <span class="key-cap">D</span>
        <strong>輔</strong>
        <span class="apt-tag" style="color:#4c5870">道具輔助</span>
      </button>
      <button class="diamond-btn pos-bottom" id="dm-form">
        <span class="key-cap">S</span>
        <strong>陣</strong>
        <span class="apt-tag" style="color:#7a5c1e">掠陣調息</span>
      </button>
    `;

    $('#dm-atk').onclick = () => { cb.subMenu = cb.subMenu === 'attack' ? null : 'attack'; SoundFX.click(); renderCombatUI(); };
    $('#dm-tactic').onclick = () => { cb.subMenu = cb.subMenu === 'tactic' ? null : 'tactic'; SoundFX.click(); renderCombatUI(); };
    $('#dm-item').onclick = () => { cb.subMenu = cb.subMenu === 'item' ? null : 'item'; SoundFX.click(); renderCombatUI(); };
    $('#dm-form').onclick = () => { cb.subMenu = cb.subMenu === 'formation' ? null : 'formation'; SoundFX.click(); renderCombatUI(); };

    // 全部 4 格統一展開次選單 → 點選項目後一律進入「點擊目標確認」流程！
    const drawerOffsetPx = isCompact ? 168 : 220;
    if (cb.subMenu === 'attack') {
      drawer.classList.remove('hidden');
      drawer.style.left = `calc(${anchorLeftPct}% + ${drawerOffsetPx}px)`;
      drawer.style.top = `${anchorTopPct}%`;
      const skills = getHeroActiveSkills(activeHero);
      const wep = getHeroWeapon(activeHero);
      drawer.innerHTML = `
        <div class="sub-drawer-head">
          <span>【技】${activeHero.shortName}・${wep.name}</span>
          <span style="cursor:pointer" id="btn-close-sub">✕</span>
        </div>
        <div class="sub-drawer-list">
          ${skills.map((sk) => {
            const sealed = activeHero.debuffs.seal > 0 && sk.cost >= 4;
            const disabled = sk.cost > cb.energy || sealed;
            return `
              <button class="sub-opt-btn" data-sk="${sk.id}" ${disabled ? 'disabled' : ''}>
                <div class="sub-opt-top"><span>${sk.name}（${sk.scope === 'aoe' ? '全體' : '單體'}）</span><span>${sk.cost} 費</span></div>
                <div class="sub-opt-tip">${sk.tip}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
      $('#btn-close-sub').onclick = () => { cb.subMenu = null; renderCombatUI(); };
      drawer.querySelectorAll('.sub-opt-btn').forEach((b) => {
        const sk = GAME_DATA.skillPool[b.dataset.sk];
        b.onclick = () => startTargetPick('attack', sk.id, sk.name, sk.scope === 'aoe' ? 'enemy_all' : 'enemy_single');
      });
    } else if (cb.subMenu === 'tactic') {
      drawer.classList.remove('hidden');
      drawer.style.left = `calc(${anchorLeftPct}% + ${drawerOffsetPx}px)`;
      drawer.style.top = `${anchorTopPct}%`;
      const spec = GAME_DATA.heroTacticSpecs[activeHero.id];
      const specDisabled = spec && spec.cost > cb.energy;
      drawer.innerHTML = `
        <div class="sub-drawer-head">
          <span>【策】堅守・誘敵・角色專屬</span>
          <span style="cursor:pointer" id="btn-close-sub">✕</span>
        </div>
        <div class="sub-drawer-list">
          <button class="sub-opt-btn" id="tac-guard">
            <div class="sub-opt-top"><span>堅守（我方全體）</span><span class="${APT_META[activeHero.guardApt].cls}">${activeHero.guardApt === 'good' ? '★反擊暈' : '僅減傷'}</span></div>
            <div class="sub-opt-tip">替全隊扛傷減免；完美 QTE ＋1 能${activeHero.guardApt === 'good' ? '並反擊暈眩' : ''}</div>
          </button>
          <button class="sub-opt-btn" id="tac-lure">
            <div class="sub-opt-top"><span>誘敵（指定自身）</span><span class="${APT_META[activeHero.dodgeApt].cls}">${APT_META[activeHero.dodgeApt].label}</span></div>
            <div class="sub-opt-tip">完美 QTE 無傷＋2回弱點暴露＋1能；失敗敵人隨機打我方一人</div>
          </button>
          ${spec ? `
            <button class="sub-opt-btn" id="tac-spec" ${specDisabled ? 'disabled' : ''}>
              <div class="sub-opt-top"><span>★ ${spec.name}</span><span>${spec.cost} 費</span></div>
              <div class="sub-opt-tip">${spec.tip}</div>
            </button>
          ` : ''}
        </div>
      `;
      $('#btn-close-sub').onclick = () => { cb.subMenu = null; renderCombatUI(); };
      $('#tac-guard').onclick = () => startTargetPick('tactic', 'guard', '堅守', 'ally_all');
      $('#tac-lure').onclick = () => startTargetPick('tactic', 'lure', '誘敵', 'self');
      if (spec) {
        $('#tac-spec').onclick = () => startTargetPick('tactic', spec.id, spec.name, spec.targetMode);
      }
    } else if (cb.subMenu === 'item') {
      drawer.classList.remove('hidden');
      drawer.style.left = `calc(${anchorLeftPct}% + ${drawerOffsetPx}px)`;
      drawer.style.top = `${anchorTopPct}%`;
      drawer.innerHTML = `
        <div class="sub-drawer-head">
          <span>【輔】隨身戰術道具</span>
          <span style="cursor:pointer" id="btn-close-sub">✕</span>
        </div>
        <div class="sub-drawer-list">
          ${cb.items.map((it) => `
            <button class="sub-opt-btn" data-it="${it.id}" ${it.count <= 0 ? 'disabled' : ''}>
              <div class="sub-opt-top"><span>${it.name}</span><span>餘 ${it.count}</span></div>
              <div class="sub-opt-tip">${it.tip}</div>
            </button>
          `).join('')}
        </div>
      `;
      $('#btn-close-sub').onclick = () => { cb.subMenu = null; renderCombatUI(); };
      drawer.querySelectorAll('.sub-opt-btn').forEach((b) => {
        const it = cb.items.find((x) => x.id === b.dataset.it);
        b.onclick = () => startTargetPick('item', it.id, it.name, it.targetMode);
      });
    } else if (cb.subMenu === 'formation') {
      drawer.classList.remove('hidden');
      drawer.style.left = `calc(${anchorLeftPct}% + ${drawerOffsetPx}px)`;
      drawer.style.top = `${anchorTopPct}%`;
      drawer.innerHTML = `
        <div class="sub-drawer-head">
          <span>【陣】場外掠陣與陣型調息</span>
          <span style="cursor:pointer" id="btn-close-sub">✕</span>
        </div>
        <div class="sub-drawer-list">
          ${cb.formations.map((fm) => `
            <button class="sub-opt-btn" data-fm="${fm.id}" ${fm.left <= 0 ? 'disabled' : ''}>
              <div class="sub-opt-top"><span>${fm.name}</span><span>${fm.limit < 50 ? `餘 ${fm.left}` : '常駐'}</span></div>
              <div class="sub-opt-tip">${fm.tip}</div>
            </button>
          `).join('')}
        </div>
      `;
      $('#btn-close-sub').onclick = () => { cb.subMenu = null; renderCombatUI(); };
      drawer.querySelectorAll('.sub-opt-btn').forEach((b) => {
        const fm = cb.formations.find((x) => x.id === b.dataset.fm);
        b.onclick = () => startTargetPick('formation', fm.id, fm.name, fm.targetMode);
      });
    } else {
      drawer.classList.add('hidden');
    }
  }

  // （能量條已獨立移至菱形選單正上方，無須更新底部能量元件）
}

// ==================== 兵器賦能 × 自由武學心格彈窗 ====================
function openBuildModal() {
  if (!State.combat || State.combat.busy) return;
  $('#modal-build').classList.remove('hidden');
  renderBuildModal();
}

function renderBuildModal() {
  const cb = State.combat;
  const tabs = $('#build-hero-tabs');
  tabs.innerHTML = '';
  cb.party.forEach((u) => {
    const b = document.createElement('button');
    b.className = `ink-btn small ${u.id === cb.buildHeroId ? 'crimson' : 'ghost'}`;
    b.textContent = `${u.shortName}（${u.guardApt === 'good' ? '★擅長堅守' : '堅守僅減傷'}）`;
    b.onclick = () => { cb.buildHeroId = u.id; renderBuildModal(); };
    tabs.appendChild(b);
  });

  const hero = cb.party.find((u) => u.id === cb.buildHeroId) || cb.party[0];
  const wepWrap = $('#build-weapon-list');
  wepWrap.innerHTML = '';
  Object.values(GAME_DATA.weapons).forEach((w) => {
    const el = document.createElement('div');
    el.className = `build-item ${hero.weaponId === w.id ? 'active' : ''}`;
    el.innerHTML = `<strong>${w.name}（${w.effectTag}）</strong><small>${w.desc}</small>`;
    el.onclick = () => {
      hero.weaponId = w.id;
      SoundFX.click();
      renderBuildModal();
      renderCombatUI();
    };
    wepWrap.appendChild(el);
  });

  $('#build-slot-count').textContent = `${hero.slots.length}/4`;
  const eqWrap = $('#build-equipped-list');
  eqWrap.innerHTML = '';
  hero.slots.forEach((sid, idx) => {
    const sk = GAME_DATA.skillPool[sid];
    const el = document.createElement('div');
    el.className = 'build-item active';
    el.innerHTML = `<strong>${sk.kind === 'active' ? `${sk.cost}費・` : ''}${sk.name}</strong><small>${sk.tip}（點擊卸下）</small>`;
    el.onclick = () => {
      const activeCount = hero.slots.filter((id) => GAME_DATA.skillPool[id].kind === 'active').length;
      if (sk.kind === 'active' && activeCount <= 1) {
        showToast('每位角色至少須保留 1 個主動攻擊武學！');
        return;
      }
      hero.slots.splice(idx, 1);
      SoundFX.click();
      renderBuildModal();
      renderCombatUI();
    };
    eqWrap.appendChild(el);
  });

  const poolWrap = $('#build-pool-list');
  poolWrap.innerHTML = '';
  Object.values(GAME_DATA.skillPool).forEach((sk) => {
    const equipped = hero.slots.includes(sk.id);
    const el = document.createElement('div');
    el.className = `build-item ${equipped ? 'active' : ''}`;
    el.innerHTML = `<strong>${sk.kind === 'active' ? `${sk.cost}費・` : ''}${sk.name}</strong><small>${sk.tip}</small>`;
    el.onclick = () => {
      if (equipped) return;
      if (hero.slots.length >= 4) {
        showToast('4 格心格已滿，請先點上方卸下一項！');
        return;
      }
      hero.slots.push(sk.id);
      SoundFX.merge(1);
      renderBuildModal();
      renderCombatUI();
    };
    poolWrap.appendChild(el);
  });
}

// ==================== 橫卷潑墨 2.5D 戰場畫布渲染（含視角平滑跟隨） ====================
function drawInkMountains(ctx, W, H, yBase, amp, freq, color, phase, parallax) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 28) {
    const wx = x - CombatCanvas.camX * parallax;
    const y = yBase - Math.abs(Math.sin(wx * freq + phase)) * amp - Math.sin(wx * freq * 2.2) * (amp * 0.32);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawRegionalLandmark(ctx, W, H, themeId) {
  ctx.save();
  ctx.translate(CombatCanvas.camX * 0.45, 0);
  if (themeId === 'dadu') {
    ctx.fillStyle = 'rgba(148, 42, 32, 0.16)';
    ctx.beginPath();
    ctx.moveTo(W * 0.42, H * 0.56);
    ctx.lineTo(W * 0.50, H * 0.47);
    ctx.lineTo(W * 0.58, H * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(42, 58, 54, 0.18)';
    ctx.fillRect(W * 0.45, H * 0.56, W * 0.10, H * 0.10);
  } else if (themeId === 'persia') {
    ctx.fillStyle = 'rgba(39, 89, 135, 0.16)';
    ctx.beginPath();
    ctx.arc(W * 0.52, H * 0.56, 54, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(W * 0.44, H * 0.44, 10, H * 0.18);
    ctx.fillRect(W * 0.58, H * 0.46, 10, H * 0.16);
  }
  ctx.restore();
}

function drawInkWarrior(ctx, x, y, scale, color, accent, facingRight = true, isBoss = false, highlight = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facingRight ? scale : -scale, scale);

  if (highlight) {
    ctx.strokeStyle = 'rgba(158, 34, 27, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 6, 38, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(28, 25, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 6, isBoss ? 52 : 28, isBoss ? 14 : 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const wave = Math.sin(CombatCanvas.t * 2.4 + x * 0.01) * 6;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-8, -92);
  ctx.quadraticCurveTo(-44 - wave, -42, -32 - wave, 0);
  ctx.lineTo(18, 0);
  ctx.lineTo(22, -82);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(4, -106, isBoss ? 16 : 12, 0, Math.PI * 2);
  ctx.fill();

  if (isBoss) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, -122);
    ctx.quadraticCurveTo(-18, -152, -36 - wave, -132);
    ctx.stroke();
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = isBoss ? 5 : 3;
  ctx.beginPath();
  ctx.moveTo(14, -66);
  ctx.quadraticCurveTo(54, -84, isBoss ? 86 : 64, isBoss ? -112 : -96);
  ctx.stroke();
  ctx.restore();
}

function drawUnitSprite(ctx, unitId, x, y, scale, accent, isBoss, highlight, acted, hitFlash, animOffsetX) {
  const img = CombatAssets.get(unitId);
  if (!img) {
    drawInkWarrior(ctx, x, y, scale, acted ? '#5a554c' : '#221f1a', accent, !isBoss && !unitId.startsWith('e_'), isBoss, highlight);
    return;
  }

  ctx.save();
  // 腳下水墨光影與選中環
  if (highlight) {
    ctx.strokeStyle = 'rgba(158, 34, 27, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, (isBoss ? 54 : 38) * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(28, 24, 19, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, (isBoss ? 50 : 32) * scale, (isBoss ? 12 : 8) * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2.5D 呼吸微動（以腳底為軸心）
  const phase = unitId.length * 1.3;
  const breathY = 1 + Math.sin(CombatCanvas.t * 2.4 + phase) * 0.016;
  const breathX = 1 - Math.sin(CombatCanvas.t * 2.4 + phase) * 0.008;
  const baseH = (isBoss ? 255 : 205) * scale;
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawH = baseH * breathY;
  const drawW = baseH * aspect * breathX;

  // 衝刺殘影（出手瞬間）
  if (Math.abs(animOffsetX) > 20) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.26;
    ctx.drawImage(img, x - animOffsetX * 0.45 - drawW / 2, y - drawH + 14, drawW, drawH);
    ctx.restore();
  }

  // 主立繪：使用 multiply 混色讓純白底 100% 融入宣紙水墨畫布，零鋸齒邊！
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = acted ? 0.68 : 0.98;
  const recoilX = hitFlash > 0 ? (unitId.startsWith('e_') ? 10 * hitFlash : -10 * hitFlash) : 0;
  ctx.drawImage(img, x + recoilX - drawW / 2, y - drawH + 14, drawW, drawH);
  ctx.restore();

  // 受擊硃砂紅光微閃
  if (hitFlash > 0.05) {
    ctx.save();
    ctx.globalAlpha = hitFlash * 0.42;
    ctx.fillStyle = '#c92a22';
    ctx.beginPath();
    ctx.ellipse(x + recoilX, y - drawH * 0.48, drawW * 0.28, drawH * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawCoverBg(ctx, img, W, H, panX) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.max((W + 140) / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (W - dw) / 2 + panX;
  const dy = (H - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function loopCombatCanvas() {
  CombatCanvas.rafId = requestAnimationFrame(loopCombatCanvas);
  const cb = State.combat;
  if (!cb || !CombatCanvas.ctx) return;

  const ctx = CombatCanvas.ctx;
  const W = CombatCanvas.c.width;
  const H = CombatCanvas.c.height;
  CombatCanvas.t += 0.016;

  // 攝影機平滑插值跟隨箭頭
  CombatCanvas.camX += (CombatCanvas.targetCamX - CombatCanvas.camX) * 0.1;

  // 完美 QTE 一瞬黑白硃砂定格與鏡頭微震（Hitstop + Screen Shake）
  const combatScreen = $('#screen-combat');
  const frozen = InkVFX.isFrozen();
  if (combatScreen) combatScreen.classList.toggle('ink-freeze-fx', frozen);
  const shake = InkVFX.getShakeOffset();

  ctx.save();
  ctx.translate(shake.x, shake.y);

  const theme = GAME_DATA.regionalThemes[cb.themeId] || GAME_DATA.regionalThemes.steppe;
  const bgImg = CombatAssets.get('bg_steppe');
  if (bgImg) {
    drawCoverBg(ctx, bgImg, W, H, CombatCanvas.camX * 0.22);
    if (cb.themeId === 'dadu') {
      ctx.fillStyle = 'rgba(38, 96, 86, 0.14)';
      ctx.fillRect(0, 0, W, H);
      drawRegionalLandmark(ctx, W, H, cb.themeId);
    } else if (cb.themeId === 'persia') {
      ctx.fillStyle = 'rgba(182, 132, 56, 0.16)';
      ctx.fillRect(0, 0, W, H);
      drawRegionalLandmark(ctx, W, H, cb.themeId);
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(0.65, theme.skyMid);
    g.addColorStop(1, theme.ground);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    drawInkMountains(ctx, W, H, H * 0.58, H * 0.2, 0.0028, theme.farMtn, 0.4, 0.25);
    drawInkMountains(ctx, W, H, H * 0.66, H * 0.14, 0.0046, theme.midMtn, 1.9, 0.5);
    drawRegionalLandmark(ctx, W, H, cb.themeId);
  }

  // 依視窗高度自適應縮放角色尺寸（手機橫版進一步縮至適中比例，人物間距更清爽）
  const isCompact = H <= 540 || W <= 960;
  const charScaleFactor = isCompact
    ? Math.min(0.68, Math.max(0.48, H / 620))
    : Math.min(1, Math.max(0.65, H / 680));
  const camShiftPct = (CombatCanvas.camX / W) * 100;

  // 我方 3 人（高精度水墨立繪 multiply 融入 ＋ 呼吸微動 ＋ 衝刺殘影 ＋ 受擊閃光）
  cb.party.forEach((u) => {
    if (u.hp <= 0) return;
    u.curX += (u.targetX - u.curX) * 0.14;
    u.curY += (u.targetY - u.curY) * 0.14;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - 0.06);
    const ux = u.curX * W + CombatCanvas.camX + u.animOffset.x;
    const uy = u.curY * H + u.animOffset.y;
    const isSel = !cb.busy && u.id === cb.selectedHeroId && !u.actedThisRound;
    drawUnitSprite(ctx, u.id, ux, uy, 0.96 * charScaleFactor, u.colorHex, false, isSel, u.actedThisRound, u.hitFlash || 0, u.animOffset.x);
    const plate = $(`#party-hud .stage-plate[data-unit-id="${u.id}"]`);
    if (plate) {
      plate.style.left = `calc(${u.curX * 100}% + ${camShiftPct}%)`;
      plate.style.top = `${(u.curY + 0.025) * 100}%`;
    }
  });

  // 敵方 1～3 人（高精度水墨立繪 multiply 融入 ＋ NEXT 自動推至最前線）
  cb.enemies.forEach((e) => {
    if (e.hp <= 0) return;
    e.curX += (e.targetX - e.curX) * 0.14;
    e.curY += (e.targetY - e.curY) * 0.14;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - 0.06);
    const ex = e.curX * W + CombatCanvas.camX + e.animOffset.x;
    const ey = e.curY * H + e.animOffset.y;
    drawUnitSprite(ctx, e.id, ex, ey, (e.isBoss ? 1.12 : 0.96) * charScaleFactor, theme.accent, e.isBoss, e.id === cb.targetEnemyId, e.actedThisRound, e.hitFlash || 0, e.animOffset.x);
    const plate = $(`#enemy-hud .stage-plate[data-unit-id="${e.id}"]`);
    if (plate) {
      plate.style.left = `calc(${e.curX * 100}% + ${camShiftPct}%)`;
      plate.style.top = `${(e.curY + 0.025) * 100}%`;
    }
  });

  // 統一交由 InkVFX 模組繪製招式水墨刀光／箭矢／點穴／火油／書法飄字
  InkVFX.drawAll(ctx, W, H, CombatCanvas.camX);

  // 飄雪／花瓣／風沙粒子
  ctx.fillStyle = theme.particle === 'petal'
    ? 'rgba(186, 68, 62, 0.45)'
    : theme.particle === 'sand'
      ? 'rgba(166, 128, 68, 0.42)'
      : 'rgba(255, 255, 255, 0.72)';
  for (const p of CombatCanvas.particles) {
    p.x += p.vx;
    p.y += p.vy;
    if (p.x < 0) p.x = W;
    if (p.y > H) p.y = 0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ==================== 鍵盤／手把友善快捷操作 ====================
window.addEventListener('keydown', (ev) => {
  const cb = State.combat;
  if (!cb || cb.busy || !$('#screen-combat').classList.contains('active')) return;
  if (!$('#modal-build').classList.contains('hidden')) return;
  if (!$('#qte-overlay').classList.contains('hidden')) return;

  const k = ev.key.toLowerCase();
  if (cb.pendingAction) {
    if (k === 'escape') cancelTargetPick();
    return;
  }
  if (k === 'q') cycleHero(-1);
  else if (k === 'e') cycleHero(1);
  else if (k === 'w') { cb.subMenu = 'attack'; SoundFX.click(); renderCombatUI(); }
  else if (k === 'a') { cb.subMenu = 'tactic'; SoundFX.click(); renderCombatUI(); }
  else if (k === 'd') { cb.subMenu = 'item'; SoundFX.click(); renderCombatUI(); }
  else if (k === 's') { cb.subMenu = 'formation'; SoundFX.click(); renderCombatUI(); }
  else if (k === 'escape') { cb.subMenu = null; renderCombatUI(); }
});

$('#btn-cancel-target').onclick = cancelTargetPick;
$('#btn-flee-battle').onclick = attemptFlee;

// ==================== 工具鈕綁定 ====================
$('#btn-open-build').onclick = openBuildModal;
$('#btn-close-build').onclick = () => $('#modal-build').classList.add('hidden');
$('#btn-cycle-theme').onclick = () => {
  const cb = State.combat;
  if (!cb) return;
  const order = ['steppe', 'dadu', 'persia'];
  cb.themeId = order[(order.indexOf(cb.themeId) + 1) % order.length];
  SoundFX.click();
  renderCombatUI();
};
$('#btn-combat-diff').onclick = () => {
  $('#btn-cycle-difficulty').click();
  if (State.combat) {
    rollEnemyIntents();
    renderCombatUI();
  }
};
$('#btn-combat-assist').onclick = () => {
  $('#btn-toggle-assist').click();
  if (State.combat) renderCombatUI();
};
$('#btn-fullscreen').onclick = async () => {
  try {
    if (!document.fullscreenElement) {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
        $('#btn-fullscreen').textContent = '退出全螢幕';
      } else {
        showToast('iOS Safari 不開放網頁全螢幕，請點「分享 → 加入主畫面」開啟即可全螢幕！');
      }
    } else {
      await document.exitFullscreen();
      $('#btn-fullscreen').textContent = '全螢幕';
    }
  } catch (e) {
    showToast('此瀏覽器限制全螢幕（iOS 請使用「加入主畫面」開啟）。');
  }
};
