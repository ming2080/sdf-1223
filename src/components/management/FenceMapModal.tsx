import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  BaseStationZone,
  CameraPoint,
  DeviceInfo,
  ElectronicFenceCircle,
  ElectronicFenceDeviceRef,
  ElectronicFencePoint,
  ElectronicFenceRecord,
  ElectronicFenceShape,
} from '../../types/deer';
import {
  X,
  Undo2,
  Trash2,
  Check,
  Radio,
  Video,
  Thermometer,
  Compass,
  Layers,
  Crosshair,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface FenceMapModalProps {
  open: boolean;
  mode: 'draw' | 'view';
  shape: ElectronicFenceShape;
  color: string;
  fenceName?: string;
  fenceCode?: string;
  fenceType?: string;
  initialPoints?: ElectronicFencePoint[];
  initialCircle?: ElectronicFenceCircle;
  existingFences?: ElectronicFenceRecord[];
  baseStations: BaseStationZone[];
  cameras: CameraPoint[];
  devices: DeviceInfo[];
  onCancel: () => void;
  onConfirm?: (result: {
    points: ElectronicFencePoint[];
    circle?: ElectronicFenceCircle;
    detectedDevices: ElectronicFenceDeviceRef[];
  }) => void;
}

interface MapDevicePoint extends ElectronicFenceDeviceRef {
  x: number;
  y: number;
  kind: 'base_station' | 'camera' | 'env';
}

// 地图逻辑尺寸对应真实场区尺度（220m × 160m）
const FARM_WIDTH_M = 220;
const FARM_HEIGHT_M = 160;

// 射线法判断点是否在多边形内部
function isPointInPolygon(px: number, py: number, pts: ElectronicFencePoint[]): boolean {
  if (pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInCircle(px: number, py: number, c?: ElectronicFenceCircle): boolean {
  if (!c || c.radius <= 0) return false;
  return Math.hypot(px - c.cx, py - c.cy) <= c.radius;
}

export function estimateFenceAreaSqm(
  shape: ElectronicFenceShape,
  points: ElectronicFencePoint[],
  circle?: ElectronicFenceCircle
): number {
  if (shape === '圆形') {
    if (!circle || circle.radius <= 0) return 0;
    const rx = (circle.radius / 100) * FARM_WIDTH_M;
    const ry = (circle.radius / 80) * FARM_HEIGHT_M;
    return Math.round(Math.PI * rx * ry);
  }
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    const next = points[(i + 1) % points.length];
    const x1 = (cur.x / 100) * FARM_WIDTH_M;
    const y1 = (cur.y / 80) * FARM_HEIGHT_M;
    const x2 = (next.x / 100) * FARM_WIDTH_M;
    const y2 = (next.y / 80) * FARM_HEIGHT_M;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.round(Math.abs(sum) / 2);
}

export const FenceMapModal: React.FC<FenceMapModalProps> = ({
  open,
  mode,
  shape,
  color,
  fenceName,
  fenceCode,
  fenceType,
  initialPoints = [],
  initialCircle,
  existingFences = [],
  baseStations,
  cameras,
  devices,
  onCancel,
  onConfirm,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const effectiveColor = color || '#3b82f6';

  const [points, setPoints] = useState<ElectronicFencePoint[]>(initialPoints);
  const [polygonClosed, setPolygonClosed] = useState<boolean>(
    shape === '自定义' ? initialPoints.length >= 3 : initialPoints.length === 4
  );
  const [circle, setCircle] = useState<ElectronicFenceCircle | undefined>(initialCircle);
  const [hoverPoint, setHoverPoint] = useState<ElectronicFencePoint | null>(null);
  const [rectStart, setRectStart] = useState<ElectronicFencePoint | null>(null);
  const [circleDrawingCenter, setCircleDrawingCenter] = useState<ElectronicFencePoint | null>(null);
  const [showOtherFences, setShowOtherFences] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setPoints(initialPoints);
    setPolygonClosed(shape === '自定义' ? initialPoints.length >= 3 : initialPoints.length === 4);
    setCircle(initialCircle);
    setHoverPoint(null);
    setRectStart(null);
    setCircleDrawingCenter(null);
  }, [open, shape, initialPoints, initialCircle]);

  // 汇总场区所有带坐标的物联设备（基站、摄像头、环境箱）
  const mapDevices = useMemo<MapDevicePoint[]>(() => {
    const list: MapDevicePoint[] = [];
    baseStations.forEach((bs) => {
      list.push({
        id: bs.id,
        code: bs.code,
        name: bs.name,
        category: '定位基站',
        location: bs.installLocation || bs.shortLabel,
        status: bs.status || 'online',
        x: bs.x,
        y: bs.y,
        kind: 'base_station',
      });
    });
    cameras.forEach((cam) => {
      list.push({
        id: cam.id,
        code: cam.code,
        name: cam.name,
        category: '视频摄像头',
        location: cam.installLocation || cam.zone,
        status: cam.status,
        x: cam.x,
        y: cam.y,
        kind: 'camera',
      });
    });
    devices
      .filter((d) => d.category === '环境设备' && typeof d.mapX === 'number' && typeof d.mapY === 'number')
      .forEach((env) => {
        list.push({
          id: env.id,
          code: env.code,
          name: env.name,
          category: '环境设备',
          location: env.installLocation || env.houseName,
          status: env.status,
          x: env.mapX!,
          y: env.mapY!,
          kind: 'env',
        });
      });
    return list;
  }, [baseStations, cameras, devices]);

  // 检测落入当前绘制围栏内的关联设备
  const detectedDevices = useMemo<MapDevicePoint[]>(() => {
    if (shape === '圆形') {
      if (!circle || circle.radius < 1) return [];
      return mapDevices.filter((d) => isPointInCircle(d.x, d.y, circle));
    }
    if (!polygonClosed || points.length < 3) return [];
    return mapDevices.filter((d) => isPointInPolygon(d.x, d.y, points));
  }, [shape, circle, polygonClosed, points, mapDevices]);

  const detectedIds = useMemo(() => new Set(detectedDevices.map((d) => d.id)), [detectedDevices]);

  const isGeometryValid = useMemo(() => {
    if (shape === '圆形') return Boolean(circle && circle.radius >= 1.5);
    if (shape === '矩形') return points.length === 4 && polygonClosed;
    return points.length >= 3 && polygonClosed;
  }, [shape, circle, points, polygonClosed]);

  const estimatedArea = useMemo(
    () => (isGeometryValid ? estimateFenceAreaSqm(shape, points, circle) : 0),
    [isGeometryValid, shape, points, circle]
  );

  if (!open) return null;

  const getSvgCoords = (e: React.MouseEvent<SVGSVGElement>): ElectronicFencePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 50, y: 40 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(ctm.inverse());
      return {
        x: Math.max(1, Math.min(99, Number(svgPt.x.toFixed(1)))),
        y: Math.max(1, Math.min(79, Number(svgPt.y.toFixed(1)))),
      };
    }
    const rect = svg.getBoundingClientRect();
    const x = Math.max(1, Math.min(99, Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1))));
    const y = Math.max(1, Math.min(79, Number((((e.clientY - rect.top) / rect.height) * 80).toFixed(1))));
    return { x, y };
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mode !== 'draw') return;
    const pt = getSvgCoords(e);

    if (shape === '自定义') {
      if (polygonClosed) {
        // 重新绘制
        setPoints([pt]);
        setPolygonClosed(false);
        return;
      }
      // 点击起点附近自动闭合
      if (points.length >= 3 && Math.hypot(pt.x - points[0].x, pt.y - points[0].y) < 3.2) {
        setPolygonClosed(true);
        return;
      }
      setPoints((prev) => [...prev, pt]);
      return;
    }

    if (shape === '矩形') {
      if (!rectStart) {
        setRectStart(pt);
        setPoints([]);
        setPolygonClosed(false);
      } else {
        const minX = Math.min(rectStart.x, pt.x);
        const maxX = Math.max(rectStart.x, pt.x);
        const minY = Math.min(rectStart.y, pt.y);
        const maxY = Math.max(rectStart.y, pt.y);
        if (maxX - minX >= 2 && maxY - minY >= 2) {
          setPoints([
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
          ]);
          setPolygonClosed(true);
        }
        setRectStart(null);
      }
      return;
    }

    if (shape === '圆形') {
      if (!circleDrawingCenter) {
        setCircleDrawingCenter(pt);
        setCircle({ cx: pt.x, cy: pt.y, radius: 0 });
      } else {
        const radius = Number(Math.max(2, Math.hypot(pt.x - circleDrawingCenter.x, pt.y - circleDrawingCenter.y)).toFixed(1));
        setCircle({ cx: circleDrawingCenter.x, cy: circleDrawingCenter.y, radius });
        setCircleDrawingCenter(null);
      }
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mode !== 'draw') return;
    setHoverPoint(getSvgCoords(e));
  };

  const handleUndo = () => {
    if (shape === '自定义') {
      if (polygonClosed) {
        setPolygonClosed(false);
      } else {
        setPoints((prev) => prev.slice(0, -1));
      }
    } else if (shape === '矩形') {
      setRectStart(null);
      setPoints([]);
      setPolygonClosed(false);
    } else if (shape === '圆形') {
      setCircleDrawingCenter(null);
      setCircle(undefined);
    }
  };

  const handleClear = () => {
    setPoints([]);
    setPolygonClosed(false);
    setCircle(undefined);
    setRectStart(null);
    setCircleDrawingCenter(null);
  };

  const handleClosePolygon = () => {
    if (shape === '自定义' && points.length >= 3) {
      setPolygonClosed(true);
    }
  };

  const handleConfirm = () => {
    if (!isGeometryValid || !onConfirm) return;
    const refs: ElectronicFenceDeviceRef[] = detectedDevices.map(
      ({ id, code, name, category, location, status }) => ({
        id,
        code,
        name,
        category,
        location,
        status,
      })
    );
    onConfirm({
      points: shape === '圆形' ? [] : points,
      circle: shape === '圆形' ? circle : undefined,
      detectedDevices: refs,
    });
  };

  // 实时预览矩形点
  const previewRectPoints =
    shape === '矩形' && rectStart && hoverPoint
      ? [
          { x: Math.min(rectStart.x, hoverPoint.x), y: Math.min(rectStart.y, hoverPoint.y) },
          { x: Math.max(rectStart.x, hoverPoint.x), y: Math.min(rectStart.y, hoverPoint.y) },
          { x: Math.max(rectStart.x, hoverPoint.x), y: Math.max(rectStart.y, hoverPoint.y) },
          { x: Math.min(rectStart.x, hoverPoint.x), y: Math.max(rectStart.y, hoverPoint.y) },
        ]
      : null;

  // 实时预览圆形
  const previewCircle =
    shape === '圆形' && circleDrawingCenter && hoverPoint
      ? {
          cx: circleDrawingCenter.x,
          cy: circleDrawingCenter.y,
          radius: Math.max(1, Math.hypot(hoverPoint.x - circleDrawingCenter.x, hoverPoint.y - circleDrawingCenter.y)),
        }
      : circle;

  const drawGuideText =
    shape === '自定义'
      ? polygonClosed
        ? '多边形围栏已闭合，点击“确认围栏范围”保存，或点击画布重新绘制'
        : points.length < 3
        ? `请在地图上依次点击添加围栏顶点（已添加 ${points.length} 个点，至少需要 3 个顶点）`
        : `已添加 ${points.length} 个顶点，点击起始红圈或右上角“闭合围栏”完成绘制`
      : shape === '矩形'
      ? rectStart
        ? '请再次点击确定矩形对角顶点'
        : '请在地图上依次点击矩形的两个对角顶点完成绘制'
      : circleDrawingCenter
      ? '移动鼠标调整半径，再次点击确认圆形围栏边界'
      : '请先点击确定圆心位置，再移动鼠标并点击确定围栏半径';

  return (
    <div
      className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center z-[70] p-4"
      onClick={onCancel}
    >
      <div
        className={`bg-white rounded-2xl border border-[#d6e4db] shadow-2xl overflow-hidden flex flex-col transition-all ${
          isFullscreen ? 'w-[96vw] h-[94vh]' : 'w-full max-w-5xl max-h-[90vh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
              style={{ backgroundColor: effectiveColor }}
            >
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {mode === 'draw'
                    ? `绘制电子围栏 · ${shape}`
                    : `查看围栏 · ${fenceName || '未命名围栏'}`}
                </h3>
                {fenceCode && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {fenceCode}
                  </span>
                )}
                {fenceType && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-blue-50 text-blue-600 font-medium">
                    {fenceType}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {mode === 'draw'
                  ? drawGuideText
                  : '展示该电子围栏在南平庭春鹿业场区内的空间范围及自动关联的物联设备分布'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowOtherFences((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                showOtherFences
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 font-medium'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>其他围栏</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              title={isFullscreen ? '退出全屏' : '全屏展示'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              title="关闭"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 主体：左侧交互场区地图 + 右侧参数与关联设备 */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* 场区平面图绘制/查看区 */}
          <div className="flex-1 relative bg-[#eaf3ed] overflow-hidden flex flex-col min-h-[380px]">
            {/* 绘制工具条 */}
            {mode === 'draw' && (
              <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="bg-slate-900/80 backdrop-blur-xs text-white text-xs px-3 py-1.5 rounded-lg border border-white/15 flex items-center gap-2 pointer-events-auto">
                  <Crosshair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>当前模式：{shape}围栏</span>
                  {hoverPoint && (
                    <span className="font-mono text-[11px] text-slate-300 border-l border-white/20 pl-2">
                      ({hoverPoint.x.toFixed(1)}, {hoverPoint.y.toFixed(1)})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pointer-events-auto">
                  {shape === '自定义' && !polygonClosed && points.length >= 3 && (
                    <button
                      type="button"
                      onClick={handleClosePolygon}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>闭合围栏</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-white text-slate-700 border border-slate-200 text-xs font-medium inline-flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>撤销</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-medium inline-flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>清空重绘</span>
                  </button>
                </div>
              </div>
            )}

            {/* SVG 场区电子地图 */}
            <svg
              ref={svgRef}
              viewBox="0 0 100 80"
              preserveAspectRatio="xMidYMid meet"
              onClick={handleSvgClick}
              onMouseMove={handleSvgMouseMove}
              onMouseLeave={() => setHoverPoint(null)}
              className={`w-full h-full select-none ${mode === 'draw' ? 'cursor-crosshair' : 'cursor-default'}`}
            >
              <defs>
                <pattern id="fence-grid" width="5" height="5" patternUnits="userSpaceOnUse">
                  <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#cde0d4" strokeWidth="0.18" />
                </pattern>
                <linearGradient id="mountain-bg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c9e4d0" />
                  <stop offset="100%" stopColor="#e5f2e9" />
                </linearGradient>
              </defs>

              {/* 底图网格 */}
              <rect x="0" y="0" width="100" height="80" fill="#eef6f0" />
              <rect x="0" y="0" width="100" height="80" fill="url(#fence-grid)" />

              {/* 后山林地地形轮廓 */}
              <path
                d="M 10 31 Q 22 9 48 5 Q 76 8 88 30 Q 70 28 50 26 Q 28 29 10 31 Z"
                fill="url(#mountain-bg)"
                stroke="#9bc7ab"
                strokeWidth="0.35"
                strokeDasharray="1.2 0.8"
              />
              <text x="50" y="18" textAnchor="middle" fontSize="2.2" fill="#2f6f4e" fontWeight="600" opacity="0.75">
                北侧后山生态放牧林区
              </text>

              {/* 中央通道与道路 */}
              <path
                d="M 28 44 L 68 44 M 47 28 L 47 68"
                stroke="#cbd5e1"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.7"
              />
              <text x="47" y="64" textAnchor="middle" fontSize="1.8" fill="#64748b">
                通道识别门禁区
              </text>

              {/* 4栋鹿舍建筑轮廓 */}
              {[
                { label: '1号种公鹿舍', x: 35.5, y: 34.5, w: 9, h: 7, fill: '#dbeafe', stroke: '#60a5fa' },
                { label: '2号繁育母鹿舍', x: 48.5, y: 34.5, w: 9, h: 7, fill: '#d1fae5', stroke: '#34d399' },
                { label: '3号育成鹿舍', x: 35.5, y: 46.5, w: 9, h: 7, fill: '#fef3c7', stroke: '#f59e0b' },
                { label: '4号观察隔离舍', x: 48.5, y: 46.5, w: 9, h: 7, fill: '#ffe4e6', stroke: '#fb7185' },
              ].map((h) => (
                <g key={h.label}>
                  <rect
                    x={h.x}
                    y={h.y}
                    width={h.w}
                    height={h.h}
                    rx="0.8"
                    fill={h.fill}
                    stroke={h.stroke}
                    strokeWidth="0.35"
                    opacity="0.85"
                  />
                  <text
                    x={h.x + h.w / 2}
                    y={h.y + h.h / 2 + 0.6}
                    textAnchor="middle"
                    fontSize="1.45"
                    fill="#334155"
                    fontWeight="600"
                  >
                    {h.label}
                  </text>
                </g>
              ))}

              {/* 南坡林地参考区 */}
              <path
                d="M 62 56 Q 77 53 86 68 Q 74 74 63 70 Z"
                fill="#fef9c3"
                stroke="#eab308"
                strokeWidth="0.28"
                strokeDasharray="1 0.8"
                opacity="0.55"
              />
              <text x="74" y="65" textAnchor="middle" fontSize="1.7" fill="#a16207" opacity="0.8">
                南坡陡崖区
              </text>

              {/* 其他已有围栏（背景参考） */}
              {showOtherFences &&
                existingFences.map((f) => {
                  if (f.shape === '圆形' && f.circle) {
                    return (
                      <g key={f.id} opacity={f.enabled ? 0.42 : 0.2}>
                        <circle
                          cx={f.circle.cx}
                          cy={f.circle.cy}
                          r={f.circle.radius}
                          fill={f.color}
                          fillOpacity="0.15"
                          stroke={f.color}
                          strokeWidth="0.35"
                          strokeDasharray="1.2 0.8"
                        />
                        <text
                          x={f.circle.cx}
                          y={f.circle.cy - f.circle.radius - 0.8}
                          textAnchor="middle"
                          fontSize="1.5"
                          fill={f.color}
                          fontWeight="600"
                        >
                          {f.name}
                        </text>
                      </g>
                    );
                  }
                  if (f.points.length >= 3) {
                    const polyStr = f.points.map((p) => `${p.x},${p.y}`).join(' ');
                    const cx = f.points.reduce((a, b) => a + b.x, 0) / f.points.length;
                    const cy = f.points.reduce((a, b) => a + b.y, 0) / f.points.length;
                    return (
                      <g key={f.id} opacity={f.enabled ? 0.42 : 0.2}>
                        <polygon
                          points={polyStr}
                          fill={f.color}
                          fillOpacity="0.14"
                          stroke={f.color}
                          strokeWidth="0.35"
                          strokeDasharray="1.2 0.8"
                        />
                        <text x={cx} y={cy} textAnchor="middle" fontSize="1.5" fill={f.color} fontWeight="600">
                          {f.name}
                        </text>
                      </g>
                    );
                  }
                  return null;
                })}

              {/* 当前绘制 / 查看的围栏 */}
              {shape === '圆形' && previewCircle && previewCircle.radius > 0 && (
                <g>
                  <circle
                    cx={previewCircle.cx}
                    cy={previewCircle.cy}
                    r={previewCircle.radius}
                    fill={effectiveColor}
                    fillOpacity="0.24"
                    stroke={effectiveColor}
                    strokeWidth="0.65"
                  />
                  <circle cx={previewCircle.cx} cy={previewCircle.cy} r="0.85" fill={effectiveColor} stroke="#fff" strokeWidth="0.3" />
                  {fenceName && (
                    <text
                      x={previewCircle.cx}
                      y={previewCircle.cy - 1.6}
                      textAnchor="middle"
                      fontSize="2"
                      fill="#0f172a"
                      fontWeight="700"
                    >
                      {fenceName}
                    </text>
                  )}
                </g>
              )}

              {shape === '矩形' && (previewRectPoints || (points.length === 4 && points)) && (
                <g>
                  <polygon
                    points={(previewRectPoints || points).map((p) => `${p.x},${p.y}`).join(' ')}
                    fill={effectiveColor}
                    fillOpacity="0.24"
                    stroke={effectiveColor}
                    strokeWidth="0.65"
                    strokeDasharray={previewRectPoints ? '1.2 0.8' : undefined}
                  />
                  {(previewRectPoints || points).map((p, idx) => (
                    <circle
                      key={idx}
                      cx={p.x}
                      cy={p.y}
                      r="0.8"
                      fill="#ffffff"
                      stroke={effectiveColor}
                      strokeWidth="0.4"
                    />
                  ))}
                </g>
              )}

              {shape === '自定义' && points.length > 0 && (
                <g>
                  {polygonClosed && points.length >= 3 ? (
                    <polygon
                      points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill={effectiveColor}
                      fillOpacity="0.24"
                      stroke={effectiveColor}
                      strokeWidth="0.65"
                    />
                  ) : (
                    <>
                      <polyline
                        points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke={effectiveColor}
                        strokeWidth="0.6"
                      />
                      {mode === 'draw' && hoverPoint && (
                        <line
                          x1={points[points.length - 1].x}
                          y1={points[points.length - 1].y}
                          x2={hoverPoint.x}
                          y2={hoverPoint.y}
                          stroke={effectiveColor}
                          strokeWidth="0.45"
                          strokeDasharray="1.2 0.8"
                        />
                      )}
                    </>
                  )}

                  {points.map((p, idx) => (
                    <g key={idx}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={idx === 0 && !polygonClosed && points.length >= 3 ? '1.35' : '0.85'}
                        fill={idx === 0 && !polygonClosed ? '#ef4444' : '#ffffff'}
                        stroke={effectiveColor}
                        strokeWidth="0.4"
                      />
                    </g>
                  ))}
                </g>
              )}

              {/* 场区物联设备点位 */}
              {mapDevices.map((dev) => {
                const isInside = detectedIds.has(dev.id);
                const fillColor =
                  dev.kind === 'base_station'
                    ? '#f97316'
                    : dev.kind === 'camera'
                    ? '#0284c7'
                    : '#059669';
                return (
                  <g key={dev.id}>
                    {isInside && (
                      <circle
                        cx={dev.x}
                        cy={dev.y}
                        r="2.1"
                        fill={effectiveColor}
                        fillOpacity="0.28"
                        stroke={effectiveColor}
                        strokeWidth="0.3"
                      />
                    )}
                    <circle
                      cx={dev.x}
                      cy={dev.y}
                      r={isInside ? '1.15' : '0.85'}
                      fill={fillColor}
                      stroke="#ffffff"
                      strokeWidth="0.3"
                    />
                    <title>{`${dev.name} (${dev.code}) - ${dev.category}`}</title>
                  </g>
                );
              })}
            </svg>

            {/* 左下角图例 */}
            <div className="absolute bottom-3 left-3 bg-white/92 backdrop-blur-xs border border-[#d6e4db] rounded-lg px-3 py-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-600 shadow-xs">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                定位基站 ({baseStations.length})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                视频摄像头 ({cameras.length})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                环境设备 ({mapDevices.filter((d) => d.kind === 'env').length})
              </span>
            </div>
          </div>

          {/* 右侧信息与关联设备面板 */}
          <div className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50/70 flex flex-col shrink-0">
            <div className="p-4 border-b border-slate-200/80 space-y-2.5 text-xs">
              <div className="font-bold text-slate-800">围栏空间参数</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                  <div className="text-[11px] text-slate-400">围栏形状</div>
                  <div className="font-semibold text-slate-800 mt-0.5">{shape}</div>
                </div>
                <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                  <div className="text-[11px] text-slate-400">覆盖面积(约)</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">
                    {estimatedArea > 0 ? `${estimatedArea.toLocaleString()} ㎡` : '--'}
                  </div>
                </div>
              </div>

              {shape === '圆形' && circle && circle.radius > 0 && mode === 'draw' && (
                <div className="bg-white rounded-lg p-2.5 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">微调半径</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {Math.round((circle.radius / 100) * FARM_WIDTH_M)} 米
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={35}
                    step={0.5}
                    value={circle.radius}
                    onChange={(e) =>
                      setCircle((prev) =>
                        prev ? { ...prev, radius: Number(e.target.value) } : prev
                      )
                    }
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
              )}

              <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                <div className="text-[11px] text-slate-400 mb-1">
                  {shape === '圆形' ? '圆心与半径坐标' : `顶点坐标 (${points.length} 个)`}
                </div>
                {shape === '圆形' ? (
                  circle && circle.radius > 0 ? (
                    <div className="font-mono text-[11px] text-slate-600">
                      中心 ({circle.cx.toFixed(1)}, {circle.cy.toFixed(1)}) · R={circle.radius.toFixed(1)}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">尚未绘制圆形围栏</div>
                  )
                ) : points.length > 0 ? (
                  <div className="max-h-20 overflow-y-auto space-y-0.5 font-mono text-[11px] text-slate-600">
                    {points.map((p, idx) => (
                      <div key={idx}>
                        P{idx + 1}: ({p.x.toFixed(1)}, {p.y.toFixed(1)})
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">尚未在地图上绘制顶点</div>
                )}
              </div>
            </div>

            {/* 围栏内自动识别的关联设备 */}
            <div className="flex-1 min-h-0 flex flex-col p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-800">围栏内关联设备</span>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 font-semibold">
                  {detectedDevices.length} 台
                </span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                {detectedDevices.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-6 text-slate-400 text-xs">
                    <Radio className="w-6 h-6 mb-1.5 opacity-40" />
                    <span>当前围栏范围内暂无物联设备</span>
                  </div>
                ) : (
                  detectedDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className="bg-white rounded-lg px-2.5 py-2 border border-slate-200/80 flex items-start gap-2 text-xs"
                    >
                      <div className="mt-0.5 shrink-0">
                        {dev.kind === 'base_station' ? (
                          <Radio className="w-3.5 h-3.5 text-orange-500" />
                        ) : dev.kind === 'camera' ? (
                          <Video className="w-3.5 h-3.5 text-sky-600" />
                        ) : (
                          <Thermometer className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-800 truncate">{dev.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono truncate">
                          {dev.code} · {dev.category}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 text-xs shrink-0">
          <div className="text-slate-500">
            {mode === 'draw'
              ? isGeometryValid
                ? `围栏绘制完成，自动识别围栏内 ${detectedDevices.length} 台关联设备`
                : '请先在左侧场区地图完成围栏绘制'
              : `共关联 ${detectedDevices.length} 台场区物联设备`}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
            >
              {mode === 'draw' ? '取消' : '关闭'}
            </button>
            {mode === 'draw' && (
              <button
                type="button"
                disabled={!isGeometryValid}
                onClick={handleConfirm}
                className="px-4 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 disabled:cursor-not-allowed text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>确认围栏范围</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
