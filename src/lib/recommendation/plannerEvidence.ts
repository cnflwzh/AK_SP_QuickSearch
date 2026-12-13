/** 静态规划器专用。只从当前赛季的公开预设和本次传入的阵容推断，不保存行为。 */
import {
  ACTIVE_PLAN_OPERATOR,
  BUILD_NAMES,
  isCoreCovenant,
  OPERATOR,
  OPERATORS,
  type Build,
  type CombatRole,
} from '../../../data/index.ts';
import {ESSENTIAL_ROLES, fieldCombatCoverage} from '../plans/diagnostics.ts';
import type {CovenantStat} from '../plans/covenants.ts';
import type {PlanOp} from '../plans/model.ts';
import {recommendedBuild} from './eligibility.ts';

/** 参考资料只需要阵容、显式的同位备选与搭档，不使用作者、操作记录或胜负。 */
export type PlannerGuide = Pick<
  Build,
  'name' | 'lineup' | 'alternatives' | 'pairings'
>;

export const plannerGuides: readonly PlannerGuide[] = BUILD_NAMES.flatMap(
  (name) => recommendedBuild(name) ?? [],
);

/** 参考集缺省使用全部已校订预设。离线评估可按流派留出，或切换为原盟约基线。 */
export interface PlannerContext {
  bannedCovenants?: ReadonlySet<string>;
  references?: readonly PlannerGuide[];
  mode?: 'balanced' | 'covenants';
}

const essential = [...ESSENTIAL_ROLES];

/** 将诊断器的基础职能编码为集合，方便数万种换人组合按并集计分。 */
export function roleMask(roles: Iterable<CombatRole> = []): number {
  let mask = 0;
  for (const role of roles) {
    const index = essential.indexOf(role);
    if (index >= 0) mask |= 1 << index;
  }
  return mask;
}

/** 整队传实际盟约状态，分位置预计算时传最终人数并由人数评分器另算盟约职能。 */
export function fieldMask(
  ops: readonly PlanOp[],
  stats: readonly CovenantStat[],
  size?: number,
) {
  return roleMask(fieldCombatCoverage(ops, stats, size).roles);
}

/** 原有基础职能优先于新增职能。每种只看整队是否具备，不随提供者人数叠加。 */
export function coverageScores(original: number): number[] {
  return Array.from({length: 1 << essential.length}, (_, mask) =>
    essential.reduce((sum, _, i) => {
      const bit = 1 << i;
      return sum + (mask & bit ? (original & bit ? 44 : 12) : 0);
    }, 0),
  );
}

/** 比较真实队伍前后覆盖，避免把已有治疗、未触发装备或精锐限定职能标成新收益。 */
export function roleLabels(
  before: number,
  after: number,
  original = before,
): string[] {
  return essential.flatMap((role, i) => {
    const bit = 1 << i;
    return after & ~before & bit ? [(original & bit ? '保' : '补') + role] : [];
  });
}

// 只按公开参考集缓存统计量，玩家阵容、禁池和 Box 均不进入缓存。
const models = new WeakMap<
  readonly PlannerGuide[],
  ReturnType<typeof fitGuides>
>();

/** 从明确标注的替补学习同核心、同附加各自的偏好强度。
 * 每个标注位置贡献一票，同时枚举该位置所有可选人，估计随机替换的期望命中数。
 * 用平滑后的观察/期望比，避免把候选池本来就常见的特征当成强信号。 */
function fitGuides(guides: readonly PlannerGuide[]) {
  const frequency = new Map<string, number>();
  const observed = [0, 0],
    expected = [0, 0];
  for (const guide of guides) {
    const team = new Set(guide.lineup);
    for (const name of team)
      frequency.set(name, (frequency.get(name) ?? 0) + 1);
    const pool = OPERATORS.filter((op) => !team.has(op.name));
    if (!pool.length) continue;
    for (const [name, alternatives] of Object.entries(
      guide.alternatives ?? {},
    )) {
      const positives = alternatives.filter(
        (alt) => !team.has(alt) && Object.hasOwn(OPERATOR, alt),
      );
      if (!team.has(name) || !positives.length) continue;
      const tags = OPERATOR[name].covenants;
      for (const core of [false, true]) {
        const shared = (other: string) =>
          tags.some(
            (tag) =>
              isCoreCovenant(tag) === core &&
              OPERATOR[other].covenants.includes(tag),
          );
        observed[+core] += positives.filter(shared).length / positives.length;
        expected[+core] +=
          pool.filter((op) => shared(op.name)).length / pool.length;
      }
    }
  }
  // 一个虚拟命中将少量样本拉回中性。每翻倍给 3 分，最高与一次新增职能等值。
  const weights = observed.map((count, i) =>
    Math.min(
      12,
      Math.max(0, Math.round(3 * Math.log2((count + 1) / (expected[i] + 1)))),
    ),
  );
  return {frequency, weights};
}

type Evidence = {score: number; reason?: string};

/**
 * 从确定在场的同伴检索相似攻略。至少两人相符才推断流派，常见挂件按文档频率降权。
 * 同一候选只取最强证据，避免一套阵容的多个变体刷分。显式搭档可单独命中。
 * 返回的查询函数接收候选名与可选的原位名称，不将推测出的其他人反过来当作证据。
 */
export function matchGuides(
  anchors: readonly PlanOp[],
  bans: ReadonlySet<string>,
  context: PlannerContext,
): (name: string, replaces?: string) => Evidence {
  const none = {score: 0};
  if (context.mode === 'covenants') return () => none;
  const guides = context.references ?? plannerGuides;
  const present = new Set(anchors.map((slot) => slot.name));
  const model = models.get(guides) ?? fitGuides(guides);
  models.set(guides, model);
  const {frequency, weights} = model;
  const picks = new Map<string, Evidence>();
  const swaps = new Map<string, Map<string, Evidence>>();
  function offer(
    table: Map<string, Evidence>,
    name: string,
    score: number,
    reason: string,
  ) {
    if (score > (table.get(name)?.score ?? 0)) table.set(name, {score, reason});
  }
  for (const guide of guides) {
    for (const {
      members: [a, b],
      covenant,
    } of guide.pairings ?? []) {
      if (covenant && bans.has(covenant)) continue;
      if (present.has(a)) offer(picks, b, 16, '搭配' + a);
      if (present.has(b)) offer(picks, a, 16, '搭配' + b);
    }
    const shared = guide.lineup.filter((name) => present.has(name));
    if (shared.length < 2) continue;
    const support = shared.reduce(
      (sum, name) => sum + 1 / Math.sqrt(frequency.get(name)!),
      0,
    );
    const strength = Math.min(
      1,
      support / Math.max(2, guide.lineup.length - 2),
    );
    // 仅有少数通用挂件相同的流派，对陌生队伍应当快速降权。
    for (const name of guide.lineup) {
      offer(picks, name, Math.round(32 * strength ** 2), '攻略同队');
    }
    for (const [original, alternatives] of Object.entries(
      guide.alternatives ?? {},
    )) {
      const slot = swaps.get(original) ?? new Map<string, Evidence>();
      for (const name of alternatives)
        offer(slot, name, Math.round(40 * strength), '攻略备选');
      swaps.set(original, slot);
    }
  }
  return (name, replaces) => {
    const pick = picks.get(name) ?? none;
    const swap = replaces && swaps.get(replaces)?.get(name);
    const best = swap && swap.score >= pick.score ? swap : pick;
    if (!replaces) {
      // 只有多份攻略重复采用的干员才参与通用重排，不能靠出现次数单独进入推荐列表。
      const occurrences = frequency.get(name) ?? 0;
      const prior =
        present.size >= 4
          ? Math.min(9, Math.round(3 * Math.log2(Math.max(1, occurrences))))
          : 0;
      return best.score >= prior ? best : {score: prior};
    }
    const shared = ACTIVE_PLAN_OPERATOR[replaces].covenants.filter(
      (tag) => !bans.has(tag) && OPERATOR[name].covenants.includes(tag),
    );
    const affinity = Math.max(
      0,
      ...shared.map((tag) => weights[+isCoreCovenant(tag)]),
    );
    return best.score >= affinity ? best : {score: affinity, reason: '同盟约'};
  };
}
