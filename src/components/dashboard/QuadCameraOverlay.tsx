import React, { useState, useEffect } from 'react';
import { CameraPoint, QuadCorner, QuadVideoConfig } from '../../types/deer';
import {
  Video,
  Maximize2,
  Settings,
  Minimize2,
  Grid2x2,
  ArrowUpLeft,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowDownRight,
} from 'lucide-react';

interface QuadCameraOverlayProps {
  cameras: CameraPoint[];
  quadConfig: QuadVideoConfig;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  onChangeCorner: (corner: QuadCorner) => void;
  onToggleVisible: (visible: boolean) => void;
  onOpenCameraStream: (camera: CameraPoint) => void;
  onNavigateToConfig: () => void;
}

export const QuadCameraOverlay: React.FC<QuadCameraOverlayProps> = ({
  cameras,
  quadConfig,
  showLeftPanel,
  showRightPanel,
  onChangeCorner,
  onToggleVisible,
  onOpenCameraStream,
  onNavigateToConfig,
}) => {
  const [liveClock, setLiveClock] = useState('');

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setLiveClock(`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const quadCameras = quadConfig.cameraIds.map(
    (id, idx) => cameras.find((c) => c.id === id) || cameras[idx] || cameras[0]
  );

  // 动态计算四角定位（智能避让左右数据面板，保证四个角都清晰可见且不互相遮挡）
  const getCornerPositionStyle = (): React.CSSProperties => {
    const leftOffset = showLeftPanel ? 320 : 16;
    const rightOffset = showRightPanel ? 320 : 16;

    switch (quadConfig.corner) {
      case 'top-left':
        return { top: 62, left: leftOffset };
      case 'top-right':
        return { top: 16, right: rightOffset };
      case 'bottom-left':
        return { bottom: 16, left: leftOffset };
      case 'bottom-right':
      default:
        return { bottom: 16, right: rightOffset };
    }
  };

  const cornerLabels: Record<QuadCorner, string> = {
    'top-left': '左上角',
    'top-right': '右上角',
    'bottom-left': '左下角',
    'bottom-right': '右下角',
  };

  if (!quadConfig.visible) {
    return (
      <button
        onClick={() => onToggleVisible(true)}
        style={getCornerPositionStyle()}
        className="interactive-control absolute z-35 bg-[#081b26]/95 hover:bg-[#0d2a3a] border border-cyan-500/50 text-cyan-200 px-3 py-2 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold cursor-pointer backdrop-blur-md transition-all"
      >
        <Grid2x2 className="w-4 h-4 text-cyan-400" />
        <span>展开四宫格监控 ({cornerLabels[quadConfig.corner]})</span>
      </button>
    );
  }

  return (
    <div
      style={getCornerPositionStyle()}
      className="interactive-control absolute z-35 w-[372px] bg-[#071822]/95 backdrop-blur-md rounded-xl border border-cyan-500/45 shadow-2xl overflow-hidden transition-all duration-300"
    >
      {/* 顶栏：标题 + 四角切换按钮 + 后台配置 + 收起 */}
      <div className="px-3 py-2 bg-[#0a212e] border-b border-cyan-500/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Video className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-xs font-bold text-cyan-200 whitespace-nowrap">四宫格实时监控</span>
          <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">
            · {cornerLabels[quadConfig.corner]}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* 四角位置切换器 */}
          <div
            className="flex items-center bg-[#06131c] border border-cyan-500/25 rounded-md p-0.5"
            title="切换四宫格所在大屏角落"
          >
            {(
              [
                { key: 'top-left', icon: ArrowUpLeft, title: '停靠左上角' },
                { key: 'top-right', icon: ArrowUpRight, title: '停靠右上角' },
                { key: 'bottom-left', icon: ArrowDownLeft, title: '停靠左下角' },
                { key: 'bottom-right', icon: ArrowDownRight, title: '停靠右下角' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = quadConfig.corner === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => onChangeCorner(item.key)}
                  title={item.title}
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    active ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-cyan-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                </button>
              );
            })}
          </div>

          <button
            onClick={onNavigateToConfig}
            className="p-1.5 rounded-md bg-[#06131c] hover:bg-cyan-900/60 border border-cyan-500/25 text-cyan-300 transition-colors cursor-pointer"
            title="前往后台配置四宫格摄像机"
          >
            <Settings className="w-3 h-3" />
          </button>

          <button
            onClick={() => onToggleVisible(false)}
            className="p-1.5 rounded-md bg-[#06131c] hover:bg-slate-800 border border-cyan-500/25 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="最小化四宫格"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 2×2 四宫格视频画面 */}
      <div className="p-1.5 grid grid-cols-2 gap-1.5 bg-[#040d13]">
        {quadCameras.map((cam, idx) => (
          <div
            key={`${cam.id}-${idx}`}
            onClick={() => onOpenCameraStream(cam)}
            className="relative aspect-video rounded-lg overflow-hidden bg-slate-950 border border-cyan-500/25 hover:border-cyan-400 cursor-pointer group"
          >
            <img
              src={cam.snapshotImage}
              alt={cam.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />

            {/* 顶部OSD */}
            <div className="absolute inset-x-0 top-0 px-1.5 py-1 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between text-[9px] font-mono">
              <span className="text-white font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                {cam.id}
              </span>
              <span className="text-slate-200 tabular-nums">{liveClock}</span>
            </div>

            {/* 底部点位名称 */}
            <div className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-1">
              <span className="text-[10px] text-slate-100 font-medium truncate">
                {cam.zone}
              </span>
              <Maximize2 className="w-2.5 h-2.5 text-cyan-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
