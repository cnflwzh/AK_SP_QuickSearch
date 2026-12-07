import {ACTIVE_PLAN_OPERATOR} from '../../../data/index.ts';
import type {PlanOp} from './model.ts';

/** 槽位的主力是否仍能从本赛季固定池或自选槽招募。历史身份只用于展示和保存。 */
export function isActiveSlot(slot: Pick<PlanOp, 'name'>): boolean {
  return Object.hasOwn(ACTIVE_PLAN_OPERATOR, slot.name);
}

/** 返回局内可用的主力及其备选，保留顺序。不得将这份视图写回玩家的原始阵容。 */
export function activePlanOps(slots: readonly PlanOp[]): PlanOp[] {
  return slots.filter(isActiveSlot).map((slot) =>
    slot.alt.every((name) => Object.hasOwn(ACTIVE_PLAN_OPERATOR, name))
      ? slot
      : {
          ...slot,
          alt: slot.alt.filter((name) =>
            Object.hasOwn(ACTIVE_PLAN_OPERATOR, name),
          ),
        },
  );
}
