/** 局内流派评分只比较本次动作实际改变的上场位置，站位提示不计为已经获得的层数。 */
import type {Build, CombatRole} from '../../../../data/index.ts';
import {covenantStats} from '../../plans/covenants.ts';
import {fieldCombatCoverage} from '../../plans/diagnostics.ts';
import {newSlot, type PlanOp} from '../../plans/model.ts';
import {
  createLineupEvaluator,
  defaultLineupGoal,
  recommendedBuild,
  type LineupEvaluation,
  type LineupGoal,
} from '../planning.ts';
import {effectiveBans} from './advisorState.ts';
import type {AdvisorRun} from './advisorTypes.ts';

/** 根据已确认的局内目标、卡池和已校订预设选择参考阵容。手选不同人数时沿用玩家的目标。 */
export function runReferenceBuild(
  run: AdvisorRun,
  goal: LineupGoal | null,
): Build | undefined {
  if (!goal || goal.target !== defaultLineupGoal(goal.covenant).target) return;
  const core = recommendedBuild(goal.covenant);
  if (
    (run.mode === 'restricted' || run.format === 'fast') &&
    core &&
    'restrictedVariant' in core &&
    core.restrictedVariant
  ) {
    return recommendedBuild(core.restrictedVariant);
  }
  return core;
}

export interface RunLineupEvaluation extends LineupEvaluation {
  guideReasons?: string[];
  guideLosses?: string[];
}

// 每项是阵容排序权重。单个推荐位置或配合低于保住已激活附加盟约的权重（120）。
const FORMATION_SLOT = 40;
const OPENING_SLOT = 32;
const PAIR = 48;
const SUPPORT_THRESHOLD = 32;
// 每项基础职能只计首个来源。开局优先留能造成伤害的干员，避免纯治疗空转。
const DAMAGE_SOURCE = 28;
// 未记录血线时，治疗仍可稳场，优先级略低于输出覆盖和补前排。
const roleValue = (roles: readonly CombatRole[]) =>
  roles.reduce((sum, role) => sum + (role === '治疗' ? 14 : 20), 0);

/**
 * 以真实场上、整备区和已确定的主轴为基线，返回可重复调用的局内阵容评估函数。
 * 同一候选的购买、免费调阵和晋升前后都按同一本数和参考阵容比较，无存档副作用。
 */
export function createRunLineupEvaluator(
  run: AdvisorRun,
  field: readonly PlanOp[],
  reserve: readonly PlanOp[],
  goal: LineupGoal | null,
  build = runReferenceBuild(run, goal),
): (next: readonly PlanOp[], bench?: readonly PlanOp[]) => RunLineupEvaluation {
  const bans = effectiveBans(run);
  const evaluateCovenants = createLineupEvaluator(field, run.layers, {
    reserve,
    goal,
    bannedCovenants: bans,
    build: build ?? null,
    deferMainBonusProgress: true,
  });
  const beforeStats = covenantStats(field, run.layers, reserve, bans);
  const beforeCoverage = fieldCombatCoverage(field, beforeStats);
  function evaluate(
    next: readonly PlanOp[],
    bench?: readonly PlanOp[],
  ): RunLineupEvaluation {
    const evaluation = evaluateCovenants(next, bench);
    const after = fieldCombatCoverage(next, evaluation.stats);
    const gains = [...after.roles].filter(
      (role) => !beforeCoverage.roles.has(role),
    );
    const losses = [...beforeCoverage.roles].filter(
      (role) => !after.roles.has(role),
    );
    const damageChange =
      Number(after.hasDamage) - Number(beforeCoverage.hasDamage);
    const delta =
      roleValue(gains) - roleValue(losses) + DAMAGE_SOURCE * damageChange;
    if (!gains.length && !losses.length && !damageChange) return evaluation;

    const score = evaluation.score + delta;
    return {
      ...evaluation,
      score,
      improves: score > 0 && (evaluation.improves || delta > 0),
      guideReasons: [
        ...(gains.length ? [`补足${gains.join('、')}`] : []),
        ...(damageChange > 0 ? ['场上有了能造成伤害的干员'] : []),
      ],
      guideLosses: [
        ...(losses.length ? [`场上失去${losses.join('、')}`] : []),
        ...(damageChange < 0 ? ['换下后缺少能直接或间接造成伤害的干员'] : []),
      ],
    };
  }
  if (!build) return evaluate;

  const lowLevel = run.level <= 3;
  const opening = new Set(lowLevel ? build.openingPicks : []);
  const slotValues = new Map(
    build.lineup.map((name) => [
      name,
      lowLevel ? FORMATION_SLOT / 2 : FORMATION_SLOT,
    ]),
  );
  for (const name of opening) slotValues.set(name, OPENING_SLOT);
  const pairs = (build.pairings ?? []).filter(
    (pair) => !pair.covenant || !bans.has(pair.covenant),
  );
  // 只看参考阵容不靠转职就能达到的附加盟约人数强化。实战是否达到仍用本局统计。
  const supportThresholds = new Set(
    covenantStats(build.lineup.map(newSlot))
      .filter(
        (stat) =>
          build.addons?.includes(stat.name) &&
          stat.bonusNeed > 0 &&
          stat.bonusActive,
      )
      .map((stat) => stat.name),
  );
  const beforeNames = new Set(field.map((slot) => slot.name));
  const completedSupports = (stats: LineupEvaluation['stats']) =>
    stats.filter((stat) => stat.bonusActive && supportThresholds.has(stat.name))
      .length;
  const beforeSupports = completedSupports(beforeStats);

  return (next, bench) => {
    const evaluation = evaluate(next, bench);
    const afterNames = new Set(next.map((slot) => slot.name));
    let delta =
      (completedSupports(evaluation.stats) - beforeSupports) *
      SUPPORT_THRESHOLD;
    const reasons = evaluation.guideReasons ?? [],
      losses = evaluation.guideLosses ?? [];
    for (const name of afterNames) {
      const value = slotValues.get(name);
      if (!value || beforeNames.has(name)) continue;
      delta += value;
      reasons.push(
        opening.has(name)
          ? `${build.name}低本过渡可留${name}`
          : `${name}补入${build.name}推荐阵容`,
      );
    }
    for (const name of beforeNames) {
      const value = slotValues.get(name);
      if (!value || afterNames.has(name)) continue;
      delta -= value;
      losses.push(`换下${build.name}推荐的${name}`);
    }
    for (const {
      members: [a, b],
      tip,
      facesPartner,
    } of pairs) {
      // 已标记无人或朝向仍在场的其他干员时，不同时预支另一种站位。
      // 换下原目标会清除朝向记录，之后可重新布置。
      const front = facesPartner ? run.frontTargets?.[a] : undefined;
      const canPair = (names: ReadonlySet<string>) =>
        names.has(a) &&
        names.has(b) &&
        (front === undefined ||
          front === b ||
          (front !== '' && !names.has(front)));
      const before = canPair(beforeNames);
      const after = canPair(afterNames);
      if (before === after) continue;
      delta += after ? PAIR : -PAIR;
      if (after) reasons.unshift(tip);
      else losses.push(`拆开${a}和${b}的流派配合`);
    }
    const score = evaluation.score + delta;
    return {
      ...evaluation,
      score,
      improves: score > 0 && (evaluation.improves || delta > 0),
      guideReasons: reasons,
      guideLosses: losses,
    };
  };
}
