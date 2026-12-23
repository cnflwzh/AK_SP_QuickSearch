import {CURRENT_SEASON} from './data/season.ts';
export const FROZEN_SEASON = CURRENT_SEASON;
// 保留原分享 ID，12 月 2 日的说明仍由对应补丁文件维护。
export default {
  id: 's1@act3autochess.V3_1_1 / CN 2.8.01',
  label: 'S1 · 12 月 2 日调整（CN 2.8.01）',
  shortLabel: 'S1 · 12 月 2 日',
  season: FROZEN_SEASON,
} as const;
