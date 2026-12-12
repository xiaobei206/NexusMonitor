import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import {
  Activity, AirVent, ArrowDown, ArrowUp, ArrowDownUp, AudioWaveform, BatteryCharging,
  Bell, ChevronDown, ChevronRight, CircleGauge, Cpu, Disc3, Download, ExternalLink,
  Fan, Folder, Gauge, HardDrive, ImagePlus, LayoutDashboard, Link2, LockKeyhole,
  Maximize2, Minimize2, MemoryStick, Minus, Monitor, MonitorCog, MoreHorizontal, Move, Network,
  Palette, Power, RefreshCw, Settings2, ShieldCheck, SlidersHorizontal, Sparkles,
  Square, Thermometer, Upload, Wifi, X, Zap, Clock3, CloudSun, Check, Plus, Search,
  Laptop, GripVertical, Database, GaugeCircle, Sun, Moon, Cable, RotateCcw, Puzzle, CalendarDays,
  Image as ImageIcon, FolderOpen, Play, Pause, SkipBack, SkipForward, Film, MonitorPlay, Tv, Music2, Volume2, VolumeX,
} from 'lucide-react';
import type { AppPage, AppSettings, CpuSnapshot, DiskSnapshot, GpuSnapshot, MusicCommand, MusicState, NetworkSnapshot, ServiceStatus, SnapshotResult, SystemSnapshot, ThemeId, WeatherSnapshot, SensorValue } from '../shared/types';
import { MusicLibraryPage, MusicMiniPlayer, MusicPlaybackRuntime, MusicPlayerDock, useMusicState } from './music-player';
import type { MusicOutputStatus } from './music-player';
import type { MusicWasapiStatus } from './music-player';
import { renderTuringDashboard, renderTuringWeatherClock } from './turing-dashboard';
import { getWeatherSceneAsset } from './weather-scene';
import { selectTuringDisk, selectTuringGpu, selectTuringNetwork, selectNetworkInterfaces } from './turing-selection';
import { resolvePowerSummary } from './power-summary';
import type { PowerSummaryMode } from './power-summary';
import { getAqiPresentation } from './aqi';
import { getDiskVolumeUsage, getSystemVolume } from './storage-view';
import { findTuringAutoConnectPort } from './turing-autoconnect';
import { getScheduledTuringBrightness } from './turing-auto-brightness';

type Nullable<T> = T | null;
const defaultSettings: AppSettings = {
  theme: 'obsidian', accent: '#70e1f5', orientation: 'horizontal', alwaysOnTop: true, opacity: 94,
  refreshMs: 1000, selectedNetworks: [], selectedDisks: [],
  visibleMetrics: ['cpu','gpu','memory','network','storage','weather','uptime'],
  metricOrder: ['cpu','gpu','memory','network','storage','weather','uptime'], backgroundDataUrl: null,
  turingEnabled: false, turingPort: 'COM3', turingOrientation: 103, turingOrientationVersion: 3, turingBrightness: 70, turingTheme: 'paper',
  weatherLocation: 'wujiang', weatherSource: 'open-meteo', turingDiskId: 'auto', turingNetworkId: 'auto',
  turingDisplayMode: 'monitor', turingWallpaperMode: 'single', turingWallpaperFile: '', turingWallpaperDirectory: '',
  turingWallpaperFit: 'contain', turingWallpaperIntervalSeconds: 30,
  turingAutoBrightnessEnabled: false, turingDayBrightness: 70, turingNightBrightness: 25, turingDayStart: '08:00', turingNightStart: '20:00',
  musicOutputDeviceId: 'default', musicOutputDeviceLabel: '系统默认输出设备',
  musicEqBands: [0,0,0,0,0,0,0,0,0,0],
  musicReplayGainEnabled: false, musicReplayGainMode: 'track',
  musicWasapiEnabled: false, musicWasapiDeviceId: '', musicWasapiDeviceLabel: '',
  usbDisplayDisplayId: '', usbDisplayMode: 'monitor', usbDisplayImagePath: '', usbDisplayVideoPath: '', usbDisplayMediaFit: 'cover', usbDisplayVideoVolume: 0.8, usbDisplayVideoMuted: false, usbDisplayVideoOutputDeviceId: 'default', usbDisplayVideoOutputDeviceLabel: '系统默认输出设备', shortcuts: [], compactMode: false,
  widgetVisibleMetrics: ['cpu','gpu','memory','storage','network','power','weather','sensors'], widgetSensorIds: [],
  widgetAlwaysOnTop: true, widgetPinned: false, widgetAutoHide: false, widgetSmartFullscreen: true,
  thresholds: { loadWarning: 80, loadCritical: 95, tempWarning: 80, tempCritical: 95 },
};
const legacyTuringOrientation: Record<number, 100 | 101 | 102 | 103> = { 100: 100, 101: 102, 102: 101, 103: 103 };
function normalizeLoadedSettings(raw: Record<string, unknown>): { settings: AppSettings; migrate: boolean } {
  const rawMusicEqBands: unknown[] = Array.isArray(raw.musicEqBands) ? raw.musicEqBands : [];
  const version = Number(raw.turingOrientationVersion ?? 1);
  const rawOrientation = Number(raw.turingOrientation);
  const protocolOrientation = [100, 101, 102, 103].includes(rawOrientation) ? rawOrientation as 100 | 101 | 102 | 103 : 103;
  let orientation = version >= 2 ? protocolOrientation : legacyTuringOrientation[protocolOrientation] ?? 103;
  if (version < 3 && orientation === 102) orientation = 103;
  const rawBrightness = Number(raw.turingBrightness);
  const brightnessValid = Number.isFinite(rawBrightness) && rawBrightness >= 0 && rawBrightness <= 100;
  const brightness = brightnessValid ? rawBrightness : 70;
  return {
    settings: {
      ...defaultSettings,
      ...raw,
      musicEqBands: Array.from({ length: 10 }, (_, index) => { const value = Number(rawMusicEqBands[index] ?? 0); return Number.isFinite(value) ? Math.max(-12, Math.min(12, value)) : 0; }),
      musicReplayGainEnabled: raw.musicReplayGainEnabled === true,
      musicReplayGainMode: raw.musicReplayGainMode === 'album' ? 'album' : 'track',
      musicWasapiEnabled: raw.musicWasapiEnabled === true,
      musicWasapiDeviceId: typeof raw.musicWasapiDeviceId === 'string' ? raw.musicWasapiDeviceId : '',
      musicWasapiDeviceLabel: typeof raw.musicWasapiDeviceLabel === 'string' ? raw.musicWasapiDeviceLabel : '',
      usbDisplayVideoVolume: (() => { const value = Number(raw.usbDisplayVideoVolume); return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.8; })(),
      usbDisplayVideoMuted: raw.usbDisplayVideoMuted === true,
      usbDisplayVideoOutputDeviceId: typeof raw.usbDisplayVideoOutputDeviceId === 'string' && raw.usbDisplayVideoOutputDeviceId ? raw.usbDisplayVideoOutputDeviceId : 'default',
      usbDisplayVideoOutputDeviceLabel: typeof raw.usbDisplayVideoOutputDeviceLabel === 'string' ? raw.usbDisplayVideoOutputDeviceLabel : '系统默认输出设备',
      // Settings files survive upgrades. Treat malformed or old values as absent
      // instead of letting one null array crash the entire React root on startup.
      selectedNetworks: Array.isArray(raw.selectedNetworks) ? raw.selectedNetworks.filter((id): id is string => typeof id === 'string') : [...defaultSettings.selectedNetworks],
      selectedDisks: Array.isArray(raw.selectedDisks) ? raw.selectedDisks.filter((id): id is string => typeof id === 'string') : [...defaultSettings.selectedDisks],
      visibleMetrics: Array.isArray(raw.visibleMetrics) ? raw.visibleMetrics.filter((id): id is string => typeof id === 'string') : [...defaultSettings.visibleMetrics],
      metricOrder: Array.isArray(raw.metricOrder) ? raw.metricOrder.filter((id): id is string => typeof id === 'string') : [...defaultSettings.metricOrder],
      shortcuts: Array.isArray(raw.shortcuts) ? raw.shortcuts : [...defaultSettings.shortcuts],
      widgetAlwaysOnTop: typeof raw.widgetAlwaysOnTop === 'boolean' ? raw.widgetAlwaysOnTop : raw.alwaysOnTop !== false,
      widgetPinned: raw.widgetPinned === true,
      widgetAutoHide: raw.widgetAutoHide === true,
      widgetSmartFullscreen: raw.widgetSmartFullscreen !== false,
      widgetVisibleMetrics: Array.isArray(raw.widgetVisibleMetrics) ? raw.widgetVisibleMetrics.filter((id): id is string => typeof id === 'string') : [...(defaultSettings.widgetVisibleMetrics ?? [])],
      widgetSensorIds: Array.isArray(raw.widgetSensorIds) ? raw.widgetSensorIds.filter((id): id is string => typeof id === 'string') : [],
      turingOrientation: orientation, turingOrientationVersion: 3, turingBrightness: brightness,
    } as AppSettings,
    migrate: version < 3 || !brightnessValid,
  };
}
const initialServiceStatus: ServiceStatus = {
  phase: 'starting', reason: 'starting', message: '正在连接本机硬件服务…', at: new Date().toISOString(), pid: null, retryInMs: null,
};
const PuzzleIcon = Puzzle;
const navItems: Array<{ id: AppPage; label: string; icon: any; group: string }> = [
  { id: 'overview', label: '总览面板', icon: LayoutDashboard, group: '监控中心' },
  { id: 'devices', label: '硬件与网络', icon: Cpu, group: '监控中心' },
  { id: 'turing', label: '图灵副屏', icon: Monitor, group: '设备输出' },
  { id: 'usb-display', label: 'USB 5 寸副屏', icon: MonitorPlay, group: '设备输出' },
  { id: 'themes', label: '主题工作室', icon: Palette, group: '个性化' },
  { id: 'music', label: '音乐播放器', icon: Music2, group: '个性化' },
  { id: 'shortcuts', label: '快捷入口', icon: Link2, group: '个性化' },
  { id: 'plugins', label: '插件管理', icon: PuzzleIcon, group: '扩展管理' },
  { id: 'settings', label: '系统设置', icon: Settings2, group: '管理' },
];
const metricLabels: Record<string, string> = { cpu: '处理器', gpu: '显卡', memory: '内存', network: '网络', storage: '存储', weather: '天气与空气', uptime: '系统运行时间' };
const fmt = (n: number | null | undefined, digits = 1) => n == null || !Number.isFinite(n) ? '—' : n.toFixed(digits);
const bytes = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return '—';
  const u = ['B','KB','MB','GB','TB']; let v = n, i = 0; while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i >= 2 ? 1 : 0)} ${u[i]}`;
};
const rate = (n: number | null | undefined) => n == null ? '—' : `${bytes(n)}/s`;
const toMbps = (bytesPerSecond: number | null | undefined) => bytesPerSecond == null || !Number.isFinite(bytesPerSecond) ? null : Math.max(0, bytesPerSecond) * 8 / 1_000_000;
const fmtMbps = (bytesPerSecond: number | null | undefined) => { const value = toMbps(bytesPerSecond); return value == null ? '—' : `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} Mbps`; };
const uptime = (seconds: number | undefined) => {
  if (!seconds || seconds < 0) return '—'; const d = Math.floor(seconds/86400), h = Math.floor(seconds%86400/3600), m = Math.floor(seconds%3600/60);
  return `${d}天 ${h}小时 ${m}分`;
};
const weatherText = (code: number | null | undefined) => {
  const map: Record<number,string> = {0:'晴',1:'大致晴朗',2:'局部多云',3:'阴',45:'雾',48:'雾凇',51:'毛毛雨',53:'毛毛雨',55:'强毛毛雨',61:'小雨',63:'中雨',65:'大雨',71:'小雪',73:'中雪',75:'大雪',80:'阵雨',81:'较强阵雨',82:'暴雨',95:'雷暴'};
  return code == null ? '天气数据不可用' : map[code] ?? '多变天气';
};
const weatherGlyph = (code: number | null | undefined) => {
  if (code == null) return '🌡️';
  if (code === 0) return '☀️';
  if (code === 1 || code === 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if (code >= 51 && code <= 67) return '🌧️';
  if (code >= 71 && code <= 77) return '❄️';
  if (code >= 80 && code <= 82) return '🌦️';
  if (code >= 95) return '⛈️';
  return '🌥️';
};
const sensorSelectionId = (sensor: SensorValue) => sensor.id || `${sensor.hardware}/${sensor.kind}/${sensor.name}`;
const thresholdColor = (value: number | null | undefined, warning: number, critical: number, normal: string) => value == null ? normal : value >= critical ? '#ff646e' : value >= warning ? '#f2b45f' : normal;
const isDiskSelected = (disk: Pick<DiskSnapshot, 'id' | 'aliases'>, selected: string[]) =>
  selected.length === 0 || selected.includes(disk.id) || (disk.aliases ?? []).some(alias => selected.includes(alias));

function Sparkline({ values, color, height = 42, fill = false, maxValue = 100 }: { values: number[]; color: string; height?: number; fill?: boolean; maxValue?: number }) {
  if (values.length < 2) return <div className="spark-empty" style={{height}}><span>等待采样数据</span></div>;
  const min = Math.min(...values, 0), max = Math.max(...values, maxValue), span = max - min || 1;
  const points = values.map((v,i) => `${(i/(values.length-1))*100},${height - 4 - ((v-min)/span)*(height-9)}`).join(' ');
  return <svg className="sparkline" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{height}}>
    {[0.25, 0.5, 0.75].map(fraction => {
      const y = height - 4 - fraction * (height - 9);
      return <line key={`h-${fraction}`} x1="0" x2="100" y1={y} y2={y} className="spark-grid-line horizontal"/>;
    })}
    {[25, 50, 75].map(x => <line key={`v-${x}`} x1={x} x2={x} y1="4" y2={height - 5} className="spark-grid-line vertical"/>)}
    {fill && <polygon points={`0,${height} ${points} 100,${height}`} fill={color} opacity=".12"/>}
    <polyline points={points} fill="none" stroke={color} strokeWidth="2.1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

function MiniAreaChart({values, color, max=100, height=86}: {values:number[]; color:string; max?:number; height?:number}) {
  if(values.length < 2) return <div className="usb-chart-empty" style={{height}}>等待采样…</div>;
  const safeMax=Math.max(max, ...values, 1);
  const pts=values.map((v,i)=>`${(i/(values.length-1))*100},${height-8-(Math.max(0,Math.min(safeMax,v))/safeMax)*(height-16)}`).join(' ');
  return <svg className="usb-mini-chart" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
    {[0,25,50,75,100].map(y=><line key={y} x1="0" x2="100" y1={height-8-(y/100)*(height-16)} y2={height-8-(y/100)*(height-16)} className="usb-chart-grid"/>)}
    <polyline points={`0,${height} ${pts} 100,${height}`} fill={color} opacity=".08"/>
    <polyline points={pts} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
function BigRing({value, color, label, unit='%', size=126}: {value:number|null; color:string; label:string; unit?:string; size?:number}) {
  const pct=value==null?0:Math.max(0,Math.min(100,value)); const r=42, c=2*Math.PI*r;
  return <div className="usb-big-ring" style={{width:size,height:size}}><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r={r} className="usb-ring-bg"/><circle cx="50" cy="50" r={r} className="usb-ring-value" stroke={color} strokeDasharray={`${c*pct/100} ${c}`} transform="rotate(-90 50 50)"/></svg><div><strong>{value==null?'—':Math.round(value)}<em>{unit}</em></strong><span>{label}</span></div></div>;
}
function Progress({ value, color, thin = false }: { value: number | null; color: string; thin?: boolean }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value));
  return <div className={`progress-track ${thin ? 'thin' : ''}`}><div className="progress-fill" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}88, ${color})`, boxShadow: `0 0 14px ${color}55` }}/></div>;
}
function Ring({ value, color, label, size = 116 }: { value: number | null; color: string; label: string; size?: number }) {
  const p = value == null ? 0 : Math.max(0, Math.min(100, value));
  const r = 42, c = 2 * Math.PI * r;
  return <div className="ring-wrap" style={{width:size,height:size}}>
    <svg viewBox="0 0 100 100" className="ring-svg"><circle cx="50" cy="50" r={r} className="ring-bg"/><circle cx="50" cy="50" r={r} stroke={color} strokeDasharray={`${c*p/100} ${c}`} className="ring-value" transform="rotate(-90 50 50)"/></svg>
    <div className="ring-center"><strong>{value == null ? '—' : `${Math.round(value)}%`}</strong><span>{label}</span></div>
  </div>;
}
function MetricCard({ title, eyebrow, value, unit, detail, color, icon: Icon, history, footer, className = '' }: any) {
  return <article className={`metric-card ${className}`} style={{'--metric-accent':color} as any}>
    <div className="metric-top"><div className="metric-icon"><Icon size={17}/></div><div className="metric-heading"><span>{eyebrow}</span><strong>{title}</strong></div><button className="icon-quiet"><MoreHorizontal size={17}/></button></div>
    <div className="metric-value-row"><div className="metric-reading"><strong>{value}</strong><span>{unit}</span></div><div className="metric-detail">{detail}</div></div>
    <Progress value={typeof value === 'number' ? value : null} color={color} thin/>
    <div className="metric-spark"><Sparkline values={history ?? []} color={color} height={46} fill/></div>
    <div className="metric-bottom">{footer}</div>
  </article>;
}
function WindowControls() {
  return <div className="window-controls"><button title="最小化" onClick={() => window.nexus.minimize()}><Minus size={15}/></button><button title="最大化" onClick={() => window.nexus.toggleMaximize()}><Square size={12}/></button><button className="close" title="关闭" onClick={() => window.nexus.close()}><X size={16}/></button></div>;
}
type WidgetHistory = {
  cpu: number[];
  gpu: number[];
  memory: number[];
  diskRead: number[];
  diskWrite: number[];
  networkRx: number[];
  networkTx: number[];
  network: number[];
  power: number[];
  powerMode: PowerSummaryMode;
};
type WidgetDragState = {
  pointerId: number;
  startScreenX: number;
  startScreenY: number;
  startWindowX: number;
  startWindowY: number;
  moved: boolean;
} | null;

function WidgetView({ snapshot, settings, history, weather, detailOnly = false, musicState, musicCommand }: { snapshot: Nullable<SystemSnapshot>; settings: AppSettings; history: WidgetHistory; weather: Nullable<WeatherSnapshot>; detailOnly?: boolean; musicState: MusicState | null; musicCommand: (command: MusicCommand) => void }) {
  const [expanded, setExpanded] = useState(detailOnly);
  const [fadingOut, setFadingOut] = useState(false);
  const widgetBarRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const edgeHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dockState, setDockState] = useState<{edge: 'left'|'right'|'top'|'bottom'|null; hidden: boolean}>({ edge: null, hidden: false });
  const dockHiddenRef = useRef(false);
  dockHiddenRef.current = dockState.hidden;
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelTransition = useRef(0);
  const drag = useRef<WidgetDragState>(null);
  const detailHoverInside = useRef(false);
  const cpu = snapshot?.cpu ?? null;
  const gpu = snapshot?.gpus?.[0] ?? null;
  const visibleWidgetMetrics = new Set(settings.widgetVisibleMetrics ?? defaultSettings.widgetVisibleMetrics ?? []);
  const showWidgetMetric = (id: string) => visibleWidgetMetrics.has(id);
  const selectedSensors = (snapshot?.sensors ?? []).filter(sensor => (settings.widgetSensorIds ?? []).includes(sensorSelectionId(sensor)));
  const powerSummary = resolvePowerSummary(snapshot);

  const memory = snapshot?.memory ?? null;
  const disks = snapshot?.disks ?? [];
  const disk = selectTuringDisk(snapshot);
  const systemVolume = getSystemVolume(snapshot);
  const aqiPresentation = getAqiPresentation(weather?.aqi, weather?.aqiStandard);
  const networks = selectNetworkInterfaces(snapshot, settings.selectedNetworks);
  const rx = networks.length ? networks.reduce((total, network) => total + network.rxBytesPerSec, 0) : null;
  const tx = networks.length ? networks.reduce((total, network) => total + network.txBytesPerSec, 0) : null;
  const networkName = networks.length === 1 ? networks[0].name : networks.length > 1 ? `${networks.length} 张网卡` : '未连接网卡';
  const cpuClock = cpu?.clockMHz == null ? '—' : `${cpu.clockSource === 'WindowsPerformanceEstimate' ? '~' : ''}${(cpu.clockMHz / 1000).toFixed(2)} GHz`;
  const cpuClockTitle = cpu?.clockSource === 'WindowsPerformanceEstimate' ? 'Windows 性能计数器估算值，并非直接读取的硬件时钟' : 'LibreHardwareMonitor 硬件时钟传感器';
  const gpuClock = gpu?.clockMHz == null ? '—' : `${Math.round(gpu.clockMHz)} MHz`;
  const localNow = new Date();
  const timeText = localNow.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const dateText = localNow.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
  const weekdayText = localNow.toLocaleDateString('zh-CN', { weekday: 'long' });

  const clearHideTimer = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    if (edgeHideTimer.current) clearTimeout(edgeHideTimer.current);
    hideTimer.current = null;
    fadeTimer.current = null;
    edgeHideTimer.current = null;
    setFadingOut(false);
  };
  const openPanel = () => {
    clearHideTimer();
    if (expanded) return;
    const transition = ++panelTransition.current;
    // The native compact HUD never changes bounds; this opens a separate detail window.
    void window.nexus.setWidgetExpanded(true).then(ok => {
      if (transition === panelTransition.current && ok) setExpanded(true);
    }).catch(() => undefined);
  };
  const closePanel = () => {
    clearHideTimer();
    const transition = ++panelTransition.current;
    if (detailOnly) {
      setFadingOut(true);
      fadeTimer.current = setTimeout(() => {
        fadeTimer.current = null;
        void window.nexus.setWidgetExpanded(false).then(ok => {
          if (transition === panelTransition.current && ok) { setExpanded(false); setFadingOut(false); }
        }).catch(() => { if (transition === panelTransition.current) setFadingOut(false); });
      }, 180);
      return;
    }
    void window.nexus.setWidgetExpanded(false).then(ok => {
      if (transition === panelTransition.current && ok) setExpanded(false);
    }).catch(() => undefined);
  };
  const notifyDetailHover = (inside: boolean) => {
    if (detailHoverInside.current === inside) return;
    detailHoverInside.current = inside;
    void window.nexus.notifyWidgetDetailPointer(inside).catch(() => undefined);
  };
  const onShellEnter = () => {
    clearHideTimer();
    notifyDetailHover(true);
    if (!detailOnly) void window.nexus.revealWidgetFromEdge();
  };
  const onShellLeave = () => {
    if (drag.current) return;
    notifyDetailHover(false);
    if (detailOnly || expanded) return;
    if (!settings.widgetAutoHide || !dockState.edge) return;
    if (edgeHideTimer.current) clearTimeout(edgeHideTimer.current);
    edgeHideTimer.current = setTimeout(() => { edgeHideTimer.current = null; void window.nexus.hideWidgetToEdge(); }, 2000);
  };
  const onBarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button,[data-no-widget-drag="true"]')) return;
    drag.current = {
      pointerId: event.pointerId,
      startScreenX: event.screenX,
      startScreenY: event.screenY,
      startWindowX: window.screenX,
      startWindowY: window.screenY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onBarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = event.screenX - active.startScreenX;
    const dy = event.screenY - active.startScreenY;
    if (!active.moved && Math.hypot(dx, dy) >= 5) active.moved = true;
    if (active.moved) void window.nexus.moveWidgetTo({ x: Math.round(active.startWindowX + dx), y: Math.round(active.startWindowY + dy) });
  };
  const onBarPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* capture may already be released */ }
    if (!active.moved) {
      openPanel();
    } else if (active.moved) {
      void window.nexus.snapWidgetToEdge().then(edge => { if (edge) setDockState(current => ({ ...current, edge })); });
    }
  };
  const onBarKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPanel();
    }
  };
  useEffect(() => window.nexus.onWidgetEdgeState(state => setDockState(state)), []);
  useEffect(() => window.nexus.onWidgetDetailState(visible => {
    setExpanded(visible);
    if (visible) setFadingOut(false);
  }), []);
  useEffect(() => {
    if (!detailOnly) return;
    const unFade = window.nexus.onWidgetDetailFadeOut(() => setFadingOut(true));
    const unCancel = window.nexus.onWidgetDetailFadeCancel(() => setFadingOut(false));
    return () => { unFade(); unCancel(); };
  }, [detailOnly]);
  useEffect(() => {
    if (!detailOnly) return;
    let cancelled = false;
    let firstFrame = 0;
    let secondFrame = 0;
    // React 19 may commit the detached window after Electron's native
    // ready-to-show event. Two animation frames ensure the detail DOM has
    // reached layout/paint before the main process is allowed to show it.
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        if (!cancelled) window.nexus.notifyWidgetDetailRendererReady();
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [detailOnly]);
  useEffect(() => {
    if (detailOnly || settings.orientation !== 'vertical') return;
    const bar = widgetBarRef.current;
    const shell = bar?.closest<HTMLElement>('.widget-shell');
    if (!bar || !shell) return;

    let frame = 0;
    let lastRequestedHeight = 0;
    const measureAndReport = () => {
      frame = 0;
      if (dockHiddenRef.current) return;
      const barStyle = window.getComputedStyle(bar);
      const shellStyle = window.getComputedStyle(shell);
      const visibleChildren = Array.from(bar.children).filter(child => {
        const element = child as HTMLElement;
        return window.getComputedStyle(element).display !== 'none' && element.getBoundingClientRect().height > 0;
      });
      const readPx = (value: string) => Number.parseFloat(value) || 0;
      const gap = readPx(barStyle.rowGap || barStyle.gap);
      const childrenHeight = visibleChildren.reduce((total, child) => total + child.getBoundingClientRect().height, 0);
      const barPadding = readPx(barStyle.paddingTop) + readPx(barStyle.paddingBottom);
      const shellFrame = readPx(shellStyle.borderTopWidth) + readPx(shellStyle.borderBottomWidth)
        + readPx(shellStyle.paddingTop) + readPx(shellStyle.paddingBottom);
      // Measure each direct flex item at its natural height. Do not use
      // scrollHeight/clientHeight: those include the current viewport height
      // when there is no overflow and would lock the window too large.
      const requiredHeight = Math.ceil(
        childrenHeight + Math.max(0, visibleChildren.length - 1) * gap + barPadding + shellFrame + 2,
      );
      const minimumHeight = Math.max(420, requiredHeight);
      if (Math.abs(minimumHeight - lastRequestedHeight) < 2) return;
      lastRequestedHeight = minimumHeight;
      void window.nexus.setWidgetContentMinimumHeight(minimumHeight).catch(() => undefined);
    };
    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measureAndReport);
    };
    const resizeObserver = new ResizeObserver(scheduleMeasure);
    const observedChildren = new Set<Element>();
    const syncObservedChildren = () => {
      const currentChildren = new Set(Array.from(bar.children));
      for (const child of observedChildren) {
        if (!currentChildren.has(child)) {
          resizeObserver.unobserve(child);
          observedChildren.delete(child);
        }
      }
      for (const child of currentChildren) {
        if (!observedChildren.has(child)) {
          resizeObserver.observe(child);
          observedChildren.add(child);
        }
      }
    };
    resizeObserver.observe(bar);
    syncObservedChildren();
    const mutationObserver = new MutationObserver(() => {
      syncObservedChildren();
      scheduleMeasure();
    });
    mutationObserver.observe(bar, { childList: true });
    scheduleMeasure();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
    };
  }, [detailOnly, settings.orientation]);

  const lastOrientation = useRef(settings.orientation);
  useEffect(() => {
    if (lastOrientation.current === settings.orientation) return;
    lastOrientation.current = settings.orientation;
    panelTransition.current += 1;
    clearHideTimer();
    setExpanded(false);
    setFadingOut(false);
  }, [settings.orientation]);
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); if (fadeTimer.current) clearTimeout(fadeTimer.current); if (edgeHideTimer.current) clearTimeout(edgeHideTimer.current); }, []);

  return <div
    className={`widget-shell ${settings.theme} ${settings.orientation === 'vertical' ? 'vertical' : ''} ${detailOnly && expanded ? 'expanded detail-only' : ''} ${fadingOut ? 'fading-out' : ''} ${settings.orientation === 'vertical' ? 'open-left' : dockState.edge === 'top' ? 'open-down' : ''} ${!detailOnly && dockState.hidden ? 'edge-hidden' : ''} ${settings.widgetPinned ? 'pinned' : ''}`}
    style={{'--accent':settings.accent,'--opacity':settings.opacity/100,...(settings.theme==='portrait'&&settings.backgroundDataUrl?{backgroundImage:`linear-gradient(90deg,rgba(23,18,27,.96),rgba(23,18,27,.52)),url(${settings.backgroundDataUrl})`,backgroundSize:'cover',backgroundPosition:'center'}:{})} as any}
    onMouseEnter={onShellEnter}
    onMouseLeave={onShellLeave}
    onPointerEnter={onShellEnter}
    onPointerLeave={onShellLeave}
  >
    {!detailOnly && <div
      className="widget-bar"
      ref={widgetBarRef}
      role="group"
      tabIndex={0}
      aria-label="单击展开系统监控详情；按住并拖动可移动悬浮条"
      onPointerDown={onBarPointerDown}
      onPointerMove={onBarPointerMove}
      onPointerUp={onBarPointerUp}
      onPointerCancel={() => {
        // Pointer cancellation ends the drag; detached detail-window auto-hide is handled via IPC.
        drag.current = null;
      }}
      onKeyDown={onBarKeyDown}
    >
      {settings.orientation === 'vertical' ? <>
        <div className="widget-vertical-brand"><span className="brand-mark">N</span><span>NEXUS MONITOR</span><small>实时系统状态</small></div>
        {showWidgetMetric('cpu') && <div className="widget-vertical-row cpu-row">
          <span className="widget-vertical-icon"><Cpu size={19}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>CPU 处理器</b><strong>{fmt(cpu?.load,0)}%</strong></div>
            <div className="widget-vertical-meta">温度 {fmt(cpu?.temperature,0)}°C · {cpuClock} · {cpu?.powerW == null ? '功耗 —' : `${fmt(cpu.powerW,0)} W`}</div>
            <Progress value={cpu?.load ?? null} color="#67d6f2" thin/>
          </div>
        </div>}
        {showWidgetMetric('gpu') && <div className="widget-vertical-row gpu-row">
          <span className="widget-vertical-icon"><Cpu size={19}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>GPU 显卡</b><strong>{fmt(gpu?.load,0)}%</strong></div>
            <div className="widget-vertical-meta">温度 {fmt(gpu?.temperature,0)}°C · {gpuClock} · {gpu?.powerW == null ? '功耗 —' : `${fmt(gpu.powerW,0)} W`}</div>
            <Progress value={gpu?.load ?? null} color="#55d6a2" thin/>
          </div>
        </div>}
        {showWidgetMetric('memory') && <div className="widget-vertical-row memory-row">
          <span className="widget-vertical-icon"><MemoryStick size={19}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>内存</b><strong>{fmt(memory?.percent,0)}%</strong></div>
            <div className="widget-vertical-meta">{bytes(memory?.usedBytes)} / {bytes(memory?.totalBytes)}</div>
            <Progress value={memory?.percent ?? null} color="#a78bfa" thin/>
          </div>
        </div>}
        {showWidgetMetric('storage') && <div className="widget-vertical-row disk-row">
          <span className="widget-vertical-icon"><HardDrive size={19}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>硬盘 · {disk?.volumeNames?.includes('C:\\') ? 'C:' : disk ? '物理盘' : '—'}</b><strong>{disk?.load == null ? '—' : `${fmt(disk.load,0)}%`}</strong></div>
            <div className="widget-vertical-meta">↓ {rate(disk?.readBytesPerSec)}　↑ {rate(disk?.writeBytesPerSec)}</div>
            {systemVolume && <div className="widget-vertical-storage">
              <div><span>容量占用 · C:</span><strong>{fmt(systemVolume.percent,0)}%</strong></div>
              <Progress value={systemVolume.percent} color="#42bfd4" thin/>
              <small>{bytes(systemVolume.usedBytes)} / {bytes(systemVolume.totalBytes)}</small>
            </div>}
          </div>
        </div>}
        {showWidgetMetric('network') && <div className="widget-vertical-row network-row">
          <span className="widget-vertical-icon"><Network size={22}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>网络</b><small>{networkName}</small></div>
            <div className="widget-network-bars widget-vertical-network-bars">
              <div className="widget-network-bar"><span className="download-rate">↓ {fmtMbps(rx)}</span><div className="network-scale-track" title="下载参考上限 600 Mbps"><i className="network-scale-fill download-fill" style={{width:`${Math.min(100,(toMbps(rx) ?? 0)/600*100)}%`}}/>{(toMbps(rx) ?? 0)>600 && <em/>}</div></div>
              <div className="widget-network-bar"><span className="upload-rate">↑ {fmtMbps(tx)}</span><div className="network-scale-track" title="上传参考上限 40 Mbps"><i className="network-scale-fill upload-fill" style={{width:`${Math.min(100,(toMbps(tx) ?? 0)/40*100)}%`}}/>{(toMbps(tx) ?? 0)>40 && <em/>}</div></div>
            </div>
          </div>
        </div>}
        {showWidgetMetric('power') && <div className="widget-vertical-row power-row">
          <span className="widget-vertical-icon"><Zap size={19}/></span><div className="widget-vertical-body">
            <div className="widget-vertical-heading"><b>功耗</b><strong>{powerSummary.valueW == null ? '—' : `${fmt(powerSummary.valueW,1)} W`}</strong></div>
            <div className="widget-vertical-meta">{powerSummary.label}</div>
          </div>
        </div>}
        {!detailOnly && <MusicMiniPlayer state={musicState} onCommand={musicCommand}/>}
        {showWidgetMetric('weather') && <div className="widget-vertical-weather">
          <div className="widget-vertical-weather-head"><CloudSun size={22}/><b>天气 · {weather?.location ?? '苏州'}</b><span className="widget-weather-glyph">{weatherGlyph(weather?.weatherCode)}</span><strong>{fmt(weather?.temperature,0)}°C</strong></div>
          <div className="widget-vertical-weather-meta">{weatherText(weather?.weatherCode)} · 体感 {fmt(weather?.apparentTemperature,0)}°C · 湿度 {fmt(weather?.humidity,0)}%</div>
          <div className="widget-vertical-weather-range"><span>↑ 最高 {fmt(weather?.todayMaxTemperature,0)}°</span><span>↓ 最低 {fmt(weather?.todayMinTemperature,0)}°</span></div>
          <div className="widget-vertical-weather-meta widget-vertical-airline"><span style={{color:aqiPresentation.textColor,fontWeight:750}}>AQI {weather?.aqi == null ? '—' : Math.round(weather.aqi)} · {aqiPresentation.label}</span><span>PM2.5 {fmt(weather?.pm25,0)} μg/m³</span><span>PM10 {fmt(weather?.pm10,0)} μg/m³</span><span>风速 {fmt(weather?.windSpeed,0)} km/h</span></div>
          {(weather?.hourlyForecast ?? []).slice(0,3).length > 0 && <div className="widget-vertical-forecast-block">
            <b className="widget-vertical-forecast-title">未来 3 小时</b>
            <div className="widget-vertical-hourly">{(weather?.hourlyForecast ?? []).slice(0,3).map((hour,index)=><span key={`${hour.time}-${index}`}><small>{new Date(hour.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}</small><i>{weatherGlyph(hour.weatherCode)}</i><strong>{fmt(hour.temperature,0)}°</strong></span>)}</div>
          </div>}
          {(weather?.dailyForecast ?? []).slice(0,3).length > 0 && <div className="widget-vertical-forecast-block widget-vertical-daily-block">
            <b className="widget-vertical-forecast-title">未来 3 天</b>
            <div className="widget-vertical-daily">{(weather?.dailyForecast ?? []).slice(0,3).map((day,index)=><div key={`${day.date}-${index}`}><span>{new Date(day.date).toLocaleDateString('zh-CN',{weekday:'short'})}</span><i>{weatherGlyph(day.weatherCode)}</i><small>{fmt(day.minTemperature,0)}° / {fmt(day.maxTemperature,0)}°</small><em>降水 {fmt(day.precipitationProbability,0)}%</em></div>)}</div>
          </div>}
        </div>}
        <div className="widget-vertical-clock"><b>{timeText}</b><button type="button" className="widget-vertical-calendar-trigger" data-no-widget-drag="true" onClick={() => void window.nexus.openWidgetCalendar()} title="打开中国日历"><span>{dateText}</span><small>{weekdayText}</small><CalendarDays size={16}/></button></div>
      </> : <>
      <div className="widget-brand"><span className="brand-mark">N</span><span>NEXUS</span></div>
      {showWidgetMetric('cpu') && <div className="widget-stat cpu-stat">
        <div className="widget-stat-heading"><span>CPU</span><b>{fmt(cpu?.load,0)}<small>%</small></b></div>
        <div className="widget-stat-meta" title={cpuClockTitle}>{fmt(cpu?.temperature,0)}°C · {cpuClock} · {cpu?.powerW == null ? '功耗 —' : `${fmt(cpu.powerW,0)} W`}</div>
        <Progress value={cpu?.load ?? null} color="#67d6f2" thin/>
      </div>}
      {showWidgetMetric('gpu') && <div className="widget-stat gpu-stat">
        <div className="widget-stat-heading"><span>GPU</span><b>{fmt(gpu?.load,0)}<small>%</small></b></div>
        <div className="widget-stat-meta" title={gpu?.temperatureSource === 'MCHBAR GT' ? 'Intel GT THERM_STATUS_GT 只读寄存器温度' : 'GPU 温度由当前可用硬件传感器提供'}>{fmt(gpu?.temperature,0)}°C · {gpuClock} · {gpu?.powerW == null ? '功耗 —' : `${fmt(gpu.powerW,0)} W`}</div>
        <Progress value={gpu?.load ?? null} color="#55d6a2" thin/>
      </div>}
      {showWidgetMetric('memory') && <div className="widget-stat memory-stat">
        <div className="widget-stat-heading"><span>内存</span><b>{fmt(memory?.percent,0)}<small>%</small></b></div>
        <div className="widget-stat-meta">{bytes(memory?.usedBytes)} / {bytes(memory?.totalBytes)}</div>
        <Progress value={memory?.percent ?? null} color="#a78bfa" thin/>
      </div>}
      {showWidgetMetric('storage') && <div className="widget-stat disk-stat">
        <div className="widget-stat-heading"><span>硬盘 · {disk?.volumeNames?.includes('C:\\') ? 'C:' : disk ? '物理盘' : '—'}</span><b>{disk?.load == null ? '—' : `${fmt(disk.load,0)}%`}</b></div>
        <div className="widget-rate-line"><span>↓ {rate(disk?.readBytesPerSec)}</span><span>↑ {rate(disk?.writeBytesPerSec)}</span></div>
        {systemVolume && <div className="widget-storage-usage"><div><span>容量占用 · C:</span><b>{fmt(systemVolume.percent,0)}%</b></div><Progress value={systemVolume.percent} color="#42bfd4" thin/><small>{bytes(systemVolume.usedBytes)} / {bytes(systemVolume.totalBytes)}</small></div>}
      </div>}
      {showWidgetMetric('network') && <div className="widget-stat network-stat">
        <div className="widget-stat-heading"><span>网络</span><small>{networkName}</small></div>
        <div className="widget-network-bars">
          <div className="widget-network-bar"><span className="download-rate">↓ {fmtMbps(rx)}</span><div className="network-scale-track" title="下载参考上限 600 Mbps"><i className="network-scale-fill download-fill" style={{width:`${Math.min(100,(toMbps(rx) ?? 0)/600*100)}%`}}/>{(toMbps(rx) ?? 0)>600 && <em/>}</div></div>
          <div className="widget-network-bar"><span className="upload-rate">↑ {fmtMbps(tx)}</span><div className="network-scale-track" title="上传参考上限 40 Mbps"><i className="network-scale-fill upload-fill" style={{width:`${Math.min(100,(toMbps(tx) ?? 0)/40*100)}%`}}/>{(toMbps(tx) ?? 0)>40 && <em/>}</div></div>
        </div>
      </div>}
      {showWidgetMetric('weather') && <div className="widget-stat weather-stat">
        <div className="widget-weather-top"><span className="widget-weather-glyph" aria-hidden="true">{weatherGlyph(weather?.weatherCode)}</span><b>{fmt(weather?.temperature,0)}°C</b><small>{weatherText(weather?.weatherCode)}</small></div>
        <div className="widget-weather-meta"><span className="aqi-inline" style={{color:aqiPresentation.textColor}}><b>AQI</b> {weather?.aqi == null ? '—' : Math.round(weather.aqi)}</span><span>湿度 {fmt(weather?.humidity,0)}%</span></div>
      </div>}
      {showWidgetMetric('power') && <div className="widget-stat power-stat">
        <div className="widget-stat-heading"><span>功耗</span><b>{powerSummary.valueW == null ? '—' : `${powerSummary.valueW > 0 ? '+' : ''}${fmt(powerSummary.valueW,1)}`}<small>W</small></b></div>
        <div className="widget-stat-meta">{powerSummary.label}</div>
      </div>}
      <div className="widget-clock"><b>{timeText}</b><small>{dateText}</small></div>
      </>}
      <button className="widget-open" title={expanded ? '收起监控详情' : '展开监控详情'} aria-label={expanded ? '收起监控详情' : '展开监控详情'} onClick={() => expanded ? closePanel() : openPanel()}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
    </div>}

    {detailOnly && expanded && <section className="widget-panel" aria-label="系统硬件详细监控">
      <div className="widget-panel-head">
        <div><span className="widget-panel-eyebrow">NEXUS / LIVE TELEMETRY</span><h2>系统性能监控</h2></div>
        <div className="widget-panel-actions">
          <span className={`widget-service-state ${snapshot?.service?.status === 'online' ? 'online' : ''}`}><i/>{snapshot?.service?.status === 'online' ? '本机服务在线' : '等待硬件数据'}</span>
          <button className="widget-main-action" onClick={() => void window.nexus.showMain()} title="打开完整 NexusMonitor 主界面">打开主界面 <ExternalLink size={13}/></button>
          <button className="widget-close" onClick={closePanel} title="立即收起详情面板" aria-label="立即收起详情面板"><X size={17}/></button>
        </div>
      </div>
      <div className="widget-detail-grid">
        {showWidgetMetric('cpu') && <article className="widget-detail-card widget-cpu-detail">
          <div className="widget-detail-title"><div><span>01 / PROCESSOR</span><b>处理器 · {cpu?.name ?? '等待检测'}</b></div><strong>{fmt(cpu?.load,0)}%</strong></div>
          <div className="widget-detail-values">
            <div><small>温度</small><b>{fmt(cpu?.temperature,0)}<i>°C</i></b></div>
            <div title={cpuClockTitle}><small>频率{cpu?.clockSource === 'WindowsPerformanceEstimate' ? ' · 估算' : ''}</small><b>{cpuClock}</b></div>
            <div><small>功耗</small><b>{cpu?.powerW == null ? '—' : `${fmt(cpu.powerW,0)} W`}</b></div>
          </div>
          <div className="widget-chart-label"><span>CPU LOAD</span><small>最近 60 次采样</small></div>
          <Sparkline values={history.cpu} color="#67d6f2" height={72} fill/>
          <div className="widget-core-grid">{(cpu?.cores ?? []).map(core => <div className="widget-core-item" key={core.name}><span>{core.name.replace('Core ', 'C')}</span><b>{fmt(core.load, 0)}%</b><small>{core.temperature == null ? '—°C' : `${fmt(core.temperature, 0)}°C`} · {core.clockMHz == null ? '—' : `${fmt(core.clockMHz / 1000, 2)} GHz`}</small></div>)}</div>
          <div className="widget-detail-foot">{cpu?.cores?.length ?? 0} 个可读取核心分组；不可用传感器保持 —</div>
        </article>}
        {showWidgetMetric('gpu') && <article className="widget-detail-card widget-gpu-detail">
          <div className="widget-detail-title"><div><span>02 / GRAPHICS</span><b>图形处理器 · {gpu?.name ?? '等待检测'}</b></div><strong>{fmt(gpu?.load,0)}%</strong></div>
          <div className="widget-detail-values">
            <div><small title={gpu?.temperatureSource === 'MCHBAR GT' ? 'Intel GT THERM_STATUS_GT 只读寄存器' : gpu?.temperatureSource === 'LibreHardwareMonitor' ? 'LibreHardwareMonitor 温度传感器' : '当前没有可用的 GPU 温度传感器'}>温度{gpu?.temperatureSource === 'MCHBAR GT' ? ' · GT' : ''}</small><b>{fmt(gpu?.temperature,0)}<i>°C</i></b></div>
            <div><small>频率</small><b>{gpuClock}</b></div>
            <div><small>功耗</small><b>{gpu?.powerW == null ? '—' : `${fmt(gpu.powerW,0)} W`}</b></div>
          </div>
          <div className="widget-chart-label"><span>GPU LOAD</span><small>{gpu?.memoryUsedMB == null ? '共享显存 —' : `共享显存 ${bytes(gpu.memoryUsedMB * 1048576)}`}</small></div>
          <Sparkline values={history.gpu} color="#a78bfa" height={72} fill/>
          <div className="widget-detail-foot">{gpu?.memoryTotalMB == null ? '显存总量由驱动决定' : `可见显存总量 ${bytes(gpu.memoryTotalMB * 1048576)}`}</div>
        </article>}
        {showWidgetMetric('memory') && <article className="widget-detail-card">
          <div className="widget-detail-title"><div><span>03 / MEMORY</span><b>物理内存</b></div><strong>{fmt(memory?.percent,0)}%</strong></div>
          <div className="widget-memory-reading"><b>{bytes(memory?.usedBytes)}</b><span>已用 / {bytes(memory?.totalBytes)}</span></div>
          <Progress value={memory?.percent ?? null} color="#39ce9b"/>
          <div className="widget-chart-label"><span>MEMORY USAGE</span><small>可用 {bytes(memory?.availableBytes)}</small></div>
          <Sparkline values={history.memory} color="#39ce9b" height={60} fill/>
          <div className="widget-detail-foot">内存温度 {memory?.temperature == null ? '—' : `${fmt(memory.temperature,0)}°C`}</div>
        </article>}
        {showWidgetMetric('storage') && <article className="widget-detail-card widget-disk-detail">
          <div className="widget-detail-title"><div><span>04 / STORAGE</span><b>物理磁盘读写</b></div><strong>{disks.length} 块</strong></div>
          {disks.length === 0 ? <div className="widget-empty">尚未读取到物理磁盘</div> : disks.map(item => {const usage=getDiskVolumeUsage(snapshot,item);return <div className="widget-disk-row" key={item.id}>
            <div className="widget-disk-name"><b>{item.model}</b><small>{(item.volumeNames ?? []).join(' · ') || '未分配卷'} · {item.sizeBytes == null ? '物理容量 —' : bytes(item.sizeBytes)}{item.isOptane ? ' · OPTANE' : ''}</small></div>
            <div className="widget-disk-metrics"><span>读 {rate(item.readBytesPerSec)}</span><span>写 {rate(item.writeBytesPerSec)}</span><span>活动 {item.load == null ? '—' : `${fmt(item.load,0)}%`}</span><span>温度 {item.temperature == null ? '—' : `${fmt(item.temperature,0)}°C`}</span></div>
            {usage&&<div className="widget-storage-usage"><div><span>{usage.names.join(' + ')} 空间占用</span><b>{fmt(usage.percent,0)}%</b></div><Progress value={usage.percent} color="#42bfd4" thin/><small>{bytes(usage.usedBytes)} / {bytes(usage.totalBytes)}</small></div>}
          </div>})}
          <div className="widget-chart-label"><span>READ / WRITE THROUGHPUT</span><small>Bytes / sec</small></div>
          <div className="widget-dual-chart"><div><small>READ</small><Sparkline values={history.diskRead} color="#4abbe9" height={48} maxValue={0}/></div><div><small>WRITE</small><Sparkline values={history.diskWrite} color="#f2b44f" height={48} maxValue={0}/></div></div>
          <div className="widget-detail-foot">Windows PhysicalDisk 已匹配 {snapshot?.storage?.diskPerformanceMatchedDiskCount ?? 0} / {snapshot?.storage?.diskCount ?? disks.length} 块；性能实例 {snapshot?.storage?.diskPerformanceInstanceCount ?? 0}；LHM 存储硬件 {snapshot?.storage?.storageHardwareCount ?? 0}</div>
        </article>}
        {showWidgetMetric('network') && <article className="widget-detail-card widget-network-detail">
          <div className="widget-detail-title"><div><span>05 / NETWORK</span><b>网络实时流量</b></div><strong>{networks.filter(item => item.status === 'Up').length} 张在线</strong></div>
          <div className="widget-network-metrics"><div><small className="download-rate">下载 · 600 Mbps 参考</small><b className="download-rate">{fmtMbps(rx)}</b><div className="network-scale-track" title="下载参考上限 600 Mbps"><i className="network-scale-fill download-fill" style={{width:`${Math.min(100,(toMbps(rx) ?? 0)/600*100)}%`}}/>{(toMbps(rx) ?? 0)>600 && <em/>}</div></div><div><small className="upload-rate">上传 · 40 Mbps 参考</small><b className="upload-rate">{fmtMbps(tx)}</b><div className="network-scale-track" title="上传参考上限 40 Mbps"><i className="network-scale-fill upload-fill" style={{width:`${Math.min(100,(toMbps(tx) ?? 0)/40*100)}%`}}/>{(toMbps(tx) ?? 0)>40 && <em/>}</div></div></div>
          <div className="widget-chart-label"><span>NETWORK THROUGHPUT</span><small>{networkName}</small></div>
          <div className="widget-dual-chart"><div><small>DOWNLOAD</small><Sparkline values={history.networkRx} color="#4dd2a0" height={58} maxValue={0}/></div><div><small>UPLOAD</small><Sparkline values={history.networkTx} color="#aa91f4" height={58} maxValue={0}/></div></div>
          <div className="widget-detail-foot">网卡速度为所选接口累计；可在主界面设置中固定网卡。</div>
        </article>}
        {showWidgetMetric('power') && <article className="widget-detail-card widget-power-detail">
          <div className="widget-detail-title"><div><span>06 / POWER TELEMETRY</span><b>智能功耗摘要 · {powerSummary.label}</b></div><strong>{powerSummary.valueW == null ? '—' : `${powerSummary.valueW > 0 ? '+' : ''}${fmt(powerSummary.valueW,1)} W`}</strong></div>
          <div className="widget-power-values">
            <div><small>CPU Package</small><b>{powerSummary.cpuPowerW == null ? '—' : `${fmt(powerSummary.cpuPowerW,1)} W`}</b></div>
            <div><small>GPU 合计</small><b>{powerSummary.gpuPowerW == null ? '—' : `${fmt(powerSummary.gpuPowerW,1)} W`}</b></div>
            <div><small>平台功耗</small><b>{powerSummary.platformPowerW == null ? '—' : `${fmt(powerSummary.platformPowerW,1)} W`}</b></div>
            <div><small>电池电量</small><b>{powerSummary.batteryLevelPercent == null ? '—' : `${fmt(powerSummary.batteryLevelPercent,0)}%`}</b></div>
            <div><small>电池电压</small><b>{powerSummary.batteryVoltageV == null ? '—' : `${fmt(powerSummary.batteryVoltageV,2)} V`}</b></div>
            <div><small>电池电流</small><b>{powerSummary.batteryCurrentA == null ? '—' : `${fmt(powerSummary.batteryCurrentA,2)} A`}</b></div>
            <div><small>剩余容量</small><b>{powerSummary.batteryCapacityMWh == null ? '—' : `${fmt(powerSummary.batteryCapacityMWh / 1000,1)} Wh`}</b></div>
            <div><small>剩余时间</small><b>{powerSummary.batteryRemainingSeconds == null ? '—' : `${Math.floor(powerSummary.batteryRemainingSeconds / 3600)}h ${Math.floor((powerSummary.batteryRemainingSeconds % 3600) / 60)}m`}</b></div>
            <div><small>电池充电功率</small><b>{powerSummary.batteryChargeW == null ? '—' : `${fmt(powerSummary.batteryChargeW,1)} W`}</b></div>
          </div>
          <div className="widget-chart-label"><span>TOTAL POWER HISTORY</span><small>最近 60 次采样 · W</small></div>
          <Sparkline values={history.power} color="#f2b44f" height={72} fill maxValue={0}/>
          <div className="widget-detail-foot">{powerSummary.mode === 'cpu-gpu' ? `仅合计 ${powerSummary.componentCount} 个有效 CPU/GPU 功耗传感器，不代表整机插座功耗。` : powerSummary.mode === 'battery-discharge' ? '电池放电时优先显示放电功率，按负数表示；其它电池容量、电压、电流与剩余时间独立列出。' : '等待有效 CPU Package、GPU 或电池放电功率传感器；0 W 不作为有效遥测。平台功率单独显示，不冒充 CPU/GPU 合计。'}</div>
        </article>}
        {showWidgetMetric('weather') && <article className={`widget-detail-card widget-weather-detail ${settings.orientation === 'vertical' ? 'widget-weather-detail-vertical' : ''}`}>
          <div className="widget-detail-title"><div><span>07 / LOCAL WEATHER</span><b>天气与空气质量 · {weather?.location ?? '苏州'}</b></div><span className="widget-weather-large" aria-hidden="true">{weatherGlyph(weather?.weatherCode)}</span></div>
          <div className="widget-weather-reading"><strong>{fmt(weather?.temperature,0)}°C</strong><span>{weatherText(weather?.weatherCode)} · 体感 {fmt(weather?.apparentTemperature,0)}°</span></div>
          {settings.orientation === 'vertical' && <div className="widget-weather-today-range"><span>今日最高 <b>{fmt(weather?.todayMaxTemperature,0)}°</b></span><span>今日最低 <b>{fmt(weather?.todayMinTemperature,0)}°</b></span></div>}
          <div className={`widget-weather-metrics ${settings.orientation === 'vertical' ? 'widget-weather-metrics-vertical' : ''}`}><div><small style={{color:aqiPresentation.textColor}}>AQI</small><b className="aqi-inline" style={{color:aqiPresentation.textColor}}>{weather?.aqi == null ? '—' : Math.round(weather.aqi)}</b></div><div><small>湿度</small><b>{fmt(weather?.humidity,0)}%</b></div><div><small>风速</small><b>{fmt(weather?.windSpeed,0)} km/h</b></div><div><small>PM2.5</small><b>{fmt(weather?.pm25,0)} μg/m³</b></div>{settings.orientation === 'vertical' && <div><small>PM10</small><b>{fmt(weather?.pm10,0)} μg/m³</b></div>}</div>
          {settings.orientation === 'vertical' ? <>
            <div className="widget-weather-forecast-heading">未来 6 小时</div>
            {(weather?.hourlyForecast ?? []).slice(0,6).length > 0 ? <div className="widget-vertical-detail-hours">{(weather?.hourlyForecast ?? []).slice(0,6).map((hour,index)=><div key={`${hour.time}-${index}`}><small>{new Date(hour.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}</small><b>{weatherGlyph(hour.weatherCode)} {fmt(hour.temperature,0)}°</b><span>降水 {fmt(hour.precipitationProbability,0)}%</span></div>)}</div> : <div className="widget-empty">暂无逐小时预报</div>}
            <div className="widget-weather-forecast-heading">未来逐日预报（最多 6 天）</div>
            {(weather?.dailyForecast ?? []).slice(0,6).length > 0 ? <div className="widget-vertical-detail-days">{(weather?.dailyForecast ?? []).slice(0,6).map((day,index)=><div key={`${day.date}-${index}`}><span>{new Date(day.date).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit',weekday:'short'})}</span><b>{weatherGlyph(day.weatherCode)} {fmt(day.minTemperature,0)}° / {fmt(day.maxTemperature,0)}°</b><small>降水 {fmt(day.precipitationProbability,0)}% · 风速 {fmt(day.windSpeedMax,0)} km/h</small></div>)}</div> : <div className="widget-empty">暂无逐日预报</div>}
          </> : <>
            {(weather?.hourlyForecast ?? []).slice(0,3).length > 0 && <div className="widget-weather-forecast">{(weather?.hourlyForecast ?? []).slice(0,3).map((hour,index)=><div key={`${hour.time}-${index}`}><small>{new Date(hour.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</small><b>{weatherGlyph(hour.weatherCode)} {fmt(hour.temperature,0)}°</b><span>降水 {fmt(hour.precipitationProbability,0)}%</span></div>)}</div>}
          </>}
          <div className="widget-detail-foot">天气来源：{weather?.source ?? settings.weatherSource ?? 'Open-Meteo'}。{weather?.attributionUrl && <button className="btn-quiet" onClick={()=>void window.nexus.openUrl(weather.attributionUrl ?? '')}>数据来源声明</button>}</div>
        </article>}
        {showWidgetMetric('sensors') && selectedSensors.length > 0 && <article className="widget-detail-card widget-custom-sensors">
          <div className="widget-detail-title"><div><span>08 / CUSTOM SENSORS</span><b>自选硬件传感器</b></div><strong>{selectedSensors.length}</strong></div>
          <div className="widget-custom-sensor-list">{selectedSensors.map(sensor=><div className="widget-custom-sensor-row" key={sensorSelectionId(sensor)}><span><b>{sensor.name}</b><small>{sensor.hardware} · {sensor.kind}</small></span><strong>{sensor.value == null ? '—' : fmt(sensor.value,1)} <small>{sensor.unit}</small></strong></div>)}</div>
          <div className="widget-detail-foot">可在“硬件与网络 → 全部硬件传感器”中勾选要显示的项目；空值显示为 —，不会用 0 伪造。</div>
        </article>}
        <article className="widget-detail-card widget-runtime-detail">
          <div className="widget-detail-title"><div><span>09 / SYSTEM</span><b>系统运行信息</b></div><Clock3 size={19}/></div>
          <div className="widget-runtime-value">{uptime(snapshot?.uptimeSeconds)}</div>
          <div className="widget-runtime-meta">采样时间 {snapshot?.timestamp ? new Date(snapshot.timestamp).toLocaleTimeString('zh-CN', { hour12: false }) : '—'}</div>
          <div className="widget-detail-foot">硬件服务 {snapshot?.service?.status ?? 'starting'} · {snapshot?.service?.elevated ? '管理员权限' : '普通权限'} · PawnIO {snapshot?.service?.pawnIoInstalled == null ? '状态未知' : snapshot.service.pawnIoInstalled ? (snapshot.service.pawnIoRunning ? '已运行' : '已安装但未运行') : '未安装'}</div>
        </article>
      </div>
    </section>}
      <label className="field-label">串口设备</label><div className="field-row"><select value={settings.turingPort} onChange={e=>updateSettings({turingPort:e.target.value})}><option value="COM3">COM3 · USB Serial Device</option>{ports.map((p:any)=><option key={p.port} value={p.port}>{p.port} · {p.name}</option>)}</select><button className="icon-button" onClick={()=>void window.nexus.getTuringDevices().then(r=>{setPorts(r?.devices??[]);notify('设备列表已刷新')})}><RefreshCw size={15}/></button></div>
      {displayMode==='monitor'&&<><label className="field-label">副屏显示硬盘</label><select className="select-input" value={settings.turingDiskId??'auto'} onChange={e=>updateSettings({turingDiskId:e.target.value})}><option value="auto">自动：C 盘所在物理硬盘</option>{diskOptions.map((d:any)=><option key={d.id} value={d.id}>{d.model} · {d.sizeBytes?bytes(d.sizeBytes):'容量未知'}</option>)}</select>
      <label className="field-label">副屏显示网卡</label><select className="select-input" value={settings.turingNetworkId??'auto'} onChange={e=>updateSettings({turingNetworkId:e.target.value})}><option value="auto">自动：Windows 主路由实体网卡</option>{networkOptions.map((n:any)=><option key={n.id} value={n.id}>{n.name} · {n.description}</option>)}</select>
      <div className="setting-note"><HardDrive size={14}/><span>当前副屏硬盘：{selectedDisk?.model??(diskOptions.length>1?'尚未确认 C 盘对应磁盘':'等待磁盘数据')}</span></div><div className="setting-note"><Network size={14}/><span>当前副屏网卡：{selectedNetwork?.name??'暂未发现已连接网卡'}</span></div>
      <label className="field-label">副屏独立主题</label><div className="segmented turing-theme-selector"><button className={turingTheme==='paper'?'selected':''} onClick={()=>updateSettings({turingTheme:'paper'})}>白底工程</button><button className={turingTheme==='obsidian'?'selected':''} onClick={()=>updateSettings({turingTheme:'obsidian'})}>曜石科技</button><button className={turingTheme==='titanium'?'selected':''} onClick={()=>updateSettings({turingTheme:'titanium'})}>钛金属</button><button className={turingTheme==='portrait'?'selected':''} onClick={()=>updateSettings({turingTheme:'portrait'})}>写真背景</button></div></>}
      <label className="field-label">屏幕方向</label><div className="segmented"><button className={settings.turingOrientation===103?'selected':''} onClick={()=>{updateSettings({turingOrientation:103});void window.nexus.setTuringOrientation(103)}}>横屏</button><button className={settings.turingOrientation===100?'selected':''} onClick={()=>{updateSettings({turingOrientation:100});void window.nexus.setTuringOrientation(100)}}>竖屏</button><button className={settings.turingOrientation===102?'selected':''} onClick={()=>{updateSettings({turingOrientation:102});void window.nexus.setTuringOrientation(102)}}>横屏倒置</button><button className={settings.turingOrientation===101?'selected':''} onClick={()=>{updateSettings({turingOrientation:101});void window.nexus.setTuringOrientation(101)}}>竖屏倒置</button></div>
      <label className="field-label">手动背光亮度 <b>{settings.turingBrightness}%</b></label><input className="range" type="range" min="0" max="100" value={settings.turingBrightness} disabled={settings.turingAutoBrightnessEnabled===true} onChange={e=>{const v=Number(e.target.value);updateSettings({turingBrightness:v});void window.nexus.setTuringBrightness(v).then(r=>{if(r)setStatus(r);})}}/>
      <div className="turing-auto-brightness">
        <div className="setting-row"><div><b>昼夜自动亮度</b><small>按本机时间切换图灵屏真实背光；仅在已连接时执行</small></div><label className="switch"><input type="checkbox" checked={settings.turingAutoBrightnessEnabled===true} onChange={e=>{autoBrightnessLastSent.current=null;updateSettings({turingAutoBrightnessEnabled:e.target.checked});}}/><i/></label></div>
        <div className="turing-brightness-schedule">
          <label><span>白天开始</span><input type="time" value={settings.turingDayStart??'08:00'} onChange={e=>{autoBrightnessLastSent.current=null;updateSettings({turingDayStart:e.target.value});}}/></label>
          <label><span>白天亮度 <b>{settings.turingDayBrightness??70}%</b></span><input className="range" type="range" min="0" max="100" value={settings.turingDayBrightness??70} onChange={e=>{autoBrightnessLastSent.current=null;updateSettings({turingDayBrightness:Number(e.target.value)});}}/></label>
          <label><span>夜间开始</span><input type="time" value={settings.turingNightStart??'20:00'} onChange={e=>{autoBrightnessLastSent.current=null;updateSettings({turingNightStart:e.target.value});}}/></label>
          <label><span>夜间亮度 <b>{settings.turingNightBrightness??25}%</b></span><input className="range" type="range" min="0" max="100" value={settings.turingNightBrightness??25} onChange={e=>{autoBrightnessLastSent.current=null;updateSettings({turingNightBrightness:Number(e.target.value)});}}/></label>
        </div>
        <p className="panel-note">关闭自动亮度后可使用上方手动滑块。自动模式会在连接成功、设置改变及每 30 秒检查一次；不会创建第二个串口写入者。</p>
      </div>
      <div className="turing-actions"><button className="btn-primary" onClick={connect} disabled={busy}>{busy?'处理中…':status.connected?'重新连接':'连接副屏'}</button><button className="btn-secondary" onClick={()=>void window.nexus.disconnectTuring().then(()=>{setStatus({connected:false,message:'已断开'});previousFrame.current=null;})}>断开</button><button className="btn-secondary" onClick={()=>void setScreenPower(false)} disabled={!status.connected}>关闭屏幕</button><button className="btn-secondary" onClick={()=>void setScreenPower(true)} disabled={!status.connected}>打开屏幕</button></div>
      <button className="btn-secondary full" onClick={sendFrame} disabled={!status.connected||busy}><MonitorCog size={15}/>{busy?'发送中…':displayMode==='wallpaper'?'发送当前壁纸':displayMode==='weather-clock'?'发送天气时钟':'发送当前页面测试画面'}</button><div className="protocol-note"><ShieldCheck size={15}/><span>VID/PID 1A86:5722 · Revision A · 115200 baud · RGB565；监控画面保留 16×8 像素块差分刷新。静态壁纸只在图片变化时发送。</span></div>
    </section></div>
  </>;
}

type UsbDisplayInfo = { id: string; index: number; primary: boolean; width: number; height: number; x: number; y: number; scaleFactor: number; label: string };
type UsbDisplayStatus = { open: boolean; targetDisplayId: string | null };
type MediaDevicesWithOutputPicker = MediaDevices & { selectAudioOutput?: (options?: { deviceId?: string }) => Promise<MediaDeviceInfo> };

function UsbDisplayPage({settings,updateSettings,notify}:any){
  const [displays,setDisplays]=useState<UsbDisplayInfo[]>([]);
  const [displayStatus,setDisplayStatus]=useState<UsbDisplayStatus>({open:false,targetDisplayId:null});
  const [busy,setBusy]=useState(false);
  const mode=settings.usbDisplayMode??'monitor';
  const persistedDisplay=displays.find(display=>display.id===String(settings.usbDisplayDisplayId??''))??null;
  const selectedDisplay=persistedDisplay;
  const activeDisplay=displayStatus.open?displays.find(display=>display.id===displayStatus.targetDisplayId)??selectedDisplay:selectedDisplay;
  const [videoOutputDevices,setVideoOutputDevices]=useState<MediaDeviceInfo[]>([]);
  const [videoAudioMessage,setVideoAudioMessage]=useState('');
  const [videoOutputBusy,setVideoOutputBusy]=useState(false);
  const videoOutputDeviceId=String(settings.usbDisplayVideoOutputDeviceId||'default');
  const videoOutputDeviceLabel=String(settings.usbDisplayVideoOutputDeviceLabel||'系统默认输出设备');
  const refreshVideoOutputDevices=useCallback(async()=>{
    const media=navigator.mediaDevices;
    if(!media?.enumerateDevices){setVideoAudioMessage('当前环境无法枚举音频输出设备；可以尝试“选择 Windows 设备”。');return;}
    try{
      const found=await media.enumerateDevices();
      setVideoOutputDevices(found.filter(device=>device.kind==='audiooutput'&&device.deviceId&&device.deviceId!=='default'));
    }catch(error){setVideoAudioMessage(`读取视频输出设备失败：${error instanceof Error?error.message:String(error)}`);}
  },[]);
  useEffect(()=>{
    if(mode!=='video')return;
    void refreshVideoOutputDevices();
    const media=navigator.mediaDevices;if(!media)return;
    media.addEventListener('devicechange',refreshVideoOutputDevices);
    return()=>media.removeEventListener('devicechange',refreshVideoOutputDevices);
  },[mode,refreshVideoOutputDevices]);
  const chooseVideoOutputFromWindows=async()=>{
    const media=navigator.mediaDevices as MediaDevicesWithOutputPicker|undefined;
    if(!media?.selectAudioOutput){setVideoAudioMessage('当前 Chromium 未提供 Windows 输出设备选择弹窗；可尝试已枚举设备列表。');return;}
    setVideoOutputBusy(true);
    try{
      const device=await media.selectAudioOutput(videoOutputDeviceId==='default'?undefined:{deviceId:videoOutputDeviceId});
      const deviceId=device.deviceId||'default';
      const label=device.label||'所选 Windows 音频设备';
      updateSettings({usbDisplayVideoOutputDeviceId:deviceId,usbDisplayVideoOutputDeviceLabel:label});
      setVideoAudioMessage('已保存视频专属输出设备，正在副屏应用。');
      await refreshVideoOutputDevices();
    }catch(error){setVideoAudioMessage(`未能选择视频输出设备：${error instanceof Error?error.message:String(error)}`);}
    finally{setVideoOutputBusy(false);}
  };
  const refresh=useCallback(async()=>{
    try{
      const [found,status]=await Promise.all([window.nexus.getDesktopDisplays(),window.nexus.getUsbDisplayStatus()]);
      setDisplays(Array.isArray(found)?found:[]);setDisplayStatus(status??{open:false,targetDisplayId:null});
    }catch(error){console.warn('USB display discovery failed',error);}
  },[]);
  useEffect(()=>{void refresh();const timer=window.setInterval(()=>void refresh(),5000);const off=window.nexus.onDesktopDisplaysChanged(()=>void refresh());const statusOff=window.nexus.onUsbDisplayStatusChanged(value=>setDisplayStatus(value));return()=>{window.clearInterval(timer);off();statusOff();};},[refresh]);
  const chooseFile=async(kind:'image'|'video')=>{
    const result=await window.nexus.chooseUsbDisplayMedia(kind);if(!result)return;
    if(kind==='video')updateSettings({usbDisplayVideoPath:result.path});
    else updateSettings({usbDisplayImagePath:result.path});
    notify(`已选择${kind==='video'?'视频':'图片'}：${result.name}`);
  };
  const start=async()=>{
    if(mode==='music-only'){
      setBusy(true);try{await window.nexus.closeUsbDisplay();setDisplayStatus({open:false,targetDisplayId:null});notify('已启用桌面壁纸 + 后台音乐模式；Windows 壁纸不受覆盖');}catch(error){notify(`切换桌面壁纸音乐模式失败：${String(error)}`);}finally{setBusy(false);}
      return;
    }
    if(displays.length<2){notify('尚未检测到第二块显示器；请确认 5 寸屏已在 Windows 中启用“扩展这些显示器”');return;}
    if(!selectedDisplay){notify('请先选择 5 寸屏幕对应的显示器');return;}
    setBusy(true);try{const result=await window.nexus.openUsbDisplay(selectedDisplay.id);if(result?.ok){setDisplayStatus({open:true,targetDisplayId:selectedDisplay.id});notify(`副屏已启动：${selectedDisplay.label}`);}else notify(result?.message??'启动副屏失败');}catch(error){notify(`启动副屏失败：${String(error)}`);}finally{setBusy(false);}
  };
  const close=async()=>{setBusy(true);try{await window.nexus.closeUsbDisplay();setDisplayStatus({open:false,targetDisplayId:null});notify('USB 5 寸副屏已关闭');}catch(error){notify(`关闭副屏失败：${String(error)}`);}finally{setBusy(false);}};
  return <>
    <PageTitle kicker="USB DISPLAY / 960 × 540" title="USB 5 寸副屏" subtitle="五种可视输出模式，以及不占用副屏窗口的桌面壁纸音乐模式。" action={<span className={`status-label ${displayStatus.open||mode==='music-only'?'good':''}`}>{displayStatus.open?'副屏运行中':mode==='music-only'?'桌面壁纸音乐模式':displays.length>1?'已检测到扩展显示器':'等待扩展显示器'}</span>}/>
    <div className="usb-display-layout usb-display-layout-v2">
      <section className="panel usb-display-device-panel">
        <div className="panel-heading"><div><span className="card-kicker">DISPLAY TARGET</span><h3>显示器与运行状态</h3></div><MonitorPlay size={19}/></div>
        <div className="usb-display-status-card usb-display-status-card-v2"><div className={`usb-display-status-icon ${displayStatus.open||mode==='music-only'?'active':''}`}><Monitor size={25}/></div><div><b>{mode==='music-only'?'NexusMonitor 输出窗口已隐藏':displayStatus.open?'5 寸副屏窗口正在显示':'5 寸副屏尚未启动'}</b><span>{mode==='music-only'?'Windows 桌面壁纸保持原样；后台音乐服务仍可播放':activeDisplay?`${activeDisplay.label} · ${activeDisplay.width} × ${activeDisplay.height} · ${activeDisplay.primary?'主显示器':'扩展显示器'}`:'请选择已连接的扩展显示器'}</span></div><span className={`status-dot ${displayStatus.open||mode==='music-only'?'online':''}`}/></div>
        <label className="field-label">目标显示器</label>
        <select className="select-input" value={persistedDisplay?String(settings.usbDisplayDisplayId??''):''} onChange={e=>updateSettings({usbDisplayDisplayId:e.target.value})}>
          <option value="">请选择五寸屏对应的显示器</option>
          {displays.map(display=><option key={display.id} value={display.id}>{display.label} · {display.width}×{display.height}{display.primary?' · 主屏':''}</option>)}
        </select>
        {settings.usbDisplayDisplayId&&!persistedDisplay&&<p className="panel-note">上次保存的显示器目前未检测到。为避免误把其他外接屏当成五寸屏，请重新选择目标显示器；程序不会自动切换到其他屏幕。</p>}
        <div className="usb-display-actions"><button className="btn-primary" disabled={busy||(displayStatus.open&&mode!=='music-only')} onClick={()=>void start()}><Play size={15}/>{busy?'处理中…':mode==='music-only'?'应用模式':'启动副屏'}</button><button className="btn-secondary" disabled={busy||!displayStatus.open} onClick={()=>void close()}><Power size={15}/>关闭副屏</button><button className="icon-button" title="刷新显示器" onClick={()=>void refresh()}><RefreshCw size={15}/></button></div>
        <p className="panel-note">副屏输出只控制 NexusMonitor 的独立窗口，不改变 Windows 的扩展桌面模式。关闭输出窗口后，Windows 仍保持扩展显示。</p>
        {displays.length>0&&<div className="usb-display-list">{displays.map(display=><div key={display.id}><span className="display-number">{display.index}</span><span><b>{display.label}{display.primary?'（主屏）':''}</b><small>{display.width} × {display.height} · 坐标 {display.x}, {display.y} · 缩放 {Math.round(display.scaleFactor*100)}%</small></span><span className={`display-tag ${display.id===String(settings.usbDisplayDisplayId??'')?'selected':''}`}>{display.id===String(settings.usbDisplayDisplayId??'')?'当前目标':display.primary?'主屏':'可选'}</span></div>)}</div>}
      </section>
      <section className="panel usb-display-mode-panel">
        <div className="panel-heading"><div><span className="card-kicker">OUTPUT CONTENT</span><h3>副屏模式</h3></div><Tv size={19}/></div>
        <div className="usb-display-mode-grid usb-display-mode-grid-v2">
          {([['monitor','硬件监控','大字仪表盘 · 彩色状态条 · 实时曲线',Monitor],['static','静态壁纸','本地图片 · 共享音乐服务',ImageIcon],['gif','GIF 壁纸','动态循环 · 共享音乐服务',Film],['weather-clock','天气时钟','大时间 · 温度 · AQI · 天气信息',CloudSun],['video','视频播放','原生浏览器格式 · 循环播放',Play],['music-only','桌面壁纸 + 音乐','不占用副屏窗口 · Windows 壁纸照常显示',AudioWaveform]] as const).map(([id,title,desc,Icon])=><button type="button" key={id} className={`usb-display-mode-option ${mode===id?'selected':''}`} onClick={()=>updateSettings({usbDisplayMode:id})}><span className="usb-display-mode-icon"><Icon size={20}/></span><span><b>{title}</b><small>{desc}</small></span><i>{mode===id?'当前':''}</i></button>)}
        </div>
        {(mode==='static'||mode==='gif')&&<>
          <div className="usb-display-media-picker usb-media-picker-v2"><div><b>{mode==='gif'?'GIF 壁纸':'静态壁纸'}</b><small>{settings.usbDisplayImagePath?settings.usbDisplayImagePath.split(/[\\/]/).pop():'尚未选择文件'}</small></div><button className="btn-secondary" onClick={()=>void chooseFile('image')}><FolderOpen size={15}/>选择图片</button>
            <label className="field-label">图片适配</label><div className="segmented"><button className={(settings.usbDisplayMediaFit??'cover')==='cover'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaFit:'cover'})}>铺满裁切</button><button className={settings.usbDisplayMediaFit==='contain'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaFit:'contain'})}>完整显示</button></div>
            <label className="field-label">画面方向</label><div className="segmented"><button className={(settings.usbDisplayMediaOrientation??'landscape')==='landscape'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaOrientation:'landscape'})}>横屏显示</button><button className={settings.usbDisplayMediaOrientation==='portrait'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaOrientation:'portrait'})}>竖屏画面（居中）</button></div>
            <div className="usb-shared-music-note"><b>背景音乐由统一音乐服务接管</b><small>在主界面曲库选择歌曲；音乐可继续从独立选择的五寸屏喇叭或其他 Windows 输出设备播放。静态壁纸与 GIF 不再启动第二套播放器。</small></div>
          </div>
        </>}
        {mode==='video'&&<div className="usb-display-media-picker usb-media-picker-v2">
          <div><b>视频文件</b><small>{settings.usbDisplayVideoPath?settings.usbDisplayVideoPath.split(/[\\/]/).pop():'尚未选择视频'}</small></div>
          <button className="btn-secondary" onClick={()=>void chooseFile('video')}><FolderOpen size={15}/>选择视频</button>
          <label className="field-label">画面方向</label>
          <div className="segmented"><button className={(settings.usbDisplayMediaOrientation??'landscape')==='landscape'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaOrientation:'landscape'})}>横屏显示</button><button className={settings.usbDisplayMediaOrientation==='portrait'?'selected':''} onClick={()=>updateSettings({usbDisplayMediaOrientation:'portrait'})}>竖屏画面（居中）</button></div>
          <div className="usb-video-audio-setting">
            <div className="usb-video-volume-heading"><label className="field-label" htmlFor="usb-video-volume">视频音量</label><b>{Math.round(Number(settings.usbDisplayVideoVolume??0.8)*100)}%</b></div>
            <input id="usb-video-volume" className="range usb-video-volume-range" type="range" min="0" max="100" step="1" value={Math.round(Number(settings.usbDisplayVideoVolume??0.8)*100)} onChange={event=>updateSettings({usbDisplayVideoVolume:Number(event.target.value)/100})}/>
            <button type="button" className="btn-secondary usb-video-mute-button" onClick={()=>updateSettings({usbDisplayVideoMuted:settings.usbDisplayVideoMuted!==true})}>{settings.usbDisplayVideoMuted===true?<VolumeX size={15}/>:<Volume2 size={15}/>} {settings.usbDisplayVideoMuted===true?'取消静音视频':'静音视频'}</button>
            <label className="field-label" htmlFor="usb-video-output-device">视频音频输出设备</label>
            <select id="usb-video-output-device" className="select-input usb-video-output-select" value={videoOutputDeviceId} onChange={event=>{
              const deviceId=event.target.value;
              const device=videoOutputDevices.find(item=>item.deviceId===deviceId);
              updateSettings({usbDisplayVideoOutputDeviceId:deviceId,usbDisplayVideoOutputDeviceLabel:device?.label||(deviceId==='default'?'系统默认输出设备':'已选择音频设备')});
              setVideoAudioMessage('已保存视频专属输出设备，正在副屏应用。');
            }}>
              <option value="default">系统默认输出设备</option>
              {videoOutputDeviceId!=='default'&&!videoOutputDevices.some(item=>item.deviceId===videoOutputDeviceId)&&<option value={videoOutputDeviceId}>{videoOutputDeviceLabel}（当前未枚举）</option>}
              {videoOutputDevices.map((device,index)=><option key={device.deviceId} value={device.deviceId}>{device.label||`音频输出设备 ${index+1}`}</option>)}
            </select>
            <div className="usb-video-output-actions"><button type="button" className="btn-secondary" disabled={videoOutputBusy} onClick={()=>void chooseVideoOutputFromWindows()}>选择 Windows 设备</button><button type="button" className="btn-secondary" disabled={videoOutputBusy} onClick={()=>void refreshVideoOutputDevices()}>刷新设备</button></div>
            <p className="panel-note usb-video-audio-note">{videoAudioMessage||'视频音量、静音和输出设备与音乐播放器独立；两路声音默认可以同时播放。'}</p>
          </div>
          <p className="panel-note">支持 MP4 / M4V / WebM；MOV 取决于实际视频编码是否被 Chromium 支持。不会主动转码。竖屏模式会保留纵向画面比例并居中显示。</p>
        </div>}
        {mode==='weather-clock'&&<div className="usb-display-media-picker usb-media-picker-v2"><div><b>天气时钟</b><small>共享当前天气源与位置；AQI / PM2.5 / PM10 有数据就显示。</small></div><div className="weather-mode-preview-note">建议直接使用横屏 960 × 540。主时间 44–56px，温度 42px，AQI 单独高亮。</div></div>}
        {mode==='monitor'&&<div className="usb-display-media-picker usb-media-picker-v2"><div><b>硬件监控</b><small>专门为 960 × 540 重新设计，不复用 3.5 寸 Turing 的小字号布局。</small></div><div className="monitor-mode-preview-note">CPU / GPU 大仪表 · 内存 / 网络 / 存储状态 · 网格曲线 · 温度 / 功耗醒目显示</div></div>}
        <div className="usb-display-brightness-note"><Sun size={17}/><span><b>5 寸屏硬件亮度</b><small>暂时保留为后续硬件能力：你这块屏边缘的拨动键已证明可逐级调整背光，但当前还没有确认 USB 亮度指令，因此不假装用软件黑层替代真正背光。</small></span></div>
      </section>
    </div>
  </>;
}

function UsbDisplayOutput(){
  const [settings,setSettings]=useState<any>({usbDisplayMode:'monitor',usbDisplayMediaFit:'cover'});
  const music = useMusicState();
  const [snapshot,setSnapshot]=useState<any>(null);
  const [weather,setWeather]=useState<any>(null);
  const [now,setNow]=useState(new Date());
  const [mediaSource,setMediaSource]=useState('');
  const videoRef=useRef<HTMLVideoElement|null>(null);
  const [videoPlaying,setVideoPlaying]=useState(false);
  const [videoOutputWarning,setVideoOutputWarning]=useState('');
  const [overlapNotice,setOverlapNotice]=useState<'pause-music'|'mute-video'|'both'|null>(null);
  const overlapPromptedRef=useRef(false);
  const previousAudioActivityRef=useRef({musicPlaying:false,videoPlaying:false});
  const videoRouteFailureRef=useRef(false);
  const videoAudioSettingsRef=useRef({volume:0.8,muted:false});
  const [samples,setSamples]=useState<Array<{cpu:number;gpu:number;mem:number;rx:number;tx:number}>>([]);
  const mode=settings.usbDisplayMode??'monitor';
  const configuredVideoVolume=Number(settings.usbDisplayVideoVolume);
  videoAudioSettingsRef.current={volume:Number.isFinite(configuredVideoVolume)?Math.max(0,Math.min(1,configuredVideoVolume)):0.8,muted:settings.usbDisplayVideoMuted===true};
  useEffect(()=>{
    let alive=true;
    void window.nexus.getSettings().then(value=>{if(alive&&value)setSettings(value);});
    void window.nexus.getSnapshotResult().then(value=>{if(alive&&value?.snapshot)setSnapshot(value.snapshot);});
    void window.nexus.getWeather().then(value=>{if(alive&&value)setWeather(value);});
    const offSettings=window.nexus.onSettingsUpdated(value=>{if(alive&&value)setSettings(value);});
    const offTelemetry=window.nexus.onTelemetry(value=>{if(alive&&value)setSnapshot(value);});
    const offWeather=window.nexus.onWeather(value=>{if(alive&&value)setWeather(value);});
    const tick=window.setInterval(()=>setNow(new Date()),1000);
    return()=>{alive=false;offSettings();offTelemetry();offWeather();window.clearInterval(tick);};
  },[]);
  useEffect(()=>{
    if(!snapshot)return;
    const networks=snapshot.networks??[]; const rx=networks.filter((item:any)=>item.status==='Up'&&item.isPhysical).reduce((sum:number,item:any)=>sum+(item.rxBytesPerSec??0),0); const tx=networks.filter((item:any)=>item.status==='Up'&&item.isPhysical).reduce((sum:number,item:any)=>sum+(item.txBytesPerSec??0),0);
    setSamples(prev=>[...prev.slice(-59),{cpu:Number(snapshot.cpu?.load)||0,gpu:Number(snapshot.gpus?.[0]?.load)||0,mem:Number(snapshot.memory?.percent)||0,rx:Math.min(100,rx/125000000*100),tx:Math.min(100,tx/125000000*100)}]);
  },[snapshot]);
  useEffect(()=>{
    let alive=true;setMediaSource('');
    if(mode==='static'||mode==='gif'){
      const path=settings.usbDisplayImagePath;
      if(path)void window.nexus.readUsbDisplayImage(path).then(result=>{if(alive&&result?.ok)setMediaSource(result.dataUrl??'');});
    }else if(mode==='video'){
      const path=settings.usbDisplayVideoPath;
      if(path)void window.nexus.getUsbDisplayVideoUrl(path).then(result=>{if(alive&&result?.ok)setMediaSource(result.url??'');});
    }
    return()=>{alive=false;};
  },[mode,settings.usbDisplayImagePath,settings.usbDisplayVideoPath]);
  useEffect(()=>{
    if(mode!=='video'){
      setVideoPlaying(false);setOverlapNotice(null);overlapPromptedRef.current=false;
      previousAudioActivityRef.current={musicPlaying:Boolean(music.state?.isPlaying),videoPlaying:false};
      return;
    }
    const video=videoRef.current as (HTMLVideoElement & {setSinkId?:(deviceId:string)=>Promise<void>;sinkId?:string})|null;
    if(!video||!mediaSource)return;
    let alive=true;
    const requestedDeviceId=String(settings.usbDisplayVideoOutputDeviceId||'default');
    const applyOutputAndStart=async()=>{
      const desired=videoAudioSettingsRef.current;video.volume=desired.volume;
      if(requestedDeviceId!=='default'){videoRouteFailureRef.current=true;video.muted=true;}
      try{
        if(typeof video.setSinkId==='function')await video.setSinkId(requestedDeviceId);
        else if(requestedDeviceId!=='default')throw new Error('当前 Chromium 不支持 HTMLMediaElement.setSinkId');
        if(!alive)return;
        const actualDeviceId=video.sinkId||'default';
        if(requestedDeviceId!=='default'&&actualDeviceId!==requestedDeviceId)throw new Error(`请求 ${requestedDeviceId}，实际 ${actualDeviceId||'default'}`);
        videoRouteFailureRef.current=false;setVideoOutputWarning('');
        const latest=videoAudioSettingsRef.current;video.volume=latest.volume;video.muted=latest.muted;
        if(video.paused)await video.play();
      }catch(error){
        if(!alive)return;
        const detail=error instanceof Error?error.message:String(error);
        if(requestedDeviceId==='default'){
          videoRouteFailureRef.current=false;
          setVideoOutputWarning(`无法重新绑定系统默认输出设备：${detail}。继续尝试使用当前默认输出。`);
          const latest=videoAudioSettingsRef.current;video.volume=latest.volume;video.muted=latest.muted;
          if(video.paused)await video.play().catch(playError=>setVideoOutputWarning(`视频自动播放失败：${playError instanceof Error?playError.message:String(playError)}。请在副屏点击播放。`));
        }else{
          videoRouteFailureRef.current=true;video.muted=true;
          const target=String(settings.usbDisplayVideoOutputDeviceLabel||'所选设备');
          setVideoOutputWarning(`视频音频无法绑定到“${target}”：${detail}。为避免声音误送到其他设备，视频暂时静音；请重新选择输出设备。`);
          if(video.paused)await video.play().catch(playError=>setVideoOutputWarning(`视频自动播放失败：${playError instanceof Error?playError.message:String(playError)}。请在副屏点击播放。`));
        }
      }
    };
    void applyOutputAndStart();
    return()=>{alive=false;};
  },[mode,mediaSource,settings.usbDisplayVideoOutputDeviceId,settings.usbDisplayVideoOutputDeviceLabel]);

  useEffect(()=>{
    if(mode!=='video')return;
    const video=videoRef.current;if(!video)return;
    const latest=videoAudioSettingsRef.current;video.volume=latest.volume;
    if(!videoRouteFailureRef.current)video.muted=latest.muted;
  },[mode,mediaSource,settings.usbDisplayVideoVolume,settings.usbDisplayVideoMuted]);

  const syncVideoAudioFromElement=(video:HTMLVideoElement)=>{
    if(videoRouteFailureRef.current)return;
    const latest=videoAudioSettingsRef.current;
    if(Math.abs(video.volume-latest.volume)>0.01||video.muted!==latest.muted)void window.nexus.saveSettings({usbDisplayVideoVolume:video.volume,usbDisplayVideoMuted:video.muted});
  };

  useEffect(()=>{
    const musicPlaying=music.state?.isPlaying===true;
    const activeVideo=mode==='video'&&videoPlaying;
    const previous=previousAudioActivityRef.current;
    previousAudioActivityRef.current={musicPlaying,videoPlaying:activeVideo};
    if(!(musicPlaying&&activeVideo)){overlapPromptedRef.current=false;setOverlapNotice(null);return;}
    const latest=videoAudioSettingsRef.current;
    if(latest.muted||latest.volume<=0||videoRouteFailureRef.current){setOverlapNotice(null);return;}
    if(!overlapPromptedRef.current){
      if(activeVideo&&!previous.videoPlaying&&musicPlaying)setOverlapNotice('pause-music');
      else if(musicPlaying&&!previous.musicPlaying&&activeVideo)setOverlapNotice('mute-video');
      else setOverlapNotice('both');
      overlapPromptedRef.current=true;
    }
  },[music.state?.isPlaying,videoPlaying,mode,settings.usbDisplayVideoVolume,settings.usbDisplayVideoMuted]);

  useEffect(()=>{if(!overlapNotice)return;const timer=window.setTimeout(()=>setOverlapNotice(null),9000);return()=>window.clearTimeout(timer);},[overlapNotice]);

  const networks=snapshot?.networks??[];
  const rx=networks.filter((item:any)=>item.status==='Up'&&item.isPhysical).reduce((sum:number,item:any)=>sum+(item.rxBytesPerSec??0),0);
  const tx=networks.filter((item:any)=>item.status==='Up'&&item.isPhysical).reduce((sum:number,item:any)=>sum+(item.txBytesPerSec??0),0);
  const cpu=snapshot?.cpu??{};const gpu=snapshot?.gpus?.[0]??{};const memory=snapshot?.memory??{};const disk=snapshot?.disks?.[0]??{};
  const number=(value:any,digits=0)=>value==null||!Number.isFinite(Number(value))?'—':Number(value).toFixed(digits);
  const prettyBytes=(value:number)=>{if(!Number.isFinite(value))return'—';const unit=['B','KB','MB','GB','TB'];let i=0,n=value;while(n>=1024&&i<4){n/=1024;i++;}return `${n.toFixed(i>=2?1:0)} ${unit[i]}`;};
  const pctColor=(v:any)=>Number(v)>=90?'#ff5f6d':Number(v)>=75?'#ffbf5b':'#50e3a4';
  const aqi=getAqiPresentation(weather?.aqi, weather?.aqiStandard);
  const monitor=<div className="usb-output-monitor usb-output-monitor-v2"><div className="usb-monitor-grid"/><header><div><strong>NEXUS<span>MONITOR</span></strong><small>USB SECONDARY DISPLAY · 960 × 540</small></div><div className="usb-monitor-clock">{now.toLocaleTimeString('zh-CN',{hour12:false})}</div></header><section className="usb-monitor-top"><article className="usb-main-metric cpu"><div className="usb-metric-title"><span>CPU</span><i>PROCESSOR</i></div><div className="usb-metric-core"><BigRing value={cpu.load} color={pctColor(cpu.load)} label="LOAD"/></div><div className="usb-metric-readings"><b>{number(cpu.temperature)}<small>°C</small></b><b>{number(cpu.powerW)}<small> W</small></b><span>{cpu.name||'CPU'}</span></div><MiniAreaChart values={samples.map(v=>v.cpu)} color="#52d5a2"/></article><article className="usb-main-metric gpu"><div className="usb-metric-title"><span>GPU</span><i>GRAPHICS</i></div><div className="usb-metric-core"><BigRing value={gpu.load} color={pctColor(gpu.load)} label="LOAD"/></div><div className="usb-metric-readings"><b>{number(gpu.temperature)}<small>°C</small></b><b>{number(gpu.powerW)}<small> W</small></b><span>{gpu.name||'GPU'}</span></div><MiniAreaChart values={samples.map(v=>v.gpu)} color="#62a8ff"/></article></section><section className="usb-monitor-bottom"><article><div className="usb-stat-head"><span>MEMORY</span><b>{number(memory.percent)}%</b></div><div className="usb-bar"><i style={{width:`${Math.max(0,Math.min(100,Number(memory.percent)||0))}%`,background:pctColor(memory.percent)}}/></div><div className="usb-stat-foot"><span>{prettyBytes(memory.usedBytes)}</span><span>{prettyBytes(memory.totalBytes)}</span></div></article><article><div className="usb-stat-head"><span>NETWORK</span><b>↓ {prettyBytes(rx)}/s</b></div><MiniAreaChart values={samples.map(v=>v.rx)} color="#e5b65b" height={42}/><div className="usb-stat-foot"><span>UPLOAD ↑ {prettyBytes(tx)}/s</span><span>{snapshot?.networks?.find((n:any)=>n.isDefaultRoute&&n.status==='Up')?.name||'AUTO'}</span></div></article><article><div className="usb-stat-head"><span>STORAGE</span><b>{number(disk.temperature)}°C</b></div><div className="usb-bar"><i style={{width:`${Math.max(6,Math.min(100,Number(disk.load)||0))}%`,background:'#b26eff'}}/></div><div className="usb-stat-foot"><span>{disk.model||'Primary disk'}</span><span>{number(disk.load)}% ACTIVE</span></div></article></section><footer><span>{cpu.name||'CPU'} · {gpu.name||'GPU'}</span><span>更新 {snapshot?.timestamp?new Date(snapshot.timestamp).toLocaleTimeString('zh-CN',{hour12:false}):'—'}</span></footer></div>;
  const weatherView=<div className="usb-output-weather usb-output-weather-v2"><div className="usb-weather-grid"/><header><div><span>{weather?.location??'LOCAL WEATHER'}</span><small>WEATHER / AIR QUALITY</small></div><div className="usb-weather-time">{now.toLocaleTimeString('zh-CN',{hour12:false})}</div></header><section className="usb-weather-main"><div className="usb-weather-temp">{number(weather?.temperature)}<em>°C</em></div><div className="usb-weather-summary"><strong>{weatherText(weather?.weatherCode)}</strong><span>体感 {number(weather?.apparentTemperature)}° · 湿度 {number(weather?.humidity)}% · 风速 {number(weather?.windSpeed)} km/h</span></div><div className="usb-aqi-badge" style={{borderColor:aqi.color,boxShadow:`0 0 24px ${aqi.color}22`}}><small>{weather?.aqiStandard === 'China-MEP' ? 'CN AQI' : 'US AQI'}</small><strong style={{color:aqi.textColor}}>{aqi.label==='—'?'—':number(weather?.aqi)}</strong><span style={{color:aqi.textColor}}>{aqi.level}</span></div></section><section className="usb-weather-details"><article><b>{number(weather?.pm25)}</b><span>PM2.5 µg/m³</span></article><article><b>{number(weather?.pm10)}</b><span>PM10 µg/m³</span></article><article><b>{number(weather?.todayMaxTemperature)}° / {number(weather?.todayMinTemperature)}°</b><span>今日最高 / 最低</span></article><article><b>{number(weather?.precipitationProbability)}%</b><span>降水概率</span></article></section><footer><span>{now.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}</span><span>数据源 {weather?.source||'—'}</span></footer></div>;
  const portraitMedia=settings.usbDisplayMediaOrientation==='portrait';
  return <main className="usb-output-root">{mode==='monitor'?monitor:null}{(mode==='static'||mode==='gif')&&(mediaSource?<img className={`usb-output-media ${settings.usbDisplayMediaFit==='contain'?'contain':'cover'} ${portraitMedia?'portrait':''}`} src={mediaSource}/>:<div className="usb-output-empty">{mode==='gif'?'请选择 GIF 壁纸':'请选择静态壁纸'}</div>)}{mode==='video'&&(mediaSource?<video ref={videoRef} className={`usb-output-video ${portraitMedia?'portrait':''}`} src={mediaSource} loop controls onPlay={()=>setVideoPlaying(true)} onPause={()=>setVideoPlaying(false)} onEnded={()=>setVideoPlaying(false)} onError={()=>{setVideoPlaying(false);setVideoOutputWarning('视频无法播放；请检查文件是否完整以及编码是否受 Chromium 支持。');}} onVolumeChange={event=>syncVideoAudioFromElement(event.currentTarget)}/>:<div className="usb-output-empty">请选择本地视频</div>)}{mode==='video'&&videoOutputWarning&&<div className="usb-video-output-warning" role="status"><b>视频音频状态</b><span>{videoOutputWarning}</span></div>}
    {mode==='video'&&overlapNotice&&<div className="usb-video-overlap-notice" role="status">
      <div className="usb-video-overlap-copy"><b>音源同时播放</b><span>{overlapNotice==='pause-music'?'音乐正在播放。要暂停音乐，还是让视频与音乐继续同时播放？':overlapNotice==='mute-video'?'视频正在播放。要静音视频原声，还是保留两路声音？':'视频与音乐均在播放。你可以选择暂停其中一路，也可以不做操作，让两路声音继续播放。'}</span></div>
      <div className="usb-video-overlap-actions">
        {(overlapNotice==='pause-music'||overlapNotice==='both')&&<button type="button" onClick={()=>{music.command({type:'pause'});setOverlapNotice(null);}}><Pause size={14}/>暂停音乐</button>}
        {(overlapNotice==='mute-video'||overlapNotice==='both')&&<button type="button" onClick={()=>{const video=videoRef.current;if(video)video.muted=true;void window.nexus.saveSettings({usbDisplayVideoMuted:true});setOverlapNotice(null);}}><VolumeX size={14}/>静音视频</button>}
        <button type="button" className="primary" onClick={()=>setOverlapNotice(null)}>{overlapNotice==='mute-video'?'保留两路声音':'继续同时播放'}</button>
      </div>
    </div>}
    {mode==='weather-clock'?weatherView:null}{mode!=='video'&&<div className="usb-output-music"><MusicMiniPlayer state={music.state} onCommand={music.command}/></div>}</main>;
}

export default function App(){
  const isUsbDisplay=new URLSearchParams(window.location.search).get('usb-display')==='1';
  return isUsbDisplay?<UsbDisplayOutput/>:<MainApp/>;
}

function ThemePage({settings,updateSettings,notify}:any){
  const thresholds = settings.thresholds ?? defaultSettings.thresholds;
  const themeOptions:[ThemeId,string,string,string][]=[['obsidian','曜石科技','Obsidian','深色玻璃、青蓝光效'],['paper','白纸工程','Paper / Engineering','纯白背景、密集技术文字'],['titanium','钛金属','Titanium','石墨灰、银色与克制金属质感'],['portrait','私人写真','Portrait / Personal','导入自己的写真作为主题背景']];
  const [dragId,setDragId]=useState<string|null>(null);
  const moveMetric=(id:string,target:string)=>{const region=(value:string)=>['cpu','gpu'].includes(value)?'primary':['memory','network','weather'].includes(value)?'secondary':'lower';if(region(id)!==region(target))return;const arr=[...settings.metricOrder];const a=arr.indexOf(id),b=arr.indexOf(target);if(a<0||b<0)return;arr.splice(a,1);arr.splice(b,0,id);updateSettings({metricOrder:arr});};
  const bg=async()=>{const data=await window.nexus.chooseBackground();if(data){updateSettings({backgroundDataUrl:data,theme:'portrait'});notify('背景图片已载入，可调整透明效果');}};
  return <><PageTitle kicker="PERSONALIZATION / 04" title="主题工作室" subtitle="主题与布局分离。颜色、数据模块、顺序和背景可以独立定制。" action={<button className="btn-primary" onClick={()=>void window.nexus.saveSettings(settings).then(()=>notify('主题配置已保存'))}><Check size={15}/> 保存主题</button>}/>
    <section className="theme-grid">{themeOptions.map(([id,name,en,desc])=><button key={id} className={`theme-option ${settings.theme===id?'chosen':''} theme-swatch-${id}`} onClick={()=>updateSettings({theme:id})}><div className="theme-swatch"><div className="swatch-bar"/><div className="swatch-cards"><i/><i/><i/></div><div className="swatch-line"/></div><div className="theme-option-copy"><div><b>{name}</b><span>{en}</span></div><small>{desc}</small></div>{settings.theme===id&&<span className="theme-check"><Check size={15}/></span>}</button>)}</section>
    <div className="theme-editor-grid"><section className="panel editor-panel"><div className="panel-heading"><div><span className="card-kicker">APPEARANCE CONTROLS</span><h3>外观参数</h3></div><Palette size={18}/></div><label className="field-label">强调色</label><div className="accent-row"><input type="color" value={settings.accent} onChange={e=>updateSettings({accent:e.target.value})}/><code>{settings.accent.toUpperCase()}</code><div className="accent-presets">{['#70e1f5','#8d7cff','#69d5a9','#d4a46b','#f17b92','#d9e1ed'].map(c=><button key={c} style={{background:c}} onClick={()=>updateSettings({accent:c})}/>)}</div></div><label className="field-label">窗口透明度 <b>{settings.opacity}%</b></label><input className="range" type="range" min="65" max="100" value={settings.opacity} onChange={e=>updateSettings({opacity:Number(e.target.value)})}/><label className="field-label">信息密度</label><div className="segmented"><button className={!settings.compactMode?'selected':''} onClick={()=>updateSettings({compactMode:false})}>舒展</button><button className={settings.compactMode?'selected':''} onClick={()=>updateSettings({compactMode:true})}>高密度</button></div><div className="field-spacer"/><button className="btn-secondary full" onClick={bg}><ImagePlus size={15}/> 导入本地背景照片</button>{settings.backgroundDataUrl&&<button className="btn-quiet full" onClick={()=>updateSettings({backgroundDataUrl:null})}><X size={14}/> 移除自定义背景</button>}<p className="panel-note">写真背景仅保存在本机设置中，不上传云端。为保证文字可读，背景会叠加半透明信息层。</p></section>
      <section className="panel layout-editor"><div className="panel-heading"><div><span className="card-kicker">DASHBOARD COMPOSITION</span><h3>监控模块与排序</h3></div><GripVertical size={18}/></div><p className="panel-note">拖动模块调整同一区域内的显示顺序，勾选控制总览页可见性。CPU/GPU 位于主监控区，其余指标位于辅助区。</p>{settings.metricOrder.map((id:string,index:number)=><div className="layout-row" key={id} draggable onDragStart={()=>setDragId(id)} onDragOver={e=>e.preventDefault()} onDrop={()=>{if(dragId)moveMetric(dragId,id);setDragId(null)}} onDragEnd={()=>setDragId(null)}><GripVertical size={15}/><span className="layout-index">0{index+1}</span><b>{metricLabels[id]??id}</b><span className="layout-type">{id.toUpperCase()}</span><label className="switch"><input type="checkbox" checked={settings.visibleMetrics.includes(id)} onChange={e=>updateSettings({visibleMetrics:e.target.checked?[...settings.visibleMetrics,id]:settings.visibleMetrics.filter((x:string)=>x!==id)})}/><i/></label></div>)}</section></div>
    <section className="panel threshold-panel"><div className="panel-heading"><div><span className="card-kicker">ALERT THRESHOLDS</span><h3>负载与温度预警阈值</h3></div><Activity size={18}/></div><p className="panel-note">总览页的 CPU/GPU 环形仪表和温度数值会按阈值自动变色：正常色 → 橙色 → 红色。</p><div className="threshold-grid">{([['loadWarning','负载警告','%'],['loadCritical','负载严重','%'],['tempWarning','温度警告','°C'],['tempCritical','温度严重','°C']] as const).map(([key,label,unit])=><label className="threshold-field" key={key}><span>{label}</span><div><input className="text-input" type="number" min="0" max="120" value={thresholds[key]} onChange={e=>updateSettings({thresholds:{...thresholds,[key]:Math.max(0,Math.min(120,Number(e.target.value)))}})}/><small>{unit}</small></div></label>)}</div></section>
    <section className="panel theme-preview-panel"><div className="panel-heading"><div><span className="card-kicker">LIVE PREVIEW</span><h3>主题效果预览</h3></div><Sparkles size={18}/></div><div className={`theme-live-preview preview-${settings.theme}`} style={settings.backgroundDataUrl&&settings.theme==='portrait'?{backgroundImage:`linear-gradient(90deg,rgba(9,15,24,.92),rgba(9,15,24,.50)),url(${settings.backgroundDataUrl})`}:undefined}><div className="preview-copy"><small>NEXUS / HARDWARE TELEMETRY</small><strong>System performance</strong><span>CPU · GPU · MEMORY · STORAGE · NETWORK</span></div><div className="preview-badges"><b>CPU —</b><b>MEM —</b><b>GPU —</b></div></div></section>
  </>;
}

function ShortcutsPage({settings,updateSettings,notify}:any){
  const [title,setTitle]=useState('');const [target,setTarget]=useState('');const [kind,setKind]=useState<'url'|'file'|'folder'|'app'>('url');
  const add=()=>{if(!title.trim()||!target.trim()){notify('请填写名称和目标路径');return;}const item={id:crypto.randomUUID(),title:title.trim(),target:target.trim(),kind};updateSettings({shortcuts:[...settings.shortcuts,item]});setTitle('');setTarget('');notify('快捷入口已添加');};
  const open=(item:any)=>item.kind==='url'?void window.nexus.openUrl(item.target):void window.nexus.openPath(item.target);
  return <><PageTitle kicker="QUICK ACCESS / 05" title="快捷入口" subtitle="把常用网站、文件夹、工具和程序放在监控面板里。"/><div className="shortcut-layout"><section className="panel shortcut-add"><div className="panel-heading"><div><span className="card-kicker">CREATE SHORTCUT</span><h3>添加快捷方式</h3></div><Plus size={18}/></div><label className="field-label">显示名称</label><input className="text-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：路由器后台、下载目录"/><label className="field-label">类型</label><select className="select-input" value={kind} onChange={e=>setKind(e.target.value as any)}><option value="url">网站 URL</option><option value="folder">文件夹路径</option><option value="file">文件路径</option><option value="app">程序路径</option></select><label className="field-label">网址或本地路径</label><input className="text-input" value={target} onChange={e=>setTarget(e.target.value)} placeholder={kind==='url'?'https://example.com':'D:\\Tools\\App.exe'}/><button className="btn-primary full" onClick={add}><Plus size={15}/> 添加入口</button></section><section className="panel shortcut-list"><div className="panel-heading"><div><span className="card-kicker">YOUR SHORTCUTS</span><h3>已保存的入口</h3></div><span className="count-pill">{settings.shortcuts.length} ITEMS</span></div>{settings.shortcuts.length===0?<div className="empty-state"><Link2 size={26}/><b>还没有快捷入口</b><span>添加网站、程序、文件或文件夹后，可从这里一键打开。</span></div>:settings.shortcuts.map((item:any)=><div className="shortcut-row" key={item.id}><div className="shortcut-icon">{item.kind==='url'?<ExternalLink size={17}/>:item.kind==='folder'?<Folder size={17}/>:<Laptop size={17}/>}</div><div className="shortcut-meta"><b>{item.title}</b><span>{item.target}</span></div><button className="icon-button" onClick={()=>open(item)}><ExternalLink size={15}/></button><button className="icon-button danger-quiet" onClick={()=>updateSettings({shortcuts:settings.shortcuts.filter((x:any)=>x.id!==item.id)})}><X size={15}/></button></div>)}</section></div></>;
}

function PluginsPage({notify}:any){
  const [plugins,setPlugins]=useState<any[]>([]);const [busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>{setPlugins(await window.nexus.listPlugins()??[])},[]);
  useEffect(()=>{void refresh()},[refresh]);
  const importOne=async()=>{setBusy(true);const result=await window.nexus.importPlugin();setBusy(false);if(result?.ok){setPlugins(result.plugins??[]);notify('插件清单已导入');}else if(result?.message)notify('导入失败：'+result.message);};
  const toggle=async(p:any)=>setPlugins(await window.nexus.setPluginEnabled({id:p.id,enabled:!p.enabled})??[]);
  return <><PageTitle kicker="EXTENSIONS / 07" title="插件管理" subtitle="通过独立插件清单登记扩展。插件运行权限与主界面隔离，避免第三方脚本直接访问系统。" action={<button className="btn-primary" onClick={importOne} disabled={busy}><Plus size={15}/>{busy?'导入中…':'导入插件清单'}</button>}/>
    <div className="plugin-intro panel"><div className="plugin-intro-icon"><Puzzle size={22}/></div><div><b>Manifest-based Extension Host</b><span>插件目录位于用户配置目录下的 plugins。当前版本实现清单导入、识别和启停状态管理；可执行插件沙箱与第三方硬件 Provider SDK 作为下一阶段扩展，不会静默执行任意脚本。</span></div></div>
    <section className="panel plugin-list"><div className="panel-heading"><div><span className="card-kicker">LOCAL EXTENSIONS</span><h3>已安装插件</h3></div><span className="count-pill">{plugins.length} MANIFESTS</span></div>{plugins.length===0?<div className="empty-state"><Puzzle size={25}/><b>尚未安装扩展</b><span>选择一个符合 NexusMonitor 插件清单格式的 plugin.json 文件导入。</span></div>:plugins.map((p:any)=><div className="plugin-row" key={p.id}><div className="plugin-icon"><Puzzle size={18}/></div><div className="plugin-copy"><b>{p.name} <small>v{p.version}</small></b><span>{p.description??p.id}</span><code>{p.id} · {p.author??'Unknown author'}</code></div><label className="switch"><input type="checkbox" checked={p.enabled} onChange={()=>void toggle(p)}/><i/></label></div>)}</section>
    <section className="panel"><div className="panel-heading"><div><span className="card-kicker">PLUGIN CONTRACT</span><h3>扩展接口约定</h3></div><ShieldCheck size={18}/></div><div className="plugin-contract"><div><b>Sensor Provider</b><span>向硬件服务提交受控的 JSON 传感器数据。</span></div><div><b>Dashboard Widget</b><span>注册只读指标卡片与显示元数据。</span></div><div><b>Theme Pack</b><span>提供 CSS token、背景与预设布局。</span></div><div><b>Output Adapter</b><span>向图灵屏及其他显示设备输出页面数据。</span></div></div></section>
  </>;
}

function SettingsPage({settings,updateSettings,notify}:any){
  const weatherSource = settings.weatherSource ?? 'open-meteo';
  const weatherSourceNote = weatherSource === 'open-meteo'
    ? 'Open-Meteo 无需密钥；天气预报与空气质量独立获取。'
    : weatherSource === 'qweather'
      ? '新版 QWeather V1：本机 Ed25519 私钥自动签发 JWT；当前天气、240 小时逐小时、7 天逐日和实时空气质量。'
      : weatherSource === 'weathercn'
        ? '华风爱科标准 API：实况、24 小时逐小时、10 天逐日和中国国标 AQI。标准测试 Key 每日 500 次、5 QPS；Location Key 缓存 24 小时以控制调用量。'
        : weatherSource === 'caiyun'
          ? '彩云天气 V2.6：App Key + App Secret 签名认证；综合接口一次获取实况、小时/逐日预报和空气质量。'
          : weatherSource === 'weatherapi'
            ? '需要支持至少 4 天预报的套餐，才能显示“今天以外的未来 3 天”。PM2.5 等污染物可用，但不把其 1–6 级空气质量类别冒充数值 AQI。'
            : '需要开通 OpenWeather One Call 3.0 权限。空气污染接口提供污染物浓度；其 AQI 是 1–5 级别，不作为 0–500 数值 AQI 显示。';
  const [weatherApiKey,setWeatherApiKey] = useState('');
  const [weatherKeyConfigured,setWeatherKeyConfigured] = useState(Boolean(settings.weatherApiKeyConfigured?.[weatherSource]));
  const [weatherApiSecret,setWeatherApiSecret] = useState('');
  const [weatherSecretConfigured,setWeatherSecretConfigured] = useState(false);
  const [qweatherConfig,setQweatherConfig] = useState({
    developerId: String(settings.qweatherConfig?.developerId ?? ''),
    projectId: String(settings.qweatherConfig?.projectId ?? ''),
    credentialId: String(settings.qweatherConfig?.credentialId ?? ''),
    apiHost: String(settings.qweatherConfig?.apiHost ?? ''),
  });
  const [qweatherSetup,setQweatherSetup] = useState({configured:false,hasPrivateKey:false,publicKey:'',fingerprint:''});
  const [weatherBusy,setWeatherBusy] = useState(false);
  useEffect(() => {
    setWeatherApiKey('');
    setWeatherApiSecret('');
    void window.nexus.getWeatherKeyStatus(weatherSource).then(result => setWeatherKeyConfigured(Boolean(result?.configured))).catch(() => setWeatherKeyConfigured(false));
    if (weatherSource === 'caiyun') {
      void window.nexus.getWeatherApiSecretStatus('caiyun').then(result => setWeatherSecretConfigured(Boolean(result?.configured))).catch(() => setWeatherSecretConfigured(false));
    } else setWeatherSecretConfigured(false);
    if (weatherSource === 'qweather') {
      void window.nexus.getQWeatherStatus().then(result => {
        setQweatherSetup({configured:Boolean(result?.configured),hasPrivateKey:Boolean(result?.hasPrivateKey),publicKey:result?.publicKey ?? '',fingerprint:result?.fingerprint ?? ''});
        setQweatherConfig(result?.config ?? {developerId:'',projectId:'',credentialId:'',apiHost:''});
      }).catch(() => setQweatherSetup({configured:false,hasPrivateKey:false,publicKey:'',fingerprint:''}));
    }
  }, [weatherSource]);
  const saveWeatherCredentials = async () => {
    if (weatherSource === 'caiyun') {
      if (weatherApiKey.trim()) {
        const keyResult = await window.nexus.saveWeatherApiKey('caiyun', weatherApiKey);
        if (!keyResult?.ok) { notify('App Key 保存失败：' + (keyResult?.message ?? '未知错误')); return; }
        setWeatherKeyConfigured(Boolean(keyResult.configured));
        setWeatherApiKey('');
      }
      if (weatherApiSecret.trim()) {
        const secretResult = await window.nexus.saveWeatherApiSecret('caiyun', weatherApiSecret);
        if (!secretResult?.ok) { notify('App Secret 保存失败：' + (secretResult?.message ?? '未知错误')); return; }
        setWeatherSecretConfigured(Boolean(secretResult.configured));
        setWeatherApiSecret('');
      }
      notify('彩云凭据已在本机加密保存');
      return;
    }
    const result = await window.nexus.saveWeatherApiKey(weatherSource, weatherApiKey);
    if (result?.ok) {
      setWeatherKeyConfigured(Boolean(result.configured));
      setWeatherApiKey('');
      notify('天气 API Key 已加密保存');
    } else notify('保存密钥失败：' + (result?.message ?? '未知错误'));
  };
  const generateQweatherKey = async () => {
    setWeatherBusy(true);
    try {
      const result = await window.nexus.generateQWeatherKeyPair();
      if (result?.ok) {
        setQweatherSetup(current => ({...current,hasPrivateKey:true,publicKey:result.publicKey ?? '',fingerprint:result.fingerprint ?? ''}));
        notify('Ed25519 密钥对已在本机生成，私钥已加密保存');
      } else notify('密钥生成失败：' + (result?.message ?? '未知错误'));
    } catch (error) { notify('密钥生成失败：' + String(error)); }
    finally { setWeatherBusy(false); }
  };
  const saveQweather = async () => {
    setWeatherBusy(true);
    try {
      const result = await window.nexus.saveQWeatherConfig(qweatherConfig);
      if (result?.ok) {
        setQweatherSetup(current => ({...current,configured:Boolean(result.configured)}));
        setWeatherKeyConfigured(Boolean(result.configured));
        notify('和风天气 JWT 配置已保存');
      } else notify('配置未保存：' + (result?.message ?? '未知错误'));
    } catch (error) { notify('配置保存失败：' + String(error)); }
    finally { setWeatherBusy(false); }
  };
  const testWeatherProvider = async () => {
    setWeatherBusy(true);
    try {
      const result = await window.nexus.testWeather();
      notify(result?.ok ? '天气 API 连接成功：' + (result.source ?? '') : '天气 API 测试失败：' + (result?.message ?? '请检查凭据与服务商权限'));
    } catch (error) { notify('天气 API 测试失败：' + String(error)); }
    finally { setWeatherBusy(false); }
  };
  const widgetOptions = [
    ['cpu','CPU 处理器'],['gpu','GPU 显卡'],['memory','物理内存'],
    ['storage','磁盘读写'],['network','网络上下行'],['power','智能功耗'],['weather','天气摘要'],['sensors','自选传感器'],
  ];
  const widgetVisible: string[] = settings.widgetVisibleMetrics ?? defaultSettings.widgetVisibleMetrics ?? [];
  const toggleWidgetMetric = (id: string) => updateSettings({widgetVisibleMetrics: widgetVisible.includes(id) ? widgetVisible.filter((item: string) => item !== id) : [...widgetVisible, id]});
  return <>
    <PageTitle kicker="PREFERENCES / 06" title="系统设置" subtitle="刷新、窗口行为与本机数据源设置。"/>
    <div className="settings-grid">
      <section className="panel settings-card">
        <div className="panel-heading"><div><span className="card-kicker">WINDOW BEHAVIOR</span><h3>窗口行为</h3></div><MonitorCog size={18}/></div>
        <div className="setting-row"><div><b>悬浮窗始终置顶</b><small>独立控制 HUD；不影响主界面窗口层级</small></div><label className="switch"><input type="checkbox" checked={settings.widgetAlwaysOnTop !== false} onChange={e=>{updateSettings({widgetAlwaysOnTop:e.target.checked});void window.nexus.setWidgetAlwaysOnTop(e.target.checked)}}/><i/></label></div>
        <div className="setting-row"><div><b>固定悬浮窗位置</b><small>开启后禁止拖动，展开、收起与菜单仍可使用</small></div><label className="switch"><input type="checkbox" checked={Boolean(settings.widgetPinned)} onChange={e=>updateSettings({widgetPinned:e.target.checked})}/><i/></label></div>
        <div className="setting-row"><div><b>靠边自动隐藏</b><small>仅在吸附到屏幕边缘后生效，保留 10px 感应条</small></div><label className="switch"><input type="checkbox" checked={Boolean(settings.widgetAutoHide)} onChange={e=>updateSettings({widgetAutoHide:e.target.checked})}/><i/></label></div>
        <div className="setting-row"><div><b>全屏时智能让位</b><small>检测 HUD 所在显示器的全屏窗口，退出后恢复置顶</small></div><label className="switch"><input type="checkbox" checked={settings.widgetSmartFullscreen !== false} onChange={e=>updateSettings({widgetSmartFullscreen:e.target.checked})}/><i/></label></div>
        <div className="setting-row"><div><b>横向 / 纵向导航</b><small>桌面悬浮条的排列方向</small></div><div className="segmented compact"><button className={settings.orientation==='horizontal'?'selected':''} onClick={()=>updateSettings({orientation:'horizontal'})}>横向</button><button className={settings.orientation==='vertical'?'selected':''} onClick={()=>updateSettings({orientation:'vertical'})}>纵向</button></div></div>
        <div className="setting-row"><div><b>启动后最小化到托盘</b><small>关闭主窗口时保持后台监控</small></div><label className="switch"><input type="checkbox" checked={Boolean((settings as any).minimizeToTray)} onChange={e=>updateSettings({minimizeToTray:e.target.checked} as any)}/><i/></label></div>
        <div className="setting-row"><div><b>Windows 登录时启动</b><small>随 Windows 登录启动 NexusMonitor</small></div><label className="switch"><input type="checkbox" checked={Boolean((settings as any).launchAtLogin)} onChange={e=>{updateSettings({launchAtLogin:e.target.checked} as any);void window.nexus.setStartup(e.target.checked)}}/><i/></label></div>
      </section>
      <section className="panel settings-card">
        <div className="panel-heading"><div><span className="card-kicker">DATA COLLECTION</span><h3>采样策略</h3></div><Activity size={18}/></div>
        <label className="field-label">硬件刷新周期 <b>{settings.refreshMs} ms</b></label><div className="segmented"><button className={settings.refreshMs===750?'selected':''} onClick={()=>updateSettings({refreshMs:750})}>750 ms</button><button className={settings.refreshMs===1000?'selected':''} onClick={()=>updateSettings({refreshMs:1000})}>1 秒</button><button className={settings.refreshMs===2000?'selected':''} onClick={()=>updateSettings({refreshMs:2000})}>2 秒</button><button className={settings.refreshMs===3000?'selected':''} onClick={()=>updateSettings({refreshMs:3000})}>3 秒</button></div>
        <label className="field-label">天气区域</label><div className="segmented"><button className={settings.weatherLocation==='suzhou'?'selected':''} onClick={()=>updateSettings({weatherLocation:'suzhou'})}>苏州市区</button><button className={settings.weatherLocation==='wujiang'?'selected':''} onClick={()=>updateSettings({weatherLocation:'wujiang'})}>吴江区</button></div>
        <label className="field-label">天气数据来源</label>
        <select className="select-input" value={weatherSource} onChange={e=>updateSettings({weatherSource:e.target.value as AppSettings['weatherSource']})}>
          <option value="open-meteo">Open-Meteo（免费免密）</option>
          <option value="qweather">和风天气 QWeather V1（JWT）</option>
          <option value="weathercn">华风爱科 WeatherCN（API Key）</option>
          <option value="caiyun">彩云天气 V2.6（App Key + Secret）</option>
          <option value="weatherapi">WeatherAPI（需 API Key / 4 天预报套餐）</option>
          <option value="openweather">OpenWeather（需 One Call 3.0 权限）</option>
        </select>
        {['weathercn','weatherapi','openweather'].includes(weatherSource) && <div className="weather-api-key-panel">
          <div className="weather-key-status"><span>{weatherKeyConfigured ? '已保存加密密钥' : '尚未配置 API Key'}</span><small>仅保存在本机 Windows 安全存储中</small></div>
          <input className="text-input" type="password" autoComplete="off" value={weatherApiKey} onChange={e=>setWeatherApiKey(e.target.value)} placeholder={weatherKeyConfigured ? '输入新 Key 可替换' : '粘贴该服务提供的 API Key'} />
          <div className="setting-actions"><button className="btn-secondary" disabled={!weatherApiKey.trim()} onClick={()=>void saveWeatherCredentials()}>保存 API Key</button>{weatherKeyConfigured&&<button className="btn-quiet" onClick={()=>{setWeatherApiKey('');void window.nexus.saveWeatherApiKey(weatherSource,'').then(result=>{setWeatherKeyConfigured(false);notify(result?.ok?'API Key 已清除':'清除失败')})}}>清除密钥</button>}</div>
        </div>}
        {weatherSource === 'caiyun' && <div className="weather-api-key-panel">
          <div className="weather-key-status"><span>{weatherKeyConfigured && weatherSecretConfigured ? 'App Key / Secret 均已加密保存' : '需要一组 App Key + App Secret'}</span><small>彩云 V2.6 签名认证；两项只保存在本机 Windows 安全存储</small></div>
          <label className="field-label">App Key</label>
          <input className="text-input" type="password" autoComplete="off" value={weatherApiKey} onChange={e=>setWeatherApiKey(e.target.value)} placeholder={weatherKeyConfigured ? '留空保留现有 App Key' : '粘贴彩云 App Key'} />
          <label className="field-label">App Secret</label>
          <input className="text-input" type="password" autoComplete="off" value={weatherApiSecret} onChange={e=>setWeatherApiSecret(e.target.value)} placeholder={weatherSecretConfigured ? '留空保留现有 App Secret' : '粘贴彩云 App Secret'} />
          <div className="setting-actions"><button className="btn-secondary" disabled={!weatherApiKey.trim() && !weatherApiSecret.trim()} onClick={()=>void saveWeatherCredentials()}>加密保存彩云凭据</button></div>
        </div>}
        {weatherSource === 'qweather' && <div className="weather-api-key-panel">
          <div className="weather-key-status"><span>{qweatherSetup.configured ? 'JWT 已配置' : qweatherSetup.hasPrivateKey ? '本机密钥已生成，等待控制台登记 / 配置' : '尚未生成本机密钥'}</span><small>私钥仅留在本机并由 Windows 安全存储加密；只将公钥上传至和风天气</small></div>
          <div className="setting-actions"><button className="btn-secondary" disabled={weatherBusy || qweatherSetup.hasPrivateKey} onClick={()=>void generateQweatherKey()}>{qweatherSetup.hasPrivateKey ? '本机 Ed25519 密钥已生成' : '① 本机生成 Ed25519 密钥'}</button><button className="btn-quiet" disabled={!qweatherSetup.publicKey} onClick={()=>void window.nexus.copyText(qweatherSetup.publicKey).then(()=>notify('公钥已复制'))}>复制公钥</button></div>
          <textarea className="text-input" rows={4} readOnly value={qweatherSetup.publicKey} placeholder="先生成密钥；复制完整 PUBLIC KEY 内容到和风天气控制台的 JWT 凭据设置。" />
          {qweatherSetup.fingerprint && <small className="setting-note">公钥 SHA-256：{qweatherSetup.fingerprint}</small>}
          <label className="field-label">Developer ID（iss）</label>
          <input className="text-input" autoComplete="off" value={qweatherConfig.developerId} onChange={e=>setQweatherConfig(current=>({...current,developerId:e.target.value}))} placeholder="Q 开头的 10 位 Developer ID" />
          <label className="field-label">Project ID（sub）</label>
          <input className="text-input" autoComplete="off" value={qweatherConfig.projectId} onChange={e=>setQweatherConfig(current=>({...current,projectId:e.target.value}))} placeholder="控制台项目 ID" />
          <label className="field-label">Credential ID（kid）</label>
          <input className="text-input" autoComplete="off" value={qweatherConfig.credentialId} onChange={e=>setQweatherConfig(current=>({...current,credentialId:e.target.value}))} placeholder="上传公钥后由控制台生成的凭据 ID" />
          <label className="field-label">API Host</label>
          <input className="text-input" autoComplete="off" value={qweatherConfig.apiHost} onChange={e=>setQweatherConfig(current=>({...current,apiHost:e.target.value}))} placeholder="控制台分配的 *.qweatherapi.com 域名" />
          <div className="setting-actions"><button className="btn-secondary" disabled={weatherBusy || !qweatherSetup.hasPrivateKey} onClick={()=>void saveQweather()}>保存 JWT 配置</button><button className="btn-quiet" disabled={weatherBusy || !qweatherSetup.configured} onClick={()=>void testWeatherProvider()}>测试连接</button></div>
          <small className="setting-note">控制台步骤：项目管理 → 添加凭据 → JSON Web Token → 粘贴公钥。保存后复制 Credential ID；Developer ID 和 API Host 在控制台设置页查看。</small>
        </div>}
        {['weathercn','caiyun','weatherapi','openweather'].includes(weatherSource) && <div className="setting-actions"><button className="btn-quiet" disabled={weatherBusy || !weatherKeyConfigured || (weatherSource === 'caiyun' && !weatherSecretConfigured)} onClick={()=>void testWeatherProvider()}>测试连接</button></div>}
        <div className="setting-note"><CloudSun size={15}/><span>{weatherSourceNote} {['weathercn','weatherapi','openweather','caiyun'].includes(weatherSource) && '凭据使用 Electron safeStorage 加密保存，不写入明文设置文件。'}天气约每 15 分钟更新。</span></div>
      </section>
    </div>
    <section className="panel widget-visibility-panel">
      <div className="panel-heading"><div><span className="card-kicker">FLOATING HUD / CONTENT</span><h3>悬浮窗显示项目</h3></div><SlidersHorizontal size={18}/></div>
      <p className="panel-note">每项独立开关。这里控制悬浮窗窄条及展开卡片中的模块；主界面总览的显示项目保持独立设置。单个底层传感器可在“硬件与网络”页面收藏。</p>
      <div className="widget-visibility-grid">{widgetOptions.map(([id,label])=><label className="widget-visibility-option" key={id}><input type="checkbox" checked={widgetVisible.includes(id)} onChange={()=>toggleWidgetMetric(id)}/><span>{label}</span></label>)}</div>
    </section>
    <section className="panel about-panel"><div className="about-emblem">N</div><div><b>NexusMonitor 2.2.17</b><span>Electron + React UI · .NET 10 Hardware Service</span><small>本机优先，不需要账户；硬件数据通过 127.0.0.1 本地接口传递。</small></div><span className="count-pill">DEVELOPMENT BUILD</span></section>
  </>;
}
