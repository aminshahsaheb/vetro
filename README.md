<p align="center"><img src="docs/hero.png" alt="Vetro: Liquid Glass trackpad-edge controls for macOS"></p>

<p align="center">
<a href="https://github.com/aminshahsaheb/vetro/releases/latest"><img src="https://img.shields.io/github/v/release/aminshahsaheb/vetro?label=download" alt="Latest release"></a>
<img src="https://img.shields.io/badge/macOS-13%2B-black" alt="macOS 13+">
<img src="https://img.shields.io/badge/universal-Apple%20silicon%20%7C%20Intel-555" alt="Universal">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="GPL-3.0"></a>
</p>

> **Credit.** The original idea and app are **[Brink](https://github.com/MuhammadaliMS/brink)** by **[@MuhammadaliMS](https://github.com/MuhammadaliMS)** (Ali MS, Zerowing Studios). We decided to personalise the project in our own style. Vetro is not affiliated with the original author. See [NOTICE](NOTICE.md).

## What it does
Slide one finger along an edge of the trackpad. Each edge lights up in its own colour inside the glass.

| Edge | Controls | Colour |
|---|---|---|
| Right | Volume | Blue |
| Left | Brightness | Yellow |
| Top | Keyboard light | Purple |
| Bottom | Media | Pink |

A soft **edge glow** follows your finger along the screen edge (blue right, gold left, purple top, rose bottom), and can be switched off in Settings. The **Glow** slider in the panel sets how strong and deep it is.

Edges feel like a control with stops: a firm click at the middle and both ends, and a thud and a flash of light when you push on past an end. Glow colours (Jewel, Neon, Sunset, Mono or your macOS Accent) are in Settings, and a slim card says what is new after each update.

While you seek, a small glass capsule shows **what is playing and in which app** (for example Google Chrome), and the bottom light takes the colour of the artwork. It can be switched off in Settings.

**Light studio:** choose a colour for each edge (or a preset), its strength and length, with a live picture in Settings and a preview on the real screen.

**Vetro 2:** the HUD is a glass capsule that fills with liquid and sloshes with the speed of your slide, can sit at the top like the Dynamic Island, and the app speaks Persian (Settings → Language).

Also: haptics, hot corners, adjustable sensitivity and edge width, and a glass on-screen HUD.

<p align="center"><img src="docs/edges.png" width="420" alt="All four edges lit"></p>
<p align="center"><img src="docs/panel.png" width="300" alt="Menu bar panel"> &nbsp; <img src="docs/settings.png" width="300" alt="Settings"></p>

## The glass HUD
Each action has its own jewel tone and motion: sound waves ripple, the sun turns with the light level, keys light in sequence, chevrons stream the way you seek.

<p align="center"><img src="docs/hud.gif" width="600" alt="Glass HUD motion for volume, brightness, keyboard light, mute and media"></p>

See the [changelog](CHANGELOG.md) for what each release brought.

## Install or update
```bash
curl -fsSL https://raw.githubusercontent.com/aminshahsaheb/vetro/main/install.sh | bash
```
Or download the DMG from [Releases](https://github.com/aminshahsaheb/vetro/releases/latest), drag Vetro to Applications and run `xattr -cr /Applications/Vetro.app`.

Then allow Vetro in **System Settings → Privacy & Security → Accessibility**. Later, **Check for Updates** in the app fetches new releases. Builds are signed with a fixed self-signed identity (not notarised by Apple), so the Accessibility permission you grant survives updates. If it ever sticks on **Needs access** although Vetro is switched on, select it in the list, press **−**, and add it again.

## Architecture
```mermaid
flowchart LR
  T[Trackpad] --> I[mac/input.rs] --> E[engine.rs] --> A[mac/: volume, brightness, media]
  E -- events --> UI[ui/: panel and HUD]
  UI -- commands --> L[lib.rs] --> E
  TH[ui/theme.css] -. glass and colour .-> UI
```
| Path | Contents |
|---|---|
| `src-tauri/` | Rust + Tauri core and macOS integration |
| `ui/` | Panel, HUD and preview windows |
| `ui/theme.css` | The whole Liquid Glass colour layer |
| `.github/workflows/` | Tests and universal release builds |

## Build and release
`npm install && npm run dev` runs it locally (Rust and Xcode command line tools required). To publish an update, raise `version` in `src-tauri/tauri.conf.json` and push to `main`: GitHub Actions builds the DMG and the update feed.

## فارسی
ایده و برنامه‌ی اصلی متعلق به [@MuhammadaliMS](https://github.com/MuhammadaliMS) است (پروژه‌ی Brink) و ما تصمیم گرفتیم آن را به سبک خودمان شخصی‌سازی کنیم. برای نصب یا آپدیت، دستور بالا را در Terminal اجرا کنید و بعد دسترسی Accessibility را به Vetro بدهید.

## License
[GPL-3.0](LICENSE), the same as the original project.
