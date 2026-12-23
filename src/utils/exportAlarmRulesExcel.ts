import * as XLSX from 'xlsx';
import { AlarmRule, AlarmStrategyType } from '../types/deer';

const CATEGORY_MAP: Record<AlarmStrategyType, string> = {
  鹿只体温异常: '健康体征监测',
  鹿舍气体检测异常: '鹿舍环境监测',
  越界告警: '电子围栏安防',
  鹿只运动步数异常告警: '行为活动监测',
  人员闯入管理: '场区视频安防',
};

const TECH_METHOD_MAP: Record<AlarmStrategyType, string> = {
  鹿只体温异常: '皮下测温 RFID 定位耳标 + 蓝牙定位基站实时采集上报',
  鹿舍气体检测异常: '鹿舍多参数气体综合采集箱（NH₃/H₂S/CO₂/N₂ 传感器）',
  越界告警: '蓝牙定位基站信号感知 + 电子围栏地理边界判定',
  鹿只运动步数异常告警: '定位耳标内置三轴加速度计步模块 + 基站定时回传',
  人员闯入管理: '高清视频监控摄像机 + AI 智能人形入侵识别算法',
};

const DEFAULT_ALL_AREA_OPTIONS =
  '1号特级种公鹿舍、2号繁育母鹿舍、3号优质育成鹿舍、4号健康观察与隔离舍、后山放牧外围区';

function buildScenarioDescription(rule: AlarmRule): string {
  const cycleText =
    rule.effectiveCycle === 'custom'
      ? `生效时段：${rule.customStartDate || ''}至${rule.customEndDate || ''}${
          rule.customTimeRange ? ` 每日 ${rule.customTimeRange}` : ''
        }`
      : '生效时段：全天候永久生效';

  const statusText = rule.enabled ? '当前状态：已启用' : '当前状态：已停用';
  const deerText =
    rule.deerConditions && rule.deerConditions.length > 0
      ? `监测对象：${rule.deerConditions.map((d) => `${d.field}${d.operator}${d.value}`).join(' 且 ')}`
      : '监测对象：全部鹿只';

  const sceneSummary: Record<AlarmStrategyType, string> = {
    鹿只体温异常: `实时监测鹿只皮下体温，当出现${rule.conditionField}异常（${rule.operator} ${rule.threshold}${rule.unit}）时及时预警，辅助早发现发热或失温个体。`,
    鹿舍气体检测异常: `持续监测鹿舍空气质量，当${rule.conditionField}超过安全阈值（${rule.operator} ${rule.threshold}${rule.unit}）时触发告警并提醒排查通风换气。`,
    越界告警: `依托电子围栏监测鹿只活动位置，当发生${rule.conditionField}异常（${rule.operator} ${rule.threshold}${rule.unit}）时及时通知现场人员寻回核查。`,
    鹿只运动步数异常告警: `统计鹿只每日运动活动量，当${rule.conditionField}异常（${rule.operator} ${rule.threshold}${rule.unit}）时预警，排查肢蹄伤病或健康异常前兆。`,
    人员闯入管理: `对禁入区及布防时段进行视频 AI 布防识别，当${rule.conditionField}满足（${rule.operator} ${rule.threshold}${rule.unit}）时立即联动安防值班组核查。`,
  };

  const linkedText =
    rule.linkedDeviceIds && rule.linkedDeviceIds.length > 0
      ? `；联动设备：${(rule.linkedDeviceNames?.length ? rule.linkedDeviceNames : rule.linkedDeviceIds).join('、')}`
      : '';

  return `【${rule.name} (${rule.id} ${rule.version})】${sceneSummary[rule.strategyType]}${deerText}${linkedText}；${cycleText}；${statusText}。`;
}

function buildSmsTemplate(rule: AlarmRule): string {
  const prefix = `【南平庭春鹿业】${rule.alarmLevel}级告警`;
  switch (rule.strategyType) {
    case '鹿只体温异常':
      return `${prefix}：{鹿舍名称}鹿只{鹿只名称}(耳标{耳标编号})当前${rule.conditionField}达{当前值}${rule.unit}(阈值${rule.operator}${rule.threshold}${rule.unit})，时间{告警时间}，请立即复测并处置。`;
    case '鹿舍气体检测异常':
      return `${prefix}：{鹿舍名称}{监测点}检测到${rule.conditionField}达{当前值}${rule.unit}(阈值${rule.operator}${rule.threshold}${rule.unit})，时间{告警时间}，请及时开启通风设备并现场核查。`;
    case '越界告警':
      return `${prefix}：鹿只{鹿只名称}(耳标{耳标编号})在{区域名称}触发${rule.conditionField}告警(当前{当前值}${rule.unit}，阈值${rule.operator}${rule.threshold}${rule.unit})，时间{告警时间}，请立即前往引导归栏。`;
    case '鹿只运动步数异常告警':
      return `${prefix}：{鹿舍名称}鹿只{鹿只名称}(耳标{耳标编号})${rule.conditionField}为{当前值}${rule.unit}(阈值${rule.operator}${rule.threshold}${rule.unit})，时间{告警时间}，请巡检采食及健康状况。`;
    case '人员闯入管理':
      return `${prefix}：{区域名称}摄像机{设备编号}于{告警时间}检测到人员闯入(${rule.conditionField}${rule.operator}${rule.threshold}${rule.unit})，请安防值班人员立即核查抓拍并处置。`;
  }
}

export interface AlarmRuleExportRow {
  告警大类: string;
  告警类型: string;
  '检测/技术手段': string;
  场景说明: string;
  区域判定与具体区域: string;
  区域类型: string;
  '区域范围（支持多选）': string;
  策略触发条件: string;
  人员监控范围: string;
  '告警/通知方式': string;
  告警间隔: string;
  短信内容模板: string;
  策略类型: string;
  规则值: string;
}

export function buildAlarmRuleExportRows(rules: AlarmRule[]): AlarmRuleExportRow[] {
  return rules.map((rule) => {
    const areaConditions = rule.areaConditions || [];
    const areaJudgement =
      areaConditions.length > 0
        ? areaConditions.map((c) => `${c.field} ${c.operator} ${c.value}`).join('；')
        : '全部区域 是 全部鹿舍区域';

    const areaType =
      areaConditions.length > 0
        ? Array.from(new Set(areaConditions.map((c) => c.field))).join('、')
        : '全部区域';

    const hasAllArea =
      areaConditions.length === 0 ||
      areaConditions.some(
        (c) => c.field === '全部区域' || c.value.includes('全部') || c.value.includes('全场')
      );

    const areaScope = hasAllArea
      ? DEFAULT_ALL_AREA_OPTIONS
      : areaConditions.map((c) => c.value).join('、');

    const notifyText =
      rule.notifyMethods.length > 0
        ? rule.notifyMethods.map(() => '发送短信通知').join('、')
        : '未配置';

    const escalationText =
      rule.escalations && rule.escalations.length > 0
        ? rule.escalations
            .map((esc) =>
              esc.countdownValue && esc.countdownUnit
                ? `${esc.level}级：${esc.target}（未处理${esc.countdownValue}${esc.countdownUnit}升级）`
                : `${esc.level}级：${esc.target}`
            )
            .join(' → ')
        : '未配置接收人员';

    const intervalText = rule.repeatAlarm
      ? `每 ${rule.repeatIntervalMinutes ?? 30} 分钟重复告警`
      : '仅首次触发告警（不重复）';

    const ruleValue = `${rule.operator} ${rule.threshold}${rule.unit}`;

    const linkedDeviceSuffix =
      rule.linkedDeviceIds && rule.linkedDeviceIds.length > 0
        ? `（已联动指定设备：${rule.linkedDeviceIds.join('、')}）`
        : '';

    return {
      告警大类: CATEGORY_MAP[rule.strategyType],
      告警类型: rule.conditionField,
      '检测/技术手段': `${TECH_METHOD_MAP[rule.strategyType]}${linkedDeviceSuffix}`,
      场景说明: buildScenarioDescription(rule),
      区域判定与具体区域: areaJudgement,
      区域类型: areaType,
      '区域范围（支持多选）': areaScope,
      策略触发条件: `${rule.conditionField} ${ruleValue}`,
      人员监控范围: escalationText,
      '告警/通知方式': notifyText,
      告警间隔: intervalText,
      短信内容模板: buildSmsTemplate(rule),
      策略类型: rule.strategyType,
      规则值: ruleValue,
    };
  });
}

export function exportAlarmRulesToExcel(rules: AlarmRule[]): string {
  const rows = buildAlarmRuleExportRows(rules);
  const worksheet = XLSX.utils.json_to_sheet(rows);

  worksheet['!cols'] = [
    { wch: 16 }, // 告警大类
    { wch: 22 }, // 告警类型
    { wch: 40 }, // 检测/技术手段
    { wch: 52 }, // 场景说明
    { wch: 28 }, // 区域判定与具体区域
    { wch: 14 }, // 区域类型
    { wch: 42 }, // 区域范围（支持多选）
    { wch: 26 }, // 策略触发条件
    { wch: 48 }, // 人员监控范围
    { wch: 22 }, // 告警/通知方式
    { wch: 22 }, // 告警间隔
    { wch: 58 }, // 短信内容模板
    { wch: 20 }, // 策略类型
    { wch: 14 }, // 规则值
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '告警策略配置');

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const fileName = `南平庭春鹿业_告警策略配置表_${now.getFullYear()}${pad(
    now.getMonth() + 1
  )}${pad(now.getDate())}.xlsx`;

  XLSX.writeFile(workbook, fileName);
  return fileName;
}
