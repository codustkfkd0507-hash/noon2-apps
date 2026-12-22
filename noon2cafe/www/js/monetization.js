"use strict";
/* ============================================================
   눈투나잇 카페 v2 — 수익화 어댑터 (시뮬레이션 모드)
   ------------------------------------------------------------
   · 보상형 광고 3종 / 소과금 상품 2종을 한 곳에서 관리
   · 결과 규격: 광고 completed | cancelled | failed
                결제 success   | cancelled | failed
   · 정상 완료(completed/success)된 요청에만 보상 지급 (게임 쪽에서 처리)
   · transactionId 로 중복 보상 방지
   · 취소·실패 시 쿨타임·일일 횟수는 차감하지 않음 (게임 쪽 규칙)
   ------------------------------------------------------------
   실제 출시 시: CONFIG.mode = "capacitor" 로 바꾸고
   capacitorRewardedAd / capacitorPurchase 안의 예시를 실제 플러그인 호출로 교체
   ============================================================ */
(function () {
  var CONFIG = {
    mode: "simulation", /* "simulation" | "capacitor" */
    simulationAdSeconds: 4,
    simulationPurchaseDelayMs: 550,
    admob: {
      rewardedAdUnitId: "ca-app-pub-3940256099942544/5224354917", /* Google 공식 테스트 보상형 ID */
      testMode: true
    },
    placements: {
      double_income: { id: "double_income", name: "수익 2배", rewardText: "10분 동안 온라인 수익 ×2" },
      instant_rush_hour: { id: "instant_rush_hour", name: "러시아워 즉시 발동", rewardText: "45초 동안 수익 ×2" },
      double_offline: { id: "double_offline", name: "오프라인 수익 2배", rewardText: "미수령 오프라인 보상 ×2" }
    },
    products: {
      remove_ads: { id: "remove_ads", name: "광고 제거", priceKRW: 4900, priceLabel: "₩4,900" },
      starter_pack: { id: "starter_pack", name: "웰컴 스타터 팩", priceKRW: 3300, priceLabel: "₩3,300" }
    }
  };

  /* 시뮬레이션 광고 크리에이티브 — 자사 채널 안내 카드 */
  var CREATIVES = [
    { head: "눈투나잇 플레이리스트", body: "카페 재즈와 포근한 발라드, 지금 음악 앱에서 만나요", bg: "linear-gradient(135deg,#31406b,#6b4f6e)" },
    { head: "포근한 글방", body: "토닥토닥 한 줄 위로, 카드 한 장으로 읽는 이야기", bg: "linear-gradient(135deg,#8a6a4f,#c9a06a)" },
    { head: "자정의 기록관", body: "밤에 보면 더 재밌는 미스터리 이야기", bg: "linear-gradient(135deg,#1d2436,#37423d)" },
    { head: "눈투카페 시즌 메뉴", body: "새 계절 시그니처가 카페에 찾아왔어요", bg: "linear-gradient(135deg,#b86d50,#e0a35e)" }
  ];

  var processedTxns = {};
  var txnSeq = 0;

  function $(id) { return document.getElementById(id); }
  function makeTxn(prefix) {
    txnSeq += 1;
    return prefix + "-" + Date.now().toString(36) + "-" + txnSeq.toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36);
  }

  /* ---------- 시뮬레이션: 보상형 광고 오버레이 ---------- */
  function simulateRewardedAd(placement) {
    return new Promise(function (resolve) {
      var overlay = $("adOverlay"), claimBtn = $("adClaim"), cancelBtn = $("adCancel");
      var bar = $("adBar"), timer = $("adTimer");
      if (!overlay || !claimBtn || !cancelBtn) {
        resolve({ status: "failed", placement: placement, source: "simulation", reason: "no_ui", transactionId: makeTxn("ad") });
        return;
      }
      var meta = CONFIG.placements[placement] || { name: "보상 광고", rewardText: "" };
      var creative = CREATIVES[Math.floor(Math.random() * CREATIVES.length)];
      $("adTitle").textContent = meta.name;
      $("adReward").textContent = meta.rewardText || "";
      $("adHead").textContent = creative.head;
      $("adBody").textContent = creative.body;
      $("adCreative").style.background = creative.bg;
      overlay.classList.add("on");
      overlay.setAttribute("aria-hidden", "false");

      claimBtn.disabled = true;
      claimBtn.textContent = "보상 받기";
      cancelBtn.disabled = false;
      bar.style.width = "0%";

      var totalSec = Math.max(1, CONFIG.simulationAdSeconds);
      var start = Date.now();
      var finished = false;
      var tick = null;

      function cleanup() {
        if (tick) { clearInterval(tick); tick = null; }
        claimBtn.removeEventListener("click", onClaim);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.classList.remove("on");
        overlay.setAttribute("aria-hidden", "true");
      }
      function onClaim() {
        if (!finished) return;
        cleanup();
        resolve({ status: "completed", placement: placement, source: "simulation", transactionId: makeTxn("ad") });
      }
      function onCancel() {
        cleanup();
        resolve({ status: "cancelled", placement: placement, source: "simulation", transactionId: makeTxn("ad") });
      }
      claimBtn.addEventListener("click", onClaim);
      cancelBtn.addEventListener("click", onCancel);

      timer.textContent = "광고 시청 중 · " + totalSec + "초 후 보상";
      tick = setInterval(function () {
        var elapsed = Date.now() - start;
        var p = Math.min(1, elapsed / (totalSec * 1000));
        bar.style.width = (p * 100) + "%";
        if (p >= 1) {
          clearInterval(tick); tick = null;
          finished = true;
          timer.textContent = "시청 완료! 보상을 받아가세요";
          claimBtn.disabled = false;
        } else {
          timer.textContent = "광고 시청 중 · " + Math.max(1, Math.ceil(totalSec - elapsed / 1000)) + "초 후 보상";
        }
      }, 80);
    });
  }

  /* ---------- 시뮬레이션: 결제 확인 ---------- */
  function simulatePurchase(sku) {
    return new Promise(function (resolve) {
      var overlay = $("buyOverlay");
      var okBtn = $("buyOk"), cancelBtn = $("buyCancel"), desc = $("buyDesc"), price = $("buyPrice"), title = $("buyTitle");
      if (!overlay || !okBtn || !cancelBtn) {
        resolve({ status: "failed", sku: sku, source: "simulation", reason: "no_ui", transactionId: makeTxn("pay") });
        return;
      }
      var product = CONFIG.products[sku] || { name: "상품", priceLabel: "" };
      var meta = (window.CAFE_DATA && window.CAFE_DATA.products) || [];
      var detail = null;
      for (var i = 0; i < meta.length; i++) if (meta[i].id === sku) detail = meta[i];
      title.textContent = "결제 시뮬레이션 · " + product.name;
      desc.textContent = detail ? detail.desc : "테스트용 결제입니다. 실제 금액이 청구되지 않아요.";
      price.textContent = product.priceLabel;
      overlay.classList.add("on");
      overlay.setAttribute("aria-hidden", "false");
      okBtn.disabled = false;
      cancelBtn.disabled = false;
      okBtn.textContent = "결제하기";

      function cleanup() {
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        overlay.classList.remove("on");
        overlay.setAttribute("aria-hidden", "true");
      }
      function onOk() {
        okBtn.disabled = true; cancelBtn.disabled = true;
        okBtn.textContent = "결제 중…";
        setTimeout(function () {
          cleanup();
          resolve({ status: "success", sku: sku, source: "simulation", transactionId: makeTxn("pay") });
        }, CONFIG.simulationPurchaseDelayMs);
      }
      function onCancel() {
        cleanup();
        resolve({ status: "cancelled", sku: sku, source: "simulation", transactionId: makeTxn("pay") });
      }
      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
    });
  }

  /* ---------- Capacitor(실제 출시) 자리 ---------- */
  function capacitorRewardedAd(placement) {
    /* 실제 구현 예시:
      var AdMob = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
      if (!AdMob) return Promise.resolve({ status:"failed", placement:placement, source:"capacitor", reason:"admob_plugin_missing" });
      return AdMob.prepareRewardVideoAd({ adId: CONFIG.admob.rewardedAdUnitId, isTesting: CONFIG.admob.testMode })
        .then(function(){ return AdMob.showRewardVideoAd(); })
        .then(function(reward){
          return reward && reward.amount > 0
            ? { status:"completed", placement:placement, source:"capacitor", transactionId:makeTxn("ad"), reward:reward }
            : { status:"failed", placement:placement, source:"capacitor", reason:"no_reward", transactionId:makeTxn("ad") };
        })
        .catch(function(err){
          return { status:"failed", placement:placement, source:"capacitor", reason:String((err && err.message) || err), transactionId:makeTxn("ad") };
        });
    */
    return Promise.resolve({ status: "failed", placement: placement, source: "capacitor", reason: "not_implemented", transactionId: makeTxn("ad") });
  }

  function capacitorPurchase(sku) {
    return Promise.resolve({ status: "failed", sku: sku, source: "capacitor", reason: "not_implemented", transactionId: makeTxn("pay") });
  }

  window.NoonCafeMonetization = {
    mode: CONFIG.mode,
    config: CONFIG,
    placements: CONFIG.placements,
    products: CONFIG.products,
    showRewardedAd: function (placement) {
      if (CONFIG.mode === "capacitor") return capacitorRewardedAd(placement);
      return simulateRewardedAd(placement);
    },
    purchaseProduct: function (sku) {
      if (CONFIG.mode === "capacitor") return capacitorPurchase(sku);
      return simulatePurchase(sku);
    },
    isProcessed: function (txnId) { return !!(txnId && processedTxns[txnId]); },
    markProcessed: function (txnId) { if (txnId) processedTxns[txnId] = true; }
  };
})();
