/** 静态方案推荐：补位、备选与禁用替换，不推测真实商店或回合。 */
import {
  ALL_COVENANTS,
  COVENANTS,
  OPERATOR,
  ACTIVE_PLAN_OPERATOR,
  OPERATORS,
  RESERVE_COVENANTS,
  isCoreCovenant,
  type Build,
  type Operator,
} from '../../../data/index.ts';
import {isBanned, recommendedBuild} from './eligibility.ts';
import {
  coverageScores,
  fieldMask,
  matchGuides,
  roleLabels,
  roleMask,
  type PlannerContext,
} from './plannerEvidence.ts';
export {isBanned, recommendedBuild} from './eligibility.ts';
import {activePlanOps} from '../plans/activeRoster.ts';
import {createBoxAffinityScorer} from '../box/insights.ts';
import type {OperatorBox} from '../box/model.ts';
import {
  bonusLayersOf,
  bonusNeedOf,
  covenantStats,
  covenantsOf,
  type CovenantStat,
} from '../plans/covenants.ts';
import {
  MAX_ALT,
  MAX_OPS,
  newSlot,
  planSlotTier,
  type Layers,
  type PlanOp,
} from '../plans/model.ts';
/** 一次阵容变更的盟约变化；保留前后状态，供不同页面生成自己的说明。 */
export interface CovenantChange {
  covenant: string;
  kind: 'on' | 'bonus' | 'up' | 'off' | 'weaken';
  before?: CovenantStat;
  after?: CovenantStat;
}
/** 阵容收益与解释共用同一份结果，避免正分但没有实际收益的换人建议。 */
export interface LineupEvaluation {
  /** 相对原阵容的收益。 */
  score: number;
  /** 总分为正，且至少有一次盟约进度提升或主轴核心输出补入。 */
  improves: boolean;
  stats: CovenantStat[];
  changes: CovenantChange[];
}
/** 补位候选，reasons 是盟约之外的职能与攻略依据。 */
export interface Suggestion {
  reasons: string[];
  op: Operator;
  score: number;
  gains: Pick<CovenantChange, 'covenant' | 'kind'>[];
}
/** 推荐主轴：target 是本次构筑目标，不改变游戏实际的激活/强化门槛。 */
export interface LineupGoal {
  covenant: string;
  target: 3 | 6;
}
export interface LineupEvaluationOptions {
  /** undefined 自动识别；null 表示尚未确定主轴。 */
  goal?: LineupGoal | null;
  /** undefined 沿用主盟约预设；null 表示当前目标不套用预设。 */
  build?: Build | null;
  /** 局内追六人时，将部分四、五人的进度分留到真正达到人数强化时兑现。 */
  deferMainBonusProgress?: boolean;
  reserve?: readonly PlanOp[];
  bannedCovenants?: ReadonlySet<string>;
}

/** 依照已有预设区分混搭与六人主盟约；用户仍可在局内工具里手选目标。 */
export function defaultLineupGoal(covenant: string): LineupGoal {
  const build = recommendedBuild(covenant);
  const members =
    build?.lineup.filter((name) => OPERATOR[name]?.covenants.includes(covenant))
      .length ?? 6;
  return {covenant, target: members < 6 ? 3 : 6};
}

/** 至少两名本家才自动确定方向；同人数先看用户的核心标记，仍相同则不强行选边。 */
export function inferPrimaryCovenant(
  ops: readonly PlanOp[],
  layers: Layers = {},
): string {
  const candidates = covenantStats(ops, layers)
    .filter((stat) => stat.core && stat.members.length >= 2)
    .map((stat) => ({
      name: stat.name,
      count: stat.members.length,
      marked: ops.filter(
        (slot) => slot.core && stat.members.includes(slot.name),
      ).length,
    }))
    .sort((a, b) => b.count - a.count || b.marked - a.marked);
  const [first, second] = candidates;
  return first &&
    (!second || first.count !== second.count || first.marked !== second.marked)
    ? first.name
    : '';
}
const COV_INDEX = new Map(ALL_COVENANTS.map((name, i) => [name, i]));
const COV_RULES = ALL_COVENANTS.map((name) => {
  const cov = COVENANTS[name];
  const core = isCoreCovenant(name);
  const bonusNeed =
    cov.mechanics?.bonusNeed ?? (bonusNeedOf(cov.bonus) || (core ? 6 : 0));
  return {
    name,
    core,
    need: cov.need,
    bonusNeed,
    bonusLayers: bonusNeed ? 0 : bonusLayersOf(cov.bonus),
    roles: roleMask(cov.roles),
    bonusRoles: roleMask(cov.bonusRoles),
    countMode: cov.mechanics?.countMode ?? 'members',
    maxCount: cov.mechanics?.maxCount,
    addsCoreCount: cov.mechanics?.addsCoreCount ?? 0,
  };
});
const FIELD_ELITE_INDICES = COV_RULES.flatMap((rule, index) =>
  rule.countMode === 'fieldElites' ? [index] : [],
);
const CORE_BOOSTERS = COV_RULES.flatMap((rule, index) =>
  rule.addsCoreCount > 0 ? [{index, amount: rule.addsCoreCount}] : [],
);
const OP_INDEX = new Map(OPERATORS.map((op, i) => [op.name, i]));
const OP_BITS = OPERATORS.map((_, i) => 1n << BigInt(i));

function slotCovenants(slot: PlanOp): number[] {
  const {own, granted} = covenantsOf(slot);
  return [...new Set([...own, ...granted])].map((name) => COV_INDEX.get(name)!);
}
function lineupCounts(
  ops: readonly PlanOp[],
  reserve: readonly PlanOp[] = [],
): Uint8Array {
  const counts = new Uint8Array(ALL_COVENANTS.length),
    seen = new Set<string>();
  for (const slot of ops) {
    if (seen.has(slot.name) || !ACTIVE_PLAN_OPERATOR[slot.name]) continue;
    seen.add(slot.name);
    for (const index of slotCovenants(slot)) counts[index]++;
    if (slot.elite) {
      for (const index of FIELD_ELITE_INDICES) counts[index]++;
    }
  }
  // 同名在两个区域最多计一次；经济盟约保留各自的名字集合以支持装备赋予。
  for (const covenant of RESERVE_COVENANTS) {
    const members = new Set(
      ops
        .filter((slot) => {
          const tags = covenantsOf(slot);
          return tags.own.includes(covenant) || tags.granted.includes(covenant);
        })
        .map((slot) => slot.name),
    );
    for (const slot of reserve) {
      const tags = covenantsOf(slot);
      if (tags.own.includes(covenant) || tags.granted.includes(covenant))
        members.add(slot.name);
    }
    counts[COV_INDEX.get(covenant)!] = members.size;
  }
  return counts;
}

/** 已指定混合或主轴时跳过推断；自动模式按实际未禁用的场上干员推断。 */
function evaluationGoal(
  ops: readonly PlanOp[],
  bans: ReadonlySet<string>,
  goal?: LineupGoal | null,
): LineupGoal | null {
  if (goal !== undefined) return goal;
  const inferred = inferPrimaryCovenant(
    ops.filter((slot) => !isBanned(slot.name, bans)),
  );
  return inferred ? defaultLineupGoal(inferred) : null;
}

/**
 * 用整队状态评价候选：优先保住已有核心的激活/强化，再保附加盟约，
 * 尚未成型的盟约只给有限进度分，超过目标门槛的人数不继续加分。
 * 与 covenantStats 共用门槛来源，并计入调和、独行、精锐和装备赋予的盟约。
 */
function createCountScorer(
  ops: readonly PlanOp[],
  layers: Layers,
  bans: ReadonlySet<string> = new Set(),
  options: LineupEvaluationOptions = {},
  before = covenantStats(ops, layers, options.reserve, options.bannedCovenants),
  coverage?: readonly number[],
): (counts: Uint8Array, roles?: number) => number {
  const main = evaluationGoal(ops, bans, options.goal);
  const build =
    options.build === undefined && main
      ? recommendedBuild(main.covenant)
      : options.build;
  const support = new Set(build?.addons);
  const original = new Map(before.map((stat) => [stat.name, stat]));
  const goals = COV_RULES.map((rule) => {
    const was = original.get(rule.name);
    return {
      ...rule,
      banned: bans.has(rule.name),
      deferProgress:
        options.deferMainBonusProgress &&
        main?.covenant === rule.name &&
        main.target === rule.bonusNeed,
      activation: was?.active
        ? rule.core
          ? 1000
          : 120
        : main?.covenant === rule.name || (!main && rule.core)
          ? 90
          : support.has(rule.name)
            ? 40
            : 12,
      bonus: was?.bonusActive ? (rule.core ? 700 : 80) : rule.core ? 50 : 8,
      // 主轴每补一名都有明确收益，不能在三人激活后把四、五人的进度截断。
      // 附加盟约的开门收益仍保留，但不足以单独压过主轴的一个成型位置。
      progress:
        main?.covenant === rule.name
          ? 200 * main.target
          : was
            ? rule.core
              ? 30
              : 10
            : 1,
      target:
        main?.covenant === rule.name
          ? main.target
          : was?.active
            ? rule.bonusNeed || rule.need
            : rule.need,
    };
  });
  return (counts, roles = 0) => {
    let score = 0;
    let extraCoreCount = 0;
    for (const booster of CORE_BOOSTERS) {
      const goal = goals[booster.index];
      const count = counts[booster.index];
      if (
        !goal.banned &&
        count >= goal.need &&
        (goal.maxCount === undefined || count <= goal.maxCount)
      ) {
        extraCoreCount += booster.amount;
      }
    }
    for (let i = 0; i < goals.length; i++) {
      const goal = goals[i],
        members = counts[i];
      if (!members || goal.banned) continue;
      const count = members + (goal.core ? extraCoreCount : 0);
      if (goal.maxCount !== undefined && count > goal.maxCount) continue;
      const active = count >= goal.need;
      const bonus =
        active &&
        (goal.bonusNeed
          ? count >= goal.bonusNeed
          : goal.bonusLayers > 0 &&
            (layers[goal.name] ?? 0) >= goal.bonusLayers);
      if (coverage && active) {
        roles |= goal.roles;
        if (bonus) roles |= goal.bonusRoles;
      }
      score += (active ? goal.activation : 0) + (bonus ? goal.bonus : 0);
      score += (goal.progress * Math.min(count, goal.target)) / goal.target;
      // 尚未开出任何新效果的中间位仍保留大部分主轴分；跨到强化门槛时恢复全部分数。
      if (goal.deferProgress && active && count < goal.bonusNeed) {
        score -= 30 * (count - goal.need);
      }
    }
    return score + (coverage?.[roles] ?? 0);
  };
}

/** 新人保留该位置的装备；精锐和原干员的核心标记清除，备选不计入实际阵容。 */
function replacement(slot: PlanOp, name: string): PlanOp {
  return {name, elite: false, core: false, eq: [...slot.eq], alt: []};
}
function slotAffinity(slot: PlanOp, op: Operator): number {
  const original = ACTIVE_PLAN_OPERATOR[slot.name],
    alt = slot.alt.indexOf(op.name);
  // type 是叠层/作战/整备等特质类型，不是职业或战力评级。
  return (
    (alt >= 0 ? 6 - alt : 0) +
    (op.type === original.type ? 1.5 : 0) -
    Math.abs(op.tier - planSlotTier(slot)) * 0.45
  );
}
function changedCovenants(
  before: readonly CovenantStat[],
  after: readonly CovenantStat[],
  goal: LineupGoal | null,
): CovenantChange[] {
  const previous = new Map(before.map((stat) => [stat.name, stat]));
  const current = new Map(after.map((stat) => [stat.name, stat]));
  // 遍历完整盟约表，包含换人后彻底消失的盟约；仅遍历 after 会漏报这种损失。
  return ALL_COVENANTS.flatMap((covenant) => {
    const was = previous.get(covenant),
      next = current.get(covenant);
    // 三人混搭达标后，第四、五人没有主轴进度分；真正的六人强化仍由 bonus 报出。
    const belowGoal =
      !goal || covenant !== goal.covenant || (was?.count ?? 0) < goal.target;
    const kind: CovenantChange['kind'] | null =
      was?.active && !next?.active
        ? 'off'
        : was?.bonusActive && !next?.bonusActive
          ? 'weaken'
          : next?.active && !was?.active
            ? 'on'
            : next?.bonusActive && !was?.bonusActive
              ? 'bonus'
              : next &&
                  !next.broken &&
                  next.next > 0 &&
                  belowGoal &&
                  next.count > (was?.count ?? 0)
                ? 'up'
                : null;
    return kind ? [{covenant, kind, before: was, after: next}] : [];
  });
}

/**
 * 为一份原阵容创建可复用的评估器，供流派补位与局内抓取共用。
 * ops 是变更前的上场阵容，layers 是已知层数（缺省按 0），options 提供主轴、禁用和整备区；
 * 返回函数接收候选阵容与变更后的整备区（省略则保持原整备区），
 * 输出相对收益、盟约状态和得失，不修改输入。原阵容或层数变化后应重新创建。
 * 候选范围、同名合成价值、策略偏好以及换人时装备是否继承，由调用场景决定。
 * 主轴/配合取自 data/builds.ts 已注明来源的预设；分值是推荐优先级，不是游戏属性或胜率。
 */
export function createLineupEvaluator(
  ops: readonly PlanOp[],
  layers: Layers = {},
  options: LineupEvaluationOptions = {},
): (next: readonly PlanOp[], reserve?: readonly PlanOp[]) => LineupEvaluation {
  const before = covenantStats(
    ops,
    layers,
    options.reserve,
    options.bannedCovenants,
  );
  const bans = options.bannedCovenants ?? new Set<string>();
  const goal = evaluationGoal(ops, bans, options.goal);
  const build =
    options.build === undefined && goal
      ? recommendedBuild(goal.covenant)
      : options.build;
  const scoreCounts = createCountScorer(
    ops,
    layers,
    bans,
    {...options, goal, build: build ?? null},
    before,
  );
  const initial = scoreCounts(lineupCounts(ops, options.reserve));
  const carries = new Set(build?.carries);
  // 局内已有适用卡表时，换下核心输出也要扣回完整的位置价值。
  const carryWeight = options.build ? 40 : 20;
  const carrierCount = (lineup: readonly PlanOp[]) =>
    new Set(
      lineup.filter((slot) => carries.has(slot.name)).map((slot) => slot.name),
    ).size;
  const initialCarriers = carrierCount(ops);
  return (next, reserve = options.reserve) => {
    const stats = covenantStats(next, layers, reserve, options.bannedCovenants);
    const changes = changedCovenants(before, stats, goal);
    const carrierGain = carrierCount(next) - initialCarriers;
    const score =
      scoreCounts(lineupCounts(next, reserve)) -
      initial +
      carrierGain * carryWeight;
    const improves =
      score > 0 &&
      (carrierGain > 0 ||
        changes.some(
          (change) =>
            change.kind === 'on' ||
            change.kind === 'bonus' ||
            (change.kind === 'up' &&
              (!!change.before || change.covenant === goal?.covenant)),
        ));
    return {score, improves, stats, changes};
  };
}

// 留出评估时也要隔离主轴目标、核心输出和附加偏好，不能从全局预设偷看到答案。
function planningOptions(
  ops: readonly PlanOp[],
  bans: ReadonlySet<string>,
  context: PlannerContext,
): LineupEvaluationOptions {
  const options: LineupEvaluationOptions = {bannedCovenants: bans};
  if (context.references) {
    const main = inferPrimaryCovenant(
      ops.filter((slot) => !isBanned(slot.name, bans)),
    );
    if (main && !context.references.some((guide) => guide.name === main)) {
      options.goal = {covenant: main, target: 6};
      options.build = null;
    }
  }
  return options;
}

/** 加人后比较盟约、基础职能和攻略配合。传入本局禁池时忽略缺席者，Box 只影响同分顺序。 */
export function suggestions(
  ops: readonly PlanOp[],
  limit = 8,
  layers: Layers = {},
  box?: Readonly<OperatorBox>,
  context: PlannerContext = {},
): Suggestion[] {
  if (ops.length >= MAX_OPS) return [];
  const bans = context.bannedCovenants ?? new Set<string>();
  const field = activePlanOps(ops).filter((slot) => !isBanned(slot.name, bans));
  const taken = new Set(ops.map((slot) => slot.name));
  const evaluate = createLineupEvaluator(
    field,
    layers,
    planningOptions(field, bans, context),
  );
  const match = matchGuides(field, bans, context);
  const balanced = context.mode !== 'covenants';
  const initial = fieldMask(field, covenantStats(field, layers, [], bans));
  const coverage = coverageScores(initial);
  const boxAffinity = createBoxAffinityScorer(box);
  const candidates = OPERATORS.filter(
    (op) => !taken.has(op.name) && !isBanned(op.name, bans),
  ).flatMap((op) => {
    const next = [...field, newSlot(op.name)];
    const evaluation = evaluate(next);
    const roles = balanced ? fieldMask(next, evaluation.stats) : initial;
    const guide = match(op.name);
    const score =
      evaluation.score + (coverage[roles] - coverage[initial]) + guide.score;
    // 早期不因泛用职能把无关干员塞满名单，成型阶段允许只补真实缺口。
    const fillsGap = field.length >= 4 && (roles & ~initial) !== 0;
    if (score <= 0 || (!evaluation.improves && !fillsGap && guide.score < 16))
      return [];
    const reasons = roleLabels(initial, roles);
    if (guide.reason) reasons.push(guide.reason);
    return [
      {
        op,
        score,
        filled: roles & ~initial,
        reasons,
        boxScore: boxAffinity(op),
        gains: evaluation.changes.map(({covenant, kind}) => ({
          covenant,
          kind,
        })),
      },
    ];
  });
  const compare = (
    a: (typeof candidates)[number],
    b: (typeof candidates)[number],
  ) =>
    b.score - a.score ||
    b.boxScore - a.boxScore ||
    a.op.tier - b.op.tier ||
    OP_INDEX.get(a.op.name)! - OP_INDEX.get(b.op.name)!;
  candidates.sort(compare);
  // 同一缺口保留一个首选和一个备选的完整加分，避免整页都在补同一个职能。
  // 同分者共享名次，Box 只在并列时影响先后，不改变分数。
  if (balanced && field.length >= 4) {
    const seen = new Map<number, Set<number>>();
    for (const item of candidates) {
      if (!item.filled) continue;
      const ranks = seen.get(item.filled) ?? new Set<number>();
      ranks.add(item.score);
      seen.set(item.filled, ranks);
      if (ranks.size > 2) item.score -= coverage[item.filled];
    }
    candidates.sort(compare);
  }
  return candidates
    .filter((item) => item.score > 0)
    .slice(0, limit)
    .map(({op, score, gains, reasons}) => ({op, score, gains, reasons}));
}

/** 备选带上换人后确实能补回的基础职能及最匹配的攻略依据。 */
export interface AlternateSuggestion {
  op: Operator;
  reasons: string[];
}

/** 按原位装备模拟实际替换，排除主选、已选备选和禁池，返回最多 limit 个候选及理由。 */
export function alternateSuggestions(
  slot: PlanOp,
  ops: readonly PlanOp[],
  limit = 8,
  layers: Layers = {},
  box?: Readonly<OperatorBox>,
  context: PlannerContext = {},
): AlternateSuggestion[] {
  if (!ACTIVE_PLAN_OPERATOR[slot.name]) return [];
  const bans = context.bannedCovenants ?? new Set<string>();
  const taken = new Set([slot.name, ...ops.map((op) => op.name), ...slot.alt]);
  const without = activePlanOps(ops).filter(
    (s) => s.name !== slot.name && !isBanned(s.name, bans),
  );
  const field = [...without, slot];
  const initial = fieldMask(field, covenantStats(field, layers));
  const remaining = fieldMask(
    without,
    covenantStats(without, layers, [], bans),
  );
  const coverage =
    context.mode === 'covenants' ? undefined : coverageScores(initial);
  const match = matchGuides(without, bans, context);
  const evaluate = createCountScorer(
    field,
    layers,
    bans,
    planningOptions(field, bans, context),
  );
  const boxAffinity = createBoxAffinityScorer(box);
  return OPERATORS.filter(
    (op) => !taken.has(op.name) && !isBanned(op.name, bans),
  )
    .map((op) => {
      const lineup = [...without, replacement(slot, op.name)];
      const roles = coverage
        ? fieldMask(lineup, covenantStats(lineup, layers, [], bans))
        : remaining;
      const guide = match(op.name, slot.name);
      const reasons = roleLabels(remaining, roles, initial);
      if (guide.reason) reasons.push(guide.reason);
      return {
        op,
        reasons,
        score:
          evaluate(lineupCounts(lineup)) +
          slotAffinity(slot, op) +
          (coverage?.[roles] ?? 0) +
          guide.score,
        boxScore: boxAffinity(op),
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.boxScore - a.boxScore ||
        OP_INDEX.get(a.op.name)! - OP_INDEX.get(b.op.name)!,
    )
    .slice(0, limit)
    .map(({op, reasons}) => ({op, reasons}));
}

/** 兼容只读取干员名单的调用方，排序与带理由的备选相同。 */
export function alternatesFor(
  slot: PlanOp,
  ops: readonly PlanOp[],
  limit = 8,
  layers: Layers = {},
  box?: Readonly<OperatorBox>,
  context: PlannerContext = {},
): Operator[] {
  return alternateSuggestions(slot, ops, limit, layers, box, context).map(
    ({op}) => op,
  );
}

/* ---------- 盟约被 ban ---------- */
export interface BanPick {
  name: string;
  replaces: string;
  alts: string[];
  gains: string[];
  reasons: string[];
}
export interface BanResult {
  removed: string[];
  picks: BanPick[];
  ops: PlanOp[];
  /** 原本激活、换人后失效的盟约；被 ban 的盟约不计。 */
  lost: string[];
}
type ReplacementCandidate = {
  name: string;
  bit: bigint;
  covenants: number[];
  roles: number;
  affinity: number;
  boxScore: number;
};
type ReplacementSearch = {
  choices: string[];
  counts: Uint8Array;
  used: bigint;
  roles: number;
  affinity: number;
  boxScore: number;
  score: number;
};
const REPLACEMENT_BEAM = 24;
// 只剩两处时，当前赛季所有合法有序组合都在预算内。后续赛季扩容仍有上限。
const MAX_EXACT_REPLACEMENT_PAIRS = 20_000;

/** 最后一位无需保留下一层。复用人数数组，只为最终胜出者分配一份选择列表。 */
function finishReplacements(
  beam: readonly ReplacementSearch[],
  candidates: readonly ReplacementCandidate[],
  evaluate: (counts: Uint8Array, roles: number) => number,
): string[] {
  let bestState = beam[0];
  let bestName = '';
  let bestScore = -Infinity;
  let bestBox = -Infinity;
  for (const state of beam) {
    const counts = state.counts.slice();
    for (const candidate of candidates) {
      if (state.used & candidate.bit) continue;
      for (const index of candidate.covenants) counts[index]++;
      const score =
        evaluate(counts, state.roles | candidate.roles) +
        (state.affinity + candidate.affinity);
      for (const index of candidate.covenants) counts[index]--;
      const boxScore = state.boxScore + candidate.boxScore;
      if (score > bestScore || (score === bestScore && boxScore > bestBox)) {
        bestScore = score;
        bestBox = boxScore;
        bestState = state;
        bestName = candidate.name;
      }
    }
  }
  // 同一层的已用人数相同；无合法组合时全层均已用光干员，沿用最佳前缀。
  return [...bestState.choices, bestName];
}

/**
 * 两个自动空位在 20,000 个有序组合以内遍历完整名单，否则每层保留 24 套阵容。
 * forced 先锁定并预留干员，避免前面的自动推荐抢走后面手选的人；
 * layers 参与强化门槛计算。返回原站位顺序，保留装备，排除被 ban 与重复干员。
 * 整队职能按并集计分。context 可限制参考攻略，禁池始终以 bans 参数为准。不修改输入。
 */
export function banReplace(
  savedOps: readonly PlanOp[],
  bans: readonly string[],
  forced: Readonly<Record<string, string>> = {},
  layers: Layers = {},
  box?: Readonly<OperatorBox>,
  context: PlannerContext = {},
): BanResult {
  const ops = activePlanOps(savedOps);
  const banned = new Set(bans);
  const removed = ops.filter((slot) => isBanned(slot.name, banned));
  if (!removed.length)
    return {
      removed: [],
      picks: [],
      lost: [],
      ops: ops.map((slot) => ({
        ...slot,
        eq: [...slot.eq],
        alt: slot.alt.filter((name) => !isBanned(name, banned)),
      })),
    };
  const kept = ops.filter((slot) => !isBanned(slot.name, banned));
  const originalStats = covenantStats(ops, layers);
  const original = fieldMask(ops, originalStats);
  const coverage =
    context.mode === 'covenants' ? undefined : coverageScores(original);
  const evaluate = createCountScorer(
    ops,
    layers,
    banned,
    planningOptions(ops, banned, context),
    originalStats,
    coverage,
  );
  const boxAffinity = createBoxAffinityScorer(box);
  const taken = new Set(kept.map((slot) => slot.name));
  const assignments = new Map<string, string>();
  // 先处理全部有效手选；同名冲突按原站位顺序保留一个，UI 会把最新选择设为唯一锁定。
  for (const slot of removed) {
    const name = forced[slot.name];
    if (OPERATOR[name] && !isBanned(name, banned) && !taken.has(name)) {
      assignments.set(slot.name, name);
      taken.add(name);
    }
  }
  const seeded = [
    ...kept,
    ...removed
      .filter((slot) => assignments.has(slot.name))
      .map((slot) => replacement(slot, assignments.get(slot.name)!)),
  ];
  const pending = removed
    .filter((slot) => !assignments.has(slot.name))
    .sort(
      (a, b) =>
        planSlotTier(b) - planSlotTier(a) ||
        (OP_INDEX.get(a.name) ?? OPERATORS.length) -
          (OP_INDEX.get(b.name) ?? OPERATORS.length),
    );
  const available = OPERATORS.filter(
    (op) => !taken.has(op.name) && !isBanned(op.name, banned),
  );
  const match = matchGuides(seeded, banned, context);
  const finalSize = seeded.length + Math.min(available.length, pending.length);
  // 在循环外算好每个位置的职能，人数评分器再根据组合补入激活的盟约职能。
  const slotRoles = (slots: readonly PlanOp[]) =>
    coverage ? fieldMask(slots, [], finalSize) : 0;
  const counts = lineupCounts(seeded);
  let beam: ReplacementSearch[] = [
    {
      choices: [],
      counts,
      used: 0n,
      roles: slotRoles(seeded),
      affinity: 0,
      boxScore: 0,
      score: evaluate(counts),
    },
  ];
  const width =
    pending.length === 2 &&
    available.length > REPLACEMENT_BEAM &&
    available.length * (available.length - 1) <= MAX_EXACT_REPLACEMENT_PAIRS
      ? available.length
      : REPLACEMENT_BEAM;
  let choices: string[] = [];
  for (const [depth, slot] of pending.entries()) {
    const candidates: ReplacementCandidate[] = available.map((op) => {
      const next = replacement(slot, op.name);
      return {
        name: op.name,
        bit: OP_BITS[OP_INDEX.get(op.name)!],
        covenants: slotCovenants(next),
        roles: slotRoles([next]),
        affinity: slotAffinity(slot, op) + match(op.name, slot.name).score,
        boxScore: boxAffinity(op),
      };
    });
    if (depth === pending.length - 1) {
      choices = finishReplacements(beam, candidates, evaluate);
      break;
    }
    const expanded: ReplacementSearch[] = [];
    for (const state of beam) {
      let added = false;
      for (const candidate of candidates) {
        if (state.used & candidate.bit) continue;
        const next = state.counts.slice();
        for (const index of candidate.covenants) next[index]++;
        const affinity = state.affinity + candidate.affinity;
        const roles = state.roles | candidate.roles;
        expanded.push({
          roles,
          choices: [...state.choices, candidate.name],
          counts: next,
          used: state.used | candidate.bit,
          affinity,
          boxScore: state.boxScore + candidate.boxScore,
          score: evaluate(next, roles) + affinity,
        });
        added = true;
      }
      // 候选全部耗尽时保留未填空位，不能重用干员或偷偷引入被 ban 的干员。
      if (!added) expanded.push({...state, choices: [...state.choices, '']});
    }
    expanded.sort((a, b) => b.score - a.score || b.boxScore - a.boxScore);
    const seen = new Map<bigint, Set<string>>();
    beam = [];
    for (const state of expanded) {
      const signature = state.roles + '/' + state.counts.join(',');
      const variants = seen.get(state.used) ?? new Set<string>();
      if (variants.has(signature)) continue;
      variants.add(signature);
      seen.set(state.used, variants);
      beam.push(state);
      if (beam.length >= width) break;
    }
  }
  pending.forEach((slot, index) => {
    const name = choices[index];
    if (name) assignments.set(slot.name, name);
  });
  const selected = new Set([
    ...kept.map((slot) => slot.name),
    ...assignments.values(),
  ]);
  const result = ops.flatMap((slot) => {
    const name = assignments.get(slot.name);
    if (isBanned(slot.name, banned) && !name) return [];
    return [
      {
        ...(name ? replacement(slot, name) : slot),
        eq: [...slot.eq],
        alt: slot.alt.filter(
          (alt) =>
            alt !== (name ?? slot.name) &&
            !selected.has(alt) &&
            !isBanned(alt, banned),
        ),
      },
    ];
  });
  const finalStats = covenantStats(result, layers, [], banned);
  const finalRoles = fieldMask(result, finalStats);
  const picks = removed.flatMap((slot) => {
    const name = assignments.get(slot.name);
    if (!name) return [];
    const without = result.filter((op) => op.name !== name);
    const stats = covenantStats(without, layers, [], banned);
    const reasons = roleLabels(fieldMask(without, stats), finalRoles, original);
    const evidence = match(name, slot.name);
    if (evidence.reason && !taken.has(name)) reasons.push(evidence.reason);
    const withoutStats = new Map(stats.map((stat) => [stat.name, stat]));
    const gains = finalStats
      .filter(
        (stat) =>
          !stat.broken &&
          ((stat.active && !withoutStats.get(stat.name)?.active) ||
            (stat.bonusActive && !withoutStats.get(stat.name)?.bonusActive)),
      )
      .map((stat) => stat.name);
    const remainingRoles = slotRoles(without);
    const alternatives = OPERATORS.filter(
      (op) => !selected.has(op.name) && !isBanned(op.name, banned),
    )
      .map((op) => {
        const next = replacement(slot, op.name);
        return {
          name: op.name,
          score:
            evaluate(
              lineupCounts([...without, next]),
              remainingRoles | slotRoles([next]),
            ) +
            slotAffinity(slot, op) +
            match(op.name, slot.name).score,
          boxScore: boxAffinity(op),
        };
      })
      .sort((a, b) => b.score - a.score || b.boxScore - a.boxScore)
      .slice(0, MAX_ALT)
      .map((candidate) => candidate.name);
    return [{name, replaces: slot.name, alts: alternatives, gains, reasons}];
  });
  const active = new Set(
    finalStats.filter((stat) => stat.active).map((stat) => stat.name),
  );
  return {
    removed: removed.map((slot) => slot.name),
    picks,
    ops: result,
    lost: originalStats
      .filter(
        (stat) =>
          stat.active && !banned.has(stat.name) && !active.has(stat.name),
      )
      .map((stat) => stat.name),
  };
}
