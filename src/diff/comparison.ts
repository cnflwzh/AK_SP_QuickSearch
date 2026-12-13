import {ADDON_COLOR} from '../lib/ui/entityColors.ts';
import type {
  Covenant,
  EntityReplacement,
  PatchNote,
  SeasonDefinition,
} from '../../data/types.ts';
import {
  diffSeasons,
  GLOBAL_RULES_NAME,
  type SeasonEntityComparison,
  type SeasonEntityGroup,
  type SeasonEntitySnapshot,
} from '../lib/season/diff.ts';
import {diffText, type TextTokenDiff} from './tokenDiff.ts';

export type DiffCategory =
  'covenants' | 'strategies' | 'equipment' | 'operators' | 'rules';
export type DiffFilterCategory = 'all' | DiffCategory;
export type DiffStatus = 'added' | 'modified' | 'removed' | 'unchanged';
export type RowImportance = 'primary' | 'secondary' | 'meta';
export type StrategyChangeKind =
  | 'hp-only'
  | 'skill-only'
  | 'hp-and-skill'
  | 'note-only'
  | 'added'
  | 'removed'
  | 'unchanged';

export interface SideCovenantChip {
  readonly name: string;
  readonly iconSrc: string;
  readonly color: string;
  readonly diffState?: 'added' | 'removed' | 'same';
}

export interface SideBadge {
  readonly label: string;
  readonly tone?: 'default' | 'accent' | 'teal' | 'red' | 'tier';
  readonly tier?: number;
}

type IconKind =
  | 'covenant'
  | 'strategy'
  | 'equipment'
  | 'operator'
  | 'additional-operator'
  | 'leader'
  | 'bounty'
  | 'rule';

export interface EntitySideSnapshot {
  readonly name: string;
  readonly iconSrc: string;
  readonly iconKind: IconKind;
  readonly accentColor?: string;
  readonly tier?: number;
  readonly badges: readonly SideBadge[];
  readonly covenantChips: readonly SideCovenantChip[];
}

export interface DeltaBadge {
  readonly text: string;
  readonly tone: 'up' | 'down' | 'shift';
}

export interface VisualDiffRow {
  readonly key: string;
  readonly label: string;
  readonly before: string | null;
  readonly after: string | null;
  readonly changed: boolean;
  readonly importance: RowImportance;
  readonly delta?: DeltaBadge;
  readonly tokenDiff?: TextTokenDiff;
}

export interface EntityCrossLink {
  readonly targetKey: string;
  readonly targetCategory: DiffCategory;
  readonly targetName: string;
  readonly kind: 'replaces' | 'replaced-by' | 'pool-transfer';
  readonly label: string;
  readonly detail?: string;
}

export interface ResolvedReplacement {
  readonly category: DiffCategory;
  readonly tier: number | null;
  readonly fromKey: string;
  readonly fromName: string;
  readonly fromAvatar: string;
  readonly toKey: string;
  readonly toName: string;
  readonly toAvatar: string;
  readonly note?: string;
}

export interface VisualDiffEntry {
  readonly key: string;
  readonly category: DiffCategory;
  readonly subKind: Exclude<IconKind, 'rule'> | 'global-rule';
  readonly name: string;
  readonly status: DiffStatus;
  readonly covenants: readonly string[];
  readonly tier: number | null;
  readonly strategyCategory?: string;
  /** 对应 SeasonFilter.id 的稳定分类标识（阵营策略统一归为 'faction'）。 */
  readonly strategyCategoryId?: string;
  readonly strategyChangeKind?: StrategyChangeKind;
  readonly hpDelta?: {
    readonly before: number;
    readonly after: number;
    readonly diff: number;
  };
  readonly changeTags: readonly string[];
  readonly notes: readonly PatchNote[];
  readonly noteOnly: boolean;
  readonly links: readonly EntityCrossLink[];
  readonly searchText: string;
  readonly left: EntitySideSnapshot | null;
  readonly right: EntitySideSnapshot | null;
  readonly rows: readonly VisualDiffRow[];
  readonly changedCount: number;
  readonly primaryChangedCount: number;
  readonly metaChangedCount: number;
  readonly unchangedCount: number;
}

export interface CategoryDiffSummary {
  readonly added: number;
  readonly modified: number;
  readonly removed: number;
  readonly unchanged: number;
  readonly totalChanges: number;
}

export interface BuildVisualComparisonOptions {
  readonly patchNotes?: readonly PatchNote[];
  readonly replacements?: readonly EntityReplacement[];
  readonly reversedNotes?: boolean;
}

export interface SeasonVisualComparison {
  readonly from: SeasonDefinition;
  readonly to: SeasonDefinition;
  readonly identical: boolean;
  readonly entries: readonly VisualDiffEntry[];
  readonly totals: CategoryDiffSummary;
  readonly byCategory: Readonly<Record<DiffCategory, CategoryDiffSummary>>;
  readonly mergedCovenants: Readonly<Record<string, Covenant>>;
  readonly patchNotes: readonly PatchNote[];
  readonly reversedNotes: boolean;
  readonly replacements: readonly ResolvedReplacement[];
}

const labels: Readonly<Record<string, string>> = {
  tier: '等阶',
  source: '参战来源',
  covenants: '所属盟约',
  type: '干员类型',
  trait: '初始特质',
  elite: '精锐特质',
  price: '价格',
  eliteCopies: '合成精锐',
  stars: '星级',
  roles: '实战职能',
  eliteOnlyRoles: '精锐新增职能',
  sellMechanics: '出售价格',
  elementalPrerequisites: '元素输出触发条件',
  minimumFieldRoles: '部署人数要求',
  inflictsElements: '可施加的损伤与异常',
  melee: '近战部署条件',
  combatAction: '攻击与伤害判定',
  borrowable: '助战借用',
  backupOperator: '默认替补',
  kind: '盟约类型',
  need: '激活人数',
  effect: '基础效果',
  bonus: '强化效果',
  layerBreakpoints: '层数门槛',
  headcountBreakpoint: '人数门槛',
  cycleReward: '循环奖励',
  scaling: '层数成长',
  restrictedModeAbsent: '受限模式',
  bonusRoles: '强化职能',
  bonusElements: '强化后可施加的损伤与异常',
  memberArtsDamage: '盟约干员法术伤害',
  countMode: '计数对象',
  countsReserve: '人数统计范围',
  maxCount: '生效人数上限',
  addsCoreCount: '核心盟约额外人数',
  bonusNeed: '强化所需人数',
  acquisitionMultiplier: '获得时特质触发次数',
  endOfRestAllActiveLayers: '休整期结束叠层',
  priceDiscounts: '干员招募折扣',
  rangePreviewLayers: '范围扩大层数',
  covenant: '所属盟约',
  advanced: '进阶效果',
  recipe: '合成配方',
  roleTrigger: '职能触发条件',
  deploymentSlotBonus: '额外部署位',
  grantsCompanionCovenant: '装备盟约继承',
  grantsArtsOnDamage: '法术伤害效果',
  hp: '生命',
  category: '策略分类',
  skill: '指挥技能',
  unlock: '解锁条件',
  hiddenCore: '隐秘核心生命',
  hpByMode: '分难度与形态的生命',
  damage: '伤害类型',
  attackMode: '攻击方式',
  defense: '抗性与减伤',
  targeting: '索敌规律',
  blocking: '阻挡需求',
  summary: '战前对策速记',
  hiddenSummary: '隐秘核心要点',
  abilities: '领袖能力',
  hiddenAbilities: '隐秘核心能力',
  funds: '悬赏收益',
  when: '发放时机',
  mobility: '行动方式',
  range: '攻击距离',
  mechanics: '核心机制',
  counter: '实战对策',
  tags: '机制标签',
  baseDeploymentLimit: '基础部署上限',
  defaultEliteCopies: '默认精锐合成',
  standardRounds: '标准回合数',
  fastRounds: '极速回合数',
  tierBasePrices: '各阶基础招募价',
  dispatchLevels: '调度中心升本与栏位',
  dispatchByMode: '各赛制调度中心',
  borrowLimit: '备战助战上限',
  leaderCreditBonus: '击败领袖认证奖励',
  decisionRounds: '决策回合',
  roundTime: '各回合作战时限（秒）',
  credit: '各回合基础认证',
};

/** 站内阵容诊断 / 局内推荐用的元数据字段，不与游戏内真实技能/特质平起平坐。 */
const META_FIELDS: Readonly<
  Partial<Record<SeasonEntityGroup, ReadonlySet<string>>>
> = {
  operators: new Set([
    'roles',
    'eliteOnlyRoles',
    'inflictsElements',
    'elementalPrerequisites',
    'minimumFieldRoles',
    'melee',
    'combatAction',
  ]),
  covenants: new Set([
    'roles',
    'bonusRoles',
    'bonusElements',
    'memberArtsDamage',
    'countMode',
    'countsReserve',
    'maxCount',
    'addsCoreCount',
    'bonusNeed',
    'acquisitionMultiplier',
    'endOfRestAllActiveLayers',
    'priceDiscounts',
    'rangePreviewLayers',
  ]),
  equipment: new Set([
    'roles',
    'roleTrigger',
    'grantsArtsOnDamage',
    'inflictsElements',
  ]),
  bounties: new Set(['roles', 'tags']),
};

const imagePath = (folder: string, file: string) =>
  file ? `/assets/img/${folder}/${file}.webp` : '';
const covenantIcon = (c: Covenant) => imagePath('covenants', c.icon ?? c.id);
const tierLabel = (n: number, s: SeasonDefinition) =>
  `${s.rules.tierLabels[n] || n}阶`;
const tierBadge = (n: number, s: SeasonDefinition): SideBadge => ({
  label: tierLabel(n, s),
  tone: 'tier',
  tier: n,
});

function covenantsOf(
  side: SeasonEntitySnapshot | null,
  name: string,
  season: SeasonDefinition,
): readonly string[] {
  switch (side?.source.group) {
    case 'covenants':
      return [name];
    case 'operators':
    case 'additionalOperators':
      return side.source.item.covenants;
    case 'equipment':
      return side.source.item.covenant ? [side.source.item.covenant] : [];
    case 'strategies': {
      const category = side.source.item.category;
      return Object.hasOwn(season.covenants, category) ? [category] : [];
    }
    default:
      return [];
  }
}

function sideCard(
  side: SeasonEntitySnapshot | null,
  name: string,
  season: SeasonDefinition,
  names: readonly string[],
  opposite: readonly string[],
  direction: 'added' | 'removed',
): EntitySideSnapshot | null {
  if (!side) return null;
  const {source, fields} = side;
  const covenantChips: SideCovenantChip[] =
    source.group === 'covenants'
      ? []
      : names.map((c) => {
          const cov = Object.hasOwn(season.covenants, c)
            ? season.covenants[c]
            : undefined;
          return {
            name: c,
            color: cov?.color || ADDON_COLOR,
            iconSrc: cov ? covenantIcon(cov) : '',
            diffState: opposite.includes(c) ? 'same' : direction,
          };
        });
  const base = {name, covenantChips};
  switch (source.group) {
    case 'operators': {
      const op = source.item;
      const badges: SideBadge[] = [
        tierBadge(op.tier, season),
        {label: `${fields.price} 资金`},
        {label: op.type},
      ];
      if (op.stars > 0) badges.push({label: `${op.stars}★`});
      if (op.borrowable) badges.push({label: '可助战', tone: 'teal'});
      return {
        ...base,
        iconKind: 'operator',
        iconSrc: imagePath('avatars', op.avatar),
        tier: op.tier,
        badges,
      };
    }
    case 'additionalOperators': {
      const op = source.item;
      const sourceTone =
        op.source === 'operator'
          ? 'teal'
          : op.source === 'system'
            ? 'accent'
            : 'default';
      return {
        ...base,
        iconKind: 'additional-operator',
        iconSrc: imagePath('avatars', op.avatar),
        badges: [{label: String(fields.source), tone: sourceTone}],
      };
    }
    case 'equipment': {
      const eq = source.item;
      return {
        ...base,
        iconKind: 'equipment',
        iconSrc: imagePath('equipment', eq.icon),
        tier: eq.tier,
        badges: [
          tierBadge(eq.tier, season),
          {label: `${eq.price} 资金`, tone: 'accent'},
        ],
      };
    }
    case 'covenants': {
      const c = source.item;
      const badges: SideBadge[] = [
        {label: c.kind === 'core' ? '核心盟约' : '附加盟约', tone: 'accent'},
        {label: `${c.need} 人激活`},
      ];
      if (c.restrictedModeAbsent) badges.push({label: '受限缺席', tone: 'red'});
      return {
        ...base,
        iconKind: 'covenant',
        iconSrc: covenantIcon(c),
        accentColor: c.color || ADDON_COLOR,
        badges,
      };
    }
    case 'strategies': {
      const st = source.item;
      const badges: SideBadge[] = [{label: `生命 ${st.hp}`, tone: 'teal'}];
      if (!names.length) badges.push({label: st.category});
      badges.push({label: st.unlock});
      return {
        ...base,
        iconKind: 'strategy',
        iconSrc: imagePath('strategies', st.portrait),
        accentColor: covenantChips[0]?.color,
        badges,
      };
    }
    case 'leaders': {
      const leader = source.item;
      const badges: SideBadge[] = [
        {label: 'Boss 领袖', tone: 'red'},
        ...leader.damage.map((label) => ({label})),
      ];
      if (leader.hiddenCore) badges.push({label: '含隐秘核心', tone: 'accent'});
      return {
        ...base,
        iconKind: 'leader',
        iconSrc: imagePath('leaders', leader.id),
        badges,
      };
    }
    case 'bounties': {
      const b = source.item;
      return {
        ...base,
        iconKind: 'bounty',
        iconSrc: imagePath('enemies', b.enemyId),
        badges: [
          {label: '悬赏敌人', tone: 'teal'},
          {label: `+${b.funds} 资金`, tone: 'accent'},
          {label: b.when},
        ],
      };
    }
    case 'rules':
      return {
        ...base,
        iconKind: 'rule',
        iconSrc: '',
        badges: [
          {label: season.meta.guideSubtitle, tone: 'accent'},
          {label: `${season.meta.baseDeploymentLimit} 部署位`},
          {label: `助战 ${season.rules.borrowLimit}`},
        ],
      };
  }
}

function fieldText(
  key: string,
  side: SeasonEntitySnapshot | null,
  season: SeasonDefinition,
): string | null {
  const value = side?.fields[key];
  if (value === '' || value === undefined) return null;
  if (key === 'tier') return tierLabel(Number(value), season);
  if (key === 'stars') return Number(value) > 0 ? `${value}★` : '盟约辅助';
  if (key === 'kind') return value === 'core' ? '核心盟约' : '附加盟约';
  if (key === 'covenant' || key === 'covenants')
    return String(value)
      .split(' / ')
      .map((s) => `【${s}】`)
      .join(' ');
  if (
    side?.source.group === 'leaders' &&
    (key === 'hp' || key === 'hiddenCore')
  ) {
    const offset = key === 'hp' ? 0 : 1;
    return String(value)
      .split('/')
      .map(
        (hp, i) =>
          `${season.rules.modes[i + offset] ?? i + offset + 1} ${Number(hp).toLocaleString('zh-CN')}`,
      )
      .join(' / ');
  }
  return String(value);
}

/** 判定在纯新增/纯移除卡片里，某字段是否属于名片已展示或常规默认值，可默认收折避免刷屏。 */
function isDefaultRedundantOnSingleSide(
  group: SeasonEntityGroup,
  key: string,
  side: SeasonEntitySnapshot | null,
  season: SeasonDefinition,
): boolean {
  if (!side) return false;
  if (group === 'operators' && side.source.group === 'operators') {
    const op = side.source.item;
    if (key === 'tier' || key === 'type' || key === 'stars') return true;
    if (key === 'price' && op.price === undefined) return true;
    if (
      key === 'eliteCopies' &&
      (op.eliteCopies === undefined ||
        op.eliteCopies === season.meta.defaultEliteCopies)
    ) {
      return true;
    }
    if (key === 'sellMechanics' && !op.sellMechanics) return true;
    if (key === 'borrowable') return true;
  }
  if (group === 'covenants' && (key === 'kind' || key === 'need')) {
    return true;
  }
  if (group === 'equipment' && (key === 'tier' || key === 'price')) {
    return true;
  }
  if (group === 'strategies' && (key === 'hp' || key === 'unlock')) {
    return true;
  }
  return false;
}

function rowImportance(
  entry: SeasonEntityComparison,
  key: string,
  from: SeasonDefinition,
  to: SeasonDefinition,
): RowImportance {
  if (META_FIELDS[entry.group]?.has(key)) return 'meta';
  if (entry.status === 'added' || entry.status === 'removed') {
    const side = entry.after ?? entry.before;
    const season = entry.after ? to : from;
    if (isDefaultRedundantOnSingleSide(entry.group, key, side, season)) {
      return 'secondary';
    }
  }
  return 'primary';
}

function canMergeOperatorTraits(entry: SeasonEntityComparison): boolean {
  if (entry.group !== 'operators') return false;
  const beforeSame =
    !entry.before || entry.before.fields.trait === entry.before.fields.elite;
  const afterSame =
    !entry.after || entry.after.fields.trait === entry.after.fields.elite;
  return beforeSame && afterSame;
}

function rowsFor(
  entry: SeasonEntityComparison,
  from: SeasonDefinition,
  to: SeasonDefinition,
) {
  const differences = new Map(
    entry.changes.map((change) => [change.field, change]),
  );
  const mergeTraits = canMergeOperatorTraits(entry);
  const keys = new Set([
    ...Object.keys(entry.before?.fields ?? {}),
    ...Object.keys(entry.after?.fields ?? {}),
  ]);
  const rows: VisualDiffRow[] = [];
  let changedCount = 0;
  let metaChangedCount = 0;
  for (const key of keys) {
    if (mergeTraits && key === 'elite') continue;
    const before = fieldText(key, entry.before, from);
    const after = fieldText(key, entry.after, to);
    if (before === null && after === null) continue;
    const diff = differences.get(key);
    const changed = Boolean(diff || !entry.before || !entry.after);
    let delta: DeltaBadge | undefined;
    if (
      diff &&
      typeof diff.before === 'number' &&
      typeof diff.after === 'number'
    ) {
      const n = diff.after - diff.before;
      delta = {
        text: `${n > 0 ? '+' : '−'}${Math.abs(n)}`,
        tone: n > 0 ? 'up' : 'down',
      };
    }
    const label =
      mergeTraits && key === 'trait'
        ? '初始 / 精锐特质（相同）'
        : (labels[key] ?? key);
    const row: VisualDiffRow = {
      key,
      label,
      before,
      after,
      changed,
      importance: rowImportance(entry, key, from, to),
      delta,
      tokenDiff: undefined,
    };
    if (changed) {
      changedCount++;
      if (row.importance === 'meta') metaChangedCount++;
    }
    if (changed && before !== null && after !== null) {
      // 图解和搜索只读原文。左右栏首次渲染该行时才需要逐词着色。
      let tokens: TextTokenDiff;
      rows.push({
        ...row,
        get tokenDiff() {
          return (tokens ??= diffText(before, after));
        },
      });
    } else {
      rows.push(row);
    }
  }
  return {rows, changedCount, metaChangedCount};
}

const categoryOf: Readonly<Record<SeasonEntityGroup, DiffCategory>> = {
  covenants: 'covenants',
  operators: 'operators',
  additionalOperators: 'operators',
  equipment: 'equipment',
  strategies: 'strategies',
  rules: 'rules',
  leaders: 'rules',
  bounties: 'rules',
};

function computeStrategyChangeKind(
  status: DiffStatus,
  changedKeys: ReadonlySet<string>,
  notesCount: number,
): StrategyChangeKind {
  if (status === 'added') return 'added';
  if (status === 'removed') return 'removed';
  if (status === 'unchanged') return 'unchanged';
  const hpChanged = changedKeys.has('hp');
  const skillChanged =
    changedKeys.has('effect') ||
    changedKeys.has('skill') ||
    changedKeys.has('category') ||
    changedKeys.has('unlock');
  if (hpChanged && skillChanged) return 'hp-and-skill';
  if (hpChanged && notesCount > 0) return 'hp-and-skill';
  if (hpChanged) return 'hp-only';
  if (skillChanged) return 'skill-only';
  return 'note-only';
}

function buildChangeTags(
  category: DiffCategory,
  subKind: VisualDiffEntry['subKind'],
  status: DiffStatus,
  changedKeys: ReadonlySet<string>,
  notes: readonly PatchNote[],
  strategyChangeKind?: StrategyChangeKind,
): string[] {
  const tags: string[] = [];
  if (status === 'unchanged') return tags;

  if (category === 'strategies') {
    if (strategyChangeKind === 'hp-only') tags.push('仅调生命');
    else if (strategyChangeKind === 'skill-only') tags.push('技能调整');
    else if (strategyChangeKind === 'hp-and-skill') tags.push('生命+技能');
  } else if (subKind === 'operator' && status === 'modified') {
    if (changedKeys.has('tier')) tags.push('调阶');
    if (changedKeys.has('covenants')) tags.push('盟约调整');
    if (changedKeys.has('trait') || changedKeys.has('elite'))
      tags.push('特质调整');
    if (changedKeys.has('type') && !tags.includes('特质调整'))
      tags.push('类型调整');
    if (changedKeys.has('sellMechanics') && !tags.includes('特质调整'))
      tags.push('售价调整');
  } else if (category === 'covenants' && status === 'modified') {
    if (changedKeys.has('need')) tags.push('人数门槛');
    if (changedKeys.has('effect')) tags.push('基础效果');
    if (changedKeys.has('bonus')) tags.push('强化效果');
    if (changedKeys.has('scaling')) tags.push('成长曲线');
  }

  for (const note of notes) {
    const label =
      note.summary ||
      (note.kind === 'fix'
        ? '机制修复'
        : note.kind === 'tuning'
          ? '机制调优'
          : '机制补充');
    if (!tags.includes(label)) tags.push(label);
  }
  return tags;
}

function entryKeyOf(kind: IconKind, name: string): string {
  return kind === 'rule' ? 'global:rules' : `${kind}:${name}`;
}

interface MutableEntry {
  readonly entity?: SeasonEntityComparison;
  readonly key: string;
  readonly category: DiffCategory;
  readonly subKind: VisualDiffEntry['subKind'];
  readonly name: string;
  status: DiffStatus;
  readonly covenants: readonly string[];
  readonly tier: number | null;
  readonly strategyCategory?: string;
  readonly strategyCategoryId?: string;
  readonly hpDelta?: VisualDiffEntry['hpDelta'];
  readonly notes: PatchNote[];
  noteOnly: boolean;
  readonly links: EntityCrossLink[];
  readonly left: EntitySideSnapshot | null;
  readonly right: EntitySideSnapshot | null;
}

function createMutableEntry(
  entry: SeasonEntityComparison,
  from: SeasonDefinition,
  to: SeasonDefinition,
): MutableEntry {
  const {name} = entry;
  const beforeNames = covenantsOf(entry.before, name, from);
  const afterNames = covenantsOf(entry.after, name, to);
  const left = sideCard(
    entry.before,
    name,
    from,
    beforeNames,
    afterNames,
    'removed',
  );
  const right = sideCard(
    entry.after,
    name,
    to,
    afterNames,
    beforeNames,
    'added',
  );
  const kind = (right ?? left)!.iconKind;
  const subKind = kind === 'rule' ? 'global-rule' : kind;
  const covenants = [...new Set([...afterNames, ...beforeNames])];
  const refStrategy =
    entry.after?.source.group === 'strategies'
      ? entry.after.source.item
      : entry.before?.source.group === 'strategies'
        ? entry.before.source.item
        : undefined;
  const refSeason = entry.after ? to : from;
  let strategyCategoryId: string | undefined;
  if (refStrategy) {
    if (
      Object.hasOwn(to.covenants, refStrategy.category) ||
      Object.hasOwn(from.covenants, refStrategy.category)
    ) {
      strategyCategoryId = 'faction';
    } else {
      strategyCategoryId =
        refSeason.strategyCategories.find(
          (cat) => cat.id && cat.label === refStrategy.category,
        )?.id ??
        [...to.strategyCategories, ...from.strategyCategories].find(
          (cat) => cat.id && cat.label === refStrategy.category,
        )?.id ??
        refStrategy.category;
    }
  }
  const beforeHp =
    entry.before?.source.group === 'strategies'
      ? entry.before.source.item.hp
      : undefined;
  const afterHp =
    entry.after?.source.group === 'strategies'
      ? entry.after.source.item.hp
      : undefined;
  const hpDelta =
    beforeHp !== undefined && afterHp !== undefined && beforeHp !== afterHp
      ? {before: beforeHp, after: afterHp, diff: afterHp - beforeHp}
      : undefined;

  return {
    entity: entry,
    key: entryKeyOf(kind, name),
    category: categoryOf[entry.group],
    subKind,
    name,
    status: entry.status === 'changed' ? 'modified' : entry.status,
    covenants,
    tier: right?.tier ?? left?.tier ?? null,
    strategyCategory: refStrategy?.category,
    strategyCategoryId,
    hpDelta,
    notes: [],
    noteOnly: false,
    links: [],
    left,
    right,
  };
}

function attachPatchNotes(
  entries: MutableEntry[],
  notes: readonly PatchNote[],
  reversedNotes: boolean,
): readonly PatchNote[] {
  if (!notes.length) return [];
  const findTarget = (
    category: DiffCategory,
    entityName: string,
  ): MutableEntry | undefined =>
    entries.find(
      (e) =>
        e.category === category &&
        e.name === entityName &&
        e.subKind !== 'additional-operator',
    ) ?? entries.find((e) => e.category === category && e.name === entityName);

  const globalRules = entries.find((e) => e.key === 'global:rules');
  const activeNotes: PatchNote[] = [];

  for (const note of notes) {
    if (note.entities?.length) {
      let matched = 0;
      let existedButRetired = 0;
      for (const entityName of note.entities) {
        const target = findTarget(note.category, entityName);
        if (!target) continue;
        // 顺向对比中已被移出目标版本的实体（或反向对比中较新版不存在的实体）不挂载过期修正说明。
        const activeSide = reversedNotes ? target.left : target.right;
        if (!activeSide) {
          existedButRetired++;
          continue;
        }
        matched++;
        target.notes.push(note);
        if (target.status === 'unchanged') {
          target.status = 'modified';
          target.noteOnly = true;
        }
      }
      if (matched > 0) {
        activeNotes.push(note);
        continue;
      }
      if (existedButRetired > 0) continue;
    }

    activeNotes.push(note);
    if (note.category === 'rules' && globalRules) {
      globalRules.notes.push(note);
      if (globalRules.status === 'unchanged') {
        globalRules.status = 'modified';
        globalRules.noteOnly = true;
      }
      continue;
    }

    const fallbackName =
      note.summary ||
      (note.entities?.length
        ? note.entities.join(' / ')
        : note.kind === 'fix'
          ? '机制修正说明'
          : '版本补充说明');
    const subKind: VisualDiffEntry['subKind'] =
      note.category === 'covenants'
        ? 'covenant'
        : note.category === 'strategies'
          ? 'strategy'
          : note.category === 'equipment'
            ? 'equipment'
            : note.category === 'operators'
              ? 'operator'
              : 'global-rule';
    entries.push({
      key: `note:${note.id}`,
      category: note.category,
      subKind,
      name: fallbackName,
      status: 'modified',
      covenants: [],
      tier: null,
      strategyCategory: undefined,
      strategyCategoryId: undefined,
      hpDelta: undefined,
      notes: [note],
      noteOnly: true,
      links: [],
      left: null,
      right: null,
    });
  }
  return activeNotes;
}

function linkReplacementsAndTransfers(
  entries: MutableEntry[],
  explicitReplacements: readonly EntityReplacement[],
  from: SeasonDefinition,
  to: SeasonDefinition,
): ResolvedReplacement[] {
  const resolved: ResolvedReplacement[] = [];
  const pairedKeys = new Set<string>();

  const registerPair = (
    removed: MutableEntry,
    added: MutableEntry,
    note?: string,
  ) => {
    if (pairedKeys.has(removed.key) || pairedKeys.has(added.key)) return;
    pairedKeys.add(removed.key);
    pairedKeys.add(added.key);
    added.links.push({
      targetKey: removed.key,
      targetCategory: removed.category,
      targetName: removed.name,
      kind: 'replaces',
      label: `对位替换「${removed.name}」`,
      detail: note,
    });
    removed.links.push({
      targetKey: added.key,
      targetCategory: added.category,
      targetName: added.name,
      kind: 'replaced-by',
      label: `已替换为「${added.name}」`,
      detail: note,
    });
    resolved.push({
      category: added.category,
      tier: added.tier ?? removed.tier,
      fromKey: removed.key,
      fromName: removed.name,
      fromAvatar: removed.left?.iconSrc ?? '',
      toKey: added.key,
      toName: added.name,
      toAvatar: added.right?.iconSrc ?? '',
      note,
    });
  };

  for (const rep of explicitReplacements) {
    const removed = entries.find(
      (e) =>
        e.category === rep.category &&
        e.name === rep.from &&
        e.status === 'removed' &&
        e.subKind !== 'additional-operator',
    );
    const added = entries.find(
      (e) =>
        e.category === rep.category &&
        e.name === rep.to &&
        e.status === 'added' &&
        e.subKind !== 'additional-operator',
    );
    if (removed && added) registerPair(removed, added, rep.note);
  }

  // 自动识别仅限于同赛季修订中固定干员同阶恰好 1 进 1 出的对位替换；跨大赛季换代只认显式声明，避免误判。
  if (from.meta.id === to.meta.id) {
    const tiers = [...new Set([...from.rules.tiers, ...to.rules.tiers])].sort(
      (a, b) => a - b,
    );
    for (const tier of tiers) {
      const addedInTier = entries.filter(
        (e) =>
          e.subKind === 'operator' &&
          e.status === 'added' &&
          e.tier === tier &&
          !pairedKeys.has(e.key),
      );
      const removedInTier = entries.filter(
        (e) =>
          e.subKind === 'operator' &&
          e.status === 'removed' &&
          e.tier === tier &&
          !pairedKeys.has(e.key),
      );
      if (addedInTier.length === 1 && removedInTier.length === 1) {
        registerPair(removedInTier[0], addedInTier[0]);
      }
    }
  }

  // 自动识别固定池 ↔ 自选/替补池跨池流转（如止颂从自选六星进入固定 Ⅰ 阶池）
  const fixedOps = new Map(
    entries
      .filter((e) => e.subKind === 'operator')
      .map((e) => [e.name, e] as const),
  );
  const additionalOps = new Map(
    entries
      .filter((e) => e.subKind === 'additional-operator')
      .map((e) => [e.name, e] as const),
  );
  for (const [name, fixed] of fixedOps) {
    const extra = additionalOps.get(name);
    if (!extra) continue;
    if (fixed.status === 'added' && extra.status === 'removed') {
      const tierText = fixed.tier ? tierLabel(fixed.tier, to) : '固定池';
      fixed.links.push({
        targetKey: extra.key,
        targetCategory: 'operators',
        targetName: extra.name,
        kind: 'pool-transfer',
        label: '原属自选/替补池（已转入固定池）',
      });
      extra.links.push({
        targetKey: fixed.key,
        targetCategory: 'operators',
        targetName: fixed.name,
        kind: 'pool-transfer',
        label: `已转入固定 ${tierText} 池`,
      });
    } else if (fixed.status === 'removed' && extra.status === 'added') {
      const tierText = fixed.tier ? tierLabel(fixed.tier, from) : '固定池';
      fixed.links.push({
        targetKey: extra.key,
        targetCategory: 'operators',
        targetName: extra.name,
        kind: 'pool-transfer',
        label: '移出固定池后保留在自选/替补池',
      });
      extra.links.push({
        targetKey: fixed.key,
        targetCategory: 'operators',
        targetName: fixed.name,
        kind: 'pool-transfer',
        label: `原属固定 ${tierText} 池`,
      });
    }
  }

  return resolved;
}

const statusOrder: Readonly<Record<DiffStatus, number>> = {
  added: 0,
  modified: 1,
  removed: 2,
  unchanged: 3,
};

function summarize(entries: readonly VisualDiffEntry[]): CategoryDiffSummary {
  const counts = {added: 0, modified: 0, removed: 0, unchanged: 0};
  for (const {status} of entries) counts[status]++;
  return {...counts, totalChanges: entries.length - counts.unchanged};
}

function sortEntries(
  entries: VisualDiffEntry[],
  replacements: readonly ResolvedReplacement[],
): VisualDiffEntry[] {
  const pairedRemovedKeys = new Set(replacements.map((r) => r.fromKey));
  const pairedByAddedKey = new Map(
    replacements.map((r) => [r.toKey, r.fromKey] as const),
  );
  const byKey = new Map(entries.map((e) => [e.key, e] as const));

  const subKindRank = (subKind: VisualDiffEntry['subKind']) =>
    subKind === 'additional-operator' ? 1 : 0;

  const base = entries
    .filter((entry) => !pairedRemovedKeys.has(entry.key))
    .sort((a, b) => {
      if (a.category === b.category) {
        const subDiff = subKindRank(a.subKind) - subKindRank(b.subKind);
        if (subDiff !== 0) return subDiff;
      }
      return statusOrder[a.status] - statusOrder[b.status];
    });

  // 让被替换的移除条目紧跟在顶替它的新增条目之后，避免被几十个调整条目隔开。
  const ordered: VisualDiffEntry[] = [];
  for (const entry of base) {
    ordered.push(entry);
    const removedKey = pairedByAddedKey.get(entry.key);
    if (removedKey) {
      const pairedRemoved = byKey.get(removedKey);
      if (pairedRemoved) ordered.push(pairedRemoved);
    }
  }
  return ordered;
}

/** 将所选两个版本的差异（含可选机制修正与替换关联）转换为卡片、筛选和图解共用的展示数据。 */
export function buildSeasonVisualComparison(
  from: SeasonDefinition,
  to: SeasonDefinition,
  options?: BuildVisualComparisonOptions,
): SeasonVisualComparison {
  const rawPatchNotes = options?.patchNotes ?? [];
  const reversedNotes = Boolean(options?.reversedNotes);
  const mutable = diffSeasons(from, to, {details: true}).entries.map((entry) =>
    createMutableEntry(entry, from, to),
  );

  const patchNotes = attachPatchNotes(mutable, rawPatchNotes, reversedNotes);
  const replacements = linkReplacementsAndTransfers(
    mutable,
    options?.replacements ?? [],
    from,
    to,
  );

  const finalized: VisualDiffEntry[] = mutable.map(({entity, ...item}) => {
    // 分类和标签只看字段名；完整字段、搜索正文在读到此实体的相应属性时才生成。
    const changedKeys = new Set(entity?.changes.map(({field}) => field));
    const strategyChangeKind =
      item.category === 'strategies'
        ? computeStrategyChangeKind(item.status, changedKeys, item.notes.length)
        : undefined;
    const changeTags = buildChangeTags(
      item.category,
      item.subKind,
      item.status,
      changedKeys,
      item.notes,
      strategyChangeKind,
    );
    if (
      item.links.some((l) => l.kind === 'replaces' || l.kind === 'replaced-by')
    ) {
      changeTags.unshift('对位替换');
    }
    if (item.links.some((l) => l.kind === 'pool-transfer')) {
      changeTags.push('跨池转移');
    }

    let details: ReturnType<typeof rowsFor>;
    const getDetails = () =>
      (details ??= entity
        ? rowsFor(entity, from, to)
        : {rows: [], changedCount: 0, metaChangedCount: 0});
    let searchText: string;

    return {
      ...item,
      strategyChangeKind,
      changeTags,
      get searchText() {
        return (searchText ??= [
          item.name,
          ...item.covenants,
          ...(item.strategyCategory ? [item.strategyCategory] : []),
          ...changeTags,
          ...item.notes.flatMap((n) => [n.summary ?? '', n.text]),
          ...item.links.flatMap((l) => [l.label, l.targetName, l.detail ?? '']),
          ...getDetails().rows.flatMap((row) => [
            row.label,
            row.before ?? '',
            row.after ?? '',
          ]),
        ].join(' '));
      },
      get rows() {
        return getDetails().rows;
      },
      get changedCount() {
        return getDetails().changedCount;
      },
      get primaryChangedCount() {
        const {changedCount, metaChangedCount} = getDetails();
        return changedCount - metaChangedCount;
      },
      get metaChangedCount() {
        return getDetails().metaChangedCount;
      },
      get unchangedCount() {
        const {rows, changedCount} = getDetails();
        return rows.length - changedCount;
      },
    };
  });

  const entries = sortEntries(finalized, replacements);
  const totals = summarize(entries);
  const byCategory = (category: DiffCategory) =>
    summarize(entries.filter((entry) => entry.category === category));
  return {
    from,
    to,
    entries,
    totals,
    identical: totals.totalChanges === 0 && patchNotes.length === 0,
    mergedCovenants: {...from.covenants, ...to.covenants},
    patchNotes,
    reversedNotes,
    replacements,
    byCategory: {
      covenants: byCategory('covenants'),
      strategies: byCategory('strategies'),
      equipment: byCategory('equipment'),
      operators: byCategory('operators'),
      rules: byCategory('rules'),
    },
  };
}

export {GLOBAL_RULES_NAME};
