import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  DeerRecord,
  HouseInfo,
  DeviceInfo,
  AlarmItem,
  CameraPoint,
  QuadVideoConfig,
  PassageTimeConfig,
  PassageReadRecord,
  BaseStationZone,
} from '../../types/deer';
import { computePassageStats } from '../../utils/passageStats';
import { AMapContainer, DeviceSubLayer } from './AMapContainer';
import {
  detectLowSpecEnvironment,
  PerformanceReport,
  SceneQualityMode,
} from './DeerFarm3DScene';
import { CameraStreamModal } from './CameraStreamModal';
import {
  LayoutGrid,
  Eye,
  EyeOff,
  AlertCircle,
  TrendingUp,
  Cpu,
  Video,
  Settings,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Building2,
  PieChart,
  Radar,
  CheckCircle2,
  HardDrive,
  Database,
  Wifi,
  WifiOff,
  ShieldCheck,
  MapPin,
  ArrowRightLeft,
  Sunrise,
  Sunset,
  CloudSun,
  Droplets,
  LogOut,
  ChevronDown,
  Shield,
  Gauge,
  X,
} from 'lucide-react';

export interface CockpitUserInfo {
  name: string;
  role: string;
  avatarText: string;
  account: string;
  department: string;
}

interface CockpitDashboardProps {
  deers: DeerRecord[];
  houses: HouseInfo[];
  devices: DeviceInfo[];
  alarms: AlarmItem[];
  cameras: CameraPoint[];
  quadConfig: QuadVideoConfig;
  passageConfig: PassageTimeConfig;
  passageLogs: PassageReadRecord[];
  baseStations: BaseStationZone[];
  onSelectDeer: (deer: DeerRecord | null) => void;
  selectedDeer: DeerRecord | null;
  onUpdateQuadConfig: (next: QuadVideoConfig) => void;
  onSimulatePassageRead?: (period: 'morning' | 'evening', duplicate?: boolean) => void;
  onRefreshHourlyStations?: () => void;
  isDaytimeGrazing?: boolean;
  onToggleGrazingScenario?: () => void;
  onNavigateToManagement: (menuKey: string) => void;
  onNavigateToMobilePda?: () => void;
  onResolveAlarm: (alarmId: string) => void;
  onOpenAlarmQuickModal?: () => void;
  currentUser?: CockpitUserInfo;
  onLogout?: () => void;
}

const DEFAULT_USER: CockpitUserInfo = {
  name: '张工',
  role: '驻场畜牧主管',
  avatarText: '张',
  account: 'zhanggong@tingchun.cn',
  department: '南平庭春鹿业示范基地',
};

/**
 * 晴空琉璃玻璃数据卡片：弹性占满网格行轨，内边距与标题字号随视口全流式缩放
 */
const CockpitCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  rightExtra?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  isLowQuality?: boolean;
  children: React.ReactNode;
}> = ({
  title,
  icon,
  rightExtra,
  className = '',
  bodyClassName = 'justify-center',
  isLowQuality = false,
  children,
}) => (
  <section
    className={`relative h-full min-h-0 flex flex-col overflow-hidden rounded-2xl transition-all duration-300 ${
      isLowQuality ? 'cockpit-glass-low' : 'cockpit-glass'
    } ${className}`}
    style={{
      padding: 'var(--card-py) var(--card-px)',
    }}
  >
    {/* 顶部极细腻天光流光线 */}
    <span className="pointer-events-none absolute top-0 left-6 right-6 h-px bg-gradient-to-r from-transparent via-sky-200/55 to-transparent" />

    <header
      className="flex items-center justify-between gap-2 border-b border-white/10 shrink-0"
      style={{
        paddingBottom: 'var(--card-head-pb)',
        marginBottom: 'var(--card-head-mb)',
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="w-[clamp(18px,1.2vw,22px)] h-[clamp(18px,1.2vw,22px)] rounded-lg bg-gradient-to-br from-sky-400/25 to-emerald-400/20 border border-sky-200/30 flex items-center justify-center shrink-0 shadow-xs">
          {icon}
        </span>
        <h3
          className="font-bold tracking-wide text-white/95 truncate leading-tight"
          style={{ fontSize: 'var(--card-title-fs)' }}
        >
          {title}
        </h3>
      </div>
      {rightExtra && <div className="shrink-0">{rightExtra}</div>}
    </header>

    <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${bodyClassName}`}>
      {children}
    </div>
  </section>
);

/**
 * 流式自适应精密 SVG 分段圆环图（外层绑定 var(--donut-size)，跨分辨率等比缩放不锯齿）
 */
const PrecisionDonut: React.FC<{
  strokeWidth?: number;
  segments: Array<{ value: number; color: string }>;
  centerValue: string | number;
  centerLabel: string;
}> = ({ strokeWidth = 7.5, segments, centerValue, centerLabel }) => {
  const vb = 80;
  const radius = (vb - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  let accumulated = 0;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{ width: 'var(--donut-size)', height: 'var(--donut-size)' }}
    >
      <svg viewBox={`0 0 ${vb} ${vb}`} className="w-full h-full -rotate-90">
        <circle
          cx={vb / 2}
          cy={vb / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.11)"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          segments.map((seg, idx) => {
            if (seg.value <= 0) return null;
            const fraction = seg.value / total;
            const segLen = Math.max(0, fraction * circumference - (segments.length > 1 ? 2.8 : 0));
            const dashOffset = -accumulated * circumference;
            accumulated += fraction;
            return (
              <circle
                key={idx}
                cx={vb / 2}
                cy={vb / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference}`}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span
          className="font-black font-mono tabular-nums text-white leading-none"
          style={{ fontSize: 'var(--kpi-md-fs)' }}
        >
          {centerValue}
        </span>
        <span
          className="text-sky-100/72 mt-0.5 leading-none"
          style={{ fontSize: 'calc(var(--micro-fs) * 0.88)' }}
        >
          {centerLabel}
        </span>
      </div>
    </div>
  );
};

/**
 * 构建平滑三次贝塞尔曲线 SVG 路径
 */
function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * 自适应尺寸近7日告警趋势图（通过 ResizeObserver 实时贴合卡片高度与宽度，圆点无畸变、零留白浪费）
 */
const ResponsiveTrendChart: React.FC<{
  data: Array<{ label: string; count: number }>;
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}> = ({ data, hoveredIdx, onHoverIdx }) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 280, h: 78 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const nextW = Math.max(160, Math.round(el.clientWidth));
      const nextH = Math.max(46, Math.round(el.clientHeight));
      setBox((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxVal = Math.max(4, ...data.map((d) => d.count));
  const padL = 18;
  const padR = 8;
  const padT = 8;
  const padB = 6;
  const plotW = Math.max(20, box.w - padL - padR);
  const plotH = Math.max(20, box.h - padT - padB);
  const stepX = plotW / Math.max(1, data.length - 1);

  const pts = data.map((d, idx) => ({
    x: padL + idx * stepX,
    y: padT + (1 - d.count / maxVal) * plotH,
    ...d,
  }));
  const smoothLine = buildSmoothPath(pts);
  const smoothArea =
    pts.length > 1
      ? `${smoothLine} L ${pts[pts.length - 1].x} ${box.h - padB} L ${pts[0].x} ${box.h - padB} Z`
      : '';

  return (
    <div className="flex-1 min-h-0 w-full flex flex-col justify-between gap-1">
      <div ref={wrapRef} className="flex-1 min-h-[46px] w-full relative">
        <svg
          width={box.w}
          height={box.h}
          viewBox={`0 0 ${box.w} ${box.h}`}
          className="block w-full h-full overflow-visible"
        >
          <defs>
            <linearGradient id="alarmSmoothFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((ratio, idx) => {
            const gy = padT + ratio * plotH;
            const labelVal = Math.round(maxVal * (1 - ratio));
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={box.w - padR}
                  y2={gy}
                  stroke="rgba(224,242,254,0.16)"
                  strokeDasharray="2.5 3"
                />
                <text
                  x={padL - 5}
                  y={gy + 3}
                  fill="rgba(224,242,254,0.68)"
                  fontSize="8.5"
                  textAnchor="end"
                  fontFamily="monospace"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {smoothArea && <path d={smoothArea} fill="url(#alarmSmoothFill)" />}
          <path
            d={smoothLine}
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.1"
            strokeLinecap="round"
          />

          {hoveredIdx !== null && pts[hoveredIdx] && (
            <line
              x1={pts[hoveredIdx].x}
              y1={padT}
              x2={pts[hoveredIdx].x}
              y2={box.h - padB}
              stroke="rgba(251,113,133,0.55)"
              strokeDasharray="2 2"
            />
          )}

          {pts.map((p, idx) => (
            <g
              key={p.label}
              onMouseEnter={() => onHoverIdx(idx)}
              onMouseLeave={() => onHoverIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
              {hoveredIdx === idx && (
                <circle cx={p.x} cy={p.y} r="6.5" fill="rgba(251,113,133,0.28)" />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIdx === idx ? '3.6' : '2.5'}
                fill="#fb7185"
                stroke="#ffffff"
                strokeWidth={hoveredIdx === idx ? '1.4' : '1'}
              />
            </g>
          ))}
        </svg>
      </div>
      <div
        className="flex items-center justify-between pl-4 pr-1 font-mono text-sky-100/72 tabular-nums shrink-0"
        style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
      >
        {data.map((d) => (
          <span key={d.label}>{d.label}</span>
        ))}
      </div>
    </div>
  );
};

const STATION_DOT_COLOR: Record<BaseStationZone['statusColor'], string> = {
  cyan: 'bg-sky-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
};

const STATION_BAR_COLOR: Record<BaseStationZone['statusColor'], string> = {
  cyan: 'bg-gradient-to-r from-sky-400 to-cyan-300',
  emerald: 'bg-gradient-to-r from-emerald-400 to-teal-300',
  amber: 'bg-gradient-to-r from-amber-400 to-orange-300',
  rose: 'bg-gradient-to-r from-rose-400 to-red-300',
};

export const CockpitDashboard: React.FC<CockpitDashboardProps> = ({
  deers,
  devices,
  alarms,
  cameras,
  quadConfig,
  passageConfig,
  passageLogs,
  baseStations,
  onSelectDeer,
  selectedDeer,
  isDaytimeGrazing = false,
  onToggleGrazingScenario,
  onNavigateToManagement,
  onResolveAlarm,
  currentUser = DEFAULT_USER,
  onLogout,
}) => {
  const [viewMode, setViewMode] = useState<'overview' | 'detail'>('overview');
  const [showPanels, setShowPanels] = useState<boolean>(true);
  const [activeStreamCamera, setActiveStreamCamera] = useState<CameraPoint | null>(null);
  const [activePlayingSlotKey, setActivePlayingSlotKey] = useState<string | null>(null);
  const [isQuadFullscreen, setIsQuadFullscreen] = useState<boolean>(false);

  // 监听视口高度，高分辨率大屏下告警卡片可展示 3 条，常规/矮屏展示 2 条，做到比例饱满不溢出
  const [maxVisibleAlarms, setMaxVisibleAlarms] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerHeight >= 1040 ? 3 : 2
  );

  useEffect(() => {
    const onResize = () => {
      setMaxVisibleAlarms(window.innerHeight >= 1040 ? 3 : 2);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isQuadFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeStreamCamera) {
        setIsQuadFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQuadFullscreen, activeStreamCamera]);

  // 实时时钟
  const [clockInfo, setClockInfo] = useState({
    time: '00:00:00',
    date: '2026-12-04',
    weekday: '星期五',
  });

  // 账户下拉浮层状态
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  // 3D 自动巡航与低配置画质适配状态
  const [autoCruise, setAutoCruise] = useState<boolean>(true);
  const [qualityMode, setQualityMode] = useState<SceneQualityMode>(() =>
    detectLowSpecEnvironment().isLowSpec ? 'low' : 'high'
  );
  const [fps, setFps] = useState<number>(60);
  const [lowFpsBannerVisible, setLowFpsBannerVisible] = useState(false);
  const [dismissedLowFpsHint, setDismissedLowFpsHint] = useState(false);
  const lowFpsStrikeRef = useRef(0);
  const userPinnedQualityRef = useRef(false);

  // 互动联动状态
  const [focusRequest, setFocusRequest] = useState<{
    x: number;
    y: number;
    stationId?: string;
    deerId?: string;
    distance?: number;
    focusType?: 'deer' | 'house' | 'location';
    label?: string;
    subLabel?: string;
    level?: AlarmItem['level'];
    nonce: number;
  } | null>(null);
  const [deviceSubLayer, setDeviceSubLayer] = useState<DeviceSubLayer>('all');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);

  const isLowQuality = qualityMode === 'low';
  const topPillClass = isLowQuality ? 'cockpit-glass-low' : 'cockpit-glass';

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      setClockInfo({
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        weekday: days[now.getDay()],
      });
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isUserMenuOpen]);

  const handlePerformanceReport = useCallback(
    (report: PerformanceReport) => {
      setFps(report.fps);

      if (report.isLowSpecDevice && !userPinnedQualityRef.current) {
        setQualityMode('low');
        return;
      }

      if (qualityMode === 'high' && report.fps > 0 && report.fps < 22 && !dismissedLowFpsHint) {
        lowFpsStrikeRef.current += 1;
        if (lowFpsStrikeRef.current >= 2) {
          setLowFpsBannerVisible(true);
        }
      } else {
        lowFpsStrikeRef.current = 0;
      }
    },
    [qualityMode, dismissedLowFpsHint]
  );

  const handleQualityChange = useCallback((next: SceneQualityMode) => {
    userPinnedQualityRef.current = true;
    setQualityMode(next);
    if (next === 'low') {
      setLowFpsBannerVisible(false);
    }
  }, []);

  // 1. 通道识别与定位总览
  const passageStats = useMemo(
    () => computePassageStats(passageLogs, passageConfig),
    [passageLogs, passageConfig]
  );

  const houseStations = useMemo(
    () => baseStations.filter((bs) => bs.zoneType === 'house'),
    [baseStations]
  );
  const mountainStations = useMemo(
    () => baseStations.filter((bs) => bs.zoneType === 'mountain'),
    [baseStations]
  );

  const herdStats = useMemo(() => {
    const totalBoundTags = deers.length;
    const mountainCount = mountainStations.reduce((sum, s) => sum + s.perceivedCount, 0);
    const passageDiff = Math.max(0, passageStats.morningUniqueCount - passageStats.eveningUniqueCount);
    const outOfPenCount = Math.min(totalBoundTags, mountainCount > 0 ? mountainCount : passageDiff);
    const inHouseCount = Math.max(0, totalBoundTags - outOfPenCount);
    const inHousePct = totalBoundTags > 0 ? Math.round((inHouseCount / totalBoundTags) * 100) : 0;
    return { totalBoundTags, inHouseCount, outOfPenCount, inHousePct };
  }, [deers.length, mountainStations, passageStats]);

  // 2. 鹿种品种统计
  const breedStats = useMemo(() => {
    const total = deers.length || 1;
    const counts = {
      梅花鹿: deers.filter((d) => d.breed === '梅花鹿').length,
      马鹿: deers.filter((d) => d.breed === '马鹿').length,
      白鹿: deers.filter((d) => d.breed === '白鹿').length,
    };
    const items = [
      { label: '梅花鹿', count: counts['梅花鹿'], color: '#38bdf8', pct: Math.round((counts['梅花鹿'] / total) * 100) },
      { label: '马鹿', count: counts['马鹿'], color: '#34d399', pct: Math.round((counts['马鹿'] / total) * 100) },
      { label: '白鹿', count: counts['白鹿'], color: '#fbbf24', pct: Math.round((counts['白鹿'] / total) * 100) },
    ].filter((i) => i.count > 0 || i.label !== '白鹿');
    return { total: deers.length, items };
  }, [deers]);

  // 3. 实时告警统计 & 近7日告警趋势
  const pendingAlarms = useMemo(
    () => alarms.filter((a) => a.status !== 'resolved' && a.status !== 'false_positive'),
    [alarms]
  );
  const resolvedAlarms = useMemo(
    () => alarms.filter((a) => a.status === 'resolved' || a.status === 'false_positive'),
    [alarms]
  );

  const weeklyTrend = useMemo(() => {
    const days: Array<{ label: string; count: number }> = [];
    const base = new Date();
    const countsPreset = [2, 1, 3, 2, 4, 2, alarms.length];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      days.push({ label: `${mm}-${dd}`, count: countsPreset[6 - i] });
    }
    return days;
  }, [alarms.length]);

  // 4. 设备总览与设备类型统计
  const deviceSummary = useMemo(() => {
    const envDevs = devices.filter((d) => d.category === '环境设备');
    const readerDevs = devices.filter(
      (d) =>
        d.category === '其他设备' &&
        (d.id.startsWith('CHANNEL') || d.type.includes('通道') || d.name.includes('通道'))
    );

    const total = cameras.length + baseStations.length + envDevs.length + readerDevs.length;
    const online =
      cameras.filter((c) => c.status !== 'offline').length +
      baseStations.filter((b) => b.status !== 'offline').length +
      envDevs.filter((e) => e.status !== 'offline').length +
      readerDevs.filter((r) => r.status !== 'offline').length;
    const offline = Math.max(0, total - online);
    const onlineRate = total > 0 ? ((online / total) * 100).toFixed(1) : '0.0';

    const types: Array<{
      label: string;
      count: number;
      color: string;
      pct: string;
      layerKey?: DeviceSubLayer;
    }> = [
      {
        label: '摄像头',
        count: cameras.length,
        color: '#38bdf8',
        pct: total > 0 ? ((cameras.length / total) * 100).toFixed(1) : '0.0',
        layerKey: 'camera',
      },
      {
        label: '主基站',
        count: baseStations.length,
        color: '#34d399',
        pct: total > 0 ? ((baseStations.length / total) * 100).toFixed(1) : '0.0',
        layerKey: 'base_station',
      },
      {
        label: '环采主机',
        count: envDevs.length,
        color: '#fbbf24',
        pct: total > 0 ? ((envDevs.length / total) * 100).toFixed(1) : '0.0',
      },
      {
        label: '通道识别器',
        count: readerDevs.length,
        color: '#818cf8',
        pct: total > 0 ? ((readerDevs.length / total) * 100).toFixed(1) : '0.0',
        layerKey: 'passage_reader',
      },
    ];

    return { total, online, offline, onlineRate, types };
  }, [cameras, baseStations, devices]);

  // 5. 四宫格实时监控画面
  const quadCameras = useMemo(
    () =>
      quadConfig.cameraIds.map(
        (id, idx) => cameras.find((c) => c.id === id) || cameras[idx] || cameras[0]
      ),
    [quadConfig.cameraIds, cameras]
  );

  const focusOnStation = (station: BaseStationZone) => {
    setFocusRequest({
      x: station.x,
      y: station.y,
      stationId: station.id,
      focusType: 'house',
      distance: 25,
      nonce: Date.now(),
    });
  };

  const matchHouseStation = (houseName: string) => {
    const numMatch = houseName.match(/(\d+号)/);
    if (numMatch) {
      const byNum = baseStations.find(
        (b) => b.zoneType === 'house' && (b.name.includes(numMatch[1]) || b.shortLabel.includes(numMatch[1]))
      );
      if (byNum) return byNum;
    }
    return baseStations.find(
      (b) =>
        (b.installLocation && houseName.includes(b.installLocation)) ||
        houseName.includes(b.shortLabel.slice(0, 2)) ||
        b.name.includes(houseName.slice(0, 2))
    );
  };

  const matchAlarmDeer = (alm: AlarmItem) => {
    const tagCandidates = [alm.deerTagId, alm.deviceCode]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim().toLowerCase());
    if (tagCandidates.length > 0) {
      const byTag = deers.find((d) => tagCandidates.includes((d.earTagId || '').trim().toLowerCase()));
      if (byTag) return byTag;
    }
    if (alm.targetObject) {
      const targetName = alm.targetObject.trim();
      const byName = deers.find((d) => d.name === targetName || targetName.includes(d.name));
      if (byName) return byName;
    }
    return undefined;
  };

  const matchAlarmLocation = (alm: AlarmItem) => {
    const code = (alm.deviceCode || '').trim().toLowerCase();
    if (code) {
      const byCode = baseStations.find((b) => b.code.toLowerCase() === code);
      if (byCode) {
        return { x: byCode.x, y: byCode.y, stationId: byCode.id };
      }
    }
    const text = `${alm.areaName || ''} ${alm.houseName || ''} ${alm.title || ''} ${alm.description || ''}`;
    const findStation = (id: string) => baseStations.find((b) => b.id === id);
    if (text.includes('北脊')) {
      const st = findStation('BS-M03');
      if (st) return { x: text.includes('西段') ? st.x - 5 : st.x, y: st.y, stationId: st.id };
    }
    if (text.includes('南坡') || text.includes('南缘') || text.includes('林道口')) {
      const st = findStation('BS-M06');
      if (st) return { x: text.includes('南坡') ? st.x - 3 : st.x, y: st.y + (text.includes('南坡') ? 1 : 0), stationId: st.id };
    }
    if (text.includes('西北')) {
      const st = findStation('BS-M02');
      if (st) return { x: st.x, y: st.y, stationId: st.id };
    }
    if (text.includes('东北')) {
      const st = findStation('BS-M04');
      if (st) return { x: st.x, y: st.y, stationId: st.id };
    }
    if (text.includes('西坡')) {
      const st = findStation('BS-M01');
      if (st) return { x: st.x, y: st.y, stationId: st.id };
    }
    if (text.includes('东麓') || text.includes('饮水潭')) {
      const st = findStation('BS-M05');
      if (st) return { x: st.x, y: st.y, stationId: st.id };
    }
    return null;
  };

  const focusOnAlarm = (alm: AlarmItem) => {
    const isDeerAlarm =
      alm.sourceType === '鹿只体温异常' || alm.sourceType === '鹿只运动步数异常告警';
    const isHouseEnvAlarm = alm.sourceType === '鹿舍气体检测异常';

    // 1. 鹿只告警（体温异常/步数偏低）：聚焦鹿只位置并自动弹出对应鹿只标签
    if (isDeerAlarm) {
      const matchedDeer = matchAlarmDeer(alm);
      if (matchedDeer) {
        setFocusRequest({
          x: matchedDeer.posX,
          y: matchedDeer.posY,
          deerId: matchedDeer.id,
          focusType: 'deer',
          distance: 18,
          label: alm.title,
          level: alm.level,
          nonce: Date.now(),
        });
        return;
      }
      const fallbackHouse = matchHouseStation(alm.houseName);
      if (fallbackHouse) {
        focusOnStation(fallbackHouse);
      }
      return;
    }

    // 2. 鹿舍环境告警（气体检测异常）：聚焦到对应鹿舍
    if (isHouseEnvAlarm) {
      const matchedHouse = matchHouseStation(alm.houseName);
      if (matchedHouse) {
        setFocusRequest({
          x: matchedHouse.x,
          y: matchedHouse.y,
          stationId: matchedHouse.id,
          focusType: 'house',
          distance: 24,
          label: alm.title,
          subLabel: alm.areaName || alm.houseName,
          level: alm.level,
          nonce: Date.now(),
        });
      }
      return;
    }

    // 3. 越界 / 人员闯入等位置告警：聚焦到对应发生位置并显示脉冲标记
    const loc = matchAlarmLocation(alm);
    const matchedDeer = matchAlarmDeer(alm);
    if (loc) {
      setFocusRequest({
        x: loc.x,
        y: loc.y,
        stationId: loc.stationId,
        deerId: matchedDeer?.id,
        focusType: 'location',
        distance: 22,
        label: alm.areaName || alm.houseName,
        subLabel: alm.title,
        level: alm.level,
        nonce: Date.now(),
      });
      return;
    }
    if (matchedDeer) {
      setFocusRequest({
        x: matchedDeer.posX,
        y: matchedDeer.posY,
        deerId: matchedDeer.id,
        focusType: 'location',
        distance: 20,
        label: alm.areaName || alm.houseName,
        subLabel: alm.title,
        level: alm.level,
        nonce: Date.now(),
      });
      return;
    }
    const fallbackHouse = matchHouseStation(alm.houseName);
    if (fallbackHouse) {
      setFocusRequest({
        x: fallbackHouse.x,
        y: fallbackHouse.y,
        stationId: fallbackHouse.id,
        focusType: 'location',
        distance: 24,
        label: alm.areaName || alm.houseName,
        subLabel: alm.title,
        level: alm.level,
        nonce: Date.now(),
      });
    }
  };

  // 动态注入中间交互舞台边界：控制顶部控制条、图层面板与底部实时监控严格同步联动
  const shellDynamicVars = useMemo(
    () =>
      ({
        '--center-left': showPanels
          ? 'calc(var(--left-panel-w) + var(--edge-gap) * 2)'
          : 'var(--edge-gap)',
        '--center-right': showPanels
          ? 'calc(var(--right-panel-w) + var(--edge-gap) * 2)'
          : 'var(--edge-gap)',
      }) as React.CSSProperties,
    [showPanels]
  );

  return (
    <div
      className="cockpit-shell relative w-screen h-screen bg-[#8bc5ea] text-white overflow-hidden select-none font-sans"
      style={shellDynamicVars}
    >
      {/* ===================== 底层：100% 全屏 Three.js 蓝天白云一体化三维数字孪生视口 ===================== */}
      <div className="absolute inset-0">
        <AMapContainer
          deers={deers}
          houses={[]}
          devices={devices}
          alarms={alarms}
          cameras={cameras}
          baseStations={baseStations}
          passageConfig={passageConfig}
          herdStats={herdStats}
          selectedDeer={selectedDeer}
          onSelectDeer={onSelectDeer}
          onOpenCameraStream={(cam) => setActiveStreamCamera(cam)}
          onNavigateToPassageConfig={() => onNavigateToManagement('iot-other-devices')}
          viewMode={viewMode}
          onSwitchViewMode={setViewMode}
          isLeftPanelVisible={showPanels}
          externalFocusRequest={focusRequest}
          deviceSubLayerFilter={deviceSubLayer}
          onDeviceSubLayerChange={setDeviceSubLayer}
          autoCruise={autoCruise}
          onAutoCruiseChange={setAutoCruise}
          qualityMode={qualityMode}
          onQualityModeChange={handleQualityChange}
          fps={fps}
          onPerformanceReport={handlePerformanceReport}
          isDaytimeGrazing={isDaytimeGrazing}
          onToggleGrazingScenario={onToggleGrazingScenario}
        />
      </div>

      {/* ===================== 顶部悬浮抬头（无实底背景条，高度严格与 --header-h 联动） ===================== */}
      <header
        className="pointer-events-none absolute top-0 inset-x-0 z-40 flex items-center justify-between"
        style={{
          height: 'var(--header-h)',
          paddingLeft: 'var(--edge-gap)',
          paddingRight: 'var(--edge-gap)',
          paddingTop: 'clamp(4px, 0.55vh, 10px)',
        }}
      >
        {/* 左侧悬浮组：管理后台 + 实时天气与时间 */}
        <div className="pointer-events-auto flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onNavigateToManagement('basic-entry')}
            className={`h-[clamp(30px,3.4vh,38px)] px-3 rounded-full ${topPillClass} hover:bg-[#103857]/80 text-sky-50 font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap group`}
            style={{ fontSize: 'var(--body-fs)' }}
            title="进入南平庭春鹿业后台管理平台"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-sky-300 group-hover:rotate-12 transition-transform shrink-0" />
            <span>管理后台</span>
          </button>

          {/* 实时天气与时间融合胶囊 */}
          <div
            className={`hidden md:flex h-[clamp(30px,3.4vh,38px)] px-3 rounded-full ${topPillClass} items-center gap-2.5`}
            style={{ fontSize: 'var(--body-fs)' }}
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <CloudSun className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="font-mono font-bold text-white tabular-nums">23℃</span>
              <span className="text-sky-100/85 hidden xl:inline" style={{ fontSize: 'var(--micro-fs)' }}>
                晴转多云
              </span>
              <span
                className="hidden 2xl:inline-flex items-center gap-0.5 text-sky-200/75 font-mono"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                <Droplets className="w-3 h-3 text-sky-300" />
                64%
              </span>
            </div>

            <span className="w-px h-3.5 bg-white/20 shrink-0" />

            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="font-mono font-bold text-white tracking-tight tabular-nums">
                {clockInfo.time}
              </span>
              <span
                className="hidden lg:inline font-mono text-sky-100/80 tabular-nums"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                {clockInfo.date}
              </span>
              <span
                className="hidden xl:inline text-sky-100/80"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                {clockInfo.weekday}
              </span>
            </div>
          </div>
        </div>

        {/* 中间悬浮主标题：无背景条，严格居中于全屏中轴 */}
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 flex flex-col items-center">
          <h1
            className="font-extrabold tracking-[0.2em] text-white whitespace-nowrap leading-none"
            style={{
              fontSize: 'clamp(16px, min(1.5vw, 2.55vh), 26px)',
              textShadow:
                '0 2px 14px rgba(7, 26, 46, 0.72), 0 1px 3px rgba(7, 26, 46, 0.85), 0 0 28px rgba(125, 211, 252, 0.35)',
            }}
          >
            南平庭春鹿业驾驶舱
          </h1>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="w-10 sm:w-18 h-[1.5px] bg-gradient-to-r from-transparent via-sky-200/85 to-emerald-300/90 rounded-full" />
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.95)]" />
            <span className="w-10 sm:w-18 h-[1.5px] bg-gradient-to-l from-transparent via-sky-200/85 to-emerald-300/90 rounded-full" />
          </div>
        </div>

        {/* 右侧悬浮组：显隐两侧面板 + 登录者信息（点击注销退出系统） */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPanels((v) => !v)}
            className={`w-[clamp(30px,3.4vh,38px)] h-[clamp(30px,3.4vh,38px)] rounded-full ${topPillClass} hover:bg-[#103857]/80 flex items-center justify-center text-sky-100 transition-all cursor-pointer`}
            title={showPanels ? '隐藏两侧数据面板欣赏三维全景' : '显示两侧数据面板'}
          >
            {showPanels ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              id="cockpit-user-trigger"
              onClick={() => setIsUserMenuOpen((v) => !v)}
              className={`h-[clamp(30px,3.4vh,38px)] pl-1.5 pr-2.5 rounded-full ${topPillClass} hover:bg-[#103857]/80 flex items-center gap-2 transition-all cursor-pointer`}
              title="点击查看当前登录者信息或注销退出系统"
            >
              <div className="relative w-6 h-6 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white font-bold text-[11px] flex items-center justify-center shadow-xs shrink-0">
                <span>{currentUser.avatarText}</span>
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-300 ring-2 ring-[#0c263d]" />
              </div>
              <div className="hidden sm:flex flex-col text-left leading-none">
                <span className="font-bold text-white" style={{ fontSize: 'var(--body-fs)' }}>
                  {currentUser.name}
                </span>
                <span
                  className="text-sky-200/80 mt-0.5 hidden lg:inline"
                  style={{ fontSize: 'calc(var(--micro-fs) * 0.9)' }}
                >
                  {currentUser.role}
                </span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-sky-200/80 transition-transform duration-200 ${
                  isUserMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isUserMenuOpen && (
              <div
                className={`absolute right-0 mt-2 w-60 rounded-2xl ${
                  isLowQuality ? 'cockpit-glass-low' : 'cockpit-glass'
                } p-3 shadow-[0_18px_42px_rgba(6,20,36,0.48)] z-50 space-y-2.5`}
              >
                <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/12">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm">
                    {currentUser.avatarText}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white truncate">
                        {currentUser.name}
                      </span>
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200">
                        在线
                      </span>
                    </div>
                    <div className="text-[10.5px] text-sky-200/85 truncate mt-0.5">
                      {currentUser.role}
                    </div>
                    <div className="text-[10px] font-mono text-slate-300/75 truncate">
                      {currentUser.account}
                    </div>
                  </div>
                </div>

                <div className="text-[10.5px] text-sky-100/80 flex items-center gap-1.5 px-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{currentUser.department}</span>
                </div>

                <div className="space-y-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onNavigateToManagement('basic-entry');
                    }}
                    className="w-full py-1.5 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs text-sky-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-sky-300" />
                    <span>切换至管理后台</span>
                  </button>

                  <button
                    type="button"
                    id="cockpit-logout-btn"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onLogout?.();
                    }}
                    className="w-full py-1.5 px-3 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/45 text-xs font-semibold text-rose-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-200" />
                    <span>注销退出系统</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 低帧率智能建议浮条（严格在中间舞台内居中，位于顶部控制条正下方） */}
      {lowFpsBannerVisible && !isLowQuality && (
        <div
          className="pointer-events-none absolute z-40 flex justify-center"
          style={{
            top: 'calc(var(--cockpit-top-offset) + var(--control-bar-h) + var(--panel-gap))',
            left: 'var(--center-left)',
            right: 'var(--center-right)',
          }}
        >
          <div className="pointer-events-auto cockpit-glass-low px-3.5 py-1.5 rounded-full flex items-center gap-2 text-xs shadow-xl max-w-full">
            <Gauge className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-sky-50 truncate">
              当前帧率偏低 ({fps} FPS)，建议切至低配流畅模式
            </span>
            <button
              type="button"
              onClick={() => handleQualityChange('low')}
              className="px-2.5 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer transition-colors shrink-0"
            >
              一键切换
            </button>
            <button
              type="button"
              onClick={() => {
                setLowFpsBannerVisible(false);
                setDismissedLowFpsHint(true);
              }}
              className="p-0.5 text-slate-300 hover:text-white cursor-pointer shrink-0"
              title="忽略提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ===================== 左侧流式自适应数据列（4 块精确比例弹性行轨，全屏一屏无滚动） ===================== */}
      <aside
        className={`cockpit-left-grid absolute z-30 overflow-hidden transition-all duration-300 ${
          showPanels
            ? 'translate-x-0 opacity-100'
            : '-translate-x-[115%] opacity-0 pointer-events-none'
        }`}
        style={{
          top: 'var(--cockpit-top-offset)',
          left: 'var(--edge-gap)',
          bottom: 'var(--edge-gap)',
          width: 'var(--left-panel-w)',
        }}
      >
        {/* 左 1. 今日鹿只定位总览（1.05fr） */}
        <CockpitCard
          title="今日鹿只定位总览"
          icon={<Radar className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            <span
              className="font-mono text-emerald-300/95 bg-emerald-400/15 border border-emerald-300/25 px-1.5 py-0.5 rounded-full"
              style={{ fontSize: 'var(--micro-fs)' }}
            >
              在栏 {herdStats.inHousePct}%
            </span>
          }
        >
          <div className="flex items-center gap-[clamp(8px,0.75vw,14px)] h-full min-h-0">
            <PrecisionDonut
              strokeWidth={7}
              segments={[
                { value: herdStats.inHouseCount, color: '#38bdf8' },
                { value: herdStats.outOfPenCount, color: '#fbbf24' },
              ]}
              centerValue={herdStats.totalBoundTags}
              centerLabel="绑定耳标"
            />

            <div className="flex-1 min-w-0 flex flex-col justify-center gap-[clamp(4px,0.7vh,10px)]">
              <div className="px-2.5 py-[clamp(4px,0.6vh,8px)] rounded-xl bg-white/7 border border-sky-300/22 flex items-center justify-between gap-1">
                <span
                  className="text-slate-100 flex items-center gap-1.5 truncate"
                  style={{ fontSize: 'var(--body-fs)' }}
                >
                  <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0 shadow-[0_0_8px_rgba(56,189,248,0.85)]" />
                  在栏鹿只
                </span>
                <div className="flex items-baseline gap-1 font-mono shrink-0">
                  <span
                    className="font-black tabular-nums text-sky-200 leading-none"
                    style={{ fontSize: 'var(--kpi-md-fs)' }}
                  >
                    {herdStats.inHouseCount}
                  </span>
                  <span className="text-sky-200/65 font-sans" style={{ fontSize: 'var(--micro-fs)' }}>
                    头
                  </span>
                </div>
              </div>

              <div className="px-2.5 py-[clamp(4px,0.6vh,8px)] rounded-xl bg-white/7 border border-amber-300/22 flex items-center justify-between gap-1">
                <span
                  className="text-slate-100 flex items-center gap-1.5 truncate"
                  style={{ fontSize: 'var(--body-fs)' }}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.85)]" />
                  离栏鹿只
                </span>
                <div className="flex items-baseline gap-1 font-mono shrink-0">
                  <span
                    className="font-black tabular-nums text-amber-200 leading-none"
                    style={{ fontSize: 'var(--kpi-md-fs)' }}
                  >
                    {herdStats.outOfPenCount}
                  </span>
                  <span className="text-amber-200/65 font-sans" style={{ fontSize: 'var(--micro-fs)' }}>
                    头
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CockpitCard>

        {/* 左 2. 今日外出与回栏统计（0.98fr） */}
        <CockpitCard
          title="今日外出与回栏统计"
          icon={<ArrowRightLeft className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            <button
              type="button"
              onClick={() => onNavigateToManagement('iot-other-devices')}
              className="p-1 rounded-lg text-sky-200/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="配置上午与傍晚通道统计时段"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="grid grid-cols-2 gap-[clamp(6px,0.55vw,10px)] h-full min-h-0">
            <button
              type="button"
              onClick={() =>
                setFocusRequest({
                  x: 46,
                  y: 26.5,
                  nonce: Date.now(),
                })
              }
              className="h-full min-h-0 flex flex-col justify-between text-left px-2.5 py-[clamp(5px,0.75vh,10px)] rounded-xl bg-gradient-to-br from-amber-400/14 via-white/6 to-transparent hover:from-amber-400/22 border border-amber-300/28 hover:border-amber-300/60 transition-all cursor-pointer group"
              title="点击聚焦三维主走道通道识别区"
            >
              <div
                className="flex items-center justify-between text-amber-100"
                style={{ fontSize: 'var(--body-fs)' }}
              >
                <span className="flex items-center gap-1 font-semibold truncate">
                  <Sunrise className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  今日外出
                </span>
                <MapPin className="w-3 h-3 text-amber-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
              <div className="flex items-baseline gap-1 font-mono my-auto py-0.5">
                <span
                  className="font-black text-amber-200 tabular-nums leading-none"
                  style={{ fontSize: 'var(--kpi-lg-fs)' }}
                >
                  {passageStats.morningUniqueCount}
                </span>
                <span className="text-sky-100/65 font-sans" style={{ fontSize: 'var(--micro-fs)' }}>
                  头
                </span>
              </div>
              <div
                className="inline-block w-fit px-1.5 py-0.5 rounded-md bg-black/22 font-mono text-amber-100/80 tabular-nums leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                {passageConfig.morningStart}-{passageConfig.morningEnd}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setFocusRequest({
                  x: 46,
                  y: 26.5,
                  nonce: Date.now(),
                })
              }
              className="h-full min-h-0 flex flex-col justify-between text-left px-2.5 py-[clamp(5px,0.75vh,10px)] rounded-xl bg-gradient-to-br from-emerald-400/14 via-white/6 to-transparent hover:from-emerald-400/22 border border-emerald-300/28 hover:border-emerald-300/60 transition-all cursor-pointer group"
              title="点击聚焦三维主走道通道识别区"
            >
              <div
                className="flex items-center justify-between text-emerald-100"
                style={{ fontSize: 'var(--body-fs)' }}
              >
                <span className="flex items-center gap-1 font-semibold truncate">
                  <Sunset className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  今日回栏
                </span>
                <MapPin className="w-3 h-3 text-emerald-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
              <div className="flex items-baseline gap-1 font-mono my-auto py-0.5">
                <span
                  className="font-black text-emerald-200 tabular-nums leading-none"
                  style={{ fontSize: 'var(--kpi-lg-fs)' }}
                >
                  {passageStats.eveningUniqueCount}
                </span>
                <span className="text-sky-100/65 font-sans" style={{ fontSize: 'var(--micro-fs)' }}>
                  头
                </span>
              </div>
              <div
                className="inline-block w-fit px-1.5 py-0.5 rounded-md bg-black/22 font-mono text-emerald-100/80 tabular-nums leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                {passageConfig.eveningStart}-{passageConfig.eveningEnd}
              </div>
            </button>
          </div>
        </CockpitCard>

        {/* 左 3. 实时鹿舍分布（2.38fr，5 等分弹性行轨） */}
        <CockpitCard
          title="实时鹿舍分布"
          icon={<Building2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            <span className="text-sky-200/70" style={{ fontSize: 'var(--micro-fs)' }}>
              点击定位
            </span>
          }
          bodyClassName="justify-between"
        >
          <div className="h-full min-h-0 grid grid-rows-5 gap-[clamp(3px,0.55vh,8px)]">
            {houseStations.map((bs) => {
              const cap = bs.capacity || 60;
              const pct = Math.min(100, Math.round((bs.perceivedCount / cap) * 100));
              return (
                <button
                  key={bs.id}
                  type="button"
                  onClick={() => focusOnStation(bs)}
                  className="w-full h-full min-h-0 flex flex-col justify-center text-left px-2 py-0.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer group gap-[clamp(3px,0.45vh,6px)]"
                  title="点击飞行聚焦到三维场景对应鹿舍"
                >
                  <div
                    className="flex items-center justify-between gap-2 leading-none"
                    style={{ fontSize: 'var(--body-fs)' }}
                  >
                    <span className="flex items-center gap-1.5 text-white/92 group-hover:text-sky-200 truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${STATION_DOT_COLOR[bs.statusColor]}`}
                      />
                      <span className="truncate font-medium">{bs.shortLabel}</span>
                      <MapPin className="w-3 h-3 text-sky-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </span>
                    <span className="font-mono font-bold tabular-nums text-white shrink-0 flex items-baseline gap-1">
                      <span>{bs.perceivedCount}</span>
                      <span
                        className="text-sky-100/60 font-normal"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        / {cap}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-[clamp(4px,0.55vh,7px)] bg-white/11 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${STATION_BAR_COLOR[bs.statusColor]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}

            {/* 后山围牧区域 */}
            {(() => {
              const mountainTotalCount = mountainStations.reduce(
                (sum, bs) => sum + bs.perceivedCount,
                0
              );
              const mountainCap = 50;
              const mountainPct = Math.min(
                100,
                Math.round((mountainTotalCount / mountainCap) * 100)
              );
              return (
                <button
                  type="button"
                  onClick={() =>
                    setFocusRequest({
                      x: 50,
                      y: 16,
                      nonce: Date.now(),
                    })
                  }
                  className="w-full h-full min-h-0 flex flex-col justify-center text-left px-2 py-0.5 rounded-xl bg-emerald-400/9 hover:bg-emerald-400/16 border border-emerald-300/22 transition-colors cursor-pointer group gap-[clamp(3px,0.45vh,6px)]"
                  title="点击飞行聚焦到三维后山围牧区域"
                >
                  <div
                    className="flex items-center justify-between gap-2 leading-none"
                    style={{ fontSize: 'var(--body-fs)' }}
                  >
                    <span className="flex items-center gap-1.5 text-emerald-100 group-hover:text-white truncate">
                      <span className="w-2 h-2 rounded-full shrink-0 bg-emerald-400" />
                      <span className="truncate font-medium">后山围牧区域</span>
                      <MapPin className="w-3 h-3 text-emerald-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </span>
                    <span className="font-mono font-bold tabular-nums text-emerald-200 shrink-0 flex items-baseline gap-1">
                      <span>{mountainTotalCount}</span>
                      <span
                        className="text-emerald-100/60 font-normal"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        / {mountainCap}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-[clamp(4px,0.55vh,7px)] bg-white/11 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-emerald-400 to-teal-300"
                      style={{ width: `${mountainPct}%` }}
                    />
                  </div>
                </button>
              );
            })()}
          </div>
        </CockpitCard>

        {/* 左 4. 鹿种品种统计（1.09fr） */}
        <CockpitCard
          title="鹿种品种统计"
          icon={<PieChart className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
          isLowQuality={isLowQuality}
        >
          <div className="flex items-center gap-[clamp(8px,0.75vw,14px)] h-full min-h-0">
            <PrecisionDonut
              strokeWidth={7.5}
              segments={breedStats.items.map((i) => ({ value: i.count, color: i.color }))}
              centerValue={breedStats.total}
              centerLabel="总存栏"
            />

            <div className="flex-1 min-w-0 flex flex-col justify-center gap-[clamp(4px,0.6vh,9px)]">
              {breedStats.items.map((item) => (
                <div
                  key={item.label}
                  className="px-2 py-[clamp(3px,0.45vh,6px)] rounded-xl bg-white/6 border border-white/8 space-y-1"
                >
                  <div
                    className="flex items-center justify-between gap-1 leading-none"
                    style={{ fontSize: 'var(--body-fs)' }}
                  >
                    <span className="flex items-center gap-1.5 text-white/92 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-white shrink-0">
                      <strong className="font-bold">{item.count}</strong>
                      <span
                        className="text-sky-100/65 ml-1"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        {item.pct}%
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CockpitCard>
      </aside>

      {/* ===================== 右侧流式自适应数据列（3 块精确比例弹性行轨，全屏一屏无滚动） ===================== */}
      <aside
        className={`cockpit-right-grid absolute z-30 overflow-hidden transition-all duration-300 ${
          showPanels
            ? 'translate-x-0 opacity-100'
            : 'translate-x-[115%] opacity-0 pointer-events-none'
        }`}
        style={{
          top: 'var(--cockpit-top-offset)',
          right: 'var(--edge-gap)',
          bottom: 'var(--edge-gap)',
          width: 'var(--right-panel-w)',
        }}
      >
        {/* 右 1. 实时告警信息（1.48fr） */}
        <CockpitCard
          title="实时告警信息"
          icon={<AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            <button
              type="button"
              onClick={() => onNavigateToManagement('alarm-feedback')}
              className="text-sky-200 hover:text-white cursor-pointer transition-colors"
              style={{ fontSize: 'var(--micro-fs)' }}
            >
              全部 &gt;
            </button>
          }
          bodyClassName="justify-between gap-[clamp(5px,0.75vh,10px)]"
        >
          {/* 三列清爽汇总格 */}
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums shrink-0">
            <div className="py-[clamp(4px,0.65vh,8px)] px-1 rounded-xl bg-white/7 border border-white/10">
              <div
                className="font-black text-white leading-none"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {alarms.length}
              </div>
              <div
                className="text-sky-100/72 font-sans mt-1 leading-none"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                今日告警
              </div>
            </div>
            <div className="py-[clamp(4px,0.65vh,8px)] px-1 rounded-xl bg-rose-500/16 border border-rose-300/30">
              <div
                className="font-black text-rose-200 leading-none flex items-center justify-center gap-1"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {pendingAlarms.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                )}
                {pendingAlarms.length}
              </div>
              <div
                className="text-rose-100/82 font-sans mt-1 leading-none"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                待处理
              </div>
            </div>
            <div className="py-[clamp(4px,0.65vh,8px)] px-1 rounded-xl bg-emerald-500/14 border border-emerald-300/28">
              <div
                className="font-black text-emerald-200 leading-none"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {resolvedAlarms.length}
              </div>
              <div
                className="text-emerald-100/82 font-sans mt-1 leading-none"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                已闭环
              </div>
            </div>
          </div>

          {alarms.length === 0 ? (
            <div
              className="flex-1 flex items-center justify-center text-sky-100/70"
              style={{ fontSize: 'var(--body-fs)' }}
            >
              当前园区运行平稳，暂无告警
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col justify-center gap-[clamp(4px,0.65vh,8px)] overflow-hidden">
              {alarms.slice(0, maxVisibleAlarms).map((alm) => {
                const isResolved = alm.status === 'resolved' || alm.status === 'false_positive';
                return (
                  <div
                    key={alm.id}
                    onClick={() => focusOnAlarm(alm)}
                    className="relative flex-1 min-h-0 max-h-[54px] pl-3 pr-2.5 py-1 rounded-xl bg-white/7 hover:bg-white/13 border border-white/10 flex items-center justify-between gap-2 cursor-pointer transition-colors overflow-hidden"
                    title={
                      alm.sourceType === '鹿只体温异常' || alm.sourceType === '鹿只运动步数异常告警'
                        ? '点击聚焦到告警鹿只并弹出耳标档案'
                        : alm.sourceType === '鹿舍气体检测异常'
                        ? '点击聚焦到告警鹿舍'
                        : '点击聚焦到告警发生位置'
                    }
                  >
                    <span
                      className={`absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full ${
                        isResolved ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-white truncate font-semibold leading-tight"
                        style={{ fontSize: 'var(--body-fs)' }}
                      >
                        {alm.title}
                      </div>
                      <div
                        className="text-sky-100/70 font-mono truncate mt-0.5 leading-none"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        {alm.houseName} · {alm.occurredTime}
                      </div>
                    </div>
                    {isResolved ? (
                      <span
                        className="text-emerald-300 flex items-center gap-0.5 shrink-0 font-medium"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        已闭环
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onResolveAlarm(alm.id);
                        }}
                        className="px-2 py-0.5 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white font-semibold shrink-0 cursor-pointer transition-colors shadow-xs"
                        style={{ fontSize: 'var(--micro-fs)' }}
                      >
                        处置
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CockpitCard>

        {/* 右 2. 近7日告警趋势（1.24fr，图表尺寸随卡片实时自适应） */}
        <CockpitCard
          title="近7日告警趋势"
          icon={<TrendingUp className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            hoveredTrendIdx !== null ? (
              <span
                className="font-mono text-rose-200 bg-rose-500/20 border border-rose-300/35 px-1.5 py-0.5 rounded-full"
                style={{ fontSize: 'var(--micro-fs)' }}
              >
                {weeklyTrend[hoveredTrendIdx].label} · {weeklyTrend[hoveredTrendIdx].count} 起
              </span>
            ) : (
              <span className="text-sky-100/65" style={{ fontSize: 'var(--micro-fs)' }}>
                近 7 天
              </span>
            )
          }
          bodyClassName="justify-between"
        >
          <ResponsiveTrendChart
            data={weeklyTrend}
            hoveredIdx={hoveredTrendIdx}
            onHoverIdx={setHoveredTrendIdx}
          />
        </CockpitCard>

        {/* 右 3. 设备总览（1.98fr） */}
        <CockpitCard
          title="设备总览"
          icon={<Cpu className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
          isLowQuality={isLowQuality}
          rightExtra={
            <button
              type="button"
              onClick={() => onNavigateToManagement('iot-device-manage')}
              className="text-sky-200 hover:text-white cursor-pointer transition-colors"
              style={{ fontSize: 'var(--micro-fs)' }}
            >
              管理 &gt;
            </button>
          }
          bodyClassName="justify-between gap-[clamp(5px,0.75vh,10px)]"
        >
          {/* 4列指标卡 */}
          <div className="grid grid-cols-4 gap-1.5 text-center font-mono shrink-0">
            <div className="bg-white/7 border border-white/10 rounded-xl py-[clamp(4px,0.65vh,8px)] px-0.5 flex flex-col items-center">
              <span className="w-[clamp(18px,1.2vw,22px)] h-[clamp(18px,1.2vw,22px)] rounded-full bg-sky-400/20 border border-sky-300/35 flex items-center justify-center mb-1">
                <Database className="w-2.5 h-2.5 text-sky-200" />
              </span>
              <div
                className="font-black text-white tabular-nums leading-none"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {deviceSummary.total}
              </div>
              <div
                className="text-sky-100/72 font-sans mt-1 leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                总数
              </div>
            </div>

            <div className="bg-white/7 border border-emerald-300/18 rounded-xl py-[clamp(4px,0.65vh,8px)] px-0.5 flex flex-col items-center">
              <span className="w-[clamp(18px,1.2vw,22px)] h-[clamp(18px,1.2vw,22px)] rounded-full bg-emerald-400/20 border border-emerald-300/35 flex items-center justify-center mb-1">
                <Wifi className="w-2.5 h-2.5 text-emerald-200" />
              </span>
              <div
                className="font-black text-emerald-300 tabular-nums leading-none"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {deviceSummary.online}
              </div>
              <div
                className="text-sky-100/72 font-sans mt-1 leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                在线
              </div>
            </div>

            <div className="bg-white/7 border border-white/10 rounded-xl py-[clamp(4px,0.65vh,8px)] px-0.5 flex flex-col items-center">
              <span className="w-[clamp(18px,1.2vw,22px)] h-[clamp(18px,1.2vw,22px)] rounded-full bg-slate-400/20 border border-slate-300/25 flex items-center justify-center mb-1">
                <WifiOff className="w-2.5 h-2.5 text-slate-200" />
              </span>
              <div
                className="font-black text-slate-200 tabular-nums leading-none"
                style={{ fontSize: 'var(--kpi-md-fs)' }}
              >
                {deviceSummary.offline}
              </div>
              <div
                className="text-sky-100/72 font-sans mt-1 leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                离线
              </div>
            </div>

            <div className="bg-white/7 border border-sky-300/18 rounded-xl py-[clamp(4px,0.65vh,8px)] px-0.5 flex flex-col items-center">
              <span className="w-[clamp(18px,1.2vw,22px)] h-[clamp(18px,1.2vw,22px)] rounded-full bg-emerald-400/20 border border-emerald-300/35 flex items-center justify-center mb-1">
                <ShieldCheck className="w-2.5 h-2.5 text-emerald-200" />
              </span>
              <div
                className="font-black text-emerald-200 tabular-nums leading-none"
                style={{ fontSize: 'calc(var(--kpi-md-fs) * 0.92)' }}
              >
                {deviceSummary.onlineRate}%
              </div>
              <div
                className="text-sky-100/72 font-sans mt-1 leading-none"
                style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
              >
                在线率
              </div>
            </div>
          </div>

          {/* 设备类型分布小标题 */}
          <div
            className="text-sky-100/75 flex items-center justify-between shrink-0"
            style={{ fontSize: 'var(--micro-fs)' }}
          >
            <span className="flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-sky-300" />
              <span>设备分类联动</span>
            </span>
            {deviceSubLayer !== 'all' && (
              <button
                type="button"
                onClick={() => setDeviceSubLayer('all')}
                className="text-sky-200 hover:text-white underline cursor-pointer"
              >
                重置全部
              </button>
            )}
          </div>

          {/* 精密圆环 + 4 行弹性图例 */}
          <div className="flex-1 min-h-0 flex items-center gap-[clamp(8px,0.75vw,14px)]">
            <PrecisionDonut
              strokeWidth={7.5}
              segments={deviceSummary.types.map((t) => ({ value: t.count, color: t.color }))}
              centerValue={deviceSummary.total}
              centerLabel="设备数"
            />

            <div className="flex-1 min-w-0 h-full max-h-[156px] grid grid-rows-4 gap-[clamp(2px,0.45vh,6px)]">
              {deviceSummary.types.map((item) => {
                const isActiveFilter = item.layerKey && deviceSubLayer === item.layerKey;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      if (!item.layerKey) return;
                      setDeviceSubLayer(isActiveFilter ? 'all' : item.layerKey);
                    }}
                    className={`w-full h-full min-h-0 flex items-center justify-between gap-1 px-2 rounded-lg transition-colors ${
                      item.layerKey ? 'cursor-pointer hover:bg-white/10' : 'cursor-default'
                    } ${isActiveFilter ? 'bg-sky-400/22 ring-1 ring-sky-300/60' : 'bg-white/5'}`}
                    style={{ fontSize: 'var(--body-fs)' }}
                  >
                    <span className="flex items-center gap-1.5 text-white/92 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-white shrink-0">
                      <strong>{item.count}</strong>台{' '}
                      <span
                        className="text-sky-100/65"
                        style={{ fontSize: 'calc(var(--micro-fs) * 0.92)' }}
                      >
                        ({item.pct}%)
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </CockpitCard>
      </aside>

      {/* ===================== 中间底部：容器自适应四宫格「实时监控」（高度上限防遮挡 3D 主体） ===================== */}
      <div
        className="@container pointer-events-none absolute z-30 transition-all duration-300"
        style={{
          bottom: 'var(--edge-gap)',
          left: 'var(--center-left)',
          right: 'var(--center-right)',
        }}
      >
        <div
          className="pointer-events-auto mx-auto w-full"
          style={{
            // 三重协调约束：不超出中间舞台、宽屏合理封顶、同时受 --bottom-monitor-h 限制避免在超宽/矮屏挡住 3D 建筑
            maxWidth: 'min(100%, clamp(460px, 50vw, 940px), calc(var(--bottom-monitor-h) * 5.0))',
          }}
        >
          <CockpitCard
            title="实时监控"
            icon={<Video className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
            isLowQuality={isLowQuality}
            rightExtra={
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateToManagement('iot-video-devices')}
                  className="text-sky-200 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  style={{ fontSize: 'var(--micro-fs)' }}
                  title="后台配置四宫格实时监控摄像机"
                >
                  <Settings className="w-3 h-3" />
                  <span>配置镜头</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsQuadFullscreen(true)}
                  className="text-sky-200 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                  style={{ fontSize: 'var(--micro-fs)' }}
                  title="页面内全屏监控"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>全屏</span>
                </button>
              </div>
            }
            className="!h-auto"
          >
            {/* 容器宽度 >= 440px 横向四联屏；极窄窗口自动切换 2x2 网格保证清晰可点 */}
            <div className="grid grid-cols-2 @[440px]:grid-cols-4 gap-[clamp(6px,0.55vw,10px)]">
              {quadCameras.map((cam, idx) => {
                const slotKey = `${cam.id}-${idx}`;
                const isPlaying = activePlayingSlotKey === slotKey;
                return (
                  <div
                    key={slotKey}
                    className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-950/90 border border-white/18 hover:border-sky-300/80 group transition-all shadow-sm"
                    style={{
                      maxHeight: 'calc(var(--bottom-monitor-h) - 46px)',
                    }}
                  >
                    <img
                      src={cam.snapshotImage}
                      alt={cam.name}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-all duration-300 ${
                        isPlaying
                          ? 'animate-cctv-live brightness-105 contrast-105'
                          : 'brightness-75 saturate-75'
                      }`}
                    />

                    {/* 未播放状态：鼠标移入时居中出现播放图标，点击后在宫格内开始实时播放（单路互斥） */}
                    {!isPlaying && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 group-hover:bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePlayingSlotKey(slotKey);
                          }}
                          className="w-9 h-9 rounded-full bg-sky-500/85 hover:bg-sky-400 text-white border border-white/40 shadow-[0_4px_16px_rgba(14,165,233,0.45)] flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95"
                          title={`播放 ${cam.name} 实时画面（将自动停止其他路播放）`}
                          aria-label={`播放 ${cam.name}`}
                        >
                          <Play className="w-4 h-4 fill-white translate-x-[1px]" />
                        </button>
                      </div>
                    )}

                    {/* 播放中状态：鼠标移入时提供暂停与单路放大弹窗控制 */}
                    {isPlaying && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePlayingSlotKey(null);
                            }}
                            className="w-8 h-8 rounded-full bg-slate-900/80 hover:bg-slate-800 text-white border border-white/30 flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                            title="暂停实时画面"
                            aria-label={`暂停 ${cam.name}`}
                          >
                            <Pause className="w-3.5 h-3.5 fill-white" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveStreamCamera(cam);
                            }}
                            className="w-8 h-8 rounded-full bg-sky-500/80 hover:bg-sky-400 text-white border border-white/35 flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                            title="单路放大查看"
                            aria-label={`放大查看 ${cam.name}`}
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 顶部 OSD */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 px-1.5 py-0.5 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between text-[9px] font-mono z-20">
                      <span className="text-white font-bold flex items-center gap-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isPlaying ? 'bg-rose-500 animate-pulse' : 'bg-slate-400'
                          }`}
                        />
                        {isPlaying ? `LIVE · ${cam.id}` : cam.id}
                      </span>
                      <span className="text-slate-100/90 tabular-nums hidden @[620px]:inline">
                        {isPlaying ? clockInfo.time : '未播放'}
                      </span>
                    </div>

                    {/* 底部区域标签 */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-1 z-20">
                      <span className="text-[9.5px] text-white/95 truncate font-medium">
                        {cam.zone}
                      </span>
                      {isPlaying && (
                        <span className="text-[8.5px] font-mono text-emerald-300 shrink-0">
                          25FPS
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CockpitCard>
        </div>
      </div>

      {/* ===================== 实时监控：页面内全屏四宫格（平均占满页面） ===================== */}
      {isQuadFullscreen && (
        <div className="fixed inset-0 z-[45] bg-[#04121d]/96 backdrop-blur-md flex flex-col p-3 sm:p-4 gap-2.5">
          {/* 顶部全屏工具栏 */}
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#092234]/90 border border-sky-300/25 shadow-lg">
            <div className="flex items-center gap-2.5 min-w-0">
              <Video className="w-4 h-4 text-sky-300 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide truncate">
                实时监控 · 四宫格全屏视图
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-300/30 text-[11px] font-mono text-sky-200 tabular-nums shrink-0">
                {(() => {
                  const activeCam = quadCameras.find(
                    (c, i) => activePlayingSlotKey === `${c.id}-${i}`
                  );
                  return activeCam
                    ? `正在播放：${activeCam.id}（单路模式）`
                    : '未播放 · 单路模式';
                })()}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsQuadFullscreen(false);
                  onNavigateToManagement('iot-video-devices');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-xs text-sky-100 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                title="后台配置四宫格实时监控摄像机"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>配置镜头</span>
              </button>
              <button
                type="button"
                onClick={() => setIsQuadFullscreen(false)}
                className="px-3 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/45 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
                title="退出页面内全屏 (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>退出全屏</span>
              </button>
            </div>
          </div>

          {/* 2×2 四宫格平均占满页面剩余区域 */}
          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-2.5">
            {quadCameras.map((cam, idx) => {
              const slotKey = `${cam.id}-${idx}`;
              const isPlaying = activePlayingSlotKey === slotKey;
              return (
                <div
                  key={`fs-${slotKey}`}
                  className="relative w-full h-full min-h-0 min-w-0 rounded-xl overflow-hidden bg-slate-950 border border-sky-300/25 hover:border-sky-300/75 group transition-colors shadow-xl"
                >
                  <img
                    src={cam.snapshotImage}
                    alt={cam.name}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-all duration-300 ${
                      isPlaying
                        ? 'animate-cctv-live brightness-105 contrast-105'
                        : 'brightness-75 saturate-75'
                    }`}
                  />

                  {/* 未播放状态：鼠标悬停出现播放图标，点击在宫格内开始实时播放（单路互斥） */}
                  {!isPlaying && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/20 group-hover:bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePlayingSlotKey(slotKey);
                        }}
                        className="w-14 h-14 rounded-full bg-sky-500/85 hover:bg-sky-400 text-white border border-white/45 shadow-[0_6px_24px_rgba(14,165,233,0.5)] flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95"
                        title={`播放 ${cam.name} 实时画面（将自动停止其他路播放）`}
                        aria-label={`播放 ${cam.name}`}
                      >
                        <Play className="w-6 h-6 fill-white translate-x-[2px]" />
                      </button>
                      <span className="text-xs font-medium text-white/90 bg-slate-950/70 px-2.5 py-0.5 rounded-full">
                        点击开始实时播放
                      </span>
                    </div>
                  )}

                  {/* 播放中状态：鼠标悬停显示暂停与单路放大控制 */}
                  {isPlaying && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePlayingSlotKey(null);
                          }}
                          className="w-12 h-12 rounded-full bg-slate-900/85 hover:bg-slate-800 text-white border border-white/35 flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                          title="暂停实时画面"
                          aria-label={`暂停 ${cam.name}`}
                        >
                          <Pause className="w-5 h-5 fill-white" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveStreamCamera(cam);
                          }}
                          className="w-12 h-12 rounded-full bg-sky-500/85 hover:bg-sky-400 text-white border border-white/40 flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                          title="单路放大查看"
                          aria-label={`放大查看 ${cam.name}`}
                        >
                          <Maximize2 className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 顶部 OSD */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 px-3 py-2 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between text-xs font-mono z-20">
                    <span className="text-white font-bold flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPlaying ? 'bg-rose-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      {isPlaying ? `LIVE · ${cam.code}` : `${cam.code} · 未播放`}
                    </span>
                    <span className="text-slate-100 tabular-nums">
                      {isPlaying ? `${clockInfo.date} ${clockInfo.time}` : '待机预览'}
                    </span>
                  </div>

                  {/* 底部点位名称与实时流参数 */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-2 z-20">
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-xs sm:text-sm text-white font-semibold truncate">
                        {cam.name}
                      </span>
                      <span className="text-[11px] text-sky-200/90 truncate hidden sm:inline">
                        {cam.zone}
                      </span>
                    </div>
                    {isPlaying ? (
                      <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                        25 FPS · H.265
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-300/80 shrink-0">
                        悬停点击播放
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== 点击地图摄像机/实时监控打开的视频流弹窗 ===================== */}
      <CameraStreamModal
        camera={activeStreamCamera}
        onClose={() => setActiveStreamCamera(null)}
      />
    </div>
  );
};
