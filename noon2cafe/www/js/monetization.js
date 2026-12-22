"use strict";
/* ============================================================
   눈투나잇 카페 v2 — 수익화 어댑터 (AdMob 보상형 · 운영 모드)
   ------------------------------------------------------------
   · 보상형 광고 3종 / 소과금 상품 2종을 한 곳에서 관리
   · 결과 규격: 광고 completed | cancelled | failed
                결제 success   | cancelled | failed
   · 정상 완료(completed/success)된 요청에만 보상 지급 (게임 쪽에서 처리)
   · transactionId 로 중복 보상 방지
   · 취소·실패 시 쿨타임·일일 횟수는 차감하지 않음 (게임 쪽 규칙)
   ------------------------------------------------------------
   출시(AdMob) 모드: CONFIG.mode = "capacitor"
   · 네이티브 앱(Capacitor Android)에서는 @capacitor-community/admob 보상형 광고를 호출
   · 일반 브라우저(미리보기)에서는 Capacitor 가 없으므로 기존 시뮬레이션 오버레이를 그대로 사용
   · capacitorPurchase(인앱결제)는 아직 미구현(별도 Play Billing 작업) — 상점의 결제 버튼은 v2.2.0에서 숨김 처리
   ============================================================ */
(function () {
  var CONFIG = {
    mode: "capacitor", /* "simulation" | "capacitor" */
    simulationAdSeconds: 4,
    simulationPurchaseDelayMs: 550,
    admob: {
      /* AdMob 콘솔 '눈투나잇 카페' 보상형 광고 단위 ID (운영용 실제 ID).
         · 앱 AndroidManifest APPLICATION_ID: noon2cafe/admob.json (ca-app-pub-9330958239793871~8948985255)
         · 테스트는 AdMob 콘솔 '테스트 기기' 등록으로 — 실제 ID로 본인 기기에서 광고를 클릭하면 무효 트래픽 */
      rewardedAdUnitId: "ca-app-pub-9330958239793871/5901672593",
      testMode: false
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

  /* ---------- Capacitor(실제 출시) — AdMob 보상형 ----------
     @capacitor-community/admob 9.x (Android, Capacitor 9) 기준
     1) UMP 동의(requestConsentInfo → 필요 시 showConsentForm) → canRequestAds 확인
     2) AdMob.initialize() 1회 (실패 시 다음 요청에서 재시도)
     3) prepareRewardVideoAd → showRewardVideoAd() : 보상을 받으면 resolve, 중도 닫으면 REWARDED_AD_CANCELLED 로 reject
  ------------------------------------------------ */
  var admobReady = null;
  var admobRewardedBusy = false;

  function isNativeApp() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) { return false; }
  }
  function getAdMobPlugin() {
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob) || null;
  }
  function ensureAdMobReady(AdMob) {
    if (admobReady) return admobReady;
    admobReady = AdMob.requestConsentInfo()
      .then(function (info) {
        if (info && info.isConsentFormAvailable && info.status === "REQUIRED") {
          return AdMob.showConsentForm();
        }
        return info;
      })
      .then(function (info) {
        if (!info || !info.canRequestAds) {
          var e = new Error("consent_not_available");
          e.code = "CONSENT_NOT_AVAILABLE";
          throw e;
        }
        return AdMob.initialize();
      })
      .catch(function (err) {
        admobReady = null; /* 실패하면 다음 요청 때 다시 시도 */
        throw err;
      });
    return admobReady;
  }

  function capacitorRewardedAd(placement) {
    var AdMob = getAdMobPlugin();
    if (!AdMob) {
      return Promise.resolve({ status: "failed", placement: placement, source: "capacitor", reason: "admob_plugin_missing", transactionId: makeTxn("ad") });
    }
    if (admobRewardedBusy) {
      return Promise.resolve({ status: "failed", placement: placement, source: "capacitor", reason: "busy", transactionId: makeTxn("ad") });
    }
    admobRewardedBusy = true;
    return ensureAdMobReady(AdMob)
      .then(function () {
        return AdMob.prepareRewardVideoAd({
          adId: CONFIG.admob.rewardedAdUnitId,
          isTesting: !!CONFIG.admob.testMode
        });
      })
      .then(function () {
        return AdMob.showRewardVideoAd();
      })
      .then(function (reward) {
        admobRewardedBusy = false;
        /* showRewardVideoAd 가 resolve 되면 보상 획득이 확인된 것 (수량은 광고 단위 설정값) */
        return { status: "completed", placement: placement, source: "capacitor", transactionId: makeTxn("ad"), reward: reward };
      })
      .catch(function (err) {
        admobRewardedBusy = false;
        var code = (err && err.code) ? String(err.code) : "";
        return {
          status: code === "REWARDED_AD_CANCELLED" ? "cancelled" : "failed",
          placement: placement,
          source: "capacitor",
          reason: code || String((err && err.message) || err),
          transactionId: makeTxn("ad")
        };
      });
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
      if (CONFIG.mode === "capacitor" && isNativeApp()) return capacitorRewardedAd(placement);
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
