import React, { useMemo, useState } from 'react';
import {
  BaseStationZone,
  CameraPoint,
  DeviceInfo,
  ElectronicFenceCircle,
  ElectronicFenceDeviceRef,
  ElectronicFencePoint,
  ElectronicFenceRecord,
  ElectronicFenceShape,
  ElectronicFenceType,
} from '../../types/deer';
import { FenceMapModal, estimateFenceAreaSqm } from './FenceMapModal';
import {
  Search,
  RotateCcw,
  Plus,
  X,
  Maximize2,
  Minimize2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Check,
  PenTool,
  Trash2,
  MapPin,
  Pencil,
  Eye,
} from 'lucide-react';

interface ElectronicFenceManagerProps {
  fences: ElectronicFenceRecord[];
  baseStations: BaseStationZone[];
  cameras: CameraPoint[];
  devices: DeviceInfo[];
  onSaveFence: (fence: ElectronicFenceRecord, isNew: boolean) => void;
  onToggleFenceStatus: (fenceId: string) => void;
}

const FENCE_TYPE_OPTIONS: ElectronicFenceType[] = [
  '作业区',
  '放牧区',
  '禁入区',
  '隔离区',
  '危险区',
];

const FENCE_SHAPE_OPTIONS: ElectronicFenceShape[] = ['自定义', '矩形', '圆形'];

const PRESET_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#f97316',
  '#14b8a6',
  '#6366f1',
];

const FENCE_TYPE_BADGE: Record<ElectronicFenceType, string> = {
  作业区: 'bg-blue-50 text-blue-500 border-blue-200/70',
  放牧区: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
  禁入区: 'bg-rose-50 text-rose-500 border-rose-200/70',
  隔离区: 'bg-amber-50 text-amber-600 border-amber-200/70',
  危险区: 'bg-orange-50 text-orange-600 border-orange-200/70',
};

const formatDateTimeSeconds = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const generateFenceCode = (existingCount: number) => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const seq = String(existingCount + 1).padStart(4, '0');
  return `WL${ymd}${seq}`;
};

// 空状态纸箱 SVG（对齐附图关联设备信息空态）
const EmptyDeviceBoxSvg: React.FC = () => (
  <svg viewBox="0 0 120 96" className="w-28 h-24 mx-auto select-none" aria-hidden="true">
    <ellipse cx="60" cy="84" rx="34" ry="6" fill="#f1f5f9" />
    <polygon points="36,42 84,42 84,78 36,78" fill="#f1f5f9" />
    <polygon points="36,42 60,42 60,78 36,78" fill="#e2e8f0" opacity="0.55" />
    <polygon points="36,42 26,56 44,56 54,42" fill="#e2e8f0" />
    <polygon points="84,42 94,56 76,56 66,42" fill="#f1f5f9" />
    <polygon points="44,18 76,22 70,42 36,42" fill="#f1f5f9" />
    <polygon points="44,18 62,28 54,42 36,42" fill="#e2e8f0" opacity="0.65" />
    <polygon points="62,28 84,32 76,42 54,42" fill="#f8fafc" />
  </svg>
);

export const ElectronicFenceManager: React.FC<ElectronicFenceManagerProps> = ({
  fences,
  baseStations,
  cameras,
  devices,
  onSaveFence,
  onToggleFenceStatus,
}) => {
  // 顶部筛选条件（输入框暂存态 + 点击搜索生效态）
  const [draftName, setDraftName] = useState('');
  const [draftStatus, setDraftStatus] = useState<'' | 'enabled' | 'disabled'>('');
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');

  const [appliedFilter, setAppliedFilter] = useState<{
    name: string;
    status: '' | 'enabled' | 'disabled';
    startDate: string;
    endDate: string;
  }>({
    name: '',
    status: '',
    startDate: '',
    endDate: '',
  });

  // 分页状态
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpPageInput, setJumpPageInput] = useState('1');

  // 操作反馈提示
  const [notice, setNotice] = useState<string | null>(null);

  // 新增 / 编辑弹窗状态
  const [formOpen, setFormOpen] = useState(false);
  const [formFullscreen, setFormFullscreen] = useState(false);
  const [editingFence, setEditingFence] = useState<ElectronicFenceRecord | null>(null);
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [devicePickerOpen, setDevicePickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formState, setFormState] = useState<{
    code: string;
    name: string;
    fenceType: '' | ElectronicFenceType;
    color: string;
    shape: '' | ElectronicFenceShape;
    points: ElectronicFencePoint[];
    circle?: ElectronicFenceCircle;
    associatedDevices: ElectronicFenceDeviceRef[];
  }>({
    code: '',
    name: '',
    fenceType: '',
    color: '',
    shape: '',
    points: [],
    circle: undefined,
    associatedDevices: [],
  });

  // 地图绘制弹窗 & 查看围栏弹窗 & 详情弹窗
  const [drawModalOpen, setDrawModalOpen] = useState(false);
  const [viewingMapFence, setViewingMapFence] = useState<ElectronicFenceRecord | null>(null);
  const [detailFence, setDetailFence] = useState<ElectronicFenceRecord | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  // 所有可手动关联的场区设备池
  const selectableDevices = useMemo<ElectronicFenceDeviceRef[]>(() => {
    const list: ElectronicFenceDeviceRef[] = [];
    baseStations.forEach((bs) => {
      list.push({
        id: bs.id,
        code: bs.code,
        name: bs.name,
        category: '定位基站',
        location: bs.installLocation || bs.shortLabel,
        status: bs.status || 'online',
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
      });
    });
    devices
      .filter((d) => d.category === '环境设备')
      .forEach((env) => {
        list.push({
          id: env.id,
          code: env.code,
          name: env.name,
          category: '环境设备',
          location: env.installLocation || env.houseName,
          status: env.status,
        });
      });
    return list;
  }, [baseStations, cameras, devices]);

  // 过滤逻辑
  const filteredFences = useMemo(() => {
    const kw = appliedFilter.name.trim().toLowerCase();
    return fences.filter((item) => {
      if (kw && !item.name.toLowerCase().includes(kw) && !item.code.toLowerCase().includes(kw)) {
        return false;
      }
      if (appliedFilter.status === 'enabled' && !item.enabled) return false;
      if (appliedFilter.status === 'disabled' && item.enabled) return false;
      const itemDate = item.createdAt.slice(0, 10);
      if (appliedFilter.startDate && itemDate < appliedFilter.startDate) return false;
      if (appliedFilter.endDate && itemDate > appliedFilter.endDate) return false;
      return true;
    });
  }, [fences, appliedFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredFences.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedFences = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredFences.slice(start, start + pageSize);
  }, [filteredFences, safeCurrentPage, pageSize]);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAppliedFilter({
      name: draftName,
      status: draftStatus,
      startDate: draftStartDate,
      endDate: draftEndDate,
    });
    setCurrentPage(1);
    setJumpPageInput('1');
  };

  const handleReset = () => {
    setDraftName('');
    setDraftStatus('');
    setDraftStartDate('');
    setDraftEndDate('');
    setAppliedFilter({ name: '', status: '', startDate: '', endDate: '' });
    setCurrentPage(1);
    setJumpPageInput('1');
  };

  const goToPage = (page: number) => {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(clamped);
    setJumpPageInput(String(clamped));
  };

  const openCreateModal = () => {
    setEditingFence(null);
    setFormError(null);
    setColorPopoverOpen(false);
    setDevicePickerOpen(false);
    setFormFullscreen(false);
    setFormState({
      code: '',
      name: '',
      fenceType: '',
      color: '',
      shape: '',
      points: [],
      circle: undefined,
      associatedDevices: [],
    });
    setFormOpen(true);
  };

  const openEditModal = (fence: ElectronicFenceRecord) => {
    setEditingFence(fence);
    setFormError(null);
    setColorPopoverOpen(false);
    setDevicePickerOpen(false);
    setFormFullscreen(false);
    setFormState({
      code: fence.code,
      name: fence.name,
      fenceType: fence.fenceType,
      color: fence.color,
      shape: fence.shape,
      points: fence.points,
      circle: fence.circle,
      associatedDevices: fence.associatedDevices,
    });
    setFormOpen(true);
  };

  const hasValidGeometry = useMemo(() => {
    if (formState.shape === '圆形') {
      return Boolean(formState.circle && formState.circle.radius >= 1.5);
    }
    if (formState.shape === '矩形') {
      return formState.points.length === 4;
    }
    if (formState.shape === '自定义') {
      return formState.points.length >= 3;
    }
    return false;
  }, [formState.shape, formState.circle, formState.points]);

  const handleOpenDrawModal = () => {
    if (!formState.shape) {
      setFormError('请先选择围栏形状后再绘制围栏');
      return;
    }
    setFormError(null);
    setColorPopoverOpen(false);
    setDrawModalOpen(true);
  };

  const handleConfirmDraw = (result: {
    points: ElectronicFencePoint[];
    circle?: ElectronicFenceCircle;
    detectedDevices: ElectronicFenceDeviceRef[];
  }) => {
    setFormState((prev) => ({
      ...prev,
      points: result.points,
      circle: result.circle,
      associatedDevices: result.detectedDevices,
    }));
    setDrawModalOpen(false);
    setFormError(null);
  };

  const handleToggleManualDevice = (dev: ElectronicFenceDeviceRef) => {
    setFormState((prev) => {
      const exists = prev.associatedDevices.some((d) => d.id === dev.id);
      return {
        ...prev,
        associatedDevices: exists
          ? prev.associatedDevices.filter((d) => d.id !== dev.id)
          : [...prev.associatedDevices, dev],
      };
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formState.name.trim();
    if (!cleanName) {
      setFormError('请输入围栏名称');
      return;
    }
    if (!formState.fenceType) {
      setFormError('请选择围栏类型');
      return;
    }
    if (!formState.color) {
      setFormError('请选择围栏颜色');
      return;
    }
    if (!formState.shape) {
      setFormError('请选择围栏形状');
      return;
    }
    if (!hasValidGeometry) {
      setFormError('请点击“绘制围栏”在地图上完成围栏区域绘制');
      return;
    }

    const payload: ElectronicFenceRecord = {
      id: editingFence ? editingFence.id : `FENCE-${Date.now()}`,
      code: editingFence ? editingFence.code : generateFenceCode(fences.length),
      name: cleanName,
      fenceType: formState.fenceType,
      color: formState.color,
      shape: formState.shape,
      enabled: editingFence ? editingFence.enabled : true,
      createdAt: editingFence ? editingFence.createdAt : formatDateTimeSeconds(new Date()),
      points: formState.shape === '圆形' ? [] : formState.points,
      circle: formState.shape === '圆形' ? formState.circle : undefined,
      associatedDevices: formState.associatedDevices,
    };

    onSaveFence(payload, !editingFence);
    setFormOpen(false);
    setFormError(null);
    showNotice(editingFence ? `已更新电子围栏「${cleanName}」` : `已新增电子围栏「${cleanName}」`);
  };

  const handleToggleStatus = (fence: ElectronicFenceRecord) => {
    onToggleFenceStatus(fence.id);
    showNotice(
      fence.enabled
        ? `已禁用电子围栏「${fence.name}」`
        : `已启用电子围栏「${fence.name}」`
    );
  };

  return (
    <div className="space-y-4">
      {/* 操作反馈横幅 */}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* ===================== 1. 顶部筛选卡片（参考附图列表页） ===================== */}
      <form
        onSubmit={handleSearch}
        className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
          {/* 围栏名称 */}
          <div className="flex items-center gap-2.5">
            <label className="text-slate-700 font-medium whitespace-nowrap">围栏名称</label>
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="请输入围栏名称"
              className="w-48 sm:w-52 h-8 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          {/* 启用状态 */}
          <div className="flex items-center gap-2.5">
            <label className="text-slate-700 font-medium whitespace-nowrap">启用状态</label>
            <select
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value as '' | 'enabled' | 'disabled')}
              className={`w-40 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:border-blue-500 transition-colors cursor-pointer ${
                draftStatus === '' ? 'text-slate-400' : 'text-slate-800'
              }`}
            >
              <option value="">请选择启用状态</option>
              <option value="enabled">启用</option>
              <option value="disabled">禁用</option>
            </select>
          </div>

          {/* 创建时间范围 */}
          <div className="flex items-center gap-2.5">
            <label className="text-slate-700 font-medium whitespace-nowrap">创建时间</label>
            <div className="inline-flex items-center h-8 px-2.5 rounded-md border border-slate-300 bg-white focus-within:border-blue-500 transition-colors gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="date"
                value={draftStartDate}
                onChange={(e) => setDraftStartDate(e.target.value)}
                aria-label="开始日期"
                className="text-xs text-slate-700 bg-transparent focus:outline-none w-[112px] cursor-pointer"
              />
              <span className="text-slate-400">-</span>
              <input
                type="date"
                value={draftEndDate}
                onChange={(e) => setDraftEndDate(e.target.value)}
                aria-label="结束日期"
                className="text-xs text-slate-700 bg-transparent focus:outline-none w-[112px] cursor-pointer"
              />
            </div>
          </div>

          {/* 搜索 & 重置按钮 */}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-8 px-4 rounded-md bg-blue-500 hover:bg-blue-600 text-white font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>搜索</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="h-8 px-4 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置</span>
            </button>
          </div>
        </div>
      </form>

      {/* ===================== 2. 围栏台账表格卡片（参考附图列表页） ===================== */}
      <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs overflow-hidden">
        {/* 顶部工具栏：+ 新增 */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={openCreateModal}
            className="h-8 px-3.5 rounded-md border border-blue-200 bg-blue-50/75 hover:bg-blue-100/80 text-blue-600 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新增</span>
          </button>

          <span className="text-xs text-slate-400">
            启用中{' '}
            <strong className="font-mono text-emerald-700">
              {fences.filter((f) => f.enabled).length}
            </strong>{' '}
            / 共 {fences.length} 个围栏
          </span>
        </div>

        {/* 围栏列表表格 */}
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs text-slate-700">
            <thead className="bg-slate-50/80 text-slate-600 font-semibold border-y border-slate-100">
              <tr>
                <th className="px-4 py-3.5 whitespace-nowrap">围栏编号</th>
                <th className="px-4 py-3.5 whitespace-nowrap">围栏名称</th>
                <th className="px-4 py-3.5 whitespace-nowrap">围栏类型</th>
                <th className="px-4 py-3.5 whitespace-nowrap">围栏颜色</th>
                <th className="px-4 py-3.5 whitespace-nowrap">围栏形状</th>
                <th className="px-4 py-3.5 whitespace-nowrap">启用状态</th>
                <th className="px-4 py-3.5 whitespace-nowrap">创建时间</th>
                <th className="px-4 py-3.5 whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedFences.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-slate-400">
                    暂无符合条件的电子围栏数据，请调整筛选条件或点击左上角「+ 新增」。
                  </td>
                </tr>
              ) : (
                paginatedFences.map((fence) => (
                  <tr key={fence.id} className="hover:bg-slate-50/80 transition-colors">
                    <td
                      className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap max-w-[160px] truncate"
                      title={fence.code}
                    >
                      {fence.code}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800 whitespace-nowrap">
                      {fence.name}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-medium border ${
                          FENCE_TYPE_BADGE[fence.fenceType] || 'bg-blue-50 text-blue-500 border-blue-200/70'
                        }`}
                      >
                        {fence.fenceType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className="inline-block w-6 h-6 rounded-full align-middle border border-black/10 shadow-xs"
                        style={{ backgroundColor: fence.color }}
                        title={fence.color}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{fence.shape}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {fence.enabled ? (
                        <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-200/70">
                          启用
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                          禁用
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {fence.createdAt}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setDetailFence(fence)}
                          className="text-blue-500 hover:text-blue-700 font-medium cursor-pointer transition-colors"
                        >
                          详情
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingMapFence(fence)}
                          className="text-blue-500 hover:text-blue-700 font-medium cursor-pointer transition-colors"
                        >
                          查看围栏
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(fence)}
                          className={`font-medium cursor-pointer transition-colors ${
                            fence.enabled
                              ? 'text-rose-500 hover:text-rose-700'
                              : 'text-emerald-600 hover:text-emerald-800'
                          }`}
                        >
                          {fence.enabled ? '禁用' : '启用'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 底部分页栏（参考附图分页样式） */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3 text-xs text-slate-600">
          <span>共 {filteredFences.length} 条</span>

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
              setJumpPageInput('1');
            }}
            className="h-7 px-2 rounded border border-slate-200 bg-white text-xs text-slate-600 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value={10}>10条/页</option>
            <option value={20}>20条/页</option>
            <option value={50}>50条/页</option>
          </select>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={safeCurrentPage <= 1}
              onClick={() => goToPage(safeCurrentPage - 1)}
              className="w-7 h-7 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => goToPage(pageNum)}
                className={`min-w-7 h-7 px-2 rounded text-xs font-medium cursor-pointer transition-colors ${
                  pageNum === safeCurrentPage
                    ? 'bg-blue-500 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => goToPage(safeCurrentPage + 1)}
              className="w-7 h-7 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span>前往</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={jumpPageInput}
              onChange={(e) => setJumpPageInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const parsed = Number(jumpPageInput);
                  if (Number.isFinite(parsed)) goToPage(parsed);
                }
              }}
              onBlur={() => {
                const parsed = Number(jumpPageInput);
                if (Number.isFinite(parsed)) goToPage(parsed);
                else setJumpPageInput(String(safeCurrentPage));
              }}
              className="w-11 h-7 text-center rounded border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-blue-500"
            />
            <span>页</span>
          </div>
        </div>
      </div>

      {/* ===================== 3. 新增 / 编辑围栏弹窗（严格参考附图新增弹窗） ===================== */}
      {formOpen && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setFormOpen(false)}
        >
          <div
            className={`bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden transition-all ${
              formFullscreen
                ? 'w-[96vw] h-[94vh]'
                : 'w-full max-w-[680px] max-h-[90vh]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶部标题栏：新增 + 全屏 + 关闭 */}
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between shrink-0">
              <h3 className="text-[15px] font-semibold text-slate-800">
                {editingFence ? '编辑' : '新增'}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormFullscreen((v) => !v)}
                  className="w-7 h-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  title={formFullscreen ? '还原窗口' : '全屏'}
                >
                  {formFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="w-7 h-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="关闭"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 表单主体 */}
            <form onSubmit={handleSubmitForm} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
                <div className="space-y-4">
                  {/* 围栏编号 */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">围栏编号</label>
                    <input
                      type="text"
                      disabled
                      value={editingFence ? formState.code : ''}
                      placeholder="围栏编号无需输入系统自动生成"
                      className="w-full h-9 px-3 rounded-md border border-slate-200 bg-slate-100/85 text-slate-400 placeholder:text-slate-400 cursor-not-allowed text-xs"
                    />
                  </div>

                  {/* 围栏名称 */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">
                      <span className="text-rose-500 mr-1">*</span>围栏名称
                    </label>
                    <input
                      type="text"
                      value={formState.name}
                      onChange={(e) => {
                        setFormState((prev) => ({ ...prev, name: e.target.value }));
                        setFormError(null);
                      }}
                      placeholder="请输入围栏名称"
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors text-xs"
                    />
                  </div>

                  {/* 围栏类型 */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">
                      <span className="text-rose-500 mr-1">*</span>围栏类型
                    </label>
                    <select
                      value={formState.fenceType}
                      onChange={(e) => {
                        setFormState((prev) => ({
                          ...prev,
                          fenceType: e.target.value as '' | ElectronicFenceType,
                        }));
                        setFormError(null);
                      }}
                      className={`w-full h-9 px-3 rounded-md border border-slate-300 bg-white focus:outline-none focus:border-blue-500 transition-colors text-xs cursor-pointer ${
                        formState.fenceType === '' ? 'text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      <option value="">请选择围栏类型</option>
                      {FENCE_TYPE_OPTIONS.map((t) => (
                        <option key={t} value={t} className="text-slate-800">
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 围栏颜色（还原附图方块选择器，未选时显示 × 框） */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">
                      <span className="text-rose-500 mr-1">*</span>围栏颜色
                    </label>
                    <div className="relative flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setColorPopoverOpen((v) => !v)}
                        className="w-9 h-9 p-1 rounded-md border border-slate-300 hover:border-blue-400 bg-white flex items-center justify-center cursor-pointer transition-colors"
                        title={formState.color ? `当前颜色：${formState.color}` : '点击选择围栏颜色'}
                      >
                        {formState.color ? (
                          <span
                            className="w-full h-full rounded-[3px] border border-black/10"
                            style={{ backgroundColor: formState.color }}
                          />
                        ) : (
                          <span className="w-full h-full rounded-[3px] border border-slate-400/70 flex items-center justify-center text-slate-400">
                            <X className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>

                      {formState.color && (
                        <span className="text-xs font-mono text-slate-500">{formState.color}</span>
                      )}

                      {colorPopoverOpen && (
                        <div className="absolute left-0 top-11 z-30 bg-white rounded-xl border border-slate-200 shadow-xl p-3 w-64 space-y-2.5">
                          <div className="text-[11px] font-semibold text-slate-600">
                            选择预设围栏颜色
                          </div>
                          <div className="grid grid-cols-5 gap-2">
                            {PRESET_COLORS.map((hex) => {
                              const active = formState.color.toLowerCase() === hex.toLowerCase();
                              return (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => {
                                    setFormState((prev) => ({ ...prev, color: hex }));
                                    setFormError(null);
                                    setColorPopoverOpen(false);
                                  }}
                                  className={`w-8 h-8 rounded-md border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 ${
                                    active ? 'ring-2 ring-blue-500 ring-offset-1 border-white' : 'border-black/10'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                >
                                  {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                                </button>
                              );
                            })}
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                              <span>自定义：</span>
                              <input
                                type="color"
                                value={formState.color || '#ef4444'}
                                onChange={(e) => {
                                  setFormState((prev) => ({ ...prev, color: e.target.value }));
                                  setFormError(null);
                                }}
                                className="w-6 h-6 border border-slate-200 rounded cursor-pointer p-0 bg-transparent"
                              />
                            </label>
                            <div className="flex items-center gap-1.5">
                              {formState.color && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormState((prev) => ({ ...prev, color: '' }));
                                    setColorPopoverOpen(false);
                                  }}
                                  className="px-2 py-1 rounded text-[11px] text-slate-500 hover:bg-slate-100 cursor-pointer"
                                >
                                  清空
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setColorPopoverOpen(false)}
                                className="px-2.5 py-1 rounded bg-blue-500 text-white text-[11px] font-medium hover:bg-blue-600 cursor-pointer"
                              >
                                确定
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 围栏形状 */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">
                      <span className="text-rose-500 mr-1">*</span>围栏形状
                    </label>
                    <select
                      value={formState.shape}
                      onChange={(e) => {
                        const nextShape = e.target.value as '' | ElectronicFenceShape;
                        setFormState((prev) => ({
                          ...prev,
                          shape: nextShape,
                          // 切换形状时重置已有绘制图形，避免数据不一致
                          points: nextShape === prev.shape ? prev.points : [],
                          circle: nextShape === prev.shape ? prev.circle : undefined,
                          associatedDevices:
                            nextShape === prev.shape ? prev.associatedDevices : [],
                        }));
                        setFormError(null);
                      }}
                      className={`w-full h-9 px-3 rounded-md border border-slate-300 bg-white focus:outline-none focus:border-blue-500 transition-colors text-xs cursor-pointer ${
                        formState.shape === '' ? 'text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      <option value="">请选择围栏形状</option>
                      {FENCE_SHAPE_OPTIONS.map((s) => (
                        <option key={s} value={s} className="text-slate-800">
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 绘制围栏 */}
                  <div className="grid grid-cols-[96px_1fr] items-center gap-3">
                    <label className="text-right text-slate-600 font-medium">
                      <span className="text-rose-500 mr-1">*</span>绘制围栏
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleOpenDrawModal}
                        className={`h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          formState.shape
                            ? 'bg-blue-500 hover:bg-blue-600 text-white shadow-xs'
                            : 'bg-blue-300/90 hover:bg-blue-400 text-white'
                        }`}
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{hasValidGeometry ? '重新绘制围栏' : '绘制围栏'}</span>
                      </button>

                      {hasValidGeometry && formState.shape && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            已绘制{formState.shape}围栏（约{' '}
                            {estimateFenceAreaSqm(
                              formState.shape,
                              formState.points,
                              formState.circle
                            ).toLocaleString()}{' '}
                            ㎡）
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 关联设备信息区域（严格对齐附图） */}
                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-800">关联设备信息</h4>
                    <button
                      type="button"
                      onClick={() => setDevicePickerOpen((v) => !v)}
                      className="text-xs text-blue-500 hover:text-blue-700 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{devicePickerOpen ? '收起设备选择' : '手动关联设备'}</span>
                    </button>
                  </div>

                  {/* 可选的手动设备勾选面板 */}
                  {devicePickerOpen && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                      <div className="text-[11px] text-slate-500">
                        勾选需关联至该围栏的场区设备（地图绘制时也会自动匹配围栏内设备）：
                      </div>
                      <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {selectableDevices.map((dev) => {
                          const checked = formState.associatedDevices.some((d) => d.id === dev.id);
                          return (
                            <label
                              key={dev.id}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleManualDevice(dev)}
                                className="accent-blue-500"
                              />
                              <span className="truncate font-medium">{dev.name}</span>
                              <span className="ml-auto text-[10px] text-slate-400 shrink-0">
                                {dev.category}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {formState.associatedDevices.length === 0 ? (
                    <div className="py-8 flex flex-col items-center justify-center text-center">
                      <EmptyDeviceBoxSvg />
                      <p className="text-xs text-slate-400 mt-2">暂无关联设备信息</p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2 whitespace-nowrap">设备编号</th>
                            <th className="px-3 py-2 whitespace-nowrap">设备名称</th>
                            <th className="px-3 py-2 whitespace-nowrap">设备类型</th>
                            <th className="px-3 py-2 whitespace-nowrap">安装位置</th>
                            <th className="px-3 py-2 text-right whitespace-nowrap">操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {formState.associatedDevices.map((dev) => (
                            <tr key={dev.id} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                                {dev.code}
                              </td>
                              <td className="px-3 py-2 font-medium text-slate-800">{dev.name}</td>
                              <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                                {dev.category}
                              </td>
                              <td className="px-3 py-2 text-slate-500">{dev.location}</td>
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleToggleManualDevice(dev)}
                                  className="text-rose-500 hover:text-rose-700 inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>移除</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {formError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs font-medium">
                    {formError}
                  </div>
                )}
              </div>

              {/* 弹窗底部操作按钮（确定 / 取消） */}
              <div className="px-6 py-3.5 border-t border-slate-200/80 flex items-center justify-end gap-2.5 shrink-0 bg-white">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-md bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
                >
                  确 定
                </button>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
                >
                  取 消
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== 4. 围栏详情弹窗 ===================== */}
      {detailFence && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setDetailFence(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold text-slate-800">围栏详情</h3>
                <span className="text-xs font-mono text-slate-400">{detailFence.code}</span>
              </div>
              <button
                type="button"
                onClick={() => setDetailFence(null)}
                className="w-7 h-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">围栏编号</div>
                  <div className="font-mono font-semibold text-slate-800">{detailFence.code}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">围栏名称</div>
                  <div className="font-semibold text-slate-900">{detailFence.name}</div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">围栏类型</div>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${
                      FENCE_TYPE_BADGE[detailFence.fenceType]
                    }`}
                  >
                    {detailFence.fenceType}
                  </span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">围栏颜色</div>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 rounded-full border border-black/10"
                      style={{ backgroundColor: detailFence.color }}
                    />
                    <span className="font-mono text-slate-700">{detailFence.color}</span>
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">围栏形状 / 面积</div>
                  <div className="font-semibold text-slate-800">
                    {detailFence.shape} · 约{' '}
                    {estimateFenceAreaSqm(
                      detailFence.shape,
                      detailFence.points,
                      detailFence.circle
                    ).toLocaleString()}{' '}
                    ㎡
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-slate-400 mb-1">启用状态</div>
                  {detailFence.enabled ? (
                    <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-200/70">
                      启用
                    </span>
                  ) : (
                    <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                      禁用
                    </span>
                  )}
                </div>
                <div className="col-span-2 sm:col-span-3 bg-slate-50 rounded-lg p-3 border border-slate-100 flex items-center justify-between">
                  <span className="text-slate-400">创建时间</span>
                  <span className="font-mono text-slate-700">{detailFence.createdAt}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-blue-500" />
                  <span>关联设备信息 ({detailFence.associatedDevices.length})</span>
                </h4>

                {detailFence.associatedDevices.length === 0 ? (
                  <div className="py-6 flex flex-col items-center justify-center text-center bg-slate-50/60 rounded-lg border border-slate-100">
                    <EmptyDeviceBoxSvg />
                    <p className="text-xs text-slate-400 mt-1.5">暂无关联设备信息</p>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 whitespace-nowrap">设备编号</th>
                          <th className="px-3 py-2 whitespace-nowrap">设备名称</th>
                          <th className="px-3 py-2 whitespace-nowrap">设备类型</th>
                          <th className="px-3 py-2 whitespace-nowrap">安装位置</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailFence.associatedDevices.map((dev) => (
                          <tr key={dev.id}>
                            <td className="px-3 py-2 font-mono text-slate-600">{dev.code}</td>
                            <td className="px-3 py-2 font-medium text-slate-800">{dev.name}</td>
                            <td className="px-3 py-2 text-slate-600">{dev.category}</td>
                            <td className="px-3 py-2 text-slate-500">{dev.location}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailFence;
                    setDetailFence(null);
                    openEditModal(target);
                  }}
                  className="px-3.5 py-1.5 rounded-md bg-blue-500 hover:bg-blue-600 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>编辑围栏</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailFence;
                    setDetailFence(null);
                    setViewingMapFence(target);
                  }}
                  className="px-3.5 py-1.5 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-600 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>查看围栏</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDetailFence(null)}
                className="px-4 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 5. 地图绘制围栏弹窗 ===================== */}
      {formState.shape && (
        <FenceMapModal
          open={drawModalOpen}
          mode="draw"
          shape={formState.shape}
          color={formState.color || '#3b82f6'}
          fenceName={formState.name}
          fenceType={formState.fenceType}
          initialPoints={formState.points}
          initialCircle={formState.circle}
          existingFences={fences.filter((f) => f.id !== editingFence?.id)}
          baseStations={baseStations}
          cameras={cameras}
          devices={devices}
          onCancel={() => setDrawModalOpen(false)}
          onConfirm={handleConfirmDraw}
        />
      )}

      {/* ===================== 6. 地图查看围栏弹窗 ===================== */}
      {viewingMapFence && (
        <FenceMapModal
          open={Boolean(viewingMapFence)}
          mode="view"
          shape={viewingMapFence.shape}
          color={viewingMapFence.color}
          fenceName={viewingMapFence.name}
          fenceCode={viewingMapFence.code}
          fenceType={viewingMapFence.fenceType}
          initialPoints={viewingMapFence.points}
          initialCircle={viewingMapFence.circle}
          existingFences={fences.filter((f) => f.id !== viewingMapFence.id)}
          baseStations={baseStations}
          cameras={cameras}
          devices={devices}
          onCancel={() => setViewingMapFence(null)}
        />
      )}
    </div>
  );
};
