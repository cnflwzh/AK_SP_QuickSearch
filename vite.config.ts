import { execFileSync } from 'node:child_process';
import { realpathSync, existsSync, lstatSync, copyFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Connect } from 'vite';
import vue from '@vitejs/plugin-vue';
import { generateServiceWorker } from './scripts/build-sw.mjs';
import { writeRouteEntries } from './scripts/build-route-entries.ts';
import {bundlePrefix, publishStyles} from './scripts/build-styles.ts';
import {checkHostingRules} from './scripts/sync-hosting.mjs';
import {DIFF_LATEST_PATHS} from './src/router/paths.ts';
import {CURRENT_SEASON} from './data/season.ts';
import {latestComparisonPair} from './data/comparison/index.ts';

const root = import.meta.dirname;
const dist = resolve(root, 'dist');
const edgeManifestName = 'manifest-edge.webmanifest';
let icpLink = '';

const serveLatestComparison: Connect.NextHandleFunction = (request, _response, next) => {
  const url = request.url ?? '';
  const [path = ''] = url.split('?', 1);
  if (DIFF_LATEST_PATHS.includes(path)) {
    request.url = '/diff.html' + url.slice(path.length);
  }
  next();
};

/** 桌面 Edge 使用系统标题栏。清单与原件同目录，保留已有安装的应用 ID、启动地址和图标。 */
function edgeManifest(): string {
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/manifest.webmanifest'), 'utf8'));
  manifest.id ??= manifest.start_url;
  delete manifest.display_override;
  return JSON.stringify(manifest);
}
// Vite clears outDir. Never follow a local junction/symlink outside this checkout.
if (existsSync(dist) && (lstatSync(dist).isSymbolicLink() || realpathSync(dist) !== dist)) {
  throw new Error('dist must be a real directory inside this checkout.');
}
let commit = process.env.CF_PAGES_COMMIT_SHA || process.env.BUILD_COMMIT_SHA || '';
try { commit = execFileSync('git', ['rev-parse', '--verify', 'HEAD^{commit}'], { cwd: root, encoding: 'utf8' }).trim(); } catch { /* Deployment archive may not include .git. */ }
if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(commit)) throw new Error('Cannot determine build commit.');

export default defineConfig({
  base: '/',
  plugins: [vue({ template: { compilerOptions: { whitespace: 'preserve' } } }), {
    name: 'latest-comparison-route',
    configureServer(server) {
      server.middlewares.use(serveLatestComparison);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveLatestComparison);
    },
  }, {
    name: 'edge-pwa-native-titlebar',
    configureServer(server) {
      server.middlewares.use('/' + edgeManifestName, (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(edgeManifest());
      });
    },
    generateBundle() {
      this.emitFile({type: 'asset', fileName: edgeManifestName, source: edgeManifest()});
    },
    transformIndexHtml(html) {
      // 三个入口在页面脚本启动前选择清单。移动版 Edge 使用 EdgA 或 EdgiOS 标记。
      // The critical rules precede every sheet. A single capture listener covers all
      // generated module scripts, including failures before the boot module can run.
      const critical = readFileSync(resolve(root, 'src/boot-screen.css'), 'utf8');
      const startup = `{
        const manifest=document.querySelector('link[rel="manifest"]');
        if(manifest && /\\bEdg\\//.test(navigator.userAgent)) manifest.href='/${edgeManifestName}';
        const screen=()=>document.getElementById('load-screen');
        setTimeout(()=>{if(document.body?.classList.contains('is-loading') && !screen()?.dataset.state) screen()?.setAttribute('data-state','slow')},15000);
        addEventListener('load',e=>{
          if(e.target?.matches?.('link[data-site-style][rel="preload"]')) e.target.rel='stylesheet';
        },true);
        addEventListener('error',e=>{
          if(!e.target?.matches?.('script[type="module"],link[data-site-style]')) return;
          if(e.target.matches('link')) e.target.dataset.failed='true';
          const fail=()=>screen()?.setAttribute('data-state','error');
          if(screen()) fail(); else document.addEventListener('DOMContentLoaded',fail,{once:true});
        },true);
      }`;
      // Vite discovers each entry's component CSS in its static import graph. Fetch
      // those sheets alongside the modules while the inline loading screen can paint.
      return html.replaceAll('<link rel="stylesheet" crossorigin href="/assets/bundles/',
        '<link rel="preload" as="style" data-site-style crossorigin href="/assets/bundles/')
        .replace('<!-- boot-screen -->', `<style>${critical}</style><script>${startup}</script>`);
    },
  }, {
    name: 'site-build-metadata',
    configResolved(config) {
      // 各部署独立填写备案号。直接写入静态页脚，让备案信息随页面一起送达。
      const number = config.env.VITE_ICP_NUMBER?.trim();
      const label = number?.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      icpLink = label
        ? `<a class="foot-icp" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">${label}</a>`
        : '';
    },
    generateBundle() {
      // 让发布任务验收实际部署的卡池和对比目录，避免只看提交号而漏掉仍在使用的预览。
      const {id, ruleVersion, ruleSource, patchId} = CURRENT_SEASON.meta;
      const {from, to} = latestComparisonPair();
      const latest = [from, to].map(({season, preview}) => ({
        seasonId: season.meta.id,
        ruleVersion: season.meta.ruleVersion,
        patchId: season.meta.patchId,
        preview: !!preview,
      }));
      this.emitFile({
        type: 'asset',
        fileName: 'season-version.json',
        source: JSON.stringify({
          commit, seasonId: id, ruleVersion, ruleSource, patchId, latest,
          operators: CURRENT_SEASON.operators.map(({name, avatar, tier, covenants}) => ({
            name, id: avatar, tier, covenants,
          })),
        }),
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace('<!-- site-icp -->', () => icpLink)
          .replace('<code class="build-version" data-build-version hidden></code>',
          `<code class="build-version" data-build-version title="Git commit ${commit}" aria-label="构建版本 ${commit.slice(0, 7)}">${commit.slice(0, 7)}</code>`);
      },
    },
  }, {
    name: 'site-offline-output',
    apply: 'build',
    buildStart() { checkHostingRules(); },
    writeBundle() {
      copyFileSync(resolve(root, 'LICENSE'), resolve(dist, 'LICENSE'));
      publishStyles(dist);
      if (process.env.WSQ_STATIC_ROUTES === '1') writeRouteEntries(dist);
      generateServiceWorker(dist);
    },
  }],
  build: {
    assetsDir: 'assets/bundles',
    target: 'es2022',
    rolldownOptions: {
      input: { index: resolve(root, 'index.html'), guide: resolve(root, 'guide.html'), diff: resolve(root, 'diff.html') },
      output: {
        entryFileNames: `assets/bundles/${bundlePrefix}[name]-[hash].js`,
        chunkFileNames: `assets/bundles/${bundlePrefix}[name]-[hash].js`,
        assetFileNames: `assets/bundles/${bundlePrefix}[name]-[hash][extname]`,
      },
    },
  },
});
