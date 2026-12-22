"use strict";
/* ============================================================
   눈투바운스 · 네온 갤러그 v2 — 오디오 엔진 (듀얼 트랙 BGM + FFT 비트 감지)
   ------------------------------------------------------------
   1) 실제 보컬 트랙 2곡 (Noon2Bounce Original):
      · NEON RUSH       → 타이틀 · 일반 웨이브 · 피버 모드 (무한 루프)
      · BREAK THE GRID  → 보스전 (WAVE 3·6·9…) 진입 시 0.8초 크로스페이드
      · 보스 격파 시 NEON RUSH로 부드럽게 복귀
   2) 재생 경로
      · WebAudio: 두 MP3를 디코딩해 루프 BufferSource + GainNode 크로스페이드
        (AnalyserNode FFT로 pulse / bassEnergy / 16밴드 스펙트럼 실시간 계산)
      · <audio> 요소 폴백: AudioContext가 없는 환경에서도 첫 터치 후 재생·크로스페이드
      · 내장 132 BPM 신스 비트: MP3 로드 실패 시 폴백 (파일 용량 0KB)
   3) 효과음: 발사 / 피격 / 폭발 / 파워업 / 피버 / 보스 등장 / 노바 밤 등.
   ============================================================ */
(function(){

  /* ▼▼ 실제 음원 설정 (assets/ 상대경로) ▼▼ */
  var TRACK_URLS = {
    neon: "assets/neon_rush.mp3",
    boss: "assets/break_the_grid.mp3"
  };
  var TRACK_NAMES = {
    neon: "NEON RUSH",
    boss: "BREAK THE GRID"
  };
  var CREDIT = "Noon2Bounce Original";
  var CROSSFADE = 0.8;          /* 보스전 전환 크로스페이드(초) */

  var BPM = 132;
  var BEAT = 60 / BPM;          /* 0.4545s */
  var STEP = BEAT / 4;          /* 16분음표 0.1136s */
  var LOOP_STEPS = 16 * 8;      /* 8마디 루프 = 256스텝 ≈ 29.1초 */

  /* 코드 진행: Am - Am - F - F - C - C - G - G */
  var CHORDS = [
    { root: 45, notes: [57, 60, 64, 69] }, /* Am */
    { root: 45, notes: [57, 60, 64, 69] },
    { root: 41, notes: [53, 57, 60, 65] }, /* F  */
    { root: 41, notes: [53, 57, 60, 65] },
    { root: 48, notes: [60, 64, 67, 72] }, /* C  */
    { root: 48, notes: [60, 64, 67, 72] },
    { root: 43, notes: [55, 59, 62, 67] }, /* G  */
    { root: 43, notes: [55, 59, 62, 67] }
  ];
  var ARP_PATTERN = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1];
  var BASS_OCT = [0, 0, 12, 0, 0, 0, 12, 0];
  var STAB_STEPS = [2, 6, 10, 14];

  var ctx = null;
  var masterGain = null;
  var musicBus = null;      /* 트랙(파일/신스) 공통 버스 → AnalyserNode */
  var synthOut = null;      /* 신스 전용 출력 게인 */
  var sfxBus = null;
  var analyser = null;
  var freqData = null;
  var noiseBuf = null;
  var bassPump = null;      /* 사이드체인 펌핑 */

  var state = {
    started: false,
    mode: "synth",          /* "synth" | "file" | "element" */
    bgmOn: true,
    muted: false,
    volume: 0.65,
    activeTrack: "neon",
    requestedTrack: "neon",
    lastSwitch: null,
    switchCount: 0
  };

  var schedulerTimer = null;
  var nextStepTime = 0;
  var stepIndex = 0;

  /* 트랙 2개의 상태 (디코딩 버퍼 또는 <audio> 요소) */
  function makeTrack(key){
    return {
      key: key,
      url: TRACK_URLS[key],
      name: TRACK_NAMES[key],
      buffer: null,
      loading: false,
      loaded: false,
      failed: false,
      duration: 0,
      source: null,          /* WebAudio BufferSource */
      gain: null,            /* WebAudio GainNode */
      startedAt: 0,
      el: null,              /* <audio> 폴백 요소 */
      elReady: false,
      elFailed: false
    };
  }
  var tracks = { neon: makeTrack("neon"), boss: makeTrack("boss") };
  var bossStopTimer = null;
  var elFadeTimer = null;
  var elementModeRequested = false;

  /* 비트 감지 시각화 상태 */
  var bands = new Float32Array(16);
  var visual = {
    pulse: 0,
    bassEnergy: 0,
    midEnergy: 0,
    highEnergy: 0,
    beatPhase: 0,
    live: false,
    bpm: BPM,
    bands: bands
  };
  var bassPrev = 0;
  var fluxPulse = 0;
  var lastFluxPulseAt = 0;

  /* SFX 스로틀 */
  var lastShootAt = 0;
  var lastHitAt = 0;

  function now(){ return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function mtof(m){ return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp01(v){ return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t){ return a + (b - a) * t; }

  /* ------------------------------------------------------------
     AudioContext 생성 (첫 사용자 제스처에서 호출)
     ------------------------------------------------------------ */
  function ensureCtx(){
    if(ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{
      ctx = new AC();
    }catch(err){
      ctx = null;
      return null;
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = state.muted ? 0 : state.volume;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.72;
    freqData = new Uint8Array(analyser.frequencyBinCount);

    musicBus = ctx.createGain();
    musicBus.gain.value = state.bgmOn ? 0.9 : 0;

    synthOut = ctx.createGain();
    synthOut.gain.value = 1;

    bassPump = ctx.createGain();
    bassPump.gain.value = 1;

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;

    synthOut.connect(musicBus);
    bassPump.connect(synthOut);
    musicBus.connect(analyser);
    analyser.connect(masterGain);
    sfxBus.connect(masterGain);
    masterGain.connect(ctx.destination);

    /* 트랙별 GainNode (크로스페이드용) */
    ["neon", "boss"].forEach(function(k){
      var t = tracks[k];
      t.gain = ctx.createGain();
      t.gain.gain.value = 0;
      t.gain.connect(musicBus);
    });

    /* 1초 화이트 노이즈 버퍼 (하이햇·스네어·폭발용) */
    var len = Math.floor(ctx.sampleRate * 1.0);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for(var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    return ctx;
  }

  /* ------------------------------------------------------------
     내장 132 BPM EDM 신스 — 스케줄러 (MP3 로드 실패 시 폴백)
     ------------------------------------------------------------ */
  function playKick(t, vel){
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(168, t);
    o.frequency.exponentialRampToValueAtTime(54, t + 0.10);
    o.frequency.exponentialRampToValueAtTime(43, t + 0.26);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.92 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.30 * vel, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g);
    g.connect(musicBus);
    o.start(t);
    o.stop(t + 0.30);

    /* 클릭 트랜지언트 */
    if(noiseBuf){
      var n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      var hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2600;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.15 * vel, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
      n.connect(hp); hp.connect(ng); ng.connect(musicBus);
      n.start(t, Math.random() * 0.4, 0.03);
    }

    /* 사이드체인 펌핑: 킥이 칠 때 베이스·스탭을 잠시 눌러준다 */
    if(bassPump && bassPump.gain){
      try{
        bassPump.gain.cancelScheduledValues(t);
        bassPump.gain.setValueAtTime(0.22, t);
        bassPump.gain.linearRampToValueAtTime(1.0, t + 0.19);
      }catch(e){}
    }
  }

  function playClap(t, vel){
    if(!noiseBuf) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1750;
    bp.Q.value = 0.9;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.30 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    n.connect(bp); bp.connect(g); g.connect(musicBus);
    n.start(t, Math.random() * 0.3, 0.22);

    var o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.10);
    o.connect(og); og.connect(musicBus);
    o.start(t); o.stop(t + 0.12);
  }

  function playHat(t, vel, open){
    if(!noiseBuf) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7600;
    var g = ctx.createGain();
    var dur = open ? 0.13 : 0.035;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((open ? 0.11 : 0.075) * vel, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp); hp.connect(g); g.connect(musicBus);
    n.start(t, Math.random() * 0.5, dur + 0.02);
  }

  function playBass(t, midi, vel, dur){
    var f = mtof(midi);
    var o1 = ctx.createOscillator();
    o1.type = "sawtooth";
    o1.frequency.value = f;
    var o2 = ctx.createOscillator();
    o2.type = "square";
    o2.frequency.value = f / 2;
    var g2 = ctx.createGain();
    g2.gain.value = 0.5;
    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 5;
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(170, t + dur * 0.9);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25 * vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(lp);
    o2.connect(g2); g2.connect(lp);
    lp.connect(g); g.connect(bassPump);
    o1.start(t); o1.stop(t + dur + 0.02);
    o2.start(t); o2.stop(t + dur + 0.02);
  }

  /* 아르페지오 리드 (딜레이 버스 포함) */
  var arpDelay = null;
  function ensureArpDelay(){
    if(arpDelay || !ctx) return;
    arpDelay = ctx.createDelay(1.0);
    arpDelay.delayTime.value = STEP * 3; /* 점8분 딜레이 */
    var fb = ctx.createGain();
    fb.gain.value = 0.32;
    var wet = ctx.createGain();
    wet.gain.value = 0.34;
    arpDelay.connect(fb); fb.connect(arpDelay);
    arpDelay.connect(wet); wet.connect(musicBus);
  }

  function playArp(t, midi, vel, bright){
    ensureArpDelay();
    var f = mtof(midi);
    var o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    var o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = f * 2;
    var g2 = ctx.createGain();
    g2.gain.value = 0.25;
    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(bright ? 3200 : 2300, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.12);
    lp.Q.value = 3;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    var out = ctx.createGain();
    out.gain.value = 1;
    o.connect(lp);
    o2.connect(g2); g2.connect(lp);
    lp.connect(g); g.connect(out);
    out.connect(synthOut);
    if(arpDelay) out.connect(arpDelay);
    o.start(t); o.stop(t + 0.2);
    o2.start(t); o2.stop(t + 0.2);
  }

  function playStab(t, notes, vel){
    for(var i = 0; i < notes.length; i++){
      var f = mtof(notes[i]);
      for(var d = 0; d < 2; d++){
        var o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f * (d === 0 ? 0.996 : 1.004);
        var lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1500;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.045 * vel, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        o.connect(lp); lp.connect(g); g.connect(bassPump);
        o.start(t); o.stop(t + 0.16);
      }
    }
  }

  function playCrash(t, vel){
    if(!noiseBuf) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 5200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14 * vel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    n.connect(hp); hp.connect(g); g.connect(musicBus);
    n.start(t, Math.random() * 0.3, 0.6);
  }

  function scheduleStep(s, t){
    var loopStep = ((s % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
    var bar = Math.floor(loopStep / 16);
    var st = loopStep % 16;
    var chord = CHORDS[bar];
    var energy = bar >= 4 ? 1 : (bar >= 2 ? 0.92 : 0.85);

    /* 킥: 4온더플로어 (+ 후반부 16분 고스트) */
    if(st % 4 === 0) playKick(t, energy);
    if(bar >= 4 && st === 14) playKick(t, 0.55);

    /* 스네어/클랩: 2·4박 */
    if(st === 4 || st === 12) playClap(t, 0.95);

    /* 하이햇: 8분 강 + 16분 고스트 */
    if(st % 2 === 0) playHat(t, st % 4 === 2 ? 0.95 : 0.6, false);
    else playHat(t, 0.42, false);
    if(st === 14) playHat(t, 0.75, true);

    /* 베이스: 8분 드라이브 + 옥타브 점프 */
    if(st % 2 === 0){
      var s8 = st / 2;
      var bm = chord.root + BASS_OCT[s8];
      playBass(t, bm, energy, STEP * 1.7);
    }

    /* 아르페지오 리드: 16분 */
    var arpNote = chord.notes[ARP_PATTERN[st]] + (bar >= 4 && st % 4 === 3 ? 12 : 0);
    playArp(t, arpNote, (st % 4 === 0 ? 1.0 : 0.72) * energy, bar >= 4);

    /* 코드 스탭: 오프비트 */
    if(STAB_STEPS.indexOf(st) !== -1 && bar >= 1){
      playStab(t, chord.notes, 0.9);
    }

    /* 크래시: 루프 4마디마다 */
    if(loopStep === 0 || loopStep === 64) playCrash(t, 0.9);
  }

  function schedulerTick(){
    if(!ctx || !state.started || state.mode !== "synth") return;
    var nowT = ctx.currentTime;
    if(nextStepTime < nowT - 0.05){
      /* 탭 비활성 등으로 스케줄러가 밀렸으면 현재 시각으로 재동기화 */
      nextStepTime = nowT + 0.05;
    }
    while(nextStepTime < nowT + 0.12){
      scheduleStep(stepIndex, nextStepTime);
      nextStepTime += STEP;
      stepIndex = (stepIndex + 1) % LOOP_STEPS;
    }
  }

  function startScheduler(){
    if(!ctx) return;
    if(schedulerTimer) clearInterval(schedulerTimer);
    nextStepTime = ctx.currentTime + 0.08;
    stepIndex = 0;
    schedulerTimer = setInterval(schedulerTick, 25);
  }
  function stopScheduler(){
    if(schedulerTimer){ clearInterval(schedulerTimer); schedulerTimer = null; }
  }

  /* ------------------------------------------------------------
     실제 MP3 트랙 로드 (WebAudio 디코딩)
     ------------------------------------------------------------ */
  function loadTrack(key){
    var t = tracks[key];
    if(!ctx || t.loading || t.loaded || t.failed) return;
    t.loading = true;
    fetch(t.url)
      .then(function(r){ if(!r.ok) throw new Error("track http " + r.status); return r.arrayBuffer(); })
      .then(function(ab){ return new Promise(function(res, rej){ ctx.decodeAudioData(ab, res, rej); }); })
      .then(function(buf){
        t.loading = false;
        t.loaded = true;
        t.buffer = buf;
        t.duration = buf.duration;
        onTrackReady(key);
      })
      .catch(function(){
        t.loading = false;
        t.failed = true;
        onTrackFailed(key);
      });
  }

  function onTrackReady(key){
    if(state.mode === "synth" && tracks.neon.loaded){
      enterFileMode();
    }
    if(state.mode === "file" && state.started){
      if(state.requestedTrack === key){
        applyTrackSwitch(key, true);
      }else if(key === "neon" && !tracks.neon.source){
        /* 현재 보스 트랙이 먼저 준비된 경우에도 네온 트랙은 대기 상태로 준비 */
        ensureSource("neon");
        setGain("neon", 0, 0);
      }
    }
  }

  function onTrackFailed(key){
    if(key === "neon"){
      /* 디코딩 실패 시 <audio> 요소 재생으로 한 번 더 시도 */
      if(!elementModeRequested) startElementMode();
      else enterSynthMode();
    }
  }

  function enterFileMode(){
    if(!ctx || !tracks.neon.loaded) return;
    stopScheduler();
    if(synthOut) synthOut.gain.value = 0;
    state.mode = "file";
    state.activeTrack = state.requestedTrack;
    /* NEON RUSH는 루프 소스로 계속 유지, 보스 트랙은 필요 시 시작 */
    ensureSource("neon");
    if(state.started){
      if(state.activeTrack === "boss" && tracks.boss.loaded){
        applyTrackSwitch("boss", true);
      }else{
        state.activeTrack = "neon";
        setGain("neon", 1, 0);
        setGain("boss", 0, 0);
      }
    }
  }

  function enterSynthMode(){
    if(state.mode === "synth") { if(state.started && !schedulerTimer) startScheduler(); return; }
    stopAllTrackAudio();
    state.mode = "synth";
    state.activeTrack = "neon";
    if(synthOut) synthOut.gain.value = 1;
    if(state.started) startScheduler();
  }

  function ensureSource(key){
    var t = tracks[key];
    if(!ctx || !t.buffer || !t.gain) return null;
    if(t.source) return t.source;
    var src = ctx.createBufferSource();
    src.buffer = t.buffer;
    src.loop = true;
    src.connect(t.gain);
    try{ src.start(0); }catch(e){}
    t.source = src;
    t.startedAt = ctx.currentTime;
    return src;
  }

  function stopSource(key){
    var t = tracks[key];
    if(t.source){
      try{ t.source.stop(); }catch(e){}
      try{ t.source.disconnect(); }catch(e){}
      t.source = null;
    }
  }

  function setGain(key, value, rampSec){
    var t = tracks[key];
    if(!t.gain || !ctx) return;
    var g = t.gain.gain;
    var nowT = ctx.currentTime;
    try{
      if(g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(nowT);
      else { g.cancelScheduledValues(nowT); g.setValueAtTime(g.value, nowT); }
      if(rampSec > 0){
        g.setValueAtTime(g.value, nowT);
        g.linearRampToValueAtTime(value, nowT + rampSec);
      }else{
        g.setValueAtTime(value, nowT);
      }
    }catch(e){
      try{ g.value = value; }catch(e2){}
    }
  }

  /* ------------------------------------------------------------
     <audio> 요소 폴백 (AudioContext가 없는 환경 · 첫 터치 후 재생)
     ------------------------------------------------------------ */
  function ensureAudioElements(){
    ["neon", "boss"].forEach(function(k){
      var t = tracks[k];
      if(t.el) return;
      try{
        var a = document.createElement("audio");
        a.src = t.url;
        a.loop = true;
        a.preload = "auto";
        a.playsInline = true;
        a.setAttribute("playsinline", "");
        a.volume = 0;
        a.addEventListener("loadeddata", function(){ t.elReady = true; });
        a.addEventListener("canplaythrough", function(){ t.elReady = true; });
        a.addEventListener("error", function(){
          t.elFailed = true;
          if(k === "neon"){
            if(tracks.boss.elFailed || !tracks.boss.el) enterSynthMode();
            else enterSynthMode();
          }
        });
        t.el = a;
        try{ a.load(); }catch(e){}
      }catch(e){
        t.elFailed = true;
      }
    });
  }

  function startElementMode(){
    if(elementModeRequested) return;
    elementModeRequested = true;
    ensureAudioElements();
    if(tracks.neon.elFailed){
      enterSynthMode();
      return;
    }
    stopScheduler();
    if(synthOut) synthOut.gain.value = 0;
    state.mode = "element";
    state.activeTrack = state.requestedTrack;
    if(state.started) elementFadeTo(state.activeTrack, false);
  }

  function elementTargetVolume(){
    if(!state.bgmOn || state.muted) return 0;
    return clamp01(state.volume * 0.9);
  }

  function elementFadeTo(key, restartTarget){
    ensureAudioElements();
    var target = tracks[key];
    if(!target || !target.el) { enterSynthMode(); return; }
    if(restartTarget || key === "boss"){
      try{ target.el.currentTime = 0; }catch(e){}
    }
    try{
      var pr = target.el.play();
      if(pr && pr.catch) pr.catch(function(){});
    }catch(e){}

    if(elFadeTimer){ clearInterval(elFadeTimer); elFadeTimer = null; }
    var t0 = now();
    var from = { neon: tracks.neon.el ? tracks.neon.el.volume : 0, boss: tracks.boss.el ? tracks.boss.el.volume : 0 };
    var goal = elementTargetVolume();

    function step(){
      var p = Math.min(1, (now() - t0) / (CROSSFADE * 1000));
      ["neon", "boss"].forEach(function(k){
        var tk = tracks[k];
        if(!tk.el) return;
        var to = (k === key) ? goal : 0;
        var v = lerp(from[k], to, p);
        try{ tk.el.volume = clamp01(v); }catch(e){}
      });
      if(p >= 1){
        clearInterval(elFadeTimer);
        elFadeTimer = null;
        if(key !== "boss" && tracks.boss.el){
          try{ tracks.boss.el.pause(); tracks.boss.el.currentTime = 0; }catch(e){}
        }
      }
    }
    if(!state.started){
      step();
      return;
    }
    step();
    elFadeTimer = setInterval(step, 40);
  }

  function applyElementVolumes(){
    if(state.mode !== "element") return;
    if(elFadeTimer) return; /* 페이드 중에는 페이드 루프가 볼륨을 갱신 */
    var goal = elementTargetVolume();
    ["neon", "boss"].forEach(function(k){
      var tk = tracks[k];
      if(!tk.el) return;
      try{ tk.el.volume = (k === state.activeTrack) ? goal : 0; }catch(e){}
    });
  }

  /* ------------------------------------------------------------
     트랙 전환 (크로스페이드 0.8초)
     ------------------------------------------------------------ */
  function applyTrackSwitch(key, fromUserAction){
    if(key !== "neon" && key !== "boss") return;
    var prev = state.activeTrack;
    state.activeTrack = key;

    if(state.mode === "file" && ctx){
      var target = tracks[key];
      if(key === "boss" && !target.loaded){
        /* 보스 트랙이 아직 준비 전이면 준비되는 대로 전환 (NEON RUSH 유지) */
        state.activeTrack = prev;
        return;
      }
      if(key === "boss"){
        stopSource("boss");
        if(bossStopTimer){ clearTimeout(bossStopTimer); bossStopTimer = null; }
        ensureSource("boss");
        setGain("neon", 0, CROSSFADE);
        setGain("boss", 1, CROSSFADE);
      }else{
        ensureSource("neon");
        setGain("boss", 0, CROSSFADE);
        setGain("neon", 1, CROSSFADE);
        if(bossStopTimer) clearTimeout(bossStopTimer);
        bossStopTimer = setTimeout(function(){
          bossStopTimer = null;
          if(state.activeTrack !== "boss") stopSource("boss");
        }, CROSSFADE * 1000 + 150);
      }
    }else if(state.mode === "element"){
      elementFadeTo(key, key === "boss");
    }else{
      /* 신스 모드에서는 전환할 파일이 없으므로 상태만 기록 */
    }

    if(prev !== key || fromUserAction){
      state.switchCount += 1;
      state.lastSwitch = {
        from: prev,
        to: key,
        track: TRACK_NAMES[key],
        crossfadeMs: Math.round(CROSSFADE * 1000),
        at: Math.round(now()),
        mode: state.mode
      };
    }
  }

  function setTrack(key){
    if(key !== "neon" && key !== "boss") return;
    if(state.requestedTrack === key) return;
    state.requestedTrack = key;
    state.lastSwitch = {
      from: state.activeTrack,
      to: key,
      track: TRACK_NAMES[key],
      crossfadeMs: Math.round(CROSSFADE * 1000),
      at: Math.round(now()),
      mode: state.mode
    };
    state.switchCount += 1;
    if(state.started && (state.mode === "file" || state.mode === "element")){
      applyTrackSwitch(key, true);
    }else if(!state.started){
      state.activeTrack = key;
    }
  }

  function stopAllTrackAudio(){
    ["neon", "boss"].forEach(function(k){
      stopSource(k);
      var t = tracks[k];
      if(t.gain && ctx){
        try{ t.gain.gain.cancelScheduledValues(ctx.currentTime); t.gain.gain.value = 0; }catch(e){}
      }
      if(t.el){
        try{ t.el.pause(); t.el.currentTime = 0; t.el.volume = 0; }catch(e){}
      }
    });
    if(elFadeTimer){ clearInterval(elFadeTimer); elFadeTimer = null; }
  }

  /* ------------------------------------------------------------
     시작 · 해제
     ------------------------------------------------------------ */
  function start(){
    if(state.started) return true;

    var c = ensureCtx();
    if(!c){
      /* AudioContext 미지원 환경 → <audio> 요소 폴백 */
      state.started = true;
      startElementMode();
      bindLifecycle();
      return true;
    }

    state.started = true;
    /* MP3 준비 전까지 내장 신스가 바로 소리를 내도록 */
    state.mode = "synth";
    if(synthOut) synthOut.gain.value = 1;
    startScheduler();
    loadTrack("neon");
    loadTrack("boss");
    bindLifecycle();
    return true;
  }

  var lifecycleBound = false;
  function bindLifecycle(){
    if(lifecycleBound) return;
    lifecycleBound = true;
    document.addEventListener("visibilitychange", function(){
      if(document.hidden){
        if(ctx && ctx.state === "running"){ try{ ctx.suspend(); }catch(e){} }
        if(state.mode === "element"){
          ["neon", "boss"].forEach(function(k){
            if(tracks[k].el && !tracks[k].el.paused){ try{ tracks[k].el.pause(); }catch(e){} }
          });
        }
      }else{
        if(state.started && ctx && ctx.state === "suspended"){ try{ ctx.resume(); }catch(e){} }
        if(state.started && state.mode === "element"){
          var t = tracks[state.activeTrack];
          if(t && t.el){
            try{
              var pr = t.el.play();
              if(pr && pr.catch) pr.catch(function(){});
            }catch(e){}
          }
        }
      }
    });
  }

  /* 첫 사용자 제스처(터치/클릭/키)에서 호출 */
  function unlock(){
    var c = ensureCtx();
    if(c && c.state === "suspended"){
      try{ c.resume(); }catch(e){}
    }
    if(!state.started) start();
    else if(state.mode === "element"){
      var t = tracks[state.activeTrack];
      if(t && t.el && t.el.paused){
        try{
          var pr = t.el.play();
          if(pr && pr.catch) pr.catch(function(){});
        }catch(e){}
      }
    }
    return true;
  }

  /* ------------------------------------------------------------
     FFT 비트 감지 + 시각화 데이터 갱신 (매 프레임 호출)
     ------------------------------------------------------------ */
  function currentMusicTime(){
    if(state.started){
      if(state.mode === "file"){
        var t = tracks[state.activeTrack] || tracks.neon;
        if(t.source && ctx) return Math.max(0, ctx.currentTime - t.startedAt);
      }else if(state.mode === "element"){
        var te = tracks[state.activeTrack] || tracks.neon;
        if(te.el && isFinite(te.el.currentTime)) return te.el.currentTime;
      }else if(ctx){
        return ctx.currentTime;
      }
    }
    return now() / 1000;
  }

  function update(dt){
    if(dt > 0.1) dt = 0.1;
    var t = now() / 1000;

    /* 음악 시계 기반 박자 위상 */
    var musicTime = currentMusicTime();
    var beatPos = musicTime / BEAT;
    var beatPhase = beatPos - Math.floor(beatPos);
    visual.beatPhase = beatPhase;
    var clockPulse = Math.pow(1 - beatPhase, 3);

    var bass = 0, mid = 0, high = 0, live = false;

    if(analyser && freqData && ctx && state.started && state.bgmOn && ctx.state === "running"){
      analyser.getByteFrequencyData(freqData);
      /* fftSize 1024 → 512 bin, 44.1kHz 기준 bin 폭 ≈ 43.1Hz */
      var binHz = (ctx.sampleRate / 2) / freqData.length;
      var b0 = Math.max(1, Math.floor(40 / binHz));
      var b1 = Math.min(freqData.length - 1, Math.ceil(200 / binHz));
      var m1 = Math.min(freqData.length - 1, Math.ceil(2400 / binHz));
      var h1 = Math.min(freqData.length - 1, Math.ceil(10000 / binHz));

      var sum = 0, n = 0;
      for(var i = b0; i <= b1; i++){ sum += freqData[i]; n++; }
      bass = n ? (sum / n) / 255 : 0;

      sum = 0; n = 0;
      for(i = b1 + 1; i <= m1; i++){ sum += freqData[i]; n++; }
      mid = n ? (sum / n) / 255 : 0;

      sum = 0; n = 0;
      for(i = m1 + 1; i <= h1; i++){ sum += freqData[i]; n++; }
      high = n ? (sum / n) / 255 : 0;

      live = (bass + mid + high) > 0.015;

      if(live){
        var flux = bass - bassPrev;
        if(flux > 0.085 && (now() - lastFluxPulseAt) > 210){ fluxPulse = 1; lastFluxPulseAt = now(); }
      }
      bassPrev = bassPrev * 0.6 + bass * 0.4;

      if(live){
        /* 16밴드 로그 스펙트럼 (에퀄라이저용) */
        var fMin = 45, fMax = 9500;
        for(var bi = 0; bi < 16; bi++){
          var fLo = fMin * Math.pow(fMax / fMin, bi / 16);
          var fHi = fMin * Math.pow(fMax / fMin, (bi + 1) / 16);
          var lo = Math.max(1, Math.floor(fLo / binHz));
          var hi = Math.min(freqData.length - 1, Math.max(lo, Math.floor(fHi / binHz)));
          var s = 0, c = 0;
          for(var k = lo; k <= hi; k++){ s += freqData[k]; c++; }
          var v = c ? (s / c) / 255 : 0;
          v = Math.pow(v, 0.82) * 1.25;
          /* 밴드가 뭉개지지 않도록 약간의 대각선 흔들림 */
          var target = clamp01(v);
          bands[bi] = bands[bi] * 0.55 + target * 0.45;
        }
      }
    }

    if(!live){
      /* 무음(오디오 비활성/BGM 꺼짐)일 때도 BPM 시계로 시각화는 살아 있게 */
      bass = 0.30 + 0.45 * clockPulse;
      mid = 0.22 + 0.30 * Math.abs(Math.sin(t * 2.2));
      high = 0.15 + 0.25 * Math.abs(Math.sin(t * 5.1 + 1.3));
      for(var b = 0; b < 16; b++){
        var ph = t * (2.4 + (b % 4) * 0.55) + b * 0.72;
        var fake = 0.16 + 0.62 * Math.abs(Math.sin(ph)) * (0.35 + 0.65 * clockPulse) + (b < 4 ? 0.18 * clockPulse : 0);
        bands[b] = bands[b] * 0.6 + clamp01(fake) * 0.4;
      }
    }

    fluxPulse = Math.max(0, fluxPulse - dt * 3.3);
    var pulse = live ? Math.max(fluxPulse, clockPulse * 0.45) : Math.max(fluxPulse, clockPulse * 0.92);
    pulse = clamp01(pulse);

    visual.pulse = pulse;
    visual.bassEnergy = clamp01(bass);
    visual.midEnergy = clamp01(mid);
    visual.highEnergy = clamp01(high);
    visual.live = live;
  }

  function getVisual(){ return visual; }

  /* ------------------------------------------------------------
     효과음 (SFX)
     ------------------------------------------------------------ */
  function sfxReady(){ return !!(ctx && state.started && sfxBus && !state.muted && state.volume > 0.005); }
  function envNode(t, peak, attack, decay, type){
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }
  function tone(t, type, f0, f1, dur, peak, dest){
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if(f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = envNode(t, peak, 0.004, dur, type);
    o.connect(g); g.connect(dest || sfxBus);
    o.start(t); o.stop(t + dur + 0.04);
    return o;
  }
  function noise(t, dur, peak, filterType, f0, f1, q){
    if(!noiseBuf) return;
    var n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    var flt = ctx.createBiquadFilter();
    flt.type = filterType || "lowpass";
    flt.frequency.setValueAtTime(f0 || 1200, t);
    if(f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    flt.Q.value = q || 1;
    var g = envNode(t, peak, 0.003, dur, filterType);
    n.connect(flt); flt.connect(g); g.connect(sfxBus);
    n.start(t, Math.random() * 0.4, dur + 0.05);
  }

  var sfx = {
    shoot: function(){
      if(!sfxReady()) return;
      var t = now();
      if(t - lastShootAt < 55) return;
      lastShootAt = t;
      var ct = ctx.currentTime;
      tone(ct, "square", 980, 420, 0.055, 0.035);
      tone(ct, "triangle", 1500, 700, 0.04, 0.028);
    },
    hit: function(){
      if(!sfxReady()) return;
      var t = now();
      if(t - lastHitAt < 30) return;
      lastHitAt = t;
      var ct = ctx.currentTime;
      noise(ct, 0.035, 0.05, "highpass", 2400, 4200);
    },
    explode: function(size){
      if(!sfxReady()) return;
      size = size || 1;
      var ct = ctx.currentTime;
      noise(ct, 0.26 * size, 0.24 * Math.min(1.4, size), "lowpass", 1500, 120);
      tone(ct, "sine", 150, 42, 0.22 * size, 0.22 * Math.min(1.3, size));
      if(size > 1.2) noise(ct, 0.5 * size, 0.2, "lowpass", 900, 60);
    },
    powerup: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "triangle", 660, 660, 0.07, 0.12);
      tone(ct + 0.07, "triangle", 880, 880, 0.07, 0.12);
      tone(ct + 0.14, "triangle", 1320, 1320, 0.12, 0.14);
    },
    coin: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sine", 1320, 1760, 0.07, 0.09);
    },
    combo: function(level){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      var f = 520 + Math.min(50, level || 1) * 16;
      tone(ct, "triangle", f, f * 1.5, 0.08, 0.07);
    },
    beat: function(perfect){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      if(perfect){
        tone(ct, "triangle", 1046, 1568, 0.09, 0.11);
        tone(ct, "sine", 2093, 2093, 0.06, 0.06);
        noise(ct, 0.05, 0.04, "highpass", 5200, 7000);
      }else{
        tone(ct, "triangle", 784, 784, 0.06, 0.07);
      }
    },
    graze: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sine", 1760, 2200, 0.04, 0.035);
    },
    fever: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      var notes = [523, 659, 784, 1047, 1319, 1568];
      for(var i = 0; i < notes.length; i++){
        tone(ct + i * 0.06, "sawtooth", notes[i], notes[i] * 1.02, 0.22, 0.085);
        tone(ct + i * 0.06, "triangle", notes[i] * 2, notes[i] * 2, 0.16, 0.05);
      }
      noise(ct, 0.7, 0.16, "highpass", 1500, 6000);
    },
    laser: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sawtooth", 1800, 220, 0.22, 0.13);
      noise(ct, 0.2, 0.09, "bandpass", 3200, 900, 2);
    },
    bomb: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sine", 110, 32, 0.6, 0.4);
      noise(ct, 0.55, 0.34, "lowpass", 2200, 90);
      noise(ct, 0.25, 0.14, "highpass", 1800, 5000);
    },
    bossWarn: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      for(var i = 0; i < 3; i++){
        tone(ct + i * 0.32, "sawtooth", 440, 440, 0.16, 0.10);
        tone(ct + i * 0.32 + 0.16, "sawtooth", 330, 330, 0.16, 0.10);
      }
    },
    bossDown: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sine", 90, 28, 1.1, 0.42);
      noise(ct, 1.0, 0.32, "lowpass", 2600, 70);
      noise(ct + 0.18, 0.7, 0.18, "lowpass", 1200, 90);
      var notes = [880, 660, 440, 330];
      for(var i = 0; i < notes.length; i++) tone(ct + 0.5 + i * 0.11, "triangle", notes[i], notes[i], 0.25, 0.09);
    },
    hurt: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "sawtooth", 320, 70, 0.28, 0.22);
      noise(ct, 0.22, 0.18, "lowpass", 1200, 120);
    },
    gameover: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      var notes = [440, 392, 330, 262, 196];
      for(var i = 0; i < notes.length; i++) tone(ct + i * 0.15, "triangle", notes[i], notes[i] * 0.99, 0.3, 0.12);
      noise(ct, 0.9, 0.14, "lowpass", 800, 80);
    },
    waveClear: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "triangle", 523, 523, 0.1, 0.1);
      tone(ct + 0.09, "triangle", 659, 659, 0.1, 0.1);
      tone(ct + 0.18, "triangle", 784, 1047, 0.22, 0.12);
    },
    ui: function(){
      if(!sfxReady()) return;
      var ct = ctx.currentTime;
      tone(ct, "square", 880, 880, 0.035, 0.05);
    }
  };

  /* ------------------------------------------------------------
     설정/상태 제어
     ------------------------------------------------------------ */
  function setBgmOn(on){
    state.bgmOn = !!on;
    if(musicBus && ctx){
      try{ musicBus.gain.setTargetAtTime(state.bgmOn ? 0.9 : 0, ctx.currentTime, 0.03); }catch(e){}
    }
    applyElementVolumes();
  }
  function setMuted(m){
    state.muted = !!m;
    if(masterGain && ctx){
      try{ masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, ctx.currentTime, 0.02); }catch(e){}
    }
    applyElementVolumes();
  }
  function setVolume(v){
    v = Number(v);
    if(!isFinite(v)) return;
    state.volume = clamp01(v);
    if(masterGain && ctx && !state.muted){
      try{ masterGain.gain.setTargetAtTime(state.volume, ctx.currentTime, 0.02); }catch(e){}
    }
    applyElementVolumes();
  }

  function trackState(key){
    var t = tracks[key];
    var playing = false;
    var currentTime = 0;
    if(state.mode === "file"){
      playing = !!t.source;
      if(t.source && ctx && t.startedAt) currentTime = Math.max(0, ctx.currentTime - t.startedAt);
    }else if(state.mode === "element"){
      playing = !!(t.el && !t.el.paused);
      if(t.el && isFinite(t.el.currentTime)) currentTime = t.el.currentTime;
    }
    var gain = 0;
    if(t.gain && ctx){ try{ gain = +t.gain.gain.value.toFixed(3); }catch(e){} }
    return {
      name: t.name,
      url: t.url,
      loaded: t.loaded,
      failed: t.failed,
      duration: +t.duration.toFixed(2),
      playing: playing,
      currentTime: +currentTime.toFixed(2),
      gain: gain,
      elementReady: !!t.elReady,
      elementFailed: !!t.elFailed
    };
  }

  function getState(){
    return {
      started: state.started,
      mode: state.mode,
      bpm: BPM,
      bgmOn: state.bgmOn,
      muted: state.muted,
      volume: state.volume,
      ctxState: ctx ? ctx.state : "none",
      activeTrack: state.activeTrack,
      activeTrackName: TRACK_NAMES[state.activeTrack],
      requestedTrack: state.requestedTrack,
      crossfadeMs: Math.round(CROSSFADE * 1000),
      switchCount: state.switchCount,
      lastSwitch: state.lastSwitch,
      credit: CREDIT,
      tracks: { neon: trackState("neon"), boss: trackState("boss") },
      hasAnalyser: !!analyser
    };
  }

  window.Noon2BounceAudio = {
    BPM: BPM,
    TRACKS: { neon: TRACK_URLS.neon, boss: TRACK_URLS.boss },
    TRACK_NAMES: TRACK_NAMES,
    CREDIT: CREDIT,
    CROSSFADE_MS: Math.round(CROSSFADE * 1000),
    unlock: unlock,
    update: update,
    getVisual: getVisual,
    getState: getState,
    setTrack: setTrack,
    setBgmOn: setBgmOn,
    setMuted: setMuted,
    setVolume: setVolume,
    sfx: sfx,
    _debug: function(){
      return {
        state: getState(),
        visual: {
          pulse: +visual.pulse.toFixed(3),
          bassEnergy: +visual.bassEnergy.toFixed(3),
          midEnergy: +visual.midEnergy.toFixed(3),
          highEnergy: +visual.highEnergy.toFixed(3),
          live: visual.live,
          beatPhase: +visual.beatPhase.toFixed(3),
          bands: Array.prototype.slice.call(bands).map(function(x){ return +x.toFixed(2); })
        }
      };
    }
  };
})();
