import {ADDON_COLOR} from '../lib/ui/entityColors.ts';
import type {Covenant} from '../../data/index.ts';
import {boldNumbers} from '../lib/ui/traitText.ts';
import {esc} from '../lib/ui/dom.ts';

export interface DiffSegment {
  readonly kind: 'equal' | 'del' | 'add';
  readonly text: string;
}

export interface TextTokenDiff {
  readonly left: readonly DiffSegment[];
  readonly right: readonly DiffSegment[];
  readonly rewritten: boolean;
}

/**
 * 词元拆分正则：
 * - 完整保留 <触发时机> 与 【盟约名】
 * - 将多档斜杠数值（如 +20%/30%/40%、3/6/9/12/14、+2/+4）视为整体，避免整体平移时出现错位删增
 * - 将单个带符号/小数/百分号数值视为整体
 */
const TOKEN_PATTERN =
  /<[^<>]+>|【[^】]+】|[+-]?\d+(?:\.\d+)?%?(?:\/[+-]?\d+(?:\.\d+)?%?)+|[+-]?\d+(?:\.\d+)?%?|[A-Za-z0-9_]+|\s+|[\u4e00-\u9fff]|./gu;

/** 将游戏描述拆分为适合对比的原子词元（保留时机尖括号、盟约方括号与完整数值）。 */
export function tokenizeDiff(text: string): string[] {
  if (!text) return [];
  return text.match(TOKEN_PATTERN) ?? [text];
}

function pushSegment(
  list: DiffSegment[],
  kind: DiffSegment['kind'],
  text: string,
): void {
  if (!text) return;
  const last = list[list.length - 1];
  if (last && last.kind === kind) {
    list[list.length - 1] = {kind, text: last.text + text};
  } else {
    list.push({kind, text});
  }
}

function wholeReplacement(before: string, after: string): TextTokenDiff {
  return {
    left: before ? [{kind: 'del', text: before}] : [],
    right: after ? [{kind: 'add', text: after}] : [],
    rewritten: true,
  };
}

const MAX_LCS_COMPARISONS = 45_000;

// 调用方先按行数或词元数检查矩阵预算，回溯时遇到平局优先移除左侧。
function lcsTable(a: readonly string[], b: readonly string[]): Uint16Array {
  const n = a.length;
  const m = b.length;
  const cols = m + 1;
  const dp = new Uint16Array((n + 1) * cols);
  for (let i = n - 1; i >= 0; i--) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const ai = a[i];
    for (let j = m - 1; j >= 0; j--) {
      if (ai === b[j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }
  return dp;
}

function diffSingleLine(before: string, after: string): TextTokenDiff {
  const a = tokenizeDiff(before);
  const b = tokenizeDiff(after);
  const n = a.length;
  const m = b.length;
  if (n * m > MAX_LCS_COMPARISONS) return wholeReplacement(before, after);
  const cols = m + 1;
  const dp = lcsTable(a, b);

  const left: DiffSegment[] = [];
  const right: DiffSegment[] = [];
  let equalChars = 0;
  let i = 0;
  let j = 0;

  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pushSegment(left, 'equal', a[i]);
      pushSegment(right, 'equal', b[j]);
      equalChars += a[i].length;
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      pushSegment(left, 'del', a[i]);
      i++;
    } else {
      pushSegment(right, 'add', b[j]);
      j++;
    }
  }
  while (i < n) {
    pushSegment(left, 'del', a[i++]);
  }
  while (j < m) {
    pushSegment(right, 'add', b[j++]);
  }

  const maxLen = Math.max(before.length, after.length);
  if (maxLen >= 8 && equalChars / maxLen < 0.28) {
    return wholeReplacement(before, after);
  }

  return {left, right, rewritten: false};
}

/** 提取结构化多行字段的行标识键（如层数成长指标名、Lv.N、领袖技能名），用于稳定对齐多行。 */
function lineAnchor(line: string): string {
  const dotIdx = line.indexOf(' · ');
  if (dotIdx > 0) return line.slice(0, dotIdx).trim();
  const skill = line.match(/^【[^】]+】/)?.[0];
  if (skill) return skill;
  const lv = line.match(/^Lv\.\d+/)?.[0];
  if (lv) return lv;
  return line;
}

function appendLineSegments(
  target: DiffSegment[],
  segments: readonly DiffSegment[],
  needNewline: boolean,
): void {
  if (needNewline) pushSegment(target, 'equal', '\n');
  for (const seg of segments) pushSegment(target, seg.kind, seg.text);
}

/** 对多行结构化字段先按行标识键对齐，再对同名改动行做词级 Diff，防止无关行交叉乱拼。 */
function diffMultiline(before: string, after: string): TextTokenDiff {
  const leftLines = before.split('\n', MAX_LCS_COMPARISONS + 1);
  const rightLines = after.split('\n', MAX_LCS_COMPARISONS + 1);
  const n = leftLines.length;
  const m = rightLines.length;
  if (n * m > MAX_LCS_COMPARISONS) return wholeReplacement(before, after);
  const leftKeys = leftLines.map(lineAnchor);
  const rightKeys = rightLines.map(lineAnchor);
  const cols = m + 1;
  const dp = lcsTable(leftKeys, rightKeys);

  const left: DiffSegment[] = [];
  const right: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  let matchedAny = false;

  while (i < n && j < m) {
    if (leftKeys[i] === rightKeys[j]) {
      matchedAny = true;
      const lineDiff = diffText(leftLines[i], rightLines[j]);
      // 空行没有文字片段，分隔符的位置由原文行号决定。
      appendLineSegments(left, lineDiff.left, i > 0);
      appendLineSegments(right, lineDiff.right, j > 0);
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      appendLineSegments(left, [{kind: 'del', text: leftLines[i]}], i > 0);
      i++;
    } else {
      appendLineSegments(right, [{kind: 'add', text: rightLines[j]}], j > 0);
      j++;
    }
  }
  while (i < n) {
    appendLineSegments(left, [{kind: 'del', text: leftLines[i]}], i > 0);
    i++;
  }
  while (j < m) {
    appendLineSegments(right, [{kind: 'add', text: rightLines[j]}], j > 0);
    j++;
  }

  return {left, right, rewritten: !matchedAny};
}

/**
 * 计算两段描述文本的词级（多行字段先行对齐再词级）LCS 差异，
 * 分别输出左侧（equal + del）与右侧（equal + add）序列，各自拼回原文。
 * 行或词元比较超出矩阵预算时，将当前文本整体标为替换。
 */
export function diffText(before: string, after: string): TextTokenDiff {
  if (before === after) {
    const same: readonly DiffSegment[] = before
      ? [{kind: 'equal', text: before}]
      : [];
    return {left: same, right: same, rewritten: false};
  }
  if (!before || !after) return wholeReplacement(before, after);
  if (before.includes('\n') || after.includes('\n')) {
    return diffMultiline(before, after);
  }
  return diffSingleLine(before, after);
}

function formatRichSingleLine(
  raw: string,
  covenants?: Readonly<Record<string, Covenant>>,
): string {
  return raw
    .split(/(<[^<>]+>|【[^】]+】)/g)
    .map((part, index) => {
      if (!part) return '';
      if (index % 2 === 0) {
        return boldNumbers(esc(part));
      }
      const label = part.slice(1, -1);
      if (part.startsWith('<')) {
        const inner = boldNumbers(esc(label));
        return `<em class="df-k">&lt;${inner}&gt;</em>`;
      }
      const color =
        (covenants && Object.hasOwn(covenants, label)
          ? covenants[label].color
          : undefined) || ADDON_COLOR;
      return `<em class="df-c" style="--c:${esc(color)}">${esc(label)}</em>`;
    })
    .join('');
}

function formatRichTokenText(
  raw: string,
  covenants?: Readonly<Record<string, Covenant>>,
): string {
  if (!raw.includes('\n')) return formatRichSingleLine(raw, covenants);
  return raw
    .split('\n')
    .map((line) => formatRichSingleLine(line, covenants))
    .join('<br>');
}

/** 将纯效果文本渲染为安全富文本（保留多行换行，用于未变动字段、补充说明或纯新增/移除卡片）。 */
export function formatDiffPlainHtml(
  text: string,
  covenants?: Readonly<Record<string, Covenant>>,
): string {
  return formatRichTokenText(text, covenants);
}

/** 将词级差异片段序列渲染为带 <del>/<ins> 标记的安全富文本；换行符拆在标签之外避免跨行色块变形。 */
export function formatDiffSegmentsHtml(
  segments: readonly DiffSegment[],
  covenants?: Readonly<Record<string, Covenant>>,
): string {
  return segments
    .map((seg) => {
      if (seg.kind === 'equal') {
        return formatRichTokenText(seg.text, covenants);
      }
      const tag = seg.kind === 'del' ? 'del' : 'ins';
      const cls = seg.kind === 'del' ? 'df-tok-del' : 'df-tok-add';
      return seg.text
        .split('\n')
        .map((line) => {
          if (!line) return '';
          return `<${tag} class="${cls}">${formatRichSingleLine(line, covenants)}</${tag}>`;
        })
        .join('<br>');
    })
    .join('');
}
