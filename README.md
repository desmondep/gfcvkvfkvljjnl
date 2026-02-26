# v2rayNG

A V2Ray client for Android, support [Xray core](https://github.com/XTLS/Xray-core) and [v2fly core](https://github.com/v2fly/v2ray-core)

[![API](https://img.shields.io/badge/API-24%2B-yellow.svg?style=flat)](https://developer.android.com/about/versions/lollipop)
[![Kotlin Version](https://img.shields.io/badge/Kotlin-2.3.0-blue.svg)](https://kotlinlang.org)
[![GitHub commit activity](https://img.shields.io/github/commit-activity/m/2dust/v2rayNG)](https://github.com/2dust/v2rayNG/commits/master)
[![CodeFactor](https://www.codefactor.io/repository/github/2dust/v2rayng/badge)](https://www.codefactor.io/repository/github/2dust/v2rayng)
[![GitHub Releases](https://img.shields.io/github/downloads/2dust/v2rayNG/latest/total?logo=github)](https://github.com/2dust/v2rayNG/releases)
[![Chat on Telegram](https://img.shields.io/badge/Chat%20on-Telegram-brightgreen.svg)](https://t.me/v2rayn)

---

## 🟢 Mir2Ray UI — Secure Proxy Manager

A modern dark-themed V2Ray proxy manager web UI, mobile-optimized (360×720), built with **React + Tailwind CSS + Framer Motion**.

### 📥 Download

| Platform | File | Link |
|----------|------|------|
| 🌐 Web App | `mir2ray-ui-web.zip` | [Latest Release](https://github.com/desmondep/Mir2Ray/releases/latest) |

> **How to use:** Download `mir2ray-ui-web.zip`, extract it, and open `index.html` in your browser.

### ✨ Features
- 🎨 Dark hacker-style theme with neon green & scanline effects
- 📱 Mobile-optimized layout (360×720 px)
- **3 main buttons:**
  - 🔄 **Give New Configs** — Fetches configs from subscription URL, removes duplicates, filters pings (0–400ms), sorts by ping, and builds an intelligent best config
  - ⚙️ **Optimize** — Clears and re-tests configs to find the best one
  - ▶️ **Connect / Disconnect** — Connects via the best config, shows real-time ping (updated every 10 seconds)
- Pulse/loader animations and Connected/Disconnected state indicators
- Live status log showing what the app is doing

### 🛠️ Build from source
```bash
cd mir2ray-ui
npm install
npm run build
# Output in mir2ray-ui/dist/
```

---

### Telegram Channel
[github_2dust](https://t.me/github_2dust)

### Usage

#### Geoip and Geosite
- geoip.dat and geosite.dat files are in `Android/data/com.v2ray.ang/files/assets` (path may differ on some Android device)
- download feature will get enhanced version in this [repo](https://github.com/Loyalsoldier/v2ray-rules-dat) (Note it need a working proxy)
- latest official [domain list](https://github.com/Loyalsoldier/v2ray-rules-dat) and [ip list](https://github.com/Loyalsoldier/geoip) can be imported manually
- possible to use third party dat file in the same folder, like [h2y](https://guide.v2fly.org/routing/sitedata.html#%E5%A4%96%E7%BD%AE%E7%9A%84%E5%9F%9F%E5%90%8D%E6%96%87%E4%BB%B6)

### More in our [wiki](https://github.com/2dust/v2rayNG/wiki)

### Development guide

Android project under V2rayNG folder can be compiled directly in Android Studio, or using Gradle wrapper. But the v2ray core inside the aar is (probably) outdated.  
The aar can be compiled from the Golang project [AndroidLibV2rayLite](https://github.com/2dust/AndroidLibV2rayLite) or [AndroidLibXrayLite](https://github.com/2dust/AndroidLibXrayLite).
For a quick start, read guide for [Go Mobile](https://github.com/golang/go/wiki/Mobile) and [Makefiles for Go Developers](https://tutorialedge.net/golang/makefiles-for-go-developers/)

v2rayNG can run on Android Emulators. For WSA, VPN permission need to be granted via
`appops set [package name] ACTIVATE_VPN allow`
