import type {ComparisonVersionInput} from './index.ts';

/**
 * 按发布时间登记 prepare 生成的 previous 快照，保留原有 ID、修订说明和替换关系。
 * 当前正式修订若需挂载已验证的机制说明，也可登记；与赛季注册表同一修订只显示一次。
 */
export const ARCHIVED_REVISIONS: readonly ComparisonVersionInput[] = [];
