import React, { useEffect, useMemo, useState } from 'react';
import { PassageReadRecord, PassageTimeConfig } from '../../types/deer';
import { computePassageStats } from '../../utils/passageStats';
import {
  ArrowRightLeft,
  Check,
  Clock,
  CopyCheck,
  Monitor,
  PlusCircle,
} from 'lucide-react';

interface PassageTimeConfigManagerProps {
  passageConfig: PassageTimeConfig;
  passageLogs: PassageReadRecord[];
  onUpdatePassageConfig: (next: PassageTimeConfig) => void;
  onSimulatePassageRead: (period: 'morning' | 'evening', duplicate?: boolean) => void;
  onGoToCockpit: () => void;
}

export const PassageTimeConfigManager: React.FC<PassageTimeConfigManagerProps> = ({
  passageConfig,
  passageLogs,
  onUpdatePassageConfig,
  onSimulatePassageRead,
  onGoToCockpit,
}) => {
  const [draftPassage, setDraftPassage] = useState<PassageTimeConfig>(passageConfig);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setDraftPassage(passageConfig);
  }, [passageConfig]);

  const passageStats = useMemo(
    () => computePassageStats(passageLogs, passageConfig),
    [passageLogs, passageConfig]
  );

  const showSavedNotice = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const handleSavePassageConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePassageConfig(draftPassage);
    showSavedNotice(
      `通道统计时段已保存生效：上午 ${draftPassage.morningStart}-${draftPassage.morningEnd} / 傍晚 ${draftPassage.eveningStart}-${draftPassage.eveningEnd}`
    );
  };

  return (
    <div className="space-y-4">
      {savedBanner && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            {savedBanner}
          </span>
          <button
            onClick={onGoToCockpit}
            className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Monitor className="w-3.5 h-3.5" />
            前往大屏核验
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#d6e4db] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
              通道识别器 · 外出 / 回栏统计时间段与去重配置
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              配置走道 RFID 通道识别读卡器的上午外出时段与傍晚回栏时段，系统自动按耳标 ID 去重并实时更新大屏统计。
            </p>
          </div>
          <button
            onClick={onGoToCockpit}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>前往大屏核验统计</span>
          </button>
        </div>

        <form onSubmit={handleSavePassageConfig} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-4 bg-[#f6faf7] border border-[#d6e4db] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-700" />
                A. 早上外出统计时段
              </span>
              <span className="text-[11px] font-mono text-cyan-700">默认 08:00 - 09:00</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">开始时间</label>
                <input
                  type="time"
                  value={draftPassage.morningStart}
                  onChange={(e) => setDraftPassage({ ...draftPassage, morningStart: e.target.value })}
                  className="w-full bg-white border border-[#d6e4db] rounded-lg px-2.5 py-1.5 font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">结束时间</label>
                <input
                  type="time"
                  value={draftPassage.morningEnd}
                  onChange={(e) => setDraftPassage({ ...draftPassage, morningEnd: e.target.value })}
                  className="w-full bg-white border border-[#d6e4db] rounded-lg px-2.5 py-1.5 font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#e2ede6] flex items-center justify-between text-xs">
              <span className="text-slate-600">
                原始读卡 <strong className="font-mono text-slate-900 tabular-nums">{passageStats.morningRawCount}</strong> 次
              </span>
              <span className="text-cyan-800 font-semibold">
                去重外出 <strong className="font-mono text-base tabular-nums">{passageStats.morningUniqueCount}</strong> 头
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#f6faf7] border border-[#d6e4db] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-700" />
                B. 傍晚回栏统计时段
              </span>
              <span className="text-[11px] font-mono text-emerald-700">默认 17:00 - 18:00</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1">开始时间</label>
                <input
                  type="time"
                  value={draftPassage.eveningStart}
                  onChange={(e) => setDraftPassage({ ...draftPassage, eveningStart: e.target.value })}
                  className="w-full bg-white border border-[#d6e4db] rounded-lg px-2.5 py-1.5 font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">结束时间</label>
                <input
                  type="time"
                  value={draftPassage.eveningEnd}
                  onChange={(e) => setDraftPassage({ ...draftPassage, eveningEnd: e.target.value })}
                  className="w-full bg-white border border-[#d6e4db] rounded-lg px-2.5 py-1.5 font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#e2ede6] flex items-center justify-between text-xs">
              <span className="text-slate-600">
                原始读卡 <strong className="font-mono text-slate-900 tabular-nums">{passageStats.eveningRawCount}</strong> 次
              </span>
              <span className="text-emerald-800 font-semibold">
                去重回栏 <strong className="font-mono text-base tabular-nums">{passageStats.eveningUniqueCount}</strong> 头
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">现场读卡与去重实时测试</div>
              <p className="text-[11px] text-slate-500">
                模拟同一耳标反复经过走道时，原始流水增加但去重后的外出/回栏头数保持精准不重复。
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSimulatePassageRead('morning', false);
                    showSavedNotice('模拟新鹿只于上午时段通过走道：去重外出数 +1');
                  }}
                  className="px-2.5 py-1.5 bg-white hover:bg-cyan-50 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-cyan-600" />
                  新鹿外出
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSimulatePassageRead('morning', true);
                    showSavedNotice('模拟已外出耳标重复刷卡：原始流水 +1，去重头数不变');
                  }}
                  className="px-2.5 py-1.5 bg-white hover:bg-amber-50 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CopyCheck className="w-3.5 h-3.5 text-amber-600" />
                  重复刷卡去重
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
            >
              保存时间段配置并同步大屏
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
