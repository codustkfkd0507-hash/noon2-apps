"use strict";
/* ============================================================
   눈투바운스 · 네온 갤러그 — 수익화 어댑터
   (AdMob 보상형 광고 · Google Play 인앱결제)
   ------------------------------------------------------------
   - 기본값 mode: "capacitor" — 네이티브 앱(Capacitor Android)에서는 @capacitor-community/admob
     보상형 광고를 호출하고, 일반 브라우저(미리보기)에서는 Capacitor 가 없으므로
     기존 시뮬레이션 오버레이를 그대로 사용합니다.
   - 공개 인터페이스 (window.Noon2BounceMonetization):
       showRewardedAd(placement) → Promise<{ rewarded, placement, source, reason? }>
         placements: "revive" | "coins_2x" | "coin_bonus"
       purchaseProduct(sku)      → Promise<{ purchased, sku, source, reason? }>
         products:   "n2b_remove_ads" (광고 제거 · ₩4,900)
   ============================================================ */
(function(){
  var CONFIG = {
    mode: "capacitor", /* "simulation" | "capacitor" */

    /* Google AdMob — AdMob 콘솔 '눈투바운스' 보상형 광고 단위 ID (운영용 실제 ID)
       · 앱 AndroidManifest APPLICATION_ID: noon2bounce/admob.json (ca-app-pub-9330958239793871~2448165242)
       · 테스트는 AdMob 콘솔 '테스트 기기' 등록으로 — 실제 ID로 본인 기기에서 광고를 클릭하면 무효 트래픽 */
    admob: {
      rewardedAdUnitId: "ca-app-pub-9330958239793871/9125254231",
      testMode: false
    },

    /* Google Play 인앱결제 상품 ID(SKU) — Play Console > 수익 창출 > 제품에서 같은 ID로 등록 */
    products: {
      n2b_remove_ads: {
        type: "non_consumable",
        title: "광고 제거",
        priceLabel: "₩4,900"
      }
    },

    simulationAdSeconds: 5
  };

  /* 시뮬레이션 광고 크리에이티브 — 눈투바운스 채널 가족 크로스 프로모션 */
  var ADS = [
    { head: "눈투바운스 · Noon2Bounce", body: "비트에 맞춰 쏘는 네온 아케이드! 새 게임과 플레이 영상을 채널에서 만나보세요.", bg: "linear-gradient(135deg,#0b1740,#4a1450 55%,#7a1f3d)" },
    { head: "눈투나잇 · Noon2Night", body: "밤에 듣기 좋은 감성 카페 재즈 & 팝 플레이리스트", bg: "linear-gradient(135deg,#1c2a4e,#4a3a72)" },
    { head: "자정의 기록관", body: "밤에 보면 더 재밌는 미스터리 이야기 — 매일 새 에피소드", bg: "linear-gradient(135deg,#131b2e,#3a2f45)" },
    { head: "포근한 글방", body: "토닥토닥 인생 조언, 카드 한 장으로 읽는 위로", bg: "linear-gradient(135deg,#7a5230,#c08a4a)" }
  ];

  var PLACEMENT_TITLES = {
    revive: "부활 보상 광고",
    coins_2x: "코인 2배 보상 광고",
    coin_bonus: "코인 보너스 광고",
    remove_ads: "광고 제거"
  };

  function $(id){ return document.getElementById(id); }

  /* ---------- 시뮬레이션 모드 ---------- */
  function simulateRewardedAd(placement){
    return new Promise(function(resolve){
      var overlay = $("adOverlay");
      var close = $("adClose");
      if(!overlay || !close){
        resolve({ rewarded: false, placement: placement, source: "simulation", reason: "no_ui" });
        return;
      }

      var ad = ADS[Math.floor(Math.random() * ADS.length)];
      $("adTitle").textContent = PLACEMENT_TITLES[placement] || "보상 광고";
      $("adHead").textContent = ad.head;
      $("adBody").textContent = ad.body;
      $("adCreative").style.background = ad.bg;
      overlay.classList.add("on");

      close.disabled = true;
      close.textContent = "보상 받기";

      var totalSec = Math.max(1, Number(CONFIG.simulationAdSeconds) || 5);
      var start = Date.now();
      var finished = false;
      var tick = null;

      $("adBar").style.width = "0%";
      $("adTimer").textContent = totalSec + "초 후 보상을 받을 수 있어요";

      function cleanup(){
        if(tick){ clearInterval(tick); tick = null; }
        close.removeEventListener("click", onClaim);
        overlay.classList.remove("on");
      }
      function onClaim(){
        if(!finished) return;
        cleanup();
        resolve({ rewarded: true, placement: placement, source: "simulation" });
      }

      close.addEventListener("click", onClaim);
      tick = setInterval(function(){
        var elapsed = Date.now() - start;
        var p = Math.min(1, elapsed / (totalSec * 1000));
        $("adBar").style.width = (p * 100) + "%";
        if(p >= 1){
          clearInterval(tick);
          tick = null;
          finished = true;
          $("adTimer").textContent = "광고 시청 완료! 보상을 받아가세요";
          close.disabled = false;
        }else{
          var remain = Math.ceil(totalSec - elapsed / 1000);
          $("adTimer").textContent = remain + "초 후 보상을 받을 수 있어요";
        }
      }, 100);
    });
  }

  function simulatePurchase(sku){
    return new Promise(function(resolve){
      setTimeout(function(){
        resolve({ purchased: true, sku: sku, source: "simulation" });
      }, 500);
    });
  }

  /* ---------- Capacitor(실제 출시) 모드 — AdMob 보상형 ----------
     준비물:
       npm install --save-exact @capacitor-community/admob@9.1.2   ← Capacitor 9 / Android API 26+
       AndroidManifest.xml 에 AdMob App ID 메타데이터 (scripts/prepare_android.py 가 자동 주입)
     흐름: UMP 동의 → AdMob.initialize() 1회 → prepareRewardVideoAd → showRewardVideoAd
     · showRewardVideoAd 가 resolve 되면 보상 획득 (중도 닫으면 REWARDED_AD_CANCELLED 로 reject)
  ------------------------------------------------ */
  var admobReady = null;
  var admobRewardedBusy = false;

  function isNativeApp(){
    try{
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    }catch(e){ return false; }
  }
  function getAdMobPlugin(){
    return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob) || null;
  }
  function ensureAdMobReady(AdMob){
    if(admobReady) return admobReady;
    admobReady = AdMob.requestConsentInfo()
      .then(function(info){
        if(info && info.isConsentFormAvailable && info.status === "REQUIRED"){
          return AdMob.showConsentForm();
        }
        return info;
      })
      .then(function(info){
        if(!info || !info.canRequestAds){
          var e = new Error("consent_not_available");
          e.code = "CONSENT_NOT_AVAILABLE";
          throw e;
        }
        return AdMob.initialize();
      })
      .catch(function(err){
        admobReady = null; /* 실패하면 다음 요청 때 다시 시도 */
        throw err;
      });
    return admobReady;
  }

  function capacitorRewardedAd(placement){
    var AdMob = getAdMobPlugin();
    if(!AdMob){
      return Promise.resolve({ rewarded:false, placement:placement, source:"capacitor", reason:"admob_plugin_missing" });
    }
    if(admobRewardedBusy){
      return Promise.resolve({ rewarded:false, placement:placement, source:"capacitor", reason:"busy" });
    }
    admobRewardedBusy = true;
    return ensureAdMobReady(AdMob)
      .then(function(){
        return AdMob.prepareRewardVideoAd({
          adId: CONFIG.admob.rewardedAdUnitId,
          isTesting: !!CONFIG.admob.testMode
        });
      })
      .then(function(){
        return AdMob.showRewardVideoAd();
      })
      .then(function(reward){
        admobRewardedBusy = false;
        return { rewarded:true, placement:placement, source:"capacitor", reward:reward };
      })
      .catch(function(err){
        admobRewardedBusy = false;
        var code = (err && err.code) ? String(err.code) : "";
        return {
          rewarded:false,
          placement:placement,
          source:"capacitor",
          reason: code || String((err && err.message) || err)
        };
      });
  }

  function capacitorPurchase(sku){
    /*
      실제 구현 예시 (Play Billing 플러그인을 Capacitor 플러그인으로 노출):

      var Billing = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StoreBilling;
      if(!Billing){
        return Promise.resolve({ purchased:false, sku:sku, source:"capacitor", reason:"billing_plugin_missing" });
      }
      return Billing.getProducts({ ids:[sku] })
        .then(function(products){ return Billing.purchase({ id:sku }); })
        .then(function(result){
          return { purchased:true, sku:sku, source:"capacitor", purchaseToken:result && result.purchaseToken };
        })
        .catch(function(err){
          return { purchased:false, sku:sku, source:"capacitor", reason:String((err && err.message) || err) };
        });
    */
    return Promise.resolve({ purchased: false, sku: sku, source: "capacitor", reason: "not_implemented" });
  }

  window.Noon2BounceMonetization = {
    mode: CONFIG.mode,
    config: CONFIG,
    placements: {
      REVIVE: "revive",
      COINS_2X: "coins_2x",
      COIN_BONUS: "coin_bonus"
    },
    products: CONFIG.products,
    showRewardedAd: function(placement){
      if(CONFIG.mode === "capacitor" && isNativeApp()) return capacitorRewardedAd(placement);
      return simulateRewardedAd(placement);
    },
    purchaseProduct: function(sku){
      if(CONFIG.mode === "capacitor") return capacitorPurchase(sku);
      return simulatePurchase(sku);
    }
  };
})();
