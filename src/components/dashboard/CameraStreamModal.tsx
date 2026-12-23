import React, { useState, useEffect, useRef } from 'react';
import { CameraPoint } from '../../types/deer';
import {
  X,
  Video,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ShieldCheck,
} from 'lucide-react';

interface CameraStreamModalProps {
  camera: CameraPoint | null;
  onClose: () => void;
}

export const CameraStreamModal: React.FC<CameraStreamModalProps> = ({
  camera,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [liveTime, setLiveTime] = useState('');
  const [zoomScale, setZoomScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setZoomScale(1);
    setImgFailed(false);
  }, [camera?.id]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setLiveTime(
        `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
          now.getHours()
        )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  if (!camera) return null;

  const toggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && modalRef.current && !document.fullscreenElement) {
        await modalRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // iFrame 环境如禁止原生 Fullscreen API，已由 isFullscreen 状态自动切换铺满视口模式
    }
  };

  const handleClose = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
    setIsFullscreen(false);
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center ${
        isFullscreen ? 'p-0' : 'p-4'
      }`}
      onClick={handleClose}
    >
      <div
        ref={modalRef}
        className={`bg-[#071620] border border-cyan-500/40 shadow-2xl overflow-hidden text-slate-100 flex flex-col ${
          isFullscreen
            ? 'w-screen h-screen rounded-none border-0'
            : 'w-full max-w-4xl rounded-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏：必要点位信息 + 缩放与全屏控制 + 关闭 */}
        <div className="px-5 py-3 bg-[#091f2c] border-b border-cyan-500/30 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Video className="w-4.5 h-4.5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white truncate">{camera.name}</h3>
                <span className="text-[11px] font-mono text-cyan-300 shrink-0">{camera.code}</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-2 truncate">
                <span>{camera.zone}</span>
                <span>·</span>
                <span>{camera.locationDesc}</span>
                <span>·</span>
                <span className="font-mono text-slate-300">{camera.ip}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-[#06131c] border border-cyan-500/30 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                className="px-2.5 py-1.5 text-slate-300 hover:text-white hover:bg-cyan-700/40 cursor-pointer"
                title="缩小画面"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono text-cyan-200 tabular-nums border-x border-cyan-500/20">
                {zoomScale.toFixed(2).replace(/\.00$/, '')}x
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="px-2.5 py-1.5 text-slate-300 hover:text-white hover:bg-cyan-700/40 cursor-pointer"
                title="放大画面"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-400/50 text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title={isFullscreen ? '退出全屏' : '全屏显示'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>退出全屏</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>全屏</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="关闭监控弹窗"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 主体视频画面与基础流媒体状态 */}
        <div className="p-4 bg-[#040c12] flex-1 min-h-0 flex flex-col justify-between">
          <div
            className={`relative w-full rounded-xl overflow-hidden bg-slate-950 border border-cyan-500/25 flex items-center justify-center ${
              isFullscreen ? 'flex-1 min-h-0' : 'aspect-video'
            }`}
          >
            {!imgFailed ? (
              <img
                src={camera.snapshotImage}
                alt={camera.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover transition-transform duration-200 ease-out"
                style={{
                  transform: `scale(${zoomScale})`,
                }}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-cyan-950 text-slate-300 gap-2">
                <Video className="w-10 h-10 text-cyan-400" />
                <span className="text-sm font-medium">{camera.name}</span>
                <span className="text-xs font-mono text-slate-400">{camera.streamUrl}</span>
              </div>
            )}

            {/* 顶部 OSD 基础叠加信息 */}
            <div className="absolute inset-x-0 top-0 px-3.5 py-2.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2 text-white">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="font-bold">LIVE</span>
                <span className="text-slate-300">{camera.id}</span>
                <span className="text-cyan-300">{camera.zone}</span>
              </div>
              <div className="text-slate-100 tabular-nums">{liveTime}</div>
            </div>

            {/* 底部流参数叠加 */}
            <div className="absolute inset-x-0 bottom-0 px-3.5 py-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between text-[11px] font-mono text-slate-200">
              <div className="flex items-center gap-3">
                <span>{camera.resolution}</span>
                <span>{camera.fps} FPS</span>
                <span>H.265</span>
              </div>
              <span>缩放 {zoomScale.toFixed(2).replace(/\.00$/, '')}x</span>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono shrink-0">
            <span className="truncate">RTSP: {camera.streamUrl}</span>
            <span className="text-emerald-400 font-sans flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              实时视频流在线
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
