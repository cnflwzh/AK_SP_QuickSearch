import {
  DEFAULT_BREAKPOINTS,
  normalizeBreakpoints,
  type ViewportBreakpoints,
} from '../ui/viewportLayout.ts';

export const CONTENT_TAB_IDS = [
  'fx',
  'bd',
  'cv',
  'op',
  'eq',
  'st',
  'ld',
  'nu',
] as const;
export type ContentTabId = (typeof CONTENT_TAB_IDS)[number];

export const CUSTOMIZABLE_TOOL_IDS = [
  'match-reference',
  'glossary',
  'dealer',
  'excuse',
  'apology',
] as const;
export type CustomizableToolId = (typeof CUSTOMIZABLE_TOOL_IDS)[number];

export type ThemePreference = 'system' | 'light' | 'dark';
export type CardDensity = 'auto' | 'comfortable' | 'compact';
export type FontScale = 'normal' | 'large';
export type CornerRadiusStyle = 'apple' | 'balanced' | 'sharp';
export type DefaultTabSetting = 'last' | ContentTabId;

export interface UserSettings {
  theme: ThemePreference;
  cardDensity: CardDensity;
  fontScale: FontScale;
  cornerRadius: CornerRadiusStyle;
  reducedMotion: boolean;
  developerMode: boolean;
  debugLayoutDetails: boolean;
  debugLayoutBounds: boolean;
  viewportBreakpoints: ViewportBreakpoints;
  tabOrder: ContentTabId[];
  hiddenTabs: ContentTabId[];
  defaultTab: DefaultTabSetting;
  showTabCounts: boolean;
  showHeader: boolean;
  showRunBanner: boolean;
  showWikiLinks: boolean;
  showSkillRecommendations: boolean;
  showRequestButtons: boolean;
  showBoxBadges: boolean;
  showFooter: boolean;
  collapsePresetBuilds: boolean;
  defaultOperatorElite: boolean;
  enableHoverPeek: boolean;
  enableSwipeTabs: boolean;
  hiddenTools: CustomizableToolId[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isContentTabId = (value: unknown): value is ContentTabId =>
  typeof value === 'string' &&
  (CONTENT_TAB_IDS as readonly string[]).includes(value);

const isToolId = (value: unknown): value is CustomizableToolId =>
  typeof value === 'string' &&
  (CUSTOMIZABLE_TOOL_IDS as readonly string[]).includes(value);

const readBool = (
  record: Record<string, unknown>,
  key: keyof UserSettings,
  fallback: boolean,
): boolean => (typeof record[key] === 'boolean' ? record[key] : fallback);

function readEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === 'string' && allowed.includes(value as T)
    ? (value as T)
    : fallback;
}

export function createDefaultSettings(): UserSettings {
  return {
    theme: 'system',
    cardDensity: 'auto',
    fontScale: 'normal',
    cornerRadius: 'apple',
    reducedMotion: false,
    developerMode: false,
    debugLayoutDetails: false,
    debugLayoutBounds: false,
    viewportBreakpoints: {...DEFAULT_BREAKPOINTS},
    tabOrder: [...CONTENT_TAB_IDS],
    hiddenTabs: [],
    defaultTab: 'last',
    showTabCounts: true,
    showHeader: true,
    showRunBanner: true,
    showWikiLinks: true,
    showSkillRecommendations: true,
    showRequestButtons: true,
    showBoxBadges: true,
    showFooter: true,
    collapsePresetBuilds: false,
    defaultOperatorElite: false,
    enableHoverPeek: true,
    enableSwipeTabs: true,
    hiddenTools: [],
  };
}

export const DEFAULT_SETTINGS: Readonly<UserSettings> = Object.freeze({
  ...createDefaultSettings(),
  viewportBreakpoints: DEFAULT_BREAKPOINTS,
  tabOrder: Object.freeze([...CONTENT_TAB_IDS]) as unknown as ContentTabId[],
  hiddenTabs: Object.freeze([]) as unknown as ContentTabId[],
  hiddenTools: Object.freeze([]) as unknown as CustomizableToolId[],
});

/** 将外部输入与已存设置归一化为有效配置，保证至少有一个可见栏目与一个可见子工具。 */
export function normalizeSettings(raw: unknown): UserSettings {
  const defaults = createDefaultSettings();
  if (!isRecord(raw)) return defaults;

  const orderSet = new Set<ContentTabId>();
  if (Array.isArray(raw.tabOrder)) {
    for (const item of raw.tabOrder) {
      if (isContentTabId(item)) orderSet.add(item);
    }
  }
  for (const fallbackId of CONTENT_TAB_IDS) {
    orderSet.add(fallbackId);
  }
  const tabOrder = [...orderSet];

  const hiddenTabSet = new Set<ContentTabId>();
  if (Array.isArray(raw.hiddenTabs)) {
    for (const item of raw.hiddenTabs) {
      if (isContentTabId(item)) hiddenTabSet.add(item);
    }
  }
  if (hiddenTabSet.size >= CONTENT_TAB_IDS.length) {
    hiddenTabSet.delete(tabOrder[0]);
  }
  const hiddenTabs = tabOrder.filter((id) => hiddenTabSet.has(id));

  const hiddenToolSet = new Set<CustomizableToolId>();
  if (Array.isArray(raw.hiddenTools)) {
    for (const item of raw.hiddenTools) {
      // 路由改名后继续尊重已保存在设备或备份中的隐藏偏好。
      const id = item === 'layers' ? 'match-reference' : item;
      if (isToolId(id)) hiddenToolSet.add(id);
    }
  }
  if (hiddenToolSet.size >= CUSTOMIZABLE_TOOL_IDS.length) {
    hiddenToolSet.delete(CUSTOMIZABLE_TOOL_IDS[0]);
  }
  const hiddenTools = CUSTOMIZABLE_TOOL_IDS.filter((id) =>
    hiddenToolSet.has(id),
  );

  const requestedDefault = raw.defaultTab;
  const defaultTab: DefaultTabSetting =
    requestedDefault === 'last' ||
    (isContentTabId(requestedDefault) && !hiddenTabSet.has(requestedDefault))
      ? requestedDefault
      : 'last';

  return {
    theme: readEnum(raw.theme, ['system', 'light', 'dark'], defaults.theme),
    cardDensity: readEnum(
      raw.cardDensity,
      ['auto', 'comfortable', 'compact'],
      defaults.cardDensity,
    ),
    fontScale: readEnum(raw.fontScale, ['normal', 'large'], defaults.fontScale),
    cornerRadius: readEnum(
      raw.cornerRadius,
      ['apple', 'balanced', 'sharp'],
      defaults.cornerRadius,
    ),
    reducedMotion: readBool(raw, 'reducedMotion', defaults.reducedMotion),
    developerMode: readBool(raw, 'developerMode', defaults.developerMode),
    debugLayoutDetails: readBool(
      raw,
      'debugLayoutDetails',
      defaults.debugLayoutDetails,
    ),
    debugLayoutBounds: readBool(
      raw,
      'debugLayoutBounds',
      defaults.debugLayoutBounds,
    ),
    viewportBreakpoints: normalizeBreakpoints(raw.viewportBreakpoints),
    tabOrder,
    hiddenTabs,
    defaultTab,
    showTabCounts: readBool(raw, 'showTabCounts', defaults.showTabCounts),
    showHeader: readBool(raw, 'showHeader', defaults.showHeader),
    showRunBanner: readBool(raw, 'showRunBanner', defaults.showRunBanner),
    showWikiLinks: readBool(raw, 'showWikiLinks', defaults.showWikiLinks),
    showSkillRecommendations: readBool(
      raw,
      'showSkillRecommendations',
      defaults.showSkillRecommendations,
    ),
    showRequestButtons: readBool(
      raw,
      'showRequestButtons',
      defaults.showRequestButtons,
    ),
    showBoxBadges: readBool(raw, 'showBoxBadges', defaults.showBoxBadges),
    showFooter: readBool(raw, 'showFooter', defaults.showFooter),
    collapsePresetBuilds: readBool(
      raw,
      'collapsePresetBuilds',
      defaults.collapsePresetBuilds,
    ),
    defaultOperatorElite: readBool(
      raw,
      'defaultOperatorElite',
      defaults.defaultOperatorElite,
    ),
    enableHoverPeek: readBool(raw, 'enableHoverPeek', defaults.enableHoverPeek),
    enableSwipeTabs: readBool(raw, 'enableSwipeTabs', defaults.enableSwipeTabs),
    hiddenTools,
  };
}
