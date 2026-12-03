/** 仅保存玩家确认的邻接关系，不把阵容列表顺序解释为棋盘坐标。
 * 当前 garrison_138 / garrison_177（休整结束）与空弦（进入休整）使用 SERVER_ADD_BOND_POSITION。
 * 客户端表未说明共享盟约是否重复结算，估值只补计目标独有盟约。
 */
import { OPERATOR } from '../../../../data/index.ts';
export type FrontTargets = Record<string, string>;
export const FRONT_LAYER_PATTERN =
  /^<(?:休整期结束时|进入休整期时)>使自身(?:及|以及)身前一格干员已激活的盟约层数\+(\d+)/;
const FRONT_SELL_PRICE_PATTERN =
  /^<休整期结束时>使自身及身前一格干员已激活的盟约叠加等同于其售出价格(?:(\d+)倍)?的层数$/;
export type AdjacentLayerAmount = {fixed: number} | {sellMultiplier: number};

/** 从特质原文识别已支持的身前加层量，未建模的效果返回 undefined。
 * V3_1_1 的 garrison_28_a/b 按售价结算，dir=front、multi=1/2。
 */
export function frontLayerAmount(text: string): AdjacentLayerAmount | undefined {
  const fixed = text.match(FRONT_LAYER_PATTERN);
  if (fixed) return {fixed: Number(fixed[1])};
  const sale = text.match(FRONT_SELL_PRICE_PATTERN);
  return sale ? {sellMultiplier: Number(sale[1] ?? 1)} : undefined;
}
export function supportsFrontTarget(name: string): boolean {
  const operator = OPERATOR[name];
  return (
    !!operator &&
    !!(frontLayerAmount(operator.trait) || frontLayerAmount(operator.elite))
  );
}
/** 缺少键表示未知，空字符串表示确认无人；失效关系不继承给替补干员。 */
export function sanitizeFrontTargets(
  value: unknown,
  field: ReadonlySet<string>,
): FrontTargets {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(([source, target]) => {
      if (
        !field.has(source) ||
        !supportsFrontTarget(source) ||
        typeof target !== 'string'
      ) {
        return false;
      }
      // 空目标是玩家明确确认无人，不能等同于没有录入关系。
      return target === '' || (target !== source && field.has(target));
    }),
  );
}
/** 移动任一端点后丢弃该关系，避免旧站位被沿用到换位后的阵容。 */
export function clearMovedFrontTargets(
  targets: Readonly<FrontTargets>,
  moved: ReadonlySet<string>,
): FrontTargets {
  return Object.fromEntries(
    Object.entries(targets).filter(([source, target]) => {
      return !moved.has(source) && !moved.has(target);
    }),
  );
}
