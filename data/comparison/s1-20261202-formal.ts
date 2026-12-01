import type {PatchNote} from '../types.ts';
import {S1_DECEMBER_2_PREVIEW} from './s1-20261202.ts';

// 静态字段由两份正式数据直接对比。仅补充难以用字段表达的调整和官方日志中的修复。
export const DECEMBER_PATCH_NOTES: readonly PatchNote[] = [
  {
    id: 's1-20261202-enemies',
    category: 'rules',
    kind: 'tuning',
    summary: '特训敌人池与战斗力系数调整',
    text: '“左手”泰特斯·白杨移出敌池。妖怪MKII 的战斗力系数从 0.70 调至 0.47，御4 从 0.90 调至 0.55，骨海漂流体从 0.40 调至 0.70。该系数用于敌方配置。',
  },
  {
    id: 's1-20261202-routes',
    category: 'rules',
    kind: 'tuning',
    summary: '铳、鳍与矩兽改走下路',
    text: '假想敌：铳、鳍及其核心形态和矩兽优先走下半场。场地 09、12 的抽取权重均从 50 降为 10。',
  },
  {
    id: 's1-20261202-yera-summon',
    category: 'strategies',
    kind: 'tuning',
    entities: ['耶拉'],
    summary: '不眠雪山增强',
    text: '基础生命由 21000 提高到 33000，攻击由 920 提高到 1500，阻挡由 3 提高到 5，牵引技能所需技力由 18 降到 14。',
  },
  {
    id: 's1-20261202-leithanien-hp',
    category: 'covenants',
    kind: 'tuning',
    entities: ['莱塔尼亚'],
    summary: '召唤物生命流失加快',
    text: '“一个小节”和“一个乐部”的每秒生命流失比例由 10% 提高到 15%。',
  },
  ...(S1_DECEMBER_2_PREVIEW.patchNotes ?? []).filter(
    (note) => note.kind === 'fix' || note.id === 's1-20261202-loadout',
  ),
];
