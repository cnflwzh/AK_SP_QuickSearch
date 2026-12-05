import {operatorWikiPage} from '../../../data/index.ts';

/**
 * 返回干员名称对应的 PRTS 页面地址（自动映射卫戍协议特派原型与预备干员词条名）。
 * @param name 数据中的干员名称，包括异格、特派原型或预备干员名称。
 * @param section 可选章节锚点（如「技能」「特性」）。
 * @returns 编码后的 PRTS 干员页面 URL。
 */
export function operatorWikiUrl(name: string, section?: string): string {
  const page = operatorWikiPage(name);
  const base = `https://prts.wiki/w/${encodeURIComponent(page)}`;
  return section ? `${base}#${encodeURIComponent(section)}` : base;
}
