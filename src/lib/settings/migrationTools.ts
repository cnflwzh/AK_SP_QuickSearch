import {BOUNTIES, EQUIP, OPERATOR, STRATEGY} from '../../../data/index.ts';
import {MAX_MISTAKE_RECORDS, normalizeMistakes} from '../dealer/mistakes.ts';
import {
  BOUNTY_THEMES,
  EQUIP_THEMES,
  SELECTABLE_COVENANTS,
  STRATEGY_THEMES,
  TIER_CHECK_THEMES,
  TRANSMUTE_COVENANTS,
  TRIGGER_THEMES,
} from '../dealer/themes.ts';
import type {DealerMistakeRecord} from '../dealer/types.ts';
import {readStoredItem, type StorageChange} from '../season/storage.ts';
import {toolStorageKeys} from '../season/toolKeys.ts';
import {
  MAX_RECENT_ITEMS,
  sanitizeRecentList,
  type RecentItem,
} from './recent.ts';

/** 仅迁移可复用的历史。每日牌局、局内抓取、本局流派等临时对局从不读取或写入。 */
export interface MigrationTools {
  mistakes?: DealerMistakeRecord[];
  recent?: RecentItem[];
}
export type MigrationToolId = keyof MigrationTools;
export type MigrationToolBackup = Partial<
  Record<MigrationToolId, readonly unknown[]>
>;
const ids: readonly MigrationToolId[] = ['mistakes', 'recent'];
const labels = {mistakes: '痛扁发牌错题本', recent: '最近查看'};
const targets: Record<DealerMistakeRecord['roundKind'], readonly string[]> = {
  covenant: SELECTABLE_COVENANTS,
  transmute: TRANSMUTE_COVENANTS,
  trigger: TRIGGER_THEMES,
  tier_check: TIER_CHECK_THEMES,
  equipment: EQUIP_THEMES,
  strategy: STRATEGY_THEMES,
  bounty: BOUNTY_THEMES,
};
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function invalid(id: MigrationToolId): never {
  throw new Error(`${labels[id]}记录无效或超出上限，请检查来源备份。`);
}

/** 跨赛季只验证容器和规模，以便展示来源数量；外季实体不会按当前赛季目录解释。 */
export function countMigrationTools(value: unknown) {
  if (
    !object(value) ||
    !Object.keys(value).every((id) => Object.hasOwn(labels, id))
  )
    throw new Error('工具备份包含不支持的记录类型。');
  const source = value;
  function count(id: MigrationToolId, max: number) {
    const items = source[id];
    if (items === undefined) return 0;
    if (!Array.isArray(items) || items.length > max) return invalid(id);
    return items.length;
  }
  return {
    mistakes: count('mistakes', MAX_MISTAKE_RECORDS),
    recent: count('recent', MAX_RECENT_ITEMS),
  };
}

function readMistakes(value: readonly unknown[]): DealerMistakeRecord[] {
  const compatible: DealerMistakeRecord[] = [];
  for (const source of value) {
    // 先限制到记录的标量字段，避免坏条目在规范化时抛错。
    if (
      !object(source) ||
      !Object.values(source).every(
        (val) => typeof val === 'string' || typeof val === 'number',
      )
    ) {
      continue;
    }
    const [row] = normalizeMistakes([source]);
    if (!row || !targets[row.roundKind].includes(row.targetKey)) continue;
    const known =
      row.cardKind === 'bounty'
        ? BOUNTIES.some((bounty) => bounty.name === row.title)
        : Object.hasOwn(
            {operator: OPERATOR, equipment: EQUIP, strategy: STRATEGY}[
              row.cardKind
            ],
            row.title,
          );
    if (
      known &&
      row.targetLabel.length <= 160 &&
      [row.wrongCount, row.correctStreak, row.lastWrongAt].every(
        Number.isSafeInteger,
      ) &&
      Object.entries(source).every(
        ([key, val]) =>
          Object.hasOwn(row, key) &&
          row[key as keyof DealerMistakeRecord] === val,
      )
    ) {
      compatible.push(row);
    }
  }
  return normalizeMistakes(compatible);
}

/** 校验工具分组与上限，然后逐条筛选接收站能够恢复的历史，保留来源列表供导出。 */
export function readMigrationTools(value: unknown) {
  const counts = countMigrationTools(value);
  const source = value as MigrationToolBackup;
  const mistakes = readMistakes(source.mistakes ?? []);
  const recent = sanitizeRecentList(source.recent);
  const tools: MigrationTools = {
    ...(mistakes.length ? {mistakes} : {}),
    ...(recent.length ? {recent} : {}),
  };
  const skipped = {
    mistakes: counts.mistakes - mistakes.length,
    recent: counts.recent - recent.length,
  };
  return {
    source,
    tools,
    skipped: skipped.mistakes || skipped.recent ? skipped : undefined,
  };
}

/** 从白名单键读取磁盘快照，包括预览后并发校验与失败撤回所需的原始字节。 */
export function readMigrationSnapshot() {
  const raw = {
    mistakes: readStoredItem(toolStorageKeys.mistakes),
    recent: readStoredItem(toolStorageKeys.recent),
  };
  const value: Record<string, unknown> = {};
  try {
    for (const id of ids) {
      const item = raw[id];
      if (item === null) continue;
      if (item.length > 256 * 1024) return invalid(id);
      value[id] = JSON.parse(item);
    }
    return {raw, ...readMigrationTools(value)};
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '';
    throw new Error(`本站工具历史存档损坏，已保留原记录。${detail}`, {cause});
  }
}

/** 预览变更；仅来源有记录的组需要确认，目标已有其他组也不算空站。 */
export function compareMigrationTools(
  incoming: MigrationTools,
  local: ReturnType<typeof readMigrationSnapshot>,
) {
  return ids.map((id) => ({
    id,
    label: labels[id],
    incoming: incoming[id]?.length ?? 0,
    // 仍在磁盘上的旧历史也算已有存档，避免空站自动导入覆盖它。
    existing: local.source[id]?.length ?? 0,
    changed:
      !!incoming[id]?.length &&
      JSON.stringify(incoming[id]) !== JSON.stringify(local.tools[id]),
  }));
}

/** 只生成明确选中分组的条件写入，由交接事务检查并发和统一回滚。 */
export function migrationStorageChanges(
  snapshot: ReturnType<typeof readMigrationSnapshot>,
  incoming: MigrationTools,
  selected: readonly MigrationToolId[],
): StorageChange[] {
  return ids
    .filter((id) => selected.includes(id) && incoming[id]?.length)
    .map((id) => ({
      key: toolStorageKeys[id],
      before: snapshot.raw[id],
      after: JSON.stringify(incoming[id]),
    }));
}
