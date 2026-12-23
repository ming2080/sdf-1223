import React, { useState, useCallback, useEffect } from 'react';
import { BaseStationZone, CameraPoint } from '../../types/deer';
import {
  DeerFarm3DScene,
  PickedModelCoordinate,
  ThreeCameraPreset,
} from '../dashboard/DeerFarm3DScene';
import { X, Crosshair, Check, RotateCcw, MapPin } from 'lucide-react';

interface ModelCoordinatePickerModalProps {
  open: boolean;
  baseStations: BaseStationZone[];
  cameras?: CameraPoint[];
  initialCoord: PickedModelCoordinate | null;
  deviceLabel?: string;
  onCancel: () => void;
  onConfirm: (coord: PickedModelCoordinate) => void;
}

export const ModelCoordinatePickerModal: React.FC<ModelCoordinatePickerModalProps> = ({
  open,
  baseStations,
  cameras = [],
  initialCoord,
  deviceLabel,
  onCancel,
  onConfirm,
}) => {
  const [selectedCoord, setSelectedCoord] = useState<PickedModelCoordinate | null>(initialCoord);
  const [cameraPreset, setCameraPreset] = useState<ThreeCameraPreset | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedCoord(initialCoord);
    }
  }, [open, initialCoord]);

  const handleProjectedUpdate = useCallback(() => {
    // 选点弹窗无需 2D DOM 投影浮标，保持空回调零开销
  }, []);

  const handleCanvasBackgroundClick = useCallback(() => {
    // 选点模式下点击由 onPickCoordinate 处理
  }, []);

  if (!open) return null;

  const handleResetView = () => {
    setCameraPreset({
      id: 'reset',
      targetPct: { x: 50, y: 42 },
      distance: 66,
      polarAngle: 0.96,
      azimuthAngle: 0,
      nonce: Date.now(),
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[60] p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Crosshair className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                三维模型地图选点{deviceLabel ? ` · ${deviceLabel}` : ''}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                在三维场区模型上直接单击目标安装位置，系统将自动采集并返回三维模型坐标 (X, Y, Z)；支持鼠标拖拽旋转与滚轮缩放。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3D 交互画布 */}
        <div className="relative w-full h-[460px] bg-[#16344d]">
          <DeerFarm3DScene
            baseStations={baseStations}
            cameras={cameras}
            deers={[]}
            showDeerLayer={false}
            showRegionLayer={true}
            isPlayingTrack={false}
            trackProgress={0}
            cameraPreset={cameraPreset}
            autoCruise={false}
            qualityMode="low"
            onProjectedUpdate={handleProjectedUpdate}
            onCanvasBackgroundClick={handleCanvasBackgroundClick}
            pickCoordinateMode={true}
            pickedMarker={
              selectedCoord
                ? { x: selectedCoord.x, y: selectedCoord.y, z: selectedCoord.z }
                : null
            }
            onPickCoordinate={(coord) => setSelectedCoord(coord)}
          />

          {/* 左上角操作提示 */}
          <div className="absolute top-3 left-3 bg-slate-900/75 backdrop-blur-xs text-white text-xs px-3 py-2 rounded-lg border border-white/15 pointer-events-none flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>单击三维地形即可添加或更新设备坐标</span>
          </div>

          {/* 右上角复位视角 */}
          <button
            type="button"
            onClick={handleResetView}
            className="absolute top-3 right-3 px-2.5 py-1.5 bg-slate-900/75 hover:bg-slate-900/90 backdrop-blur-xs text-white text-xs rounded-lg border border-white/15 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-emerald-300" />
            <span>复位视角</span>
          </button>

          {/* 底部当前选中坐标悬浮条 */}
          <div className="absolute bottom-3 left-3 right-3 bg-slate-900/80 backdrop-blur-xs text-white px-4 py-2.5 rounded-xl border border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300">当前拾取三维坐标：</span>
              {selectedCoord ? (
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  X: {selectedCoord.x.toFixed(1)} , Y: {selectedCoord.y.toFixed(1)} , Z:{' '}
                  {selectedCoord.z.toFixed(1)}
                </span>
              ) : (
                <span className="text-amber-300">暂未选点，请点击地图任意位置</span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">左键拖拽旋转 · 右键平移 · 滚轮缩放</span>
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
          <div className="text-slate-500">
            确认后将自动回填三维模型坐标，并在大屏三维场景中同步更新该设备点位。
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!selectedCoord}
              onClick={() => {
                if (selectedCoord) onConfirm(selectedCoord);
              }}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>确认使用该坐标</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
