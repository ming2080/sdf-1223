import React, { useState, useEffect } from 'react';
import {
  DeerRecord,
  AlarmItem,
  HouseInfo,
  PdaModificationRecord,
} from '../../types/deer';
import { normalizeDeerCode } from '../../utils/deerCode';
import {
  LayoutGrid,
  Bell,
  QrCode,
  Settings,
  Radio,
  Search,
  Edit3,
  Save,
  X,
  CheckCircle2,
  ClipboardList,
  User,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Volume2,
  Wifi,
  ChevronRight,
  KeyRound,
  Cpu,
} from 'lucide-react';

interface MobileAppSimulatorProps {
  deers: DeerRecord[];
  alarms: AlarmItem[];
  houses: HouseInfo[];
  onResolveAlarm: (alarmId: string, handler: string, action: string, result: string) => void;
  onInitiateTransfer: (deer: DeerRecord) => void;
  onUpdateDeerFromPda: (
    deerId: string,
    updates: Partial<DeerRecord>,
    operator: string
  ) => PdaModificationRecord | null;
  onGoToDeerArchive: () => void;
}

interface PdaAccount {
  username: string;
  empNo: string;
  name: string;
  role: string;
  avatarText: string;
  department: string;
  phone: string;
}

const PDA_ACCOUNTS: PdaAccount[] = [
  {
    username: 'zhangbz',
    empNo: '0802',
    name: '张班长',
    role: '养殖场班长',
    avatarText: '张',
    department: '南平庭春鹿业示范基地',
    phone: '138****0802',
  },
  {
    username: 'lishouyi',
    empNo: '0806',
    name: '李兽医',
    role: '驻场兽医',
    avatarText: '李',
    department: '南平庭春鹿业防疫保健组',
    phone: '139****0806',
  },
  {
    username: 'wangxj',
    empNo: '0811',
    name: '王巡检',
    role: '现场巡检员',
    avatarText: '王',
    department: '南平庭春鹿业示范基地',
    phone: '137****0811',
  },
];

const BREED_DISPLAY_LABELS: Record<DeerRecord['breed'], string> = {
  梅花鹿: '双阳梅花鹿',
  马鹿: '东北马鹿',
  白鹿: '特异白鹿',
};

const formatNowTime = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
};

const SystemBrandLogo: React.FC<{ size?: 'sm' | 'lg' }> = ({ size = 'lg' }) => (
  <div
    className={
      size === 'lg'
        ? 'w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-700 via-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-lg shadow-emerald-700/20 ring-4 ring-emerald-50'
        : 'w-5 h-5 rounded-md bg-white/15 flex items-center justify-center text-white'
    }
  >
    <svg
      viewBox="0 0 24 24"
      className={size === 'lg' ? 'w-7 h-7 fill-current' : 'w-3.5 h-3.5 fill-current'}
    >
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  </div>
);

export const MobileAppSimulator: React.FC<MobileAppSimulatorProps> = ({
  deers,
  alarms,
  houses,
  onResolveAlarm,
  onUpdateDeerFromPda,
  onGoToDeerArchive,
}) => {
  const activeHouses = houses.filter((h) => !h.archived);

  // PDA 登录认证状态（默认展示登录页，支持完整登录/注销交互）
  const [isPdaLoggedIn, setIsPdaLoggedIn] = useState(false);
  const [activeAccount, setActiveAccount] = useState<PdaAccount>(PDA_ACCOUNTS[0]);
  const [loginUsername, setLoginUsername] = useState(PDA_ACCOUNTS[0].username);
  const [loginPassword, setLoginPassword] = useState('tc@202608');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const [loginTime, setLoginTime] = useState<string>(formatNowTime());

  // PDA 主导航标签
  const [mobileTab, setMobileTab] = useState<'scan' | 'home' | 'alarms' | 'settings'>('scan');

  // 耳标读卡状态
  const [scannedDeerId, setScannedDeerId] = useState<string>(deers[0]?.id || '');
  const [tagInput, setTagInput] = useState('001');
  const [isScanning, setIsScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string>(
    '已感应读取 001号耳标 (E501-R1-0001)，已自动加载后台关联鹿只档案'
  );
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);

  // 鹿只档案编辑状态（与系统「基础管理 - 鹿只建档」编辑字段完全一致）
  const [isEditing, setIsEditing] = useState(false);
  const [editFormError, setEditFormError] = useState('');
  const [editForm, setEditForm] = useState({
    deerCode: '',
    name: '',
    earTagId: '',
    breed: '梅花鹿' as DeerRecord['breed'],
    gender: '公' as DeerRecord['gender'],
    ageMonths: 18,
    weightKg: 95,
    houseId: 'H-01',
    temperature: 38.6,
    creator: '',
    healthNote: '',
  });

  // 应用设置状态
  const [appSettings, setAppSettings] = useState({
    rfidPower: 'standard' as 'low' | 'standard' | 'high',
    soundAndVibrate: true,
    autoLoadOnScan: true,
    autoCloudSync: true,
    alarmPushAlert: true,
    fontSize: 'normal' as 'normal' | 'large',
    cacheSizeMb: 12.4,
    lastSyncTime: formatNowTime(),
  });
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    oldPwd: '',
    newPwd: '',
    confirmPwd: '',
  });
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'error' | 'ok'; text: string } | null>(
    null
  );

  const scannedDeer = deers.find((d) => d.id === scannedDeerId) || deers[0] || null;
  const operatorLabel = `${activeAccount.name} (PDA-UHF-900)`;

  useEffect(() => {
    if (scannedDeer && !isEditing) {
      setEditForm({
        deerCode: scannedDeer.deerCode || '',
        name: scannedDeer.name,
        earTagId: scannedDeer.earTagId === '未绑定' ? '' : scannedDeer.earTagId,
        breed: scannedDeer.breed,
        gender: scannedDeer.gender,
        ageMonths: scannedDeer.ageMonths,
        weightKg: scannedDeer.weightKg,
        houseId: scannedDeer.houseId,
        temperature: scannedDeer.temperature,
        creator: scannedDeer.creator || '',
        healthNote: scannedDeer.healthNote || '',
      });
    }
  }, [scannedDeer, isEditing]);

  // PDA 登录提交
  const handlePdaLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = loginUsername.trim();
    if (!trimmedUser) {
      setLoginError('请输入操作员账号或工号');
      return;
    }
    if (!loginPassword.trim()) {
      setLoginError('请输入登录密码');
      return;
    }

    setLoginError('');
    setLogoutNotice(null);
    setIsLoggingIn(true);

    setTimeout(() => {
      const matched = PDA_ACCOUNTS.find(
        (acc) =>
          acc.username.toLowerCase() === trimmedUser.toLowerCase() ||
          acc.empNo === trimmedUser ||
          acc.name === trimmedUser
      );

      if (matched) {
        setActiveAccount(matched);
      } else {
        setActiveAccount({
          username: trimmedUser,
          empNo: '0899',
          name: trimmedUser,
          role: '现场值守员',
          avatarText: trimmedUser.slice(0, 1).toUpperCase(),
          department: '南平庭春鹿业示范基地',
          phone: '138****0899',
        });
      }

      setLoginTime(formatNowTime());
      setIsLoggingIn(false);
      setIsPdaLoggedIn(true);
      setMobileTab('scan');
    }, 280);
  };

  // PDA 退出登录
  const handlePdaLogout = (reason = '已安全退出当前账号，请重新登录') => {
    setIsEditing(false);
    setIsChangingPassword(false);
    setSettingsNotice(null);
    setLogoutNotice(reason);
    setIsPdaLoggedIn(false);
  };

  // 左侧控制台快捷切换账号并进入工作台
  const handleQuickEnterPda = (account?: PdaAccount) => {
    if (account) {
      setActiveAccount(account);
      setLoginUsername(account.username);
    }
    setLoginError('');
    setLogoutNotice(null);
    setLoginTime(formatNowTime());
    setIsPdaLoggedIn(true);
  };

  // 模拟 PDA 靠近指定耳标或随机耳标读取
  const triggerProximityScan = (targetQuery?: string) => {
    if (!isPdaLoggedIn) {
      handleQuickEnterPda();
    }
    setMobileTab('scan');
    setIsScanning(true);
    setIsEditing(false);
    setSaveSuccessNotice(null);

    const query = (targetQuery ?? tagInput).trim();
    setTimeout(() => {
      let matched: DeerRecord | undefined;
      if (query) {
        const padded = /^\d+$/.test(query) ? query.padStart(4, '0') : query;
        matched = deers.find(
          (d) =>
            d.earTagId.toLowerCase().includes(padded.toLowerCase()) ||
            d.earTagId.toLowerCase().includes(query.toLowerCase()) ||
            (d.deerCode || '').toLowerCase().includes(query.toLowerCase()) ||
            d.name.includes(query)
        );
      }
      if (!matched) {
        matched = deers[Math.floor(Math.random() * deers.length)];
      }

      if (matched) {
        setScannedDeerId(matched.id);
        const shortNum =
          matched.earTagId && matched.earTagId !== '未绑定' ? matched.earTagId.slice(-3) : '';
        if (shortNum) setTagInput(shortNum);
        setScanNotice(
          `近场读取成功：${matched.earTagId}（${matched.name}），已同步系统后台档案`
        );
      }
      setIsScanning(false);
    }, 380);
  };

  const handleStartEdit = () => {
    if (!scannedDeer) return;
    setEditFormError('');
    setEditForm({
      deerCode: scannedDeer.deerCode || '',
      name: scannedDeer.name,
      earTagId: scannedDeer.earTagId === '未绑定' ? '' : scannedDeer.earTagId,
      breed: scannedDeer.breed,
      gender: scannedDeer.gender,
      ageMonths: scannedDeer.ageMonths,
      weightKg: scannedDeer.weightKg,
      houseId: scannedDeer.houseId,
      temperature: scannedDeer.temperature,
      creator: scannedDeer.creator || '',
      healthNote: scannedDeer.healthNote || '',
    });
    setIsEditing(true);
    setSaveSuccessNotice(null);
  };

  const handleSavePdaEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedDeer) return;

    const cleanDeerCode = normalizeDeerCode(editForm.deerCode);
    if (!cleanDeerCode) {
      setEditFormError('鹿只识别编码不能为空');
      return;
    }
    const conflictDeer = deers.find(
      (d) => d.id !== scannedDeer.id && normalizeDeerCode(d.deerCode) === cleanDeerCode
    );
    if (conflictDeer) {
      setEditFormError(`识别编码「${cleanDeerCode}」已被「${conflictDeer.name}」占用，不允许重复`);
      return;
    }
    setEditFormError('');

    const targetHouse = houses.find((h) => h.id === editForm.houseId);
    const receipt = onUpdateDeerFromPda(
      scannedDeer.id,
      {
        deerCode: cleanDeerCode,
        name: editForm.name.trim() || scannedDeer.name,
        earTagId: editForm.earTagId.trim() || '未绑定',
        breed: editForm.breed,
        gender: editForm.gender,
        ageMonths: Number(editForm.ageMonths),
        weightKg: Number(editForm.weightKg),
        houseId: editForm.houseId,
        houseName: targetHouse ? targetHouse.name : scannedDeer.houseName,
        temperature: Number(editForm.temperature),
        creator: editForm.creator.trim() || scannedDeer.creator,
        healthNote: editForm.healthNote.trim(),
      },
      operatorLabel
    );

    setIsEditing(false);
    if (receipt) {
      setSaveSuccessNotice('鹿只档案修改已保存，并实时同步至系统后台');
      setScanNotice(`已同步更新【${editForm.name.trim() || scannedDeer.name}】档案信息`);
    } else {
      setSaveSuccessNotice('当前未检测到字段变更');
    }
  };

  const handlePasswordChangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordForm.oldPwd || !passwordForm.newPwd) {
      setPasswordMsg({ type: 'error', text: '请完整填写原密码和新密码' });
      return;
    }
    if (passwordForm.newPwd.length < 6) {
      setPasswordMsg({ type: 'error', text: '新密码长度不能少于 6 位' });
      return;
    }
    if (passwordForm.newPwd !== passwordForm.confirmPwd) {
      setPasswordMsg({ type: 'error', text: '两次输入的新密码不一致' });
      return;
    }
    setLoginPassword(passwordForm.newPwd);
    setPasswordForm({ oldPwd: '', newPwd: '', confirmPwd: '' });
    setPasswordMsg({ type: 'ok', text: '登录密码已更新' });
    setTimeout(() => {
      setIsChangingPassword(false);
      setPasswordMsg(null);
      setSettingsNotice('当前账号登录密码已更新');
    }, 900);
  };

  const pendingAlarms = alarms.filter(
    (a) => a.status !== 'resolved' && a.status !== 'false_positive'
  );

  const isLargeFont = appSettings.fontSize === 'large';

  return (
    <div className="p-2 md:p-4 max-w-[1440px] mx-auto text-slate-800">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 左侧：PDA 现场耳标感应控制台 (4列) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#d6e4db] rounded-xl p-4 shadow-xs space-y-4">
            <div className="flex items-center space-x-2.5 pb-3 border-b border-slate-100">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">PDA 现场耳标读写与档案维护</h3>
                <p className="text-[11px] text-slate-500">
                  靠近耳标读取 → 液晶屏查看修改 → 实时同步后台档案
                </p>
              </div>
            </div>

            {/* 终端登录状态预览切换 */}
            <div className="rounded-xl bg-[#f6faf7] border border-[#dce9e1] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isPdaLoggedIn ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                  <span>{isPdaLoggedIn ? `已登录 · ${activeAccount.name}` : 'PDA 处于登录页'}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {isPdaLoggedIn
                    ? `账号 ${activeAccount.username} · 工号 ${activeAccount.empNo}`
                    : '请在右侧 PDA 屏幕登录或点击快捷进入'}
                </div>
              </div>
              {isPdaLoggedIn ? (
                <button
                  type="button"
                  onClick={() => handlePdaLogout('已切换至登录页预览')}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-[#d6e4db] text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0 transition-colors"
                >
                  查看登录页
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleQuickEnterPda()}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-semibold text-white cursor-pointer shrink-0 transition-colors"
                >
                  快捷进入
                </button>
              )}
            </div>

            {/* 模拟靠近耳标快速测试 */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">模拟 PDA 靠近耳标感应读取</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="输入耳标号或识别码，如 001 / LC-2025-0001"
                  className="flex-1 bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => triggerProximityScan(tagInput)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>靠近读取</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { short: '001', label: '001号耳标 (种公鹿)' },
                  { short: '008', label: '008号耳标 (种公鹿)' },
                  { short: '038', label: '038号耳标 (发热)' },
                  { short: '060', label: '060号耳标 (发情)' },
                ].map((preset) => (
                  <button
                    type="button"
                    key={preset.short}
                    onClick={() => {
                      setTagInput(preset.short);
                      triggerProximityScan(preset.short);
                    }}
                    className="px-2.5 py-2 rounded-lg bg-[#f6faf7] hover:bg-emerald-50 border border-[#d6e4db] hover:border-emerald-400 text-left text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                  >
                    <div className="font-mono font-bold text-emerald-700">
                      E501-R1-0{preset.short}
                    </div>
                    <div className="text-slate-500">{preset.label}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 快捷核验后台档案入口 */}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onGoToDeerArchive}
                className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ClipboardList className="w-3.5 h-3.5 text-emerald-700" />
                <span>前往基础管理查看鹿只档案</span>
              </button>
            </div>
          </div>
        </div>

        {/* 右侧：工业级 PDA 手持终端液晶屏模拟器 (8列) */}
        <div className="lg:col-span-8 flex justify-center">
          <div className="w-full max-w-[400px] min-h-[740px] bg-slate-900 rounded-[36px] border-[10px] border-slate-800 shadow-2xl flex flex-col overflow-hidden relative">
            {/* 顶部手持机扬声器与扫描感应灯 */}
            <div className="bg-slate-800 px-6 py-2 flex items-center justify-between text-[10px] font-mono text-slate-300 shrink-0">
              <span>UHF 840-960MHz</span>
              <div className="w-16 h-1.5 rounded-full bg-slate-950" />
              <span className="text-emerald-400">RFID READY</span>
            </div>

            {/* ===================== A. PDA 简约专业登录页 ===================== */}
            {!isPdaLoggedIn ? (
              <div className="flex-1 bg-gradient-to-b from-[#f3f9f5] via-white to-white flex flex-col justify-between px-6 py-5 text-slate-800">
                {/* 顶部极简状态栏 */}
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>PDA-UHF-900</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span>5G</span>
                    <span>88%</span>
                  </div>
                </div>

                {/* 中央品牌 Logo + 登录表单 */}
                <div className="my-auto py-4 space-y-6">
                  {/* 系统 Logo 与系统名 */}
                  <div className="flex flex-col items-center text-center">
                    <SystemBrandLogo size="lg" />
                    <h2 className="mt-4 text-xl font-extrabold text-slate-900 tracking-tight">
                      南平庭春鹿业
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 font-medium">
                      生态养殖综合管控平台 · PDA 移动端
                    </p>
                    <p className="mt-1 text-[9px] font-mono tracking-[0.2em] text-emerald-700/75 uppercase">
                      NANPING TINGCHUN DEER
                    </p>
                  </div>

                  {/* 退出提示 */}
                  {logoutNotice && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{logoutNotice}</span>
                    </div>
                  )}

                  {/* 极简登录表单 */}
                  <form onSubmit={handlePdaLoginSubmit} className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-500 pl-0.5">
                        操作员账号
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={loginUsername}
                          onChange={(e) => {
                            setLoginUsername(e.target.value);
                            setLoginError('');
                          }}
                          placeholder="请输入账号 / 工号"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-600 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-500 pl-0.5">
                        登录密码
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => {
                            setLoginPassword(e.target.value);
                            setLoginError('');
                          }}
                          placeholder="请输入登录密码"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-600 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          title={showPassword ? '隐藏密码' : '显示密码'}
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-0.5">
                      <label className="inline-flex items-center gap-1.5 text-slate-500 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberLogin}
                          onChange={(e) => setRememberLogin(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600"
                        />
                        <span>记住登录状态</span>
                      </label>
                      <span className="text-slate-400 font-mono text-[10px]">安全加密连接</span>
                    </div>

                    {loginError && (
                      <div className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200/80 px-3 py-1.5 rounded-lg">
                        {loginError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 text-white text-xs font-bold tracking-wide shadow-md shadow-emerald-700/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isLoggingIn ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>正在验证身份...</span>
                        </>
                      ) : (
                        <span>登录 PDA 终端</span>
                      )}
                    </button>
                  </form>

                  {/* 极简快捷演示账号选择 */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[10px] text-slate-400 text-center">快捷切换巡检员账号</div>
                    <div className="grid grid-cols-3 gap-2">
                      {PDA_ACCOUNTS.map((acc) => {
                        const isSelected = loginUsername === acc.username;
                        return (
                          <button
                            key={acc.username}
                            type="button"
                            onClick={() => {
                              setLoginUsername(acc.username);
                              setLoginError('');
                            }}
                            className={`px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-50 border-emerald-500/70 text-emerald-800'
                                : 'bg-slate-50/70 border-slate-200/80 text-slate-600 hover:border-emerald-300'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-tight">{acc.name}</div>
                            <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                              {acc.empNo}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 底部极简版权与版本 */}
                <div className="text-center text-[10px] text-slate-400 font-mono pt-2 border-t border-slate-100">
                  南平庭春鹿业 · 智慧养殖 PDA V2.6.0
                </div>
              </div>
            ) : (
              /* ===================== B. PDA 已登录主工作界面 ===================== */
              <>
                {/* 液晶屏顶部状态栏 */}
                <div className="bg-emerald-800 text-white px-4 py-2.5 flex justify-between items-center text-[11px] font-mono shrink-0">
                  <div className="flex items-center gap-2 font-sans">
                    <SystemBrandLogo size="sm" />
                    <span className="font-bold">南平庭春鹿业 · PDA</span>
                  </div>
                  <div className="flex items-center space-x-2 tabular-nums text-emerald-100">
                    <span>5G</span>
                    <span>88%</span>
                  </div>
                </div>

                {/* 液晶屏主工作区域 */}
                <div
                  className={`flex-1 bg-slate-50 overflow-y-auto p-3.5 space-y-3 text-slate-800 ${
                    isLargeFont ? 'text-[13px]' : 'text-xs'
                  }`}
                >
                  {/* Tab 1: PDA RFID 靠近读卡与档案在线编辑 */}
                  {mobileTab === 'scan' && (
                    <div className="space-y-3">
                      {/* 顶部感应扫描面板 */}
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                              <Radio
                                className={`w-5 h-5 ${
                                  isScanning ? 'animate-spin text-amber-600' : ''
                                }`}
                              />
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 text-xs">耳标近场感应识读</div>
                              <div className="text-[10px] text-slate-500">
                                靠近鹿只耳标自动调取后台档案
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerProximityScan(tagInput)}
                            disabled={isScanning}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors"
                          >
                            {isScanning ? '读取中...' : '感应读取'}
                          </button>
                        </div>

                        {scanNotice && (
                          <div className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800">
                            {scanNotice}
                          </div>
                        )}
                      </div>

                      {/* 保存同步成功轻提示 */}
                      {saveSuccessNotice && (
                        <div className="px-3 py-2 bg-emerald-700 text-white rounded-xl text-[11px] font-medium flex items-center justify-between shadow-xs">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{saveSuccessNotice}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSaveSuccessNotice(null)}
                            className="text-emerald-200 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* 液晶屏：后台关联鹿只档案展示 */}
                      {scannedDeer && !isEditing && (
                        <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3 shadow-xs">
                          <div className="pb-2.5 border-b border-slate-100 space-y-0.5">
                            <div className="text-[10px] font-mono text-emerald-700 font-bold">
                              耳标编码：{scannedDeer.earTagId}
                            </div>
                            <div className="text-[10px] font-mono text-slate-600 font-semibold">
                              鹿只识别码：{scannedDeer.deerCode || '未分配'}
                            </div>
                            <div className="text-sm font-extrabold text-slate-900 pt-0.5">
                              {scannedDeer.name}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">品种类型</div>
                              <div className="font-bold text-slate-800 mt-0.5">
                                {BREED_DISPLAY_LABELS[scannedDeer.breed] || scannedDeer.breed}
                              </div>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">性别</div>
                              <div className="font-bold text-slate-800 mt-0.5">
                                {scannedDeer.gender}
                              </div>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">当前体征 (℃)</div>
                              <div
                                className={`font-bold font-mono mt-0.5 tabular-nums ${
                                  scannedDeer.temperature >= 39.8
                                    ? 'text-rose-600'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {scannedDeer.temperature} ℃
                              </div>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">养殖所在圈舍区域</div>
                              <div className="font-bold text-emerald-800 mt-0.5 truncate">
                                {scannedDeer.houseName}
                              </div>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">月龄 / 体重</div>
                              <div className="font-bold font-mono text-slate-800 mt-0.5 tabular-nums">
                                {scannedDeer.ageMonths}个月 / {scannedDeer.weightKg} kg
                              </div>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg">
                              <div className="text-slate-400">建档人</div>
                              <div className="font-bold text-slate-800 mt-0.5 truncate">
                                {scannedDeer.creator || '未填写'}
                              </div>
                            </div>
                          </div>

                          <div className="bg-slate-50 p-2.5 rounded-lg text-[11px] space-y-1">
                            <div className="text-slate-400">健康与巡检备注</div>
                            <div className="text-slate-800 leading-relaxed">
                              {scannedDeer.healthNote || '暂无备注'}
                            </div>
                          </div>

                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={handleStartEdit}
                              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> 编辑鹿只信息
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 液晶屏内嵌编辑表单（与系统鹿只档案编辑保持完全一致） */}
                      {scannedDeer && isEditing && (
                        <form
                          onSubmit={handleSavePdaEdit}
                          className="bg-white p-3.5 rounded-xl border-2 border-emerald-500 space-y-2.5 shadow-sm"
                        >
                          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                            <div>
                              <div className="text-xs font-bold text-emerald-800">
                                编辑鹿只档案信息
                              </div>
                              <div className="text-[10px] text-slate-500">
                                字段与后台基础管理实时同步
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsEditing(false)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="space-y-2 text-[11px]">
                            <div>
                              <label className="flex items-center justify-between text-slate-600 mb-0.5">
                                <span>鹿只识别码 *</span>
                                <span className="text-[10px] text-slate-400">全局唯一，不可重复</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={editForm.deerCode}
                                onChange={(e) => {
                                  setEditFormError('');
                                  setEditForm({ ...editForm, deerCode: e.target.value });
                                }}
                                placeholder="如 LC-2025-0001"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                              />
                              {editFormError && (
                                <div className="mt-1 px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-600 text-[10px]">
                                  {editFormError}
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-slate-600 mb-0.5">鹿只名称</label>
                                <input
                                  type="text"
                                  required
                                  value={editForm.name}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, name: e.target.value })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-slate-600 mb-0.5">耳标编码</label>
                                <input
                                  type="text"
                                  placeholder="留空则保持未绑定"
                                  value={editForm.earTagId}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, earTagId: e.target.value })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-emerald-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block text-slate-600 mb-0.5">品种类型</label>
                                <select
                                  value={editForm.breed}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      breed: e.target.value as DeerRecord['breed'],
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-slate-900 focus:border-emerald-600 focus:outline-none"
                                >
                                  <option value="梅花鹿">双阳梅花鹿</option>
                                  <option value="马鹿">东北马鹿</option>
                                  <option value="白鹿">特异白鹿</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-slate-600 mb-0.5">性别</label>
                                <select
                                  value={editForm.gender}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      gender: e.target.value as DeerRecord['gender'],
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-slate-900 focus:border-emerald-600 focus:outline-none"
                                >
                                  <option value="公">公</option>
                                  <option value="母">母</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-slate-600 mb-0.5">当前体征 (℃)</label>
                                <input
                                  type="number"
                                  step="0.1"
                                  required
                                  value={editForm.temperature}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      temperature: Number(e.target.value),
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-slate-600 mb-0.5">
                                养殖所在圈舍区域
                              </label>
                              <select
                                value={editForm.houseId}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, houseId: e.target.value })
                                }
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:border-emerald-600 focus:outline-none"
                              >
                                {!activeHouses.some((h) => h.id === editForm.houseId) && (
                                  <option value={editForm.houseId} disabled>
                                    {scannedDeer.houseName} (
                                    {editForm.houseId === 'UNASSIGNED' ? '待分群' : '已归档'})
                                  </option>
                                )}
                                {activeHouses.map((h) => (
                                  <option key={h.id} value={h.id}>
                                    {h.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-slate-600 mb-0.5">月龄</label>
                                <input
                                  type="number"
                                  required
                                  value={editForm.ageMonths}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      ageMonths: Number(e.target.value),
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-slate-600 mb-0.5">体重 (kg)</label>
                                <input
                                  type="number"
                                  required
                                  value={editForm.weightKg}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      weightKg: Number(e.target.value),
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-slate-600 mb-0.5">建档人</label>
                              <input
                                type="text"
                                value={editForm.creator}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, creator: e.target.value })
                                }
                                placeholder="请输入建档人姓名"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-slate-600 mb-0.5">健康与巡检备注</label>
                              <textarea
                                rows={2}
                                value={editForm.healthNote}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, healthNote: e.target.value })
                                }
                                placeholder="输入健康观察或现场巡检备注"
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setIsEditing(false)}
                              className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="submit"
                              className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" /> 保存修改
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Tab 2: 工作台首页 */}
                  {mobileTab === 'home' && (
                    <div className="space-y-3">
                      <div className="bg-emerald-700 text-white p-3.5 rounded-xl space-y-2.5">
                        <div className="flex justify-between items-center">
                          <div>
                            <div className="text-xs font-bold">南平庭春鹿业</div>
                            <div className="text-[10px] text-emerald-100 mt-0.5">
                              值守员：{activeAccount.name}（{activeAccount.role}）
                            </div>
                          </div>
                          <span className="text-[10px] font-mono bg-emerald-800/80 px-2 py-0.5 rounded-full text-emerald-100">
                            实时在线
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center pt-1 font-mono tabular-nums">
                          <div className="bg-emerald-800/70 p-2 rounded-lg">
                            <div className="text-[10px] text-emerald-100 font-sans">在档总数</div>
                            <div className="text-base font-bold">{deers.length}</div>
                          </div>
                          <div className="bg-emerald-800/70 p-2 rounded-lg">
                            <div className="text-[10px] text-emerald-100 font-sans">发热预警</div>
                            <div className="text-base font-bold text-amber-200">
                              {
                                deers.filter((d) => d.status === 'sick' || d.temperature >= 39.8)
                                  .length
                              }
                            </div>
                          </div>
                          <div className="bg-emerald-800/70 p-2 rounded-lg">
                            <div className="text-[10px] text-emerald-100 font-sans">在用鹿舍</div>
                            <div className="text-base font-bold text-cyan-200">
                              {activeHouses.length}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2 shadow-xs">
                        <div className="flex justify-between items-center pb-1.5 border-b border-slate-100">
                          <span className="font-bold text-xs text-slate-900">
                            待处置预警 ({pendingAlarms.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setMobileTab('alarms')}
                            className="text-[11px] text-emerald-700 cursor-pointer"
                          >
                            全部 &gt;
                          </button>
                        </div>
                        {pendingAlarms.length === 0 ? (
                          <div className="py-4 text-center text-[11px] text-slate-400">
                            当前暂无待处置异常预警
                          </div>
                        ) : (
                          pendingAlarms.slice(0, 3).map((alm) => (
                            <div
                              key={alm.id}
                              className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-1"
                            >
                              <div className="flex justify-between text-[11px]">
                                <span className="font-bold text-rose-700 truncate max-w-[190px]">
                                  {alm.title}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {alm.occurredTime}
                                </span>
                              </div>
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="text-slate-600">{alm.houseName}</span>
                                <button
                                  type="button"
                                  onClick={() => setMobileTab('alarms')}
                                  className="px-2 py-0.5 bg-rose-600 text-white rounded font-semibold cursor-pointer"
                                >
                                  接单处置
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tab 3: 预警中心 */}
                  {mobileTab === 'alarms' && (
                    <div className="space-y-2.5">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900">现场预警工单</span>
                        <span className="text-[10px] text-slate-500">已同步 PDA</span>
                      </div>
                      {alarms.map((alm) => (
                        <div
                          key={alm.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <div className="font-bold text-xs text-slate-900">{alm.title}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {alm.houseName} · {alm.deerTagId || '环境传感器'}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-semibold shrink-0 ${
                                alm.status === 'resolved' || alm.status === 'false_positive'
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {alm.status === 'resolved'
                                ? '已闭环'
                                : alm.status === 'false_positive'
                                ? '已标误报'
                                : '待处置'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600">{alm.description}</p>
                          {alm.status !== 'resolved' && alm.status !== 'false_positive' && (
                            <button
                              type="button"
                              onClick={() =>
                                onResolveAlarm(
                                  alm.id,
                                  operatorLabel,
                                  '现场核查并完成处置用药',
                                  '指标已恢复正常范围'
                                )
                              }
                              className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              完成现场闭环处置
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 4: 应用设置（登录账号信息 + APP 常用设置项） */}
                  {mobileTab === 'settings' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 text-xs">应用设置</span>
                        <span className="text-[10px] font-mono text-slate-400">PDA-UHF-900</span>
                      </div>

                      {settingsNotice && (
                        <div className="px-2.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{settingsNotice}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSettingsNotice(null)}
                            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* 1. 移动应用登录账号信息卡片 */}
                      <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
                        <div className="flex items-center gap-3 pb-2.5 border-b border-slate-100">
                          <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-emerald-700 to-teal-500 text-white font-bold text-base flex items-center justify-center shadow-xs shrink-0">
                            {activeAccount.avatarText}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-slate-900 truncate">
                                {activeAccount.name}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200/70">
                                {activeAccount.role}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                              {activeAccount.department}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div className="bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            <div className="text-[10px] text-slate-400">登录账号</div>
                            <div className="font-mono font-semibold text-slate-800 mt-0.5">
                              {activeAccount.username}
                            </div>
                          </div>
                          <div className="bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            <div className="text-[10px] text-slate-400">员工工号</div>
                            <div className="font-mono font-semibold text-slate-800 mt-0.5">
                              {activeAccount.empNo}
                            </div>
                          </div>
                          <div className="bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            <div className="text-[10px] text-slate-400">联系电话</div>
                            <div className="font-mono text-slate-700 mt-0.5">
                              {activeAccount.phone}
                            </div>
                          </div>
                          <div className="bg-slate-50 px-2.5 py-1.5 rounded-lg">
                            <div className="text-[10px] text-slate-400">登录时间</div>
                            <div className="font-mono text-[10px] text-slate-700 mt-0.5 tabular-nums">
                              {loginTime.slice(5)}
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setIsChangingPassword((prev) => !prev);
                              setPasswordMsg(null);
                            }}
                            className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                            <span>修改密码</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePdaLogout('请选择或输入其他巡检员账号登录')}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <User className="w-3.5 h-3.5" />
                            <span>切换账号</span>
                          </button>
                        </div>

                        {/* 内联修改密码面板 */}
                        {isChangingPassword && (
                          <form
                            onSubmit={handlePasswordChangeSubmit}
                            className="pt-2.5 border-t border-slate-100 space-y-2 text-[11px]"
                          >
                            <input
                              type="password"
                              placeholder="原登录密码"
                              value={passwordForm.oldPwd}
                              onChange={(e) =>
                                setPasswordForm({ ...passwordForm, oldPwd: e.target.value })
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                            />
                            <input
                              type="password"
                              placeholder="新密码（不少于 6 位）"
                              value={passwordForm.newPwd}
                              onChange={(e) =>
                                setPasswordForm({ ...passwordForm, newPwd: e.target.value })
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                            />
                            <input
                              type="password"
                              placeholder="确认新密码"
                              value={passwordForm.confirmPwd}
                              onChange={(e) =>
                                setPasswordForm({ ...passwordForm, confirmPwd: e.target.value })
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                            />
                            {passwordMsg && (
                              <div
                                className={`text-[10px] ${
                                  passwordMsg.type === 'error'
                                    ? 'text-rose-600'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {passwordMsg.text}
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setIsChangingPassword(false)}
                                className="flex-1 py-1.5 rounded-lg bg-slate-100 text-slate-600 font-medium cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                type="submit"
                                className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                确认修改
                              </button>
                            </div>
                          </form>
                        )}
                      </div>

                      {/* 2. 读卡与终端硬件设置 */}
                      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
                        <div className="px-3.5 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Cpu className="w-3 h-3" />
                          <span>读卡与采集设置</span>
                        </div>

                        {/* UHF 读卡功率 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-medium text-slate-800">UHF 读卡功率</div>
                            <div className="text-[10px] text-slate-400">
                              调节手持机耳标感应识别距离
                            </div>
                          </div>
                          <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px] shrink-0">
                            {(
                              [
                                { key: 'low', label: '近距' },
                                { key: 'standard', label: '标准' },
                                { key: 'high', label: '远距' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => {
                                  setAppSettings((prev) => ({ ...prev, rfidPower: opt.key }));
                                  setSettingsNotice(`UHF 读卡功率已切换为「${opt.label}」模式`);
                                }}
                                className={`px-2 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                  appSettings.rfidPower === opt.key
                                    ? 'bg-white text-emerald-700 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 提示音与震动 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                            <div>
                              <div className="text-xs font-medium text-slate-800">
                                读卡提示音与震动
                              </div>
                              <div className="text-[10px] text-slate-400">
                                识读耳标成功时发出声振反馈
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={appSettings.soundAndVibrate}
                            onClick={() =>
                              setAppSettings((prev) => ({
                                ...prev,
                                soundAndVibrate: !prev.soundAndVibrate,
                              }))
                            }
                            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                              appSettings.soundAndVibrate ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                                appSettings.soundAndVibrate ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        {/* 自动加载档案 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-medium text-slate-800">
                              感应后自动加载档案
                            </div>
                            <div className="text-[10px] text-slate-400">
                              读取耳标后立即展示完整鹿只信息
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={appSettings.autoLoadOnScan}
                            onClick={() =>
                              setAppSettings((prev) => ({
                                ...prev,
                                autoLoadOnScan: !prev.autoLoadOnScan,
                              }))
                            }
                            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                              appSettings.autoLoadOnScan ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                                appSettings.autoLoadOnScan ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* 3. 数据同步、通知与通用设置 */}
                      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
                        <div className="px-3.5 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck className="w-3 h-3" />
                          <span>数据与通用设置</span>
                        </div>

                        {/* 云端自动同步 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-medium text-slate-800">
                              云端数据自动同步
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              上次同步：{appSettings.lastSyncTime.slice(5)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const now = formatNowTime();
                                setAppSettings((prev) => ({ ...prev, lastSyncTime: now }));
                                setSettingsNotice(`已完成云端档案同步（${now.slice(11)}）`);
                              }}
                              className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>同步</span>
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={appSettings.autoCloudSync}
                              onClick={() =>
                                setAppSettings((prev) => ({
                                  ...prev,
                                  autoCloudSync: !prev.autoCloudSync,
                                }))
                              }
                              className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                                appSettings.autoCloudSync ? 'bg-emerald-600' : 'bg-slate-300'
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                                  appSettings.autoCloudSync ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {/* 异常预警推送 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-medium text-slate-800">
                              异常预警消息推送
                            </div>
                            <div className="text-[10px] text-slate-400">
                              体温异常与越界告警实时弹窗提醒
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={appSettings.alarmPushAlert}
                            onClick={() =>
                              setAppSettings((prev) => ({
                                ...prev,
                                alarmPushAlert: !prev.alarmPushAlert,
                              }))
                            }
                            className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                              appSettings.alarmPushAlert ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                                appSettings.alarmPushAlert ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        {/* 界面字体大小 */}
                        <div className="px-3.5 py-2.5 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-medium text-slate-800">界面字体大小</div>
                            <div className="text-[10px] text-slate-400">适配户外强光作业阅读</div>
                          </div>
                          <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px]">
                            {(
                              [
                                { key: 'normal', label: '标准' },
                                { key: 'large', label: '大字' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  setAppSettings((prev) => ({ ...prev, fontSize: opt.key }))
                                }
                                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                                  appSettings.fontSize === opt.key
                                    ? 'bg-white text-emerald-700 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 清理本地缓存 */}
                        <button
                          type="button"
                          onClick={() => {
                            setAppSettings((prev) => ({ ...prev, cacheSizeMb: 0 }));
                            setSettingsNotice('本地离线缓存已清理完成');
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-2">
                            <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                            <span className="text-xs font-medium text-slate-800">清理本地缓存</span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                            {appSettings.cacheSizeMb.toFixed(1)} MB
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </span>
                        </button>

                        {/* 检查版本更新 */}
                        <button
                          type="button"
                          onClick={() =>
                            setSettingsNotice('当前已是最新版本 V2.6.0（Build 202612）')
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
                        >
                          <span className="text-xs font-medium text-slate-800">关于与版本更新</span>
                          <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                            V2.6.0
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          </span>
                        </button>
                      </div>

                      {/* 4. 退出登录按钮 */}
                      <button
                        type="button"
                        onClick={() => handlePdaLogout('已安全退出当前账号，请重新登录')}
                        className="w-full py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>退出登录</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 底部导航栏 */}
                <div className="bg-white border-t border-slate-200 px-4 py-2 flex justify-around items-center text-[10px] text-slate-500 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileTab('scan')}
                    className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                      mobileTab === 'scan' ? 'text-emerald-700 font-bold' : ''
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>PDA读卡</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('home')}
                    className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                      mobileTab === 'home' ? 'text-emerald-700 font-bold' : ''
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    <span>工作台</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('alarms')}
                    className={`flex flex-col items-center gap-0.5 relative cursor-pointer ${
                      mobileTab === 'alarms' ? 'text-rose-600 font-bold' : ''
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    {pendingAlarms.length > 0 && (
                      <span className="absolute -top-1 -right-2 w-3.5 h-3.5 bg-rose-500 text-white rounded-full text-[8px] flex items-center justify-center font-mono">
                        {pendingAlarms.length}
                      </span>
                    )}
                    <span>预警</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('settings')}
                    className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                      mobileTab === 'settings' ? 'text-emerald-700 font-bold' : ''
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                    <span>设置</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
