# NexusMonitor 2.2.16 — 构建与发布报告

**版本：** 2.2.16  
**基线：** 2.2.15  
**状态：** 已正式发布；Windows CI 全流程成功  
**Workflow Run：** [Run #273](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286)  
**发布提交：** `6c24feb526b3e4dd29cd368e6e4466ea9f6a750a`  
**GitHub Release：** [NexusMonitor 2.2.16](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.16)

## 变更摘要

- 修复硬件监控中的 Windows identity 句柄与 WMI 对象释放问题；让硬件采样与 Dispose 串行化，并修正网络适配器枚举、空磁盘传感器匹配和磁盘索引重复键处理。
- 修正天气供应商的响应解析：WeatherCN 地点查询兼容对象/数组；彩云日出日落读取 `{ "time": "HH:mm" }`；QWeather 湿度支持百分比响应。并行天气请求失败时会清理尚未消费的 JSON 文档任务；天气测试失败不再清空最后一份有效快照。
- 修复 Turing 串口打开失败后的资源释放、方向参数和图像区域载荷校验；修复 WASAPI 环形缓冲区的跨线程清空竞态、独占缓冲区对齐舍入和停止后写入保护。
- 修复垂直 HUD 靠边隐藏时误记 10px 尺寸及动态最小高度覆盖；Renderer 改为增量设置补丁保存，并修正全屏自窗口过滤、日历置顶和天气来源显示。
- 修复音乐 EQ 变化导致的重复 play 尝试与睡眠定时器竞态，补齐歌词面板和白纸主题样式；修正 ID3/WAV/MP4 元数据边界、节假日解析、2020 春节延长假期、类型契约和便携构建脚本。

## Windows CI 实际验证结果

- 版本一致性门禁：**14/14 检查通过**。
- Main / Node 回归测试：**280/280 通过，0 失败**。
- Renderer TypeScript 检查与 Vite 生产构建：成功。
- 原生 WASAPI 输出模块：成功编译。
- PawnIO 官方 MCHBAR 资源：归档 SHA-256 验证成功，资源准备成功。
- .NET HardwareService Release 构建：成功，0 错误。
- Hardware / Storage 测试：成功；该测试日志包含 **107 条 PASS 断言**。
- Windows NSIS 安装包、SHA-256 生成、GitHub Release 发布、所有 Release 文案同步、Workflow artifact 上传：全部成功。
- 完整结果见 [Windows CI Run #273](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286)。

## 安装包与校验值

- 文件：`NexusMonitor-2.2.16-Setup.exe`
- 大小：**160,073,045 bytes**
- SHA-256：`c463763878b047e6b7848c021297a85a1b3f7e7e9c360196d871917be3717ea3`
- [下载安装包](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.16/NexusMonitor-2.2.16-Setup.exe)
- [SHA-256 sidecar](https://github.com/xiaobei206/NexusMonitor/releases/download/v2.2.16/NexusMonitor-2.2.16-Setup.exe.sha256)
- [Workflow artifact ZIP](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286/artifacts/16590253352)（`NexusMonitor-main-Windows-x64`，160,092,065 bytes）
- 未代码签名：项目没有配置代码签名证书。

## 尚待目标 PC 实测

Hosted Windows CI 不等于用户实际 Windows 电脑上的硬件、音频、GUI 或 DPI 验收。仍需实机确认 Turing 副屏串口与图像区域更新、竖向 HUD 靠边隐藏/恢复和多显示器尺寸记忆、混合 DPI/短屏、音乐 EQ 与睡眠定时器行为，以及天气供应商凭据/配额等环境依赖。

**已知限制：** P4 Mono UAC Direct v62 在 WASAPI Exclusive 模式下的无声问题未在本版本中修改；普通模式恢复正常。请勿把本次原生模块编译成功解读为已验证独占模式实际出声。
