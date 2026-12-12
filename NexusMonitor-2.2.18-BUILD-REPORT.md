# NexusMonitor 2.2.18 — Windows 构建报告

## 发布信息
- Release：https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.18
- 主分支 CI Run #293：https://github.com/xiaobei206/NexusMonitor/actions/runs/48929915229
- PR #4 CI：Run #291，已通过
- Merge commit：`218a4a6c03b5db57d1b795839bd207dc18336ce7`
- Windows installer：`NexusMonitor-2.2.18-Setup.exe`
- Size：160,073,433 bytes
- SHA-256：`fcea349c8ee15c4e63c757a0cf6eb0d1daea2be29e856528b89be7040977d56f`

## 变更
- Renderer：AudioContext 在 native Exclusive Open 前切换为 Chromium `AudioSinkOptions { type: 'none' }`，运行时验证 sink 状态；失败时回退并取消 Exclusive Open。
- Renderer：引入 exclusive session state，保证异步 Open 完成后启动播放同步与状态 watchdog。
- Renderer：无 PCM 超时区分 AudioWorklet 未发送数据和 native render worker 未写帧，故障自动恢复 shared output。
- AudioWorklet：PCM batch 从 1024 帧降为 512 帧。
- Native WASAPI：Exclusive event-driven stream 在 Start 前预填静音；Stop 后 Reset；每个音频事件写完整 bufferFrames；检查 ReleaseBuffer 错误；defaultPeriod 优先于 minimumPeriod。
- Tests：新增 silent sink handoff 顺序、session effects 激活、Exclusive full-buffer/pre-fill/Reset 行为的源码回归测试。

## CI 结果
主分支 Run #293 全流程 success。通过 14 项版本契约、Main/Node tests、Renderer TypeScript/Vite、WASAPI native build、PawnIO 资源检查、.NET Release build、Hardware/Storage tests、NSIS、SHA-256、GitHub Release 发布、说明同步和 artifact 上传。

发布后主分支 Run #300（提交 `1d87242cff38aa81827424ab7505270d8027b174`）再次通过版本门禁、Main/Node、Renderer、native WASAPI、PawnIO、.NET、Hardware/Storage 与 Release 文案同步。v2.2.18 Release 已存在，因此本次依照工作流规则跳过 NSIS 重建、checksum、重复发布和 artifact 上传；安装包仍以 Run #293 生成的文件及其 SHA-256 为准。

## 已知限制
- CI 只能验证源码、编译和自动化测试，不能验证真实 P4 USB 音频设备是否发声。
- P4 Mono UAC Direct v62 的 Exclusive 可听输出、framesRendered、underruns 和暂停/恢复仍需目标机验收。
- 安装包未签名；当前仓库没有配置代码签名证书。
