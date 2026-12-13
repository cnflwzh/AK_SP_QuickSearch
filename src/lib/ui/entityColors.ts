import {covenantColor, TIERS, TIER_LABELS} from '../../../data/index.ts';

/** 没有阵营专色的附加盟约共用蓝灰色。海报画布也需要可直接绘制的色值。 */
export const ADDON_COLOR = '#76879f';

/** 从赛季数据取阵营色，附加盟约和未收录的名称回退为蓝灰色。 */
export function covenantTint(name: string): string {
  return covenantColor(name, ADDON_COLOR);
}

/** 阵营策略随所属阵营，其余策略使用信息色。 */
export function strategyTint(category: string): string {
  return covenantColor(category, 'var(--info)');
}

/** 盟约选择器始终同时显示名称和色标。 */
export function covenantOption(name: string) {
  return {value: name, label: name, swatch: covenantTint(name)};
}

/** 速查、规划器与教程共用同一组等阶，全部和组合等特殊项没有等阶色。 */
export const tierTabs = [
  {id: 0, label: '全部'},
  ...TIERS.map((tier) => ({id: tier, label: TIER_LABELS[tier], tier})),
];

export const tierOptions = [
  {value: 0, label: '全部等阶'},
  ...TIERS.map((tier) => ({
    value: tier,
    label: `${TIER_LABELS[tier]} 阶`,
    swatch: `var(--t${tier})`,
  })),
];
