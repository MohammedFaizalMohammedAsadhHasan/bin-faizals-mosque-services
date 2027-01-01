# BIN FAIZAL'S Mosque Services

[![Version](https://img.shields.io/badge/Version-v2.3.0-0ea5e9?style=for-the-badge)](./package.json)
[![Live Web & TV](https://img.shields.io/badge/Vercel-Live-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://bin-faizal-mosque-services.vercel.app)
[![Platforms](https://img.shields.io/badge/Platforms-Web%20%7C%20TV%20%7C%20iOS%20%7C%20Android-064e3b?style=for-the-badge)](./capacitor.config.ts)

Unified digital mosque platform for **Web**, **Smart TV Kiosk (`/tv`)**, **Admin Console (`/admin`)**, **Android**, and **iOS**—built with Next.js 14, TypeScript, Tailwind CSS, IndexedDB, Service Worker offline support, and **Capacitor 6**.

---

## Live Routes

| Route | Purpose |
| :--- | :--- |
| [`/`](https://bin-faizal-mosque-services.vercel.app/) | Congregation Web & Mobile Portal — live clock, Hijri date, 13 Sri Lanka prayer zones, interactive Qibla compass, daily Azan/Iqamah timetable, daily prayer alerts toggle, and announcements. |
| [`/tv`](https://bin-faizal-mosque-services.vercel.app/tv) | Smart TV Kiosk Display — optimized for `1280×720` and `1920×1080` displays with Azan/Iqamah modals, silent-phone alert, seamless scrolling ticker, low-power TV mode, and keyboard/remote shortcuts (`S` / `0` Settings, `F` Fullscreen, `M` Mute, `L` Language). |
| [`/admin`](https://bin-faizal-mosque-services.vercel.app/admin) | Mosque Settings & CSV Timetable Console — customize mosque branding, zone, prayer overrides, Iqamah offsets, audio alerts, announcements, and JSON backups. |

> **Architecture note:** Settings currently persist locally per device (`localStorage` + IndexedDB + same-browser `BroadcastChannel` sync). To push updates remotely from a phone to wall-mounted TVs, connect a cloud backend (e.g., Firebase Firestore + Firebase Auth, or PostgreSQL via Prisma).

---

## Tech Stack

- **Web & TV:** Next.js 14 (`reactStrictMode`, conditional `output: 'export'`), React 18, TypeScript 5.5, Tailwind CSS 3.4, `lucide-react`, `zod`
- **Mobile (iOS & Android):** Capacitor 6 (`@capacitor/core`, `app`, `geolocation`, `haptics`, `local-notifications`, `network`, `splash-screen`, `status-bar`)
- **Offline & Prayer Engine:** 3-tier resolution (IndexedDB CSV → embedded annual Sri Lanka dataset → MWL solar calculation), tabular Hijri engine, Service Worker `v7` (network-first HTML + precached audio/icons)
- **Legacy Android TV Kiosk Shell:** Native Leanback WebView wrapper preserved in [`android-tv/`](./android-tv/README.md)
- **Testing & CI:** Vitest unit tests + GitHub Actions for Web (`ci-cd.yml`) and Android/iOS (`mobile-builds.yml`)

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/MohammedFaizalMohammedAsadhHasan/bin-faizals-mosque-services.git
cd bin-faizals-mosque-services

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
```

Open `http://localhost:3000` (portal), `http://localhost:3000/tv` (kiosk), or `http://localhost:3000/admin`.

### Quality Checks

```bash
npm run typecheck   # TypeScript verification
npm run lint        # ESLint
npm test            # Vitest unit tests (prayer math, Qibla, Hijri, i18n)
npm run build       # Production Next.js web build
```

---

## Building iOS & Android Mobile Apps (Capacitor 6)

```bash
# Export static Next.js bundle to out/ and sync native projects
npm run cap:sync

# Open in Android Studio (build APK / AAB)
npm run cap:android

# Open in Xcode on macOS (sign & publish to App Store)
npm run cap:ios
```

### Automated Cloud Builds

Trigger [`.github/workflows/mobile-builds.yml`](./.github/workflows/mobile-builds.yml) via **Actions → Run workflow** (or push a `v*` tag):
- **Android Debug APK:** built on `ubuntu-latest` and uploaded as a workflow artifact.
- **iOS Build:** built on `macos-latest` (configure signing certificates / provisioning profile in Xcode or Fastlane for App Store submission).

---

## Documentation

Full architectural documentation is available under [`docs/`](./docs/). See [`android-tv/README.md`](./android-tv/README.md) for the standalone Leanback TV APK wrapper.

---

## License

MIT License — see [`LICENSE`](./LICENSE).
