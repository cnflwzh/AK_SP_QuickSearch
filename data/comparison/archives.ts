import type {ComparisonVersionInput} from './index.ts';
import decemberBaseline from './archive/s1-20261202/index.ts';
import decemberFirstRelease from './archive/s1-20261202-r2/index.ts';
import {S1_SEASON} from '../seasons/s1/index.ts';
import update from '../updates/s1-20261202-r2.json' with {type: 'json'};
import {DECEMBER_HOTFIX_NOTES} from './s1-20261202-r2-formal.ts';

/**
 * 按发布时间登记 prepare 生成的 previous 快照，保留原有 ID、修订说明和替换关系。
 * 当前正式修订若需挂载已验证的机制说明，也可登记；与赛季注册表同一修订只显示一次。
 */
export const ARCHIVED_REVISIONS: readonly ComparisonVersionInput[] = [
  decemberBaseline,
  decemberFirstRelease,
  // 下次归档会冻结当前修订及其说明，后续赛季不得继承这批补丁说明。
  ...(S1_SEASON.meta.ruleVersion === update.publication?.ruleVersion
    ? [{season: S1_SEASON, shortLabel: 'S1 · V3.1.1 r2', patchNotes: DECEMBER_HOTFIX_NOTES}]
    : []),
];
