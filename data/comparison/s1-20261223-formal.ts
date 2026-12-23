import {
  S1_ENEMY_GEAR_UPDATE,
  S1_ENEMY_ROUND_UPDATE,
} from '../seasons/s1/rules.ts';
import type {PatchNote} from '../types.ts';

/** 仅记录 12 月 23 日 20:30 闪断相对 12 月 2 日正式数据的变化。 */
export const DECEMBER_23_PATCH_NOTES: readonly PatchNote[] = [
  {
    id: 's1-20261223-rounds',
    category: 'rules',
    kind: 'tuning',
    ...S1_ENEMY_ROUND_UPDATE,
  },
  {
    id: 's1-20261223-foresight',
    category: 'covenants',
    kind: 'fix',
    entities: ['远见'],
    summary: '远见 · 修复领袖回合叠层时漏发资金',
    text: '领袖回合作战期间，叠加【远见】层数达到门槛时也能正常获得资金。奖励仍为每 10 层获得 2 资金。',
  },
  {
    id: 's1-20261223-gear',
    category: 'rules',
    kind: 'tuning',
    ...S1_ENEMY_GEAR_UPDATE,
  },
];
