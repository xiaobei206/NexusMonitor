# NexusMonitor 2.2.18 — Electron Edition

> **新对话 / 新开发者接手：先读 [START-HERE-NEXT-GPT.md](START-HERE-NEXT-GPT.md) 和根目录 [AGENTS.md](AGENTS.md)。** 入口文档列出阅读顺序、源码目录地图、验证命令与硬件验收边界。

Version 2.2.18 is published. [Windows CI Run #293](https://github.com/xiaobei206/NexusMonitor/actions/runs/48929915229) passed the full build and release workflow. WASAPI Exclusive USB audio still requires audible-output acceptance on the target PC.

A Windows desktop hardware HUD rebuilt with Electron + React + TypeScript. The front-end is separate from a local .NET 10 hardware host.

## Technology

- Electron 45.2.1 (Chromium 156 / embedded Node 24.22.1)
- React 19.3.1 + TypeScript 7.0.2 + Vite 8.3.5
- Lucide React 1.61.0
- .NET 10 minimal API hardware service
- LibreHardwareMonitorLib 0.9.6, System.Management 10.0.2, System.IO.Ports 10.0.3

The Electron 45 stable channel was current at the project date, and its release bundle embeds Node 24.22.1. Vite 8 requires Node 22.12+; this project declares the same minimum. [Electron releases](https://releases.electronjs.org/) · [Vite](https://www.npmjs.com/package/vite)

## Included in this project

- Frameless React dashboard with sidebar, system overview and live telemetry cards
- Separate transparent HUD with independent topmost control, native right-click menu, position pinning, four-edge snapping, optional 10px edge auto-hide, per-display position memory and best-effort fullscreen yielding on the HUD display
- Readable global desktop typography; horizontal HUD defaults to 980×112 and remains freely compressible. The vertical HUD defaults to 340×900, remembers user-resized dimensions per display, and can be locked/unlocked from its right-click menu. Its native minimum is fixed at 280×420 logical pixels; content scrolls internally and the three-day weather forecast remains available at short heights.
- Dynamic CPU/GPU/RAM meters and 60-sample sparklines with subtle horizontal/vertical grids; floating HUD details include a mode-safe total-power history curve
- Physical-disk overview capacity bars aggregate mounted volumes only when Windows reports an explicit disk/volume mapping; physical capacity and volume capacity are labelled separately.
- Floating HUD C: storage usage bar alongside existing physical-disk I/O/activity, plus parallel download/upload scales (600 Mbps down / 40 Mbps up) with uncapped numeric readings.
- Provider-aware AQI presentation across the overview, compact/expanded HUD and Turing dashboard: US EPA and China MEP values retain their own category labels and standards.
- Turing still-wallpaper mode for a local image or local folder slideshow (30/60/90/120 seconds), with contain/cover/stretch fitting and landscape/portrait support; JPG/JPEG/PNG/WEBP/BMP are read locally
- Dedicated Turing weather-clock mode with independent landscape/portrait layouts, current weather/AQI, six upcoming hours and six future days; 27 bundled full-screen WebP backgrounds (18 sunny scenes across dawn to night, plus cloud/fog/rain/storm/snow/night scenes).
- Theme studio: Obsidian, Paper / Engineering, Titanium, personal photo background; accent color, opacity, density, module visibility and drag reordering
- Device selection: multiple network adapters and physical disks; the Turing screen can automatically follow the C: physical disk and busiest active non-tunnel NIC, or pin either manually
- Turing 3.5-inch USB display page: single-page 480×320 hardware-left / Wujiang-weather-right layout, COM discovery, Revision A handshake, manual brightness, scheduled day/night backlight control and 16×8 differential frame patches
- USB 5-inch Windows extended-display page: display selection, independent output window, hardware monitoring, static/GIF wallpaper, weather clock, local video with independent volume/mute/output-device routing and non-blocking simultaneous-audio reminders, and desktop-wallpaper + background-music mode; true USB-panel backlight control is intentionally deferred pending firmware command confirmation
- Selectable Wujiang/Suzhou weather providers: Open-Meteo (no key), QWeather V1 (local Ed25519/JWT), WeatherCN / 华风爱科 standard API, Caiyun V2.6 signed App Key + Secret, WeatherAPI and OpenWeather. All providers map into one normalized weather snapshot.
- Local shortcut list and manifest-based plugin inventory
- Unified local Music Service: one persistent main-Renderer playback host; Nora-style songs / albums / artists / genres / folders / playlists; tags / artwork / ReplayGain; M3U/M3U8; ten-band EQ with nine presets; local synchronized LRC; sleep timer; six USB output modes; Chromium endpoint routing plus a native WASAPI Exclusive PCM path with AudioWorklet transfer, live underrun stats and normal-output fallback. Current WASAPI route is Renderer Float32 PCM and explicitly not bit-perfect.
- Vertical HUD mini-player inserted above the existing weather block without reordering the weather, clock or hardware metrics
- Main window closes to the system tray; the hidden main renderer stays alive for playback and Turing display refresh
- Saved USB 5-inch display target reopens on startup before HardwareService startup; delayed display enumeration is retried without guessing a different monitor
- Local-only API bound to 127.0.0.1

## Build and run

On Windows 10/11 x64, install Node.js 22.12+ and .NET SDK 10.0, then run:

```bat
install-and-run.bat
```

Build only:

```bat
build-only.bat
```

Create a Windows installer (NSIS):

```bat
package-windows.bat
```

See [Chinese setup guide](docs/SETUP_CN.md), [USB display notes](docs/USB_DISPLAY_CN.md) and [plugin contract](docs/PLUGIN_API.md).

## Important implementation notes

- No fabricated hardware values: unavailable sensors are `null` and render as `—`.
- LibreHardwareMonitor may expose different sensors depending on BIOS, motherboard EC, Intel graphics driver and privileges.
- Disk read/write throughput and active time use Windows PhysicalDisk performance data; temperature still depends on whether the hardware/controller exposes an LHM sensor. The 16GB Intel Optane device may be hidden behind Intel RST caching; independent drive telemetry depends on how Windows enumerates it.
- The Turing Revision A protocol is based on the public 1A86:5722 reference: 6 × `0x45` handshake, 115200 baud with RTS/CTS, orientation command 121, bitmap command 197, RGB565 little-endian. Handshake, brightness, screen power, all four orientations and full/16×8 image output were tested on the target COM3 screen. Long-run stability and USB unplug/replug remain for Phase 4F. Do not leave the original `UsbMonitor.exe` connected at the same time.
- Plugin manifests can be imported and enabled/disabled; this release does not execute arbitrary third-party code. Sensor-provider, dashboard-widget, theme-pack and output-adapter runtime contracts are documented, but a third-party plugin execution sandbox is not included yet.
## Current 2.2.18 release evidence

- The published Windows installer was built by main-branch [Run #293](https://github.com/xiaobei206/NexusMonitor/actions/runs/48929915229), on merge commit `218a4a6c03b5db57d1b795839bd207dc18336ce7`. All 14 version checks, Main/Node regression tests, Renderer TypeScript/Vite, native WASAPI build, PawnIO verification, .NET HardwareService, Hardware/Storage tests, NSIS packaging, SHA-256 generation, Release publication, description synchronization and artifact upload passed.
- Installer: [NexusMonitor-2.2.18-Setup.exe](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.18/NexusMonitor-2.2.18-Setup.exe), 160,073,433 bytes. SHA-256: `fcea349c8ee15c4e63c757a0cf6eb0d1daea2be29e856528b89be7040977d56f`.
- Post-release [Run #300](https://github.com/xiaobei206/NexusMonitor/actions/runs/48930589130) also passed the version, code, build and test stages and synchronized published Release descriptions. Because v2.2.18 already existed, it correctly skipped rebuilding/re-uploading the installer; Run #293 remains the authoritative installer build.
- Hosted CI cannot prove that the physical P4 Mono UAC Direct v62 produces audible sound in Exclusive mode. Treat speaker output and live PCM counters as target-PC acceptance items. The installer is unsigned because no code-signing certificate is configured.

## License notes

NexusMonitor source in this package is provided for the user's development/testing. Third-party components keep their own licenses: Electron (MIT), React (MIT), Lucide (ISC), LibreHardwareMonitorLib (MPL-2.0). Review the included package licenses before redistribution.


## Current source and handoff

The current application version on `main` is **2.2.18**, published as [GitHub Release v2.2.18](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.18). Do not use the older handoff/build-report files below as the current status source.

- Current handoff: [NexusMonitor-2.2.18-HANDOFF-CN.md](NexusMonitor-2.2.18-HANDOFF-CN.md)
- Current build report: [NexusMonitor-2.2.18-BUILD-REPORT.md](NexusMonitor-2.2.18-BUILD-REPORT.md)
- Current Windows acceptance commands: [NexusMonitor-2.2.18-Windows-验收命令.txt](NexusMonitor-2.2.18-Windows-验收命令.txt)
- Current versioned build/validation entry: [NexusMonitor-2.2.18-BUILD-RELEASE.cjs](NexusMonitor-2.2.18-BUILD-RELEASE.cjs)
- Canonical cross-version record: [NexusMonitor-DEVELOPMENT-LOG-CN.md](NexusMonitor-DEVELOPMENT-LOG-CN.md)
- Release-note source and automation: [.github/release-notes.json](.github/release-notes.json), [scripts/sync-release-notes.cjs](scripts/sync-release-notes.cjs), [RELEASE-NOTES-GUIDELINES.md](RELEASE-NOTES-GUIDELINES.md)
- Repository rules and architecture constraints: [AGENTS.md](AGENTS.md)
- Version contract check: `node scripts/validate-release-version.cjs`

### Current product and acceptance state

- The weather provider adapters introduced in 2.2.6 remain available: Open-Meteo, QWeather V1, WeatherCN, Caiyun V2.6, WeatherAPI and OpenWeather. Provider credentials remain protected by Electron safeStorage as described in the implementation notes.
- The vertical HUD currently defaults to 340×900 only when no valid remembered size exists, remembers per-display width/height, and supports the persistent right-click resize lock. Its minimum size is 280×420; short layouts scroll internally and retain access to the three-day forecast.
- Version 2.2.18 changes the WASAPI Exclusive path: it hands the active AudioContext to Chromium's hardware-free `{ type: 'none' }` sink before native Exclusive open, repairs the React session activation race, and fixes the native event-driven buffer lifecycle. The old P4 silence observation is historical; real audible output on the target PC still needs confirmation.
- The default repository workflow is direct development on `main`; use a feature branch or PR only when explicitly requested.

### Historical version context (not current operating instructions)

- 2.2.7 fixed the music repeat-playback race around an `ended → play()` restart. Its contemporaneous note that the native WASAPI backend was unchanged was true for 2.2.7 only; it was superseded by the 2.2.18 Exclusive-path fixes.
- 2.2.4 established the initial selected-output binding before connecting the single `MediaElementAudioSourceNode`. That initial endpoint verification remains relevant; 2.2.18 adds a separate handoff to the hardware-free sink when native Exclusive playback starts.


### Historical 2.2.4 release baseline

2.2.4 fixes a target-PC routing regression: the selected non-default output could be lost when creating the Web Audio graph, because the graph used the default AudioContext sink before the later output-selection effect and the exclusive-mode flag could cause that effect to return early. The graph now binds and verifies the selected AudioContext sink before connecting the single `MediaElementAudioSourceNode`. If the non-default sink cannot be bound, initialization fails before the source is attached, avoiding a silent switch to the Windows default device.

Automatic lyrics remain available: same-name local LRC first, then LRCLIB metadata-only lookup. Synced lyrics follow the playhead; plain lyrics are shown as text. Audio files and local paths are never uploaded.

- Release: [NexusMonitor 2.2.4](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.4).
- Final Windows CI: [Run #192](https://github.com/xiaobei206/NexusMonitor/actions/runs/42361308963) — success; version gates 14/14, Node tests 238/238, Renderer/Vite, native WASAPI, PawnIO, .NET/Storage, NSIS and Release upload all passed.
- Installer: [NexusMonitor-2.2.4-Setup.exe](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.4/NexusMonitor-2.2.4-Setup.exe) (160,014,176 bytes).
- SHA-256: `1a82ea9cd511455c2d3c87fb0cbcf2b22eccaf7e19892f3906cb11bef0c835a7`.
- App code commit: `c7894ee83f8dfee529ecab330561b10d25db5664`.

Hosted CI does not prove the P4 physical speaker is audible. Real P4 output, exclusive-mode on/off recovery and device hot-plug remain target-PC acceptance items.

Alder Lake Iris Xe GT temperature experiment

For an Intel Alder Lake system where IGCL exposes GPU clocks/power but not temperature, see `docs/ALDERLAKE_GT_TEMPERATURE_CN.md`. The probe uses the official PawnIO `IntelMCHBAR` read module and only reads `THERM_STATUS_GT` at MCHBAR offset `0x59C0`; it never writes PCI configuration or hardware control registers. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\fetch-mchbar-module.ps1` once before building the hardware service. The project now fails the .NET build if the resource is missing, instead of silently omitting it. If the module or register validation is unavailable, the GPU temperature remains `—`.


## Repository history and operating records

- The current handoff, build evidence and target-PC acceptance boundary are in the 2.2.18 files linked above.
- The canonical cross-version development record is `NexusMonitor-DEVELOPMENT-LOG-CN.md`; historical version reports remain in the repository for provenance and must not be treated as current instructions.
- Every Actions run retains its own build/test log. Per-user application settings and runtime logs remain local under `%APPDATA%\\NexusMonitor` and are intentionally not committed.
- Versioned engineering references and the historical patch archive are under `docs/`.


### 2.2.10 video audio design (released)

- Release: https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.10
- Windows CI Run #217: https://github.com/xiaobei206/NexusMonitor/actions/runs/44547086725
- Installer: https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.10/NexusMonitor-2.2.10-Setup.exe (160,061,996 bytes (152.65 MiB))
- SHA-256: `6e368d3c0408be7817eb5e139a5c4181ddca4af8f4ea2654ab888423145a9521`; [checksum file](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.10/NexusMonitor-2.2.10-Setup.exe.sha256)



- USB video has its own persisted volume, mute and output-device target, separate from Music Service.
- Video and library music may play concurrently. A non-blocking notice offers pause-music or mute-video actions; ignoring the notice never pauses either source.
- The video endpoint is bound before playback starts. If a requested non-default endpoint cannot be verified, video audio is held muted and a warning is shown rather than silently sending audio to another endpoint.
