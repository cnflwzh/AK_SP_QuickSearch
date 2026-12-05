/** 速查顶栏使用 CSS 像素；Chrome 与 PWA 共用规则。组件内部的容器查询独立生效。 */
export const DEFAULT_BREAKPOINTS = Object.freeze({
  phoneWidth: 480,
  phoneWindowHeight: 600,
  shortHeight: 520,
  narrowWidth: 360,
  compactHeaderWidth: 960,
  searchTakeoverWidth: 639,
  wideGuideWidth: 600,
  squareWidth: 720,
  squareHeight: 840,
  squareRatioPercent: 62.5,
});
export type Breakpoint = keyof typeof DEFAULT_BREAKPOINTS;
export type ViewportBreakpoints = Record<Breakpoint, number>;
export const breakpointKeys = Object.keys(DEFAULT_BREAKPOINTS) as Breakpoint[];
export const validBreakpoint = (
  key: Breakpoint,
  value: unknown,
): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value > 0 &&
  (key === 'squareRatioPercent'
    ? value <= 100
    : Number.isInteger(value) && value <= 8192);

/** 缺失或无效的单项回落到项目默认值，旧设置和手改备份也可读取。 */
export function normalizeBreakpoints(raw: unknown): ViewportBreakpoints {
  const result = {...DEFAULT_BREAKPOINTS} as ViewportBreakpoints;
  if (!raw || typeof raw !== 'object') return result;
  const record = raw as Record<string, unknown>;
  for (const key of breakpointKeys) {
    const value = record[key];
    if (validBreakpoint(key, value)) result[key] = value;
  }
  // 自动平滑迁移未曾手工改动的旧版默认快照（wideGuideWidth 旧默认值为 760，高于 squareWidth 720）
  if (
    record.wideGuideWidth === 760 &&
    breakpointKeys.every(
      (key) =>
        key === 'wideGuideWidth' || record[key] === DEFAULT_BREAKPOINTS[key],
    )
  ) {
    result.wideGuideWidth = DEFAULT_BREAKPOINTS.wideGuideWidth;
  }
  return result;
}

/** 根据布局视口和系统浮窗信号决定顶栏可见性、搜索占位及尺寸档。 */
export function resolveViewportLayout(
  width: number,
  height: number,
  config: ViewportBreakpoints = DEFAULT_BREAKPOINTS,
  floating = false,
) {
  const phone = width <= config.phoneWidth;
  const short =
    height <= config.shortHeight ||
    (phone && height <= config.phoneWindowHeight);
  const narrow = width <= config.narrowWidth;
  const square =
    width >= config.phoneWidth &&
    width <= config.squareWidth &&
    height <= config.squareHeight &&
    width * 100 >= height * config.squareRatioPercent;
  const showHeader = !(
    floating ||
    narrow ||
    square ||
    (short && width <= config.compactHeaderWidth)
  );
  const portrait = phone || width * 100 < height * config.squareRatioPercent;
  const showGuide =
    showHeader &&
    height > config.phoneWindowHeight &&
    (portrait || width > config.wideGuideWidth);
  const search = !short
    ? 'row'
    : width <= config.searchTakeoverWidth
      ? 'takeover'
      : 'inline';
  const label = floating
    ? '系统浮窗'
    : narrow
      ? '极窄窗口'
      : short
        ? search === 'takeover'
          ? '紧凑小窗'
          : '宽矮窗口'
        : square
          ? '近方形小窗'
          : height > width
            ? '常规竖屏'
            : '常规宽屏';
  return {label, showHeader, showGuide, search} as const;
}
