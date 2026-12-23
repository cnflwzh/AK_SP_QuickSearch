import {BUILD_NAMES, OPERATOR, SEASON_META, buildByName} from './index.ts';
import {updateRecords} from './updates/catalog.ts';

/** 一个国服更新窗口。publication 由正式候选写入，与速查的规则版本一同发布。 */
export interface SeasonUpdate {
  readonly id: string;
  readonly seasonId: string;
  /** 大赛季切换填写上一季 ID；季中缺省取 seasonId。 */
  readonly fromSeasonId?: string;
  readonly activityId: string;
  readonly fromRuleVersion: string;
  readonly fromPatchId?: string;
  readonly baselineSourceSha: string;
  readonly announcementUrl: string;
  readonly maintenanceStart: string;
  readonly additions: readonly string[];
  readonly departures: readonly string[];
  readonly buildsUnderReview: readonly string[];
  readonly publication: {
    readonly ruleVersion: string;
    readonly patchId?: string;
    readonly sourceSha: string;
    /** 曾作为单独修订分享、后并入本补丁的版本 ID，仅用于解析历史链接。 */
    readonly mergedComparisonIds?: readonly string[];
  } | null;
}

export const SEASON_UPDATES: readonly SeasonUpdate[] = updateRecords;

/** 按正式修订选择公告，预览随正式数据切换自然退出。 */
export const pendingUpdates = SEASON_UPDATES.filter(
  (entry) =>
    (entry.fromSeasonId ?? entry.seasonId) === SEASON_META.id &&
    entry.fromRuleVersion === SEASON_META.ruleVersion &&
    entry.fromPatchId === SEASON_META.patchId &&
    !entry.publication,
);
export const announcedDepartures: ReadonlySet<string> = new Set(
  pendingUpdates.flatMap((update) =>
    update.departures.filter((name) => Object.hasOwn(OPERATOR, name)),
  ),
);

const reviewNames = new Set(
  SEASON_UPDATES.filter(
    (entry) =>
      entry.seasonId === SEASON_META.id &&
      entry.publication?.ruleVersion === SEASON_META.ruleVersion &&
      entry.publication.patchId === SEASON_META.patchId,
  ).flatMap((entry) => entry.buildsUnderReview),
);
for (const name of BUILD_NAMES) {
  const build = buildByName(name)!;
  // 有历史成员的攻略保留原版供翻查；移出当前推荐，直到维护者校订。
  const slots = [
    ...build.lineup,
    ...(build.carries ?? []),
    ...(build.openingPicks ?? []),
    ...(build.pairings ?? []).flatMap((pair) => pair.members),
    ...Object.keys(build.alternatives ?? {}),
    ...Object.values(build.alternatives ?? {}).flat(),
  ];
  if (slots.some((member) => !Object.hasOwn(OPERATOR, member)))
    reviewNames.add(name);
}

/** 判断内置原版是否仍需要按现行规则校订。玩家的副本单独计算可用干员。 */
export const isBuildUnderReview = (name: string): boolean =>
  reviewNames.has(name);
