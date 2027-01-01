# Mobile App Release Guide (Android & iOS)

**App Name:** BIN FAIZAL'S Mosque  
**Bundle / Application ID:** `com.binfaizal.mosque.app`  
**Current Version:** `2.3.0` (Android `versionCode 2`, iOS build `2`)  
**Engine:** Next.js 14 Static Export (`out/`) + Capacitor 6

---

## 1. Included Branded Assets & Native Setup

- **Branded App Icons** (generated from `public/icons/icon-512x512.png`):
  - **iOS:** `1024×1024` opaque RGB `AppIcon-512@2x.png` (no alpha channel — App Store compliant)
  - **Android:** `mdpi`–`xxxhdpi` square, circular round, and safe-zone adaptive foreground icons on `#020617` dark navy background
- **Dark Splash Screens (`#020617`):**
  - **iOS:** `2732×2732` centered emblem with subtle blue glow
  - **Android:** Portrait, landscape, and default splash drawables (`mdpi`–`xxxhdpi`)
- **Permissions Configured:**
  - **Android:** `INTERNET`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE`
  - **iOS:** `NSLocationWhenInUseUsageDescription` (Qibla direction)
- **Native Features Wired:** Offline daily Azan reminders (`Alerts ON/OFF`), native GPS Qibla compass + haptics, dark status bar, auto-hide splash screen, Android hardware back button.

---

## 2. Build Android APK & Play Store Bundle (`.aab`)

### Quick Test APK (GitHub Actions — no local SDK needed)
1. Go to **GitHub → Actions → Mobile Builds (Android & iOS) → Run workflow**.
2. Download the **`bin-faizal-mosque-android-debug`** artifact (`.apk`) and install it on any Android phone.

### Local Android Studio Build
```bash
npm install
npm run cap:android
```
In Android Studio: **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)** for Google Play.

### Automated Signed Release (CI Secrets)
Create a release keystore once:
```bash
keytool -genkey -v -keystore binfaizal-release.keystore -alias binfaizal -keyalg RSA -keysize 2048 -validity 10000
```
Set these environment variables in CI/local shell (never commit the keystore):
- `ANDROID_KEYSTORE_PATH`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Then build the signed Play Store bundle:
```bash
cd android && ./gradlew bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab
```

---

## 3. Build iOS App & Publish to App Store / TestFlight

> Requires macOS with **Xcode 15+**, **CocoaPods**, and an **Apple Developer Program** account.

```bash
npm install
npm run cap:sync
cd ios/App && pod install && cd ../..
npx cap open ios
```
Inside Xcode:
1. Select **App** target → **Signing & Capabilities** → choose your **Team**.
2. Confirm Bundle Identifier is `com.binfaizal.mosque.app`, Version `2.3.0`, Build `2`.
3. Select **Any iOS Device (arm64)** → **Product → Archive** → **Distribute App → App Store Connect / TestFlight**.

*(GitHub Actions `.github/workflows/mobile-builds.yml` also runs an unsigned `macos-latest` build check on demand or on `v*` tags.)*

---

## 4. Store Submission Checklist

- [ ] Bump `version` in `package.json`, `versionCode`/`versionName` in `android/app/build.gradle`, and `CURRENT_PROJECT_VERSION`/`MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` together for each release.
- [ ] Prepare a hosted **Privacy Policy URL** (note: location is used on-device for Qibla direction; prayer alerts are scheduled locally on-device).
- [ ] Capture phone & tablet screenshots (`Home + Next Prayer`, `Qibla Compass`, `Daily Timetable`, `Announcements`, `Smart TV Mode`).
- [ ] Test on at least one physical Android device (Android 13+ notification permission prompt) and one iPhone (Compass permission & Dynamic Island/safe-area spacing).
- [ ] **Optional future upgrade:** Add cloud backend sync (Firebase Auth + Firestore or Supabase) so `/admin` updates push live across all mosque TVs and congregants' phones.
