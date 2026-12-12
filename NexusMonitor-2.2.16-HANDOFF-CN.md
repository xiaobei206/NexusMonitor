# NexusMonitor 2.2.16 — 审计修复交接

**版本：** 2.2.16  
**基线：** 2.2.15  
**唯一工作基线：** GitHub `main`  
**状态：** 已正式发布；Windows CI 全流程成功  
**CI：** [Run #273](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286)  
**Release：** [NexusMonitor 2.2.16](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.16)  
**验证提交：** `6c24feb526b3e4dd29cd368e6e4466ea9f6a750a`

## 当前主要修复

- **资源与退出生命周期：** 硬件监控缓存管理员权限，释放 WMI 枚举对象；硬件监控退出与快照采集通过锁串行化。网络适配器和失败的 SerialPort 句柄也会释放。
- **天气：** 修正 WeatherCN Location Key 对象/数组兼容、彩云 astro 时间对象和 QWeather 湿度解析；并行请求失败时释放未被消费的 `JsonDocument`。普通刷新在缺少凭据时清除不再适用的来源数据，但手动测试失败保留以前的有效快照。
- **Turing / Storage：** 方向和图像区域请求先做参数验证，坏载荷不应仅因格式错误而断开健康串口；磁盘传感器空名称不再匹配所有磁盘，重复 LegacyIndex 使用首个稳定映射。
- **WASAPI：** 环形缓冲区的 Write/Read/Clear/Available 共享互斥锁；对齐时长四舍五入；Stop 清空环形缓冲区，关闭后 Write 返回 0。
- **HUD / Renderer：** 靠边隐藏前保存真实尺寸，隐藏中的 10px 感应条不参与尺寸持久化或最小高度扩张；最小高度跟随实测内容。设置持久化只发增量 patch，避免 React StrictMode 更新器副作用和整份 stale settings 覆写。
- **Music / Metadata / Calendar：** EQ 更改不会在音频已播放时重复触发 `play()`；睡眠定时器使在途启动失效；修正歌词/白纸主题、损坏 ID3 APIC、大 WAV 时长、MP4 data atom 读取范围、2020 春节数据及日期实体解析。
- **交付契约：** 版本统一为 2.2.16；便携包补上 WASAPI 构建，修复 Node 24 spawn 警告路径与竖向 HUD 测试括号问题。

## CI 与正式安装包

- 14/14 版本一致性检查通过。
- Main / Node：280/280 通过，0 失败。
- Renderer TypeScript/Vite、native WASAPI、PawnIO MCHBAR、.NET HardwareService Release 构建、Hardware/Storage 测试、NSIS、SHA-256、Release 文案同步和 artifact 上传均成功。
- Hardware/Storage 测试日志有 107 条 PASS 断言。
- 安装包：`NexusMonitor-2.2.16-Setup.exe`，160,073,045 bytes。
- SHA-256：`c463763878b047e6b7848c021297a85a1b3f7e7e9c360196d871917be3717ea3`。
- [下载安装包](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.16/NexusMonitor-2.2.16-Setup.exe)；[SHA-256 文件](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.16/NexusMonitor-2.2.16-Setup.exe.sha256)。
- [Workflow artifact ZIP](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286/artifacts/16590253352)。
- 安装包没有代码签名，因为仓库尚未配置签名证书。

## 目标 PC 还需要验收

1. 对 Turing 副屏检查串口打开失败重试、无效方向和无效 patch 不误断连、有效图像按区域更新。
2. 在多显示器与混合 DPI 下，检查竖向 HUD 每屏尺寸恢复、靠边隐藏时保存真实窗口尺寸、露出时正确恢复、动态内容下限不会撑开 10px 感应条。
3. 播放音乐时拖动 EQ、切换 ReplayGain、使用睡眠定时器并观察曲目切换；当前 hosted CI 只证明编译和自动化测试，不证明真实音频设备的声音路径。
4. 保留已知限制：P4 Mono UAC Direct v62 的 WASAPI Exclusive 无声问题仍未处理；普通模式正常，实机出声需要单独验证。
5. 检查天气供应商凭据、Host/权限/配额和实际地理位置返回；CI 不可能覆盖使用者私有 API 凭据及其额度。

`NexusMonitor-2.2.16-BUILD-REPORT.md` 记录构建证据与校验值；`NexusMonitor-2.2.16-Windows-验收命令.txt` 记录本地复现命令。
