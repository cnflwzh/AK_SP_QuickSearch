import type {PinyinIndex} from '../types.ts';

/**
 * 名称拼音，音节以空格分隔；有多种读法时为数组，第一种为标准读法。
 * 由 scripts/gen_pinyin.mjs 生成，请勿手改。
 */
export const COMPARISON_PINYIN: PinyinIndex = {
  镜匠: 'jing jiang',
  截云: 'jie yun',
  诗怀雅: 'shi huai ya',
};
