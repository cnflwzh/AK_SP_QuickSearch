import {CURRENT_SEASON} from './data/season.ts';
import leaderHealth from './leader-health.json' with {type: 'json'};
// Supplement the preserved snapshot with each mode's HP from the same V3_1 game tables.
export const FROZEN_SEASON = {...CURRENT_SEASON, leaderHealth};
const version = {
  "id": "s1@act3autochess.V3_1 / CN 2.7.91",
  "label": "S1 · 规程 · 序列Ⅰ（act3autochess.V3_1 / CN 2.7.91）",
  "shortLabel": "S1 · V3.1"
} as const;
export default {...version, season: FROZEN_SEASON};
