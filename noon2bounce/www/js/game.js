"use strict";
/* ============================================================
   눈투바운스 · 네온 갤러그 (Noon2Bounce Beat Shooter) v2 정식판
   ------------------------------------------------------------
   - 60fps 캔버스 아케이드 슈터 (390×844 모바일 우선, DPR 대응)
   - BGM 듀얼 트랙: NEON RUSH(타이틀·일반·피버) ↔ BREAK THE GRID(보스전, 0.8초 크로스페이드)
   - 3중 패럴랙스 워프 스타필드 + 원근 네온 그리드 + 비트 반응 이퀄라이저
   - 적 편대 비행(갤러그) → 미니 웨이브 → 3웨이브마다 보스전(다중 패턴·약점)
   - 히트스톱 / 화면 흔들림 / 컬러 파티클 폭발 / 충격파 링 / 피격 플래시
   - 콤보 x1~x50 · 콤보 마일스톤 · FEVER 게이지 100% 자동 발동 → 전방위 슈퍼 레이저
   - v2 설계 포인트: 박자 타격(BEAT PERFECT) · 아슬아슬 회피(GRAZE) · 피버 전 예고
     · 확정 부품 보상/탄 궤적 외형 · 노피격 웨이브 보너스 · 최고점 차이 표시
   - 보스 등장/피버/게임오버 한국어 멘트 15종 (보스명·대사와 함께 랜덤 표시)
   - 파워업: TRIPLE / HOMING / SHIELD / BOMB / COIN
   - 조작: 한 손 드래그(터치·마우스), 링이 겹칠 때 탭 = BEAT, 더블탭/우하단 버튼 = NOVA/FEVER
   - 입력 쿨다운 0.45s(더블탭·버튼 오발 방지) · 음원 크레딧 Noon2Bounce Original
   ============================================================ */
(function(){

  /* ------------------------------------------------------------
     유틸
     ------------------------------------------------------------ */
  function $(id){ return document.getElementById(id); }
  function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t){ return a + (b - a) * t; }
  function rand(a, b){ return a + Math.random() * (b - a); }
  function pick(arr){ return arr[Math.floor(Math.random() * arr.length)]; }
  function nowMs(){ return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function fmt(n){
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function pad2(n){ return (n < 10 ? "0" : "") + n; }
  const TAU = Math.PI * 2;

  const COLORS = {
    cyan: "#00E5FF",
    orange: "#FF6A00",
    magenta: "#FF2E88",
    gold: "#FFD447",
    violet: "#7A5CFF",
    white: "#FFFFFF"
  };

  const STORAGE = window.Noon2BounceStorage;
  const AUDIO = window.Noon2BounceAudio;
  const MONO = window.Noon2BounceMonetization;

  let save = STORAGE.load();

  /* ------------------------------------------------------------
     업그레이드 · 파워업 정의
     ------------------------------------------------------------ */
  /* 기획서 밸런스 표 (10레벨 · 0-index: 0 = Lv.1, 9 = Lv.10) */
  const LEVEL_COSTS = [100, 150, 225, 340, 500, 720, 1000, 1400, 1900]; /* Lv.2~Lv.10 진입 코인 */
  const FIRE_POWER = [10, 12, 14, 16, 18, 20, 22, 23, 24, 25];
  const FIRE_RATE = [4.0, 4.4, 4.8, 5.2, 5.6, 5.9, 6.2, 6.5, 6.8, 7.0];
  const SHIELD_HP = [20, 26, 32, 38, 44, 48, 52, 55, 58, 60];
  const FEVER_CHARGE = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.58, 1.66, 1.73, 1.8];
  const WAVE_COINS = [70, 90, 140, 100, 130, 220, 150, 200, 350]; /* WAVE 1~9 */
  const HULL_MAX = 100;
  const FEVER_DUR = 16 * (60 / 132); /* 16비트 ≈ 7.27초 */

  const UPGRADES = {
    power:  { name: "화력",     en: "POWER",  icon: "✦", max: 9 },
    rapid:  { name: "연사",     en: "RAPID",  icon: "⚡", max: 9 },
    shield: { name: "쉴드",     en: "SHIELD", icon: "🛡", max: 9 },
    fever:  { name: "피버 충전", en: "FEVER",  icon: "★", max: 9 }
  };
  const UPGRADE_ORDER = ["power", "rapid", "shield", "fever"];

  /* 보스 3종 (WAVE 3 / 6 / 9 → 이후 3웨이브마다 순환) */
  const BOSS_TYPES = [
    {
      key: "volt", name: "VOLT WASP", kr: "볼트 와스프", hp: 500,
      type: "고속 기동형 · 일렉트릭 옐로우 + 퍼플",
      aura: "#9B5CFF", core: "#FFE600", main: "#FFE600",
      enterLine: "내 속도를 따라올 수 있겠어? 감전될 준비나 해!",
      defeatLine: "Impossible... 네가 내 비트를 넘어섰다고?!",
      patterns: ["Volt Sting", "Zigzag Rush", "Pulse Needle"],
      durations: [4.2, 3.4, 3.6]
    },
    {
      key: "hydra", name: "PRISM HYDRA", kr: "프리즘 히드라", hp: 1100,
      type: "다중 포격형 · 네온 시안 + 마젠타",
      aura: "#00E5FF", core: "#00E5FF", main: "#FF2E88",
      enterLine: "세 개의 빛, 하나의 파멸. 네 리듬을 산산조각 내주지.",
      defeatLine: "우리의 빛이... 하나씩 사라지고 있어...",
      patterns: ["Triple Prism", "Crystal Rain", "Hydra Lock"],
      durations: [4.6, 4.0, 4.0]
    },
    {
      key: "eclipse", name: "OMEGA ECLIPSE", kr: "오메가 이클립스", hp: 2200,
      type: "최종 결전형 · 크림슨 + 골드",
      aura: "#FF2E4D", core: "#FFD447", main: "#FF3355",
      enterLine: "모든 빛은 결국 어둠으로 돌아온다. 이것이 너의 마지막 비트다.",
      defeatLine: "어둠을 넘어선 빛이라니... 새로운 전설의 시작인가...",
      patterns: ["Eclipse Cannon", "Gravity Spiral", "Omega Overdrive"],
      durations: [4.4, 4.0, 4.6]
    }
  ];

  function waveCoinReward(wave){
    if (wave >= 1 && wave <= WAVE_COINS.length) return WAVE_COINS[wave - 1];
    return WAVE_COINS[WAVE_COINS.length - 1] + (wave - WAVE_COINS.length) * 100;
  }
  function bossTypeForWave(wave){
    const idx = Math.max(0, Math.round(wave / 3) - 1);
    return { type: BOSS_TYPES[idx % 3], cycle: Math.floor(idx / 3) };
  }

  const POWERUPS = {
    triple: { name: "TRIPLE",  label: "×3", color: "#00E5FF", weight: 22 },
    homing: { name: "HOMING",  label: "H",  color: "#FF2E88", weight: 19 },
    shield: { name: "SHIELD",  label: "S",  color: "#7A5CFF", weight: 17 },
    bomb:   { name: "NOVA +1", label: "B",  color: "#FF6A00", weight: 14 },
    coin:   { name: "COIN",    label: "$",  color: "#FFD447", weight: 28 }
  };
  const POWERUP_KEYS = Object.keys(POWERUPS);

  /* 콩돌 한국어 멘트 15종 — 보스 등장 / 피버 폭발 / 게임오버 각 5개 */
  const QUOTES = {
    boss: [
      "왔다 왔다, 진짜 큰 놈 왔다!",
      "어어? 저거 왜 이렇게 커?!",
      "보스 등장! 손에 땀 나기 시작한다",
      "얘 잡으면 오늘 잠 다 잤다",
      "피하지 마, 부딪혀! …아니 일단 피해!"
    ],
    fever: [
      "터졌다 터졌어, 지금이 기회야!",
      "와 미쳤다, 화면이 다 내 거야!",
      "피버다! 손가락 멈추지 마!",
      "이 맛에 게임 하지, 쭉쭉 간다!",
      "점수 봐 점수, 오늘 기록 갱신각!"
    ],
    over: [
      "아, 한 방만 더 버텼으면…",
      "죽었다고? 방금 그거 반칙 아냐?",
      "괜찮아, 다음 판이 진짜야",
      "손이 먼저 죽었어, 마음은 아직 살아 있어",
      "이대로 못 끝내, 한 판만 더!"
    ]
  };
  const quoteLast = { boss: -1, fever: -1, over: -1 };
  function pickQuote(pool){
    const arr = QUOTES[pool];
    let i = Math.floor(Math.random() * arr.length);
    if (arr.length > 1 && i === quoteLast[pool]) i = (i + 1) % arr.length;
    quoteLast[pool] = i;
    return arr[i];
  }

  /* v2 확정 부품(parts) 보상으로 해금되는 탄 궤적 외형 — 점수·공격력에는 영향 없음 */
  const TRAIL_TIERS = [
    { at: 1, key: "neon",  name: "NEON TRAIL",  color: "#00E5FF" },
    { at: 3, key: "gold",  name: "GOLD TRAIL",  color: "#FFD447" },
    { at: 6, key: "prism", name: "PRISM TRAIL", color: "#FF2E88" }
  ];
  function trailTierForParts(parts){
    let tier = null;
    for (let i = 0; i < TRAIL_TIERS.length; i++){
      if (parts >= TRAIL_TIERS[i].at) tier = TRAIL_TIERS[i];
    }
    return tier;
  }
  function nextTrailTier(parts){
    for (let i = 0; i < TRAIL_TIERS.length; i++){
      if (parts < TRAIL_TIERS[i].at) return TRAIL_TIERS[i];
    }
    return null;
  }
  function currentTrail(){ return trailTierForParts(save.parts || 0); }
  function haptic(ms){
    try{
      if (navigator && navigator.vibrate && !save.settings.muted) navigator.vibrate(ms);
    }catch(e){}
  }

  /* 박자 타격 / 피버 전 예고 상수 */
  const BEAT_WINDOW = 0.14;        /* 비트 위상 ±0.14 ≈ ±64ms */
  const BEAT_PERFECT_WINDOW = 0.07;

  /* 적 HP는 화력 Lv.1(탄환당 10) 기준: 드론 2발 · 스트라이커 3발 · 엘리트 6발 */
  const ENEMY_SPECS = {
    drone:   { hp: 20, r: 18, size: 48, score: 100, drop: 0.10, sprite: "enemy_drone",   color: COLORS.magenta },
    striker: { hp: 30, r: 20, size: 52, score: 150, drop: 0.13, sprite: "enemy_striker", color: COLORS.orange },
    elite:   { hp: 60, r: 23, size: 60, score: 280, drop: 0.30, sprite: "enemy_striker", color: COLORS.gold }
  };

  const SPRITE_PATHS = {
    player_ship: "assets/player_ship.png",
    enemy_drone: "assets/enemy_drone.png",
    enemy_striker: "assets/enemy_striker.png",
    boss_core: "assets/boss_core.png"
  };

  /* ------------------------------------------------------------
     DOM 참조
     ------------------------------------------------------------ */
  const el = {};
  function cacheEls(){
    [
      "game","playLayer","hud","hudScore","hudCoins","hudWave","btnMute","btnPause",
      "feverWrap","feverFill","feverPct","hullLabel","hullPips","buffRow","btnSpecial","specialLabel","specialCount","hint", "feverLabel",
      "screenHome","homeBest","homeBestWave","homeCoins","btnStart","btnBgm","bgmLabel","btnShop","volRange","volVal","homeTrackChip",
      "screenShop","shopCoins","shopRows","btnShopAd","btnRemoveAds","removeAdsLabel","btnShopClose","shopTrail",
      "screenPause","pauseStats","btnResume","btnPauseRestart","btnPauseHome",
      "screenOver","overScore","overBest","newRecord","overWave","overCombo","overCoins","overGraze","overQuote","overGap","overReward","overMedals","btnRevive","btnCoin2x","btnOverShop","btnRestart","btnOverHome",
      "adOverlay","toast"
    ].forEach(id => { el[id] = $(id); });
    el.btnOverRestart = el.btnRestart;
  }

  /* ------------------------------------------------------------
     캔버스 / 스프라이트
     ------------------------------------------------------------ */
  const canvas = $("game") || document.getElementById("game");
  let ctx = null;
  let W = 390, H = 844, DPR = 1;
  let bgGrad = null;

  const sprites = {};
  const glowCache = {};

  function hexToRgb(hex){
    if (hex.charAt(0) === "#"){
      if (hex.length === 4) hex = "#" + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    return [255, 255, 255];
  }
  function mixRgb(r1, g1, b1, r2, g2, b2, t){
    return Math.round(lerp(r1, r2, t)) + "," + Math.round(lerp(g1, g2, t)) + "," + Math.round(lerp(b1, b2, t));
  }
  function glowCanvas(color){
    let c = glowCache[color];
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    const rgb = hexToRgb(color);
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",1)");
    grd.addColorStop(0.35, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0.55)");
    grd.addColorStop(1, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    glowCache[color] = c;
    return c;
  }

  /* ------------------------------------------------------------
     게임 상태
     ------------------------------------------------------------ */
  let screen = "home";
  let shopReturn = "home";
  let inputCooldownUntil = 0;
  let uiCooldownUntil = 0;
  let lastTap = { t: 0, x: 0, y: 0 };
  let drag = { active: false, id: null };
  let toastTimer = null;
  let shopAdBusy = false;
  let removeAdsBusy = false;
  let reviveBusy = false;

  const G = {
    booted: false,
    inPlayfield: false,
    t: 0,
    timeScale: 1,
    slowmo: 0,
    hitstop: 0,
    trauma: 0,
    flash: 0,
    flashColor: [255, 255, 255],
    score: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    comboPop: 0,
    lastMilestone: 0,
    beatHits: 0,
    beatLastAt: 0,
    beatFlash: 0,
    lastBeatPerfect: false,
    feverWarned: false,
    fever: 0,
    feverActive: false,
    feverT: 0,
    feverPulseT: 0,
    wave: 1,
    phase: "idle", /* idle | combat | bossWarn | boss | clear | dying */
    phaseT: 0,
    phaseBeforeDying: "combat",
    waveQueue: [],
    waveTimer: 0,
    diveTimer: 3.5,
    enemies: [],
    pBullets: [],
    missiles: [],
    eBullets: [],
    beams: [],
    powerups: [],
    particles: [],
    rings: [],
    lasers: [],
    floaters: [],
    stars: [],
    boss: null,
    bossDamageAccum: 0,
    banner: null,
    hintTimer: 0,
    fpsSmooth: 60,
    player: {
      x: 195, y: 686, tx: 195, vx: 0, tilt: 0,
      hull: 100, maxHull: 100, shield: 20, maxShield: 20, invuln: 0,
      buffTriple: 0, buffHoming: 0, tempShield: 0, beatBuff: 0,
      bombs: 1, fireT: 0, muzzleT: 0, homingCd: 0,
      dead: false
    },
    run: { coins: 0, banked: 0, kills: 0, revived: false, coin2xUsed: false, startedAt: 0, grazes: 0, beatHits: 0, perfectWaves: 0, waveHits: 0, feverCount: 0, partAwarded: false }
  };

  /* ------------------------------------------------------------
     도우미: 사운드/시각 이펙트
     ------------------------------------------------------------ */
  function addShake(amount){ G.trauma = Math.min(1, G.trauma + amount); }
  function setBanner(text, sub, dur, color, quote){
    G.banner = { text: text, sub: sub || "", quote: quote || "", dur: dur, t: 0, color: color || COLORS.cyan };
  }
  function setFloat(x, y, text, color, size){
    if (G.floaters.length > 36) G.floaters.shift();
    G.floaters.push({ x: x, y: y, text: text, color: color || "#B9F7FF", size: size || 14, life: 0.95, maxLife: 0.95, vy: -48 });
  }
  function spawnParticle(x, y, vx, vy, life, size, color, gravity, drag){
    if (G.particles.length > 460) return;
    G.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, maxLife: life, size: size, color: color, g: gravity || 0, drag: drag || 0 });
  }
  function sparks(x, y, color, count, speed){
    speed = speed || 260;
    for (let i = 0; i < count; i++){
      const a = rand(0, TAU), s = rand(speed * 0.22, speed);
      spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.24, 0.62), rand(1.4, 3.4), color, 70, 0.97);
    }
  }
  function ring(x, y, color, maxR, life, width){
    if (G.rings.length > 40) G.rings.shift();
    G.rings.push({ x: x, y: y, r: 8, vr: (maxR - 8) / Math.max(0.05, life), life: life, maxLife: life, color: color, width: width || 3 });
  }
  function explode(x, y, color, size){
    size = size || 1;
    sparks(x, y, color, Math.round(16 * size), 300 * size);
    sparks(x, y, "#FFFFFF", Math.round(5 * size), 430 * size);
    sparks(x, y, COLORS.gold, Math.round(4 * size), 200 * size);
    ring(x, y, color, 110 * size, 0.34, 3 * size);
  }
  function explodeSmall(x, y, color){
    sparks(x, y, color, 8, 200);
    ring(x, y, color, 48, 0.22, 2);
  }
  function clearEnemyBullets(toGold){
    const n = G.eBullets.length;
    if (!n) return 0;
    for (let i = 0; i < n; i += 3){
      const b = G.eBullets[i];
      if (G.particles.length < 450) spawnParticle(b.x, b.y, rand(-50, 50), rand(-50, 50), 0.34, 2.2, toGold ? COLORS.gold : COLORS.cyan, 0, 0);
    }
    G.eBullets.length = 0;
    return n;
  }

  /* ------------------------------------------------------------
     세이브 도우미
     ------------------------------------------------------------ */
  function persist(){ STORAGE.save(save); }
  function lvIndex(k){ return clamp(Math.floor(Number(save.upgrades[k]) || 0), 0, 9); }
  function firePower(){ return FIRE_POWER[lvIndex("power")]; }
  function fireRate(){ return FIRE_RATE[lvIndex("rapid")]; }
  function maxShieldHP(){ return SHIELD_HP[lvIndex("shield")]; }
  function feverCharge(){ return FEVER_CHARGE[lvIndex("fever")]; }
  function upgradeCost(k, lv){
    /* lv = 현재 0-index 레벨(0=Lv.1) → Lv.2~Lv.10 진입 가격 */
    return LEVEL_COSTS[Math.min(LEVEL_COSTS.length - 1, Math.max(0, lv))];
  }
  function totalCoins(){ return save.coins + Math.max(0, G.run.coins - G.run.banked); }
  function bankCoins(){
    const delta = G.run.coins - G.run.banked;
    if (delta > 0){
      save.coins += delta;
      G.run.banked = G.run.coins;
      persist();
    }
  }
  function addRunCoins(n, x, y){
    G.run.coins += n;
    if (typeof x === "number"){
      setFloat(x, y || y === 0 ? y : y, "+" + n + " COIN", COLORS.gold, 13);
    }
    AUDIO.sfx.coin();
  }

  /* ------------------------------------------------------------
     화면 전환 · UI
     ------------------------------------------------------------ */
  function setScreen(name){
    screen = name;
    document.body.setAttribute("data-screen", name);
  }
  function toast(msg){
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ el.toast.classList.remove("show"); }, 1900);
  }

  function updateMuteBtn(){
    if (!el.btnMute) return;
    const muted = !!save.settings.muted;
    el.btnMute.textContent = muted ? "🔇" : "🔊";
    el.btnMute.classList.toggle("off", muted);
    el.btnMute.setAttribute("aria-pressed", muted ? "false" : "true");
  }

  function updateHomeUI(){
    el.homeBest.textContent = fmt(save.bestScore);
    el.homeBestWave.textContent = String(save.bestWave);
    el.homeCoins.textContent = fmt(save.coins);
    if (el.homeTrackChip){
      el.homeTrackChip.textContent = "♪ " + ((AUDIO.TRACK_NAMES && AUDIO.TRACK_NAMES.neon) || "NEON RUSH") + " · 132 BPM";
    }
    const on = !!save.settings.bgmOn;
    el.bgmLabel.textContent = on ? "ON" : "OFF";
    el.bgmLabel.style.color = on ? "" : "#FF7A90";
    el.btnBgm.setAttribute("aria-pressed", on ? "true" : "false");
    const v = Math.round(clamp(save.settings.volume, 0, 1) * 100);
    el.volRange.value = String(v);
    el.volVal.textContent = v + "%";
    updateMuteBtn();
  }

  const hudCache = { score: -1, coins: -1, wave: "", feverKey: "", hullKey: "", buffs: "", special: "", hint: null };
  function updateHUD(force){
    const p = G.player;
    if (force || hudCache.score !== G.score){
      hudCache.score = G.score;
      el.hudScore.textContent = fmt(G.score);
    }
    const coins = totalCoins();
    if (force || hudCache.coins !== coins){
      hudCache.coins = coins;
      el.hudCoins.textContent = fmt(coins);
    }
    const bossWave = G.wave % 3 === 0;
    const waveKey = (bossWave ? "B" : "W") + G.wave;
    if (force || hudCache.wave !== waveKey){
      hudCache.wave = waveKey;
      el.hudWave.textContent = bossWave ? ("BOSS " + pad2(Math.floor(G.wave / 3))) : ("WAVE " + pad2(G.wave));
      el.hudWave.classList.toggle("boss", bossWave);
    }
    const feverLeftKills = Math.max(1, Math.ceil((100 - G.fever) / Math.max(0.01, 4 * feverCharge())));
    const feverNear = !G.feverActive && G.fever >= 80;
    const feverLabel = G.feverActive ? "FEVER" : (G.fever >= 60 ? ("피버까지 " + feverLeftKills + "킬") : "FEVER");
    const feverKey = (G.feverActive ? "A" : "N") + Math.round(G.fever) + "|" + feverLabel;
    if (force || hudCache.feverKey !== feverKey){
      hudCache.feverKey = feverKey;
      el.feverFill.style.width = (G.feverActive ? 100 : Math.round(G.fever)) + "%";
      el.feverPct.textContent = G.feverActive ? "MAX" : Math.round(G.fever) + "%";
      el.feverWrap.classList.toggle("active", G.feverActive);
      el.feverWrap.classList.toggle("near", feverNear);
      if (el.feverLabel) el.feverLabel.textContent = feverLabel;
    }
    const hullKey = Math.ceil(p.hull) + "/" + Math.floor(p.shield) + "/" + p.maxShield + "/" + p.tempShield;
    if (force || hudCache.hullKey !== hullKey){
      hudCache.hullKey = hullKey;
      el.hullLabel.innerHTML = "HULL <b>" + Math.max(0, Math.ceil(p.hull)) + "</b> · SH <b>" + Math.max(0, Math.floor(p.shield)) + "</b>" + (p.tempShield > 0 ? " · BUBBLE" : "");
      const hpPct = clamp(p.hull / HULL_MAX, 0, 1) * 100;
      const shPct = p.maxShield > 0 ? clamp(p.shield / p.maxShield, 0, 1) * 100 : 0;
      el.hullPips.innerHTML =
        '<div class="hbar hp' + (hpPct <= 30 ? " low" : "") + '"><i style="width:' + hpPct.toFixed(1) + '%"></i></div>' +
        '<div class="hbar sh"><i style="width:' + shPct.toFixed(1) + '%"></i></div>';
    }
    let bf = "";
    if (p.buffTriple > 0) bf += '<span class="buff-chip">×3 ' + Math.ceil(p.buffTriple) + 's</span>';
    if (p.buffHoming > 0) bf += '<span class="buff-chip mag">HOMING ' + Math.ceil(p.buffHoming) + 's</span>';
    if (p.tempShield > 0) bf += '<span class="buff-chip gold">SHIELD</span>';
    if (p.beatBuff > 0) bf += '<span class="buff-chip">BEAT ×1.2 ' + p.beatBuff.toFixed(1) + 's</span>';
    if (hudCache.buffs !== bf){
      hudCache.buffs = bf;
      el.buffRow.innerHTML = bf;
    }
    let sKey, sCls, sLabel, sCount;
    if (G.feverActive){ sKey = "fever"; sCls = "special-btn fever"; sLabel = "FEVER"; sCount = "ON"; }
    else if (p.bombs > 0){ sKey = "nova" + p.bombs; sCls = "special-btn"; sLabel = "NOVA"; sCount = "×" + p.bombs; }
    else { sKey = "empty"; sCls = "special-btn empty"; sLabel = "NOVA"; sCount = "0"; }
    if (force || hudCache.special !== sKey){
      hudCache.special = sKey;
      el.btnSpecial.className = sCls;
      el.specialLabel.textContent = sLabel;
      el.specialCount.textContent = sCount;
    }
    const hideHint = G.hintTimer > 7 || G.run.kills > 0 || p.dead;
    if (hudCache.hint !== hideHint){
      hudCache.hint = hideHint;
      el.hint.classList.toggle("hide", hideHint);
    }
  }

  function updateShopUI(){
    el.shopCoins.textContent = fmt(save.coins);
    let html = "";
    UPGRADE_ORDER.forEach(function(k){
      const u = UPGRADES[k];
      const lv = clamp(save.upgrades[k], 0, u.max);
      const maxed = lv >= u.max;
      const cost = upgradeCost(k, lv);
      const afford = save.coins >= cost;
      let pips = "";
      for (let i = 0; i < u.max; i++) pips += '<i' + (i < lv ? ' class="on"' : '') + '></i>';
      let desc;
      if (k === "power") desc = "탄환 데미지 " + FIRE_POWER[lv] + (maxed ? " (최대)" : " → " + FIRE_POWER[lv + 1]);
      else if (k === "rapid") desc = "초당 " + FIRE_RATE[lv].toFixed(1) + "발" + (maxed ? " (최대)" : " → " + FIRE_RATE[lv + 1].toFixed(1) + "발");
      else if (k === "shield") desc = maxed ? ("실드 " + SHIELD_HP[lv] + " HP (최대) · 웨이브 회복") : ("실드 " + SHIELD_HP[lv] + " → " + SHIELD_HP[lv + 1] + " HP · 웨이브 회복");
      else desc = "피버 충전 " + Math.round(FEVER_CHARGE[lv] * 100) + "%" + (maxed ? " (최대)" : " → " + Math.round(FEVER_CHARGE[lv + 1] * 100) + "%");
      const buy = maxed
        ? '<button class="shop-buy max" disabled>MAX</button>'
        : '<button class="shop-buy" data-buy="' + k + '"' + (afford ? "" : " disabled") + '><span class="coin-ico">●</span>' + fmt(cost) + '</button>';
      html += '<div class="shop-row" data-k="' + k + '">' +
        '<div class="shop-ico">' + u.icon + '</div>' +
        '<div class="shop-info">' +
          '<div class="shop-name">' + u.name + ' <small>' + u.en + ' · Lv.' + (lv + 1) + '/' + (u.max + 1) + '</small></div>' +
          '<div class="shop-desc">' + desc + '</div>' +
          '<div class="shop-pips">' + pips + '</div>' +
        '</div>' + buy +
      '</div>';
    });
    el.shopRows.innerHTML = html;
    if (el.shopTrail){
      const tier = currentTrail();
      const next = nextTrailTier(save.parts || 0);
      el.shopTrail.textContent = "탄 궤적 외형: " + (tier ? tier.name : "기본") + " · 확정 부품 " + (save.parts || 0) + "개" +
        (next ? (" · 다음 " + next.name + "까지 " + (next.at - (save.parts || 0)) + "개") : " · 모든 외형 해금!");
    }
    if (el.btnRemoveAds){
      if (save.adFree){
        el.btnRemoveAds.classList.add("owned");
        el.btnRemoveAds.disabled = true;
        if (el.removeAdsLabel) el.removeAdsLabel.textContent = "광고 제거 적용됨 ✓";
      } else {
        el.btnRemoveAds.classList.remove("owned");
        el.btnRemoveAds.disabled = false;
        if (el.removeAdsLabel) el.removeAdsLabel.textContent = "광고 제거 · ₩4,900";
      }
    }
  }

  function watchReward(placement){
    if (save.adFree){
      return Promise.resolve({ rewarded: true, placement: placement, source: "adfree" });
    }
    return MONO.showRewardedAd(placement);
  }

  /* ------------------------------------------------------------
     화면별 동작: 홈 · 상점 · 일시정지 · 게임오버
     ------------------------------------------------------------ */
  function goHome(){
    bankCoins();
    G.inPlayfield = false;
    resetField();
    if (AUDIO.setTrack) AUDIO.setTrack("neon");
    setScreen("home");
    updateHomeUI();
    uiCooldownUntil = nowMs() + 450;
  }

  function pauseGame(){
    if (screen !== "playing") return;
    setScreen("paused");
    el.pauseStats.textContent = "SCORE " + fmt(G.score) + " · WAVE " + G.wave + " · COIN +" + fmt(G.run.coins);
    uiCooldownUntil = nowMs() + 450;
    AUDIO.sfx.ui();
  }
  function resumeGame(){
    if (screen !== "paused") return;
    setScreen("playing");
    uiCooldownUntil = nowMs() + 450;
    inputCooldownUntil = nowMs() + 450;
    lastTap.t = 0;
    AUDIO.sfx.ui();
  }

  function openShop(from){
    if (nowMs() < uiCooldownUntil) return;
    shopReturn = from || "home";
    bankCoins();
    persist();
    updateShopUI();
    setScreen("shop");
    uiCooldownUntil = nowMs() + 450;
    AUDIO.sfx.ui();
  }
  function closeShop(){
    if (nowMs() < uiCooldownUntil) return;
    if (shopReturn === "gameover"){
      setScreen("gameover");
    } else {
      setScreen("home");
      updateHomeUI();
    }
    uiCooldownUntil = nowMs() + 450;
    AUDIO.sfx.ui();
  }

  function buyUpgrade(k){
    const u = UPGRADES[k];
    if (!u) return;
    const lv = save.upgrades[k];
    if (lv >= u.max) return;
    const cost = upgradeCost(k, lv);
    if (save.coins < cost){
      toast("코인이 부족합니다");
      AUDIO.sfx.ui();
      return;
    }
    save.coins -= cost;
    save.upgrades[k] = lv + 1;
    persist();
    AUDIO.sfx.powerup();
    toast(u.name + " Lv." + save.upgrades[k] + " 업그레이드!");
    updateShopUI();
    updateHUD(true);
  }

  function onShopAdClick(){
    if (shopAdBusy) return;
    shopAdBusy = true;
    el.btnShopAd.disabled = true;
    watchReward("coin_bonus").then(function(res){
      shopAdBusy = false;
      el.btnShopAd.disabled = false;
      if (!res || !res.rewarded) return;
      save.coins += 40;
      persist();
      toast("광고 보상: 코인 +40");
      AUDIO.sfx.coin();
      updateShopUI();
      updateHUD(true);
    });
  }

  function onRemoveAdsClick(){
    /* v2.1.0: 인앱결제(Play Billing) 미도입 — 상점의 '광고 제거' 버튼은 숨김 처리. */
    if (!el.btnRemoveAds) return;
    if (removeAdsBusy || save.adFree) return;
    removeAdsBusy = true;
    el.btnRemoveAds.disabled = true;
    MONO.purchaseProduct("n2b_remove_ads").then(function(res){
      removeAdsBusy = false;
      if (!res || !res.purchased){
        el.btnRemoveAds.disabled = false;
        toast("결제가 완료되지 않았습니다");
        return;
      }
      save.adFree = true;
      persist();
      AUDIO.sfx.powerup();
      toast("광고 제거 PRO 적용 완료!");
      updateShopUI();
    });
  }

  /* ------------------------------------------------------------
     게임 시작 · 리셋
     ------------------------------------------------------------ */
  function resetField(){
    G.enemies = [];
    G.pBullets = [];
    G.missiles = [];
    G.eBullets = [];
    G.beams = [];
    G.bossDamageAccum = 0;
    G.powerups = [];
    G.particles = [];
    G.rings = [];
    G.lasers = [];
    G.floaters = [];
    G.boss = null;
    G.waveQueue = [];
    G.waveTimer = 0;
    G.phase = "idle";
    G.phaseT = 0;
    G.banner = null;
    G.beatFlash = 0;
  }

  function startRun(){
    AUDIO.unlock();
    resetField();
    G.inPlayfield = true;
    G.score = 0;
    G.combo = 0;
    G.comboTimer = 0;
    G.maxCombo = 0;
    G.comboPop = 0;
    G.lastMilestone = 0;
    G.beatHits = 0;
    G.beatLastAt = 0;
    G.beatFlash = 0;
    G.lastBeatPerfect = false;
    G.feverWarned = false;
    G.fever = 0;
    G.feverActive = false;
    G.feverT = 0;
    G.feverPulseT = 0;
    G.hitstop = 0;
    G.trauma = 0;
    G.flash = 0;
    G.timeScale = 1;
    G.slowmo = 0;
    G.bossDamageAccum = 0;
    G.hintTimer = 0;
    G.diveTimer = 3.4;
    G.run = { coins: 0, banked: 0, kills: 0, revived: false, coin2xUsed: false, startedAt: nowMs(), grazes: 0, beatHits: 0, perfectWaves: 0, waveHits: 0, feverCount: 0, partAwarded: false };
    const p = G.player;
    p.x = W / 2; p.tx = W / 2; p.y = H - 158; p.vx = 0; p.tilt = 0;
    p.dead = false;
    p.maxHull = HULL_MAX;
    p.hull = HULL_MAX;
    p.maxShield = maxShieldHP();
    p.shield = p.maxShield;
    p.invuln = 1.6;
    p.buffTriple = 0; p.buffHoming = 0; p.tempShield = 0; p.beatBuff = 0;
    p.bombs = 2; p.fireT = 0.2; p.muzzleT = 0; p.homingCd = 0;
    drag.active = false; drag.id = null;
    hudCache.hint = null;
    el.hint.classList.remove("hide");
    const now = nowMs();
    uiCooldownUntil = now + 450;
    inputCooldownUntil = now + 450;
    lastTap.t = 0;
    if (AUDIO.setTrack) AUDIO.setTrack("neon");
    setScreen("playing");
    startWave(1);
    updateHUD(true);
    AUDIO.sfx.ui();
  }

  /* ------------------------------------------------------------
     웨이브 · 보스
     ------------------------------------------------------------ */
  function slotX(col){
    const gap = Math.min(66, (W - 56) / 4);
    return W / 2 + (col - 2) * gap;
  }
  function slotY(row){ return 170 + row * 56; }

  function startWave(n){
    G.wave = n;
    G.waveTimer = 0;
    G.diveTimer = rand(3.0, 4.6);
    G.waveQueue = [];
    G.bossDamageAccum = 0;
    G.run.waveHits = 0;
    /* 쉴드: 각 웨이브 시작 시 최대치 회복 */
    G.player.maxShield = maxShieldHP();
    G.player.shield = G.player.maxShield;
    if (n % 3 === 0){
      const info = bossTypeForWave(n);
      G.phase = "bossWarn";
      G.phaseT = 1.9;
      if (AUDIO.setTrack) AUDIO.setTrack("boss"); /* BREAK THE GRID로 0.8초 크로스페이드 */
      setBanner("WARNING", info.type.name + " APPROACHING", 1.9, COLORS.magenta);
      AUDIO.sfx.bossWarn();
      addShake(0.3);
    } else {
      G.phase = "combat";
      buildWave(n);
      setBanner("WAVE " + pad2(n), "FORMATION INCOMING", 1.5, COLORS.cyan);
      AUDIO.sfx.ui();
    }
    updateHUD(true);
  }

  function buildWave(n){
    const rows = n >= 4 ? 4 : 3;
    for (let r = 0; r < rows; r++){
      let kind = "drone";
      if (r === 1) kind = n >= 2 ? "striker" : "drone";
      if (r === 2) kind = n >= 5 ? "elite" : (n >= 2 ? "striker" : "drone");
      if (r === 3) kind = n >= 5 ? "elite" : "striker";
      for (let c = 0; c < 5; c++){
        const side = r % 3 === 0 ? "left" : (r % 3 === 1 ? "right" : "center");
        G.waveQueue.push({ at: 0.3 + r * 0.64 + c * 0.09, row: r, col: c, kind: kind, side: side });
      }
    }
  }

  function makeEntryBez(side, toX, toY){
    if (side === "left"){
      return { p0: [-46, toY - 40], c1: [W * 0.3, toY - 150], c2: [W * 0.64, toY - 130], p1: [toX, toY] };
    }
    if (side === "right"){
      return { p0: [W + 46, toY - 40], c1: [W * 0.7, toY - 150], c2: [W * 0.36, toY - 130], p1: [toX, toY] };
    }
    const bias = toX < W / 2 ? 1 : -1;
    return { p0: [W / 2 + rand(-30, 30), -56], c1: [toX + 150 * bias, toY * 0.25], c2: [toX - 110 * bias, toY * 0.8], p1: [toX, toY] };
  }

  function bezPoint(b, t){
    const u = 1 - t;
    const x = u * u * u * b.p0[0] + 3 * u * u * t * b.c1[0] + 3 * u * t * t * b.c2[0] + t * t * t * b.p1[0];
    const y = u * u * u * b.p0[1] + 3 * u * u * t * b.c1[1] + 3 * u * t * t * b.c2[1] + t * t * t * b.p1[1];
    return [x, y];
  }

  function spawnEnemy(q){
    const spec = ENEMY_SPECS[q.kind];
    const hpScale = 1 + (G.wave - 1) * 0.14;
    const sx = slotX(q.col), sy = slotY(q.row);
    const bez = makeEntryBez(q.side, sx, sy);
    const hp = Math.max(1, Math.round(spec.hp * hpScale));
    G.enemies.push({
      kind: q.kind, isAdd: !!q.add,
      x: bez.p0[0], y: bez.p0[1], r: spec.r, size: spec.size,
      hp: hp, maxHp: hp,
      score: spec.score, coinChance: spec.coin, dropChance: spec.drop,
      sprite: spec.sprite, color: spec.color,
      state: "enter", row: q.row, col: q.col,
      slotX: sx, slotY: sy, bez: bez,
      enterT: 0, enterDur: 1.3 + q.col * 0.055,
      fireTimer: rand(1.6, 3.4), hitFlash: 0, muzzle: 0,
      angle: 0, dead: false, dive: null
    });
  }

  function spawnFromQueue(){
    while (G.waveQueue.length && G.waveQueue[0].at <= G.waveTimer){
      spawnEnemy(G.waveQueue.shift());
    }
  }

  function enemyShoot(e){
    if (G.eBullets.length > 420) return;
    const p = G.player;
    const speed = Math.min(335, 165 + G.wave * 8 + (e.kind === "elite" ? 40 : 0));
    const base = Math.atan2(p.y - e.y, p.x - e.x);
    const shots = e.kind === "drone" ? 1 : (e.kind === "striker" ? 2 : 3);
    for (let i = 0; i < shots; i++){
      const off = shots === 1 ? 0 : (i - (shots - 1) / 2) * 0.16;
      const a = base + off;
      G.eBullets.push({
        x: e.x, y: e.y + 14,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        r: e.kind === "elite" ? 5.2 : 4.2,
        color: e.color, age: 0,
        dmg: e.kind === "elite" ? 20 : 16
      });
    }
    e.muzzle = 0.1;
  }

  function startDive(e){
    const p = G.player;
    const tx = clamp(p.x + rand(-46, 46), 30, W - 30);
    e.state = "dive";
    e.dive = {
      t: 0, dur: rand(1.5, 1.85), shot: false,
      bez: {
        p0: [e.x, e.y],
        c1: [e.x + rand(-90, 90), e.y + 110],
        c2: [tx + rand(-70, 70), H * 0.62],
        p1: [tx, H + 64]
      }
    };
  }

  function spawnBoss(tier){
    const info = bossTypeForWave(G.wave);
    const type = info.type;
    const maxHp = Math.round(type.hp * Math.pow(1.9, info.cycle));
    G.boss = {
      active: true, dying: false, dyingT: 0,
      tier: tier, type: type, cycle: info.cycle,
      x: W / 2, y: -130, r: 78, coreR: 30,
      hp: maxHp, maxHp: maxHp,
      enterT: 0, enterDur: 1.35,
      t: 0, hitFlash: 0, overdrive: false,
      pattern: -1, patternT: 0, volleyT: 0, spiralAngle: 0, spawnFlash: 0,
      boomT: 0
    };
    G.bossDamageAccum = 0;
    G.phase = "boss";
    /* 보스 등장 연출 2초간 플레이어 무적 */
    G.player.invuln = Math.max(G.player.invuln, 2.0);
    const bossQuote = pickQuote("boss");
    G.lastBossQuote = bossQuote;
    setBanner(type.name, type.kr + "\n\"" + type.enterLine + "\"", 3.2, type.main, "\u201C" + bossQuote + "\u201D");
    updateHUD(true);
  }

  function spawnBossAdds(){
    const spots = [
      { row: 3, col: 0, side: "left" },
      { row: 3, col: 4, side: "right" }
    ];
    for (let i = 0; i < spots.length; i++){
      const s = spots[i];
      if (G.enemies.length >= 26) break;
      spawnEnemy({ row: s.row, col: s.col, kind: "drone", side: s.side, add: true });
    }
  }

  function spawnEB(x, y, vx, vy, r, color, dmg, extra){
    if (G.eBullets.length > 480) return null;
    const b = { x: x, y: y, vx: vx, vy: vy, r: r, color: color, dmg: dmg || 20, age: 0 };
    if (extra) Object.assign(b, extra);
    G.eBullets.push(b);
    return b;
  }
  function spawnBeam(x, w, warn, fire, color, dmg, delay){
    G.beams.push({ x: x, w: w, warnT: warn, fireT: fire, totalFire: fire, color: color, dmg: dmg || 26, delay: delay || 0 });
  }

  function updateBoss(dt){
    const b = G.boss;
    if (!b) return;
    b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
    b.spawnFlash = Math.max(0, b.spawnFlash - dt);
    if (b.dying){
      b.dyingT -= dt;
      b.boomT -= dt;
      if (b.boomT <= 0){
        b.boomT = 0.11;
        const a = rand(0, TAU), rr = rand(10, 96);
        explode(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr, pick([b.type.core, b.type.main, COLORS.gold, COLORS.cyan]), rand(0.8, 1.4));
        addShake(0.16);
      }
      if (b.dyingT <= 0) finishBoss();
      return;
    }
    if (b.enterT < b.enterDur){
      b.enterT += dt;
      const k = Math.min(1, b.enterT / b.enterDur);
      const e = 1 - Math.pow(1 - k, 3);
      b.x = W / 2;
      b.y = lerp(-130, 168, e);
      return;
    }
    b.t += dt;
    const p = G.player;
    const type = b.type;
    const key = type.key;
    const hpRatio = b.hp / b.maxHp;

    /* OMEGA ECLIPSE: HP 30% 이하에서 골드 폭주 모드 */
    if (key === "eclipse" && hpRatio <= 0.30 && !b.overdrive){
      b.overdrive = true;
      addShake(0.7);
      G.flash = 0.45;
      G.flashColor = [255, 212, 71];
      ring(b.x, b.y, COLORS.gold, 420, 0.7, 6);
      AUDIO.sfx.bossWarn();
      setBanner("OMEGA OVERDRIVE", "골드 폭주 모드 해방", 1.7, COLORS.gold);
    }
    const speedUp = (key === "hydra" && hpRatio < 0.5) ? 0.8 : 1;
    const odSpeed = b.overdrive ? 0.82 : 1;

    b.patternT -= dt;
    if (b.patternT <= 0){
      b.pattern = (b.pattern + 1) % 3;
      b.patternT = type.durations[b.pattern];
      b.volleyT = 0.14;
      b.spiralAngle = rand(0, TAU);
      if (key === "eclipse" && b.pattern === 1 && b.overdrive) b.volleyT = 0.06;
    }
    b.volleyT -= dt;
    const aim = Math.atan2(p.y - b.y, p.x - b.x);

    /* ----- 보스별 이동 ----- */
    if (key === "volt"){
      if (b.pattern === 1){
        b.x = W / 2 + Math.sin(b.t * 4.4) * (W * 0.30);
        b.y = 168 + Math.cos(b.t * 4.4) * 10;
      } else {
        b.x = W / 2 + Math.sin(b.t * 1.9) * (W * 0.26);
        b.y = 168 + Math.sin(b.t * 3.1) * 8;
      }
    } else if (key === "hydra"){
      b.x = W / 2 + Math.sin(b.t * 0.55) * (W * 0.16);
      b.y = 162 + Math.sin(b.t * 1.1) * 7;
    } else {
      b.x = W / 2 + Math.sin(b.t * 0.42) * (W * 0.10);
      b.y = 166 + Math.sin(b.t * 0.9) * 6;
    }

    /* ----- 보스별 공격 패턴 (3종 순환) ----- */
    if (key === "volt"){
      if (b.pattern === 0){
        /* Volt Sting — 5방향 전기 탄환 */
        if (b.volleyT <= 0){
          b.volleyT = 0.58;
          for (let i = 0; i < 5; i++){
            const a = aim + (i - 2) * 0.24;
            spawnEB(b.x, b.y + 42, Math.cos(a) * 205, Math.sin(a) * 205, 5, type.main, 18);
          }
          b.spawnFlash = 0.12;
        }
      } else if (b.pattern === 1){
        /* Zigzag Rush — 지그재그 이동 + 지나간 자리에 전기탄 */
        if (b.volleyT <= 0){
          b.volleyT = 0.14;
          spawnEB(b.x + rand(-16, 16), b.y + 30, rand(-30, 30), 215, 4.4, b.t % 0.4 < 0.2 ? type.main : "#9B5CFF", 16);
        }
      } else {
        /* Pulse Needle — 조준 3연속 직선탄 */
        if (b.volleyT <= 0){
          b.volleyT = 0.5;
          for (let i = 0; i < 3; i++){
            spawnEB(b.x, b.y + 36, Math.cos(aim) * (420 + i * 55), Math.sin(aim) * (420 + i * 55), 3.8, "#B388FF", 20);
          }
          b.spawnFlash = 0.1;
        }
      }
    } else if (key === "hydra"){
      if (b.pattern === 0){
        /* Triple Prism — 3방향 시간차 레이저 */
        if (b.volleyT <= 0){
          b.volleyT = 1.7 * speedUp;
          spawnBeam(W * 0.18, W * 0.14, 0.91, 0.42, COLORS.cyan, 20, 0);
          spawnBeam(W * 0.50, W * 0.14, 0.91, 0.42, COLORS.magenta, 20, 0.45);
          spawnBeam(W * 0.82, W * 0.14, 0.91, 0.42, COLORS.cyan, 20, 0.90);
          b.spawnFlash = 0.14;
        }
      } else if (b.pattern === 1){
        /* Crystal Rain — 상단에서 크리스털 탄막 */
        if (b.volleyT <= 0){
          b.volleyT = 0.115 * speedUp;
          const cx = W / 2 + Math.sin(b.t * 1.7) * (W * 0.34);
          for (let i = 0; i < 2; i++){
            spawnEB(clamp(cx + rand(-56, 56), 12, W - 12), -14, rand(-14, 14), 210 + rand(0, 90), 4.2, i === 0 ? COLORS.cyan : COLORS.magenta, 16);
          }
        }
      } else {
        /* Hydra Lock — 추적 미사일 3기 */
        if (b.volleyT <= 0){
          b.volleyT = 1.45 * speedUp;
          const cols = [COLORS.cyan, COLORS.orange, COLORS.magenta];
          for (let i = 0; i < 3; i++){
            const off = (i - 1) * 62;
            const a = Math.atan2(p.y - b.y, (p.x + off * 2) - b.x);
            spawnEB(b.x + off, b.y + 30, Math.cos(a) * 150, Math.sin(a) * 150, 7, cols[i], 22, { homing: true, homingT: 3.2, turn: 1.5 });
          }
        }
      }
    } else {
      if (b.pattern === 0){
        /* Eclipse Cannon — 화면 세로 절반 초대형 레이저 (2비트 경고 후 발사) */
        if (b.volleyT <= 0){
          b.volleyT = 2.4 * odSpeed;
          const side = (p.x < W / 2) ? 0 : 1;
          spawnBeam(side === 0 ? W * 0.25 : W * 0.75, W * 0.46, 0.95, 0.52, type.main, 26, 0);
          b.spawnFlash = 0.16;
        }
      } else if (b.pattern === 1){
        /* Gravity Spiral — 회전하며 확장하는 나선형 탄막 */
        if (b.volleyT <= 0){
          b.volleyT = 0.095 * odSpeed;
          b.spiralAngle += 0.2;
          const sp = 140 + (4.0 - Math.max(0, b.patternT)) * 16;
          for (let k = 0; k < 3; k++){
            const a = b.spiralAngle + k * (TAU / 3);
            spawnEB(b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp, 4.6, k === 0 ? type.core : type.main, 18);
          }
        }
      } else {
        /* Omega Overdrive — 30% 이하: 레이저+나선 교대 / 그 전: 나선+부채꼴 */
        if (b.overdrive){
          if (b.volleyT <= 0){
            b.volleyT = 1.15;
            const side = (p.x < W / 2) ? 0 : 1;
            spawnBeam(side === 0 ? W * 0.25 : W * 0.75, W * 0.46, 0.8, 0.45, type.main, 26, 0);
            spawnBeam(side === 0 ? W * 0.78 : W * 0.22, W * 0.36, 0.8, 0.45, type.core, 24, 0.55);
          }
        } else {
          if (b.volleyT <= 0){
            b.volleyT = 0.11;
            b.spiralAngle += 0.24;
            for (let k = 0; k < 2; k++){
              const a = b.spiralAngle + k * Math.PI;
              spawnEB(b.x, b.y, Math.cos(a) * 170, Math.sin(a) * 170, 4.6, k === 0 ? type.core : type.main, 18);
            }
          }
        }
      }
    }
  }

  function updateBeams(dt){
    const p = G.player;
    for (let i = G.beams.length - 1; i >= 0; i--){
      const bm = G.beams[i];
      if (bm.delay > 0){ bm.delay -= dt; continue; }
      if (bm.warnT > 0){
        bm.warnT -= dt;
        continue;
      }
      if (bm.fireT > 0){
        bm.fireT -= dt;
        if (!p.dead && p.invuln <= 0 && Math.abs(p.x - bm.x) < bm.w / 2 + 6){
          hitPlayer(bm.dmg);
        }
        if (Math.random() < dt * 40 && G.particles.length < 450){
          spawnParticle(bm.x + rand(-bm.w / 2, bm.w / 2), rand(H * 0.2, H), rand(-40, 40), rand(-120, -20), 0.3, 2.4, bm.color, 0, 0);
        }
      }
      if (bm.warnT <= 0 && bm.fireT <= 0) G.beams.splice(i, 1);
    }
  }

  function damageBoss(dmg, weak, x, y){
    const b = G.boss;
    if (!b || b.dying) return;
    b.hp -= dmg;
    b.hitFlash = 1;
    if (weak){
      sparks(x, y, COLORS.gold, 4, 190);
      if (Math.random() < 0.3) setFloat(b.x + rand(-16, 16), b.y - 54, "WEAK!", COLORS.gold, 12);
    } else {
      sparks(x, y, b.type.main, 2, 120);
    }
    AUDIO.sfx.hit();
    /* 보스 피해 누적 100마다 피버 게이지 +3 */
    G.bossDamageAccum += dmg;
    while (G.bossDamageAccum >= 100){
      G.bossDamageAccum -= 100;
      addFever(3 * feverCharge());
    }
    if (b.hp <= 0){
      b.hp = 0;
      b.dying = true;
      b.dyingT = 1.55;
      b.boomT = 0;
      G.beams = [];
      G.hitstop = Math.max(G.hitstop, 0.12);
      G.slowmo = 0.85; /* 격파 슬로모션 */
      addShake(1.0);
      G.flash = 0.55;
      G.flashColor = [255, 212, 71];
      AUDIO.sfx.bossDown();
      clearEnemyBullets(true);
      setBanner(b.type.name + " DEFEATED", "\"" + b.type.defeatLine + "\"", 2.3, COLORS.gold);
      /* 증원 드론 정리 */
      for (let i = 0; i < G.enemies.length; i++){
        const e = G.enemies[i];
        if (!e.dead){
          e.dead = true;
          G.score += 100;
          explode(e.x, e.y, e.color, 1);
        }
      }
    }
  }

  function finishBoss(){
    const b = G.boss;
    if (!b) return;
    const tier = b.tier, bx = b.x, by = b.y, type = b.type;
    G.boss = null;
    const bonusScore = 500 * tier;
    G.score += bonusScore;
    setFloat(bx, by - 30, "+" + fmt(bonusScore), COLORS.gold, 26);
    for (let i = 0; i < 3; i++){
      spawnPowerupAt(bx + rand(-64, 64), by + rand(-34, 34), ["triple", "homing", "shield"][i]);
    }
    explode(bx, by, type.core, 2.6);
    explode(bx, by, COLORS.cyan, 2.2);
    explode(bx, by, type.main, 2.0);
    ring(bx, by, COLORS.gold, 460, 0.8, 6);
    ring(bx, by, COLORS.cyan, 320, 0.65, 4);
    addShake(1.0);
    if (AUDIO.setTrack) AUDIO.setTrack("neon"); /* 보스 격파 → NEON RUSH로 복귀 */
    startWaveClear(true, tier);
  }

  function startWaveClear(bossCleared, tier){
    clearEnemyBullets(false);
    G.beams = [];
    G.phase = "clear";
    G.phaseT = 1.7;
    const perfectWave = G.run.waveHits === 0;
    let bonusScore = bossCleared ? 500 * tier : (100 + G.wave * 40);
    let bonusCoins = waveCoinReward(G.wave); /* 기획서 웨이브별 코인 보상 */
    if (perfectWave){
      G.run.perfectWaves += 1;
      bonusScore += 500;
      bonusCoins += 20;
    }
    G.score += bonusScore;
    addRunCoins(bonusCoins, W / 2, H * 0.44);
    if (!bossCleared){
      setBanner("WAVE " + pad2(G.wave) + " CLEAR", "+" + fmt(bonusScore) + " SCORE · +" + bonusCoins + " COINS" + (perfectWave ? " · PERFECT WAVE!" : ""), 1.7, perfectWave ? COLORS.gold : COLORS.cyan);
      AUDIO.sfx.waveClear();
    }else if (perfectWave){
      setFloat(W / 2, H * 0.5, "PERFECT WAVE BONUS +500 · +20 COIN", COLORS.gold, 16);
    }
    bankCoins();
    updateHUD(true);
  }

  /* ------------------------------------------------------------
     플레이어 · 무기
     ------------------------------------------------------------ */
  function fireInterval(){
    /* 기획서: 연사 4.0→7.0발/초 (발사 간격 = 1 / 초당 발사 횟수), 피버 시 연사 1.2배 */
    let r = fireRate();
    if (G.feverActive) r *= 1.2;
    return 1 / r;
  }
  function bulletDamage(){
    /* 기획서: 화력 10→25, 피버 시 화력 1.5배 · v2 박자 타격 성공 시 1.8초간 ×1.2 */
    return firePower() * (G.feverActive ? 1.5 : 1) * (G.player.beatBuff > 0 ? 1.2 : 1);
  }

  function firePlayerShots(){
    const p = G.player;
    const dmg = bulletDamage();
    const speed = 840;
    G.pBullets.push({ x: p.x, y: p.y - 26, vx: 0, vy: -speed, dmg: dmg, r: 4 });
    if (p.buffTriple > 0){
      for (let s = -1; s <= 1; s += 2){
        const a = s * 0.25;
        G.pBullets.push({ x: p.x + s * 10, y: p.y - 20, vx: Math.sin(a) * 800, vy: -Math.cos(a) * 800, dmg: dmg, r: 4 });
      }
    }
    p.muzzleT = 0.075;
    AUDIO.sfx.shoot();
  }

  function targetAlive(tg){
    if (!tg) return false;
    if (tg === G.boss) return !!(G.boss && G.boss.active && !G.boss.dying);
    return !tg.dead && G.enemies.indexOf(tg) !== -1;
  }

  function findNearestTarget(x, y){
    let best = null, bestD = 1e12;
    for (let i = 0; i < G.enemies.length; i++){
      const e = G.enemies[i];
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD){ bestD = d; best = e; }
    }
    if (G.boss && G.boss.active && !G.boss.dying){
      const dx = G.boss.x - x, dy = G.boss.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD){ bestD = d; best = G.boss; }
    }
    return best;
  }

  function fireHoming(){
    const p = G.player;
    if (G.missiles.length >= 4) return;
    const tg = findNearestTarget(p.x, p.y - 40);
    if (!tg) return;
    G.missiles.push({
      x: p.x, y: p.y - 24, vx: 0, vy: -430, r: 6,
      dmg: firePower() * 2.5,
      life: 3.0, target: tg
    });
    AUDIO.sfx.shoot();
  }

  function addScore(base, x, y, big){
    const mult = (1 + Math.max(0, G.combo - 1) * 0.06) * (G.feverActive ? 2 : 1);
    const pts = Math.round(base * mult);
    G.score += pts;
    setFloat(x, y - 12, "+" + fmt(pts), (big || G.feverActive) ? COLORS.gold : "#B9F7FF", big ? 18 : 14);
    return pts;
  }

  function addFever(v){
    /* 피버 지속 중 추가 충전 불가 */
    if (G.feverActive) return;
    const prev = G.fever;
    G.fever = Math.min(100, G.fever + v);
    /* v2: 피버 전 예고 — 80%를 처음 넘으면 "피버까지 N킬!" 알림 */
    if (!G.feverWarned && prev < 80 && G.fever >= 80 && G.fever < 100){
      G.feverWarned = true;
      const n = Math.max(1, Math.ceil((100 - G.fever) / Math.max(0.01, 4 * feverCharge())));
      const p = G.player;
      setFloat(p.x, p.y - 74, "피버까지 " + n + "킬!", COLORS.gold, 16);
      ring(p.x, p.y, COLORS.gold, 150, 0.45, 4);
      AUDIO.sfx.beat(true);
    }
  }

  /* v2: 콤보 마일스톤(x10·20·30·40·50) 연출 + 보너스 */
  function comboMilestone(n){
    const p = G.player;
    const bonus = n * 30;
    G.score += bonus;
    G.comboPop = 0.42;
    addFever(2 * feverCharge());
    setFloat(p.x, p.y - 82, "COMBO ×" + n + "! +" + fmt(bonus), COLORS.gold, 20);
    ring(p.x, p.y, COLORS.gold, 190, 0.5, 4);
    ring(p.x, p.y, COLORS.cyan, 130, 0.4, 3);
    sparks(p.x, p.y, COLORS.gold, 16, 320);
    G.flash = Math.max(G.flash, 0.18);
    G.flashColor = [255, 212, 71];
    addShake(0.22);
    AUDIO.sfx.combo(n);
    haptic(18);
  }

  /* v2: 박자 타격 — 수축 링이 겹치는 순간의 탭(BEAT PERFECT / GOOD) */
  function registerBeatTap(x, y){
    if (screen !== "playing") return;
    const p = G.player;
    if (p.dead) return;
    if (G.phase !== "combat" && G.phase !== "boss") return;
    const bp = AUDIO.getVisual().beatPhase;
    const dist = Math.min(bp, 1 - bp);
    if (dist > BEAT_WINDOW) return;
    const now = nowMs();
    if (now - G.beatLastAt < 180) return;
    G.beatLastAt = now;
    const perfect = dist <= BEAT_PERFECT_WINDOW;
    G.beatHits += 1;
    G.run.beatHits += 1;
    G.lastBeatPerfect = perfect;
    G.beatFlash = 1;
    const pts = perfect ? 120 : 60;
    G.score += pts;
    addFever((perfect ? 6 : 3) * feverCharge());
    p.beatBuff = Math.max(p.beatBuff || 0, perfect ? 1.8 : 1.2);
    setFloat(p.x, p.y - 66, perfect ? ("BEAT PERFECT! +" + pts) : ("BEAT GOOD +" + pts), perfect ? COLORS.gold : COLORS.cyan, perfect ? 17 : 14);
    ring(p.x, p.y, perfect ? COLORS.gold : COLORS.cyan, perfect ? 170 : 120, 0.36, 3);
    sparks(p.x, p.y, perfect ? COLORS.gold : COLORS.cyan, perfect ? 12 : 6, 260);
    AUDIO.sfx.beat(perfect);
    haptic(perfect ? 18 : 10);
    updateHUD(true);
  }

  /* v2: 아슬아슬 회피(GRAZE) — 탄환이 피격 직전 거리를 스쳤을 때 */
  function grazeAward(b){
    G.run.grazes += 1;
    addFever(0.8 * feverCharge());
    const pts = Math.round(30 * (1 + Math.max(0, G.combo - 1) * 0.03) * (G.feverActive ? 2 : 1));
    G.score += pts;
    if (G.run.grazes % 2 === 1) setFloat(b.x, b.y - 10, "GRAZE +" + pts, "#B9A8FF", 12);
    if (G.particles.length < 440) spawnParticle(b.x, b.y, rand(-40, 40), rand(-40, 40), 0.22, 2.2, "#B9A8FF", 0, 0);
    const now = nowMs();
    if (now - (G.lastGrazeSfxAt || 0) > 70){
      G.lastGrazeSfxAt = now;
      AUDIO.sfx.graze();
    }
  }

  function activateFever(){
    if (G.feverActive) return;
    const p = G.player;
    G.feverActive = true;
    G.fever = 100;
    G.feverT = FEVER_DUR; /* 16비트 ≈ 7.27초 */
    G.feverPulseT = 0.14;
    G.run.feverCount += 1;
    G.feverWarned = false;
    AUDIO.sfx.fever();
    addShake(0.55);
    G.flash = 0.45;
    G.flashColor = [255, 212, 71];
    const feverQuote = pickQuote("fever");
    G.lastFeverQuote = feverQuote;
    setBanner("FEVER TIME!", "SUPER LASER BURST", 2.1, COLORS.gold, "\u201C" + feverQuote + "\u201D");
    clearEnemyBullets(true);
    ring(p.x, p.y, COLORS.gold, 300, 0.65, 6);
    ring(p.x, p.y, COLORS.cyan, 200, 0.5, 4);
    sparks(p.x, p.y, COLORS.gold, 36, 480);
    sparks(p.x, p.y, COLORS.cyan, 18, 360);
    haptic(30);
    updateHUD(true);
  }

  function doFeverPulse(){
    const p = G.player;
    G.hitstop = Math.max(G.hitstop, 0.02);
    addShake(0.24);
    AUDIO.sfx.laser();
    const dirs = 12;
    for (let i = 0; i < dirs; i++){
      G.lasers.push({
        x: p.x, y: p.y - 6,
        ang: (i / dirs) * TAU + G.t * 0.4,
        len: Math.max(W, H) * 1.35,
        w: 20,
        color: i % 2 === 0 ? COLORS.gold : COLORS.cyan,
        life: 0.24, maxLife: 0.24
      });
    }
    ring(p.x, p.y, COLORS.gold, 230, 0.34, 4);
    clearEnemyBullets(true);
    const dmg = firePower() * 3;
    const list = G.enemies.slice();
    for (let i = 0; i < list.length; i++) damageEnemy(list[i], dmg);
    if (G.boss && G.boss.active && !G.boss.dying && G.boss.enterT > G.boss.enterDur * 0.75){
      damageBoss(firePower() * 1.2, true, G.boss.x, G.boss.y);
    }
  }

  function damageEnemy(e, dmg){
    if (!e || e.dead) return;
    e.hp -= dmg;
    e.hitFlash = 1;
    if (e.hp <= 0) killEnemy(e);
    else AUDIO.sfx.hit();
  }

  function killEnemy(e){
    if (e.dead) return;
    e.dead = true;
    G.combo = Math.min(50, G.combo + 1);
    G.comboTimer = 2.8;
    G.comboPop = 0.26;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    if (G.combo >= 10 && G.combo % 10 === 0 && G.combo !== G.lastMilestone){
      G.lastMilestone = G.combo;
      comboMilestone(G.combo);
    }
    addScore(e.score, e.x, e.y, e.kind === "elite");
    /* 기획서: 일반 적 +4 · 엘리트 +10 (× 피버 충전율) — 코인은 웨이브 보상으로 지급 */
    addFever((e.kind === "elite" ? 10 : 4) * feverCharge());
    if (Math.random() < e.dropChance) spawnPowerup(e.x, e.y);
    explode(e.x, e.y, e.color, e.kind === "elite" ? 1.5 : 1);
    G.hitstop = Math.max(G.hitstop, e.kind === "elite" ? 0.055 : 0.03);
    addShake(e.kind === "elite" ? 0.3 : 0.16);
    AUDIO.sfx.explode(e.kind === "elite" ? 1.25 : 0.8);
    if (G.combo >= 5 && G.combo % 5 === 0) AUDIO.sfx.combo(G.combo);
    G.run.kills++;
  }

  function spawnPowerup(x, y){
    let total = 0;
    for (let i = 0; i < POWERUP_KEYS.length; i++) total += POWERUPS[POWERUP_KEYS[i]].weight;
    let r = Math.random() * total, kind = POWERUP_KEYS[0];
    for (let i = 0; i < POWERUP_KEYS.length; i++){
      r -= POWERUPS[POWERUP_KEYS[i]].weight;
      if (r <= 0){ kind = POWERUP_KEYS[i]; break; }
    }
    spawnPowerupAt(x, y, kind);
  }
  function spawnPowerupAt(x, y, kind){
    G.powerups.push({
      x: clamp(x, 26, W - 26), y: y, vy: 86, kind: kind,
      t: 0, phase: rand(0, TAU), r: 20
    });
  }
  function collectPowerup(u){
    const p = G.player;
    const spec = POWERUPS[u.kind];
    if (u.kind === "triple") p.buffTriple = 10;
    else if (u.kind === "homing") p.buffHoming = 12;
    else if (u.kind === "shield") p.tempShield = 1;
    else if (u.kind === "bomb") p.bombs = Math.min(3, p.bombs + 1);
    else if (u.kind === "coin") addRunCoins(12, u.x, u.y - 8);
    addFever(4 * feverCharge());
    AUDIO.sfx.powerup();
    setFloat(p.x, p.y - 48, spec.name + (u.kind === "coin" ? " +12" : ""), spec.color, 16);
    ring(p.x, p.y, spec.color, 110, 0.4, 3);
    sparks(u.x, u.y, spec.color, 12, 230);
    updateHUD(true);
  }

  /* ------------------------------------------------------------
     전투: 피격 · 노바 밤 · 게임오버/부활
     ------------------------------------------------------------ */
  function hitPlayer(dmg){
    const p = G.player;
    if (p.dead || p.invuln > 0) return;
    dmg = dmg || 20;
    G.run.waveHits += 1; /* v2: 노피격 웨이브(PERFECT WAVE) 판정 */
    if (p.tempShield > 0){
      p.tempShield = 0;
      p.invuln = 1.0;
      G.flash = 0.36;
      G.flashColor = [255, 212, 71];
      addShake(0.4);
      ring(p.x, p.y, COLORS.gold, 130, 0.42, 4);
      sparks(p.x, p.y, COLORS.gold, 20, 320);
      setFloat(p.x, p.y - 42, "SHIELD BREAK", COLORS.gold, 14);
      AUDIO.sfx.hurt();
      updateHUD(true);
      return;
    }
    /* 쉴드 우선 흡수 → 초과 피해는 기체 HP에서 차감 */
    let remain = dmg;
    if (p.shield > 0){
      const absorbed = Math.min(p.shield, remain);
      p.shield -= absorbed;
      remain -= absorbed;
      ring(p.x, p.y, COLORS.gold, 120, 0.38, 4);
      sparks(p.x, p.y, COLORS.gold, 14, 280);
      if (p.shield <= 0) setFloat(p.x, p.y - 42, "SHIELD DOWN", COLORS.gold, 13);
    }
    if (remain > 0){
      p.hull = Math.max(0, p.hull - remain);
      ring(p.x, p.y, COLORS.magenta, 170, 0.45, 4);
      sparks(p.x, p.y, COLORS.magenta, 24, 360);
      sparks(p.x, p.y, "#FFFFFF", 10, 420);
    }
    p.invuln = 1.35;
    G.flash = 0.6;
    G.flashColor = [255, 255, 255];
    addShake(0.72);
    G.hitstop = Math.max(G.hitstop, 0.075);
    AUDIO.sfx.hurt();
    updateHUD(true);
    if (p.hull <= 0) startDying();
  }

  function startDying(){
    const p = G.player;
    p.dead = true;
    G.phaseBeforeDying = (G.phase === "bossWarn" || G.phase === "boss") ? G.phase : "combat";
    G.phase = "dying";
    G.phaseT = 0.5;
    G.slowmo = 1.15;
    G.combo = 0;
    G.comboTimer = 0;
    explode(p.x, p.y, COLORS.cyan, 2.2);
    explode(p.x + rand(-14, 14), p.y + rand(-14, 14), COLORS.orange, 1.6);
    explode(p.x + rand(-10, 10), p.y + rand(-10, 10), COLORS.magenta, 1.3);
    ring(p.x, p.y, COLORS.cyan, 300, 0.72, 5);
    G.hitstop = Math.max(G.hitstop, 0.1);
    addShake(0.95);
    G.flash = 0.7;
    G.flashColor = [255, 255, 255];
    AUDIO.sfx.explode(1.8);
    AUDIO.sfx.gameover();
    updateHUD(true);
  }

  function commitGameOver(){
    bankCoins();
    const isNew = G.score > save.bestScore;
    if (isNew) save.bestScore = G.score;
    if (G.wave > save.bestWave) save.bestWave = G.wave;
    if (G.maxCombo > save.stats.bestCombo) save.stats.bestCombo = G.maxCombo;
    save.stats.totalGames += 1;
    save.stats.totalKills += G.run.kills;
    save.stats.grazes = (save.stats.grazes || 0) + G.run.grazes;
    save.stats.beatHits = (save.stats.beatHits || 0) + G.run.beatHits;
    save.stats.perfectWaves = (save.stats.perfectWaves || 0) + G.run.perfectWaves;
    /* v2: 판 종료 시 성공 여부와 무관하게 확정 부품 +1 (탄 궤적 외형 해금 재화) */
    const beforeTier = trailTierForParts(save.parts || 0);
    if (!G.run.partAwarded){
      G.run.partAwarded = true;
      save.parts = (save.parts || 0) + 1;
    }
    const afterTier = trailTierForParts(save.parts || 0);
    const nextTier = nextTrailTier(save.parts || 0);
    persist();

    const overQuote = pickQuote("over");
    G.lastOverQuote = overQuote;
    if (el.overQuote) el.overQuote.textContent = "\u201C" + overQuote + "\u201D";

    el.overScore.textContent = fmt(G.score);
    el.overBest.textContent = fmt(save.bestScore);
    el.newRecord.classList.toggle("on", isNew && G.score > 0);
    el.overWave.textContent = String(G.wave);
    el.overCombo.textContent = "x" + G.maxCombo;
    el.overCoins.textContent = "+" + fmt(G.run.coins);
    if (el.overGraze) el.overGraze.textContent = String(G.run.grazes);
    if (el.overGap){
      if (isNew && G.score > 0){
        el.overGap.textContent = "★ 신기록! 다시 한 판 어때요?";
        el.overGap.classList.add("record");
      }else{
        el.overGap.textContent = "최고점까지 " + fmt(Math.max(0, save.bestScore - G.score)) + "점";
        el.overGap.classList.remove("record");
      }
    }
    if (el.overReward){
      let rewardText = "확정 보상 · 부품 +1 (보유 " + save.parts + "개)";
      if (afterTier && (!beforeTier || afterTier.key !== beforeTier.key)){
        rewardText += " · 새 외형 해금: " + afterTier.name + "!";
      }else if (nextTier){
        rewardText += " · 다음 외형 " + nextTier.name + "까지 " + (nextTier.at - save.parts) + "개";
      }else{
        rewardText += " · 모든 탄 궤적 해금";
      }
      el.overReward.textContent = rewardText;
    }
    if (el.overMedals){
      el.overMedals.textContent = "박자 타격 " + G.run.beatHits + "회 · 노피격 웨이브 " + G.run.perfectWaves + "회 · 피버 " + G.run.feverCount + "회";
    }
    el.btnRevive.style.display = G.run.revived ? "none" : "";
    el.btnRevive.disabled = !!G.run.revived;
    el.btnCoin2x.disabled = G.run.coins <= 0 || G.run.coin2xUsed;
    el.btnCoin2x.style.display = "";
    G.timeScale = 1;
    G.hitstop = 0;
    G.lastMilestone = 0;
    if (AUDIO.setTrack) AUDIO.setTrack("neon");
    uiCooldownUntil = nowMs() + 450;
    setScreen("gameover");
    updateHUD(true);
  }

  function onReviveClick(){
    if (nowMs() < uiCooldownUntil || reviveBusy) return;
    if (el.btnRevive.disabled || G.run.revived) return;
    reviveBusy = true;
    el.btnRevive.disabled = true;
    watchReward("revive").then(function(res){
      reviveBusy = false;
      if (!res || !res.rewarded || G.run.revived){
        el.btnRevive.disabled = false;
        return;
      }
      revivePlayer();
    });
  }

  function revivePlayer(){
    /* 기획서: 부활 = HP 50% 회복 · 2초 무적 · 적 탄환 제거 · 보스 HP/코인 유지 · 실드 회복 없음 */
    const p = G.player;
    G.run.revived = true;
    p.dead = false;
    p.maxHull = HULL_MAX;
    p.hull = HULL_MAX * 0.5;
    p.invuln = 2.0;
    p.x = W / 2; p.tx = p.x; p.fireT = 0.15; p.tilt = 0;
    clearEnemyBullets(true);
    G.beams = [];
    if (G.phase === "dying"){
      if (G.phaseBeforeDying === "bossWarn" && !G.boss){ G.phase = "bossWarn"; G.phaseT = Math.min(G.phaseT, 1.2); }
      else if (G.boss && G.boss.active){ G.phase = "boss"; }
      else G.phase = "combat";
    }
    G.slowmo = 0;
    G.hitstop = 0.05;
    ring(p.x, p.y, COLORS.gold, 340, 0.72, 5);
    ring(p.x, p.y, COLORS.cyan, 230, 0.55, 3);
    sparks(p.x, p.y, COLORS.gold, 32, 440);
    setBanner("REVIVED!", "BACK IN THE GAME", 1.3, COLORS.gold);
    AUDIO.sfx.powerup();
    G.flash = 0.4;
    G.flashColor = [0, 229, 255];
    const now = nowMs();
    uiCooldownUntil = now + 450;
    inputCooldownUntil = now + 450;
    lastTap.t = 0;
    drag.active = false; drag.id = null;
    if (AUDIO.setTrack) AUDIO.setTrack((G.boss && G.boss.active) ? "boss" : "neon");
    setScreen("playing");
    updateHUD(true);
  }

  function onCoin2xClick(){
    if (nowMs() < uiCooldownUntil) return;
    const btn = el.btnCoin2x;
    if (btn.disabled || G.run.coin2xUsed) return;
    btn.disabled = true;
    watchReward("coins_2x").then(function(res){
      if (!res || !res.rewarded){
        btn.disabled = G.run.coins <= 0 || G.run.coin2xUsed;
        return;
      }
      grantCoin2x();
    });
  }

  function grantCoin2x(){
    if (G.run.coin2xUsed) return;
    G.run.coin2xUsed = true;
    const extra = G.run.coins;
    save.coins += extra;
    G.run.banked += extra;
    persist();
    el.btnCoin2x.disabled = true;
    el.overCoins.textContent = "+" + fmt(G.run.coins) + " → +" + fmt(G.run.coins * 2);
    toast("코인 2배 획득! +" + fmt(extra) + " 코인");
    AUDIO.sfx.coin();
    updateHUD(true);
    if (screen === "shop") updateShopUI();
  }

  function triggerSpecial(){
    if (screen !== "playing") return;
    const now = nowMs();
    if (now < inputCooldownUntil) return;
    const p = G.player;
    if (p.dead) return;
    if (G.phase !== "combat" && G.phase !== "boss" && G.phase !== "bossWarn" && G.phase !== "clear") return;
    inputCooldownUntil = now + 450;
    if (!G.feverActive && G.fever >= 100){
      activateFever();
      updateHUD(true);
      return;
    }
    if (p.bombs > 0){
      p.bombs -= 1;
      doBomb();
      updateHUD(true);
      return;
    }
    AUDIO.sfx.ui();
    setFloat(p.x, p.y - 44, G.feverActive ? "FEVER!" : "NO NOVA", G.feverActive ? COLORS.gold : "#93A4C8", 14);
    updateHUD(true);
  }

  function doBomb(){
    const p = G.player;
    G.hitstop = Math.max(G.hitstop, 0.085);
    addShake(0.85);
    G.flash = 0.5;
    G.flashColor = [120, 240, 255];
    ring(p.x, p.y, COLORS.cyan, 560, 0.65, 6);
    ring(p.x, p.y, COLORS.orange, 380, 0.5, 4);
    ring(p.x, p.y, "#FFFFFF", 220, 0.35, 3);
    sparks(p.x, p.y, COLORS.cyan, 42, 560);
    sparks(p.x, p.y, COLORS.orange, 22, 420);
    clearEnemyBullets(true);
    const dmg = firePower() * 2.5;
    const list = G.enemies.slice();
    for (let i = 0; i < list.length; i++) damageEnemy(list[i], dmg);
    if (G.boss && G.boss.active && !G.boss.dying && G.boss.enterT > G.boss.enterDur * 0.75){
      damageBoss(firePower() * 3, false, G.boss.x, G.boss.y);
    }
    AUDIO.sfx.bomb();
  }

  /* ------------------------------------------------------------
     업데이트: 게임 로직
     ------------------------------------------------------------ */
  function updateStars(dt, vis){
    const warp = 0.35 + vis.bassEnergy * 0.9 + vis.pulse * 0.8 + (G.feverActive ? 0.55 : 0);
    for (let i = 0; i < G.stars.length; i++){
      const s = G.stars[i];
      s.y += (26 + s.z * 120 + warp * 260 * s.z) * dt;
      if (s.y - 24 > H){
        s.y = -12;
        s.x = Math.random() * W;
      }
    }
  }

  function updatePhase(dt){
    if (G.phase === "combat"){
      G.waveTimer += dt;
      spawnFromQueue();
      if (G.waveQueue.length === 0 && G.enemies.length === 0){
        startWaveClear(false);
      }
    } else if (G.phase === "bossWarn"){
      G.phaseT -= dt;
      if (G.phaseT <= 0) spawnBoss(Math.max(1, Math.round(G.wave / 3)));
    } else if (G.phase === "clear"){
      G.phaseT -= dt;
      if (G.phaseT <= 0) startWave(G.wave + 1);
    } else if (G.phase === "dying"){
      G.phaseT -= dt;
      if (G.phaseT <= 0) commitGameOver();
    }
  }

  function updateEnemies(dt, vis){
    const inCombat = G.phase === "combat";
    if (inCombat){
      G.diveTimer -= dt;
      if (G.diveTimer <= 0){
        G.diveTimer = rand(2.4, 4.1) * Math.max(0.6, 1 - (G.wave - 1) * 0.04);
        if (G.eBullets.length < 200){
          let cands = [];
          for (let i = 0; i < G.enemies.length; i++){
            const e = G.enemies[i];
            if (!e.dead && e.state === "formation" && !e.isAdd) cands.push(e);
          }
          if (cands.length) startDive(pick(cands));
        }
      }
    }
    for (let i = 0; i < G.enemies.length; i++){
      const e = G.enemies[i];
      if (e.dead) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      if (e.muzzle > 0) e.muzzle -= dt;

      if (e.state === "enter"){
        e.enterT += dt / e.enterDur;
        const t = Math.min(1, e.enterT);
        const pt = bezPoint(e.bez, t);
        e.x = pt[0]; e.y = pt[1];
        e.angle = 0;
        if (e.enterT >= 1){
          e.state = "formation";
          e.x = e.slotX; e.y = e.slotY;
          e.fireTimer = rand(1.4, 3.0);
        }
      } else if (e.state === "formation"){
        e.x = e.slotX + Math.sin(G.t * 1.5 + e.col * 0.55 + e.row * 0.4) * 10;
        e.y = e.slotY + Math.sin(G.t * 2.0 + e.row * 0.8) * 4 - vis.pulse * 2;
        e.angle = Math.sin(G.t * 1.5 + e.col * 0.55) * 0.05;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0){
          e.fireTimer = rand(1.75, 3.6) * Math.max(0.55, 1 - (G.wave - 1) * 0.045);
          if (G.eBullets.length < 165 && (G.phase === "combat" || (G.phase === "boss" && e.isAdd))) enemyShoot(e);
        }
      } else if (e.state === "dive" && e.dive){
        e.dive.t += dt / e.dive.dur;
        const t = Math.min(1, e.dive.t);
        const pt = bezPoint(e.dive.bez, t);
        const dx = pt[0] - e.x, dy = pt[1] - e.y;
        if (dx * dx + dy * dy > 0.01) e.angle = Math.atan2(dy, dx) - Math.PI / 2;
        e.x = pt[0]; e.y = pt[1];
        if (!e.dive.shot && e.dive.t > 0.4){
          e.dive.shot = true;
          if (G.eBullets.length < 200 && G.phase === "combat") enemyShoot(e);
        }
        if (e.dive.t >= 1){
          e.state = "enter";
          e.enterT = 0;
          e.enterDur = 0.95;
          e.bez = {
            p0: [clamp(e.x, 30, W - 30), -54],
            c1: [e.x + rand(-60, 60), 110],
            c2: [e.slotX, e.slotY - 140],
            p1: [e.slotX, e.slotY]
          };
        }
      }
    }
  }

  function updatePlayerBullets(dt){
    for (let i = G.pBullets.length - 1; i >= 0; i--){
      const b = G.pBullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -36 || b.x < -24 || b.x > W + 24) G.pBullets.splice(i, 1);
    }
  }
  function updateMissiles(dt){
    for (let i = G.missiles.length - 1; i >= 0; i--){
      const m = G.missiles[i];
      m.life -= dt;
      if (m.life <= 0){ explodeSmall(m.x, m.y, COLORS.magenta); G.missiles.splice(i, 1); continue; }
      if (!targetAlive(m.target)) m.target = findNearestTarget(m.x, m.y);
      if (m.target){
        const desired = Math.atan2(m.target.y - m.y, m.target.x - m.x);
        let cur = Math.atan2(m.vy, m.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        cur += clamp(diff, -6.5 * dt, 6.5 * dt);
        m.vx = Math.cos(cur) * 490;
        m.vy = Math.sin(cur) * 490;
      }
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.y < -34 || m.x < -34 || m.x > W + 34){ G.missiles.splice(i, 1); continue; }
      if (Math.random() < dt * 45) spawnParticle(m.x, m.y, rand(-18, 18), rand(-18, 18), 0.22, 1.8, COLORS.magenta, 0, 0);
    }
  }
  function updateEnemyBullets(dt){
    const p = G.player;
    for (let i = G.eBullets.length - 1; i >= 0; i--){
      const b = G.eBullets[i];
      b.age += dt;
      if (b.homing){
        /* Hydra Lock 추적 미사일: 일정 시간 플레이어를 추적 */
        b.homingT -= dt;
        if (b.homingT > 0 && !p.dead){
          const desired = Math.atan2(p.y - b.y, p.x - b.x);
          let cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          cur += clamp(diff, -b.turn * dt, b.turn * dt);
          const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 150;
          b.vx = Math.cos(cur) * sp; b.vy = Math.sin(cur) * sp;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      /* v2: 아슬아슬 회피(GRAZE) — 피격 직전 거리를 스쳐 지나가는 적 탄환 */
      if (!p.dead && p.invuln <= 0 && !b.grazed){
        const gdx = b.x - p.x, gdy = b.y - p.y;
        const gd2 = gdx * gdx + gdy * gdy;
        const hitR = b.r + 9;
        if (gd2 < 34 * 34 && gd2 > hitR * hitR){
          b.grazed = true;
          grazeAward(b);
        }
      }
      if (b.x < -26 || b.x > W + 26 || b.y > H + 30 || b.y < -46) G.eBullets.splice(i, 1);
    }
  }
  function updatePowerups(dt){
    for (let i = G.powerups.length - 1; i >= 0; i--){
      const u = G.powerups[i];
      u.t += dt;
      u.y += u.vy * dt;
      u.x += Math.sin(u.t * 3.4 + u.phase) * 30 * dt;
      if (u.y > H + 34) G.powerups.splice(i, 1);
    }
  }
  function updateParticles(dt){
    for (let i = G.particles.length - 1; i >= 0; i--){
      const pt = G.particles[i];
      pt.life -= dt;
      if (pt.life <= 0){ G.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.g) pt.vy += pt.g * dt;
      if (pt.drag){
        const d = Math.pow(pt.drag, dt * 60);
        pt.vx *= d; pt.vy *= d;
      }
    }
    for (let i = G.rings.length - 1; i >= 0; i--){
      const r = G.rings[i];
      r.r += r.vr * dt;
      r.life -= dt;
      if (r.life <= 0) G.rings.splice(i, 1);
    }
    for (let i = G.lasers.length - 1; i >= 0; i--){
      G.lasers[i].life -= dt;
      if (G.lasers[i].life <= 0) G.lasers.splice(i, 1);
    }
    for (let i = G.floaters.length - 1; i >= 0; i--){
      const f = G.floaters[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.94, dt * 60);
      if (f.life <= 0) G.floaters.splice(i, 1);
    }
  }

  function resolveCollisions(){
    const p = G.player;

    /* 아군 탄환 vs 적 / 보스 */
    for (let i = G.pBullets.length - 1; i >= 0; i--){
      const b = G.pBullets[i];
      let hit = false;
      for (let j = 0; j < G.enemies.length; j++){
        const e = G.enemies[j];
        if (e.dead) continue;
        const dx = b.x - e.x, dy = b.y - e.y;
        const rr = e.r + b.r;
        if (dx * dx + dy * dy < rr * rr){
          damageEnemy(e, b.dmg);
          sparks(b.x, b.y - 4, COLORS.cyan, 3, 150);
          hit = true;
          break;
        }
      }
      if (!hit && G.boss && G.boss.active && !G.boss.dying && G.boss.enterT > G.boss.enterDur * 0.75){
        const boss = G.boss;
        const dx = b.x - boss.x, dy = b.y - boss.y;
        const cd = Math.sqrt(dx * dx + dy * dy);
        if (cd < boss.coreR + b.r){
          damageBoss(b.dmg * 2.2, true, b.x, b.y);
          hit = true;
        } else if (cd < boss.r + b.r){
          damageBoss(b.dmg, false, b.x, b.y);
          hit = true;
        }
      }
      if (hit) G.pBullets.splice(i, 1);
    }

    /* 유도 미사일 */
    for (let i = G.missiles.length - 1; i >= 0; i--){
      const m = G.missiles[i];
      let hit = false;
      for (let j = 0; j < G.enemies.length; j++){
        const e = G.enemies[j];
        if (e.dead) continue;
        const dx = m.x - e.x, dy = m.y - e.y;
        const rr = e.r + m.r;
        if (dx * dx + dy * dy < rr * rr){
          damageEnemy(e, m.dmg);
          explodeSmall(m.x, m.y, COLORS.magenta);
          hit = true;
          break;
        }
      }
      if (!hit && G.boss && G.boss.active && !G.boss.dying && G.boss.enterT > G.boss.enterDur * 0.75){
        const dx = m.x - G.boss.x, dy = m.y - G.boss.y;
        const cd = Math.sqrt(dx * dx + dy * dy);
        if (cd < G.boss.coreR + m.r){
          damageBoss(m.dmg * 2.2, true, m.x, m.y);
          explodeSmall(m.x, m.y, COLORS.gold);
          hit = true;
        } else if (cd < G.boss.r + m.r){
          damageBoss(m.dmg, false, m.x, m.y);
          explodeSmall(m.x, m.y, COLORS.magenta);
          hit = true;
        }
      }
      if (hit) G.missiles.splice(i, 1);
    }

    /* 적 탄환 vs 플레이어 */
    if (!p.dead && p.invuln <= 0){
      for (let i = G.eBullets.length - 1; i >= 0; i--){
        const b = G.eBullets[i];
        const dx = b.x - p.x, dy = b.y - p.y;
        const rr = b.r + 9;
        if (dx * dx + dy * dy < rr * rr){
          const dmg = b.dmg || 20;
          G.eBullets.splice(i, 1);
          hitPlayer(dmg);
          if (p.dead) break;
        }
      }
    }

    /* 적 본체 vs 플레이어 */
    if (!p.dead){
      for (let j = 0; j < G.enemies.length; j++){
        const e = G.enemies[j];
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        const rr = e.r + 16;
        if (dx * dx + dy * dy < rr * rr){
          if (p.invuln <= 0){
            damageEnemy(e, 99999);
            hitPlayer(30);
          }
        }
      }
    }

    /* 파워업 획득 */
    if (!p.dead){
      for (let i = G.powerups.length - 1; i >= 0; i--){
        const u = G.powerups[i];
        const dx = u.x - p.x, dy = u.y - p.y;
        if (dx * dx + dy * dy < 34 * 34){
          G.powerups.splice(i, 1);
          collectPowerup(u);
        }
      }
    }
  }

  function pruneDead(){
    let any = false;
    for (let i = 0; i < G.enemies.length; i++){ if (G.enemies[i].dead){ any = true; break; } }
    if (any){
      const out = [];
      for (let i = 0; i < G.enemies.length; i++){ if (!G.enemies[i].dead) out.push(G.enemies[i]); }
      G.enemies = out;
    }
  }

  function updateGame(dt, vis){
    const p = G.player;
    updateStars(dt, vis);

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.buffTriple > 0) p.buffTriple = Math.max(0, p.buffTriple - dt);
    if (p.buffHoming > 0) p.buffHoming = Math.max(0, p.buffHoming - dt);
    if (p.beatBuff > 0) p.beatBuff = Math.max(0, p.beatBuff - dt);
    if (G.beatFlash > 0) G.beatFlash = Math.max(0, G.beatFlash - dt * 3.2);
    if (p.muzzleT > 0) p.muzzleT -= dt;
    if (G.comboTimer > 0){
      G.comboTimer -= dt;
      if (G.comboTimer <= 0){ G.combo = 0; G.lastMilestone = 0; }
    }
    if (G.comboPop > 0) G.comboPop = Math.max(0, G.comboPop - dt);
    if (G.hintTimer < 60) G.hintTimer += dt;
    if (G.banner){
      G.banner.t += dt;
      if (G.banner.t >= G.banner.dur) G.banner = null;
    }

    updatePhase(dt);

    /* 게이지 100% 도달 시 자동 발동 (전투/보스 페이즈에서) */
    if (!G.feverActive && G.fever >= 100 && !p.dead && (G.phase === "combat" || G.phase === "boss")){
      activateFever();
    }

    if (!p.dead){
      p.tx = clamp(p.tx, 26, W - 26);
      const prevX = p.x;
      p.x += (p.tx - p.x) * Math.min(1, dt * 20);
      p.vx = dt > 0 ? (p.x - prevX) / dt : 0;
      p.tilt = lerp(p.tilt, clamp(p.vx * 0.00055, -0.26, 0.26), Math.min(1, dt * 10));
      p.y = H - 158;

      p.fireT -= dt;
      if (p.fireT <= 0 && (G.phase === "combat" || G.phase === "boss" || G.phase === "clear")){
        p.fireT = fireInterval();
        firePlayerShots();
      }
      if (p.buffHoming > 0){
        p.homingCd -= dt;
        if (p.homingCd <= 0){
          p.homingCd = 0.55;
          fireHoming();
        }
      }
    }

    if (G.feverActive){
      G.feverT -= dt;
      G.feverPulseT -= dt;
      if (G.feverPulseT <= 0 && !p.dead){
        G.feverPulseT = 0.58;
        doFeverPulse();
      }
      if (G.feverT <= 0){
        G.feverActive = false;
        G.fever = 0;
        G.feverT = 0;
        G.feverWarned = false;
        updateHUD(true);
      }
    }

    updateEnemies(dt, vis);
    updateBoss(dt);
    updatePlayerBullets(dt);
    updateMissiles(dt);
    updateEnemyBullets(dt);
    updateBeams(dt);
    updatePowerups(dt);
    updateParticles(dt);
    resolveCollisions();
    pruneDead();
    updateHUD(false);
  }

  /* ------------------------------------------------------------
     렌더링
     ------------------------------------------------------------ */
  function makeBgGrad(){
    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#05060F");
    bgGrad.addColorStop(0.45, "#090B1A");
    bgGrad.addColorStop(1, "#120A26");
  }

  function drawBackground(vis){
    /* --- 3중 패럴랙스 워프 스타필드 --- */
    const warp = 0.3 + vis.bassEnergy * 1.1 + vis.pulse * 0.9 + (G.feverActive ? 0.5 : 0);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.stars.length; i++){
      const s = G.stars[i];
      const len = 1.0 + s.z * 2.4 + warp * 16 * s.z;
      ctx.globalAlpha = 0.32 + s.z * 0.58;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.z > 0.78 ? 2.1 : (s.z > 0.5 ? 1.5 : 1.1);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x, s.y - len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* --- 원근 네온 그리드 --- */
    const gy = H * 0.56;
    const gridA = 0.07 + vis.bassEnergy * 0.13 + vis.pulse * 0.11;
    const hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, "rgba(0,229,255,0)");
    hg.addColorStop(0.5, "rgba(0,229,255," + (0.32 + vis.pulse * 0.34).toFixed(3) + ")");
    hg.addColorStop(1, "rgba(255,46,136,0)");
    ctx.strokeStyle = hg;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, gy); ctx.lineTo(W, gy);
    ctx.stroke();

    ctx.strokeStyle = "rgba(0,229,255," + gridA.toFixed(3) + ")";
    ctx.lineWidth = 1;
    const vpx = W / 2, vpy = gy - 26;
    ctx.beginPath();
    for (let i = -6; i <= 6; i++){
      ctx.moveTo(vpx + i * 6, vpy);
      ctx.lineTo(W / 2 + i * (W * 0.16), H);
    }
    ctx.stroke();

    const u0 = (G.t * (0.10 + vis.bassEnergy * 0.34 + vis.pulse * 0.12)) % 1;
    ctx.beginPath();
    for (let k = 0; k < 9; k++){
      const u = (k + u0) / 9;
      const y = gy + (H - gy) * Math.pow(u, 2.35);
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.strokeStyle = "rgba(0,229,255," + (gridA * 0.85).toFixed(3) + ")";
    ctx.stroke();

    /* --- 비트 맥박 링 --- */
    if (vis.pulse > 0.02){
      const r = 120 + (1 - vis.pulse) * 250;
      ctx.strokeStyle = "rgba(0,229,255," + (vis.pulse * 0.16).toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, gy, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,46,136," + (vis.pulse * 0.1).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(W / 2, gy, r * 0.72, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function drawEqualizer(vis){
    const n = 20;
    const bw = W / n;
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++){
      const band = vis.bands[Math.min(15, Math.floor(i * 16 / n))];
      const mirror = 1 - Math.abs((i + 0.5) / n - 0.5) * 0.75;
      const h = 4 + band * 48 * (0.6 + 0.4 * vis.pulse) * mirror;
      const x = i * bw + 1.5;
      const w = bw - 3;
      const t = i / (n - 1);
      const col = t < 0.5
        ? mixRgb(0, 229, 255, 122, 92, 255, t * 2)
        : mixRgb(122, 92, 255, 255, 46, 136, (t - 0.5) * 2);
      ctx.fillStyle = "rgba(" + col + ",0.16)";
      ctx.fillRect(x - 1.5, H - h - 3, w + 3, h + 3);
      ctx.fillStyle = "rgba(" + col + "," + (0.55 + vis.pulse * 0.3).toFixed(3) + ")";
      ctx.fillRect(x, H - h, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.fillRect(x, H - h, w, Math.max(1.5, h * 0.14));
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function drawPowerups(vis){
    for (let i = 0; i < G.powerups.length; i++){
      const u = G.powerups[i];
      const spec = POWERUPS[u.kind];
      const yy = u.y + Math.sin(u.t * 5 + u.phase) * 3;
      ctx.save();
      ctx.translate(u.x, yy);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.6 + vis.pulse * 0.3;
      ctx.drawImage(glowCanvas(spec.color), -34, -34, 68, 68);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.rotate(u.t * 1.4);
      const R = 16;
      ctx.beginPath();
      for (let k = 0; k < 6; k++){
        const a = (k / 6) * TAU;
        const px = Math.cos(a) * R, py = Math.sin(a) * R;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(8,11,28,0.88)";
      ctx.fill();
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.rotate(-u.t * 1.4);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 13px ui-monospace, 'Liberation Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(spec.label, 0, 1);
      ctx.restore();
    }
  }

  function drawEnemies(vis){
    for (let i = 0; i < G.enemies.length; i++){
      const e = G.enemies[i];
      if (e.dead) continue;
      const img = sprites[e.sprite];
      /* 오라 */
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.26 + vis.pulse * 0.26;
      const gs = e.size * 1.9;
      ctx.drawImage(glowCanvas(e.color), e.x - gs / 2, e.y - gs / 2, gs, gs);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle || 0);
      if (img){
        ctx.drawImage(img, -e.size / 2, -e.size / 2, e.size, e.size);
      } else {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.moveTo(0, e.size * 0.4); ctx.lineTo(-e.size * 0.35, -e.size * 0.3); ctx.lineTo(e.size * 0.35, -e.size * 0.3);
        ctx.closePath(); ctx.fill();
      }
      if (e.kind === "elite"){
        ctx.strokeStyle = "rgba(255,212,71," + (0.5 + vis.pulse * 0.35).toFixed(3) + ")";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.size * 0.47, 0, TAU);
        ctx.stroke();
      }
      if (e.hitFlash > 0.02 && img){
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(1, e.hitFlash * 0.9);
        ctx.drawImage(img, -e.size / 2, -e.size / 2, e.size, e.size);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.restore();

      if (e.muzzle > 0){
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.min(1, e.muzzle * 12);
        ctx.drawImage(glowCanvas(e.color), e.x - 15, e.y + 6, 30, 30);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }
  }

  function drawBoss(vis){
    const b = G.boss;
    if (!b) return;
    const img = sprites.boss_core;
    const type = b.type;
    const auraCol = b.dying ? COLORS.gold : (b.overdrive ? COLORS.gold : type.aura);
    const coreCol = b.overdrive ? COLORS.gold : type.core;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.5 + vis.pulse * 0.3;
    const gs = 310 + vis.pulse * 34;
    ctx.drawImage(glowCanvas(auraCol), -gs / 2, -gs / 2, gs, gs);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.rotate(G.t * 0.14);
    const sz = 204;
    if (img){
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    } else {
      ctx.fillStyle = type.main;
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.42, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (img && (b.overdrive || b.hitFlash > 0.02)){
      /* 골드 폭주 모드 / 피격 플래시 (가산 합성) */
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = b.hitFlash > 0.02 ? Math.min(1, b.hitFlash * 0.9) : (0.28 + 0.14 * Math.sin(G.t * 12));
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();

    /* 약점 코어 글로우 (보스별 색) */
    if (!b.dying){
      ctx.globalCompositeOperation = "lighter";
      const pulse = 0.8 + 0.2 * Math.sin(G.t * 6) + vis.pulse * 0.2;
      const cg = 84 * pulse;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(glowCanvas(coreCol), b.x - cg / 2, b.y - cg / 2, cg, cg);
      ctx.globalAlpha = 1;
      const rgb = hexToRgb(coreCol);
      ctx.strokeStyle = "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + (0.65 + 0.35 * vis.pulse).toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.coreR, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
    }

    /* PRISM HYDRA: 3개 머리 오브 */
    if (type.key === "hydra" && !b.dying){
      const cols = [COLORS.cyan, COLORS.magenta, COLORS.cyan];
      for (let i = 0; i < 3; i++){
        const hx = b.x + (i - 1) * 62;
        const hy = b.y - 46 + Math.sin(G.t * 3 + i * 2) * 5;
        const g2 = 34 + vis.pulse * 8;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.8;
        ctx.drawImage(glowCanvas(cols[i]), hx - g2 / 2, hy - g2 / 2, g2, g2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    }
  }

  function drawEnemyBeams(vis){
    if (!G.beams.length) return;
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.beams.length; i++){
      const bm = G.beams[i];
      if (bm.delay > 0) continue;
      const rgb = hexToRgb(bm.color);
      const rgbStr = rgb[0] + "," + rgb[1] + "," + rgb[2];
      if (bm.warnT > 0){
        /* 2비트 경고선 */
        const blink = 0.55 + 0.45 * Math.abs(Math.sin(G.t * 18));
        ctx.globalAlpha = 0.12 * blink;
        ctx.fillStyle = bm.color;
        ctx.fillRect(bm.x - bm.w / 2, 0, bm.w, H);
        ctx.globalAlpha = 0.85 * blink;
        ctx.strokeStyle = "rgba(" + rgbStr + ",1)";
        ctx.lineWidth = 2;
        ctx.setLineDash([9, 8]);
        ctx.beginPath();
        ctx.moveTo(bm.x - bm.w / 2, 0); ctx.lineTo(bm.x - bm.w / 2, H);
        ctx.moveTo(bm.x + bm.w / 2, 0); ctx.lineTo(bm.x + bm.w / 2, H);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.9;
        ctx.font = "12px ui-monospace, 'Liberation Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = bm.color;
        ctx.fillText("! " + (bm.warnT < 0.35 ? "FIRE" : "WARN") + " !", bm.x, H * 0.50);
      } else if (bm.fireT > 0){
        const k = clamp(bm.fireT / Math.max(0.01, bm.totalFire), 0, 1);
        const edge = 0.35 + 0.65 * k;
        const grd = ctx.createLinearGradient(bm.x - bm.w / 2, 0, bm.x + bm.w / 2, 0);
        grd.addColorStop(0, "rgba(" + rgbStr + ",0)");
        grd.addColorStop(0.25, "rgba(" + rgbStr + "," + (0.55 * edge).toFixed(3) + ")");
        grd.addColorStop(0.5, "rgba(" + rgbStr + "," + (0.95 * edge).toFixed(3) + ")");
        grd.addColorStop(0.75, "rgba(" + rgbStr + "," + (0.55 * edge).toFixed(3) + ")");
        grd.addColorStop(1, "rgba(" + rgbStr + ",0)");
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = grd;
        ctx.fillRect(bm.x - bm.w / 2, 0, bm.w, H);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(bm.x - bm.w * 0.13, 0, bm.w * 0.26, H);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = bm.color;
        ctx.fillRect(bm.x - bm.w * 0.3, 0, bm.w * 0.6, H);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawPlayerBullets(vis){
    ctx.globalCompositeOperation = "lighter";
    const glowMain = glowCanvas(G.feverActive ? COLORS.gold : COLORS.cyan);
    const trail = currentTrail(); /* v2: 확정 부품으로 해금한 탄 궤적 외형 */
    for (let i = 0; i < G.pBullets.length; i++){
      const b = G.pBullets[i];
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = G.feverActive ? "#FFD447" : "#00E5FF";
      ctx.fillRect(b.x - 1.5, b.y - 4, 3, 28);
      if (trail){
        /* 탄 궤적 외형: 색상별 듀얼 스트리크 */
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = trail.color;
        ctx.fillRect(b.x - 3.5, b.y + 2, 1.6, 34);
        ctx.fillRect(b.x + 1.9, b.y + 2, 1.6, 34);
        if (trail.key === "prism"){
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = "#7A5CFF";
          ctx.fillRect(b.x - 1, b.y + 8, 2, 24);
        }
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(glowMain, b.x - 15, b.y - 16, 30, 30);
      if (trail && trail.key === "gold"){
        ctx.globalAlpha = 0.45;
        ctx.drawImage(glowCanvas(COLORS.gold), b.x - 12, b.y - 4, 24, 34);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(b.x - 2, b.y - 13, 4, 21, 2);
      ctx.fill();
      ctx.fillStyle = G.feverActive ? "#FFD447" : "#7DF3FF";
      ctx.beginPath();
      ctx.roundRect(b.x - 1, b.y - 12, 2, 11, 1);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawEnemyBullets(vis){
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.eBullets.length; i++){
      const b = G.eBullets[i];
      const gs = b.r * 6.4;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(glowCanvas(b.color), b.x - gs / 2, b.y - gs / 2, gs, gs);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.95, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(1.2, b.r * 0.45), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawMissiles(vis){
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.missiles.length; i++){
      const m = G.missiles[i];
      const ang = Math.atan2(m.vy, m.vx);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(glowCanvas(COLORS.magenta), m.x - 18, m.y - 18, 36, 36);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(m.x - Math.cos(ang) * 12, m.y - Math.sin(ang) * 12);
      ctx.lineTo(m.x + Math.cos(ang) * 6, m.y + Math.sin(ang) * 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawPlayer(vis){
    const p = G.player;
    if (p.dead) return;
    const img = sprites.player_ship;

    ctx.save();
    ctx.translate(p.x, p.y);
    /* 엔진 부스터 불꽃 */
    ctx.globalCompositeOperation = "lighter";
    const fl = 48 + vis.bassEnergy * 28 + vis.pulse * 26;
    ctx.globalAlpha = 0.72;
    ctx.drawImage(glowCanvas(COLORS.orange), -fl / 2, 8, fl, fl * 1.18);
    ctx.globalAlpha = 0.45 + vis.pulse * 0.3;
    ctx.drawImage(glowCanvas(COLORS.cyan), -fl * 0.32, 14, fl * 0.64, fl * 0.8);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    if (p.invuln > 0 && Math.floor(G.t * 22) % 2 === 0) ctx.globalAlpha = 0.42;
    ctx.rotate(p.tilt || 0);
    const sz = 64;
    if (img){
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      if (G.feverActive){
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.5 + 0.25 * Math.sin(G.t * 14);
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
    } else {
      ctx.fillStyle = COLORS.cyan;
      ctx.beginPath();
      ctx.moveTo(0, -28); ctx.lineTo(-22, 22); ctx.lineTo(22, 22);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    /* 머즐 플래시 */
    if (p.muzzleT > 0){
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(1, p.muzzleT * 14);
      const ms = 40 + Math.random() * 10;
      ctx.drawImage(glowCanvas(G.feverActive ? COLORS.gold : COLORS.cyan), p.x - ms * 0.8, p.y - 36 - ms * 0.8, ms * 1.6, ms * 1.6);
      ctx.drawImage(glowCanvas("#FFFFFF"), p.x - ms / 2, p.y - 36 - ms / 2, ms, ms);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    /* 쉴드 버블 / 부활 무적 링 */
    if (p.tempShield > 0 || (p.invuln > 0.05 && p.invuln < 2.4)){
      ctx.globalCompositeOperation = "lighter";
      if (p.tempShield > 0){
        ctx.globalAlpha = 0.32;
        ctx.drawImage(glowCanvas(COLORS.gold), p.x - 58, p.y - 58, 116, 116);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(255,212,71," + (0.55 + vis.pulse * 0.35).toFixed(3) + ")";
      } else {
        ctx.strokeStyle = "rgba(0,229,255,0.3)";
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 40 + vis.pulse * 4, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  function drawLasers(){
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.lasers.length; i++){
      const l = G.lasers[i];
      const k = Math.max(0, l.life / l.maxLife);
      const x2 = l.x + Math.cos(l.ang) * l.len;
      const y2 = l.y + Math.sin(l.ang) * l.len;
      ctx.globalAlpha = k * 0.36;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.w * k;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = k * 0.92;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = Math.max(1, l.w * k * 0.28);
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawParticles(vis){
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.particles.length; i++){
      const pt = G.particles[i];
      const k = Math.max(0, pt.life / pt.maxLife);
      const gs = pt.size * 4.4;
      ctx.globalAlpha = Math.min(1, k * 1.15);
      ctx.drawImage(glowCanvas(pt.color), pt.x - gs / 2, pt.y - gs / 2, gs, gs);
      ctx.globalAlpha = Math.min(1, k * 1.5) * 0.88;
      ctx.fillStyle = "#FFFFFF";
      const s = Math.max(1, pt.size * k);
      ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawRings(){
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < G.rings.length; i++){
      const r = G.rings[i];
      const k = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = k * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(0.8, r.width * k);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function drawFloaters(){
    ctx.globalCompositeOperation = "source-over";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < G.floaters.length; i++){
      const f = G.floaters[i];
      const k = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.font = f.size + "px Jua, JuaLocal, 'Noto Sans KR', sans-serif";
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillText(f.text, f.x + 1, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawCombo(vis){
    if (G.combo < 2 || G.comboTimer <= 0 || G.phase === "dying" || G.phase === "clear") return;
    const pop = 1 + Math.max(0, G.comboPop) * 1.4;
    const col = (G.combo >= 20 || G.feverActive) ? COLORS.gold : COLORS.cyan;
    ctx.save();
    ctx.translate(W / 2, 166);
    ctx.scale(pop, pop);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "10px ui-monospace, 'Liberation Mono', monospace";
    ctx.fillStyle = "rgba(234,246,255,0.75)";
    ctx.fillText("C O M B O", 0, -21);
    ctx.font = "36px Jua, JuaLocal, 'Noto Sans KR', sans-serif";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillText("x" + G.combo, 1.5, 5);
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.fillText("x" + G.combo, 0, 3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(-28, 26, 56, 3);
    ctx.fillStyle = col;
    ctx.fillRect(-28, 26, 56 * clamp(G.comboTimer / 2.8, 0, 1), 3);
    ctx.restore();
  }

  function drawBossBar(vis){
    const b = G.boss;
    if (!b) return;
    const bx = 20, bw = W - 40, by = 96, bh = 10;
    const rgb = hexToRgb(b.type.main);
    ctx.textBaseline = "alphabetic";
    ctx.font = "bold 9.5px ui-monospace, 'Liberation Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = b.overdrive ? COLORS.gold : b.type.core;
    ctx.fillText("BOSS // " + b.type.name + " · ♪ " + ((AUDIO.TRACK_NAMES && AUDIO.TRACK_NAMES.boss) || "BREAK THE GRID") + (b.overdrive ? " · OVERDRIVE" : ""), bx, by - 6);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(234,246,255,0.86)";
    ctx.fillText(Math.ceil(Math.max(0, b.hp) / b.maxHp * 100) + "%", bx + bw, by - 6);
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    const w = Math.max(0, bw * (b.hp / b.maxHp));
    if (w > 0.5){
      const grd = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      if (b.overdrive){
        grd.addColorStop(0, "#FFD447");
        grd.addColorStop(0.6, "#FF6A00");
        grd.addColorStop(1, "#FFD447");
      } else {
        grd.addColorStop(0, "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")");
        grd.addColorStop(0.55, b.type.core);
        grd.addColorStop(1, b.type.main);
      }
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, bh, 5);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.stroke();
    ctx.textAlign = "left";
  }

  function drawBanner(vis){
    const b = G.banner;
    if (!b) return;
    const k = clamp(b.t / b.dur, 0, 1);
    let a = 1;
    if (k < 0.12) a = k / 0.12;
    if (k > 0.8) a = (1 - k) / 0.2;
    const pop = 1 + Math.pow(1 - Math.min(1, k / 0.16), 3) * 0.4;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.translate(W / 2, H * 0.36);
    ctx.scale(pop, pop);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "44px Jua, JuaLocal, 'Noto Sans KR', sans-serif";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(4,6,16,0.72)";
    ctx.strokeText(b.text, 0, 0);
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 20;
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, 0, 0);
    ctx.shadowBlur = 0;
    if (b.sub){
      const lines = String(b.sub).split("\n");
      ctx.font = "600 12.5px 'Noto Sans KR', system-ui, sans-serif";
      ctx.fillStyle = "rgba(234,246,255,0.94)";
      for (let i = 0; i < lines.length; i++){
        ctx.fillText(lines[i], 0, 38 + i * 19);
      }
    }
    if (b.quote){
      /* v2: 한국어 멘트(보스 등장/피버) — 배너 하단 강조 */
      const qy = 40 + (b.sub ? String(b.sub).split("\n").length * 19 : 0) + 12;
      ctx.font = "19px Jua, JuaLocal, 'Noto Sans KR', sans-serif";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(4,6,16,0.78)";
      ctx.strokeText(b.quote, 0, qy);
      ctx.fillStyle = "#FFE79A";
      ctx.shadowColor = "rgba(255,106,0,0.85)";
      ctx.shadowBlur = 12;
      ctx.fillText(b.quote, 0, qy);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* v2: 수축 박자 링 — 링이 목표 원에 겹칠 때 탭하면 BEAT PERFECT */
  function drawBeatRing(vis){
    const p = G.player;
    if (p.dead) return;
    if (G.phase !== "combat" && G.phase !== "boss" && G.phase !== "bossWarn" && G.phase !== "clear") return;
    const bp = vis.beatPhase; /* 0 = 비트 순간 */
    const R_TARGET = 30;
    const R_MAX = 72;
    const r = R_TARGET + (1 - bp) * (R_MAX - R_TARGET);
    const near = Math.min(bp, 1 - bp) <= BEAT_WINDOW;
    const col = G.feverActive ? COLORS.gold : COLORS.cyan;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    /* 목표 링(고정) */
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, R_TARGET, 0, TAU); ctx.stroke();
    /* 수축 비트 링 */
    ctx.globalAlpha = near ? 0.95 : (0.34 + vis.pulse * 0.3);
    ctx.lineWidth = near ? 3.2 : 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
    /* 타격 성공 플래시 */
    if (G.beatFlash > 0.01){
      ctx.globalAlpha = G.beatFlash * 0.8;
      ctx.strokeStyle = G.lastBeatPerfect ? COLORS.gold : COLORS.cyan;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, R_TARGET + (1 - G.beatFlash) * 26, 0, TAU); ctx.stroke();
    }
    /* 첫 8초 박자 탭 유도 */
    const runT = (nowMs() - G.run.startedAt) / 1000;
    if (runT < 8 && near){
      ctx.globalAlpha = 0.95;
      ctx.font = "15px Jua, JuaLocal, 'Noto Sans KR', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFF1B8";
      ctx.fillText("탭!", p.x, p.y - R_TARGET - 16);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function render(vis){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    if (!bgGrad) makeBgGrad();
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (G.feverActive){
      ctx.fillStyle = "rgba(255,170,0," + (0.05 + 0.035 * Math.sin(G.t * 10)).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }

    let sx = 0, sy = 0;
    if (G.trauma > 0.001){
      const m = G.trauma * G.trauma * 16;
      sx = (Math.random() * 2 - 1) * m;
      sy = (Math.random() * 2 - 1) * m;
    }

    ctx.save();
    ctx.translate(sx, sy);
    drawBackground(vis);
    drawEqualizer(vis);

    if (G.inPlayfield){
      drawPowerups(vis);
      drawEnemies(vis);
      drawBoss(vis);
      drawPlayerBullets(vis);
      drawEnemyBullets(vis);
      drawEnemyBeams(vis);
      drawMissiles(vis);
      drawPlayer(vis);
      drawBeatRing(vis);
      drawLasers();
      drawParticles(vis);
      drawRings();
      drawFloaters();
      drawCombo(vis);
      drawBossBar(vis);
      drawBanner(vis);
    }
    ctx.restore();

    if (G.flash > 0.001){
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(" + G.flashColor[0] + "," + G.flashColor[1] + "," + G.flashColor[2] + "," + Math.min(0.85, G.flash).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------
     메인 루프
     ------------------------------------------------------------ */
  let lastTs = 0;
  function frame(ts){
    if (!lastTs) lastTs = ts;
    let rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (rawDt > 0.05) rawDt = 0.05;
    if (rawDt < 0) rawDt = 0;
    if (rawDt > 0){
      G.fpsSmooth = G.fpsSmooth * 0.92 + (1 / rawDt) * 0.08;
    }
    G.t += rawDt;

    AUDIO.update(rawDt);
    const vis = AUDIO.getVisual();

    if (screen === "playing"){
      if (G.hitstop > 0){
        G.hitstop -= rawDt;
      } else {
        let sc = 1;
        if (G.slowmo > 0){ G.slowmo = Math.max(0, G.slowmo - rawDt); sc = 0.42; }
        updateGame(rawDt * sc, vis);
      }
      G.flash = Math.max(0, G.flash - rawDt * 2.7);
      G.trauma = Math.max(0, G.trauma - rawDt * 1.7);
    } else {
      G.flash = Math.max(0, G.flash - rawDt * 2.7);
      G.trauma = Math.max(0, G.trauma - rawDt * 1.7);
      if (screen !== "paused"){
        updateStars(rawDt, vis);
      }
    }

    render(vis);
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------
     입력
     ------------------------------------------------------------ */
  function onPlayPointerDown(e){
    if (screen !== "playing") return;
    AUDIO.unlock();
    const now = nowMs();
    const x = e.clientX, y = e.clientY;
    /* v2: 단일 탭 = 박자 타격 (수축 링이 겹칠 때) */
    registerBeatTap(x, y);
    /* 더블탭 → NOVA / FEVER (입력 쿨다운 0.45s) */
    if (now - lastTap.t < 280 && now - lastTap.t > 15 && Math.hypot(x - lastTap.x, y - lastTap.y) < 44){
      if (now >= inputCooldownUntil) triggerSpecial();
      lastTap.t = 0;
    } else {
      lastTap.t = now;
      lastTap.x = x;
      lastTap.y = y;
    }
    drag.active = true;
    drag.id = e.pointerId;
    const p = G.player;
    if (!p.dead) p.tx = clamp(x, 26, W - 26);
    try{ el.playLayer.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  }
  function onPointerMove(e){
    if (!drag.active || e.pointerId !== drag.id) return;
    if (screen !== "playing") return;
    const p = G.player;
    if (!p.dead) p.tx = clamp(e.clientX, 26, W - 26);
  }
  function onPointerUp(e){
    if (e.pointerId === drag.id){
      drag.active = false;
      drag.id = null;
    }
  }

  function toggleMute(){
    AUDIO.unlock();
    save.settings.muted = !save.settings.muted;
    AUDIO.setMuted(save.settings.muted);
    if (save.settings.bgmOn !== undefined) AUDIO.setBgmOn(save.settings.bgmOn);
    persist();
    updateMuteBtn();
    AUDIO.sfx.ui();
  }

  function bindUI(){
    el.btnStart.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      startRun();
    });
    el.btnShop.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      AUDIO.unlock();
      openShop("home");
    });
    el.btnBgm.addEventListener("click", function(){
      AUDIO.unlock();
      save.settings.bgmOn = !save.settings.bgmOn;
      if (save.settings.muted){ save.settings.muted = false; AUDIO.setMuted(false); }
      AUDIO.setBgmOn(save.settings.bgmOn);
      AUDIO.setVolume(save.settings.volume);
      persist();
      updateHomeUI();
      AUDIO.sfx.ui();
    });
    el.volRange.addEventListener("input", function(){
      const v = clamp(Number(el.volRange.value) / 100, 0, 1);
      save.settings.volume = v;
      if (save.settings.muted && v > 0){ save.settings.muted = false; AUDIO.setMuted(false); }
      AUDIO.unlock();
      AUDIO.setVolume(v);
      AUDIO.setBgmOn(save.settings.bgmOn);
      el.volVal.textContent = Math.round(v * 100) + "%";
      updateMuteBtn();
      persist();
    });
    el.btnMute.addEventListener("click", toggleMute);
    el.btnPause.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      pauseGame();
    });
    el.btnSpecial.addEventListener("pointerdown", function(e){
      e.preventDefault();
      e.stopPropagation();
      triggerSpecial();
    });
    el.btnResume.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      resumeGame();
    });
    el.btnPauseRestart.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      startRun();
    });
    el.btnPauseHome.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      goHome();
    });
    el.btnShopClose.addEventListener("click", closeShop);
    el.btnShopAd.addEventListener("click", onShopAdClick);
    if (el.btnRemoveAds) el.btnRemoveAds.addEventListener("click", onRemoveAdsClick);
    el.shopRows.addEventListener("click", function(e){
      const btn = e.target && e.target.closest ? e.target.closest("button[data-buy]") : null;
      if (btn) buyUpgrade(btn.getAttribute("data-buy"));
    });
    el.btnRevive.addEventListener("click", onReviveClick);
    el.btnCoin2x.addEventListener("click", onCoin2xClick);
    el.btnOverShop.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      openShop("gameover");
    });
    el.btnRestart.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      startRun();
    });
    el.btnOverHome.addEventListener("click", function(){
      if (nowMs() < uiCooldownUntil) return;
      goHome();
    });
    document.addEventListener("visibilitychange", function(){
      if (document.hidden && screen === "playing") pauseGame();
    });
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", function(){ setTimeout(resize, 120); });
    window.addEventListener("contextmenu", function(e){ e.preventDefault(); });
    window.addEventListener("dblclick", function(e){ e.preventDefault(); });

    el.playLayer.addEventListener("pointerdown", onPlayPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    /* 첫 사용자 제스처에서 오디오 활성화 */
    window.addEventListener("pointerdown", function(){ AUDIO.unlock(); }, { capture: true, passive: true });
    window.addEventListener("keydown", function(e){ AUDIO.unlock(); }, { capture: true });

    window.addEventListener("keydown", function(e){
      if (e.repeat) return;
      if (screen === "playing"){
        const p = G.player;
        if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A"){
          p.tx = clamp(p.tx - 30, 26, W - 26); e.preventDefault();
        } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D"){
          p.tx = clamp(p.tx + 30, 26, W - 26); e.preventDefault();
        } else if (e.key === " " || e.key === "Spacebar"){
          triggerSpecial(); e.preventDefault();
        } else if (e.key === "Escape" || e.key === "p" || e.key === "P"){
          if (nowMs() >= uiCooldownUntil) pauseGame();
        }
      } else if (screen === "paused" && (e.key === "Escape" || e.key === "p" || e.key === "P")){
        if (nowMs() >= uiCooldownUntil) resumeGame();
      } else if (screen === "home" && e.key === "Enter"){
        if (nowMs() >= uiCooldownUntil) startRun();
      }
    });
  }

  /* ------------------------------------------------------------
     초기화
     ------------------------------------------------------------ */
  function initStars(){
    G.stars = [];
    const palette = ["#BFEFFF", "#FFFFFF", "#7DF3FF", "#FF9AC4", "#FFD9A0"];
    for (let i = 0; i < 86; i++){
      const z = Math.pow(Math.random(), 1.4) * 0.92 + 0.12;
      G.stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: z,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  function resize(){
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(320, window.innerWidth || 390);
    H = Math.max(480, window.innerHeight || 844);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    bgGrad = null;
    const p = G.player;
    p.y = H - 158;
    p.x = clamp(p.x, 26, W - 26);
    p.tx = clamp(p.tx, 26, W - 26);
    for (let i = 0; i < G.enemies.length; i++){
      const e = G.enemies[i];
      e.slotX = slotX(e.col);
      e.slotY = slotY(e.row);
      if (e.state === "formation"){ e.x = e.slotX; e.y = e.slotY; }
      else if (e.bez){ e.bez.p1 = [e.slotX, e.slotY]; }
    }
    if (G.stars.length === 0) initStars();
    else {
      for (let i = 0; i < G.stars.length; i++){
        const s = G.stars[i];
        if (s.x > W) s.x = Math.random() * W;
        if (s.y > H) s.y = Math.random() * H;
      }
    }
  }

  function loadSprites(){
    return Promise.all(Object.keys(SPRITE_PATHS).map(function(k){
      return new Promise(function(res){
        const img = new Image();
        img.onload = function(){ sprites[k] = img; res(true); };
        img.onerror = function(){ res(false); };
        img.src = SPRITE_PATHS[k];
      });
    }));
  }

  function getDebug(){
    const p = G.player;
    return {
      screen: screen,
      phase: G.phase,
      wave: G.wave,
      score: G.score,
      combo: G.combo,
      maxCombo: G.maxCombo,
      comboTimer: +G.comboTimer.toFixed(2),
      fever: +G.fever.toFixed(1),
      feverActive: G.feverActive,
      feverT: +G.feverT.toFixed(2),
      hull: p.hull,
      maxHull: p.maxHull,
      shield: p.shield,
      maxShield: p.maxShield,
      firePower: firePower(),
      fireRate: fireRate(),
      tempShield: p.tempShield,
      invuln: +p.invuln.toFixed(2),
      bombs: p.bombs,
      x: +p.x.toFixed(1),
      y: +p.y.toFixed(1),
      dead: p.dead,
      buffTriple: +p.buffTriple.toFixed(1),
      buffHoming: +p.buffHoming.toFixed(1),
      enemies: G.enemies.length,
      enemyList: G.enemies.slice(0, 30).map(function(e){
        return { x: Math.round(e.x), y: Math.round(e.y), r: e.r, kind: e.kind, state: e.state, hp: Math.max(0, Math.round(e.hp)) };
      }),
      powerupList: G.powerups.map(function(u){ return { x: Math.round(u.x), y: Math.round(u.y), kind: u.kind }; }),
      eBullets: G.eBullets.length,
      eBulletList: G.eBullets.slice(0, 80).map(function(b){
        return { x: Math.round(b.x), y: Math.round(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy), r: b.r, homing: !!b.homing };
      }),
      beamList: G.beams.map(function(bm){ return { x: Math.round(bm.x), w: Math.round(bm.w), warnT: +bm.warnT.toFixed(2), fireT: +bm.fireT.toFixed(2), delay: +bm.delay.toFixed(2) }; }),
      pBullets: G.pBullets.length,
      powerups: G.powerups.length,
      particles: G.particles.length,
      rings: G.rings.length,
      lasers: G.lasers.length,
      missiles: G.missiles.length,
      beams: G.beams.length,
      boss: G.boss ? {
        name: G.boss.type.name,
        kr: G.boss.type.kr,
        hp: Math.max(0, Math.round(G.boss.hp)),
        maxHp: G.boss.maxHp,
        tier: G.boss.tier,
        x: +G.boss.x.toFixed(1),
        y: +G.boss.y.toFixed(1),
        dying: G.boss.dying,
        overdrive: !!G.boss.overdrive,
        pattern: G.boss.pattern,
        patternName: G.boss.type.patterns[G.boss.pattern] || "",
        entering: G.boss.enterT < G.boss.enterDur
      } : null,
      run: {
        coins: G.run.coins,
        banked: G.run.banked,
        kills: G.run.kills,
        revived: G.run.revived,
        coin2xUsed: G.run.coin2xUsed,
        grazes: G.run.grazes,
        beatHits: G.run.beatHits,
        perfectWaves: G.run.perfectWaves,
        waveHits: G.run.waveHits,
        feverCount: G.run.feverCount,
        partAwarded: G.run.partAwarded
      },
      save: {
        bestScore: save.bestScore,
        bestWave: save.bestWave,
        coins: save.coins,
        parts: save.parts || 0,
        trail: currentTrail() ? currentTrail().name : "BASE",
        upgrades: Object.assign({}, save.upgrades),
        adFree: save.adFree,
        stats: Object.assign({}, save.stats),
        settings: Object.assign({}, save.settings)
      },
      inputCooldown: Math.max(0, Math.round(inputCooldownUntil - nowMs())),
      uiCooldown: Math.max(0, Math.round(uiCooldownUntil - nowMs())),
      hitstop: +G.hitstop.toFixed(3),
      trauma: +G.trauma.toFixed(2),
      flash: +G.flash.toFixed(2),
      inPlayfield: G.inPlayfield,
      booted: !!G.booted,
      fps: Math.round(G.fpsSmooth),
      w: W, h: H, dpr: DPR,
      spritesLoaded: Object.keys(sprites).length,
      banner: G.banner ? G.banner.text : null,
      bannerQuote: G.banner ? (G.banner.quote || "") : "",
      beatHits: G.beatHits,
      beatBuff: +(p.beatBuff || 0).toFixed(2),
      beatLastPerfect: !!G.lastBeatPerfect,
      feverWarned: !!G.feverWarned,
      quotes: {
        boss: G.lastBossQuote || null,
        fever: G.lastFeverQuote || null,
        over: G.lastOverQuote || null
      }
    };
  }

  function finishBoot(){
    G.booted = true;
    if (window.__N2B) window.__N2B.ready = true;
  }

  function boot(){
    ctx = canvas.getContext("2d");
    cacheEls();
    window.__N2B = {
      ready: false, debug: getDebug, audio: AUDIO, monetization: MONO,
      /* 검증·문서용 밸런스 데이터 (읽기 전용) */
      balance: {
        LEVEL_COSTS: LEVEL_COSTS,
        FIRE_POWER: FIRE_POWER,
        FIRE_RATE: FIRE_RATE,
        SHIELD_HP: SHIELD_HP,
        FEVER_CHARGE: FEVER_CHARGE,
        WAVE_COINS: WAVE_COINS,
        HULL_MAX: HULL_MAX,
        FEVER_DUR: +FEVER_DUR.toFixed(3),
        BOSS_TYPES: BOSS_TYPES,
        QUOTES: QUOTES,
        TRAIL_TIERS: TRAIL_TIERS,
        BEAT_WINDOW: BEAT_WINDOW,
        BEAT_PERFECT_WINDOW: BEAT_PERFECT_WINDOW,
        CROSSFADE_MS: AUDIO.CROSSFADE_MS,
        TRACK_NAMES: AUDIO.TRACK_NAMES
      },
      bossPreview: function(wave){
        const info = bossTypeForWave(wave);
        const t = info.type;
        return {
          wave: wave, name: t.name, kr: t.kr, type: t.type,
          hp: Math.round(t.hp * Math.pow(1.9, info.cycle)), baseHp: t.hp,
          patterns: t.patterns, enterLine: t.enterLine, defeatLine: t.defeatLine
        };
      }
    };
    resize();
    initStars();
    bindUI();
    setScreen("home");
    updateHomeUI();
    updateHUD(true);
    requestAnimationFrame(frame);

    loadSprites().then(function(){
      if (document.fonts && document.fonts.load){
        Promise.all([
          document.fonts.load("20px Jua"),
          document.fonts.load("44px Jua")
        ]).catch(function(){}).then(finishBoot);
      } else {
        finishBoot();
      }
    });
  }

  if (document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
