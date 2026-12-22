"use strict";
/* ============================================================
   눈투나잇 카페 v2.1 — game.js
   방치형 카페 경영 · 12메뉴 / 5직원 / 8인테리어 / 6단골 / 러시아워
   v2.1: 연타 가속(탭 즉시 단축·잔돈 팁) · 자동 서빙 · 연속 제작
         · 고양이 버터/단골 톡톡 보상
   7일 출석 / 오프라인 보상 / 2호점 프레스티지 / localStorage 저장
   ============================================================ */
(function () {
  var D = window.CAFE_DATA;
  var $ = function (id) { return document.getElementById(id); };
  var app, scene, sheet, sheetBody, sheetBackdrop, toastWrap;

  var S = null;               /* 게임 상태 */
  var currentTab = null;
  var lastTick = 0;
  var rushWasActive = false;
  var hiddenAt = 0;
  var bannerQueue = [];
  var bannerBusy = false;
  var lastLineKey = {};
  var ambientNodes = [];
  var lastHud = {};
  var isResetting = false;
  var audio = window.NoonCafeAudio;
  var M = window.NoonCafeMonetization;

  /* ---------- 작은 도우미 ---------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmtNum(n) {
    n = Math.floor(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function fmtCompact(n) {
    n = Math.floor(Number(n) || 0);
    if (Math.abs(n) < 100000) return fmtNum(n);
    if (Math.abs(n) < 100000000) {
      var m = n / 10000;
      return (Math.abs(m) >= 100 ? Math.floor(m).toString() : m.toFixed(1).replace(/\.0$/, "")) + "만";
    }
    return (n / 100000000).toFixed(2).replace(/\.?0+$/, "") + "억";
  }
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60); s = s % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec >= 3600) return Math.floor(sec / 3600) + "시간 " + Math.floor((sec % 3600) / 60) + "분";
    if (sec >= 60) return Math.floor(sec / 60) + "분";
    return sec + "초";
  }
  function kstDateKey(ts) {
    return new Date(ts + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function findMenu(id) { for (var i = 0; i < D.menus.length; i++) if (D.menus[i].id === id) return D.menus[i]; return null; }
  function findStaff(id) { for (var i = 0; i < D.staff.length; i++) if (D.staff[i].id === id) return D.staff[i]; return null; }
  function findInterior(id) { for (var i = 0; i < D.interiors.length; i++) if (D.interiors[i].id === id) return D.interiors[i]; return null; }
  function findCustomer(id) { for (var i = 0; i < D.customers.length; i++) if (D.customers[i].id === id) return D.customers[i]; return null; }
  function findAd(id) { for (var i = 0; i < D.ads.length; i++) if (D.ads[i].id === id) return D.ads[i]; return null; }
  function findProduct(id) { for (var i = 0; i < D.products.length; i++) if (D.products[i].id === id) return D.products[i]; return null; }
  function findPhase(id) { for (var i = 0; i < D.phases.length; i++) if (D.phases[i].id === id) return D.phases[i]; return D.phases[0]; }

  /* ============================================================
     1. 상태 · 저장
     ============================================================ */
  function defaultState() {
    var t = Date.now();
    return {
      v: 2,
      createdAt: t,
      lastSavedAt: t,
      clockBase: t,
      coins: 120,
      xp: 0,
      level: 1,
      menuLevels: { espresso: 1 },
      activeMenuId: "espresso",
      staff: {},
      interiors: {},
      regulars: {},
      regularCooldownUntil: 0,
      activeRegular: null,
      salesTowardRegular: 0,
      attendance: { index: 0, lastClaimDate: "", cycles: 0 },
      comboTrack: { count: 0, expireAt: 0 },
      prod: null,
      rush: { activeUntil: 0, cooldownUntil: 0 },
      ads: { doubleIncomeUntil: 0, cooldowns: {}, usedDate: "", used: {}, removeAds: false, starterPack: false },
      cosmetics: { frameSkin: false, wallpaper: false, secondCafeSign: false },
      prestigeCount: 0,
      archives: [],
      seasonSignatureSold: 0,
      pendingOffline: null,
      stats: { totalEarned: 0, manualSales: 0, staffEarned: 0, tips: 0, rushCount: 0, bestCombo: 0, regularVisits: 0, menusSold: {}, tapBoosts: 0, tapTips: 0, catPats: 0, regularPokes: 0 },
      settings: { bgmEnabled: true, bgmVolume: 0.55, sfxEnabled: true, sfxVolume: 0.6, previewPhase: null, autoBrew: true },
      staffFrac: 0,
      staffBonusFrac: 0,
      catTipReadyAt: 0,
      regularPokeReadyAt: 0,
      tutorialDone: false
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(D.game.saveKey);
      if (!raw) return base;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return base;
      /* 얕은 병합으로 누락 필드 보완 */
      ["v", "createdAt", "lastSavedAt", "clockBase", "coins", "xp", "level", "activeMenuId", "regularCooldownUntil",
        "salesTowardRegular", "prestigeCount", "seasonSignatureSold", "staffFrac", "staffBonusFrac", "tutorialDone", "catTipReadyAt", "regularPokeReadyAt"].forEach(function (k) {
        if (typeof s[k] === typeof base[k]) base[k] = s[k];
      });
      ["menuLevels", "staff", "interiors", "regulars", "attendance", "comboTrack", "rush", "ads", "cosmetics", "stats", "settings"].forEach(function (k) {
        if (s[k] && typeof s[k] === "object") {
          for (var kk in s[k]) base[k][kk] = s[k][kk];
        }
      });
      if (s.activeRegular && s.activeRegular.id) base.activeRegular = s.activeRegular;
      if (s.prod && s.prod.menuId) base.prod = s.prod;
      if (s.pendingOffline && s.pendingOffline.coins > 0) base.pendingOffline = s.pendingOffline;
      if (Array.isArray(s.archives)) base.archives = s.archives;
      /* 안전 보정 */
      base.level = clamp(Math.floor(base.level), 1, 30);
      base.coins = Math.max(0, Math.floor(base.coins));
      base.xp = Math.max(0, Math.floor(base.xp));
      if (base.ads.usedDate !== kstDateKey(Date.now())) { base.ads.usedDate = kstDateKey(Date.now()); base.ads.used = {}; }
      if (!base.menuLevels.espresso) base.menuLevels.espresso = 1;
      if (!findMenu(base.activeMenuId) || !base.menuLevels[base.activeMenuId]) base.activeMenuId = "espresso";
      return base;
    } catch (e) {
      return base;
    }
  }

  function saveNow() {
    if (isResetting) return;
    try {
      S.lastSavedAt = Date.now();
      localStorage.setItem(D.game.saveKey, JSON.stringify(S));
      var st = $("saveStatus");
      if (st) st.textContent = "자동 저장됨 · " + new Date(S.lastSavedAt).toTimeString().slice(0, 5);
    } catch (e) {}
  }
  var saveTimer = 0;
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = 0; saveNow(); }, 400);
  }

  /* ============================================================
     2. 경제 계산 (쳇대리 밸런스 공식)
     ============================================================ */
  function menuLevel(id) { return S.menuLevels[id] || 0; }
  function menuPriceAt(m, lvl) { return Math.floor(m.basePrice * (1 + D.game.menuPriceGrowthPerLevel * (lvl - 1))); }
  function menuPrice(m) { return menuPriceAt(m, Math.max(1, menuLevel(m.id))); }
  function menuUpgradeCost(m, lvl) { return Math.ceil(m.baseUpgradeCost * Math.pow(D.game.menuUpgradeCostGrowth, lvl - 1)); }
  function staffLevel(id) { return S.staff[id] ? S.staff[id].level : 0; }
  function staffCap(st) { return Math.min(D.game.maxStaffLevel, 1 + Math.floor((S.level - st.unlockLevel) / D.game.staffCafeLevelsPerUpgradeUnlock)); }
  function staffNextCapLevel(st, lvl) { return st.unlockLevel + lvl * D.game.staffCafeLevelsPerUpgradeUnlock; }
  function staffEffectValue(st, lvl) {
    if (lvl == null) lvl = staffLevel(st.id);
    if (!lvl) return 0;
    return st.effect.values[lvl - 1];
  }
  function categoryBonus(category) {
    var st = findStaff(category === "dessert" ? "patissier" : "roaster");
    var lvl = staffLevel(st.id);
    if (!lvl) return 0;
    return st.effect.values[lvl - 1] / 100;
  }
  function isPlaced(id) { return !!(S.interiors[id] && S.interiors[id].owned && S.interiors[id].placed); }
  function interiorBonus() {
    var sum = 0;
    D.interiors.forEach(function (it) { if (isPlaced(it.id)) sum += it.bonus; });
    return sum;
  }
  function interiorMultiplier() { return 1 + interiorBonus(); }
  function prestigeMultiplier() { return 1 + Math.min(S.prestigeCount * D.prestige.perBonus, D.prestige.maxBonus); }
  function baristaReduction() {
    var st = findStaff("barista");
    var lvl = staffLevel("barista");
    return lvl ? st.effect.values[lvl - 1] / 100 : 0;
  }
  function productionSeconds(m) { return m.productionSeconds * (1 - baristaReduction()); }
  function manualBaseIncome(m) {
    return Math.floor(menuPrice(m) * (1 + categoryBonus(m.category)) * interiorMultiplier() * prestigeMultiplier());
  }
  function rushActive(t) { return S.rush.activeUntil > (t || Date.now()); }
  function tempMult(t) {
    t = t || Date.now();
    var rush = rushActive(t) ? D.rush.multiplier : 1;
    var ad = S.ads.doubleIncomeUntil > t ? 2 : 1;
    return Math.max(1, rush, ad);
  }
  function staffBaseRate() {
    var sum = 0;
    D.staff.forEach(function (st) { var lvl = staffLevel(st.id); if (lvl) sum += st.income[lvl - 1]; });
    return sum * interiorMultiplier() * prestigeMultiplier();
  }
  function offlineEfficiency() {
    var st = findStaff("manager");
    var lvl = staffLevel("manager");
    var bonus = lvl ? st.effect.values[lvl - 1] / 100 : 0;
    return Math.min(D.game.maxOfflineEfficiency, D.game.baseOfflineEfficiency + bonus);
  }
  function catTipMultiplier() {
    var lvl = staffLevel("cat_mascot");
    return lvl ? findStaff("cat_mascot").effect.values[lvl - 1] : 1;
  }
  function activeMenu() {
    var m = findMenu(S.activeMenuId);
    if (m && menuLevel(m.id) > 0) return m;
    for (var i = 0; i < D.menus.length; i++) if (menuLevel(D.menus[i].id) > 0) { S.activeMenuId = D.menus[i].id; return D.menus[i]; }
    return D.menus[0];
  }
  function syncUnlocks() {
    var newly = [];
    D.menus.forEach(function (m) {
      if (S.level >= m.unlockLevel && !S.menuLevels[m.id]) { S.menuLevels[m.id] = 1; newly.push(m.name); }
    });
    if (!S.menuLevels[S.activeMenuId]) S.activeMenuId = "espresso";
    return newly;
  }

  /* ============================================================
     3. 시간대
     ============================================================ */
  function clockSeconds(t) {
    var s = ((t - S.clockBase) / 1000) % D.cycleSeconds;
    return s < 0 ? s + D.cycleSeconds : s;
  }
  function currentPhase(t) {
    var s = clockSeconds(t || Date.now());
    for (var i = 0; i < D.phases.length; i++) if (s >= D.phases[i].start && s < D.phases[i].end) return D.phases[i];
    return D.phases[0];
  }
  function visualPhase(t) { return S.settings.previewPhase || currentPhase(t).id; }

  function applyPhase(force) {
    var t = Date.now();
    var real = currentPhase(t);
    var vis = visualPhase(t);
    if (force || app.dataset.phase !== vis) {
      app.dataset.phase = vis;
      updatePhaseChip(vis, real);
      spawnAmbient(vis);
      paintCatPosition(vis);
      if (audio) audio.onPhase(real.id);
    }
    return real;
  }
  function updatePhaseChip(vis, real) {
    var ph = findPhase(vis);
    var icon = ph.id === "day" ? "i-sun" : ph.id === "sunset" ? "i-sunset" : "i-moon";
    var ic = $("phaseIcon");
    if (ic && ic.dataset.icon !== icon) {
      ic.dataset.icon = icon;
      ic.innerHTML = '<svg viewBox="0 0 24 24"><use href="#' + icon + '"/></svg>';
    }
    $("phaseName").textContent = ph.name;
    $("phaseMood").textContent = S.settings.previewPhase ? "미리보기" : ph.mood;
    var chip = $("phaseChip");
    if (chip) chip.title = "게임 속 하루는 30분마다 순환해요 · 지금 " + real.name + " (" + ph.mood + ")";
  }
  function paintCatPosition(vis) {
    var cat = $("cat");
    if (!cat) return;
    var onCushion = isPlaced("cat_cushion") && vis === "night";
    cat.classList.toggle("at-cushion", onCushion);
    cat.classList.toggle("at-sill", !onCushion);
  }

  /* ============================================================
     4. 파티클 · 연출
     ============================================================ */
  function sceneSize() {
    var r = scene.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }
  function addFx(cls, x, y, style, inner, life) {
    var fx = $("fxLayer");
    var d = document.createElement("div");
    d.className = cls;
    d.style.left = x + "px";
    d.style.top = y + "px";
    if (style) for (var k in style) d.style.setProperty(k, style[k]);
    if (inner) d.innerHTML = inner;
    fx.appendChild(d);
    d.addEventListener("animationend", function () { if (d.parentNode) d.parentNode.removeChild(d); });
    if (life) setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, life);
    return d;
  }
  function burstCoins(x, y, n) {
    for (var i = 0; i < n; i++) {
      addFx("p-coin", x + (Math.random() * 26 - 13), y + (Math.random() * 10 - 5), {
        "--dx1": (Math.random() * 24 - 12) + "px",
        "--dx": (Math.random() * 60 - 30) + "px",
        "--dy": (-36 - Math.random() * 26) + "px",
        "animation-delay": (i * 45) + "ms"
      }, "", 1700);
    }
  }
  function burstStars(x, y, n) {
    var chars = ["✦", "✧", "✶", "★"];
    for (var i = 0; i < n; i++) {
      addFx("p-star", x + (Math.random() * 120 - 60), y + (Math.random() * 60 - 30), {
        "--dx": (Math.random() * 50 - 25) + "px",
        "--dy": (-22 - Math.random() * 26) + "px",
        "font-size": (10 + Math.random() * 8) + "px",
        "animation-delay": (i * 60) + "ms"
      }, chars[i % chars.length], 1700);
    }
  }
  function burstHearts(x, y, n) {
    for (var i = 0; i < n; i++) {
      addFx("p-heart", x + (Math.random() * 24 - 12), y + (Math.random() * 8 - 4), {
        "--dx1": (Math.random() * 16 - 8) + "px",
        "--dx": (Math.random() * 40 - 20) + "px",
        "--dy": (-40 - Math.random() * 24) + "px",
        "animation-delay": (i * 70) + "ms"
      }, '<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>', 1900);
    }
  }
  function burstSteam(x, y, n) {
    for (var i = 0; i < n; i++) {
      var sz = 14 + Math.random() * 12;
      addFx("p-steam", x + (Math.random() * 18 - 9), y, {
        width: sz + "px", height: sz + "px",
        "--dx": (Math.random() * 22 - 11) + "px",
        "animation-delay": (i * 120) + "ms"
      }, "", 2400);
    }
  }
  function burstSparks() {
    var sz = sceneSize();
    for (var i = 0; i < 10; i++) {
      addFx("p-spark", Math.random() * sz.w, sz.h * (0.3 + Math.random() * 0.6), {
        "--dx": (Math.random() * 30 - 15) + "px",
        "--dy": (-20 - Math.random() * 24) + "px",
        "--dur": (1.6 + Math.random() * 1.4) + "s"
      }, "", 3200);
    }
  }
  function floatText(x, y, text, px) {
    var fl = $("floatLayer");
    var d = document.createElement("div");
    d.className = "float-text";
    d.textContent = text;
    d.style.left = x + "px";
    d.style.top = y + "px";
    d.style.fontSize = (px || 16) + "px";
    fl.appendChild(d);
    d.addEventListener("animationend", function () { if (d.parentNode) d.parentNode.removeChild(d); });
  }
  function clearAmbient() {
    ambientNodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    ambientNodes = [];
    var fx = $("fxLayer");
    if (fx) Array.prototype.slice.call(fx.querySelectorAll("[data-ambient]")).forEach(function (n) { n.parentNode.removeChild(n); });
  }
  function spawnAmbient(phase) {
    clearAmbient();
    var fx = $("fxLayer");
    function add(cls, style) {
      var d = document.createElement("div");
      d.className = cls;
      d.dataset.ambient = "1";
      for (var k in style) d.style.setProperty(k, style[k]);
      fx.appendChild(d);
      ambientNodes.push(d);
    }
    var i, sz;
    if (phase === "day") {
      for (i = 0; i < 8; i++) {
        sz = 2 + Math.random() * 2.5;
        add("p-dust", { left: (8 + Math.random() * 76) + "%", top: (10 + Math.random() * 62) + "%", width: sz + "px", height: sz + "px",
          "--dx": (Math.random() * 30 - 15) + "px", "--dy": (-14 - Math.random() * 18) + "px", "--dur": (6 + Math.random() * 5) + "s", "animation-delay": (-Math.random() * 8) + "s" });
      }
      for (i = 0; i < 2; i++) {
        add("p-leaf", { left: (10 + Math.random() * 26) + "%", top: (8 + Math.random() * 20) + "%", "--dx": (24 + Math.random() * 26) + "px", "--dur": (8 + Math.random() * 4) + "s", "animation-delay": (-Math.random() * 8) + "s" });
      }
    } else if (phase === "sunset") {
      for (i = 0; i < 7; i++) {
        sz = 2 + Math.random() * 2.5;
        add("p-dust", { left: (20 + Math.random() * 68) + "%", top: (10 + Math.random() * 55) + "%", width: sz + "px", height: sz + "px",
          background: "rgba(255,214,140,.9)", boxShadow: "0 0 8px rgba(255,180,90,.9)",
          "--dx": (Math.random() * 26 - 13) + "px", "--dy": (-12 - Math.random() * 16) + "px", "--dur": (6 + Math.random() * 4) + "s", "animation-delay": (-Math.random() * 7) + "s" });
      }
    } else {
      for (i = 0; i < 10; i++) {
        sz = 1.5 + Math.random() * 2;
        add("p-dust", { left: (8 + Math.random() * 80) + "%", top: (8 + Math.random() * 52) + "%", width: sz + "px", height: sz + "px",
          background: "rgba(220,232,255,.9)", boxShadow: "0 0 6px rgba(180,205,255,.8)",
          "--dx": (Math.random() * 16 - 8) + "px", "--dy": (-8 - Math.random() * 12) + "px", "--dur": (7 + Math.random() * 5) + "s", "animation-delay": (-Math.random() * 9) + "s" });
      }
    }
  }

  /* ============================================================
     5. 토스트 · 배너 · 콩돌 대사
     ============================================================ */
  function toast(msg, kind, ms) {
    var d = document.createElement("div");
    d.className = "toast" + (kind ? " " + kind : "");
    d.textContent = msg;
    toastWrap.appendChild(d);
    while (toastWrap.children.length > 3) toastWrap.removeChild(toastWrap.firstChild);
    setTimeout(function () { d.classList.add("out"); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 320); }, ms || 2200);
  }
  function pickLine(poolKey, pool, avoidRepeat) {
    if (!pool || !pool.length) return "";
    var idx = Math.floor(Math.random() * pool.length);
    if (avoidRepeat !== false && pool.length > 1) {
      var prev = lastLineKey[poolKey];
      var guard = 0;
      while (idx === prev && guard < 8) { idx = Math.floor(Math.random() * pool.length); guard++; }
    }
    lastLineKey[poolKey] = idx;
    return pool[idx];
  }
  function queueBanner(title, sub) {
    bannerQueue.push({ title: title, sub: sub });
    if (!bannerBusy) nextBanner();
  }
  function nextBanner() {
    if (!bannerQueue.length) { bannerBusy = false; return; }
    bannerBusy = true;
    var b = bannerQueue.shift();
    var el = $("levelBanner");
    $("lbTitle").textContent = b.title;
    $("lbSub").textContent = b.sub || "";
    el.classList.add("show");
    setTimeout(function () {
      el.classList.remove("show");
      setTimeout(nextBanner, 280);
    }, 2400);
  }

  /* ============================================================
     6. XP · 레벨업
     ============================================================ */
  function addXp(amount) {
    amount = Math.floor(amount);
    if (amount <= 0) return;
    if (S.level >= D.game.maxCafeLevel) { S.xp += amount; return; }
    S.xp += amount;
    while (S.level < D.game.maxCafeLevel && S.xp >= D.levels[S.level].xp) {
      S.level += 1;
      onLevelUp(S.level);
    }
  }
  function onLevelUp(lvl) {
    var newly = syncUnlocks();
    var extra = [];
    D.staff.forEach(function (st) { if (st.unlockLevel === lvl) extra.push(st.role + " " + st.name); });
    D.interiors.forEach(function (it) { if (it.unlockLevel === lvl) extra.push(it.name); });
    D.customers.forEach(function (c) { if (c.minCafeLevel === lvl) extra.push("단골 " + c.name); });
    var names = newly.concat(extra);
    var sub = names.length ? "새로 열림 · " + names.join(" · ") : pickLine("levelUp", D.dialogue.levelUp);
    queueBanner("카페 Lv." + lvl, sub);
    if (audio) audio.playSfx("levelup");
    burstStars(sceneSize().w * 0.5, sceneSize().h * 0.35, 8);
    applyVisuals();
    updateBoard();
    renderAll();
    scheduleSave();
  }
  function levelProgress() {
    if (S.level >= D.game.maxCafeLevel) return { cur: 1, need: 1, pct: 100, text: "MAX Lv.30" };
    var curBase = D.levels[S.level - 1].xp;
    var next = D.levels[S.level].xp;
    var pct = clamp(((S.xp - curBase) / (next - curBase)) * 100, 0, 100);
    return { cur: S.xp - curBase, need: next - curBase, pct: pct, text: fmtCompact(S.xp) + " / " + fmtCompact(next) + " XP", next: next };
  }

  /* ============================================================
     7. 제작 · 판매 · 콤보 · 러시아워
     ============================================================ */
  /* ---------- v2.1 연타 가속 · 자동 서빙 · 연속 제작 ---------- */
  function retrigger(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    var key = "_rt_" + cls;
    if (el[key]) clearTimeout(el[key]);
    el[key] = setTimeout(function () { el.classList.remove(cls); el[key] = 0; }, ms || 260);
  }
  function prodInfo(m) {
    var base = Math.round(productionSeconds(m) * 1000);
    var boost = Math.max(D.game.tapBoostMinMs, Math.round(base * D.game.tapBoostRate));
    return { baseMs: base, boostMs: boost };
  }
  function brewProgressPct(t) {
    var p = S.prod;
    if (!p) return 0;
    var m = findMenu(p.menuId) || activeMenu();
    var total = p.totalMs || prodInfo(m).baseMs;
    if (total <= 0) return 100;
    return clamp(1 - (p.endsAt - t) / total, 0, 1) * 100;
  }
  function autoBrewOn() { return S.settings.autoBrew !== false; }

  function startBrew(t, auto) {
    t = t || Date.now();
    if (S.prod && !S.prod.ready) { if (audio) audio.playSfx("tap"); return; }
    if (S.prod && S.prod.ready) { serveBrew(t); return; }
    var m = activeMenu();
    /* 콤보 유지 창이 지났으면 초기화 */
    if (S.comboTrack.count > 0 && S.comboTrack.expireAt && t > S.comboTrack.expireAt) { S.comboTrack.count = 0; S.comboTrack.expireAt = 0; }
    if (!rushActive(t) && S.rush.cooldownUntil > t) { S.comboTrack.count = 0; S.comboTrack.expireAt = 0; }
    var info = prodInfo(m);
    S.prod = { menuId: m.id, startedAt: t, endsAt: t + info.baseMs, totalMs: info.baseMs, ready: false, collectDeadline: 0, boosts: 0 };
    if (audio) audio.playSfx("start", auto ? 0.65 : 1);
    var sz = sceneSize();
    burstSteam(sz.w * 0.42, sz.h * 0.62, auto ? 2 : 3);
    renderAction();
    scheduleSave();
  }

  /* 제작 중 탭: 진행 시간 즉시 단축 + 잔돈/스팀 팁 + 바운스 + 짧은 SFX */
  function boostBrew(t, sx, sy) {
    t = t || Date.now();
    var p = S.prod;
    if (!p || p.ready) return false;
    var m = findMenu(p.menuId) || activeMenu();
    var info = prodInfo(m);
    var total = p.totalMs || info.baseMs;
    var boost = Math.max(D.game.tapBoostMinMs, Math.round(total * D.game.tapBoostRate));
    var remaining = p.endsAt - t;
    var finished = remaining <= boost;
    p.endsAt = finished ? t : p.endsAt - boost;
    p.boosts = (p.boosts || 0) + 1;

    /* 즉석 잔돈/스팀 팁: +1 ~ max(1, floor(판매가×4%)) */
    var maxTip = Math.max(1, Math.floor(menuPrice(m) * D.game.tapTipRate));
    var tip = 1 + Math.floor(Math.random() * maxTip);
    S.coins += tip;
    S.stats.totalEarned += tip;
    S.stats.tapTips += tip;
    S.stats.tapBoosts += 1;

    /* 파티클 · 바운스 · 짧은 SFX */
    var sz = sceneSize();
    var x = (typeof sx === "number") ? clamp(sx, 16, sz.w - 16) : sz.w * 0.42;
    var y = (typeof sy === "number") ? clamp(sy, 24, sz.h - 12) : sz.h * 0.70;
    floatText(x - 12, y - 18, "+" + tip, 14);
    burstSteam(x, y, 2);
    burstCoins(x + 16, y, 1);
    retrigger($("brewBtn"), "boost-pop", 230);
    retrigger($("barista"), "boost-pop", 250);
    retrigger(scene.querySelector(".machine"), "boost-pop", 250);
    if (audio) audio.playSfx("boost");
    updateHUD();
    if (finished) { serveBrew(t); return true; }
    renderAction();
    scheduleSave();
    return true;
  }

  /* 큰 버튼 · 씬 어디를 탭했을 때의 공통 동작: 시작 → 연타 가속 → 즉시 서빙 */
  function primaryTap(sx, sy) {
    var t = Date.now();
    if (S.prod && S.prod.ready) { serveBrew(t); return; }
    if (!S.prod) { startBrew(t); return; }
    boostBrew(t, sx, sy);
  }

  /* 진행률 100% → 별도 수령 클릭 없이 즉시 서빙, 연속 제작 ON이면 다음 잔 바로 시작 */
  function serveBrew(t) {
    t = t || Date.now();
    var p = S.prod;
    if (!p) return;
    var m = findMenu(p.menuId) || activeMenu();
    S.prod = null;
    var base = manualBaseIncome(m);
    var mult = tempMult(t);
    var final = Math.floor(base * mult);
    S.coins += final;
    S.stats.totalEarned += final;
    S.stats.manualSales += 1;
    S.stats.menusSold[m.id] = (S.stats.menusSold[m.id] || 0) + 1;
    if (m.id === "season_signature") S.seasonSignatureSold += 1;
    addXp(base);

    /* 콤보: 완성 즉시 서빙 기준, 5초 안에 다음 잔이 완성되면 연속 */
    if (!rushActive(t) && S.rush.cooldownUntil > t) {
      S.comboTrack.count = 0; S.comboTrack.expireAt = 0;
    } else if (!rushActive(t)) {
      if (S.comboTrack.count > 0 && S.comboTrack.expireAt && t > S.comboTrack.expireAt) S.comboTrack.count = 0;
      S.comboTrack.count += 1;
      S.comboTrack.expireAt = t + D.rush.collectionWindowSeconds * 1000;
      if (S.comboTrack.count > S.stats.bestCombo) S.stats.bestCombo = S.comboTrack.count;
      if (S.comboTrack.count >= D.rush.requiredCombo) triggerRush(t, "combo");
    }

    /* 단골 팁 */
    var tip = 0;
    if (S.activeRegular && !S.activeRegular.tipGiven) {
      var c = findCustomer(S.activeRegular.id);
      if (c && c.preferredMenuId === m.id) {
        tip = Math.floor(base * D.game.baseTipRate * c.tipMultiplier * catTipMultiplier());
        S.activeRegular.tipGiven = true;
        S.coins += tip;
        S.stats.totalEarned += tip;
        S.stats.tips += tip;
        addXp(tip);
      }
    }

    S.tutorialDone = true;

    /* 단골 방문 판정 (수동 판매 5회마다) */
    S.salesTowardRegular += 1;
    if (S.salesTowardRegular >= D.regularRules.salesPerVisitCheck) {
      S.salesTowardRegular = 0;
      tryRegularVisit(t);
    }

    /* 연출 */
    var sz = sceneSize();
    floatText(sz.w * 0.42, sz.h * 0.56, "+" + fmtNum(final), 18);
    burstCoins(sz.w * 0.42, sz.h * 0.58, rushActive(t) || mult > 1 ? 6 : 3);
    if (tip > 0) {
      floatText(sz.w * 0.42, sz.h * 0.5, "팁 +" + fmtNum(tip), 14);
      burstHearts(sz.w * 0.66, sz.h * 0.52, 4);
      if (audio) { audio.playSfx("sale"); audio.playSfx("tip"); }
    } else if (audio) audio.playSfx("sale");
    if (rushActive(t)) burstStars(sz.w * 0.5, sz.h * 0.4, 4);

    /* 연속 제작: 완성 즉시 다음 잔을 바로 시작 (빈 시간 0) */
    if (autoBrewOn()) startBrew(t, true);
    renderAll();
    scheduleSave();
  }

  /* 구버전 호환: ready 상태를 직접 수령할 때 */
  function collectBrew() { serveBrew(Date.now()); }

  /* ---------- 고양이 버터 · 단골손님 톡톡 보상 ---------- */
  function patCat(t) {
    t = t || Date.now();
    var el = $("cat");
    retrigger(el, "pat-pop", 330);
    var r = el.getBoundingClientRect(), sr = scene.getBoundingClientRect();
    var cx = r.left + r.width / 2 - sr.left, cy = r.top + r.height / 2 - sr.top;
    if (t < (S.catTipReadyAt || 0)) {
      if (audio) audio.playSfx("tap");
      if (t - (patCat.lastHint || 0) > 1500) { patCat.lastHint = t; floatText(cx, cy - 14, "곧 또!", 10); }
      return false;
    }
    var m = activeMenu();
    var tip = Math.max(2, Math.floor(menuPrice(m) * D.game.catTipRate));
    S.coins += tip;
    S.stats.totalEarned += tip;
    S.stats.catPats += 1;
    S.catTipReadyAt = t + D.game.catTipCooldownSeconds * 1000;
    burstHearts(cx, cy - 8, 5);
    floatText(cx, cy - 22, "냥! +" + fmtNum(tip), 13);
    if (audio) audio.playSfx("meow");
    renderAll();
    scheduleSave();
    return true;
  }
  function pokeRegular(t) {
    t = t || Date.now();
    if (!S.activeRegular) return false;
    var el = $("regular"), bub = $("bubble");
    retrigger(el, "pat-pop", 330);
    var r = el.getBoundingClientRect(), sr = scene.getBoundingClientRect();
    var cx = r.left + r.width / 2 - sr.left, cy = r.top + r.height / 2 - sr.top;
    if (t < (S.regularPokeReadyAt || 0)) {
      if (audio) audio.playSfx("tap");
      if (t - (pokeRegular.lastHint || 0) > 1500) { pokeRegular.lastHint = t; floatText(cx - 16, cy - 26, "잠깐!", 10); }
      return false;
    }
    var c = findCustomer(S.activeRegular.id);
    if (!c) return false;
    $("bubbleLine").textContent = kongdolLineForVisit(t);
    retrigger(bub, "pop", 320);
    var m = activeMenu();
    var tip = Math.max(1, Math.floor(menuPrice(m) * D.game.regularTapTipRate));
    S.coins += tip;
    S.stats.totalEarned += tip;
    S.stats.regularPokes += 1;
    S.regularPokeReadyAt = t + D.game.regularTapCooldownSeconds * 1000;
    burstHearts(cx, cy - 28, 4);
    floatText(cx - 18, cy - 52, "고마워요 +" + fmtNum(tip), 11);
    if (audio) audio.playSfx("tip");
    renderAll();
    scheduleSave();
    return true;
  }

  function triggerRush(t, source) {
    t = t || Date.now();
    S.rush.activeUntil = t + D.rush.durationSeconds * 1000;
    S.rush.cooldownUntil = S.rush.activeUntil + D.rush.cooldownSeconds * 1000;
    S.comboTrack.count = 0;
    S.comboTrack.expireAt = 0;
    S.stats.rushCount += 1;
    rushWasActive = true;
    app.classList.add("rush-on");
    if (audio) audio.playSfx("rush");
    burstSparks();
    toast(pickLine("rush", D.dialogue.rush), "gold", 2800);
    renderAction();
    scheduleSave();
  }

  function endRushIfNeeded(t) {
    if (rushWasActive && t >= S.rush.activeUntil) {
      rushWasActive = false;
      app.classList.remove("rush-on");
      S.comboTrack.count = 0;
      S.comboTrack.expireAt = 0;
      toast("러시아워 종료 · 다음 자연 러시아워까지 " + fmtClock(S.rush.cooldownUntil - t));
      renderAction();
    }
    if (!rushWasActive && t < S.rush.activeUntil) rushWasActive = true;
  }

  /* ============================================================
     8. 단골손님
     ============================================================ */
  function regularEligible(t) {
    var ph = currentPhase(t).id;
    return D.customers.filter(function (c) {
      if (S.level < c.minCafeLevel) return false;
      if (c.allowedTimes.indexOf(ph) < 0) return false;
      for (var i = 0; i < c.requiredInteriorIds.length; i++) if (!isPlaced(c.requiredInteriorIds[i])) return false;
      return true;
    });
  }
  function tryRegularVisit(t, forceId) {
    if (S.activeRegular) return false;
    if (!forceId) {
      if (t < S.regularCooldownUntil) return false;
      if (Math.random() >= D.regularRules.visitProbability) return false;
    }
    var eligible = regularEligible(t);
    if (!eligible.length) return false;
    var c = forceId ? findCustomer(forceId) : pickOne(eligible);
    if (!c) return false;
    S.activeRegular = { id: c.id, startedAt: t, until: t + D.regularRules.visitDurationSeconds * 1000, tipGiven: false };
    S.regularCooldownUntil = t + D.regularRules.globalCooldownSeconds * 1000;
    var first = !S.regulars[c.id];
    S.regulars[c.id] = { met: true, visits: (S.regulars[c.id] ? S.regulars[c.id].visits : 0) + 1 };
    S.stats.regularVisits += 1;
    showRegular(c, t);
    if (first) toast("단골 도감에 " + c.name + " 등록!", "gold", 2600);
    renderSheetIfOpen();
    scheduleSave();
    return true;
  }
  function kongdolLineForVisit(t) {
    var ph = currentPhase(t).id;
    var pools = D.dialogue.customerPools;
    if (ph === "sunset") return pickLine("cust-sunset", pools.sunset);
    if (ph === "night") return pickLine("cust-night", pools.night);
    var sec = clockSeconds(t);
    if (sec < 360) return pickLine("cust-morning", pools.morning);
    return pickLine("cust-afternoon", pools.afternoon);
  }
  function showRegular(c, t) {
    var el = $("regular");
    el.innerHTML = customerFullSVG(c.lookDef);
    el.classList.add("show");
    el.setAttribute("aria-hidden", "false");
    var m = findMenu(c.preferredMenuId);
    $("bubbleName").textContent = c.name;
    $("bubbleRole").textContent = c.role;
    $("bubbleLine").textContent = kongdolLineForVisit(t);
    $("bubbleTip").innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>' + esc(m.name) + " 판매 시 팁 ×" + c.tipMultiplier.toFixed(2);
    $("bubble").classList.add("show");
    $("bubble").setAttribute("aria-hidden", "false");
  }
  function hideRegular() {
    S.activeRegular = null;
    $("regular").classList.remove("show");
    $("bubble").classList.remove("show");
    $("regular").setAttribute("aria-hidden", "true");
    $("bubble").setAttribute("aria-hidden", "true");
    renderSheetIfOpen();
    scheduleSave();
  }

  /* ============================================================
     9. 오프라인 보상
     ============================================================ */
  function computePendingOffline(seconds) {
    if (seconds < D.game.minOfflineSeconds) return null;
    var rate = staffBaseRate();
    if (rate <= 0) return null;
    var eff = offlineEfficiency();
    var use = Math.min(seconds, D.game.maxOfflineSeconds);
    var coins = Math.floor(rate * eff * use);
    if (coins <= 0) return null;
    return { seconds: use, coins: coins, efficiency: eff, baseRate: rate, createdAt: Date.now() };
  }
  function offlineOnLoad() {
    if (S.pendingOffline) return;
    var elapsed = Math.floor((Date.now() - (S.lastSavedAt || Date.now())) / 1000);
    var po = computePendingOffline(elapsed);
    if (po) S.pendingOffline = po;
  }
  function showOfflineModal() {
    var po = S.pendingOffline;
    if (!po) return;
    var tsp = findMenu("espresso");
    var cups = Math.max(1, Math.floor(po.coins / Math.max(1, tsp.basePrice)));
    $("offlineTime").textContent = fmtDur(po.seconds);
    $("offlineEff").textContent = Math.round(po.efficiency * 100) + "%";
    $("offlineCups").textContent = fmtNum(cups) + "잔";
    $("offlineCoins").textContent = "+" + fmtNum(po.coins);
    $("offlineDesc").textContent = pickLine("offline", D.dialogue.offline) + " · 쉬는 동안 " + fmtNum(cups) + "잔이 나갔어요";
    $("offlineCaption").textContent = "광고로 2배 받으면 +" + fmtNum(po.coins) + " 추가 (경험치는 기본분만)";
    var adOk = adAvailability(findAd("double_offline"), Date.now()).ok;
    var adBtn = $("offlineAd");
    adBtn.disabled = !adOk;
    adBtn.textContent = adOk ? "광고 보고 2배 받기 (+" + fmtNum(po.coins) + ")" : "2배 광고 쿨타임 중";
    openOverlay("offlineOverlay");
  }
  function claimOffline(useDouble) {
    var po = S.pendingOffline;
    if (!po) return;
    var base = po.coins;
    var total = useDouble ? base * 2 : base;
    S.coins += total;
    S.stats.totalEarned += total;
    addXp(base);
    S.pendingOffline = null;
    var ad = findAd("double_offline");
    if (useDouble) {
      var t = Date.now();
      bumpDailyUse(ad.id);
      S.ads.cooldowns[ad.id] = t + ad.cooldownSeconds * 1000;
    }
    closeOverlay("offlineOverlay");
    toast((useDouble ? "오프라인 보상 2배 · +" : "오프라인 보상 · +") + fmtNum(total) + " 코인", "gold", 2600);
    if (audio) audio.playSfx("tip");
    var sz = sceneSize();
    burstCoins(sz.w * 0.5, sz.h * 0.45, 8);
    renderAll();
    saveNow();
  }

  /* ============================================================
     10. 7일 출석
     ============================================================ */
  function attendanceRewardAt(idx) {
    var base = D.attendance[idx].baseCoins;
    return Math.floor(base * (1 + D.attendanceLevelScaling * (S.level - 1)));
  }
  function canClaimAttendance(t) { return S.attendance.lastClaimDate !== kstDateKey(t || Date.now()); }
  function claimAttendance() {
    var t = Date.now();
    if (!canClaimAttendance(t)) { toast("오늘 출석은 이미 찍었어요. 내일 또 만나요"); return; }
    var idx = clamp(S.attendance.index, 0, 6);
    var reward = attendanceRewardAt(idx);
    S.coins += reward;
    S.stats.totalEarned += reward;
    var gotSkin = false;
    if (idx === 6) {
      if (!S.cosmetics.frameSkin) { S.cosmetics.frameSkin = true; gotSkin = true; }
      S.attendance.cycles = (S.attendance.cycles || 0) + 1;
    }
    S.attendance.index = (idx + 1) % 7;
    S.attendance.lastClaimDate = kstDateKey(t);
    if (audio) audio.playSfx("tip");
    var sz = sceneSize();
    burstStars(sz.w * 0.5, sz.h * 0.4, 6);
    toast("출석 " + (idx + 1) + "일차 · +" + fmtNum(reward) + " 코인" + (gotSkin ? " + 빈티지 필름 액자 스킨" : ""), "gold", 2800);
    renderAttendanceModal();
    renderAll();
    scheduleSave();
  }

  /* ============================================================
     11. 보상형 광고 · 소과금 (monetization.js 어댑터)
     ============================================================ */
  function dailyUsedCount(adId) {
    var key = kstDateKey(Date.now());
    if (S.ads.usedDate !== key) { S.ads.usedDate = key; S.ads.used = {}; }
    return S.ads.used[adId] || 0;
  }
  function bumpDailyUse(adId) {
    var key = kstDateKey(Date.now());
    if (S.ads.usedDate !== key) { S.ads.usedDate = key; S.ads.used = {}; }
    S.ads.used[adId] = (S.ads.used[adId] || 0) + 1;
  }
  function adAvailability(ad, t) {
    t = t || Date.now();
    if (!ad) return { ok: false, reason: "없는 광고" };
    var used = dailyUsedCount(ad.id);
    var cd = S.ads.cooldowns[ad.id] || 0;
    if (used >= ad.dailyLimit) return { ok: false, reason: "오늘 한도 소진 (" + used + "/" + ad.dailyLimit + ")", used: used, cd: cd };
    if (t < cd) return { ok: false, reason: "쿨타임 " + fmtClock(cd - t), used: used, cd: cd };
    if (ad.id === "double_income" && S.ads.doubleIncomeUntil > t) return { ok: false, reason: "이미 적용 중 · " + fmtClock(S.ads.doubleIncomeUntil - t), used: used, cd: cd };
    if (ad.id === "instant_rush_hour") {
      if (rushActive(t)) return { ok: false, reason: "러시아워 진행 중", used: used, cd: cd };
      if (t < S.rush.cooldownUntil && S.rush.cooldownUntil > 0) return { ok: false, reason: "자연 러시아워 쿨타임 " + fmtClock(S.rush.cooldownUntil - t), used: used, cd: cd };
    }
    if (ad.id === "double_offline" && !S.pendingOffline) return { ok: false, reason: "받을 오프라인 보상 없음", used: used, cd: cd };
    return { ok: true, used: used, cd: cd };
  }
  function requestAd(adId) {
    var ad = findAd(adId);
    var av = adAvailability(ad);
    if (!av.ok) { toast(av.reason); if (audio) audio.playSfx("error"); return; }
    var p;
    if (S.ads.removeAds) {
      p = Promise.resolve({ status: "completed", placement: adId, source: "remove_ads", transactionId: "rad-" + Date.now() + "-" + Math.floor(Math.random() * 1e6) });
    } else {
      p = M.showRewardedAd(adId);
    }
    p.then(function (res) {
      if (!res || res.status !== "completed") {
        if (res && res.status === "cancelled") toast("광고를 그만봤어요. 보상은 그대로예요");
        else toast("광고를 불러오지 못했어요. 잠시 후 다시 시도해요");
        return;
      }
      if (M.isProcessed(res.transactionId)) return;
      M.markProcessed(res.transactionId);
      applyAdReward(adId);
    });
  }
  function applyAdReward(adId) {
    var ad = findAd(adId); var t = Date.now();
    bumpDailyUse(adId);
    S.ads.cooldowns[adId] = t + ad.cooldownSeconds * 1000;
    if (adId === "double_income") {
      S.ads.doubleIncomeUntil = t + ad.durationSeconds * 1000;
      toast("수익 2배 적용 · 10분 동안 유지돼요", "gold", 2600);
      if (audio) audio.playSfx("tip");
    } else if (adId === "instant_rush_hour") {
      triggerRush(t, "ad");
    } else if (adId === "double_offline") {
      claimOffline(true);
    }
    renderAll();
    scheduleSave();
  }
  function buyProduct(sku) {
    var prod = findProduct(sku);
    if (!prod) return;
    if (sku === "remove_ads" && S.ads.removeAds) return;
    if (sku === "starter_pack" && S.ads.starterPack) return;
    M.purchaseProduct(sku).then(function (res) {
      if (!res || res.status !== "success") { toast("결제를 취소했어요"); return; }
      if (M.isProcessed(res.transactionId)) return;
      M.markProcessed(res.transactionId);
      if (sku === "remove_ads") {
        S.ads.removeAds = true;
        toast("광고 제거 적용 · 이제 보상을 바로 받아요", "gold", 2800);
      } else if (sku === "starter_pack") {
        S.ads.starterPack = true;
        S.cosmetics.wallpaper = true;
        S.coins += prod.rewardCoins;
        S.stats.totalEarned += prod.rewardCoins;
        toast("웰컴 스타터 팩 · +3,000 코인 + 한정 벽지 스킨", "gold", 2800);
      }
      if (audio) audio.playSfx("sale");
      renderAll();
      saveNow();
    });
  }

  /* ============================================================
     12. 2호점 프레스티지
     ============================================================ */
  function prestigeReqs() {
    var hired = 0;
    D.staff.forEach(function (st) { if (staffLevel(st.id) > 0) hired += 1; });
    return [
      { label: "카페 Lv." + D.prestige.requiredCafeLevel + " 달성", cur: "Lv." + S.level, ok: S.level >= D.prestige.requiredCafeLevel },
      { label: "직원 5종 모두 고용", cur: hired + " / 5", ok: hired >= D.prestige.requiredStaffCount },
      { label: "시즌 시그니처 판매", cur: S.seasonSignatureSold + "잔", ok: S.seasonSignatureSold >= 1 },
      { label: "보유 코인 " + fmtNum(D.prestige.requiredWalletCoins), cur: fmtCompact(S.coins) + " 코인", ok: S.coins >= D.prestige.requiredWalletCoins }
    ];
  }
  function canPrestige() { return prestigeReqs().every(function (r) { return r.ok; }); }
  function doPrestige() {
    if (!canPrestige()) return;
    S.archives.push({ at: Date.now(), level: S.level, coins: S.coins, xp: S.xp, totalEarned: S.stats.totalEarned, regulars: Object.keys(S.regulars).length });
    if (S.archives.length > 10) S.archives.shift();
    S.prestigeCount += 1;
    S.cosmetics.secondCafeSign = true;
    S.coins = D.game.initialCoins; S.xp = 0; S.level = 1;
    S.menuLevels = { espresso: 1 }; S.activeMenuId = "espresso";
    S.staff = {}; S.interiors = {};
    S.prod = null; S.comboTrack = { count: 0, expireAt: 0 };
    S.rush = { activeUntil: 0, cooldownUntil: 0 };
    S.ads.doubleIncomeUntil = 0;
    S.activeRegular = null; S.salesTowardRegular = 0; S.regularCooldownUntil = 0;
    S.pendingOffline = null; S.seasonSignatureSold = 0;
    S.staffFrac = 0; S.staffBonusFrac = 0;
    S.catTipReadyAt = 0; S.regularPokeReadyAt = 0;
    rushWasActive = false; app.classList.remove("rush-on");
    hideRegular();
    closeOverlay("prestigeOverlay");
    queueBanner("2호점 오픈!", pickLine("prestige", D.dialogue.prestige));
    toast("카페 명성 · 영구 수익 +" + Math.round(Math.min(S.prestigeCount * D.prestige.perBonus, D.prestige.maxBonus) * 100) + "%", "gold", 3000);
    if (audio) audio.playSfx("prestige");
    burstStars(sceneSize().w * 0.5, sceneSize().h * 0.35, 12);
    applyVisuals(); updateBoard(); renderAll(); saveNow();
  }

  /* ============================================================
     13. 구매 액션 (메뉴 · 직원 · 인테리어)
     ============================================================ */
  function selectMenu(id) {
    if (!S.menuLevels[id]) return;
    var switchedMid = false;
    if (S.prod && !S.prod.ready) {
      /* 연속 제작 중에는 멈춰 있을 틈이 없으니, 고른 메뉴로 바로 교체해 내려요 */
      if (!autoBrewOn()) { toast("내리고 있는 커피를 먼저 서빙해요"); return; }
      switchedMid = true;
    }
    S.activeMenuId = id;
    if (audio) audio.playSfx("tap");
    if (switchedMid) {
      S.prod = null;
      startBrew();
      toast(findMenu(id).name + " 내리기로 바꿨어요", "", 1400);
    }
    renderAll(); scheduleSave();
  }
  function upgradeMenu(id) {
    var m = findMenu(id);
    var lvl = menuLevel(id);
    if (!lvl || lvl >= D.game.maxMenuLevel) return;
    var cost = menuUpgradeCost(m, lvl);
    if (S.coins < cost) { toast("코인이 " + fmtNum(cost - S.coins) + " 부족해요"); if (audio) audio.playSfx("error"); return; }
    S.coins -= cost;
    S.menuLevels[id] = lvl + 1;
    if (audio) audio.playSfx("sale");
    toast(m.name + " Lv." + (lvl + 1) + " · 판매가 " + fmtNum(menuPriceAt(m, lvl + 1)) + " 코인", "", 1800);
    renderAll(); scheduleSave();
  }
  function staffBuy(id) {
    var st = findStaff(id);
    var lvl = staffLevel(id);
    var cap = staffCap(st);
    if (S.level < st.unlockLevel) return;
    if (lvl >= D.game.maxStaffLevel) return;
    if (lvl >= cap) { toast("카페 Lv." + staffNextCapLevel(st, lvl) + "에 다음 성장이 열려요"); if (audio) audio.playSfx("error"); return; }
    var cost = lvl === 0 ? st.costs[0] : st.costs[lvl];
    if (S.coins < cost) { toast("코인이 " + fmtNum(cost - S.coins) + " 부족해요"); if (audio) audio.playSfx("error"); return; }
    S.coins -= cost;
    S.staff[id] = { level: lvl + 1 };
    if (id === "cat_mascot" && lvl === 0 && audio) audio.playSfx("meow");
    else if (audio) audio.playSfx("levelup", 0.6);
    toast(lvl === 0 ? st.role + " " + st.name + " 합류!" : st.name + " Lv." + (lvl + 1), "gold", 2000);
    applyVisuals(); updateBoard(); renderAll(); scheduleSave();
  }
  function interiorBuy(id) {
    var it = findInterior(id);
    if (S.level < it.unlockLevel) return;
    if (S.interiors[id] && S.interiors[id].owned) return;
    if (S.coins < it.price) { toast("코인이 " + fmtNum(it.price - S.coins) + " 부족해요"); if (audio) audio.playSfx("error"); return; }
    S.coins -= it.price;
    S.interiors[id] = { owned: true, placed: true };
    if (audio) audio.playSfx("sale");
    toast(it.name + " 배치 완료 · 영업 수익 +" + Math.round(it.bonus * 100) + "%", "gold", 2200);
    var sz = sceneSize();
    burstStars(sz.w * 0.5, sz.h * 0.4, 5);
    applyVisuals(); renderAll(); scheduleSave();
  }
  function interiorToggle(id) {
    var slot = S.interiors[id];
    if (!slot || !slot.owned) return;
    slot.placed = !slot.placed;
    if (audio) audio.playSfx("tap");
    toast(findInterior(id).name + (slot.placed ? " 배치" : " 보관") + " · 보너스 " + (slot.placed ? "+" : "-") + Math.round(findInterior(id).bonus * 100) + "%", "", 1600);
    applyVisuals(); renderAll(); scheduleSave();
  }

  /* ============================================================
     14. 렌더링 — HUD · 씬 · 액션 바
     ============================================================ */
  function applyVisuals() {
    D.interiors.forEach(function (it) { app.classList.toggle("has-" + it.id, isPlaced(it.id)); });
    D.staff.forEach(function (st) { app.classList.toggle("has-" + st.id, staffLevel(st.id) > 0); });
    paintCatPosition(visualPhase(Date.now()));
    updateBarista();
  }
  function updateBarista() {
    var b = $("barista");
    if (!b) return;
    b.classList.toggle("brewing", !!(S.prod && !S.prod.ready));
    b.classList.toggle("ready", !!(S.prod && S.prod.ready));
  }
  function updateBoard() {
    var box = $("boardList");
    if (!box) return;
    var unlocked = D.menus.filter(function (m) { return menuLevel(m.id) > 0; });
    var show = unlocked.slice(-3);
    var html = "";
    for (var i = 0; i < show.length; i++) {
      var m = show[i];
      html += '<div class="b-row"><span class="b-name">' + esc(m.name) + '</span><span class="b-price">' + fmtNum(manualBaseIncome(m)) + '</span></div>';
    }
    if (show.length < 3) {
      for (var k = 0; k < 3 - show.length; k++) html += '<div class="b-row"><span class="b-name">· · ·</span><span class="b-price">-</span></div>';
    }
    box.innerHTML = html;
  }
  function updateHUD() {
    var coin = fmtCompact(S.coins);
    if (lastHud.coin !== coin) { lastHud.coin = coin; $("coinNum").textContent = coin; $("sheetCoins").textContent = coin; }
    var rate = staffBaseRate() * tempMult(Date.now());
    var cps = "+" + (rate >= 100 ? fmtCompact(rate) : rate.toFixed(1)) + "/초";
    if (lastHud.cps !== cps) { lastHud.cps = cps; $("cpsText").textContent = cps; }
    var lp = levelProgress();
    if (lastHud.lv !== S.level) { lastHud.lv = S.level; $("lvBadge").textContent = "Lv." + S.level; }
    if (lastHud.xp !== S.xp || lastHud.lv2 !== S.level) {
      lastHud.xp = S.xp; lastHud.lv2 = S.level;
      $("xpText").textContent = lp.text;
      $("lvFill").style.width = lp.pct.toFixed(1) + "%";
    }
  }
  function renderAction() {
    var t = Date.now();
    var m = activeMenu();
    var lvl = menuLevel(m.id);
    var final = Math.floor(manualBaseIncome(m) * tempMult(t));
    if (lastHud.actIco !== m.art) { lastHud.actIco = m.art; $("actionMenuIco").innerHTML = menuIconSVG(m.art); }
    if (lastHud.actName !== m.name) { lastHud.actName = m.name; $("actionMenuName").textContent = m.name; }
    if (lastHud.actLv !== lvl) { lastHud.actLv = lvl; $("actionMenuLv").textContent = "Lv." + lvl; }
    var actSub = fmtNum(menuPrice(m)) + " 코인 · " + productionSeconds(m).toFixed(1).replace(/\.0$/, "") + "초" + (tempMult(t) > 1 ? " · 배율 ×" + tempMult(t) : "");
    if (lastHud.actSub !== actSub) { lastHud.actSub = actSub; $("actionMenuSub").textContent = actSub; }

    var btn = $("brewBtn");
    var label = $("brewLabel"), sub = $("brewSub"), ring = $("brewRing"), ico = $("brewIco");
    var ab = $("autoBrewBtn");
    if (ab) {
      var autoOn = autoBrewOn();
      ab.classList.toggle("on", autoOn);
      ab.setAttribute("aria-pressed", autoOn ? "true" : "false");
    }
    btn.classList.remove("producing", "ready");
    var icoKey = "cup";
    if (S.prod && !S.prod.ready) {
      var p = brewProgressPct(t) / 100;
      btn.classList.add("producing");
      ring.style.setProperty("--p", (p * 100).toFixed(1) + "%");
      label.textContent = "연타로 빨리! (" + Math.floor(p * 100) + "%)";
      sub.textContent = Math.max(0, (S.prod.endsAt - t) / 1000).toFixed(1) + "초 남음";
    } else if (S.prod && S.prod.ready) {
      icoKey = "coin";
      btn.classList.add("ready");
      label.textContent = "서빙하기 +" + fmtNum(final);
      var remain = S.prod.collectDeadline ? Math.max(0, (S.prod.collectDeadline - t) / 1000) : 0;
      sub.textContent = (S.comboTrack.count > 0 && remain > 0) ? "콤보 유지 " + remain.toFixed(1) + "초" : "탭해서 받기";
    } else {
      label.textContent = "커피 내리기";
      sub.textContent = "탭해서 시작 · 연타로 쾌속";
    }
    if (lastHud.brewIco !== icoKey) {
      lastHud.brewIco = icoKey;
      ico.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-' + icoKey + '"/></svg>';
    }

    /* 콤보 / 러시아워 */
    var pipsWrap = $("comboPips");
    var pips = pipsWrap.children;
    var comboLabel = $("comboLabel"), comboBar = $("comboBar");
    var rushOn = rushActive(t);
    var cd = S.rush.cooldownUntil - t;
    /* 러시아워·쿨타임 문구가 길어지면 핍은 숨겨서 연속 제작 토글과 겹치지 않게 */
    var hidePips = rushOn || cd > 0;
    if (lastHud.hidePips !== hidePips) { lastHud.hidePips = hidePips; pipsWrap.style.display = hidePips ? "none" : ""; }
    if (rushOn) {
      comboLabel.textContent = "러시아워 ×2 · " + fmtClock(S.rush.activeUntil - t);
      for (var i = 0; i < pips.length; i++) { pips[i].className = "full"; }
      comboBar.style.width = ((S.rush.activeUntil - t) / (D.rush.durationSeconds * 1000) * 100).toFixed(1) + "%";
      comboBar.style.background = "#ffd77a";
    } else if (cd > 0) {
      comboLabel.textContent = "러시아워 쿨타임 " + fmtClock(cd);
      for (var j = 0; j < pips.length; j++) pips[j].className = "";
      comboBar.style.width = ((1 - cd / (D.rush.cooldownSeconds * 1000)) * 100).toFixed(1) + "%";
      comboBar.style.background = "#d9c3a4";
    } else {
      var c = S.comboTrack.count;
      comboLabel.textContent = "콤보 " + c + "/" + D.rush.requiredCombo;
      for (var k = 0; k < pips.length; k++) pips[k].className = k < c ? "on" : "";
      var w = 0;
      if (c > 0 && S.comboTrack.expireAt > 0) w = clamp((S.comboTrack.expireAt - t) / (D.rush.collectionWindowSeconds * 1000), 0, 1) * 100;
      else if (S.prod && S.prod.ready && S.prod.collectDeadline > t && c > 0) w = clamp((S.prod.collectDeadline - t) / (D.rush.collectionWindowSeconds * 1000), 0, 1) * 100;
      comboBar.style.width = w.toFixed(1) + "%";
      comboBar.style.background = "#e9a13b";
    }
    var bm = $("bgmBtn"), sm = $("sfxBtn");
    bm.classList.toggle("off", !S.settings.bgmEnabled);
    sm.classList.toggle("off", !S.settings.sfxEnabled);
    if (lastHud.sfxIcon !== S.settings.sfxEnabled) {
      lastHud.sfxIcon = S.settings.sfxEnabled;
      sm.innerHTML = '<svg viewBox="0 0 24 24"><use href="#' + (S.settings.sfxEnabled ? "i-sound" : "i-mute") + '"/></svg>';
    }
  }
  function updateBadges() {
    var t = Date.now();
    var menuDot = false, staffDot = false, decoDot = false;
    D.menus.forEach(function (m) {
      var l = menuLevel(m.id);
      if (l > 0 && l < D.game.maxMenuLevel && S.coins >= menuUpgradeCost(m, l)) menuDot = true;
    });
    D.staff.forEach(function (st) {
      var l = staffLevel(st.id);
      if (S.level < st.unlockLevel || l >= D.game.maxStaffLevel || l >= staffCap(st)) return;
      var cost = l === 0 ? st.costs[0] : st.costs[l];
      if (S.coins >= cost) staffDot = true;
    });
    D.interiors.forEach(function (it) {
      if (S.level >= it.unlockLevel && !(S.interiors[it.id] && S.interiors[it.id].owned) && S.coins >= it.price) decoDot = true;
    });
    var recDot = canClaimAttendance(t) || !!S.pendingOffline;
    D.ads.forEach(function (ad) { if (adAvailability(ad, t).ok) recDot = true; });
    $("badge-menu").classList.toggle("on", menuDot);
    $("badge-staff").classList.toggle("on", staffDot);
    $("badge-interior").classList.toggle("on", decoDot);
    $("badge-record").classList.toggle("on", recDot);
  }
  function renderAll() {
    updateHUD();
    updateBoard();
    updateBarista();
    updateBadges();
    renderAction();
    renderSheetIfOpen();
    refreshOverlays();
  }

  /* ============================================================
     15. SVG 아트 빌더 (메뉴 · 직원 · 인테리어 · 단골)
     ============================================================ */
  function menuIconSVG(art) {
    var s = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
    if (art === "espresso") s += '<path d="M7 12h15l-1.6 10.4a3 3 0 0 1-3 2.6h-5.8a3 3 0 0 1-3-2.6L7 12z" fill="#f6dcb4"/><path d="M22 14h2.4a3 3 0 0 1 0 6H21"/><ellipse cx="14.5" cy="12" rx="7.5" ry="2" fill="#7a4a2b" stroke="none"/><path d="M11 7.5c1-1 .3-2 0-2.8M17 7.5c1-1 .3-2 0-2.8"/>';
    else if (art === "americano") s += '<path d="M10 9h12l-1.4 15a2.4 2.4 0 0 1-2.4 2.2h-4.4A2.4 2.4 0 0 1 11.4 24L10 9z" fill="#e9d3b0"/><path d="M11 16h10l-.7 8h-8.6z" fill="#7a4a2b" stroke="none"/><path d="M13 6h6M12 9h8"/>';
    else if (art === "latte") s += '<path d="M7 12h15l-1.6 10.4a3 3 0 0 1-3 2.6h-5.8a3 3 0 0 1-3-2.6L7 12z" fill="#f8ead2"/><path d="M22 14h2.4a3 3 0 0 1 0 6H21"/><ellipse cx="14.5" cy="12" rx="7.5" ry="2" fill="#c58a58" stroke="none"/><path d="M14.5 16.2c-1.6-1.4-3.4-.4-3.4 1.2 0 1.4 2 2.6 3.4 3.4 1.4-.8 3.4-2 3.4-3.4 0-1.6-1.8-2.6-3.4-1.2z" fill="#e9a13b" stroke="none"/>';
    else if (art === "drip") s += '<path d="M8 10h16l-3 6H11z" fill="#e9d3b0"/><path d="M16 16v4"/><path d="M10 25h12l-1.4 3H11.4z" fill="#c96f3b"/><path d="M12 7.5c1-1 .3-2 0-2.8M20 7.5c1-1 .3-2 0-2.8"/>';
    else if (art === "croissant") s += '<path d="M5 19c2-7 9-11 15-8 3 1.4 5 4 7 8-3 .8-5-1.5-7-2-1.5 3.4-4.5 5-8 4.4-3 .8-5.2.4-7-2.4z" fill="#e9b56a"/><path d="M12 13.6c1.4 3 1.2 6.4-.4 9M17.6 12.8c-.6 3.2-.2 6-1 8.6"/>';
    else if (art === "madeleine") s += '<path d="M6 12c4-5 16-5 20 0-2 6-4.4 10-10 10S8 18 6 12z" fill="#f0c07a"/><path d="M10.5 12.6c1 3 1.3 5.6.8 8M16 11.4v9M21.5 12.6c-1 3-1.3 5.6-.8 8"/>';
    else if (art === "cake") s += '<path d="M7 15l16-7 3 7-16 8z" fill="#f6e2c0"/><path d="M7 15l3 8 16-7-3-8" fill="#f0c98e"/><path d="M16 12.6l1 2 2.2.2-1.6 1.5.5 2.2-2.1-1.1-2 1.2.4-2.2-1.6-1.5 2.2-.1z" fill="#c96f3b" stroke="none"/>';
    else s += '<path d="M7 12h15l-1.6 10.4a3 3 0 0 1-3 2.6h-5.8a3 3 0 0 1-3-2.6L7 12z" fill="#f8ead2"/><path d="M22 14h2.4a3 3 0 0 1 0 6H21"/><ellipse cx="14.5" cy="12" rx="7.5" ry="2" fill="#7a4a2b" stroke="none"/><path d="M24 6l1-2 1 2 2 1-2 1-1 2-1-2-2-1z" fill="#e9a13b" stroke="none"/>';
    return s + "</svg>";
  }
  function decoIconSVG(id) {
    var s = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
    if (id === "window_plant") s += '<path d="M16 20c0-6-4-10-9-12 4 0 8 3 9 8 1-5 5-8 9-8-5 2-9 6-9 12z" fill="#8aa66b" stroke="none"/><path d="M11 21h10l-1.6 8h-6.8z" fill="#c97b4f"/>';
    else if (id === "vintage_light") s += '<path d="M16 4v8M9 20a7 7 0 0 1 14 0z" fill="#e9b56a"/><path d="M12 20v3a4 4 0 0 0 8 0v-3"/><circle cx="16" cy="27" r="1.6" fill="#f0c07a" stroke="none"/>';
    else if (id === "turntable") s += '<circle cx="14" cy="17" r="8" fill="#3a2c22"/><circle cx="14" cy="17" r="2.6" fill="#e9a13b"/><path d="M25 8l-6 9"/><circle cx="25" cy="8" r="1.8" fill="#c96f3b"/><rect x="4" y="24" width="24" height="4" rx="1.4" fill="#8f5a36"/>';
    else if (id === "wood_table") s += '<ellipse cx="16" cy="11" rx="11" ry="4" fill="#c58a58"/><path d="M16 15v12M10 27h12"/><circle cx="22" cy="8" r="2.2" fill="#fff6e4"/><path d="M22 6.4V4"/>';
    else if (id === "cat_cushion") s += '<ellipse cx="16" cy="19" rx="12" ry="7" fill="#c97b5c"/><ellipse cx="16" cy="17" rx="8" ry="4" fill="none" stroke="#f3dcc0" stroke-dasharray="2.5 2.5"/><path d="M5 19c3 3 6 3 9 0M18 19c3 3 6 3 9 0"/>';
    else if (id === "terrace") s += '<path d="M8 22a8 8 0 0 1 16 0z" fill="#c96f3b"/><path d="M16 22v7M10 29h12"/><path d="M26 12v-4M22 10h8"/>';
    else if (id === "cafe_sign") s += '<path d="M10 4v4M22 4v4"/><rect x="5" y="8" width="22" height="14" rx="3" fill="#7a4a2b"/><path d="M9 15h14" stroke="#ffe1a8"/><circle cx="9" cy="19" r="1" fill="#ffe7ad" stroke="none"/><circle cx="23" cy="19" r="1" fill="#ffe7ad" stroke="none"/>';
    else s += '<path d="M3 7h26l-2 8H5z" fill="#c96f3b"/><path d="M9 7v8M15 7v8M21 7v8" stroke="#f7e6cc"/><path d="M5 15c2 3 4 3 6 0 2 3 4 3 6 0 2 3 4 3 6 0 2 3 4 3 6 0"/>';
    return s + "</svg>";
  }
  function staffFaceSVG(look) {
    var s = '<svg viewBox="0 0 44 44">';
    s += '<circle cx="22" cy="22" r="22" fill="#f6e7cf"/>';
    if (look.hairStyle === "cat") {
      s += '<path d="M9 16l2-9 8 5z" fill="#f0c27a"/><path d="M35 16l-2-9-8 5z" fill="#f0c27a"/><ellipse cx="22" cy="26" rx="13" ry="12" fill="#f6cd8b"/>';
      s += '<path d="M17 12c.6 2 .4 4 0 5M22 11c.6 2 .4 4 0 5M27 12c-.6 2-.4 4 0 5" stroke="#c98a3e" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
      s += '<path d="M16 24q2.6 2.4 5 0M23 24q2.4 2.4 5 0" stroke="#5a3a22" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M20 29q2 1.6 4 0" stroke="#b06a5a" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    } else {
      var hair = look.hair || "#4a3226";
      if (look.hairStyle === "long") s += '<path d="M8 22c-1-11 5-17 14-17s15 6 14 17c0 9-3 15-6 17H14c-3-2-6-8-6-17z" fill="' + hair + '"/>';
      else if (look.hairStyle === "bun") s += '<circle cx="22" cy="6" r="5" fill="' + hair + '"/>';
      s += '<ellipse cx="22" cy="24" rx="12" ry="12.5" fill="' + look.skin + '"/>';
      s += '<path d="M10 24c0-9 5-14 12-14s12 5 12 14c-3-6-7-8-12-8s-9 2-12 8z" fill="' + hair + '"/>';
      s += '<ellipse cx="17" cy="25" rx="1.7" ry="2.1" fill="#3a261c"/><ellipse cx="27" cy="25" rx="1.7" ry="2.1" fill="#3a261c"/>';
      s += '<ellipse cx="13.5" cy="29" rx="2.6" ry="1.5" fill="#f09a8f" opacity=".5"/><ellipse cx="30.5" cy="29" rx="2.6" ry="1.5" fill="#f09a8f" opacity=".5"/>';
      s += '<path d="M19 30q3 2.6 6 0" stroke="#8a4a36" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
      if (look.glasses) s += '<circle cx="17" cy="25" r="4.2" fill="none" stroke="#5b3a22" stroke-width="1.3"/><circle cx="27" cy="25" r="4.2" fill="none" stroke="#5b3a22" stroke-width="1.3"/><path d="M21.2 25h1.6" stroke="#5b3a22" stroke-width="1.3"/>';
    }
    return s + "</svg>";
  }
  function customerFaceSVG(look) {
    return customerFullSVG(look, true);
  }
  function customerFullSVG(look, faceOnly) {
    var vb = faceOnly ? "18 14 50 50" : "0 0 86 134";
    var cls = faceOnly ? "" : ' class="reg-bob"';
    var s = '<svg viewBox="' + vb + '">';
    if (!faceOnly) {
      s += '<ellipse cx="43" cy="130" rx="24" ry="4" fill="rgba(30,15,5,.28)"/>';
      s += '<g' + cls + '>';
      s += '<rect x="31" y="98" width="11" height="30" rx="5" fill="#3d3630"/><rect x="45" y="98" width="11" height="30" rx="5" fill="#3d3630"/>';
      s += '<rect x="28" y="124" width="16" height="7" rx="3.5" fill="#2a2420"/><rect x="43" y="124" width="16" height="7" rx="3.5" fill="#2a2420"/>';
      s += '<path d="M22 102 C19 78 25 62 43 62 C61 62 67 78 64 102 Z" fill="' + look.outfit + '"/>';
      s += '<path d="M38 63 L43 78 L48 63 Z" fill="#fff6e6" opacity=".85"/>';
      s += '<path d="M24 72 C18 84 20 94 28 99" stroke="' + look.outfit + '" stroke-width="8" stroke-linecap="round" fill="none"/>';
      s += '<path d="M62 72 C68 84 66 94 58 99" stroke="' + look.outfit + '" stroke-width="8" stroke-linecap="round" fill="none"/>';
      s += '<circle cx="29" cy="100" r="4" fill="' + look.skin + '"/><circle cx="57" cy="100" r="4" fill="' + look.skin + '"/>';
      s += '<rect x="39" y="53" width="8" height="11" rx="4" fill="' + look.skin + '"/>';
    }
    /* 머리 뒤 */
    if (look.hairStyle === "long") {
      s += '<path d="M23 40 C22 20 32 14 43 14 C54 14 64 20 63 40 C64 54 62 62 60 66 L26 66 C24 62 22 54 23 40 Z" fill="' + look.hair + '"/>';
    }
    /* 얼굴 */
    s += '<ellipse cx="43" cy="42" rx="17" ry="18" fill="' + look.skin + '"/>';
    /* 앞머리 */
    if (look.hairStyle === "short") s += '<path d="M26 42 C24 24 34 18 43 18 C53 18 62 24 60 42 C56 31 50 28 43 28 C36 28 30 31 26 42 Z" fill="' + look.hair + '"/>';
    else if (look.hairStyle === "bob") s += '<path d="M24 48 C22 24 33 16 43 16 C54 16 64 24 62 48 C60 40 56 32 43 30 C31 32 26 40 24 48 Z" fill="' + look.hair + '"/>';
    else s += '<path d="M25 40 C25 22 34 16 43 16 C53 16 62 22 61 40 C57 31 51 28 43 28 C35 28 29 31 25 40 Z" fill="' + look.hair + '"/>';
    /* 눈 (깜빡임 그룹) */
    s += '<g class="reg-eyes"><ellipse cx="37" cy="43" rx="2" ry="2.4" fill="#3a261c"/><ellipse cx="49" cy="43" rx="2" ry="2.4" fill="#3a261c"/><circle cx="37.6" cy="42.2" r=".7" fill="#fff"/><circle cx="49.6" cy="42.2" r=".7" fill="#fff"/></g>';
    s += '<ellipse cx="32" cy="48" rx="3" ry="1.8" fill="#f09a8f" opacity=".5"/><ellipse cx="54" cy="48" rx="3" ry="1.8" fill="#f09a8f" opacity=".5"/>';
    s += '<path d="M39 50 Q43 53.5 47 50" fill="none" stroke="#8a4a36" stroke-width="1.8" stroke-linecap="round"/>';
    if (look.glasses) s += '<circle cx="37" cy="43" r="5" fill="none" stroke="#4a3528" stroke-width="1.5"/><circle cx="49" cy="43" r="5" fill="none" stroke="#4a3528" stroke-width="1.5"/><path d="M42 43h2" stroke="#4a3528" stroke-width="1.5"/>';
    /* 아이템 */
    if (look.item === "beret") s += '<ellipse cx="43" cy="20" rx="19" ry="8" fill="' + look.accent + '"/><path d="M60 19 q4 1 3 5" stroke="' + look.accent + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
    if (look.item === "headphones") {
      s += '<path d="M24 42 C24 22 34 15 43 15 C53 15 62 22 62 42" fill="none" stroke="' + look.accent + '" stroke-width="4" stroke-linecap="round"/>';
      s += '<rect x="20" y="36" width="7" height="13" rx="3.5" fill="' + look.accent + '"/><rect x="59" y="36" width="7" height="13" rx="3.5" fill="' + look.accent + '"/>';
    }
    if (!faceOnly) {
      if (look.item === "camera") s += '<rect x="34" y="80" width="20" height="14" rx="3" fill="#2f2b28"/><circle cx="46" cy="87" r="4.4" fill="#6d7c88" stroke="#cfd6db" stroke-width="1.4"/><circle cx="38" cy="84" r="1.4" fill="#e9a13b"/><path d="M40 80 l2 -3 h4 l2 3" fill="#2f2b28"/>';
      if (look.item === "book") s += '<rect x="30" y="80" width="14" height="17" rx="2" fill="' + look.accent + '"/><rect x="30" y="80" width="4" height="17" fill="#f6e7cf"/><path d="M38 85h4M38 89h4" stroke="#f6e7cf" stroke-width="1.4"/>';
      if (look.item === "flower") s += '<path d="M56 84 l4 12" stroke="#6f8f5a" stroke-width="2.4" stroke-linecap="round"/><circle cx="60" cy="82" r="4.4" fill="#f2a7b5"/><circle cx="55" cy="79" r="3.4" fill="#f7c1cc"/><circle cx="64" cy="78" r="3.2" fill="#f2a7b5"/><circle cx="60" cy="82" r="1.6" fill="#f7e2a0"/>';
      if (look.item === "laptop") s += '<rect x="56" y="86" width="16" height="11" rx="2" fill="#5b6b7a"/><rect x="58" y="88" width="12" height="7" rx="1" fill="#9fc0cc"/>';
      s += "</g>";
    }
    return s + "</svg>";
  }
  function buildAwning() {
    var host = $("deco-european_awning");
    if (!host || host.dataset.built) return;
    host.dataset.built = "1";
    var W = 274, H = 34, n = 12, sw = W / n;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '">';
    for (var i = 0; i < n; i++) {
      var x = i * sw;
      svg += '<path d="M' + x.toFixed(2) + ' 0 H' + (x + sw).toFixed(2) + ' V18 A' + (sw / 2).toFixed(2) + ' ' + (sw / 2).toFixed(2) + ' 0 0 1 ' + x.toFixed(2) + ' 18 Z" fill="' + (i % 2 === 0 ? "#c96f3b" : "#f7e6cc") + '"/>';
    }
    svg += '<rect x="0" y="0" width="' + W + '" height="4" rx="2" fill="#7a4a2b"/>';
    svg += '<path d="M0 4 H' + W + ' V10 Q' + (W / 2) + ' 16 0 10 Z" fill="rgba(50,25,10,.18)"/>';
    svg += "</svg>";
    host.innerHTML = svg;
  }

  /* ============================================================
     16. 바텀 시트 렌더링
     ============================================================ */
  var TAB_TITLES = { menu: "메뉴", staff: "직원", interior: "인테리어", record: "기록·출석" };
  function openSheet(tab) {
    currentTab = tab;
    $("sheetTitle").textContent = TAB_TITLES[tab] || tab;
    $("sheetKicker").textContent = tab === "record" ? "출석 · 도감 · 보상 · 설정" : tab === "menu" ? "오늘의 메뉴판" : tab === "staff" ? "함께 일하는 식구들" : "카페 꾸미기";
    renderSheet();
    sheet.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
    sheetBackdrop.classList.add("on");
    Array.prototype.slice.call(document.querySelectorAll(".tab")).forEach(function (b) { b.classList.toggle("active", b.dataset.tab === tab); });
    if (audio) audio.playSfx("tap");
  }
  function closeSheet() {
    sheet.classList.remove("open");
    sheet.setAttribute("aria-hidden", "true");
    sheetBackdrop.classList.remove("on");
    currentTab = null;
    Array.prototype.slice.call(document.querySelectorAll(".tab")).forEach(function (b) { b.classList.remove("active"); });
  }
  function renderSheetIfOpen() { if (currentTab && sheet.classList.contains("open")) renderSheet(); }
  function renderSheet() {
    if (!currentTab) return;
    var body = sheetBody;
    var scrollTop = body.scrollTop;
    $("sheetCoins").textContent = fmtCompact(S.coins);
    if (currentTab === "menu") body.innerHTML = tplMenu();
    else if (currentTab === "staff") body.innerHTML = tplStaff();
    else if (currentTab === "interior") body.innerHTML = tplInterior();
    else body.innerHTML = tplRecord();
    body.scrollTop = scrollTop;
  }
  var artByStaff = { barista: "barista", patissier: "patissier", roaster: "roaster", manager: "manager", cat_mascot: "cat" };

  function tplMenu() {
    var html = '<p class="section-note">메뉴를 업그레이드하면 판매가가 15%씩 올라요(최대 Lv.10). 카드를 누르면 내릴 메뉴로 바꿀 수 있어요.</p>';
    D.menus.forEach(function (m) {
      var lvl = menuLevel(m.id);
      var unlocked = lvl > 0;
      var active = S.activeMenuId === m.id;
      var price = unlocked ? menuPrice(m) : m.basePrice;
      var nextPrice = lvl > 0 && lvl < D.game.maxMenuLevel ? menuPriceAt(m, lvl + 1) : null;
      var cost = unlocked && lvl < D.game.maxMenuLevel ? menuUpgradeCost(m, lvl) : 0;
      var time = unlocked ? productionSeconds(m) : m.productionSeconds;
      var btn;
      if (!unlocked) btn = '<button class="row-btn" disabled>Lv.' + m.unlockLevel + '<small>해금</small></button>';
      else if (lvl >= D.game.maxMenuLevel) btn = '<button class="row-btn gold" disabled>MAX<small>Lv.10</small></button>';
      else btn = '<button class="row-btn" data-action="menu-up" data-id="' + m.id + '"' + (S.coins < cost ? " disabled" : "") + '>강화<small>' + fmtCompact(cost) + ' 코인</small></button>';
      html += '<div class="list-card' + (active ? " active" : "") + (unlocked ? "" : " locked") + '" data-action="menu-use" data-id="' + m.id + '">' +
        '<span class="row-ico">' + menuIconSVG(m.art) + '</span>' +
        '<div class="row-main">' +
          '<div class="row-title"><b>' + esc(m.name) + '</b>' +
            (active ? '<span class="tag using">사용 중</span>' : (unlocked ? '<span class="tag">Lv.' + lvl + '</span>' : '<span class="tag lock">Lv.' + m.unlockLevel + ' 해금</span>')) +
          '</div>' +
          '<div class="row-sub">' + (m.category === "coffee" ? "커피" : "디저트") + ' · 판매가 <b>' + fmtNum(price) + ' 코인</b> · ' + time.toFixed(1).replace(/\.0$/, "") + '초' +
            (nextPrice ? ' <span style="opacity:.75">→ ' + fmtNum(nextPrice) + '</span>' : '') + '</div>' +
        '</div>' + btn + '</div>';
    });
    return html;
  }

  function tplStaff() {
    var total = staffBaseRate();
    var html = '<p class="section-note">직원은 가만히 있어도 초당 코인을 벌어요. 지금 자동 수익 <b>+' + (total >= 100 ? fmtCompact(total) : total.toFixed(1)) + ' 코인/초</b> (인테리어·명성 반영, 러시아워·광고 배율 별도)</p>';
    D.staff.forEach(function (st) {
      var lvl = staffLevel(st.id);
      var cap = staffCap(st);
      var unlocked = S.level >= st.unlockLevel;
      var val = staffEffectValue(st, lvl || 1);
      var valNext = lvl > 0 && lvl < 5 ? staffEffectValue(st, lvl + 1) : null;
      var fmtEff = function (v) {
        if (st.effect.scale === 1) return "×" + v.toFixed(2);
        if (st.effect.type === "offline_efficiency_additive") return v + "%p";
        if (st.effect.type === "production_time_reduction") return v + "%";
        return "+" + v + "%";
      };
      var effNow = fmtEff(val);
      var effNext = valNext == null ? "" : " → " + fmtEff(valNext);
      var cost = lvl === 0 ? st.costs[0] : (lvl < 5 ? st.costs[lvl] : 0);
      var btn;
      if (!unlocked) btn = '<button class="row-btn" disabled>Lv.' + st.unlockLevel + '<small>해금</small></button>';
      else if (lvl >= D.game.maxStaffLevel) btn = '<button class="row-btn gold" disabled>최대<small>Lv.5</small></button>';
      else if (lvl >= cap) btn = '<button class="row-btn ghost" disabled>성장 대기<small>카페 Lv.' + staffNextCapLevel(st, lvl) + '</small></button>';
      else btn = '<button class="row-btn' + (lvl === 0 ? " green" : "") + '" data-action="staff-buy" data-id="' + st.id + '"' + (S.coins < cost ? " disabled" : "") + '>' + (lvl === 0 ? "고용" : "강화") + '<small>' + fmtCompact(cost) + ' 코인</small></button>';
      var pips = '<span class="pips">';
      for (var i = 1; i <= 5; i++) pips += '<i class="' + (i <= lvl ? "on" : "") + '"></i>';
      pips += "</span>";
      var income = lvl > 0 ? "+" + st.income[lvl - 1].toFixed(1) + "/초" : "고용 시 +" + st.income[0].toFixed(1) + "/초";
      html += '<div class="list-card' + (unlocked ? "" : " locked") + '">' +
        '<span class="row-ico staff">' + staffFaceSVG(st.look) + '</span>' +
        '<div class="row-main">' +
          '<div class="row-title"><b>' + esc(st.role) + " " + esc(st.name) + '</b>' + (lvl > 0 ? '<span class="tag using">Lv.' + lvl + '</span>' : (unlocked ? '<span class="tag lock">미고용</span>' : '<span class="tag lock">Lv.' + st.unlockLevel + ' 해금</span>')) + pips + '</div>' +
          '<div class="row-sub">' + st.effect.label + ' <b>' + effNow + '</b>' + effNext + ' · ' + income + '</div>' +
          '<div class="row-desc">' + esc(st.desc) + '</div>' +
        '</div>' + btn + '</div>';
    });
    return html;
  }

  function tplInterior() {
    var bonus = interiorBonus();
    var pct = Math.round(bonus * 100);
    var html = '<div class="bonus-strip"><b>+' + pct + '%</b><div><div style="font-size:10.5px;color:#7a6350">배치한 인테리어 영업 수익 보너스 (8종 최대 +36%)</div><div class="bonus-track"><i style="width:' + (bonus / 0.36 * 100).toFixed(1) + '%"></i></div></div></div>';
    html += '<p class="section-note">구매한 인테리어는 카페 안에 실제로 나타나요. <b>배치</b>한 것만 보너스가 적용되고, 보관해도 언제든 무료로 다시 배치할 수 있어요.</p>';
    D.interiors.forEach(function (it) {
      var owned = !!(S.interiors[it.id] && S.interiors[it.id].owned);
      var placed = isPlaced(it.id);
      var unlocked = S.level >= it.unlockLevel;
      var btn;
      if (!unlocked) btn = '<button class="row-btn" disabled>Lv.' + it.unlockLevel + '<small>해금</small></button>';
      else if (!owned) btn = '<button class="row-btn green" data-action="deco-buy" data-id="' + it.id + '"' + (S.coins < it.price ? " disabled" : "") + '>구매<small>' + fmtCompact(it.price) + ' 코인</small></button>';
      else btn = '<button class="row-btn ghost" data-action="deco-toggle" data-id="' + it.id + '">' + (placed ? "보관" : "배치") + '<small>' + (placed ? "적용 중" : "보관 중") + '</small></button>';
      html += '<div class="list-card' + (unlocked ? "" : " locked") + (placed ? " active" : "") + '">' +
        '<span class="row-ico deco">' + decoIconSVG(it.id) + '</span>' +
        '<div class="row-main">' +
          '<div class="row-title"><b>' + esc(it.name) + '</b><span class="tag' + (placed ? " using" : "") + '">' + esc(it.slotLabel) + '</span>' + (placed ? '<span class="tag max">배치됨</span>' : '') + '</div>' +
          '<div class="row-sub">영업 수익 <b>+' + Math.round(it.bonus * 100) + '%</b> · ' + esc(it.visual) + '</div>' +
        '</div>' + btn + '</div>';
    });
    return html;
  }

  function tplRecord() {
    var t = Date.now();
    var html = "";

    /* --- 7일 출석 --- */
    var claimedToday = !canClaimAttendance(t);
    var attIdx = S.attendance.index;
    var strip = '<div class="attend-strip">';
    for (var i = 0; i < 7; i++) {
      var done = claimedToday ? i <= (attIdx === 0 ? 6 : attIdx - 1) : i < attIdx;
      var today = !claimedToday && i === attIdx;
      strip += '<div class="stamp-mini' + (done ? " done" : "") + (today ? " today" : "") + '"><b>' + (i + 1) + '일</b>' + fmtCompact(D.attendance[i].baseCoins) + '</div>';
    }
    strip += '</div>';
    var attReward = attendanceRewardAt(attIdx);
    html += '<div class="info-card">' +
      '<h4><svg viewBox="0 0 24 24"><use href="#i-gift"/></svg>7일 출석 스탬프<small style="margin-left:auto;font-size:10px;color:#8a7160">' + (claimedToday ? "오늘 출석 완료" : "오늘 아직!") + '</small></h4>' +
      strip +
      '<p>7일차 보상 · ' + fmtNum(attendanceRewardAt(6)) + ' 코인 + 빈티지 필름 액자 스킨' + (S.cosmetics.frameSkin ? ' (보유 중)' : '') + '</p>' +
      '<button class="row-btn gold" style="width:100%;margin-top:8px" data-action="open-attendance">' + (claimedToday ? "출석 현황 보기" : "오늘 출석하기 · +" + fmtCompact(attReward) + " 코인") + '</button>' +
      '</div>';

    /* --- 미수령 오프라인 보상 --- */
    if (S.pendingOffline) {
      var po = S.pendingOffline;
      html += '<div class="info-card" style="border-color:#e9c07a;background:#fff7e4">' +
        '<h4><svg viewBox="0 0 24 24"><use href="#i-moon"/></svg>미수령 오프라인 보상</h4>' +
        '<p>방치 ' + fmtDur(po.seconds) + ' · 효율 ' + Math.round(po.efficiency * 100) + '%</p>' +
        '<div style="display:flex;gap:8px;margin-top:8px">' +
          '<button class="row-btn" style="flex:1" data-action="claim-offline">+ ' + fmtNum(po.coins) + ' 받기</button>' +
          '<button class="row-btn gold" style="flex:1" data-action="ad" data-id="double_offline" data-offline="1"' + (adAvailability(findAd("double_offline"), t).ok ? "" : " disabled") + '>광고 2배<small>+' + fmtNum(po.coins) + '</small></button>' +
        '</div></div>';
    }

    /* --- 보상형 광고 3종 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-star"/></svg>보상형 광고<small>선택해서 받는 보너스</small></div>';
    html += '<div class="info-card">';
    D.ads.forEach(function (ad) {
      var av = adAvailability(ad, t);
      var used = dailyUsedCount(ad.id);
      var btnLabel = S.ads.removeAds ? "바로 받기" : "광고 보기";
      var status;
      if (av.ok) status = ad.desc + " · 오늘 " + used + "/" + ad.dailyLimit;
      else status = av.reason + " · 오늘 " + used + "/" + ad.dailyLimit;
      var icon = ad.id === "double_income" ? "i-coin" : ad.id === "instant_rush_hour" ? "i-star" : "i-moon";
      html += '<div class="ad-row">' +
        '<span class="ad-ico"><svg viewBox="0 0 24 24"><use href="#' + icon + '"/></svg></span>' +
        '<div class="ad-main"><b>' + esc(ad.name) + '</b><span>' + esc(status) + '</span></div>' +
        '<button class="row-btn' + (av.ok ? " gold" : "") + '" data-action="ad" data-id="' + ad.id + '"' + (av.ok ? "" : " disabled") + '>' + (av.ok ? btnLabel : "대기") + '<small>' + (ad.id === "double_income" ? "10분 ×2" : ad.id === "instant_rush_hour" ? "45초 ×2" : "2배") + '</small></button>' +
        '</div>';
    });
    html += '</div>';

    /* --- 소과금 상품 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-gift"/></svg>작은 상점<small>시뮬레이션 결제</small></div>';
    html += '<div class="info-card">';
    D.products.forEach(function (p) {
      var owned = p.id === "remove_ads" ? S.ads.removeAds : S.ads.starterPack;
      html += '<div class="shop-row">' +
        '<div class="shop-main"><b>' + esc(p.name) + '</b><span>' + esc(p.desc) + '</span></div>' +
        '<button class="row-btn' + (owned ? " ghost" : "") + '" data-action="shop" data-id="' + p.id + '"' + (owned ? " disabled" : "") + '>' + (owned ? "보유 중" : "₩" + fmtNum(p.priceKRW)) + '</button>' +
        '</div>';
    });
    html += '<p style="font-size:10px;color:#8a7160;margin-top:6px;line-height:1.45">실제 출시 때 Google Play 결제로 연결돼요. 지금은 테스트용 시뮬레이션이에요.</p>';
    html += '</div>';

    /* --- 단골 도감 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-heart"/></svg>단골 도감<small>' + Object.keys(S.regulars).length + ' / 6</small></div>';
    html += '<div class="collection-grid">';
    D.customers.forEach(function (c) {
      var met = !!S.regulars[c.id];
      var pm = findMenu(c.preferredMenuId);
      var reqText = "Lv." + c.minCafeLevel + " · " + c.timeHint;
      if (c.requiredInteriorIds.length) reqText += " · " + findInterior(c.requiredInteriorIds[0]).name;
      html += '<div class="collect' + (met ? "" : " unmet") + '">' +
        '<span class="c-face">' + customerFaceSVG(c.lookDef) + '</span>' +
        '<div class="c-info"><b>' + esc(c.name) + ' <span style="font-weight:normal;color:#8a7160">' + esc(c.role) + '</span></b>' +
        '<span>' + (met ? "도감 등록 · " + S.regulars[c.id].visits + "회 방문" : reqText) + '</span>' +
        '<em>' + esc(pm.name) + ' ×' + c.tipMultiplier.toFixed(2) + '</em></div></div>';
    });
    html += '</div>';

    /* --- 2호점 --- */
    var reqs = prestigeReqs();
    var allOk = reqs.every(function (r) { return r.ok; });
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-star"/></svg>2호점 오픈<small>프레스티지 ' + S.prestigeCount + '회 · 영구 수익 +' + Math.round(Math.min(S.prestigeCount * 0.1, 0.3) * 100) + '%</small></div>';
    html += '<div class="info-card">';
    reqs.forEach(function (r) {
      html += '<div class="pref-row"><span class="pf-mark' + (r.ok ? " ok" : "") + '">' + (r.ok ? '<svg viewBox="0 0 24 24"><use href="#i-check"/></svg>' : "") + '</span><div>' + esc(r.label) + '<small>' + esc(r.cur) + '</small></div></div>';
    });
    html += '<button class="row-btn ' + (allOk ? "gold" : "ghost") + '" style="width:100%;margin-top:8px" data-action="open-prestige">' + (allOk ? "2호점 오픈하기" : "조건 확인하기") + '</button>';
    html += '<p style="font-size:10px;color:#8a7160;margin-top:6px;line-height:1.45">2호점을 열면 카페 레벨·메뉴·직원·인테리어·코인은 새 출발해요. 단골 도감, 출석, 스킨, 설정은 그대로 남아요.</p>';
    html += '</div>';

    /* --- 기록 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-journal"/></svg>카페 기록</div>';
    html += '<div class="info-card"><div class="stat-grid">' +
      '<div class="stat-box"><b>' + fmtCompact(S.stats.totalEarned) + '</b><span>총 매출</span></div>' +
      '<div class="stat-box"><b>' + fmtNum(S.stats.manualSales) + '잔</b><span>직접 내린 커피</span></div>' +
      '<div class="stat-box"><b>' + fmtCompact(S.stats.tips) + '</b><span>단골 팁</span></div>' +
      '<div class="stat-box"><b>' + fmtNum(S.stats.rushCount) + '회</b><span>러시아워</span></div>' +
      '<div class="stat-box"><b>' + S.stats.bestCombo + '/6</b><span>최고 콤보</span></div>' +
      '<div class="stat-box"><b>' + fmtNum(S.stats.regularVisits) + '회</b><span>단골 방문</span></div>' +
      '</div></div>';

    /* --- 시간대 · 음악 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-music"/></svg>시간대 · 음악</div>';
    html += '<div class="info-card">';
    html += '<p>게임 속 하루는 30분이에요 (낮 12분 · 노을 6분 · 밤 12분). 미리보기는 배경 분위기만 바꾸고, 영업 조건은 실제 시간을 따라요.</p>';
    html += '<div class="phase-preview">' +
      '<button data-action="preview-phase" data-phase="" class="' + (!S.settings.previewPhase ? "on" : "") + '">자동</button>' +
      '<button data-action="preview-phase" data-phase="day" class="' + (S.settings.previewPhase === "day" ? "on" : "") + '">낮</button>' +
      '<button data-action="preview-phase" data-phase="sunset" class="' + (S.settings.previewPhase === "sunset" ? "on" : "") + '">노을</button>' +
      '<button data-action="preview-phase" data-phase="night" class="' + (S.settings.previewPhase === "night" ? "on" : "") + '">밤</button>' +
      '</div>';
    var nowPh = findPhase(currentPhase(t).id);
    var nowIcon = nowPh.id === "day" ? "i-sun" : nowPh.id === "sunset" ? "i-sunset" : "i-moon";
    var tr = (audio && audio.getState) ? audio.getState() : null;
    html += '<div class="now-playing"><svg viewBox="0 0 24 24"><use href="#i-music"/></svg><span>지금 재생 · ' + esc(tr && tr.track ? tr.track.title + " — " + tr.track.artist : "Steam on the Window — Noon2Night") + '</span></div>';
    html += '<div class="now-playing"><svg viewBox="0 0 24 24"><use href="#' + nowIcon + '"/></svg><span>' + nowPh.name + " 추천 무드 · " + esc(nowPh.koreanTitle) + " (" + nowPh.bpm + " BPM)</span></div>";
    html += '<div class="vol-row"><label>배경음</label><input type="range" min="0" max="100" step="1" value="' + Math.round(S.settings.bgmVolume * 100) + '" data-vol="bgm" aria-label="배경음악 볼륨"></div>';
    html += '<div class="vol-row"><label>효과음</label><input type="range" min="0" max="100" step="1" value="' + Math.round(S.settings.sfxVolume * 100) + '" data-vol="sfx" aria-label="효과음 볼륨"></div>';
    html += '</div>';

    /* --- 설정 --- */
    html += '<div class="section-title"><svg viewBox="0 0 24 24"><use href="#i-clock"/></svg>저장 · 설정</div>';
    html += '<div class="info-card">' +
      '<p id="saveStatus">자동 저장됨 · ' + new Date(S.lastSavedAt).toTimeString().slice(0, 5) + '</p>' +
      '<p>진행 상황은 15초마다, 그리고 앱을 나갈 때 자동으로 저장돼요.</p>' +
      '<button class="row-btn ghost" style="width:100%;margin-top:8px" data-action="reset">진행 초기화</button>' +
      '</div>';

    return html;
  }

  function updateCountdowns() {
    if (!sheet.classList.contains("open")) return;
    if (currentTab === "record") {
      /* 쿨타임·남은 시간은 1초마다 가볍게 갱신: 상태가 바뀐 경우에만 재렌더 */
      var t = Date.now();
      var need = false;
      if (S.activeRegular && t >= S.activeRegular.until) need = true;
      if (S.pendingOffline && S.pendingOffline !== lastHud.po) need = true;
      var adReadyChanged = false;
      D.ads.forEach(function (ad) {
        var ok = adAvailability(ad, t).ok;
        if (lastHud["ad_" + ad.id] !== undefined && lastHud["ad_" + ad.id] !== ok) adReadyChanged = true;
        lastHud["ad_" + ad.id] = ok;
      });
      if (adReadyChanged) need = true;
      if (need) renderSheet();
      /* 쿨타임 텍스트 직접 갱신 */
      Array.prototype.slice.call(sheetBody.querySelectorAll("[data-cd-until]")).forEach(function (el) {
        var until = Number(el.dataset.cdUntil) || 0;
        var remain = until - Date.now();
        el.textContent = remain > 0 ? fmtClock(remain) : "곧 열려요";
      });
    }
  }

  /* ============================================================
     17. 모달 — 오프라인 · 출석 · 프레스티지 · 초기화
     ============================================================ */
  function openOverlay(id) {
    var el = $(id);
    if (!el) return;
    el.classList.add("on");
    el.setAttribute("aria-hidden", "false");
  }
  function closeOverlay(id) {
    var el = $(id);
    if (!el) return;
    el.classList.remove("on");
    el.setAttribute("aria-hidden", "true");
  }
  function renderAttendanceModal() {
    var t = Date.now();
    var claimed = !canClaimAttendance(t);
    var idx = clamp(S.attendance.index, 0, 6);
    var grid = "";
    for (var i = 0; i < 7; i++) {
      var done = claimed ? i < (idx === 0 ? 7 : idx) : i < idx;
      var today = !claimed && i === idx;
      var reward = attendanceRewardAt(i);
      var icon = i === 6 ? '<svg class="s-ico" viewBox="0 0 24 24"><use href="#i-gift"/></svg>' : "";
      grid += '<div class="stamp' + (done ? " done" : "") + (today ? " today" : "") + '">' + icon + '<b>' + (i + 1) + '일차</b><span>' + fmtCompact(reward) + '</span></div>';
    }
    $("stampGrid").innerHTML = grid;
    var btn = $("attendClaim");
    if (claimed) {
      btn.disabled = true;
      btn.textContent = "오늘 출석 완료 · 내일 또 만나요";
      $("attendNote").textContent = "다음 " + (idx + 1) + "일차 보상 · " + fmtNum(attendanceRewardAt(idx)) + " 코인" + (idx === 6 ? " + 빈티지 필름 액자 스킨" : "") + " · 접속하지 않은 날이 있어도 단계는 유지돼요.";
    } else {
      btn.disabled = false;
      btn.textContent = "오늘 출석하기 · +" + fmtNum(attendanceRewardAt(idx)) + " 코인";
      $("attendNote").textContent = (idx === 6 ? "7일차! 빈티지 필름 액자 스킨이 함께 열려요. " : "") + "접속하지 않은 날이 있어도 단계는 초기화되지 않아요.";
    }
  }
  function renderPrestigeModal() {
    var reqs = prestigeReqs();
    $("prestigeList").innerHTML = reqs.map(function (r) {
      return '<li><span class="pf-mark' + (r.ok ? " ok" : "") + '">' + (r.ok ? '<svg viewBox="0 0 24 24"><use href="#i-check"/></svg>' : "") + '</span>' + esc(r.label) + '<small>' + esc(r.cur) + '</small></li>';
    }).join("");
    var nextCount = S.prestigeCount + 1;
    $("prestigeDesc").textContent = "첫 카페의 추억은 앨범에 담아 두고, 새 카페를 시작해요. 2호점을 열면 카페 명성이 +" + Math.round(Math.min(nextCount * 0.1, 0.3) * 100) + "% (최대 +30%) 붙어요.";
    $("prestigeGo").disabled = !canPrestige();
  }
  function refreshOverlays() {
    if ($("offlineOverlay").classList.contains("on")) {
      if (!S.pendingOffline) closeOverlay("offlineOverlay");
    }
    if ($("attendanceOverlay").classList.contains("on")) renderAttendanceModal();
    if ($("prestigeOverlay").classList.contains("on")) renderPrestigeModal();
  }

  /* ============================================================
     18. 이벤트 바인딩
     ============================================================ */
  function bindEvents() {
    /* 제작 버튼: 시작 → 제작 중에는 연타 가속 → 100%에서 자동 서빙 */
    $("brewBtn").addEventListener("click", function () { primaryTap(); });

    /* 카페 씬: 고양이·단골은 톡톡 보상, 그 외 어디든 탭하면 시작/연타 가속 */
    scene.addEventListener("click", function (e) {
      if (e.target.closest("#cat")) { patCat(Date.now()); return; }
      if (e.target.closest("#regular") || e.target.closest("#bubble")) { pokeRegular(Date.now()); return; }
      var r = scene.getBoundingClientRect();
      primaryTap(e.clientX - r.left, e.clientY - r.top);
    });

    /* 연속 제작 토글 (기본 ON) */
    $("autoBrewBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      S.settings.autoBrew = !autoBrewOn();
      if (audio) audio.playSfx("tap");
      toast(S.settings.autoBrew ? "연속 제작 ON · 완성되면 다음 잔이 바로 시작돼요" : "연속 제작 OFF · 한 잔씩 차분히 내려요", "", 1800);
      if (S.settings.autoBrew && !S.prod) startBrew();
      renderAction(); scheduleSave();
    });

    $("actionChange").addEventListener("click", function (e) { e.stopPropagation(); openSheet("menu"); });
    /* 액션 바 왼쪽 카드(메뉴·콤보)를 누르면 메뉴판이 열림 — 버튼 탭은 여기 닿지 않음 */
    var infoBox = document.querySelector("#actionBar .action-info");
    if (infoBox) infoBox.addEventListener("click", function (e) {
      if (e.target.closest("#autoBrewBtn") || e.target.closest("#actionChange")) return;
      openSheet("menu");
    });

    /* HUD 사운드 토글 */
    $("bgmBtn").addEventListener("click", function () {
      S.settings.bgmEnabled = !S.settings.bgmEnabled;
      if (audio) audio.setBgmEnabled(S.settings.bgmEnabled);
      renderAction(); renderSheetIfOpen(); scheduleSave();
    });
    $("sfxBtn").addEventListener("click", function () {
      S.settings.sfxEnabled = !S.settings.sfxEnabled;
      if (audio) audio.setSfxEnabled(S.settings.sfxEnabled);
      if (S.settings.sfxEnabled && audio) audio.playSfx("tap");
      renderAction(); renderSheetIfOpen(); scheduleSave();
    });

    /* 탭 */
    Array.prototype.slice.call(document.querySelectorAll(".tab")).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tab = btn.dataset.tab;
        if (currentTab === tab && sheet.classList.contains("open")) closeSheet();
        else openSheet(tab);
      });
    });
    $("sheetClose").addEventListener("click", closeSheet);
    sheetBackdrop.addEventListener("click", closeSheet);

    /* 시트 내부 클릭 위임 */
    sheetBody.addEventListener("click", function (e) {
      var el = e.target.closest("[data-action]");
      if (!el) return;
      var action = el.dataset.action, id = el.dataset.id;
      if (el.tagName === "BUTTON" && el.disabled) return;
      if (action === "menu-up") { e.stopPropagation(); upgradeMenu(id); }
      else if (action === "menu-use") { selectMenu(id); }
      else if (action === "staff-buy") { staffBuy(id); }
      else if (action === "deco-buy") { interiorBuy(id); }
      else if (action === "deco-toggle") { interiorToggle(id); }
      else if (action === "open-attendance") { renderAttendanceModal(); openOverlay("attendanceOverlay"); }
      else if (action === "claim-offline") { claimOffline(false); }
      else if (action === "ad") { requestAd(id); }
      else if (action === "shop") { buyProduct(id); }
      else if (action === "open-prestige") { renderPrestigeModal(); openOverlay("prestigeOverlay"); }
      else if (action === "preview-phase") {
        S.settings.previewPhase = el.dataset.phase || null;
        applyPhase(true); renderSheet(); scheduleSave();
      }
      else if (action === "reset") { openOverlay("resetOverlay"); }
    });
    sheetBody.addEventListener("input", function (e) {
      var el = e.target;
      if (!el || el.dataset.vol == null) return;
      var v = clamp(parseInt(el.value, 10) / 100, 0, 1);
      if (el.dataset.vol === "bgm") {
        S.settings.bgmVolume = v; if (audio) audio.setBgmVolume(v);
      } else {
        S.settings.sfxVolume = v; if (audio) audio.setSfxVolume(v);
      }
      scheduleSave();
    });

    /* 오프라인 모달 */
    $("offlineClaim").addEventListener("click", function () { claimOffline(false); });
    $("offlineAd").addEventListener("click", function () {
      if (!S.pendingOffline) return;
      var av = adAvailability(findAd("double_offline"));
      if (!av.ok) { toast(av.reason); return; }
      var p = S.ads.removeAds ? Promise.resolve({ status: "completed", placement: "double_offline", source: "remove_ads", transactionId: "rad-" + Date.now() + "-off" }) : M.showRewardedAd("double_offline");
      p.then(function (res) {
        if (!res || res.status !== "completed") { if (res && res.status === "cancelled") toast("광고를 그만봤어요. 보상은 그대로 있어요"); return; }
        if (M.isProcessed(res.transactionId)) return;
        M.markProcessed(res.transactionId);
        claimOffline(true);
      });
    });
    $("offlineLater").addEventListener("click", function () {
      closeOverlay("offlineOverlay");
      toast("오프라인 보상은 기록·출석 탭에 보관해 둘게요");
    });

    /* 출석 모달 */
    $("attendClaim").addEventListener("click", claimAttendance);
    $("attendClose").addEventListener("click", function () { closeOverlay("attendanceOverlay"); });

    /* 프레스티지 모달 */
    $("prestigeCancel").addEventListener("click", function () { closeOverlay("prestigeOverlay"); });
    $("prestigeGo").addEventListener("click", function () { if (canPrestige()) doPrestige(); else toast("아직 조건이 남아 있어요"); });

    /* 초기화 */
    $("resetCancel").addEventListener("click", function () { closeOverlay("resetOverlay"); });
    $("resetGo").addEventListener("click", function () {
      isResetting = true;
      hiddenAt = 0;
      try { localStorage.removeItem(D.game.saveKey); } catch (e) {}
      location.reload();
    });

    /* 오버레이 바깥 탭으로 닫기 (광고·결제 제외) */
    ["attendanceOverlay", "prestigeOverlay", "resetOverlay", "offlineOverlay"].forEach(function (id) {
      $(id).addEventListener("click", function (e) { if (e.target === $(id)) closeOverlay(id); });
    });

    /* 포인터 첫 제스처에서 오디오 깨우기용 (audio.js 가 자체 처리) */
    window.addEventListener("resize", function () { /* 씬 재측정 외 특별한 처리 없음 */ });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        hiddenAt = Date.now();
        S.comboTrack.count = 0; S.comboTrack.expireAt = 0;
        saveNow();
      } else {
        if (hiddenAt) {
          var elapsed = Math.floor((Date.now() - hiddenAt) / 1000);
          hiddenAt = 0;
          if (!S.pendingOffline) {
            var po = computePendingOffline(elapsed);
            if (po) { S.pendingOffline = po; showOfflineModal(); }
          }
        }
        lastTick = Date.now();
        applyPhase(true);
        renderAll();
      }
    });
    window.addEventListener("pagehide", function () { saveNow(); });
  }

  /* ============================================================
     19. 틱 루프
     ============================================================ */
  function tick() {
    var t = Date.now();
    var dt = Math.min(0.5, Math.max(0, (t - lastTick) / 1000));
    lastTick = t;

    /* 제작 완료: 100% 도달 즉시 자동 서빙 (연속 제작 ON이면 다음 잔 바로 시작) */
    if (S.prod && t >= S.prod.endsAt) {
      S.prod.ready = true;
      serveBrew(t);
      updateBarista();
    }
    /* 콤보 유지 시간 만료 (서빙 후 5초 창) */
    if (S.comboTrack.count > 0 && S.comboTrack.expireAt && t > S.comboTrack.expireAt && !rushActive(t)) {
      S.comboTrack.count = 0; S.comboTrack.expireAt = 0; renderAction();
    }
    /* 러시아워 종료 */
    endRushIfNeeded(t);

    /* 직원 자동 수익 */
    var baseRate = staffBaseRate();
    if (baseRate > 0) {
      var mult = tempMult(t);
      S.staffFrac += baseRate * dt;
      var whole = Math.floor(S.staffFrac);
      if (whole > 0) {
        S.staffFrac -= whole;
        S.coins += whole; S.stats.totalEarned += whole; S.stats.staffEarned += whole;
        addXp(whole);
      }
      if (mult > 1) {
        S.staffBonusFrac += baseRate * (mult - 1) * dt;
        var wb = Math.floor(S.staffBonusFrac);
        if (wb > 0) {
          S.staffBonusFrac -= wb;
          S.coins += wb; S.stats.totalEarned += wb; S.stats.staffEarned += wb;
        }
      }
    }

    /* 단골 체류 종료 */
    if (S.activeRegular && t >= S.activeRegular.until) hideRegular();

    /* 시간대 전환 */
    applyPhase(false);

    /* UI 갱신 */
    updateHUD();
    renderAction();
    if (Math.floor(t / 500) !== lastHud.badgeTick) {
      lastHud.badgeTick = Math.floor(t / 500);
      updateBadges();
    }
  }

  /* ============================================================
     20. 초기화
     ============================================================ */
  function init() {
    app = $("app"); scene = $("scene"); sheet = $("sheet"); sheetBody = $("sheetBody");
    sheetBackdrop = $("sheetBackdrop"); toastWrap = $("toasts");
    buildAwning();

    S = loadState();
    S.ads.usedDate = kstDateKey(Date.now());
    if (!S.ads.used) S.ads.used = {};

    if (audio) {
      var real = currentPhase(Date.now());
      audio.init({
        bgmEnabled: S.settings.bgmEnabled,
        bgmVolume: S.settings.bgmVolume,
        sfxEnabled: S.settings.sfxEnabled,
        sfxVolume: S.settings.sfxVolume,
        phase: real.id,
        onChange: function () { /* 볼륨·토글 상태는 S.settings 가 원본 */ }
      });
      audio.onPhase(real.id);
    }

    offlineOnLoad();
    S.lastSavedAt = Date.now();

    bindEvents();
    applyPhase(true);
    applyVisuals();
    if (rushActive(Date.now())) { rushWasActive = true; app.classList.add("rush-on"); }
    renderAll();
    lastTick = Date.now();

    setInterval(tick, 100);
    setInterval(function () { if (currentTab === "record") updateCountdowns(); }, 1000);
    setInterval(saveNow, 15000);

    if (S.pendingOffline) {
      setTimeout(function () { if (S.pendingOffline && !$("offlineOverlay").classList.contains("on")) showOfflineModal(); }, 500);
    } else if (!S.tutorialDone) {
      setTimeout(function () { toast("아래 커피 내리기 버튼을 눌러 첫 잔을 내려 보세요", "", 3200); }, 700);
    }
  }

  /* ============================================================
     21. 검증·테스트용 디버그 API
     ============================================================ */
  window.NoonCafeDebug = {
    getState: function () { return S; },
    setPhase: function (phase) {
      var p = findPhase(phase);
      S.clockBase = Date.now() - p.start * 1000;
      S.settings.previewPhase = null;
      applyPhase(true); renderSheetIfOpen(); return p.name;
    },
    preview: function (phase) { S.settings.previewPhase = phase || null; applyPhase(true); renderSheetIfOpen(); },
    grant: function (coins, xp) { S.coins += coins || 0; if (xp) addXp(xp); renderAll(); scheduleSave(); },
    setLevel: function (lv) {
      lv = clamp(Math.floor(lv), 1, 30);
      S.level = lv; S.xp = D.levels[lv - 1].xp;
      var newly = syncUnlocks(); applyVisuals(); renderAll(); scheduleSave();
      return newly;
    },
    unlockAll: function () {
      S.level = 30; S.xp = D.levels[29].xp;
      D.menus.forEach(function (m) { if (!S.menuLevels[m.id]) S.menuLevels[m.id] = 1; });
      D.staff.forEach(function (st) { if (!S.staff[st.id]) S.staff[st.id] = { level: 1 }; });
      D.interiors.forEach(function (it) { if (!S.interiors[it.id]) S.interiors[it.id] = { owned: true, placed: true }; });
      applyVisuals(); renderAll(); scheduleSave();
    },
    placeAllInteriors: function () {
      D.interiors.forEach(function (it) { S.interiors[it.id] = { owned: true, placed: true }; });
      applyVisuals(); renderAll(); scheduleSave();
    },
    finishBrew: function () {
      if (!S.prod) startBrew();
      if (S.prod) { S.prod.ready = true; S.prod.endsAt = Date.now() - 1; serveBrew(Date.now()); }
      renderAction(); updateBarista();
    },
    collect: function () { if (S.prod) serveBrew(Date.now()); },
    tap: function (x, y) { primaryTap(x, y); return S.prod ? { pct: brewProgressPct(Date.now()), endsAt: S.prod.endsAt, boosts: S.prod.boosts } : null; },
    patCat: function () { return patCat(Date.now()); },
    pokeRegular: function () { return pokeRegular(Date.now()); },
    setAutoBrew: function (on) {
      S.settings.autoBrew = !!on;
      if (S.settings.autoBrew && !S.prod) startBrew();
      renderAction(); scheduleSave(); return S.settings.autoBrew;
    },
    getProdPct: function () { return brewProgressPct(Date.now()); },
    triggerRush: function () { triggerRush(Date.now(), "debug"); },
    makeOffline: function (seconds) {
      var po = computePendingOffline(seconds || 7200);
      if (po) { S.pendingOffline = po; showOfflineModal(); }
      return po;
    },
    forceRegular: function (id) { return tryRegularVisit(Date.now(), id || "yunseul"); },
    openTab: function (tab) { openSheet(tab); },
    closeSheet: closeSheet,
    openAttendance: function () { renderAttendanceModal(); openOverlay("attendanceOverlay"); },
    openPrestige: function () { renderPrestigeModal(); openOverlay("prestigeOverlay"); },
    claimAttendance: claimAttendance,
    requestAd: requestAd,
    applyAdReward: function (id) { applyAdReward(id); },
    buyProduct: buyProduct,
    saveNow: saveNow,
    clearTransients: function () {
      bannerQueue = [];
      var el = $("levelBanner"); if (el) el.classList.remove("show");
      if (toastWrap) toastWrap.innerHTML = "";
    },
    refresh: function () { applyPhase(false); applyVisuals(); updateBoard(); renderAll(); },
    reload: function () { location.reload(); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
