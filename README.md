# noon2-apps

눈투나잇 앱 세 게임의 공개 안내 페이지(개인정보처리방침)와 Android `.aab` 자동 빌드 저장소입니다.

| 앱 | Android 패키지 | 버전 | 폴더 |
| --- | --- | --- | --- |
| 눈투나잇 카페: 힐링 방치형 카페 경영 | `com.noon2night.cafe` | 2.2.0 | [`noon2cafe/`](noon2cafe/) |
| 눈투바운스 네온 갤러그 | `com.noon2bounce.beatshooter` | 2.1.0 | [`noon2bounce/`](noon2bounce/) |
| 눈투나잇 마작 | `com.noon2night.mahjong` | 1.0.0 | [`noon2mahjong/`](noon2mahjong/) |

## 공개 페이지 (GitHub Pages — `docs/`)

- 안내 홈: https://codustkfkd0507-hash.github.io/noon2-apps/
- 눈투나잇 카페 개인정보처리방침: https://codustkfkd0507-hash.github.io/noon2-apps/noon2cafe/privacy.html
- 눈투바운스 개인정보처리방침: https://codustkfkd0507-hash.github.io/noon2-apps/noon2bounce/privacy.html
- 눈투나잇 마작 개인정보처리방침: https://codustkfkd0507-hash.github.io/noon2-apps/noon2mahjong/privacy.html
  - 별칭(같은 페이지로 이동): https://codustkfkd0507-hash.github.io/noon2-apps/privacy_noon2mahjong.html

## `.aab` 자동 빌드 (GitHub Actions)

- 워크플로(카페·바운스): `.github/workflows/build-android-aab.yml` (Actions 탭에서 **Run workflow** 수동 실행, 또는 `main` 푸시 시 자동 실행)
- 워크플로(마작): `.github/workflows/build-mahjong-aab.yml` — `noon2mahjong/**` 변경이 `main` 에 푸시될 때 자동 실행(또는 Actions 탭에서 **Run workflow** 수동 실행, `version_code` 입력으로 versionCode 덮어쓰기 가능)
  - 마작 `versionCode` 는 `noon2mahjong/version_code.txt` 값(현재 `1`)을 사용합니다. Play Console 에 새 빌드를 올리기 전에 이 파일의 숫자를 올려 주세요.
  - 마작 빌드 스크립트는 `noon2mahjong/ci/build_mahjong_aab.sh` 에 있습니다(AdMob 미연결 — `admob.json` 없음).
- 실행: Node 24 · JDK 21 · Android SDK → `npm install` → `npx cap add android` → `npx cap sync android` → `scripts/prepare_android.py` → `./gradlew bundleRelease` → Artifact 업로드
- 결과물: Actions 실행 화면 아래 **Artifacts → `noon2-aab-run<N>`** (마작은 `noon2mahjong-aab-v<N>`) 에서 `app-release.aab` 다운로드

### 서명(선택 — 설정하면 자동 서명)

저장소 Secrets(`Settings → Secrets and variables → Actions`)에 아래 4개를 넣으면 서명된 릴리스 `.aab` 가 만들어집니다.
없으면 서명되지 않은 `app-release-unsigned.aab` 가 만들어지며, Play Console 업로드에는 서명이 필요합니다.

| Secret | 내용 |
| --- | --- |
| `KEYSTORE_BASE64` | 업로드 키스토어 `.jks` 파일을 base64 로 인코딩한 문자열 |
| `KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
| `KEY_ALIAS` | 키 별칭 |
| `KEY_PASSWORD` | 키 비밀번호 |

> 키스토어는 `keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000` 로 만들고,
> `base64 -w0 upload-keystore.jks` 결과를 `KEYSTORE_BASE64` 에 넣습니다. 키스토어와 비밀번호는 안전한 곳에 백업하세요.

## 로컬 구조

```
docs/                      GitHub Pages (index.html + 앱별 privacy.html)
noon2cafe/                 Capacitor 웹 앱(www/) + capacitor.config.json + package.json + 아이콘
noon2bounce/               Capacitor 웹 앱(www/) + capacitor.config.json + package.json + 아이콘
noon2mahjong/              Capacitor 웹 앱(www/, 광고 없음 무료판) + capacitor.config.json + package.json + version_code.txt + 아이콘
scripts/build_aab.sh       한 앱을 .aab 로 빌드 (카페·바운스)
scripts/prepare_android.py 버전 코드/이름 설정 + (Secrets 가 있으면) 서명 설정 + (admob.json 이 있으면) AdMob App ID 주입
.github/workflows/build-android-aab.yml   카페·바운스 빌드
.github/workflows/build-mahjong-aab.yml   마작 빌드 (`noon2mahjong/version_code.txt` 사용, AdMob 미연결)
```

문의: codustkfkd0507@gmail.com
