import {readonly, shallowRef} from 'vue';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

type ConsentChoice = 'granted' | 'denied';
type ConsentState = ConsentChoice | 'unknown';

// 单独按 origin 保存，配置导出、镜像迁移及重置界面设置均不携带这项授权。
const consentKey = 'wsq.analytics.consent.v1';
const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() ?? '';
const consent = shallowRef<ConsentState>('unknown');
export const analyticsConsent = readonly(consent);
let initialized = false;
let scriptState: 'idle' | 'loading' | 'ready' = 'idle';
let configured = false;

/** 返回当前生产构建是否配置了有效的 GA4 数据流，用于决定是否展示统计选项。 */
export function isAnalyticsEnabled(): boolean {
  return import.meta.env.PROD && /^G-[A-Z0-9]+$/.test(measurementId);
}

if (import.meta.env.PROD && measurementId && !isAnalyticsEnabled()) {
  console.warn('VITE_GA_MEASUREMENT_ID must be a GA4 Measurement ID starting with G-.');
}

function enableLoadedTag(): void {
  const gtag = window.gtag!;
  gtag('consent', 'update', {analytics_storage: 'granted'});
  if (!configured) {
    configured = true;
    // config 自带本次浏览；此后路由跳转由数据流的增强型衡量处理。
    gtag('config', measurementId);
  }
}

function startMeasurement(): void {
  if (scriptState === 'ready') return enableLoadedTag();
  if (scriptState === 'loading') return;
  scriptState = 'loading';
  window.dataLayer ??= [];
  window.gtag ??= function (..._args: unknown[]): void {
    // Google tag 的命令队列使用 Arguments 对象。
    window.dataLayer!.push(arguments);
  };
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  window.gtag('js', new Date());

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  script.onload = () => {
    scriptState = 'ready';
    // 下载期间可能刚撤回授权，等脚本就绪再决定是否配置首个 page_view。
    if (consent.value === 'granted') enableLoadedTag();
  };
  script.onerror = () => {
    script.remove();
    scriptState = 'idle';
  };
  document.head.append(script);
}

function applyConsent(next: ConsentState): void {
  const previous = consent.value;
  const allowed = next === 'granted';
  // ga-disable 同时拦住已加载的增强型衡量监听及后续无 Cookie 统计请求。
  window[`ga-disable-${measurementId}`] = !allowed;
  consent.value = next;
  if (allowed) {
    if (previous !== next || scriptState === 'idle') startMeasurement();
  } else if (previous === 'granted' && configured) {
    window.gtag?.('consent', 'update', {analytics_storage: 'denied'});
  }
}

function syncStoredConsent(): void {
  let stored: string | null;
  try {
    stored = localStorage.getItem(consentKey);
  } catch {
    // 存储受限时沿用本页的选择，首次访问默认关闭。
    return;
  }
  applyConsent(stored === 'granted' || stored === 'denied' ? stored : 'unknown');
}

function listenForConsentChanges(): void {
  if (initialized) return;
  initialized = true;
  window.addEventListener('storage', (event) => {
    if (event.key === consentKey || event.key === null) syncStoredConsent();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) syncStoredConsent();
  });
}

/** 在页面启动时读取本站授权并同步其他标签页，只有已允许统计时才会加载 GA4。 */
export function initializeAnalytics(): void {
  if (initialized || !isAnalyticsEnabled()) return;
  listenForConsentChanges();
  syncStoredConsent();
}

/** 立即应用玩家选择的统计授权并保存到本站；存储受限时选择仍在本页生效。 */
export function setAnalyticsConsent(choice: ConsentChoice): void {
  if (!isAnalyticsEnabled()) return;
  listenForConsentChanges();
  applyConsent(choice);
  try {
    localStorage.setItem(consentKey, choice);
  } catch {
    // localStorage 不可用时，仍允许玩家在本页更改统计授权。
  }
}
