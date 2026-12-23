import {SEASONS} from '../seasons/registry.ts';
import {SEASON_UPDATES, type SeasonUpdate} from '../rosterUpdates.ts';
import type {EntityReplacement, PatchNote, SeasonDefinition} from '../types.ts';
import {ARCHIVED_REVISIONS} from './archives.ts';
import {ANNOUNCEMENT_PREVIEWS} from './previews.ts';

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

function compactRuleVersion(ruleVersion: string, preferAlt = false): string {
  const trimmed = ruleVersion.trim();
  if (trimmed.length <= 14) return trimmed;
  const cnVersion = trimmed.match(/\bCN\s*([\d.]+)\b/i)?.[1];
  const rulesVersion = trimmed.match(/\bV(\d+(?:[._]\d+)*)\b/i)?.[1];
  if (preferAlt && cnVersion) return `CN ${cnVersion}`;
  if (rulesVersion) return `V${rulesVersion.replace(/_/g, '.')}`;
  if (cnVersion) return `CN ${cnVersion}`;
  const parts = trimmed
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    const shortest = parts.reduce((a, b) => (a.length <= b.length ? a : b));
    if (shortest.length <= 16) return shortest;
  }
  return `${trimmed.slice(0, 14)}…`;
}

/**
 * 组装比较页版本目录。
 * 当同一赛季存在多个修订快照（季中更新）且未手工提供区分标签时，自动附加 ruleVersion 区分重名，
 * 同时派生紧凑 shortLabel，避免超长版本串在窄屏对比列头与标题中溢出。
 */
export function buildComparisonVersions(
  inputs: readonly (SeasonDefinition | ComparisonVersionInput)[],
): readonly ComparisonVersion[] {
  const normalized: ComparisonVersionInput[] = inputs.map((item) =>
    'season' in item ? item : {season: item},
  );
  const seasonCounts = new Map<string, number>();
  const compactCounts = new Map<string, number>();
  for (const {season} of normalized) {
    seasonCounts.set(
      season.meta.id,
      (seasonCounts.get(season.meta.id) ?? 0) + 1,
    );
    const key = `${season.meta.id}:${compactRuleVersion(season.meta.ruleVersion)}`;
    compactCounts.set(key, (compactCounts.get(key) ?? 0) + 1);
  }
  return normalized.map((entry) => {
    const {season} = entry;
    const prefix = season.meta.id.toUpperCase();
    const baseLabel = `${prefix} · ${season.meta.guideSubtitle}`;
    const hasSiblingRevisions = (seasonCounts.get(season.meta.id) ?? 0) > 1;
    const defaultLabel = hasSiblingRevisions
      ? `${baseLabel}（${season.meta.ruleVersion}）`
      : baseLabel;
    const primaryToken = compactRuleVersion(season.meta.ruleVersion);
    const hasCompactCollision =
      (compactCounts.get(`${season.meta.id}:${primaryToken}`) ?? 0) > 1;
    const shortToken = hasCompactCollision
      ? compactRuleVersion(season.meta.ruleVersion, true)
      : primaryToken;
    const defaultShortLabel = hasSiblingRevisions
      ? `${prefix} · ${shortToken}`
      : baseLabel;
    const resolvedShortLabel =
      entry.shortLabel ??
      (entry.label && entry.label.length <= 16
        ? entry.label
        : defaultShortLabel);
    return {
      id: entry.id ?? revisionKey(season),
      label: entry.label ?? defaultLabel,
      shortLabel: resolvedShortLabel,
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
  const start = Math.min(fromIdx, toIdx) + 1;
  const end = Math.max(fromIdx, toIdx);
  const newerSeasonId = versions[end]!.season.meta.id;
  const seen = new Set<string>();
  const notes: PatchNote[] = [];
  for (let i = start; i <= end; i++) {
    // 同一正式基线可对应多个公告预览，独立预览的补充说明只属于被选中的版本。
    const version = versions[i]!;
    if (version.preview && i !== end) continue;
    const verSeasonId = version.season.meta.id;
    for (const note of version.patchNotes ?? []) {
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
    const version = versions[i]!;
    if (version.preview && i !== end) continue;
    for (const rep of version.replacements ?? []) {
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

// 独立闪断使用自己的 ID。原版及已分享的链接继续使用原有游戏版本号。
function officialKey(seasonId: string, ruleVersion: string, patchId?: string) {
  return `${seasonId}@${patchId ? 'patch-' + patchId : ruleVersion}`;
}
const revisionKey = ({meta}: SeasonDefinition) =>
  officialKey(meta.id, meta.ruleVersion, meta.patchId);
const previewId = (update: SeasonUpdate) => `${update.seasonId}@preview-${update.id}`;

function announcementPreview(
  update: SeasonUpdate,
  base: SeasonDefinition,
): ComparisonVersionInput {
  const departures = new Set(update.departures);
  const notes = [
    update.additions.length && `固定池将新增${update.additions.join('、')}，干员详细资料待正式数据核实。`,
    update.departures.length && `${update.departures.join('、')}将在维护后离开固定池。`,
  ].filter(Boolean).join('');
  return {
    id: previewId(update),
    label: `${update.seasonId.toUpperCase()} · ${update.maintenanceStart.slice(0, 10)} 公告预览`,
    preview: true,
    season: {
      ...base,
      meta: {
        ...base.meta,
        id: update.seasonId,
        ruleVersion: update.id,
        patchId: undefined,
        ruleSource: update.announcementUrl,
      },
      operators: base.operators.filter(({name}) => !departures.has(name)),
    },
    patchNotes: [{
      id: `${update.id}-announcement`,
      category: notes ? 'operators' : 'rules',
      kind: 'mechanic',
      summary: '公告预览',
      text: `${notes}其余字段沿用上一正式版，维护时按公开数据核实。`,
    }],
  };
}

/**
 * 按赛季与发布时间组合正式快照。仅当前正式基线的未发布记录生成预览。
 * 已发布记录的预览链接解析到对应正式修订；旧快照的显式 ID 优先于派生 ID。
 */
export function buildUpdateComparisonCatalog(
  seasons: readonly SeasonDefinition[],
  archives: readonly ComparisonVersionInput[],
  updates: readonly SeasonUpdate[],
  richPreviews: ReadonlyMap<string, ComparisonVersionInput> = new Map(),
) {
  const inputs: ComparisonVersionInput[] = [];
  const officialIds = new Map<string, string>();
  const archivedByRevision = new Map(archives.map((entry) => [revisionKey(entry.season), entry]));
  function addOfficial(entry: ComparisonVersionInput) {
    const key = revisionKey(entry.season);
    if (officialIds.has(key)) return;
    officialIds.set(key, entry.id ?? key);
    inputs.push(entry);
  }
  // 注册表给出大赛季顺序，每个赛季内的历史修订依次排在当前版本前。
  const registeredSeasons = new Set(seasons.map(({meta}) => meta.id));
  for (const entry of archives) {
    if (!registeredSeasons.has(entry.season.meta.id)) addOfficial(entry);
  }
  for (const season of seasons) {
    const key = revisionKey(season);
    for (const entry of archives) {
      if (entry.season.meta.id === season.meta.id && revisionKey(entry.season) !== key)
        addOfficial(entry);
    }
    const existing = archivedByRevision.get(key);
    addOfficial(existing ? {...existing, season} : {season});
  }
  const current = seasons.at(-1);
  const aliases = new Map<string, string>();
  const mergedBaselines = new Map<string, string>();
  const chronological = [...updates].sort(
    (a, b) => Date.parse(a.maintenanceStart) - Date.parse(b.maintenanceStart),
  );
  for (const update of chronological) {
    const rich = richPreviews.get(update.id);
    const published = update.publication;
    if (published) {
      const formalId = officialIds.get(officialKey(update.seasonId, published.ruleVersion, published.patchId));
      if (formalId) {
        aliases.set(previewId(update), formalId);
        if (rich) aliases.set(rich.id ?? revisionKey(rich.season), formalId);
        const base = officialIds.get(officialKey(update.fromSeasonId ?? update.seasonId, update.fromRuleVersion, update.fromPatchId));
        for (const id of published.mergedComparisonIds ?? []) {
          if (!base || officialIds.has(id) || inputs.some((entry) => entry.id === id) || aliases.has(id))
            throw new Error(`无法将旧对比链接 ${id} 并入 ${formalId}`);
          aliases.set(id, formalId);
          mergedBaselines.set(id, base);
        }
      }
      continue;
    }
    if (
      !current ||
      current.meta.id !== (update.fromSeasonId ?? update.seasonId) ||
      current.meta.ruleVersion !== update.fromRuleVersion ||
      current.meta.patchId !== update.fromPatchId
    ) continue;
    const entry = rich ?? announcementPreview(update, current);
    inputs.push(entry);
    aliases.set(previewId(update), entry.id ?? revisionKey(entry.season));
  }
  return {versions: buildComparisonVersions(inputs), aliases, mergedBaselines};
}

const updateCatalog = buildUpdateComparisonCatalog(
  SEASONS,
  ARCHIVED_REVISIONS,
  SEASON_UPDATES,
  ANNOUNCEMENT_PREVIEWS,
);
export const COMPARISON_VERSIONS = updateCatalog.versions;

/** 将已生效公告的旧分享 ID 解析为对应正式版；普通版本 ID 沿用目录本身。 */
export const resolveComparisonAlias = (id: string): string | undefined => updateCatalog.aliases.get(id);

/**
 * 解析分享 URL 的两端。若旧链接比较的是同一补丁的首发和勘误，展开为该补丁的
 * 维护前后版本，并保留原来的比较方向。显式选择同一版本仍然允许。
 */
export function resolveComparisonLink(from: string | null, to: string | null) {
  function resolve(id: string | null) {
    if (!id) return undefined;
    return COMPARISON_VERSIONS.find((version) => version.id === id)?.id ??
      resolveComparisonAlias(id) ??
      COMPARISON_VERSIONS.filter((version) => !version.preview && version.season.meta.id === id).at(-1)?.id;
  }
  let fromId = resolve(from);
  let toId = resolve(to);
  if (from !== to && (fromId === toId || !from || !to)) {
    const fromBase = from && updateCatalog.mergedBaselines.get(from);
    const toBase = to && updateCatalog.mergedBaselines.get(to);
    if (toBase) fromId = toBase;
    else if (fromBase) toId = fromBase;
  }
  return {fromId, toId};
}

/** 有待生效公告时与其正式基线对比，生效后选最近两个正式版。单版本站点两端相同。 */
export function latestComparisonPair(versions: readonly ComparisonVersion[] = COMPARISON_VERSIONS) {
  const official = versions.filter((version) => !version.preview);
  const current = official.at(-1);
  if (!current) throw new Error('缺少正式赛季快照。');
  const announcement = versions.find((version) => version.preview);
  return announcement ? {from: current, to: announcement} : {from: official.at(-2) ?? current, to: current};
}
