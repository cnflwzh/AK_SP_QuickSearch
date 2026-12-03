/*
 * 卫戍速查 Service Worker
 * sw.js 由 scripts/build-sw.mjs 根据本模板生成，请修改模板而不是 sw.js。
 *
 * 缓存策略
 *   页面 / 固定地址的样式与数据：联网优先，离线时回落到缓存
 *   Vite 内容哈希脚本与样式：缓存优先，可复用上一版的同名资源
 *   图片：缓存优先
 *   本地字体：按需下载，缓存优先；文件名包含内容哈希
 */
const VERSION = '__VERSION__';
const CORE = __CORE__;
const IMAGES = __IMAGES__;

const CORE_CACHE = 'wsq-core-' + VERSION;
const IMAGE_CACHE = 'wsq-img-__IMAGE_VERSION__';
const FONT_CACHE = 'wsq-font-local-v1';
const ALLOWED = new Set([...CORE, ...IMAGES].map(path => new URL(path, self.registration.scope).href));
const fontPaths = /*FONT_PATHS*/[];
const FONTS = new Set(fontPaths.map(path => new URL(path, self.registration.scope).href));
const APP_SHELL = new URL('index.html', self.registration.scope).href;
const GUIDE_SHELL = new URL('guide.html', self.registration.scope).href;
const DIFF_SHELL = new URL('diff.html', self.registration.scope).href;
const appPaths = /*APP_PATHS*/[];
const diffLatestPaths = /*DIFF_LATEST_PATHS*/[];
const appRoute = new RegExp('^(?:' + appPaths.map(path => path.replace(':id', '[^/]+')).join('|') + ')/?$');
const isAppPath = path => path === '/' || path === '/index.html' || appRoute.test(path);
const isGuidePath = path => /^\/guide(?:\.html)?\/?$/.test(path);

/** All quick-reference URLs share one shell; filters must not create unbounded HTML cache entries. */
function navigationShell(url) {
  if (isAppPath(url.pathname)) return APP_SHELL;
  if (isGuidePath(url.pathname)) return GUIDE_SHELL;
  if (/^\/diff(?:\.html)?\/?$/.test(url.pathname) || diffLatestPaths.includes(url.pathname)) return DIFF_SHELL;
  return null;
}

// 托管平台的 SPA 回退可能给已下线的资源返回首页 HTML。按资源缺失处理，
// 避免把 HTML 当作图片、字体或脚本写入离线缓存。
async function fetchSiteResource(request, options, preloadResponse) {
  // 导航预加载与 Worker 启动并行。预加载失败时仍可重试网络，再由调用方回退到离线副本。
  const preloaded = request.mode === 'navigate' && await preloadResponse?.catch(() => undefined);
  const response = preloaded || await fetch(request, options);
  if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
    const url = new URL(typeof request === 'string' ? request : request.url);
    if (url.pathname.startsWith('/assets/') || url.pathname.endsWith('.webmanifest'))
      return new Response(null, {status: 404, statusText: 'Not Found'});
  }
  return response;
}

async function storeResponse(cache, url, response) {
  if (!response.ok) return;
  const shell = navigationShell(url);
  if (!shell && !ALLOWED.has(url.href) && !FONTS.has(url.href)) return;
  if (shell && !response.headers.get('content-type')?.includes('text/html')) return;
  await cache.put(shell || url.href, await stripRedirect(response));
}

/*
 * Cloudflare Pages 会把 /guide.html 重定向到 /guide。
 * 被重定向过的响应不能直接用于页面导航，缓存前重新包一层；查找时两种路径都试。
 */
const stripRedirect = async res => res.redirected
  ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
  : res;

const alternatePath = p => {
  if (p.endsWith('/')) return p + 'index.html';
  if (p.endsWith('/index.html')) return p.slice(0, -10);
  if (p.endsWith('.html')) return p.slice(0, -5);
  return p + '.html';
};

async function fromCache(request) {
  // Static same-origin resources are identical for module CORS and ordinary fetches.
  // Preview servers may send Vary: Origin; visited-resource backfills omit that header.
  const options = { ignoreSearch: true, ignoreVary: true };
  const url = new URL(request.url);
  const key = request.mode === 'navigate' ? navigationShell(url) || request : request;
  const current = await caches.open(CORE_CACHE);
  const hit = await current.match(key, options) || await caches.match(key, options);
  if (hit) return hit;
  return caches.match(new URL(alternatePath(url.pathname), url).href, options);
}

// 安装时不下载任何页面、图片或字体；未访问的内容不会占用网络。
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));

const cacheName = url => url.pathname.includes('/assets/fonts/') ? FONT_CACHE
  : /\/assets\/(img|icons)\//.test(url.pathname) ? IMAGE_CACHE : CORE_CACHE;

/** 首次安装前已下载的本页资源，从 HTTP 缓存补存；后续请求由 fetch 事件缓存。 */
self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_VISITED' || !Array.isArray(event.data.urls)) return;
  event.waitUntil((async () => {
    const urls = [...new Set(event.data.urls)].filter(value => {
      if (typeof value !== 'string') return false;
      try {
        const url = new URL(value);
        if (url.origin !== location.origin) return false;
        return !!navigationShell(url) || ALLOWED.has(url.href)
          || ALLOWED.has(new URL(alternatePath(url.pathname), url).href)
          || FONTS.has(url.href);
      } catch { return false; }
    });
    let next = 0;
    await Promise.all(Array.from({ length: 2 }, async () => {
      while (next < urls.length) {
        const url = new URL(urls[next++]);
        const cache = await caches.open(cacheName(url));
        if (await cache.match(navigationShell(url) || url.href)) continue;
        try {
          const response = await fetchSiteResource(url.href, { cache: 'force-cache', priority: 'low' });
          await storeResponse(cache, url, response);
        } catch { /* 网络中断时，已保存的其他资源仍可离线使用。 */ }
      }
    }));
  })());
});

// Keep one previous code generation for tabs still running that generation's lazy imports.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const previousCore = keys.filter(key => key.startsWith('wsq-core-') && key !== CORE_CACHE).slice(-1);
    const keep = [CORE_CACHE, IMAGE_CACHE, FONT_CACHE, ...previousCore];
    for (const key of keys) {
      if (key.startsWith('wsq-') && !keep.includes(key)) await caches.delete(key);
    }
    const fonts = await caches.open(FONT_CACHE);
    await Promise.all((await fonts.keys()).filter(request => !FONTS.has(request.url))
      .map(request => fonts.delete(request)));
    try {
      await self.registration.navigationPreload?.enable();
    } catch { /* 受限环境继续使用原有的导航请求。 */ }
    await self.clients.claim();
  })());
});

async function cacheFirst(event, name, searchPrevious = false) {
  const request = event.request;
  // 存储不可用或已满时，仍向页面交付在线响应。
  const cache = await caches.open(name).catch(() => undefined);
  const options = { ignoreVary: true };
  const hit = await cache?.match(request, options).catch(() => undefined);
  if (hit) return hit;
  const previous = searchPrevious && await caches.match(request, options).catch(() => undefined);
  const response = previous || await fetchSiteResource(request, undefined, event.preloadResponse);
  if (cache && response.ok && (ALLOWED.has(request.url) || FONTS.has(request.url)))
    event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  return response;
}

function networkFirst(event) {
  const request = event.request;
  return fetchSiteResource(request, undefined, event.preloadResponse).then(async res => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      event.waitUntil(caches.open(CORE_CACHE).then(cache => storeResponse(cache, new URL(request.url), copy)).catch(() => {}));
    }
    // Hashed chunks removed by a deployment may still exist in the previous visited cache.
    if (!res.ok && request.destination === 'script') return await fromCache(request) || res;
    return res;
  }).catch(async () =>
    (await fromCache(request)) || Response.error());
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin !== location.origin) {
    // 其他第三方请求不处理
  } else if (url.pathname.includes('/assets/fonts/')) {
    event.respondWith(cacheFirst(event, FONT_CACHE));
  } else if (url.pathname.includes('/assets/img/') || url.pathname.includes('/assets/icons/')) {
    event.respondWith(cacheFirst(event, IMAGE_CACHE));
  } else if (url.pathname.startsWith('/assets/bundles/') || /^\/assets\/[^/]+-[\w-]{8,}\.(?:js|css)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(event, CORE_CACHE, true));
  } else {
    event.respondWith(networkFirst(event));
  }
});
