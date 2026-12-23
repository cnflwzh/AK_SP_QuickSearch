/**
 * 数据入口：从当前赛季定义导出各数据表，并提供按名称查找、按盟约筛选与规则衍生索引。
 * 页面代码只从这里 import，不直接引用单个赛季数据文件。
 */
import {CURRENT_SEASON} from './season.ts';
export {LEGACY_SEASON_ID, REGISTERED_SEASON_IDS} from './seasons/catalog.ts';
import type {
  AdditionalOperator,
  Bounty,
  Build,
  BuildField,
  CombatRole,
  CombatRoleMeta,
  CoreBuild,
  Covenant,
  CreditMilestone,
  CycleReward,
  Difficulty,
  DispatchLevel,
  EnemyTerm,
  Equipment,
  EquipmentCombo,
  HeadcountBreakpoint,
  LayerBreakpoint,
  Leader,
  LeaderBattlefield,
  LeaderMapConfig,
  MixedBuild,
  MovementBranches,
  Operator,
  OperatorSellMechanics,
  OperatorSkillMeta,
  OperatorSkillProfile,
  OwnOperatorBonus,
  SeasonMeta,
  SkillNumber,
  SoloLevel,
  Strategy,
  TierStats,
  TrainingType,
} from './types.ts';

export type * from './types.ts';
export {BATTLE_FACTOR_HINT, formatBattleFactor} from './training.ts';

const byName = <T extends {readonly name: string}>(
  list: readonly T[],
): Readonly<Record<string, T>> =>
  Object.fromEntries(list.map((item) => [item.name, item]));

// 公共查询允许外部名称，排除原型键并把缺失显式返回给调用方。
const own = <T>(
  table: Readonly<Record<string, T>>,
  key: string,
): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

export const SEASON_META: SeasonMeta = CURRENT_SEASON.meta;
export const PINYIN_OVERRIDES: Readonly<Record<string, readonly string[]>> =
  SEASON_META.pinyinOverrides;
export const SHARE_OPERATOR_IDS: readonly number[] =
  SEASON_META.shareOperatorIds;

export const OPERATORS: readonly Operator[] = CURRENT_SEASON.operators;
/** 自选与替补按身份单列，固定商店与阵容推荐只使用 OPERATORS。 */
export const ADDITIONAL_OPERATORS = CURRENT_SEASON.additionalOperators ?? [];
export const ADDITIONAL_OPERATOR: Readonly<Record<string, AdditionalOperator>> =
  byName(ADDITIONAL_OPERATORS);
export const OPERATOR_SKILLS: Readonly<Record<string, OperatorSkillProfile>> =
  CURRENT_SEASON.operatorSkills ?? {};
export const SELECTION_LIMITS = CURRENT_SEASON.selectionLimits ?? [];
export const OPERATOR_TYPES: readonly string[] =
  CURRENT_SEASON.rules.operatorTypes.map((item) => item.label);
export const OPERATOR_TYPE_IDS: Readonly<Record<string, string>> =
  Object.fromEntries(
    CURRENT_SEASON.rules.operatorTypes.map((item) => [item.id, item.label]),
  );
export const RECRUIT_EXAMPLES = CURRENT_SEASON.rules.recruitExamples;
export const OPERATOR_TRIGGERS: readonly (readonly [
  label: string,
  tags: readonly string[],
])[] = CURRENT_SEASON.rules.operatorTriggers;

export const COMBAT_ROLES: readonly CombatRoleMeta[] =
  CURRENT_SEASON.rules.combatRoles;
export const COMBAT_ROLE_LABELS: readonly CombatRole[] = COMBAT_ROLES.map(
  (role) => role.label,
);
export const COMBAT_ROLE_IDS: Readonly<Record<string, CombatRole>> =
  Object.fromEntries(COMBAT_ROLES.map((role) => [role.id, role.label]));

export function rolesForTraining(trainingName: string): CombatRole[] {
  return COMBAT_ROLES.filter((role) =>
    role.trainingTypes?.includes(trainingName),
  ).map((role) => role.label);
}

/** 返回该干员在指定赛季精锐状态下已解锁的职能。 */
export function operatorRolesAtElite(
  operator: Operator,
  elite: boolean,
): readonly CombatRole[] {
  const roles = operator.roles ?? [];
  const eliteOnly = operator.eliteOnlyRoles;
  return elite || !eliteOnly?.length
    ? roles
    : roles.filter((role) => !eliteOnly.includes(role));
}

export function operatorsWithRoles(roles: readonly CombatRole[]): Operator[] {
  if (!roles.length) return [];
  const wanted = new Set(roles);
  return OPERATORS.filter((op) => op.roles?.some((r) => wanted.has(r)));
}

export function equipmentWithRoles(roles: readonly CombatRole[]): Equipment[] {
  if (!roles.length) return [];
  const wanted = new Set(roles);
  return EQUIPMENT.filter((eq) => eq.roles?.some((r) => wanted.has(r)));
}

const triggerTags = new Map(OPERATOR_TRIGGERS);

/** 按当前显示的初始 / 精锐特质匹配时机；空名称不过滤，未知名称不匹配，不修改干员数据。 */
export function matchesOperatorTrigger(
  operator: Operator,
  trigger: string,
  elite = false,
): boolean {
  if (!trigger) return true;
  const text = elite ? operator.elite : operator.trait;
  return triggerTags.get(trigger)?.some((tag) => text.includes(tag)) ?? false;
}

export const EQUIPMENT: readonly Equipment[] = CURRENT_SEASON.equipment;
export const EQUIPMENT_COMBOS: readonly EquipmentCombo[] =
  CURRENT_SEASON.equipmentCombos;
/** 成品名称 → 两件材料与成品；装备列表和卡片共用，同一成品只计一次。 */
export const EQUIPMENT_RECIPES: Readonly<Record<string, EquipmentCombo>> =
  Object.fromEntries(EQUIPMENT_COMBOS.map((recipe) => [recipe[2], recipe]));

export const COMPANION_EQUIP_NAME: string =
  EQUIPMENT.find((eq) => eq.mechanics?.grantsCompanionCovenant)?.name ?? '';
export const DEPLOYMENT_BONUS_EQUIP: Equipment | undefined = EQUIPMENT.find(
  (eq) => (eq.mechanics?.deploymentSlotBonus ?? 0) > 0,
);

export const STRATEGY_CATEGORIES: readonly string[] =
  CURRENT_SEASON.strategyCategories.map((item) => item.label);
export const STRATEGY_CATEGORY_IDS = CURRENT_SEASON.strategyCategories.map(
  (item) => item.id,
);
export const STRATEGIES: readonly Strategy[] = CURRENT_SEASON.strategies;

export const COVENANTS: Readonly<Record<string, Covenant>> =
  CURRENT_SEASON.covenants;
/** 核心盟约：3 人激活，6 名不同干员触发强化 */
export const CORE_COVENANTS: readonly string[] = Object.entries(COVENANTS)
  .filter(([, cov]) => cov.kind === 'core')
  .map(([name]) => name);
/** 附加盟约：1–3 人激活，层数或人数里程碑触发强化 */
export const ADDON_COVENANTS: readonly string[] = Object.entries(COVENANTS)
  .filter(([, cov]) => cov.kind === 'addon')
  .map(([name]) => name);
/** 全部盟约名，核心在前 */
export const ALL_COVENANTS: readonly string[] = [
  ...CORE_COVENANTS,
  ...ADDON_COVENANTS,
];

export const COVENANT_IDS: Readonly<Record<string, string>> =
  Object.fromEntries(
    Object.entries(COVENANTS).map(([name, cov]) => [cov.id, name]),
  );
export const DEFAULT_COVENANT_ID =
  own(COVENANTS, SEASON_META.defaultCovenant)?.id ?? '';

export const isCoreCovenant = (name: string): boolean =>
  own(COVENANTS, name)?.kind === 'core';

/** 盟约主题色；附加盟约没有专属色，返回 fallback */
export const covenantColor = (name: string, fallback: string): string =>
  own(COVENANTS, name)?.color || fallback;

export const LAYER_BREAKPOINTS: Readonly<
  Record<string, readonly LayerBreakpoint[]>
> = Object.fromEntries(
  Object.entries(COVENANTS)
    .filter(([, cov]) => cov.layerBreakpoints?.length)
    .map(([name, cov]) => [name, cov.layerBreakpoints!]),
);

export const CYCLE_REWARDS: Readonly<Record<string, CycleReward>> =
  Object.fromEntries(
    Object.entries(COVENANTS)
      .filter(([, cov]) => cov.cycleReward)
      .map(([name, cov]) => [name, cov.cycleReward!]),
  );

/** 固定展示顺序，不随输入、是否达标或概率变化重新排序。 */
export const COMMON_LAYER_COVENANTS: readonly string[] = Object.entries(
  COVENANTS,
)
  .filter(([, cov]) => cov.commonLayerOrder !== undefined)
  .sort(([, a], [, b]) => a.commonLayerOrder! - b.commonLayerOrder!)
  .map(([name]) => name);

export const HEADCOUNT_BREAKPOINTS: readonly HeadcountBreakpoint[] =
  Object.entries(COVENANTS)
    .filter(([, cov]) => cov.headcountBreakpoint)
    .map(([covenant, cov]) => ({covenant, ...cov.headcountBreakpoint!}))
    .sort(
      (a, b) =>
        (a.order ?? Number.MAX_SAFE_INTEGER) -
        (b.order ?? Number.MAX_SAFE_INTEGER),
    );

/** 附加的生效条件，对应 COVENANTS.scaling 的索引；不依赖解析展示文案。 */
export const SCALING_CONDITIONS: Readonly<
  Record<string, Readonly<Record<number, string>>>
> = Object.fromEntries(
  Object.entries(COVENANTS).flatMap(([name, cov]) => {
    const entries = cov.scaling
      .map((s, index) => [index, s.condition] as const)
      .filter((entry): entry is readonly [number, string] => Boolean(entry[1]));
    return entries.length ? [[name, Object.fromEntries(entries)]] : [];
  }),
);

export const RESTRICTED_MODE_COVENANTS: readonly string[] =
  ALL_COVENANTS.filter((name) => COVENANTS[name]?.restrictedModeAbsent);

export const RESERVE_COVENANTS: ReadonlySet<string> = new Set(
  ALL_COVENANTS.filter((name) => COVENANTS[name]?.mechanics?.countsReserve),
);

export const BANNABLE_COVENANTS: readonly string[] = ALL_COVENANTS.filter(
  (name) => COVENANTS[name]?.mechanics?.countMode !== 'fieldElites',
);

export const isBannableCovenant = (name: string): boolean =>
  Object.hasOwn(COVENANTS, name) &&
  COVENANTS[name]?.mechanics?.countMode !== 'fieldElites';

export const CORE_BUILDS: Readonly<Record<string, CoreBuild>> =
  CURRENT_SEASON.coreBuilds;
export const MIXED_BUILDS: readonly MixedBuild[] = CURRENT_SEASON.mixedBuilds;
export const MIXED_BUILD_IDS: Readonly<Record<string, string>> =
  Object.fromEntries(MIXED_BUILDS.map((build) => [build.id, build.name]));
export const DEFAULT_BUILD_ID: string =
  own(COVENANTS, SEASON_META.defaultBuild)?.id ??
  MIXED_BUILDS.find((build) => build.name === SEASON_META.defaultBuild)?.id ??
  SEASON_META.defaultBuild;

export const TIER_LABELS: readonly string[] = CURRENT_SEASON.rules.tierLabels;
export const TIERS: readonly number[] = CURRENT_SEASON.rules.tiers;
export const DISPATCH_LEVELS: readonly DispatchLevel[] =
  CURRENT_SEASON.rules.dispatchLevels;
export const DISPATCH_MODES: readonly string[] =
  CURRENT_SEASON.rules.dispatchModes;
export const DISPATCH_BY_MODE: readonly (readonly DispatchLevel[])[] =
  CURRENT_SEASON.rules.dispatchByMode;
export const TIER_STATS: readonly TierStats[] = CURRENT_SEASON.rules.tierStats;
export const OWN_OPERATOR_BONUS: readonly OwnOperatorBonus[] =
  CURRENT_SEASON.rules.ownOperatorBonus;
export const BORROW_LIMIT: number = CURRENT_SEASON.rules.borrowLimit;
export const DIFFICULTIES: readonly Difficulty[] =
  CURRENT_SEASON.rules.difficulties;
export const MODES: readonly string[] = CURRENT_SEASON.rules.modes;
export const DECISION_ROUNDS: Readonly<Record<string, readonly number[]>> =
  CURRENT_SEASON.rules.decisionRounds;
export const ROUND_TIME: readonly number[] = CURRENT_SEASON.rules.roundTime;
export const CREDIT: readonly number[] = CURRENT_SEASON.rules.credit;
export const LEADER_CREDIT_BONUS: number =
  CURRENT_SEASON.rules.leaderCreditBonus;
export const CREDIT_CAPS = CURRENT_SEASON.rules.creditCaps;
export const QUICK_CREDIT_MODE = CURRENT_SEASON.rules.quickCreditMode;
export const CREDIT_MILESTONES: readonly CreditMilestone[] =
  CURRENT_SEASON.rules.creditMilestones;
export const SOLO_LEVELS: readonly SoloLevel[] =
  CURRENT_SEASON.rules.soloLevels;
export const TRAINING: readonly TrainingType[] = CURRENT_SEASON.rules.training;
export const ENEMY_ROUND_UPDATE = CURRENT_SEASON.rules.enemyRoundUpdate;
export const ENEMY_GEAR_UPDATE = CURRENT_SEASON.rules.enemyGearUpdate;
export const BOUNTIES: readonly Bounty[] = CURRENT_SEASON.rules.bounties;
export const ENEMY_GLOSSARY: Readonly<Record<string, EnemyTerm>> =
  CURRENT_SEASON.rules.enemyGlossary;

export const LEADER_BATTLEFIELDS: readonly LeaderBattlefield[] =
  CURRENT_SEASON.leaderBattlefields;
export const LEADER_MOVEMENTS: Readonly<Record<string, MovementBranches>> =
  CURRENT_SEASON.leaderMovements;
export const LEADER_MAP: LeaderMapConfig = CURRENT_SEASON.leaderMap;
export const LEADERS: readonly Leader[] = CURRENT_SEASON.leaders;

/** 名称 → 数据 */
export const OPERATOR: Readonly<Record<string, Operator>> = byName(OPERATORS);
const defaultSelectionTier = SELECTION_LIMITS[0]?.tier;
/** 自选棋子只带所属盟约。未指定自选槽时，以本赛季第一个可选等阶估算费用。 */
export const SELECTABLE_PLAN_OPERATORS: readonly Operator[] =
  defaultSelectionTier === undefined
    ? []
    : ADDITIONAL_OPERATORS.filter(
        (op) => op.source !== 'reserve' && !Object.hasOwn(OPERATOR, op.name),
      ).map((op) => ({
        name: op.name,
        avatar: op.avatar,
        covenants: op.covenants,
        tier: defaultSelectionTier,
        stars: 6,
        type: '自选干员',
        trait: '',
        elite: '',
      }));
export const ACTIVE_PLAN_OPERATOR: Readonly<Record<string, Operator>> = {
  ...byName(SELECTABLE_PLAN_OPERATORS),
  ...OPERATOR,
};
export const isSelectablePlanOperator = (name: string): boolean =>
  Object.hasOwn(ACTIVE_PLAN_OPERATOR, name) && !Object.hasOwn(OPERATOR, name);

/** 流派存档可引用现役棋子与同赛季的历史固定池干员。 */
export const PLAN_OPERATOR: Readonly<Record<string, Operator>> = {
  ...byName(CURRENT_SEASON.historicalOperators ?? []),
  ...ACTIVE_PLAN_OPERATOR,
};
/** 给定流派干员名，仅在有历史记录且当前固定池已移出时返回 true。 */
export const isRetiredPlanOperator = (name: string): boolean =>
  Object.hasOwn(PLAN_OPERATOR, name) &&
  !Object.hasOwn(ACTIVE_PLAN_OPERATOR, name);
export const EQUIP: Readonly<Record<string, Equipment>> = byName(EQUIPMENT);
export const STRATEGY: Readonly<Record<string, Strategy>> = byName(STRATEGIES);
export const LEADER: Readonly<Record<string, Leader>> = byName(LEADERS);

/** 干员基础购买价；特质改价优先于等阶基础价。未配置的等阶抛出 RangeError。 */
export function operatorPrice(
  operator: Pick<Operator, 'name' | 'tier'> & {readonly price?: number},
): number {
  const price =
    operator.price ??
    own(OPERATOR, operator.name)?.price ??
    SEASON_META.tierBasePrices[operator.tier];
  if (price === undefined)
    throw new RangeError('未配置干员等阶的基础购买价：' + operator.tier);
  return price;
}

/** 干员晋升精锐所需张数；特质减张优先于赛季默认张数。 */
export function operatorEliteCopies(
  nameOrOp: string | Pick<Operator, 'name' | 'eliteCopies'>,
): number {
  const name = typeof nameOrOp === 'string' ? nameOrOp : nameOrOp.name;
  const override =
    typeof nameOrOp === 'string' ? undefined : nameOrOp.eliteCopies;
  return (
    override ??
    own(OPERATOR, name)?.eliteCopies ??
    SEASON_META.defaultEliteCopies
  );
}

/** 干员特殊售出机制配置；普通干员返回 undefined（默认售出价 1）。 */
export function operatorSellMechanics(
  nameOrOp: string | Pick<Operator, 'name' | 'sellMechanics'>,
): OperatorSellMechanics | undefined {
  const name = typeof nameOrOp === 'string' ? nameOrOp : nameOrOp.name;
  const override =
    typeof nameOrOp === 'string' ? undefined : nameOrOp.sellMechanics;
  return override ?? own(OPERATOR, name)?.sellMechanics;
}

/** 干员基础售出价；特殊售价优先于默认值 1。 */
export function operatorSellPrice(
  nameOrOp: string | Pick<Operator, 'name' | 'sellMechanics'>,
  elite = false,
): number {
  const mech = operatorSellMechanics(nameOrOp);
  if (!mech) return 1;
  return elite ? mech.elite : mech.base;
}

/** 局内推荐是否将该策略视为带有主动触发指令。 */
export const strategyUsesAdvisorCommand = (name: string): boolean =>
  Boolean(own(STRATEGY, name)?.advisor?.commandTrigger);

// 同一赛季的名单固定；列表、速览和发牌出题可以共用索引。
const covenantRosters = new Map<string, Operator[]>();
for (const operator of OPERATORS) {
  for (const covenant of new Set(operator.covenants)) {
    const roster = covenantRosters.get(covenant);
    if (roster) roster.push(operator);
    else covenantRosters.set(covenant, [operator]);
  }
}

/** 按盟约名返回数据表顺序的干员列表；调用方可以独立排序。 */
export const rosterOf = (covenant: string): Operator[] =>
  covenantRosters.get(covenant)?.slice() ?? [];

/**
 * 统计给定阵容中盟约的不同干员人数，重复名称只计一次。
 * @param {string[]} lineup 干员名称列表。
 * @param {string} covenant 盟约名称。
 * @returns {number} 阵容中拥有该盟约的不同干员数。
 */
export const lineupCovenantCount = (
  lineup: readonly string[],
  covenant: string,
): number =>
  [...new Set(lineup)].filter((name) =>
    own(OPERATOR, name)?.covenants.includes(covenant),
  ).length;

/** 全部流派名：核心盟约流派 + 混搭流派 */
export const BUILD_NAMES: readonly string[] = [
  ...Object.keys(CORE_BUILDS),
  ...MIXED_BUILDS.map((b) => b.name),
];

/** 按名称取流派；核心流派的 name 补为盟约名 */
export function buildByName(name: string): Build | undefined {
  const core = own(CORE_BUILDS, name);
  return core
    ? {name, ...core}
    : MIXED_BUILDS.find((build) => build.name === name);
}

/**
 * 推荐了某干员 / 策略 / 装备的流派名。
 * field: 'lineup' | 'strategies' | 'equipment'
 * 干员同时匹配核心流派的 carries。
 */
export function buildsUsing(field: BuildField, name: string): string[] {
  const core = Object.entries(CORE_BUILDS)
    .filter(
      ([, b]) =>
        b[field].includes(name) ||
        (field === 'lineup' && b.carries.includes(name)),
    )
    .map(([covenant]) => covenant);
  const mixed = MIXED_BUILDS.filter((b) => b[field].includes(name)).map(
    (b) => b.name,
  );
  return [...core, ...mixed];
}

export function isValidSkillNumber(
  value: unknown,
  maxSkills = 3,
): value is SkillNumber {
  return (
    (value === 1 || value === 2 || value === 3) &&
    maxSkills >= 1 &&
    value <= maxSkills
  );
}

/** 按干员名读取技能档案（涵盖固定池、历史归档、自选与替补干员）。 */
export const operatorSkillProfile = (
  name: string,
): OperatorSkillProfile | undefined => own(OPERATOR_SKILLS, name);

/** 给定干员名，判断站内是否有可作为开局前通用提示的固定池改技建议。 */
export function hasGeneralOperatorSkillSwap(name: string): boolean {
  const profile = operatorSkillProfile(name);
  return Boolean(
    profile?.defaultSkill &&
    !profile.contextualRecommendation &&
    profile.recommended !== profile.defaultSkill,
  );
}

/** 返回干员对应 1-based 序号的技能元数据；越界或未知返回 undefined。 */
export function operatorSkillMeta(
  name: string,
  index?: number | null,
): OperatorSkillMeta | undefined {
  const profile = operatorSkillProfile(name);
  if (!profile || !isValidSkillNumber(index, profile.skills.length)) return;
  return profile.skills[index - 1];
}

/** 根据技能名称反查干员的技能序号（1–3），供森空岛攻略导入等场景匹配。 */
export function matchOperatorSkillIndex(
  opName: string,
  skillName: string,
): SkillNumber | undefined {
  const trimmed = skillName.trim();
  if (!trimmed) return;
  const profile = operatorSkillProfile(opName);
  const found = profile?.skills.find((item) => item.name === trimmed);
  return found?.index;
}

export interface BuildSkillOverride {
  readonly build: string;
  readonly skill: SkillNumber;
}

/** 汇总内置流派中为某名干员显式指定的特化技能（排除与通用首选相同的项）。 */
export function operatorBuildSkillVariants(
  opName: string,
): readonly BuildSkillOverride[] {
  const profile = operatorSkillProfile(opName);
  if (!profile) return [];
  const results: BuildSkillOverride[] = [];
  for (const [name, build] of Object.entries(CORE_BUILDS)) {
    const skill = build.skills ? own(build.skills, opName) : undefined;
    if (
      isValidSkillNumber(skill, profile.skills.length) &&
      skill !== profile.recommended
    ) {
      results.push({build: name, skill});
    }
  }
  for (const build of MIXED_BUILDS) {
    const skill = build.skills ? own(build.skills, opName) : undefined;
    if (
      isValidSkillNumber(skill, profile.skills.length) &&
      skill !== profile.recommended
    ) {
      results.push({build: build.name, skill});
    }
  }
  return results;
}

export interface ResolvedOperatorSkill {
  readonly profile: OperatorSkillProfile;
  readonly meta: OperatorSkillMeta;
  /** 是否来自槽位指定或流派特化覆写（区别于干员通用首选）。 */
  readonly isOverride: boolean;
  /** 推荐/选定技能是否与固定池系统默认技能不同（提示自持玩家去物资调配处切换）。 */
  readonly differsFromDefault: boolean;
}

/**
 * 解析干员在当前上下文（槽位自定 > 内置流派覆写 > 通用推荐）下的生效技能。
 * asSubstitute 为 true 时返回替补登场锁定的技能。
 */
export function resolveOperatorSkill(
  opName: string,
  options?: {
    readonly slotSkill?: number | null;
    readonly buildName?: string | null;
    readonly asSubstitute?: boolean;
  },
): ResolvedOperatorSkill | undefined {
  const profile = operatorSkillProfile(opName);
  if (!profile || !profile.skills.length) return;
  const max = profile.skills.length;
  let chosen: SkillNumber = profile.recommended;
  let isOverride = false;
  if (options?.asSubstitute) {
    if (isValidSkillNumber(profile.substituteSkill, max))
      chosen = profile.substituteSkill;
  } else if (isValidSkillNumber(options?.slotSkill, max)) {
    chosen = options!.slotSkill;
    isOverride = chosen !== profile.recommended;
  } else if (options?.buildName) {
    const build = buildByName(options.buildName);
    const buildSkill = build?.skills ? own(build.skills, opName) : undefined;
    if (isValidSkillNumber(buildSkill, max)) {
      chosen = buildSkill;
      isOverride = chosen !== profile.recommended;
    }
  }
  const meta = profile.skills[chosen - 1] ?? profile.skills[0];
  if (!meta) return;
  return {
    profile,
    meta,
    isOverride,
    differsFromDefault: Boolean(
      profile.defaultSkill && meta.index !== profile.defaultSkill,
    ),
  };
}

/** 返回干员对应的准确 PRTS Wiki 页面标题（兼容卫戍协议特派原型与预备干员）。 */
export const operatorWikiPage = (name: string): string =>
  operatorSkillProfile(name)?.wikiPage ?? name;

/** 小工具的查询入口；ID 用于 URL，文案不参与状态判断。 */
export const NUMBER_TOOLS = [
  {id: 'advisor', label: '局内抓取'},
  {id: 'match-reference', label: '对局速查'},
  {id: 'glossary', label: '术语词典'},
  {id: 'dealer', label: '痛扁发牌'},
  {id: 'excuse', label: '抽象文案'},
  {id: 'apology', label: '漏怪文书'},
] as const;
export type NumberTool = (typeof NUMBER_TOOLS)[number]['id'];

/** 数值工具共用的输入保护边界，非游戏内层数上限。 */
export const NUMBER_INPUT_LIMIT = 9999;
/** 层数滑块和数字输入共用的可调上限。 */
export const LAYER_INPUT_LIMIT = 999;

/** 模式 ID 与 DISPATCH_BY_MODE 保持同一索引，避免复用领袖难度误选费用表。 */
export const SHOP_MODE_IDS = ['advanced', 'standard', 'fast'] as const;

export const DEALER_DECOYS = CURRENT_SEASON.rules.dealerDecoys;
