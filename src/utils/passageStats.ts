import { PassageReadRecord, PassageTimeConfig } from '../types/deer';

/**
 * 将 HH:mm 或 HH:mm:ss 转换为从 00:00:00 起的秒数，用于精确时段过滤
 */
export function timeToSeconds(timeStr: string): number {
  const parts = timeStr.split(':').map((p) => Number(p) || 0);
  const h = parts[0] || 0;
  const m = parts[1] || 0;
  const s = parts[2] || 0;
  return h * 3600 + m * 60 + s;
}

export interface PassageDailyStats {
  morningRawCount: number;
  morningUniqueCount: number;
  morningUniqueTags: string[];
  morningLogs: PassageReadRecord[];
  eveningRawCount: number;
  eveningUniqueCount: number;
  eveningUniqueTags: string[];
  eveningLogs: PassageReadRecord[];
  notYetReturnedTags: string[];
  notYetReturnedCount: number;
  returnRate: number;
}

/**
 * 依据后台配置的上午/傍晚时间段，对通道识别器原始读卡记录进行去重统计
 */
export function computePassageStats(
  logs: PassageReadRecord[],
  config: PassageTimeConfig
): PassageDailyStats {
  const amStart = timeToSeconds(config.morningStart);
  const amEnd = timeToSeconds(config.morningEnd) + 59; // 包含结束分钟整分
  const pmStart = timeToSeconds(config.eveningStart);
  const pmEnd = timeToSeconds(config.eveningEnd) + 59;

  const morningLogs: PassageReadRecord[] = [];
  const eveningLogs: PassageReadRecord[] = [];
  const morningSet = new Set<string>();
  const eveningSet = new Set<string>();

  for (const log of logs) {
    const sec = timeToSeconds(log.readTime);
    if (sec >= amStart && sec <= amEnd) {
      morningLogs.push(log);
      morningSet.add(log.earTagId);
    }
    if (sec >= pmStart && sec <= pmEnd) {
      eveningLogs.push(log);
      eveningSet.add(log.earTagId);
    }
  }

  const morningUniqueTags = Array.from(morningSet);
  const eveningUniqueTags = Array.from(eveningSet);
  const notYetReturnedTags = morningUniqueTags.filter((tag) => !eveningSet.has(tag));
  const returnRate =
    morningUniqueTags.length > 0
      ? Math.round((eveningUniqueTags.length / morningUniqueTags.length) * 100)
      : 0;

  return {
    morningRawCount: morningLogs.length,
    morningUniqueCount: morningUniqueTags.length,
    morningUniqueTags,
    morningLogs,
    eveningRawCount: eveningLogs.length,
    eveningUniqueCount: eveningUniqueTags.length,
    eveningUniqueTags,
    eveningLogs,
    notYetReturnedTags,
    notYetReturnedCount: notYetReturnedTags.length,
    returnRate: Math.min(100, returnRate),
  };
}
