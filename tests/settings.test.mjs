import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {builtinPlan} from '../src/lib/plans/index.ts';
import {
  CONTENT_TAB_IDS,
  CUSTOMIZABLE_TOOL_IDS,
  DEFAULT_SETTINGS,
  applySettings,
  createDefaultSettings,
  moveContentTab,
  normalizeSettings,
  parseSettingsBackup,
  reorderContentTabs,
  resetAllSettings,
  resetContentTabs,
  serializeSettingsBackup,
  settings,
  toggleContentTabHidden,
  toggleToolHidden,
  visibleContentTabs,
} from '../src/lib/settings/index.ts';

import {hasFloatingWindowBounds} from '../src/lib/ui/windowMode.ts';
import {
  DARK_CHROME_HEX,
  LIGHT_CHROME_HEX,
  normalizeCssColorToHex,
  setThemeColorPreference,
  setTopChromeSurface,
} from '../src/lib/ui/themeColor.ts';
import {
  canConsumeScrollWithin,
  isPointInsideRect,
} from '../src/lib/ui/modalScrollLock.ts';
import {
  parseUnicodeRanges,
  spansCoverSortedCodes,
} from '../src/lib/runtime/fonts.ts';
import {
  DEFAULT_BREAKPOINTS,
  normalizeBreakpoints,
  resolveViewportLayout,
} from '../src/lib/ui/viewportLayout.ts';

test('手机整屏竖放显示教程，小窗和宽矮窗口使用各自的搜索布局', () => {
  for (const height of [732, 788]) {
    const result = resolveViewportLayout(384, height);
    assert.equal(result.showHeader && result.showGuide, true);
    assert.equal(result.search, 'row');
  }
  for (const [width, height, search] of [
    [384, 498, 'takeover'],
    [384, 460, 'takeover'],
    [384, 554, 'takeover'],
    [384, 516, 'takeover'],
    [808, 263, 'inline'],
    [808, 319, 'inline'],
  ]) {
    const result = resolveViewportLayout(width, height);
    assert.equal(result.showHeader || result.showGuide, false);
    assert.equal(result.search, search);
  }
  assert.equal(resolveViewportLayout(360, 844).showHeader, false);
  assert.equal(resolveViewportLayout(625, 670).showHeader, false);
  assert.equal(resolveViewportLayout(1280, 900).showGuide, true);
  // 高度 744px 时宽度从 780 缩至 721 不应出现「760~744 消失、743~721 重新出现」的非单调断档
  for (const width of [780, 760, 750, 744, 730, 721]) {
    const mid = resolveViewportLayout(width, 744);
    assert.equal(mid.showHeader, true);
    assert.equal(mid.showGuide, true);
  }
  assert.equal(resolveViewportLayout(720, 744).showHeader, false);
  // 即便手工将 wideGuideWidth 调高到 800，730×744 等近方窗口也不得因 height>width 误判竖屏而反向闪现
  const highWideGuide = {...DEFAULT_BREAKPOINTS, wideGuideWidth: 800};
  assert.equal(resolveViewportLayout(820, 744, highWideGuide).showGuide, true);
  assert.equal(resolveViewportLayout(750, 744, highWideGuide).showGuide, false);
  assert.equal(resolveViewportLayout(730, 744, highWideGuide).showGuide, false);
  // 旧版未改动的默认快照（wideGuideWidth=760）应自动平滑迁移到最新默认值
  assert.equal(
    normalizeBreakpoints({...DEFAULT_BREAKPOINTS, wideGuideWidth: 760})
      .wideGuideWidth,
    DEFAULT_BREAKPOINTS.wideGuideWidth,
  );
  assert.equal(
    resolveViewportLayout(384, 788, DEFAULT_BREAKPOINTS, true).showHeader,
    false,
  );
});

test('断点可独立校正、从设置备份恢复，非法单项用默认值', () => {
  const custom = normalizeBreakpoints({
    phoneWindowHeight: 750,
    narrowWidth: -10,
    squareWidth: '500',
  });
  assert.deepEqual(custom, {...DEFAULT_BREAKPOINTS, phoneWindowHeight: 750});
  assert.equal(resolveViewportLayout(384, 732, custom).showGuide, false);
  assert.equal(resolveViewportLayout(384, 788, custom).showGuide, true);
  const backup = serializeSettingsBackup({
    ...createDefaultSettings(),
    viewportBreakpoints: custom,
  });
  assert.deepEqual(
    parseSettingsBackup(backup).settings.viewportBreakpoints,
    custom,
  );
});

test('only a window reduced on both screen axes has floating bounds', () => {
  // 同一尺寸既可能是折叠屏的整个内屏，也可能是大屏上的浮窗。
  assert.equal(hasFloatingWindowBounds(625, 670, 625, 670), false);
  assert.equal(hasFloatingWindowBounds(625, 670, 900, 900), true);
  assert.equal(hasFloatingWindowBounds(844, 390, 844, 390), false);
  assert.equal(hasFloatingWindowBounds(390, 460, 390, 844), false);
  assert.equal(hasFloatingWindowBounds(390, 844, 900, 844), false);
  assert.equal(hasFloatingWindowBounds(640, 400, 960, 720), true);
  assert.equal(hasFloatingWindowBounds(625, 670, 0, 0), false);
});

test('normalizeSettings deduplicates tab order, restores missing tabs, and blocks hiding all tabs or tools', () => {
  assert.deepEqual(normalizeSettings(null), createDefaultSettings());
  assert.deepEqual(normalizeSettings('invalid'), DEFAULT_SETTINGS);
  assert.equal(normalizeSettings({}).developerMode, false);
  assert.equal(normalizeSettings({developerMode: 'true'}).developerMode, false);

  const normalized = normalizeSettings({
    theme: 'dark',
    cardDensity: 'compact',
    fontScale: 'large',
    cornerRadius: 'balanced',
    reducedMotion: true,
    tabOrder: ['nu', 'op', 'nu', 'bad', 'se'],
    hiddenTabs: [...CONTENT_TAB_IDS],
    defaultTab: 'nu',
    showTabCounts: false,
    showHeader: false,
    showRunBanner: false,
    showWikiLinks: false,
    showSkillRecommendations: false,
    showRequestButtons: false,
    showFooter: false,
    collapsePresetBuilds: true,
    defaultOperatorElite: true,
    enableHoverPeek: false,
    enableSwipeTabs: false,
    hiddenTools: [...CUSTOMIZABLE_TOOL_IDS],
  });

  assert.equal(normalized.theme, 'dark');
  assert.equal(normalized.cardDensity, 'compact');
  assert.equal(normalized.fontScale, 'large');
  assert.equal(normalized.cornerRadius, 'balanced');
  assert.equal(normalized.reducedMotion, true);
  assert.deepEqual(normalized.tabOrder, [
    'nu',
    'op',
    'fx',
    'bd',
    'cv',
    'eq',
    'st',
    'ld',
  ]);
  // At least the first tab in custom order stays visible; invalid defaultTab resets if hidden.
  assert.equal(normalized.hiddenTabs.includes('nu'), false);
  assert.equal(normalized.hiddenTabs.length, CONTENT_TAB_IDS.length - 1);
  assert.equal(normalized.defaultTab, 'nu');
  assert.equal(
    normalized.hiddenTools.includes(CUSTOMIZABLE_TOOL_IDS[0]),
    false,
  );
  assert.equal(normalized.hiddenTools.length, CUSTOMIZABLE_TOOL_IDS.length - 1);
  assert.equal(normalized.showTabCounts, false);
  assert.equal(normalized.showHeader, false);
  assert.equal(normalized.showRunBanner, false);
  assert.equal(normalized.showWikiLinks, false);
  assert.equal(normalized.showSkillRecommendations, false);
  assert.equal(normalized.showRequestButtons, false);
  assert.equal(normalized.showFooter, false);
  assert.equal(normalized.collapsePresetBuilds, true);
  assert.equal(normalized.defaultOperatorElite, true);
  assert.equal(normalized.enableHoverPeek, false);
  assert.equal(normalized.enableSwipeTabs, false);

  const hiddenDefault = normalizeSettings({
    hiddenTabs: ['op'],
    defaultTab: 'op',
  });
  assert.equal(hiddenDefault.defaultTab, 'last');
});

test('settings store supports tab reordering, visibility guards, tool toggles, and reset', () => {
  resetAllSettings();
  assert.deepEqual(visibleContentTabs(), [...CONTENT_TAB_IDS]);

  assert.equal(moveContentTab('fx', -1), false);
  assert.equal(moveContentTab('nu', 1), false);
  assert.equal(moveContentTab('nu', -1), true);
  assert.deepEqual(settings.tabOrder.slice(-2), ['nu', 'ld']);
  assert.equal(reorderContentTabs('st', 'fx'), true);
  assert.equal(settings.tabOrder[0], 'st');

  for (const id of CONTENT_TAB_IDS.slice(1)) {
    assert.equal(toggleContentTabHidden(id), true);
  }
  // Cannot hide the last remaining visible content tab.
  assert.equal(visibleContentTabs().length, 1);
  assert.equal(toggleContentTabHidden(visibleContentTabs()[0]), false);

  resetContentTabs();
  assert.deepEqual(settings.tabOrder, [...CONTENT_TAB_IDS]);
  assert.deepEqual(settings.hiddenTabs, []);

  for (const id of CUSTOMIZABLE_TOOL_IDS.slice(1)) {
    assert.equal(toggleToolHidden(id), true);
  }
  assert.equal(toggleToolHidden(CUSTOMIZABLE_TOOL_IDS[0]), false);

  resetAllSettings();
  assert.deepEqual(settings.hiddenTools, []);
});

test('settings backup serializes, validates, and preserves optional plans on round trip', () => {
  resetAllSettings();
  const custom = normalizeSettings({
    developerMode: true,
    theme: 'dark',
    cardDensity: 'compact',
    tabOrder: ['op', 'st', 'fx'],
    hiddenTabs: ['ld'],
    showFooter: false,
    collapsePresetBuilds: true,
    defaultOperatorElite: true,
    hiddenTools: ['dealer'],
  });
  applySettings(custom);

  const textOnly = serializeSettingsBackup(settings);
  const parsedOnly = parseSettingsBackup(`\uFEFF${textOnly}`);
  assert.equal(parsedOnly.settings.developerMode, true);
  assert.deepEqual(parsedOnly.settings, custom);
  assert.equal(parsedOnly.plans, undefined);

  const samplePlan = builtinPlan('炎');
  assert.ok(samplePlan);
  const sampleBox = {char_325_bison: 3, char_4055_bgsnow: 2};
  const withPlans = serializeSettingsBackup(settings, [samplePlan], sampleBox);
  const parsedWithPlans = parseSettingsBackup(withPlans);
  assert.deepEqual(parsedWithPlans.settings, custom);
  assert.equal(parsedWithPlans.plans?.length, 1);
  assert.equal(parsedWithPlans.plans?.[0].name, samplePlan.name);
  assert.deepEqual(parsedWithPlans.box, sampleBox);

  assert.throws(() => parseSettingsBackup('not-json'), /无法解析 JSON/);
  assert.throws(
    () =>
      parseSettingsBackup(
        JSON.stringify({
          format: 'weishu-quickref-builds',
          version: 1,
          exportedAt: new Date().toISOString(),
          plans: [],
        }),
      ),
    /纯流派备份/,
  );
  assert.throws(
    () =>
      parseSettingsBackup(
        JSON.stringify({
          format: 'weishu-quickref-settings',
          version: 99,
          exportedAt: new Date().toISOString(),
          settings: {},
        }),
      ),
    /版本暂不支持/,
  );
  assert.throws(
    () =>
      parseSettingsBackup(
        JSON.stringify({
          format: 'weishu-quickref-settings',
          version: 1,
          exportedAt: new Date().toISOString(),
          settings: {},
          plans: [{broken: true}],
        }),
      ),
    /第 1 套流派的数据不完整/,
  );

  resetAllSettings();
});

test('themeColor normalizes CSS Color 4 values and syncs top surface overrides', () => {
  assert.equal(normalizeCssColorToHex('#F4F6F9'), '#f4f6f9');
  assert.equal(normalizeCssColorToHex('#0bf'), '#00bbff');
  assert.equal(normalizeCssColorToHex('rgb(244, 246, 249)'), '#f4f6f9');
  assert.equal(normalizeCssColorToHex('rgb(11 15 22 / 1)'), '#0b0f16');
  assert.equal(
    normalizeCssColorToHex('color(srgb 0.960784 0.94902 0.937255)'),
    '#f5f2ef',
  );
  assert.equal(normalizeCssColorToHex('transparent'), null);
  assert.equal(normalizeCssColorToHex('rgba(0, 0, 0, 0)'), null);

  const colorSchemeMeta = {content: 'light dark'};
  const lightMeta = {content: LIGHT_CHROME_HEX};
  const darkMeta = {content: DARK_CHROME_HEX};
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  let computedBg = 'color(srgb 0.960784 0.94902 0.937255)';
  try {
    globalThis.document = {
      querySelector(selector) {
        if (selector === 'meta[name="color-scheme"]') return colorSchemeMeta;
        if (selector.includes('light')) return lightMeta;
        if (selector.includes('dark')) return darkMeta;
        return null;
      },
    };
    globalThis.window = {
      getComputedStyle: () => ({backgroundColor: computedBg}),
    };

    setThemeColorPreference('dark');
    assert.equal(colorSchemeMeta.content, 'dark');
    assert.equal(lightMeta.content, DARK_CHROME_HEX);
    assert.equal(darkMeta.content, DARK_CHROME_HEX);

    const mockSurface = {isConnected: true};
    setTopChromeSurface(mockSurface);
    assert.equal(lightMeta.content, '#f5f2ef');
    assert.equal(darkMeta.content, '#f5f2ef');

    setTopChromeSurface(null);
    setThemeColorPreference('light');
    assert.equal(colorSchemeMeta.content, 'light');
    assert.equal(lightMeta.content, LIGHT_CHROME_HEX);
    assert.equal(darkMeta.content, LIGHT_CHROME_HEX);

    setThemeColorPreference('system');
    assert.equal(colorSchemeMeta.content, 'light dark');
    assert.equal(lightMeta.content, LIGHT_CHROME_HEX);
    assert.equal(darkMeta.content, DARK_CHROME_HEX);
  } finally {
    setTopChromeSurface(null);
    setThemeColorPreference('system');
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }

  // 页面按用户设置提供 theme-color；安装清单为冷启动提供系统配色。
  const manifest = JSON.parse(
    readFileSync(
      new URL('../public/manifest.webmanifest', import.meta.url),
      'utf8',
    ),
  );
  assert.equal('theme_color' in manifest, false);
  assert.equal(manifest.background_color, LIGHT_CHROME_HEX);
  assert.equal(manifest.color_scheme_dark.background_color, DARK_CHROME_HEX);
});

test('modalScrollLock allows inner scrollable containers and blocks backdrop or exhausted boundaries', () => {
  const rect = {left: 100, right: 500, top: 60, bottom: 660};
  assert.equal(isPointInsideRect(250, 300, rect), true);
  assert.equal(isPointInsideRect(40, 300, rect), false);
  assert.equal(isPointInsideRect(250, 700, rect), false);

  const prevWin = globalThis.window;
  try {
    const dialogNode = {
      overflowY: 'hidden',
      overflowX: 'hidden',
      scrollHeight: 500,
      clientHeight: 500,
      scrollTop: 0,
      parentElement: null,
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentElement;
        }
        return false;
      },
    };
    const headerNode = {
      overflowY: 'visible',
      overflowX: 'visible',
      scrollHeight: 80,
      clientHeight: 80,
      scrollTop: 0,
      parentElement: dialogNode,
    };
    const bodyNode = {
      overflowY: 'auto',
      overflowX: 'hidden',
      scrollHeight: 900,
      clientHeight: 420,
      scrollTop: 0,
      parentElement: dialogNode,
    };
    const cardChild = {
      overflowY: 'visible',
      overflowX: 'visible',
      scrollHeight: 40,
      clientHeight: 40,
      scrollTop: 0,
      parentElement: bodyNode,
    };

    globalThis.window = {
      getComputedStyle: (el) => ({
        overflowY: el.overflowY,
        overflowX: el.overflowX,
      }),
    };

    // Header has no scrollable ancestor inside dialog -> blocked on both wheel and touch
    assert.equal(
      canConsumeScrollWithin(headerNode, dialogNode, 0, 40, true),
      false,
    );
    assert.equal(
      canConsumeScrollWithin(headerNode, dialogNode, 0, 40, false),
      false,
    );

    // At scrollTop = 0: wheel down (dy > 0) allowed, wheel up (dy < 0) blocked; touch inside scrollable allowed
    assert.equal(
      canConsumeScrollWithin(cardChild, dialogNode, 0, 40, true),
      true,
    );
    assert.equal(
      canConsumeScrollWithin(cardChild, dialogNode, 0, -40, true),
      false,
    );
    assert.equal(
      canConsumeScrollWithin(cardChild, dialogNode, 0, -40, false),
      true,
    );

    // At bottom (scrollTop = 480, clientHeight = 420, scrollHeight = 900): wheel down blocked, wheel up allowed
    bodyNode.scrollTop = 480;
    assert.equal(
      canConsumeScrollWithin(cardChild, dialogNode, 0, 40, true),
      false,
    );
    assert.equal(
      canConsumeScrollWithin(cardChild, dialogNode, 0, -40, true),
      true,
    );
  } finally {
    globalThis.window = prevWin;
  }
});

test('font unicode-range parser and binary matcher accurately resolve multi-shard CJK titles', () => {
  const shard7 = parseUnicodeRanges(
    'U+D, U+69FD, U+6A2A, U+6C60, U+6D1B, U+70B8',
  );
  const shardUi = parseUnicodeRanges(
    'U+20-7E, U+4E9A, U+4F0A, U+5165, U+5229, U+6BD4, U+7CBE, U+95E8',
  );
  const wildcard = parseUnicodeRanges('U+4E??');

  const sample = Array.from(
    new Set('伊比利亚 · 精简池入门苏苏洛大变维多利亚暴力炸'),
  )
    .map((ch) => ch.codePointAt(0))
    .sort((a, b) => a - b);

  assert.equal(spansCoverSortedCodes(shard7, sample), true); // 池(6C60)、洛(6D1B)、炸(70B8)
  assert.equal(spansCoverSortedCodes(shardUi, sample), true);
  assert.equal(spansCoverSortedCodes(wildcard, [0x4e9a]), true);
  assert.equal(spansCoverSortedCodes(shard7, [0x4e00]), false);
});
