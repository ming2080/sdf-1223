import React, { useMemo, useState } from 'react';
import {
  DeerRecord,
  TransferRecord,
  HouseInfo,
  HouseArchiveDeerAction,
  DeviceInfo,
  BaseStationZone,
  DeerBreedRecord,
} from '../../types/deer';
import { generateNextDeerCode, normalizeDeerCode } from '../../utils/deerCode';
import {
  Plus,
  Search,
  ArrowRightLeft,
  Check,
  FileSpreadsheet,
  Building2,
  Pencil,
  Link2,
  RotateCcw,
  Archive,
  ArchiveRestore,
  AlertTriangle,
  CheckCircle2,
  Users,
  X,
  Eye,
  Radio,
  Video,
  Thermometer,
  Lock,
  Upload,
  Download,
  Files,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface BasicInfoManagerProps {
  subTab: 'entry' | 'transfer' | 'house';
  deers: DeerRecord[];
  houses: HouseInfo[];
  breeds?: DeerBreedRecord[];
  devices: DeviceInfo[];
  baseStations?: BaseStationZone[];
  transfers: TransferRecord[];
  onAddDeer: (deer: Partial<DeerRecord>) => void;
  onBatchAddDeers: (count: number, breed: string, houseId: string) => void;
  onBatchImportDeers?: (items: Array<Partial<DeerRecord>>, mode?: 'overwrite' | 'skip') => void;
  onUpdateDeer: (deerId: string, updates: Partial<DeerRecord>) => void;
  onBindEarTag: (deerId: string, earTagId: string) => void;
  onRecycleEarTag: (deerId: string) => void;
  onAddTransfer: (transfer: Omit<TransferRecord, 'id'>) => void;
  onSelectDeer: (deer: DeerRecord) => void;
  onSaveHouse?: (house: HouseInfo, isNew: boolean) => void;
  onArchiveHouse?: (
    houseId: string,
    options: {
      reason: string;
      operator: string;
      deerAction: HouseArchiveDeerAction;
      targetHouseId?: string;
      transferType?: TransferRecord['transferType'];
    }
  ) => void;
  onRestoreHouse?: (houseId: string) => void;
}

const formatDateTimeSeconds = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const BasicInfoManager: React.FC<BasicInfoManagerProps> = ({
  subTab,
  deers,
  houses,
  breeds = [],
  devices,
  baseStations = [],
  transfers,
  onAddDeer,
  onBatchAddDeers,
  onBatchImportDeers,
  onUpdateDeer,
  onBindEarTag,
  onRecycleEarTag,
  onAddTransfer,
  onSelectDeer,
  onSaveHouse,
  onArchiveHouse,
  onRestoreHouse,
}) => {
  const activeHouses = useMemo(() => houses.filter((h) => !h.archived), [houses]);
  const archivedHouses = useMemo(() => houses.filter((h) => Boolean(h.archived)), [houses]);
  const archivedHouseIdSet = useMemo(
    () => new Set(archivedHouses.map((h) => h.id)),
    [archivedHouses]
  );

  // 单个录入弹窗状态
  const [showSingleModal, setShowSingleModal] = useState(false);
  const [singleFormError, setSingleFormError] = useState('');
  const [editFormError, setEditFormError] = useState('');
  const [singleTagSearch, setSingleTagSearch] = useState('');
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchModalMode, setBatchModalMode] = useState<'import' | 'quick'>('import');
  const [batchImportFileName, setBatchImportFileName] = useState('');
  const [batchImportOnlyErrors, setBatchImportOnlyErrors] = useState(false);
  const [batchImportError, setBatchImportError] = useState('');
  const [batchImportNotice, setBatchImportNotice] = useState<string | null>(null);
  const [batchConflictMode, setBatchConflictMode] = useState<'overwrite' | 'skip'>('overwrite');
  const [batchDragging, setBatchDragging] = useState(false);
  const [batchImportRawRows, setBatchImportRawRows] = useState<
    Array<{
      rowNum: number;
      deerCode: string;
      deerCodeAuto?: boolean;
      earTagId: string;
      name: string;
      breed: string;
      gender: '公' | '母';
      ageMonths: number;
      weightKg: number;
      houseName: string;
    }>
  >([]);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferDeerSearch, setTransferDeerSearch] = useState('');
  const [editingDeer, setEditingDeer] = useState<DeerRecord | null>(null);
  const [bindingDeer, setBindingDeer] = useState<DeerRecord | null>(null);
  const [bindTagInput, setBindTagInput] = useState('');
  const [bindError, setBindError] = useState('');
  const [recyclingDeer, setRecyclingDeer] = useState<DeerRecord | null>(null);

  // 鹿舍管理状态（新增、编辑、归档、恢复、查看关联鹿只）
  const [houseSearch, setHouseSearch] = useState('');
  const [houseTypeFilter, setHouseTypeFilter] = useState<'ALL' | HouseInfo['type']>('ALL');
  const [houseArchiveFilter, setHouseArchiveFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [houseNotice, setHouseNotice] = useState<string | null>(null);
  const [showHouseModal, setShowHouseModal] = useState(false);
  const [editingHouse, setEditingHouse] = useState<HouseInfo | null>(null);
  const [houseFormError, setHouseFormError] = useState('');
  const [houseForm, setHouseForm] = useState<{
    id: string;
    name: string;
    type: HouseInfo['type'];
    capacity: number;
    penCount: number;
    manager: string;
    hostId: string;
    tempSensorId: string;
    cameraIdsText: string;
    status: HouseInfo['status'];
    note: string;
  }>({
    id: '',
    name: '',
    type: '公鹿舍',
    capacity: 50,
    penCount: 10,
    manager: '张班长',
    hostId: 'BS-H05',
    tempSensorId: 'ENV-BOX-05',
    cameraIdsText: '',
    status: 'normal',
    note: '',
  });
  const [archivingHouse, setArchivingHouse] = useState<HouseInfo | null>(null);
  const [archiveError, setArchiveError] = useState('');
  const [archiveForm, setArchiveForm] = useState<{
    deerAction: HouseArchiveDeerAction;
    targetHouseId: string;
    transferType: TransferRecord['transferType'];
    reason: string;
    operator: string;
  }>({
    deerAction: 'transfer_target',
    targetHouseId: '',
    transferType: '常规调群',
    reason: '圈舍改造升级，暂停使用',
    operator: '张工',
  });
  const [viewingHouse, setViewingHouse] = useState<HouseInfo | null>(null);
  const [restoringHouse, setRestoringHouse] = useState<HouseInfo | null>(null);

  // 搜索与过滤
  const [nameSearch, setNameSearch] = useState('');
  const [earTagSearch, setEarTagSearch] = useState('');
  const [selectedHouseFilter, setSelectedHouseFilter] = useState('ALL');
  const [selectedBreedFilter, setSelectedBreedFilter] = useState('ALL');

  // 转舍记录筛选条件
  const [transferKeyword, setTransferKeyword] = useState('');
  const [transferTypeFilter, setTransferTypeFilter] = useState('ALL');
  const [transferFromFilter, setTransferFromFilter] = useState('ALL');
  const [transferToFilter, setTransferToFilter] = useState('ALL');
  const [transferStatusFilter, setTransferStatusFilter] = useState('ALL');
  const [transferStartDate, setTransferStartDate] = useState('');
  const [transferEndDate, setTransferEndDate] = useState('');

  const transferHouseOptions = useMemo(() => {
    const fromSet = new Set<string>();
    const toSet = new Set<string>();
    transfers.forEach((tr) => {
      if (tr.fromHouse) fromSet.add(tr.fromHouse);
      if (tr.toHouse) toSet.add(tr.toHouse);
    });
    return {
      from: Array.from(fromSet),
      to: Array.from(toSet),
    };
  }, [transfers]);

  const deerCodeByTagOrName = useMemo(() => {
    const byTag = new Map<string, string>();
    const byName = new Map<string, string>();
    deers.forEach((d) => {
      if (d.earTagId && d.earTagId !== '未绑定') {
        byTag.set(d.earTagId.trim().toLowerCase(), d.deerCode);
      }
      if (d.name) {
        byName.set(d.name.trim(), d.deerCode);
      }
    });
    return {
      get: (tagId: string, deerName: string) =>
        byTag.get((tagId || '').trim().toLowerCase()) || byName.get((deerName || '').trim()) || '-',
    };
  }, [deers]);

  const filteredTransfers = useMemo(() => {
    const q = transferKeyword.trim().toLowerCase();
    return transfers.filter((tr) => {
      if (q) {
        const deerCode = deerCodeByTagOrName.get(tr.tagId, tr.deerName).toLowerCase();
        const hit =
          tr.id.toLowerCase().includes(q) ||
          tr.tagId.toLowerCase().includes(q) ||
          tr.deerName.toLowerCase().includes(q) ||
          deerCode.includes(q) ||
          tr.operator.toLowerCase().includes(q) ||
          tr.reason.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (transferTypeFilter !== 'ALL' && tr.transferType !== transferTypeFilter) return false;
      if (transferFromFilter !== 'ALL' && tr.fromHouse !== transferFromFilter) return false;
      if (transferToFilter !== 'ALL' && tr.toHouse !== transferToFilter) return false;
      if (transferStatusFilter !== 'ALL' && tr.status !== transferStatusFilter) return false;
      const dateStr = (tr.transferTime || '').slice(0, 10);
      if (transferStartDate && dateStr && dateStr < transferStartDate) return false;
      if (transferEndDate && dateStr && dateStr > transferEndDate) return false;
      return true;
    });
  }, [
    transfers,
    deerCodeByTagOrName,
    transferKeyword,
    transferTypeFilter,
    transferFromFilter,
    transferToFilter,
    transferStatusFilter,
    transferStartDate,
    transferEndDate,
  ]);

  const hasTransferFilters =
    Boolean(transferKeyword.trim()) ||
    transferTypeFilter !== 'ALL' ||
    transferFromFilter !== 'ALL' ||
    transferToFilter !== 'ALL' ||
    transferStatusFilter !== 'ALL' ||
    Boolean(transferStartDate) ||
    Boolean(transferEndDate);

  const resetTransferFilters = () => {
    setTransferKeyword('');
    setTransferTypeFilter('ALL');
    setTransferFromFilter('ALL');
    setTransferToFilter('ALL');
    setTransferStatusFilter('ALL');
    setTransferStartDate('');
    setTransferEndDate('');
  };

  const boundDeers = useMemo(
    () => deers.filter((d) => d.earTagId && d.earTagId !== '未绑定'),
    [deers]
  );

  const filteredTransferableDeers = useMemo(() => {
    const q = transferDeerSearch.trim().toLowerCase();
    if (!q) return boundDeers;
    return boundDeers.filter(
      (d) =>
        d.earTagId.toLowerCase().includes(q) ||
        (d.deerCode || '').toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.houseName.toLowerCase().includes(q) ||
        d.breed.toLowerCase().includes(q)
    );
  }, [boundDeers, transferDeerSearch]);

  // 编辑鹿只表单
  const [editForm, setEditForm] = useState({
    deerCode: '',
    name: '',
    earTagId: '',
    breed: (breeds[0]?.name || '梅花鹿') as string,
    gender: '公' as '公' | '母',
    ageMonths: 18,
    weightKg: 95,
    houseId: 'H-01',
    temperature: 38.6,
    creator: '',
    healthNote: '',
  });

  // 新增单个鹿只表单
  const [newDeerForm, setNewDeerForm] = useState({
    deerCode: generateNextDeerCode(deers),
    name: '梅花鹿-新入库-001',
    breed: (breeds[0]?.name || '梅花鹿') as string,
    gender: '公' as '公' | '母',
    ageMonths: 18,
    weightKg: 95,
    houseId: 'H-01',
    earTagId: `E501-R1-${String(deers.length + 1).padStart(4, '0')}`,
    rfidUid: `RFID-900M-${(deers.length + 1).toString(16).toUpperCase().padStart(8, '0')}`,
    batchNo: 'B202609-NEW',
  });

  // 批量入库表单
  const [batchForm, setBatchForm] = useState({
    count: 10,
    breed: (breeds[0]?.name || '梅花鹿') as string,
    houseId: 'H-01',
  });

  // 转舍调群表单
  const [transferForm, setTransferForm] = useState({
    tagId: deers.find((d) => d.earTagId && d.earTagId !== '未绑定')?.earTagId || '',
    toHouse: 'H-04',
    transferType: '病患隔离' as TransferRecord['transferType'],
    operator: '李兽医 (驻场)',
    reason: '体温高于警戒线，安排特护隔离舍观察',
  });

  const showHouseFeedback = (msg: string) => {
    setHouseNotice(msg);
    setTimeout(() => {
      setHouseNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  const getNextHouseCode = () => {
    const maxNum = houses.reduce((max, h) => {
      const match = h.id.match(/(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `H-${String(maxNum + 1).padStart(2, '0')}`;
  };

  const openCreateHouseModal = () => {
    const nextCode = getNextHouseCode();
    const seq = nextCode.replace('H-', '');
    setEditingHouse(null);
    setHouseFormError('');
    setHouseForm({
      id: nextCode,
      name: `${Number(seq)}号新建鹿舍`,
      type: '综合鹿舍',
      capacity: 50,
      penCount: 10,
      manager: '张班长',
      hostId: `BS-H${seq}`,
      tempSensorId: `ENV-BOX-${seq}`,
      cameraIdsText: '',
      status: 'normal',
      note: '',
    });
    setShowHouseModal(true);
  };

  const openEditHouseModal = (house: HouseInfo) => {
    setEditingHouse(house);
    setHouseFormError('');
    setHouseForm({
      id: house.id,
      name: house.name,
      type: house.type,
      capacity: house.capacity,
      penCount: house.penCount ?? 10,
      manager: house.manager || '',
      hostId: house.hostId,
      tempSensorId: house.tempSensorId,
      cameraIdsText: house.cameraIds.join(', '),
      status: house.status,
      note: house.note || '',
    });
    setShowHouseModal(true);
  };

  const handleHouseFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = houseForm.id.trim().toUpperCase();
    const cleanName = houseForm.name.trim();
    if (!cleanId) {
      setHouseFormError('请输入鹿舍编号（如 H-05）');
      return;
    }
    if (!cleanName) {
      setHouseFormError('请输入鹿舍名称');
      return;
    }
    if (!editingHouse && houses.some((h) => h.id.toUpperCase() === cleanId)) {
      setHouseFormError(`鹿舍编号 ${cleanId} 已存在，请更换其他编号`);
      return;
    }
    if (houses.some((h) => h.name === cleanName && h.id !== editingHouse?.id)) {
      setHouseFormError(`鹿舍名称「${cleanName}」已存在，请使用唯一名称`);
      return;
    }
    if (Number(houseForm.capacity) < 1) {
      setHouseFormError('核定容量至少为 1 头');
      return;
    }

    const parsedCameras = houseForm.cameraIdsText
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: HouseInfo = editingHouse
      ? {
          ...editingHouse,
          name: cleanName,
          type: houseForm.type,
          capacity: Number(houseForm.capacity),
          penCount: Number(houseForm.penCount) || undefined,
          manager: houseForm.manager.trim() || undefined,
          hostId: houseForm.hostId.trim() || editingHouse.hostId,
          tempSensorId: houseForm.tempSensorId.trim() || editingHouse.tempSensorId,
          cameraIds: parsedCameras,
          status: houseForm.status,
          note: houseForm.note.trim() || undefined,
        }
      : {
          id: cleanId,
          name: cleanName,
          type: houseForm.type,
          capacity: Number(houseForm.capacity),
          currentCount: 0,
          penCount: Number(houseForm.penCount) || 10,
          manager: houseForm.manager.trim() || '张班长',
          hostId: houseForm.hostId.trim() || `BS-${cleanId}`,
          tempSensorId: houseForm.tempSensorId.trim() || `ENV-${cleanId}`,
          cameraIds: parsedCameras,
          temperature: 19.5,
          humidity: 58,
          nh3: 7.5,
          h2s: 1.0,
          co2: 640,
          pm25: 20,
          status: houseForm.status,
          note: houseForm.note.trim() || undefined,
          archived: false,
        };

    onSaveHouse?.(payload, !editingHouse);
    setShowHouseModal(false);
    if (editingHouse) {
      const nameChanged = editingHouse.name !== cleanName;
      showHouseFeedback(
        nameChanged
          ? `已保存【${cleanName}】信息修改，并同步更新关联鹿只与设备的鹿舍名称。`
          : `已更新鹿舍【${cleanName}】(${cleanId}) 配置信息。`
      );
    } else {
      showHouseFeedback(`已新增鹿舍【${cleanName}】(${cleanId})，核定容量 ${payload.capacity} 头。`);
    }
  };

  const openArchiveHouseModal = (house: HouseInfo) => {
    const linkedCount = deers.filter((d) => d.houseId === house.id).length;
    const otherActives = activeHouses.filter((h) => h.id !== house.id);
    setArchivingHouse(house);
    setArchiveError('');
    setArchiveForm({
      deerAction:
        linkedCount > 0
          ? otherActives.length > 0
            ? 'transfer_target'
            : 'unassign'
          : 'keep_readonly',
      targetHouseId: otherActives[0]?.id || '',
      transferType: '常规调群',
      reason: '圈舍消杀休整与设施维护',
      operator: '张工',
    });
  };

  const handleArchiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!archivingHouse) return;
    const linkedDeers = deers.filter((d) => d.houseId === archivingHouse.id);
    if (linkedDeers.length > 0 && archiveForm.deerAction === 'transfer_target') {
      if (!archiveForm.targetHouseId) {
        setArchiveError('请选择接收迁移鹿只的目标在用鹿舍');
        return;
      }
    }
    if (!archiveForm.reason.trim()) {
      setArchiveError('请填写归档原因');
      return;
    }

    const targetHouse = houses.find((h) => h.id === archiveForm.targetHouseId);
    onArchiveHouse?.(archivingHouse.id, {
      reason: archiveForm.reason.trim(),
      operator: archiveForm.operator.trim() || '张工',
      deerAction: archiveForm.deerAction,
      targetHouseId: archiveForm.targetHouseId || undefined,
      transferType: archiveForm.transferType,
    });

    const houseName = archivingHouse.name;
    setArchivingHouse(null);

    if (linkedDeers.length === 0) {
      showHouseFeedback(`已归档空置鹿舍【${houseName}】。`);
    } else if (archiveForm.deerAction === 'transfer_target' && targetHouse) {
      showHouseFeedback(
        `已归档【${houseName}】，原在栏 ${linkedDeers.length} 头鹿只已整群迁入【${targetHouse.name}】并写入转舍履历。`
      );
    } else if (archiveForm.deerAction === 'unassign') {
      showHouseFeedback(
        `已归档【${houseName}】，原在栏 ${linkedDeers.length} 头鹿只已移出并置为「待分群/已出栏暂存」状态。`
      );
    } else {
      showHouseFeedback(
        `已归档【${houseName}】，原关联的 ${linkedDeers.length} 头鹿只保留历史只读记录。`
      );
    }
  };

  const handleConfirmRestore = () => {
    if (!restoringHouse) return;
    const name = restoringHouse.name;
    onRestoreHouse?.(restoringHouse.id);
    setRestoringHouse(null);
    showHouseFeedback(`已恢复启用鹿舍【${name}】，现在可正常接收新入库及调群鹿只。`);
  };

  const filteredHouses = useMemo(() => {
    const kw = houseSearch.trim().toLowerCase();
    return houses.filter((h) => {
      const matchKw =
        !kw ||
        h.id.toLowerCase().includes(kw) ||
        h.name.toLowerCase().includes(kw) ||
        h.hostId.toLowerCase().includes(kw) ||
        (h.manager || '').toLowerCase().includes(kw);
      const matchType = houseTypeFilter === 'ALL' || h.type === houseTypeFilter;
      const matchArchive =
        houseArchiveFilter === 'all' ||
        (houseArchiveFilter === 'active' && !h.archived) ||
        (houseArchiveFilter === 'archived' && Boolean(h.archived));
      return matchKw && matchType && matchArchive;
    });
  }, [houses, houseSearch, houseTypeFilter, houseArchiveFilter]);

  const filteredDeers = deers.filter((d) => {
    const kw = nameSearch.trim().toLowerCase();
    const matchName =
      !kw ||
      d.name.toLowerCase().includes(kw) ||
      (d.deerCode || '').toLowerCase().includes(kw);
    const matchEarTag =
      !earTagSearch.trim() ||
      d.earTagId.includes(earTagSearch.trim()) ||
      d.rfidUid.includes(earTagSearch.trim());
    const matchHouse = selectedHouseFilter === 'ALL' || d.houseId === selectedHouseFilter;
    const matchBreed = selectedBreedFilter === 'ALL' || d.breed === selectedBreedFilter;
    return matchName && matchEarTag && matchHouse && matchBreed;
  });

  const availableEarTags = useMemo(() => {
    const boundCodes = new Set(
      deers.map((d) => d.earTagId).filter((code) => Boolean(code && code !== '未绑定'))
    );
    return devices.filter(
      (dev) =>
        dev.category === '耳标设备' &&
        !boundCodes.has(dev.code) &&
        !dev.extraData?.boundDeerId
    );
  }, [devices, deers]);

  const filteredSingleEarTags = useMemo(() => {
    const q = singleTagSearch.trim().toLowerCase();
    if (!q) return availableEarTags;
    return availableEarTags.filter(
      (t) => t.code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
    );
  }, [availableEarTags, singleTagSearch]);

  const batchImportRows = useMemo(() => {
    const existingByTag = new Map<string, DeerRecord>();
    const existingByCode = new Map<string, DeerRecord>();
    deers.forEach((d) => {
      const code = (d.earTagId || '').trim().toLowerCase();
      if (code && code !== '未绑定') existingByTag.set(code, d);
      const dc = normalizeDeerCode(d.deerCode);
      if (dc) existingByCode.set(dc, d);
    });
    const earTagDeviceSet = new Set(
      devices.filter((d) => d.category === '耳标设备').map((d) => d.code.trim().toLowerCase())
    );

    // 统计每个显式填写的鹿只识别编码关联的不同耳标集合（跨耳标重复一律拦截）
    const codeTagsMap = new Map<string, Set<string>>();
    batchImportRawRows.forEach((row) => {
      const lowerTag = row.earTagId.trim().toLowerCase();
      if (!lowerTag || lowerTag === '未绑定' || row.deerCodeAuto) return;
      const dc = normalizeDeerCode(row.deerCode);
      if (!dc) return;
      if (!codeTagsMap.has(dc)) codeTagsMap.set(dc, new Set());
      codeTagsMap.get(dc)!.add(lowerTag);
    });

    // 标记所有违反「鹿只识别编码全局唯一」的异常行（无论覆盖还是跳过均拦截）
    const codeConflictReasons = new Map<number, string>();
    batchImportRawRows.forEach((row, idx) => {
      const lowerTag = row.earTagId.trim().toLowerCase();
      if (!lowerTag || lowerTag === '未绑定' || row.deerCodeAuto) return;
      const dc = normalizeDeerCode(row.deerCode);
      if (!dc) return;
      if ((codeTagsMap.get(dc)?.size || 0) > 1) {
        codeConflictReasons.set(
          idx,
          `文件内鹿只识别编码「${dc}」重复（涉及多个不同耳标），不允许重复`
        );
        return;
      }
      const tagOwner = existingByTag.get(lowerTag);
      const codeOwner = existingByCode.get(dc);
      if (codeOwner && (!tagOwner || codeOwner.id !== tagOwner.id)) {
        codeConflictReasons.set(
          idx,
          `鹿只识别编码「${dc}」已被「${codeOwner.name}」占用，不允许重复`
        );
      }
    });

    // 仅在无识别编码冲突的行中，按耳标编号统计首次/末次位置
    const firstByTag = new Map<string, number>();
    const lastByTag = new Map<string, number>();
    batchImportRawRows.forEach((row, idx) => {
      const lowerTag = row.earTagId.trim().toLowerCase();
      if (!lowerTag || lowerTag === '未绑定' || codeConflictReasons.has(idx)) return;
      if (!firstByTag.has(lowerTag)) firstByTag.set(lowerTag, idx);
      lastByTag.set(lowerTag, idx);
    });

    const supersededIdx = new Set<number>();
    if (batchConflictMode === 'overwrite') {
      const seenT = new Set<string>();
      for (let i = batchImportRawRows.length - 1; i >= 0; i--) {
        const r = batchImportRawRows[i];
        const lowerTag = r.earTagId.trim().toLowerCase();
        if (!lowerTag || lowerTag === '未绑定' || codeConflictReasons.has(i)) continue;
        if (seenT.has(lowerTag)) {
          supersededIdx.add(i);
        } else {
          seenT.add(lowerTag);
        }
      }
    }

    return batchImportRawRows.map((row, idx) => {
      const lowerTag = row.earTagId.trim().toLowerCase();
      if (!lowerTag || lowerTag === '未绑定') {
        return {
          ...row,
          keepExistingCode: false,
          action: 'error' as const,
          reason: '未填写耳标号',
        };
      }

      const codeErr = codeConflictReasons.get(idx);
      if (codeErr) {
        return {
          ...row,
          keepExistingCode: false,
          action: 'error' as const,
          reason: codeErr,
        };
      }

      const tagDup = firstByTag.get(lowerTag) !== lastByTag.get(lowerTag);
      const matchedExisting = existingByTag.get(lowerTag);
      const keepExistingCode = Boolean(row.deerCodeAuto && matchedExisting);
      const displayDeerCode = keepExistingCode ? matchedExisting!.deerCode : row.deerCode;

      if (batchConflictMode === 'overwrite') {
        if (supersededIdx.has(idx)) {
          return {
            ...row,
            deerCode: displayDeerCode,
            keepExistingCode,
            action: 'superseded' as const,
            reason: '同一耳标在文件内重复，将以最后一条记录为准',
          };
        }
        if (matchedExisting) {
          return {
            ...row,
            deerCode: displayDeerCode,
            keepExistingCode,
            action: 'overwrite' as const,
            reason: keepExistingCode
              ? `耳标与「${matchedExisting.name}」重复，覆盖更新并保留原识别编码`
              : `耳标与「${matchedExisting.name}」重复，将覆盖更新`,
          };
        }
        const needTagAuto = !earTagDeviceSet.has(lowerTag);
        return {
          ...row,
          deerCode: displayDeerCode,
          keepExistingCode: false,
          action: 'add' as const,
          reason: tagDup
            ? `同一耳标文件内重复取最后一条新增${needTagAuto ? '（自动建标）' : ''}`
            : row.deerCodeAuto
            ? `未填识别码自动生成${needTagAuto ? '，并自动建标' : ''}`
            : needTagAuto
            ? '耳标将自动同步建档并绑定'
            : '校验通过，新增入库',
        };
      }

      // skip mode
      if (matchedExisting) {
        return {
          ...row,
          deerCode: displayDeerCode,
          keepExistingCode,
          action: 'skip' as const,
          reason: `耳标与「${matchedExisting.name}」重复，跳过忽略`,
        };
      }
      if (tagDup && idx !== firstByTag.get(lowerTag)) {
        return {
          ...row,
          deerCode: displayDeerCode,
          keepExistingCode: false,
          action: 'skip' as const,
          reason: '同一耳标文件内重复，跳过忽略不更新',
        };
      }
      const needTagAuto = !earTagDeviceSet.has(lowerTag);
      return {
        ...row,
        deerCode: displayDeerCode,
        keepExistingCode: false,
        action: 'add' as const,
        reason: row.deerCodeAuto
          ? `未填识别码自动生成${needTagAuto ? '，并自动建标' : ''}`
          : needTagAuto
          ? '耳标将自动同步建档并绑定'
          : '校验通过，新增入库',
      };
    });
  }, [batchImportRawRows, deers, devices, batchConflictMode]);

  const batchImportStats = useMemo(() => {
    let add = 0;
    let overwrite = 0;
    let skip = 0;
    let superseded = 0;
    let error = 0;
    batchImportRows.forEach((r) => {
      if (r.action === 'add') add += 1;
      else if (r.action === 'overwrite') overwrite += 1;
      else if (r.action === 'skip') skip += 1;
      else if (r.action === 'superseded') superseded += 1;
      else error += 1;
    });
    return {
      total: batchImportRows.length,
      add,
      overwrite,
      skip,
      superseded,
      error,
      executable: add + overwrite,
      nonExecutable: skip + superseded + error,
    };
  }, [batchImportRows]);

  const handleDownloadDeerTemplate = () => {
    const sampleHouse = activeHouses[0]?.name || '1号特级种公鹿舍';
    const sampleBreed = breeds[0]?.name || '梅花鹿';
    const t1 = availableEarTags[0]?.code || 'E501-R1-0201';
    const t2 = availableEarTags[1]?.code || 'E501-R1-0202';
    const c1 = generateNextDeerCode(deers, 0);
    const c2 = generateNextDeerCode(deers, 1, [c1]);
    const rows = [
      {
        鹿只识别编码: c1,
        耳标编号: t1,
        鹿只名称: `${sampleBreed}-导入示例01`,
        品种: sampleBreed,
        性别: '公',
        月龄: 22,
        '体重(kg)': 125,
        所在鹿舍: sampleHouse,
      },
      {
        鹿只识别编码: c2,
        耳标编号: t2,
        鹿只名称: `${sampleBreed}-导入示例02`,
        品种: sampleBreed,
        性别: '母',
        月龄: 18,
        '体重(kg)': 98,
        所在鹿舍: sampleHouse,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 12 },
      { wch: 8 },
      { wch: 8 },
      { wch: 10 },
      { wch: 24 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '鹿只导入模板');
    XLSX.writeFile(wb, '鹿只批量导入模板.xlsx');
  };

  const parseDeerBatchFile = (file: File) => {
    setBatchImportError('');
    setBatchImportFileName(file.name);
    setBatchImportOnlyErrors(false);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = ev.target?.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          setBatchImportError('未读取到有效工作表');
          setBatchImportRawRows([]);
          return;
        }
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
          workbook.Sheets[sheetName],
          { defval: '' }
        );
        if (rawRows.length === 0) {
          setBatchImportError('文件内容为空，请按模板填写后重新上传');
          setBatchImportRawRows([]);
          return;
        }

        const getField = (row: Record<string, unknown>, keys: string[]) => {
          for (const k of keys) {
            if (row[k] !== undefined && String(row[k]).trim() !== '') {
              return String(row[k]).trim();
            }
          }
          return '';
        };

        const reservedCodes = new Set<string>();
        rawRows.forEach((row) => {
          const dc = normalizeDeerCode(
            getField(row, ['鹿只识别编码', '识别编码', '鹿只编码', 'deerCode'])
          );
          if (dc) reservedCodes.add(dc);
        });

        const parsed = rawRows.map((row, idx) => {
          const rawDeerCode = normalizeDeerCode(
            getField(row, ['鹿只识别编码', '识别编码', '鹿只编码', 'deerCode'])
          );
          const deerCodeAuto = !rawDeerCode;
          const deerCode =
            rawDeerCode || generateNextDeerCode(deers, 0, reservedCodes);
          if (deerCodeAuto) reservedCodes.add(deerCode);

          const earTagId = getField(row, ['耳标编号', '耳标号', '耳标ID', 'earTagId', 'tagId']);
          const breed =
            getField(row, ['品种', '鹿种', 'breed']) || breeds[0]?.name || '梅花鹿';
          const name =
            getField(row, ['鹿只名称', '名称', 'name']) ||
            `${breed}-导入${String(idx + 1).padStart(3, '0')}`;
          const genderRaw = getField(row, ['性别', 'gender']);
          const gender: '公' | '母' = genderRaw.includes('母') || genderRaw.includes('雌') ? '母' : '公';
          const ageMonths = Number(getField(row, ['月龄', 'ageMonths'])) || 20;
          const weightKg = Number(getField(row, ['体重(kg)', '体重', 'weightKg'])) || 115;
          const houseName =
            getField(row, ['所在鹿舍', '圈舍名称', '鹿舍', 'houseName']) ||
            activeHouses[0]?.name ||
            '1号特级种公鹿舍';

          return {
            rowNum: idx + 2,
            deerCode,
            deerCodeAuto,
            earTagId,
            name,
            breed,
            gender,
            ageMonths,
            weightKg,
            houseName,
          };
        });

        setBatchImportRawRows(parsed);
      } catch {
        setBatchImportError('文件解析失败，请确认上传的是标准 .xlsx / .xls / .csv 文件');
        setBatchImportRawRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleBatchFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    parseDeerBatchFile(file);
  };

  const handleConfirmBatchImport = () => {
    const executableRows = batchImportRows.filter(
      (r) => r.action === 'add' || r.action === 'overwrite'
    );
    if (executableRows.length === 0) return;

    const payload = executableRows.map((r) => ({
      deerCode: r.deerCodeAuto ? '' : r.deerCode,
      earTagId: r.earTagId,
      name: r.name,
      breed: r.breed,
      gender: r.gender,
      ageMonths: r.ageMonths,
      weightKg: r.weightKg,
      houseName: r.houseName,
    }));

    if (onBatchImportDeers) {
      onBatchImportDeers(payload, batchConflictMode);
    } else {
      payload.forEach((p) => onAddDeer(p));
    }

    const summaryParts: string[] = [];
    if (batchImportStats.add > 0) summaryParts.push(`新增 ${batchImportStats.add} 头`);
    if (batchImportStats.overwrite > 0)
      summaryParts.push(`覆盖更新 ${batchImportStats.overwrite} 头`);
    if (batchImportStats.nonExecutable > 0) {
      summaryParts.push(
        batchConflictMode === 'overwrite'
          ? `忽略被覆盖/异常 ${batchImportStats.nonExecutable} 条`
          : `跳过重复/异常 ${batchImportStats.nonExecutable} 条`
      );
    }

    setBatchImportNotice(`批量导入完成：${summaryParts.join('，')}。`);
    setTimeout(() => setBatchImportNotice(null), 5000);
    setShowBatchModal(false);
    setBatchImportRawRows([]);
    setBatchImportFileName('');
  };

  const openBindModal = (deer: DeerRecord) => {
    setBindingDeer(deer);
    setBindTagInput(availableEarTags[0]?.code || '');
    setBindError('');
  };

  const handleBindSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bindingDeer) return;
    const cleanTag = bindTagInput.trim();
    if (!cleanTag) {
      setBindError('请选择或输入要绑定的耳标编码');
      return;
    }
    const conflictDeer = deers.find((d) => d.id !== bindingDeer.id && d.earTagId === cleanTag);
    if (conflictDeer) {
      setBindError(`耳标 ${cleanTag} 已绑定鹿只「${conflictDeer.name}」，请先回收后再绑定`);
      return;
    }
    onBindEarTag(bindingDeer.id, cleanTag);
    setBindingDeer(null);
    setBindTagInput('');
    setBindError('');
  };

  const handleRecycleConfirm = () => {
    if (!recyclingDeer) return;
    onRecycleEarTag(recyclingDeer.id);
    setRecyclingDeer(null);
  };

  const openEditModal = (deer: DeerRecord) => {
    setEditFormError('');
    setEditingDeer(deer);
    setEditForm({
      deerCode: deer.deerCode || '',
      name: deer.name,
      earTagId: deer.earTagId === '未绑定' ? '' : deer.earTagId,
      breed: deer.breed,
      gender: deer.gender,
      ageMonths: deer.ageMonths,
      weightKg: deer.weightKg,
      houseId: deer.houseId,
      temperature: deer.temperature,
      creator: deer.creator || '',
      healthNote: deer.healthNote || '',
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeer) return;
    const cleanCode = normalizeDeerCode(editForm.deerCode);
    if (!cleanCode) {
      setEditFormError('鹿只识别编码不能为空');
      return;
    }
    const conflictDeer = deers.find(
      (d) => d.id !== editingDeer.id && normalizeDeerCode(d.deerCode) === cleanCode
    );
    if (conflictDeer) {
      setEditFormError(`识别编码「${cleanCode}」已被鹿只「${conflictDeer.name}」使用，请更换`);
      return;
    }
    setEditFormError('');
    onUpdateDeer(editingDeer.id, {
      deerCode: cleanCode,
      name: editForm.name.trim() || editingDeer.name,
      earTagId: editForm.earTagId.trim() || '未绑定',
      breed: editForm.breed,
      gender: editForm.gender,
      ageMonths: Number(editForm.ageMonths),
      weightKg: Number(editForm.weightKg),
      temperature: Number(editForm.temperature),
      creator: editForm.creator.trim() || editingDeer.creator,
      healthNote: editForm.healthNote.trim(),
    });
    setEditingDeer(null);
  };

  const handleSingleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const house = activeHouses.find((h) => h.id === newDeerForm.houseId) || activeHouses[0];
    if (!house) return;
    const cleanDeerCode = normalizeDeerCode(newDeerForm.deerCode);
    if (!cleanDeerCode) {
      setSingleFormError('请填写唯一的鹿只识别编码');
      return;
    }
    const codeConflict = deers.find((d) => normalizeDeerCode(d.deerCode) === cleanDeerCode);
    if (codeConflict) {
      setSingleFormError(`鹿只识别编码「${cleanDeerCode}」已被「${codeConflict.name}」占用，请更换`);
      return;
    }
    const chosenTag = newDeerForm.earTagId.trim();
    if (!chosenTag) {
      setSingleFormError('请选择一个未绑定的耳标编号');
      return;
    }
    const isAvailable = availableEarTags.some((t) => t.code === chosenTag);
    if (!isAvailable) {
      setSingleFormError(`耳标「${chosenTag}」不是可用的未绑定耳标，请重新选择`);
      return;
    }
    setSingleFormError('');
    onAddDeer({
      ...newDeerForm,
      deerCode: cleanDeerCode,
      earTagId: chosenTag,
      houseId: house.id,
      houseName: house.name,
      status: 'healthy',
      temperature: 38.6,
      dailySteps: 5400,
      activeHours: 8.2,
      batteryLevel: 100,
      signalDbm: -52,
      lastReportTime: '刚刚',
      posX: 25 + Math.random() * 20,
      posY: 25 + Math.random() * 20,
      inSafeZone: true,
      entryDate: formatDateTimeSeconds(new Date()),
      estrusScore: 10,
    });
    setShowSingleModal(false);
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const house = activeHouses.find((h) => h.id === batchForm.houseId) || activeHouses[0];
    if (!house) return;
    onBatchAddDeers(batchForm.count, batchForm.breed, house.id);
    setNameSearch('');
    setEarTagSearch('');
    setSelectedHouseFilter('ALL');
    setSelectedBreedFilter('ALL');
    setShowBatchModal(false);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetDeer = deers.find((d) => d.earTagId === transferForm.tagId);
    const targetHouse = activeHouses.find((h) => h.id === transferForm.toHouse) || activeHouses[0];
    if (!targetHouse) return;

    onAddTransfer({
      tagId: transferForm.tagId,
      deerName: targetDeer ? targetDeer.name : '未知鹿只',
      fromHouse: targetDeer ? targetDeer.houseName : '原圈舍',
      toHouse: targetHouse ? targetHouse.name : '目标圈舍',
      transferTime: new Date().toISOString().replace('T', ' ').substring(0, 19),
      transferType: transferForm.transferType,
      operator: transferForm.operator,
      reason: transferForm.reason,
      status: '已生效',
    });
    setShowTransferModal(false);
    setTransferDeerSearch('');
  };

  return (
    <div className="space-y-4">
      {/* 1. 鹿只入库管理 */}
      {subTab === 'entry' && (
        <div className="space-y-3.5">
          {/* ===================== 顶部搜索与多维筛选卡片 (生态畜牧养殖主题) ===================== */}
          <div className="bg-white rounded-xl shadow-xs border border-[#d6e4db] p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-center">
              {/* 字段 1: 鹿只名称 / 识别编码 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  鹿只名称 / 识别编码
                </label>
                <input
                  type="text"
                  placeholder="搜索名称或 LC-2025-..."
                  value={nameSearch}
                  onChange={(e) => setNameSearch(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-800 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors"
                />
              </div>

              {/* 字段 2: 耳标编码 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  耳标编码
                </label>
                <input
                  type="text"
                  placeholder="如: E501-R1-0001"
                  value={earTagSearch}
                  onChange={(e) => setEarTagSearch(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-800 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors font-mono"
                />
              </div>

              {/* 字段 3: 鹿只品种 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  品种类型
                </label>
                <select
                  value={selectedBreedFilter}
                  onChange={(e) => setSelectedBreedFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部品种类型</option>
                  {breeds.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                  {breeds.length === 0 && (
                    <>
                      <option value="梅花鹿">梅花鹿</option>
                      <option value="马鹿">马鹿</option>
                      <option value="白鹿">白鹿</option>
                    </>
                  )}
                </select>
              </div>

              {/* 字段 4: 圈舍区域 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  养殖圈舍区域
                </label>
                <select
                  value={selectedHouseFilter}
                  onChange={(e) => setSelectedHouseFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部圈舍区域</option>
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}{h.archived ? ' (已归档)' : ''}
                    </option>
                  ))}
                  {deers.some((d) => d.houseId === 'UNASSIGNED') && (
                    <option value="UNASSIGNED">待分群/已出栏暂存</option>
                  )}
                </select>
              </div>

              {/* 按钮组: 查询与重置 */}
              <div className="flex items-end space-x-2 pt-4 sm:pt-0">
                <button
                  onClick={() => {}}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>查询</span>
                </button>
                <button
                  onClick={() => {
                    setNameSearch('');
                    setEarTagSearch('');
                    setSelectedHouseFilter('ALL');
                    setSelectedBreedFilter('ALL');
                  }}
                  className="px-3.5 py-2 border border-[#d6e4db] hover:bg-[#f2f7f4] text-slate-600 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <span>重置</span>
                </button>
              </div>
            </div>
          </div>

          {/* ===================== 主数据台账卡片 (生态畜牧风格) ===================== */}
          <div className="bg-white rounded-xl shadow-xs border border-[#d6e4db] overflow-hidden">
            {/* 卡片顶栏操作区 */}
            <div className="p-4 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold text-slate-900">鹿只个体档案台账</span>
                <span className="text-xs text-slate-500">
                  共查询到 <strong className="text-emerald-700 font-mono font-bold">{filteredDeers.length}</strong> / {deers.length} 头鹿只
                </span>
              </div>

              <div className="flex items-center space-x-2.5">
                <button
                  id="batch-entry-btn"
                  onClick={() => {
                    setBatchForm((prev) => ({
                      ...prev,
                      houseId:
                        !activeHouses.some((h) => h.id === prev.houseId) && activeHouses[0]
                          ? activeHouses[0].id
                          : prev.houseId,
                      breed:
                        breeds.length > 0 && !breeds.some((b) => b.name === prev.breed)
                          ? breeds[0].name
                          : prev.breed,
                    }));
                    setBatchImportError('');
                    setBatchImportRawRows([]);
                    setBatchImportFileName('');
                    setBatchImportOnlyErrors(false);
                    setBatchModalMode('import');
                    setShowBatchModal(true);
                  }}
                  className="px-3.5 py-1.5 bg-[#f0f6f2] hover:bg-[#e2ede6] text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#d6e4db]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>批量导入 / 入库</span>
                </button>

                <button
                  id="single-entry-btn"
                  onClick={() => {
                    setSingleFormError('');
                    setSingleTagSearch('');
                    setNewDeerForm((prev) => ({
                      ...prev,
                      deerCode: generateNextDeerCode(deers),
                      earTagId: availableEarTags[0]?.code || '',
                      houseId:
                        !activeHouses.some((h) => h.id === prev.houseId) && activeHouses[0]
                          ? activeHouses[0].id
                          : prev.houseId,
                      breed:
                        breeds.length > 0 && !breeds.some((b) => b.name === prev.breed)
                          ? breeds[0].name
                          : prev.breed,
                    }));
                    setShowSingleModal(true);
                  }}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>新建鹿只档案</span>
                </button>
              </div>
            </div>

            {batchImportNotice && (
              <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{batchImportNotice}</span>
              </div>
            )}

            {/* 表格区 */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 border-collapse">
                <thead className="bg-[#f6faf7] text-[11px] text-slate-500 font-semibold border-b border-[#e8f1eb]">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">鹿只识别编码</th>
                    <th className="px-4 py-3 whitespace-nowrap">耳标编码</th>
                    <th className="px-4 py-3 whitespace-nowrap">鹿只名称</th>
                    <th className="px-4 py-3 whitespace-nowrap">品种类型</th>
                    <th className="px-4 py-3 whitespace-nowrap">当前体征</th>
                    <th className="px-4 py-3 whitespace-nowrap">养殖所在圈舍区域</th>
                    <th className="px-4 py-3 whitespace-nowrap">建档人</th>
                    <th className="px-4 py-3 whitespace-nowrap">建档时间</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef4f0] font-sans">
                  {filteredDeers.map((deer, idx) => {
                    const hasBoundEarTag = Boolean(deer.earTagId && deer.earTagId !== '未绑定');
                    return (
                      <tr key={deer.id} className="hover:bg-[#f6faf7] transition-colors">
                        {/* 唯一鹿只识别编码 */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-slate-800 bg-slate-100/90 border border-slate-200 px-2 py-0.5 rounded-md">
                            {deer.deerCode}
                          </span>
                        </td>

                        {/* 耳标编码 (生态翡翠绿框胶囊) */}
                        <td className="px-4 py-3.5">
                          {hasBoundEarTag ? (
                            <span className="inline-block px-2.5 py-1 bg-emerald-50/90 border border-emerald-200/90 text-emerald-800 font-mono font-bold rounded-lg text-xs shadow-2xs">
                              {deer.earTagId}
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-500 rounded-lg text-xs">
                              未绑定
                            </span>
                          )}
                        </td>

                        {/* 鹿只名称 */}
                        <td className="px-4 py-3.5">
                          <div className="font-extrabold text-slate-900 text-xs tracking-tight">
                            {deer.name}
                          </div>
                        </td>

                        {/* 品种类型 */}
                        <td className="px-4 py-3.5">
                          <div className="text-slate-800 font-medium">{deer.breed} ({deer.gender})</div>
                        </td>

                        {/* 当前体征 */}
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-xs font-bold text-slate-700">
                            {deer.temperature}℃
                          </span>
                        </td>

                        {/* 养殖所在圈舍区域 (暖草木微胶囊) */}
                        <td className="px-4 py-3.5">
                          {deer.houseId === 'UNASSIGNED' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                              <span>待分群/已出栏暂存</span>
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                                archivedHouseIdSet.has(deer.houseId)
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-amber-50/80 text-amber-800 border-amber-200/80'
                              }`}
                            >
                              <span>📍</span>
                              <span>{deer.houseName}</span>
                              {archivedHouseIdSet.has(deer.houseId) && (
                                <span className="text-[10px] px-1 py-0.2 rounded bg-slate-200 text-slate-600">
                                  已归档
                                </span>
                              )}
                            </span>
                          )}
                        </td>

                        {/* 建档人 */}
                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          {deer.creator || (idx % 2 === 0 ? '王建国' : '李海波')}
                        </td>

                        {/* 建档时间 */}
                        <td className="px-4 py-3.5 text-[11px] font-mono text-slate-500 whitespace-nowrap">
                          {deer.entryDate || '2026-03-01 09:00:00'}
                        </td>

                        {/* 操作 */}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1">
                            <button
                              onClick={() => onSelectDeer(deer)}
                              className="px-2 py-1 rounded-md text-[11px] text-emerald-700 hover:bg-emerald-50 border border-emerald-200 transition-colors cursor-pointer"
                            >
                              详情
                            </button>
                            <button
                              onClick={() => openEditModal(deer)}
                              className="px-2 py-1 rounded-md text-[11px] text-sky-700 hover:bg-sky-50 border border-sky-200 transition-colors cursor-pointer"
                            >
                              编辑
                            </button>
                            {hasBoundEarTag ? (
                              <button
                                onClick={() => setRecyclingDeer(deer)}
                                className="px-2 py-1 rounded-md text-[11px] text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                              >
                                回收
                              </button>
                            ) : (
                              <button
                                onClick={() => openBindModal(deer)}
                                className="px-2 py-1 rounded-md text-[11px] text-teal-700 hover:bg-teal-50 border border-teal-200 transition-colors cursor-pointer"
                              >
                                绑定
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. 转舍 / 调群管理 */}
      {subTab === 'transfer' && (
        <div className="space-y-3.5">
          <div className="bg-white p-4 rounded-xl border border-[#d6e4db] shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">转舍调群记录与通道自动更新</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                配合 900张/秒通道识读器 (RFID-PASS-4CH)，鹿只过门自动更新位置信息并生成履历。
              </p>
            </div>
            <button
              id="new-transfer-btn"
              onClick={() => {
                if (!activeHouses.some((h) => h.id === transferForm.toHouse) && activeHouses[0]) {
                  setTransferForm((prev) => ({ ...prev, toHouse: activeHouses[0].id }));
                }
                setShowTransferModal(true);
              }}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>登记调群 / 转舍</span>
            </button>
          </div>

          {/* 转舍记录多条件筛选栏 */}
          <div className="bg-white p-4 rounded-xl border border-[#d6e4db] shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-end">
              {/* 关键词 */}
              <div className="xl:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  关键词搜索
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="流转单号 / 耳标 / 鹿只 / 经办人 / 原因"
                    value={transferKeyword}
                    onChange={(e) => setTransferKeyword(e.target.value)}
                    className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-800 pl-8 pr-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* 转群类型 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  转群类型
                </label>
                <select
                  value={transferTypeFilter}
                  onChange={(e) => setTransferTypeFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部类型</option>
                  <option value="常规调群">常规调群</option>
                  <option value="发情配种">发情配种</option>
                  <option value="病患隔离">病患隔离</option>
                  <option value="断奶分群">断奶分群</option>
                </select>
              </div>

              {/* 调出圈舍 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  调出圈舍
                </label>
                <select
                  value={transferFromFilter}
                  onChange={(e) => setTransferFromFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部调出圈舍</option>
                  {transferHouseOptions.from.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {/* 调入目标圈舍 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  调入目标圈舍
                </label>
                <select
                  value={transferToFilter}
                  onChange={(e) => setTransferToFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部调入圈舍</option>
                  {transferHouseOptions.to.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {/* 状态 */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  状态
                </label>
                <select
                  value={transferStatusFilter}
                  onChange={(e) => setTransferStatusFilter(e.target.value)}
                  className="w-full bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-3 py-2 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">全部状态</option>
                  <option value="已生效">已生效</option>
                  <option value="待确认">待确认</option>
                </select>
              </div>

              {/* 重置按钮 */}
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={resetTransferFilters}
                  disabled={!hasTransferFilters}
                  className="w-full py-2 px-3 border border-[#d6e4db] hover:bg-[#f2f7f4] disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置筛选</span>
                </button>
              </div>
            </div>

            {/* 第二行：日期范围筛选 */}
            <div className="mt-3 pt-3 border-t border-[#eef4f0] flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[11px] font-semibold text-slate-600">操作日期范围</span>
              <input
                type="date"
                value={transferStartDate}
                onChange={(e) => setTransferStartDate(e.target.value)}
                className="bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-2.5 py-1.5 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors font-mono"
                aria-label="开始日期"
              />
              <span className="text-slate-400">至</span>
              <input
                type="date"
                value={transferEndDate}
                onChange={(e) => setTransferEndDate(e.target.value)}
                className="bg-[#f6faf7] hover:bg-[#ebf3ee] focus:bg-white border border-[#d6e4db] text-xs text-slate-700 px-2.5 py-1.5 rounded-lg focus:border-emerald-600 focus:outline-none transition-colors font-mono"
                aria-label="结束日期"
              />
              {hasTransferFilters && (
                <span className="text-[11px] text-emerald-700 font-medium ml-auto">
                  当前筛选命中 {filteredTransfers.length} / {transfers.length} 条
                </span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs overflow-hidden">
            <div className="p-3.5 border-b border-[#e8f1eb] flex flex-wrap justify-between items-center gap-2 text-xs">
              <span className="font-bold text-slate-800">
                鹿只流转履历台账 (共{' '}
                {hasTransferFilters ? (
                  <>
                    <strong className="text-emerald-700 font-mono">{filteredTransfers.length}</strong> /{' '}
                    {transfers.length}
                  </>
                ) : (
                  transfers.length
                )}{' '}
                条记录)
              </span>
              <span className="text-[11px] text-emerald-700 font-medium">所有转舍数据即时同步至云端与PDA终端</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50/80 text-[11px] text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 whitespace-nowrap">流转单号</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">鹿只识别编码</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">耳标编号 (RFID)</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">鹿只名称</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">调出圈舍</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">调入目标圈舍</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">转群类型</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">转舍原因</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">经办人</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">操作时间</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {filteredTransfers.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center font-sans text-slate-400">
                        暂无符合筛选条件的转舍记录
                        {hasTransferFilters && (
                          <button
                            type="button"
                            onClick={resetTransferFilters}
                            className="ml-2 text-emerald-700 hover:underline font-medium cursor-pointer"
                          >
                            清空筛选条件
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredTransfers.map((tr) => (
                      <tr key={tr.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-2 text-emerald-700 whitespace-nowrap">{tr.id}</td>
                        <td className="px-4 py-2 text-slate-700 font-semibold whitespace-nowrap">
                          {deerCodeByTagOrName.get(tr.tagId, tr.deerName)}
                        </td>
                        <td className="px-4 py-2 font-bold text-slate-900 whitespace-nowrap">{tr.tagId}</td>
                        <td className="px-4 py-2 font-sans font-medium whitespace-nowrap">{tr.deerName}</td>
                        <td className="px-4 py-2 font-sans text-slate-600 whitespace-nowrap">{tr.fromHouse}</td>
                        <td className="px-4 py-2 font-sans text-emerald-700 font-semibold whitespace-nowrap">{tr.toHouse}</td>
                        <td className="px-4 py-2 font-sans whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-700">
                            {tr.transferType}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-sans text-slate-600">{tr.reason}</td>
                        <td className="px-4 py-2 font-sans text-slate-500 whitespace-nowrap">{tr.operator}</td>
                        <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{tr.transferTime}</td>
                        <td className="px-4 py-2 font-sans whitespace-nowrap">
                          <span className="text-emerald-700 flex items-center gap-1 font-bold text-[11px]">
                            <Check className="w-3.5 h-3.5" /> {tr.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. 鹿舍管理 */}
      {subTab === 'house' && (
        <div className="space-y-4">
          {/* 顶部页面标题与操作栏 */}
          <div className="bg-white p-4 rounded-xl border border-[#d6e4db] shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">鹿舍管理</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护各鹿舍基础信息、核定容量与栏位规模、关联物联网测温基站与摄像头；归档鹿舍时可一键规划关联鹿只迁移或暂存方案。
                </p>
              </div>
            </div>
            <button
              id="add-house-btn"
              onClick={openCreateHouseModal}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>新增鹿舍</span>
            </button>
          </div>

          {/* 操作回执提示 */}
          {houseNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{houseNotice}</span>
              </div>
              <button
                onClick={() => setHouseNotice(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 统计概览条 */}
          {(() => {
            const totalActiveCapacity = activeHouses.reduce((s, h) => s + h.capacity, 0);
            const totalActiveCount = activeHouses.reduce(
              (s, h) => s + deers.filter((d) => d.houseId === h.id).length,
              0
            );
            const activeAlertCount = activeHouses.filter(
              (h) => h.status === 'warning' || h.status === 'danger'
            ).length;
            const overallRate =
              totalActiveCapacity > 0
                ? Math.round((totalActiveCount / totalActiveCapacity) * 100)
                : 0;
            return (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs">
                  <div className="text-[11px] text-slate-500">在用鹿舍 / 总数</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-extrabold font-mono text-emerald-700">
                      {activeHouses.length}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">/ {houses.length} 栋</span>
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs">
                  <div className="text-[11px] text-slate-500">在用舍在栏 / 核定容量</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-extrabold font-mono text-slate-900">
                      {totalActiveCount}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      / {totalActiveCapacity} 头 ({overallRate}%)
                    </span>
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs">
                  <div className="text-[11px] text-slate-500">环境预警鹿舍</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span
                      className={`text-xl font-extrabold font-mono ${
                        activeAlertCount > 0 ? 'text-amber-600' : 'text-emerald-700'
                      }`}
                    >
                      {activeAlertCount}
                    </span>
                    <span className="text-xs text-slate-400">栋需关注</span>
                  </div>
                </div>
                <div
                  onClick={() =>
                    setHouseArchiveFilter((prev) => (prev === 'archived' ? 'all' : 'archived'))
                  }
                  className="bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs cursor-pointer hover:border-emerald-400 transition-colors"
                >
                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>已归档鹿舍</span>
                    <span className="text-[10px] text-emerald-700">点击筛选</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-extrabold font-mono text-slate-700">
                      {archivedHouses.length}
                    </span>
                    <span className="text-xs text-slate-400">栋封存</span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 搜索与状态筛选栏 */}
          <div className="bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="搜索鹿舍编号、名称、基站或负责人..."
                  value={houseSearch}
                  onChange={(e) => setHouseSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-[#f6faf7] border border-[#d6e4db] rounded-lg text-xs text-slate-800 focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <select
                value={houseTypeFilter}
                onChange={(e) => setHouseTypeFilter(e.target.value as any)}
                className="bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-1.5 text-xs text-slate-700 focus:bg-white focus:border-emerald-600 focus:outline-none cursor-pointer"
              >
                <option value="ALL">全部鹿舍类型</option>
                <option value="公鹿舍">公鹿舍</option>
                <option value="母鹿舍">母鹿舍</option>
                <option value="育成鹿舍">育成鹿舍</option>
                <option value="隔离/产房">隔离/产房</option>
                <option value="综合鹿舍">综合鹿舍</option>
              </select>
            </div>

            <div className="inline-flex rounded-lg bg-[#f3f7f4] p-0.5 border border-[#d6e4db] text-xs">
              {(
                [
                  { key: 'all', label: `全部 (${houses.length})` },
                  { key: 'active', label: `在用中 (${activeHouses.length})` },
                  { key: 'archived', label: `已归档 (${archivedHouses.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setHouseArchiveFilter(tab.key)}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    houseArchiveFilter === tab.key
                      ? 'bg-white text-emerald-800 font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 鹿舍卡片列表 */}
          {filteredHouses.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#d6e4db] p-10 text-center text-xs text-slate-500">
              未找到符合筛选条件的鹿舍记录，可调整筛选条件或点击右上角「新增鹿舍」。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {filteredHouses.map((house) => {
                const linkedCount = deers.filter((d) => d.houseId === house.id).length;
                const occupancy =
                  house.capacity > 0 ? Math.round((linkedCount / house.capacity) * 100) : 0;
                const isArchived = Boolean(house.archived);
                const isWarn = !isArchived && (house.status === 'warning' || house.status === 'danger');

                return (
                  <div
                    key={house.id}
                    className={`rounded-2xl border shadow-xs p-4 flex flex-col justify-between space-y-3 transition-all ${
                      isArchived
                        ? 'bg-slate-50/90 border-slate-200/90 text-slate-600'
                        : isWarn
                        ? 'bg-white border-amber-300/90'
                        : 'bg-white border-[#d6e4db] hover:border-emerald-400'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* 顶部编号与状态 */}
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                                isArchived
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {house.id}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                              {house.type}
                            </span>
                          </div>
                          <h4
                            className={`text-sm font-bold mt-1.5 truncate ${
                              isArchived ? 'text-slate-600' : 'text-slate-900'
                            }`}
                            title={house.name}
                          >
                            {house.name}
                          </h4>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>负责人: {house.manager || '未指定'}</span>
                            <span>·</span>
                            <span>{house.penCount ?? 12} 个栏位</span>
                          </div>
                        </div>

                        {isArchived ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-700">
                            <Archive className="w-3 h-3" /> 已归档
                          </span>
                        ) : house.status === 'danger' ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                            告警中
                          </span>
                        ) : house.status === 'warning' ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            环境预警
                          </span>
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            在用正常
                          </span>
                        )}
                      </div>

                      {/* 在栏容量进度 */}
                      <div className="space-y-1 text-xs text-slate-600">
                        <div className="flex justify-between">
                          <span>在栏 / 容量:</span>
                          <strong className="font-mono text-slate-900">
                            {linkedCount} / {house.capacity} 只 ({occupancy}%)
                          </strong>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isArchived
                                ? 'bg-slate-400'
                                : occupancy >= 95
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, occupancy)}%` }}
                          />
                        </div>
                      </div>

                      {/* 关联物联设备与环境指标 */}
                      <div className="pt-2 border-t border-slate-100 text-[11px] space-y-1 text-slate-500 font-mono">
                        <div className="flex justify-between">
                          <span className="flex items-center gap-1 font-sans">
                            <Radio className="w-3 h-3 text-emerald-600" /> 定位基站:
                          </span>
                          <span className="text-emerald-700 font-bold">{house.hostId}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="flex items-center gap-1 font-sans">
                            <Thermometer className="w-3 h-3 text-sky-600" /> 环境采集箱:
                          </span>
                          <span className="text-slate-700">{house.tempSensorId}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="flex items-center gap-1 font-sans">
                            <Video className="w-3 h-3 text-indigo-600" /> AI球机:
                          </span>
                          <span className="text-slate-800">{house.cameraIds.length} 路 4MP</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-sans">舍温 / 湿度 / NH₃:</span>
                          <span className={house.nh3 > 15 ? 'text-rose-600 font-bold' : 'text-slate-800'}>
                            {house.temperature}℃ / {house.humidity}% / {house.nh3}ppm
                          </span>
                        </div>
                      </div>

                      {/* 归档说明与关联鹿只处置方案 */}
                      {isArchived && (
                        <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-2.5 text-[11px] space-y-1 text-slate-600">
                          <div className="font-bold text-slate-700 flex items-center justify-between">
                            <span>归档档案记录</span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {house.archivedAt?.slice(0, 10)}
                            </span>
                          </div>
                          <div>原因：{house.archiveReason || '常规归档'}</div>
                          <div className="text-emerald-800 font-medium">
                            鹿只处置：
                            {house.archiveDeerAction === 'transfer_target'
                              ? `已整群迁入【${house.archiveTargetHouseName}】(${house.archiveHandledCount ?? 0}头)`
                              : house.archiveDeerAction === 'unassign'
                              ? `已转为待分群暂存 (${house.archiveHandledCount ?? 0}头)`
                              : house.archiveDeerAction === 'keep_readonly'
                              ? `保留原鹿舍历史关联 (${house.archiveHandledCount ?? 0}头)`
                              : '空舍直接归档'}
                          </div>
                        </div>
                      )}

                      {!isArchived && house.note && (
                        <p className="text-[11px] text-slate-400 line-clamp-1" title={house.note}>
                          备注：{house.note}
                        </p>
                      )}
                    </div>

                    {/* 底部操作按钮组 */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 text-[11px]">
                      <button
                        onClick={() => setViewingHouse(house)}
                        className="px-2.5 py-1 rounded-lg border border-[#d6e4db] text-slate-700 hover:bg-[#f3f7f4] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3 text-emerald-700" />
                        <span>鹿只 ({linkedCount})</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEditHouseModal(house)}
                          className="px-2.5 py-1 rounded-lg border border-sky-200 text-sky-700 hover:bg-sky-50 font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>编辑</span>
                        </button>

                        {!isArchived ? (
                          <button
                            onClick={() => openArchiveHouseModal(house)}
                            className="px-2.5 py-1 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 font-medium flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Archive className="w-3 h-3" />
                            <span>归档</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => setRestoringHouse(house)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <ArchiveRestore className="w-3 h-3" />
                            <span>恢复启用</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 单个录入建档弹窗 */}
      {showSingleModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-lg w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" /> 单个鹿只入库与耳标绑定
              </h3>
              <button onClick={() => setShowSingleModal(false)} className="text-slate-400 hover:text-slate-700">
                ✕
              </button>
            </div>

            <form onSubmit={handleSingleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 flex items-center justify-between">
                    <span>唯一鹿只识别编码 *</span>
                    <span className="text-[10px] text-slate-400">不可重复</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="如: LC-2026-0201"
                    value={newDeerForm.deerCode}
                    onChange={(e) => {
                      setSingleFormError('');
                      setNewDeerForm({ ...newDeerForm, deerCode: e.target.value });
                    }}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">鹿只名称 *</label>
                  <input
                    type="text"
                    required
                    value={newDeerForm.name}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 flex items-center justify-between">
                    <span>选择未绑定耳标 (E501-R1)</span>
                    <span className="text-[10px] text-emerald-600 font-mono">
                      空闲 {availableEarTags.length} 枚
                    </span>
                  </label>
                  {availableEarTags.length === 0 ? (
                    <div className="w-full bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl text-[11px] text-amber-700">
                      暂无空闲未绑定耳标，请先在「定位耳标管理」新增或批量导入
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {availableEarTags.length > 8 && (
                        <input
                          type="text"
                          value={singleTagSearch}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSingleTagSearch(val);
                            const hit = availableEarTags.find(
                              (t) =>
                                t.code.toLowerCase().includes(val.trim().toLowerCase()) ||
                                t.name.toLowerCase().includes(val.trim().toLowerCase())
                            );
                            if (hit) setNewDeerForm((prev) => ({ ...prev, earTagId: hit.code }));
                          }}
                          placeholder="输入关键字快速筛选耳标..."
                          className="w-full bg-white border border-slate-200 px-2.5 py-1 rounded-lg text-[11px] text-slate-700 focus:border-emerald-500 focus:outline-none"
                        />
                      )}
                      <select
                        required
                        value={newDeerForm.earTagId}
                        onChange={(e) => {
                          setSingleFormError('');
                          setNewDeerForm({ ...newDeerForm, earTagId: e.target.value });
                        }}
                        className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-emerald-700 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none"
                      >
                        <option value="">请选择未绑定耳标编号</option>
                        {filteredSingleEarTags.map((tag) => (
                          <option key={tag.id} value={tag.code}>
                            {tag.code}（空闲未绑定）
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
              {singleFormError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-[11px]">
                  {singleFormError}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">品种</label>
                  <select
                    value={newDeerForm.breed}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, breed: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {breeds.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                    {breeds.length === 0 && <option value={newDeerForm.breed}>{newDeerForm.breed}</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">性别</label>
                  <select
                    value={newDeerForm.gender}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, gender: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    <option value="公">公 (雄性)</option>
                    <option value="母">母 (雌性)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">月龄</label>
                  <input
                    type="number"
                    value={newDeerForm.ageMonths}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, ageMonths: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">分配初始圈舍</label>
                  <select
                    value={newDeerForm.houseId}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, houseId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {activeHouses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} (在栏 {h.currentCount}/{h.capacity})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] text-slate-400">
                    仅建档时分配，后续换舍请使用「转舍调群」功能
                  </p>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">体重 (kg)</label>
                  <input
                    type="number"
                    value={newDeerForm.weightKg}
                    onChange={(e) => setNewDeerForm({ ...newDeerForm, weightKg: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200/80 text-[11px] text-emerald-800">
                ✓ 自动生成RFID电子档案与唯一档案号，数据毫秒级同步至边缘测温主机与PDA终端。
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowSingleModal(false)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={availableEarTags.length === 0 || !newDeerForm.earTagId}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs shadow-sm"
                >
                  确认录入建档
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 批量导入 / 批量快速入库弹窗 */}
      {showBatchModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-3xl w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> 批量导入鹿只档案
                </h3>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setBatchModalMode('import')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      batchModalMode === 'import'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Excel/CSV 查重导入
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchModalMode('quick')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      batchModalMode === 'quick'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    按数量快速生成
                  </button>
                </div>
              </div>
              <button onClick={() => setShowBatchModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                ✕
              </button>
            </div>

            {batchModalMode === 'import' ? (
              <div className="space-y-4 text-xs flex-1 overflow-y-auto flex flex-col">
                {/* 文件提示栏 + 下载模板 */}
                <div className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <span className="font-semibold text-slate-800 truncate">
                      {batchImportFileName
                        ? `已选择文件：${batchImportFileName}`
                        : '选择或拖拽 Excel 文件（支持 .xlsx、.xls、.csv 格式）'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleDownloadDeerTemplate}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载导入模板</span>
                    </button>
                    {batchImportRawRows.length > 0 && (
                      <label className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium inline-flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>重新选择</span>
                        <input
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          onChange={handleBatchFileChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {batchImportError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{batchImportError}</span>
                  </div>
                )}

                {batchImportRows.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono">
                          共 {batchImportStats.total} 条
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono">
                          新增 {batchImportStats.add} 头
                        </span>
                        {batchImportStats.overwrite > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-mono">
                            覆盖更新 {batchImportStats.overwrite} 头
                          </span>
                        )}
                        {batchImportStats.superseded > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 font-mono">
                            被后续行覆盖 {batchImportStats.superseded} 条
                          </span>
                        )}
                        {batchImportStats.skip > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-mono">
                            跳过忽略 {batchImportStats.skip} 条
                          </span>
                        )}
                        {batchImportStats.error > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 font-mono">
                            缺失异常 {batchImportStats.error} 条
                          </span>
                        )}
                      </div>
                      {batchImportStats.nonExecutable > 0 && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={batchImportOnlyErrors}
                            onChange={(e) => setBatchImportOnlyErrors(e.target.checked)}
                            className="rounded border-slate-300 text-rose-600"
                          />
                          <span>仅看冲突/异常行</span>
                        </label>
                      )}
                    </div>

                    <div className="border border-slate-200 rounded-xl overflow-auto max-h-60">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2 whitespace-nowrap">行号</th>
                            <th className="px-3 py-2 whitespace-nowrap">处理策略</th>
                            <th className="px-3 py-2 whitespace-nowrap">鹿只识别编码</th>
                            <th className="px-3 py-2 whitespace-nowrap">耳标编号</th>
                            <th className="px-3 py-2 whitespace-nowrap">鹿只名称</th>
                            <th className="px-3 py-2 whitespace-nowrap">品种/性别</th>
                            <th className="px-3 py-2 whitespace-nowrap">目标鹿舍</th>
                            <th className="px-3 py-2 whitespace-nowrap">说明</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {batchImportRows
                            .filter((r) =>
                              !batchImportOnlyErrors
                                ? true
                                : r.action !== 'add' && r.action !== 'overwrite'
                            )
                            .map((row) => (
                              <tr
                                key={`${row.rowNum}-${row.earTagId}`}
                                className={
                                  row.action === 'error'
                                    ? 'bg-rose-50/50'
                                    : row.action === 'overwrite'
                                    ? 'bg-blue-50/40'
                                    : row.action === 'skip'
                                    ? 'bg-amber-50/40'
                                    : row.action === 'superseded'
                                    ? 'bg-slate-50/80 text-slate-400'
                                    : 'hover:bg-slate-50'
                                }
                              >
                                <td className="px-3 py-2 font-mono text-slate-400">#{row.rowNum}</td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {row.action === 'add' && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-semibold">
                                      新增
                                    </span>
                                  )}
                                  {row.action === 'overwrite' && (
                                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">
                                      覆盖更新
                                    </span>
                                  )}
                                  {row.action === 'superseded' && (
                                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 font-medium">
                                      已覆盖
                                    </span>
                                  )}
                                  {row.action === 'skip' && (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700 font-semibold">
                                      跳过忽略
                                    </span>
                                  )}
                                  {row.action === 'error' && (
                                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                                      异常拦截
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {row.deerCode}
                                  {row.keepExistingCode ? (
                                    <span className="ml-1 text-[10px] font-sans text-blue-600">
                                      (保留)
                                    </span>
                                  ) : (
                                    row.deerCodeAuto && (
                                      <span className="ml-1 text-[10px] font-sans text-amber-600">
                                        (自动)
                                      </span>
                                    )
                                  )}
                                </td>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                  {row.earTagId || <span className="text-rose-500">（空）</span>}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">{row.name}</td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {row.breed} / {row.gender}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">{row.houseName}</td>
                                <td
                                  className={`px-3 py-2 ${
                                    row.action === 'error'
                                      ? 'text-rose-600 font-medium'
                                      : row.action === 'overwrite'
                                      ? 'text-blue-700'
                                      : row.action === 'skip'
                                      ? 'text-amber-700'
                                      : row.action === 'superseded'
                                      ? 'text-slate-400'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {row.reason}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setBatchDragging(true);
                    }}
                    onDragLeave={() => setBatchDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setBatchDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) parseDeerBatchFile(file);
                    }}
                    className={`flex flex-col items-center justify-center py-12 px-6 rounded-2xl border-2 border-dashed cursor-pointer transition-colors ${
                      batchDragging
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-emerald-400/90 bg-emerald-50/20 hover:bg-emerald-50/40'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100/80 text-emerald-600 flex items-center justify-center mb-3">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      点击选择或拖拽鹿只档案 Excel 数据至此处
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      支持标准 Excel 工作簿（xlsx / xls / csv）文件格式
                    </div>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleBatchFileChange}
                      className="hidden"
                    />
                  </label>
                )}

                {/* 重复冲突策略卡片 */}
                <div className="px-4 py-3 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Files className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        耳标编号重复冲突策略
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {batchConflictMode === 'overwrite'
                          ? '鹿只识别编码全局唯一、不允许重复；耳标重复时覆盖更新（以最后一条为准）'
                          : '鹿只识别编码全局唯一、不允许重复；耳标重复时跳过忽略，不更新已有信息'}
                      </div>
                    </div>
                  </div>
                  <div className="inline-flex items-center p-1 rounded-lg border border-slate-200 bg-slate-50 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBatchConflictMode('overwrite')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        batchConflictMode === 'overwrite'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      覆盖更新
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchConflictMode('skip')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        batchConflictMode === 'skip'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      跳过忽略
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    {batchImportRows.length === 0
                      ? '请先选择或拖拽 Excel 文件（xlsx / xls / csv）'
                      : `待执行：新增 ${batchImportStats.add} · 覆盖更新 ${batchImportStats.overwrite} · 跳过/覆盖 ${batchImportStats.skip + batchImportStats.superseded}${batchImportStats.error > 0 ? ` · 拦截 ${batchImportStats.error}` : ''}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBatchModal(false)}
                      className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-medium cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={batchImportStats.executable === 0}
                      onClick={handleConfirmBatchImport}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>确认批量导入 ({batchImportStats.executable} 条)</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBatchSubmit} className="space-y-3 text-xs">
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                  按数量快速生成的新鹿初始为「未绑定」耳标状态，后续请在鹿只列表中逐一绑定空闲耳标。
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">批量入库数量 (只)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={batchForm.count}
                    onChange={(e) => setBatchForm({ ...batchForm, count: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 mb-1">品种</label>
                  <select
                    value={batchForm.breed}
                    onChange={(e) => setBatchForm({ ...batchForm, breed: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {breeds.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                    {breeds.length === 0 && <option value={batchForm.breed}>{batchForm.breed}</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 mb-1">目标圈舍</label>
                  <select
                    value={batchForm.houseId}
                    onChange={(e) => setBatchForm({ ...batchForm, houseId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {activeHouses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} (在栏 {h.currentCount}/{h.capacity})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] text-slate-400">
                    仅建档时分配，后续换舍请使用「转舍调群」功能
                  </p>
                </div>

                <div className="pt-2 flex justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setShowBatchModal(false)}
                    className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                  >
                    立即批量入库
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 登记转舍调群弹窗 */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-lg w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-emerald-600" /> 登记鹿只调群 / 转舍
              </h3>
              <button
                onClick={() => {
                  setShowTransferModal(false);
                  setTransferDeerSearch('');
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-slate-600">选择调出鹿只 (耳标号)</label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {transferDeerSearch.trim()
                      ? `匹配 ${filteredTransferableDeers.length} / ${boundDeers.length} 头`
                      : `共 ${boundDeers.length} 头可选`}
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="快速搜索识别编码 / 耳标号 / 鹿只名称 / 当前圈舍..."
                    value={transferDeerSearch}
                    onChange={(e) => {
                      const nextQuery = e.target.value;
                      setTransferDeerSearch(nextQuery);
                      const q = nextQuery.trim().toLowerCase();
                      const matches = q
                        ? boundDeers.filter(
                            (d) =>
                              (d.deerCode || '').toLowerCase().includes(q) ||
                              d.earTagId.toLowerCase().includes(q) ||
                              d.name.toLowerCase().includes(q) ||
                              d.houseName.toLowerCase().includes(q) ||
                              d.breed.toLowerCase().includes(q)
                          )
                        : boundDeers;
                      if (matches.length > 0 && !matches.some((m) => m.earTagId === transferForm.tagId)) {
                        setTransferForm((prev) => ({ ...prev, tagId: matches[0].earTagId }));
                      }
                    }}
                    className="w-full bg-white border border-slate-200 focus:border-emerald-600 pl-8 pr-7 py-1.5 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors"
                  />
                  {transferDeerSearch && (
                    <button
                      type="button"
                      onClick={() => setTransferDeerSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="清空搜索"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {filteredTransferableDeers.length > 0 ? (
                  <select
                    value={transferForm.tagId}
                    onChange={(e) => setTransferForm({ ...transferForm, tagId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-mono font-bold focus:border-emerald-600 focus:outline-none"
                  >
                    {filteredTransferableDeers.map((d) => (
                      <option key={d.id} value={d.earTagId}>
                        {d.deerCode} · {d.earTagId} - {d.name} ({d.houseName})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full bg-amber-50 border border-amber-200/80 px-3 py-2 rounded-xl text-amber-700 text-[11px]">
                    未找到匹配「{transferDeerSearch}」的鹿只，请更换关键词重试。
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">目标调入圈舍</label>
                  <select
                    value={transferForm.toHouse}
                    onChange={(e) => setTransferForm({ ...transferForm, toHouse: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {activeHouses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} (在栏 {h.currentCount}/{h.capacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 mb-1">转群类型</label>
                  <select
                    value={transferForm.transferType}
                    onChange={(e) => setTransferForm({ ...transferForm, transferType: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    <option value="发情配种">发情配种转舍</option>
                    <option value="病患隔离">病患隔离特护</option>
                    <option value="断奶分栏">育成断奶分栏</option>
                    <option value="常规调配">常规舍位调配</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 mb-1">经办人</label>
                <input
                  type="text"
                  value={transferForm.operator}
                  onChange={(e) => setTransferForm({ ...transferForm, operator: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                />
              </div>

              <div>
                <label className="block text-slate-600 mb-1">转舍原因说明</label>
                <textarea
                  rows={2}
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTransferModal(false);
                    setTransferDeerSearch('');
                  }}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={filteredTransferableDeers.length === 0}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  立即生效流转
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 编辑鹿只信息弹窗 */}
      {editingDeer && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-lg w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-600" /> 编辑鹿只档案信息
              </h3>
              <button
                onClick={() => setEditingDeer(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 flex items-center justify-between">
                    <span>唯一鹿只识别编码 *</span>
                    <span className="text-[10px] text-slate-400">不可重复</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.deerCode}
                    onChange={(e) => {
                      setEditFormError('');
                      setEditForm({ ...editForm, deerCode: e.target.value });
                    }}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">鹿只名称</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              {editFormError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-[11px]">
                  {editFormError}
                </div>
              )}

              <div>
                <label className="block text-slate-600 mb-1">耳标编码</label>
                <input
                  type="text"
                  placeholder="留空则保持未绑定"
                  value={editForm.earTagId}
                  onChange={(e) => setEditForm({ ...editForm, earTagId: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-emerald-700 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">品种类型</label>
                  <select
                    value={editForm.breed}
                    onChange={(e) => setEditForm({ ...editForm, breed: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    {breeds.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                    {editForm.breed && !breeds.some((b) => b.name === editForm.breed) && (
                      <option value={editForm.breed}>{editForm.breed}（已删除鹿种）</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">性别</label>
                  <select
                    value={editForm.gender}
                    onChange={(e) => setEditForm({ ...editForm, gender: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    <option value="公">公</option>
                    <option value="母">母</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">当前体征 (℃)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editForm.temperature}
                    onChange={(e) => setEditForm({ ...editForm, temperature: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 flex items-center gap-1">
                    <span>养殖所在圈舍区域</span>
                    <Lock className="w-3 h-3 text-slate-400" />
                  </label>
                  <div
                    className="w-full bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-600 flex items-center justify-between gap-2 cursor-not-allowed"
                    title="建档完成后不可在档案中直接更改圈舍，请使用转舍调群功能"
                  >
                    <span className="truncate font-medium">
                      {editingDeer.houseName}
                      {editingDeer.houseId === 'UNASSIGNED'
                        ? ' (待分群)'
                        : !activeHouses.some((h) => h.id === editingDeer.houseId)
                        ? ' (已归档)'
                        : ''}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">已锁定</span>
                  </div>
                  <p className="mt-1 text-[10px] text-amber-600">
                    建档后不可修改，变换圈舍请使用「转舍调群」功能
                  </p>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">月龄</label>
                  <input
                    type="number"
                    value={editForm.ageMonths}
                    onChange={(e) => setEditForm({ ...editForm, ageMonths: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">体重 (kg)</label>
                  <input
                    type="number"
                    value={editForm.weightKg}
                    onChange={(e) => setEditForm({ ...editForm, weightKg: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">建档人</label>
                  <input
                    type="text"
                    value={editForm.creator}
                    onChange={(e) => setEditForm({ ...editForm, creator: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">健康与巡检备注</label>
                  <input
                    type="text"
                    value={editForm.healthNote}
                    onChange={(e) => setEditForm({ ...editForm, healthNote: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setEditingDeer(null)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  保存修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 绑定耳标弹窗 */}
      {bindingDeer && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-teal-600" /> 绑定测温耳标
              </h3>
              <button
                onClick={() => setBindingDeer(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleBindSubmit} className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1">
                <div>
                  <span className="text-slate-400">绑定鹿只：</span>
                  <strong className="text-slate-900">{bindingDeer.name}</strong>
                </div>
                <div>
                  <span className="text-slate-400">所属圈舍：</span>
                  <span className="text-slate-700">{bindingDeer.houseName}</span>
                </div>
              </div>

              {availableEarTags.length > 0 && (
                <div>
                  <label className="block text-slate-600 mb-1">选择待领用/已回收耳标</label>
                  <select
                    value={availableEarTags.some((t) => t.code === bindTagInput) ? bindTagInput : ''}
                    onChange={(e) => {
                      setBindTagInput(e.target.value);
                      setBindError('');
                    }}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 font-mono"
                  >
                    <option value="">-- 请选择空闲耳标或下方手动输入 --</option>
                    {availableEarTags.map((tag) => (
                      <option key={tag.id} value={tag.code}>
                        {tag.code} · {tag.name} ({tag.lastActive})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-600 mb-1">耳标编码</label>
                <input
                  type="text"
                  required
                  placeholder="请输入或确认耳标编码，如 E501-R1-0201"
                  value={bindTagInput}
                  onChange={(e) => {
                    setBindTagInput(e.target.value);
                    setBindError('');
                  }}
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-emerald-700 font-mono font-bold focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              {bindError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-[11px]">
                  {bindError}
                </div>
              )}

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setBindingDeer(null)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  确认绑定
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 回收耳标确认弹窗 */}
      {recyclingDeer && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-600" /> 确认回收耳标
              </h3>
              <button
                onClick={() => setRecyclingDeer(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-rose-50/70 border border-rose-200/80 p-3 rounded-xl space-y-1.5">
                <div>
                  <span className="text-slate-500">目标鹿只：</span>
                  <strong className="text-slate-900">{recyclingDeer.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500">当前绑定耳标：</span>
                  <strong className="font-mono text-rose-700">{recyclingDeer.earTagId}</strong>
                </div>
              </div>

              <p className="text-slate-600 leading-relaxed">
                回收后，该鹿只耳标状态将变更为「未绑定」，原耳标将释放为空闲状态并可重新绑定给其他鹿只使用。
              </p>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setRecyclingDeer(null)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleRecycleConfirm}
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  确认回收
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 新增 / 编辑鹿舍弹窗 */}
      {showHouseModal && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
          onClick={() => setShowHouseModal(false)}
        >
          <div
            className="bg-white border border-slate-200/80 rounded-2xl max-w-xl w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  {editingHouse ? `编辑鹿舍信息 · ${editingHouse.id}` : '新增鹿舍档案'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {editingHouse
                    ? '修改鹿舍名称时，系统将自动同步更新关联鹿只与物联设备的鹿舍名称。'
                    : '配置鹿舍基本属性、栏位容量及绑定的定位基站与环境采集箱。'}
                </p>
              </div>
              <button
                onClick={() => setShowHouseModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleHouseFormSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">鹿舍编号 *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingHouse)}
                    value={houseForm.id}
                    onChange={(e) => {
                      setHouseForm({ ...houseForm, id: e.target.value });
                      setHouseFormError('');
                    }}
                    placeholder="如 H-05"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">鹿舍名称 *</label>
                  <input
                    type="text"
                    required
                    value={houseForm.name}
                    onChange={(e) => {
                      setHouseForm({ ...houseForm, name: e.target.value });
                      setHouseFormError('');
                    }}
                    placeholder="如 5号生态繁育鹿舍"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">鹿舍类型</label>
                  <select
                    value={houseForm.type}
                    onChange={(e) =>
                      setHouseForm({ ...houseForm, type: e.target.value as HouseInfo['type'] })
                    }
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    <option value="公鹿舍">公鹿舍</option>
                    <option value="母鹿舍">母鹿舍</option>
                    <option value="育成鹿舍">育成鹿舍</option>
                    <option value="隔离/产房">隔离/产房</option>
                    <option value="综合鹿舍">综合鹿舍</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">核定容量 (头) *</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={houseForm.capacity}
                    onChange={(e) => setHouseForm({ ...houseForm, capacity: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">栏位数量 (个)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={houseForm.penCount}
                    onChange={(e) => setHouseForm({ ...houseForm, penCount: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">责任饲养员 / 管理员</label>
                  <input
                    type="text"
                    value={houseForm.manager}
                    onChange={(e) => setHouseForm({ ...houseForm, manager: e.target.value })}
                    placeholder="如 张班长"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">运行 / 环控状态</label>
                  <select
                    value={houseForm.status}
                    onChange={(e) =>
                      setHouseForm({ ...houseForm, status: e.target.value as HouseInfo['status'] })
                    }
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                  >
                    <option value="normal">正常 (Normal)</option>
                    <option value="warning">环境预警 (Warning)</option>
                    <option value="danger">告警处置中 (Danger)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">关联定位基站 ID</label>
                  <input
                    type="text"
                    list="house-base-station-options"
                    value={houseForm.hostId}
                    onChange={(e) => setHouseForm({ ...houseForm, hostId: e.target.value })}
                    placeholder="如 BS-H05"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800"
                  />
                  <datalist id="house-base-station-options">
                    {baseStations
                      .filter((bs) => bs.zoneType === 'house')
                      .map((bs) => (
                        <option key={bs.id} value={bs.id}>
                          {bs.id} · {bs.name}
                        </option>
                      ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">环境采集箱编号</label>
                  <input
                    type="text"
                    value={houseForm.tempSensorId}
                    onChange={(e) => setHouseForm({ ...houseForm, tempSensorId: e.target.value })}
                    placeholder="如 ENV-BOX-05"
                    className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  关联 AI 摄像机点位 (多个请用英文逗号分隔)
                </label>
                <input
                  type="text"
                  value={houseForm.cameraIdsText}
                  onChange={(e) => setHouseForm({ ...houseForm, cameraIdsText: e.target.value })}
                  placeholder="如 CAM-01, CAM-02"
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl font-mono text-slate-800"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">鹿舍功能与管理备注</label>
                <textarea
                  rows={2}
                  value={houseForm.note}
                  onChange={(e) => setHouseForm({ ...houseForm, note: e.target.value })}
                  placeholder="记录该鹿舍的饲养定位、通风消毒规范或特殊设施说明..."
                  className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                />
              </div>

              {editingHouse &&
                Number(houseForm.capacity) <
                  deers.filter((d) => d.houseId === editingHouse.id).length && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      提示：当前在栏鹿只为{' '}
                      {deers.filter((d) => d.houseId === editingHouse.id).length} 头，低于您设置的核定容量{' '}
                      {houseForm.capacity} 头，保存后该鹿舍将显示超容状态。
                    </span>
                  </div>
                )}

              {houseFormError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-[11px]">
                  {houseFormError}
                </div>
              )}

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowHouseModal(false)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  {editingHouse ? '保存鹿舍修改' : '确认新增鹿舍'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 鹿舍归档与关联鹿只处置弹窗 */}
      {archivingHouse && (() => {
        const linkedDeers = deers.filter((d) => d.houseId === archivingHouse.id);
        const targetCandidates = activeHouses.filter((h) => h.id !== archivingHouse.id);
        const selectedTarget = targetCandidates.find((h) => h.id === archiveForm.targetHouseId);
        const targetLinkedCount = selectedTarget
          ? deers.filter((d) => d.houseId === selectedTarget.id).length
          : 0;
        const targetRemaining = selectedTarget ? selectedTarget.capacity - targetLinkedCount : 0;

        return (
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
            onClick={() => setArchivingHouse(null)}
          >
            <div
              className="bg-white border border-slate-200/80 rounded-2xl max-w-xl w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Archive className="w-4 h-4 text-amber-600" /> 归档鹿舍与关联鹿只处理方案
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    归档后该鹿舍将停止接收新入库和转入鹿只，并按选定方案妥善处置在栏鹿只。
                  </p>
                </div>
                <button
                  onClick={() => setArchivingHouse(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleArchiveSubmit} className="space-y-4 text-xs">
                {/* 拟归档鹿舍摘要 */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        {archivingHouse.id}
                      </span>
                      <strong className="text-slate-900 text-sm">{archivingHouse.name}</strong>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      类型：{archivingHouse.type} · 核定容量：{archivingHouse.capacity} 头 · 负责人：
                      {archivingHouse.manager || '未指定'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">当前关联在栏鹿只</div>
                    <div
                      className={`text-lg font-extrabold font-mono ${
                        linkedDeers.length > 0 ? 'text-amber-600' : 'text-emerald-700'
                      }`}
                    >
                      {linkedDeers.length} 头
                    </div>
                  </div>
                </div>

                {/* 关联鹿只处理方案 */}
                {linkedDeers.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-600" />
                      <span>检测到该鹿舍仍有 {linkedDeers.length} 头关联鹿只，请选择处理方案：</span>
                    </div>

                    {/* 方案 1：整群迁入其他在用鹿舍 */}
                    <label
                      className={`block rounded-xl border p-3 transition-colors cursor-pointer ${
                        archiveForm.deerAction === 'transfer_target'
                          ? 'border-emerald-500 bg-emerald-50/50'
                          : 'border-slate-200 hover:border-slate-300'
                      } ${targetCandidates.length === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="deerAction"
                          disabled={targetCandidates.length === 0}
                          checked={archiveForm.deerAction === 'transfer_target'}
                          onChange={() => {
                            setArchiveForm({ ...archiveForm, deerAction: 'transfer_target' });
                            setArchiveError('');
                          }}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">
                              方案一：整群一键迁移至其他在用鹿舍
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                              推荐
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600">
                            自动将 {linkedDeers.length} 头鹿只档案划转至目标鹿舍，同步更新在栏计数并批量生成「转舍记录」。
                          </p>

                          {targetCandidates.length === 0 ? (
                            <div className="text-[11px] text-rose-600">
                              当前无其他在用鹿舍可供迁入，请选择下方其他方案。
                            </div>
                          ) : (
                            archiveForm.deerAction === 'transfer_target' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    目标接收鹿舍 *
                                  </label>
                                  <select
                                    value={archiveForm.targetHouseId}
                                    onChange={(e) => {
                                      setArchiveForm({
                                        ...archiveForm,
                                        targetHouseId: e.target.value,
                                      });
                                      setArchiveError('');
                                    }}
                                    className="w-full bg-white border border-emerald-200 px-2.5 py-1.5 rounded-lg text-slate-800"
                                  >
                                    {targetCandidates.map((h) => {
                                      const hCount = deers.filter((d) => d.houseId === h.id).length;
                                      return (
                                        <option key={h.id} value={h.id}>
                                          {h.name} (余位 {h.capacity - hCount} / {h.capacity})
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    调群类型
                                  </label>
                                  <select
                                    value={archiveForm.transferType}
                                    onChange={(e) =>
                                      setArchiveForm({
                                        ...archiveForm,
                                        transferType: e.target.value as TransferRecord['transferType'],
                                      })
                                    }
                                    className="w-full bg-white border border-emerald-200 px-2.5 py-1.5 rounded-lg text-slate-800"
                                  >
                                    <option value="常规调群">常规调群</option>
                                    <option value="断奶分群">断奶分群</option>
                                    <option value="病患隔离">病患隔离</option>
                                    <option value="发情配种">发情配种</option>
                                  </select>
                                </div>
                                {selectedTarget && linkedDeers.length > targetRemaining && (
                                  <div className="sm:col-span-2 bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1.5 rounded-lg text-[11px]">
                                    容量提示：【{selectedTarget.name}】当前剩余容量{' '}
                                    {Math.max(0, targetRemaining)} 头，迁入 {linkedDeers.length}{' '}
                                    头后将超出核定容量，请后续及时分栏。
                                  </div>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    </label>

                    {/* 方案 2：移出圈舍，转为待分群状态 */}
                    <label
                      className={`block rounded-xl border p-3 transition-colors cursor-pointer ${
                        archiveForm.deerAction === 'unassign'
                          ? 'border-emerald-500 bg-emerald-50/50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="deerAction"
                          checked={archiveForm.deerAction === 'unassign'}
                          onChange={() => {
                            setArchiveForm({ ...archiveForm, deerAction: 'unassign' });
                            setArchiveError('');
                          }}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="flex-1">
                          <div className="font-bold text-slate-900">
                            方案二：移出当前圈舍（转为「待分群/已出栏暂存」状态）
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            清空该舍在栏计数并将这 {linkedDeers.length} 头鹿只置为待分群状态，可在「鹿只建档」中逐一重新分配新鹿舍。
                          </p>
                        </div>
                      </div>
                    </label>

                    {/* 方案 3：保留原鹿舍关联（只读历史记录） */}
                    <label
                      className={`block rounded-xl border p-3 transition-colors cursor-pointer ${
                        archiveForm.deerAction === 'keep_readonly'
                          ? 'border-emerald-500 bg-emerald-50/50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="deerAction"
                          checked={archiveForm.deerAction === 'keep_readonly'}
                          onChange={() => {
                            setArchiveForm({ ...archiveForm, deerAction: 'keep_readonly' });
                            setArchiveError('');
                          }}
                          className="mt-0.5 accent-emerald-600"
                        />
                        <div className="flex-1">
                          <div className="font-bold text-slate-900">
                            方案三：保留原鹿舍关联（历史档案只读封存）
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            适用于季节性休舍或历史盘点封存；鹿只档案继续保留原鹿舍归属标识并标记为「已归档」，后续不可向该舍新增或转入鹿只。
                          </p>
                        </div>
                      </div>
                    </label>
                  </div>
                ) : (
                  <div className="bg-emerald-50 border border-emerald-200/80 text-emerald-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>该鹿舍当前无关联在栏鹿只，可直接安全归档封存。</span>
                  </div>
                )}

                {/* 归档原因与经办人 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 font-semibold mb-1">归档原因 *</label>
                    <input
                      type="text"
                      required
                      value={archiveForm.reason}
                      onChange={(e) => {
                        setArchiveForm({ ...archiveForm, reason: e.target.value });
                        setArchiveError('');
                      }}
                      placeholder="如 圈舍消杀休整 / 设施改造 / 合并停用"
                      className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {['圈舍消杀休整', '设施升级改造', '季节性合并停用', '设备检修维护'].map(
                        (preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setArchiveForm({ ...archiveForm, reason: preset })}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
                          >
                            {preset}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">归档经办人</label>
                    <input
                      type="text"
                      value={archiveForm.operator}
                      onChange={(e) => setArchiveForm({ ...archiveForm, operator: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-slate-800"
                    />
                  </div>
                </div>

                {archiveError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-[11px]">
                    {archiveError}
                  </div>
                )}

                <div className="pt-2 flex justify-end space-x-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setArchivingHouse(null)}
                    className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer flex items-center gap-1.5"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>
                      {linkedDeers.length > 0 ? '确认归档并执行鹿只处理' : '确认归档鹿舍'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* 查看鹿舍详情与关联鹿只弹窗 */}
      {viewingHouse && (() => {
        const houseDeers = deers.filter((d) => d.houseId === viewingHouse.id);
        return (
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
            onClick={() => setViewingHouse(null)}
          >
            <div
              className="bg-white border border-slate-200/80 rounded-2xl max-w-2xl w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95 max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-3 shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    {viewingHouse.name} ({viewingHouse.id}) · 关联鹿只台账
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    类型：{viewingHouse.type} · 在栏 {houseDeers.length} / {viewingHouse.capacity} 头 · 定位基站 {viewingHouse.hostId}
                    {viewingHouse.archived ? ' · 【已归档】' : ''}
                  </p>
                </div>
                <button
                  onClick={() => setViewingHouse(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto border border-slate-100 rounded-xl">
                {houseDeers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    该鹿舍当前暂无关联在栏鹿只。
                  </div>
                ) : (
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-[#f6faf7] text-[11px] text-slate-500 font-semibold border-b border-slate-100 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 whitespace-nowrap">鹿只识别编码</th>
                        <th className="px-3 py-2 whitespace-nowrap">耳标编码</th>
                        <th className="px-3 py-2 whitespace-nowrap">鹿只名称</th>
                        <th className="px-3 py-2 whitespace-nowrap">品种/性别</th>
                        <th className="px-3 py-2 whitespace-nowrap">栏位</th>
                        <th className="px-3 py-2 whitespace-nowrap">体温</th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {houseDeers.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-700 font-semibold whitespace-nowrap">
                            {d.deerCode}
                          </td>
                          <td className="px-3 py-2 font-mono text-emerald-700 font-bold whitespace-nowrap">
                            {d.earTagId}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{d.name}</td>
                          <td className="px-3 py-2">
                            {d.breed} ({d.gender})
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-500">{d.penNo}</td>
                          <td className="px-3 py-2 font-mono">{d.temperature}℃</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              onClick={() => {
                                setViewingHouse(null);
                                onSelectDeer(d);
                              }}
                              className="text-emerald-700 hover:underline font-medium cursor-pointer"
                            >
                              档案详情
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 flex justify-between items-center text-xs shrink-0">
                <span className="text-slate-500">共 {houseDeers.length} 条关联鹿只记录</span>
                <button
                  onClick={() => setViewingHouse(null)}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 恢复启用鹿舍确认弹窗 */}
      {restoringHouse && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
          onClick={() => setRestoringHouse(null)}
        >
          <div
            className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-5 text-slate-800 shadow-2xl animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ArchiveRestore className="w-4 h-4 text-emerald-600" /> 确认恢复启用鹿舍
              </h3>
              <button
                onClick={() => setRestoringHouse(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-emerald-50/70 border border-emerald-200/80 p-3 rounded-xl space-y-1">
                <div>
                  <span className="text-slate-500">目标鹿舍：</span>
                  <strong className="text-slate-900">
                    {restoringHouse.name} ({restoringHouse.id})
                  </strong>
                </div>
                {restoringHouse.archiveReason && (
                  <div>
                    <span className="text-slate-500">原归档原因：</span>
                    <span className="text-slate-700">{restoringHouse.archiveReason}</span>
                  </div>
                )}
              </div>

              <p className="text-slate-600 leading-relaxed">
                恢复启用后，该鹿舍状态将变更为「在用中」，可重新用于鹿只入库建档、批量入库及转舍调群分配。
              </p>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setRestoringHouse(null)}
                  className="px-3.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  确认恢复启用
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
