// ==================== 全域狀態 ====================
const State = {
  role: 'warrior',
  roleScores: { warrior: 0, ranged: 0, healer: 0 },
  quizIdx: 0,
  difficulty: 'normal', autoBattle: false, assistMode: false,
  currentNodeId: 'kerulen',
  heroPos: { x: 1960, y: 360 },
  heroTarget: null,
  visitedNodes: new Set(['kerulen']),
  clues: new Set(),
  solvedInsights: new Set(),
  selectedClues: [],
  activeStory: null,
  storyLineIdx: 0,
  combat: null,
  nextCardUid: 1,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function showToast(msg) {
  const wrap = $('#toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function switchScreen(id) {
  $$('.screen').forEach((s) => s.classList.remove('active'));
  $(`#${id}`).classList.add('active');
  const showHud = id === 'screen-map';
  $('#top-hud').classList.toggle('hidden', !showHud);
  if (id === 'screen-map') resizeMapCanvas();
  if (id === 'screen-combat') resizeCombatCanvas();
}

function updateHud() {
  const node = GAME_DATA.mapNodes.find((n) => n.id === State.currentNodeId);
  const roleInfo = GAME_DATA.roles[State.role];
  if (node) $('#hud-location').textContent = `${node.region}・${node.name}`;
  $('#hud-role').textContent = `主角天賦：${roleInfo.name}｜金色異色瞳`;
  $('#badge-clues').textContent = State.clues.size;
}

// ==================== 1. 背景水墨飄墨粒子 ====================
(function initAmbientInk() {
  const canvas = $('#ambient-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  for (let i = 0; i < 36; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.5 + Math.random() * 4,
      vx: -0.25 - Math.random() * 0.4,
      vy: 0.15 + Math.random() * 0.35,
      a: 0.05 + Math.random() * 0.12,
    });
  }

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.y > canvas.height + 10) p.y = -10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(27, 26, 24, ${p.a})`;
      ctx.fill();
    }
    requestAnimationFrame(loop);
  }
  loop();
})();

// ==================== 2. 序幕謎之音問答 ====================
function startQuiz() {
  State.quizIdx = 0;
  State.roleScores = { warrior: 0, ranged: 0, healer: 0 };
  switchScreen('screen-quiz');
  renderQuiz();
}

function renderQuiz() {
  const item = GAME_DATA.quiz[State.quizIdx];
  const cnNum = ['一', '二', '三', '四', '五'][State.quizIdx];
  $('#quiz-progress').textContent = `第${cnNum}問 / 共五問`;
  $('#quiz-question').textContent = item.q;
  const optWrap = $('#quiz-options');
  optWrap.innerHTML = '';
  item.opts.forEach((o) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt-btn';
    btn.textContent = o.text;
    btn.onclick = () => {
      SoundFX.click();
      State.roleScores[o.role] += 1;
      State.quizIdx += 1;
      if (State.quizIdx >= GAME_DATA.quiz.length) finishQuiz();
      else renderQuiz();
    };
    optWrap.appendChild(btn);
  });
}

function finishQuiz() {
  const sorted = Object.entries(State.roleScores).sort((a, b) => b[1] - a[1]);
  State.role = sorted[0][0];
  SoundFX.insight();
  enterMap();
  showToast(`謎之音定調：${GAME_DATA.roles[State.role].name}！`);
}

// ==================== 3. 歐亞無縫縮放水墨輿圖 ====================
const MapView = {
  camX: 1850,
  camY: 390,
  zoom: 0.95,
  dragging: false,
  lastX: 0,
  lastY: 0,
  canvas: null,
  ctx: null,
};

function enterMap() {
  switchScreen('screen-map');
  updateHud();
  selectMapNode(State.currentNodeId);
}

function resizeMapCanvas() {
  const c = $('#map-canvas');
  MapView.canvas = c;
  MapView.ctx = c.getContext('2d');
  c.width = window.innerWidth;
  c.height = window.innerHeight - 60;
}

function screenToWorld(sx, sy) {
  const c = MapView.canvas;
  return {
    x: (sx - c.width / 2) / MapView.zoom + MapView.camX,
    y: (sy - c.height / 2) / MapView.zoom + MapView.camY,
  };
}

function selectMapNode(nodeId) {
  const node = GAME_DATA.mapNodes.find((n) => n.id === nodeId);
  if (!node) return;
  const card = $('#node-card');
  card.classList.remove('hidden');
  $('#node-region').textContent = node.region;
  $('#node-name').textContent = node.name;
  $('#node-desc').textContent = node.desc;
  const actWrap = $('#node-actions');
  actWrap.innerHTML = '';

  if (node.playable && State.currentNodeId !== node.id) {
    const rideBtn = document.createElement('button');
    rideBtn.className = 'ink-btn primary';
    rideBtn.textContent = '策馬前往此地（撥開水墨迷霧）';
    rideBtn.onclick = () => {
      SoundFX.drum(105, 0.25, 0.2);
      State.heroTarget = { x: node.x, y: node.y, nodeId: node.id };
      showToast(`策馬奔赴：${node.name}`);
    };
    actWrap.appendChild(rideBtn);
  }

  if (node.playable && State.currentNodeId === node.id) {
    node.actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.className = act.type === 'tactic_battle' ? 'ink-btn crimson' : 'ink-btn primary';
      btn.textContent = act.label;
      btn.onclick = () => {
        SoundFX.click();
        if (act.type === 'story') openStory(act.id);
        else if (act.type === 'tactic_battle') openStory('tactic_kugu');
      };
      actWrap.appendChild(btn);
    });
  } else if (!node.playable) {
    const lockNote = document.createElement('div');
    lockNote.style.fontSize = '12px';
    lockNote.style.color = '#7a6f5e';
    lockNote.textContent = '此處為後續卷數主線舞台（試玩版可拉遠輿圖預覽歐亞版圖）。';
    actWrap.appendChild(lockNote);
  }
}

(function initMapInteraction() {
  const c = $('#map-canvas');
  c.addEventListener('mousedown', (e) => {
    MapView.dragging = true;
    MapView.lastX = e.clientX;
    MapView.lastY = e.clientY;
  });
  window.addEventListener('mousemove', (e) => {
    if (!MapView.dragging || !$('#screen-map').classList.contains('active')) return;
    MapView.camX -= (e.clientX - MapView.lastX) / MapView.zoom;
    MapView.camY -= (e.clientY - MapView.lastY) / MapView.zoom;
    MapView.lastX = e.clientX;
    MapView.lastY = e.clientY;
  });
  window.addEventListener('mouseup', () => (MapView.dragging = false));

  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    MapView.zoom = Math.max(0.42, Math.min(2.1, MapView.zoom * factor));
  }, { passive: false });

  c.addEventListener('click', (e) => {
    const rect = c.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    for (const node of GAME_DATA.mapNodes) {
      if (Math.hypot(node.x - w.x, node.y - w.y) < 42 / MapView.zoom + 16) {
        SoundFX.click();
        selectMapNode(node.id);
        break;
      }
    }
  });

  $('#btn-zoom-in').onclick = () => (MapView.zoom = Math.min(2.1, MapView.zoom * 1.2));
  $('#btn-zoom-out').onclick = () => (MapView.zoom = Math.max(0.42, MapView.zoom * 0.82));
  $('#btn-center-hero').onclick = () => {
    MapView.camX = State.heroPos.x;
    MapView.camY = State.heroPos.y;
    MapView.zoom = 1.05;
  };
})();

function drawMountainRange(ctx, points) {
  ctx.save();
  ctx.strokeStyle = 'rgba(42, 38, 33, 0.35)';
  ctx.fillStyle = 'rgba(58, 54, 48, 0.11)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function renderMapLoop() {
  if ($('#screen-map').classList.contains('active') && MapView.ctx) {
    const ctx = MapView.ctx;
    const c = MapView.canvas;

    if (State.heroTarget) {
      const dx = State.heroTarget.x - State.heroPos.x;
      const dy = State.heroTarget.y - State.heroPos.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        State.heroPos.x = State.heroTarget.x;
        State.heroPos.y = State.heroTarget.y;
        State.currentNodeId = State.heroTarget.nodeId;
        State.visitedNodes.add(State.currentNodeId);
        State.heroTarget = null;
        updateHud();
        selectMapNode(State.currentNodeId);
      } else {
        State.heroPos.x += (dx / dist) * 4.2;
        State.heroPos.y += (dy / dist) * 4.2;
        MapView.camX += (State.heroPos.x - MapView.camX) * 0.08;
        MapView.camY += (State.heroPos.y - MapView.camY) * 0.08;
      }
    }

    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#efe6d5';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.scale(MapView.zoom, MapView.zoom);
    ctx.translate(-MapView.camX, -MapView.camY);

    ctx.fillStyle = '#e6dac3';
    ctx.strokeStyle = 'rgba(42, 38, 33, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(140, 320);
    ctx.quadraticCurveTo(500, 200, 1100, 230);
    ctx.quadraticCurveTo(1750, 180, 2220, 340);
    ctx.quadraticCurveTo(2260, 720, 1950, 820);
    ctx.quadraticCurveTo(1500, 760, 1180, 760);
    ctx.quadraticCurveTo(850, 820, 560, 650);
    ctx.quadraticCurveTo(220, 620, 140, 320);
    ctx.fill();
    ctx.stroke();

    drawMountainRange(ctx, [[1320, 470], [1420, 390], [1510, 440], [1600, 370], [1700, 460]]);
    drawMountainRange(ctx, [[320, 410], [390, 340], [470, 390], [540, 350], [600, 420]]);
    drawMountainRange(ctx, [[1750, 290], [1860, 220], [1980, 270], [2100, 240]]);

    const routeIds = ['bordeaux', 'venice', 'baghdad', 'samarkand', 'kugu_gorge', 'karakoram_outpost', 'kerulen', 'dadu'];
    ctx.save();
    ctx.strokeStyle = 'rgba(166, 44, 43, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    routeIds.forEach((id, i) => {
      const n = GAME_DATA.mapNodes.find((x) => x.id === id);
      if (i === 0) ctx.moveTo(n.x, n.y);
      else ctx.lineTo(n.x, n.y);
    });
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(27, 26, 24, 0.08)';
    ctx.font = 'bold 56px "Noto Serif TC", serif';
    ctx.fillText('漠北草原', 1730, 240);
    ctx.fillText('大元中原', 1860, 720);
    ctx.fillText('中亞絲路', 1120, 450);
    ctx.fillText('兩河波斯', 760, 750);
    ctx.fillText('中世紀歐洲', 210, 310);

    for (const n of GAME_DATA.mapNodes) {
      const visited = State.visitedNodes.has(n.id);
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.playable ? 15 : 11, 0, Math.PI * 2);
      ctx.fillStyle = n.playable ? (visited ? '#a62c2b' : '#b88b35') : '#6e6a62';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f3ede0';
      ctx.stroke();

      ctx.fillStyle = n.playable ? '#1b1a18' : 'rgba(27,26,24,0.55)';
      ctx.font = 'bold 16px "Noto Serif TC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.name, n.x, n.y - 24);
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(State.heroPos.x, State.heroPos.y, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(224, 178, 76, 0.32)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(State.heroPos.x, State.heroPos.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1a18';
    ctx.fill();
    ctx.strokeStyle = '#e0b24c';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px serif';
    ctx.textAlign = 'center';
    ctx.fillText('騎', State.heroPos.x, State.heroPos.y + 4);
    ctx.restore();

    for (const n of GAME_DATA.mapNodes) {
      if (!n.playable) {
        const grad = ctx.createRadialGradient(n.x, n.y, 20, n.x, n.y, 260);
        grad.addColorStop(0, 'rgba(32, 30, 28, 0.56)');
        grad.addColorStop(0.65, 'rgba(42, 40, 38, 0.28)');
        grad.addColorStop(1, 'rgba(42, 40, 38, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 260, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  requestAnimationFrame(renderMapLoop);
}
requestAnimationFrame(renderMapLoop);

// ==================== 4. 劇情對話與霍去病奇謀沙盤 ====================
function openStory(storyId) {
  const s = GAME_DATA.stories[storyId];
  if (!s) return;
  State.activeStory = s;
  State.storyLineIdx = 0;
  $('#story-modal').classList.remove('hidden');
  $('#story-tag').textContent = s.tag;
  $('#story-scene-title').textContent = s.title;

  $('#avatar-left').textContent = s.left.glyph;
  $('#avatar-left').style.borderColor = s.left.color;
  $('#name-left').textContent = s.left.name;

  $('#avatar-right').textContent = s.right.glyph;
  $('#avatar-right').style.borderColor = s.right.color;
  $('#name-right').textContent = s.right.name;

  renderStoryLine();
}

function renderStoryLine() {
  const s = State.activeStory;
  const line = s.lines[State.storyLineIdx];
  $('#portrait-left').classList.toggle('speaking', line.side === 'left');
  $('#portrait-right').classList.toggle('speaking', line.side === 'right');
  $('#story-speaker').textContent = line.speaker;
  $('#story-text').textContent = line.text;

  const isLast = State.storyLineIdx === s.lines.length - 1;
  const choicesWrap = $('#story-choices');
  choicesWrap.innerHTML = '';

  if (isLast && s.choices) {
    $('#btn-story-next').classList.add('hidden');
    s.choices.forEach((ch) => {
      const btn = document.createElement('button');
      btn.className = 'ink-btn';
      btn.style.textAlign = 'left';
      btn.textContent = ch.label;
      btn.onclick = () => {
        SoundFX.drum(95, 0.35, 0.25);
        $('#story-modal').classList.add('hidden');
        startCombat(ch.tactic, ch.tacticLabel);
      };
      choicesWrap.appendChild(btn);
    });
  } else {
    $('#btn-story-next').classList.remove('hidden');
    $('#btn-story-next').textContent = isLast ? '結束對話' : '繼續';
  }
}

$('#btn-story-next').onclick = () => {
  SoundFX.click();
  const s = State.activeStory;
  if (State.storyLineIdx < s.lines.length - 1) {
    State.storyLineIdx += 1;
    renderStoryLine();
  } else {
    $('#story-modal').classList.add('hidden');
    if (s.rewardClues) s.rewardClues.forEach((c) => State.clues.add(c));
    if (s.rewardToast) {
      SoundFX.insight();
      showToast(s.rewardToast);
    }
    updateHud();
  }
};

// ==================== 5. 江湖密卷・碎片推理板 ====================
function openDeductionModal() {
  State.selectedClues = [];
  $('#modal-deduction').classList.remove('hidden');
  renderDeduction();
}

function renderDeduction() {
  const grid = $('#clue-grid');
  grid.innerHTML = '';
  const clueIds = Array.from(State.clues);
  if (clueIds.length === 0) {
    grid.innerHTML = '<div style="grid-column:1/-1;color:#776e60">尚未收集到情報殘片。請先在草原營地與邊哨探索並對話！</div>';
  } else {
    clueIds.forEach((cid) => {
      const c = GAME_DATA.clues[cid];
      const div = document.createElement('div');
      div.className = 'clue-card';
      if (State.selectedClues.includes(cid)) div.classList.add('selected');
      div.innerHTML = `<div class="clue-title">${c.title}</div><div class="clue-desc">${c.desc}</div>`;
      div.onclick = () => selectClue(cid);
      grid.appendChild(div);
    });
  }

  const insEl = $('#insight-list');
  insEl.innerHTML = '';
  if (State.solvedInsights.size === 0) {
    insEl.innerHTML = '<div style="font-size:13px;color:#776e60">尚未拼湊出隱藏真相。</div>';
  } else {
    GAME_DATA.deductions.forEach((d) => {
      if (State.solvedInsights.has(d.id)) {
        const box = document.createElement('div');
        box.className = 'insight-item';
        box.innerHTML = `<strong>${d.title}</strong><br/>${d.text}`;
        insEl.appendChild(box);
      }
    });
  }
}

function selectClue(cid) {
  SoundFX.click();
  if (State.selectedClues.includes(cid)) State.selectedClues = State.selectedClues.filter((x) => x !== cid);
  else State.selectedClues.push(cid);

  if (State.selectedClues.length === 2) {
    const [a, b] = State.selectedClues;
    const match = GAME_DATA.deductions.find((d) => d.pair.includes(a) && d.pair.includes(b));
    if (match) {
      if (!State.solvedInsights.has(match.id)) {
        State.solvedInsights.add(match.id);
        SoundFX.insight();
        $('#deduction-status').textContent = `撥雲見日！成功推演出：${match.title}`;
        showToast(`撥雲見日！解鎖伏筆：${match.title}`);
      } else {
        $('#deduction-status').textContent = '這組線索已經推演完成。';
      }
    } else {
      $('#deduction-status').textContent = '這兩張殘片沒有直接關聯，換一組試試看。';
    }
    State.selectedClues = [];
  } else {
    $('#deduction-status').textContent = '已選取 1 張殘片，請再點選另一張嘗試連線。';
  }
  renderDeduction();
}

$('#btn-open-deduction').onclick = openDeductionModal;
$('#btn-close-deduction').onclick = () => $('#modal-deduction').classList.add('hidden');

// ==================== 6. 全域按鈕綁定 ====================
$('#btn-quick-combat').onclick = () => {
  SoundFX.drum(95, 0.3, 0.25);
  startCombat('fire_raid', '快速試玩：枯骨峽夜襲戰（10點共享能量）');
};
$('#btn-start-game').onclick = () => {
  SoundFX.click();
  startQuiz();
};
$('#btn-skip-to-map').onclick = () => {
  SoundFX.click();
  enterMap();
};
$('#btn-retreat-map').onclick = () => {
  SoundFX.click();
  enterMap();
};
$('#btn-toggle-assist').onclick = () => {
  State.assistMode = !State.assistMode;
  $('#assist-label').textContent = State.assistMode ? '開（純策略）' : '關';
  SoundFX.click();
  showToast(State.assistMode ? '已開啟「見招輔助」：防守反彈與閃躲將依姿態自動完美結算。' : '已關閉「見招輔助」：恢復手動時機判定模式。');
};
$('#btn-toggle-sound').onclick = () => {
  const on = SoundFX.toggle();
  $('#btn-toggle-sound').textContent = `音效：${on ? '開' : '關'}`;
};

window.addEventListener('resize', () => {
  if ($('#screen-map').classList.contains('active')) resizeMapCanvas();
  if ($('#screen-combat').classList.contains('active')) {
    resizeCombatCanvas();
    if (State.combat) renderCombatUI();
  }
});
window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    if ($('#screen-map').classList.contains('active')) resizeMapCanvas();
    if ($('#screen-combat').classList.contains('active')) {
      resizeCombatCanvas();
      if (State.combat) renderCombatUI();
    }
  }, 180);
});

$('#btn-cycle-difficulty').onclick = () => {
  const order = ['easy', 'normal', 'hard'];
  const next = order[(order.indexOf(State.difficulty) + 1) % order.length];
  State.difficulty = next;
  if (next !== 'easy') State.autoBattle = false;
  if (next === 'hard') State.assistMode = false;
  const labels = { easy: '簡單（可AUTO）', normal: '一般（顯意圖）', hard: '困難（盲猜）' };
  $('#difficulty-label').textContent = labels[next];
  $('#assist-label').textContent = State.assistMode ? '開（純策略）' : '關';
  SoundFX.click();
  showToast('已切換為【' + labels[next] + '】模式！');
  if (State.combat) renderCombatUI();
};
