import type {Operator} from '../../types.ts';

/** 12 月 2 日轮换前的固定池资料。分享编号继续沿用 meta.shareOperatorIds 原位置。 */
export const S1_HISTORICAL_OPERATORS: readonly Operator[] = [
  {
    name: '矩',
    tier: 2,
    stars: 5,
    covenants: ['炎'],
    type: '单次叠加',
    avatar: 'char_4221_ju',
    trait: '<获得时>获得等同于当前调度中心等级的【炎】层数',
    elite: '<获得时>获得等同于当前调度中心等级两倍的【炎】层数',
    roles: ['对空', '群攻'],
  },
  {
    name: '乌有',
    tier: 3,
    stars: 5,
    covenants: ['炎'],
    type: '整备能力',
    avatar: 'char_455_nothin',
    trait: '<获得时>获得一枚“盟约之币”',
    elite: '<获得时>获得两枚“盟约之币”',
    roles: ['快活', '控制', '高频'],
    melee: true,
  },
];
