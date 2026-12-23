import type {TrainingBattleFactor} from './types.ts';

export const BATTLE_FACTOR_HINT =
  '战斗力系数用于敌方配置，涨跌幅不能直接换算成敌人数量、攻击力或生命值的变化。';

/** 按维护前的系数算相对变化，旧值为零时只列原值。 */
export function formatBattleFactor([
  enemy,
  before,
  after,
]: TrainingBattleFactor): string {
  const values = `${enemy} ${before.toFixed(2)} → ${after.toFixed(2)}`;
  if (before === 0) return values;
  const rate = (100 * (after - before)) / before;
  const sign = rate > 0 ? '+' : rate < 0 ? '−' : '';
  return `${values}（${sign}${Number(Math.abs(rate).toFixed(2))}%）`;
}
