"use strict";
/* ================================================================
   눈투나잇 마작 (Noon2Night Mahjong) v1
   힐링 타일 퍼즐 · 완전 오프라인 · 외부 요청 0
   ----------------------------------------------------------------
   - 17개 스테이지 보드(첫걸음 16패 → 클래식 정원 48패, 1~4층)
   - 역방향 페어 제거(Reverse Pair Removal)로 100% 풀리는 보드 보장
   - 일일 챌린지(날짜 시드 고정 + 도장 달력)
   - 3 테마 x 3 타일 세트(모두 자체 SVG 벡터)
   - Web Audio 효과음 + 생성형 배경 음악(별도 토글) + 진동 토글
   - 힌트(첫 1회 무료) / 되돌리기(항상 무료) / 섞기(첫 1회 무료) / 재시작
   - 코인 경제 + 보상형 광고 훅(requestRewardedAd) — 강제 광고 0
   ================================================================ */

/* ------------------------------------------------------------
   0. 저장소 (항목별 키로 저장 — 한 키에 몰아넣지 않음)
   ------------------------------------------------------------ */
const store = {
  get(k, def) {
    try { const v = localStorage.getItem("n2m." + k); return v === null ? def : v; }
    catch (e) { return def; }
  },
  set(k, v) { try { localStorage.setItem("n2m." + k, String(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem("n2m." + k); } catch (e) {} }
};

const settings = {
  theme: store.get("theme", "library"),
  tileSet: store.get("tileSet", "noon2"),
  sound: store.get("opt.sound", "1") === "1",
  music: store.get("opt.music", "1") === "1",
  vibration: store.get("opt.vibration", "1") === "1",
  timer: store.get("opt.timer", "0") === "1",
  contrast: store.get("opt.contrast", "0") === "1",
  dimLocked: store.get("opt.dimLocked", "1") === "1",
  reduceMotion: store.get("opt.reduceMotion", "0") === "1",
  showMatches: store.get("opt.showMatches", "0") === "1"
};
if (!["library", "cafe", "hanbok"].includes(settings.theme)) settings.theme = "library";
if (!["noon2", "hanbok", "classic"].includes(settings.tileSet)) settings.tileSet = "noon2";

/* ------------------------------------------------------------
   1. 상수 · 카피 (콩돌 카피 그대로 반영)
   ------------------------------------------------------------ */
const COPY = {
  start: ["천천히, 같은 그림 패 두 장을 찾아보세요."],
  clear: [
    "잘하셨어요. 한 판, 개운하게 비웠네요.",
    "수고하셨어요. 오늘도 차분하게 해내셨어요.",
    "패가 술술 풀렸네요. 다음 판도 천천히요.",
    "깔끔하게 정리됐어요. 잠깐 쉬었다 가실까요?",
    "오늘의 한 판, 기분 좋게 마무리예요.",
    "끝까지 집중하셨어요. 정말 잘하셨어요."
  ],
  combo3: ["세 번 연속이에요. 흐름이 좋네요.", "콤보 ×3, 손끝이 가벼워졌어요.", "연달아 맞혔어요. 이 기세로 천천히요."],
  combo5: ["다섯 번 연속! 오늘 감이 좋으시네요.", "콤보 ×5, 패가 알아서 모이는 것 같아요.", "멋져요. 서두르지 않아도 이렇게 풀리네요."],
  blockedCovered: ["그 패는 아직 위에 패가 얹혀 있어요.", "지금은 꺼낼 수 없는 패예요. 천천히 둘러보세요.", "조금만 기다리면 길이 열릴 거예요."],
  blockedSides: ["양쪽이 막혀 있어요. 다른 패부터 볼까요?", "지금은 꺼낼 수 없는 패예요. 천천히 둘러보세요."],
  undo: ["한 수 물렸어요. 다시 천천히요."],
  hintGuide: ["힌트를 눌러보세요. 짝이 살짝 빛날 거예요.", "막히면 힌트 한 번, 괜찮아요.", "어디부터 풀지 모르겠다면 힌트가 도와드릴게요."],
  shuffle: ["패를 다시 섞어드릴까요? 새 길이 열릴 거예요.", "섞으면 배치가 바뀌어요. 편하게 눌러보세요.", "길이 안 보이면 섞기 한 번으로 다시 시작해요."],
  noMatches: ["더 이상 맞출 짝이 없어요. 섞어볼까요?", "여기서 길이 막혔네요. 섞으면 이어서 할 수 있어요."],
  dailyStart: ["오늘의 한 판이 준비됐어요. 차 한 잔과 함께요.", "오늘 챌린지, 가볍게 시작해볼까요?", "하루 한 판, 오늘 몫이 도착했어요."],
  dailyDone: ["오늘 챌린지 완료예요. 내일 또 만나요.", "오늘 한 판, 잘 채우셨어요.", "매일 조금씩, 그게 제일 좋은 습관이에요.", "오늘도 해내셨어요. 푹 쉬세요."],
  adHint: ["짧은 광고 한 편 보고 힌트 하나 받아가세요.", "잠깐만 보고 오시면 이어서 도와드릴게요.", "광고 시청 후 보상이 지급돼요. 천천히 보세요."],
  adShuffle: ["광고를 보면 섞기 한 번을 드릴게요."],
  themeClassic: "숫자와 도형, 보태니컬로 차분하게 한 판.",
  themeCafe: "따뜻한 커피 향 같은 오후의 퍼즐.",
  themeHanbok: "조선 백자와 연옥빛 담채로 즐기는 단아한 한 판.",
  pause: "잠시 쉬는 중이에요. 돌아오시면 이어서 해요.",
  newRecord: "오늘 기록이 새로워졌어요. 축하드려요.",
  streak: "며칠째 함께해 주셔서 감사해요.",
  shuffleDone: "패를 다시 섞어드렸어요. 새 길이 열릴 거예요.",
  hintDone: "짝이 살짝 빛날 거예요."
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const THEMES = [
  { id: "library", name: "눈투나잇 서재", desc: "에스프레소 우드 · 달빛 네이비", sw: "sw-library" },
  { id: "cafe", name: "포근한 카페", desc: "35mm 필름 베이지 · 라떼 우드", sw: "sw-cafe" },
  { id: "hanbok", name: "한복 · 백자", desc: "조선 백자 · 연옥빛 담채", sw: "sw-hanbok" }
];
const TILE_SETS = [
  { id: "noon2", name: "눈투나잇 카페", desc: COPY.themeCafe, faces: 16, prev: [0, 4] },
  { id: "hanbok", name: "한복 · 백자", desc: COPY.themeHanbok, faces: 12, prev: [0, 2] },
  { id: "classic", name: "클래식 미니멀", desc: COPY.themeClassic, faces: 24, prev: [0, 10] }
];

const ASPECT = 1.32;

/* ------------------------------------------------------------
   2. 레이아웃 (design/final_layouts.py 에서 검증한 17종)
      단위: 1 = 타일 폭의 절반. 각 층은 [x,y] 목록 (타일은 2x2 단위)
   ------------------------------------------------------------ */
const LAYOUT_RAW = {"start":[[[0,2],[0,4],[2,0],[2,2],[2,4],[2,6],[4,0],[4,2],[4,4],[4,6],[6,0],[6,2],[6,4],[6,6],[8,0],[8,2],[8,4],[8,6],[10,0],[10,2],[10,4],[10,6],[12,2],[12,4]],[[1,3],[3,1],[3,3],[3,5],[5,1],[5,3],[5,5],[7,1],[7,3],[7,5],[9,1],[9,3],[9,5],[11,3]],[[2,2],[2,4],[4,2],[4,4],[6,2],[6,4],[8,2],[8,4],[10,2],[10,4]]],"wings":[[[0,0],[0,2],[0,4],[0,6],[0,8],[2,0],[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[6,2],[6,4],[6,6],[8,2],[8,4],[8,6],[10,0],[10,2],[10,4],[10,6],[10,8],[12,0],[12,2],[12,4],[12,6],[12,8]],[[1,1],[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[5,3],[5,5],[7,3],[7,5],[9,3],[9,5],[11,1],[11,3],[11,5],[11,7]],[[2,2],[2,4],[2,6],[4,2],[4,4],[4,6],[6,2],[6,4],[6,6],[8,2],[8,4],[10,2],[10,4],[10,6]]],"diamond":[[[0,4],[0,6],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,4],[12,6]],[[1,5],[3,1],[3,3],[3,5],[3,7],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[11,5]],[[2,4],[4,2],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[8,2],[8,4],[8,6],[8,8],[10,4]],[[3,5],[5,3],[5,5],[5,7],[7,3],[7,5],[7,7],[9,5]]],"cover":[[[0,2],[0,4],[0,6],[2,0],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[6,0],[6,2],[6,4],[6,6],[6,8],[8,0],[8,2],[8,4],[8,6],[8,8],[10,0],[10,2],[10,4],[10,6],[10,8],[12,2],[12,4],[12,6]],[[1,1],[1,3],[1,5],[3,1],[3,3],[3,5],[3,7],[5,1],[5,3],[5,5],[5,7],[7,1],[7,3],[7,5],[7,7],[9,1],[9,3],[9,5],[9,7],[11,1],[11,3],[11,5]],[[2,2],[2,4],[2,6],[4,2],[4,4],[4,6],[6,0],[6,2],[6,4],[6,6],[8,2],[8,4],[8,6],[10,2],[10,4],[10,6]],[[3,3],[3,5],[5,1],[5,3],[5,5],[5,7],[7,1],[7,3],[7,5],[9,3],[9,5]]],"shallow_stairs":[[[0,8],[0,10],[2,6],[2,8],[2,10],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,0],[10,2],[10,4],[10,6],[10,8],[10,10],[12,0],[12,2],[12,4],[12,6],[12,8],[12,10]],[[1,9],[3,5],[3,7],[3,9],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,1],[11,3],[11,5],[11,7],[11,9]],[[2,8],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,6]],[[5,3],[5,5],[5,7],[5,9],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9],[11,5],[11,7]]],"crescent":[[[0,4],[0,6],[0,8],[2,2],[2,4],[2,6],[2,8],[2,10],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[4,12],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,0],[8,2],[8,10],[8,12],[10,0],[10,2],[10,10],[10,12]],[[1,3],[1,5],[1,7],[1,9],[3,1],[3,3],[3,5],[3,7],[3,9],[3,11],[5,1],[5,3],[5,5],[5,7],[5,9],[5,11],[7,1],[7,3],[7,5],[7,7],[7,9],[7,11],[9,1],[9,11]],[[0,4],[0,6],[0,8],[2,2],[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10]],[[1,3],[1,5],[1,7],[1,9],[3,3],[3,5],[3,7],[3,9],[5,3],[5,5],[5,7],[5,9],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7]]],"teacup":[[[0,0],[0,2],[0,4],[0,6],[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,0],[12,2],[12,4],[12,6]],[[1,1],[1,3],[1,5],[1,7],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9],[11,1],[11,3],[11,5],[11,7]],[[0,4],[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8]],[[1,3],[1,5],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9]]],"heart":[[[0,2],[0,4],[0,6],[2,0],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,0],[10,2],[10,4],[10,6],[10,8],[12,2],[12,4],[12,6]],[[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,3],[11,5],[11,7]],[[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8]],[[3,1],[3,3],[3,5],[3,7],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7]]],"pagoda":[[[0,6],[0,8],[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[4,12],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,4],[10,6],[10,8],[10,10],[12,6],[12,8]],[[1,5],[1,7],[1,9],[3,3],[3,5],[3,7],[3,9],[3,11],[5,1],[5,3],[5,5],[5,7],[5,9],[5,11],[7,1],[7,3],[7,5],[7,7],[7,9],[7,11],[9,3],[9,5],[9,7],[9,9],[9,11],[11,5],[11,7],[11,9]],[[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[4,12],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,4],[10,6],[10,8],[10,10]],[[1,5],[1,7],[3,3],[3,5],[3,7],[3,9],[3,11],[5,3],[5,5],[5,7],[5,9],[5,11],[7,3],[7,5],[7,7],[7,9],[7,11],[9,3],[9,5],[9,7],[9,9],[9,11],[11,7]]],"lotus":[[[0,4],[0,6],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,4],[12,6]],[[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,5],[11,7]],[[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,4],[10,6],[10,8]],[[1,5],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9],[11,5]],[[2,4],[2,6],[4,2],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[8,2],[8,4],[8,6],[8,8],[10,4],[10,6]]],"butterfly":[[[0,0],[0,2],[0,4],[0,6],[2,0],[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,0],[10,2],[10,4],[10,6],[10,8],[12,0],[12,2],[12,4],[12,6]],[[1,1],[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,3],[5,5],[5,7],[5,9],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,1],[11,3],[11,5],[11,7]],[[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[10,2],[10,4],[10,6],[10,8]],[[1,5],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7]],[[2,4],[2,6],[4,2],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[8,2],[8,4],[8,6],[8,8],[10,4],[10,6]]],"star":[[[0,4],[0,6],[0,8],[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[10,4],[10,6],[10,8],[10,10],[12,4],[12,6],[12,8]],[[1,5],[1,7],[1,9],[3,3],[3,5],[3,7],[3,9],[3,11],[5,1],[5,3],[5,5],[5,7],[5,9],[5,11],[7,1],[7,3],[7,5],[7,7],[7,9],[7,11],[9,3],[9,5],[9,7],[9,9],[9,11],[11,5],[11,7],[11,9]],[[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[10,4],[10,6],[10,8],[10,10]],[[1,5],[1,7],[3,3],[3,5],[3,7],[3,9],[5,3],[5,5],[5,7],[5,9],[5,11],[7,3],[7,5],[7,7],[7,9],[7,11],[9,3],[9,5],[9,7],[9,9],[11,7]],[[2,6],[2,8],[4,4],[4,6],[4,8],[4,10],[6,4],[6,6],[6,8],[6,10],[8,4],[8,6],[8,8],[8,10],[10,6],[10,8]]],"crown":[[[0,0],[0,2],[0,4],[0,6],[2,0],[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[6,0],[6,2],[6,4],[6,6],[6,8],[8,2],[8,4],[8,6],[8,8],[10,0],[10,2],[10,4],[10,6],[10,8],[12,0],[12,2],[12,4],[12,6]],[[1,0],[1,2],[1,4],[1,6],[1,8],[3,0],[3,2],[3,4],[3,6],[3,8],[5,0],[5,2],[5,4],[5,6],[5,8],[7,0],[7,2],[7,4],[7,6],[7,8],[9,0],[9,2],[9,4],[9,6],[9,8],[11,0],[11,2],[11,4],[11,6],[11,8]],[[2,0],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[6,0],[6,2],[6,4],[6,6],[6,8],[8,0],[8,2],[8,4],[8,6],[8,8],[10,0],[10,2],[10,4],[10,6]],[[1,4],[3,0],[3,2],[3,4],[3,6],[3,8],[5,0],[5,2],[5,4],[5,6],[5,8],[7,0],[7,2],[7,4],[7,6],[7,8],[9,0],[9,2],[9,4],[9,6],[11,4]],[[2,2],[2,4],[4,0],[4,2],[4,4],[4,6],[4,8],[6,0],[6,2],[6,4],[6,6],[6,8],[8,0],[8,2],[8,4],[8,6],[10,2],[10,4]]],"moonjar":[[[0,4],[0,6],[0,8],[2,2],[2,4],[2,6],[2,8],[2,10],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[4,12],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,2],[10,4],[10,6],[10,8],[10,10],[12,4],[12,6],[12,8]],[[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[5,11],[7,1],[7,3],[7,5],[7,7],[7,9],[7,11],[9,1],[9,3],[9,5],[9,7],[9,9],[11,3],[11,5],[11,7]],[[2,2],[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8]],[[1,5],[1,7],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9],[11,5]],[[2,4],[2,6],[2,8],[4,2],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[10,4],[10,6]]],"stairs":[[[0,10],[0,12],[2,8],[2,10],[2,12],[4,6],[4,8],[4,10],[4,12],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,0],[10,2],[10,4],[10,6],[10,8],[10,10],[10,12],[12,0],[12,2],[12,4],[12,6],[12,8],[12,10],[12,12]],[[1,9],[1,11],[3,7],[3,9],[3,11],[5,5],[5,7],[5,9],[5,11],[7,3],[7,5],[7,7],[7,9],[7,11],[9,1],[9,3],[9,5],[9,7],[9,9],[9,11],[11,1],[11,3],[11,5],[11,7],[11,9],[11,11]],[[2,8],[2,10],[4,6],[4,8],[4,10],[6,4],[6,6],[6,8],[6,10],[6,12],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,2],[10,4],[10,6],[10,8],[10,10],[10,12],[12,4],[12,6],[12,8],[12,10]],[[1,9],[3,7],[3,9],[3,11],[5,5],[5,7],[5,9],[5,11],[7,3],[7,5],[7,7],[7,9],[7,11],[9,1],[9,3],[9,5],[9,7],[9,9],[9,11],[11,3],[11,5],[11,7],[11,9],[11,11]],[[2,8],[2,10],[4,6],[4,8],[4,10],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,2],[10,4],[10,6],[10,8],[10,10],[12,6],[12,8]]],"wave":[[[0,4],[0,6],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,4],[12,6]],[[1,1],[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,1],[11,3],[11,5],[11,7]],[[0,4],[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[12,4]],[[1,3],[1,5],[1,7],[3,1],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,1],[9,3],[9,5],[9,7],[9,9],[11,3],[11,5],[11,7]],[[2,2],[2,4],[2,6],[2,8],[4,0],[4,2],[4,4],[4,6],[4,8],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[8,0],[8,2],[8,4],[8,6],[8,8],[10,2],[10,4],[10,6],[10,8]]],"classic":[[[0,0],[0,2],[0,4],[0,6],[0,8],[0,10],[0,12],[2,0],[2,2],[2,4],[2,6],[2,8],[2,10],[2,12],[4,0],[4,2],[4,4],[4,6],[4,8],[4,10],[4,12],[6,0],[6,2],[6,4],[6,6],[6,8],[6,10],[6,12],[8,0],[8,2],[8,4],[8,6],[8,8],[8,10],[8,12],[10,0],[10,2],[10,4],[10,6],[10,8],[10,10],[10,12],[12,0],[12,2],[12,4],[12,6],[12,8],[12,10],[12,12]],[[1,1],[1,3],[1,5],[1,7],[1,9],[1,11],[3,1],[3,3],[3,5],[3,7],[3,9],[3,11],[5,1],[5,3],[5,5],[5,7],[5,9],[5,11],[7,1],[7,3],[7,5],[7,7],[7,9],[7,11],[9,1],[9,3],[9,5],[9,7],[9,9],[9,11],[11,1],[11,3],[11,5],[11,7],[11,9],[11,11]],[[2,2],[2,4],[2,6],[2,8],[2,10],[4,2],[4,4],[4,6],[4,8],[4,10],[6,2],[6,4],[6,6],[6,8],[6,10],[8,2],[8,4],[8,6],[8,8],[8,10],[10,2],[10,4],[10,6],[10,8],[10,10]],[[1,5],[3,3],[3,5],[3,7],[3,9],[5,1],[5,3],[5,5],[5,7],[5,9],[7,1],[7,3],[7,5],[7,7],[7,9],[9,3],[9,5],[9,7],[9,9],[11,5]],[[2,6],[4,2],[4,4],[4,6],[4,8],[6,2],[6,4],[6,6],[6,8],[8,2],[8,4],[8,6],[8,8],[10,6]]]};

const STAGES = [
  { layout: "start", name: "첫걸음", reward: 10 },
  { layout: "wings", name: "두 날개", reward: 10 },
  { layout: "diamond", name: "꽃길", reward: 10 },
  { layout: "cover", name: "한 겹", reward: 10 },
  { layout: "shallow_stairs", name: "얕은 계단", reward: 20 },
  { layout: "crescent", name: "초승달", reward: 12 },
  { layout: "teacup", name: "찻잔", reward: 12 },
  { layout: "heart", name: "하트", reward: 12 },
  { layout: "pagoda", name: "탑", reward: 12 },
  { layout: "lotus", name: "연꽃", reward: 14 },
  { layout: "butterfly", name: "나비", reward: 14 },
  { layout: "star", name: "별빛", reward: 14 },
  { layout: "crown", name: "왕관", reward: 14 },
  { layout: "moonjar", name: "달항아리", reward: 25 },
  { layout: "stairs", name: "계단 산책", reward: 16 },
  { layout: "wave", name: "물결", reward: 16 },
  { layout: "classic", name: "달빛 정원", reward: 50 }
];
const DAILY_POOL = [4, 5, 6, 7, 8]; /* 88·96·100·104·108패 · 4층 (날짜 시드 고정) */

/* ------------------------------------------------------------
   3. 유틸
   ------------------------------------------------------------ */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function shuffleArr(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor((rng ? rng() : Math.random()) * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function dateKey(d) {
  const dt = d || new Date();
  const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, "0"), da = String(dt.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + da;
}
function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return String(m).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
function layoutBBox(layers) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = 0;
  for (let z = 0; z < layers.length; z++) {
    for (const p of layers[z]) {
      const x = p[0], y = p[1];
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x + 2 > maxX) maxX = x + 2; if (y + 2 > maxY) maxY = y + 2;
      if (z > maxZ) maxZ = z;
    }
  }
  return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, maxZ: maxZ, w: maxX - minX, h: maxY - minY };
}
function layoutStats(layoutId) {
  const layers = LAYOUT_RAW[layoutId];
  let tiles = 0, layersUsed = 0;
  for (let z = 0; z < layers.length; z++) { if (layers[z].length) layersUsed++; tiles += layers[z].length; }
  return { tiles: tiles, pairs: tiles / 2, layers: layersUsed };
}

/* ------------------------------------------------------------
   4. 타일 세트 — 자체 SVG 벡터 (외부 이미지 0)
   ------------------------------------------------------------ */
const INK = "#25313d", RED = "#b3261e", GREEN = "#1f7a4d", BLUE = "#1e4d8c", GOLD = "#d9a441";
function hanja(x, y, size, fill, ch, weight) {
  return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="middle" dominant-baseline="central" fill="' + fill +
    '" font-weight="' + (weight || 800) + '" font-family="\'Noto Serif CJK KR\',\'Noto Serif KR\',\'Nanum Myeongjo\',\'Batang\',serif">' + ch + "</text>";
}
function starPath(cx, cy, R, r, rot) {
  let d = "";
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 === 0 ? R : r;
    const a = (Math.PI / 5) * k - Math.PI / 2 + (rot || 0);
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    d += (k === 0 ? "M" : "L") + px.toFixed(1) + " " + py.toFixed(1) + " ";
  }
  return d + "Z";
}
function blossom(cx, cy, r, color, centerColor) {
  let s = "";
  for (let k = 0; k < 5; k++) {
    const a = (k * 72 - 90) * Math.PI / 180;
    s += '<circle cx="' + (cx + Math.cos(a) * r).toFixed(1) + '" cy="' + (cy + Math.sin(a) * r).toFixed(1) + '" r="' + (r * 0.86).toFixed(1) + '" fill="' + color + '"/>';
  }
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.5).toFixed(1) + '" fill="' + (centerColor || "#f2c94c") + '"/>';
  return s;
}

/* ---------- 4-1. 기본 세트 · 눈투나잇 카페 감성 카드 (16면) ---------- */
const N2_CREAM = "#fbf4e2", N2_BROWN = "#6b4a33", N2_NAVY = "#2f4266", N2_GOLD = "#d9a441", N2_SAGE = "#7d9b76", N2_TERRA = "#c0704f", N2_PINK = "#e8a3b0";
const NOON2_FACES = [
  // 0 라떼
  function () {
    return '<ellipse cx="50" cy="82" rx="35" ry="6.5" fill="#d9b98c" stroke="#8b6540" stroke-width="3"/>' +
      '<path d="M24 40 H76 L70 76 Q68 84 58 84 H42 Q32 84 30 76 Z" fill="#fffaf0" stroke="#6b4a33" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="M76 48 q15 2 13 14 q-2 10 -15 10" stroke="#6b4a33" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="41" rx="25" ry="7.5" fill="#c98a5e" stroke="#6b4a33" stroke-width="4"/>' +
      '<path d="M50 56 c-6-6-15-2-15 5 c0 7 15 14 15 14 c0 0 15-7 15-14 c0-7-9-11-15-5z" fill="#fff4e0"/>' +
      '<path d="M38 28 q-4-6 0-10 q4-4 0-8 M58 28 q-4-6 0-10 q4-4 0-8" stroke="#b79b82" stroke-width="4" fill="none" stroke-linecap="round"/>';
  },
  // 1 크루아상
  function () {
    return '<path d="M12 68 Q16 30 50 26 Q84 30 88 68 Q74 50 50 47 Q26 50 12 68 Z" fill="#e0a35a" stroke="#94591f" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M34 33 Q32 42 28 52 M50 28 L50 47 M66 33 Q68 42 72 52" stroke="#94591f" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M40 31 Q39 38 37 44" stroke="#ffe2b0" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="22" cy="66" r="3.2" fill="#b8732e"/><circle cx="78" cy="66" r="3.2" fill="#b8732e"/>';
  },
  // 2 찻잔
  function () {
    return '<ellipse cx="50" cy="82" rx="36" ry="6.5" fill="#e6d3b4" stroke="#8b6540" stroke-width="3"/>' +
      '<path d="M22 44 H78 Q76 68 66 76 Q58 82 50 82 Q42 82 34 76 Q24 68 22 44 Z" fill="#fffdf7" stroke="#4a6fa5" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<ellipse cx="50" cy="44" rx="27" ry="7" fill="#b3542e" stroke="#4a6fa5" stroke-width="4"/>' +
      '<circle cx="42" cy="62" r="5" fill="#7fa8d8"/><circle cx="42" cy="62" r="2" fill="#fff"/><circle cx="58" cy="66" r="4" fill="#7fa8d8"/><circle cx="58" cy="66" r="1.6" fill="#fff"/>' +
      '<path d="M36 62 q10 8 28 2" stroke="#7fa8d8" stroke-width="2.5" fill="none"/>' +
      '<path d="M36 30 q-4-6 0-10 M50 30 q-4-6 0-10 M64 30 q-4-6 0-10" stroke="#b79b82" stroke-width="4" fill="none" stroke-linecap="round"/>';
  },
  // 3 턴테이블
  function () {
    return '<rect x="12" y="64" width="76" height="22" rx="7" fill="#8b5a3c" stroke="#4d2f1c" stroke-width="4.5"/>' +
      '<rect x="24" y="72" width="16" height="5" rx="2.5" fill="#f2c14e"/>' +
      '<circle cx="48" cy="46" r="33" fill="#26262e" stroke="#14141a" stroke-width="4.5"/>' +
      '<circle cx="48" cy="46" r="24" fill="none" stroke="#4c4c5a" stroke-width="2.2"/><circle cx="48" cy="46" r="15" fill="none" stroke="#4c4c5a" stroke-width="2.2"/>' +
      '<circle cx="48" cy="46" r="9" fill="#cf7a5e"/><circle cx="48" cy="46" r="2.2" fill="#fff3e0"/>' +
      '<path d="M80 18 L64 43" stroke="#c9a06a" stroke-width="5.5" stroke-linecap="round"/><circle cx="80" cy="17" r="7" fill="#c9a06a" stroke="#6b4a33" stroke-width="3"/>';
  },
  // 4 초승달
  function () {
    return '<path d="M64 12 A38 38 0 1 0 64 88 A27 27 0 1 1 64 12 Z" fill="#f2c94c" stroke="#c6902a" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="' + starPath(79, 24, 7.5, 3.4, 0) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="2"/>' +
      '<path d="' + starPath(81, 60, 5.2, 2.3, 0.3) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="1.8"/>';
  },
  // 5 촛불
  function () {
    return '<circle cx="50" cy="30" r="24" fill="#ffd97a" opacity="0.28"/>' +
      '<path d="M50 10 Q64 26 57 38 Q50 46 43 38 Q36 26 50 10 Z" fill="#f2a13a" stroke="#c2701c" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M50 22 Q56 30 52 37 Q50 40 47 37 Q43 30 50 22 Z" fill="#ffe08a"/>' +
      '<rect x="39" y="46" width="22" height="32" rx="5" fill="#fff4dc" stroke="#b79b82" stroke-width="4.5"/>' +
      '<path d="M39 52 q6 8 4 16 M61 56 q-5 5 -3 12" stroke="#d9c3a4" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="82" rx="27" ry="6.5" fill="#c9a06a" stroke="#7c5730" stroke-width="4"/>';
  },
  // 6 책
  function () {
    return '<path d="M10 28 Q30 20 50 28 Q70 20 90 28 L90 78 Q70 70 50 78 Q30 70 10 78 Z" fill="#7a4f2c" stroke="#4a2e18" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="M16 30 Q32 24 50 31 Q68 24 84 30 L84 70 Q68 64 50 71 Q32 64 16 70 Z" fill="#fffaf0" stroke="#c9b18f" stroke-width="3"/>' +
      '<path d="M50 31 V71" stroke="#c9b18f" stroke-width="3"/>' +
      '<path d="M24 42 q9-2 18 1 M24 52 q9-2 18 1 M58 43 q9-3 18-1 M58 53 q9-3 18-1" stroke="#b9a586" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M62 22 l8 2 -8 14 -4 -2 Z" fill="#c0604f"/>';
  },
  // 7 별
  function () {
    return '<path d="' + starPath(50, 52, 36, 15, 0) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="' + starPath(20, 22, 7, 3, 0.2) + '" fill="#f2c94c"/>' +
      '<path d="' + starPath(82, 26, 5.5, 2.4, 0.4) + '" fill="#f2c94c"/>' +
      '<path d="' + starPath(80, 78, 5, 2, 0.1) + '" fill="#f2c94c"/>';
  },
  // 8 케이크
  function () {
    return '<ellipse cx="50" cy="82" rx="37" ry="6.5" fill="#e6d6bd" stroke="#8b6540" stroke-width="3"/>' +
      '<rect x="18" y="56" width="64" height="22" rx="5" fill="#f6d7a8" stroke="#8b6540" stroke-width="4.5"/>' +
      '<path d="M18 48 Q18 40 26 40 H74 Q82 40 82 48 V56 H18 Z" fill="#f0b3ac" stroke="#8b6540" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="M26 46 q4 8 8 0 q4 8 8 0 q4 8 8 0 q4 8 8 0 q4 8 8 0 q4 8 8 0" stroke="#fff4e0" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="50" cy="32" r="8" fill="#c0604f" stroke="#8e4038" stroke-width="3"/>' +
      '<path d="M50 24 q2-8 10-9" stroke="#7d9b76" stroke-width="4" fill="none" stroke-linecap="round"/>';
  },
  // 9 원두
  function () {
    return '<g transform="rotate(-24 36 46)"><ellipse cx="36" cy="46" rx="17" ry="24" fill="#8b5a3c" stroke="#4a2e1c" stroke-width="4.5"/><path d="M36 24 q-9 22 0 44" stroke="#fdf4e2" stroke-width="4" fill="none" stroke-linecap="round"/></g>' +
      '<g transform="rotate(24 66 58)"><ellipse cx="66" cy="58" rx="16" ry="23" fill="#6f4529" stroke="#3d2414" stroke-width="4.5"/><path d="M66 37 q-8 21 0 42" stroke="#fdf4e2" stroke-width="4" fill="none" stroke-linecap="round"/></g>';
  },
  // 10 기타
  function () {
    return '<g transform="rotate(24 50 50)">' +
      '<rect x="45" y="6" width="10" height="34" rx="3" fill="#6b4a33" stroke="#3d2414" stroke-width="3.5"/>' +
      '<rect x="40" y="2" width="20" height="11" rx="4" fill="#4a2e1c" stroke="#2b1a0e" stroke-width="3"/>' +
      '<ellipse cx="50" cy="44" rx="16" ry="15" fill="#c98a5e" stroke="#6b4a33" stroke-width="4.5"/>' +
      '<ellipse cx="50" cy="68" rx="23" ry="24" fill="#c98a5e" stroke="#6b4a33" stroke-width="4.5"/>' +
      '<rect x="34" y="44" width="32" height="18" fill="#c98a5e"/>' +
      '<circle cx="50" cy="60" r="8.5" fill="#3d2414"/><circle cx="50" cy="60" r="3" fill="#c98a5e"/>' +
      '<rect x="36" y="78" width="28" height="6" rx="2.5" fill="#4a2e1c"/>' +
      '<path d="M46 8 V82 M50 8 V82 M54 8 V82" stroke="#fff0d0" stroke-width="1.5" opacity="0.85"/>' +
      '</g>';
  },
  // 11 창문
  function () {
    return '<rect x="14" y="80" width="72" height="10" rx="4" fill="#8b5a3c" stroke="#4d2f1c" stroke-width="4"/>' +
      '<path d="M22 82 V42 Q22 16 50 16 Q78 16 78 42 V82 Z" fill="#6b4a33" stroke="#3d2414" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="M29 79 V43 Q29 23 50 23 Q71 23 71 43 V79 Z" fill="#bcd6e6"/>' +
      '<path d="M50 24 V79 M29 52 H71" stroke="#6b4a33" stroke-width="5"/>' +
      '<path d="M60 36 A11 11 0 1 0 68 48 A8.5 8.5 0 1 1 60 36 Z" fill="#f2c94c"/>' +
      '<path d="M29 79 V43 Q29 30 38 25 Q33 34 34 42 L38 79 Z" fill="#e8b49c"/>' +
      '<path d="M71 79 V43 Q71 30 62 25 Q67 34 66 42 L62 79 Z" fill="#e8b49c"/>';
  },
  // 12 꽃 (카네이션 스프리그)
  function () {
    return '<path d="M50 92 Q48 70 50 54" stroke="' + N2_SAGE + '" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<path d="M48 74 q-16-4 -22-16 q16 0 22 16 Z" fill="' + N2_SAGE + '" stroke="#55744f" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M52 66 q16-2 24-14 q-16-2 -24 14 Z" fill="#8fae88" stroke="#55744f" stroke-width="3.5" stroke-linejoin="round"/>' +
      blossom(50, 36, 14, "#e8a3b0", N2_GOLD) +
      '<circle cx="50" cy="36" r="6" fill="' + N2_GOLD + '"/>' +
      '<path d="M50 22 q-14 2 -18 16 M50 22 q14 2 18 16" stroke="#c97b8c" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.7"/>';
  },
  // 13 음표
  function () {
    return '<g stroke="' + N2_NAVY + '" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M38 72 V30 L74 22 V64"/>' +
      '<path d="M38 30 L74 22" stroke-width="7"/>' +
      '<path d="M38 42 L74 34" stroke-width="5"/>' +
      '</g>' +
      '<ellipse cx="30" cy="74" rx="10" ry="7.5" fill="' + N2_NAVY + '" transform="rotate(-18 30 74)"/>' +
      '<ellipse cx="66" cy="66" rx="10" ry="7.5" fill="' + N2_NAVY + '" transform="rotate(-18 66 66)"/>' +
      '<path d="' + starPath(22, 32, 6, 2.6, 0) + '" fill="' + N2_GOLD + '"/>' +
      '<path d="' + starPath(84, 52, 5, 2.2, 0.4) + '" fill="' + N2_GOLD + '"/>';
  },
  // 14 만월
  function () {
    return '<circle cx="50" cy="50" r="33" fill="#f4d58e" stroke="#c69846" stroke-width="4.5"/>' +
      '<circle cx="50" cy="50" r="25" fill="none" stroke="#e6c272" stroke-width="2.5" opacity="0.8"/>' +
      '<circle cx="40" cy="42" r="5.5" fill="#e6c272" opacity="0.8"/><circle cx="60" cy="56" r="7" fill="#e6c272" opacity="0.75"/><circle cx="56" cy="36" r="3.2" fill="#e6c272" opacity="0.8"/>' +
      '<path d="' + starPath(16, 22, 6.5, 2.8, 0.1) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="1.6"/>' +
      '<path d="' + starPath(86, 30, 5.5, 2.4, 0.4) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="1.6"/>' +
      '<path d="' + starPath(82, 78, 4.6, 2, 0.2) + '" fill="#f2c94c" stroke="#c6902a" stroke-width="1.4"/>';
  },
  // 15 나뭇잎 (보태니컬 리프)
  function () {
    return '<path d="M50 90 Q46 68 50 48" stroke="#55744f" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<path d="M50 54 Q22 44 22 20 Q48 24 50 54 Z" fill="' + N2_SAGE + '" stroke="#55744f" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M50 54 Q78 44 78 20 Q52 24 50 54 Z" fill="#8fae88" stroke="#55744f" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M50 52 L34 30 M50 52 L66 30 M50 52 L50 30" stroke="#3f5a3b" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="42" cy="82" r="4" fill="' + N2_GOLD + '"/><circle cx="58" cy="76" r="3.4" fill="' + N2_GOLD + '"/>';
  }
];

/* ---------- 4-2. 한복 · 백자 (12면) — 조선 백자·청자·담채 ---------- */
const HB_INK = "#333e49", HB_CELADON = "#6fa28f", HB_CELADON_D = "#356655", HB_INDIGO = "#3a5a7c", HB_PORCELAIN = "#fbf8f0", HB_PBLUE = "#7d95a8", HB_GOLD = "#c39a4c", HB_PINK = "#eebfca", HB_TERRA = "#bd6554";
const HANBOK_FACES = [
  // 0 달항아리
  function () {
    return '<path d="M28 34 Q14 52 20 72 Q28 88 50 88 Q72 88 80 72 Q86 52 72 34 Q62 26 50 26 Q38 26 28 34 Z" fill="' + HB_PORCELAIN + '" stroke="' + HB_PBLUE + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M62 30 Q80 48 78 68 Q74 82 58 86 Q70 70 66 50 Z" fill="#d5dfe6" opacity="0.85"/>' +
      '<path d="M34 44 Q30 58 36 72" stroke="#ffffff" stroke-width="4.5" fill="none" stroke-linecap="round" opacity="0.9"/>' +
      '<ellipse cx="50" cy="28" rx="19" ry="5.5" fill="#fffdf7" stroke="' + HB_PBLUE + '" stroke-width="3.5"/>' +
      '<path d="M36 62 Q44 54 50 60 Q56 54 64 62" stroke="' + HB_INDIGO + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      blossom(46, 66, 4.2, "#8fb0d8", HB_GOLD);
  },
  // 1 청자 다기
  function () {
    return '<ellipse cx="46" cy="82" rx="30" ry="6" fill="#cfdcd3" stroke="' + HB_CELADON_D + '" stroke-width="3"/>' +
      '<path d="M24 50 Q24 82 46 82 Q68 82 68 50 Z" fill="' + HB_CELADON + '" stroke="' + HB_CELADON_D + '" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="M66 56 Q82 54 84 64 Q82 72 68 72" stroke="' + HB_CELADON_D + '" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<path d="M22 46 Q20 34 32 32 Q30 42 36 46" fill="' + HB_CELADON + '" stroke="' + HB_CELADON_D + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<ellipse cx="46" cy="48" rx="24" ry="6.5" fill="#8dbba9" stroke="' + HB_CELADON_D + '" stroke-width="4"/>' +
      '<ellipse cx="46" cy="40" rx="6" ry="4.5" fill="' + HB_CELADON + '" stroke="' + HB_CELADON_D + '" stroke-width="3.5"/>' +
      '<path d="M34 62 q12 8 24 0" stroke="#bfe0d2" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M78 78 h14 l-2 8 h-10 Z" fill="#8dbba9" stroke="' + HB_CELADON_D + '" stroke-width="3.5" stroke-linejoin="round"/><path d="M72 78 h26" stroke="' + HB_CELADON_D + '" stroke-width="3.5" stroke-linecap="round"/>';
  },
  // 2 연꽃
  function () {
    return '<ellipse cx="50" cy="76" rx="34" ry="10" fill="' + HB_CELADON + '" stroke="' + HB_CELADON_D + '" stroke-width="4"/>' +
      '<g transform="rotate(-58 50 68)"><path d="M50 68 Q40 48 50 30 Q60 48 50 68 Z" fill="#f3c4d0" stroke="#b56f83" stroke-width="3.5"/></g>' +
      '<g transform="rotate(58 50 68)"><path d="M50 68 Q40 48 50 30 Q60 48 50 68 Z" fill="#f3c4d0" stroke="#b56f83" stroke-width="3.5"/></g>' +
      '<g transform="rotate(-32 50 68)"><path d="M50 68 Q40 46 50 26 Q60 46 50 68 Z" fill="#efb6c7" stroke="#b56f83" stroke-width="3.5"/></g>' +
      '<g transform="rotate(32 50 68)"><path d="M50 68 Q40 46 50 26 Q60 46 50 68 Z" fill="#efb6c7" stroke="#b56f83" stroke-width="3.5"/></g>' +
      '<path d="M50 68 Q38 46 50 20 Q62 46 50 68 Z" fill="#e59aae" stroke="#b56f83" stroke-width="3.5"/>' +
      '<circle cx="50" cy="50" r="5" fill="' + HB_GOLD + '"/>';
  },
  // 3 매화
  function () {
    return '<path d="M14 84 Q34 64 46 50 Q60 34 86 18" stroke="' + HB_INK + '" stroke-width="6.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M45 51 Q58 54 70 46 M40 58 Q30 50 24 46" stroke="' + HB_INK + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
      blossom(66, 30, 8.5, "#f3c4d0", "#b56f83") + blossom(30, 44, 7.5, "#f3c4d0", "#b56f83") + blossom(58, 58, 7, "#f7d6e0", "#b56f83") +
      blossom(78, 52, 6.5, "#f3c4d0", "#b56f83") +
      '<circle cx="42" cy="36" r="4.5" fill="#e0a5b3"/><circle cx="84" cy="34" r="4" fill="#e0a5b3"/>';
  },
  // 4 학
  function () {
    return '<path d="M32 68 Q48 58 68 64 Q76 68 72 78 Q54 84 36 78 Z" fill="#fffdf7" stroke="' + HB_INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M36 66 Q22 56 26 40 Q29 28 40 24 Q37 39 44 50" fill="#fffdf7" stroke="' + HB_INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M46 62 Q60 52 72 58 Q64 68 50 70 Z" fill="' + HB_INK + '"/>' +
      '<path d="M26 72 L10 80 L30 80 Z" fill="' + HB_INK + '"/>' +
      '<circle cx="40" cy="24" r="7" fill="#fffdf7" stroke="' + HB_INK + '" stroke-width="3.5"/>' +
      '<circle cx="40" cy="17" r="4.2" fill="' + HB_TERRA + '"/>' +
      '<path d="M46 24 L60 28 L46 32 Z" fill="' + HB_GOLD + '" stroke="#8a6a2e" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M48 80 V90 M60 80 V90" stroke="' + HB_INK + '" stroke-width="3.5" stroke-linecap="round"/>';
  },
  // 5 한지 등
  function () {
    return '<circle cx="50" cy="46" r="26" fill="#f9e0a0" opacity="0.35"/>' +
      '<path d="M40 14 Q50 4 60 14" stroke="#8a6a3a" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<rect x="34" y="14" width="32" height="8" rx="4" fill="#6b4a33" stroke="#3d2a1a" stroke-width="3.5"/>' +
      '<path d="M29 24 H71 V54 Q71 68 50 70 Q29 68 29 54 Z" fill="#f6e2b0" stroke="#8a6a3a" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M36 26 V66 M64 26 V66" stroke="#d9c39a" stroke-width="3"/>' +
      '<path d="M38 52 Q44 40 50 48 Q56 40 62 52" stroke="' + HB_GOLD + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<rect x="32" y="64" width="36" height="8" rx="4" fill="#6b4a33" stroke="#3d2a1a" stroke-width="3.5"/>' +
      '<path d="M44 72 V86 M50 72 V90 M56 72 V86" stroke="' + HB_INDIGO + '" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="50" cy="90" r="3.4" fill="' + HB_GOLD + '"/>';
  },
  // 6 옥비녀
  function () {
    return '<path d="M28 84 L72 34" stroke="' + HB_CELADON_D + '" stroke-width="7.5" stroke-linecap="round"/>' +
      '<path d="M34 82 L56 56" stroke="' + HB_CELADON + '" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="70" cy="30" r="13" fill="' + HB_CELADON + '" stroke="' + HB_CELADON_D + '" stroke-width="4"/>' +
      '<circle cx="62" cy="26" r="8" fill="#9cc7b5" stroke="' + HB_CELADON_D + '" stroke-width="3.5"/>' +
      '<circle cx="78" cy="24" r="7" fill="#9cc7b5" stroke="' + HB_CELADON_D + '" stroke-width="3.5"/>' +
      '<circle cx="70" cy="30" r="4" fill="' + HB_GOLD + '"/>' +
      '<path d="M80 40 V52" stroke="' + HB_GOLD + '" stroke-width="3.5" stroke-linecap="round"/><circle cx="80" cy="56" r="5" fill="' + HB_GOLD + '" stroke="#8a6a2e" stroke-width="2.5"/>' +
      '<path d="M62 20 q4-6 10-5" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.7"/>';
  },
  // 7 갓
  function () {
    return '<path d="M33 58 Q30 82 44 90 M67 58 Q70 82 56 90" stroke="' + HB_GOLD + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="60" rx="39" ry="12" fill="#262a33" stroke="#101218" stroke-width="4"/>' +
      '<path d="M34 58 V28 Q34 16 50 16 Q66 16 66 28 V58 Q50 66 34 58 Z" fill="#333846" stroke="#101218" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<ellipse cx="50" cy="20" rx="14" ry="5" fill="#454b5c" stroke="#101218" stroke-width="3"/>' +
      '<path d="M36 44 Q50 50 64 44" stroke="#5e6578" stroke-width="3" fill="none"/>' +
      '<circle cx="44" cy="90" r="3.5" fill="' + HB_GOLD + '"/><circle cx="56" cy="90" r="3.5" fill="' + HB_GOLD + '"/>';
  },
  // 8 나비
  function () {
    return '<path d="M47 42 Q22 12 12 32 Q10 54 47 56 Z" fill="#bccfe0" stroke="' + HB_INDIGO + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M53 42 Q78 12 88 32 Q90 54 53 56 Z" fill="#bccfe0" stroke="' + HB_INDIGO + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M47 58 Q26 60 22 76 Q26 88 47 72 Z" fill="#f2ead6" stroke="#b79a6a" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M53 58 Q74 60 78 76 Q74 88 53 72 Z" fill="#f2ead6" stroke="#b79a6a" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="30" cy="34" r="5.5" fill="#fff8ec"/><circle cx="70" cy="34" r="5.5" fill="#fff8ec"/>' +
      '<circle cx="33" cy="72" r="3.6" fill="' + HB_GOLD + '"/><circle cx="67" cy="72" r="3.6" fill="' + HB_GOLD + '"/>' +
      '<ellipse cx="50" cy="52" rx="4.5" ry="18" fill="' + HB_INK + '"/>' +
      '<path d="M48 36 Q42 24 36 22 M52 36 Q58 24 64 22" stroke="' + HB_INK + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="35" cy="21" r="2.5" fill="' + HB_INK + '"/><circle cx="65" cy="21" r="2.5" fill="' + HB_INK + '"/>';
  },
  // 9 노리개
  function () {
    return '<path d="M50 10 V22" stroke="' + HB_INDIGO + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M50 22 L64 34 L50 46 L36 34 Z" fill="' + HB_INDIGO + '" stroke="#263c54" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="34" r="4" fill="' + HB_GOLD + '"/>' +
      '<path d="M40 46 Q30 56 36 64 M60 46 Q70 56 64 64" stroke="' + HB_CELADON + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M42 56 H58 L64 72 H36 Z" fill="' + HB_GOLD + '" stroke="#8a6a2e" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="64" r="5" fill="' + HB_CELADON_D + '"/>' +
      '<path d="M38 72 L32 90 M44 72 L42 92 M50 72 V93 M56 72 L58 92 M62 72 L68 90" stroke="' + HB_INDIGO + '" stroke-width="3.4" stroke-linecap="round"/>';
  },
  // 10 태극
  function () {
    return '<circle cx="50" cy="50" r="34" fill="#fbf7ec" stroke="' + HB_INK + '" stroke-width="4.5"/>' +
      '<path d="M50 16 A34 34 0 0 1 50 84 A17 17 0 0 1 50 50 A17 17 0 0 0 50 16 Z" fill="' + HB_INDIGO + '"/>' +
      '<path d="M50 16 A34 34 0 0 0 50 84 A17 17 0 0 0 50 50 A17 17 0 0 1 50 16 Z" fill="' + HB_TERRA + '"/>' +
      '<circle cx="50" cy="33" r="6.5" fill="' + HB_TERRA + '"/><circle cx="50" cy="67" r="6.5" fill="' + HB_INDIGO + '"/>' +
      '<circle cx="50" cy="50" r="34" fill="none" stroke="' + HB_INK + '" stroke-width="4.5"/>';
  },
  // 11 소나무와 달
  function () {
    return '<circle cx="66" cy="32" r="18" fill="#f4e9c8" stroke="#cdb684" stroke-width="3" opacity="0.95"/>' +
      '<path d="M12 92 Q34 70 48 56 Q58 46 58 30" stroke="' + HB_INK + '" stroke-width="6.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M40 64 Q28 56 20 44 M46 54 Q58 58 72 54" stroke="' + HB_INK + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
      '<g stroke="' + HB_CELADON_D + '" stroke-width="3.4" stroke-linecap="round" fill="none">' +
      '<path d="M20 44 l-10-3 M20 44 l-5-9 M20 44 l4-9 M20 44 l9-4"/>' +
      '<path d="M58 30 l-10-3 M58 30 l-4-10 M58 30 l5-9 M58 30 l9-3"/>' +
      '<path d="M72 54 l-9 0 M72 54 l-4-8 M72 54 l5-7 M72 54 l8 2"/>' +
      '<path d="M40 64 l-9 2 M40 64 l-2-8 M40 64 l6-6 M40 64 l8 4"/>' +
      '</g>' +
      '<path d="M76 20 l2.4 5 5.4.7 -4 3.8 1 5.4 -4.8-2.6 -4.8 2.6 1-5.4 -4-3.8 5.4-.7 Z" fill="' + HB_GOLD + '"/>';
  }
];

/* ---------- 4-3. 클래식 미니멀 (24면 · 보조 탭) — 한자 없는 모던 도형·보태니컬·숫자 ---------- */
const CM_NAVY = "#22385a", CM_SAGE = "#7d9b76", CM_TERRA = "#c0704f", CM_GOLD = "#c9a45c", CM_INK = "#33404e";
function cmFrame(color) {
  return '<rect x="9" y="9" width="82" height="82" rx="14" fill="none" stroke="' + color + '" stroke-width="2.5" opacity="0.35"/>';
}
function cmNumeral(n) {
  const color = n <= 3 ? CM_NAVY : (n <= 6 ? CM_SAGE : CM_TERRA);
  const ds = "Didot, 'Bodoni Moda', Georgia, 'Times New Roman', serif";
  let sub = "";
  for (let i = 0; i < n; i++) {
    const x = 50 + (i - (n - 1) / 2) * (n > 6 ? 7.5 : 9);
    sub += '<circle cx="' + x.toFixed(1) + '" cy="80" r="2.6" fill="' + color + '"/>';
  }
  return cmFrame(color) +
    '<text x="50" y="47" text-anchor="middle" dominant-baseline="central" font-size="56" font-weight="600" fill="' + color + '" font-family="' + ds + '">' + n + "</text>" +
    sub;
}
const CLASSIC_FACES = [
  // 0~8 숫자 1~9
  function () { return cmNumeral(1); }, function () { return cmNumeral(2); }, function () { return cmNumeral(3); },
  function () { return cmNumeral(4); }, function () { return cmNumeral(5); }, function () { return cmNumeral(6); },
  function () { return cmNumeral(7); }, function () { return cmNumeral(8); }, function () { return cmNumeral(9); },
  // 9 동그라미
  function () { return cmFrame(CM_NAVY) + '<circle cx="50" cy="50" r="26" fill="none" stroke="' + CM_NAVY + '" stroke-width="7"/><circle cx="50" cy="50" r="7" fill="' + CM_GOLD + '"/>'; },
  // 10 네모
  function () { return cmFrame(CM_SAGE) + '<rect x="25" y="25" width="50" height="50" rx="7" fill="none" stroke="' + CM_SAGE + '" stroke-width="7"/><rect x="39" y="39" width="22" height="22" rx="3" fill="' + CM_SAGE + '" opacity="0.55"/>'; },
  // 11 세모
  function () { return cmFrame(CM_TERRA) + '<path d="M50 22 L79 74 H21 Z" fill="none" stroke="' + CM_TERRA + '" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="58" r="6" fill="' + CM_GOLD + '"/>'; },
  // 12 다이아
  function () { return cmFrame(CM_GOLD) + '<path d="M50 18 L82 50 L50 82 L18 50 Z" fill="none" stroke="' + CM_GOLD + '" stroke-width="7" stroke-linejoin="round"/><path d="M50 36 L64 50 L50 64 L36 50 Z" fill="' + CM_NAVY + '"/>'; },
  // 13 육각형
  function () { return cmFrame(CM_NAVY) + '<path d="M50 19 L77 34.5 V65.5 L50 81 L23 65.5 V34.5 Z" fill="none" stroke="' + CM_NAVY + '" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="50" r="8" fill="' + CM_SAGE + '"/>'; },
  // 14 겹고리
  function () { return cmFrame(CM_TERRA) + '<circle cx="50" cy="50" r="28" fill="none" stroke="' + CM_TERRA + '" stroke-width="7"/><circle cx="50" cy="50" r="13" fill="none" stroke="' + CM_GOLD + '" stroke-width="5"/>'; },
  // 15 반원
  function () { return cmFrame(CM_NAVY) + '<path d="M22 62 A28 28 0 0 1 78 62 Z" fill="' + CM_NAVY + '"/><path d="M16 72 H84" stroke="' + CM_GOLD + '" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="42" r="4.5" fill="' + CM_GOLD + '"/>'; },
  // 16 더하기
  function () { return cmFrame(CM_SAGE) + '<path d="M50 20 V80 M20 50 H80" stroke="' + CM_SAGE + '" stroke-width="10" stroke-linecap="round"/>'; },
  // 17 물결
  function () { return cmFrame(CM_TERRA) + '<path d="M16 38 q8.5-10 17 0 q8.5 10 17 0 q8.5-10 17 0 q8.5 10 17 0" stroke="' + CM_TERRA + '" stroke-width="6.5" fill="none" stroke-linecap="round"/><path d="M16 54 q8.5-10 17 0 q8.5 10 17 0 q8.5-10 17 0 q8.5 10 17 0" stroke="' + CM_GOLD + '" stroke-width="6.5" fill="none" stroke-linecap="round"/><path d="M16 70 q8.5-10 17 0 q8.5 10 17 0 q8.5-10 17 0 q8.5 10 17 0" stroke="' + CM_NAVY + '" stroke-width="6.5" fill="none" stroke-linecap="round"/>'; },
  // 18 잎
  function () { return cmFrame(CM_SAGE) + '<path d="M50 84 Q46 60 50 40" stroke="' + CM_INK + '" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 48 Q20 44 18 18 Q46 22 50 48 Z" fill="' + CM_SAGE + '" stroke="#4f6a4a" stroke-width="4" stroke-linejoin="round"/><path d="M50 48 Q80 44 82 18 Q54 22 50 48 Z" fill="#9ab592" stroke="#4f6a4a" stroke-width="4" stroke-linejoin="round"/><path d="M50 46 L32 26 M50 46 L68 26" stroke="#3f5a3b" stroke-width="3" fill="none" stroke-linecap="round"/>'; },
  // 19 올리브 가지
  function () { return cmFrame(CM_NAVY) + '<path d="M18 82 Q42 60 50 40 Q58 22 80 16" stroke="#4f6a4a" stroke-width="5" fill="none" stroke-linecap="round"/>' + '<ellipse cx="34" cy="62" rx="9" ry="4.5" fill="' + CM_SAGE + '" transform="rotate(-40 34 62)"/><ellipse cx="52" cy="66" rx="9" ry="4.5" fill="' + CM_SAGE + '" transform="rotate(25 52 66)"/><ellipse cx="44" cy="42" rx="9" ry="4.5" fill="#9ab592" transform="rotate(-50 44 42)"/><ellipse cx="64" cy="46" rx="9" ry="4.5" fill="#9ab592" transform="rotate(20 64 46)"/><ellipse cx="66" cy="24" rx="8" ry="4" fill="' + CM_SAGE + '" transform="rotate(-15 66 24)"/>' + '<circle cx="30" cy="44" r="6.5" fill="' + CM_NAVY + '"/><circle cx="58" cy="72" r="6.5" fill="' + CM_TERRA + '"/>'; },
  // 20 튤립
  function () { return cmFrame(CM_TERRA) + '<path d="M50 86 Q48 68 50 50" stroke="#4f6a4a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M48 70 Q26 64 22 46 Q42 50 48 70 Z" fill="' + CM_SAGE + '" stroke="#4f6a4a" stroke-width="3.5" stroke-linejoin="round"/><path d="M30 48 Q26 22 40 16 Q44 30 50 34 Q56 30 60 16 Q74 22 70 48 Q50 60 30 48 Z" fill="' + CM_TERRA + '" stroke="#8e4a30" stroke-width="4" stroke-linejoin="round"/><path d="M42 30 Q44 42 50 48 M58 30 Q56 42 50 48" stroke="#e8a888" stroke-width="3" fill="none" stroke-linecap="round"/>'; },
  // 21 고사리 잎
  function () { return cmFrame(CM_SAGE) + '<path d="M50 88 Q48 60 52 18" stroke="#4f6a4a" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M50 76 Q32 74 26 62 Q42 58 50 76 Z M50 66 Q68 64 74 52 Q58 50 50 66 Z M50 52 Q34 50 30 38 Q44 36 50 52 Z M50 42 Q66 40 70 28 Q56 28 50 42 Z M50 30 Q40 28 38 18 Q48 18 50 30 Z" fill="' + CM_SAGE + '" stroke="#4f6a4a" stroke-width="3" stroke-linejoin="round"/>'; },
  // 22 클로버
  function () { return cmFrame(CM_GOLD) + '<path d="M50 84 Q50 66 50 52" stroke="#4f6a4a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 46 C36 46 26 36 30 26 C34 18 46 22 50 32 C54 22 66 18 70 26 C74 36 64 46 50 46 Z" fill="' + CM_SAGE + '" stroke="#4f6a4a" stroke-width="4" stroke-linejoin="round"/><path d="M50 50 C40 58 26 58 22 48 C20 40 32 36 40 42 C34 32 40 22 50 30 C60 22 66 32 60 42 C68 36 80 40 78 48 C74 58 60 58 50 50 Z" fill="#9ab592" stroke="#4f6a4a" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="47" r="5" fill="' + CM_GOLD + '"/>'; },
  // 23 월계수 화환
  function () { return cmFrame(CM_NAVY) + '<path d="M50 84 A34 34 0 1 1 50 16" fill="none" stroke="#4f6a4a" stroke-width="4.5" stroke-linecap="round"/>' + '<g fill="' + CM_NAVY + '"><ellipse cx="34" cy="30" rx="8" ry="4" transform="rotate(40 34 30)"/><ellipse cx="24" cy="46" rx="8" ry="4" transform="rotate(70 24 46)"/><ellipse cx="24" cy="64" rx="8" ry="4" transform="rotate(-70 24 64)"/><ellipse cx="36" cy="78" rx="8" ry="4" transform="rotate(-40 36 78)"/><ellipse cx="46" cy="86" rx="8" ry="4" transform="rotate(-10 46 86)"/></g>' + '<g fill="' + CM_GOLD + '"><ellipse cx="42" cy="22" rx="7" ry="3.6" transform="rotate(20 42 22)"/><ellipse cx="28" cy="38" rx="7" ry="3.6" transform="rotate(55 28 38)"/><ellipse cx="22" cy="56" rx="7" ry="3.6" transform="rotate(-85 22 56)"/><ellipse cx="30" cy="72" rx="7" ry="3.6" transform="rotate(-55 30 72)"/></g>' + '<circle cx="50" cy="50" r="6" fill="' + CM_TERRA + '"/>'; }
];

const FACE_ARTS = { noon2: NOON2_FACES, hanbok: HANBOK_FACES, classic: CLASSIC_FACES };
const FACE_COUNT = { noon2: NOON2_FACES.length, hanbok: HANBOK_FACES.length, classic: CLASSIC_FACES.length };

function faceSVG(tileSetId, faceIdx) {
  const arts = FACE_ARTS[tileSetId] || FACE_ARTS.noon2;
  const fn = arts[((faceIdx % arts.length) + arts.length) % arts.length];
  return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + fn() + "</svg>";
}
function faceIndexForPair(pairId, tileSetId) {
  return ((pairId % FACE_COUNT[tileSetId]) + FACE_COUNT[tileSetId]) % FACE_COUNT[tileSetId];
}

/* ------------------------------------------------------------
   5. 오디오 — Web Audio 효과음 + 생성형 배경 음악 (외부 음원 0)
   ------------------------------------------------------------ */
const Audio2 = (function () {
  let ctx = null, master = null, sfxBus = null, musicBus = null;
  let musicTimer = null, nextNoteAt = 0, noteStep = 0, unlocked = false;
  const MusicNotes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25, 587.33, 493.88, 392];

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    } catch (e) { ctx = null; return null; }
    return ctx;
  }
  function unlock() {
    unlocked = true;
    const c = ensure();
    if (c && c.state === "suspended") { c.resume().catch(function () {}); }
  }
  function tone(freq, dur, type, vol, delay, slideTo) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol == null ? 0.12 : vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, freq, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq || 1200; bp.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol || 0.12, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(t0);
  }
  function sfx(name, arg) {
    if (!settings.sound) return;
    if (!ensure()) return;
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    switch (name) {
      case "tap": tone(900, 0.05, "triangle", 0.07); noise(0.02, 0.08, 2200); break;
      case "select": tone(700, 0.04, "triangle", 0.05); break;
      case "match": {
        const c = arg || 1;
        noise(0.035, 0.2, 1100);
        tone(230, 0.08, "triangle", 0.2);
        tone(150, 0.1, "sine", 0.12);
        const penta = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        const idx = Math.min(penta.length - 1, Math.max(0, (c - 1) % penta.length));
        const f = penta[idx];
        tone(f, 0.65, "sine", 0.13, 0.03);
        tone(f * 2, 0.28, "sine", 0.045, 0.03);
        if (c >= 2) tone(penta[(idx + 2) % penta.length], 0.6, "sine", 0.09, 0.11);
        if (c >= 4) tone(penta[(idx + 4) % penta.length], 0.6, "sine", 0.07, 0.19);
        break;
      }
      case "blocked": tone(190, 0.12, "sine", 0.15, 0, 130); noise(0.04, 0.07, 320); break;
      case "hint": tone(783.99, 0.5, "sine", 0.1); tone(1046.5, 0.6, "sine", 0.1, 0.1); break;
      case "undo": tone(560, 0.09, "sine", 0.1, 0, 400); break;
      case "shuffle": noise(0.26, 0.11, 1400); tone(440, 0.2, "sine", 0.05, 0, 660); break;
      case "coin": tone(1318.5, 0.12, "sine", 0.1); tone(1760, 0.18, "sine", 0.09, 0.07); break;
      case "stamp": tone(140, 0.16, "sine", 0.25); noise(0.06, 0.1, 500); break;
      case "gentle": tone(392, 0.5, "sine", 0.07); tone(523.25, 0.5, "sine", 0.06, 0.12); break;
      case "win": {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach(function (f, i) { tone(f, 0.8, "sine", 0.12, i * 0.09); tone(f / 2, 0.8, "triangle", 0.05, i * 0.09); });
        break;
      }
    }
  }
  function musicActive() { return settings.music && ctx; }
  function scheduleMusic() {
    if (!musicActive()) return;
    const t = ctx.currentTime;
    if (nextNoteAt === 0 || nextNoteAt < t - 2) nextNoteAt = t + 0.6;
    while (nextNoteAt < t + 1.5) {
      const f = MusicNotes[noteStep % MusicNotes.length];
      if (noteStep % 4 === 0) {
        const chord = noteStep % 8 === 0 ? [130.81, 196.0, 261.63] : [146.83, 220.0, 293.66];
        chord.forEach(function (cf) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.value = cf;
          g.gain.setValueAtTime(0.0001, nextNoteAt);
          g.gain.linearRampToValueAtTime(0.028, nextNoteAt + 1.2);
          g.gain.linearRampToValueAtTime(0.0001, nextNoteAt + 5.2);
          o.connect(g); g.connect(musicBus); o.start(nextNoteAt); o.stop(nextNoteAt + 5.4);
        });
      }
      if (noteStep % 2 === 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = f * 2;
        g.gain.setValueAtTime(0.0001, nextNoteAt);
        g.gain.exponentialRampToValueAtTime(0.07, nextNoteAt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, nextNoteAt + 2.2);
        o.connect(g); g.connect(musicBus); o.start(nextNoteAt); o.stop(nextNoteAt + 2.3);
      }
      noteStep++;
      nextNoteAt += 1.35;
    }
  }
  function updateMusic() {
    if (!unlocked) return;
    const c = ensure();
    if (!c) return;
    if (settings.music) {
      if (c.state === "suspended") c.resume().catch(function () {});
      if (musicBus) musicBus.gain.setTargetAtTime(1, c.currentTime, 0.6);
      if (!musicTimer) { nextNoteAt = 0; musicTimer = setInterval(scheduleMusic, 500); }
    } else {
      if (musicBus) musicBus.gain.setTargetAtTime(0, c.currentTime, 0.3);
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    }
  }
  return { unlock: unlock, sfx: sfx, updateMusic: updateMusic, ensure: ensure };
})();

/* ------------------------------------------------------------
   6. 보상형 광고 어댑터 (AdMob 훅 · 강제 광고 0)
      출시 시: CONFIG.mode = "capacitor" + _requestNative 실제 플러그인 호출
      publisher pub-9330958239793871 — 앱별 앱 ID/보상형 단위는 출시 때 교체
   ------------------------------------------------------------ */
const Monetization = {
  CONFIG: {
    mode: "simulation",
    adsOff: true, /* Android 출시판(무료 · 광고 없음): 보상형 광고 자리/안내를 모두 숨김 */
    publisher: "pub-9330958239793871",
    appId: "ca-app-pub-9330958239793871~0000000000",
    rewardedAdUnitId: "ca-app-pub-3940256099942544/5224354917",
    testMode: true,
    simulationAdSeconds: 3,
    minGapSec: 120,
    dailyCap: 6,
    sessionCap: 3,
    placements: {
      hint_plus1: { id: "hint_plus1", name: "힌트 +1", rewardLabel: "힌트 1회", copy: COPY.adHint },
      shuffle_plus1: { id: "shuffle_plus1", name: "섞기 +1", rewardLabel: "섞기 1회", copy: COPY.adShuffle }
    }
  },
  _seq: 0,
  _processed: {},
  _makeTxn: function (prefix) {
    this._seq += 1;
    return prefix + "-" + Date.now().toString(36) + "-" + this._seq.toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36);
  },
  _creatives: [
    { head: "눈투나잇 플레이리스트", body: "달빛 아래 흐르는 재즈와 포근한 발라드", bg: "linear-gradient(135deg,#22324d,#5a4634)" },
    { head: "눈투나잇 마작", body: "같은 그림 패 두 장, 천천히 한 판", bg: "linear-gradient(135deg,#6b4a33,#c98a5e)" },
    { head: "포근한 글방", body: "잠들기 전 한 줄 위로, 카드 한 장", bg: "linear-gradient(135deg,#8a6a4f,#c9a06a)" },
    { head: "자정의 기록관", body: "밤에 보면 더 재밌는 미스터리 이야기", bg: "linear-gradient(135deg,#1d2436,#37423d)" }
  ],
  requestRewardedAd: function (placement) {
    if (this.CONFIG.mode !== "simulation") return Promise.resolve(this._requestNative(placement));
    return this._simulate(placement);
  },
  _requestNative: function (placement) {
    /* Capacitor AdMob 연결 지점 (v2 출시용)
       const { AdMob } = window.Capacitor.Plugins;
       await AdMob.prepareRewardVideoAd({ adId: Monetization.CONFIG.rewardedAdUnitId, isTesting: Monetization.CONFIG.testMode });
       const res = await AdMob.showRewardVideoAd();   // onRewarded 콜백에서만 1회 지급 */
    return { status: "failed", placement: placement, reason: "native_not_configured", transactionId: this._makeTxn("ad") };
  },
  _simulate: function (placement) {
    const self = this;
    return new Promise(function (resolve) {
      const meta = self.CONFIG.placements[placement] || { name: "보상 광고", rewardLabel: "보상", copy: ["광고 시청 후 보상이 지급돼요. 천천히 보세요."] };
      const txn = self._makeTxn("ad");
      const creative = self._creatives[Math.floor(Math.random() * self._creatives.length)];
      const totalSec = Math.max(1, self.CONFIG.simulationAdSeconds);
      const copy = pick(meta.copy || ["광고 시청 후 보상이 지급돼요. 천천히 보세요."]);
      const html =
        '<div class="m-title">' + meta.name + '</div>' +
        '<p class="m-copy">' + copy + '</p>' +
        '<div class="ad-box">' +
          '<div class="ad-creative" style="background:' + creative.bg + '"><span class="ad-tag">광고 · 시뮬레이션</span><div class="ad-head">' + creative.head + '</div><div class="ad-body">' + creative.body + '</div></div>' +
          '<div class="ad-meter"><div class="ad-bar-wrap"><div class="ad-bar" id="adBar"></div></div><div class="ad-note"><span>보상: ' + meta.rewardLabel + '</span><span id="adTimer">' + Math.ceil(totalSec) + '초</span></div></div>' +
        '</div>' +
        '<div class="m-actions">' +
          '<button class="btn-primary" id="adClaim" data-act="claim" disabled>광고 확인 중…</button>' +
          '<button class="btn-secondary" data-act="cancel">광고 닫기</button>' +
        '</div>' +
        '<p class="m-note">프로토타입에서는 실제 광고 대신 시뮬레이션 화면이 보여요. 광고를 다 본 뒤 보상을 받을 수 있어요.</p>';
      let settled = false, done = false, iv = null;
      function finish(res) {
        if (settled) return;
        settled = true;
        if (iv) clearInterval(iv);
        closeModal();
        if (res.status === "completed") {
          if (self._processed[res.transactionId]) return;
          self._processed[res.transactionId] = true;
        }
        resolve(res);
      }
      showModal(html, {
        claim: function () { if (done) finish({ status: "completed", placement: placement, source: "simulation", transactionId: txn }); },
        cancel: function () { finish({ status: "cancelled", placement: placement, source: "simulation", transactionId: txn }); }
      }, { kind: "ad", onScrim: function () {} });
      const t0 = Date.now();
      iv = setInterval(function () {
        const p = Math.min(1, (Date.now() - t0) / (totalSec * 1000));
        const bar = $("adBar"), timer = $("adTimer"), claim = $("adClaim");
        if (bar) bar.style.width = (p * 100).toFixed(1) + "%";
        if (timer) timer.textContent = p >= 1 ? "완료" : Math.ceil(totalSec - p * totalSec) + "초";
        if (p >= 1 && !done) {
          done = true;
          if (claim) { claim.disabled = false; claim.textContent = "보상 받기 · " + meta.rewardLabel; }
        }
      }, 80);
    });
  }
};
window.requestRewardedAd = function (placement) { return Monetization.requestRewardedAd(placement); };
window.Noon2NightAds = Monetization;

/* ------------------------------------------------------------
   7. 게임 엔진
   ------------------------------------------------------------ */
const G = {
  mode: "stage", stageIdx: 0, dailyDate: null, layoutId: "start", seed: 0,
  tiles: [], score: 0, combo: 0, comboMax: 0, lastMatchAt: 0, comboTimer: null,
  selected: null, undoStack: [],
  freeHint: true, freeShuffle: true, adUsed: false,
  hintsUsed: 0, shufflesUsed: 0, undosUsed: 0,
  elapsedMs: 0, running: false, lastTick: 0,
  hintIds: [], hintTimer: null, tutorialActive: false,
  active: false, finished: false, matches: 0,
  bannerShown: false,
  status: { free: [], covered: new Set(), side: new Set(), freeSet: new Set() }
};
let sessionAdCount = 0;

const M = { tw: 52, th: 68, lift: 4, side: 6, ox: 0, oy: 0 };
const el = {};
function bindEls() {
  el.home = $("home"); el.game = $("game"); el.board = $("board"); el.fx = $("fx"); el.boardArea = $("boardArea");
  el.banner = $("banner"); el.bannerText = $("bannerText"); el.bannerBtn = $("bannerBtn");
  el.scrim = $("scrim"); el.sheet = $("sheet"); el.sheetTitle = $("sheetTitle"); el.sheetBody = $("sheetBody"); el.sheetClose = $("sheetClose");
  el.modal = $("modal"); el.modalCard = $("modalCard"); el.toast = $("toast");
}

/* ---------- 저장 · 코인 · 진행 ---------- */
function getCoins() { const n = Number(store.get("coins", "30")); return isFinite(n) ? n : 30; }
function setCoins(n) { store.set("coins", String(Math.max(0, Math.round(n)))); updateCoinsUI(); }
function addCoins(n) { const before = getCoins(); setCoins(before + n); if (n > 0) Audio2.sfx("coin"); return getCoins(); }
function spendCoins(n) { const c = getCoins(); if (c < n) return false; setCoins(c - n); return true; }
function updateCoinsUI() {
  const c = getCoins();
  ["coinNum", "homeCoinNum"].forEach(function (id) { const n = $(id); if (n) n.textContent = String(c); });
}
function isCleared(idx) { return store.get("cleared." + idx, "0") === "1"; }
function getBest(idx) { return Number(store.get("best." + idx, "0")) || 0; }
function isDailyDone(k) { return store.get("daily." + k, "0") === "1"; }
function clearedCount() { let n = 0; for (let i = 0; i < STAGES.length; i++) if (isCleared(i)) n++; return n; }
function dailyStats(now) {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("n2m.daily.") === 0 && localStorage.getItem(k) === "1") total++;
    }
  } catch (e) {}
  let streak = 0;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!isDailyDone(dateKey(base))) base.setDate(base.getDate() - 1);
  for (let i = 0; i < 366; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    if (isDailyDone(dateKey(d))) streak++; else break;
  }
  return { total: total, streak: streak };
}
function layoutPrettyName(id) {
  for (let i = 0; i < STAGES.length; i++) if (STAGES[i].layout === id) return STAGES[i].name;
  return "보드";
}

/* ---------- 토스트 · 진동 ---------- */
let toastTimer = null;
function toast(text, ms) {
  if (!el.toast) return;
  el.toast.textContent = text;
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.toast.classList.remove("show"); }, ms || 2400);
}
function vibrate(p) {
  if (!settings.vibration) return;
  try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
}

/* ---------- 해법 계산 (역방향 페어 제거 + 고속 페어 솔버) ---------- */
const MAX_LAYER = 8;
const PEEL_GRAPH_CACHE = new WeakMap();

function peelGraph(tiles) {
  const n = tiles.length;
  let gr = PEEL_GRAPH_CACHE.get(tiles);
  if (gr && gr.n === n) return gr;
  const pos = new Map();
  for (let i = 0; i < n; i++) { const t = tiles[i]; pos.set(t.x + "," + t.y + "," + t.z, i); }
  const coveredBy = [], coverList = [], leftOf = [], rightOf = [];
  for (let i = 0; i < n; i++) { coveredBy.push([]); coverList.push([]); leftOf.push([]); rightOf.push([]); }
  for (let i = 0; i < n; i++) {
    const t = tiles[i];
    for (let dz = 1; dz <= MAX_LAYER; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const j = pos.get((t.x + dx) + "," + (t.y + dy) + "," + (t.z + dz));
          if (j != null) { coveredBy[i].push(j); coverList[j].push(i); }
        }
      }
    }
    for (let dy = -1; dy <= 1; dy++) {
      const l = pos.get((t.x - 2) + "," + (t.y + dy) + "," + t.z);
      if (l != null) leftOf[i].push(l);
      const r = pos.get((t.x + 2) + "," + (t.y + dy) + "," + t.z);
      if (r != null) rightOf[i].push(r);
    }
  }
  gr = { n: n, coveredBy: coveredBy, coverList: coverList, leftOf: leftOf, rightOf: rightOf };
  PEEL_GRAPH_CACHE.set(tiles, gr);
  return gr;
}

function makePeelState(tiles, graph, remIdx) {
  const n = tiles.length;
  const alive = new Uint8Array(n);
  for (let k = 0; k < remIdx.length; k++) alive[remIdx[k]] = 1;
  const block = new Int16Array(n), lc = new Int16Array(n), rc = new Int16Array(n);
  const freeSet = new Set();
  function refresh(i) {
    if (!alive[i]) { freeSet.delete(i); return; }
    if (block[i] === 0 && (lc[i] === 0 || rc[i] === 0)) freeSet.add(i); else freeSet.delete(i);
  }
  for (let k = 0; k < remIdx.length; k++) {
    const i = remIdx[k];
    let b = 0, l = 0, r = 0;
    const cb = graph.coveredBy[i];
    for (let q = 0; q < cb.length; q++) if (alive[cb[q]]) b++;
    const lo = graph.leftOf[i];
    for (let q = 0; q < lo.length; q++) if (alive[lo[q]]) l++;
    const ro = graph.rightOf[i];
    for (let q = 0; q < ro.length; q++) if (alive[ro[q]]) r++;
    block[i] = b; lc[i] = l; rc[i] = r;
  }
  for (let k = 0; k < remIdx.length; k++) refresh(remIdx[k]);
  const st = {
    n: n, alive: alive, block: block, lc: lc, rc: rc, freeSet: freeSet, count: remIdx.length,
    remove: function (i) {
      alive[i] = 0; freeSet.delete(i); st.count--;
      const cl = graph.coverList[i];
      for (let q = 0; q < cl.length; q++) { const j = cl[q]; if (alive[j]) { block[j]--; if (block[j] === 0) refresh(j); } }
      const lo = graph.leftOf[i];
      for (let q = 0; q < lo.length; q++) { const j = lo[q]; if (alive[j]) { rc[j]--; if (rc[j] === 0) refresh(j); } }
      const ro = graph.rightOf[i];
      for (let q = 0; q < ro.length; q++) { const j = ro[q]; if (alive[j]) { lc[j]--; if (lc[j] === 0) refresh(j); } }
    }
  };
  return st;
}

function unlockScore(graph, st, i) {
  let s = 0;
  const cl = graph.coverList[i];
  for (let q = 0; q < cl.length; q++) { const j = cl[q]; if (st.alive[j] && st.block[j] === 1) s += 2; }
  const lo = graph.leftOf[i];
  for (let q = 0; q < lo.length; q++) { const j = lo[q]; if (st.alive[j] && st.block[j] === 0 && st.rc[j] === 1) s += 1; }
  const ro = graph.rightOf[i];
  for (let q = 0; q < ro.length; q++) { const j = ro[q]; if (st.alive[j] && st.block[j] === 0 && st.lc[j] === 1) s += 1; }
  return s;
}

/* 같은 그림 제약 없이 임의의 두 자유 패로 전체 제거 순서를 찾는다 (보드 생성 · 섞기용) */
function findRemovalOrder(tiles, remIdx, rng) {
  if (remIdx.length === 0) return [];
  if (remIdx.length % 2) return null;
  const graph = peelGraph(tiles);
  const attempts = rng ? 20 : 1;
  for (let t = 0; t < attempts; t++) {
    const st = makePeelState(tiles, graph, remIdx);
    const order = [];
    let ok = true;
    while (st.count > 0) {
      const frees = Array.from(st.freeSet);
      if (frees.length < 2) { ok = false; break; }
      const pickOne = function (list) {
        let best = list[0], bestScore = -Infinity;
        for (let q = 0; q < list.length; q++) {
          const i = list[q];
          let sc = unlockScore(graph, st, i);
          if (t > 0 && rng) sc += rng() * (t === 1 ? 2.5 : 5);
          else if (rng) sc += rng() * 0.02;
          if (sc > bestScore) { bestScore = sc; best = i; }
        }
        return best;
      };
      // 두 장 모두 "지금 이 순간" 자유로운 패여야 한다 (한 장을 고른 뒤에도 다른 한 장은 그대로 자유)
      const a = pickOne(frees);
      let b = -1, bScore = -Infinity;
      for (let q = 0; q < frees.length; q++) {
        const i = frees[q];
        if (i === a) continue;
        let sc = unlockScore(graph, st, i);
        if (t > 0 && rng) sc += rng() * (t === 1 ? 2.5 : 5);
        else if (rng) sc += rng() * 0.02;
        if (sc > bScore) { bScore = sc; b = i; }
      }
      if (b < 0) { ok = false; break; }
      st.remove(a);
      st.remove(b);
      order.push([a, b]);
    }
    if (ok) return order;
  }
  return null;
}

/* 같은 그림 패끼리만 맞춰 끝까지 풀 수 있는지 — 실제 플레이 규칙 그대로의 솔버 */
function solvePairs(tiles, remIdx, faceOf, attempts, dfsBudget) {
  if (remIdx.length === 0) return [];
  if (remIdx.length % 2) return null;
  const graph = peelGraph(tiles);
  const tries = attempts || 16;
  for (let t = 0; t < tries; t++) {
    const st = makePeelState(tiles, graph, remIdx);
    const order = [];
    let ok = true;
    while (st.count > 0) {
      const byFace = new Map();
      st.freeSet.forEach(function (i) {
        const f = faceOf(i);
        let arr = byFace.get(f);
        if (!arr) { arr = []; byFace.set(f, arr); }
        arr.push(i);
      });
      const cands = [];
      byFace.forEach(function (arr) {
        if (arr.length < 2) return;
        arr.sort(function (x, y) { return unlockScore(graph, st, y) - unlockScore(graph, st, x); });
        const lim = Math.min(arr.length, 4);
        for (let a = 0; a < lim; a++) for (let b = a + 1; b < lim; b++) cands.push([arr[a], arr[b]]);
      });
      if (!cands.length) { ok = false; break; }
      let chosen = null, bestScore = -Infinity;
      const wild = t >= 2 && Math.random() < 0.25;
      if (wild) chosen = cands[Math.floor(Math.random() * cands.length)];
      if (!wild) {
        for (let q = 0; q < cands.length; q++) {
          const a = cands[q][0], b = cands[q][1];
          let sc = unlockScore(graph, st, a) + unlockScore(graph, st, b);
          if (st.lc[a] !== 0 && st.rc[a] !== 0) sc -= 1;
          if (t > 0) sc += Math.random() * (t === 1 ? 2 : 5);
          else sc += Math.random() * 0.01;
          if (sc > bestScore) { bestScore = sc; chosen = cands[q]; }
        }
      }
      st.remove(chosen[0]);
      st.remove(chosen[1]);
      order.push(chosen);
    }
    if (ok) return order;
  }
  // 그리디가 실패하면 한정 예산의 정확 탐색(DFS + 메모)으로 확실히 확인한다
  const budget = dfsBudget || 60000;
  let nodes = 0;
  const dead = new Set();
  function rec(aliveArr) {
    if (aliveArr.length === 0) return [];
    if (nodes++ > budget) return null;
    const key = aliveArr.slice().sort(function (a, b) { return a - b; }).join(",");
    if (dead.has(key)) return null;
    const st = makePeelState(tiles, graph, aliveArr);
    const byFace = new Map();
    st.freeSet.forEach(function (i) {
      const f = faceOf(i);
      let arr = byFace.get(f);
      if (!arr) { arr = []; byFace.set(f, arr); }
      arr.push(i);
    });
    const cands = [];
    byFace.forEach(function (arr) {
      if (arr.length < 2) return;
      arr.sort(function (x, y) { return unlockScore(graph, st, y) - unlockScore(graph, st, x); });
      const lim = Math.min(arr.length, 4);
      for (let a = 0; a < lim; a++) for (let b = a + 1; b < lim; b++) {
        cands.push([arr[a], arr[b], unlockScore(graph, st, arr[a]) + unlockScore(graph, st, arr[b])]);
      }
    });
    cands.sort(function (p, q) { return q[2] - p[2]; });
    for (let q = 0; q < cands.length; q++) {
      const a = cands[q][0], b = cands[q][1];
      const next = [];
      for (let k = 0; k < aliveArr.length; k++) { const i = aliveArr[k]; if (i !== a && i !== b) next.push(i); }
      const r = rec(next);
      if (r) { r.unshift([a, b]); return r; }
      if (nodes > budget) return null;
    }
    dead.add(key);
    return null;
  }
  return rec(remIdx.slice());
}

/* 같은 그림 패가 윗층·좌우에 몰리지 않도록 문양(face)을 골고루 배분해 pairId 를 부여 */
function assignFaces(order, tiles, F, rng) {
  const nPairs = order.length;
  if (!nPairs || F < 1) return;
  const quota = new Array(F);
  const base = Math.floor(nPairs / F);
  for (let f = 0; f < F; f++) quota[f] = base;
  const extra = nPairs % F;
  const off = rng ? Math.floor(rng() * F) : 0;
  for (let k = 0; k < extra; k++) quota[(k + off) % F]++;
  const remaining = quota.slice();
  const placed = [];
  const bandUsed = [];
  for (let f = 0; f < F; f++) { placed.push([]); bandUsed.push({}); }
  const occ = new Array(F).fill(0);
  function penalty(f, p) {
    let pen = 0;
    const arr = placed[f];
    for (let q = 0; q < arr.length; q++) {
      const dx = Math.abs(p.x - arr[q][0]), dy = Math.abs(p.y - arr[q][1]), dz = Math.abs(p.z - arr[q][2]);
      if (dz === 0) {
        if (dx <= 2 && dy <= 2) pen += 14;
        else if (dx <= 4 && dy <= 4) pen += 3;
      } else if (dz === 1) {
        if (dx <= 1 && dy <= 1) pen += 9;
        else if (dx <= 3 && dy <= 3) pen += 2;
      } else if (dz === 2 && dx <= 1 && dy <= 1) pen += 2;
    }
    return pen;
  }
  for (let k = 0; k < nPairs; k++) {
    const a = tiles[order[k][0]], b = tiles[order[k][1]];
    const band = Math.max(a.z, b.z);
    let bestF = -1, bestPen = Infinity;
    for (let f = 0; f < F; f++) {
      if (remaining[f] <= 0) continue;
      let pen = penalty(f, a) + penalty(f, b);
      // 같은 층 띠(윗층)에 같은 그림 패가 또 나오지 않게 — 위·아래층으로 골고루
      pen += (bandUsed[f][band] || 0) * 30;
      if (bandUsed[f][band + 1]) pen += 10;
      if (bandUsed[f][band - 1]) pen += 6;
      if (rng) pen += rng() * 1.2;
      if (pen < bestPen) { bestPen = pen; bestF = f; }
    }
    remaining[bestF]--;
    bandUsed[bestF][band] = (bandUsed[bestF][band] || 0) + 1;
    placed[bestF].push([a.x, a.y, a.z], [b.x, b.y, b.z]);
    const pid = bestF + F * occ[bestF];
    occ[bestF]++;
    a.pairId = pid; b.pairId = pid;
  }
}

function generateBoard(layoutId, seed) {
  const layers = LAYOUT_RAW[layoutId];
  if (!layers) return null;
  const geom = [];
  for (let z = 0; z < layers.length; z++) for (const p of layers[z]) geom.push({ x: p[0], y: p[1], z: z });
  const rng = mulberry32(seed);
  const idx = geom.map(function (_, i) { return i; });
  const order = findRemovalOrder(geom, idx, rng);
  if (!order) return null;
  const F = FACE_COUNT[settings.tileSet] || 16;
  const tiles = geom.map(function (g, i) { return { id: i, x: g.x, y: g.y, z: g.z, pairId: -1, removed: false, el: null, px: 0, py: 0 }; });
  assignFaces(order, tiles, F, rng);
  return tiles;
}

/* ---------- 보드 크기 계산 & 배치 ---------- */
function applyBoardMetrics(layoutId) {
  const layers = LAYOUT_RAW[layoutId];
  if (!layers) return false;
  const bb = layoutBBox(layers);
  const rect = el.boardArea.getBoundingClientRect();
  const bw = rect.width, bh = rect.height;
  if (bw < 60 || bh < 60) return false;
  const padX = 10, padTop = 10, padBottom = 12;
  const availW = bw - padX * 2 - 6;
  const availH = bh - padTop - padBottom - 6;
  const maxTW = window.innerWidth >= 760 ? 74 : 60;
  const spanX = bb.w / 2, spanY = bb.h / 2;
  const liftRatio = 0.07, sideRatio = 0.115;
  const twW = availW / spanX;
  const twH = availH / (spanY * ASPECT + bb.maxZ * liftRatio + sideRatio);
  let tw = Math.floor(Math.min(maxTW, twW, twH));
  tw = Math.max(26, tw);
  const th = Math.round(tw * ASPECT);
  const lift = Math.max(3, Math.round(tw * liftRatio));
  const side = Math.max(4, Math.round(tw * sideRatio));
  const contentW = spanX * tw;
  const contentH = spanY * th + bb.maxZ * lift;
  const ox = padX + 3 + (availW - contentW) / 2 - bb.minX * (tw / 2);
  const oy = padTop + (availH - contentH) / 2 - (bb.minY * (th / 2) - bb.maxZ * lift);
  M.tw = tw; M.th = th; M.lift = lift; M.side = side; M.ox = ox; M.oy = oy;
  el.board.style.setProperty("--tw", tw + "px");
  el.board.style.setProperty("--th", th + "px");
  el.board.style.setProperty("--lift", lift + "px");
  el.board.style.setProperty("--side", side + "px");
  return true;
}
function positionTiles() {
  for (const t of G.tiles) {
    if (!t.el) continue;
    const x = M.ox + t.x * (M.tw / 2);
    const y = M.oy + t.y * (M.th / 2) - t.z * M.lift;
    t.px = x + M.tw / 2; t.py = y + M.th / 2;
    t.el.style.left = x.toFixed(1) + "px";
    t.el.style.top = y.toFixed(1) + "px";
    t.el.style.zIndex = String(100 + t.z * 100 + Math.round(t.y));
  }
}

/* ---------- 타일 상태 계산 ---------- */
function refreshStatus() {
  if (!G.tiles.length) return;
  const rem = [];
  for (const t of G.tiles) if (!t.removed) rem.push(t.id);
  const set = new Set();
  for (const i of rem) { const t = G.tiles[i]; set.add(t.x + "," + t.y + "," + t.z); }
  const free = [], covered = new Set(), side = new Set();
  for (const i of rem) {
    const t = G.tiles[i];
    let cov = false;
    for (let dz = 1; dz <= MAX_LAYER && !cov; dz++) {
      for (let dx = -1; dx <= 1 && !cov; dx++) {
        for (let dy = -1; dy <= 1 && !cov; dy++) {
          if (set.has((t.x + dx) + "," + (t.y + dy) + "," + (t.z + dz))) cov = true;
        }
      }
    }
    if (cov) { covered.add(i); continue; }
    let lb = false, rb = false;
    for (let dy = -1; dy <= 1; dy++) {
      if (set.has((t.x - 2) + "," + (t.y + dy) + "," + t.z)) lb = true;
      if (set.has((t.x + 2) + "," + (t.y + dy) + "," + t.z)) rb = true;
    }
    if (!lb || !rb) free.push(i); else side.add(i);
  }
  G.status = { free: free, covered: covered, side: side, freeSet: new Set(free) };
  const counts = new Map();
  for (const i of free) {
    const f = faceIndexForPair(G.tiles[i].pairId, settings.tileSet);
    counts.set(f, (counts.get(f) || 0) + 1);
  }
  let matches = 0;
  counts.forEach(function (c) { matches += Math.floor(c / 2); });
  G.matches = matches;
  for (const t of G.tiles) {
    if (!t.el) continue;
    if (t.removed) { t.el.classList.remove("is-free", "is-locked"); continue; }
    const isFree = G.status.freeSet.has(t.id);
    t.el.classList.toggle("is-free", isFree);
    t.el.classList.toggle("is-locked", !isFree);
  }
  updateHUD();
  updateBanner();
}
function matchablePairs() {
  const byFace = new Map();
  for (const i of G.status.free) {
    const f = faceIndexForPair(G.tiles[i].pairId, settings.tileSet);
    if (!byFace.has(f)) byFace.set(f, []);
    byFace.get(f).push(i);
  }
  const out = [];
  byFace.forEach(function (arr) {
    for (let a = 0; a < arr.length; a++) for (let b = a + 1; b < arr.length; b++) out.push([arr[a], arr[b]]);
  });
  return out;
}

/* ---------- 렌더 ---------- */
function refreshTileFaces() {
  for (const t of G.tiles) {
    if (!t.el) continue;
    const face = t.el.querySelector(".face");
    if (face) face.innerHTML = faceSVG(settings.tileSet, faceIndexForPair(t.pairId, settings.tileSet));
  }
}
function renderBoard() {
  el.board.innerHTML = "";
  el.fx.innerHTML = "";
  const frag = document.createDocumentFragment();
  G.tiles.forEach(function (t, i) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tile is-entering";
    btn.dataset.id = String(t.id);
    btn.setAttribute("aria-label", "패");
    btn.innerHTML = '<span class="face">' + faceSVG(settings.tileSet, faceIndexForPair(t.pairId, settings.tileSet)) + "</span>";
    btn.style.animationDelay = Math.min(420, i * 8) + "ms";
    t.el = btn;
    if (t.removed) btn.classList.add("is-dead");
    frag.appendChild(btn);
  });
  el.board.appendChild(frag);
  applyBoardMetrics(G.layoutId);
  positionTiles();
  refreshStatus();
  setTimeout(function () { G.tiles.forEach(function (t) { if (t.el) t.el.classList.remove("is-entering"); }); }, 760);
}

/* ---------- HUD · 배지 · 타이머 ---------- */
function updateHUD() {
  const remaining = G.tiles.filter(function (t) { return !t.removed; }).length;
  const stStage = $("stStage");
  if (stStage) stStage.textContent = G.mode === "daily" ? "오늘" : ((G.stageIdx + 1) + "/" + STAGES.length);
  const stLeft = $("stLeft"); if (stLeft) stLeft.textContent = String(remaining);
  const mEl = $("stMatches");
  if (mEl) {
    if (settings.showMatches) {
      mEl.textContent = String(G.matches || 0);
      mEl.classList.toggle("is-zero", G.active && !G.finished && remaining > 0 && (G.matches || 0) === 0);
    } else {
      mEl.textContent = "—";
      mEl.classList.remove("is-zero");
    }
  }
  const sEl = $("stScore"); if (sEl) sEl.textContent = (G.score || 0).toLocaleString("ko-KR");
  const cEl = $("stCombo");
  if (cEl) { cEl.textContent = "×" + (G.combo || 0); cEl.classList.toggle("is-hot", (G.combo || 0) >= 2); }
  updateCoinsUI();
  updateTimerLabel();
}
function updateTimerLabel() {
  const t = $("timer");
  if (!t) return;
  t.textContent = fmtTime(G.elapsedMs);
  t.classList.toggle("hidden", !settings.timer);
}
function timerTick() {
  const now = performance.now();
  if (G.running && G.active && !overlayOpen() && document.visibilityState === "visible") {
    G.elapsedMs += now - G.lastTick;
  }
  G.lastTick = now;
  updateTimerLabel();
}
function overlayOpen() {
  return (el.modal && !el.modal.classList.contains("hidden")) || (el.sheet && !el.sheet.classList.contains("hidden"));
}
function startTimer() { G.running = true; G.lastTick = performance.now(); }
function stopTimer() { G.running = false; }

/* ---------- 광고 자격 ---------- */
function ensureAdDay() {
  const k = dateKey();
  if (store.get("ad.day", "") !== k) {
    store.set("ad.day", k);
    store.set("ad.count", "0");
    store.set("ad.lastAt", "0");
  }
}
function adStatus(kind) {
  if (Monetization.CONFIG.adsOff) return "hidden";
  if (G.mode === "stage") {
    const min = kind === "hint" ? 5 : 6; // Lv6+ 힌트 · Lv7+ 섞기 (Lv1~5 광고 미노출)
    if (G.stageIdx < min) return "hidden";
  }
  if (G.adUsed) return "used";
  if (sessionAdCount >= Monetization.CONFIG.sessionCap) return "cap";
  ensureAdDay();
  if (Number(store.get("ad.count", "0")) >= Monetization.CONFIG.dailyCap) return "cap";
  const last = Number(store.get("ad.lastAt", "0"));
  if (last && Date.now() - last < Monetization.CONFIG.minGapSec * 1000) return "cooldown";
  return "ok";
}
function recordAdView() {
  ensureAdDay();
  store.set("ad.count", String(Number(store.get("ad.count", "0")) + 1));
  store.set("ad.lastAt", String(Date.now()));
  sessionAdCount++;
}
function bannerLabel() {
  if (G.freeShuffle) return "무료로 섞기";
  if (getCoins() >= 20) return "20코인 섞기";
  if (adStatus("shuffle") === "ok") return "광고 보고 섞기";
  return "섞기";
}
function updateDock() {
  if (!G.tiles.length) return;
  const hb = $("hintBadge"), sb = $("shuffleBadge"), ub = $("undoBadge"), rb = $("restartBadge");
  const hintAd = adStatus("hint"), shufAd = adStatus("shuffle");
  const coins = getCoins();
  if (G.freeHint) { hb.textContent = "무료 1"; hb.className = "tool-badge"; }
  else if (hintAd === "ok") { hb.textContent = "광고 +1"; hb.className = "tool-badge is-ad"; }
  else { hb.textContent = "10 코인"; hb.className = "tool-badge" + (coins < 10 ? " is-off" : ""); }
  $("btnHint").classList.toggle("is-dim", !G.freeHint && coins < 10 && hintAd !== "ok");
  if (G.freeShuffle) { sb.textContent = "무료 1"; sb.className = "tool-badge"; }
  else if (shufAd === "ok") { sb.textContent = "광고 +1"; sb.className = "tool-badge is-ad"; }
  else { sb.textContent = "20 코인"; sb.className = "tool-badge" + (coins < 20 ? " is-off" : ""); }
  $("btnShuffle").classList.toggle("is-dim", !G.freeShuffle && coins < 20 && shufAd !== "ok");
  ub.textContent = "무료";
  ub.className = "tool-badge";
  $("btnUndo").classList.toggle("is-dim", G.undoStack.length === 0);
  rb.textContent = "무료";
  rb.className = "tool-badge";
  if (G.bannerShown) el.bannerBtn.textContent = bannerLabel();
}
function updateBanner() {
  const remaining = G.tiles.filter(function (t) { return !t.removed; }).length;
  const show = G.active && !G.finished && remaining > 0 && (G.matches || 0) === 0;
  if (show && !G.bannerShown) el.bannerText.textContent = pick(COPY.noMatches);
  G.bannerShown = show;
  el.banner.classList.toggle("hidden", !show);
  if (show) el.bannerBtn.textContent = bannerLabel();
}
function updateTitle() {
  const tt = $("topTitle");
  if (G.mode === "daily") tt.textContent = "오늘의 도전 · " + layoutPrettyName(G.layoutId);
  else tt.textContent = "스테이지 " + (G.stageIdx + 1) + " · " + STAGES[G.stageIdx].name;
}

/* ---------- 파티클 · 팝업 ---------- */
function spawnBurst(px, py) {
  if (settings.reduceMotion) return;
  const n = 7;
  for (let k = 0; k < n; k++) {
    const s = document.createElement("span");
    s.className = "spark" + (k % 3 === 0 ? " is-star" : "");
    const ang = (Math.PI * 2 * k) / n + Math.random() * 0.5;
    const dist = 18 + Math.random() * 26;
    s.style.left = px.toFixed(1) + "px";
    s.style.top = py.toFixed(1) + "px";
    s.style.setProperty("--dx", (Math.cos(ang) * dist).toFixed(1) + "px");
    s.style.setProperty("--dy", (Math.sin(ang) * dist - 8).toFixed(1) + "px");
    s.style.setProperty("--sz", (5 + Math.random() * 5).toFixed(1) + "px");
    el.fx.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 720);
  }
}
function spawnPop(cls, x, y, text) {
  if (settings.reduceMotion) return;
  const d = document.createElement("span");
  d.className = cls;
  d.textContent = text;
  d.style.left = x.toFixed(1) + "px";
  d.style.top = y.toFixed(1) + "px";
  el.fx.appendChild(d);
  setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1000);
}

/* ---------- 힌트 ---------- */
function clearHint() {
  clearTimeout(G.hintTimer);
  G.hintTimer = null;
  for (const i of G.hintIds) { const t = G.tiles[i]; if (t && t.el) t.el.classList.remove("is-hint", "is-tutor"); }
  G.hintIds = [];
}
function doHint() {
  const pairs = matchablePairs();
  if (!pairs.length) { updateBanner(); return false; }
  const remIdx = G.tiles.filter(function (t) { return !t.removed; }).map(function (t) { return t.id; });
  const faceOf = function (i) { return faceIndexForPair(G.tiles[i].pairId, settings.tileSet); };
  const graph = peelGraph(G.tiles);
  const st0 = makePeelState(G.tiles, graph, remIdx);
  const pairScore = function (pr) { return unlockScore(graph, st0, pr[0]) + unlockScore(graph, st0, pr[1]); };
  const ranked = pairs.slice().sort(function (p, q) { return pairScore(q) - pairScore(p); });
  let chosen = null;
  // 현재 판을 끝까지 풀 수 있는 해답을 한 번 구하고, 그 첫 수를 힌트로 보여준다
  const sol = solvePairs(G.tiles, remIdx, faceOf, 90);
  if (sol && sol.length) {
    const fa = faceIndexForPair(G.tiles[sol[0][0]].pairId, settings.tileSet);
    const fb = faceIndexForPair(G.tiles[sol[0][1]].pairId, settings.tileSet);
    const isPair = pairs.some(function (pr) { return (pr[0] === sol[0][0] && pr[1] === sol[0][1]) || (pr[0] === sol[0][1] && pr[1] === sol[0][0]); });
    if (fa === fb && isPair) chosen = sol[0];
  }
  if (!chosen) chosen = ranked[0];
  clearHint();
  G.hintIds = chosen.slice();
  chosen.forEach(function (i) { const t = G.tiles[i]; if (t.el) t.el.classList.add("is-hint"); });
  G.hintTimer = setTimeout(function () { clearHint(); }, 4200);
  Audio2.sfx("hint");
  return true;
}
function onHintClick() {
  if (!G.active || G.finished) return;
  if (!matchablePairs().length) { updateBanner(); return; }
  if (G.freeHint) {
    G.freeHint = false;
    G.hintsUsed++;
    doHint();
    updateDock();
    save();
    return;
  }
  openOffer("hint");
}

/* ---------- 되돌리기 ---------- */
function undo() {
  if (!G.active || G.finished) return;
  if (!G.undoStack.length) { toast("되돌릴 수 있는 수가 없어요."); return; }
  const rec = G.undoStack.pop();
  const a = G.tiles[rec.a], b = G.tiles[rec.b];
  [a, b].forEach(function (t) {
    t.removed = false;
    if (t.el) {
      t.el.classList.remove("is-dead", "is-gone", "is-shake", "is-selected");
      void t.el.offsetWidth;
      t.el.classList.add("is-pop");
      setTimeout(function () { if (t.el) t.el.classList.remove("is-pop"); }, 240);
    }
  });
  G.score = rec.prevScore;
  G.combo = 0;
  G.comboMax = rec.prevComboMax;
  G.lastMatchAt = 0;
  clearTimeout(G.comboTimer);
  clearHint();
  G.selected = null;
  G.undosUsed++;
  Audio2.sfx("undo");
  toast(pick(COPY.undo));
  refreshStatus();
  updateDock();
  save();
}

/* ---------- 섞기 ---------- */
function doShuffle() {
  const remIdx = G.tiles.filter(function (t) { return !t.removed; }).map(function (t) { return t.id; });
  if (!remIdx.length) return false;
  const seed = ((Date.now() ^ Math.imul((G.seed || 1) + 7, 2654435761) ^ Math.imul(G.undoStack.length + 1, 40503)) >>> 0);
  const rng = mulberry32(seed);
  let order = null;
  for (let k = 0; k < 16 && !order; k++) order = findRemovalOrder(G.tiles, remIdx, rng);
  if (!order) return false;
  const F = FACE_COUNT[settings.tileSet] || 16;
  assignFaces(order, G.tiles, F, rng);
  G.undoStack = [];
  G.combo = 0; G.lastMatchAt = 0;
  clearTimeout(G.comboTimer);
  clearHint();
  G.selected = null;
  refreshTileFaces();
  remIdx.forEach(function (i, k) {
    const t = G.tiles[i];
    if (!t.el) return;
    t.el.style.animationDelay = Math.min(240, k * 12) + "ms";
    t.el.classList.remove("is-pop", "is-gone", "is-dead", "is-shake", "is-selected");
    void t.el.offsetWidth;
    t.el.classList.add("is-pop");
  });
  setTimeout(function () { remIdx.forEach(function (i) { if (G.tiles[i] && G.tiles[i].el) G.tiles[i].el.classList.remove("is-pop"); }); }, 500);
  Audio2.sfx("shuffle");
  refreshStatus();
  updateDock();
  save();
  return true;
}
function onShuffleClick() {
  if (!G.active || G.finished) return;
  if (G.freeShuffle) {
    G.freeShuffle = false;
    G.shufflesUsed++;
    doShuffle();
    toast(pick(COPY.shuffleDone));
    updateDock();
    save();
    return;
  }
  openOffer("shuffle");
}

/* ---------- 선택 · 매칭 ---------- */
function selectTile(id) {
  clearHint();
  if (G.selected !== null) { const prev = G.tiles[G.selected]; if (prev && prev.el) prev.el.classList.remove("is-selected"); }
  G.selected = id;
  const t = G.tiles[id];
  if (t.el) t.el.classList.add("is-selected");
  Audio2.sfx("select");
}
function deselectTile() {
  if (G.selected !== null) { const prev = G.tiles[G.selected]; if (prev && prev.el) prev.el.classList.remove("is-selected"); }
  G.selected = null;
}
function blockTile(id) {
  const t = G.tiles[id];
  if (!t || !t.el) return;
  t.el.classList.remove("is-shake");
  void t.el.offsetWidth;
  t.el.classList.add("is-shake");
  setTimeout(function () { if (t.el) t.el.classList.remove("is-shake"); }, 320);
  const msg = G.status.covered.has(id) ? pick(COPY.blockedCovered) : pick(COPY.blockedSides);
  toast(msg);
  Audio2.sfx("blocked");
  vibrate(20);
}
function handleTileClick(id) {
  if (!G.active || G.finished) return;
  const t = G.tiles[id];
  if (!t || t.removed || !t.el) return;
  if (!G.status.freeSet.has(id)) { blockTile(id); return; }
  if (G.selected === id) { deselectTile(); Audio2.sfx("tap"); return; }
  if (G.selected === null) { selectTile(id); return; }
  const a = G.tiles[G.selected];
  if (a.removed) { G.selected = null; selectTile(id); return; }
  const fa = faceIndexForPair(a.pairId, settings.tileSet);
  const fb = faceIndexForPair(t.pairId, settings.tileSet);
  if (fa === fb) { matchPair(G.selected, id); }
  else { deselectTile(); selectTile(id); }
}
function matchPair(aId, bId) {
  const a = G.tiles[aId], b = G.tiles[bId];
  const now = performance.now();
  clearTimeout(G.comboTimer);
  if (G.combo > 0 && now - G.lastMatchAt < 4200) G.combo += 1; else G.combo = 1;
  G.lastMatchAt = now;
  const prevScore = G.score;
  const prevComboMax = G.comboMax;
  const gain = 100 * G.combo;
  G.score += gain;
  if (G.combo > G.comboMax) G.comboMax = G.combo;
  G.undoStack.push({ a: aId, b: bId, gain: gain, prevScore: prevScore, prevComboMax: prevComboMax });
  G.comboTimer = setTimeout(function () { G.combo = 0; updateHUD(); }, 4300);
  G.tutorialActive = false;
  clearHint();
  if (a.el) a.el.classList.remove("is-selected");
  G.selected = null;
  [a, b].forEach(function (t) {
    t.removed = true;
    if (t.el) {
      t.el.classList.remove("is-free", "is-selected", "is-hint");
      t.el.classList.add("is-gone");
      setTimeout(function () { if (t.el && t.removed) t.el.classList.add("is-dead"); }, 260);
    }
    spawnBurst(t.px, t.py);
  });
  const mx = (a.px + b.px) / 2, my = (a.py + b.py) / 2;
  spawnPop("score-pop", mx, my - 8, "+" + gain);
  if (G.combo >= 2) spawnPop("combo-pop", mx, my - 36, "COMBO ×" + G.combo);
  Audio2.sfx("match", G.combo);
  vibrate(12);
  refreshStatus();
  updateDock();
  const remaining = G.tiles.filter(function (t) { return !t.removed; }).length;
  if (remaining === 0) { win(); return; }
  if ((G.matches || 0) === 0) Audio2.sfx("gentle");
  save();
}

/* ---------- 승리 ---------- */
function win() {
  G.finished = true;
  G.running = false;
  const clearBonus = 300;
  G.score += clearBonus;
  clearHint();
  deselectTile();
  updateHUD();
  el.banner.classList.add("hidden");
  Audio2.sfx("win");
  vibrate([12, 40, 18]);
  if (!settings.reduceMotion) spawnBurst(el.boardArea.clientWidth / 2, el.boardArea.clientHeight / 2);
  const timeMs = G.elapsedMs;
  if (G.mode === "stage") {
    const idx = G.stageIdx;
    const first = !isCleared(idx);
    let reward = 0;
    if (first) { reward = STAGES[idx].reward; store.set("cleared." + idx, "1"); addCoins(reward); }
    const prevBest = getBest(idx);
    const isRecord = G.score > prevBest;
    if (isRecord) store.set("best." + idx, G.score);
    const curNext = Number(store.get("stage", "0"));
    if (idx === curNext) store.set("stage", String(Math.min(idx + 1, STAGES.length - 1)));
    clearSave();
    setTimeout(function () { showClearModal({ idx: idx, first: first, reward: reward, timeMs: timeMs, isRecord: isRecord }); }, 420);
  } else {
    const k = G.dailyDate || dateKey();
    const first = !isDailyDone(k);
    let reward = 0;
    if (first) { reward = 15; store.set("daily." + k, "1"); addCoins(reward); }
    clearSave();
    setTimeout(function () { showDailyModal({ first: first, reward: reward, timeMs: timeMs }); }, 420);
  }
}

/* ---------- 저장 · 불러오기 ---------- */
function save() {
  if (!G.tiles.length || G.finished) return;
  const data = {
    v: 2, mode: G.mode, stageIdx: G.stageIdx, dailyDate: G.dailyDate, layoutId: G.layoutId, seed: G.seed,
    tiles: G.tiles.map(function (t) { return [t.x, t.y, t.z, t.pairId, t.removed ? 1 : 0]; }),
    score: G.score, comboMax: G.comboMax,
    freeHint: G.freeHint ? 1 : 0, freeShuffle: G.freeShuffle ? 1 : 0, adUsed: G.adUsed ? 1 : 0,
    elapsedMs: Math.round(G.elapsedMs),
    undo: G.undoStack.map(function (u) { return [u.a, u.b, u.gain, u.prevScore, u.prevComboMax]; })
  };
  store.set("save", JSON.stringify(data));
}
function clearSave() { store.del("save"); }
function loadSave() {
  let d = null;
  try { d = JSON.parse(store.get("save", "")); } catch (e) { d = null; }
  if (!d || d.v !== 2 || !LAYOUT_RAW[d.layoutId] || !Array.isArray(d.tiles) || !d.tiles.length) return null;
  if (d.mode === "daily" && d.dailyDate !== dateKey()) return null;
  if (d.mode === "stage" && !(d.stageIdx >= 0 && d.stageIdx < STAGES.length)) return null;
  if (d.tiles.every(function (t) { return t[4] === 1; })) return null;
  return d;
}

/* ---------- 새 게임 · 이어하기 ---------- */
function showScreen(name) {
  el.home.classList.toggle("hidden", name !== "home");
  el.game.classList.toggle("hidden", name !== "game");
}
function newGame(cfg) {
  let tiles = null, seed = cfg.seed >>> 0;
  for (let attempt = 0; attempt < 8 && !tiles; attempt++) {
    const s = (seed + attempt * 7919) >>> 0;
    tiles = generateBoard(cfg.layoutId, s);
    if (tiles) seed = s;
  }
  if (!tiles) { toast("보드를 만들지 못했어요. 다시 시도해 주세요."); return; }
  G.mode = cfg.mode;
  G.stageIdx = cfg.stageIdx == null ? -1 : cfg.stageIdx;
  G.dailyDate = cfg.dailyDate || null;
  G.layoutId = cfg.layoutId;
  G.seed = seed;
  G.tiles = tiles;
  G.score = 0; G.combo = 0; G.comboMax = 0; G.lastMatchAt = 0;
  clearTimeout(G.comboTimer);
  clearHint();
  G.selected = null; G.undoStack = [];
  G.freeHint = true; G.freeShuffle = true; G.adUsed = false;
  G.hintsUsed = 0; G.shufflesUsed = 0; G.undosUsed = 0;
  G.elapsedMs = 0; G.finished = false; G.active = true;
  G.bannerShown = false; G.tutorialActive = false;
  showScreen("game");
  updateTitle();
  renderBoard();
  updateDock();
  startTimer();
  save();
  Audio2.updateMusic();
  if (G.mode === "stage" && G.stageIdx === 0) startTutorial();
}
function startStage(idx, opts) {
  idx = clamp(Number(idx) || 0, 0, STAGES.length - 1);
  const st = STAGES[idx];
  const seed = (opts && opts.seed != null) ? (opts.seed >>> 0) : (((Date.now() & 0x7fffffff) ^ Math.imul(idx + 1, 2654435761)) >>> 0);
  newGame({ mode: "stage", stageIdx: idx, layoutId: st.layout, seed: seed });
}
function startDaily() {
  const k = dateKey();
  const h = hashStr("noon2night-mahjong-daily-" + k);
  const layoutIdx = DAILY_POOL[h % DAILY_POOL.length];
  newGame({ mode: "daily", dailyDate: k, layoutId: STAGES[layoutIdx].layout, seed: (h ^ 0x9e3779b9) >>> 0 });
}
function resumeSaved() {
  const d = loadSave();
  if (!d) { renderHome(); return; }
  G.mode = d.mode;
  G.stageIdx = d.stageIdx == null ? -1 : d.stageIdx;
  G.dailyDate = d.dailyDate || null;
  G.layoutId = d.layoutId;
  G.seed = d.seed;
  G.tiles = d.tiles.map(function (a, i) { return { id: i, x: a[0], y: a[1], z: a[2], pairId: a[3], removed: !!a[4], el: null, px: 0, py: 0 }; });
  G.score = d.score || 0; G.combo = 0; G.comboMax = d.comboMax || 0; G.lastMatchAt = 0;
  clearTimeout(G.comboTimer);
  clearHint();
  G.selected = null;
  G.undoStack = (d.undo || []).map(function (u) { return { a: u[0], b: u[1], gain: u[2], prevScore: u[3], prevComboMax: u[4] }; });
  G.freeHint = !!d.freeHint; G.freeShuffle = !!d.freeShuffle; G.adUsed = !!d.adUsed;
  G.elapsedMs = d.elapsedMs || 0; G.finished = false; G.active = true;
  G.bannerShown = false; G.tutorialActive = false;
  showScreen("game");
  updateTitle();
  renderBoard();
  updateDock();
  startTimer();
}
function goHome() {
  if (G.active && !G.finished && G.tiles.length) save();
  G.running = false;
  G.active = false;
  clearHint();
  deselectTile();
  closeModalSilent();
  closeSheetSilent();
  showScreen("home");
  renderHome();
}
function startTutorial() {
  G.tutorialActive = true;
  setTimeout(function () {
    if (!G.active || G.finished || G.mode !== "stage" || G.stageIdx !== 0 || G.undoStack.length > 0 || G.score > 0) return;
    toast(COPY.start[0], 3200);
    const pairs = matchablePairs();
    if (pairs.length) {
      clearHint();
      const pr = pairs[0];
      G.hintIds = pr.slice();
      pr.forEach(function (i) { const t = G.tiles[i]; if (t.el) t.el.classList.add("is-tutor"); });
      G.hintTimer = setTimeout(function () { clearHint(); }, 8000);
    }
  }, 700);
}

/* ------------------------------------------------------------
   8. 오버레이 — 모달 · 시트 · 제안
   ------------------------------------------------------------ */
let modalHandlers = {}, modalOpts = {};
function showModal(html, handlers, opts) {
  el.modalCard.innerHTML = html;
  modalHandlers = handlers || {};
  modalOpts = opts || {};
  el.modal.classList.remove("hidden");
  el.scrim.classList.remove("hidden");
  el.modalCard.scrollTop = 0;
}
function closeModal() {
  el.modal.classList.add("hidden");
  el.modalCard.innerHTML = "";
  modalHandlers = {}; modalOpts = {};
  if (el.sheet && el.sheet.classList.contains("hidden")) el.scrim.classList.add("hidden");
}
function closeModalSilent() {
  el.modal.classList.add("hidden");
  el.modalCard.innerHTML = "";
  modalHandlers = {}; modalOpts = {};
}

function showClearModal(info) {
  const hasNext = info.idx + 1 < STAGES.length;
  const html =
    '<div class="m-icon"><svg viewBox="0 0 24 24" class="ic"><path d="M12 3l2.4 5.2 5.6.7-4.1 3.9 1.1 5.6L12 15.7 7 18.4l1.1-5.6L4 8.9l5.6-.7L12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></div>' +
    '<h2 class="m-title">스테이지 클리어!</h2>' +
    '<p class="m-copy">' + pick(COPY.clear) + '</p>' +
    '<div class="m-stats">' +
      '<div class="m-stat"><b>' + G.score.toLocaleString("ko-KR") + '</b><span>점수</span></div>' +
      '<div class="m-stat"><b>×' + G.comboMax + '</b><span>최고 콤보</span></div>' +
      '<div class="m-stat"><b>' + fmtTime(info.timeMs) + '</b><span>걸린 시간</span></div>' +
    '</div>' +
    (info.first
      ? '<div class="m-reward">첫 클리어 보상 +' + info.reward + ' 코인</div>'
      : '<div class="m-reward is-muted">이미 완료한 스테이지예요 · 반복 보상 없음</div>') +
    (info.isRecord && !info.first ? '<p class="m-note">' + COPY.newRecord + '</p>' : '') +
    '<div class="m-actions">' +
      (hasNext ? '<button class="btn-primary" data-act="next">다음 스테이지 · ' + STAGES[info.idx + 1].name + '</button>' : '') +
      '<button class="btn-secondary" data-act="again">이 스테이지 다시 하기</button>' +
      '<button class="btn-ghost" data-act="home">홈으로</button>' +
    '</div>';
  showModal(html, {
    next: function () { closeModal(); startStage(info.idx + 1); },
    again: function () { closeModal(); startStage(info.idx); },
    home: function () { closeModal(); goHome(); }
  }, { kind: "clear", onScrim: function () {} });
}
function showDailyModal(info) {
  const html =
    '<div class="stamp-big"><svg viewBox="0 0 24 24" fill="none" stroke="#fff3e0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
    '<h2 class="m-title">오늘의 도전 완료!</h2>' +
    '<p class="m-copy">' + pick(COPY.dailyDone) + '</p>' +
    '<div class="m-stats">' +
      '<div class="m-stat"><b>' + G.score.toLocaleString("ko-KR") + '</b><span>점수</span></div>' +
      '<div class="m-stat"><b>×' + G.comboMax + '</b><span>최고 콤보</span></div>' +
      '<div class="m-stat"><b>' + fmtTime(info.timeMs) + '</b><span>걸린 시간</span></div>' +
    '</div>' +
    (info.first
      ? '<div class="m-reward">오늘의 도장 + 첫 완료 보상 +' + info.reward + ' 코인</div>'
      : '<div class="m-reward is-muted">오늘 도장은 이미 찍었어요</div>') +
    '<div class="m-actions">' +
      '<button class="btn-primary" data-act="home">홈으로</button>' +
      '<button class="btn-secondary" data-act="again">한 번 더 하기</button>' +
    '</div>';
  showModal(html, {
    home: function () { closeModal(); goHome(); },
    again: function () { closeModal(); startDaily(); }
  }, { kind: "daily", onScrim: function () {} });
  Audio2.sfx("stamp");
}
function confirmRestart() {
  if (!G.active || G.finished) return;
  const html =
    '<h2 class="m-title">처음부터 다시 할까요?</h2>' +
    '<p class="m-copy">지금 판의 진행 상황이 사라져요. 코인은 그대로예요.</p>' +
    '<div class="m-actions">' +
      '<button class="btn-secondary" data-act="yes">다시 시작하기</button>' +
      '<button class="btn-ghost" data-act="no">계속 하기</button>' +
    '</div>';
  showModal(html, {
    yes: function () { closeModal(); restartSame(); },
    no: function () { closeModal(); }
  }, { kind: "confirm", onScrim: function () { closeModal(); } });
}
function restartSame() {
  if (G.mode === "daily") startDaily();
  else startStage(G.stageIdx);
}
function openOffer(kind) {
  const isHint = kind === "hint";
  const cost = isHint ? 10 : 20;
  const coins = getCoins();
  const ads = adStatus(kind);
  const canCoin = coins >= cost;
  const title = isHint ? "힌트를 더 받아볼까요?" : "패를 섞어볼까요?";
  const desc = Monetization.CONFIG.adsOff
    ? (isHint ? "이번 판의 무료 힌트를 다 썼어요. 코인으로 힌트를 하나 더 받아볼까요?" : "무료 섞기를 다 썼어요. 코인으로 한 번 더 섞어볼까요?")
    : (isHint
      ? "이번 판의 무료 힌트를 다 썼어요. 코인으로 받거나, 짧은 광고를 보면 힌트를 하나 더 드려요."
      : "무료 섞기를 다 썼어요. 코인으로 섞거나, 짧은 광고를 보면 한 번 더 섞어드려요.");
  let buttons = "";
  let notes = "";
  if (ads === "ok") {
    buttons += '<button class="btn-ad" data-act="ad">광고 보고 ' + (isHint ? "힌트 +1" : "섞기 +1") + '</button>';
    notes += '<p class="m-note">' + (isHint ? pick(COPY.adHint) : pick(COPY.adShuffle)) + ' 이번 판 광고 보상은 1회까지예요.</p>';
  } else if (ads === "cooldown") {
    buttons += '<button class="btn-ad" disabled>광고는 잠시 후 다시 볼 수 있어요</button>';
  } else if (ads === "used") {
    notes += '<p class="m-note">이번 판에서는 이미 광고 보상을 받았어요.</p>';
  } else if (ads === "cap") {
    notes += '<p class="m-note">오늘은 광고 보상을 충분히 받으셨어요. 내일 다시 만나요.</p>';
  }
  buttons += '<button class="btn-secondary" data-act="coin"' + (canCoin ? "" : " disabled") + '>' + cost + ' 코인으로 ' + (isHint ? "힌트" : "섞기") + ' 받기 · 보유 ' + coins + ' 코인</button>';
  buttons += '<button class="btn-ghost" data-act="cancel">취소</button>';
  const html =
    '<h2 class="m-title">' + title + '</h2>' +
    '<p class="m-copy">' + desc + '</p>' +
    '<div class="m-actions">' + buttons + '</div>' + notes;
  showModal(html, {
    ad: function () { closeModal(); runRewardedAd(kind); },
    coin: function () {
      if (!spendCoins(cost)) { toast("코인이 부족해요."); return; }
      closeModal();
      if (isHint) { G.hintsUsed++; doHint(); } else { G.shufflesUsed++; doShuffle(); }
      toast(isHint ? "짝이 살짝 빛날 거예요." : "패를 다시 섞어드렸어요. 새 길이 열릴 거예요.");
      updateDock(); updateHUD(); save();
    },
    cancel: function () { closeModal(); }
  }, { kind: "offer", onScrim: function () { closeModal(); } });
}
function runRewardedAd(kind) {
  const placement = kind === "hint" ? "hint_plus1" : "shuffle_plus1";
  Monetization.requestRewardedAd(placement).then(function (res) {
    if (!res) return;
    if (res.status === "completed") {
      G.adUsed = true;
      recordAdView();
      if (kind === "hint") {
        G.hintsUsed++;
        doHint();
        toast("광고 보상으로 힌트를 드렸어요. 짝이 살짝 빛날 거예요.");
      } else {
        G.shufflesUsed++;
        doShuffle();
        toast("광고 보상으로 패를 섞어드렸어요. 새 길이 열릴 거예요.");
      }
      Audio2.sfx("coin");
      updateDock(); updateHUD(); save();
    } else if (res.status === "failed") {
      toast("광고를 불러오지 못했어요. 잠시 후 다시 해보세요.");
    }
  }).catch(function () {
    toast("광고를 불러오지 못했어요. 잠시 후 다시 해보세요.");
  });
}

/* ---------- 시트 (테마·설정·스테이지·도움말) ---------- */
let sheetKind = null;
function openSheet(kind) {
  sheetKind = kind;
  el.sheetTitle.textContent =
    kind === "theme" ? "테마 · 타일" :
    kind === "settings" ? "설정" :
    kind === "stages" ? "스테이지 선택" : "플레이 방법";
  renderSheet();
  el.sheet.classList.remove("hidden");
  el.scrim.classList.remove("hidden");
  el.sheetBody.scrollTop = 0;
}
function closeSheet() {
  sheetKind = null;
  el.sheet.classList.add("hidden");
  if (el.modal.classList.contains("hidden")) el.scrim.classList.add("hidden");
}
function closeSheetSilent() {
  sheetKind = null;
  el.sheet.classList.add("hidden");
  if (el.modal.classList.contains("hidden")) el.scrim.classList.add("hidden");
}
function optRow(key, label, desc) {
  return '<div class="opt-row"><div><div class="opt-label">' + label + '</div><div class="opt-desc">' + desc + '</div></div>' +
    '<button class="switch" role="switch" aria-checked="' + (settings[key] ? "true" : "false") + '" aria-label="' + label + '" data-opt="' + key + '"></button></div>';
}
function layoutThumb(layoutId) {
  const layers = LAYOUT_RAW[layoutId];
  if (!layers) return "";
  const TW = 10, TH = 13, LF = 1.6;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const rects = [];
  for (let z = 0; z < layers.length; z++) {
    for (const p of layers[z]) {
      const x = (p[0] / 2) * TW, y = (p[1] / 2) * TH - z * LF;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + TW); maxY = Math.max(maxY, y + TH);
      rects.push({ x: x, y: y, z: z });
    }
  }
  const cols = ["#b99b6f", "#d4b98d", "#ead6b0", "#f6e8cc", "#fdf5e4"];
  rects.sort(function (a, b) { return a.z - b.z || a.y - b.y; });
  const pad = 1.5;
  const svg = rects.map(function (r) {
    return '<rect x="' + r.x.toFixed(1) + '" y="' + r.y.toFixed(1) + '" width="' + TW + '" height="' + TH + '" rx="2.4" fill="' + cols[Math.min(4, r.z)] + '" stroke="#7c5f3d" stroke-width="0.9"/>';
  }).join("");
  return '<svg viewBox="' + (minX - pad).toFixed(1) + " " + (minY - pad).toFixed(1) + " " + (maxX - minX + pad * 2).toFixed(1) + " " + (maxY - minY + pad * 2).toFixed(1) + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + svg + "</svg>";
}
function sheetHTML(kind) {
  if (kind === "theme") {
    const th = THEMES.map(function (t) {
      return '<button class="theme-card ' + (settings.theme === t.id ? "is-active" : "") + '" data-theme-opt="' + t.id + '">' +
        '<span class="sw ' + t.sw + '"></span><b>' + t.name + '</b><small>' + t.desc + '</small></button>';
    }).join("");
    const ts = TILE_SETS.map(function (s) {
      const prev = s.prev.map(function (f) { return '<span class="mini-tile">' + faceSVG(s.id, f) + "</span>"; }).join("");
      return '<button class="set-card ' + (settings.tileSet === s.id ? "is-active" : "") + '" data-set-opt="' + s.id + '">' +
        '<span class="set-prev">' + prev + '</span><b>' + s.name + '</b><small>' + s.desc + '</small></button>';
    }).join("");
    return '<div class="sheet-section-title">배경 테마</div><div class="theme-grid">' + th + '</div>' +
      '<div class="sheet-section-title">타일 세트</div><div class="set-grid">' + ts + '</div>' +
      '<div class="sheet-note">누르는 즉시 바뀌고 자동 저장돼요. 타일 세트는 진행 중인 판에서 바꿔도 그대로 이어져요.</div>';
  }
  if (kind === "settings") {
    const s = dailyStats(new Date());
    return '<button class="btn-secondary sheet-theme-link" data-open-theme="1">테마 · 타일 바꾸기</button>' +
      '<div class="sheet-section-title">소리 · 진동</div>' +
      optRow("music", "배경 음악", "기기에서 바로 합성하는 잔잔한 오르골과 패드") +
      optRow("sound", "효과음", "나무 패 소리와 맑은 화음") +
      optRow("vibration", "진동", "패가 맞을 때 살짝 울려요 (지원 기기)") +
      '<div class="sheet-section-title">플레이 화면</div>' +
      optRow("timer", "타이머 표시", "시간 제한은 없어요. 원할 때만 초시계를 보여드려요") +
      optRow("contrast", "고대비 타일", "테두리와 문양 대비를 더 또렷하게") +
      optRow("showMatches", "가능한 짝 수 표시", "지금 바로 맞출 수 있는 짝의 개수를 숫자로 보여줘요 (기본 숨김)") +
      optRow("dimLocked", "잠긴 패 흐리게", "지금 고를 수 없는 패를 차분하게 보여줘요") +
      optRow("reduceMotion", "움직임 줄이기", "반짝임과 팝업 움직임을 줄여요") +
      '<div class="sheet-section-title">기록</div>' +
      '<div class="sheet-note">보유 코인 ' + getCoins() + '개 · 완료 스테이지 ' + clearedCount() + '/' + STAGES.length + ' · 모은 도장 ' + s.total + '개</div>' +
      '<div class="sheet-note">진행과 설정은 이 기기에 자동으로 저장되고, 인터넷 없이도 플레이할 수 있어요. ' + (Monetization.CONFIG.adsOff ? "광고 없이 즐길 수 있어요." : "강제로 나오는 광고는 없어요.") + '</div>';
  }
  if (kind === "stages") {
    const cards = STAGES.map(function (s, i) {
      const st = layoutStats(s.layout);
      const cleared = isCleared(i);
      const best = getBest(i);
      const cur = G.mode === "stage" && G.stageIdx === i;
      return '<button class="stage-card ' + (cur ? "is-current" : "") + '" data-stage="' + i + '">' +
        '<span class="stage-thumb">' + layoutThumb(s.layout) + '</span>' +
        '<span class="stage-info">' +
          '<span class="stage-num">' + (i + 1) + ' · ' + s.name + '</span>' +
          '<span class="stage-meta">' + st.tiles + '패 · ' + st.layers + '층</span>' +
          '<span class="stage-reward ' + (cleared ? "is-done" : "") + '">' + (cleared ? ("완료 ✓" + (best ? " · 최고 " + best.toLocaleString("ko-KR") : "")) : ("첫 클리어 +" + s.reward + " 코인")) + '</span>' +
        '</span></button>';
    }).join("");
    return '<div class="sheet-note">원하는 보드부터 골라서 즐겨보세요. 모든 판은 끝까지 풀 수 있도록 만들어져 있어요.</div>' +
      '<div class="stage-grid">' + cards + '</div>';
  }
  // how
  return '<ul class="how-list">' +
    '<li><span class="how-num">1</span><span>같은 그림 패 두 장을 차례로 누르면 사라져요.</span></li>' +
    '<li><span class="how-num">2</span><span>위에 패가 얹혀 있거나 양쪽이 막힌 패는 고를 수 없어요. 차분한 톤으로 보여드려요.</span></li>' +
    '<li><span class="how-num">3</span><span>막히면 힌트 · 되돌리기 · 섞기를 써보세요. 되돌리기는 언제나 무료예요.</span></li>' +
    '<li><span class="how-num">4</span><span>시간 제한은 없어요. 천천히, 내 속도로 즐겨주세요.</span></li>' +
    '<li><span class="how-num">5</span><span>매일 한 판, 오늘의 도전을 채우면 달력에 도장이 찍혀요.</span></li>' +
    '</ul>' +
    '<div class="sheet-note">' + (Monetization.CONFIG.adsOff
      ? "각 판의 첫 힌트 1회와 첫 섞기 1회는 무료예요. 이후에는 코인(힌트 10 · 섞기 20)으로 쓸 수 있어요."
      : "각 판의 첫 힌트 1회와 첫 섞기 1회는 무료예요. 이후에는 코인(힌트 10 · 섞기 20)으로 쓰거나, 원할 때만 짧은 보상형 광고로 받을 수 있어요. 광고는 스테이지 6부터 힌트, 7부터 섞기에 보여드려요.") + '</div>';
}
function renderSheet() { if (sheetKind) el.sheetBody.innerHTML = sheetHTML(sheetKind); }

/* ---------- 설정 적용 · 테마/타일 전환 ---------- */
function applySettings() {
  document.body.dataset.theme = settings.theme;
  document.body.dataset.tileset = settings.tileSet;
  document.body.classList.toggle("dim-locked", settings.dimLocked);
  document.body.classList.toggle("hc-on", settings.contrast);
  document.body.classList.toggle("reduce-motion", settings.reduceMotion);
  const anySound = settings.sound || settings.music;
  const on = $("soundIconOn"), off = $("soundIconOff");
  if (on) on.classList.toggle("hidden", !anySound);
  if (off) off.classList.toggle("hidden", anySound);
  const t = $("timer");
  if (t) t.classList.toggle("hidden", !settings.timer);
  updateTimerLabel();
  Audio2.updateMusic();
}
function setTheme(id) {
  if (!["library", "cafe", "hanbok"].includes(id)) return;
  settings.theme = id;
  store.set("theme", id);
  applySettings();
}
function setTileSet(id) {
  if (!["noon2", "hanbok", "classic"].includes(id)) return;
  settings.tileSet = id;
  store.set("tileSet", id);
  document.body.dataset.tileset = id;
  if (G.tiles.length) {
    refreshTileFaces();
    refreshStatus();
  }
}
function toggleOpt(key) {
  if (!(key in settings)) return;
  settings[key] = !settings[key];
  store.set("opt." + key, settings[key] ? "1" : "0");
  applySettings();
  if (G.tiles.length) updateHUD();
  renderSheet();
}
function toggleMasterSound() {
  if (settings.sound || settings.music) {
    window.__prevSound = { sound: settings.sound, music: settings.music };
    settings.sound = false; settings.music = false;
  } else {
    const p = window.__prevSound || { sound: true, music: true };
    settings.sound = !!p.sound; settings.music = !!p.music;
    if (!settings.sound && !settings.music) settings.sound = true;
  }
  store.set("opt.sound", settings.sound ? "1" : "0");
  store.set("opt.music", settings.music ? "1" : "0");
  applySettings();
  if (sheetKind === "settings") renderSheet();
}

/* ---------- 홈 ---------- */
function renderCalendar(now) {
  const y = now.getFullYear(), m = now.getMonth();
  const firstDow = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const today = now.getDate();
  const wds = ["일", "월", "화", "수", "목", "금", "토"];
  let html = wds.map(function (d) { return '<span class="cal-wd">' + d + "</span>"; }).join("");
  for (let i = 0; i < firstDow; i++) html += '<span class="cal-day is-blank"></span>';
  for (let d = 1; d <= days; d++) {
    const k = y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    const cls = ["cal-day"];
    if (d === today) cls.push("is-today");
    if (d > today) cls.push("is-future");
    if (isDailyDone(k)) cls.push("is-stamped");
    html += '<span class="' + cls.join(" ") + '">' + d + "</span>";
  }
  $("calendar").innerHTML = html;
}
function renderHome() {
  updateCoinsUI();
  const cur = clamp(Number(store.get("stage", "0")) || 0, 0, STAGES.length - 1);
  $("btnStartLabel").textContent = "스테이지 " + (cur + 1) + " · " + STAGES[cur].name;
  const sv = loadSave();
  const rb = $("btnResume");
  if (sv) {
    rb.classList.remove("hidden");
    $("btnResumeLabel").textContent = sv.mode === "daily"
      ? "이어서 하기 · 오늘의 도전"
      : "이어서 하기 · 스테이지 " + (sv.stageIdx + 1) + " · " + STAGES[sv.stageIdx].name;
  } else rb.classList.add("hidden");
  const now = new Date();
  const wd = ["일", "월", "화", "수", "목", "금", "토"];
  $("dailyDateLabel").textContent = (now.getMonth() + 1) + "월 " + now.getDate() + "일 " + wd[now.getDay()] + "요일";
  const doneToday = isDailyDone(dateKey(now));
  $("btnDailyLabel").textContent = doneToday ? "오늘 도전 완료 · 한 번 더 하기" : "오늘의 도전 시작";
  $("btnDaily").classList.toggle("is-done", doneToday);
  renderCalendar(now);
  const st = dailyStats(now);
  $("dailyStreak").textContent = st.streak >= 2 ? ("연속 " + st.streak + "일 · 도장 " + st.total + "개") : ("도장 " + st.total + "개");
  $("homeTagline").textContent = COPY.start[0];
}

/* ------------------------------------------------------------
   9. 이벤트 바인딩 · 초기화
   ------------------------------------------------------------ */
function bindEvents() {
  $("btnStart").addEventListener("click", function () {
    Audio2.unlock();
    const cur = clamp(Number(store.get("stage", "0")) || 0, 0, STAGES.length - 1);
    startStage(cur);
  });
  $("btnResume").addEventListener("click", function () { Audio2.unlock(); resumeSaved(); });
  $("btnDaily").addEventListener("click", function () { Audio2.unlock(); startDaily(); });
  $("btnStages").addEventListener("click", function () { openSheet("stages"); });
  $("btnTheme").addEventListener("click", function () { openSheet("theme"); });
  $("btnHomeSettings").addEventListener("click", function () { openSheet("settings"); });
  $("btnHow").addEventListener("click", function () { openSheet("how"); });
  $("sheetClose").addEventListener("click", closeSheet);
  $("btnHome").addEventListener("click", goHome);
  $("btnSound").addEventListener("click", toggleMasterSound);
  $("btnSettings").addEventListener("click", function () { openSheet("settings"); });
  $("btnHint").addEventListener("click", onHintClick);
  $("btnUndo").addEventListener("click", undo);
  $("btnShuffle").addEventListener("click", onShuffleClick);
  $("btnRestart").addEventListener("click", confirmRestart);
  $("bannerBtn").addEventListener("click", function () {
    if (G.freeShuffle) { G.freeShuffle = false; G.shufflesUsed++; doShuffle(); toast(pick(COPY.shuffleDone)); updateDock(); save(); }
    else openOffer("shuffle");
  });
  el.board.addEventListener("click", function (e) {
    const b = e.target.closest(".tile");
    if (!b) return;
    Audio2.unlock();
    handleTileClick(Number(b.dataset.id));
  });
  el.modalCard.addEventListener("click", function (e) {
    const b = e.target.closest("[data-act]");
    if (!b || b.disabled) return;
    const fn = modalHandlers[b.dataset.act];
    if (fn) fn(b);
  });
  el.scrim.addEventListener("click", function () {
    if (!el.modal.classList.contains("hidden")) {
      if (modalOpts.onScrim) modalOpts.onScrim();
      return;
    }
    if (!el.sheet.classList.contains("hidden")) closeSheet();
  });
  el.sheetBody.addEventListener("click", function (e) {
    const t = e.target.closest("[data-theme-opt],[data-set-opt],[data-opt],[data-stage],[data-open-theme]");
    if (!t) return;
    if (t.dataset.openTheme) { openSheet("theme"); }
    else if (t.dataset.themeOpt) { setTheme(t.dataset.themeOpt); Audio2.sfx("select"); renderSheet(); }
    else if (t.dataset.setOpt) { setTileSet(t.dataset.setOpt); Audio2.sfx("select"); renderSheet(); }
    else if (t.dataset.opt) { toggleOpt(t.dataset.opt); }
    else if (t.dataset.stage) { closeSheet(); startStage(Number(t.dataset.stage)); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (!el.modal.classList.contains("hidden")) { if (modalOpts.onScrim) modalOpts.onScrim(); else if (modalOpts.kind === "confirm" || modalOpts.kind === "offer") closeModal(); }
      else if (!el.sheet.classList.contains("hidden")) closeSheet();
    }
  });
  window.addEventListener("pointerdown", function once() {
    Audio2.unlock();
    Audio2.updateMusic();
    window.removeEventListener("pointerdown", once);
  }, { once: true, passive: true });
  let rt = null;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      if (!el.game.classList.contains("hidden") && G.tiles.length) { applyBoardMetrics(G.layoutId); positionTiles(); }
    }, 120);
  });
  document.addEventListener("visibilitychange", function () { G.lastTick = performance.now(); });
}

/* ---------- 디버그/자동화 API ---------- */
function buildDebug() {
  function snap() {
    const remaining = G.tiles.filter(function (t) { return !t.removed; });
    return {
      screen: el.game.classList.contains("hidden") ? "home" : "game",
      mode: G.mode, stageIdx: G.stageIdx, dailyDate: G.dailyDate, layoutId: G.layoutId, seed: G.seed,
      tiles: G.tiles.length, remaining: remaining.length,
      matches: G.matches || 0, free: (G.status.free || []).slice(),
      covered: Array.from(G.status.covered || []), side: Array.from(G.status.side || []),
      score: G.score, combo: G.combo, comboMax: G.comboMax,
      coins: getCoins(), freeHint: G.freeHint, freeShuffle: G.freeShuffle, adUsed: G.adUsed,
      undoLen: G.undoStack.length, hintIds: G.hintIds.slice(), selected: G.selected,
      theme: settings.theme, tileSet: settings.tileSet,
      banner: !el.banner.classList.contains("hidden"), bannerText: el.bannerText.textContent, bannerBtn: el.bannerBtn.textContent,
      modal: modalOpts.kind || null, sheet: sheetKind, finished: G.finished,
      elapsedMs: Math.round(G.elapsedMs), timerVisible: !$("timer").classList.contains("hidden"),
      settings: JSON.parse(JSON.stringify(settings)),
      adStatus: { hint: adStatus("hint"), shuffle: adStatus("shuffle") },
      metrics: { tw: M.tw, th: M.th, lift: M.lift, side: M.side, ox: M.ox, oy: M.oy }
    };
  }
  return {
    G: G,
    snapshot: snap,
    matchablePairs: matchablePairs,
    tileInfo: function (id) {
      const t = G.tiles[id];
      if (!t) return null;
      let rect = null;
      if (t.el) { const r = t.el.getBoundingClientRect(); rect = { x: r.x, y: r.y, w: r.width, h: r.height }; }
      return {
        id: t.id, x: t.x, y: t.y, z: t.z, pairId: t.pairId, face: faceIndexForPair(t.pairId, settings.tileSet),
        removed: t.removed, free: G.status.freeSet.has(id), covered: G.status.covered.has(id), side: G.status.side.has(id), rect: rect
      };
    },
    startStage: startStage, startDaily: startDaily, resume: resumeSaved, goHome: goHome,
    hint: onHintClick, undo: undo, shuffle: onShuffleClick, restart: restartSame,
    setTheme: setTheme, setTileSet: function (id) { setTileSet(id); if (sheetKind) renderSheet(); },
    openSheet: openSheet, closeSheet: closeSheet, closeModal: closeModal,
    addCoins: addCoins,
    resetAdLimits: function () { ensureAdDay(); store.set("ad.count", "0"); store.set("ad.lastAt", "0"); sessionAdCount = 0; },
    forceNoMatches: function () {
      /* 테스트 전용: 자유 패의 문양을 겹치지 않게 흩어 0매치 상태를 만든다 */
      const free = (G.status.free || []).slice();
      const rem = G.tiles.filter(function (t) { return !t.removed; });
      const pids = Array.from(new Set(rem.map(function (t) { return t.pairId; })));
      const F = FACE_COUNT[settings.tileSet];
      const used = new Set();
      let cursor = 0;
      free.forEach(function (i) {
        const t = G.tiles[i];
        for (let k = 0; k < pids.length; k++) {
          const pid = pids[(cursor + k) % pids.length];
          if (!used.has(pid % F)) { t.pairId = pid; used.add(pid % F); cursor = (cursor + k + 1) % pids.length; break; }
        }
      });
      refreshTileFaces();
      refreshStatus();
      updateDock();
      return G.matches;
    },
    freeTileIds: function () { return (G.status.free || []).slice(); },
    blockedTileId: function () { const c = G.status.covered; if (c && c.size) return Array.from(c)[0]; const sd = G.status.side; if (sd && sd.size) return Array.from(sd)[0]; return -1; },
    clearAll: function () {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf("n2m.") === 0) keys.push(k); }
        keys.forEach(function (k) { localStorage.removeItem(k); });
      } catch (e) {}
    },
    canSolve: function () {
      const remIdx = G.tiles.filter(function (t) { return !t.removed; }).map(function (t) { return t.id; });
      const faceOf = function (i) { return faceIndexForPair(G.tiles[i].pairId, settings.tileSet); };
      return !!solvePairs(G.tiles, remIdx, faceOf, 120);
    },
    tileFace: function (id) { return faceIndexForPair(G.tiles[id].pairId, settings.tileSet); },
    solveAll: function () {
      let moves = 0;
      const faceOf = function (i) { return faceIndexForPair(G.tiles[i].pairId, settings.tileSet); };
      while (G.active && !G.finished) {
        const remIdx = G.tiles.filter(function (t) { return !t.removed; }).map(function (t) { return t.id; });
        let sol = solvePairs(G.tiles, remIdx, faceOf, 90);
        if (!sol) {
          const pairs = matchablePairs();
          if (!pairs.length) {
            if (G.freeShuffle) { G.freeShuffle = false; doShuffle(); continue; }
            break;
          }
          sol = [pairs[0]];
        }
        let progressed = false;
        for (let k = 0; k < sol.length; k++) {
          const a = sol[k][0], b = sol[k][1];
          if (G.tiles[a].removed || G.tiles[b].removed) continue;
          if (!G.status.freeSet.has(a) || !G.status.freeSet.has(b)) continue;
          if (faceIndexForPair(G.tiles[a].pairId, settings.tileSet) !== faceIndexForPair(G.tiles[b].pairId, settings.tileSet)) continue;
          handleTileClick(a);
          handleTileClick(b);
          moves++;
          progressed = true;
        }
        if (!progressed) break;
        if (moves > 400) break;
      }
      return moves;
    }
  };
}

function init() {
  bindEls();
  applySettings();
  renderHome();
  showScreen("home");
  bindEvents();
  updateCoinsUI();
  setInterval(timerTick, 250);
  window.N2M = buildDebug();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
