export const LIGHT_CHROME_HEX = '#f4f6f9';
export const DARK_CHROME_HEX = '#0b0f16';

export type ThemePreference = 'system' | 'light' | 'dark';

let preferredTheme: ThemePreference = 'system';
let activeTopSurface: HTMLElement | null = null;
let mediaBound = false;
let rafHandle = 0;

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

function toHexByte(value: number): string {
  return clampByte(value).toString(16).padStart(2, '0');
}

/**
 * 将浏览器计算出的 CSS 颜色（支持 `#rgb`、`#rrggbb`、`rgb()`、`color(srgb ...)`）
 * 统一归一化为全平台状态栏 / WebAPK / 自由窗口顶栏均兼容的 `#rrggbb` 十六进制色值。
 * 若为全透明或无法解析则返回 `null`，由调用方回退至主题底色。
 */
export function normalizeCssColorToHex(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!value || value === 'transparent') return null;

  const hex6 = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(value);
  if (hex6) return `#${hex6[1]}`;

  const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (hex3)
    return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`;

  const rgb =
    /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(
      value,
    );
  if (rgb) {
    if (rgb[4] !== undefined) {
      const alpha = rgb[4].endsWith('%')
        ? Number(rgb[4].slice(0, -1)) / 100
        : Number(rgb[4]);
      if (Number.isFinite(alpha) && alpha <= 0.02) return null;
    }
    return `#${toHexByte(Number(rgb[1]))}${toHexByte(Number(rgb[2]))}${toHexByte(Number(rgb[3]))}`;
  }

  const srgb =
    /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(
      value,
    );
  if (srgb) {
    if (srgb[4] !== undefined) {
      const alpha = srgb[4].endsWith('%')
        ? Number(srgb[4].slice(0, -1)) / 100
        : Number(srgb[4]);
      if (Number.isFinite(alpha) && alpha <= 0.02) return null;
    }
    return `#${toHexByte(Number(srgb[1]) * 255)}${toHexByte(Number(srgb[2]) * 255)}${toHexByte(Number(srgb[3]) * 255)}`;
  }

  return null;
}

function ensureSystemSchemeListener(): void {
  if (
    mediaBound ||
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return;
  }
  mediaBound = true;
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  darkQuery.addEventListener('change', () => {
    scheduleThemeColorSync();
  });
}

function readSurfaceHex(): string | null {
  if (
    !activeTopSurface ||
    !activeTopSurface.isConnected ||
    typeof window === 'undefined' ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return null;
  }
  return normalizeCssColorToHex(
    window.getComputedStyle(activeTopSurface).backgroundColor,
  );
}

/** 立即将当前顶栏真实底色写入 `<meta name="theme-color">`，消除系统顶栏与网页顶栏的色差断层。 */
export function syncThemeColorMeta(): void {
  if (typeof document === 'undefined') return;
  ensureSystemSchemeListener();

  const surfaceColor = readSurfaceHex();
  const lightMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"][media*="light"]',
  );
  const darkMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"][media*="dark"]',
  );

  if (surfaceColor) {
    if (lightMeta) lightMeta.content = surfaceColor;
    if (darkMeta) darkMeta.content = surfaceColor;
    return;
  }

  if (lightMeta) {
    lightMeta.content =
      preferredTheme === 'dark' ? DARK_CHROME_HEX : LIGHT_CHROME_HEX;
  }
  if (darkMeta) {
    darkMeta.content =
      preferredTheme === 'light' ? LIGHT_CHROME_HEX : DARK_CHROME_HEX;
  }
}

/** 在样式帧结算后重新采样顶栏色（如切换盟约或系统深浅色翻转后）。 */
export function scheduleThemeColorSync(): void {
  if (typeof window === 'undefined') return;
  if (typeof window.requestAnimationFrame !== 'function') {
    syncThemeColorMeta();
    return;
  }
  if (rafHandle) window.cancelAnimationFrame(rafHandle);
  rafHandle = window.requestAnimationFrame(() => {
    rafHandle = 0;
    syncThemeColorMeta();
  });
}

export function setThemeColorPreference(theme: ThemePreference): void {
  preferredTheme = theme;
  const schemeMeta = globalThis.document?.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  const scheme = theme === 'system' ? 'light dark' : theme;
  if (schemeMeta && schemeMeta.content !== scheme) schemeMeta.content = scheme;
  syncThemeColorMeta();
  if (activeTopSurface) scheduleThemeColorSync();
}

export function setTopChromeSurface(element: HTMLElement | null): void {
  activeTopSurface = element;
  if (element) scheduleThemeColorSync();
  else syncThemeColorMeta();
}
