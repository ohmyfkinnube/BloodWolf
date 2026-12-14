// ==================== v0.3 共享 10 點能量資源管理戰鬥系統 ====================
const CombatCanvas = { c: null, ctx: null, slashes: [] };

function resizeCombatCanvas() {
  const c = $('#combat-canvas');
  CombatCanvas.c = c;
  CombatCanvas.ctx = c.getContext('2d');
  c.width = c.parentElement.clientWidth || window.innerWidth;
  c.height = c.parentElement.clientHeight || 300;
}

function startCombat(tactic = 'fire_raid', tacticLabel = '奇謀生效：火燒連營（敵方初始架勢減半）') {
  const roleInfo = GAME_DATA.roles[State.role];
  const party = GAME_DATA.combatPartyDefs.map((def) => ({
    ...def,
    hp: def.baseHp + (def.id === 'hero' ? roleInfo.bonusHp : 0),
    maxHp: def.baseHp + (def.id === 'hero' ? roleInfo.bonusHp : 0),
    atk: def.baseAtk + (def.id === 'hero' ? roleInfo.bonusAtk : 0),
    heroNextBuff: 1.0,
  }));

  State.combat = {
    tactic,
    tacticLabel,
    round: 1,
    busy: false,
    baseEnergy: 10,
    maxEnergy: 10,
    energy: 10,
    bonusEnergyNext: tactic === 'decapitate' ? 2 : 0,
    // 本回合動作規劃陣列：[{ actorId, actionId }]（順序即出手順序！）
    plan: [],
    party,
    enemy: {
      name: '海都先鋒百夫長',
      hp: tactic === 'save_kids' ? 540 : 480,
      maxHp: tactic === 'save_kids' ? 540 : 480,
      armor: 0.32,
      poise: tactic === 'fire_raid' ? 55 : 100,
      maxPoise: 100,
      stunned: false,
      intent: null,
      x: 0.74,
      y: 0.48,
    },
  };

  $('#combat-title').textContent = '枯骨峽夜襲戰・海都先鋒百夫長';
  $('#combat-tactic-badge').textContent = tacticLabel;
  switchScreen('screen-combat');
  beginRound(true);
}

function pickEnemyIntent() {
  const cb = State.combat;
  const e = cb.enemy;
  if (e.stunned) {
    e.intent = {
      type: 'stunned',
      badge: '【暈】架勢崩潰・暈眩中',
      css: '',
      targetMode: 'none',
      desc: '敵人本回合無法行動且承受 1.5 倍易傷！全力傾瀉 10 點能量打爆發！',
      dmg: 0,
    };
    return;
  }
  const pattern = ['break', 'aoe', 'normal', 'charge'];
  const key = pattern[(cb.round - 1) % pattern.length];
  e.intent = GAME_DATA.enemyIntents.find((x) => x.type === key);
}

function beginRound(isFirst = false) {
  const cb = State.combat;
  cb.busy = false;
  cb.plan = [];

  const totalEnergy = cb.baseEnergy + cb.bonusEnergyNext;
  cb.maxEnergy = totalEnergy;
  cb.energy = totalEnergy;
  const hadBonus = cb.bonusEnergyNext;
  cb.bonusEnergyNext = 0;

  pickEnemyIntent();
  setCombatLog(
    `第 ${cb.round} 回合：本回合共 ${totalEnergy} 點共享能量${hadBonus > 0 ? `（含結轉/獎勵 +${hadBonus}）` : ''}。請依序為三人分配動作！`
  );
  renderCombatUI();
}

function setCombatLog(msg) {
  $('#combat-log').textContent = msg;
}

function showCombatBanner(text, ms = 900) {
  const b = $('#combat-banner');
  b.textContent = text;
  b.classList.remove('hidden');
  setTimeout(() => b.classList.add('hidden'), ms);
}

function getPlannedAction(actorId) {
  const item = State.combat.plan.find((p) => p.actorId === actorId);
  if (!item) return null;
  const actor = State.combat.party.find((u) => u.id === actorId);
  return actor.actions.find((a) => a.id === item.actionId) || null;
}

function toggleActorAction(actorId, actionId) {
  const cb = State.combat;
  if (cb.busy) return;
  const actor = cb.party.find((u) => u.id === actorId);
  if (!actor || actor.hp <= 0) return;

  const existingIdx = cb.plan.findIndex((p) => p.actorId === actorId);
  const oldAction = existingIdx >= 0 ? actor.actions.find((a) => a.id === cb.plan[existingIdx].actionId) : null;
  const newAction = actor.actions.find((a) => a.id === actionId);

  // 若點擊同一個動作 → 取消選擇並退還能量
  if (oldAction && oldAction.id === actionId) {
    cb.energy += oldAction.cost;
    cb.plan.splice(existingIdx, 1);
    SoundFX.click();
    renderCombatUI();
    return;
  }

  // 檢查能量是否足夠（先算上退還舊動作費用）
  const available = cb.energy + (oldAction ? oldAction.cost : 0);
  if (newAction.cost > available) {
    showToast(`能量不足！此動作需 ${newAction.cost} 點，目前可用 ${available} 點。`);
    return;
  }

  // 更新能量與規劃順序
  cb.energy = available - newAction.cost;
  if (existingIdx >= 0) {
    cb.plan[existingIdx].actionId = actionId;
  } else {
    cb.plan.push({ actorId, actionId });
  }
  SoundFX.merge(newAction.cost >= 6 ? 3 : newAction.cost >= 4 ? 2 : 1);
  renderCombatUI();
}

function renderCombatUI() {
  const cb = State.combat;
  if (!cb) return;

  // 1. 敵方意圖預告
  const intent = cb.enemy.intent;
  const banner = $('#enemy-intent-banner');
  banner.className = `intent-banner ${intent.css || ''}`;
  banner.innerHTML = `<span>${intent.badge}</span><span style="font-weight:500">${intent.desc}</span>`;

  // 2. 戰場上方雙方簡潔血條 HUD
  const pWrap = $('#party-hud');
  pWrap.innerHTML = '';
  cb.party.forEach((u) => {
    const picked = getPlannedAction(u.id);
    const card = document.createElement('div');
    card.className = 'unit-card';
    if (u.hp <= 0) card.classList.add('dead');
    if (picked) card.classList.add('active-turn');
    card.innerHTML = `
      <div class="unit-name">
        <span style="color:${u.colorHex}">● ${u.name}</span>
        <span>${u.hp}/${u.maxHp}</span>
      </div>
      <div class="bar-wrap"><div class="bar-fill hp" style="width:${(u.hp / u.maxHp) * 100}%"></div></div>
      <div class="unit-sub">
        <span>${picked ? `已選：${picked.name}（${picked.cost}費）` : '尚未選擇動作'}</span>
      </div>
    `;
    pWrap.appendChild(card);
  });

  const e = cb.enemy;
  $('#enemy-hud').innerHTML = `
    <div class="unit-card" style="width:255px">
      <div class="unit-name"><span>${e.name}</span><span>${Math.max(0, e.hp)}/${e.maxHp}</span></div>
      <div class="bar-wrap"><div class="bar-fill hp" style="width:${Math.max(0, e.hp / e.maxHp) * 100}%"></div></div>
      <div class="bar-wrap"><div class="bar-fill poise" style="width:${Math.max(0, e.poise / e.maxPoise) * 100}%"></div></div>
      <div class="unit-sub">
        <span>護甲 32%｜架勢歸零擊暈</span>
        <span>${e.stunned ? '【暈眩易傷！】' : `${e.poise}/${e.maxPoise}`}</span>
      </div>
    </div>
  `;

  // 3. 共享 10 點能量珠視覺條
  const carryoverPreview = Math.min(2, cb.energy);
  $('#energy-text').textContent = `${cb.energy} / ${cb.maxEnergy}`;
  $('#carryover-hint').textContent = carryoverPreview > 0
    ? `（現在結束將結轉 +${carryoverPreview} 點蓄氣至下回合）`
    : '（能量已全數分配完畢）';

  const orbWrap = $('#energy-orbs');
  orbWrap.innerHTML = '';
  for (let i = 0; i < cb.maxEnergy; i++) {
    const orb = document.createElement('div');
    orb.className = 'e-orb';
    if (i < cb.energy) orb.classList.add(i >= cb.baseEnergy ? 'bonus' : 'full');
    orbWrap.appendChild(orb);
  }

  // 4. 出手順序與起手連招加成提示
  const attacks = cb.plan.filter((p) => {
    const act = cb.party.find((u) => u.id === p.actorId).actions.find((a) => a.id === p.actionId);
    return act.type === 'attack';
  });

  const chipsEl = $('#order-chips');
  chipsEl.innerHTML = '';
  if (cb.plan.length === 0) {
    $('#starter-bonus-tag').textContent = '請依序為三人點選動作（第一位進攻角色決定整輪起手加成）';
  } else {
    if (attacks.length > 0) {
      const firstAttacker = cb.party.find((u) => u.id === attacks[0].actorId);
      $('#starter-bonus-tag').textContent = `${firstAttacker.starterName}：${firstAttacker.starterDesc}`;
    } else {
      $('#starter-bonus-tag').textContent = '全防禦蓄氣回合：省下的能量將結轉至下回合！';
    }
    cb.plan.forEach((p, idx) => {
      const actor = cb.party.find((u) => u.id === p.actorId);
      const act = actor.actions.find((a) => a.id === p.actionId);
      if (idx > 0) {
        const arr = document.createElement('span');
        arr.className = 'chain-arrow';
        arr.textContent = '→';
        chipsEl.appendChild(arr);
      }
      const chip = document.createElement('div');
      chip.className = 'order-chip';
      chip.style.background = act.type === 'guard' ? '#2a4c7a' : act.type === 'dodge' ? '#2e6b62' : actor.colorHex;
      chip.title = '點擊取消此動作並退還能量';
      chip.textContent = `${idx + 1}. ${actor.name.replace('（異瞳）', '')}・${act.name}(${act.cost}費)`;
      chip.onclick = () => toggleActorAction(p.actorId, p.actionId);
      chipsEl.appendChild(chip);
    });
  }

  $('#btn-reset-plan').disabled = cb.busy || cb.plan.length === 0;
  $('#btn-execute-turn').disabled = cb.busy;

  // 5. 三人動作選擇面板
  const grid = $('#party-action-grid');
  grid.innerHTML = '';
  cb.party.forEach((u) => {
    const picked = getPlannedAction(u.id);
    const availableForUser = cb.energy + (picked ? picked.cost : 0);

    const card = document.createElement('div');
    card.className = 'char-action-card' + (picked ? ' has-action' : '') + (u.hp <= 0 ? ' dead' : '');

    card.innerHTML = `
      <div class="char-action-head">
        <span style="color:${u.colorHex}">● ${u.name}</span>
        <span style="font-size:11px;color:#6b6255">${u.starterName}</span>
      </div>
    `;

    const atkRow = document.createElement('div');
    atkRow.className = 'action-btn-row';
    const defRow = document.createElement('div');
    defRow.className = 'action-btn-row def-row';

    u.actions.forEach((act) => {
      const btn = document.createElement('button');
      const isPicked = picked && picked.id === act.id;
      btn.className = 'skill-cost-btn';
      if (isPicked) {
        if (act.type === 'guard') btn.classList.add('picked-guard');
        else if (act.type === 'dodge') btn.classList.add('picked-dodge');
        else btn.classList.add('picked');
      }
      btn.disabled = cb.busy || (!isPicked && act.cost > availableForUser);
      btn.title = act.tip;
      btn.innerHTML = `<span class="cost-pill">${act.cost} 費</span><span>${act.name}</span>`;
      btn.onclick = () => toggleActorAction(u.id, act.id);

      if (act.type === 'attack') atkRow.appendChild(btn);
      else defRow.appendChild(btn);
    });

    card.append(atkRow, defRow);
    grid.appendChild(card);
  });
}

$('#btn-reset-plan').onclick = () => {
  const cb = State.combat;
  if (cb.busy) return;
  cb.plan = [];
  cb.energy = cb.maxEnergy;
  SoundFX.click();
  renderCombatUI();
};

// 主動反應 QTE 判定（可開見招輔助自動完美）
let activeQTE = null;
function runQTE({ mode, label, durationMs, onComplete }) {
  if (State.assistMode) {
    setTimeout(() => onComplete('perfect'), 220);
    return;
  }
  const overlay = $('#qte-overlay');
  const ring = $('#qte-ring');
  const hitBtn = $('#btn-qte-hit');
  $('#qte-label').textContent = label;
  hitBtn.textContent = mode === 'guard' ? '格擋反彈！' : '身法閃躲！';
  overlay.classList.remove('hidden');

  const start = performance.now();
  let resolved = false;
  function finish(result) {
    if (resolved) return;
    resolved = true;
    activeQTE = null;
    overlay.classList.add('hidden');
    onComplete(result);
  }
  function judge() {
    const p = (performance.now() - start) / durationMs;
    if (p >= 0.58 && p <= 0.88) finish('perfect');
    else if (p >= 0.38 && p <= 0.98) finish('good');
    else finish('miss');
  }
  activeQTE = { judge };
  hitBtn.onclick = judge;

  function frame(now) {
    if (resolved) return;
    const p = (now - start) / durationMs;
    if (p >= 1.05) { finish('miss'); return; }
    const size = Math.max(54, 180 - p * 115);
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && activeQTE) {
    e.preventDefault();
    activeQTE.judge();
  }
});

function spawnSlash(x, y, color = '#a62c2b') {
  CombatCanvas.slashes.push({ x, y, color, life: 1.0, angle: -0.6 + Math.random() * 1.2 });
}

// 執行本回合：結算結轉蓄氣 → 依序執行進攻連招 → 敵方攻勢與防守/閃躲反制
$('#btn-execute-turn').onclick = () => {
  const cb = State.combat;
  if (cb.busy) return;
  cb.busy = true;
  renderCombatUI();

  // 結轉未用完的能量（最多 +2 點）
  const carryover = Math.min(2, cb.energy);
  cb.bonusEnergyNext += carryover;

  const attackSteps = cb.plan
    .map((p) => {
      const actor = cb.party.find((u) => u.id === p.actorId);
      const act = actor.actions.find((a) => a.id === p.actionId);
      return { actor, act };
    })
    .filter((item) => item.act.type === 'attack');

  if (attackSteps.length === 0) {
    setCombatLog(`全員進入防禦／蓄氣姿態（結轉 +${carryover} 點能量至下回合），迎戰敵軍攻勢！`);
    setTimeout(() => executeEnemyPhase(), 450);
    return;
  }

  const starterId = attackSteps[0].actor.id;
  if (starterId === 'friend') cb.bonusEnergyNext += 1;
  showCombatBanner(attackSteps[0].actor.starterName, 850);

  let idx = 0;
  function runNextAttack() {
    if (cb.enemy.hp <= 0) { winCombat(); return; }
    if (idx >= attackSteps.length) {
      setTimeout(() => executeEnemyPhase(), 600);
      return;
    }
    const { actor, act } = attackSteps[idx++];
    const e = cb.enemy;

    let dmgMult = act.mult * (actor.id === 'hero' ? actor.heroNextBuff : 1.0);
    if (actor.id === 'hero') actor.heroNextBuff = 1.0;

    let extraHits = 0;
    let armorRate = e.armor;
    let poiseMult = 1.0;

    if (starterId === 'hero') { dmgMult *= 1.25; extraHits = 2; }
    if (starterId === 'friend') { dmgMult *= 1.12; }
    if (starterId === 'heroine') { armorRate *= 0.5; poiseMult = 1.4; }
    if (e.stunned) { dmgMult *= 1.5; }

    const finalDmg = Math.round(actor.atk * dmgMult * (1 - armorRate));
    const poiseDmg = Math.round(act.poise * poiseMult);

    e.hp -= finalDmg;
    e.poise = Math.max(0, e.poise - poiseDmg);
    SoundFX.drum(130 - act.cost * 8, 0.24, 0.24);
    spawnSlash(e.x, e.y, actor.colorHex);

    let msg = `${actor.name}施展【${act.name}】（${act.cost}費・${act.hits + extraHits}段）造成 ${finalDmg} 傷、削架勢 ${poiseDmg}！`;
    if (!e.stunned && e.poise <= 0) {
      e.stunned = true;
      SoundFX.parry();
      showCombatBanner('架勢崩潰・敵軍擊暈！', 950);
      msg += '【成功擊暈敵人！】';
    }
    setCombatLog(msg);
    renderCombatUI();
    setTimeout(runNextAttack, 760);
  }
  setTimeout(runNextAttack, 520);
};

function executeEnemyPhase() {
  const cb = State.combat;
  const e = cb.enemy;
  if (e.hp <= 0) { winCombat(); return; }

  if (e.stunned) {
    showCombatBanner('敵人暈眩中，無法反擊！', 900);
    setCombatLog(`${e.name}處於暈眩狀態，跳過攻勢並重整架勢！`);
    e.stunned = false;
    e.poise = e.maxPoise;
    cb.round += 1;
    setTimeout(() => beginRound(false), 950);
    return;
  }

  const intent = e.intent;
  const alive = cb.party.filter((p) => p.hp > 0);
  const targets = intent.targetMode === 'all' ? alive : [alive[Math.floor(Math.random() * alive.length)]];

  if (intent.type === 'charge') {
    SoundFX.drum(65, 0.4, 0.35);
    targets.forEach((t) => {
      t.hp = Math.max(0, t.hp - intent.dmg);
      spawnSlash(t.x, t.y, '#a62c2b');
    });
    showCombatBanner(`蓄力未中斷！全員受創 -${intent.dmg}`, 1100);
    setCombatLog('未能於本回合打空架勢中斷【蓄力】，全員遭受重創！');
    finishEnemyPhase();
    return;
  }

  // 優先檢查受攻擊者之中是否有選了防守／閃躲姿態的角色
  const primary = targets.find((t) => {
    const a = getPlannedAction(t.id);
    return a && (a.type === 'guard' || a.type === 'dodge');
  }) || targets[0];

  const primaryAct = getPlannedAction(primary.id);
  const stance = primaryAct && (primaryAct.type === 'guard' || primaryAct.type === 'dodge') ? primaryAct.type : 'none';

  if (stance === 'none') {
    SoundFX.drum(75, 0.3, 0.3);
    targets.forEach((t) => {
      t.hp = Math.max(0, t.hp - intent.dmg);
      spawnSlash(t.x, t.y, '#a62c2b');
    });
    showCombatBanner(`${intent.badge} 命中！`, 900);
    setCombatLog(`無人進入防禦姿態，承受 ${intent.dmg} 傷害！`);
    finishEnemyPhase();
    return;
  }

  const countered =
    (intent.type === 'break' && stance === 'guard') ||
    (intent.type === 'aoe' && stance === 'dodge');

  if (countered) {
    SoundFX.drum(65, 0.35, 0.32);
    const reason = intent.type === 'break' ? '【破】克制防守！崩防重創！' : '【廣】克制閃躲！無法閃避！';
    const penDmg = Math.round(intent.dmg * 1.2);
    targets.forEach((t) => {
      t.hp = Math.max(0, t.hp - penDmg);
      spawnSlash(t.x, t.y, '#cf3b38');
    });
    showCombatBanner(reason, 1100);
    setCombatLog(`${reason} 姿態遭到反制，承受 ${penDmg} 傷害！`);
    finishEnemyPhase();
    return;
  }

  const label = stance === 'guard'
    ? `${e.name}發動${intent.badge}！抓準時機按 [SPACE] 觸發【防禦反彈】！`
    : `${e.name}發動${intent.badge}！抓準時機按 [SPACE] 觸發【身法閃躲】！`;

  runQTE({
    mode: stance,
    label,
    durationMs: 1000,
    onComplete: (res) => {
      if (stance === 'guard') {
        const mult = res === 'perfect' ? 1.35 : res === 'good' ? 1.0 : 0.6;
        const taken = res === 'perfect' ? 4 : Math.round(intent.dmg * 0.35);
        const reflectDmg = Math.round(38 * mult);
        const poiseDmg = Math.round(40 * mult);

        targets.forEach((t) => (t.hp = Math.max(0, t.hp - taken)));
        e.hp -= reflectDmg;
        e.poise = Math.max(0, e.poise - poiseDmg);
        SoundFX.parry();
        if (res === 'perfect') {
          $('#parry-flash').classList.add('active');
          setTimeout(() => $('#parry-flash').classList.remove('active'), 260);
        }
        spawnSlash(e.x, e.y, '#2a4c7a');

        let msg = `【防禦反彈】反震 ${reflectDmg} 傷害、削弱架勢 ${poiseDmg}！`;
        if (e.poise <= 0) {
          e.stunned = true;
          showCombatBanner('反彈破防・敵軍擊暈！', 1000);
          msg += '【成功擊暈敵人！】';
        } else {
          showCombatBanner(res === 'perfect' ? `完美反彈 -${reflectDmg}！` : `格擋反彈 -${reflectDmg}`, 900);
        }
        setCombatLog(msg);
      } else {
        if (res === 'miss') {
          targets.forEach((t) => (t.hp = Math.max(0, t.hp - Math.round(intent.dmg * 0.6))));
          showCombatBanner('閃躲稍慢，擦傷避開！', 800);
          setCombatLog('閃躲時機偏慢，承受擦傷。');
        } else {
          SoundFX.insight();
          if (res === 'perfect') {
            $('#parry-flash').classList.add('active');
            setTimeout(() => $('#parry-flash').classList.remove('active'), 220);
          }
          cb.bonusEnergyNext += 1;
          let extraMsg = '';
          if (primary.id === 'hero') {
            primary.heroNextBuff = 1.4;
            extraMsg = '主角下輪攻擊×1.4！';
          } else if (primary.id === 'friend') {
            e.poise = Math.max(0, e.poise - 18);
            extraMsg = '草原玩伴反手牽制箭削架勢 18！';
          } else if (primary.id === 'heroine') {
            e.hp -= 26;
            e.poise = Math.max(0, e.poise - 22);
            spawnSlash(e.x, e.y, '#2e6b62');
            extraMsg = '中原女子反手點穴造成 26 傷並削架勢 22！';
          }
          showCombatBanner('完美閃躲・下回合能量 +1！', 950);
          setCombatLog(`【閃躲特效】無傷避開${intent.badge}！下回合額外＋1 能量，${extraMsg}`);
        }
      }
      finishEnemyPhase();
    },
  });
}

function finishEnemyPhase() {
  const cb = State.combat;
  renderCombatUI();
  if (cb.enemy.hp <= 0) {
    setTimeout(() => winCombat(), 850);
  } else if (cb.party.every((p) => p.hp <= 0)) {
    showCombatBanner('小隊敗退，重整旗鼓！', 1400);
    setTimeout(() => enterMap(), 1500);
  } else {
    cb.round += 1;
    setTimeout(() => beginRound(false), 1100);
  }
}

function winCombat() {
  SoundFX.insight();
  showCombatBanner('枯骨峽大捷！', 1600);
  State.clues.add('clue_prisoner');
  setCombatLog('成功擊潰海都先鋒百夫長！已解鎖【叛軍糧道密報】，即將返回歐亞輿圖……');
  setTimeout(() => {
    enterMap();
    showToast('枯骨峽大捷！可開啟右上角「江湖密卷」體驗碎片紅線推理。');
  }, 1700);
}

// 2.5D 水墨戰場畫布渲染
function renderCombatLoop() {
  if ($('#screen-combat').classList.contains('active') && CombatCanvas.ctx && State.combat) {
    const ctx = CombatCanvas.ctx;
    const c = CombatCanvas.c;
    const w = c.width;
    const h = c.height;

    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f3ede0');
    grad.addColorStop(0.65, '#e2d6be');
    grad.addColorStop(1, '#cfc0a3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(42, 38, 33, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.25, h * 0.22, w * 0.52, h * 0.56);
    ctx.quadraticCurveTo(w * 0.78, h * 0.18, w, h * 0.58);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    State.combat.party.forEach((u) => {
      if (u.hp <= 0) return;
      const ux = u.x * w;
      const uy = u.y * h;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ux, uy + 38, 30, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(27,26,24,0.22)';
      ctx.fill();

      ctx.fillStyle = u.colorHex;
      ctx.beginPath();
      ctx.arc(ux, uy - 18, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1a18';
      ctx.beginPath();
      ctx.moveTo(ux - 18, uy + 36);
      ctx.lineTo(ux, uy - 4);
      ctx.lineTo(ux + 18, uy + 36);
      ctx.closePath();
      ctx.fill();

      if (u.id === 'hero') {
        ctx.beginPath();
        ctx.arc(ux + 5, uy - 20, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe27a';
        ctx.fill();
      }
      ctx.restore();
    });

    const e = State.combat.enemy;
    if (e.hp > 0) {
      const ex = e.x * w;
      const ey = e.y * h;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey + 52, 54, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(27,26,24,0.28)';
      ctx.fill();

      ctx.fillStyle = e.stunned ? '#7a7267' : '#241f1c';
      ctx.beginPath();
      ctx.moveTo(ex - 40, ey + 50);
      ctx.lineTo(ex - 24, ey - 30);
      ctx.lineTo(ex + 26, ey - 30);
      ctx.lineTo(ex + 42, ey + 50);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#a62c2b';
      ctx.beginPath();
      ctx.arc(ex, ey - 44, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    CombatCanvas.slashes = CombatCanvas.slashes.filter((s) => s.life > 0);
    CombatCanvas.slashes.forEach((s) => {
      ctx.save();
      ctx.translate(s.x * w, s.y * h);
      ctx.rotate(s.angle);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = s.life;
      ctx.lineWidth = 10 * s.life;
      ctx.beginPath();
      ctx.moveTo(-88, 0);
      ctx.lineTo(88, 0);
      ctx.stroke();
      ctx.restore();
      s.life -= 0.05;
    });
  }
  requestAnimationFrame(renderCombatLoop);
}
requestAnimationFrame(renderCombatLoop);
