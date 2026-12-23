import type {ComparisonVersionInput} from './index.ts';
import decemberBaseline from './archive/s1-20261202/index.ts';
import december2 from './archive/s1-20261223/index.ts';
import {S1_SEASON} from '../seasons/s1/index.ts';
import update from '../updates/s1-20261223.json' with {type: 'json'};
import {DECEMBER_PATCH_NOTES} from './s1-20261202-formal.ts';
import {DECEMBER_23_PATCH_NOTES} from './s1-20261223-formal.ts';

/**
 * 按发布时间登记 prepare 生成的 previous 快照，保留原有 ID、修订说明和替换关系。
 * 当前正式修订若需挂载已验证的机制说明，也可登记；与赛季注册表同一修订只显示一次。
 */
export const ARCHIVED_REVISIONS: readonly ComparisonVersionInput[] = [
  decemberBaseline,
  {...december2, patchNotes: DECEMBER_PATCH_NOTES},
  // 下次归档会冻结当前修订及其说明，后续赛季不得继承这批补丁说明。
  ...(S1_SEASON.meta.patchId === update.id
    ? [
        {
          season: S1_SEASON,
          label: 'S1 · 12 月 23 日 Patch（CN 2.8.01）',
          shortLabel: '12 月 23 日 Patch',
          patchNotes: DECEMBER_23_PATCH_NOTES,
        },
      ]
    : []),
];
