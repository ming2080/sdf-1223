import React, { useState, useMemo } from 'react';
import {
  DeviceInfo,
  HouseInfo,
  CameraPoint,
  QuadVideoConfig,
  QuadCorner,
  PassageTimeConfig,
  PassageReadRecord,
  BaseStationZone,
  SensorDataRecord,
} from '../../types/deer';
import { CAMERA_FEED_IMAGES } from '../../data/mockDeerData';
import { computePassageStats, timeToSeconds } from '../../utils/passageStats';
import {
  getEntityModelCoords,
  PickedModelCoordinate,
} from '../dashboard/DeerFarm3DScene';
import { ModelCoordinatePickerModal } from './ModelCoordinatePickerModal';
import { PassageTimeConfigManager } from './PassageTimeConfigManager';
import {
  Search,
  Radio,
  RefreshCw,
  Grid2x2,
  Monitor,
  Check,
  PlusCircle,
  Activity,
  Video,
  Plus,
  Pencil,
  Trash2,
  X,
  ScanLine,
  Download,
  Database,
  Layers,
  MapPin,
  Clock,
} from 'lucide-react';

export type DeviceManagerTabKey = 'base_station' | 'passage_reader' | 'env' | 'video';

interface IotDeviceManagerProps {
  activeTab: DeviceManagerTabKey;
  onChangeTab: (tab: DeviceManagerTabKey) => void;
  devices: DeviceInfo[];
  houses: HouseInfo[];
  cameras: CameraPoint[];
  quadConfig: QuadVideoConfig;
  passageConfig: PassageTimeConfig;
  passageLogs: PassageReadRecord[];
  baseStations: BaseStationZone[];
  sensorData: {
    env: SensorDataRecord[];
    video: SensorDataRecord[];
    other: SensorDataRecord[];
  };
  onSaveBaseStation: (station: BaseStationZone, isNew: boolean) => void;
  onDeleteBaseStation: (stationId: string) => void;
  onSaveDevice: (device: DeviceInfo, isNew: boolean) => void;
  onDeleteDevice: (deviceId: string) => void;
  onSaveCamera: (camera: CameraPoint, isNew: boolean) => void;
  onDeleteCamera: (cameraId: string) => void;
  onUpdateQuadConfig: (next: QuadVideoConfig) => void;
  onUpdatePassageConfig?: (next: PassageTimeConfig) => void;
  onSimulatePassageRead: (period: 'morning' | 'evening', duplicate?: boolean) => void;
  onGoToCockpit: () => void;
}

export const IotDeviceManager: React.FC<IotDeviceManagerProps> = ({
  activeTab,
  onChangeTab,
  devices,
  houses,
  cameras,
  quadConfig,
  passageConfig,
  passageLogs,
  baseStations,
  sensorData,
  onSaveBaseStation,
  onDeleteBaseStation,
  onSaveDevice,
  onDeleteDevice,
  onSaveCamera,
  onDeleteCamera,
  onUpdateQuadConfig,
  onUpdatePassageConfig,
  onSimulatePassageRead,
  onGoToCockpit,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [subViewByTab, setSubViewByTab] = useState<Record<DeviceManagerTabKey, 'devices' | 'data'>>({
    base_station: 'devices',
    passage_reader: 'devices',
    env: 'devices',
    video: 'devices',
  });
  const [passagePeriodFilter, setPassagePeriodFilter] = useState<'all' | 'morning' | 'evening'>('all');
  const [selectedCameraId, setSelectedCameraId] = useState<string>(cameras[0]?.id || '');
  const [configuringReader, setConfiguringReader] = useState<DeviceInfo | null>(null);

  // 4类设备各自独立的弹窗表单状态
  const [activeModal, setActiveModal] = useState<DeviceManagerTabKey | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // 1. 定位基站独立表单状态（核心业务字段：基站编码、基站名称、基站安装位置、设备状态、三维模型坐标）
  const [bsForm, setBsForm] = useState<BaseStationZone>({
    id: '',
    code: '',
    name: '',
    installLocation: '',
    modelX: undefined,
    modelY: undefined,
    modelZ: undefined,
    shortLabel: '',
    zoneType: 'house',
    houseId: undefined,
    x: 50,
    y: 46,
    perceivedCount: 0,
    statusColor: 'emerald',
    lastSyncHour: '10:00',
    sampleTagIds: [],
    status: 'online',
  });

  // 2. 通道识别器独立表单状态（与定位基站保持一致：设备编码、设备名称、安装位置、设备状态、三维模型坐标）
  const [readerForm, setReaderForm] = useState({
    id: '',
    code: '',
    name: '',
    installLocation: '',
    status: 'online' as 'online' | 'offline' | 'alert',
    modelX: undefined as number | undefined,
    modelY: undefined as number | undefined,
    modelZ: undefined as number | undefined,
    mapX: 46,
    mapY: 26,
    baseDevice: null as DeviceInfo | null,
  });

  // 3. 环境监控设备独立表单状态（设备 SN、设备名称、三维模型坐标）
  const [envForm, setEnvForm] = useState({
    id: '',
    code: '',
    name: '',
    modelX: undefined as number | undefined,
    modelY: undefined as number | undefined,
    modelZ: undefined as number | undefined,
    mapX: 45,
    mapY: 42,
    baseDevice: null as DeviceInfo | null,
  });

  // 4. 视频摄像头独立表单状态（设备编码、设备名称、IP地址、登录名、登录密码、API接口、输入流地址、输出流地址、播放地址、安装位置、三维模型坐标）
  const [camForm, setCamForm] = useState<CameraPoint>({
    id: '',
    code: '',
    name: '',
    zone: '',
    locationDesc: '',
    installLocation: '',
    x: 48,
    y: 38,
    modelX: undefined,
    modelY: undefined,
    modelZ: undefined,
    status: 'online',
    username: 'admin',
    password: '',
    apiUrl: '',
    streamUrl: '',
    outputStreamUrl: '',
    playUrl: '',
    snapshotImage: CAMERA_FEED_IMAGES.house1,
    fps: 30,
    resolution: '2560×1440',
    aiTag: '鹿群采食/行为AI识别',
    ip: '',
  });

  // 统一三维地图选点弹窗状态
  const [coordPickerTarget, setCoordPickerTarget] = useState<DeviceManagerTabKey | null>(null);
  const [coordError, setCoordError] = useState<string | null>(null);
  // 视频摄像头关联宫格显示配置弹窗状态
  const [quadModalCamera, setQuadModalCamera] = useState<CameraPoint | null>(null);

  const showSavedNotice = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(null), 2800);
  };

  // 按四类硬件分别归类数据
  const passageReaderDevices = useMemo(
    () =>
      devices.filter(
        (d) =>
          d.category === '其他设备' &&
          (d.id.startsWith('CHANNEL') || d.type.includes('通道') || d.name.includes('通道'))
      ),
    [devices]
  );

  const envDevices = useMemo(
    () => devices.filter((d) => d.category === '环境设备'),
    [devices]
  );

  const tabs: Array<{
    key: DeviceManagerTabKey;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    createLabel: string;
  }> = [
    {
      key: 'base_station',
      label: '定位基站',
      count: baseStations.length,
      icon: Radio,
      createLabel: '新增定位基站',
    },
    {
      key: 'passage_reader',
      label: '通道读卡器',
      count: passageReaderDevices.length,
      icon: ScanLine,
      createLabel: '新增通道读卡器',
    },
    {
      key: 'env',
      label: '环境监控设备',
      count: envDevices.length,
      icon: Activity,
      createLabel: '新增环境监控设备',
    },
    {
      key: 'video',
      label: '视频摄像头',
      count: cameras.length,
      icon: Video,
      createLabel: '新增视频摄像头',
    },
  ];

  const activeTabMeta = tabs.find((t) => t.key === activeTab) || tabs[0];

  const q = searchTerm.trim().toLowerCase();

  const filteredBaseStations = useMemo(
    () =>
      baseStations.filter(
        (bs) =>
          !q ||
          bs.code.toLowerCase().includes(q) ||
          bs.name.toLowerCase().includes(q) ||
          (bs.installLocation || bs.shortLabel || '').toLowerCase().includes(q)
      ),
    [baseStations, q]
  );

  const filteredReaders = useMemo(
    () =>
      passageReaderDevices.filter(
        (d) =>
          !q ||
          d.code.toLowerCase().includes(q) ||
          d.name.toLowerCase().includes(q) ||
          (d.installLocation || d.houseName || '').toLowerCase().includes(q)
      ),
    [passageReaderDevices, q]
  );

  const filteredEnvDevices = useMemo(
    () =>
      envDevices.filter(
        (d) =>
          !q ||
          d.code.toLowerCase().includes(q) ||
          d.name.toLowerCase().includes(q)
      ),
    [envDevices, q]
  );

  const filteredCameras = useMemo(
    () =>
      cameras.filter(
        (c) =>
          !q ||
          c.code.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.ip.toLowerCase().includes(q) ||
          (c.installLocation || c.locationDesc || c.zone || '').toLowerCase().includes(q)
      ),
    [cameras, q]
  );

  const currentFilteredCount =
    activeTab === 'base_station'
      ? filteredBaseStations.length
      : activeTab === 'passage_reader'
      ? filteredReaders.length
      : activeTab === 'env'
      ? filteredEnvDevices.length
      : filteredCameras.length;

  const passageStats = useMemo(
    () => computePassageStats(passageLogs, passageConfig),
    [passageLogs, passageConfig]
  );

  const currentSubView = activeTab === 'base_station' ? 'devices' : subViewByTab[activeTab];
  const setCurrentSubView = (view: 'devices' | 'data') => {
    setSubViewByTab((prev) => ({ ...prev, [activeTab]: view }));
    setSearchTerm('');
  };

  // 环境监测时序数据检索
  const filteredEnvSensorData = useMemo(() => {
    const list = sensorData.env || [];
    if (!q) return list;
    return list.filter(
      (item) =>
        item.houseName.toLowerCase().includes(q) ||
        item.deviceCode.toLowerCase().includes(q) ||
        item.deviceName.toLowerCase().includes(q) ||
        item.baseName.toLowerCase().includes(q)
    );
  }, [sensorData.env, q]);

  // 通道读卡流水打标（归属上午/傍晚/非统计时段 + 是否为去重重复记录）
  const annotatedPassageLogs = useMemo(() => {
    const amStart = timeToSeconds(passageConfig.morningStart);
    const amEnd = timeToSeconds(passageConfig.morningEnd) + 59;
    const pmStart = timeToSeconds(passageConfig.eveningStart);
    const pmEnd = timeToSeconds(passageConfig.eveningEnd) + 59;

    const seenMorning = new Set<string>();
    const seenEvening = new Set<string>();

    const chronological = [...passageLogs].sort((a, b) => a.readTime.localeCompare(b.readTime));
    const result = chronological.map((log) => {
      const sec = timeToSeconds(log.readTime);
      let period: 'morning' | 'evening' | 'outside' = 'outside';
      let isDuplicate = false;

      if (sec >= amStart && sec <= amEnd) {
        period = 'morning';
        if (seenMorning.has(log.earTagId)) isDuplicate = true;
        else seenMorning.add(log.earTagId);
      } else if (sec >= pmStart && sec <= pmEnd) {
        period = 'evening';
        if (seenEvening.has(log.earTagId)) isDuplicate = true;
        else seenEvening.add(log.earTagId);
      }
      return { ...log, period, isDuplicate };
    });

    return result.reverse().filter((r) => {
      const matchPeriod = passagePeriodFilter === 'all' ? true : r.period === passagePeriodFilter;
      const matchSearch =
        !q ||
        r.earTagId.toLowerCase().includes(q) ||
        r.deerName.toLowerCase().includes(q);
      return matchPeriod && matchSearch;
    });
  }, [passageLogs, passageConfig, passagePeriodFilter, q]);

  const selectedCamera = useMemo(
    () => cameras.find((c) => c.id === selectedCameraId) || cameras[0],
    [cameras, selectedCameraId]
  );

  const exportCsvFile = (filename: string, header: string, rows: string[]) => {
    const blob = new Blob([`\uFEFF${header}\n${rows.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  // ==================== 四宫格与通道时段操作 ====================
  const handleQuadSlotChange = (slotIdx: 0 | 1 | 2 | 3, camId: string) => {
    const nextIds: [string, string, string, string] = [...quadConfig.cameraIds];
    nextIds[slotIdx] = camId;
    onUpdateQuadConfig({ ...quadConfig, cameraIds: nextIds });
    showSavedNotice(`已更新大屏四宫格「画面 ${slotIdx + 1}」为 ${camId}`);
  };

  const handleCornerSelect = (corner: QuadCorner) => {
    onUpdateQuadConfig({ ...quadConfig, corner });
    showSavedNotice('已更新四宫格在驾驶舱大屏的停靠角落');
  };

  // ==================== 打开各自独立的新增/编辑表单 ====================
  const openCreateModal = () => {
    setIsEditing(false);
    setCoordError(null);
    if (activeTab === 'base_station') {
      const nextNum = String(baseStations.length + 1).padStart(2, '0');
      setBsForm({
        id: `BS-M${nextNum}-${Date.now().toString().slice(-4)}`,
        code: `HOST-4G-BT52-${nextNum}`,
        name: `定位基站#${nextNum}`,
        installLocation: '',
        modelX: undefined,
        modelY: undefined,
        modelZ: undefined,
        shortLabel: '',
        zoneType: 'mountain',
        houseId: undefined,
        x: 50,
        y: 46,
        perceivedCount: 0,
        statusColor: 'emerald',
        lastSyncHour: '10:00',
        sampleTagIds: [],
        status: 'online',
      });
    } else if (activeTab === 'passage_reader') {
      const nextNum = String(passageReaderDevices.length + 1).padStart(2, '0');
      setReaderForm({
        id: `CHANNEL-${Date.now()}`,
        code: `RFID-PASS-${nextNum}CH`,
        name: `通道识别器#${nextNum}`,
        installLocation: '',
        status: 'online',
        modelX: undefined,
        modelY: undefined,
        modelZ: undefined,
        mapX: 46,
        mapY: 26,
        baseDevice: null,
      });
    } else if (activeTab === 'env') {
      const nextNum = String(envDevices.length + 1).padStart(2, '0');
      setEnvForm({
        id: `ENV-${Date.now()}`,
        code: `ENV-BOX-${nextNum}`,
        name: `${nextNum}号环境监控设备`,
        modelX: undefined,
        modelY: undefined,
        modelZ: undefined,
        mapX: 45,
        mapY: 42,
        baseDevice: null,
      });
    } else {
      const nextNum = String(cameras.length + 1).padStart(2, '0');
      const nextIp = `192.168.20.${101 + cameras.length}`;
      setCamForm({
        id: `CAM-${nextNum}`,
        code: `IPC-AI-4K-0${nextNum}`,
        name: `视频摄像头#${nextNum}`,
        zone: '',
        locationDesc: '',
        installLocation: '',
        x: 48,
        y: 36,
        modelX: undefined,
        modelY: undefined,
        modelZ: undefined,
        status: 'online',
        username: 'admin',
        password: '',
        apiUrl: `http://${nextIp}/ISAPI/System/deviceInfo`,
        streamUrl: `rtsp://${nextIp}/live/cam_${nextNum}.h265`,
        outputStreamUrl: `rtmp://192.168.20.10:1935/live/cam_${nextNum}`,
        playUrl: `https://stream.tingchun.cn/hls/cam_${nextNum}.m3u8`,
        snapshotImage: CAMERA_FEED_IMAGES.house1,
        fps: 30,
        resolution: '2560×1440',
        aiTag: '鹿群采食/活动行为AI识别',
        ip: nextIp,
      });
    }
    setActiveModal(activeTab);
  };

  const openEditBaseStation = (bs: BaseStationZone) => {
    setIsEditing(true);
    setCoordError(null);
    const coords = getEntityModelCoords(bs);
    setBsForm({
      ...bs,
      installLocation: bs.installLocation || bs.shortLabel || '',
      modelX: coords.x,
      modelY: coords.y,
      modelZ: coords.z,
      status: bs.status || 'online',
    });
    setActiveModal('base_station');
  };

  const openEditReader = (dev: DeviceInfo) => {
    setIsEditing(true);
    setCoordError(null);
    const coords = getEntityModelCoords(dev);
    setReaderForm({
      id: dev.id,
      code: dev.code,
      name: dev.name,
      installLocation: dev.installLocation || dev.houseName || '',
      status: dev.status,
      modelX: coords.x,
      modelY: coords.y,
      modelZ: coords.z,
      mapX: dev.mapX ?? 46,
      mapY: dev.mapY ?? 26,
      baseDevice: dev,
    });
    setActiveModal('passage_reader');
  };

  const openEditEnv = (dev: DeviceInfo) => {
    setIsEditing(true);
    setCoordError(null);
    const coords = getEntityModelCoords(dev);
    setEnvForm({
      id: dev.id,
      code: dev.code,
      name: dev.name,
      modelX: coords.x,
      modelY: coords.y,
      modelZ: coords.z,
      mapX: dev.mapX ?? 45,
      mapY: dev.mapY ?? 42,
      baseDevice: dev,
    });
    setActiveModal('env');
  };

  const openEditCamera = (cam: CameraPoint) => {
    setIsEditing(true);
    setCoordError(null);
    const coords = getEntityModelCoords(cam);
    setCamForm({
      ...cam,
      installLocation: cam.installLocation || cam.locationDesc || cam.zone || '',
      username: cam.username || 'admin',
      password: cam.password || '',
      apiUrl: cam.apiUrl || `http://${cam.ip}/ISAPI/System/deviceInfo`,
      outputStreamUrl: cam.outputStreamUrl || '',
      playUrl: cam.playUrl || '',
      modelX: coords.x,
      modelY: coords.y,
      modelZ: coords.z,
    });
    setActiveModal('video');
  };

  // ==================== 统一三维坐标拾取确认 ====================
  const handleConfirmPickedCoord = (coord: PickedModelCoordinate) => {
    if (coordPickerTarget === 'base_station') {
      setBsForm((prev) => ({
        ...prev,
        modelX: coord.x,
        modelY: coord.y,
        modelZ: coord.z,
        x: coord.mapX,
        y: coord.mapY,
      }));
    } else if (coordPickerTarget === 'passage_reader') {
      setReaderForm((prev) => ({
        ...prev,
        modelX: coord.x,
        modelY: coord.y,
        modelZ: coord.z,
        mapX: coord.mapX,
        mapY: coord.mapY,
      }));
    } else if (coordPickerTarget === 'env') {
      setEnvForm((prev) => ({
        ...prev,
        modelX: coord.x,
        modelY: coord.y,
        modelZ: coord.z,
        mapX: coord.mapX,
        mapY: coord.mapY,
      }));
    } else if (coordPickerTarget === 'video') {
      setCamForm((prev) => ({
        ...prev,
        modelX: coord.x,
        modelY: coord.y,
        modelZ: coord.z,
        x: coord.mapX,
        y: coord.mapY,
      }));
    }
    setCoordError(null);
    setCoordPickerTarget(null);
  };

  const activePickerInitialCoord: PickedModelCoordinate | null = (() => {
    if (coordPickerTarget === 'base_station') {
      return typeof bsForm.modelX === 'number' &&
        typeof bsForm.modelY === 'number' &&
        typeof bsForm.modelZ === 'number'
        ? { x: bsForm.modelX, y: bsForm.modelY, z: bsForm.modelZ, mapX: bsForm.x, mapY: bsForm.y }
        : null;
    }
    if (coordPickerTarget === 'passage_reader') {
      return typeof readerForm.modelX === 'number' &&
        typeof readerForm.modelY === 'number' &&
        typeof readerForm.modelZ === 'number'
        ? {
            x: readerForm.modelX,
            y: readerForm.modelY,
            z: readerForm.modelZ,
            mapX: readerForm.mapX,
            mapY: readerForm.mapY,
          }
        : null;
    }
    if (coordPickerTarget === 'env') {
      return typeof envForm.modelX === 'number' &&
        typeof envForm.modelY === 'number' &&
        typeof envForm.modelZ === 'number'
        ? {
            x: envForm.modelX,
            y: envForm.modelY,
            z: envForm.modelZ,
            mapX: envForm.mapX,
            mapY: envForm.mapY,
          }
        : null;
    }
    if (coordPickerTarget === 'video') {
      return typeof camForm.modelX === 'number' &&
        typeof camForm.modelY === 'number' &&
        typeof camForm.modelZ === 'number'
        ? {
            x: camForm.modelX,
            y: camForm.modelY,
            z: camForm.modelZ,
            mapX: camForm.x,
            mapY: camForm.y,
          }
        : null;
    }
    return null;
  })();

  const activePickerLabel =
    coordPickerTarget === 'base_station'
      ? bsForm.name || bsForm.code
      : coordPickerTarget === 'passage_reader'
      ? readerForm.name || readerForm.code
      : coordPickerTarget === 'env'
      ? envForm.name || envForm.code
      : coordPickerTarget === 'video'
      ? camForm.name || camForm.code
      : '';

  // ==================== 4类设备独立提交处理 ====================
  const handleSubmitBaseStation = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = bsForm.code.trim();
    const trimmedName = bsForm.name.trim();
    const trimmedLocation = (bsForm.installLocation || '').trim();
    if (!trimmedCode || !trimmedName || !trimmedLocation) return;
    if (
      typeof bsForm.modelX !== 'number' ||
      typeof bsForm.modelY !== 'number' ||
      typeof bsForm.modelZ !== 'number'
    ) {
      setCoordError('请先点击地图选择设备在三维模型上的安装坐标');
      return;
    }
    const matchedHouse = houses.find((h) => h.name === trimmedLocation);
    onSaveBaseStation(
      {
        ...bsForm,
        code: trimmedCode,
        name: trimmedName,
        installLocation: trimmedLocation,
        shortLabel: trimmedLocation.slice(0, 8),
        zoneType: matchedHouse ? 'house' : bsForm.zoneType || 'mountain',
        houseId: matchedHouse ? matchedHouse.id : bsForm.houseId,
        status: bsForm.status || 'online',
      },
      !isEditing
    );
    setActiveModal(null);
    setCoordError(null);
    showSavedNotice(
      isEditing
        ? `已更新定位基站「${trimmedCode}」信息并同步大屏三维坐标`
        : `已新增定位基站「${trimmedCode}」并部署至大屏三维模型`
    );
  };

  const handleSubmitReader = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = readerForm.code.trim();
    const trimmedName = readerForm.name.trim();
    const trimmedLocation = readerForm.installLocation.trim();
    if (!trimmedCode || !trimmedName || !trimmedLocation) return;
    if (
      typeof readerForm.modelX !== 'number' ||
      typeof readerForm.modelY !== 'number' ||
      typeof readerForm.modelZ !== 'number'
    ) {
      setCoordError('请先点击地图选择设备在三维模型上的安装坐标');
      return;
    }
    const prev = readerForm.baseDevice;
    const payload: DeviceInfo = {
      ...(prev || {
        category: '其他设备' as const,
        baseName: '南平庭春鹿业',
        type: '通道识别读卡器',
        model: 'UHF-Reader-33dBm',
        signalStrength: -38,
        firmwareVersion: 'v5.2.0',
        lastActive: '实时去重统计中',
      }),
      id: readerForm.id,
      code: trimmedCode,
      name: trimmedName,
      category: '其他设备',
      houseName: trimmedLocation,
      installLocation: trimmedLocation,
      status: readerForm.status,
      modelX: readerForm.modelX,
      modelY: readerForm.modelY,
      modelZ: readerForm.modelZ,
      mapX: readerForm.mapX,
      mapY: readerForm.mapY,
    };
    onSaveDevice(payload, !isEditing);
    setActiveModal(null);
    setCoordError(null);
    showSavedNotice(
      isEditing
        ? `已更新通道识别器「${payload.code}」信息并同步三维坐标`
        : `已新增通道识别器「${payload.code}」`
    );
  };

  const handleSubmitEnv = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = envForm.code.trim();
    const trimmedName = envForm.name.trim();
    if (!trimmedCode || !trimmedName) return;
    if (
      typeof envForm.modelX !== 'number' ||
      typeof envForm.modelY !== 'number' ||
      typeof envForm.modelZ !== 'number'
    ) {
      setCoordError('请先点击地图选择设备在三维模型上的安装坐标');
      return;
    }
    const prev = envForm.baseDevice;
    const payload: DeviceInfo = {
      ...(prev || {
        category: '环境设备' as const,
        baseName: '南平庭春鹿业',
        houseName: houses[0]?.name || '1号特级种公鹿舍',
        type: '多参数气体温湿度箱',
        model: 'ENV-ST-8PRO',
        status: 'online' as const,
        battery: 100,
        signalStrength: -50,
        firmwareVersion: 'v2.4.1',
        lastActive: '刚刚',
      }),
      id: envForm.id,
      code: trimmedCode,
      name: trimmedName,
      category: '环境设备',
      modelX: envForm.modelX,
      modelY: envForm.modelY,
      modelZ: envForm.modelZ,
      mapX: envForm.mapX,
      mapY: envForm.mapY,
    };
    onSaveDevice(payload, !isEditing);
    setActiveModal(null);
    setCoordError(null);
    showSavedNotice(
      isEditing
        ? `已更新环境监控设备「${payload.code}」信息并同步三维坐标`
        : `已新增环境监控设备「${payload.code}」`
    );
  };

  const handleSubmitCamera = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = camForm.code.trim();
    const trimmedName = camForm.name.trim();
    const trimmedIp = camForm.ip.trim();
    const trimmedLocation = (camForm.installLocation || '').trim();
    if (!trimmedCode || !trimmedName || !trimmedIp || !trimmedLocation) return;
    if (
      typeof camForm.modelX !== 'number' ||
      typeof camForm.modelY !== 'number' ||
      typeof camForm.modelZ !== 'number'
    ) {
      setCoordError('请先点击地图选择设备在三维模型上的安装坐标');
      return;
    }
    onSaveCamera(
      {
        ...camForm,
        id: camForm.id.trim() || `CAM-${String(cameras.length + 1).padStart(2, '0')}`,
        code: trimmedCode,
        name: trimmedName,
        ip: trimmedIp,
        username: (camForm.username || '').trim(),
        password: camForm.password || '',
        apiUrl: (camForm.apiUrl || '').trim(),
        streamUrl: camForm.streamUrl.trim(),
        outputStreamUrl: (camForm.outputStreamUrl || '').trim(),
        playUrl: (camForm.playUrl || '').trim(),
        installLocation: trimmedLocation,
        locationDesc: trimmedLocation,
        zone: camForm.zone || trimmedLocation,
      },
      !isEditing
    );
    setActiveModal(null);
    setCoordError(null);
    showSavedNotice(
      isEditing
        ? `已更新视频摄像头「${trimmedCode}」信息并同步大屏三维坐标`
        : `已新增视频摄像头「${trimmedCode}」并部署至大屏三维模型`
    );
  };

  const renderModelCoordField = (
    target: DeviceManagerTabKey,
    modelX?: number,
    modelY?: number,
    modelZ?: number
  ) => {
    const hasCoords =
      typeof modelX === 'number' && typeof modelY === 'number' && typeof modelZ === 'number';
    return (
      <div className="sm:col-span-2">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-slate-700 font-semibold">三维模型安装坐标 (X, Y, Z) *</label>
          <button
            type="button"
            onClick={() => setCoordPickerTarget(target)}
            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-700" />
            <span>{hasCoords ? '点击地图更新坐标' : '点击地图添加坐标'}</span>
          </button>
        </div>

        {hasCoords ? (
          <div className="grid grid-cols-3 gap-2.5 bg-[#f6faf7] border border-[#d6e4db] rounded-xl p-3 font-mono tabular-nums">
            <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[10px] font-sans text-slate-400">X 坐标</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{modelX.toFixed(1)}</div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[10px] font-sans text-slate-400">Y 坐标 (高程)</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{modelY.toFixed(1)}</div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
              <div className="text-[10px] font-sans text-slate-400">Z 坐标</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{modelZ.toFixed(1)}</div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCoordPickerTarget(target)}
            className="w-full py-4 px-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 text-emerald-800 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span className="font-medium">尚未设置三维模型坐标，点击打开三维地图选取安装点位</span>
          </button>
        )}

        {coordError && <p className="text-[11px] text-rose-600 font-medium mt-1.5">{coordError}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ===================== 顶部四类设备分类标签切换栏 ===================== */}
      <div className="bg-white rounded-xl border border-[#d6e4db] shadow-xs overflow-hidden">
        <div className="px-5 pt-4 pb-3.5 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">物联设备与监测数据融合管理</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              按硬件类型统一管理定位基站、通道读卡器（含通道去重数据）、环境监控设备（含环境监测数据）与视频摄像头（含视频监控流）。
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              onClick={() =>
                showSavedNotice(
                  `已完成当前分类（${activeTabMeta.label} · ${activeTabMeta.count} 台）心跳状态巡检`
                )
              }
              className="px-3 py-1.5 bg-[#f6faf7] hover:bg-[#ebf3ee] text-slate-700 rounded-lg flex items-center gap-1.5 border border-[#d6e4db] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-700" />
              <span>心跳自检</span>
            </button>
            <button
              onClick={onGoToCockpit}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>前往大屏查看</span>
            </button>
          </div>
        </div>

        {/* 4个设备分类标签页（严格仅保留：定位基站 / 通道读卡器 / 环境监控设备 / 视频摄像头） */}
        <div className="px-5 py-2.5 bg-[#f6faf7] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => {
                    onChangeTab(tab.key);
                    setSearchTerm('');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-[#dce8e0] hover:text-slate-900 hover:border-emerald-400'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-100' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isActive ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* 二级视图切换：设备台账与配置 vs 实时监测数据 */}
          {activeTab !== 'base_station' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-[#d6e4db] shrink-0">
              <button
                onClick={() => setCurrentSubView('devices')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  currentSubView === 'devices'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>设备台账管理</span>
              </button>
              <button
                onClick={() => setCurrentSubView('data')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  currentSubView === 'data'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'passage_reader'
                    ? '通道去重数据'
                    : activeTab === 'env'
                    ? '环境监测数据'
                    : '视频监控数据'}
                </span>
                <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                  (
                  {activeTab === 'passage_reader'
                    ? passageLogs.length
                    : activeTab === 'env'
                    ? sensorData.env.length
                    : cameras.length}
                  )
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 操作反馈横幅 */}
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

      {/* ===================== 合并视图 A：通道去重数据（归属通道读卡器） ===================== */}
      {activeTab === 'passage_reader' && currentSubView === 'data' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-[#d6e4db] p-4 shadow-xs">
              <div className="text-xs text-slate-500">上午外出（去重后）</div>
              <div className="text-2xl font-bold font-mono text-cyan-700 tabular-nums mt-1">
                {passageStats.morningUniqueCount} 头
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                时段 {passageConfig.morningStart}-{passageConfig.morningEnd} · 原始 {passageStats.morningRawCount}次
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#d6e4db] p-4 shadow-xs">
              <div className="text-xs text-slate-500">傍晚回栏（去重后）</div>
              <div className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
                {passageStats.eveningUniqueCount} 头
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                时段 {passageConfig.eveningStart}-{passageConfig.eveningEnd} · 原始 {passageStats.eveningRawCount}次
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#d6e4db] p-4 shadow-xs">
              <div className="text-xs text-slate-500">鹿舍定位基站整点感知</div>
              <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-1">
                {baseStations
                  .filter((b) => b.zoneType === 'house')
                  .reduce((s, b) => s + b.perceivedCount, 0)}{' '}
                头
              </div>
              <div className="text-[11px] text-slate-400 mt-1">4栋鹿舍独立基站每小时上报</div>
            </div>
            <div className="bg-white rounded-xl border border-[#d6e4db] p-4 shadow-xs">
              <div className="text-xs text-slate-500">后山外围基站整点感知</div>
              <div className="text-2xl font-bold font-mono text-amber-700 tabular-nums mt-1">
                {baseStations
                  .filter((b) => b.zoneType === 'mountain')
                  .reduce((s, b) => s + b.perceivedCount, 0)}{' '}
                头
              </div>
              <div className="text-[11px] text-slate-400 mt-1">后山环山基站每小时上报</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#d6e4db] overflow-hidden shadow-xs">
            <div className="p-3.5 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="搜索耳标编号 / 关联鹿只..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="bg-[#f6faf7] border border-[#d6e4db] text-xs text-slate-800 pl-9 pr-3 py-1.5 rounded-lg w-64 focus:border-emerald-600 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  {(
                    [
                      { key: 'all', label: '全部流水' },
                      { key: 'morning', label: `上午外出 (${passageConfig.morningStart}-${passageConfig.morningEnd})` },
                      { key: 'evening', label: `傍晚回栏 (${passageConfig.eveningStart}-${passageConfig.eveningEnd})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      onClick={() => setPassagePeriodFilter(t.key)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        passagePeriodFilter === t.key
                          ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => {
                    onSimulatePassageRead('evening', false);
                    showSavedNotice('模拟新鹿只于傍晚时段回栏过门：去重回栏数 +1');
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 font-medium cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>模拟傍晚过门读卡</span>
                </button>
                <button
                  onClick={() =>
                    exportCsvFile(
                      'tingchun_passage_dedup.csv',
                      '读卡日期,读卡时间,耳标编号,关联鹿只,归属时段,去重判定,天线端口,信号(dBm)',
                      annotatedPassageLogs.map(
                        (r) =>
                          `${r.date},${r.readTime},${r.earTagId},${r.deerName},${
                            r.period === 'morning'
                              ? '上午外出时段'
                              : r.period === 'evening'
                              ? '傍晚回栏时段'
                              : '非统计时段'
                          },${
                            r.period === 'outside'
                              ? '不计入'
                              : r.isDuplicate
                              ? '重复已去重'
                              : '首次有效计入'
                          },ANT-${r.antennaPort},${r.rssi}`
                      )
                    )
                  }
                  className="px-3 py-1.5 bg-[#f6faf7] hover:bg-[#ebf3ee] text-slate-700 rounded-lg flex items-center gap-1.5 border border-[#d6e4db] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>导出通道去重CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">读卡时间</th>
                    <th className="px-4 py-3 whitespace-nowrap">耳标编号</th>
                    <th className="px-4 py-3 whitespace-nowrap">关联鹿只</th>
                    <th className="px-4 py-3 whitespace-nowrap">归属时段</th>
                    <th className="px-4 py-3 whitespace-nowrap">去重判定结果</th>
                    <th className="px-4 py-3 whitespace-nowrap">天线端口</th>
                    <th className="px-4 py-3 whitespace-nowrap">信号强度</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {annotatedPassageLogs.slice(0, 80).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                        {row.date} {row.readTime}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-blue-700 whitespace-nowrap">{row.earTagId}</td>
                      <td className="px-4 py-2.5 font-sans text-slate-900 whitespace-nowrap">{row.deerName}</td>
                      <td className="px-4 py-2.5 font-sans whitespace-nowrap">
                        {row.period === 'morning' ? (
                          <span className="text-cyan-700 font-medium">上午外出时段</span>
                        ) : row.period === 'evening' ? (
                          <span className="text-emerald-700 font-medium">傍晚回栏时段</span>
                        ) : (
                          <span className="text-slate-400">非统计时段</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-sans whitespace-nowrap">
                        {row.period === 'outside' ? (
                          <span className="text-slate-400">不计入外出/回栏</span>
                        ) : row.isDuplicate ? (
                          <span className="text-amber-700">同时间段重复读卡 · 已去重忽略</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">首次有效读卡 · 已计入</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">ANT-{row.antennaPort}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{row.rssi} dBm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 合并视图 B：环境监测数据（归属环境监控设备） ===================== */}
      {activeTab === 'env' && currentSubView === 'data' && (
        <div className="bg-white rounded-xl border border-[#d6e4db] overflow-hidden shadow-xs">
          <div className="p-3.5 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="搜索圈舍名称 / 环境传感器编号..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#f6faf7] border border-[#d6e4db] text-xs text-slate-800 pl-9 pr-3 py-1.5 rounded-lg w-72 focus:border-emerald-600 focus:bg-white focus:outline-none transition-colors"
                />
              </div>
              <span className="text-xs text-slate-500">
                实时采集记录:{' '}
                <strong className="text-emerald-700 font-mono font-bold tabular-nums">
                  {filteredEnvSensorData.length}
                </strong>{' '}
                条
              </span>
            </div>

            <button
              onClick={() =>
                exportCsvFile(
                  'tingchun_env_telemetry.csv',
                  '序号,基地名称,圈舍名称,设备编号,温度(℃),湿度(%),氨气(ppm),氮气(%),硫化氢(ppm),二氧化碳(ppm),采集时间',
                  filteredEnvSensorData.map(
                    (r) =>
                      `${r.seq},${r.baseName},${r.houseName},${r.deviceCode},${r.temp ?? ''},${r.humidity ?? ''},${r.nh3 ?? ''},${r.n2 ?? ''},${r.h2s ?? ''},${r.co2 ?? ''},${r.timestamp}`
                  )
                )
              }
              className="px-3 py-1.5 bg-[#f6faf7] hover:bg-[#ebf3ee] text-slate-700 rounded-lg text-xs flex items-center gap-1.5 border border-[#d6e4db] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>导出环境监测CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">序号</th>
                  <th className="px-4 py-3 whitespace-nowrap">基地名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">圈舍名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备编号</th>
                  <th className="px-4 py-3 whitespace-nowrap">温度 (℃)</th>
                  <th className="px-4 py-3 whitespace-nowrap">湿度 (%)</th>
                  <th className="px-4 py-3 whitespace-nowrap">氨气 (ppm)</th>
                  <th className="px-4 py-3 whitespace-nowrap">氮气 (%)</th>
                  <th className="px-4 py-3 whitespace-nowrap">硫化氢 (ppm)</th>
                  <th className="px-4 py-3 whitespace-nowrap">二氧化碳 (ppm)</th>
                  <th className="px-4 py-3 whitespace-nowrap">采集时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {filteredEnvSensorData.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-400 font-sans">{row.seq}</td>
                    <td className="px-4 py-3 font-sans text-slate-600">{row.baseName}</td>
                    <td className="px-4 py-3 font-sans font-medium text-slate-900">{row.houseName}</td>
                    <td className="px-4 py-3 font-bold text-blue-700">{row.deviceCode}</td>
                    <td className="px-4 py-3 text-emerald-700 font-bold">{row.temp} ℃</td>
                    <td className="px-4 py-3 text-blue-700">{row.humidity} %</td>
                    <td className="px-4 py-3">
                      <span className={`font-bold ${(row.nh3 || 0) > 15 ? 'text-rose-600' : 'text-slate-800'}`}>
                        {row.nh3}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-bold ${(row.n2 || 0) > 80 ? 'text-rose-600' : 'text-slate-600'}`}>
                        {row.n2 ?? '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.h2s}</td>
                    <td className="px-4 py-3 text-slate-600">{row.co2}</td>
                    <td className="px-4 py-3 text-slate-400">{row.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 合并视图 C：视频监控数据（归属视频摄像头） ===================== */}
      {activeTab === 'video' && currentSubView === 'data' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-xl border border-[#d6e4db] flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center space-x-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="搜索点位ID / 摄像机名称 / 安装区域..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#f6faf7] border border-[#d6e4db] text-xs text-slate-800 pl-9 pr-3 py-1.5 rounded-lg w-72 focus:border-emerald-600 focus:bg-white focus:outline-none transition-colors"
                />
              </div>
              <span className="text-xs text-slate-500">
                在线监控流:{' '}
                <strong className="text-emerald-700 font-mono font-bold tabular-nums">
                  {filteredCameras.length}
                </strong>{' '}
                路
              </span>
            </div>

            <button
              onClick={() =>
                exportCsvFile(
                  'tingchun_video_streams.csv',
                  '点位ID,设备编号,安装区域,摄像机名称,AI识别任务,IP地址,分辨率,帧率,流媒体地址',
                  filteredCameras.map(
                    (c) =>
                      `${c.id},${c.code},${c.zone},${c.name},${c.aiTag},${c.ip},${c.resolution},${c.fps}fps,${c.streamUrl}`
                  )
                )
              }
              className="px-3 py-1.5 bg-[#f6faf7] hover:bg-[#ebf3ee] text-slate-700 rounded-lg text-xs flex items-center gap-1.5 border border-[#d6e4db] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>导出视频流清单CSV</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#d6e4db] overflow-hidden shadow-xs">
              <div className="p-3 border-b border-slate-100 flex justify-between items-center text-xs">
                <span className="font-bold text-slate-800">
                  全场网络摄像机视频流清单 ({filteredCameras.length}路)
                </span>
                <span className="text-[11px] text-emerald-700">点击任意行在右侧播放实时画面</span>
              </div>
              <div className="overflow-x-auto max-h-[460px]">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5 whitespace-nowrap">点位ID</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">安装区域</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">摄像机名称</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">AI任务</th>
                      <th className="px-3 py-2.5 whitespace-nowrap">视频流地址</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {filteredCameras.map((cam) => (
                      <tr
                        key={cam.id}
                        onClick={() => setSelectedCameraId(cam.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedCamera?.id === cam.id ? 'bg-emerald-50/90 font-medium' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2.5 text-indigo-700 font-bold">{cam.id}</td>
                        <td className="px-3 py-2.5 font-sans text-slate-900">{cam.zone}</td>
                        <td className="px-3 py-2.5 font-sans">{cam.name}</td>
                        <td className="px-3 py-2.5 font-sans text-[11px] text-slate-500">{cam.aiTag}</td>
                        <td className="px-3 py-2.5 text-blue-600 truncate max-w-[160px]" title={cam.streamUrl}>
                          {cam.streamUrl}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedCamera && (
              <div className="lg:col-span-5 bg-white rounded-xl border border-[#d6e4db] p-3.5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center pb-2.5 mb-2.5 border-b border-slate-100 text-xs">
                    <div className="flex items-center space-x-2 min-w-0">
                      <Video className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-bold text-slate-900 truncate">{selectedCamera.name}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {selectedCamera.resolution} @{selectedCamera.fps}fps
                    </span>
                  </div>

                  <div className="relative aspect-video w-full bg-slate-900 rounded-lg overflow-hidden">
                    <img
                      src={selectedCamera.snapshotImage}
                      alt={selectedCamera.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 top-0 px-3 py-2 bg-gradient-to-b from-black/80 to-transparent flex justify-between text-[11px] font-mono text-white">
                      <span>
                        {selectedCamera.id} · {selectedCamera.zone}
                      </span>
                      <span>H.265 LIVE</span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-black/80 to-transparent text-[11px] text-slate-200">
                      {selectedCamera.locationDesc} · {selectedCamera.aiTag}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between items-center font-mono">
                  <span>IP: {selectedCamera.ip}</span>
                  <span className="text-emerald-700 font-sans font-medium">流媒体状态正常</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== 检索工具栏 + 当前分类设备台账 ===================== */}
      {currentSubView === 'devices' && (
      <div className="bg-white rounded-xl border border-[#d6e4db] overflow-hidden shadow-xs">
        <div className="p-3.5 border-b border-[#e8f1eb] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={`搜索${activeTabMeta.label}编号 / 名称 / 部署区域...`}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-[#f6faf7] border border-[#d6e4db] text-xs text-slate-800 pl-9 pr-3 py-1.5 rounded-lg w-72 focus:border-emerald-600 focus:bg-white focus:outline-none transition-colors"
              />
            </div>
            <span className="text-xs text-slate-500">
              当前分类共{' '}
              <strong className="text-emerald-700 font-mono font-bold tabular-nums">
                {currentFilteredCount}
              </strong>{' '}
              台
            </span>
          </div>

          <button
            onClick={openCreateModal}
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{activeTabMeta.createLabel}</span>
          </button>
        </div>

        {/* 1. 定位基站台账（每列仅展示单一业务信息） */}
        {activeTab === 'base_station' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">基站编码</th>
                  <th className="px-4 py-3 whitespace-nowrap">基站名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">基站安装位置</th>
                  <th className="px-4 py-3 whitespace-nowrap">三维模型坐标 (X, Y, Z)</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备状态</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filteredBaseStations.map((bs) => {
                  const coords = getEntityModelCoords(bs);
                  const status = bs.status || 'online';
                  return (
                    <tr key={bs.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-blue-700 whitespace-nowrap">{bs.code}</td>
                      <td className="px-4 py-3 font-sans text-slate-900 font-medium whitespace-nowrap">
                        {bs.name}
                      </td>
                      <td className="px-4 py-3 font-sans text-slate-700 whitespace-nowrap">
                        {bs.installLocation || bs.shortLabel || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        X: {coords.x.toFixed(1)}, Y: {coords.y.toFixed(1)}, Z: {coords.z.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 font-sans whitespace-nowrap">
                        <span
                          className={
                            status === 'online'
                              ? 'text-emerald-700 font-medium'
                              : status === 'alert'
                              ? 'text-amber-700 font-medium'
                              : 'text-rose-600 font-medium'
                          }
                        >
                          {status === 'online' ? '正常在线' : status === 'alert' ? '告警关注' : '离线'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-sans whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditBaseStation(bs)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            编辑
                          </button>
                          <button
                            onClick={() => {
                              onDeleteBaseStation(bs.id);
                              showSavedNotice(`已移除定位基站「${bs.code}」`);
                            }}
                            className="px-2 py-1 rounded-md text-[11px] text-rose-600 hover:bg-rose-50 border border-rose-200 inline-flex items-center cursor-pointer"
                            title="删除该基站"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. 通道识别器台账（与定位基站保持一致：设备编码、设备名称、安装位置、三维模型坐标、设备状态） */}
        {activeTab === 'passage_reader' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">设备编码</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">安装位置</th>
                  <th className="px-4 py-3 whitespace-nowrap">三维模型坐标 (X, Y, Z)</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备状态</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filteredReaders.map((dev) => {
                  const coords = getEntityModelCoords(dev);
                  return (
                    <tr key={dev.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-blue-700 whitespace-nowrap">{dev.code}</td>
                      <td className="px-4 py-3 font-sans text-slate-900 font-medium whitespace-nowrap">
                        {dev.name}
                      </td>
                      <td className="px-4 py-3 font-sans text-slate-700 whitespace-nowrap">
                        {dev.installLocation || dev.houseName || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        X: {coords.x.toFixed(1)}, Y: {coords.y.toFixed(1)}, Z: {coords.z.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 font-sans whitespace-nowrap">
                        <span
                          className={
                            dev.status === 'online'
                              ? 'text-emerald-700 font-medium'
                              : dev.status === 'alert'
                              ? 'text-amber-700 font-medium'
                              : 'text-rose-600 font-medium'
                          }
                        >
                          {dev.status === 'online' ? '正常在线' : dev.status === 'alert' ? '告警关注' : '离线'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-sans whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfiguringReader(dev)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-emerald-700 hover:bg-emerald-50 border border-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Clock className="w-3 h-3" />
                            通道时段配置
                          </button>
                          <button
                            onClick={() => openEditReader(dev)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            编辑
                          </button>
                          <button
                            onClick={() => {
                              onDeleteDevice(dev.id);
                              showSavedNotice(`已移除通道识别器「${dev.code}」`);
                            }}
                            className="px-2 py-1 rounded-md text-[11px] text-rose-600 hover:bg-rose-50 border border-rose-200 inline-flex items-center cursor-pointer"
                            title="删除该通道识别器"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. 环境监控设备台账（设备 SN、设备名称、三维模型坐标） */}
        {activeTab === 'env' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">设备 SN</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">三维模型坐标 (X, Y, Z)</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filteredEnvDevices.map((dev) => {
                  const coords = getEntityModelCoords(dev);
                  return (
                    <tr key={dev.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-blue-700 whitespace-nowrap">{dev.code}</td>
                      <td className="px-4 py-3 font-sans text-slate-900 font-medium whitespace-nowrap">
                        {dev.name}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        X: {coords.x.toFixed(1)}, Y: {coords.y.toFixed(1)}, Z: {coords.z.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-sans whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEditEnv(dev)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            编辑
                          </button>
                          <button
                            onClick={() => {
                              onDeleteDevice(dev.id);
                              showSavedNotice(`已移除环境监控设备「${dev.code}」`);
                            }}
                            className="px-2 py-1 rounded-md text-[11px] text-rose-600 hover:bg-rose-50 border border-rose-200 inline-flex items-center cursor-pointer"
                            title="删除该设备"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. 视频摄像头台账（仅展示：设备编码、设备名称、IP地址、API接口地址、安装位置、操作） */}
        {activeTab === 'video' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">设备编码</th>
                  <th className="px-4 py-3 whitespace-nowrap">设备名称</th>
                  <th className="px-4 py-3 whitespace-nowrap">IP 地址</th>
                  <th className="px-4 py-3 whitespace-nowrap">API 接口地址</th>
                  <th className="px-4 py-3 whitespace-nowrap">安装位置</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filteredCameras.map((cam) => {
                  const boundSlotIdx = quadConfig.cameraIds.indexOf(cam.id);
                  return (
                    <tr key={cam.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-indigo-700 whitespace-nowrap">{cam.code}</td>
                      <td className="px-4 py-3 font-sans text-slate-900 font-medium whitespace-nowrap">
                        {cam.name}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{cam.ip}</td>
                      <td className="px-4 py-3 text-slate-500 max-w-[260px] truncate" title={cam.apiUrl || ''}>
                        {cam.apiUrl || '-'}
                      </td>
                      <td className="px-4 py-3 font-sans text-slate-700 whitespace-nowrap">
                        {cam.installLocation || cam.locationDesc || cam.zone || '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-sans whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQuadModalCamera(cam)}
                            className={`px-2.5 py-1 rounded-md text-[11px] border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              boundSlotIdx !== -1
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold hover:bg-emerald-100'
                                : 'text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border-slate-200'
                            }`}
                          >
                            <Grid2x2 className="w-3 h-3" />
                            <span>
                              {boundSlotIdx !== -1 ? `宫格·画面${boundSlotIdx + 1}` : '关联宫格'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCamera(cam)}
                            className="px-2.5 py-1 rounded-md text-[11px] text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteCamera(cam.id);
                              showSavedNotice(`已移除视频摄像头「${cam.code}」`);
                            }}
                            className="px-2 py-1 rounded-md text-[11px] text-rose-600 hover:bg-rose-50 border border-rose-200 inline-flex items-center cursor-pointer"
                            title="删除该摄像头"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* ===================== 独立表单 1：定位基站表单弹窗 ===================== */}
      {activeModal === 'base_station' && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEditing ? '编辑定位基站信息' : '新增定位基站设备'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护基站编码、名称、安装位置、设备状态及三维模型坐标，坐标可通过点击地图自动采集更新
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitBaseStation} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">基站编码 *</label>
                  <input
                    type="text"
                    required
                    value={bsForm.code}
                    onChange={(e) => setBsForm({ ...bsForm, code: e.target.value })}
                    placeholder="如 HOST-4G-BT52-11"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">基站名称 *</label>
                  <input
                    type="text"
                    required
                    value={bsForm.name}
                    onChange={(e) => setBsForm({ ...bsForm, name: e.target.value })}
                    placeholder="如 后山南坡林缘定位基站"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">基站安装位置 *</label>
                  <input
                    type="text"
                    required
                    list="bs-install-location-options"
                    value={bsForm.installLocation || ''}
                    onChange={(e) => setBsForm({ ...bsForm, installLocation: e.target.value })}
                    placeholder="如 1号特级种公鹿舍 或 后山西坡林缘"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                  <datalist id="bs-install-location-options">
                    {houses
                      .filter((h) => !h.archived)
                      .map((h) => (
                        <option key={h.id} value={h.name} />
                      ))}
                    <option value="后山西坡林缘" />
                    <option value="后山西北茶山" />
                    <option value="后山北脊主峰" />
                    <option value="后山东北竹林" />
                    <option value="后山东麓饮水潭" />
                    <option value="后山南缘围网界桩" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备状态 *</label>
                  <select
                    value={bsForm.status || 'online'}
                    onChange={(e) =>
                      setBsForm({
                        ...bsForm,
                        status: e.target.value as 'online' | 'offline' | 'alert',
                      })
                    }
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="online">正常在线</option>
                    <option value="alert">告警关注</option>
                    <option value="offline">离线</option>
                  </select>
                </div>

                {/* 三维模型坐标：通过点击地图添加/更新自动返回 */}
                {renderModelCoordField('base_station', bsForm.modelX, bsForm.modelY, bsForm.modelZ)}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  {isEditing ? '保存基站信息' : '确认新增基站'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== 独立表单 2：通道识别器表单弹窗（与定位基站一致） ===================== */}
      {activeModal === 'passage_reader' && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEditing ? '编辑通道识别器信息' : '新增通道识别器设备'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护设备编码、名称、安装位置、设备状态及三维模型坐标，坐标可通过点击地图自动采集更新
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReader} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备编码 *</label>
                  <input
                    type="text"
                    required
                    value={readerForm.code}
                    onChange={(e) => setReaderForm({ ...readerForm, code: e.target.value })}
                    placeholder="如 RFID-PASS-4CH"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备名称 *</label>
                  <input
                    type="text"
                    required
                    value={readerForm.name}
                    onChange={(e) => setReaderForm({ ...readerForm, name: e.target.value })}
                    placeholder="如 主走道通道识别读卡器"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">安装位置 *</label>
                  <input
                    type="text"
                    required
                    value={readerForm.installLocation}
                    onChange={(e) => setReaderForm({ ...readerForm, installLocation: e.target.value })}
                    placeholder="如 鹿舍-后山主走道通道口"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备状态 *</label>
                  <select
                    value={readerForm.status}
                    onChange={(e) =>
                      setReaderForm({
                        ...readerForm,
                        status: e.target.value as 'online' | 'offline' | 'alert',
                      })
                    }
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="online">正常在线</option>
                    <option value="alert">告警关注</option>
                    <option value="offline">离线</option>
                  </select>
                </div>

                {renderModelCoordField(
                  'passage_reader',
                  readerForm.modelX,
                  readerForm.modelY,
                  readerForm.modelZ
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  {isEditing ? '保存通道识别器' : '确认新增通道识别器'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== 独立表单 3：环境监控设备表单弹窗 ===================== */}
      {activeModal === 'env' && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEditing ? '编辑环境监控设备信息' : '新增环境监控设备'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护设备 SN、设备名称及三维模型安装坐标，坐标可通过点击地图自动采集更新
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEnv} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备 SN *</label>
                  <input
                    type="text"
                    required
                    value={envForm.code}
                    onChange={(e) => setEnvForm({ ...envForm, code: e.target.value })}
                    placeholder="如 ENV-BOX-05"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备名称 *</label>
                  <input
                    type="text"
                    required
                    value={envForm.name}
                    onChange={(e) => setEnvForm({ ...envForm, name: e.target.value })}
                    placeholder="如 1号舍环境中央综合采集箱"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {renderModelCoordField('env', envForm.modelX, envForm.modelY, envForm.modelZ)}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  {isEditing ? '保存环境设备' : '确认新增环境设备'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== 独立表单 4：视频摄像头表单弹窗 ===================== */}
      {activeModal === 'video' && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEditing ? '编辑视频摄像头信息' : '新增视频摄像头设备'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  维护设备编码、名称、IP、登录凭据、API 及流媒体地址、安装位置与三维模型坐标
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCamera} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备编码 *</label>
                  <input
                    type="text"
                    required
                    value={camForm.code}
                    onChange={(e) => setCamForm({ ...camForm, code: e.target.value })}
                    placeholder="如 IPC-AI-4K-013"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">设备名称 *</label>
                  <input
                    type="text"
                    required
                    value={camForm.name}
                    onChange={(e) => setCamForm({ ...camForm, name: e.target.value })}
                    placeholder="如 1号种公鹿舍·北侧采食槽球机"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">IP 地址 *</label>
                  <input
                    type="text"
                    required
                    value={camForm.ip}
                    onChange={(e) => setCamForm({ ...camForm, ip: e.target.value })}
                    placeholder="如 192.168.20.113"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">安装位置 *</label>
                  <input
                    type="text"
                    required
                    value={camForm.installLocation || ''}
                    onChange={(e) => setCamForm({ ...camForm, installLocation: e.target.value })}
                    placeholder="如 1号舍东侧屋梁 3.8m 高位"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">登录名 *</label>
                  <input
                    type="text"
                    required
                    value={camForm.username || ''}
                    onChange={(e) => setCamForm({ ...camForm, username: e.target.value })}
                    placeholder="如 admin"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">登录密码 *</label>
                  <input
                    type="password"
                    required
                    value={camForm.password || ''}
                    onChange={(e) => setCamForm({ ...camForm, password: e.target.value })}
                    placeholder="请输入设备登录密码"
                    className="w-full bg-[#f6faf7] border border-[#d6e4db] rounded-lg px-3 py-2 font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {renderModelCoordField('video', camForm.modelX, camForm.modelY, camForm.modelZ)}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                >
                  {isEditing ? '保存摄像头信息' : '确认新增摄像头'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 关联宫格显示配置弹窗（对应驾驶舱大屏四宫格实时视频展示） */}
      {quadModalCamera && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setQuadModalCamera(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#d6e4db] shadow-2xl w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Grid2x2 className="w-4 h-4 text-emerald-700" />
                  <span>关联宫格显示配置</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  将摄像头「<span className="font-semibold text-slate-800">{quadModalCamera.name}</span>」（
                  <span className="font-mono text-indigo-700">{quadModalCamera.code}</span>）指派至驾驶舱大屏实时视频四宫格画面
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuadModalCamera(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* 四宫格画面选择（点击任意画面格直接将当前摄像头绑定至该格） */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-800">选择要关联的大屏四宫格画面</span>
                  <span className="text-[11px] text-slate-500">点击任意画面即可绑定并实时同步大屏</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {([0, 1, 2, 3] as const).map((slotIdx) => {
                    const currentCamId = quadConfig.cameraIds[slotIdx];
                    const slotCam = cameras.find((c) => c.id === currentCamId);
                    const isCurrentBound = currentCamId === quadModalCamera.id;
                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => handleQuadSlotChange(slotIdx, quadModalCamera.id)}
                        className={`text-left rounded-xl border overflow-hidden transition-all cursor-pointer ${
                          isCurrentBound
                            ? 'border-emerald-500 ring-2 ring-emerald-200 bg-emerald-50/40'
                            : 'border-slate-200 hover:border-emerald-400 bg-white'
                        }`}
                      >
                        <div className="relative aspect-video bg-slate-900 overflow-hidden">
                          {slotCam && (
                            <img
                              src={slotCam.snapshotImage}
                              alt={slotCam.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-90"
                            />
                          )}
                          <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] font-semibold">
                            画面 {slotIdx + 1}
                          </div>
                          {isCurrentBound && (
                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              当前设备已关联
                            </div>
                          )}
                        </div>
                        <div className="px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate">
                              {slotCam ? slotCam.name : '未配置'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 truncate">
                              {slotCam ? slotCam.code : '-'}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              isCurrentBound ? 'text-emerald-700' : 'text-blue-600'
                            }`}
                          >
                            {isCurrentBound ? '已选定' : '绑定到此格'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 大屏停靠位置设置 */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800">大屏四角显示位置</div>
                  <div className="text-[11px] text-slate-500">设置四宫格实时视频在驾驶舱大屏的停靠角落</div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                  {(
                    [
                      { key: 'top-left', label: '左上角' },
                      { key: 'top-right', label: '右上角' },
                      { key: 'bottom-left', label: '左下角' },
                      { key: 'bottom-right', label: '右下角' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => handleCornerSelect(c.key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        quadConfig.corner === c.key
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setQuadModalCamera(null);
                  onGoToCockpit();
                }}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>前往大屏查看实时展示</span>
              </button>
              <button
                type="button"
                onClick={() => setQuadModalCamera(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 通道时段配置弹窗（由每台通道读卡器操作列直接进入） */}
      {configuringReader && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          onClick={() => setConfiguringReader(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-[#d6e4db] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#f6faf7] border-b border-[#d6e4db] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    通道时段配置 · {configuringReader.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    设备编码：{configuringReader.code}
                    {configuringReader.installLocation || configuringReader.houseName
                      ? ` · 安装位置：${configuringReader.installLocation || configuringReader.houseName}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfiguringReader(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
                title="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 bg-slate-50/40">
              <PassageTimeConfigManager
                passageConfig={passageConfig}
                passageLogs={passageLogs}
                onUpdatePassageConfig={(next) => {
                  onUpdatePassageConfig?.(next);
                  showSavedNotice(
                    `通道时段已保存：上午 ${next.morningStart}-${next.morningEnd} / 傍晚 ${next.eveningStart}-${next.eveningEnd}`
                  );
                }}
                onSimulatePassageRead={onSimulatePassageRead}
                onGoToCockpit={() => {
                  setConfiguringReader(null);
                  onGoToCockpit();
                }}
              />
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
              <span>保存后的时间段将同步生效于驾驶舱外出 / 回栏去重统计。</span>
              <button
                type="button"
                onClick={() => setConfiguringReader(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 统一三维模型地图坐标拾取弹窗（支持 4 类设备共用） */}
      <ModelCoordinatePickerModal
        open={coordPickerTarget !== null}
        baseStations={baseStations}
        cameras={cameras}
        deviceLabel={activePickerLabel}
        initialCoord={activePickerInitialCoord}
        onCancel={() => setCoordPickerTarget(null)}
        onConfirm={handleConfirmPickedCoord}
      />
    </div>
  );
};
