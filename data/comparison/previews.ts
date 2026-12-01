import type {ComparisonVersionInput} from './index.ts';
import {S1_DECEMBER_2_PREVIEW} from './s1-20261202.ts';

/** 公告有逐项核实的细节时可登记完整预览；其他更新由记录中的已知信息自动生成。 */
export const ANNOUNCEMENT_PREVIEWS: ReadonlyMap<
  string,
  ComparisonVersionInput
> = new Map([['s1-20261202', S1_DECEMBER_2_PREVIEW]]);
