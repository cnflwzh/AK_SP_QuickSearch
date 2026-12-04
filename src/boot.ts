import {createApp} from 'vue';
import {settleInitialFonts} from './lib/runtime/fonts.ts';
import {prefersReducedMotion} from './lib/ui/dom.ts';
import {finishInitialNotice} from './lib/ui/initialNotice.ts';
import {initWindowMode} from './lib/ui/windowMode.ts';
import {initSettingsDom} from './lib/settings/store.ts';
import {isLegacyOrigin, isNewOrigin, migrationPeer} from './lib/settings/domainMigration.ts';
import {mirrorEntryToken} from './lib/settings/mirrorSite.ts';
import {initInstallPrompt} from './lib/runtime/installPrompt.ts';
import {initDiagnosticErrors, recordDiagnosticError} from './lib/runtime/diagnosticErrors.ts';

const disposeDiagnostics = initDiagnosticErrors();
import.meta.hot?.dispose(disposeDiagnostics);
const disposeInstallPrompt = initInstallPrompt();
import.meta.hot?.dispose(disposeInstallPrompt);
initWindowMode();
initSettingsDom();

const legacyTarget =
  window.top === window && isLegacyOrigin(location.origin) && !mirrorEntryToken
    ? migrationPeer(location.origin)
    : null;

if (window.top === window && isNewOrigin(location.origin)) {
  const recovery = document.createElement('a');
  recovery.className = 'foot-about';
  recovery.href = '/settings#set-backup';
  recovery.textContent = '从旧域名取回存档';
  document.querySelector('footer .foot-content')?.append(recovery);
  import.meta.hot?.dispose(() => recovery.remove());
}

// 页脚来自静态 HTML。用户可在首屏就绪前点它，让首次点击和首访公告共用一次加载。
let aboutReady: Promise<(() => void) | undefined> | undefined;
function loadAbout() {
  return (aboutReady ??= import('./lib/ui/about.ts')
    .then(({initAbout}) => {
      const {show, dispose} = initAbout(finishInitialNotice, !legacyTarget);
      import.meta.hot?.dispose(dispose);
      return show;
    })
    .catch(() => {
      aboutReady = undefined;
      finishInitialNotice();
      return undefined;
    }));
}
const aboutTrigger = document.querySelector('[data-about]');
const openAbout = () => {
  void loadAbout().then((show) => show?.());
};
aboutTrigger?.addEventListener('click', openAbout);
import.meta.hot?.dispose(() =>
  aboutTrigger?.removeEventListener('click', openAbout),
);

/** Mount content and controls first; visited-only offline caching starts after first paint. */
const screen = document.getElementById('load-screen');
const painted = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) resolve();
    else requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
type PageMount = () => void | (() => void) | Promise<void | (() => void)>;

/** 各 HTML 入口静态引入自己的页面，让浏览器并行请求脚本和样式；样式就绪后才挂载。 */
export async function boot(mount: PageMount): Promise<void> {
  try {
    // 预加载让浏览器先取正文 CSS，内联遮罩仍能先绘制。切换为样式表后再等待解析完成。
    const styles = [...document.querySelectorAll<HTMLLinkElement>('link[data-site-style]')];
    await Promise.all(styles.map((link) => new Promise<void>((resolve, reject) => {
      const failed = () => reject(new Error('Page stylesheet unavailable: ' + link.href));
      if (link.dataset.failed) return failed();
      if (link.sheet) return resolve();
      const onLoad = () => {
        // 若预加载的 load 事件刚刚排入队列，此时仍可能没有可用的样式表。
        if (!link.sheet) return;
        link.removeEventListener('load', onLoad);
        link.removeEventListener('error', failed);
        resolve();
      };
      link.addEventListener('load', onLoad);
      link.addEventListener('error', failed, {once: true});
      link.rel = 'stylesheet';
    })));
    if (import.meta.env.DEV && 'serviceWorker' in navigator) {
      // An earlier production preview may have registered a worker on this localhost port.
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const siteWorker = new URL('/sw.js', location.origin).href;
        if (
          registration &&
          [
            registration.installing,
            registration.waiting,
            registration.active,
          ].some((worker) => worker?.scriptURL === siteWorker)
        ) {
          await registration.unregister();
        }
      } catch {
        /* 开发环境禁用 Service Worker 时，仍可直接加载 Vite 模块。 */
      }
    }
    const unmount = await mount();
    if (unmount) import.meta.hot?.dispose(unmount);
    await settleInitialFonts();
    document.body.classList.remove('is-loading');
    document.getElementById('app')?.removeAttribute('aria-busy');
    if (screen) {
      if (prefersReducedMotion() || document.hidden) {
        screen.remove();
      } else {
        screen.classList.add('is-leaving');
        let removed = false;
        const cleanup = () => {
          if (removed) return;
          removed = true;
          screen.remove();
        };
        screen.addEventListener('transitionend', cleanup, {once: true});
        setTimeout(cleanup, 260);
      }
    }
    performance.mark('app-ready');
    await painted();
    // 速览是附加交互，模块下载或初始化失败时仍可使用页面和详情。
    if (document.body.dataset.page !== 'diff') {
      import('./lib/ui/peek.ts')
        .then((module) => {
          const dispose = module.initPeek();
          import.meta.hot?.dispose(dispose);
        })
        .catch((error) => console.warn('Hover previews unavailable', error));
    }
    // 三个页面共用同一个视口浮层；只有启用了 GA4 的生产构建才挂载。
    if (import.meta.env.PROD && import.meta.env.VITE_GA_MEASUREMENT_ID?.trim()) {
      import('./lib/runtime/analytics.ts')
        .then(async ({initializeAnalytics, isAnalyticsEnabled}) => {
          if (!isAnalyticsEnabled()) return;
          initializeAnalytics();
          const {default: AnalyticsConsentNotice} = await import('./lib/ui/AnalyticsConsentNotice.vue');
          const host = document.createElement('div');
          document.body.append(host);
          createApp(AnalyticsConsentNotice).mount(host);
        })
        .catch((error) => console.warn('Analytics preferences unavailable', error));
    }
    if (legacyTarget) {
      const target = legacyTarget;
      import('./lib/ui/MigrationDialog.vue')
        .then(({default: MigrationDialog}) => {
          const host = document.createElement('div');
          document.body.append(host);
          const app = createApp(MigrationDialog, {target, onDismiss: finishInitialNotice});
          const migration = app.mount(host) as InstanceType<typeof MigrationDialog>;
          const reopen = document.createElement('button');
          reopen.type = 'button';
          reopen.className = 'foot-about';
          reopen.textContent = '迁移存档到新站 ▸';
          reopen.addEventListener('click', migration.show);
          document.querySelector('footer .foot-content')?.append(reopen);
          import.meta.hot?.dispose(() => {
            reopen.remove();
            app.unmount();
            host.remove();
          });
        })
        .catch((error) => {
          recordDiagnosticError('迁移提示加载失败', error);
          void loadAbout();
          finishInitialNotice();
        });
    } else void loadAbout();
    import('./lib/runtime/deferred.ts')
      .then((module) => module.loadDeferredAssets())
      .catch(() => {});
  } catch (error) {
    recordDiagnosticError('页面启动失败', error);
    document.getElementById('app')?.removeAttribute('aria-busy');
    if (screen) screen.dataset.state = 'error';
    console.error('Page initialization failed', error);
  }
}
