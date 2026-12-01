/** 国服偶数整点巡检。UTC+8 与 UTC 的两小时时段边界相同。 */
export const WATCH_INTERVAL_MS = 2 * 60 * 60_000;

/** 判断检查时间是否落在同一巡检时段，避免计划任务几秒的启动抖动让下一轮跳过。 */
export function inSameWatchSlot(checkedAt, now) {
  return (
    Number.isFinite(checkedAt) &&
    checkedAt > 0 &&
    checkedAt <= now &&
    Math.floor(checkedAt / WATCH_INTERVAL_MS) ===
      Math.floor(now / WATCH_INTERVAL_MS)
  );
}

/** 返回下一个偶数整点的 Unix 毫秒时间戳，用于失败事件在下一轮恢复。 */
export function nextWatchTick(now) {
  return (Math.floor(now / WATCH_INTERVAL_MS) + 1) * WATCH_INTERVAL_MS;
}
