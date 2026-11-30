import {SEASONS} from '../seasons/registry.ts';
import type {EntityReplacement, PatchNote, SeasonDefinition} from '../types.ts';
import {S1_DECEMBER_2_PREVIEW} from './s1-20261202.ts';

/** 已收录版本的完整快照、修订标签、补充修正说明与分享链接使用的稳定 ID。 */
export interface ComparisonVersion {
  readonly id: string;
  readonly label: string;
  /** 可选紧凑标签，供双栏列头与图解标题在窄屏下复用；缺省回退 label。 */
  readonly shortLabel?: string;
  /** 待生效的公告预览可以显式选中，但不能接管已发布赛季的旧链接。 */
  readonly preview?: true;
  readonly season: SeasonDefinition;
  /** 相对上一修订新增的机制修复 / AI 调优等补充说明（按发布顺序累积）。 */
  readonly patchNotes?: readonly PatchNote[];
  /** 相对上一修订的显式对位替换声明（如 Ⅰ 阶 地灵 → 止颂）。 */
  readonly replacements?: readonly EntityReplacement[];
}

export interface ComparisonVersionInput {
  readonly season: SeasonDefinition;
  readonly id?: string;
  readonly label?: string;
  readonly shortLabel?: string;
  readonly preview?: true;
  readonly patchNotes?: readonly PatchNote[];
  readonly replacements?: readonly EntityReplacement[];
}

export interface RangePatchNotesResult {
  readonly notes: readonly PatchNote[];
  /** 当用户将较新版本放在左侧、较旧版本放在右侧时为 true。 */
  readonly reversed: boolean;
}

export interface RangeReplacementsResult {
  readonly replacements: readonly EntityReplacement[];
  readonly reversed: boolean;
}

/**
 * 组装比较页版本目录。
 * 当同一赛季存在多个修订快照（季中更新）且未手工提供区分标签时，自动附加 ruleVersion 区分重名。
 */
export function buildComparisonVersions(
  inputs: readonly (SeasonDefinition | ComparisonVersionInput)[],
): readonly ComparisonVersion[] {
  const normalized: ComparisonVersionInput[] = inputs.map((item) =>
    'season' in item ? item : {season: item},
  );
  const seasonCounts = new Map<string, number>();
  for (const {season} of normalized) {
    seasonCounts.set(
      season.meta.id,
      (seasonCounts.get(season.meta.id) ?? 0) + 1,
    );
  }
  return normalized.map((entry) => {
    const {season} = entry;
    const baseLabel = `${season.meta.id.toUpperCase()} · ${season.meta.guideSubtitle}`;
    const hasSiblingRevisions = (seasonCounts.get(season.meta.id) ?? 0) > 1;
    const defaultLabel = hasSiblingRevisions
      ? `${baseLabel}（${season.meta.ruleVersion}）`
      : baseLabel;
    return {
      id: entry.id ?? `${season.meta.id}@${season.meta.ruleVersion}`,
      label: entry.label ?? defaultLabel,
      shortLabel: entry.shortLabel,
      preview: entry.preview,
      season,
      patchNotes: entry.patchNotes,
      replacements: entry.replacements,
    };
  });
}

/**
 * 收集两个版本之间的补充修正说明（patchNotes）。
 * 顺向比较（from 早于 to）时汇总 (from, to] 内适用于目标赛季的 patchNotes；
 * 反向比较（from 晚于 to）时收集 (to, from] 并标注 reversed = true，便于界面提示方向。
 * 默认 scope = 'season' 的说明仅在目标端仍属于同一赛季时纳入，防止跨大赛季对比串入上一季的过时热修。
 */
export function collectRangePatchNotes(
  versions: readonly ComparisonVersion[],
  fromId: string,
  toId: string,
): RangePatchNotesResult {
  const fromIdx = versions.findIndex((v) => v.id === fromId);
  const toIdx = versions.findIndex((v) => v.id === toId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) {
    return {notes: [], reversed: false};
  }
  const reversed = fromIdx > toIdx;
  const newerSeasonId = versions[Math.max(fromIdx, toIdx)].season.meta.id;
  const start = Math.min(fromIdx, toIdx) + 1;
  const end = Math.max(fromIdx, toIdx);
  const seen = new Set<string>();
  const notes: PatchNote[] = [];
  for (let i = start; i <= end; i++) {
    const verSeasonId = versions[i].season.meta.id;
    for (const note of versions[i].patchNotes ?? []) {
      if (
        (note.scope ?? 'season') === 'season' &&
        verSeasonId !== newerSeasonId
      ) {
        continue;
      }
      if (seen.has(note.id)) continue;
      seen.add(note.id);
      notes.push(note);
    }
  }
  return {notes, reversed};
}

/**
 * 收集两个版本之间的显式对位替换声明。
 * 若跨多版或反向对比，按方向自动翻转 from/to。
 */
export function collectRangeReplacements(
  versions: readonly ComparisonVersion[],
  fromId: string,
  toId: string,
): RangeReplacementsResult {
  const fromIdx = versions.findIndex((v) => v.id === fromId);
  const toIdx = versions.findIndex((v) => v.id === toId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) {
    return {replacements: [], reversed: false};
  }
  const reversed = fromIdx > toIdx;
  const start = Math.min(fromIdx, toIdx) + 1;
  const end = Math.max(fromIdx, toIdx);
  const list: EntityReplacement[] = [];
  for (let i = start; i <= end; i++) {
    for (const rep of versions[i].replacements ?? []) {
      list.push(
        reversed
          ? {
              category: rep.category,
              from: rep.to,
              to: rep.from,
              note: rep.note,
            }
          : rep,
      );
    }
  }
  return {replacements: list, reversed};
}

/**
 * 比较页独立入口。同季不同修订用 ruleVersion 区分，归档旧快照时须保留该值。
 * 若要归档一次季中更新，在此数组按发布时间从旧到新填入旧快照与当前版本，并可按需附带 patchNotes / replacements。
 */
export const COMPARISON_VERSIONS: readonly ComparisonVersion[] =
  buildComparisonVersions([...SEASONS, S1_DECEMBER_2_PREVIEW]);
