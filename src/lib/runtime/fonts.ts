const FONT_CACHE = 'wsq-font-local-v1';
// 首屏在启动遮罩下等待字形分片就绪的上限；命中本地缓存时通常在数毫秒内直接放行。
const COLD_FONT_WAIT_MS = 450;
const FAMILIES = [
  'Noto Sans SC',
  'ZCOOL QingKe HuangYou',
  'Saira Condensed',
] as const;
type Family = (typeof FAMILIES)[number];
// 标题与数字体量小、节点少，支持切页与导入流派时动态按需补齐新字形分片，彻底杜绝半行缺字混排。
const DYNAMIC_FAMILIES = new Set<Family>([
  'ZCOOL QingKe HuangYou',
  'Saira Condensed',
]);
type Samples = Map<Family, number[]>;

// 使用独立屏幕字体族名隔离系统同名 Noto，保证跨设备字重与度量一致。
const screenFamily = (family: Family) => 'WSQ Screen ' + family;
function selectScreenFamilies(): void {
  const style = document.documentElement.style;
  const body = '"' + screenFamily('Noto Sans SC') + '",system-ui,sans-serif';
  style.setProperty('--fb', body);
  style.setProperty(
    '--fd',
    '"' + screenFamily('ZCOOL QingKe HuangYou') + '",' + body,
  );
  style.setProperty(
    '--fn',
    '"' + screenFamily('Saira Condensed') + '",' + body,
  );
}

export type UnicodeSpan = readonly [low: number, high: number];

interface ParsedRule {
  readonly index: number;
  readonly key: string;
  readonly family: Family;
  readonly url: string;
  readonly ranges: readonly UnicodeSpan[];
  readonly descriptors: FontFaceDescriptors;
}

export function parseUnicodeRanges(rangeText: string): UnicodeSpan[] {
  const spans: UnicodeSpan[] = [];
  for (const part of rangeText.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const body = trimmed.replace(/^U\+/i, '');
    const [start, end] = body.split('-');
    if (!start) continue;
    const low = parseInt(start.replaceAll('?', '0'), 16);
    const high = parseInt((end || start).replaceAll('?', 'F'), 16);
    if (Number.isFinite(low) && Number.isFinite(high) && low <= high) {
      spans.push([low, high]);
    }
  }
  return spans.length ? spans : [[0, 0x10ffff]];
}

/** 已排序码点二分匹配分片覆盖范围。 */
export function spansCoverSortedCodes(
  spans: readonly UnicodeSpan[],
  codes: readonly number[],
): boolean {
  if (!codes.length) return false;
  for (const [low, high] of spans) {
    let left = 0;
    let right = codes.length;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (codes[mid]! < low) left = mid + 1;
      else right = mid;
    }
    if (left < codes.length && codes[left]! <= high) return true;
  }
  return false;
}

function parseFontSheet(sheet: CSSStyleSheet, baseUrl: string): ParsedRule[] {
  const rules: ParsedRule[] = [];
  let idx = 0;
  for (const rule of sheet.cssRules) {
    if (!(rule instanceof CSSFontFaceRule)) continue;
    const style = rule.style;
    const family = style
      .getPropertyValue('font-family')
      .replace(/["']/g, '')
      .trim() as Family;
    if (!FAMILIES.includes(family)) continue;
    const file = style
      .getPropertyValue('src')
      .match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!file) continue;
    const sourceUrl = new URL(file, baseUrl);
    if (sourceUrl.origin !== location.origin) continue;
    const unicodeRange =
      style.getPropertyValue('unicode-range').trim() || 'U+0-10FFFF';
    const weight = style.getPropertyValue('font-weight').trim() || 'normal';
    const fontStyle = style.getPropertyValue('font-style').trim() || 'normal';
    const isDynamic = DYNAMIC_FAMILIES.has(family);
    rules.push({
      index: idx++,
      key: `${family}@@${sourceUrl.href}@@${unicodeRange}`,
      family,
      url: sourceUrl.href,
      ranges: parseUnicodeRanges(unicodeRange),
      descriptors: {
        weight,
        style: fontStyle,
        unicodeRange,
        display: isDynamic ? 'swap' : 'optional',
      },
    });
  }
  return rules;
}

/** 采样首屏视口及紧邻下方缓冲区的全部可见字符。 */
function currentCharacters(): Samples {
  const points = new Map(FAMILIES.map((family) => [family, new Set<number>()]));
  const range = document.createRange();
  const width = document.documentElement.clientWidth;
  const bottom = document.documentElement.clientHeight + 120;
  const collect = (element: Element, value: string, box: Range | Element) => {
    if (!value) return;
    const rect = box.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      rect.bottom <= 0 ||
      rect.top >= bottom ||
      rect.right <= 0 ||
      rect.left >= width
    )
      return;
    const stack = getComputedStyle(element).fontFamily;
    for (const [family, codes] of points) {
      if (stack.includes(family))
        for (const char of value) codes.add(char.codePointAt(0)!);
    }
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    const value = node.nodeValue;
    if (
      !element ||
      !value?.trim() ||
      element.closest('script,style,noscript,select,textarea,#load-screen')
    )
      continue;
    range.selectNodeContents(node);
    collect(element, value, range);
  }
  for (const input of document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement
  >('input,textarea'))
    collect(input, input.value || input.placeholder, input);
  for (const select of document.querySelectorAll('select')) {
    const options =
      select.multiple || select.size > 1
        ? select.options
        : select.selectedOptions;
    collect(
      select,
      [...options].map((option) => option.label).join(' '),
      select,
    );
  }
  return new Map(
    [...points].map(([family, codes]) => [
      family,
      [...codes].sort((a, b) => a - b),
    ]),
  );
}

async function readSheetTextSheet(url: string): Promise<CSSStyleSheet | null> {
  try {
    const cached =
      typeof caches !== 'undefined' ? await caches.match(url) : undefined;
    if (cached?.ok) {
      const sheet = new CSSStyleSheet({baseURL: url});
      sheet.replaceSync(await cached.text());
      return sheet;
    }
  } catch {
    /* 存储受限时继续走网络请求。 */
  }
  try {
    const response = await fetch(url, {cache: 'force-cache'});
    if (
      response.ok &&
      !response.headers.get('Content-Type')?.includes('text/html')
    ) {
      const sheet = new CSSStyleSheet({baseURL: url});
      sheet.replaceSync(await response.text());
      return sheet;
    }
  } catch {
    /* 回退等待 link.sheet。 */
  }
  return null;
}

// ---------- 模块级共享状态：预热清单、分片去重缓存与动态标题补字 ----------
let manifestPromise: Promise<ParsedRule[]> | null = null;
let fontCachePromise: Promise<Cache | undefined> | null = null;
const byteDownloads = new Map<
  string,
  Promise<{bytes: ArrayBuffer; cached: boolean}>
>();
const decodedFaces = new Map<string, Promise<FontFace | null>>();
const registeredRuleKeys = new Set<string>();
const checkedDynamicCodes = new Map<Family, Set<number>>(
  [...DYNAMIC_FAMILIES].map((family) => [family, new Set<number>()]),
);
let observerDispose: (() => void) | null = null;

function openFontCache(): Promise<Cache | undefined> {
  if (!fontCachePromise) {
    fontCachePromise =
      typeof caches !== 'undefined'
        ? caches.open(FONT_CACHE).catch(() => undefined)
        : Promise.resolve(undefined);
  }
  return fontCachePromise;
}

/** 在页面样式与路由挂载期间并行拉取并解析字体分片表，省去挂载后的串行等待。 */
export function preloadFontManifest(): Promise<ParsedRule[]> {
  if (manifestPromise) return manifestPromise;
  manifestPromise = (async () => {
    if (typeof document === 'undefined') return [];
    const link = document.querySelector<HTMLLinkElement>('#site-fonts');
    if (!link) return [];
    if (link.sheet) {
      link.media = 'all';
      return parseFontSheet(link.sheet, link.href);
    }
    const fetched = await readSheetTextSheet(link.href);
    link.media = 'all';
    if (fetched) return parseFontSheet(fetched, link.href);
    const fallbackSheet = await new Promise<CSSStyleSheet | null>((resolve) => {
      if (link.sheet) {
        resolve(link.sheet);
        return;
      }
      link.addEventListener('load', () => resolve(link.sheet), {once: true});
      link.addEventListener('error', () => resolve(null), {once: true});
    });
    return fallbackSheet ? parseFontSheet(fallbackSheet, link.href) : [];
  })();
  return manifestPromise;
}

function loadFontBytes(url: string): Promise<{
  bytes: ArrayBuffer;
  cached: boolean;
}> {
  let existing = byteDownloads.get(url);
  if (!existing) {
    existing = (async () => {
      const cache = await openFontCache();
      const hit = await cache
        ?.match(url, {ignoreVary: true})
        .catch(() => undefined);
      if (hit?.ok) {
        return {bytes: await hit.arrayBuffer(), cached: true};
      }
      const response = await fetch(url, {cache: 'force-cache'});
      if (
        !response.ok ||
        response.headers.get('Content-Type')?.includes('text/html')
      ) {
        throw new Error('Font download failed');
      }
      // 无论 Service Worker 是否已接管当前页，均写入持久字体缓存，确保二次刷新与切页零延迟命中。
      if (cache) {
        void cache.put(url, response.clone()).catch(() => {});
      }
      return {bytes: await response.arrayBuffer(), cached: false};
    })().catch(async (err) => {
      byteDownloads.delete(url);
      const cache = await openFontCache();
      await cache?.delete(url).catch(() => {});
      throw err;
    });
    byteDownloads.set(url, existing);
  }
  return existing;
}

function decodeRuleFace(rule: ParsedRule): Promise<FontFace | null> {
  let existing = decodedFaces.get(rule.key);
  if (!existing) {
    existing = (async () => {
      try {
        const {bytes} = await loadFontBytes(rule.url);
        return await new FontFace(
          screenFamily(rule.family),
          bytes,
          rule.descriptors,
        ).load();
      } catch {
        decodedFaces.delete(rule.key);
        return null;
      }
    })();
    decodedFaces.set(rule.key, existing);
  }
  return existing;
}

function registerFaceOnce(rule: ParsedRule, face: FontFace | null): void {
  if (!face || registeredRuleKeys.has(rule.key) || !document.fonts) return;
  registeredRuleKeys.add(rule.key);
  document.fonts.add(face);
}

function matchingRules(
  allRules: readonly ParsedRule[],
  chars: Samples,
): ParsedRule[] {
  return allRules.filter((rule) => {
    const sample = chars.get(rule.family);
    return (
      !!sample?.length &&
      !registeredRuleKeys.has(rule.key) &&
      spansCoverSortedCodes(rule.ranges, sample)
    );
  });
}

function collectDynamicDisplaySamples(roots: Iterable<Node>): Samples {
  const pending = new Map<Family, Set<number>>(
    [...DYNAMIC_FAMILIES].map((family) => [family, new Set<number>()]),
  );

  const inspectElementText = (element: Element, text: string) => {
    if (!text) return;
    if (element.closest('script,style,noscript,#load-screen')) return;
    const stack = getComputedStyle(element).fontFamily;
    for (const family of DYNAMIC_FAMILIES) {
      if (!stack.includes(family)) continue;
      const seen = checkedDynamicCodes.get(family)!;
      const bucket = pending.get(family)!;
      for (const ch of text) {
        const code = ch.codePointAt(0)!;
        if (!seen.has(code)) {
          seen.add(code);
          bucket.add(code);
        }
      }
    }
  };

  for (const root of roots) {
    if (!root.isConnected) continue;
    if (root.nodeType === Node.TEXT_NODE) {
      const parent = root.parentElement;
      if (parent && root.nodeValue?.trim()) {
        inspectElementText(parent, root.nodeValue);
      }
      continue;
    }
    if (!(root instanceof Element)) continue;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent && node.nodeValue?.trim()) {
        inspectElementText(parent, node.nodeValue);
      }
    }
    if (
      root instanceof HTMLInputElement ||
      root instanceof HTMLTextAreaElement
    ) {
      inspectElementText(root, root.value || root.placeholder);
    }
    for (const input of root.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement
    >('input,textarea')) {
      inspectElementText(input, input.value || input.placeholder);
    }
  }

  return new Map(
    [...pending].map(([family, codes]) => [
      family,
      [...codes].sort((a, b) => a - b),
    ]),
  );
}

function startDynamicDisplayFontObserver(
  allRules: readonly ParsedRule[],
): void {
  if (
    observerDispose ||
    !allRules.length ||
    typeof MutationObserver === 'undefined' ||
    !document.body
  ) {
    return;
  }

  const dirtyNodes = new Set<Node>();
  let rafId = 0;

  const flush = () => {
    rafId = 0;
    if (!dirtyNodes.size) return;
    const batch = [...dirtyNodes];
    dirtyNodes.clear();
    const samples = collectDynamicDisplaySamples(batch);
    const needed = matchingRules(allRules, samples);
    for (const rule of needed) {
      void decodeRuleFace(rule).then((face) => registerFaceOnce(rule, face));
    }
  };

  const schedule = () => {
    if (!rafId) rafId = window.requestAnimationFrame(flush);
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') {
        dirtyNodes.add(record.target);
      } else {
        for (const added of record.addedNodes) {
          if (
            added.nodeType === Node.ELEMENT_NODE ||
            added.nodeType === Node.TEXT_NODE
          ) {
            dirtyNodes.add(added);
          }
        }
      }
    }
    if (dirtyNodes.size) schedule();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // 首帧空闲时顺带补齐首屏视口下方已挂载章节标题中的展示字形（如图解教程下方的长章节标题）
  dirtyNodes.add(document.body);
  schedule();

  // 监听标题输入框（如自建流派重命名）实时输入的新汉字
  const onInput = (event: Event) => {
    if (event.target instanceof Element) {
      dirtyNodes.add(event.target);
      schedule();
    }
  };
  document.addEventListener('input', onInput, {passive: true});

  observerDispose = () => {
    observer.disconnect();
    document.removeEventListener('input', onInput);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * 在启动遮罩揭开前统一结算首屏字体：
 * 1. 正文字体（Noto Sans SC）原子化提交：预算内或本地缓存全部就绪则一次性挂载，避免长图鉴滚动中重排；
 * 2. 展示标题与数字字体（ZCOOL / Saira）永不丢弃慢分片，并在揭罩后持续监听路由切页、导入攻略与流派重命名，
 *    首次访问即可完整加载「池」「洛」「变」「暴」「炸」等任意标题分片，无需二次刷新。
 */
export async function settleInitialFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  let expired = false;
  let timer = 0;
  const deadline = new Promise<null>((resolve) => {
    timer = window.setTimeout(() => {
      expired = true;
      resolve(null);
    }, COLD_FONT_WAIT_MS);
  });

  try {
    selectScreenFamilies();
    void openFontCache();
    const manifestTask = preloadFontManifest();
    const initial = currentCharacters();

    // 记录首屏已采样的展示字体码点
    for (const family of DYNAMIC_FAMILIES) {
      const seen = checkedDynamicCodes.get(family)!;
      for (const code of initial.get(family) ?? []) seen.add(code);
    }

    const allRules = await Promise.race([manifestTask, deadline]);
    if (!allRules) {
      // 极端慢网下分片表晚于遮罩预算到达：后台继续补齐展示标题分片并预热正文字体缓存
      void manifestTask
        .then((lateRules) => {
          if (!lateRules.length) return;
          for (const rule of matchingRules(lateRules, initial)) {
            if (DYNAMIC_FAMILIES.has(rule.family)) {
              void decodeRuleFace(rule).then((face) =>
                registerFaceOnce(rule, face),
              );
            } else {
              void loadFontBytes(rule.url).catch(() => {});
            }
          }
          startDynamicDisplayFontObserver(lateRules);
        })
        .catch(() => {});
      return;
    }

    const required = matchingRules(allRules, initial);
    const bodyEntries: {
      rule: ParsedRule;
      cached: boolean;
      face: FontFace | null;
      settled: boolean;
    }[] = [];
    const tasks = required.map(async (rule) => {
      if (DYNAMIC_FAMILIES.has(rule.family)) {
        const face = await decodeRuleFace(rule);
        // 标题/数字分片即使略微晚于首屏预算完成，也照常注册补齐，杜绝同一标题内半截回退字体
        registerFaceOnce(rule, face);
        return;
      }
      const entry = {
        rule,
        cached: false,
        face: null as FontFace | null,
        settled: false,
      };
      bodyEntries.push(entry);
      try {
        const {cached} = await loadFontBytes(rule.url);
        entry.cached = cached;
        if (expired && !cached) return;
        entry.face = await decodeRuleFace(rule);
        entry.settled = !!entry.face;
      } catch {
        /* 单片失败不阻塞首屏揭罩 */
      }
    });

    await Promise.race([Promise.all(tasks), deadline]);
    // 已命中本地缓存的正文字体分片即使超出网络预算也等待本地解码完成，确保离线刷新排版一致
    await Promise.all(
      bodyEntries.map(async (entry) => {
        if (entry.settled) return;
        const cache = await openFontCache();
        const hit = await cache
          ?.match(entry.rule.url, {ignoreVary: true})
          .catch(() => undefined);
        if (hit?.ok) {
          entry.cached = true;
          entry.face = await decodeRuleFace(entry.rule);
          entry.settled = !!entry.face;
        }
      }),
    );

    // 正文字体原子提交：仅当首屏所需的全部分片均已解码（防止半行不同字体），才按声明顺序一次性挂载
    const allBodyReady = bodyEntries.every(
      (entry) => entry.settled && (!expired || entry.cached),
    );
    if (allBodyReady) {
      for (const entry of bodyEntries) {
        registerFaceOnce(entry.rule, entry.face);
      }
    }

    startDynamicDisplayFontObserver(allRules);
  } catch {
    // 字体 API 或存储异常绝不能卡死启动遮罩
  } finally {
    clearTimeout(timer);
    document.documentElement.dataset.fonts = 'settled';
  }
}
