import {ADDON_COLOR} from '../lib/ui/entityColors.ts';
import type {
  Covenant,
  EquipmentCombo,
  PatchNote,
  SeasonDefinition,
} from '../../data/index.ts';
import {matchScalingMetric} from '../lib/season/diff.ts';
import {
  compareLeaderHealth,
  type LeaderHealthDelta,
} from '../lib/season/leaderHealth.ts';
import {round1} from '../lib/ui/dom.ts';
import type {
  DiffCategory,
  ResolvedReplacement,
  SeasonVisualComparison,
  StrategyChangeKind,
  VisualDiffEntry,
} from './comparison.ts';

/** 1. 五大模块变更规模分布条 */
export interface ModuleChartBar {
  readonly id: DiffCategory;
  readonly label: string;
  readonly added: number;
  readonly modified: number;
  readonly removed: number;
  readonly unchanged: number;
  readonly totalChanges: number;
  readonly poolTotal: number;
  /** 占该模块总条目池的变动比例（0–100） */
  readonly changePercent: number;
}

/** 2. 盟约生态轮换节点与层数曲线对比 */
export interface CovenantRosterNode {
  readonly key: string;
  readonly name: string;
  readonly kind: 'core' | 'addon';
  readonly status: 'added' | 'modified' | 'removed';
  readonly iconSrc: string;
  readonly color: string;
  readonly brief: string;
  readonly noteOnly: boolean;
}

export interface CovenantCurveSeries {
  readonly key: string;
  readonly name: string;
  readonly metricLabel: string;
  readonly unit: string;
  readonly condition?: string;
  readonly mode: 'modified' | 'added' | 'removed';
  readonly color: string;
  readonly iconSrc: string;
  /** 0..200 层步长 10 的采样点（共 21 个点） */
  readonly layers: readonly number[];
  readonly beforeValues: readonly number[] | null;
  readonly afterValues: readonly number[] | null;
  readonly beforeAt100: number | null;
  readonly afterAt100: number | null;
  readonly deltaAt100: number | null;
  readonly beforeCycleEvery: number | null;
  readonly afterCycleEvery: number | null;
  readonly beforeBreakpoints: readonly number[];
  readonly afterBreakpoints: readonly number[];
}

/** 3. 1–6 阶干员卡池容量、对位替换与同阶调整分布 */
export interface OperatorTierChip {
  readonly key: string;
  readonly name: string;
  readonly avatarSrc: string;
  readonly tag?: string;
}

export interface OperatorTierBar {
  readonly tier: number;
  readonly tierLabel: string;
  readonly beforeCount: number;
  readonly afterCount: number;
  readonly deltaCount: number;
  readonly replacements: readonly ResolvedReplacement[];
  readonly addedOps: readonly OperatorTierChip[];
  readonly removedOps: readonly OperatorTierChip[];
  readonly shiftedInOps: readonly {
    readonly key: string;
    readonly name: string;
    readonly avatarSrc: string;
    readonly fromTierLabel: string;
  }[];
  readonly modifiedOps: readonly OperatorTierChip[];
}

export interface AdditionalOperatorChange {
  readonly key: string;
  readonly name: string;
  readonly avatarSrc: string;
  readonly status: 'added' | 'modified' | 'removed';
  readonly sourceLabel: string;
  readonly transferHint?: string;
}

/** 4. 开局策略生命与技能变化 */
export interface StrategyHpDeltaItem {
  readonly key: string;
  readonly name: string;
  readonly portraitSrc: string;
  readonly category: string;
  readonly status: 'added' | 'modified' | 'removed';
  readonly changeKind: StrategyChangeKind;
  readonly changeTags: readonly string[];
  readonly beforeHp: number | null;
  readonly afterHp: number | null;
  readonly deltaHp: number;
  readonly skillSummary: string;
  readonly noteSummary?: string;
}

/** 5. 调度中心升本费用与栏位阶梯对比 + 合成线 + 单件装备调整 */
export interface DispatchStepDiff {
  readonly level: number;
  readonly beforeCost: number | null;
  readonly afterCost: number | null;
  readonly deltaCost: number;
  readonly beforeOpSlots: number | null;
  readonly afterOpSlots: number | null;
  readonly beforeEqSlots: number | null;
  readonly afterEqSlots: number | null;
  readonly changed: boolean;
}

export interface ComboRecipeDiff {
  readonly status: 'added' | 'removed';
  readonly first: {name: string; iconSrc: string; tier: number};
  readonly second: {name: string; iconSrc: string; tier: number};
  readonly result: {name: string; iconSrc: string; tier: number};
}

export interface EquipmentDiffChip {
  readonly key: string;
  readonly name: string;
  readonly iconSrc: string;
  readonly tier: number;
  readonly status: 'added' | 'modified' | 'removed';
  readonly summary: string;
}

/** 6. Boss 领袖血量涨跌 + 悬赏敌人 + 全局规则变动 */
export interface LeaderHpDeltaBar {
  readonly key: string;
  readonly name: string;
  readonly iconSrc: string;
  readonly status: 'added' | 'modified' | 'removed' | 'unchanged';
  readonly health: readonly LeaderHealthDelta[];
  readonly hasIncreases: boolean;
  readonly hasDecreases: boolean;
  readonly addedHiddenCore: boolean;
  readonly note: string;
}

export interface BountyDiffChip {
  readonly key: string;
  readonly name: string;
  readonly iconSrc: string;
  readonly status: 'added' | 'modified' | 'removed';
  readonly fundsText: string;
  readonly when: string;
  readonly summary: string;
}

export interface GlobalRuleChangeTag {
  readonly key: string;
  readonly label: string;
}

/** 顶层赛制 / 补丁核心 KPI 指标卡 */
export interface MacroRuleKpi {
  readonly label: string;
  readonly before: string;
  readonly after: string;
  readonly deltaText: string;
  readonly changed: boolean;
  readonly tone: 'up' | 'down' | 'neutral';
}

export interface PatchNoteShowcaseItem {
  readonly id: string;
  readonly category: DiffCategory;
  readonly kind: PatchNote['kind'];
  readonly summary?: string;
  readonly text: string;
  readonly enemyTable?: PatchNote['enemyTable'];
  readonly targets: readonly {
    readonly key: string;
    readonly category: DiffCategory;
    readonly name: string;
  }[];
}

export interface SeasonDiffInfographic {
  readonly headlines: readonly string[];
  readonly macroKpis: readonly MacroRuleKpi[];
  readonly kpiMode: 'season' | 'patch';
  readonly moduleBars: readonly ModuleChartBar[];
  readonly covenantNodes: readonly CovenantRosterNode[];
  readonly covenantCurves: readonly CovenantCurveSeries[];
  readonly operatorTiers: readonly OperatorTierBar[];
  readonly additionalOperatorChanges: readonly AdditionalOperatorChange[];
  readonly strategyDeltas: readonly StrategyHpDeltaItem[];
  readonly strategyHpChanges: readonly StrategyHpDeltaItem[];
  readonly strategySkillOnlyChanges: readonly StrategyHpDeltaItem[];
  readonly dispatchSteps: readonly DispatchStepDiff[];
  readonly hasDispatchChanges: boolean;
  readonly totalUpgradeCostBefore: number;
  readonly totalUpgradeCostAfter: number;
  readonly comboDiffs: readonly ComboRecipeDiff[];
  readonly equipmentChanges: readonly EquipmentDiffChip[];
  readonly leaderDeltas: readonly LeaderHpDeltaBar[];
  readonly bountyChanges: readonly BountyDiffChip[];
  readonly ruleChanges: readonly GlobalRuleChangeTag[];
  readonly patchNoteItems: readonly PatchNoteShowcaseItem[];
  readonly reversedNotes: boolean;
  readonly unchangedModules: readonly {
    readonly id: DiffCategory;
    readonly label: string;
  }[];
}

const IMG = '/assets/img';
const covIcon = (cov: Covenant): string =>
  `${IMG}/covenants/${cov.icon ?? cov.id}.webp`;

const SAMPLE_LAYERS: readonly number[] = Array.from(
  {length: 21},
  (_, index) => index * 10,
);

function buildCovenantCurves(
  from: SeasonDefinition,
  to: SeasonDefinition,
  nodes: readonly CovenantRosterNode[],
): CovenantCurveSeries[] {
  const series: CovenantCurveSeries[] = [];
  for (const {name, status} of nodes) {
    if (status !== 'modified') continue;
    const nextCov = Object.hasOwn(to.covenants, name)
      ? to.covenants[name]
      : undefined;
    const prevCov = Object.hasOwn(from.covenants, name)
      ? from.covenants[name]
      : undefined;
    if (!nextCov || !prevCov) continue;

    const prevCycle = prevCov.cycleReward?.every ?? null;
    const nextCycle = nextCov.cycleReward?.every ?? null;
    const prevBps = (prevCov.layerBreakpoints ?? []).map((b) => b.layers);
    const nextBps = (nextCov.layerBreakpoints ?? []).map((b) => b.layers);
    const milestoneChanged =
      prevCycle !== nextCycle || prevBps.join(',') !== nextBps.join(',');

    const matchedPrevLabels = new Set<string>();

    nextCov.scaling.forEach((nextMetric, idx) => {
      const prevMetric = matchScalingMetric(prevCov.scaling, nextMetric);
      if (prevMetric) {
        matchedPrevLabels.add(prevMetric.label);
        const beforeValues = SAMPLE_LAYERS.map((L) => round1(prevMetric.at(L)));
        const afterValues = SAMPLE_LAYERS.map((L) => round1(nextMetric.at(L)));
        const curveChanged =
          beforeValues.some(
            (val, i) => Math.abs(val - afterValues[i]) >= 0.05,
          ) || prevMetric.unit !== nextMetric.unit;
        if (!curveChanged && !(idx === 0 && milestoneChanged)) return;
        const b100 = round1(prevMetric.at(100));
        const a100 = round1(nextMetric.at(100));
        series.push({
          key: `${name}::${nextMetric.label}`,
          name,
          metricLabel: nextMetric.label,
          unit: nextMetric.unit,
          condition: nextMetric.condition,
          mode: 'modified',
          color: nextCov.color || ADDON_COLOR,
          iconSrc: covIcon(nextCov),
          layers: SAMPLE_LAYERS,
          beforeValues,
          afterValues,
          beforeAt100: b100,
          afterAt100: a100,
          deltaAt100:
            prevMetric.unit === nextMetric.unit ? round1(a100 - b100) : null,
          beforeCycleEvery: idx === 0 ? prevCycle : null,
          afterCycleEvery: idx === 0 ? nextCycle : null,
          beforeBreakpoints: idx === 0 ? prevBps : [],
          afterBreakpoints: idx === 0 ? nextBps : [],
        });
      } else {
        const afterValues = SAMPLE_LAYERS.map((L) => round1(nextMetric.at(L)));
        const a100 = round1(nextMetric.at(100));
        series.push({
          key: `${name}::add::${nextMetric.label}`,
          name,
          metricLabel: nextMetric.label,
          unit: nextMetric.unit,
          condition: nextMetric.condition,
          mode: 'added',
          color: nextCov.color || ADDON_COLOR,
          iconSrc: covIcon(nextCov),
          layers: SAMPLE_LAYERS,
          beforeValues: null,
          afterValues,
          beforeAt100: null,
          afterAt100: a100,
          deltaAt100: null,
          beforeCycleEvery: null,
          afterCycleEvery: null,
          beforeBreakpoints: [],
          afterBreakpoints: [],
        });
      }
    });

    for (const prevMetric of prevCov.scaling) {
      if (matchedPrevLabels.has(prevMetric.label)) continue;
      const beforeValues = SAMPLE_LAYERS.map((L) => round1(prevMetric.at(L)));
      const b100 = round1(prevMetric.at(100));
      series.push({
        key: `${name}::del::${prevMetric.label}`,
        name,
        metricLabel: prevMetric.label,
        unit: prevMetric.unit,
        condition: prevMetric.condition,
        mode: 'removed',
        color: prevCov.color || ADDON_COLOR,
        iconSrc: covIcon(prevCov),
        layers: SAMPLE_LAYERS,
        beforeValues,
        afterValues: null,
        beforeAt100: b100,
        afterAt100: null,
        deltaAt100: null,
        beforeCycleEvery: null,
        afterCycleEvery: null,
        beforeBreakpoints: [],
        afterBreakpoints: [],
      });
    }
  }
  return series;
}

function summarizeCovenantBrief(
  status: 'added' | 'modified' | 'removed',
  prev: Covenant | undefined,
  next: Covenant | undefined,
  entry: VisualDiffEntry,
): string {
  if (status === 'added' && next) {
    return `新增${next.kind === 'core' ? '核心' : '附加'}（${next.need}人激活）`;
  }
  if (status === 'removed' && prev) {
    return `移出${prev.kind === 'core' ? '核心' : '附加'}池`;
  }
  if (!prev || !next) {
    return entry.notes[0]?.summary || '机制调整';
  }
  const tags: string[] = [];
  if (prev.need !== next.need) tags.push(`${prev.need}→${next.need}人`);

  for (const nextMetric of next.scaling) {
    const prevMetric = matchScalingMetric(prev.scaling, nextMetric);
    if (!prevMetric) {
      tags.push(`新增「${nextMetric.label}」`);
      break;
    }
    if (prevMetric.unit === nextMetric.unit) {
      const d = round1(nextMetric.at(100) - prevMetric.at(100));
      if (d !== 0) {
        tags.push(`100层 ${d > 0 ? '+' : ''}${d}${nextMetric.unit}`);
        break;
      }
    }
  }

  if (
    prev.cycleReward &&
    next.cycleReward &&
    prev.cycleReward.every !== next.cycleReward.every
  ) {
    tags.push(`周期 ${prev.cycleReward.every}→${next.cycleReward.every}层`);
  }
  if (
    prev.layerBreakpoints?.length &&
    next.layerBreakpoints?.length &&
    prev.layerBreakpoints[0].layers !== next.layerBreakpoints[0].layers
  ) {
    tags.push(
      `门槛 ${prev.layerBreakpoints[0].layers}→${next.layerBreakpoints[0].layers}层`,
    );
  }
  if (prev.restrictedModeAbsent !== next.restrictedModeAbsent) {
    tags.push(next.restrictedModeAbsent ? '受限缺席' : '解禁受限池');
  }
  if (prev.bonus !== next.bonus) {
    const tierPrefix =
      next.bonus.match(/^(\d+[名人])/)?.[1] ??
      prev.bonus.match(/^(\d+[名人])/)?.[1];
    tags.push(tierPrefix ? `${tierPrefix}强化调整` : '强化效果调整');
  }
  if (prev.effect !== next.effect && tags.length < 2) {
    tags.push('基础效果调整');
  }
  for (const note of entry.notes) {
    const label =
      note.summary ||
      (note.kind === 'fix'
        ? '机制修复'
        : note.kind === 'tuning'
          ? '机制调优'
          : '机制补充');
    if (!tags.includes(label)) tags.push(label);
  }
  return tags.length ? tags.slice(0, 2).join(' · ') : '词条与机制调整';
}

function summarizeOperatorChangeTag(entry: VisualDiffEntry): string {
  const keys = new Set(entry.rows.filter((r) => r.changed).map((r) => r.key));
  const covChanged = keys.has('covenants');
  const traitChanged = keys.has('trait') || keys.has('elite');
  if (covChanged && traitChanged) return '盟约+特质';
  if (covChanged) return '盟约';
  if (keys.has('sellMechanics') && !traitChanged) return '售价';
  if (keys.has('price')) return '价格';
  if (traitChanged) return '特质';
  if (entry.notes.length) return '修正';
  return '调整';
}

function buildOperatorTiers(
  comparison: SeasonVisualComparison,
): OperatorTierBar[] {
  const {from, to, entries, replacements} = comparison;
  const ops = entries.filter((entry) => entry.subKind === 'operator');
  const tiers = [...new Set([...to.rules.tiers, ...from.rules.tiers])].sort(
    (a, b) => a - b,
  );
  const opReplacements = replacements.filter((r) => r.category === 'operators');
  const pairedAddedKeys = new Set(opReplacements.map((r) => r.toKey));
  const pairedRemovedKeys = new Set(opReplacements.map((r) => r.fromKey));

  const badge = (entry: VisualDiffEntry, tag?: string): OperatorTierChip => ({
    key: entry.key,
    name: entry.name,
    avatarSrc: (entry.right ?? entry.left)?.iconSrc ?? '',
    tag,
  });

  return tiers.map((tier) => {
    const tierLabel =
      to.rules.tierLabels[tier] ?? from.rules.tierLabels[tier] ?? String(tier);
    const beforeOps = ops.filter((op) => op.left?.tier === tier);
    const afterOps = ops.filter((op) => op.right?.tier === tier);
    const tierReps = opReplacements.filter((r) => r.tier === tier);
    const addedOps = afterOps
      .filter((op) => op.status === 'added' && !pairedAddedKeys.has(op.key))
      .map((op) => badge(op));
    const removedOps = beforeOps
      .filter((op) => op.status === 'removed' && !pairedRemovedKeys.has(op.key))
      .map((op) => badge(op));
    const shiftedInOps = afterOps.flatMap((op) => {
      const prevTier = op.left?.tier;
      if (
        op.status !== 'modified' ||
        prevTier === undefined ||
        prevTier === tier
      )
        return [];
      return [
        {
          key: op.key,
          name: op.name,
          avatarSrc: (op.right ?? op.left)?.iconSrc ?? '',
          fromTierLabel: from.rules.tierLabels[prevTier] ?? String(prevTier),
        },
      ];
    });
    const modifiedOps = afterOps
      .filter((op) => op.status === 'modified' && op.left?.tier === tier)
      .map((op) => badge(op, summarizeOperatorChangeTag(op)));

    return {
      tier,
      tierLabel,
      beforeCount: beforeOps.length,
      afterCount: afterOps.length,
      deltaCount: afterOps.length - beforeOps.length,
      replacements: tierReps,
      addedOps,
      removedOps,
      shiftedInOps,
      modifiedOps,
    };
  });
}

function buildAdditionalOperatorChanges(
  entries: readonly VisualDiffEntry[],
): AdditionalOperatorChange[] {
  const out: AdditionalOperatorChange[] = [];
  for (const entry of entries) {
    if (
      entry.subKind !== 'additional-operator' ||
      entry.status === 'unchanged'
    ) {
      continue;
    }
    const side = entry.right ?? entry.left;
    const transfer = entry.links.find((l) => l.kind === 'pool-transfer');
    out.push({
      key: entry.key,
      name: entry.name,
      avatarSrc: side?.iconSrc ?? '',
      status: entry.status,
      sourceLabel: side?.badges[0]?.label ?? '自选/替补',
      transferHint: transfer?.label,
    });
  }
  return out;
}

function buildComboDiffs(
  from: SeasonDefinition,
  to: SeasonDefinition,
): ComboRecipeDiff[] {
  const keyOf = ([first, second, result]: EquipmentCombo) =>
    JSON.stringify([[first, second].sort(), result]);
  const prevSet = new Set(from.equipmentCombos.map(keyOf));
  const nextSet = new Set(to.equipmentCombos.map(keyOf));
  const allEq = new Map([
    ...from.equipment.map((e) => [e.name, e] as const),
    ...to.equipment.map((e) => [e.name, e] as const),
  ]);
  const resolveEq = (name: string) => {
    const eq = allEq.get(name);
    return {
      name,
      iconSrc: eq ? `${IMG}/equipment/${eq.icon}.webp` : '',
      tier: eq?.tier ?? 1,
    };
  };

  const out: ComboRecipeDiff[] = [];
  for (const combo of to.equipmentCombos) {
    if (!prevSet.has(keyOf(combo))) {
      out.push({
        status: 'added',
        first: resolveEq(combo[0]),
        second: resolveEq(combo[1]),
        result: resolveEq(combo[2]),
      });
    }
  }
  for (const combo of from.equipmentCombos) {
    if (!nextSet.has(keyOf(combo))) {
      out.push({
        status: 'removed',
        first: resolveEq(combo[0]),
        second: resolveEq(combo[1]),
        result: resolveEq(combo[2]),
      });
    }
  }
  return out;
}

function buildEquipmentChanges(
  entries: readonly VisualDiffEntry[],
): EquipmentDiffChip[] {
  const out: EquipmentDiffChip[] = [];
  for (const entry of entries) {
    if (entry.subKind !== 'equipment' || entry.status === 'unchanged') continue;
    const side = entry.right ?? entry.left;
    let summary: string;
    if (entry.status === 'added') summary = '新增装备';
    else if (entry.status === 'removed') summary = '移出装备';
    else {
      const changed = new Map(
        entry.rows.filter((r) => r.changed).map((r) => [r.key, r] as const),
      );
      const parts: string[] = [];
      const priceRow = changed.get('price');
      if (priceRow?.before && priceRow.after) {
        parts.push(`价格 ${priceRow.before}→${priceRow.after}`);
      }
      const tierRow = changed.get('tier');
      if (tierRow?.before && tierRow.after) {
        parts.push(`${tierRow.before}→${tierRow.after}`);
      }
      if (changed.has('effect')) parts.push('基础效果');
      if (changed.has('advanced')) parts.push('进阶效果');
      if (changed.has('recipe')) parts.push('合成配方');
      if (changed.has('covenant')) parts.push('所属盟约');
      if (!parts.length && entry.notes.length) {
        parts.push(entry.notes[0].summary || '机制修正');
      }
      summary = parts.slice(0, 2).join(' · ') || '属性调整';
    }
    out.push({
      key: entry.key,
      name: entry.name,
      iconSrc: side?.iconSrc ?? '',
      tier: entry.tier ?? 1,
      status: entry.status,
      summary,
    });
  }
  return out;
}

function buildBountyChanges(
  from: SeasonDefinition,
  to: SeasonDefinition,
  entries: readonly VisualDiffEntry[],
): BountyDiffChip[] {
  const prevMap = new Map(from.rules.bounties.map((b) => [b.name, b] as const));
  const nextMap = new Map(to.rules.bounties.map((b) => [b.name, b] as const));
  const out: BountyDiffChip[] = [];
  for (const entry of entries) {
    if (entry.subKind !== 'bounty' || entry.status === 'unchanged') continue;
    const prev = prevMap.get(entry.name);
    const next = nextMap.get(entry.name);
    const ref = next ?? prev;
    if (!ref) continue;
    const fundsText =
      prev && next && prev.funds !== next.funds
        ? `+${prev.funds}→+${next.funds} 资金`
        : `+${ref.funds} 资金`;
    let summary: string;
    if (entry.status === 'added') summary = '新增悬赏';
    else if (entry.status === 'removed') summary = '移出悬赏';
    else {
      const changedKeys = entry.rows
        .filter((r) => r.changed)
        .map((r) => r.label);
      summary = changedKeys.slice(0, 2).join(' · ') || '机制修正';
    }
    out.push({
      key: entry.key,
      name: entry.name,
      iconSrc: `${IMG}/enemies/${ref.enemyId}.webp`,
      status: entry.status,
      fundsText,
      when: ref.when,
      summary,
    });
  }
  return out;
}

function buildPatchNoteShowcase(
  comparison: SeasonVisualComparison,
): PatchNoteShowcaseItem[] {
  return comparison.patchNotes.map((note) => {
    const targets: {
      readonly key: string;
      readonly category: DiffCategory;
      readonly name: string;
    }[] = [];
    for (const entityName of note.entities ?? []) {
      const found =
        comparison.entries.find(
          (e) =>
            e.category === note.category &&
            e.name === entityName &&
            e.subKind !== 'additional-operator',
        ) ??
        comparison.entries.find(
          (e) => e.category === note.category && e.name === entityName,
        );
      if (found) {
        targets.push({
          key: found.key,
          category: found.category,
          name: found.name,
        });
      }
    }
    return {
      id: note.id,
      category: note.category,
      kind: note.kind,
      summary: note.summary,
      text: note.text,
      enemyTable: note.enemyTable,
      targets,
    };
  });
}

/**
 * 从任意两个版本及其 VisualComparison 中提炼供图表直接渲染的可视化聚合数据。
 * 自动适配「跨大赛季换代」「季中平衡补丁」「装备/Boss 专项补丁」等任意更新形态。
 */
export function buildSeasonDiffInfographic(
  comparison: SeasonVisualComparison,
): SeasonDiffInfographic {
  const {from, to, byCategory} = comparison;

  // 1. 模块分布条
  const moduleMeta: readonly {id: DiffCategory; label: string}[] = [
    {id: 'covenants', label: '盟约体系'},
    {id: 'strategies', label: '开局策略'},
    {id: 'equipment', label: '装备合成'},
    {id: 'operators', label: '干员卡池'},
    {id: 'rules', label: 'Boss与规则'},
  ];
  const moduleBars: ModuleChartBar[] = moduleMeta.map(({id, label}) => {
    const stat = byCategory[id];
    const poolTotal = stat.totalChanges + stat.unchanged;
    const changePercent =
      poolTotal > 0 ? Math.round((stat.totalChanges / poolTotal) * 100) : 0;
    return {
      id,
      label,
      ...stat,
      poolTotal,
      changePercent,
    };
  });

  // 2. 盟约轮换图谱 + 全量层数曲线
  const covenantNodes: CovenantRosterNode[] = [];
  for (const entry of comparison.entries) {
    if (entry.category !== 'covenants' || entry.status === 'unchanged') {
      continue;
    }
    const prev = Object.hasOwn(from.covenants, entry.name)
      ? from.covenants[entry.name]
      : undefined;
    const next = Object.hasOwn(to.covenants, entry.name)
      ? to.covenants[entry.name]
      : undefined;
    const refCov = next ?? prev;
    if (!refCov) continue;
    covenantNodes.push({
      key: entry.key,
      name: entry.name,
      kind: refCov.kind,
      status: entry.status,
      iconSrc: covIcon(refCov),
      color: refCov.color || ADDON_COLOR,
      brief: summarizeCovenantBrief(entry.status, prev, next, entry),
      noteOnly: entry.noteOnly,
    });
  }
  const covenantCurves = buildCovenantCurves(from, to, covenantNodes);

  // 3. 干员等阶分布 + 自选池联动
  const operatorTiers = buildOperatorTiers(comparison);
  const additionalOperatorChanges = buildAdditionalOperatorChanges(
    comparison.entries,
  );

  // 4. 策略生命与技能变化拆组
  const prevStMap = new Map(from.strategies.map((s) => [s.name, s]));
  const nextStMap = new Map(to.strategies.map((s) => [s.name, s]));
  const strategyDeltas: StrategyHpDeltaItem[] = [];
  for (const entry of comparison.entries) {
    if (entry.category !== 'strategies' || entry.status === 'unchanged') {
      continue;
    }
    const prev = prevStMap.get(entry.name);
    const next = nextStMap.get(entry.name);
    const refSt = next ?? prev;
    if (!refSt) continue;
    strategyDeltas.push({
      key: entry.key,
      name: entry.name,
      portraitSrc: `${IMG}/strategies/${refSt.portrait}.webp`,
      category: refSt.category,
      status: entry.status,
      changeKind: entry.strategyChangeKind ?? 'skill-only',
      changeTags: entry.changeTags,
      beforeHp: prev?.hp ?? null,
      afterHp: next?.hp ?? null,
      deltaHp:
        prev && next ? next.hp - prev.hp : next ? next.hp : -(prev?.hp ?? 0),
      skillSummary: `【${refSt.skill}】${refSt.effect}`,
      noteSummary: entry.notes[0]?.summary ?? entry.notes[0]?.text,
    });
  }

  const strategyHpChanges = strategyDeltas
    .filter(
      (s) =>
        s.status === 'added' ||
        s.status === 'removed' ||
        (s.beforeHp !== null && s.afterHp !== null && s.beforeHp !== s.afterHp),
    )
    .sort((a, b) => {
      if (a.status !== b.status) {
        const rank = {added: 0, modified: 1, removed: 2};
        return rank[a.status] - rank[b.status];
      }
      return b.deltaHp - a.deltaHp || a.name.localeCompare(b.name, 'zh-CN');
    });

  const strategySkillOnlyChanges = strategyDeltas.filter(
    (s) =>
      s.status === 'modified' &&
      s.beforeHp !== null &&
      s.afterHp !== null &&
      s.beforeHp === s.afterHp,
  );

  // 5. 调度中心升本阶梯、合成配方与单件装备调整
  const oldLevels = new Map(
    from.rules.dispatchLevels.map((step) => [step.level, step]),
  );
  const newLevels = new Map(
    to.rules.dispatchLevels.map((step) => [step.level, step]),
  );
  const levels = [...new Set([...oldLevels.keys(), ...newLevels.keys()])].sort(
    (a, b) => a - b,
  );
  let totalUpgradeCostBefore = 0;
  let totalUpgradeCostAfter = 0;
  const dispatchSteps: DispatchStepDiff[] = [];
  for (const level of levels) {
    const b = oldLevels.get(level);
    const a = newLevels.get(level);
    totalUpgradeCostBefore += b?.upgradeCost ?? 0;
    totalUpgradeCostAfter += a?.upgradeCost ?? 0;
    const deltaCost = (a?.upgradeCost ?? 0) - (b?.upgradeCost ?? 0);
    const changed =
      b?.upgradeCost !== a?.upgradeCost ||
      b?.operatorSlots !== a?.operatorSlots ||
      b?.equipmentSlots !== a?.equipmentSlots;
    dispatchSteps.push({
      level,
      beforeCost: b?.upgradeCost ?? null,
      afterCost: a?.upgradeCost ?? null,
      deltaCost,
      beforeOpSlots: b?.operatorSlots ?? null,
      afterOpSlots: a?.operatorSlots ?? null,
      beforeEqSlots: b?.equipmentSlots ?? null,
      afterEqSlots: a?.equipmentSlots ?? null,
      changed,
    });
  }

  const globalRuleEntry = comparison.entries.find(
    (e) => e.subKind === 'global-rule',
  );
  const ruleChanges: GlobalRuleChangeTag[] = (globalRuleEntry?.rows ?? [])
    .filter((r) => r.changed)
    .map((r) => ({key: r.key, label: r.label}));

  const hasDispatchChanges =
    dispatchSteps.some((step) => step.changed) ||
    ruleChanges.some(
      (r) => r.key === 'dispatchLevels' || r.key === 'dispatchByMode',
    );
  const comboDiffs = buildComboDiffs(from, to);
  const equipmentChanges = buildEquipmentChanges(comparison.entries);

  // 6. Boss 领袖血量、隐秘核心与悬赏敌人变化
  const prevLdMap = new Map(from.leaders.map((l) => [l.name, l]));
  const nextLdMap = new Map(to.leaders.map((l) => [l.name, l]));
  // 分回合的敌人调整与领袖基础生命是两套数据。保留两端都有实装表的领袖供核对。
  const includeStableHp =
    from.leaderHealth &&
    to.leaderHealth &&
    comparison.patchNotes.some((note) => note.enemyTable);
  const leaderDeltas: LeaderHpDeltaBar[] = [];
  for (const entry of comparison.entries) {
    if (entry.subKind !== 'leader') continue;
    if (entry.status === 'unchanged' && !includeStableHp) continue;
    const prev = prevLdMap.get(entry.name);
    const next = nextLdMap.get(entry.name);
    const refLd = next ?? prev;
    if (!refLd) continue;
    const health = compareLeaderHealth(from, to, prev, next);
    if (entry.status === 'unchanged' && !health.length) continue;
    const addedHiddenCore = Boolean(
      prev && !prev.hiddenCore && next?.hiddenCore,
    );
    const notes = entry.notes.flatMap((note) =>
      note.summary ? [note.summary] : [],
    );
    if (prev && next && prev.profile.defense !== next.profile.defense) {
      notes.push(next.profile.defense);
    }
    leaderDeltas.push({
      key: entry.key,
      name: entry.name,
      iconSrc: `${IMG}/leaders/${refLd.id}.webp`,
      status: entry.status,
      health,
      hasIncreases: health.some(
        (row) =>
          row.before !== null && row.after !== null && row.after > row.before,
      ),
      hasDecreases: health.some(
        (row) =>
          row.before !== null && row.after !== null && row.after < row.before,
      ),
      addedHiddenCore,
      note: notes.join(' · '),
    });
  }
  const changedLeaders = leaderDeltas.filter(
    (leader) => leader.status !== 'unchanged',
  );
  const bountyChanges = buildBountyChanges(from, to, comparison.entries);

  // 7. 顶层核心 KPI（大赛季结构型 / 数据驱动动态补丁型，不再写死特定模块）
  const costDelta = totalUpgradeCostAfter - totalUpgradeCostBefore;
  const opPoolDelta = to.operators.length - from.operators.length;
  const borrowDelta = to.rules.borrowLimit - from.rules.borrowLimit;
  const deployDelta =
    to.meta.baseDeploymentLimit - from.meta.baseDeploymentLimit;
  const addedCovs = covenantNodes
    .filter((c) => c.status === 'added')
    .map((c) => `【${c.name}】`);
  const removedCovs = covenantNodes
    .filter((c) => c.status === 'removed')
    .map((c) => `【${c.name}】`);

  const hasStructuralShift =
    opPoolDelta !== 0 ||
    costDelta !== 0 ||
    deployDelta !== 0 ||
    borrowDelta !== 0 ||
    addedCovs.length > 0 ||
    removedCovs.length > 0 ||
    from.meta.roundLimits.standard !== to.meta.roundLimits.standard;

  const fixedOpsChanged = comparison.entries.filter(
    (e) => e.subKind === 'operator' && e.status !== 'unchanged',
  );
  const fixedOpsModified = fixedOpsChanged.filter(
    (e) => e.status === 'modified',
  ).length;
  const opRepCount = comparison.replacements.filter(
    (r) => r.category === 'operators',
  ).length;
  const hpUpCount = strategyHpChanges.filter(
    (s) => s.status === 'modified' && s.deltaHp > 0,
  ).length;
  const hpDownCount = strategyHpChanges.filter(
    (s) => s.status === 'modified' && s.deltaHp < 0,
  ).length;
  const strategySkillTouchedCount = strategyDeltas.filter(
    (s) =>
      s.changeKind === 'skill-only' ||
      s.changeKind === 'hp-and-skill' ||
      s.changeKind === 'note-only',
  ).length;

  const kpiMode: 'season' | 'patch' =
    hasStructuralShift || comparison.totals.totalChanges === 0
      ? 'season'
      : 'patch';

  const buildDynamicPatchKpis = (): MacroRuleKpi[] => {
    const candidates: {priority: number; kpi: MacroRuleKpi}[] = [];

    if (fixedOpsChanged.length > 0 || additionalOperatorChanges.length > 0) {
      const total = fixedOpsChanged.length + additionalOperatorChanges.length;
      const parts: string[] = [];
      if (opRepCount > 0) parts.push(`${opRepCount} 组替换`);
      if (fixedOpsModified > 0) parts.push(`${fixedOpsModified} 调整`);
      if (additionalOperatorChanges.length > 0) {
        parts.push(`${additionalOperatorChanges.length} 自选池`);
      }
      candidates.push({
        priority: total * 10 + 4,
        kpi: {
          label: '干员卡池改动',
          before: `${from.operators.length} 固定`,
          after: `${fixedOpsChanged.length} 项`,
          deltaText: parts.join(' · ') || '干员调整',
          changed: true,
          tone: 'up',
        },
      });
    }

    if (strategyHpChanges.length > 0) {
      candidates.push({
        priority: strategyHpChanges.length * 10 + 3,
        kpi: {
          label: '策略生命值调整',
          before: `${from.strategies.length} 策略`,
          after: `${strategyHpChanges.length} 项`,
          deltaText:
            hpUpCount || hpDownCount
              ? `↑${hpUpCount} 上调 · ↓${hpDownCount} 下调`
              : `${strategyHpChanges.length} 项增删`,
          changed: true,
          tone:
            hpUpCount > hpDownCount
              ? 'up'
              : hpDownCount > hpUpCount
                ? 'down'
                : 'neutral',
        },
      });
    }

    if (strategySkillTouchedCount > 0) {
      candidates.push({
        priority: strategySkillTouchedCount * 10 + 2,
        kpi: {
          label: '策略机制与修复',
          before: '技能 / 规则',
          after: `${strategySkillTouchedCount} 项`,
          deltaText:
            strategySkillOnlyChanges.length > 0
              ? `含 ${strategySkillOnlyChanges.length} 项纯技能/修复`
              : '均伴随生命调整',
          changed: true,
          tone: 'up',
        },
      });
    }

    if (equipmentChanges.length > 0 || comboDiffs.length > 0) {
      const addedEq = equipmentChanges.filter(
        (e) => e.status === 'added',
      ).length;
      const modEq = equipmentChanges.filter(
        (e) => e.status === 'modified',
      ).length;
      const delEq = equipmentChanges.filter(
        (e) => e.status === 'removed',
      ).length;
      const parts: string[] = [];
      if (addedEq) parts.push(`+${addedEq} 新`);
      if (modEq) parts.push(`~${modEq} 改`);
      if (delEq) parts.push(`−${delEq} 移`);
      if (comboDiffs.length) parts.push(`${comboDiffs.length} 合成配方`);
      candidates.push({
        priority: (equipmentChanges.length + comboDiffs.length) * 10 + 3,
        kpi: {
          label: '装备与合成改动',
          before: `${from.equipment.length} 件`,
          after: `${equipmentChanges.length} 项`,
          deltaText: parts.join(' · ') || '装备调整',
          changed: true,
          tone: 'up',
        },
      });
    }

    if (covenantNodes.length > 0) {
      candidates.push({
        priority: covenantNodes.length * 10 + 1,
        kpi: {
          label: '盟约效果与曲线',
          before: `${Object.keys(from.covenants).length} 盟约`,
          after: `${covenantNodes.length} 个`,
          deltaText: covenantCurves.length
            ? `含 ${covenantCurves.length} 条曲线变动`
            : '词条与机制修正',
          changed: true,
          tone: 'up',
        },
      });
    }

    const enemyAndRuleTotal =
      changedLeaders.length + bountyChanges.length + ruleChanges.length;
    if (enemyAndRuleTotal > 0) {
      const parts: string[] = [];
      if (changedLeaders.length) parts.push(`${changedLeaders.length} 领袖`);
      if (bountyChanges.length) parts.push(`${bountyChanges.length} 悬赏`);
      if (ruleChanges.length) parts.push(`${ruleChanges.length} 规则`);
      candidates.push({
        priority: enemyAndRuleTotal * 10 + 2,
        kpi: {
          label: 'Boss / 悬赏与规则',
          before: '关卡环境',
          after: `${enemyAndRuleTotal} 项`,
          deltaText: parts.join(' · '),
          changed: true,
          tone: 'up',
        },
      });
    }

    if (comparison.patchNotes.length > 0 && candidates.length < 4) {
      const fixCount = comparison.patchNotes.filter(
        (n) => n.kind === 'fix',
      ).length;
      candidates.push({
        priority: comparison.patchNotes.length * 8,
        kpi: {
          label: '机制修正与修复',
          before: '补充日志',
          after: `${comparison.patchNotes.length} 条`,
          deltaText:
            fixCount > 0 ? `含 ${fixCount} 项 Bug 修复` : '底层机制调优',
          changed: true,
          tone: 'up',
        },
      });
    }

    return candidates
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4)
      .map((item) => item.kpi);
  };

  const macroKpis: MacroRuleKpi[] =
    kpiMode === 'season'
      ? [
          {
            label: '固定干员池规模',
            before: `${from.operators.length} 名`,
            after: `${to.operators.length} 名`,
            deltaText:
              opPoolDelta === 0
                ? '容量不变'
                : `${opPoolDelta > 0 ? '+' : ''}${opPoolDelta} 名`,
            changed: opPoolDelta !== 0,
            tone: opPoolDelta > 0 ? 'up' : opPoolDelta < 0 ? 'down' : 'neutral',
          },
          {
            label: '升至满级累计基础费',
            before: `${totalUpgradeCostBefore} 资金`,
            after: `${totalUpgradeCostAfter} 资金`,
            deltaText:
              costDelta === 0
                ? '费用不变'
                : `${costDelta > 0 ? '+' : ''}${costDelta} 资金`,
            changed: costDelta !== 0,
            tone: costDelta < 0 ? 'up' : costDelta > 0 ? 'down' : 'neutral',
          },
          {
            label: '场上基础部署上限',
            before: `${from.meta.baseDeploymentLimit} 人`,
            after: `${to.meta.baseDeploymentLimit} 人`,
            deltaText:
              deployDelta === 0
                ? `${to.meta.roundLimits.standard} 回合制`
                : `${deployDelta > 0 ? '+' : ''}${deployDelta} 部署位`,
            changed:
              deployDelta !== 0 ||
              from.meta.roundLimits.standard !== to.meta.roundLimits.standard,
            tone: deployDelta > 0 ? 'up' : 'neutral',
          },
          {
            label: '备战助战借用上限',
            before: `${from.rules.borrowLimit} 名`,
            after: `${to.rules.borrowLimit} 名`,
            deltaText:
              borrowDelta === 0
                ? '上限不变'
                : `${borrowDelta > 0 ? '+' : ''}${borrowDelta} 名`,
            changed: borrowDelta !== 0,
            tone: borrowDelta > 0 ? 'up' : borrowDelta < 0 ? 'down' : 'neutral',
          },
        ]
      : buildDynamicPatchKpis();

  // 8. 自动提炼人话速读结论
  const headlines: string[] = [];
  if (addedCovs.length || removedCovs.length) {
    const parts: string[] = [];
    if (addedCovs.length) parts.push(`新入池盟约 ${addedCovs.join('、')}`);
    if (removedCovs.length) parts.push(`轮换移出 ${removedCovs.join('、')}`);
    if (byCategory.covenants.modified > 0) {
      parts.push(`调整 ${byCategory.covenants.modified} 个既有盟约`);
    }
    headlines.push(`阵营轮换：${parts.join('，')}。`);
  } else if (covenantNodes.length > 0) {
    const names = covenantNodes.map((c) => `【${c.name}】`).join('、');
    headlines.push(
      `盟约调整：涉及 ${names} 共 ${covenantNodes.length} 个盟约。`,
    );
  }

  if (fixedOpsChanged.length > 0 || additionalOperatorChanges.length > 0) {
    const opParts: string[] = [];
    const opReps = comparison.replacements.filter(
      (r) => r.category === 'operators',
    );
    if (opReps.length > 0) {
      opParts.push(
        `对位替换 ${opReps.map((r) => `${r.fromName} → ${r.toName}`).join('、')}`,
      );
    }
    const pureAdded =
      fixedOpsChanged.filter((e) => e.status === 'added').length -
      opReps.length;
    const pureRemoved =
      fixedOpsChanged.filter((e) => e.status === 'removed').length -
      opReps.length;
    if (pureAdded > 0) opParts.push(`新增 ${pureAdded} 名`);
    if (fixedOpsModified > 0) opParts.push(`调整 ${fixedOpsModified} 名干员`);
    if (pureRemoved > 0) opParts.push(`移出 ${pureRemoved} 名`);
    if (additionalOperatorChanges.length > 0) {
      opParts.push(`自选/替补池联动 ${additionalOperatorChanges.length} 项`);
    }
    headlines.push(`干员卡池：${opParts.join('，')}。`);
  }

  if (
    costDelta !== 0 ||
    comboDiffs.length > 0 ||
    equipmentChanges.length > 0 ||
    strategyDeltas.length > 0
  ) {
    const econParts: string[] = [];
    if (costDelta !== 0) {
      econParts.push(
        `满本累计升级费 ${totalUpgradeCostBefore}→${totalUpgradeCostAfter}（${costDelta > 0 ? '+' : ''}${costDelta}）`,
      );
    }
    if (comboDiffs.length > 0) {
      const addedCombos = comboDiffs
        .filter((c) => c.status === 'added')
        .map((c) => c.result.name);
      if (addedCombos.length) {
        econParts.push(`新增合成配方「${addedCombos.join('」「')}」`);
      }
    }
    if (equipmentChanges.length > 0) {
      econParts.push(`装备变动 ${equipmentChanges.length} 项`);
    }
    if (strategyDeltas.length > 0) {
      const stDetail: string[] = [];
      if (hpUpCount) stDetail.push(`↑${hpUpCount} 增血`);
      if (hpDownCount) stDetail.push(`↓${hpDownCount} 降血`);
      if (strategySkillTouchedCount)
        stDetail.push(`${strategySkillTouchedCount} 项技能/修复`);
      econParts.push(
        `开局策略变动 ${strategyDeltas.length} 项${stDetail.length ? `（${stDetail.join('，')}）` : ''}`,
      );
    }
    if (econParts.length) {
      headlines.push(`策略与装备：${econParts.join('；')}。`);
    }
  }

  if (comparison.patchNotes.length > 0) {
    const fixCount = comparison.patchNotes.filter(
      (n) => n.kind === 'fix',
    ).length;
    const otherCount = comparison.patchNotes.length - fixCount;
    const parts: string[] = [];
    if (fixCount) parts.push(`${fixCount} 项 Bug 修复`);
    if (otherCount) parts.push(`${otherCount} 项底层机制/AI 调优`);
    headlines.push(`补充修正：收录 ${parts.join('、')}，均已关联至对应实体。`);
  }

  if (
    changedLeaders.length > 0 ||
    bountyChanges.length > 0 ||
    ruleChanges.length > 0 ||
    deployDelta !== 0
  ) {
    const bossParts: string[] = [];
    if (deployDelta !== 0) {
      bossParts.push(
        `基础部署上限 ${from.meta.baseDeploymentLimit}→${to.meta.baseDeploymentLimit} 人`,
      );
    }
    if (changedLeaders.length > 0) {
      const leaders = changedLeaders.map((leader) => {
        if (leader.status === 'added') return `${leader.name}入池`;
        if (leader.status === 'removed') return `${leader.name}移出`;
        if (leader.addedHiddenCore) return `${leader.name}新增隐秘核心`;
        if (leader.hasIncreases && leader.hasDecreases)
          return `${leader.name}各档生命有升有降`;
        if (leader.hasIncreases) return `${leader.name}部分档位生命上调`;
        if (leader.hasDecreases) return `${leader.name}部分档位生命下调`;
        return `${leader.name}调整`;
      });
      bossParts.push(leaders.join('、'));
    }
    if (bountyChanges.length > 0) {
      bossParts.push(`悬赏敌人变动 ${bountyChanges.length} 项`);
    }
    if (ruleChanges.length > 0 && !deployDelta) {
      bossParts.push(
        `赛制规则调整（${ruleChanges
          .slice(0, 2)
          .map((r) => r.label)
          .join('、')}）`,
      );
    }
    if (bossParts.length) {
      headlines.push(`关卡与规则：${bossParts.join('；')}。`);
    }
  }

  const unchangedModules = moduleBars
    .filter((bar) => bar.totalChanges === 0)
    .map(({id, label}) => ({id, label}));

  return {
    headlines,
    macroKpis,
    kpiMode,
    moduleBars,
    covenantNodes,
    covenantCurves,
    operatorTiers,
    additionalOperatorChanges,
    strategyDeltas,
    strategyHpChanges,
    strategySkillOnlyChanges,
    dispatchSteps,
    hasDispatchChanges,
    totalUpgradeCostBefore,
    totalUpgradeCostAfter,
    comboDiffs,
    equipmentChanges,
    leaderDeltas,
    bountyChanges,
    ruleChanges,
    patchNoteItems: buildPatchNoteShowcase(comparison),
    reversedNotes: comparison.reversedNotes,
    unchangedModules,
  };
}
