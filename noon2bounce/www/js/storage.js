"use strict";
/* ============================================================
   눈투바운스 · 네온 갤러그 — 로컬 세이브 (localStorage)
   저장 항목: 최고 점수, 최고 웨이브, 보유 코인, 기체 업그레이드
              (화력/연사/쉴드/피버 충전), 사운드 설정, 광고 제거 여부,
              확정 부품(parts: 탄 궤적 외형 해금), 누적 통계(킬·그레이즈·박자 타격·노피격 웨이브)
   - 저장 키: noon2bounce_shooter_save_v1 (v1 세이브와 호환 유지)
   - 손상된 JSON·타입 불일치가 있어도 기본값으로 안전하게 복구
   ============================================================ */
(function(){
  var KEY = "noon2bounce_shooter_save_v1";

  var DEFAULTS = {
    version: 2,
    bestScore: 0,
    bestWave: 1,
    coins: 0,
    upgrades: { power: 0, rapid: 0, shield: 0, fever: 0 },
    settings: { bgmOn: true, muted: false, volume: 0.65 },
    adFree: false,
    parts: 0,
    stats: { totalKills: 0, totalGames: 0, bestCombo: 0, grazes: 0, beatHits: 0, perfectWaves: 0 }
  };

  /* 0-index 레벨(0 = Lv.1, 9 = Lv.10) — 기획서 밸런스 표 기준 10레벨 */
  var UPGRADE_MAX = { power: 9, rapid: 9, shield: 9, fever: 9 };

  function clone(o){ return JSON.parse(JSON.stringify(o)); }

  function num(v, fallback, min, max){
    v = Number(v);
    if(!isFinite(v)) return fallback;
    if(typeof min === "number" && v < min) v = min;
    if(typeof max === "number" && v > max) v = max;
    return v;
  }

  function normalize(raw){
    var out = clone(DEFAULTS);
    if(!raw || typeof raw !== "object") return out;

    out.bestScore = Math.floor(num(raw.bestScore, 0, 0, 999999999));
    out.bestWave = Math.floor(num(raw.bestWave, 1, 1, 9999));
    out.coins = Math.floor(num(raw.coins, 0, 0, 99999999));

    var u = raw.upgrades && typeof raw.upgrades === "object" ? raw.upgrades : {};
    Object.keys(UPGRADE_MAX).forEach(function(k){
      out.upgrades[k] = Math.floor(num(u[k], 0, 0, UPGRADE_MAX[k]));
    });

    var s = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    out.settings.bgmOn = s.bgmOn !== false;
    out.settings.muted = s.muted === true;
    out.settings.volume = num(s.volume, DEFAULTS.settings.volume, 0, 1);

    out.adFree = raw.adFree === true;
    out.parts = Math.floor(num(raw.parts, 0, 0, 99999));

    var st = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
    out.stats.totalKills = Math.floor(num(st.totalKills, 0, 0, 999999999));
    out.stats.totalGames = Math.floor(num(st.totalGames, 0, 0, 9999999));
    out.stats.bestCombo = Math.floor(num(st.bestCombo, 0, 0, 50));
    out.stats.grazes = Math.floor(num(st.grazes, 0, 0, 9999999));
    out.stats.beatHits = Math.floor(num(st.beatHits, 0, 0, 9999999));
    out.stats.perfectWaves = Math.floor(num(st.perfectWaves, 0, 0, 9999999));

    return out;
  }

  function load(){
    try{
      var text = window.localStorage.getItem(KEY);
      if(!text) return normalize(null);
      return normalize(JSON.parse(text));
    }catch(err){
      return normalize(null);
    }
  }

  function save(data){
    try{
      window.localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    }catch(err){
      return false;
    }
  }

  window.Noon2BounceStorage = {
    KEY: KEY,
    UPGRADE_MAX: UPGRADE_MAX,
    defaults: function(){ return clone(DEFAULTS); },
    normalize: normalize,
    load: load,
    save: save
  };
})();
