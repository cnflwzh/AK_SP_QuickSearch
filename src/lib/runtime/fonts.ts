const FONT_CACHE = 'wsq-font-local-v1';
// A cold face gets a short chance to beat the fallback. Cached faces finish decoding
// separately, so an offline or returning reader can still see the chosen typography.
const COLD_FONT_WAIT_MS = 150;
const FAMILIES = [
  'Noto Sans SC',
  'ZCOOL QingKe HuangYou',
  'Saira Condensed',
] as const;
type Family = (typeof FAMILIES)[number];
type Samples = Map<Family, number[]>;

// A system-installed Noto may have the same name as the bundled one. Keep the
// document's chosen fallback stable even when the declaration sheet arrives late.
const screenFamily = (family: Family) => 'WSQ Screen ' + family;
function selectScreenFamilies() {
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

interface Source {
  family: Family;
  url: string;
  descriptors: FontFaceDescriptors;
}

/** Sample the mounted viewport under its visibility mask, including the values of controls. */
function currentCharacters(): Samples {
  const points = new Map(FAMILIES.map((family) => [family, new Set<number>()]));
  const range = document.createRange();
  const width = document.documentElement.clientWidth;
  // Include the next line(s) in case font metrics move them into view before reveal.
  const bottom = document.documentElement.clientHeight + 96;
  const collect = (element: Element, value: string, box: Range | Element) => {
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
    // A collapsed native select paints its current label, even though the option's
    // text has no separate layout box. List boxes can display several options.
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

/** Does this font shard cover any character sampled before the loading screen is removed? */
function coversSample(range: string, codes: readonly number[]): boolean {
  return range.split(',').some((part) => {
    const [start, end] = part.trim().slice(2).split('-');
    const low = parseInt(start.replaceAll('?', '0'), 16);
    const high = parseInt((end || start).replaceAll('?', 'F'), 16);
    // The sampled codepoints are sorted. Find the first one at or above this range.
    let left = 0,
      right = codes.length;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (codes[mid] < low) left = mid + 1;
      else right = mid;
    }
    return left < codes.length && codes[left] <= high;
  });
}

function requiredSources(
  sheet: CSSStyleSheet,
  url: string,
  chars: Samples,
): Source[] {
  return [...sheet.cssRules].flatMap((rule) => {
    if (!(rule instanceof CSSFontFaceRule)) return [];
    const style = rule.style;
    const family = style
      .getPropertyValue('font-family')
      .replace(/["']/g, '') as Family;
    const sample = chars.get(family);
    const file = style
      .getPropertyValue('src')
      .match(/url\(["']?([^"')]+)["']?\)/)?.[1];
    if (!sample?.length || !file) return [];
    const sourceUrl = new URL(file, url);
    if (sourceUrl.origin !== location.origin) return [];
    const unicodeRange =
      style.getPropertyValue('unicode-range') || 'U+0-10FFFF';
    if (!coversSample(unicodeRange, sample)) return [];
    return [
      {
        family,
        url: sourceUrl.href,
        descriptors: {
          weight: style.getPropertyValue('font-weight') || 'normal',
          style: style.getPropertyValue('font-style') || 'normal',
          unicodeRange,
          display: 'optional' as const,
        },
      },
    ];
  });
}

/** Reuse a locally cached sheet even when the stylesheet request has not completed. */
async function cachedSheet(url: string): Promise<CSSStyleSheet | null> {
  try {
    const cached = await caches.match(url);
    if (cached?.ok) {
      const sheet = new CSSStyleSheet({baseURL: url});
      sheet.replaceSync(await cached.text());
      return sheet;
    }
  } catch {
    /* Restricted storage still permits normal stylesheet loading. */
  }
  return null;
}

async function downloadFont(url: string, cache?: Cache): Promise<Response> {
  // A worker that takes control during this request cannot cache it retroactively.
  const pageCache = !navigator.serviceWorker?.controller ? cache : undefined;
  const response = await fetch(url, {cache: 'force-cache'});
  if (
    !response.ok ||
    response.headers.get('Content-Type')?.includes('text/html')
  )
    throw new Error('Font download failed');
  if (pageCache) void pageCache.put(url, response.clone()).catch(() => {});
  return response;
}

/**
 * Select fonts once beneath the loading screen. Cached faces finish local decoding even
 * beyond the network budget. Cold downloads can still populate the next visit's cache.
 * Register only decoded faces before reveal: registering even an offscreen unicode range
 * afterwards invalidates text layout throughout long catalogues during scrolling.
 */
export async function settleInitialFonts(): Promise<void> {
  const link = document.querySelector<HTMLLinkElement>('#site-fonts');
  if (!link || !document.fonts) return;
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
    const initial = currentCharacters();
    const stylesheet = link.sheet
      ? Promise.resolve(link.sheet)
      : new Promise<CSSStyleSheet | null>((resolve) => {
          link.addEventListener('load', () => resolve(link.sheet), {
            once: true,
          });
          link.addEventListener('error', () => resolve(null), {once: true});
        });
    // A slow local CacheStorage read, like a slow cached font decode, is independent
    // of the network deadline. Offline reloads must see the same font selection.
    const sheet =
      link.sheet ||
      (await cachedSheet(link.href)) ||
      (await Promise.race([stylesheet, deadline]));
    let cache: Cache | undefined;
    try {
      cache = await caches.open(FONT_CACHE);
    } catch {
      /* HTTP cache only. */
    }
    if (!sheet) {
      // A late sheet still serves explicit font consumers (e.g. canvas exports).
      // Warm the next visit from the original sample without measuring the visible page again.
      void stylesheet
        .then(async (late) => {
          if (!late) return;
          link.media = 'all';
          const required = requiredSources(late, link.href, initial);
          const urls = new Set(required.map((source) => source.url));
          await Promise.allSettled(
            [...urls].map(async (url) => {
              const hit = await cache
                ?.match(url, {ignoreVary: true})
                .catch(() => undefined);
              if (!hit?.ok) await downloadFont(url, cache);
            }),
          );
        })
        .catch(() => {});
      return;
    }
    const required = requiredSources(sheet, link.href, initial);
    link.media = 'all';
    const urls = [...new Set(required.map((source) => source.url))];
    const hits = new Set<string>();
    const lookups: Promise<Response | undefined>[] = [];
    const downloads = new Map<string, Promise<ArrayBuffer>>();
    for (const url of urls) {
      const lookup =
        cache?.match(url, {ignoreVary: true}).catch(() => undefined) ??
        Promise.resolve(undefined);
      lookups.push(lookup);
      // Each shard can start decoding or downloading as soon as its own lookup returns.
      downloads.set(
        url,
        lookup.then(async (hit) => {
          if (hit?.ok) {
            hits.add(url);
            return hit.arrayBuffer();
          }
          return (await downloadFont(url, cache)).arrayBuffer();
        }),
      );
    }
    // Preserve CSS declaration order even when shards finish decoding out of order.
    const ready: (FontFace | undefined)[] = [];
    const loads = required.map(async (source, index) => {
      try {
        const bytes = await downloads.get(source.url)!;
        if (expired && !hits.has(source.url)) return;
        const face = await new FontFace(
          screenFamily(source.family),
          bytes,
          source.descriptors,
        ).load();
        if (!expired || hits.has(source.url)) ready[index] = face;
      } catch {
        if (hits.has(source.url))
          await cache?.delete(source.url).catch(() => {});
      }
    });
    await Promise.race([Promise.all(loads), deadline]);
    await Promise.all(lookups);
    await Promise.all(loads.filter((_, i) => hits.has(required[i].url)));
    for (const face of ready) {
      if (face) document.fonts.add(face);
    }
  } catch {
    // Optional font APIs or storage failures must never strand the startup screen.
  } finally {
    clearTimeout(timer);
    document.documentElement.dataset.fonts = 'settled';
  }
}
