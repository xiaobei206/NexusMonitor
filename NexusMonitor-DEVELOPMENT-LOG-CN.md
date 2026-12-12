## 2.2.18 — WASAPI Exclusive USB 输出修复（2026-12-12，已正式发布）

### 用户反馈与根因核对
- P4 Mono UAC Direct v62 启用 WASAPI Exclusive 后长时间停留在“端点已打开，正在确认 PCM 输出”，扬声器无声；关闭独占后共享模式立即恢复。
- Renderer 的播放/暂停同步与状态轮询 Effect 在异步 Open 完成前读取 `exclusiveActiveRef.current`，Ref 更新本身不会触发 React 重渲染，因此两个 Effect 可能永不启动。
- 共享 Web Audio AudioContext 原先绑定在目标声卡上，Native WASAPI 又对同一端点申请 Exclusive；共享流被抢占时，AudioWorklet 的处理时钟可能同时停摆。
- native Exclusive event-driven Worker 缺少 Start 前首块缓冲预填，并使用 GetCurrentPadding 请求部分帧；该方式不符合独占事件驱动的整块缓冲周期。

### 已实施修复
- WASAPI Open 前把现有 AudioContext 切换至 Chromium 无硬件输出 sink `{ type: 'none' }`，让 Web Audio / AudioWorklet 继续运行但释放共享设备；API 不支持或无法确认切换时拒绝继续独占并恢复普通输出。
- 新增 `exclusiveSessionId` React state；异步 Open 成功时递增，播放/暂停同步和状态 watchdog 以 session 为依赖，确保 Ref 写入后两个 Effect 真正启动。
- Watchdog 超时提示区分“Renderer 未向 Native 发送 PCM”与“已发送 PCM 但 Native 未写出事件缓冲帧”，并保留自动恢复共享输出。
- native Worker 在每次 Start 前预填一整块静音缓冲，Stop 后 Reset 并清理旧 PCM；每个 event 写完整 bufferFrames，不再根据 GetCurrentPadding 缩减缓冲；补充 ReleaseBuffer 错误处理。
- 独占设备优先使用 defaultPeriod；AudioWorklet PCM 批次由 1024 帧缩小至 512 帧，降低 USB 小周期设备的批量送数延迟。
- 为 silent-sink handoff、session effect 与 native event-driven buffer contract 新增源码回归测试；版本契约统一到 2.2.18。

### 验收边界
- Windows CI Run #293 已通过全部门禁：Main/Node、Renderer TypeScript/Vite、native WASAPI、PawnIO、.NET HardwareService、Hardware/Storage、NSIS、SHA-256、Release 发布、Release 文案同步与 artifact 上传。
- CI 无法验证目标机真实声音；安装后需在 P4 Mono UAC Direct v62 上验证 Exclusive 音量输出、acceptedBytes、framesRendered、underruns，以及故障时恢复普通共享输出。
- 发布后的主分支 [Run #300](https://github.com/xiaobei206/NexusMonitor/actions/runs/48930589130) 在提交 `1d87242cff38aa81827424ab7505270d8027b174` 上再次通过版本门禁、Main/Node、Renderer、native WASAPI、PawnIO、.NET HardwareService、Hardware/Storage 和 Release 文案同步。因 v2.2.18 Release 已存在，工作流按设计跳过 NSIS 重建、checksum、重复发布和 artifact 上传；安装包尺寸与 SHA 仍以 Run #293 为准.

---

## 2.2.16 — 全仓库审计修复与正式发布（2026-12-12，Windows CI Run #273 success）

### 目标与范围
- 根据全仓库静态审计报告修复资源生命周期、天气供应商解析、Turing 串口校验、WASAPI 缓冲区线程安全、HUD 尺寸持久化、音乐播放状态、元数据解析、节假日日期边界和构建契约问题。
- 保持已有播放/硬件架构边界；P4 Mono UAC Direct v62 的 WASAPI Exclusive 无声问题未在本版本中改动。

### 已实施修复
- HardwareMonitor：一次性读取管理员标志并释放 WindowsIdentity；在 `Snapshot` 与幂等 `Dispose` 间加锁；释放每个 WMI ManagementObject。NetworkMonitor 同样释放 adapter 对象；StorageMonitor 避免空传感器名称误匹配并使用 TryAdd 防重复 LegacyIndex。
- TuringDisplayService：锁内更新设备状态；先校验方向、区域尺寸、Base64 与数据长度；非有效载荷不直接使健康串口失效；串口打开失败时释放 SerialPort。
- WeatherService：WeatherCN Location Key 兼容 object/array、彩云 sunrise/sunset 对象和 QWeather 百分比湿度；并行天气任务失败后清理未消费的 JsonDocument；统一使用中国东八区时间基准与规范化 Host 缓存键。普通刷新缺凭据时清掉已失效来源数据；手动天气测试失败保留先前有效快照。
- WASAPI：ByteRing 对 Read/Write/Clear/Available 使用同一互斥锁；修正对齐 duration 的四舍五入；Stop 清空缓冲区；Worker 未打开时 Write 返回 0；修正 NOMINMAX 重复定义和 Node 24 spawn 调用。
- HUD/Renderer：靠边隐藏前保存正常 bounds；隐藏态不向尺寸持久化写入 10px 感应条，不因 ResizeObserver/动态内容下限撑开；内容最小高度保留自适应；设置保存改用增量 patch；右键显示主界面使用 revealMainWindow；补足全屏 own window handles 与日历置顶状态。
- Music / Metadata / Calendar：播放状态 effect 在 audio.paused 时才发起播放；睡眠定时器使在途播放尝试失效；补全歌词面板/白纸主题；修正 ID3 APIC、ID3v2.4 扩展头、大 WAV 时长、MP4 data atom 边界、2020 春节假期、跨年日期范围、年份校验与安全 HTML code point 解码。
- 对齐 AppSettings 类型、Renderer/Service 2.2.16 版本、package-lock 与 VERSION，补上 package:portable 的 WASAPI 构建、2.2.16 发布入口和竖向 HUD 测试缺失的括号。

### 最终 Windows CI 证据
- [Run #273](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286) 全流程 success；发布提交 `6c24feb526b3e4dd29cd368e6e4466ea9f6a750a`。
- 版本一致性门禁：14/14；Main/Node：280/280，0 失败。
- Renderer TypeScript/Vite、native WASAPI、官方 PawnIO MCHBAR 资源准备、.NET HardwareService Release 构建、Hardware/Storage 测试均成功；Hardware/Storage 日志记录 107 条 PASS 断言。
- NSIS 安装包成功；SHA-256 sidecar 成功；Release 创建和 Release 文案同步成功；workflow artifact 上传成功。
- 安装包 `NexusMonitor-2.2.16-Setup.exe`，160073045 bytes；SHA-256 `c463763878b047e6b7848c021297a85a1b3f7e7e9c360196d871917be3717ea3`。
- [正式 Release](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.16)；[Windows CI](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286)；[artifact ZIP](https://github.com/xiaobei206/NexusMonitor/actions/runs/48915001286/artifacts/16590253352)。

### 剩余验收边界
- Hosted CI 不能代替真实 Windows 电脑上的音频输出、USB/Turing 串口设备、DPI/多屏 GUI、边缘自动隐藏还原、第三方天气凭据与配额验收。
- P4 Mono UAC Direct v62 在 WASAPI Exclusive 仍存在已知无声问题；普通模式可用，此项没有因本次编译通过而被视为修复。


## 2.2.15（竖向 HUD 按内容自动锁定最小高度；已正式发布，Windows CI Run #45931132667 success）

### 用户反馈与目标
- 用户发现竖向悬浮窗缩到一定高度后才出现内部滚动条；这个临界高度正好就是当前可见信息需要的最小高度。
- 希望将该临界高度变成 Windows 原生窗口的最小高度，继续向上拖动时窗口直接停止缩小，不再出现滚动条；横向悬浮窗保持原有自由压缩行为。

### 实现
- Renderer 测量竖向悬浮条所有当前可见顶层内容块的自然高度，并累加实际 flex 间距、内边距、边框和少量像素余量。
- ResizeObserver 监听内容块尺寸变化，MutationObserver 跟踪指标显示/隐藏变化；宽度改变引起文字换行、天气/音乐内容更新时也会重新计算。
- 通过受限 IPC 将测量值交给主进程；主进程只接受悬浮窗自身 WebContents 的请求，将 Windows BrowserWindow 原生最小高度设置为当前内容所需高度，保留 420px 原有下限并限制在显示器工作区内。
- 当天气或可见内容增加导致现有窗口低于新下限时，自动扩展到可容纳高度；若靠屏幕底边停靠，则保持底边锚定。
- 横向模式不调用动态最小高度接口；小屏下现有的可选预报隐藏策略保持不变。

### 构建与验证
- Windows CI Run #269 全流程 success：[workflow run](https://github.com/xiaobei206/NexusMonitor/actions/runs/45931132667)。14/14 版本一致性检查、280/280 Main/Node 回归测试、Renderer TypeScript/Vite、WASAPI、PawnIO、.NET HardwareService、Hardware/Storage 测试、NSIS 安装包、SHA-256、Release 发布、Release 文案同步与 artifact 上传均成功。
- 正式 Release：[v2.2.15](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.15)。安装包 `NexusMonitor-2.2.15-Setup.exe`，160070866 bytes；SHA-256 `1dd1895ad45ba061264f2d7b2f2b2e577a1d9e781caad038efafb7bb697580d1`。未配置代码签名证书，因此未签名。

### 验收边界
- Hosted Windows CI 证明源码、测试和打包流程通过，但不等于目标 Windows PC 的 GUI/DPI 实测。
- 仍需目标 Windows PC 实测竖向自由拉伸临界值、宽度变化后内容换行、天气/指标增删、底边停靠、多屏/DPI 以及短屏工作区兜底。若显示器工作区本身不足以容纳全部内容，系统会优先保证窗口不越界，仍可能保留滚动兜底。

---

---

---

---

## 2.2.13（竖向 HUD 用户尺寸记忆与右键缩放锁定；已正式发布，Windows CI Run #45739133551 success）

### 用户反馈与目标
- 用户安装 2.2.12 后认为 340×1200 固定尺寸太大，要求恢复自由拉伸、自动记忆上次大小，并在右键菜单增加可勾选的缩放权限；取消勾选后尺寸与锁定状态都应跨重启保留。

### 实现
- 新增独立的 `widgetVerticalDisplaySizes` 按显示器保存垂直 HUD 的宽高，不让横向 HUD 的尺寸覆盖纵向记忆。
- 启动优先恢复新尺寸；升级时兼容读取旧 `widgetDisplayPositions` 内有效的纵向尺寸。没有有效记录时默认 340×900，并受显示器工作区约束。
- 右键菜单加入「允许调整窗口大小」，默认允许；取消勾选会保存 `widgetResizeEnabled=false` 并调用 Electron 原生 `setResizable(false)`。重启或切换方向后继续保留该策略。
- 竖向可缩放最小尺寸为 280×420；CSS 内容列随原生窗口宽度变化。关闭窗口和切换方向前都会刷新尚未完成的尺寸写入。
- 更新竖向布局与 docking 回归测试，覆盖尺寸记忆、旧配置迁移、屏幕工作区限制和右键缩放锁定。

### 验收边界
- Windows CI Run #45739133551 全流程 success：[workflow run](https://github.com/xiaobei206/NexusMonitor/actions/runs/45739133551)。14/14 版本门禁、277/277 Main/Node 测试、Renderer、WASAPI、PawnIO、.NET、Hardware/Storage、NSIS、SHA-256、GitHub Release、Release 文案同步与 artifact 上传均成功。
- 正式 Release：[v2.2.13](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.13)。安装包 `NexusMonitor-2.2.13-Setup.exe`，160,069,900 bytes；SHA-256 `7649d3046d7849ce3b9803a55a57ea792c7525dacb0e04b29204f1a0283a2dfd`。未配置代码签名证书，因此未签名。
- 仍需目标 Windows PC 实测：边缘/角落拉伸、重启恢复尺寸、勾选状态持久化、横竖切换、多显示器/DPI 与短窗口下内容滚动。

---

## 2.2.11（动态国务院节假日数据；已正式发布，Windows CI Run #254 success）

### 用户目标
- 不再要求每年为国务院调休日期发布软件更新。历史年份随软件离线内置，未来年份在查看时自动查找、校验并缓存。
- 正则/规则解析是主路径；百度/Google 搜索 AI 的结构化 JSON 是后备候选，不能绕过官方来源和日期校验。
- 不能根据周末或往年规律猜测未公布的安排；联网失败时继续使用旧缓存或明确标记待公布。

### 实现
- 新增 `src/shared/calendar-holiday-schedules.json`：内置 2017—2027 年国务院年度放假/调休数据。2019、2023 的跨年假期保留跨年日期；周末只在官方放假区间明确覆盖时进入休假列表。
- 新增 `src/shared/calendar-holiday-parser.ts`：支持年度条目切分、单日放假、日期区间、简写结束月份/日期、日期间星期/农历括号、调休上班日期和“补休”；未知格式或冲突时拒绝生成数据。
- 新增 `src/main/calendar-schedule-service.ts`：优先查询国务院政策文件库并解析官方通知；失败时依次尝试 Google AI 搜索和百度搜索回显中的官方 JSON。只接受来源为 gov.cn 子域名、年份正确、日期真实、无重复和补班冲突的数据。
- 新增本地年度缓存：`%APPDATA%\\NexusMonitor\\calendar-schedules\\YYYY.json`。采用临时文件写入后原子替换；刷新失败不覆盖旧缓存。
- 日历翻到未收录年份时先显示“正在查询”，后台联网；成功后通过 IPC 通知日历即时刷新。联网失败时不推测“休/班”。
- 新增 `scripts/copy-calendar-schedules.cjs`，确保内置 JSON 在 Electron 打包后位于 `dist-electron/shared`。
- 同步应用版本、.NET HardwareService 版本、package/package-lock、About 和版本侧栏到 2.2.11。

### 回归覆盖与 CI 迭代
- 新增 `tests/calendar-holiday-parser.test.cjs`，测试 2017 补休、2019 跨年与周末连休、2026/2027 含星期/农历括号的日期范围、冲突拒绝和 AI JSON 来源校验。
- 更新 `tests/widget-calendar.test.cjs`：验证 2017—2027 的内置覆盖、2027 实际休/班标记、2028 未公布时不推测，以及未来缓存到达后即时应用。
- Windows CI Run #250：版本门禁通过；Main-process build 与 270 项 Node 回归全部通过。随后 Renderer TypeScript 检查发现 `calendar-data.d.mts` 缺少新导出 `applyCalendarScheduleResult` 的声明；已补齐声明。Run #251/#252 因连续 push 进入等待/排队，需用包含最新代码的后续 Windows CI 确认。
- 日期范围测试还发现 `rangePattern` 的结束年份/月/日捕获组索引错位，已修正并由 270 项回归通过。2027 年 1 月 2 日等周末官方休假日期的状态期望也同步校正。
- 2021 年内置来源元数据校正为中国政府网 2020-11-25 原文（`https://app.www.gov.cn/govdata/gov/202011/25/465322/article.html`），发布日期 `2020-11-25`。
- Windows CI Run #254（最终 HEAD `845a80b5ec20037e95cb359eedb89eac3b1003ef`）全流程 success：[workflow run](https://github.com/xiaobei206/NexusMonitor/actions/runs/45144691021)。版本门禁、Main / Node 270/270、Renderer TypeScript/Vite、WASAPI N-API、PawnIO 官方资源、.NET HardwareService、Hardware/Storage Tests、NSIS 安装包、SHA-256、GitHub Release 和 workflow artifact 上传全部成功。
- 正式 Release：[v2.2.11](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.11)。安装包 `NexusMonitor-2.2.11-Setup.exe`，160,069,433 bytes（约 152.65 MiB）；SHA-256 `7c3f0238e185e8b5930d93e75f224bdae2c0f721311cdf82e064d397b4b9e994`。SHA sidecar 随 Release 一并上传。
- 因旧并发组的 Windows runner 出现无步骤日志的卡住状态，本版将 workflow concurrency group 前缀轮换为 `nexusmonitor-ci-v2-...`，保留 `cancel-in-progress: true` 语义；Run #254 在新并发组下完成最终验证。

### 发布后历史数据审计（2026-11-23）

- 2020 年年度安排之后，国务院办公厅于 2020-01-26 另行发布《关于延长2020年春节假期的通知》，将春节假期延长至 2020-02-02，并明确 2020-02-03 起正常上班。官方原文：https://app.www.gov.cn/govdata/gov/202001/27/453442/article.html。
- 2.2.11 内置数据仍沿用 2019-11-21 的最初年度通知，2020-01-31 至 2020-02-02 未列入休假日期，且 2020-02-01 仍留在补班日期。这是已确认的历史修订缺口，下一行为版本（2.2.12）必须修正；不能声称 2.2.11 的历史表已合并所有年度后续调整。
- 2027 年日期数据与百度/Google AI 输出一致；内置来源字段目前记录百度返回的政府网 `zhengceku/...7085102.htm`，检索也找到同一通知的政府网正文入口 `zhengce/content/...7085101.htm`，后续统一规范来源 URL。

### 待确认边界
- 2028 年尚未公布安排时，无法在 2026-11-23 验证真实未来公文格式；通过历史通知回归和合成 2028 样本验证解析与缓存链路。真正的年度联网命中需等官方通知公布后再做实测。
- Google/Baidu 页面可能不向无会话的普通 HTTP 请求暴露 AI 回显；该路径为 best-effort 后备，不影响官方来源解析和本地缓存。
- Hosted Windows CI 通过不等于用户目标机的真实网络环境一定能访问政府网站或搜索引擎；目标机联网行为仍需实际验收。

## 2.2.10（USB 视频独立音频控制与并行播放；已正式发布）

### 用户目标与行为约束
- 修复五寸副屏视频原先因为 `<video muted>` 被强制静音的问题。
- 视频拥有独立、持久化的音量、静音和输出设备选择，不复用 Music Service 的音量或设备配置。
- 视频与曲库音乐默认允许同时播放；不自动暂停、不强制静音。
- 两路声音重叠时显示非阻塞提示：视频启动而音乐已播放时提供“暂停音乐”；音乐启动而视频可听时提供“静音视频”；忽略提示或等待其自动消失，不改变任何音源状态。
- 所选非默认输出设备无法绑定时暂时静音视频并提示，避免音频意外输出到系统默认设备；系统默认设备作为明确配置时仍可正常使用。
- 保留唯一 Music Service 音乐引擎和 video 元素独立解码，不向视频窗口植入第二个音乐引擎，也不改动 WASAPI native backend。

### 实现与回归范围
- `src/shared/types.ts` / `src/renderer/App.tsx`：新增并规范化 `usbDisplayVideoVolume`、`usbDisplayVideoMuted`、`usbDisplayVideoOutputDeviceId`、`usbDisplayVideoOutputDeviceLabel`；旧设置自动获得兼容默认值。
- 五寸副屏设置页新增视频音量、静音和音频输出设备选择；与音乐播放器设备配置互不覆盖。
- USB 输出 Renderer 在调用 `video.play()` 前应用音量和输出设备；JSX 不再强制设置 `muted`。原生视频控件的音量/静音变化同步保存。
- 音源重叠提示使用非阻塞 status overlay；“暂停音乐”和“静音视频”仅在用户主动点击时执行。
- 新增 `tests/usb-display-video-audio.test.cjs` 覆盖独立默认值、非强制静音、路由失败保护、并行提示与用户动作。
- Windows CI [Run #217 — success](https://github.com/xiaobei206/NexusMonitor/actions/runs/44547086725)：版本门禁、Main / Node 回归、Renderer / Vite、WASAPI、PawnIO、.NET HardwareService、硬件/存储测试、NSIS 安装包、SHA-256、GitHub Release 与 artifact 上传全部通过。
- 正式 Release：[v2.2.10](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.10)；安装包 160,061,996 bytes (152.65 MiB)；SHA-256 `6e368d3c0408be7817eb5e139a5c4181ddca4af8f4ea2654ab888423145a9521`。
- CI 通过不等于目标机音频已验收；五寸屏扬声器和目标 PC 输出设备仍需实机验证。

### 仍需目标机实测
- 在用户 Windows PC 与 5 寸屏验证 MP4/M4V/WebM 音轨、独立输出设备、设备拔插、两路并行、忽略提醒、原生控制条同步及托盘/重启后行为。
- Hosted CI 不能验证五寸屏扬声器实际出声。

## 2.2.9（2026-11-09，四态统一播放模式；已正式发布）

### 用户目标
- 用户要求把随机播放和循环设置合并为一个按钮及垂直选单，并让主界面和悬浮 mini-player 等所有播放界面共享。
- 用户确认随机播放应在整轮歌曲播放完毕后再重新洗牌，不在一轮中重复。

### 实现
- 将 MusicState 的 shuffle / repeat 两个独立字段合并成互斥 playbackMode：shuffle、sequential、repeat-one、repeat-all。
- 随机播放改成持久化 shuffle bag + 历史记录；每一轮不重复，下一轮自动洗牌；上一首按历史回退并把当前曲目放回后续队列。
- 旧 music-library.json 自动迁移：旧 shuffle=true 优先迁移为 shuffle；否则 repeat one/all 对应单曲/列表循环；其余映射顺序播放。新格式保存 playbackMode、shuffleQueue、shuffleHistory。
- 可复用垂直菜单放入主窗口 MusicPlayerDock 与共享 MusicMiniPlayer；竖向 HUD 和非视频 USB 副屏共享同一主进程模式。USB 视频模式和唯一音频引擎边界不变。
- 新增播放模式迁移、整轮随机不重复、上一首回退和单曲曲库随机回归测试。
- 不修改音源加载、EQ、ReplayGain、音频路由或 WASAPI native backend。

### CI 迭代与发布
- Run #211（提交 `71f79d1`）版本一致性检查与主进程构建通过；新增界面合同测试因对象字段空格格式假设失败。
- Run #212（提交 `6013b28`）继续失败在同一条界面合同测试：测试正则的反斜杠多转义一层，匹配的是字面量 `\\s`；改用逐个检查四个模式标识的字符串合同，不改播放实现。
- Run #213（最终验证提交 `0ef3e902065c8a050ad1efea02c8287c5a163bdd`）全流程 success。版本一致性、Main / Node 回归、Renderer TypeScript / Vite、native WASAPI、PawnIO MCHBAR 资源、.NET HardwareService、硬件/存储测试、NSIS 安装包、SHA-256、GitHub Release 发布与 artifact 上传全部通过。
- 正式 Release：[v2.2.9](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.9)，Windows CI [Run #213](https://github.com/xiaobei206/NexusMonitor/actions/runs/42501046745)。
- 安装器 `NexusMonitor-2.2.9-Setup.exe`，160,025,547 bytes（152.61 MiB）。SHA-256：`05091f0ea3d15981798586043290e0a27c9aa77b2ca15dd8e17657549d66efb2`。SHA 文件随 Release 一并发布。
- 仍未完成用户目标 PC 的真实音频验收；Hosted CI 不会实际播放用户自己的曲库。

# NexusMonitor 统一开发日志（跨版本唯一主记录）

**当前正式发布：2.2.18；下一行为版本从 2.2.19 开始。唯一工作基线：GitHub main。**  
**记录规则：** 每个正式版本都追加到本文件；历史测试结果不能冒充当前版本测试结果。保留失败尝试、取消的运行、已验证结果与仍需实机验收的事项。

## 2.2.8（2026-11-08，已正式发布）

### 用户反馈与源码分析
- 用户反馈手动快进并等待循环数次后，出现播放失败：The element has no supported sources。
- 没有目标机现场日志，不能声称完整复现了同一调用栈。源码检查发现，旧播放路径在 seek 尚未完成时就可能调用 play()，source 生命周期和旧曲目异步回调缺乏完整隔离；循环期间短暂的 paused 状态也可能被上报成正式暂停意图。

### 本次修复
- 增加当前曲目 ID、活动 source URL 与 source generation 识别；旧曲目的 URL Promise、媒体错误和 seeked 回调不能覆盖当前曲目。
- 曲目切换时使旧播放尝试失效，先 pause 并卸载旧 src，再解析并加载新文件。
- 所有播放请求先校验当前曲目与 source identity；空源/过期来源的播放请求不再被误报成当前音频的编码错误。
- seek/resume 等待 seeked 完成后再恢复播放，且 seek 位置不再直接落在 duration 的精确结束边界。
- 在 repeat-one / repeat-all 的 seek-resume 重启期间开启 playback-start-pending 保护，避免媒体元素短暂 paused 状态覆盖主进程的播放意图。
- 新增 active-source / source-generation / seeked / playback-intent 回归合同。保留单一 Renderer HTMLAudioElement，不改变视频播放、输出设备路由或 WASAPI native 后端。

### CI 迭代记录（不能把失败尝试从历史中抹掉）
- Run #207（https://github.com/xiaobei206/NexusMonitor/actions/runs/42496253261）失败在旧的源码测试断言：断言仍匹配修改前的单行 if 形态；新增快进/循环回归测试通过。修正旧断言后继续。
- Run #208（https://github.com/xiaobei206/NexusMonitor/actions/runs/42496394316）因后续代码与测试提交触发 cancel-in-progress 而取消，不作为最终验证。
- Run #209（https://github.com/xiaobei206/NexusMonitor/actions/runs/42496538449）最终成功。版本一致性、主进程回归测试、Renderer TypeScript/Vite、原生 WASAPI、PawnIO 资源校验、.NET HardwareService、硬件/存储测试、NSIS 安装包、SHA-256、GitHub Release 发布及 artifact 上传均通过。

### 发布交付
- 正式 Release：https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.8
- 安装包：NexusMonitor-2.2.8-Setup.exe，160,023,946 bytes。
- SHA-256：4324a9411b992bd9d148f7f0c405dddbe21e8dc608ebf7d33c6127b5e7abc485。
- 最终行为修复提交：https://github.com/xiaobei206/NexusMonitor/commit/cb28997c4305865aaf759a9adb733ad5601af9d1。

### 未完成的实机验证
- CI 不能替代目标 Windows PC 的真实音频验收。仍需要在用户实际音乐文件上测试：手动拖动进度条接近曲尾、连续多次单曲循环、列表循环、手动切歌、暂停后继续播放，以及启用 EQ / ReplayGain / WASAPI 时的播放恢复。
- 本版未宣称已在用户 PC 上实际复现并永久消除所有音源错误；若仍复发，需要捕获当时选中曲目、音频文件格式、重复模式和媒体错误码。

## 2.2.7（2026-11-08，已发布 / Windows CI Run #204 success）

### 用户反馈与根因
- 用户在音乐循环播放时看到“播放启动失败：The play() request was interrupted by a call to pause()”。
- 根因是媒体元素的状态同步竞态：曲尾触发 `ended` 后，主进程在 repeat-one 或单曲队列的 repeat-all 场景保留 `isPlaying: true` 并发出 seek-to-zero / resume；在新播放请求未完成的短暂窗口中，Renderer 从元素读到 `paused` 并将其回传，主进程把状态降为暂停，React 随后调用 `pause()` 打断 pending `play()` promise。
- 这是播放意图同步/生命周期问题，而非从这条错误本身可以推断出的音乐文件损坏。

### 实现与防回归
- `src/renderer/music-player.tsx`：所有 HTMLAudioElement `play()` 收敛到一个安全入口；使用单调递增 attempt ID 取消过期请求；只在播放尝试仍有效时回传最终状态；在 ended / play pending 时不发送临时 `playing: false`；合法 pause / track change 引起的 `AbortError` 不再被当成新的播放故障。
- 手动暂停、切曲与组件清理会让旧播放尝试失效。原有 repeat-one / repeat-all / shuffle 路由与唯一音频引擎保留。
- `tests/music-player-source.test.cjs` 新增 repeat playback 状态竞态的源合同回归，检查单一 play 入口、过期请求保护、pending 状态、`AbortError` 处理和事件监听包装。
- 不修改 `src/main/music-exclusive-output.ts` 或 native WASAPI 实现。2.2.5 留下的 P4 独占模式实机问题不属于本次修复范围。

### CI 迭代记录（完整保留失败轮次）
- Run #203（提交 `bcac4fa`）版本门禁和 Main / Node regression 通过，但 Renderer TypeScript 报 TS2769：布尔参数函数 `report(force?)` 被直接注册为媒体事件 listener，签名与 EventListener 不兼容。
- 修复为 `reportTimeUpdate = () => report()` 等无参数事件包装，并在测试中覆盖；没有回退音乐修复。
- Run #204（提交 `2f882c6`）全流程 success：版本门禁 14 项；Main / Node 回归；Renderer TypeScript 与 Vite；native WASAPI 模块构建；PawnIO 官方资源校验；.NET HardwareService；硬件/存储测试；NSIS 安装包；SHA-256；GitHub Release 与 artifact 上传全部成功。
- 正式 Release：[v2.2.7](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.7)，Run #204：[Windows CI](https://github.com/xiaobei206/NexusMonitor/actions/runs/42494116368)。源码发布提交 `2f882c6348869b3406ab6b93aee7d112ebf7631f`。
- 安装器 `NexusMonitor-2.2.7-Setup.exe`，160,023,400 bytes。SHA-256：`b370eda5aa93bc7fd9ab8b5f78f8612aa23ea01d734e402ae704497007b89e89`。校验文件随 Release 一并发布。

### 验收边界
- CI 的源码合同测试、类型构建和安装包均已通过，但 Hosted Windows 不会实际跑用户音乐文件、循环播完整曲目或听目标声卡。因此本版仍需要目标机确认单曲循环、列表多曲循环、单曲列表循环，以及快速暂停/切曲后不会残留误报。
- 没有改动 native WASAPI，不宣称修复 P4 Exclusive 或完成真实扬声器验收。

## 2.2.6（2026-11-07，已发布 / Windows CI Run #201 success）

### 用户目标
- 将 2.2.5 默认 1200px 的竖向悬浮 HUD 调整到更合适的首屏高度，并记住用户手动调整，避免每次启动都重新拖动。
- 增加华风爱科等备用天气源，优先接入有标准 / 免费测试额度的 API，同时保留 Open-Meteo 免密默认源。
- 和风天气已转向新版 V1；旧 V7 API / 单一 API Key 认证不能继续作为默认实现。

### 功能实现
- 天气源扩为 Open-Meteo、QWeather V1、WeatherCN 标准 API、Caiyun V2.6、WeatherAPI、OpenWeather；全部映射到既有 WeatherSnapshot。
- QWeather V1：本机生成 Ed25519 key pair；私钥通过 Electron safeStorage 加密保存在本机设置；公钥复制到控制台登记。主进程按 Developer ID / Project ID / Credential ID 签发并缓存 EdDSA JWT，HardwareService 只接收 Bearer token 与项目 Host。
- WeatherCN：使用标准 API X-Gw-API-Key Header；Location Key 按地点缓存 24 小时；请求实况、24 小时逐小时、10 日逐日与 AQI。标准测试 Key 官方额度为每日 500 次、5 QPS。
- Caiyun：采用 V2.6 综合接口，App Key 留在路径、App Secret 只用于主机端 HMAC-SHA256 签名；Nonce / 时间戳 / 签名随请求发送，一次取实况、小时、逐日与 AQI。中国区域优先 aqi.chn，兼容回退 aqi.usa。
- WeatherSnapshot 增加 AQI 标准及数据来源声明 URL。Open-Meteo 标为 US-EPA，华风爱科标为 China-MEP，彩云优先 China-MEP；和风按返回的 cn-mee / us-epa 索引选择。主界面、悬浮 HUD、USB 天气卡与 Turing 3.5 寸天气时钟均按标准区分 CN / US 标签和分类文字；Turing Canvas 显示数据来源名称。
- HUD：竖向默认 340×960 逻辑像素；用户手动调整高度防抖保存到 widgetDisplayPositions，启动及方向切换时恢复；限制 700–1200px，并裁剪到显示器 work area。

### 安全与额度
- QWeather 私钥、Caiyun App Secret、WeatherCN / WeatherAPI / OpenWeather Keys 全部通过 Electron safeStorage 加密；不发送给 Renderer，不写入明文日志。
- Open-Meteo 仍是免密默认值；其他源需要用户自己的账号凭据。代码接入不代表自动注册或获得免费额度。
- WeatherCN 四个 API 请求按 15 分钟刷新频率理论约 384 次/日（定位缓存命中后），接近每日 500 次标准测试额度；手动测试也会增加用量。不能将试用额度描述为永久无限免费。
- 本版本不修改音乐播放或 WASAPI native backend。

### 本版本 CI 迭代记录（保留失败轮次）
- Run #196（`67025fb`）失败：Turing 天气时钟源文件在署名补丁过程中被意外截断，TypeScript 报 TS1128；已从 2.2.5 完整文件恢复后重新应用 AQI 与来源标注。
- Run #197（`5d4af81`）失败：历史布局测试仍要求固定 1200px；改为 960px 默认和每显示器高度记忆。
- Run #198（`719e4cd`）失败：UI / Provider 合同测试仍把 960px 写为固定对象字面量；改为验证 `savedHeight` 与默认回退。
- Run #199（`82538fb`）失败：UI 测试名称中的单引号导致 JavaScript 语法错误；已修正。
- Run #200（`492dfe1`）通过 Main 回归但 Renderer 编译失败：可选 `weather.attributionUrl` 可能为 undefined；补充字符串回退。
- Run #201（`7ee6870`）完整成功并发布 v2.2.6。以上失败轮次如实保留，不计作通过。

### 测试与验收边界
- 新增 Weather Provider 合同回归，覆盖 QWeather V1 + JWT、WeatherCN Header 与定位缓存、Caiyun V2.6 签名、天气源选择、AQI 标准与 HUD 高度保存。设置页“测试连接”强制绕过 12 分钟缓存；失败时不以旧缓存冒充连通成功，普通自动刷新仍保留缓存。
- Windows CI Run #201 全部成功：版本同步、Main / Renderer 构建、Node 回归、native WASAPI、PawnIO 资源、.NET HardwareService、硬件 / 存储测试、NSIS、校验文件及 GitHub Release 上传均通过。详见 `NexusMonitor-2.2.6-BUILD-REPORT.md`。
- 没有用户自己的新 Provider 凭据，不能声称它们已通过真实账户权限 / 实时网络验证。
- 目标机需检查 HUD 高度跨重启与多显示器记忆、三个新 Provider 实测、AQI 标签、USB 5 寸屏、Turing COM3。
- P4 Exclusive 旧问题保持原样：不修改 native backend。

## 版本总览与跨版本教训

- **2.0.0**：建立 Electron + TypeScript/React/Vite 桌面端与 .NET HardwareService 架构；接入 LibreHardwareMonitor、WMI、传感器清单、功耗摘要、CPU/GPU 频率/温度选择、天气/AQI 和 Turing 3.5 英寸 USB 屏。解决 NaN/Infinity 导致 `System.Text.Json` 无法序列化 `/api/snapshot` 的问题，增加有限值过滤与 JSON 最终保护。早期 Node 测试 52 项通过；当时完整 Electron/Renderer 与 .NET 检查仍须 Windows 环境完成。
- **2.0.1**：加入 Alder Lake GT 温度实验，使用官方签名 PawnIO `IntelMCHBAR` 模块，只读 MCHBAR 温度寄存器；按 CPUID family/model 白名单限制到 Intel 0x97/0x9A，读取 MSR TjMax 并检查有效位/范围。增加 API 探测状态与稳定的合成传感器项。源码级测试 21/21；没有声称 .NET 编译或实机寄存器读取通过。
- **2.0.2**：修复 Turing 副屏刷新被主窗口当前页面控制的问题。Turing controller 常驻挂载，页面切换时仅隐藏而不卸载，确保 Canvas/帧差分发送 effect 持续运行；连接状态查询放在进入 Turing 页面时，避免启动服务竞态。串口协议与 RGB565/16×8 diff 机制未改。实际 COM3 持续刷新仍需目标机验收。
- **2.0.3**：加入物理磁盘/卷容量聚合、HUD C: 容量、网络上/下行独立参考条、统一 US AQI 颜色、Turing 本地图片/文件夹幻灯片与 fit 模式。静态图片经现有 Canvas/RGB565 单写入路径发送；新图片重置 previousFrame，之后继续差分刷新，禁止新增第二个串口写入者。继承 2.0.2 GPU 时钟与 C# 兼容性修正。环境 Node 测试 78/78；完整 Vite/.NET/COM3 未在该环境验证。
- **2.0.4**：HUD 增加原生右键菜单、四边吸附、位置固定、置顶、边缘自动隐藏/露出、同屏全屏让位和按显示器记忆位置；Turing 增加天气时钟与 27 张 480×320 WebP 背景。期间出现 Electron `getMinimumSize()` 数组与 tuple 类型差异、持久化显示器位置 `unknown` 未验证、GPU Power 0 W 误选 generic Total、QWeather 降水概率 `Math.Round` 重载二义性等问题；修复时均补充回归覆盖。天气 AQI 独立请求失败不能拖垮天气主体；NaN/Infinity 必须在传感器读入和 JSON 输出边界处理。完整历史细节见下方 2.0.4 开发记录。
- **2.0.5**：为解决主窗口关闭后 HUD/Turing 刷新生命周期与 compact HUD 展开时左右闪动，将详情面板拆成独立原生 `BrowserWindow`，打开/关闭详情不再移动或缩放紧凑 HUD。通过 Renderer IPC 报告详情窗口指针状态，由主进程真实屏幕光标位置判断跨窗口移动，避免依赖不存在的 BrowserWindow 通用 enter/leave 事件。新增 `widget-detail-window.ts` 处理多屏/负坐标工作区定位。保留 Turing 单写入者、管理员安装要求和桌面快捷方式。
- **2.0.6**：修复 pointer-cancel 分支残留的 `scheduleHide()` 未定义引用，更新旧的 `WidgetView` 单窗口结构断言以匹配分离详情窗架构。Node 回归报告 152/152；该结果来自源码转译辅助测试，不等同于完整 Electron 类型构建。
- **2.0.7**：针对 HUD 详情窗第一次左键打开出现空白框、第二次才正常的问题，识别到 `did-finish-load` 仅代表文档加载完成，不保证 Chromium 已绘制首帧。详情窗显示门槛改为 `ready-to-show`，并在 `loadURL/loadFile` 前注册事件监听。保留窗口首次绘制相关配置。Windows 实际首次点击仍须安装后验收。
- **2.0.8**：修正 `paintWhenInitiallyHidden` 的配置层级：它属于 `BrowserWindow` 顶层选项，不属于 `webPreferences`。曾发生 TS2353；不能只依靠源码转译测试验证 Electron 类型定义，必须在目标依赖下运行 `npm run test:main`。
- **2.0.9**：PowerShell 5.1 无 BOM UTF-8 脚本中的中文被按系统 ANSI 代码页解码，导致构建脚本在 ParserError 阶段失败；改为 ASCII 脚本并增加字节检查。但版本检查又因服务 API `version` 属性格式采用精确字符串匹配而误报 `serviceApi: false`。这说明发布脚本必须实际执行、覆盖源码格式变体，并且发布门禁逻辑不能只靠静态语法转译。
- **2.1.0（上一正式版本）**：将版本一致性逻辑抽成 `scripts/validate-release-version.cjs`，由发布入口与回归测试共享；容忍 C# `version` 属性空格、引号及大小写变体，但仍比较实际版本值。正式发布入口改为 `NexusMonitor-2.1.0-BUILD-RELEASE.cjs`，避免 PowerShell 5.1 的脚本解码和 ExecutionPolicy 问题。版本核验 14 项、版本回归 3 项、HUD 详情窗/定位回归 18 项报告通过；完整 Windows Electron/Renderer/.NET/NSIS 和首次点击实机验收未宣称通过。

- **2.1.1**：在用户完成 2.1.0 Windows 全套发布构建后，针对实机发现的详情大卡片首次左键展开空白、整体字号偏小和悬浮窗时间缺少秒数进行正式版本迭代。详情窗显示门槛改为 Electron `ready-to-show` 与 Renderer React commit 后双 `requestAnimationFrame` 握手双条件；详情卡片字体覆盖严格限定 `.widget-shell.detail-only`；共享悬浮窗时钟格式改为 `HH:mm:ss`。同时修正 2.1.0 中发布校验器错误拼接 release 入口文件名的问题。版本字段统一升级到 2.1.1，正式交付完整源码 ZIP，不再交付停留在旧版本号下的 FIX 补丁。当前容器的相关回归测试通过；2.1.1 Windows 全套重构建和三项实机复验尚待用户完成。


## 2.2.0（开发中，2026-11-07）

### 功能实现

- 主窗口关闭改为隐藏到系统托盘：任务栏主窗口图标消失，托盘双击/菜单恢复，托盘“退出 NexusMonitor”才结束进程。主 Renderer 不卸载，以保持唯一音频引擎和既有常驻渲染功能。
- USB 5 寸输出按已保存 `usbDisplayDisplayId` 在应用启动阶段恢复，早于 HardwareService 启动；显示器尚未枚举时保留待恢复状态，拓扑变化再尝试；不猜测其他显示器。首次使用须由用户手动确认五寸屏目标。
- 新增统一本地 MP3 播放服务与歌单数据文件：文件/文件夹导入（每次最多 5000 首）、歌曲路径/歌单持久化、启动恢复歌曲/进度/音量/播放模式但强制暂停；删除库记录不删除用户文件。
- 新增主界面音乐库页与全页面共享底部 Dock、竖向 HUD 天气块上方迷你播放器，以及 USB 五寸输出非视频模式的迷你控制层。Widget/USB 窗口只发送控制命令并订阅状态，不创建第二个音频引擎。
- 支持歌单创建、改名、删除、添加/移除歌曲、歌单内上下排序；支持播放/暂停、上一首/下一首、进度、应用独立音量、随机、列表循环和单曲循环。
- 壁纸静态/GIF 模式原有背景音在选择音乐库歌曲后让位，避免并行播放；视频输出保持独立。
- 竖向 HUD 仅在天气块上方插入播放器，时间仍留在底部；天气和其它监控块不重排。

### 2.2.0 后续核对修正

- 移除 USB 显示器设置页对“第一个非主显示器”的自动回退和自动保存。目标 ID 未枚举时要求用户明确选择，不覆盖原保存 ID，防止将其他外接屏误认为五寸屏。
- 主界面播放器 Dock 在所有主应用页面持续显示；仅独立 USB 视频输出不显示音乐控制。更新对应源码回归测试。
- 原有测试中一条针对旧 Dock 隐藏行为的断言已修正为检查独立 USB 视频输出边界；没有删除测试覆盖。

### 版本同步

应用版本升至 2.2.0，并同步 package / lockfile / VERSION / .NET 项目与 API / snapshot ServiceInfo / Renderer / 版本专属 build entry。

### 验证状态

- 所有开发修改直接提交到 GitHub 分支 `feature/2.2.0-music-and-window-lifecycle`；未在本地另开源码副本。
- GitHub Actions Windows CI Run #23：**成功**，功能代码 HEAD `e45c93bd4e8e2faf17270fdbcda382a8f66e9086`；[查看运行记录](https://github.com/xiaobei206/NexusMonitor/actions/runs/42334294679)。
- 文档/清单同步后的 Run #24：**成功**，HEAD `d6a6f6ab9ac996f0d74d688d155d07b14a2ada6c`；[查看运行记录](https://github.com/xiaobei206/NexusMonitor/actions/runs/42334605208)。版本门禁、188/188 主进程测试、Renderer/Vite、PawnIO、.NET Release 与 Storage 测试全部成功。
- 14 项版本一致性门禁通过；`npm.cmd run test:main` 188/188；Renderer TypeScript / Vite 构建通过；PawnIO 官方资源校验通过；.NET 10 Release 构建 0 warning / 0 error；`npm.cmd run test:storage` 通过。
- NSIS 安装包与正式 Release 未执行；PR 仍为 Draft、未合并 main、未发布正式版本。
- 实际 Windows PC / ESP32-P4 五寸屏 / COM3 Turing / 多屏负坐标与 DPI / MP3 实际播放：仍待实机验收；不得由 Hosted CI 代替。

## 必须记住的反复踩坑与工程规则

1. **版本交付入口必须在交付前实际运行**，不能只看源码或转译。版本字段要逐项对齐 `package.json`、`package-lock.json` 根项目、`VERSION`、Renderer/About、HardwareService API/状态、.NET Assembly/File/InformationalVersion 和发布脚本。
2. **PowerShell 5.1 编码坑**：无 BOM UTF-8 的中文 `.ps1` 可能被系统代码页误解；2.0.9 的 ASCII 方案又未解决校验逻辑假阴性。当前正式发布入口为 Node `.cjs`，后续不要重新引入版本化 `.ps1` 作为唯一发布入口。
3. **Electron 首帧不等于文档加载完成**：详情窗使用 `ready-to-show`，监听器应在 `loadURL/loadFile` 前注册；`paintWhenInitiallyHidden` 放在 BrowserWindow 顶层。
4. **源码级 Node 测试不等于完整类型检查**。`transpileModule` 只能证明语法转译，不能替代 Electron 真实类型、React 类型和 Vite 构建。
5. **测试状态按命令逐项记录**：Node 单测、`npm run test:main`、Renderer/Vite、.NET 编译、Storage tests、NSIS、Windows GUI、COM3 实机是不同级别，禁止混写成“全部通过”。
6. **Turing 串口只有一个写入者**。天气/壁纸/遥测都走既有帧发送路径，不得并行开第二个 serial writer；COM3 验收时关闭原厂 `UsbMonitor.exe`。
7. **传感器值不造假**：缺失值用 `null` / `—`，不把 NaN/Infinity 或零值哨兵伪装成有效数据；CPU Package 已包含 iGPU 子域时避免重复加总。
8. **UI 改动范围从严**：用户特别在意保留原有布局与图形元素。未获明确要求，不顺手重做横向 HUD、主界面、Turing UI、天气源设置和插件页；竖向 HUD 的专项改动不能扩散到其他页面。
9. **源码包/交接文档命名统一**：ZIP、目录、构建报告、交接文档、验收命令、清单和校验文件都带 `NexusMonitor-当前版本`。跨版本唯一开发日志例外使用稳定文件名 `NexusMonitor-DEVELOPMENT-LOG-CN.md`，每版追加，不另建日志。
10. **新对话不要猜**：先读当前版本交接说明，再读唯一开发日志、版本校验器和当前源代码；不要依赖过时 handoff、旧 build report 或模型记忆推断当前状态。

---

# NEXUSMONITOR 2.0.4 — 开发日志

**时间范围：** 以当前可追溯交付记录为准，核心开发集中在 2026-11-02 至 2026-11-03。  
**基线：** `NexusMonitor-2.0.3.zip`。  
**最终版本号：** 2.0.4（未升级版本号）。

## 一、基线继承与 2.0.4 初始修复

- 从 2.0.3 完整源码开始，保留磁盘容量聚合、C: 容量条、网络上下行独立参考条、共享 AQI 分级颜色、本地壁纸/幻灯片、Turing RGB565 单写入保护等原有功能。
- GPU 功耗处理避免 Intel iGPU 子域在 CPU Package 已包含时被二次累加。
- Alder Lake GT 温度探测将 PawnIO MCHBAR 作为必需嵌入资源；构建时缺失会明确失败，并提供官方版本校验的准备脚本。
- 增加 HUD 原生右键菜单、四边吸附、位置固定、独立置顶、自动隐藏/露出、同屏全屏让位及按显示器记忆位置。
- Turing 增加天气时钟模式，横屏 480×320、竖屏 320×480，捆绑 27 张天气背景。

## 二、fix1：Windows 主进程类型修复

用户在 Windows 执行完整构建/测试时暴露两处 TypeScript 错误：Electron `getMinimumSize()` 返回值需明确解构为二元组；`widgetDisplayPositions` 持久化设置读取必须先做对象和字段校验。修复后用户报告此前主进程测试、Renderer 构建、存储测试、.NET 构建均通过（这是早期 2.0.4 阶段，不代表后续所有补丁都已完成同一轮全量构建）。

## 三、fix2：Turing 可读性、背景时段、网卡筛选

- 放大 Turing 天气时钟物理像素字号。
- 夜间背景池剔除不应在深夜出现的黄昏素材。
- 网络接口识别物理网卡、默认路由接口，默认合计只选实际主路由实体网卡，避免 VPN/虚拟接口导致上下行速度重复或虚高。
- 增加 Windows PowerShell 网络诊断脚本；后续修正脚本为 PowerShell 5.1 兼容格式。

## 四、fix3：天气韧性、日预报与时钟版式

- AQI 独立请求失败不再连带使天气主体失效。
- 无缓存情况下天气请求失败时增加 45 秒重试与日志。
- Turing 保留 6 个未来小时、3 个未来日，跳过当前小时。
- 继续放大日期、星期和天气时钟字体，强化竖向日期区域。

## 五、fix4：网络识别与 HUD 展开行为

- WMI `PhysicalAdapter` 值使用更稳健的类型转换，并保留 Ethernet/Wi-Fi 名称启发式回退。
- 竖向 HUD 展开方向固定向左；横向贴顶时向下展开。
- 补充 pointer enter/leave 事件以配合自动隐藏逻辑。
- 天气小时显示基于 Asia/Shanghai 墙上时间，严格跳过当前小时。

## 六、fix5：竖向 HUD、天气源、太阳时段背景

- 竖向 HUD 拆成独立布局，补足硬件图标、硬件数据与天气摘要。
- 增加天气数据源：Open-Meteo（默认）、QWeather、WeatherAPI、OpenWeather。
- API Key 经 Electron `safeStorage` 加密；renderer 不取得明文 key。
- Turing 背景优先使用服务端日出/日落时间和太阳时段，再判断天气场景；把黄昏海景、暮色水面从普通阴天/深夜候选里限制出去，避免 23 点错误出现夕阳水面图。
- 对 QWeather V7、WeatherAPI 套餐和 OpenWeather One Call 3.0 权限做了功能限制说明。

## 七、fix5 热修复链：测试与 C# 兼容性

按 Windows 测试逐步修正：

- fix5.1：补齐 AQI 可选请求说明，满足现有回归约定。
- fix5.2：调整未来日列表与可选 AQI 异常处理。
- fix5.2.1：修复 `Math.Round` 重载二义性，QWeather 降水概率为整数时直接转为 `int?`。
- fix5.2.2：恢复 `D()` 数值读取入口并用于 Open-Meteo AQI/污染物解析，兼容既有源码测试约定。
- 用户随后实际确认：`.NET Debug build` 成功，`npm run test:main` 全部通过。注意这是该热修复阶段的确认；天气服务在后续日历扩展时又发生修改，仍需在最新最终源码上重新跑构建。

## 八、竖向 HUD 专项恢复与增强

用户反馈竖向 HUD 在前期重排后丢失原来重要的图形信息。后续按用户要求只改竖向 HUD：

- 恢复 C: 磁盘容量使用横条。
- 恢复网络下载、上传两条独立横条。
- AQI 文字重新调用公共分级颜色，保持与原有共享规则一致。
- 保留较大字号、左侧硬件图标及天气摘要。
- 横向 HUD、主界面、Turing 显示布局没有在该专项补丁中重做。

## 九、竖向 HUD + 小米风格中国日历

按用户明确的视觉要求实现：

- 竖向 HUD 默认展开尺寸调整为 340×900 Windows 逻辑像素，按屏幕工作区自适应。
- 天气卡补充当天最高/最低温、PM2.5、PM10；摘要区域展示 3 小时/3 天，详细面板最多展示 6 小时/6 天。
- 天气服务日预报数据长度相应增加；主界面与 Turing 仍保持各自原显示条数和布局。
- 点击竖向 HUD 日期星期打开独立日历月视图。
- 公历大字、农历/节日/节气灰色小字；周末/假日蓝色日期；补班日白色日期+右上角橙色「班」；放假日右上角蓝色「休」。
- 休/班圆标固定在格子右上角，绝对定位，不推动居中的日期数字。
- 内置 2025/2026 已公布国务院假期安排；没有官方安排的年份不生成臆测休/班；节气内置数据覆盖 2025—2027。

## 十、图灵副屏启动自动连接热修复

用户指出手动连接正常，但启动应用不会自动连接。排查后发现启动时仅刷新设备列表，没有自动调用 `connectTuring()`。最终源代码加入启动自动连接流程：

1. 等待设置加载完成和 HardwareService 就绪。
2. 优先尝试已保存串口（用户设备历史上为 COM3）。
3. 保存端口不可用时，仅回退到服务明确标记为 Turing 设备的串口。
4. 已连接不重复连接；找不到设备不阻塞主界面，保留手动连接。

该修复已合并到本交接包，但尚未收到用户在 Windows 安装该热修复后的最终验收报告。

## 十一、当前验证边界

### 用户实际确认过

- 早期 2.0.4：安装 npm 依赖后，主进程测试、Renderer 构建、存储测试、.NET 编译曾全部通过。
- fix5.2.2 阶段：用户再次确认 `.NET Debug build` 成功、`npm run test:main` 全部通过。
- 用户对最近竖向 HUD + 日历视觉方案表示满意（“完美了”），随后指出启动时 Turing 不自动连接。

### 本轮交接环境专项检查

- 竖向 HUD/日历专项测试批次：34/34 通过。
- 额外可独立运行的 Node 回归测试：120 项通过。
- Turing 自动连接专项测试：32 项通过。
- TS/TSX 源码语法转译检查通过；ZIP/文件路径在交付时检查。

这些检查并不等于目标 Windows 上完整 Vite 构建、Electron 类型构建、.NET 编译或实际 COM3 验收。

### 尚待最新源码验收

- 在最终合并源码上重新执行 `npm ci`（仅在全新工作副本）、`npm run test:main`、`npm run build:renderer`、`npm run test:storage` 和 `dotnet build`。
- 安装最新 Turing 自动连接热修复后，重新启动应用确认无需手动连接。
- 确认 Windows 右下角 HUD 的最终默认尺寸、自适应、多屏和缩放表现。
- 天气源分别验证 PM2.5/PM10/预报字段；QWeather 缺少 AQI/PM 时按「—」处理。
- 尚未创建或验收 NSIS 安装包。

## 十二、后续开发建议

1. 新功能先确定修改范围；用户特别在意不要误改横向 HUD、主界面、Turing UI。
2. 新对话先读取当前版本 `NexusMonitor-2.1.4-HANDOFF-CN.md`，再读取本文件和对应源文件/测试；本交接包只认这两份主文档，避免沿用旧补丁包/旧说明。
3. 小范围 patch，新增测试；不要用删除测试或放宽断言代替修复。
4. 任何文件修改都要区分：静态检查、单测、TypeScript 构建、Vite 构建、.NET 编译、Windows 实机验收。
5. 不要说“全部通过”，除非确实有对应命令的完整输出。
6. 没有用户明确要求，不升级版本号、不打包安装程序、不做大面积 UI 重构。

---

## 2.1.1 本轮改动与验证记录（2026-11-05；基于 2.1.0）

### 用户实机反馈

用户已在 Windows 完成 2.1.0 完整构建并安装，随后确认：悬浮窗左键第一次打开独立大卡片仍是一片空白；关闭后再次打开正常。用户同时反馈大卡片整体字号偏小，并要求悬浮窗时间显示秒数。该实机结果说明 2.1.0 中仅等待 Electron `ready-to-show` 的第一次显示门槛仍不足，不能继续把原修复视为已完成。

### 本补丁修改

- `src/main/index.ts`：新增 native-ready 与 renderer-ready 两个独立状态；详情窗仅在 `ready-to-show` 和 Renderer 握手都完成后显示。Renderer IPC 来源严格校验为当前 `widgetDetailWindow.webContents`；关闭或 renderer 崩溃时重置 readiness 状态。
- `src/preload/index.ts`、`src/renderer/vite-env.d.ts`：增加 `notifyWidgetDetailRendererReady()` preload API 与类型声明。
- `src/renderer/App.tsx`：detail-only `WidgetView` 在 React effect 中等待两次 `requestAnimationFrame` 后回报渲染就绪；时间格式增加 `second: '2-digit'`，横向/纵向紧凑 HUD 共用该格式。
- `src/renderer/styles.css`：新增 `.widget-shell.detail-only` 范围的字体可读性覆盖，避免影响紧凑 HUD 和主界面。
- `scripts/validate-release-version.cjs`：纳入用户 Windows 本地已修复的 release entrypoint 路径错误，读取 `NexusMonitor-${expected}-BUILD-RELEASE.cjs`。
- 更新相关 `tests/widget-detail-window.test.cjs`、`tests/ui-readability.test.cjs`，覆盖双就绪握手、字体范围和时钟秒数。
- 更新本交接文档和 Windows 命令文档，明确 PowerShell 必须使用 `npm.cmd`（含版本检查），禁止要求用户修改 ExecutionPolicy。

### 当前验证与边界

- `tsc -p tsconfig.test-utils.json`：通过。
- `node --test tests/version-consistency.test.cjs tests/release-config.test.cjs tests/widget-detail-window.test.cjs tests/ui-readability.test.cjs`：20/20 通过。
- `node scripts/validate-release-version.cjs`：14/14 版本检查通过。
- 尝试直接在干净容器运行全量 `node --test`：146/150 通过；4 项（api-error、logger、service-backoff、snapshot-coordinator）因当前容器没有项目依赖安装后的 `dist-electron/main/*.js` 编译产物而无法加载。不得把这次尝试写成完整 `test:main` 通过。
- 当前容器未安装项目 `node_modules`，未执行 Electron/React 完整类型检查、Vite 构建、.NET 构建或 Windows 实机验收。
- 下一步需用户在 Windows 新建 2.1.1 工作目录并安装后，运行 `node .\NexusMonitor-2.1.1-BUILD-RELEASE.cjs --validate-only` 与 `npm.cmd run test:main`、`npm.cmd run build:renderer`，再完整打包并实机确认首次左键显示不空白、字体可读、时钟显示秒数。

**正式版本策略：** 本轮已作为 `2.1.1` 正式源码迭代交付；`VERSION`、package/lock、Renderer、HardwareService、.NET 元数据和版本专属文件名均已同步升级。原始 `2.1.0` ZIP 保留不覆盖。下一轮代码迭代继续递增为 `2.1.4`（按后续实际语义版本需要调整主/次/补丁位）。



# NEXUSMONITOR 2.1.4 — USB 5 寸副屏与图灵昼夜亮度

**基线：** `NexusMonitor-2.1.1.zip`（ZIP SHA-256 与随包 SHA 文件匹配；内部 manifest 146 项全部校验通过）。
**正式版本：** 2.1.1 → 2.1.4。

## 用户需求

- 主界面「图灵副屏」下方新增独立「USB 5 寸副屏」设置页。
- 支持启动/关闭副屏，硬件监控、静态壁纸、GIF 壁纸、天气时钟和视频播放。
- 5 寸屏硬件背光控制可以后续研究，不阻塞本版页面与内容模式。
- 图灵 3.5 寸副屏昼夜自动背光先行实现，按时间配置日/夜亮度。

## 实现

- 新增 Electron `screen.getAllDisplays()` 显示器列表，持久化目标 display id；建立独立 BrowserWindow，位于目标扩展显示器、无边框并全屏输出。显示器拓扑变化时刷新列表，目标显示器拔除后关闭窗口。
- 独立 `?usb-display=1` Renderer 路由，与主应用分离。五种模式共享本机 telemetry/weather 更新；静态/GIF 图片与视频由主进程文件选择器处理。未更改 5 寸 IDD 驱动或固件，不通过第二个 USB writer。
- 新增 preload IPC 及 `Window.nexus` 类型；新增 `docs/USB_DISPLAY_CN.md`。
- 图灵昼夜自动亮度复用原有 `/api/turing/brightness`，新增纯函数 `getScheduledTuringBrightness`，默认关闭、日间 08:00/70%、夜间 20:00/25%，每 30 秒检查，连接/设定修改后立即执行；支持跨午夜窗口和 0–100 裁剪。自动模式下锁定手动滑块。Turing 页在主应用里常驻挂载，切换设置页不停止调度。
- 5 寸屏真实背光控制保留为后续课题：已知侧边按钮能逐级改变亮度，但目前尚无可靠证据证明 IDD/USB 固件暴露主机亮度命令。不用黑色蒙层冒充真实背光，也不刷未知固件。

## 回归检查

- `tsc -p tsconfig.test-utils.json`：通过。
- 自动亮度、USB 副屏页面/IPC 和 Turing lifecycle 回归测试（版本、HUD、Turing 与 USB 显示页面/IPC）：50/50 通过。
- 版本一致性校验：14/14 通过；发布入口 `--validate-only`：通过。
- 以上并不代表完整 Electron/Renderer build、Vite、.NET Release、Storage tests、NSIS 或目标 Windows 实机副屏验收通过；本轮环境没有项目 node_modules / .NET SDK，具体待用户按 2.1.4 验收命令完成。

## 已知限制

- Electron 显示器 id 变化后需在管理页重新选择目标屏。
- Windows/IDD 的 EDID 名称可能是通用或模板信息，不以显示器名称单一判断。
- 5 寸输出窗口跟随 Windows 当前逻辑分辨率，不自动修改 Windows 显示模式。
- 5 寸硬件背光命令尚未确认；图灵自动背光需要 COM 实机验收，拔插/开关屏幕也需验证。


## 2.1.4（当前，2026-11-06）

本轮针对用户实机反馈正式升级 2.1.4。核心目标是把 960×540 / 5 英寸 USB 扩展屏当作独立的大屏仪表，而不是复用桌面小字号 UI。

- 5 寸 USB 副屏输出重新设计为大字体、高对比、科技感仪表盘：CPU/GPU 环形负载仪表、温度/功耗主读数、内存与磁盘状态条、网络实时曲线、网格背景、数字时钟。字号按 960×540 近距离观看重新分级，避免 8–12px 级小字。
- 5 寸天气时钟重新设计：大时间、大温度、天气摘要、US AQI 高亮、PM2.5、PM10、今日最高/最低、降水概率和数据源。
- 图片/GIF 模式增加本地背景音乐支持：MP3/WAV/M4A/AAC/OGG/FLAC，独立音量和循环设置。
- 视频播放继续使用 Chromium 原生媒体能力，支持 MP4/M4V/WebM；MOV 取决于实际编码，不做强行转码。
- QQ 音乐不在本轮直接接入非官方音源。可研究 Windows SMTC / QQ Music 客户端控制，但官方个人桌面 OpenAPI 并不是本项目可直接依赖的稳定接口；本轮先保证本地音频播放可靠。
- 5 寸屏真实硬件背光继续暂缓；用户已确认侧边拨动键可逐级调亮度，但尚未确认 USB 控制命令。
- 图灵昼夜自动亮度继续保留，复用已有真实背光命令与单写入者模型。

### 2.1.4 验证边界

- 版本门禁 14/14：通过。
- USB 显示相关 Node 回归：已修正并计划执行。
- 当前容器无项目 node_modules，不能声称完整 Electron/Vite/.NET/NSIS 实机通过。
- 5 寸屏视觉效果、视频编解码兼容和背景音乐自动播放需在用户 Windows 实机验收。

### 后续

若用户反馈 5 寸副屏仍有字号、布局或视觉层级问题，只在 USB 输出页面继续迭代，避免影响 3.5 寸 Turing 和桌面 HUD。


## 2.1.4（2026-11-06）— JSX 构建修复与媒体竖屏显示
- 用户实机在 Renderer/Vite 构建时遇到 `App.tsx:118 TS1381`。根因是 `MiniAreaChart` 的 SVG 网格 map 表达式末尾多了一个 `}`；本版修正。
- USB 5 寸副屏图片、GIF、视频配置增加横屏/竖屏画面选项。竖屏模式让纵向素材按比例居中显示，保留原始方向，不旋转 Windows 桌面。
- 版本正式递增 2.1.3 → 2.1.4；本轮未在 Windows 环境完成完整打包，实机验收待用户构建。


## 2.1.5（2026-11-06）— 修复背景音乐音量 JSX 类型错误

### 用户反馈与根因

用户在 Windows 上构建 2.1.4 时，`npm.cmd run build:renderer` 的 TypeScript 检查报错：

```text
src/renderer/App.tsx:1224:155 - error TS2322
Property 'volume' does not exist on type 'AudioHTMLAttributes<HTMLAudioElement>'.
```

根因是把标准 HTMLMediaElement 的运行时 `volume` DOM 属性写成了 React `<audio>` JSX 属性；React DOM 类型定义不支持该属性。

### 修正

- `UsbDisplayOutput` 新增 `audioRef = useRef<HTMLAudioElement|null>(null)`。
- 新增音量归一化值，将设置页 0–100 映射到媒体元素的 0–1 区间。
- 使用 `useEffect` 在 `audioSource`、`mode` 或设置音量变化后，写入 `audioRef.current.volume`。
- `<audio>` 改为使用 `ref={audioRef}`，删除不合法的 `volume` JSX 属性。背景音乐自动播放、循环和静态/GIF 限定保持不变。
- 正式版本从 2.1.4 升级至 2.1.5；旧版本 ZIP 保留。

### 验证边界

- 已核对修正后 JSX 中不存在 `volume={...}`，媒体音量通过 `HTMLAudioElement.volume` DOM 属性设置。
- 完整 `tsc -p tsconfig.renderer.json && vite build`、Electron 构建、.NET Release、Storage tests、NSIS 及 Windows 实机播放/音量滑块验收，仍需用户在 Windows 环境执行；本次容器没有项目 `node_modules` 和 Windows 打包环境。


## 2.1.6（2026-11-06）— 修复 USB 副屏负坐标下的窗口越界

### 用户反馈

用户在 Windows「扩展这些显示器」布局中，将 2 号屏放在 1 号主屏左上方后，NexusMonitor 静态图片在主屏左上角也露出一小条，表现为副屏图片像是没有被限制在 5 寸屏范围内。

### 源码排查与修正

- 2.1.5 的 USB 输出窗口已按 `screen.Display.bounds` 创建，但在首次显示前又调用 `BrowserWindow.setFullScreen(true)`。这会再次进入 Windows/Electron 原生全屏定位流程，在负桌面坐标和混合 DPI 的多屏环境下存在窗口被重新定位/调整的风险。
- 2.1.7 移除原生 fullscreen 切换，改用无边框、不可调整大小的普通窗口直接设置目标显示器完整 bounds；关闭窗口阴影，避免边界视觉溢出。
- 新增 `src/main/usb-display-window.ts`，校验显示器几何数据，并原样保留负 `x/y`；明确 Electron 的屏幕与窗口 bounds 使用同一桌面逻辑坐标，不再对 `scaleFactor` 二次换算。
- 点击启动时若同一目标窗口已经存在，也会重新应用当前 bounds；显示器新增/移除/尺寸或位置变化时继续重新应用目标 bounds。
- 新增负坐标回归测试，覆盖副屏位于主屏左上方、左侧及无效 bounds 场景。原有图片/GIF/video 的 `cover`、`contain`、竖屏居中与媒体播放逻辑未改。
- 正式版本从 2.1.5 升级至 2.1.7；保留 2.1.5 ZIP，不提供覆盖式补丁。

### 验证边界

- 本轮需记录负坐标纯函数测试、USB 窗口源码回归、版本一致性、源码 manifest 与 ZIP 完整性结果。
- 目标 Windows 机器的实际副屏窗口定位及主屏边缘是否完全无图像泄漏，仍需安装 2.1.7 后按新的验收步骤实机确认。
- 完整 Electron/Vite/.NET/NSIS 构建是否通过，以用户在 Windows 执行时的真实输出为准；不能把本地源码测试等同于实机验收。


## 2.1.7（2026-11-06）— 修复主界面空白与悬浮窗首次展开空白

- 主窗口现在同时等待 Electron 原生首帧与 React 首次提交后的双 `requestAnimationFrame` 就绪信号，避免 `ready-to-show` 早于应用 UI 实际绘制。
- Renderer 根节点加入错误边界；发生 React 渲染异常时显示可复制的异常堆栈，不再只留下窗口背景底色。主窗口控制台消息写入应用日志。
- 读取历史设置时，对 `selectedNetworks`、`selectedDisks`、`visibleMetrics`、`metricOrder`、`shortcuts` 等数组做类型校验，避免旧配置里的 `null` 或错误类型在首次渲染中触发异常。
- 启动应用时默认创建并显示悬浮 HUD；保留原有手动隐藏、托盘和窗口操作行为。
- 2.1.7 仍需用户 Windows 环境进行完整 Renderer/Vite、Electron、.NET 与实机验收。


## 2.1.8（2026-11-06）— 修正 Electron 45 console-message 事件类型

- 修复 2.1.7 主进程 `src/main/index.ts` 中 `console-message` 事件监听器错误地把第二个参数当作 details 对象的问题。Electron 45.2.1 的类型定义采用兼容旧式位置参数：`event, level, message, line, sourceId`。
- 改为按 Electron 45 的真实事件签名记录 Renderer 控制台日志，不影响主窗口首帧门控、Error Boundary、旧设置容错、默认启动 HUD 或 USB 副屏 Bounds 行为。
- 这次错误此前阻断了 `tsc -p tsconfig.electron.json`，因此 2.1.7 的主进程完整编译没有通过；本版必须在 Electron 45.2.1 类型包下复验。


---

## 2.1.8 GitHub 仓库导入、CI 修复与正式 Windows 发布（2026-11-06）

### 仓库与源码基线

- 建立公开仓库：[xiaobei206/NexusMonitor](https://github.com/xiaobei206/NexusMonitor)。
- 将完整 2.1.8 源码树导入 `main`，初始源码导入提交：`b58fada138472b29e2ef5b1d5e67dec3b117435d`。
- 本节记录的是同一应用版本 2.1.8 的锁文件和 CI 发布流程修正；没有改变应用功能或版本号。

### CI 首轮暴露的问题及修复

1. `npm ci` 首次失败：锁文件两处 `brace-expansion` 子依赖指向不存在的 `2.1.8` tarball。实际哈希对应 `2.1.7`。修正版本和下载地址，保留原 integrity；提交 `20a2fb36a75d0aa410e86405698c871cc0100948`。
2. 下一轮依赖安装暴露 `detect-libc@2.1.3` tarball 返回 404。按锁文件中原有 integrity 对应的可用发布版本修正为 `2.1.2`；提交 `5d4c96cf00816f8376ba433b6345c5066c41cb11`。
3. 完整应用编译和测试通过后，发布检查步骤的 PowerShell 原生进程退出码残留导致步骤被错误判失败。将查询结果退出码显式保存并清零；提交 `3b5ea5f92eb2d4677f5130ac6a35995a6c30b0d8`。
4. 第一次 NSIS 打包因 electron-builder 在 CI 自动触发隐式发布、但没有配置其专用 `GH_TOKEN` 而失败。改为 `npm.cmd run package:win -- --publish never`，由后续经过验证的 `gh release create` 步骤统一上传安装包；提交 `6ff189829829b1b16802b276f5ad4784674b4d46`。

### 最终 Windows CI 结果

[最终成功运行：42239092025](https://github.com/xiaobei206/NexusMonitor/actions/runs/42239092025)

- Windows Server 2025 runner；Node 24.22.2、npm 11.19.1、.NET SDK 10.0.403。
- `npm ci`：成功安装 321 个依赖。
- 版本同步检查：14/14 通过，均为 2.1.8。
- `npm.cmd run test:main`：主进程 TypeScript 构建和 Node 回归测试步骤成功。
- `npm.cmd run build:renderer`：Renderer 类型检查和 Vite 生产构建成功。
- PawnIO 官方模块归档 SHA-256 校验成功；提取的 IntelMCHBAR 模块 SHA-256：`3f82b832d99b4aac37d2a20fdb7c9baa2a3bc0488612c9019c9484eb0e8a6eae`。
- .NET HardwareService Release 构建：0 Warning、0 Error。
- `npm.cmd run test:storage`：HardwareService 测试成功。
- Windows x64 NSIS 安装包生成成功，随后生成 SHA-256 并发布 GitHub Release。
- 最终 workflow 所有必需步骤成功；不是仅靠源码扫描或静态语法检查。

### 正式交付物

- Release：[`v2.1.8`](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.1.8)。
- 安装包：`NexusMonitor-2.1.8-Setup.exe`，159,898,662 bytes。
- 安装包 SHA-256：`ee173577851a025b95450422a9ec31c7aebcc9ec556dce9e09d31ad7299426e3`。
- 同一 Release 上传了 `.sha256` 校验文件；Actions 还保留了 30 天的 workflow artifact。

### 验证边界与记录保存

- Hosted Windows CI 已完成构建、自动化测试和安装包制作；但没有连接用户的 Turing COM3、ESP32-P4 5 寸屏或用户实际多屏桌面，不能由 CI 结果推断这些设备的实机表现已验收。
- 本次 NSIS EXE 没有代码签名证书，Windows 可能显示 SmartScreen 或未知发布者提示。
- GitHub Actions 运行页面保留完整 workflow 日志；本文件保留长期开发原因、修复和最终结论。每用户的应用运行日志、设置和设备数据不上传仓库，以免混入个人机器数据。

---

## 2026-11-07 文档一致性整理与跨对话接手入口

复核发现部分辅助文档仍标注 2.0.x，且交接文档把用户机器工作目录写得像通用路径。本轮新增根目录 `START-HERE-NEXT-GPT.md` 和 `AGENTS.md`；README 增加入口；重写安装说明，准确限定插件系统目前是 manifest 清单管理；修订 Turing、HUD、Alder Lake GT 专题的版本/历史表述；同时更新 HANDOFF、构建报告、ZIP 文件尺寸列表和 SHA-256 清单。

该提交只整理文档和交接体系，不修改应用行为、依赖或正式版本号。此前应用完整 Windows 构建与 v2.1.8 发布见 [应用 CI 42239092025](https://github.com/xiaobei206/NexusMonitor/actions/runs/42239092025)；此前文档同步基线 CI [42242756560](https://github.com/xiaobei206/NexusMonitor/actions/runs/42242756560) 已成功。本轮新提交的 workflow 结果必须另行检查，不能用旧运行结果代替。


## 2.2.1（音乐平台重构，2026-11-07 起）

### 初始目标与文档先行

- 以 `main` 的 2.2.0 合并提交 `bc0d29f19fbb98f7ea994fbe30dc68dfb35a38c9` 为稳定基线。
- 新建开发分支 `feature/2.2.1-music-platform`。本阶段优先提交跨对话交接与架构决策文档，避免中断后依赖聊天记录恢复上下文。
- 新增 `NexusMonitor-2.2.1-HANDOFF-CN.md` 与 `docs/MUSIC-PLATFORM-2.2.1-CN.md`，明确音乐服务唯一播放宿主、Nora / NewAmp 分工、六种 USB 输出模式、音频 endpoint 独立路由、格式实际验收与自动化 / 实机验收边界。
- 文档提交后仍未表示任何 2.2.1 应用功能已完成；版本号、源码、测试与 CI 结果必须在相应代码阶段实际变更及验证后更新。不得将 2.2.0 历史 CI 结果用作 2.2.1 通过的证据。
- 代码阶段开始前须复查现有播放器、壁纸音频、显示窗口生命周期、preload / shared types 与源码测试，然后依音乐平台设计文档按小批次实施。当前分支 HEAD 与 Actions 链接须由接手者实时核实。

### 首批代码阶段（2.2.1，2026-11-07）

- `feature/2.2.1-music-platform` 从 `main` 2.2.0 合并提交 `bc0d29f19fbb98f7ea994fbe30dc68dfb35a38c9` 创建；版本已升至 2.2.1，并同步 package / lockfile / `VERSION` / .NET 项目 / API / snapshot / Renderer / 构建入口。
- 新增 `src/main/music-metadata.ts`，使用本地文件解析器读取常用 tag 与内嵌封面；增加合成 MP3 / FLAC / WAV 标签测试。
- 曲库导入扩展到 MP3、WAV、FLAC、OGG、OGA、Opus、M4A、M4B、AAC；新导入歌曲存储标签字段，封面复制到应用自身数据目录，renderer 只通过 track ID 请求 artwork URL。**还没有真实格式解码测试，导入与播放要分开验收。**
- 删除静态 / GIF 壁纸的第二套 audio element，统一使用 Music Service；新增 `music-only` 六模式分支，隐藏 USB output BrowserWindow。
- 新增 `tests/music-metadata.test.cjs` 与 source-level tests；截至本条记录尚未运行 2.2.1 CI，也未创建合并 PR。不能把 2.2.0 的 188/188 与 Windows build 结果说成当前分支通过。
- 下一步：建立 Windows CI feedback loop，修复所有测试 / 编译问题；随后实施输出 endpoint 与完整曲库导航，再推进高级音频。

### 曲库 / 输出设备实现与首轮 Windows CI（2026-11-07）

- 曲库 UI 增加歌曲、专辑、艺术家、流派、文件夹、自定义歌单导航；按标签 / 文件路径分组，分组卡片显示内嵌封面，搜索能按标题 / 艺术家 / 专辑 / 流派过滤。
- 音频输出 endpoint 选择已接入：Chromium 输出选择弹窗、设备列表与 devicechange 刷新、保存设备 ID / 名称、HTMLAudioElement.setSinkId 路由、状态回报和 440 Hz 测试音。设备不可用时保留设定并提示；这不是 WASAPI Exclusive 原生实现，不宣称 bit-perfect。
- 2026-11-07 Windows CI Run #44 **成功**，HEAD `fafbe3e24c9e5127de6608bb72c9cacd3a65aaea`：版本 14/14；Node 主进程测试 195/195；Renderer TypeScript / Vite 生产构建；PawnIO 官方资源；.NET Release build 0 Warning / 0 Error；Storage Tests。PR 阶段按 workflow 设计跳过 NSIS / Release 发布。CI：<https://github.com/xiaobei206/NexusMonitor/actions/runs/42344000038>。
- Hosted CI 不证明实际 codec 文件解码、五寸屏喇叭出声、输出 endpoint 热拔插、WASAPI 独占或 USB 显示器目标机行为成功。
- 后续：继续做音频信号链高级能力与格式验证矩阵；补完成安装包 / Release 的 CI 验收，再安排目标机测试。

### 2.2.1 增强音频功能与 Run #104（2026-11-07）

- EQ / ReplayGain：新增 10-band peaking EQ（31 Hz–16 kHz、±12 dB、默认 flat、lazy AudioContext），以及 ReplayGain Track / Album tags / Peak 解析与 GainNode，Peak safety 限制正向增益；缺 Peak 时仅允许衰减。
- 本地歌词：新增 LRC parser 与同目录同名 sidecar IPC / UI，支持 BOM、毫秒 offset、多时间戳、1 MiB 文件上限；不联网、不上传。
- 播放器 sleep timer：15 / 30 / 45 / 60 / 90 分钟，到点暂停唯一的主 Renderer 音频宿主，不关闭程序或副屏。
- Playlist 文件：新增 M3U/M3U8 parser / serializer，本地相对路径 / Windows absolute path 导入为独立歌单，导出 M3U8 保留本地路径、曲名、艺术家及时长；拒绝网络 URI。
- 共享播放状态增加可见解码错误；MiniPlayer / Dock / Library 显示错误提示。
- Windows CI Run #104 **成功**，HEAD `c8d24d28d353834cc04059eb2637a46ef8d94e78`：版本门禁 14/14，Node tests **210/210**，Renderer TypeScript / Vite production build、PawnIO resource validation、.NET Release build 0 Warning / 0 Error、Storage Tests 全通过。<https://github.com/xiaobei206/NexusMonitor/actions/runs/42348842265>。
- Run #104 之后新增睡眠计时器 / M3U controls CSS 收尾提交 `b3f95d984118f74974f46dc62acde93d69a21908`，须继续运行最终 Windows CI。Run #104 是 PR CI，未构建 / 发布 2.2.1 installer。
- 当前未完成：WASAPI Exclusive native backend、bit-perfect negotiation、Gapless / Crossfade、逐格式实音解码矩阵、目标 PC 输出 endpoint / 五寸屏喇叭和六模式验收。Chromium setSinkId 不能替代 WASAPI Exclusive；Hosted CI 不能证明实机扬声器出声。

### 2.2.1 最终 CI 确认（2026-11-07）

- 最终 PR tip `3152aa5a16b4ff52d0bf026fcd5e1d962cf19f4c` 的 GitHub Actions Windows CI Run #109 **成功**：版本门禁 14/14、Node tests 210/210、Renderer TypeScript / Vite production build、PawnIO resource verification、.NET Release build 0 Warning / 0 Error、Storage Tests 全部成功。<https://github.com/xiaobei206/NexusMonitor/actions/runs/42349148127>
- 此结果覆盖 2.2.1 曲库、音频输出 routing、EQ / ReplayGain、LRC、sleep timer、M3U/M3U8、USB 六模式及最新 CSS / 文档提交。
- PR #2 仍开放，未合并；PR CI 不发布 NSIS installer / GitHub Release。真实 Windows 音频 endpoint、五寸屏扬声器、每种编码播放、USB 设备行为仍需目标机测试。
- 后续开发重点：NewAmp 双 Deck Gapless / Crossfade 设计与 WASAPI Exclusive 原生 backend 评估；不要直接把当前 Chromium setSinkId 说成独占输出或 bit-perfect。

### 2.2.1 EQ 预设与 Run #114（2026-11-07）

- 十段均衡器新增九组预设：平直、摇滚、流行、人声、古典、爵士、电子、低音增强、高音增强；默认平直，手动改频段后显示自定义曲线。
- Windows CI Run #114 **成功**，应用 HEAD `f1019858e17e2c82192e08a2c94709793ce6d1e7`：版本门禁 14/14、Node **211/211**、Renderer TypeScript / Vite、PawnIO 资源校验、.NET Release 0 Warning / 0 Error、Storage Tests 全通过。<https://github.com/xiaobei206/NexusMonitor/actions/runs/42349435741>
- PR #2 保持开放，未合并、未发布 installer。用户目标机的音频设备和副屏验收仍未执行。
- 后续音频研发重点是评估 NewAmp 的 N-API/miniaudio WASAPI exclusive 与 FFmpeg→PCM ring buffer 管线；独占路径需绕过 WebAudio EQ / ReplayGain / Crossfade，只有真实协商格式和设备播放验证通过后才能称为 bit-perfect。Gapless / Crossfade 需要双 Deck / 连续 PCM transport，不应把普通 ended 自动切歌称为 gapless。

### WASAPI Exclusive native backend 接线与 Run #162（2026-11-07）

- 新增主进程 MusicExclusiveOutput singleton 与受信任 IPC：availability / endpoint list / probe-open / start / pause / close / stats / PCM write；只接受主窗口 webContents 的命令；PCM 单块上限 64 KiB，按 stereo float32 8-byte frame 对齐。
- 新增 music-pcm-tap.worklet.js AudioWorklet：普通模式透传到 AudioContext sink；独占模式将普通 sink 输出静音，并把 1024-frame stereo Float32 PCM chunks 送至 main process native ring buffer。
- MusicPlaybackRuntime 接入 WASAPI 开关、端点、sample-rate negotiation；协商 rate 强制匹配 AudioContext.sampleRate，避免 native stream 与 renderer transport 时钟不一致。独占模式 follows play/pause/track switch；关闭 / 运行错误时关闭 native stream、解除 Worklet 静音并恢复普通 output sink。
- Native C++ pause/resume 修正：暂停时执行 IAudioClient::Stop()，恢复时才 Start()；在暂停线程清空 ring 中旧 PCM；Renderer 不再在 audio paused 时继续转发静音块。Native status 每秒读取，UI 展示 format / rate / bufferedBytes / underruns；设备运行错误会 fallback 普通输出。
- 格式标签继续增强：Ogg Vorbis identification / OpusHead / MP4 mp4a / ALAC sample entry 读取 channel / sample-rate；WASAPI 协商能分辨未知声道，不会把“声道未知”随意标为已直通。
- 2.2.0 曲库首启迁移：若旧轨道 record 缺少 2.2.1 channels / ReplayGain / format / artworkPath 等字段，才读取一次本地原文件，补充 metadata / artwork，保留 playlist、currentTrack、volume、currentTime 后回写 music-library.json；后续启动不重复扫文件。该迁移在 Run #162 之后新增，需 Run #164 验证。
- 2026-11-07 Run #162 成功：14/14 version gates；Node tests 224/224；Renderer TypeScript + Vite production build；PawnIO resource validation；.NET Release；Storage Tests 全部成功。
- Run #162 原生编译日志确认为成功：Node 24.22.2、node-gyp 13.1.0、Python 3.15.2、Visual Studio 2026 18.11；gyp 结束 ok，成功生成 native/wasapi-output/build/Release/nexus_wasapi.node。<https://github.com/xiaobei206/NexusMonitor/actions/runs/42353103480>
- Run #162 PR CI 按设计跳过 NSIS / Release。该 hosted build 不验证真实音频端点能否开独占、扬声器是否出声或真实文件 decoder 能力；目标 Windows PC 实机验收待做。
- 当前最新 HEAD 在本记录更新前为 35e4d5e12829e116d8e2a36966436dbbddc90379，对应 Run #164；必须查看 Run #164 的最终状态，确认旧库一次性迁移和其后测试均通过。随后文档更新会触发另一次 CI。
- bit-perfect 边界：目前传输路径依旧是 Chromium/WebAudio decode → Float32 PCM → WASAPI native; status/UI 固定 bitPerfect:false。设备支持源 sample-rate/depth 只能称为 format-match candidate；不宣传 bit-perfect。
- 下阶段：先把最新 CI 绿灯跑完整；接着合并 PR #2 由 main workflow 产出 2.2.1 installer + SHA sidecar，再请用户在本机核实 5 寸屏端点与六模式。Gapless / Crossfade 双 Deck 后续开发，不把 ended 后自动切歌称为 gapless。


## 2.2.1 正式发布收口（2026-11-07）

- 用户偏好明确为个人项目直接在 `main` 开发；不再为常规功能迭代创建功能分支或 PR。PR #2 已合并；历史分支 `feature/2.2.1-music-platform` 在合并时的文件树 SHA 与 main 一致，但仍作为历史 ref 留存，不作为新工作入口。
- 正式应用代码提交：`9de1e9db2f700fa69326792b990cef4a57a56d1d`；`VERSION=2.2.1`。
- Windows CI Run #175 成功：[workflow run](https://github.com/xiaobei206/NexusMonitor/actions/runs/42354102069)。版本门禁 14/14；Node 主进程测试 225/225（0 failed）；Renderer TypeScript / Vite、WASAPI N-API addon、PawnIO 官方资源校验、.NET Release、Storage Tests、NSIS 安装包、SHA-256、GitHub Release 与 workflow artifact 均成功。
- 正式 Release：[v2.2.1](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.1)。安装包 `NexusMonitor-2.2.1-Setup.exe`，160,009,308 bytes；SHA-256 `1fafefc129308aaa72664699d2796c2818c5237bae6092b7c3b56a7b06351596`。未配置代码签名证书，因此安装包未签名。
- MSVC 日志中存在非致命的 `NOMINMAX` 重定义、C++20 参数被覆盖为 C++17；Node 也报告 `DEP0190` shell 参数弃用提示。它们没有导致 CI 失败，可在下一正式版本中单独清理。
- 2.2.1 不宣称完成 Gapless / Crossfade 双 Deck、native decoder-to-device bit-perfect、全部 codec profile 实际播放矩阵。WASAPI 当前为 Chromium/WebAudio Float32 PCM → native WASAPI，`bitPerfect:false`。
- 真实 Windows 目标机仍需验证五寸屏扬声器、应用/系统 endpoint 分流、热插拔、WASAPI 独占下其他程序音频、长时间 underrun、支持格式真实文件播放、六种 USB 模式、桌面壁纸不被遮挡、睡眠 / 唤醒与 COM3 Turing 长期稳定性。Hosted CI 不替代这些实机验收。


## 2.2.2（WASAPI mono / WAVEFORMATEX 兼容与 USB 动作文案，2026-11-07）

### 用户反馈与目标

- P4 Mono UAC Direct v62 在 2.2.1 下报错：`No supported stereo exclusive PCM format was reported`。2.2.1 只探测双声道 `WAVEFORMATEXTENSIBLE`，不能据此判断单声道 endpoint 完全不支持独占。
- USB 五寸副屏 `music-only` 模式的主按钮文案过长，改为「应用模式」；其它可视副屏模式保持「启动副屏」。

### 本轮实现

- native WASAPI 同时探测单声道 / 双声道 PCM。
- 每个格式组合同时尝试传统 `WAVEFORMATEX` 和 `WAVEFORMATEXTENSIBLE`。
- Probe 额外读取 Windows shared mix format 的声道数与采样率，并返回候选数量、两种结构的命中数量与 HRESULT 诊断。
- 实际 `IAudioClient::Initialize` 也有 classic `WAVEFORMATEX` 回退，避免只在探测时宣称支持、实际打开仍失败。
- Stereo endpoint 优先；只有无可用 stereo 候选时才选择 mono。
- Renderer 保持 stereo Float32 PCM transport；native 输出按最终协商声道数配置格式、channel mask、block alignment、ring-buffer frame size，并对 mono endpoint 执行 `(L+R)/2`。
- WASAPI 状态显示实际 mono/stereo；发生 channel downmix 时不宣称 bit-perfect。
- 新增 mono format chooser 与 native source regression；新增 USB music-only 按钮文案回归。

### 版本与验证

- 正式版本递增至 2.2.2；同步 VERSION、package / lockfile、HardwareService assembly/API/snapshot、Renderer 版本字段、版本化 build/release 入口和版本校验门禁。
- 本节的 Hosted Windows CI / 安装包结果在本轮构建完成后追加。用户目标机的真实 P4 扬声器输出、Windows 系统其它应用音频隔离、热插拔与长时间稳定性不能由 Hosted CI 推断。


### 2.2.2 最终 Windows CI 与正式发布收口（2026-11-07）

- 个人仓库默认开发方式确认为直接在 `main` 工作，不再创建功能分支或 PR。
- 应用代码提交：`99e76745ae978ae3e0dd8dc9eaefa6785dadb022`；`VERSION=2.2.2`。
- 第一次 Run #177 发现 TypeScript 模板字面量转义错误（TS1127/TS1134），修正为普通字符串拼接后继续。
- Run #178 又暴露 3 个旧源码回归合同与格式写法不一致、以及 App.tsx 版本同步覆盖按钮修改的问题；恢复项目惯用源码格式、调整测试 matcher，并再次修正实际按钮文案。
- **最终 Run #179 全部成功：** [Windows CI](https://github.com/xiaobei206/NexusMonitor/actions/runs/42357228488)。版本门禁 14/14；Node 主进程 234/234（0 failed / 0 cancelled / 0 skipped）；Renderer TypeScript + Vite；Windows N-API WASAPI native addon；PawnIO 官方资源 SHA 验证；.NET Release；Hardware / Storage Tests；NSIS x64；SHA-256；GitHub Release 与 workflow artifact 均成功。
- 正式 Release：[v2.2.2](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.2)。安装包 `NexusMonitor-2.2.2-Setup.exe`，160,011,997 bytes；SHA-256 `4622fae70bc5a0b9770ab90c40c8de964b6f5f0f0f442b33fc829e54d4b2bc03`。无代码签名证书，安装包未签名。
- 非 bit-perfect 约束不变：Renderer stereo Float32 -> native mono downmix 时明确发生 channel conversion；当前整个 WASAPI 路径继续标记 bitPerfect=false。
- P4 Mono UAC Direct v62 的实际扬声器出声、系统其它应用音频隔离、端点拔插、默认设备变化、独占期间系统声音与长时间 underrun 仍需用户 Windows 目标机实测。真实文件 codec / seek 矩阵与六模式 / 桌面壁纸 / 睡眠唤醒 / COM3 长时间运行也不能由 Hosted CI 推断。



### 2.2.3 — P4 实机反馈与自动歌词（2026-11-07，CI 待验证）

- 用户实测 2.2.2：P4 Mono UAC Direct v62 能打开 WASAPI endpoint（mono/S16/48 kHz），但开启后无声；关闭独占后未及时恢复，后来声音回到 Windows 默认设备。此反馈证明 2.2.2 仅完成 endpoint open 不能算实际播放验收。
- PCM tap 新增独立 `muteOutput` 状态。开始独占时仍把 PCM 送给 native，但共享音频继续可听；只有 native `acceptedBytes > 0` 且 `framesRendered > 0` 后才静音共享输出。
- 如果正在播放且打开后 2.5 秒仍无已接受 PCM / 已渲染帧，则关闭 WASAPI、取消 tap 独占状态并恢复普通 AudioContext/output sink/HTMLAudioElement 播放。
- 独占关闭、open 失败、native runtime error 都走统一恢复逻辑；状态文字区分 endpoint opened 与 PCM stream confirmed。
- 自动歌词：优先读取同名本地 LRC；否则通过 LRCLIB 查询 metadata-only signature/search。优先同步 LRC，纯文本歌词以可滚动静态文本显示；未命中/离线/超时/429 不影响播放。内存缓存命中 24h、未命中 10min、最多 300 首。只发送曲名/艺术家/专辑/时长，不发送路径或音频。
- 新增 provider mocked-fetch tests 与 PCM tap fallback/source tests。
- 本轮正式版本递增为 2.2.3；最终 CI / Release 结果需在运行后追加。实机出声仍必须由用户验收。


### 2.2.3 最终 Windows CI 与正式发布收口（2026-11-07）

- 正式版本：2.2.3；直接在 main 开发，无功能分支 / PR。
- 最终应用代码提交：`317a093f562ce1950e91d53e72c56a8ee0cad079`。
- [Windows CI Run #186](https://github.com/xiaobei206/NexusMonitor/actions/runs/42360024896) 全部成功：版本一致性 14/14；Node 测试 238/238（0 failed）；Renderer TypeScript/Vite；Windows N-API WASAPI native addon；PawnIO SHA 验证；.NET Release；Storage Tests；NSIS；SHA-256；GitHub Release 与 artifact 上传。
- 正式 Release：[v2.2.3](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.3)。安装包 160,013,866 bytes；SHA-256 `bf405f570f01a72b8ad6382417a5eaed1326c795e022645f742ef16078f2c9cd`。
- WASAPI 修复解决的是切换安全性和无 PCM 时的恢复路径，不等于已证明 P4 实体扬声器有声。用户必须复验独占开启/关闭和恢复路径。
- LRCLIB 自动歌词使用 metadata-only 查询，音频和本地路径不会上传；同步歌词跟随播放时间，纯文本歌词不伪造时间戳；未命中/离线/429 不影响播放。

### 2.2.4 — P4 输出设备路由固定（2026-11-07，CI 待确认）

- 用户复测 2.2.3 后报告：音频输出先选 P4 Mono UAC Direct v62 且普通播放正常；一旦开启 WASAPI 独占，声音立即切到 Windows 默认声卡。关独占、暂停/重新播放仍无法恢复；退出重启应用才恢复。
- 根因路径确认：共享音频图只有在 `AudioContext` 创建后才尝试应用所选 sink；独占 effect 可以先把 `exclusiveActiveRef` 置 true，导致 `applyOutputSink()` 提前返回。新建 Web Audio graph 因此可能始终使用默认输出。
- 修复：创建 AudioContext 时同时传入目标 `sinkId`，并在 `createMediaElementSource(audio)` 连接前显式调用 `context.setSinkId(requestedDeviceId)`、校验实际 `context.sinkId`。若非默认设备无法绑定，关闭尚未连接媒体源的 Context 并失败退出，避免静默切换到 Windows 默认声卡。
- 回归测试检查 sink 绑定发生在 `createMediaElementSource(audio)` 之前，以及非默认 sink 不支持时拒绝切换音频图。
- 版本号递增到 2.2.4，已同步版本字段和发布入口。最终 CI 尚待检查；P4 实体设备上的开启/关闭/恢复仍需用户复测。

### 2.2.4 最终 Windows CI 与正式发布收口（2026-11-07）

- 应用代码提交：`c7894ee83f8dfee529ecab330561b10d25db5664`。
- 最终 Windows CI [Run #192](https://github.com/xiaobei206/NexusMonitor/actions/runs/42361308963) 全部成功：版本一致性 14/14；Node tests 238/238（0 failed）；Renderer TypeScript/Vite；Windows N-API WASAPI native addon；PawnIO 官方资源 SHA；.NET Release；Hardware/Storage Tests；NSIS x64；SHA-256；GitHub Release 与 workflow artifact 上传。
- 正式 Release：[v2.2.4](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.4)。安装包 160,014,176 bytes；SHA-256 `1a82ea9cd511455c2d3c87fb0cbcf2b22eccaf7e19892f3906cb11bef0c835a7`。
- 本轮根因：AudioContext 在后续 effect 之前先以默认 sink 创建并连接音源，独占状态可能使 `applyOutputSink()` 提前返回。修复将目标 sink 设置和验证前置到 `createMediaElementSource(audio)` 之前；无法绑定非默认 sink 时拒绝接管音源而不是静默切到 Windows 默认声卡。
- P4 Mono UAC Direct v62 的真实扬声器输出尚未由用户确认；输出设备保持、WASAPI 开启/关闭、暂停/继续、切歌和热插拔仍须在目标 PC 上验收。CI 不等于物理音频验收。


## 2.2.5 — 全局字级与竖向 HUD 启动尺寸（2026-11-07，CI 待完成）

### 用户反馈与决策
- 用户实测 P4 Mono UAC Direct v62：开启 WASAPI 独占后无声，取消独占后立即恢复普通输出。用户现阶段对普通模式满意，并接受暂不继续深挖。本轮不改原生独占输出实现，也不声称该端点已被正式判定为不支持。
- 多页面存在偏小字体，音乐库、曲目元数据、播放器弹层和输出面板中多处原先写死 10–12px。
- 竖向 HUD 在 340×900 首选窗口下加入迷你播放器后，需要手动拉高或滚动才能查看完整内容。

### 实施内容
- 提高共享字号基础层，并单独放大音乐库、曲目列表、输出设备页和播放器弹层的次要文本。
- 竖向 HUD 首选高度由 900px 提高到 1200px，仍由 Electron 屏幕工作区约束最终 bounds；方向切换使用相同的首选高度。
- HUD 视口不超过 920px 时，压缩间距并隐藏低优先级多日预报，优先显示实时数据、C: 容量、上传/下载、当前天气、小时预报和时钟。
- 增加 UI 字号、首选尺寸与短屏布局的自动化源码断言。

### 验证边界
- 本节的 2.2.5 Windows CI 结果须在 workflow 完成后追加；不能沿用 v2.2.4 的测试结果。
- 实际 P4 独占模式无声已由用户确认，普通模式恢复正常；本版本不修改独占链路。
- 目标电脑的 HUD 首屏布局、音乐页可读性和 P4 普通模式仍需按交接文档复测。


- 首次提交的 Windows CI Run #194 在 `tests/widget-docking.test.cjs` 的新增测试中失败：测试把显式右侧停靠窗口的垂直坐标预期为 y=18，但现有布局算法把该停靠状态的扩高窗口夹到工作区顶部 y=0；实际尺寸 340×1200 正确，另 240 项测试通过、版本一致性门禁通过。该失败是新测试的坐标预期与现有停靠语义不一致，不是构建/类型错误。已将断言改为实际约束结果 y=0 并触发下一轮验证。


## 2.2.12 — 垂直悬浮窗固定布局与内容防压缩（2026-11-26，已正式发布）

### 用户反馈与目标

- 垂直悬浮窗启动后，硬件、网络、音乐和天气数据陆续加载，文字会溢出内部卡片，看起来像浮在格子外面。
- 用户明确希望启动时就使用完整布局尺寸，并取消手动拉伸，不再要求用户自行调整窗口。

### 实施内容

- 垂直 HUD 的设计尺寸定为 340×1200 逻辑像素；启动和方向切换都忽略历史手动高度，按目标显示器工作区安全裁切。
- 垂直方向禁止原生窗口缩放；切换回横向 HUD 时恢复可缩放状态。保留拖动、停靠、靠边自动隐藏及独立详情窗行为。
- 为品牌栏、硬件卡片、迷你播放器、天气卡片和时钟设置不收缩的 flex 尺寸，避免异步数据/文字换行增高后卡片被压扁；超出可用高度时由 HUD 栏自身滚动，而不是让文字越过卡片边界。
- 可用高度低于完整设计高度时，优先整块隐藏未来三天预报（包括标题）；低于 920px 时继续采用更紧凑的间距。完整高度下仍保留三天预报。
- 新增固定窗口尺寸、不可缩放、自然高度布局和短屏预报策略回归测试，并同步 2.2.12 版本元数据。

### 最终 Windows CI 与正式发布收口

- Windows CI [Run #258](https://github.com/xiaobei206/NexusMonitor/actions/runs/45735313607) 全流程 success：版本一致性门禁、Node 271/271、Renderer TypeScript/Vite、native WASAPI、PawnIO 官方资源 SHA、.NET HardwareService、Hardware/Storage tests、NSIS、SHA-256、GitHub Release 与 workflow artifact 均通过。
- 正式 Release：[v2.2.12](https://github.com/xiaobei206/NexusMonitor/releases/tag/v2.2.12)。安装包 160,069,864 bytes，SHA-256 `979a2a8c7c4fbefaf593d0e5e076cadda73862409ca6f790ecc27de9a5bf04ac`。
- 安装包未代码签名。自动化验证无法取代目标机实际视觉验收：仍需确认冷启动和硬件/天气字段加载完成后，文字始终留在卡片内；短屏预报折叠、滚动、拖动、停靠和方向切换均符合预期。

## 2026-11-26 — GitHub Release 文案补全与防回归

- 核查所有已发布版本，发现大多数 Release body 仅为 GitHub 自动生成的 `Full Changelog` 行，缺少面向使用者的变更说明。
- 为所有现存 14 个正式版本建立英文文案源 `.github/release-notes.json`；每版列出真实功能、实际 CI 证据和重要限制。
- 新增 `scripts/sync-release-notes.cjs` 和回归测试；Windows CI 在 Release 创建后通过 GitHub API 同步所有已发布 Release 的 body，并在缺少条目或内容不完整时失败，避免未来版本继续发布空白说明。
- 新增根目录 `RELEASE-NOTES-GUIDELINES.md`，规定每个版本必须有有意义的英文摘要、3 条以上具体亮点、该版本验证证据与目标机验收边界；发布后必须读取 API 核对真实 Release body。
