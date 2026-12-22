"use strict";
/* ============================================================
   눈투나잇 카페 v2 — 통합 밸런스 데이터
   기획(쳇대리) JSON + 리서치(모야) + 대사(콩돌)를 한 파일로 통합
   외부 요청 없음 · 모든 수치는 이 파일 하나로 조정
   ============================================================ */
(function () {
  var D = {};

  D.game = {
    id: "noon_tonight_cafe_v2",
    title: "눈투나잇 카페",
    subtitle: "NOON 2 NIGHT CAFE",
    balanceVersion: "2.1.0",
    initialCoins: 120,
    maxCafeLevel: 30,
    maxMenuLevel: 10,
    maxStaffLevel: 5,
    interiorSlots: 8,
    menuPriceGrowthPerLevel: 0.15,
    menuUpgradeCostGrowth: 1.16,
    staffCafeLevelsPerUpgradeUnlock: 3,
    baseOfflineEfficiency: 0.45,
    maxOfflineEfficiency: 0.65,
    minOfflineSeconds: 60,
    maxOfflineSeconds: 28800,
    maxTemporaryIncomeMultiplier: 2,
    baseTipRate: 0.10,
    /* v2.1 연타 가속·대기 제로 */
    defaultAutoBrew: true,
    tapBoostRate: 0.28,          /* 1탭당 현재 제작시간의 28% 즉시 단축 */
    tapBoostMinMs: 1000,         /* 최소 1.0초는 즉시 단축 */
    tapTipRate: 0.04,            /* 연타 잔돈: +1 ~ floor(판매가×4%) */
    catTipRate: 0.15,            /* 고양이 버터 쓰다듬기 팁: max(2, floor(판매가×15%)) */
    catTipCooldownSeconds: 5,
    regularTapTipRate: 0.08,     /* 단골손님 톡톡 팁: max(1, floor(판매가×8%)) */
    regularTapCooldownSeconds: 10,
    saveKey: "noon2cafe_v2_save",
    dailyResetTimezone: "Asia/Seoul"
  };

  /* ---------- 시간대 (하루 = 실제 30분) ---------- */
  D.cycleSeconds = 1800;
  D.phases = [
    { id: "day", name: "낮", mood: "햇살", start: 0, end: 720, icon: "sun",
      trackTitle: "Morning Coffee, Soft Sunshine", koreanTitle: "햇살이 머무는 카페", bpm: 82 },
    { id: "sunset", name: "노을", mood: "황금빛", start: 720, end: 1080, icon: "sunset",
      trackTitle: "Golden Hour Latte", koreanTitle: "노을 한 잔", bpm: 72 },
    { id: "night", name: "밤", mood: "달빛", start: 1080, end: 1800, icon: "moon",
      trackTitle: "Moonlight After Closing", koreanTitle: "마지막 손님이 떠난 뒤", bpm: 60 }
  ];

  /* ---------- 메뉴 12종 ---------- */
  D.menus = [
    { id: "espresso", name: "에스프레소", category: "coffee", art: "espresso", unlockLevel: 1, basePrice: 12, baseUpgradeCost: 45, productionSeconds: 2 },
    { id: "americano", name: "아메리카노", category: "coffee", art: "americano", unlockLevel: 2, basePrice: 18, baseUpgradeCost: 80, productionSeconds: 4 },
    { id: "cafe_latte", name: "카페라떼", category: "coffee", art: "latte", unlockLevel: 4, basePrice: 30, baseUpgradeCost: 140, productionSeconds: 5 },
    { id: "cappuccino", name: "카푸치노", category: "coffee", art: "latte", unlockLevel: 6, basePrice: 44, baseUpgradeCost: 240, productionSeconds: 6 },
    { id: "vanilla_latte", name: "바닐라 라떼", category: "coffee", art: "latte", unlockLevel: 8, basePrice: 65, baseUpgradeCost: 380, productionSeconds: 7 },
    { id: "caramel_macchiato", name: "카라멜 마키아토", category: "coffee", art: "latte", unlockLevel: 10, basePrice: 90, baseUpgradeCost: 580, productionSeconds: 8 },
    { id: "hand_drip", name: "핸드드립 커피", category: "coffee", art: "drip", unlockLevel: 12, basePrice: 130, baseUpgradeCost: 900, productionSeconds: 9 },
    { id: "croissant", name: "버터 크루아상", category: "dessert", art: "croissant", unlockLevel: 14, basePrice: 175, baseUpgradeCost: 1350, productionSeconds: 10 },
    { id: "madeleine", name: "허니 마들렌", category: "dessert", art: "madeleine", unlockLevel: 16, basePrice: 245, baseUpgradeCost: 2000, productionSeconds: 12 },
    { id: "basque_cheesecake", name: "바스크 치즈케이크", category: "dessert", art: "cake", unlockLevel: 19, basePrice: 360, baseUpgradeCost: 3200, productionSeconds: 14 },
    { id: "tiramisu", name: "클래식 티라미수", category: "dessert", art: "cake", unlockLevel: 23, basePrice: 540, baseUpgradeCost: 4900, productionSeconds: 16 },
    { id: "season_signature", name: "시즌 시그니처", category: "coffee", art: "signature", unlockLevel: 27, basePrice: 820, baseUpgradeCost: 7600, productionSeconds: 18 }
  ];

  /* ---------- 직원 5종 ---------- */
  D.staff = [
    { id: "barista", name: "모카", role: "바리스타", desc: "다정한 미소와 베이지색 앞치마. 커피를 빠르고 정성스럽게 준비해요.", unlockLevel: 2,
      costs: [150, 300, 750, 1800, 4000], income: [0.6, 1.2, 2.0, 3.0, 4.5],
      effect: { type: "production_time_reduction", label: "제작 시간", suffix: "% 감소", values: [3, 5, 8, 12, 15], scale: 100 },
      look: { skin: "#f4c9a4", hair: "#4a3226", outfit: "#c9a87c", accent: "#f3e6cf", hairStyle: "bun" } },
    { id: "patissier", name: "마들렌", role: "파티시에", desc: "달콤한 디저트 냄새를 풍기는 차분한 제빵사.", unlockLevel: 8,
      costs: [1500, 2500, 5500, 12000, 24000], income: [0.8, 1.5, 2.6, 4.0, 6.0],
      effect: { type: "dessert_sale_bonus", label: "디저트 판매가", suffix: "% 증가", values: [5, 8, 12, 16, 20], scale: 100 },
      look: { skin: "#f6d0b0", hair: "#7a4a2c", outfit: "#e7b46a", accent: "#fff3da", hairStyle: "bun" } },
    { id: "roaster", name: "로이", role: "로스터", desc: "동그란 안경과 깊은 원두 향이 인상적인 커피 전문가.", unlockLevel: 12,
      costs: [5500, 8500, 18000, 36000, 70000], income: [1.0, 2.0, 3.5, 5.5, 8.0],
      effect: { type: "coffee_sale_bonus", label: "커피 판매가", suffix: "% 증가", values: [5, 8, 12, 16, 20], scale: 100 },
      look: { skin: "#edc19c", hair: "#2e2622", outfit: "#5d6b57", accent: "#d8c6a8", hairStyle: "short", glasses: true } },
    { id: "manager", name: "헤이즐", role: "매니저", desc: "언제나 작은 수첩을 들고 카페를 정리하는 믿음직한 매니저.", unlockLevel: 18,
      costs: [19000, 30000, 60000, 120000, 220000], income: [1.5, 2.8, 4.8, 7.5, 11.0],
      effect: { type: "offline_efficiency_additive", label: "오프라인 효율", suffix: "%p 증가", values: [5, 8, 12, 16, 20], scale: 100 },
      look: { skin: "#f2c8a6", hair: "#3a2a22", outfit: "#b86d50", accent: "#f6e7cf", hairStyle: "long" } },
    { id: "cat_mascot", name: "버터", role: "고양이 마스코트", desc: "햇살이 비치는 곳이라면 어디든 잠드는 치즈태비 고양이.", unlockLevel: 5,
      costs: [500, 800, 1600, 3500, 7000], income: [0.2, 0.4, 0.7, 1.0, 1.5],
      effect: { type: "regular_tip_multiplier", label: "단골 팁 배율", suffix: "배", values: [1.05, 1.10, 1.15, 1.20, 1.25], scale: 1 },
      look: { skin: "#f0c27a", hair: "#c98a3e", outfit: "#f0c27a", accent: "#fff1d6", hairStyle: "cat" } }
  ];

  /* ---------- 인테리어 8종 ---------- */
  D.interiors = [
    { id: "window_plant", name: "창가 화분", unlockLevel: 3, price: 250, slot: "window", slotLabel: "창가", bonus: 0.02, visual: "식물과 나뭇잎 그림자" },
    { id: "vintage_light", name: "빈티지 조명", unlockLevel: 5, price: 550, slot: "ceiling", slotLabel: "천장", bonus: 0.03, visual: "따뜻한 호박색 조명" },
    { id: "turntable", name: "턴테이블 LP", unlockLevel: 7, price: 1000, slot: "shelf", slotLabel: "선반", bonus: 0.04, visual: "LP 회전 애니메이션" },
    { id: "wood_table", name: "원목 테이블", unlockLevel: 9, price: 1700, slot: "seating", slotLabel: "좌석", bonus: 0.05, visual: "원목 테이블과 의자" },
    { id: "cat_cushion", name: "고양이 방석", unlockLevel: 5, price: 500, slot: "floor", slotLabel: "바닥", bonus: 0.02, visual: "포근한 뜨개질 방석" },
    { id: "terrace", name: "미니 테라스", unlockLevel: 18, price: 14000, slot: "outdoor_seating", slotLabel: "외부 좌석", bonus: 0.08, visual: "야외 좌석 및 정원" },
    { id: "cafe_sign", name: "빈티지 간판", unlockLevel: 15, price: 6000, slot: "exterior_wall", slotLabel: "외벽", bonus: 0.05, visual: "카페 이름 간판 및 야간 점등" },
    { id: "european_awning", name: "유럽풍 어닝", unlockLevel: 22, price: 24000, slot: "entrance", slotLabel: "입구 상단", bonus: 0.07, visual: "줄무늬 햇빛 가리개" }
  ];

  /* ---------- 단골손님 6종 ---------- */
  D.customers = [
    { id: "yunseul", name: "윤슬", role: "필름 사진가", look: "베이지 가디건, 필름 카메라, 캔버스 가방",
      preferredMenuId: "americano", minCafeLevel: 3, allowedTimes: ["day"], requiredInteriorIds: [], tipMultiplier: 1.20,
      dialogue: "오늘의 햇살은 사진으로 남겨두고 싶네요.", timeHint: "낮",
      lookDef: { skin: "#f4cba9", hair: "#5a3d2b", outfit: "#d9c3a0", accent: "#8a6a4f", item: "camera", hairStyle: "bob" } },
    { id: "seoan", name: "서안", role: "소설가", look: "갈색 니트, 둥근 안경, 메모가 가득한 수첩",
      preferredMenuId: "cafe_latte", minCafeLevel: 6, allowedTimes: ["day", "sunset", "night"], requiredInteriorIds: ["vintage_light"], tipMultiplier: 1.35,
      dialogue: "여기서는 이야기가 조금 더 잘 써져요.", timeHint: "언제나",
      lookDef: { skin: "#f1c6a2", hair: "#4a3528", outfit: "#8b6146", accent: "#3b2a20", item: "book", glasses: true, hairStyle: "short" } },
    { id: "yeondu", name: "연두", role: "플로리스트", look: "연두색 앞치마, 작은 꽃다발, 싱그러운 미소",
      preferredMenuId: "caramel_macchiato", minCafeLevel: 10, allowedTimes: ["day"], requiredInteriorIds: ["window_plant"], tipMultiplier: 1.45,
      dialogue: "커피 향과 꽃향기는 참 잘 어울려요.", timeHint: "낮",
      lookDef: { skin: "#f6d0b3", hair: "#3e2c22", outfit: "#a9c08a", accent: "#f2a7b5", item: "flower", hairStyle: "long" } },
    { id: "doyun", name: "도윤", role: "LP 수집가", look: "빈티지 재킷, 헤드폰, 오래된 레코드 가방",
      preferredMenuId: "hand_drip", minCafeLevel: 12, allowedTimes: ["sunset", "night"], requiredInteriorIds: ["turntable"], tipMultiplier: 1.60,
      dialogue: "이 음악, 한 번 더 듣고 가도 될까요?", timeHint: "노을·밤",
      lookDef: { skin: "#efc4a0", hair: "#2f2824", outfit: "#5b6b7a", accent: "#c96f3b", item: "headphones", hairStyle: "short" } },
    { id: "haru", name: "하루", role: "야간 디자이너", look: "남색 가디건과 노트북 가방, 조금 졸린 표정",
      preferredMenuId: "basque_cheesecake", minCafeLevel: 19, allowedTimes: ["night"], requiredInteriorIds: ["wood_table"], tipMultiplier: 1.75,
      dialogue: "하루의 끝에 꼭 들르고 싶은 곳이에요.", timeHint: "밤",
      lookDef: { skin: "#f3c9a8", hair: "#26283a", outfit: "#3c4a6b", accent: "#e7b56d", item: "laptop", hairStyle: "bob" } },
    { id: "moni", name: "모니", role: "여행자", look: "크림색 베레모, 스카프, 작은 여행 가방",
      preferredMenuId: "season_signature", minCafeLevel: 27, allowedTimes: ["day", "sunset", "night"], requiredInteriorIds: ["european_awning"], tipMultiplier: 2.00,
      dialogue: "여행 중에 만난 가장 따뜻한 카페예요.", timeHint: "언제나",
      lookDef: { skin: "#f5ceb0", hair: "#7a4a30", outfit: "#e8c9a0", accent: "#c96f3b", item: "beret", hairStyle: "long" } }
  ];

  D.regularRules = {
    salesPerVisitCheck: 5,
    visitProbability: 0.35,
    globalCooldownSeconds: 600,
    visitDurationSeconds: 120,
    maxConcurrent: 1,
    tipsPerVisit: 1
  };

  /* ---------- 카페 레벨 1~30 ---------- */
  D.levels = [
    { level: 1, xp: 0 }, { level: 2, xp: 150 }, { level: 3, xp: 400 }, { level: 4, xp: 850 }, { level: 5, xp: 1500 },
    { level: 6, xp: 2500 }, { level: 7, xp: 4000 }, { level: 8, xp: 6500 }, { level: 9, xp: 10000 }, { level: 10, xp: 15000 },
    { level: 11, xp: 22000 }, { level: 12, xp: 32000 }, { level: 13, xp: 46000 }, { level: 14, xp: 65000 }, { level: 15, xp: 90000 },
    { level: 16, xp: 125000 }, { level: 17, xp: 170000 }, { level: 18, xp: 225000 }, { level: 19, xp: 295000 }, { level: 20, xp: 380000 },
    { level: 21, xp: 480000 }, { level: 22, xp: 600000 }, { level: 23, xp: 750000 }, { level: 24, xp: 920000 }, { level: 25, xp: 1120000 },
    { level: 26, xp: 1350000 }, { level: 27, xp: 1610000 }, { level: 28, xp: 1900000 }, { level: 29, xp: 2230000 }, { level: 30, xp: 2600000 }
  ];

  /* ---------- 러시아워 (콤보 피버) ---------- */
  D.rush = {
    requiredCombo: 6,
    collectionWindowSeconds: 5,   /* v2.1: 마지막 서빙 후 다음 잔 완성까지 허용되는 콤보 유지 시간 */
    nextProductionWindowSeconds: 8, /* v2.0 호환용(현재 미사용) */
    durationSeconds: 45,
    multiplier: 2,
    cooldownSeconds: 480
  };

  /* ---------- 7일 출석 ---------- */
  D.attendance = [
    { day: 1, baseCoins: 200 }, { day: 2, baseCoins: 400 }, { day: 3, baseCoins: 800 }, { day: 4, baseCoins: 1500 },
    { day: 5, baseCoins: 2500 }, { day: 6, baseCoins: 4000 }, { day: 7, baseCoins: 7500, cosmeticId: "vintage_film_frame" }
  ];
  D.attendanceLevelScaling = 0.15;

  /* ---------- 보상형 광고 3종 ---------- */
  D.ads = [
    { id: "double_income", name: "수익 2배", desc: "온라인 영업 수익 ×2", durationSeconds: 600, cooldownSeconds: 3600, dailyLimit: 4, multiplier: 2 },
    { id: "instant_rush_hour", name: "러시아워 즉시 발동", desc: "45초 동안 수익 ×2", durationSeconds: 45, cooldownSeconds: 1800, dailyLimit: 3, multiplier: 2 },
    { id: "double_offline", name: "오프라인 수익 2배", desc: "미수령 오프라인 보상 ×2", durationSeconds: 0, cooldownSeconds: 1800, dailyLimit: 3, multiplier: 2 }
  ];

  /* ---------- 소과금 상품 2종 (시뮬레이션) ---------- */
  D.products = [
    { id: "remove_ads", name: "광고 제거", priceKRW: 4900, desc: "보상 광고를 보지 않고 바로 받아요 · 쿨타임·일일 한도는 그대로", oneTime: false },
    { id: "starter_pack", name: "웰컴 스타터 팩", priceKRW: 3300, desc: "3,000 코인 + 한정 벽지 스킨", oneTime: true, rewardCoins: 3000, cosmeticId: "welcome_wallpaper" }
  ];

  /* ---------- 프레스티지 (2호점) ---------- */
  D.prestige = {
    requiredCafeLevel: 30,
    requiredWalletCoins: 200000,
    requiredStaffCount: 5,
    requiredMenuId: "season_signature",
    perBonus: 0.10,
    maxBonus: 0.30
  };

  /* ---------- 콩돌 대사 ---------- */
  D.dialogue = {
    customerPools: {
      morning: [
        "출근 전에 여기 안 들르면 하루가 안 시작돼요",
        "어제보다 5분 일찍 왔어요, 칭찬해 주세요",
        "졸린 눈으로 왔는데 커피 향에 벌써 깼어요",
        "오늘 회의 세 개예요… 진하게 부탁해요",
        "아침 햇살이랑 이 커피, 이 조합 반칙 아니에요?"
      ],
      afternoon: [
        "점심 먹고 졸릴 땐 여기 창가 자리가 최고예요",
        "오늘은 일 안 하고 그냥 멍 때리고 싶어요",
        "디저트 하나만 더 시키면 행복 완성인데…",
        "친구랑 수다 떨다 보니 벌써 해가 기울어요",
        "이 시간대 음악이 제일 좋아요, 매일 와야겠어요"
      ],
      sunset: [
        "비 오는 날엔 여기 앉아 있는 게 제일 좋아요",
        "창밖 노을 보면서 마시는 커피, 영화 같아요",
        "우산 없이 왔는데, 오히려 잘됐네요",
        "비 소리랑 잔 부딪히는 소리가 잘 어울려요",
        "노을 질 때 사진 찍으면 다 작품이에요"
      ],
      night: [
        "마감 전에 한 잔 더, 이게 제 하루 마무리예요",
        "밤 카페 분위기, 집에 가기 싫어지네요",
        "오늘도 고생했어요, 저도 사장님도요",
        "조명 켜진 카페 보니까 마음이 포근해요",
        "내일 아침에 또 올게요, 자리 비워 두세요"
      ]
    },
    rush: [
      "손님 몰려온다! 지금부터 진짜 시작이에요",
      "줄이 길어졌어요, 손 빠르게 움직여요!",
      "콤보 터졌다! 이 기세 그대로 가요",
      "주문 폭주 중, 그래도 웃으면서 서빙해요",
      "러시아워예요! 커피 향이 골목까지 퍼져요"
    ],
    levelUp: [
      "카페가 한 단계 더 포근해졌어요",
      "단골들이 늘어난 게 느껴져요, 축하해요!",
      "새 메뉴, 새 분위기, 손님들 반응이 뜨거워요",
      "이 카페, 이제 동네 명소 다 됐네요",
      "레벨업! 오늘은 케이크 하나 더 팔아봐요"
    ],
    offline: [
      "어서 오세요, 기다리고 있었어요",
      "없는 동안에도 카페는 잘 돌아갔어요",
      "보고 싶었어요, 커피 한 잔 내릴게요",
      "돌아오셨네요! 쌓인 수익부터 확인해요",
      "빈자리가 느껴졌어요, 이제 다시 시작해요"
    ],
    prestige: [
      "2호점 오픈! 이 동네도 우리 카페 향으로 물들어요",
      "첫 카페의 포근함 그대로, 두 번째 문을 열었어요",
      "축하해요, 이제 카페 두 곳의 사장님이에요"
    ],
    tips: ["오늘 커피 정말 좋아요!", "단골이라 더 정성껏!", "여기 분위기 최고예요", "또 올게요!"]
  };

  window.CAFE_DATA = D;
})();
