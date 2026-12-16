// 卷一試玩原型核心資料（謎之音問答、歐亞無縫輿圖、劇情、霍去病奇謀、戰鬥、氣海、推理殘片）
const GAME_DATA = {
  // 1. 開場謎之音五問（決定戰士 / 遠程 / 補師）
  quiz: [
    {
      q: '「雷雨之中，狼群逼近孤營。你手中只剩一盞油燈與一柄長刀，你會先舉起哪一樣？」',
      opts: [
        { text: '拔刀迎向頭狼，以殺止殺，替身後之人搶出活路。', role: 'warrior', tag: '戰士' },
        { text: '拉開距離，借火光射穿頭狼雙眼，不讓敵人近身一步。', role: 'ranged', tag: '遠程' },
        { text: '先護住營內傷者與孩童，穩住陣腳再尋破局之機。', role: 'healer', tag: '補師' },
      ],
    },
    {
      q: '「若一座城池即將陷落，救下十名無辜孩童，便會放走掌握幕後黑手名冊的惡徒。你如何抉擇？」',
      opts: [
        { text: '先斬開生路救下孩童，帳冊日後我再親手奪回。', role: 'warrior', tag: '戰士' },
        { text: '遠距狙殺惡徒搶奪帳冊，為了日後不再有百人遭殃。', role: 'ranged', tag: '遠程' },
        { text: '沒有完美解，但我不能眼睜睜看著眼前的性命斷絕。', role: 'healer', tag: '補師' },
      ],
    },
    {
      q: '「你的金色異色瞳令部落視你為不祥，中原人又稱你為塞外異類。面對這雙眼睛，你的念頭是？」',
      opts: [
        { text: '既然世人畏懼這雙眼，我便用戰功讓他們閉嘴。', role: 'warrior', tag: '戰士' },
        { text: '異類的視角，反而能看穿常人看不見的破綻。', role: 'ranged', tag: '遠程' },
        { text: '血脈由不得人選，能決定我是誰的，只有我的行止。', role: 'healer', tag: '補師' },
      ],
    },
    {
      q: '「當你最敬重的長輩對你隱瞞了致命秘密，你察覺蛛絲馬跡時會怎麼做？」',
      opts: [
        { text: '當面拔劍質詢，是敵是友，一戰分明。', role: 'warrior', tag: '戰士' },
        { text: '不動聲色暗中蒐集碎片，直到掌握鐵證再一擊揭穿。', role: 'ranged', tag: '遠程' },
        { text: '先查清他背後是否另有苦衷，不輕易下斷言。', role: 'healer', tag: '補師' },
      ],
    },
    {
      q: '「最後一問——若火藥與新知識會帶來前所未有的毀滅，你願將它鎖死，還是交給人類自己承擔代價？」',
      opts: [
        { text: '打破一切枷鎖！即便前路是火海，也該由活人自己去闖。', role: 'warrior', tag: '戰士' },
        { text: '知識本身無罪，關鍵在於握刀之人的眼界與制衡。', role: 'ranged', tag: '遠程' },
        { text: '若代價是蒼生塗炭，我寧可先替世人擋下第一場災難。', role: 'healer', tag: '補師' },
      ],
    },
  ],

  roles: {
    warrior: {
      name: '近戰武者（霍去病式先鋒）',
      bonusAtk: 14,
      bonusHp: 25,
      skillName: '破陣長刀',
      skillDesc: '高額物理與架勢破防傷害',
      starterTile: { civ: 'steppe', name: '草原赤墨', tier: 2 },
    },
    ranged: {
      name: '騎射遠程（千里狙殺）',
      bonusAtk: 18,
      bonusHp: 5,
      skillName: '連珠貫星箭',
      skillDesc: '無視部分護甲並高機率觸發連擊',
      starterTile: { civ: 'persia', name: '波斯鎏金墨', tier: 2 },
    },
    healer: {
      name: '醫道內功（經脈濟世）',
      bonusAtk: 8,
      bonusHp: 35,
      skillName: '青囊回春勁',
      skillDesc: '為全隊回復氣血並提升下回合破防力',
      starterTile: { civ: 'yuan', name: '中原青墨', tier: 2 },
    },
  },

  // 2. 歐亞無縫縮放古輿圖地標（座標以 2400x1100 世界畫布計；東在右、西在左）
  mapNodes: [
    {
      id: 'kerulen',
      name: '克魯倫河畔營地',
      region: '漠北草原（卷一）',
      x: 1960,
      y: 360,
      unlocked: true,
      fogRadius: 240,
      playable: true,
      desc: '主角自幼成長的游牧營地。恩師剛從大都行商歸來，草原玩伴正在馬廄旁等你。',
      actions: [
        { id: 'talk_master', label: '拜訪恩師與草原玩伴（日常劇情＋獲得情報殘片）', type: 'story' },
      ],
    },
    {
      id: 'karakoram_outpost',
      name: '和林南境邊哨',
      region: '漠北草原（卷一）',
      x: 1790,
      y: 410,
      unlocked: true,
      fogRadius: 210,
      playable: true,
      desc: '元軍駐守漠北的哨站，近日屢傳海都叛軍先鋒出沒，且有牧民離奇失蹤。',
      actions: [
        { id: 'scout_outpost', label: '勘查邊哨線索（獲得情報殘片＋領悟墨塊）', type: 'story' },
      ],
    },
    {
      id: 'kugu_gorge',
      name: '枯骨峽叛軍大營',
      region: '漠北草原（卷一高潮）',
      x: 1650,
      y: 330,
      unlocked: true,
      fogRadius: 220,
      playable: true,
      desc: '海都叛軍先鋒盤踞之險隘。敵眾我寡，適合以霍去病式奇謀破敵！',
      actions: [
        { id: 'battle_kugu', label: '展開「霍去病式奇謀沙盤」並夜襲枯骨峽（進入戰鬥）', type: 'tactic_battle' },
      ],
    },
    {
      id: 'dadu',
      name: '元大都（燕京）',
      region: '中原（卷二・迷霧預覽）',
      x: 1990,
      y: 590,
      unlocked: false,
      fogRadius: 160,
      playable: false,
      desc: '大元帝國都城（卷二開放）。忽必烈、郭守敬、關漢卿、列班·掃馬皆在此匯聚。',
      actions: [],
    },
    {
      id: 'samarkand',
      name: '撒馬爾罕',
      region: '中亞絲路（卷三・迷霧預覽）',
      x: 1220,
      y: 560,
      unlocked: false,
      fogRadius: 140,
      playable: false,
      desc: '絲路明珠與地下奴隸黑市所在（卷三開放）。被奴役的黑人女子將在此加入小隊。',
      actions: [],
    },
    {
      id: 'baghdad',
      name: '巴格達與馬拉蓋',
      region: '兩河波斯（卷四・迷霧預覽）',
      x: 890,
      y: 640,
      unlocked: false,
      fogRadius: 140,
      playable: false,
      desc: '伊兒汗國與圖西天文台遺稿所在（卷四～五開放）。恩師真面目與斷臂之劫將在此引爆。',
      actions: [],
    },
    {
      id: 'venice',
      name: '威尼斯與羅馬',
      region: '中世紀歐洲（卷六～七・迷霧預覽）',
      x: 420,
      y: 470,
      unlocked: false,
      fogRadius: 140,
      playable: false,
      desc: '列班·掃馬出使教廷與巷弄廚師因果支線所在（卷六～七開放）。',
      actions: [],
    },
    {
      id: 'bordeaux',
      name: '波爾多與西歐古堡',
      region: '中世紀歐洲（卷八～九・迷霧預覽）',
      x: 210,
      y: 430,
      unlocked: false,
      fogRadius: 140,
      playable: false,
      desc: '營救羅傑·培根打造機關義手、直面血族父親與隱藏真魔王叔公之終局（卷八～九開放）。',
      actions: [],
    },
  ],

  // 3. 劇情腳本（含日常、伏筆、霍去病奇謀兩難）
  stories: {
    talk_master: {
      tag: '卷一日常',
      title: '克魯倫河畔・恩師帳內',
      left: { name: '主角（異瞳少年）', glyph: '異', color: '#b88b35' },
      right: { name: '恩師（溫柔商俠）', glyph: '師', color: '#2e6b62' },
      lines: [
        { side: 'right', speaker: '恩師', text: '外頭風雪大了，快進來喝碗熱奶茶。方才又聽見部落那幾個小子拿你的金色眼睛說嘴？別往心裡去。' },
        { side: 'left', speaker: '主角', text: '師父，我早就習慣了。倒是您這趟從元大都行商回來，馬車軸壓得那麼深，裝的都是茶磚嗎？' },
        { side: 'right', speaker: '恩師', text: '（微微一頓，隨即溫和笑道）不過是些中原藥材與絲綢。對了，你母親留下的那句西域古語……平日切記莫在外人面前唸出口，免得惹禍上身。' },
        { side: 'left', speaker: '草原玩伴（掀簾入帳）', text: '喂！別光喝茶了！和林南境邊哨傳來急報，海都的叛軍騎兵已經摸到枯骨峽，咱們部落西邊有好幾戶牧民不見了！' },
        { side: 'right', speaker: '恩師', text: '（眼神閃過一絲難以察覺的冷意，旋即收斂）竟有此事……你們去邊哨探看務必小心。為師還得清點商隊帳冊，晚些便去支援。' },
      ],
      rewardClues: ['clue_ledger', 'clue_emblem'],
      rewardToast: '獲得情報殘片：【恩師商隊對帳單】、【母親遺留歐洲紋章】！',
    },
    scout_outpost: {
      tag: '卷一探索',
      title: '和林南境邊哨・廢棄營火',
      left: { name: '主角（異瞳少年）', glyph: '異', color: '#b88b35' },
      right: { name: '草原玩伴', glyph: '友', color: '#a62c2b' },
      lines: [
        { side: 'right', speaker: '草原玩伴', text: '你看這地上的車轍！根本不是叛軍搶掠的雜亂馬蹄，倒像是刻意裝載活人的篷車往西域方向去了！' },
        { side: 'left', speaker: '主角', text: '而且地上遺落了一塊刻著雙環紋樣的木牌……這印記，剛才我好像在師父商隊的貨箱角落瞥見過類似的刻痕？' },
        { side: 'right', speaker: '草原玩伴', text: '不可能吧，師父對咱們這麼好，肯定是叛軍搶了商隊的貨箱！別想太多了，咱們先去枯骨峽把人救回來！' },
      ],
      rewardClues: ['clue_brand', 'clue_prisoner'],
      rewardTile: { civ: 'steppe', name: '草原赤墨', tier: 1 },
      rewardToast: '獲得情報殘片：【失蹤牧民車轍與木牌】、【叛軍糧道密報】與 1 枚草原赤墨！',
    },
    tactic_kugu: {
      tag: '霍去病式奇謀沙盤',
      title: '枯骨峽外・戰前決策（沒有完美解）',
      left: { name: '主角（異瞳少年）', glyph: '異', color: '#b88b35' },
      right: { name: '草原玩伴', glyph: '友', color: '#a62c2b' },
      lines: [
        { side: 'right', speaker: '草原玩伴', text: '峽谷裡至少有百名海都精騎，我們這點人正面衝進去就是送死！你有什麼主意？' },
        { side: 'left', speaker: '主角', text: '霍去病當年孤軍深入，打的從不是人多勢眾，而是敵人想不到的破口。你看枯骨峽北風正急……' },
      ],
      choices: [
        {
          label: '【奇謀一：火燒馬廄與糧草】先斷敵軍退路與架勢（敵方初始架勢減半，但火勢會燒毀部分俘虜帳冊）',
          tactic: 'fire_raid',
          tacticLabel: '奇謀生效：火燒連營（敵方破防減半）',
        },
        {
          label: '【奇謀二：二十輕騎直取帥帳】孤注一擲斬將奪旗（我方全體先手＋開局贈送 2 枚高階氣韻，但我方承受高風險反撲）',
          tactic: 'decapitate',
          tacticLabel: '奇謀生效：千里斬將（開局氣機爆發）',
        },
        {
          label: '【穩健策：先救西側被擄孩童】保全無辜性命，但驚動敵軍大營（敵人全副武裝迎戰，仁道傾向＋1）',
          tactic: 'save_kids',
          tacticLabel: '仁道抉擇：保全孩童（敵方全盛迎戰）',
        },
      ],
    },
  },

  // 4. 江湖密卷・碎片推理板資料
  clues: {
    clue_ledger: {
      id: 'clue_ledger',
      title: '恩師商隊對帳單',
      desc: '恩師書案一角記著「西行活貨十二，交割於撒馬爾罕雙環客棧」，墨跡未乾，卻絕非茶磚重量。',
    },
    clue_emblem: {
      id: 'clue_emblem',
      title: '母親遺留歐洲紋章',
      desc: '母親臨終交給主角的銀質殘片，刻著西方古堡與不知名語句，與主角金色異色瞳似乎同源。',
    },
    clue_brand: {
      id: 'clue_brand',
      title: '失蹤牧民車轍與木牌',
      desc: '和林邊哨拾獲的雙環木牌，與元大都流傳的神秘慈善組織「萬民同源會」暗號高度雷同。',
    },
    clue_prisoner: {
      id: 'clue_prisoner',
      title: '叛軍糧道密報',
      desc: '海都先鋒軍並非盲目劫掠，而是收了「大都某位漢人商賈」的銀兩，專門幫忙掩護西行篷車。',
    },
  },

  deductions: [
    {
      pair: ['clue_ledger', 'clue_brand'],
      id: 'insight_slaver',
      title: '【撥雲見日一】雙環暗號與活貨去向',
      text: '「活貨十二」與「雙環木牌」完全對得上——失蹤的草原牧民並非死於戰亂，而是透過某個高喊慈善的組織被系統性販賣往西域撒馬爾罕！而這張對帳單，竟出現在恩師帳內……',
    },
    {
      pair: ['clue_ledger', 'clue_prisoner'],
      id: 'insight_master_suspect',
      title: '【撥雲見日二】勾結海都叛軍的內鬼',
      text: '海都叛軍收了大都漢人商賈的銀兩掩護篷車；恩師正好剛從大都返營，且馬車壓轍極深。莫非最敬愛的恩師，背後藏著不敢示人的黑暗勾當？（解鎖卷二大都隱藏質問選項！）',
    },
  ],

  // 5. v0.3 共享 10 點能量戰鬥資料（2費輕招 / 4費進階 / 6費奧義 ＋ 1費防守 / 1費閃躲）
  // 5. 地域水墨色調主題（方案一：隨歐亞地域動態調整彩度與建築/山水特色）
  regionalThemes: {
    steppe: {
      id: 'steppe',
      name: '漠北雪原',
      skyTop: '#f2ede1',
      skyMid: '#e6dfd0',
      ground: '#d8cfbd',
      farMtn: 'rgba(62, 58, 52, 0.14)',
      midMtn: 'rgba(46, 44, 40, 0.24)',
      accent: '#9e221b',
      particle: 'snow',
    },
    dadu: {
      id: 'dadu',
      name: '元大都市集',
      skyTop: '#efe7d2',
      skyMid: '#dbe3d5',
      ground: '#c8bfa6',
      farMtn: 'rgba(42, 92, 86, 0.22)',
      midMtn: 'rgba(34, 78, 70, 0.34)',
      accent: '#b53124',
      particle: 'petal',
    },
    persia: {
      id: 'persia',
      name: '兩河波斯',
      skyTop: '#f0e4ca',
      skyMid: '#decba8',
      ground: '#c7ae84',
      farMtn: 'rgba(44, 72, 108, 0.22)',
      midMtn: 'rgba(122, 86, 44, 0.30)',
      accent: '#275987',
      particle: 'sand',
    },
  },

  // 6. 兵器賦能池（取代技能升級／改造：換兵器即為技能附上不同效果）
  weapons: {
    steppe_saber: {
      id: 'steppe_saber',
      name: '草原血紋彎刀',
      effectTag: '斬擊附【流血】',
      desc: '主動攻擊附加【流血】，對流血目標傷害＋15%。',
      applyDebuff: 'bleed',
      dmgBonusOnDebuff: { key: 'bleed', mult: 1.15 },
    },
    yuan_needle_sword: {
      id: 'yuan_needle_sword',
      name: '中原點穴劍',
      effectTag: '先發制人＋破甲',
      desc: '主動攻擊附加【破甲】，觸發【先發制人】時額外再壓低敵傷 12%。',
      applyDebuff: 'armorBreak',
      extraPreemptReduce: 0.12,
    },
    persia_oil_blade: {
      id: 'persia_oil_blade',
      name: '波斯火油短刃',
      effectTag: '低費招附【灼傷】',
      desc: '2 費以下主動招式附加【灼傷】，若目標已有流血則引爆【血火焚身】。',
      lowCostBurn: true,
    },
    healer_needles: {
      id: 'healer_needles',
      name: '青囊銀針',
      effectTag: '出手回血解控',
      desc: '攻擊或堅守時，為氣血最低隊友回復 16 點氣血並解除【封技／目盲】。',
      healOnAct: 16,
    },
  },

  // 7. 歐亞通用與專屬武學池（4 格自由心格：主動攻擊技＋被動心法共用插槽）
  skillPool: {
    fast_slash: {
      id: 'fast_slash', kind: 'active', cost: 1, scope: 'single', name: '疾步快斬',
      mult: 1.0, tip: '1費單體輕斬・快速搶先發制人',
    },
    sweep_blade: {
      id: 'sweep_blade', kind: 'active', cost: 3, scope: 'aoe', name: '橫掃千軍',
      mult: 1.15, tip: '3費全體橫掃・同時壓制多敵',
    },
    huo_raid: {
      id: 'huo_raid', kind: 'active', cost: 3, scope: 'single', name: '霍氏奇襲',
      mult: 1.85, applyDebuff: 'bleed', tip: '3費單體高傷＋【流血】',
    },
    eye_break: {
      id: 'eye_break', kind: 'active', cost: 5, scope: 'single', name: '異瞳破陣',
      mult: 2.95, applyDebuff: 'bloodMark', tip: '5費奧義重擊＋【血印】吸血',
    },
    bow_volley: {
      id: 'bow_volley', kind: 'active', cost: 2, scope: 'single', name: '奔馬連射',
      mult: 1.25, applyDebuff: 'blind', tip: '2費單體騎射＋【目盲】',
    },
    fire_rain: {
      id: 'fire_rain', kind: 'active', cost: 4, scope: 'aoe', name: '火油箭雨',
      mult: 1.45, applyDebuff: 'burn', tip: '4費全體【灼傷】（引爆流血）',
    },
    jade_thrust: {
      id: 'jade_thrust', kind: 'active', cost: 2, scope: 'single', name: '拂柳點穴',
      mult: 1.3, applyDebuff: 'armorBreak', ignoreArmor: true, tip: '2費無視護甲＋【破甲】',
    },
    taixu_pierce: {
      id: 'taixu_pierce', kind: 'active', cost: 5, scope: 'single', name: '太虛貫心',
      mult: 2.85, ignoreArmor: true, bonusOnWeak: 1.3, tip: '5費無視護甲・對【弱點暴露】再×1.3',
    },
    // 被動心法
    p_flowing: {
      id: 'p_flowing', kind: 'passive', name: '【心法】行雲流水',
      tip: '施放 2 費以下主動招式時，傷害＋35%。',
    },
    p_ironwall: {
      id: 'p_ironwall', kind: 'passive', name: '【心法】銅牆鐵壁',
      tip: '【堅守】防守反擊傷害＋40%，減傷再提升。',
    },
    p_exploit: {
      id: 'p_exploit', kind: 'passive', name: '【心法】乘虛而入',
      tip: '攻擊處於【弱點暴露】目標時，額外回復 1 能量。',
    },
    p_toxic: {
      id: 'p_toxic', kind: 'passive', name: '【心法】毒火攻心',
      tip: '目標身上每有 1 種異常，傷害＋14%。',
    },
  },

  // 8. 菱形「輔」（隨身道具）與「陣」（場外掠陣／陣型調息）資料
  combatItems: [
    { id: 'salve', name: '金創藥', count: 3, kind: 'heal', targetMode: 'ally_single', value: 55, tip: '點選我方單體，回復 55 氣血' },
    { id: 'fire_oil', name: '馬拉蓋火油', count: 2, kind: 'aoe_burn', targetMode: 'enemy_all', value: 22, tip: '敵方全體受 22 傷並附【灼傷】' },
    { id: 'cleanse_pill', name: '清心散', count: 2, kind: 'cleanse', targetMode: 'ally_all', tip: '我方全體回復 22 氣血並解除負面狀態' },
  ],

  combatFormations: [
    { id: 'reserve_oil', name: '掠陣・馬拉蓋火油罐', limit: 1, targetMode: 'enemy_all', freeTurn: true, tip: '每場1次(不耗行動)：場外埃及煉金師突襲，敵全體 26 傷＋【灼傷】' },
    { id: 'reserve_wall', name: '掠陣・騎士鐵壁援護', limit: 1, targetMode: 'ally_all', freeTurn: true, tip: '每場1次(不耗行動)：場外歐洲爵士援護，本回合我方全體減傷 35%' },
    { id: 'regroup', name: '陣型輪轉・退後調息', limit: 99, targetMode: 'self', freeTurn: false, tip: '本拍退居後線調息，回復自身 24 氣血並即時 ＋1 內息' },
  ],

  // 各角色「策」專屬特色技能（與 堅守／誘敵 同置於「策」選單）
  heroTacticSpecs: {
    hero: { id: 'spec_hero', name: '奇謀破勢', cost: 1, targetMode: 'enemy_single', tip: '1費・主角專屬：點選敵單體，掛【破甲】並使該敵下拍傷害 －30%' },
    friend: { id: 'spec_friend', name: '草原疾風鼓舞', cost: 1, targetMode: 'ally_all', tip: '1費・玩伴專屬：鼓舞全隊，本回合我方攻擊傷害 ＋25%' },
    heroine: { id: 'spec_heroine', name: '拂柳解圍', cost: 1, targetMode: 'ally_single', tip: '1費・素心專屬：點選我方單體，回復 32 氣血並解除所有負面狀態' },
  },

  // 9. 我方 3 人定義（含堅守／閃躲適性：good＝★擅長、normal＝○標準、weak＝△不擅長）
  combatPartyDefs: [
    {
      id: 'hero',
      name: '主角・異瞳',
      shortName: '主角',
      colorHex: '#b88b35',
      baseHp: 155,
      baseAtk: 26,
      guardApt: 'good',   // 戰士/先鋒定位：擅長堅守
      dodgeApt: 'normal',
      weaponId: 'steppe_saber',
      slots: ['fast_slash', 'huo_raid', 'sweep_blade', 'eye_break'],
      x: 0.28,
      y: 0.67,
    },
    {
      id: 'friend',
      name: '草原玩伴',
      shortName: '玩伴',
      colorHex: '#a62c2b',
      baseHp: 130,
      baseAtk: 24,
      guardApt: 'weak',   // 輕騎弓手：不擅堅守、極擅閃躲
      dodgeApt: 'good',
      weaponId: 'persia_oil_blade',
      slots: ['bow_volley', 'fire_rain', 'p_exploit', 'p_toxic'],
      x: 0.14,
      y: 0.61,
    },
    {
      id: 'heroine',
      name: '中原劍客・素心',
      shortName: '素心',
      colorHex: '#2e6b62',
      baseHp: 125,
      baseAtk: 28,
      guardApt: 'weak',   // 輕功劍客：不擅硬扛、擅長閃躲與點穴破甲
      dodgeApt: 'good',
      weaponId: 'yuan_needle_sword',
      slots: ['jade_thrust', 'taixu_pierce', 'p_flowing', 'p_exploit'],
      x: 0.21,
      y: 0.76,
    },
  ],

  // 10. 敵方 1–3 人編組（枯骨峽夜襲戰：百夫長＋弓騎兵＋重甲兵，每回合各動 1 次）
  combatEnemyDefs: [
    {
      id: 'e_boss',
      name: '百夫長・鐵木爾',
      shortName: '鐵木爾',
      isBoss: true,
      baseHp: 320,
      armor: 0.22,
      x: 0.77,
      y: 0.66,
      scale: 1.32,
      pattern: [
        { kind: 'single', label: '【單體】破甲重劈', dmg: 38, debuff: 'armorBreak' },
        { kind: 'aoe', label: '【廣域】鐵騎橫掃', dmg: 26, debuff: 'bleed' },
        { kind: 'single', label: '【單體】奪命長刀', dmg: 44, debuff: 'bleed' },
      ],
    },
    {
      id: 'e_archer',
      name: '海都弓騎兵',
      shortName: '弓騎兵',
      isBoss: false,
      baseHp: 135,
      armor: 0.10,
      x: 0.87,
      y: 0.57,
      scale: 0.92,
      pattern: [
        { kind: 'aoe', label: '【廣域】漫天箭雨', dmg: 18, debuff: 'bleed' },
        { kind: 'single', label: '【單體】冷箭狙射', dmg: 26, debuff: 'blind' },
      ],
    },
    {
      id: 'e_shield',
      name: '海都重甲兵',
      shortName: '重甲兵',
      isBoss: false,
      baseHp: 155,
      armor: 0.28,
      x: 0.67,
      y: 0.74,
      scale: 1.0,
      pattern: [
        { kind: 'single', label: '【單體】鐵盾猛撞', dmg: 28, debuff: 'armorBreak' },
        { kind: 'aoe', label: '【廣域】震地重砸', dmg: 22, debuff: 'seal' },
      ],
    },
  ],
};
