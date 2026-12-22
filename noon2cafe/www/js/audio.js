"use strict";
/* ============================================================
   눈투나잇 카페 v2 — 사운드
   1) BGM: 로컬 MP3 1곡 기본 내장 + 시간대별 교체 슬롯(phase)
      - 기본곡 《Steam on the Window》 (Noon2Night, 자체 제작 음원)
      - TRACKS 에 phase:"sunset" / "night" 항목을 추가하고
        www/audio/ 에 파일을 넣으면 시간대 전환 시 3초 크로스페이드
   2) 효과음: WebAudio 합성 (커피 스팀 · 잔 부딪힘 · 동전 · 러시아워 차임 등)
      외부 파일·네트워크 요청 없음
   ============================================================ */
(function () {
  var TRACKS = [
    {
      id: "steam_on_the_window",
      phase: "base",
      title: "Steam on the Window",
      artist: "Noon2Night",
      album: "Warmth Under the Lamp",
      src: "audio/noon2night_cafe_bgm.mp3"
    }
    /* 교체 슬롯 예시:
    ,{ id: "golden_hour_latte", phase: "sunset", title: "Golden Hour Latte", artist: "Noon2Night", src: "audio/golden_hour_latte.mp3" }
    ,{ id: "moonlight_after_closing", phase: "night", title: "Moonlight After Closing", artist: "Noon2Night", src: "audio/moonlight_after_closing.mp3" }
    */
  ];

  var CROSSFADE_MS = 3000;
  var bgm = { enabled: true, volume: 0.55, unlocked: false, currentId: null, phase: "day" };
  var sfx = { enabled: true, volume: 0.6 };
  var players = [];      /* 두 개의 <audio> 를 번갈아 크로스페이드 */
  var activeSlot = 0;
  var fadeTimers = [null, null];
  var ctx = null;
  var noiseBuf = null;
  var bound = false;
  var onChange = null;

  function clamp01(v) { v = Number(v); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }

  function resolveTrack(phase) {
    var i, t;
    for (i = 0; i < TRACKS.length; i++) { t = TRACKS[i]; if (t.phase === phase) return t; }
    for (i = 0; i < TRACKS.length; i++) { t = TRACKS[i]; if (t.phase === "base") return t; }
    return TRACKS[0] || null;
  }

  function makePlayer(idx) {
    var a = document.createElement("audio");
    a.id = idx === 0 ? "bgmAudioA" : "bgmAudioB";
    a.preload = "auto";
    a.loop = true;
    a.setAttribute("playsinline", "");
    a.volume = 0;
    document.body.appendChild(a);
    players[idx] = a;
    return a;
  }

  function clearFade(idx) {
    if (fadeTimers[idx]) { clearInterval(fadeTimers[idx]); fadeTimers[idx] = null; }
  }

  function fade(idx, target, ms, done) {
    var a = players[idx];
    if (!a) { if (done) done(); return; }
    clearFade(idx);
    target = clamp01(target);
    if (ms <= 0) {
      try { a.volume = target; } catch (e) {}
      if (done) done();
      return;
    }
    var from = a.volume, start = Date.now();
    fadeTimers[idx] = setInterval(function () {
      var p = Math.min(1, (Date.now() - start) / ms);
      try { a.volume = clamp01(from + (target - from) * p); } catch (e) {}
      if (p >= 1) { clearFade(idx); if (done) done(); }
    }, 50);
  }

  function safePlay(a) {
    if (!a) return;
    try {
      var p = a.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (e) {}
  }

  function targetVol() { return bgm.enabled ? clamp01(bgm.volume) : 0; }

  function switchTrack(track, fadeMs) {
    if (!track) return;
    if (bgm.currentId === track.id && players[activeSlot]) {
      if (bgm.enabled) fade(activeSlot, targetVol(), 400);
      return;
    }
    var oldIdx = activeSlot;
    var newIdx = 1 - activeSlot;
    var a = players[newIdx];
    if (!a) return;
    clearFade(oldIdx);
    clearFade(newIdx);
    try { a.pause(); } catch (e) {}
    a.src = track.src;
    a.currentTime = 0;
    a.volume = 0;
    activeSlot = newIdx;
    bgm.currentId = track.id;
    if (bgm.enabled && bgm.unlocked) {
      safePlay(a);
      fade(newIdx, targetVol(), fadeMs == null ? CROSSFADE_MS : fadeMs);
    }
    var old = players[oldIdx];
    if (old && !old.paused) {
      fade(oldIdx, 0, fadeMs == null ? CROSSFADE_MS : fadeMs, function () {
        try { if (oldIdx !== activeSlot) old.pause(); } catch (e) {}
      });
    }
    emit();
  }

  function unlock() {
    if (bgm.unlocked) return;
    bgm.unlocked = true;
    if (bgm.enabled) {
      var a = players[activeSlot];
      var t = resolveTrack(bgm.phase);
      if (a && (!a.src || bgm.currentId !== (t && t.id))) {
        switchTrack(t, 1200);
      } else if (a) {
        safePlay(a);
        fade(activeSlot, targetVol(), 1200);
      }
    }
  }

  function setBgmEnabled(on) {
    bgm.enabled = !!on;
    var a = players[activeSlot];
    if (bgm.enabled) {
      bgm.unlocked = true;
      if (a) {
        if (a.paused) { safePlay(a); fade(activeSlot, targetVol(), 700); }
        else fade(activeSlot, targetVol(), 400);
      }
    } else if (a) {
      fade(activeSlot, 0, 300, function () { try { if (!bgm.enabled) a.pause(); } catch (e) {} });
    }
    emit();
  }

  function setBgmVolume(v) {
    bgm.volume = clamp01(v);
    if (bgm.enabled && players[activeSlot]) {
      clearFade(activeSlot);
      try { players[activeSlot].volume = clamp01(bgm.volume); } catch (e) {}
    }
    emit();
  }

  function setSfxEnabled(on) { sfx.enabled = !!on; emit(); }
  function setSfxVolume(v) { sfx.volume = clamp01(v); emit(); }

  function onPhase(phase) {
    bgm.phase = phase;
    var t = resolveTrack(phase);
    if (t && t.id !== bgm.currentId) switchTrack(t, CROSSFADE_MS);
    emit();
  }

  function onVisibility() {
    var a = players[activeSlot];
    if (!a) return;
    if (document.hidden) {
      clearFade(activeSlot);
      try { a.pause(); } catch (e) {}
    } else if (bgm.enabled && bgm.unlocked) {
      safePlay(a);
      fade(activeSlot, targetVol(), 700);
    }
  }

  function emit() {
    if (typeof onChange === "function") {
      onChange(getState());
    }
  }

  /* ---------- WebAudio 효과음 ---------- */
  function getCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function ensureRunning() {
    var c = getCtx();
    if (c && c.state === "suspended") { try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    return c;
  }

  function getNoise(c) {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(c.sampleRate * 1.2);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function tone(freq, start, dur, type, vol, slideTo) {
    var c = ensureRunning();
    if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    var t0 = c.currentTime + start;
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(start, dur, vol, f0, f1, q) {
    var c = ensureRunning();
    if (!c) return;
    var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = getNoise(c);
    var t0 = c.currentTime + start;
    bp.type = "bandpass";
    bp.Q.value = q || 0.8;
    bp.frequency.setValueAtTime(f0, t0);
    bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  var SFX = {
    tap: function (v) { tone(420, 0, 0.05, "sine", 0.06 * v, 300); },
    boost: function (v) {
      tone(780, 0, 0.045, "triangle", 0.055 * v, 1240);
      noise(0, 0.06, 0.035 * v, 2600, 4200, 1.8);
    },
    start: function (v) {
      noise(0, 0.42, 0.16 * v, 900, 300, 0.7);
      tone(196, 0, 0.16, "sine", 0.06 * v, 146);
      noise(0.18, 0.3, 0.1 * v, 1400, 600, 1.4);
    },
    ready: function (v) {
      tone(1568, 0, 0.16, "sine", 0.08 * v);
      tone(2093, 0.07, 0.2, "sine", 0.06 * v);
      noise(0, 0.08, 0.05 * v, 3200, 1800, 2.2);
    },
    sale: function (v) {
      tone(988, 0, 0.09, "triangle", 0.09 * v);
      tone(1319, 0.06, 0.14, "triangle", 0.08 * v);
      tone(1760, 0.13, 0.18, "sine", 0.05 * v);
    },
    tip: function (v) {
      tone(1047, 0, 0.12, "triangle", 0.08 * v);
      tone(1319, 0.07, 0.12, "triangle", 0.08 * v);
      tone(1568, 0.14, 0.16, "triangle", 0.08 * v);
      tone(2093, 0.21, 0.22, "sine", 0.06 * v);
    },
    rush: function (v) {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.075, 0.34, "triangle", 0.085 * v); });
      noise(0, 0.6, 0.05 * v, 4000, 7000, 1.2);
      tone(1568, 0.42, 0.5, "sine", 0.05 * v);
    },
    levelup: function (v) {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.09, 0.42, "triangle", 0.085 * v); });
      tone(1319, 0.4, 0.5, "sine", 0.06 * v);
    },
    prestige: function (v) {
      [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.11, 0.7, "triangle", 0.09 * v); });
    },
    error: function (v) { tone(180, 0, 0.16, "sine", 0.07 * v, 120); },
    meow: function (v) {
      tone(660, 0, 0.22, "sine", 0.05 * v, 880);
      tone(880, 0.2, 0.3, "sine", 0.045 * v, 520);
    },
    coin: function (v) { tone(1175, 0, 0.06, "square", 0.03 * v); tone(1568, 0.05, 0.1, "triangle", 0.05 * v); }
  };

  function playSfx(name, mult) {
    if (!sfx.enabled) return;
    var fn = SFX[name];
    if (!fn) return;
    var v = clamp01(sfx.volume) * (typeof mult === "number" ? mult : 1);
    try { fn(v); } catch (e) {}
  }

  function getState() {
    var t = null;
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === bgm.currentId) t = TRACKS[i];
    if (!t) t = resolveTrack(bgm.phase);
    var a = players[activeSlot];
    return {
      bgmEnabled: bgm.enabled, bgmVolume: bgm.volume,
      sfxEnabled: sfx.enabled, sfxVolume: sfx.volume,
      unlocked: bgm.unlocked, playing: !!(a && !a.paused),
      track: t ? { id: t.id, title: t.title, artist: t.artist, album: t.album, src: t.src } : null,
      trackIsMoodSlot: !!(t && t.phase === bgm.phase),
      moodTitle: null
    };
  }

  function init(options) {
    options = options || {};
    bgm.enabled = options.bgmEnabled !== false;
    bgm.volume = clamp01(typeof options.bgmVolume === "number" ? options.bgmVolume : 0.55);
    sfx.enabled = options.sfxEnabled !== false;
    sfx.volume = clamp01(typeof options.sfxVolume === "number" ? options.sfxVolume : 0.6);
    bgm.phase = options.phase || "day";
    onChange = typeof options.onChange === "function" ? options.onChange : null;

    if (!players.length) { makePlayer(0); makePlayer(1); }
    var t = resolveTrack(bgm.phase);
    if (t) {
      bgm.currentId = t.id;
      players[0].src = t.src;
    }
    if (!bound) {
      bound = true;
      ["pointerdown", "touchstart", "keydown"].forEach(function (evt) {
        window.addEventListener(evt, unlock, { capture: true, passive: true });
      });
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("pagehide", function () {
        var a = players[activeSlot];
        if (a && !a.paused) { clearFade(activeSlot); try { a.pause(); } catch (e) {} }
      });
      window.addEventListener("pageshow", function () {
        var a = players[activeSlot];
        if (bgm.enabled && bgm.unlocked && a && a.paused) { safePlay(a); fade(activeSlot, targetVol(), 600); }
      });
    }
    emit();
  }

  window.NoonCafeAudio = {
    TRACKS: TRACKS,
    init: init,
    setBgmEnabled: setBgmEnabled,
    setBgmVolume: setBgmVolume,
    setSfxEnabled: setSfxEnabled,
    setSfxVolume: setSfxVolume,
    playSfx: playSfx,
    onPhase: onPhase,
    resolveTrack: resolveTrack,
    getState: getState
  };
})();
