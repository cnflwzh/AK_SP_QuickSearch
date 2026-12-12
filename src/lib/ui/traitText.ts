/** 特质原文拆成可独立排版的文字、触发时机、盟约和数值，标签内容不包含定界符。 */
export interface TraitSegment {
  readonly text: string;
  readonly kind: 'text' | 'trigger' | 'covenant' | 'num';
}

/** 拆分游戏文案，不缩写原句。单独出现的比较符、换行和普通标点保留在文字片段里。 */
export function tokenizeTrait(text: string): TraitSegment[] {
  const parts: TraitSegment[] = [];
  let offset = 0;
  for (const match of text.matchAll(/<([\p{L}][^<>\r\n]*)>|【([^【】\r\n]+)】|(\d+(?:\.\d+)?%?)/gu)) {
    if (match.index > offset) parts.push({kind: 'text', text: text.slice(offset, match.index)});
    if (match[1] !== undefined) parts.push({kind: 'trigger', text: match[1]});
    else if (match[2] !== undefined) parts.push({kind: 'covenant', text: match[2]});
    else parts.push({kind: 'num', text: match[0]});
    offset = match.index + match[0].length;
  }
  if (offset < text.length) parts.push({kind: 'text', text: text.slice(offset)});
  return parts;
}

/** 教程会单独排版时机，但保留游戏原文中盟约名称两侧的方头括号。 */
export const traitLabel = (part: TraitSegment): string =>
  part.kind === 'covenant' ? '【' + part.text + '】' : part.text;

/** 只为原文明示的增减值上色。数字之间的连接号（如 1-3 或 5%-10%）仍表示区间。 */
export function numberTone(before = ''): string {
  if (/[+＋]$/.test(before)) return 'fx-up';
  return /(?:^|[^\d%])[-−－]$/.test(before) ? 'fx-down' : '';
}

/** 分词后，区间分隔符和前面的数值可能在两个不同的片段中。 */
export function traitNumberTone(parts: readonly TraitSegment[], index: number): string {
  const prefix = parts[index - 1];
  if (prefix?.kind !== 'text') return '';
  const previous = parts[index - 2];
  return numberTone((previous?.kind === 'num' ? previous.text : '') + prefix.text);
}

/** 为已转义的纯文本加粗数字，保留增减符号及百分号。 */
export function boldNumbers(escaped: string): string {
  return escaped.replace(/[+＋−－-]?\d+(?:\.\d+)?%?/g, (value, offset: number) => {
    if (/^\d/.test(value)) return '<b>' + value + '</b>';
    const tone = numberTone(escaped.slice(Math.max(0, offset - 1), offset + 1));
    return tone
      ? '<b class="' + tone + '">' + value + '</b>'
      : value[0] + '<b>' + value.slice(1) + '</b>';
  });
}
