# NexusMonitor 2.2.18 — WASAPI Exclusive 修复交接

## 当前状态
- 正式版本：2.2.18
- GitHub Release：https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.18
- 安装包主构建：Windows CI Run #293：https://github.com/xiaobei206/NexusMonitor/actions/runs/48929915229
- 发布后主分支回归与 Release 文案同步：Run #300 success：https://github.com/xiaobei206/NexusMonitor/actions/runs/48930589130（v2.2.18 已存在，因此该次运行跳过安装包重建和重复发布）
- 合并提交：`218a4a6c03b5db57d1b795839bd207dc18336ce7`
- PR #4：https://github.com/xiaobei206/NexusMonitor/pull/4

## 修复范围
1. WASAPI Exclusive 打开前，将既有 AudioContext 的输出切换到 Chromium 硬件无关 sink `{ type: 'none' }`，并检查 sink 回读值。浏览器不支持或切换失败时，中止独占启动并恢复普通输出。
2. 新增 `exclusiveSessionId` 状态，让异步设备 Open 成功后重新触发播放/暂停同步与 native PCM watchdog，修复只更新 Ref 而 Effect 永远不重跑的状态竞态。
3. Watchdog 超时区分 Renderer 未发送 PCM 与 native worker 未写出帧，并自动恢复普通输出。
4. native exclusive event-driven worker 在每次 Start 前预填一整块静音缓冲；Stop 后 Reset；每个音频事件写完整 `bufferFrames`，不再使用 `GetCurrentPadding` 申请 partial buffer；检查 ReleaseBuffer 错误。
5. 首选设备 default period；AudioWorklet IPC 批次从 1024 帧降为 512 帧，降低小周期 USB 音频端点的批量传输延迟。

## 实际验证
Run #293 已通过：
- Version contract：14/14
- Main/Node 回归测试
- Renderer TypeScript 与 Vite production build
- native WASAPI addon build
- PawnIO MCHBAR 官方资源校验
- .NET HardwareService Release build
- Hardware/Storage tests
- NSIS installer、SHA-256
- GitHub Release 发布、Release 文案同步、artifact 上传

安装包：`NexusMonitor-2.2.18-Setup.exe`
体积：160,073,433 bytes
SHA-256：`fcea349c8ee15c4e63c757a0cf6eb0d1daea2be29e856528b89be7040977d56f`

## 目标机验收仍需完成
CI 不能发声，不能证明用户的 P4 硬件可用。请在真实 Windows 电脑、真实 `P4 Mono UAC Direct v62` 上：
- 确认 Windows 声音设备属性中的“允许应用程序独占控制该设备”没有被禁用。
- 播放本地歌曲，选择 P4 endpoint 并启用 WASAPI Exclusive。
- 确认 1–3 秒内出现 PCM 输出确认状态并实际听到声音。
- 观察 `acceptedBytes`、`framesRendered`、`underruns` 是否增长/稳定。
- 暂停、继续、切歌、关闭独占，确认不会停留在假 active 状态，普通共享输出仍可恢复。
- 设备仍无声时，记录新诊断信息；不要仅凭“端点已打开”推断播放成功。

安装包未代码签名。