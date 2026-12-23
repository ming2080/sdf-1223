import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmConditionOperator,
  AlarmEscalationRule,
  AlarmItem,
  AlarmLevelLabel,
  AlarmNotifyMethod,
  AlarmRule,
  AlarmRuleVersionRecord,
  AlarmScopeCondition,
  AlarmStrategyType,
  BaseStationZone,
  DeerBreedRecord,
  DeerRecord,
  DeviceInfo,
  EscalationTimeUnit,
  HouseInfo,
} from '../../types/deer';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  FileText,
  GitBranch,
  History,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { exportAlarmRulesToExcel } from '../../utils/exportAlarmRulesExcel';

interface AlarmManagerProps {
  subTab: 'rules' | 'feedback';
  rules: AlarmRule[];
  alarms: AlarmItem[];
  houses: HouseInfo[];
  baseStations: BaseStationZone[];
  breeds: DeerBreedRecord[];
  deers: DeerRecord[];
  devices: DeviceInfo[];
  currentUserName?: string;
  focusedAlarmId?: string | null;
  onClearFocusedAlarm?: () => void;
  onAppendDisposalLog?: (alarmId: string, operator: string, content: string) => void;
  onSaveRule: (rule: AlarmRule, isNew: boolean) => void;
  onUpdateRule: (rule: AlarmRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onResolveAlarm: (alarmId: string, handler: string, action: string, result: string) => void;
  onMarkFalsePositive: (alarmId: string, handler: string, reason: string) => void;
}

interface ConditionMetricOption {
  label: string;
  unit: string;
  defaultOp: AlarmConditionOperator;
  defaultThreshold: number;
  step: number;
  min?: number;
  max?: number;
}

const STRATEGY_TYPES: AlarmStrategyType[] = [
  '鹿只体温异常',
  '鹿舍气体检测异常',
  '越界告警',
  '鹿只运动步数异常告警',
  '人员闯入管理',
];

const ALARM_LEVEL_OPTIONS: AlarmLevelLabel[] = ['低', '中', '高'];

const STRATEGY_CONDITION_OPTIONS: Record<AlarmStrategyType, ConditionMetricOption[]> = {
  鹿只体温异常: [
    { label: '皮下体温 (高热)', unit: '℃', defaultOp: '>', defaultThreshold: 39.8, step: 0.1, min: 35, max: 45 },
    { label: '皮下体温 (过低)', unit: '℃', defaultOp: '<', defaultThreshold: 37.5, step: 0.1, min: 33, max: 42 },
    { label: '连续体温异常时长', unit: '分钟', defaultOp: '>=', defaultThreshold: 15, step: 5, min: 1, max: 240 },
  ],
  鹿舍气体检测异常: [
    { label: '氨气浓度 (NH₃)', unit: 'ppm', defaultOp: '>', defaultThreshold: 15, step: 0.5, min: 0, max: 100 },
    { label: '硫化氢浓度 (H₂S)', unit: 'ppm', defaultOp: '>', defaultThreshold: 2.5, step: 0.5, min: 0, max: 50 },
    { label: '二氧化碳浓度 (CO₂)', unit: 'ppm', defaultOp: '>', defaultThreshold: 850, step: 50, min: 300, max: 5000 },
    { label: '氮气浓度 (N₂)', unit: '%', defaultOp: '>', defaultThreshold: 80, step: 0.5, min: 60, max: 100 },
  ],
  越界告警: [
    { label: '越界触发次数', unit: '次', defaultOp: '>=', defaultThreshold: 1, step: 1, min: 1, max: 20 },
    { label: '离栏超出距离', unit: '米', defaultOp: '>', defaultThreshold: 10, step: 5, min: 1, max: 500 },
    { label: '越界停留时长', unit: '分钟', defaultOp: '>=', defaultThreshold: 5, step: 1, min: 1, max: 120 },
  ],
  鹿只运动步数异常告警: [
    { label: '每日运动步数', unit: '步', defaultOp: '<', defaultThreshold: 2500, step: 100, min: 0, max: 30000 },
    { label: '日均步数下降比例', unit: '%', defaultOp: '>=', defaultThreshold: 40, step: 5, min: 5, max: 100 },
    { label: '连续低活动时长', unit: '小时', defaultOp: '>=', defaultThreshold: 4, step: 1, min: 1, max: 24 },
  ],
  人员闯入管理: [
    { label: '闯入识别次数', unit: '次', defaultOp: '>=', defaultThreshold: 1, step: 1, min: 1, max: 50 },
    { label: '禁区停留时长', unit: '分钟', defaultOp: '>=', defaultThreshold: 1, step: 1, min: 1, max: 120 },
    { label: 'AI置信度阈值', unit: '%', defaultOp: '>=', defaultThreshold: 80, step: 5, min: 50, max: 100 },
  ],
};

const OPERATOR_OPTIONS: Array<{ value: AlarmConditionOperator; label: string }> = [
  { value: '>', label: '大于 (>)' },
  { value: '>=', label: '大于等于 (>=)' },
  { value: '<', label: '小于 (<)' },
  { value: '<=', label: '小于等于 (<=)' },
  { value: '=', label: '等于 (=)' },
];

const DEFAULT_AREA_CONDITIONS: AlarmScopeCondition[] = [
  { id: 'area-default-all', field: '全部区域', operator: '是', value: '全部鹿舍区域' },
];

const DEFAULT_DEER_CONDITIONS: AlarmScopeCondition[] = [
  { id: 'deer-default-all', field: '全部鹿只', operator: '是', value: '全部鹿只' },
];

const getDefaultScopeLabel = (strategyType?: AlarmStrategyType | '') =>
  strategyType === '鹿舍气体检测异常' || strategyType === '人员闯入管理'
    ? '全部鹿舍区域（默认）'
    : '全部鹿只 / 全部鹿舍区域（默认）';

type LinkedDeviceCategory = 'ear_tag' | 'env' | 'passage_reader';

const STRATEGY_LINKED_DEVICE_META: Record<
  AlarmStrategyType,
  {
    category: LinkedDeviceCategory;
    label: string;
    shortLabel: string;
    allLabel: string;
    searchPlaceholder: string;
    emptyText: string;
  }
> = {
  鹿只体温异常: {
    category: 'ear_tag',
    label: '联动定位耳标',
    shortLabel: '定位耳标',
    allLabel: '全部定位耳标（默认不限）',
    searchPlaceholder: '搜索耳标编号 / 绑定鹿只 / 所在鹿舍...',
    emptyText: '暂无可选定位耳标设备',
  },
  鹿只运动步数异常告警: {
    category: 'ear_tag',
    label: '联动定位耳标',
    shortLabel: '定位耳标',
    allLabel: '全部定位耳标（默认不限）',
    searchPlaceholder: '搜索耳标编号 / 绑定鹿只 / 所在鹿舍...',
    emptyText: '暂无可选定位耳标设备',
  },
  鹿舍气体检测异常: {
    category: 'env',
    label: '联动环境监测设备',
    shortLabel: '环境监测设备',
    allLabel: '全部环境监测设备（默认不限）',
    searchPlaceholder: '搜索设备编号 / 名称 / 所在鹿舍...',
    emptyText: '暂无可选环境监测设备',
  },
  越界告警: {
    category: 'passage_reader',
    label: '联动通道读卡器',
    shortLabel: '通道读卡器',
    allLabel: '全部通道读卡器（默认不限）',
    searchPlaceholder: '搜索读卡器编号 / 名称 / 安装位置...',
    emptyText: '暂无可选通道读卡器',
  },
  人员闯入管理: {
    category: 'passage_reader',
    label: '联动通道读卡器',
    shortLabel: '通道读卡器',
    allLabel: '全部通道读卡器（默认不限）',
    searchPlaceholder: '搜索读卡器编号 / 名称 / 安装位置...',
    emptyText: '暂无可选通道读卡器',
  },
};

const getCandidateDevicesForStrategy = (
  strategyType: AlarmStrategyType | '',
  devices: DeviceInfo[]
): DeviceInfo[] => {
  if (!strategyType) return [];
  const meta = STRATEGY_LINKED_DEVICE_META[strategyType];
  if (meta.category === 'ear_tag') {
    return devices.filter((d) => d.category === '耳标设备');
  }
  if (meta.category === 'env') {
    return devices.filter((d) => d.category === '环境设备');
  }
  return devices.filter(
    (d) =>
      d.category === '其他设备' &&
      (d.id.startsWith('CHANNEL') || d.type.includes('通道') || d.name.includes('通道'))
  );
};

const NOTIFY_TARGET_OPTIONS = [
  '当班饲养员 (王建国)',
  '环控巡检专员 (周明)',
  '驻场兽医 (李兽医)',
  '繁育班长 (王组长)',
  '驻场畜牧主管 (张工)',
  '养殖场场长 (陈场长)',
  '全员安防值班组',
];

const TIME_UNIT_OPTIONS: EscalationTimeUnit[] = ['分钟', '小时', '秒'];

const formatNow = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

const bumpMajorVersion = (version?: string): string => {
  const match = (version || 'V1.0').match(/V(\d+)(?:\.(\d+))?/i);
  if (!match) return 'V2.0';
  const major = Number(match[1]) || 1;
  return `V${major + 1}.0`;
};

const normalizeEscalationsForDiff = (list: AlarmEscalationRule[]) =>
  list
    .map(
      (e) =>
        `${e.level}|${e.target}|${e.level === '高' ? '' : `${e.countdownValue ?? ''}${e.countdownUnit ?? ''}`}`
    )
    .join(';');

const computeRuleChanges = (prev: AlarmRule, next: AlarmRule): string[] => {
  const changes: string[] = [];
  if (prev.name !== next.name) changes.push(`策略名称更新为「${next.name}」`);
  if (prev.strategyType !== next.strategyType)
    changes.push(`策略类型由「${prev.strategyType}」变更为「${next.strategyType}」`);
  if (prev.alarmLevel !== next.alarmLevel)
    changes.push(`告警级别由「${prev.alarmLevel}」调整为「${next.alarmLevel}」`);
  if (
    prev.conditionField !== next.conditionField ||
    prev.operator !== next.operator ||
    prev.threshold !== next.threshold ||
    prev.unit !== next.unit
  ) {
    changes.push(
      `策略条件变更为 ${next.conditionField} ${next.operator} ${next.threshold}${next.unit}`
    );
  }
  if (normalizeEscalationsForDiff(prev.escalations) !== normalizeEscalationsForDiff(next.escalations))
    changes.push('更新了通知人员及升级倒计时配置');
  if ([...prev.notifyMethods].sort().join(',') !== [...next.notifyMethods].sort().join(','))
    changes.push('更新了通知方式');
  if (
    prev.repeatAlarm !== next.repeatAlarm ||
    (prev.repeatAlarm && prev.repeatIntervalMinutes !== next.repeatIntervalMinutes)
  ) {
    changes.push(
      next.repeatAlarm
        ? `开启重复告警（每 ${next.repeatIntervalMinutes || 30} 分钟）`
        : '关闭重复告警'
    );
  }
  if (
    prev.effectiveCycle !== next.effectiveCycle ||
    (next.effectiveCycle === 'custom' &&
      (prev.customStartDate !== next.customStartDate ||
        prev.customEndDate !== next.customEndDate ||
        prev.customTimeRange !== next.customTimeRange))
  ) {
    changes.push(
      next.effectiveCycle === 'permanent' ? '生效周期调整为永久' : '更新了自定义生效周期'
    );
  }
  const prevDevices = [...(prev.linkedDeviceIds || [])].sort().join(',');
  const nextDevices = [...(next.linkedDeviceIds || [])].sort().join(',');
  if (prevDevices !== nextDevices) {
    changes.push(
      next.linkedDeviceIds && next.linkedDeviceIds.length > 0
        ? `调整联动设备为 ${next.linkedDeviceIds.length} 台指定设备`
        : '调整联动范围为全部对应设备'
    );
  }
  if (prev.enabled !== next.enabled) changes.push(next.enabled ? '状态调整为启用' : '状态调整为禁用');
  return changes;
};

interface RuleFormState {
  id: string;
  version: string;
  name: string;
  strategyType: AlarmStrategyType | '';
  alarmLevel: AlarmLevelLabel;
  conditionField: string;
  operator: AlarmConditionOperator | '';
  threshold: string;
  unit: string;
  escalations: Array<{
    level: AlarmLevelLabel;
    target: string;
    countdownValue: string;
    countdownUnit: EscalationTimeUnit;
  }>;
  notifyMethods: AlarmNotifyMethod[];
  repeatAlarm: boolean;
  repeatIntervalMinutes: string;
  effectiveCycle: 'permanent' | 'custom';
  customStartDate: string;
  customEndDate: string;
  customTimeRange: string;
  linkedDeviceIds: string[];
  enabled: boolean;
}

const createEmptyRuleForm = (nextSeq: number): RuleFormState => ({
  id: `STR-${String(nextSeq).padStart(2, '0')}`,
  version: 'V1.0',
  name: '',
  strategyType: '',
  alarmLevel: '高',
  conditionField: '',
  operator: '',
  threshold: '',
  unit: '',
  escalations: [
    { level: '低', target: '', countdownValue: '', countdownUnit: '分钟' },
    { level: '中', target: '', countdownValue: '', countdownUnit: '分钟' },
    { level: '高', target: '', countdownValue: '', countdownUnit: '分钟' },
  ],
  notifyMethods: [],
  repeatAlarm: false,
  repeatIntervalMinutes: '30',
  effectiveCycle: 'permanent',
  customStartDate: '2026-12-01',
  customEndDate: '2027-12-01',
  customTimeRange: '00:00 - 23:59',
  linkedDeviceIds: [],
  enabled: true,
});

const ruleToFormState = (rule: AlarmRule): RuleFormState => ({
  id: rule.id,
  version: rule.version || 'V1.0',
  name: rule.name,
  strategyType: rule.strategyType,
  alarmLevel: rule.alarmLevel || '中',
  conditionField: rule.conditionField,
  operator: rule.operator,
  threshold: String(rule.threshold),
  unit: rule.unit,
  escalations: (['低', '中', '高'] as const).map((lvl) => {
    const found = rule.escalations.find((e) => e.level === lvl);
    return {
      level: lvl,
      target: found?.target || '',
      countdownValue: found?.countdownValue !== undefined ? String(found.countdownValue) : '',
      countdownUnit: found?.countdownUnit || '分钟',
    };
  }),
  notifyMethods: [...rule.notifyMethods],
  repeatAlarm: rule.repeatAlarm,
  repeatIntervalMinutes: String(rule.repeatIntervalMinutes ?? 30),
  effectiveCycle: rule.effectiveCycle,
  customStartDate: rule.customStartDate || '2026-12-01',
  customEndDate: rule.customEndDate || '2027-12-01',
  customTimeRange: rule.customTimeRange || '00:00 - 23:59',
  linkedDeviceIds: [...(rule.linkedDeviceIds || [])],
  enabled: rule.enabled,
});

const extractSnapshot = (rule: AlarmRule): AlarmRuleVersionRecord['snapshot'] => ({
  name: rule.name,
  strategyType: rule.strategyType,
  alarmLevel: rule.alarmLevel,
  areaConditions: rule.areaConditions.map((c) => ({ ...c })),
  deerConditions: rule.deerConditions.map((c) => ({ ...c })),
  conditionField: rule.conditionField,
  operator: rule.operator,
  threshold: rule.threshold,
  unit: rule.unit,
  escalations: rule.escalations.map((e) => ({ ...e })),
  notifyMethods: [...rule.notifyMethods],
  repeatAlarm: rule.repeatAlarm,
  repeatIntervalMinutes: rule.repeatIntervalMinutes,
  effectiveCycle: rule.effectiveCycle,
  customStartDate: rule.customStartDate,
  customEndDate: rule.customEndDate,
  customTimeRange: rule.customTimeRange,
  linkedDeviceCategory: rule.linkedDeviceCategory,
  linkedDeviceIds: rule.linkedDeviceIds ? [...rule.linkedDeviceIds] : undefined,
  linkedDeviceNames: rule.linkedDeviceNames ? [...rule.linkedDeviceNames] : undefined,
  enabled: rule.enabled,
});

interface QueryFilters {
  name: string;
  strategyType: string;
  alarmLevel: string;
  status: string;
}

const EMPTY_FILTERS: QueryFilters = {
  name: '',
  strategyType: '',
  alarmLevel: '',
  status: '',
};

export const AlarmManager: React.FC<AlarmManagerProps> = ({
  subTab,
  rules,
  alarms,
  houses,
  baseStations,
  breeds,
  deers,
  devices,
  currentUserName = '张工',
  focusedAlarmId,
  onClearFocusedAlarm,
  onAppendDisposalLog,
  onSaveRule,
  onUpdateRule,
  onDeleteRule,
  onResolveAlarm,
  onMarkFalsePositive,
}) => {
  // ===== 告警策略查询条件（草稿 + 已应用，对标参考图查询/重置交互） =====
  const [draftFilters, setDraftFilters] = useState<QueryFilters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<QueryFilters>(EMPTY_FILTERS);
  const [notice, setNotice] = useState<string | null>(null);

  // 新建 / 编辑策略弹窗状态
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AlarmRule | null>(null);
  const [formState, setFormState] = useState<RuleFormState>(() =>
    createEmptyRuleForm(rules.length + 1)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [deviceSearch, setDeviceSearch] = useState('');

  // 查看 / 版本历史 / 删除策略弹窗状态
  const [viewingRule, setViewingRule] = useState<AlarmRule | null>(null);
  const [historyRuleId, setHistoryRuleId] = useState<string | null>(null);
  const [deletingRule, setDeletingRule] = useState<AlarmRule | null>(null);

  // ===== 告警日志页状态 =====
  const [logSearch, setLogSearch] = useState('');
  const [logStatusTab, setLogStatusTab] = useState<'ALL' | 'pending' | 'resolved' | 'false_positive'>('ALL');
  const [logSourceFilter, setLogSourceFilter] = useState<string>('ALL');
  const [onlyMyAlarms, setOnlyMyAlarms] = useState(false);
  const [disposalLogInput, setDisposalLogInput] = useState('');
  const [viewingAlarmDetail, setViewingAlarmDetail] = useState<AlarmItem | null>(null);
  const [handlingAlarmModal, setHandlingAlarmModal] = useState<AlarmItem | null>(null);
  const [handleModalMode, setHandleModalMode] = useState<'resolve' | 'false_positive'>('resolve');
  const [handleForm, setHandleForm] = useState({
    handler: '李兽医 (工号: 0806)',
    handleAction: '已到场查验，落实退热/通风/归栏处置措施',
    handleResult: '各项指标已恢复正常范围，解除告警状态',
    falsePositiveReason: '经现场复核确认属于设备信号短暂漂移或例行校准触发，非真实异常',
  });

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3200);
  };

  const historyRule = useMemo(
    () => (historyRuleId ? rules.find((r) => r.id === historyRuleId) || null : null),
    [rules, historyRuleId]
  );

  const currentMetricOptions: ConditionMetricOption[] = useMemo(() => {
    if (!formState.strategyType) return [];
    return STRATEGY_CONDITION_OPTIONS[formState.strategyType] || [];
  }, [formState.strategyType]);

  const currentSelectedMetric = useMemo(
    () => currentMetricOptions.find((m) => m.label === formState.conditionField),
    [currentMetricOptions, formState.conditionField]
  );

  // 耳标 -> 绑定鹿只映射，便于耳标选择时显示鹿只名称
  const earTagToDeerMap = useMemo(() => {
    const map = new Map<string, DeerRecord>();
    deers.forEach((d) => {
      if (d.earTagId && d.earTagId !== '未绑定') {
        map.set(d.earTagId, d);
      }
    });
    return map;
  }, [deers]);

  const currentDeviceMeta = formState.strategyType
    ? STRATEGY_LINKED_DEVICE_META[formState.strategyType]
    : null;

  const candidateDevices = useMemo(
    () => getCandidateDevicesForStrategy(formState.strategyType, devices),
    [formState.strategyType, devices]
  );

  const filteredCandidateDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase();
    if (!q) return candidateDevices;
    return candidateDevices.filter((d) => {
      const boundDeer = earTagToDeerMap.get(d.code);
      return (
        d.code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        (d.houseName || '').toLowerCase().includes(q) ||
        (d.installLocation || '').toLowerCase().includes(q) ||
        (boundDeer?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [candidateDevices, deviceSearch, earTagToDeerMap]);

  // 策略列表查询过滤
  const filteredRules = useMemo(() => {
    const q = appliedFilters.name.trim().toLowerCase();
    return rules.filter((r) => {
      if (q && !r.name.toLowerCase().includes(q) && !r.id.toLowerCase().includes(q)) return false;
      if (appliedFilters.strategyType && r.strategyType !== appliedFilters.strategyType)
        return false;
      if (appliedFilters.alarmLevel && r.alarmLevel !== appliedFilters.alarmLevel) return false;
      if (appliedFilters.status === 'ENABLED' && !r.enabled) return false;
      if (appliedFilters.status === 'DISABLED' && r.enabled) return false;
      return true;
    });
  }, [rules, appliedFilters]);

  const handleQuerySubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAppliedFilters({ ...draftFilters });
  };

  const handleQueryReset = () => {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  // 日志列表过滤与统计
  const filteredAlarms = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return alarms.filter((alm) => {
      if (onlyMyAlarms && !(alm.pushedTo || []).includes(currentUserName)) return false;
      if (logStatusTab === 'pending' && alm.status !== 'pending') return false;
      if (logStatusTab === 'resolved' && alm.status !== 'resolved') return false;
      if (logStatusTab === 'false_positive' && alm.status !== 'false_positive') return false;
      if (logSourceFilter !== 'ALL' && alm.sourceType !== logSourceFilter) return false;
      if (!q) return true;
      return (
        alm.id.toLowerCase().includes(q) ||
        alm.title.toLowerCase().includes(q) ||
        (alm.strategyName || '').toLowerCase().includes(q) ||
        alm.houseName.toLowerCase().includes(q) ||
        (alm.areaName || '').toLowerCase().includes(q) ||
        (alm.targetObject || '').toLowerCase().includes(q) ||
        (alm.deviceCode || alm.deerTagId || '').toLowerCase().includes(q)
      );
    });
  }, [alarms, logSearch, logStatusTab, logSourceFilter, onlyMyAlarms, currentUserName]);

  const myAlarmCount = useMemo(
    () => alarms.filter((a) => (a.pushedTo || []).includes(currentUserName)).length,
    [alarms, currentUserName]
  );

  const liveViewingAlarm = useMemo(
    () =>
      viewingAlarmDetail
        ? alarms.find((a) => a.id === viewingAlarmDetail.id) || viewingAlarmDetail
        : null,
    [alarms, viewingAlarmDetail]
  );

  const alarmStats = useMemo(() => {
    const total = alarms.length;
    const pending = alarms.filter((a) => a.status === 'pending').length;
    const resolved = alarms.filter((a) => a.status === 'resolved').length;
    const falsePositive = alarms.filter((a) => a.status === 'false_positive').length;
    const closedTotal = resolved + falsePositive;
    const affectedDeerCount = alarms.filter((a) => Boolean(a.deerTagId)).length;
    const rate = total > 0 ? ((closedTotal / total) * 100).toFixed(2) : '100.00';
    return { total, pending, resolved, falsePositive, closedTotal, affectedDeerCount, rate };
  }, [alarms]);

  // ===== 新建 / 编辑表单操作 =====
  const openCreateModal = () => {
    const maxNum = rules.reduce((acc, r) => {
      const m = r.id.match(/(\d+)$/);
      return Math.max(acc, m ? Number(m[1]) : 0);
    }, rules.length);
    setEditingRule(null);
    setFormError(null);
    setDeviceSearch('');
    setFormState(createEmptyRuleForm(maxNum + 1));
    setConfigModalOpen(true);
  };

  const openEditModal = (rule: AlarmRule) => {
    setEditingRule(rule);
    setFormError(null);
    setDeviceSearch('');
    setFormState(ruleToFormState(rule));
    setConfigModalOpen(true);
  };

  const handleStrategyTypeChange = (nextType: AlarmStrategyType | '') => {
    setDeviceSearch('');
    if (!nextType) {
      setFormState((prev) => ({
        ...prev,
        strategyType: '',
        conditionField: '',
        operator: '',
        threshold: '',
        unit: '',
        linkedDeviceIds: [],
      }));
      return;
    }
    const defaultMetric = STRATEGY_CONDITION_OPTIONS[nextType]?.[0];
    setFormState((prev) => {
      const prevCat = prev.strategyType
        ? STRATEGY_LINKED_DEVICE_META[prev.strategyType].category
        : null;
      const nextCat = STRATEGY_LINKED_DEVICE_META[nextType].category;
      return {
        ...prev,
        strategyType: nextType,
        conditionField: defaultMetric ? defaultMetric.label : '',
        operator: defaultMetric ? defaultMetric.defaultOp : '>',
        threshold: defaultMetric ? String(defaultMetric.defaultThreshold) : '',
        unit: defaultMetric ? defaultMetric.unit : '',
        linkedDeviceIds: prevCat === nextCat ? prev.linkedDeviceIds : [],
      };
    });
  };

  const toggleLinkedDevice = (deviceCode: string) => {
    setFormState((prev) => ({
      ...prev,
      linkedDeviceIds: prev.linkedDeviceIds.includes(deviceCode)
        ? prev.linkedDeviceIds.filter((id) => id !== deviceCode)
        : [...prev.linkedDeviceIds, deviceCode],
    }));
  };

  const handleConditionFieldChange = (fieldLabel: string) => {
    const found = currentMetricOptions.find((m) => m.label === fieldLabel);
    setFormState((prev) => ({
      ...prev,
      conditionField: fieldLabel,
      operator: found ? found.defaultOp : prev.operator,
      threshold: found ? String(found.defaultThreshold) : prev.threshold,
      unit: found ? found.unit : prev.unit,
    }));
  };

  const handleStepThreshold = (direction: -1 | 1) => {
    const step = currentSelectedMetric?.step ?? 1;
    const minVal = currentSelectedMetric?.min ?? 0;
    const maxVal = currentSelectedMetric?.max ?? 99999;
    const current = Number(formState.threshold);
    const base =
      Number.isFinite(current) && formState.threshold !== ''
        ? current
        : currentSelectedMetric?.defaultThreshold ?? 0;
    const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
    const next = Math.min(
      maxVal,
      Math.max(minVal, Number((base + direction * step).toFixed(decimals)))
    );
    setFormState((prev) => ({ ...prev, threshold: String(next) }));
  };

  const updateEscalation = (
    level: AlarmLevelLabel,
    patch: Partial<{ target: string; countdownValue: string; countdownUnit: EscalationTimeUnit }>
  ) => {
    setFormState((prev) => ({
      ...prev,
      escalations: prev.escalations.map((e) => (e.level === level ? { ...e, ...patch } : e)),
    }));
  };

  const toggleNotifyMethod = (method: AlarmNotifyMethod) => {
    setFormState((prev) => ({
      ...prev,
      notifyMethods: prev.notifyMethods.includes(method)
        ? prev.notifyMethods.filter((m) => m !== method)
        : [...prev.notifyMethods, method],
    }));
  };

  const handleSubmitRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formState.name.trim();
    if (!cleanName) {
      setFormError('请输入告警策略名称');
      return;
    }
    if (!formState.strategyType) {
      setFormError('请选择策略类型');
      return;
    }
    if (!formState.conditionField || !formState.operator || formState.threshold.trim() === '') {
      setFormError('请完整配置策略条件（指标、运算符与阈值）');
      return;
    }
    const parsedThreshold = Number(formState.threshold);
    if (!Number.isFinite(parsedThreshold)) {
      setFormError('策略条件阈值必须为有效数字');
      return;
    }
    for (const esc of formState.escalations) {
      if (!esc.target) {
        setFormError(`请选择「${esc.level}」等级的通知对象`);
        return;
      }
      if (esc.level !== '高') {
        const cd = Number(esc.countdownValue);
        if (!esc.countdownValue.trim() || !Number.isFinite(cd) || cd <= 0) {
          setFormError(`请填写「${esc.level}」等级有效的触发升级倒计时`);
          return;
        }
      }
    }
    if (
      formState.effectiveCycle === 'custom' &&
      (!formState.customStartDate || !formState.customEndDate)
    ) {
      setFormError('自定义生效周期需填写开始日期与结束日期');
      return;
    }

    const nowStr = formatNow();
    const escalationsPayload: AlarmEscalationRule[] = formState.escalations.map((esc) =>
      esc.level === '高'
        ? { level: esc.level, target: esc.target }
        : {
            level: esc.level,
            target: esc.target,
            countdownValue: Number(esc.countdownValue),
            countdownUnit: esc.countdownUnit,
          }
    );

    const linkedMeta = STRATEGY_LINKED_DEVICE_META[formState.strategyType];
    const cleanLinkedIds = Array.from(new Set(formState.linkedDeviceIds)).filter(Boolean);
    const linkedNames = cleanLinkedIds.map((code) => {
      const dev = devices.find((d) => d.code === code);
      if (!dev) return code;
      if (linkedMeta.category === 'ear_tag') {
        const deer = earTagToDeerMap.get(code);
        return deer ? `${code} (${deer.name})` : `${code} (${dev.name})`;
      }
      return `${code} (${dev.name})`;
    });

    const candidateRule: AlarmRule = {
      id: editingRule ? editingRule.id : formState.id,
      version: editingRule ? editingRule.version : 'V1.0',
      name: cleanName,
      strategyType: formState.strategyType,
      alarmLevel: formState.alarmLevel,
      areaConditions: DEFAULT_AREA_CONDITIONS.map((c) => ({ ...c })),
      deerConditions: DEFAULT_DEER_CONDITIONS.map((c) => ({ ...c })),
      conditionField: formState.conditionField,
      operator: formState.operator,
      threshold: parsedThreshold,
      unit: formState.unit,
      escalations: escalationsPayload,
      notifyMethods: formState.notifyMethods,
      repeatAlarm: formState.repeatAlarm,
      repeatIntervalMinutes: formState.repeatAlarm
        ? Math.max(1, Number(formState.repeatIntervalMinutes) || 30)
        : undefined,
      effectiveCycle: formState.effectiveCycle,
      customStartDate: formState.effectiveCycle === 'custom' ? formState.customStartDate : undefined,
      customEndDate: formState.effectiveCycle === 'custom' ? formState.customEndDate : undefined,
      customTimeRange: formState.effectiveCycle === 'custom' ? formState.customTimeRange : undefined,
      linkedDeviceCategory: linkedMeta.category,
      linkedDeviceIds: cleanLinkedIds,
      linkedDeviceNames: linkedNames,
      enabled: formState.enabled,
      createdAt: editingRule ? editingRule.createdAt : nowStr,
      updatedAt: nowStr,
    };

    if (editingRule) {
      const diffs = computeRuleChanges(editingRule, candidateRule);
      if (diffs.length === 0) {
        setConfigModalOpen(false);
        setFormError(null);
        showNotice(`未检测到配置变更，策略「${editingRule.name}」版本保持为 ${editingRule.version}`);
        return;
      }

      const upgradedVersion = bumpMajorVersion(editingRule.version);
      const existingHistory = editingRule.versionHistory?.length
        ? editingRule.versionHistory
        : [
            {
              version: editingRule.version || 'V1.0',
              savedAt: editingRule.updatedAt || editingRule.createdAt,
              changeSummary: '历史基线版本',
              snapshot: extractSnapshot(editingRule),
            },
          ];

      const upgradedRule: AlarmRule = {
        ...candidateRule,
        version: upgradedVersion,
        versionHistory: [
          {
            version: upgradedVersion,
            savedAt: nowStr,
            changeSummary: diffs.join('；'),
            snapshot: extractSnapshot(candidateRule),
          },
          ...existingHistory,
        ],
      };

      onSaveRule(upgradedRule, false);
      setConfigModalOpen(false);
      setFormError(null);
      showNotice(
        `已保存策略「${upgradedRule.name}」，版本已由 ${editingRule.version} 升级至 ${upgradedVersion}`
      );
      return;
    }

    const createdRule: AlarmRule = {
      ...candidateRule,
      version: 'V1.0',
      versionHistory: [
        {
          version: 'V1.0',
          savedAt: nowStr,
          changeSummary: '初始创建策略配置',
          snapshot: extractSnapshot(candidateRule),
        },
      ],
    };

    onSaveRule(createdRule, true);
    setConfigModalOpen(false);
    setFormError(null);
    showNotice(`已新建告警策略「${createdRule.name}」(版本号: V1.0)`);
  };

  // 切换历史版本生效（回滚并生成新版本号）
  const handleRestoreVersion = (rule: AlarmRule, targetRecord: AlarmRuleVersionRecord) => {
    if (rule.version === targetRecord.version) return;
    const nowStr = formatNow();
    const nextVersion = bumpMajorVersion(rule.version);
    const existingHistory = rule.versionHistory || [];
    const restoredRule: AlarmRule = {
      ...rule,
      ...targetRecord.snapshot,
      version: nextVersion,
      updatedAt: nowStr,
      versionHistory: [
        {
          version: nextVersion,
          savedAt: nowStr,
          changeSummary: `基于历史版本 ${targetRecord.version} 恢复配置并发布新版本`,
          snapshot: { ...targetRecord.snapshot },
        },
        ...existingHistory,
      ],
    };
    onUpdateRule(restoredRule);
    showNotice(
      `已基于 ${targetRecord.version} 恢复策略「${restoredRule.name}」，当前生效版本升级至 ${nextVersion}`
    );
  };

  const handleToggleRuleStatus = (rule: AlarmRule) => {
    const nextEnabled = !rule.enabled;
    const nowStr = formatNow();
    const nextVersion = bumpMajorVersion(rule.version);
    const existingHistory = rule.versionHistory?.length
      ? rule.versionHistory
      : [
          {
            version: rule.version || 'V1.0',
            savedAt: rule.updatedAt || rule.createdAt,
            changeSummary: '历史基线版本',
            snapshot: extractSnapshot(rule),
          },
        ];

    const updated: AlarmRule = {
      ...rule,
      enabled: nextEnabled,
      version: nextVersion,
      updatedAt: nowStr,
      versionHistory: [
        {
          version: nextVersion,
          savedAt: nowStr,
          changeSummary: nextEnabled ? '快速切换状态为启用' : '快速切换状态为禁用',
          snapshot: { ...extractSnapshot(rule), enabled: nextEnabled },
        },
        ...existingHistory,
      ],
    };

    onUpdateRule(updated);
    showNotice(
      `策略「${rule.name}」已${nextEnabled ? '启用' : '禁用'}，版本号升级至 ${nextVersion}`
    );
  };

  const handleConfirmDelete = () => {
    if (!deletingRule) return;
    onDeleteRule(deletingRule.id);
    if (viewingRule?.id === deletingRule.id) setViewingRule(null);
    if (historyRuleId === deletingRule.id) setHistoryRuleId(null);
    showNotice(`已删除告警策略「${deletingRule.name}」`);
    setDeletingRule(null);
  };

  const openAlarmHandleModal = (alm: AlarmItem, mode: 'resolve' | 'false_positive' = 'resolve') => {
    setHandlingAlarmModal(alm);
    setHandleModalMode(mode);
    setHandleForm({
      handler: alm.handler || currentUserName,
      handleAction: alm.handleAction || '已到场核验现场情况并落实处置措施',
      handleResult: alm.handleResult || '指标已平稳恢复正常，解除告警状态',
      falsePositiveReason:
        alm.falsePositiveReason || '经现场复核确认属于信号漂移或设备例行校准触发，非真实异常',
    });
  };

  useEffect(() => {
    if (subTab !== 'feedback' || !focusedAlarmId) return;
    const target = alarms.find((a) => a.id === focusedAlarmId);
    if (!target) {
      onClearFocusedAlarm?.();
      return;
    }
    setOnlyMyAlarms(false);
    setLogSourceFilter('ALL');
    setLogStatusTab(target.status === 'pending' ? 'pending' : 'ALL');
    setLogSearch(target.id);
    if (target.status === 'pending') {
      openAlarmHandleModal(target, 'resolve');
    } else {
      setViewingAlarmDetail(target);
    }
    onClearFocusedAlarm?.();
  }, [subTab, focusedAlarmId, alarms]);

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!handlingAlarmModal) return;
    if (handleModalMode === 'false_positive') {
      onMarkFalsePositive(
        handlingAlarmModal.id,
        handleForm.handler,
        handleForm.falsePositiveReason
      );
      showNotice(`告警「${handlingAlarmModal.id}」已标记为误报`);
    } else {
      onResolveAlarm(
        handlingAlarmModal.id,
        handleForm.handler,
        handleForm.handleAction,
        handleForm.handleResult
      );
      showNotice(`告警「${handlingAlarmModal.id}」已完成闭环处置`);
    }
    setHandlingAlarmModal(null);
  };

  const nextEditVersionPreview = editingRule ? bumpMajorVersion(editingRule.version) : 'V1.0';

  return (
    <div className="space-y-4">
      {/* ==================== 1. 告警策略（对标参考图布局） ==================== */}
      {subTab === 'rules' && (
        <div className="space-y-4">
          {/* 上方查询筛选卡片 */}
          <form
            onSubmit={handleQuerySubmit}
            className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
              {/* 策略名称 */}
              <div className="flex items-center gap-2.5">
                <label className="text-slate-700 font-medium whitespace-nowrap">策略名称</label>
                <input
                  type="text"
                  placeholder="请输入策略名称"
                  value={draftFilters.name}
                  onChange={(e) => setDraftFilters({ ...draftFilters, name: e.target.value })}
                  className="w-44 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors"
                />
              </div>

              {/* 策略类型 */}
              <div className="flex items-center gap-2.5">
                <label className="text-slate-700 font-medium whitespace-nowrap">策略类型</label>
                <select
                  value={draftFilters.strategyType}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, strategyType: e.target.value })
                  }
                  className={`w-44 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-1.5 text-xs focus:outline-none transition-colors ${
                    draftFilters.strategyType ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  <option value="">选择策略类型</option>
                  {STRATEGY_TYPES.map((t) => (
                    <option key={t} value={t} className="text-slate-800">
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* 告警级别 */}
              <div className="flex items-center gap-2.5">
                <label className="text-slate-700 font-medium whitespace-nowrap">告警级别</label>
                <select
                  value={draftFilters.alarmLevel}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, alarmLevel: e.target.value })
                  }
                  className={`w-40 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-1.5 text-xs focus:outline-none transition-colors ${
                    draftFilters.alarmLevel ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  <option value="">全部级别</option>
                  {ALARM_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl} className="text-slate-800">
                      {lvl}级告警
                    </option>
                  ))}
                </select>
              </div>

              {/* 启用状态 */}
              <div className="flex items-center gap-2.5">
                <label className="text-slate-700 font-medium whitespace-nowrap">启用状态</label>
                <select
                  value={draftFilters.status}
                  onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}
                  className={`w-40 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-1.5 text-xs focus:outline-none transition-colors ${
                    draftFilters.status ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  <option value="">选择启用状态</option>
                  <option value="ENABLED" className="text-slate-800">
                    启用
                  </option>
                  <option value="DISABLED" className="text-slate-800">
                    禁用
                  </option>
                </select>
              </div>
            </div>

            {/* 查询 & 重置按钮 */}
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>查询</span>
              </button>
              <button
                type="button"
                onClick={handleQueryReset}
                className="px-4 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置</span>
              </button>
            </div>
          </form>

          {/* 操作提示 */}
          {notice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 下方列表操作栏 + 表格卡片 */}
          <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-3.5 py-1.5 rounded-md border border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-blue-600 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新建配置</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetRules = filteredRules.length > 0 ? filteredRules : rules;
                    const fileName = exportAlarmRulesToExcel(targetRules);
                    showNotice(`已导出 ${targetRules.length} 条告警策略至 ${fileName}`);
                  }}
                  className="px-3.5 py-1.5 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>导出Excel</span>
                </button>
              </div>

              <div className="text-xs text-slate-500 flex items-center gap-3">
                <span>
                  共 <strong className="font-mono text-slate-800">{filteredRules.length}</strong> 条策略
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  启用中{' '}
                  <strong className="font-mono text-emerald-700">
                    {filteredRules.filter((r) => r.enabled).length}
                  </strong>{' '}
                  条
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-center text-xs text-slate-700">
                <thead className="bg-[#f8fafc] text-slate-600 font-semibold border-b border-slate-200/80">
                  <tr>
                    <th className="px-3 py-3 whitespace-nowrap w-14">序号</th>
                    <th className="px-4 py-3 whitespace-nowrap">告警策略名称</th>
                    <th className="px-4 py-3 whitespace-nowrap">策略类型名称</th>
                    <th className="px-4 py-3 whitespace-nowrap">当前生效版本</th>
                    <th className="px-4 py-3 whitespace-nowrap">生效周期</th>
                    <th className="px-4 py-3 whitespace-nowrap">最近修改时间</th>
                    <th className="px-4 py-3 whitespace-nowrap">创建时间</th>
                    <th className="px-4 py-3 whitespace-nowrap">状态</th>
                    <th className="px-4 py-3 whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRules.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        暂无匹配的告警策略配置，请调整查询条件或点击左上角「新建配置」。
                      </td>
                    </tr>
                  ) : (
                    filteredRules.map((rule, index) => (
                      <tr key={rule.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-3 py-3.5 font-mono text-slate-500 tabular-nums">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-800 max-w-[260px] truncate" title={rule.name}>
                          {rule.name}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                          <div>{rule.strategyType}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                            {rule.linkedDeviceIds && rule.linkedDeviceIds.length > 0
                              ? `联动: ${rule.linkedDeviceIds[0]}${
                                  rule.linkedDeviceIds.length > 1
                                    ? ` 等${rule.linkedDeviceIds.length}台`
                                    : ''
                                }`
                              : `联动: 全部${STRATEGY_LINKED_DEVICE_META[rule.strategyType].shortLabel}`}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setHistoryRuleId(rule.id)}
                            title="点击查看版本变更记录"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 font-mono font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>{rule.version}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {rule.effectiveCycle === 'permanent' ? (
                            <span className="inline-block px-2.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[11px] font-medium">
                              永久
                            </span>
                          ) : (
                            <span
                              title={`${rule.customStartDate || ''} ~ ${rule.customEndDate || ''} ${rule.customTimeRange || ''}`}
                              className="inline-block px-2.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70 text-[11px] font-medium"
                            >
                              自定义
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {rule.updatedAt}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {rule.createdAt}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleRuleStatus(rule)}
                            title="点击快速切换启用/禁用状态（将升级版本号）"
                            className={`inline-block px-3 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                              rule.enabled
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                            }`}
                          >
                            {rule.enabled ? '启用' : '禁用'}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-4">
                            <button
                              type="button"
                              onClick={() => setViewingRule(rule)}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>查看</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(rule)}
                              className="inline-flex items-center gap-1 text-amber-500 hover:text-amber-600 font-medium cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>编辑</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingRule(rule)}
                              className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-600 font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>删除</span>
                            </button>
                          </div>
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

      {/* ==================== 2. 告警日志（对标参考图，适配鹿只养殖业务场景） ==================== */}
      {subTab === 'feedback' && (
        <div className="space-y-4">
          {/* 顶部 4 张汇总指标卡片 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. 待处理告警数 */}
            <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-rose-500">待处理告警数</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-rose-600 leading-none">
                    {alarmStats.pending}
                  </span>
                  <span className="text-xs text-rose-400">起待办</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
            </div>

            {/* 2. 告警总数 */}
            <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-blue-600">告警总数</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-blue-600 leading-none">
                    {alarmStats.total}
                  </span>
                  <span className="text-xs text-slate-400">起累计</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            </div>

            {/* 3. 触发告警鹿只 */}
            <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-indigo-600">触发告警鹿只</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-indigo-600 leading-none">
                    {alarmStats.affectedDeerCount}
                  </span>
                  <span className="text-xs text-slate-400">只次</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
            </div>

            {/* 4. 告警处理闭环率 */}
            <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-emerald-600">告警处理闭环率</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 leading-none">
                    {alarmStats.rate}%
                  </span>
                  <span className="text-xs text-slate-400">
                    已办结 {alarmStats.closedTotal} 起
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* 操作提示 */}
          {notice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 主卡片：分段 Tab + 右侧搜索筛选 + 10列业务表格 */}
          <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs p-5 space-y-4">
            {/* 工具栏 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* 左侧状态分段 Tab */}
              <div className="bg-slate-100/90 p-1 rounded-lg inline-flex items-center gap-0.5 text-xs">
                {(
                  [
                    { key: 'ALL', label: `全部告警 (${alarmStats.total})` },
                    { key: 'pending', label: `待处理 (${alarmStats.pending})` },
                    { key: 'resolved', label: `已处理 (${alarmStats.resolved})` },
                    { key: 'false_positive', label: `误报 (${alarmStats.falsePositive})` },
                  ] as const
                ).map((tab) => {
                  const active = logStatusTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setLogStatusTab(tab.key)}
                      className={`px-3.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* 右侧搜索框 + 策略类型下拉 + 重置 */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="搜索告警位置、鹿舍、耳标..."
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="w-56 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors"
                  />
                </div>

                <select
                  value={logSourceFilter}
                  onChange={(e) => setLogSourceFilter(e.target.value)}
                  className={`w-44 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-1.5 text-xs focus:outline-none transition-colors ${
                    logSourceFilter !== 'ALL' ? 'text-slate-800' : 'text-slate-500'
                  }`}
                >
                  <option value="ALL">全部策略类型</option>
                  {STRATEGY_TYPES.map((t) => (
                    <option key={t} value={t} className="text-slate-800">
                      {t}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setOnlyMyAlarms((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    onlyMyAlarms
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>仅看推送给我 ({myAlarmCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLogSearch('');
                    setLogSourceFilter('ALL');
                    setLogStatusTab('ALL');
                    setOnlyMyAlarms(false);
                  }}
                  className="px-3.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置</span>
                </button>
              </div>
            </div>

            {/* 告警记录表格 */}
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-center text-xs text-slate-700">
                <thead className="bg-[#f8fafc] text-slate-600 font-semibold border-b border-slate-200/80">
                  <tr>
                    <th className="px-3 py-3 whitespace-nowrap w-14">序号</th>
                    <th className="px-4 py-3 whitespace-nowrap">策略名称</th>
                    <th className="px-4 py-3 whitespace-nowrap">策略类型</th>
                    <th className="px-4 py-3 whitespace-nowrap">关联鹿舍</th>
                    <th className="px-4 py-3 whitespace-nowrap">发生区域</th>
                    <th className="px-4 py-3 whitespace-nowrap">告警对象</th>
                    <th className="px-4 py-3 whitespace-nowrap">设备编号</th>
                    <th className="px-4 py-3 whitespace-nowrap">严重级别</th>
                    <th className="px-4 py-3 whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAlarms.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        暂无匹配的告警日志记录。
                      </td>
                    </tr>
                  ) : (
                    filteredAlarms.map((alm, idx) => {
                      const severityText =
                        alm.level === 'CRITICAL' ? '高' : alm.level === 'WARNING' ? '中' : '低';
                      const severityClass =
                        alm.level === 'CRITICAL'
                          ? 'bg-rose-50 text-rose-600'
                          : alm.level === 'WARNING'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-blue-50 text-blue-600';
                      const typeBadgeClass =
                        alm.sourceType === '鹿只体温异常'
                          ? 'bg-cyan-50 text-cyan-700'
                          : alm.sourceType === '鹿舍气体检测异常'
                          ? 'bg-sky-50 text-sky-700'
                          : alm.sourceType === '鹿只运动步数异常告警'
                          ? 'bg-amber-50 text-amber-700'
                          : alm.sourceType === '人员闯入管理'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-indigo-50 text-indigo-700';

                      return (
                        <tr key={alm.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-3 py-3.5 font-mono text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td
                            className="px-4 py-3.5 font-medium text-slate-800 max-w-[210px] truncate"
                            title={alm.strategyName || alm.title}
                          >
                            {alm.strategyName || alm.title}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-medium ${typeBadgeClass}`}
                            >
                              {alm.sourceType}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <Building2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              <span>{alm.houseName || '--'}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                            {alm.areaName || alm.houseName || '--'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <Cpu className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{alm.targetObject || '--'}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">
                            {alm.deviceCode || alm.deerTagId || '--'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded text-[11px] font-bold ${severityClass}`}
                            >
                              {severityText}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-3">
                              <button
                                type="button"
                                onClick={() => setViewingAlarmDetail(alm)}
                                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>详情</span>
                              </button>

                              {alm.status === 'pending' ? (
                                <button
                                  type="button"
                                  onClick={() => openAlarmHandleModal(alm, 'resolve')}
                                  className="px-3 py-1 rounded bg-blue-500 hover:bg-blue-600 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
                                >
                                  处理
                                </button>
                              ) : alm.status === 'false_positive' ? (
                                <span className="text-slate-400 text-xs">标记成误报</span>
                              ) : (
                                <span className="text-slate-400 text-xs">已处理</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 新建 / 编辑告警配置弹窗 ==================== */}
      {configModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setConfigModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部：铃铛图标 + 标题 + 版本号徽章（编辑时提示保存后升级至下一版本） */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingRule ? '编辑告警配置' : '新建告警配置'}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[11px] font-medium font-mono">
                  版本号: {formState.version}
                </span>
                {editingRule && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-medium">
                    保存修改后自动升级至 {nextEditVersionPreview}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 表单主体 */}
            <form onSubmit={handleSubmitRule} className="flex flex-col flex-1 min-h-0">
              <div className="px-6 py-5 overflow-y-auto space-y-5 text-xs">
                {formError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-lg flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* 1. 告警策略名称 */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-2">
                    <span className="text-rose-500 mr-1">*</span>告警策略名称
                  </label>
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      maxLength={255}
                      placeholder="请输入告警策略名称"
                      value={formState.name}
                      onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                      className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md pl-3 pr-16 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-mono">
                      {formState.name.length} / 255
                    </span>
                  </div>
                </div>

                {/* 2. 策略类型 + 告警级别 */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-2">
                    <span className="text-rose-500 mr-1">*</span>策略类型
                  </label>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-center">
                    <select
                      value={formState.strategyType}
                      onChange={(e) =>
                        handleStrategyTypeChange(e.target.value as AlarmStrategyType | '')
                      }
                      className={`w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-2 text-xs focus:outline-none transition-colors ${
                        formState.strategyType ? 'text-slate-800' : 'text-slate-400'
                      }`}
                    >
                      <option value="">请选择策略类型</option>
                      {STRATEGY_TYPES.map((type) => (
                        <option key={type} value={type} className="text-slate-800">
                          {type}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2">
                      <span className="text-slate-700 font-medium whitespace-nowrap">
                        <span className="text-rose-500 mr-0.5">*</span>告警级别
                      </span>
                      <div className="inline-flex rounded-md border border-slate-200 overflow-hidden bg-white">
                        {ALARM_LEVEL_OPTIONS.map((lvl) => {
                          const active = formState.alarmLevel === lvl;
                          const activeClass =
                            lvl === '高'
                              ? 'bg-rose-500 text-white'
                              : lvl === '中'
                              ? 'bg-amber-500 text-white'
                              : 'bg-blue-500 text-white';
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setFormState({ ...formState, alarmLevel: lvl })}
                              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                active ? activeClass : 'text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {lvl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. 联动设备选择（根据策略类型联动耳标 / 环境监测设备 / 通道读卡器） */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-2">
                    {currentDeviceMeta ? currentDeviceMeta.label : '联动设备'}
                  </label>
                  <div className="flex-1 space-y-2">
                    {!currentDeviceMeta ? (
                      <div className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200/80 text-xs text-slate-400">
                        请先选择「策略类型」，系统将自动匹配可联动的物联设备（耳标 / 环境监测设备 / 通道读卡器）
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setFormState((prev) => ({ ...prev, linkedDeviceIds: [] }))}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                                formState.linkedDeviceIds.length === 0
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {currentDeviceMeta.allLabel}
                            </button>
                            <span className="text-[11px] text-slate-500">
                              {formState.linkedDeviceIds.length === 0
                                ? `当前作用于全部 ${candidateDevices.length} 台${currentDeviceMeta.shortLabel}`
                                : `已指定 ${formState.linkedDeviceIds.length} 台${currentDeviceMeta.shortLabel}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {filteredCandidateDevices.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormState((prev) => ({
                                    ...prev,
                                    linkedDeviceIds: Array.from(
                                      new Set([
                                        ...prev.linkedDeviceIds,
                                        ...filteredCandidateDevices.map((d) => d.code),
                                      ])
                                    ),
                                  }))
                                }
                                className="text-[11px] text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                              >
                                全选当前
                              </button>
                            )}
                            {formState.linkedDeviceIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setFormState((prev) => ({ ...prev, linkedDeviceIds: [] }))}
                                className="text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                              >
                                重置为全部
                              </button>
                            )}
                          </div>
                        </div>

                        {(currentDeviceMeta.category === 'ear_tag' || candidateDevices.length > 4) && (
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={deviceSearch}
                              onChange={(e) => setDeviceSearch(e.target.value)}
                              placeholder={currentDeviceMeta.searchPlaceholder}
                              className="w-full bg-white border border-slate-200 rounded-md pl-8 pr-3 py-1.5 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
                            />
                          </div>
                        )}

                        {filteredCandidateDevices.length === 0 ? (
                          <div className="py-4 text-center text-[11px] text-slate-400 bg-white rounded-md border border-dashed border-slate-200">
                            {currentDeviceMeta.emptyText}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                            {filteredCandidateDevices.slice(0, 60).map((dev) => {
                              const checked = formState.linkedDeviceIds.includes(dev.code);
                              const boundDeer =
                                currentDeviceMeta.category === 'ear_tag'
                                  ? earTagToDeerMap.get(dev.code)
                                  : undefined;
                              return (
                                <button
                                  key={dev.id}
                                  type="button"
                                  onClick={() => toggleLinkedDevice(dev.code)}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                                    checked
                                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                      checked
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 bg-white'
                                    }`}
                                  >
                                    {checked && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                          dev.status === 'online'
                                            ? 'bg-emerald-500'
                                            : dev.status === 'alert'
                                            ? 'bg-rose-500'
                                            : 'bg-slate-300'
                                        }`}
                                      />
                                      <span className="font-mono font-semibold text-[11px] truncate">
                                        {dev.code}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 truncate">
                                      {boundDeer
                                        ? `${boundDeer.name} · ${boundDeer.houseName}`
                                        : `${dev.name}${dev.houseName ? ` · ${dev.houseName}` : ''}`}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {filteredCandidateDevices.length > 60 && (
                          <div className="text-[10px] text-slate-400 text-right">
                            当前共匹配 {filteredCandidateDevices.length} 台，仅展示前 60 台，请输入关键字精确筛选
                          </div>
                        )}
                        {formState.linkedDeviceIds.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/80">
                            {formState.linkedDeviceIds.slice(0, 12).map((code) => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100/80 text-emerald-800 font-mono text-[10px]"
                              >
                                <span>{code}</span>
                                <button
                                  type="button"
                                  onClick={() => toggleLinkedDevice(code)}
                                  className="hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            ))}
                            {formState.linkedDeviceIds.length > 12 && (
                              <span className="text-[10px] text-slate-500 self-center">
                                +{formState.linkedDeviceIds.length - 12} 台
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. 策略条件 */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-2">
                    <span className="text-rose-500 mr-1">*</span>策略条件
                  </label>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_1fr] gap-2.5 items-center">
                    <select
                      value={formState.conditionField}
                      disabled={!formState.strategyType}
                      onChange={(e) => handleConditionFieldChange(e.target.value)}
                      className={`bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-2 text-xs focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 ${
                        formState.conditionField ? 'text-slate-800' : 'text-slate-400'
                      }`}
                    >
                      <option value="">请选择策略条件</option>
                      {currentMetricOptions.map((opt) => (
                        <option key={opt.label} value={opt.label} className="text-slate-800">
                          {opt.label} ({opt.unit})
                        </option>
                      ))}
                    </select>

                    <select
                      value={formState.operator}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          operator: e.target.value as AlarmConditionOperator | '',
                        })
                      }
                      className={`bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-3 py-2 text-xs focus:outline-none ${
                        formState.operator ? 'text-slate-800' : 'text-slate-400'
                      }`}
                    >
                      <option value="">请选择</option>
                      {OPERATOR_OPTIONS.map((op) => (
                        <option key={op.value} value={op.value} className="text-slate-800">
                          {op.label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-stretch border border-slate-200 rounded-md overflow-hidden bg-white focus-within:border-blue-500">
                      <button
                        type="button"
                        onClick={() => handleStepThreshold(-1)}
                        className="w-8 flex items-center justify-center bg-slate-50 hover:bg-slate-100 text-slate-600 border-r border-slate-200 cursor-pointer shrink-0"
                        title="减少"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="relative flex-1 flex items-center">
                        <input
                          type="number"
                          step={currentSelectedMetric?.step ?? 'any'}
                          value={formState.threshold}
                          onChange={(e) =>
                            setFormState({ ...formState, threshold: e.target.value })
                          }
                          placeholder="数值"
                          className="w-full px-2 py-2 text-center font-mono text-xs text-slate-800 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        {formState.unit && (
                          <span className="pr-2 text-[10px] text-slate-400 font-mono shrink-0">
                            {formState.unit}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStepThreshold(1)}
                        className="w-8 flex items-center justify-center bg-slate-50 hover:bg-slate-100 text-slate-600 border-l border-slate-200 cursor-pointer shrink-0"
                        title="增加"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 6. 通知人员（低 / 中 / 高三级升级表） */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-2.5">
                    <span className="text-rose-500 mr-1">*</span>通知人员
                  </label>
                  <div className="flex-1 rounded-lg border border-slate-200 overflow-hidden">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-medium">
                          <th className="py-2.5 px-3 text-center w-20 border-r border-slate-200 whitespace-nowrap">
                            等级
                          </th>
                          <th className="py-2.5 px-3 text-left border-r border-slate-200 whitespace-nowrap">
                            <span className="text-rose-500 mr-0.5">*</span>通知对象
                          </th>
                          <th className="py-2.5 px-3 text-center w-56 whitespace-nowrap">触发升级倒计时</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {formState.escalations.map((esc) => {
                          const levelColor =
                            esc.level === '低'
                              ? 'text-blue-600'
                              : esc.level === '中'
                              ? 'text-amber-500'
                              : 'text-rose-600';
                          return (
                            <tr key={esc.level} className="bg-white">
                              <td
                                className={`py-2.5 px-3 text-center font-bold border-r border-slate-200 ${levelColor}`}
                              >
                                {esc.level}
                              </td>
                              <td className="py-2 px-3 border-r border-slate-200">
                                <select
                                  value={esc.target}
                                  onChange={(e) =>
                                    updateEscalation(esc.level, { target: e.target.value })
                                  }
                                  className={`w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs focus:outline-none ${
                                    esc.target ? 'text-slate-800' : 'text-slate-400'
                                  }`}
                                >
                                  <option value="">请选择通知对象</option>
                                  {NOTIFY_TARGET_OPTIONS.map((t) => (
                                    <option key={t} value={t} className="text-slate-800">
                                      {t}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-3">
                                {esc.level === '高' ? (
                                  <div className="text-center text-slate-400 italic text-[11px] py-1">
                                    最高级别无需升级
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min={1}
                                      placeholder="请输入"
                                      value={esc.countdownValue}
                                      onChange={(e) =>
                                        updateEscalation(esc.level, {
                                          countdownValue: e.target.value,
                                        })
                                      }
                                      className="w-20 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                                    />
                                    <select
                                      value={esc.countdownUnit}
                                      onChange={(e) =>
                                        updateEscalation(esc.level, {
                                          countdownUnit: e.target.value as EscalationTimeUnit,
                                        })
                                      }
                                      className="flex-1 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none"
                                    >
                                      {TIME_UNIT_OPTIONS.map((u) => (
                                        <option key={u} value={u}>
                                          {u}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 7. 通知方式 */}
                <div className="flex items-center gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium">
                    通知方式
                  </label>
                  <div className="flex-1 flex items-center gap-6">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={formState.notifyMethods.includes('sms')}
                        onChange={() => toggleNotifyMethod('sms')}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>发送短信通知</span>
                    </label>
                  </div>
                </div>

                {/* 8. 告警间隔 */}
                <div className="flex items-center gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium">
                    告警间隔
                  </label>
                  <div className="flex-1 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((prev) => ({ ...prev, repeatAlarm: !prev.repeatAlarm }))
                      }
                      className="inline-flex items-center gap-2 text-slate-700 cursor-pointer"
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors ${
                          formState.repeatAlarm
                            ? 'border-blue-600 bg-blue-600'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {formState.repeatAlarm && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                      <span>重复告警</span>
                    </button>

                    {formState.repeatAlarm && (
                      <div className="inline-flex items-center gap-2 text-slate-600 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200">
                        <span>每</span>
                        <input
                          type="number"
                          min={1}
                          value={formState.repeatIntervalMinutes}
                          onChange={(e) =>
                            setFormState({
                              ...formState,
                              repeatIntervalMinutes: e.target.value,
                            })
                          }
                          className="w-16 bg-white border border-slate-200 rounded px-2 py-0.5 text-center font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                        />
                        <span>分钟重复推送一次</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 9. 生效周期 */}
                <div className="flex items-start gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium pt-0.5">
                    生效周期
                  </label>
                  <div className="flex-1 space-y-2.5">
                    <div className="flex items-center gap-6">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                        <input
                          type="radio"
                          name="effectiveCycle"
                          checked={formState.effectiveCycle === 'custom'}
                          onChange={() =>
                            setFormState({ ...formState, effectiveCycle: 'custom' })
                          }
                          className="w-3.5 h-3.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                        />
                        <span>自定义</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                        <input
                          type="radio"
                          name="effectiveCycle"
                          checked={formState.effectiveCycle === 'permanent'}
                          onChange={() =>
                            setFormState({ ...formState, effectiveCycle: 'permanent' })
                          }
                          className="w-3.5 h-3.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                        />
                        <span>永久</span>
                      </label>
                    </div>

                    {formState.effectiveCycle === 'custom' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div>
                          <span className="block text-[11px] text-slate-500 mb-1">开始日期</span>
                          <input
                            type="date"
                            value={formState.customStartDate}
                            onChange={(e) =>
                              setFormState({ ...formState, customStartDate: e.target.value })
                            }
                            className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500 mb-1">结束日期</span>
                          <input
                            type="date"
                            value={formState.customEndDate}
                            onChange={(e) =>
                              setFormState({ ...formState, customEndDate: e.target.value })
                            }
                            className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <span className="block text-[11px] text-slate-500 mb-1">每日生效时段</span>
                          <input
                            type="text"
                            value={formState.customTimeRange}
                            onChange={(e) =>
                              setFormState({ ...formState, customTimeRange: e.target.value })
                            }
                            placeholder="如 00:00 - 23:59"
                            className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 10. 状态 */}
                <div className="flex items-center gap-4">
                  <label className="w-24 shrink-0 text-right text-slate-700 font-medium">
                    <span className="text-rose-500 mr-1">*</span>状态
                  </label>
                  <div className="flex-1 flex items-center gap-6">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="ruleStatus"
                        checked={!formState.enabled}
                        onChange={() => setFormState({ ...formState, enabled: false })}
                        className="w-3.5 h-3.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>禁用</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="radio"
                        name="ruleStatus"
                        checked={formState.enabled}
                        onChange={() => setFormState({ ...formState, enabled: true })}
                        className="w-3.5 h-3.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>启用</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 底部操作栏 */}
              <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="px-4 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  确定
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== 查看策略详情弹窗 ==================== */}
      {viewingRule && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setViewingRule(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{viewingRule.name}</h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[10px] font-mono font-bold">
                      <GitBranch className="w-3 h-3" />
                      {viewingRule.version}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono">
                    创建时间：{viewingRule.createdAt} · 最近修改：{viewingRule.updatedAt}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingRule(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400">策略类型：</span>
                  <span className="font-semibold text-slate-900">{viewingRule.strategyType}</span>
                </div>
                <div>
                  <span className="text-slate-400">告警级别：</span>
                  <span
                    className={`font-semibold ${
                      viewingRule.alarmLevel === '高'
                        ? 'text-rose-600'
                        : viewingRule.alarmLevel === '中'
                        ? 'text-amber-600'
                        : 'text-blue-600'
                    }`}
                  >
                    {viewingRule.alarmLevel}级
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">当前状态：</span>
                  <span
                    className={`font-semibold ${
                      viewingRule.enabled ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {viewingRule.enabled ? '启用' : '禁用'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">策略编号：</span>
                  <span className="font-mono text-slate-800">{viewingRule.id}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">生效范围：</span>
                  <span className="text-slate-800">
                    {getDefaultScopeLabel(viewingRule.strategyType)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">
                    {STRATEGY_LINKED_DEVICE_META[viewingRule.strategyType].label}：
                  </span>
                  {viewingRule.linkedDeviceIds && viewingRule.linkedDeviceIds.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(viewingRule.linkedDeviceNames?.length
                        ? viewingRule.linkedDeviceNames
                        : viewingRule.linkedDeviceIds
                      ).map((label) => (
                        <span
                          key={label}
                          className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-[11px]"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-800">
                      {STRATEGY_LINKED_DEVICE_META[viewingRule.strategyType].allLabel}
                    </span>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">策略条件：</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {viewingRule.conditionField} {viewingRule.operator} {viewingRule.threshold}{' '}
                    {viewingRule.unit}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">通知方式：</span>
                  <span className="text-slate-800">
                    {viewingRule.notifyMethods.length > 0
                      ? viewingRule.notifyMethods.map(() => '发送短信通知').join('、')
                      : '站内默认'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">告警间隔：</span>
                  <span className="text-slate-800">
                    {viewingRule.repeatAlarm
                      ? `重复告警（每 ${viewingRule.repeatIntervalMinutes || 30} 分钟）`
                      : '单次触发'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">生效周期：</span>
                  <span className="text-slate-800">
                    {viewingRule.effectiveCycle === 'permanent'
                      ? '永久生效'
                      : `自定义 (${viewingRule.customStartDate} ~ ${viewingRule.customEndDate}，${
                          viewingRule.customTimeRange || '全天'
                        })`}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-center w-20 whitespace-nowrap">等级</th>
                      <th className="py-2 px-3 text-left whitespace-nowrap">通知对象</th>
                      <th className="py-2 px-3 text-center whitespace-nowrap">触发升级倒计时</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingRule.escalations.map((esc) => (
                      <tr key={esc.level}>
                        <td
                          className={`py-2 px-3 text-center font-bold ${
                            esc.level === '低'
                              ? 'text-blue-600'
                              : esc.level === '中'
                              ? 'text-amber-500'
                              : 'text-rose-600'
                          }`}
                        >
                          {esc.level}
                        </td>
                        <td className="py-2 px-3 text-slate-800">{esc.target}</td>
                        <td className="py-2 px-3 text-center text-slate-500">
                          {esc.level === '高'
                            ? '最高级别无需升级'
                            : `${esc.countdownValue ?? '-'} ${esc.countdownUnit ?? '分钟'}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 版本记录摘要 */}
              {viewingRule.versionHistory && viewingRule.versionHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-blue-600" />
                      <span>版本变更历史 ({viewingRule.versionHistory.length})</span>
                    </h4>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {viewingRule.versionHistory.map((ver) => (
                      <div
                        key={`${ver.version}-${ver.savedAt}`}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-600">{ver.version}</span>
                            {ver.version === viewingRule.version && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
                                当前生效
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 text-[11px]">{ver.changeSummary}</p>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {ver.savedAt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = viewingRule;
                  setViewingRule(null);
                  setHistoryRuleId(target.id);
                }}
                className="px-3.5 py-1.5 rounded-md border border-blue-200 bg-blue-50/60 hover:bg-blue-50 text-blue-600 font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>版本管理</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingRule;
                  setViewingRule(null);
                  openEditModal(target);
                }}
                className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                编辑配置
              </button>
              <button
                type="button"
                onClick={() => setViewingRule(null)}
                className="px-4 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 版本历史记录与回滚弹窗 ==================== */}
      {historyRule && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setHistoryRuleId(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">版本历史记录</h3>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 font-mono font-bold text-[11px]">
                      当前生效: {historyRule.version}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{historyRule.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryRuleId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {(historyRule.versionHistory && historyRule.versionHistory.length > 0
                ? historyRule.versionHistory
                : [
                    {
                      version: historyRule.version,
                      savedAt: historyRule.updatedAt,
                      changeSummary: '当前生效版本',
                      snapshot: extractSnapshot(historyRule),
                    },
                  ]
              ).map((rec) => {
                const isCurrent = rec.version === historyRule.version;
                return (
                  <div
                    key={`${rec.version}-${rec.savedAt}`}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isCurrent ? 'bg-blue-50/40 border-blue-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 font-mono font-bold text-[11px]">
                          <GitBranch className="w-3 h-3" />
                          {rec.version}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                            当前生效版本
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">{rec.savedAt}</span>
                      </div>

                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(historyRule, rec)}
                          className="px-2.5 py-1 rounded-md border border-blue-200 bg-white hover:bg-blue-50 text-blue-600 text-[11px] font-medium cursor-pointer"
                        >
                          恢复此版本配置
                        </button>
                      )}
                    </div>

                    <div className="text-slate-700 leading-relaxed">{rec.changeSummary}</div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span>类型：{rec.snapshot.strategyType}</span>
                      <span>
                        条件：
                        <strong className="font-mono text-slate-700">
                          {rec.snapshot.conditionField} {rec.snapshot.operator}{' '}
                          {rec.snapshot.threshold}
                          {rec.snapshot.unit}
                        </strong>
                      </span>
                      <span>级别：{rec.snapshot.alarmLevel}级</span>
                      <span>状态：{rec.snapshot.enabled ? '启用' : '禁用'}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setHistoryRuleId(null)}
                className="px-4 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 删除策略确认弹窗 ==================== */}
      {deletingRule && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setDeletingRule(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-5 shadow-2xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">确认删除告警策略？</h3>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  删除策略「<strong className="text-slate-900">{deletingRule.name}</strong>」（
                  {deletingRule.version}）后，对应触发条件与分级通知配置将立即失效，此操作不可撤销。
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingRule(null)}
                className="px-3.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 告警日志详情弹窗 ==================== */}
      {liveViewingAlarm && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => {
            setViewingAlarmDetail(null);
            setDisposalLogInput('');
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 text-slate-800 shadow-2xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">告警记录详情</h3>
                  <p className="text-[11px] font-mono text-slate-400">{liveViewingAlarm.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingAlarmDetail(null);
                  setDisposalLogInput('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
              <div className="col-span-2">
                <span className="text-slate-400">告警主题：</span>
                <span className="font-bold text-slate-900">{liveViewingAlarm.title}</span>
              </div>
              <div>
                <span className="text-slate-400">策略名称：</span>
                <span className="text-slate-800">
                  {liveViewingAlarm.strategyName || liveViewingAlarm.title}
                </span>
              </div>
              <div>
                <span className="text-slate-400">策略类型：</span>
                <span className="text-slate-800">{liveViewingAlarm.sourceType}</span>
              </div>
              <div>
                <span className="text-slate-400">关联鹿舍：</span>
                <span className="text-slate-800">{liveViewingAlarm.houseName}</span>
              </div>
              <div>
                <span className="text-slate-400">发生区域：</span>
                <span className="text-slate-800">
                  {liveViewingAlarm.areaName || liveViewingAlarm.houseName}
                </span>
              </div>
              <div>
                <span className="text-slate-400">告警对象：</span>
                <span className="text-slate-800">{liveViewingAlarm.targetObject || '--'}</span>
              </div>
              <div>
                <span className="text-slate-400">设备编号：</span>
                <span className="font-mono text-slate-800">
                  {liveViewingAlarm.deviceCode || liveViewingAlarm.deerTagId || '--'}
                </span>
              </div>
              <div>
                <span className="text-slate-400">发生时间：</span>
                <span className="font-mono text-slate-700">{liveViewingAlarm.occurredTime}</span>
              </div>
              <div>
                <span className="text-slate-400">推送接收人：</span>
                <span className="text-slate-800">
                  {liveViewingAlarm.pushedTo?.length ? liveViewingAlarm.pushedTo.join('、') : '--'}
                </span>
              </div>
              <div className="col-span-2 pt-1 border-t border-slate-200/70">
                <span className="text-slate-400">告警描述：</span>
                <p className="text-slate-700 mt-1 leading-relaxed">
                  {liveViewingAlarm.description}
                </p>
              </div>
            </div>

            {liveViewingAlarm.status === 'resolved' && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-emerald-800 flex items-center justify-between">
                  <span>闭环处置记录（已处理）</span>
                  <span className="font-mono text-[11px] font-normal text-emerald-700">
                    {liveViewingAlarm.handleTime || '--'}
                  </span>
                </div>
                <div>
                  <span className="text-emerald-700/80">确认责任人：</span>
                  <span className="text-slate-800 font-medium">
                    {liveViewingAlarm.handler || '--'}
                  </span>
                </div>
                <div>
                  <span className="text-emerald-700/80">实施措施：</span>
                  <span className="text-slate-800">{liveViewingAlarm.handleAction || '--'}</span>
                </div>
                <div>
                  <span className="text-emerald-700/80">复核结果：</span>
                  <span className="text-slate-800">{liveViewingAlarm.handleResult || '--'}</span>
                </div>
              </div>
            )}

            {liveViewingAlarm.status === 'false_positive' && (
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                <div className="font-bold text-amber-800 flex items-center justify-between">
                  <span>误报核销记录（标记成误报）</span>
                  <span className="font-mono text-[11px] font-normal text-amber-700">
                    {liveViewingAlarm.handleTime || '--'}
                  </span>
                </div>
                <div>
                  <span className="text-amber-700/80">核查人员：</span>
                  <span className="text-slate-800 font-medium">
                    {liveViewingAlarm.handler || '--'}
                  </span>
                </div>
                <div>
                  <span className="text-amber-700/80">误报原因：</span>
                  <span className="text-slate-800">
                    {liveViewingAlarm.falsePositiveReason || '--'}
                  </span>
                </div>
              </div>
            )}

            {/* 处置过程记录时间线 */}
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="font-bold text-slate-800 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-emerald-600" />
                  处置过程记录
                </span>
                <span className="text-[11px] font-normal text-slate-400">
                  共 {liveViewingAlarm.disposalLogs?.length || 0} 条
                </span>
              </div>

              {liveViewingAlarm.disposalLogs && liveViewingAlarm.disposalLogs.length > 0 ? (
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {liveViewingAlarm.disposalLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium ${
                              log.actionType === '处理闭环'
                                ? 'bg-emerald-100 text-emerald-700'
                                : log.actionType === '标记误报'
                                ? 'bg-amber-100 text-amber-700'
                                : log.actionType === '推送通知'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {log.actionType}
                          </span>
                          <span className="font-medium text-slate-700">{log.operator}</span>
                        </div>
                        <span className="font-mono text-slate-400">{log.time}</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{log.content}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 py-2 text-center bg-slate-50 rounded-lg">
                  暂无过程记录
                </div>
              )}

              {onAppendDisposalLog && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={disposalLogInput}
                    onChange={(e) => setDisposalLogInput(e.target.value)}
                    placeholder="补充现场核查或处置过程记录..."
                    className="flex-1 bg-white border border-slate-200 focus:border-emerald-500 rounded-lg px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!disposalLogInput.trim()}
                    onClick={() => {
                      const content = disposalLogInput.trim();
                      if (!content) return;
                      onAppendDisposalLog(liveViewingAlarm.id, currentUserName, content);
                      setDisposalLogInput('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold whitespace-nowrap cursor-pointer"
                  >
                    追加记录
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              {liveViewingAlarm.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = liveViewingAlarm;
                    setViewingAlarmDetail(null);
                    setDisposalLogInput('');
                    openAlarmHandleModal(target, 'resolve');
                  }}
                  className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                >
                  去处理
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setViewingAlarmDetail(null);
                  setDisposalLogInput('');
                }}
                className="px-4 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 告警处置 / 标记成误报弹窗 ==================== */}
      {handlingAlarmModal && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setHandlingAlarmModal(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 text-slate-800 shadow-2xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                <span>告警事件处理登记</span>
              </h3>
              <button
                type="button"
                onClick={() => setHandlingAlarmModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1">
              <div className="font-bold text-slate-900">
                {handlingAlarmModal.strategyName || handlingAlarmModal.title}
              </div>
              <div className="text-slate-600 text-[11px]">{handlingAlarmModal.description}</div>
              <div className="text-blue-700 font-mono text-[10px] pt-1">
                {handlingAlarmModal.houseName} · {handlingAlarmModal.areaName || '--'} ·{' '}
                {handlingAlarmModal.deviceCode || handlingAlarmModal.deerTagId || '--'}
              </div>
            </div>

            {/* 处置方式切换：闭环处理 / 标记成误报 */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setHandleModalMode('resolve')}
                className={`py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  handleModalMode === 'resolve'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                闭环处理
              </button>
              <button
                type="button"
                onClick={() => setHandleModalMode('false_positive')}
                className={`py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  handleModalMode === 'false_positive'
                    ? 'bg-white text-amber-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                标记成误报
              </button>
            </div>

            <form onSubmit={handleFeedbackSubmit} className="space-y-3">
              <div>
                <label className="block text-slate-600 mb-1">
                  {handleModalMode === 'resolve' ? '处置确认人 / 责任兽医' : '核查确认人'}
                </label>
                <input
                  type="text"
                  required
                  value={handleForm.handler}
                  onChange={(e) => setHandleForm({ ...handleForm, handler: e.target.value })}
                  className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-md text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {handleModalMode === 'resolve' ? (
                <>
                  <div>
                    <label className="block text-slate-600 mb-1">
                      实施处理措施 (如退热用药 / 通风换气 / 围栏寻回归群)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={handleForm.handleAction}
                      onChange={(e) =>
                        setHandleForm({ ...handleForm, handleAction: e.target.value })
                      }
                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-md text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">最终处理与复核结果</label>
                    <textarea
                      rows={2}
                      required
                      value={handleForm.handleResult}
                      onChange={(e) =>
                        setHandleForm({ ...handleForm, handleResult: e.target.value })
                      }
                      className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-md text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-slate-600 mb-1">误报核实原因说明</label>
                  <textarea
                    rows={3}
                    required
                    value={handleForm.falsePositiveReason}
                    onChange={(e) =>
                      setHandleForm({ ...handleForm, falsePositiveReason: e.target.value })
                    }
                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-md text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHandlingAlarmModal(null)}
                  className="px-4 py-1.5 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className={`px-4 py-1.5 text-white font-semibold rounded-md shadow-xs cursor-pointer ${
                    handleModalMode === 'resolve'
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {handleModalMode === 'resolve' ? '确认提交闭环' : '确认标记为误报'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
