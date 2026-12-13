<script setup lang="ts">
import {
  TransitionGroup,
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  provide,
  ref,
  watch,
  watchEffect,
} from 'vue';
import {
  ADDITIONAL_OPERATORS,
  ALL_COVENANTS,
  BOUNTIES,
  COMBAT_ROLE_IDS,
  OPERATORS,
  EQUIPMENT,
  STRATEGIES,
  LEADERS,
  TRAINING,
  SEASON_META,
  TIER_LABELS,
} from '../../data/index.ts';
import {OWNABLE_OPERATORS} from '../lib/box/model.ts';
import {
  boxSeasonCount,
  boxStorageWriteFailed,
  initBoxStorageSync,
} from '../lib/box/store.ts';
import {aboutUnread} from '../lib/ui/initialNotice.ts';
import SiteIcon from '../lib/ui/SiteIcon.vue';
import {prefersReducedMotion} from '../lib/ui/dom.ts';
import {useComponentErrorDiagnostics} from '../lib/runtime/diagnosticErrors.ts';
import ViewportSizeBadge from '../lib/ui/ViewportSizeBadge.vue';
import {settings, visibleContentTabs} from '../lib/settings/index.ts';
import {
  state,
  setTab,
  setBuild,
  setCovenant,
  setLeader,
  quickrefActionsKey,
  type DetailKind,
  type TabId,
} from './state.ts';
import {
  loadCatalogView,
  navigationError,
  pendingPage,
  routeNotice,
  PAGE_LABELS,
} from '../router/index.ts';
import {detailFromId} from '../router/entities.ts';
import {
  enemyListLocation,
  PAGE_PATHS,
  queryText,
  rosterLocation,
} from '../router/location.ts';
import {
  closeCard,
  currentRoute,
  navigate,
  openCard,
  tabLocation,
  updateQuery,
} from '../router/navigation.ts';
import {
  flushSave,
  isRunBannedOp,
  presetOf,
  presets,
  runBans,
} from './planStore.ts';
import {
  clearRecent,
  recentItems,
  recordRecent,
  type RecentItem,
} from './recentStore.ts';
import {
  avatarSrc,
  equipIconSrc,
  leaderSrc,
  portraitSrc,
} from '../lib/ui/assets.ts';
import {lazyView} from '../lib/ui/lazyView.ts';
import CovenantIcon from './components/CovenantIcon.vue';
import PrtsPanel from './components/PrtsPanel.vue';
import {
  activeBreakpoints,
  isFloatingWindow,
  navigationLayout,
} from '../lib/ui/windowMode.ts';
import {provideWikiPanel} from './wikiPanel.ts';
import type {SearchScope} from './searchRanking.ts';
import {trackQuickrefClick} from './uiAnalytics.ts';
import SkipLink from '../lib/ui/SkipLink.vue';
import PwaInstallNotice from '../lib/ui/PwaInstallNotice.vue';
import SectionHeading from './components/SectionHeading.vue';
import RunBanner from './components/RunBanner.vue';
import {useSlidingPill} from './components/useSlidingPill.ts';
import {
  setQbarHeight,
  setSafeTopHeight,
  useRootScrollDock,
  visibleChromeHeight,
} from './components/useScrollDock.ts';

useComponentErrorDiagnostics();
const {qbarTucked, scrolledPastTop, revealScrollDock, lockDock} =
  useRootScrollDock();
// 流派编辑页本身为左右双栏工作台，打开 PRTS 时直接走新标签页，避免挤窄工作台导致编辑槽位跳变。
const wikiPanel = provideWikiPanel(
  () => currentRoute.value.name !== 'build-edit',
);
const DetailSheet = lazyView(() => import('./components/DetailSheet.vue'));
const SearchView = lazyView(() => import('./views/SearchView.vue'));
const TAB_META: Record<TabId, {label: string; count: number | ''}> = {
  // 速览：全部盟约效果平铺；盟约详情：单个盟约的成员、叠层、装备策略
  fx: {label: '速览', count: ''},
  cv: {label: '盟约详情', count: ALL_COVENANTS.length},
  op: {label: '干员', count: OPERATORS.length + ADDITIONAL_OPERATORS.length},
  bd: {label: '流派', count: ''},
  eq: {label: '装备', count: EQUIPMENT.length},
  st: {label: '策略', count: STRATEGIES.length},
  ld: {
    label: '敌人',
    count: LEADERS.length + BOUNTIES.length + TRAINING.length,
  },
  nu: {label: '小工具', count: ''},
  se: {label: '设置', count: ''},
};
const tabs = computed(() => {
  const ordered: TabId[] = [...visibleContentTabs()];
  if (!isFloatingWindow.value) ordered.push('se');
  return ordered.map((id) => ({
    id,
    label: TAB_META[id].label,
    count: settings.showTabCounts
      ? id === 'bd'
        ? presets.value.length
        : TAB_META[id].count
      : ('' as const),
  }));
});
const windowRestricted = computed(
  () => isFloatingWindow.value && !!currentRoute.value.meta.regularWindowTitle,
);
const showingRouteStatus = computed(
  () => windowRestricted.value || currentRoute.value.name === 'not-found',
);
const renderedQuery = computed(() =>
  showingRouteStatus.value ? '' : queryText(currentRoute.value.query, 'q'),
);
// 从搜索链接进入时延后挂载背景页。已经展示过的页面保留筛选、草稿和本局状态。
const mountBackground = ref(!renderedQuery.value);
const query = ref(renderedQuery.value);
const searchScope = ref<SearchScope>('');
watch(renderedQuery, () => {
  searchScope.value = '';
});
const composing = ref(false);
const searchFocused = ref(false);
const hideBannedSearchOperators = ref(false);
watch(
  () => runBans.value.length,
  (count) => {
    if (count === 0) hideBannedSearchOperators.value = false;
  },
);
const searching = computed(() => !!query.value.trim());
const showRecentTray = computed(
  () => !showingRouteStatus.value && searchFocused.value && !searching.value,
);
const commonSearchTerms = [
  'antistealth',
  'antiair',
  'heal',
  'control',
  'truedmg',
  'penetration',
]
  .map((id) => COMBAT_ROLE_IDS[id])
  .filter(Boolean);
const exampleRole = COMBAT_ROLE_IDS.heal ?? commonSearchTerms[0];
const exampleOperator =
  OPERATORS.find((op) => op.tier === 4 && op.roles?.includes(exampleRole)) ??
  OPERATORS.find((op) => op.roles?.includes(exampleRole));
const exampleTier = exampleOperator && TIER_LABELS[exampleOperator.tier];
const exampleSearchTerm = exampleTier ? `${exampleTier}阶 ${exampleRole}` : '';
const searchSuggestions = exampleSearchTerm
  ? [...commonSearchTerms, exampleSearchTerm]
  : commonSearchTerms;
const RECENT_KIND_LABEL: Readonly<Record<RecentItem['kind'], string>> = {
  op: '干员',
  eq: '装备',
  st: '策略',
  cv: '盟约',
  ld: 'Boss',
};
function recentThumb(item: RecentItem): string {
  if (item.kind === 'op') return avatarSrc(item.name);
  if (item.kind === 'eq') return equipIconSrc(item.name);
  if (item.kind === 'st') return portraitSrc(item.name);
  if (item.kind === 'ld') return leaderSrc(item.name);
  return '';
}
function onSearchFocusOut(event: FocusEvent): void {
  const nextFocus = event.relatedTarget;
  if (!(
    nextFocus instanceof Element && nextFocus.closest('#sbox, #recent-tray')
  )) {
    searchFocused.value = false;
  }
}
function clearSearchHistory(): void {
  searchInput.value?.focus();
  clearRecent();
}
function openRecent(item: RecentItem): void {
  searchFocused.value = false;
  if (document.activeElement === searchInput.value) searchInput.value?.blur();
  if (item.kind === 'cv') {
    void openCovenant(item.name);
    return;
  }
  if (item.kind === 'ld') {
    void openLeader(item.name);
    return;
  }
  openDetail(item.kind, item.name);
}
const safeTopCapEl = ref<HTMLElement | null>(null);
const headerEl = ref<HTMLElement | null>(null);
const headerOutOfView = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);
const searchBar = ref<HTMLDivElement | null>(null);
const navigationWidth = ref(
  typeof window !== 'undefined' ? window.innerWidth : 1024,
);
const view = ref<HTMLElement | null>(null);
const tabBar = ref<HTMLElement | null>(null);
const tabsMoreLeft = ref(false);
const tabsMoreRight = ref(false);
/** 点 Tab 和左右滑动共用：按目标 Tab 的方向滑入新页面，奇偶交替确保同向连点也能重播动画。 */
const slide = ref<'' | 'l1' | 'l2' | 'r1' | 'r2'>('');
let slideParity: 1 | 2 = 1;
let tabScrollFrame = 0;
let navigationResizeObserver: ResizeObserver | undefined;
let headerObserver: IntersectionObserver | undefined;

const barSearchMode = computed<'split' | 'inline' | 'takeover'>(() => {
  if (navigationLayout.value.search === 'takeover') return 'takeover';
  if (navigationLayout.value.search === 'inline') return 'inline';
  if (navigationWidth.value <= activeBreakpoints.value.searchTakeoverWidth) {
    return 'takeover';
  }
  if (navigationWidth.value <= 860) return 'inline';
  return 'split';
});

const showDockedBoxLink = computed(
  () =>
    !isFloatingWindow.value &&
    barSearchMode.value === 'split' &&
    navigationWidth.value >= 980 &&
    (!settings.showHeader ||
      !navigationLayout.value.showHeader ||
      headerOutOfView.value),
);

const tabLayoutSignature = computed(
  () =>
    `${settings.showTabCounts ? 1 : 0}:${barSearchMode.value}:` +
    tabs.value.map((t) => `${t.id}|${t.label}|${t.count}`).join(','),
);
const pendingTab = computed(() => pendingPage.value?.meta.tab);
const loadingOperators = computed(() => pendingTab.value === 'op');
const activeTab = computed(
  () => pendingTab.value ?? currentRoute.value.meta.tab,
);
let skeletonShownAt = 0;
function markSkeletonShown(): void {
  skeletonShownAt = performance.now();
}
function fadeOperatorSkeleton(element: Element, done: () => void): void {
  // 缓存命中时直接交付卡片，避免只为播放离场动画而让一闪而过的骨架停留。
  if (
    activeTab.value !== 'op' ||
    performance.now() - skeletonShownAt < 80 ||
    prefersReducedMotion() ||
    !element.animate
  ) {
    done();
    return;
  }
  const fade = element.animate([{opacity: 1}, {opacity: 0}], {
    duration: 150,
    easing: 'ease-out',
    fill: 'forwards',
  });
  fade.onfinish = fade.oncancel = () => done();
}
function preloadTab(tab: TabId): void {
  if (tab === 'op' || tab === 'eq' || tab === 'st') {
    void loadCatalogView().catch(() => {});
  }
}
const {pill: tabPill, animated: tabPillAnimated} = useSlidingPill({
  trackRef: tabBar,
  activeSelector: 'a.on',
  activeSource: activeTab,
  layoutSource: tabLayoutSignature,
});
// 以 100px 为基准，把位置和宽度写入同一个 transform；背景和下划线随同一层移动。
const tabPillStyle = computed(() => ({
  height: `${tabPill.height}px`,
  transform: `translate3d(${tabPill.left}px, ${tabPill.top}px, 0) scaleX(${tabPill.width / 100})`,
}));
const detail = computed(() =>
  showingRouteStatus.value
    ? null
    : (detailFromId(queryText(currentRoute.value.query, 'card')) ?? null),
);
let releaseDockLock: (() => void) | undefined;
watchEffect(() => {
  const shouldLock = searching.value || searchFocused.value || !!detail.value;
  if (shouldLock && !releaseDockLock) {
    releaseDockLock = lockDock();
  } else if (!shouldLock && releaseDockLock) {
    releaseDockLock();
    releaseDockLock = undefined;
  }
});
watch(
  () => currentRoute.value.path,
  () => {
    revealScrollDock();
  },
);
// 首次打开详情才加载弹层；之后保留实例，让原生 dialog 关闭时还原焦点。
const mountDetail = ref(!!detail.value);
watch(detail, (next, prev) => {
  if (next) mountDetail.value = true;
  if (next && (next.kind !== prev?.kind || next.name !== prev?.name)) {
    recordRecent(next.kind, next.name);
  }
});
let searchTimer: ReturnType<typeof setTimeout> | undefined;
const scrollBehavior = (): ScrollBehavior =>
  prefersReducedMotion() ? 'instant' : 'smooth';
const topOf = (element: Element): number =>
  element.getBoundingClientRect().top +
  window.scrollY -
  visibleChromeHeight.value;
watch([currentRoute, renderedQuery], ([route], [previous]) => {
  clearTimeout(searchTimer);
  query.value = renderedQuery.value;
  if (!renderedQuery.value || route.path !== previous.path)
    mountBackground.value = !renderedQuery.value;
});
watchEffect(() => {
  if (navigationError.value) {
    document.title = '页面加载失败 · 卫戍速查';
    return;
  }
  const tab = currentRoute.value.meta.tab;
  const entity =
    detail.value?.name ||
    (tab === 'cv'
      ? state.covenant
      : tab === 'ld'
        ? state.leader
        : tab === 'bd'
          ? presetOf(state.build)?.plan.name
          : '');
  const pageLabel =
    currentRoute.value.meta.regularWindowTitle ??
    (tab ? PAGE_LABELS[tab] : '页面未找到');
  document.title = [entity, pageLabel, '卫戍速查'].filter(Boolean).join(' · ');
});
// 在提示页发起的搜索走速览，后退仍能回到原来的 Box 导入链接或设置页。
function writeSearchQuery(value: string): Promise<void> {
  if (showingRouteStatus.value) {
    return value
      ? navigate({path: PAGE_PATHS.fx, query: {q: value}})
      : Promise.resolve();
  }
  return updateQuery({q: value || null}, !!renderedQuery.value);
}
function clearSearch(): void {
  clearTimeout(searchTimer);
  query.value = '';
  if (!showingRouteStatus.value) void updateQuery({q: null}, true);
}
function applySearchSuggestion(term: string): void {
  clearTimeout(searchTimer);
  slide.value = '';
  query.value = term;
  // 触屏点选收起软键盘，键盘激活胶囊时将焦点还给搜索框。
  if (document.activeElement === searchInput.value) searchInput.value?.blur();
  else searchInput.value?.focus({preventScroll: true});
  searchFocused.value = false;
  void writeSearchQuery(term);
}
function search(event: Event): void {
  query.value = (event.target as HTMLInputElement).value;
  clearTimeout(searchTimer);
  if (composing.value || (event instanceof InputEvent && event.isComposing))
    return;
  searchTimer = setTimeout(() => {
    slide.value = '';
    void writeSearchQuery(query.value.trim());
  }, 120);
}
function compositionEnd(event: CompositionEvent): void {
  composing.value = false;
  search(event);
}
async function show(tab: TabId): Promise<void> {
  clearTimeout(searchTimer);
  await setTab(tab);
}
function updateTabOverflow(): void {
  const bar = tabBar.value;
  if (!bar || bar.scrollWidth <= bar.clientWidth + 2) {
    tabsMoreLeft.value = false;
    tabsMoreRight.value = false;
    return;
  }
  tabsMoreLeft.value = bar.scrollLeft > 2;
  tabsMoreRight.value = bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2;
}
/** Wait for the new view to paint before measuring; a nextTick read forces its entire layout. */
function scheduleTabScroll(): void {
  cancelAnimationFrame(tabScrollFrame);
  tabScrollFrame = requestAnimationFrame(() => {
    tabScrollFrame = requestAnimationFrame(() => {
      tabScrollFrame = 0;
      const bar = tabBar.value;
      if (!bar) return;
      updateTabOverflow();
      if (bar.scrollWidth <= bar.clientWidth) return;
      const active = bar.querySelector<HTMLElement>('a.on');
      if (!active) return;
      const bounds = bar.getBoundingClientRect(),
        activeBounds = active.getBoundingClientRect();
      const rawTarget =
        bar.scrollLeft +
        activeBounds.left -
        bounds.left -
        (bar.clientWidth - activeBounds.width) / 2;
      const maxLeft = Math.max(0, bar.scrollWidth - bar.clientWidth);
      const targetLeft = Math.max(0, Math.min(maxLeft, rawTarget));
      if (Math.abs(bar.scrollLeft - targetLeft) <= 1) return;
      bar.scrollTo({
        left: targetLeft,
        behavior: scrollBehavior(),
      });
    });
  });
}
watch(
  () => state.tab,
  (tab, previous) => {
    // 长图鉴已用导航滑块和骨架反馈，直接呈现可用卡片，避免整页叠加淡入。
    if (tab === 'op' || tab === 'eq' || tab === 'st') {
      slide.value = '';
      return;
    }
    const order = tabs.value.map((item) => item.id);
    const nextIndex = order.indexOf(tab);
    const prevIndex = order.indexOf(previous);
    slideParity = slideParity === 1 ? 2 : 1;
    const dir =
      nextIndex >= 0 && prevIndex >= 0 && nextIndex < prevIndex ? 'r' : 'l';
    slide.value = `${dir}${slideParity}`;
  },
);
watch(
  [() => state.tab, tabs, () => settings.showTabCounts],
  scheduleTabScroll,
  {flush: 'post'},
);
watch(() => wikiPanel.isOpen.value, scheduleTabScroll, {flush: 'post'});
watch(
  () => settings.showWikiLinks,
  (enabled) => {
    if (!enabled && wikiPanel.operatorName.value) wikiPanel.close();
  },
);
async function reloadPage(): Promise<void> {
  flushSave(true);
  location.assign(
    navigationError.value?.destination ?? currentRoute.value.fullPath,
  );
}
function retryNavigation(): void {
  const destination = navigationError.value?.destination;
  if (destination) void navigate(destination);
}
function flashOperator(name: string): boolean {
  const targets = [
    ...document.querySelectorAll<HTMLElement>(
      '#view .tile[data-op], #view .sr[data-op]',
    ),
  ].filter((element) => element.dataset.op === name);
  if (!targets.length) return false;
  const first = targets[0],
    bounds = first.getBoundingClientRect();
  if (
    bounds.top < (searchBar.value?.offsetHeight ?? 0) ||
    bounds.bottom > window.innerHeight
  )
    first.scrollIntoView({block: 'center', behavior: scrollBehavior()});
  for (const target of targets) target.classList.remove('flash');
  void first.offsetWidth; // 合并布局读取，避免每个匹配项都强制重排。
  for (const target of targets) target.classList.add('flash');
  return true;
}
function openDetail(kind: DetailKind, name: string): void {
  void openCard(kind, name);
}
function closeDetail(): void {
  closeCard();
}
async function openCovenant(name: string): Promise<void> {
  const fromOperator = detail.value?.kind === 'op' ? detail.value.name : '';
  recordRecent('cv', name);
  await setCovenant(name);
  await nextTick();
  if (fromOperator) flashOperator(fromOperator);
}
async function openBuild(name: string): Promise<void> {
  await setBuild(name);
}
async function openLeader(name: string): Promise<void> {
  if (name) recordRecent('ld', name);
  await setLeader(name);
}
async function openBounty(name: string): Promise<void> {
  state.focusBounty = name;
  await navigate(enemyListLocation('bounty'));
}
async function openTraining(name: string): Promise<void> {
  state.focusTraining = name;
  await navigate(enemyListLocation('normal'));
}
async function pickCovenant(name: string): Promise<void> {
  recordRecent('cv', name);
  await setCovenant(name);
  await nextTick();
  const element = view.value?.querySelector('.cvd');
  // 分栏时宽屏也可能显示折叠选择器，按控件是否可见决定滚动。
  const pickerToggle = view.value?.querySelector<HTMLElement>('.cvtg');
  if (pickerToggle?.getClientRects().length && element)
    window.scrollTo({top: topOf(element) - 6, behavior: scrollBehavior()});
}
provide(quickrefActionsKey, {
  openDetail,
  closeDetail,
  openCovenant,
  openBuild,
  openLeader,
  openBounty,
  openTraining,
  pickCovenant,
});
/** ✕：桌面分栏保留焦点方便重输；紧凑伸缩模式下直接清空并收起回到栏目。 */
function clearAndFocus(): void {
  const compact = barSearchMode.value !== 'split';
  if (query.value && !compact) {
    clearSearch();
    searchInput.value?.focus();
    return;
  }
  clearSearch();
  searchFocused.value = false;
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}

function onSearchBoxClick(): void {
  revealScrollDock();
  searchFocused.value = true;
  if (document.activeElement !== searchInput.value) {
    searchInput.value?.focus();
  }
}

/* ---------- 左右滑动切换大 Tab ----------
 * 只认又快又明显的横向滑动；起点落在输入控件、地图或任何能横向滚动的区域里时不触发，
 * 所以页内的分段按钮、滑条、横向列表照常使用。 */
let swipeStart: {x: number; y: number; at: number} | null = null;
function swipeBlocked(target: EventTarget | null): boolean {
  for (
    let el = target instanceof Element ? target : null;
    el && el !== view.value;
    el = el.parentElement
  ) {
    if (
      el.matches(
        'input, textarea, select, [contenteditable], [role=slider], dialog, svg.lwm, [data-noswipe]',
      )
    )
      return true;
    if (
      el.scrollWidth > el.clientWidth + 1 &&
      /auto|scroll/.test(getComputedStyle(el).overflowX)
    )
      return true;
  }
  return false;
}
function touchStart(event: TouchEvent): void {
  swipeStart = null;
  if (
    !settings.enableSwipeTabs ||
    event.touches.length !== 1 ||
    renderedQuery.value ||
    detail.value ||
    swipeBlocked(event.target)
  )
    return;
  swipeStart = {
    x: event.touches[0].clientX,
    y: event.touches[0].clientY,
    at: event.timeStamp,
  };
}
function touchCancel(): void {
  swipeStart = null;
}
function touchEnd(event: TouchEvent): void {
  const start = swipeStart;
  swipeStart = null;
  if (
    !start ||
    !currentRoute.value.meta.tab ||
    event.changedTouches.length !== 1
  )
    return;
  const dx = event.changedTouches[0].clientX - start.x,
    dy = event.changedTouches[0].clientY - start.y;
  if (
    Math.abs(dx) < 64 ||
    Math.abs(dx) < Math.abs(dy) * 2 ||
    event.timeStamp - start.at > 700
  )
    return;
  const tabList = tabs.value;
  const next =
    tabList[
      tabList.findIndex((tab) => tab.id === state.tab) + (dx < 0 ? 1 : -1)
    ];
  if (next) void show(next.id);
}
function keydown(event: KeyboardEvent): void {
  // 规划器包含方案名、搜索框和长说明，输入时让 / 保留为普通字符。
  const target = event.target;
  if (
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (target instanceof Element && target.closest('dialog[open]'))
  )
    return;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select')) &&
    target !== searchInput.value
  )
    return;
  if (
    event.key === '/' &&
    document.activeElement !== searchInput.value &&
    !detail.value
  ) {
    event.preventDefault();
    revealScrollDock();
    searchFocused.value = true;
    searchInput.value?.focus();
    searchInput.value?.select();
  } else if (
    event.key === 'Escape' &&
    target instanceof Element &&
    target.closest('#recent-tray')
  ) {
    searchInput.value?.focus();
    searchFocused.value = false;
  } else if (
    event.key === 'Escape' &&
    document.activeElement === searchInput.value
  ) {
    if (query.value) {
      clearSearch();
    } else {
      searchFocused.value = false;
      searchInput.value?.blur();
    }
  }
}
function outsidePicker(event: MouseEvent): void {
  if (
    state.pickerOpen &&
    event.target instanceof Element &&
    !event.target.closest('#cvside')
  )
    state.pickerOpen = false;
}
async function onSearchEnter(event: KeyboardEvent): Promise<void> {
  const submittedQuery = query.value.trim();
  if (composing.value || event.isComposing || !submittedQuery) return;
  event.preventDefault();
  clearTimeout(searchTimer);
  // Enter 可能早于输入防抖完成。先保留结果页，所有跳转都能通过后退回到同一次搜索。
  const submittedPath = showingRouteStatus.value
    ? PAGE_PATHS.fx
    : currentRoute.value.path;
  if (renderedQuery.value !== submittedQuery) {
    await writeSearchQuery(submittedQuery);
  }
  if (
    currentRoute.value.path !== submittedPath ||
    renderedQuery.value !== submittedQuery ||
    query.value.trim() !== submittedQuery
  )
    return;

  const submittedRoute = currentRoute.value;
  const ranking = await import('./searchRanking.ts').catch(() => undefined);
  if (
    composing.value ||
    currentRoute.value !== submittedRoute ||
    query.value.trim() !== submittedQuery
  )
    return;
  if (!ranking) {
    routeNotice.value = '搜索暂时无法加载，请检查网络后重试。';
    return;
  }
  const hit = ranking.topSearchTarget(
    submittedQuery,
    presets.value,
    hideBannedSearchOperators.value
      ? {isBanned: isRunBannedOp, hideBanned: true}
      : undefined,
    searchScope.value,
  );
  if (!hit) return;
  if (hit.kind === 'op' || hit.kind === 'eq' || hit.kind === 'st')
    openDetail(hit.kind, hit.id);
  else if (hit.kind === 'roster') void navigate(rosterLocation(hit.id));
  else if (hit.kind === 'cv') void openCovenant(hit.id);
  else if (hit.kind === 'bd') void openBuild(hit.id);
  else if (hit.kind === 'bounty') void openBounty(hit.id);
  else if (hit.kind === 'training') void openTraining(hit.id);
  else void openLeader(hit.id);
}
// 详情和编辑面板可能挂在 body 下，通过冒泡统一拦截图片的原生拖动。
let imageDragGuard: AbortController | undefined;
function preventImageDrag(event: DragEvent): void {
  if (!(event.target instanceof HTMLImageElement)) return;
  event.preventDefault();
  // Chrome 取消图片拖动后仍可能在松手时触发卡片链接，仅忽略这一次点击。
  imageDragGuard?.abort();
  const guard = new AbortController();
  imageDragGuard = guard;
  const options = {capture: true, once: true, signal: guard.signal};
  document.addEventListener('pointerdown', () => guard.abort(), options);
  document.addEventListener(
    'click',
    (click) => {
      if (click.detail > 0) {
        click.preventDefault();
        click.stopPropagation();
      }
      guard.abort();
    },
    options,
  );
}

onMounted(() => {
  initBoxStorageSync();
  scheduleTabScroll();
  if (typeof ResizeObserver !== 'undefined') {
    navigationResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === searchBar.value) {
          navigationWidth.value = entry.contentRect.width;
          // 吸顶工具栏和文档滚动区域共用顶栏实测高度，避免键盘焦点被遮住。
          const height =
            entry.borderBoxSize?.[0]?.blockSize ?? searchBar.value.offsetHeight;
          setQbarHeight(height);
        } else if (entry.target === safeTopCapEl.value) {
          const height =
            entry.borderBoxSize?.[0]?.blockSize ??
            safeTopCapEl.value.offsetHeight;
          setSafeTopHeight(height);
        } else if (entry.target === tabBar.value) {
          updateTabOverflow();
          scheduleTabScroll();
        }
      }
    });
    if (safeTopCapEl.value)
      navigationResizeObserver.observe(safeTopCapEl.value, {box: 'border-box'});
    if (searchBar.value)
      navigationResizeObserver.observe(searchBar.value, {box: 'border-box'});
    if (tabBar.value) navigationResizeObserver.observe(tabBar.value);
  }
  if (typeof IntersectionObserver !== 'undefined') {
    headerObserver = new IntersectionObserver(
      (entries) => {
        headerOutOfView.value = !(entries[0]?.isIntersecting ?? false);
      },
      {threshold: 0},
    );
    watch(
      headerEl,
      (el, prev) => {
        if (prev) headerObserver?.unobserve(prev);
        if (el) headerObserver?.observe(el);
        else headerOutOfView.value = true;
      },
      {immediate: true},
    );
  }
  document.addEventListener('keydown', keydown);
  document.addEventListener('click', outsidePicker);
  document.addEventListener('dragstart', preventImageDrag);
});
onUnmounted(() => {
  cancelAnimationFrame(tabScrollFrame);
  clearTimeout(searchTimer);
  releaseDockLock?.();
  releaseDockLock = undefined;
  navigationResizeObserver?.disconnect();
  headerObserver?.disconnect();
  setSafeTopHeight(0);
  document.documentElement.style.removeProperty('--qbar-height');
  document.removeEventListener('keydown', keydown);
  document.removeEventListener('click', outsidePicker);
  document.removeEventListener('dragstart', preventImageDrag);
  imageDragGuard?.abort();
});
</script>
<template>
  <div
    :class="['quickref-layout', {'wiki-open': wikiPanel.isOpen.value}]"
    @click.capture="trackQuickrefClick"
    @auxclick.capture="trackQuickrefClick">
    <ViewportSizeBadge v-if="settings.developerMode" />
    <div class="quickref-content" :inert="wikiPanel.isOpen.value && !!detail">
      <SkipLink target-id="view" sticky-header="#qbar" />
      <div ref="safeTopCapEl" class="top-safe-cap" aria-hidden="true" />
      <RunBanner
        v-if="!showingRouteStatus"
        :focus="
          currentRoute.meta.tab === 'cv' && !renderedQuery
            ? state.covenant
            : undefined
        " />
      <header
        v-if="settings.showHeader && navigationLayout.showHeader"
        ref="headerEl"
        class="qhead-band site-band">
        <div class="wrap qhead">
          <h1>
            <img
              class="site-shield"
              src="/assets/icons/favicon.svg"
              width="38"
              height="38"
              alt="" />
            卫戍速查
            <small>{{ SEASON_META.title }}</small>
          </h1>
          <div class="qhead-actions">
            <RouterLink
              v-if="!isFloatingWindow"
              to="/box"
              :class="[
                'box-mini',
                {
                  on: currentRoute.name === 'box',
                  filled: boxSeasonCount > 0,
                },
              ]"
              :aria-current="currentRoute.name === 'box' ? 'page' : undefined"
              title="管理个人干员练度与自持加成 Box">
              <SiteIcon name="eq" />
              <template v-if="boxSeasonCount">
                我的 Box
                <b>{{ boxSeasonCount }}/{{ OWNABLE_OPERATORS.length }}</b>
              </template>
              <template v-else>导入 Box</template>
            </RouterLink>
            <template
              v-if="
                navigationLayout.showGuide &&
                (!wikiPanel.isOpen.value ||
                  navigationWidth > activeBreakpoints.wideGuideWidth)
              ">
              <a class="guide-mini" href="/guide.html">
                <SiteIcon name="guide" />
                图解教程
              </a>
              <a class="guide-mini diff-mini" href="/diff.html">
                <SiteIcon name="diff" />
                更新对比
              </a>
            </template>
            <button
              type="button"
              class="guide-mini help-mini"
              data-about
              :class="{unread: aboutUnread}"
              :aria-label="
                aboutUnread
                  ? '使用说明与更新记录，有未读内容'
                  : '使用说明与更新记录'
              "
              aria-haspopup="dialog"
              title="使用说明、更新记录与来源">
              <SiteIcon name="help" />
              <span>使用说明</span>
            </button>
          </div>
        </div>
      </header>
      <div
        id="qbar"
        ref="searchBar"
        :data-search-layout="barSearchMode"
        :class="[
          'qbar',
          {
            searching,
            'is-scrolled': scrolledPastTop,
            'is-tucked': qbarTucked,
            'is-search-open': searchFocused || searching,
          },
        ]"
        @focusout="onSearchFocusOut">
        <div class="wrap qbar-row">
          <div
            :class="[
              'tabs-wrap',
              {'more-l': tabsMoreLeft, 'more-r': tabsMoreRight},
            ]">
            <nav
              id="tabs"
              ref="tabBar"
              class="tabs"
              aria-label="速查栏目"
              @scroll.passive="updateTabOverflow">
              <span
                v-if="tabPill.visible"
                :class="[
                  'tabs-pill',
                  {animated: tabPillAnimated, muted: searching},
                ]"
                aria-hidden="true"
                :style="tabPillStyle" />
              <!-- 仅设置页可调整导航顺序，普通切页无需测量每个链接的移动动画。 -->
              <component
                :is="currentRoute.meta.tab === 'se' ? TransitionGroup : 'div'"
                class="tabs-items"
                v-bind="
                  currentRoute.meta.tab === 'se'
                    ? {tag: 'div', css: false, name: 'top-tab-sort'}
                    : {}
                ">
                <RouterLink
                  v-for="tab in tabs"
                  :key="tab.id"
                  :to="tabLocation(tab.id)"
                  :data-tab="tab.id"
                  @pointerenter="preloadTab(tab.id)"
                  @focus="preloadTab(tab.id)"
                  :data-analytics-action="tab.label"
                  data-analytics-group="主导航"
                  :class="{
                    on: activeTab === tab.id,
                    'is-pill-fallback':
                      activeTab === tab.id && !tabPill.visible,
                  }"
                  :aria-current="
                    currentRoute.meta.tab === tab.id ? 'page' : undefined
                  ">
                  <SiteIcon :name="tab.id" />
                  {{ tab.label }}
                  <i v-if="tab.count">{{ tab.count }}</i>
                </RouterLink>
              </component>
            </nav>
          </div>
          <Transition name="qbar-chip">
            <RouterLink
              v-if="showDockedBoxLink"
              to="/box"
              :class="[
                'qbar-box-chip',
                {
                  on: currentRoute.name === 'box',
                  filled: boxSeasonCount > 0,
                },
              ]"
              :aria-current="currentRoute.name === 'box' ? 'page' : undefined"
              title="管理个人干员练度与自持加成 Box">
              <span>Box</span>
              <b v-if="boxSeasonCount">{{ boxSeasonCount }}</b>
            </RouterLink>
          </Transition>
          <div class="search-anchor">
            <label
              id="sbox"
              :class="['search', {has: searching}]"
              @click="onSearchBoxClick">
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
                fill="none"
                stroke-width="2"
                stroke-linecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <span
                v-if="barSearchMode !== 'split' && !searchFocused && !searching"
                class="search-trigger-label"
                aria-hidden="true">
                速查
              </span>
              <input
                id="q"
                ref="searchInput"
                type="search"
                :value="query"
                placeholder="搜干员、装备、盟约或拼音"
                title="干员 / 装备 / 策略 / 盟约 / 敌人 / 机制，支持拼音（Enter 直开首项）"
                autocomplete="off"
                aria-label="搜索"
                :aria-controls="showRecentTray ? 'recent-tray' : undefined"
                @focus="searchFocused = true"
                @click="searchFocused = true"
                @input="search"
                @keydown.enter="onSearchEnter"
                @compositionstart="composing = true"
                @compositionend="compositionEnd" />
              <kbd>/</kbd>
              <button
                id="qx"
                type="button"
                class="x"
                aria-label="清空或收起搜索"
                @click.stop.prevent="clearAndFocus">
                ✕
              </button>
            </label>
            <Transition name="recent-pop">
              <div
                v-if="showRecentTray"
                id="recent-tray"
                class="recent-tray"
                data-noswipe
                role="region"
                aria-label="搜索快捷入口">
                <section v-if="recentItems.length" class="search-tray-section">
                  <SectionHeading
                    title="最近查看"
                    :count="recentItems.length"
                    variant="plain"
                    :level="2">
                    <template #extra>
                      <button
                        type="button"
                        class="recent-clear"
                        aria-label="清空最近查看"
                        @mousedown.prevent
                        @click="clearSearchHistory">
                        清空
                      </button>
                    </template>
                  </SectionHeading>
                  <div class="recent-list">
                    <button
                      v-for="item in recentItems"
                      :key="`${item.kind}:${item.name}`"
                      type="button"
                      class="recent-chip"
                      :title="`${RECENT_KIND_LABEL[item.kind]} · ${item.name}`"
                      @mousedown.prevent
                      @click="openRecent(item)">
                      <CovenantIcon
                        v-if="item.kind === 'cv'"
                        :name="item.name" />
                      <img
                        v-else-if="recentThumb(item)"
                        :src="recentThumb(item)"
                        alt=""
                        width="22"
                        height="22"
                        decoding="async" />
                      <span class="recent-name">{{ item.name }}</span>
                      <em class="recent-kind">
                        {{ RECENT_KIND_LABEL[item.kind] }}
                      </em>
                    </button>
                  </div>
                </section>
                <section class="search-tray-section">
                  <SectionHeading title="常用速查" variant="plain" :level="2" />
                  <p class="search-tray-hint">
                    支持汉字、拼音首字母与空格组合（Enter 直开首项
                    <template v-if="exampleSearchTerm">
                      ，如 {{ exampleSearchTerm }}
                    </template>
                    ）
                  </p>
                  <div class="search-tray-chips">
                    <button
                      v-for="term in searchSuggestions"
                      :key="term"
                      type="button"
                      class="recent-chip search-suggestion"
                      @mousedown.prevent
                      @click="applySearchSuggestion(term)">
                      {{ term }}
                    </button>
                  </div>
                </section>
              </div>
            </Transition>
          </div>
        </div>
      </div>
      <main
        id="view"
        ref="view"
        class="wrap"
        tabindex="-1"
        aria-label="速查内容"
        @touchstart.passive="touchStart"
        @touchend.passive="touchEnd"
        @touchcancel.passive="touchCancel">
        <div v-if="navigationError" class="route-message" role="alert">
          <span>页面加载失败，请检查网络后重试。</span>
          <button type="button" @click="retryNavigation">重试</button>
          <button type="button" @click="reloadPage">刷新页面</button>
        </div>
        <div v-if="boxStorageWriteFailed" class="route-message" role="alert">
          练度仅保存在当前页面。请在关闭前通过练度箱的「跨端同步」或设置备份保留记录。
        </div>
        <div v-if="routeNotice" class="route-message" role="status">
          {{ routeNotice }}
          <button type="button" @click="routeNotice = ''">关闭</button>
        </div>
        <PwaInstallNotice
          v-if="!showingRouteStatus && !renderedQuery"
          :in-settings="currentRoute.meta.tab === 'se'" />
        <div
          class="route-stage"
          :class="{
            'route-pending': loadingOperators,
            'showing-operators': activeTab === 'op',
          }">
          <Transition
            :css="false"
            @before-enter="markSkeletonShown"
            @leave="fadeOperatorSkeleton">
            <div v-if="loadingOperators" class="route-skeleton" role="status">
              <span class="sr-only">正在加载干员</span>
              <div class="skeleton-toolbar" aria-hidden="true" />
              <div class="skeleton-grid" aria-hidden="true">
                <div v-for="n in 6" :key="n" class="skeleton-card">
                  <i />
                  <i />
                </div>
              </div>
            </div>
          </Transition>
          <div
            class="pane"
            :aria-busy="!!pendingTab"
            :inert="loadingOperators"
            :data-key="renderedQuery ? 'search' : state.tab"
            :data-slide="slide || undefined"
            @animationend.self="slide = ''">
            <SearchView
              v-if="renderedQuery"
              v-model:hide-banned="hideBannedSearchOperators"
              v-model:scope="searchScope"
              @clear="clearAndFocus"
              :query="renderedQuery" />
            <div v-if="mountBackground" v-show="!renderedQuery">
              <RouterView v-slot="{Component}">
                <component :is="Component" />
              </RouterView>
            </div>
          </div>
        </div>
      </main>
    </div>
    <PrtsPanel
      v-if="wikiPanel.isOpen.value"
      :operator-name="wikiPanel.operatorName.value"
      :section="wikiPanel.section.value"
      :section-seq="wikiPanel.sectionSeq.value"
      @close="wikiPanel.close()" />
    <DetailSheet
      v-if="mountDetail"
      :selection="detail"
      :split-view="wikiPanel.isOpen.value" />
  </div>
</template>

<style scoped>
.quickref-layout {
  --wiki-panel-width: min(50vw, 880px);
  display: contents;
}
.quickref-content {
  display: contents;
}
.wiki-open .quickref-content {
  display: block;
  container: quickref-column / inline-size;
  min-width: 0;
  margin-right: var(--wiki-panel-width);
}
.wiki-open .qhead {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  padding-top: 6px;
  padding-bottom: 5px;
}
.wiki-open .qhead h1 {
  font-size: 23px;
  white-space: nowrap;
}
.wiki-open .qhead h1 small {
  display: none;
}
/* 折叠屏展开后，半屏宽度仍接近手机；页头和导航也按该列宽度收紧。 */
@container quickref-column (max-width: 520px) {
  .wiki-open .qhead {
    gap: 6px;
  }
  .wiki-open .qhead h1 {
    font-size: 21px;
  }
  .wiki-open .tabs a i {
    display: none;
  }
  .wiki-open .tabs a {
    padding: 7px 9px 8px;
    font-size: 13.5px;
  }
}
/* footer 位于 Vue 挂载点外，与左侧速查保持同宽。 */
:global(body:has(.wiki-open) > footer) {
  max-width: none;
  margin-left: 0;
  margin-right: min(50vw, 880px);
}
.qbar-box-chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--line2);
  background: var(--surface);
  color: var(--ink2);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.16s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.qbar-box-chip:active {
  transform: scale(0.96);
  transition-duration: 0.06s;
}
.qbar-box-chip.filled {
  color: var(--ink);
}
.qbar-box-chip b {
  font-family: var(--fn);
  font-size: 12.5px;
  color: var(--accent);
}
.qbar-box-chip:hover {
  border-color: var(--accent);
  color: var(--ink);
}
.qbar-box-chip.on {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}
.qbar-box-chip.on b {
  color: var(--accent-ink);
}
.qbar-chip-enter-active,
.qbar-chip-leave-active {
  transition:
    opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
}
.qbar-chip-enter-from,
.qbar-chip-leave-to {
  opacity: 0;
  transform: scale(0.92);
}
.search-anchor {
  position: relative;
  min-width: 0;
}
.search-trigger-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink2);
  white-space: nowrap;
}
@media (max-width: 420px) {
  .search-trigger-label {
    display: none;
  }
}
.recent-tray {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  left: auto;
  width: min(510px, calc(100vw - 24px));
  z-index: 60;
  padding: 10px 12px 11px;
  border: 1px solid var(--line2);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow:
    0 14px 36px -12px rgba(14, 30, 28, 0.28),
    var(--qr-card-shadow);
  display: grid;
  gap: 10px;
  transform-origin: top right;
}
.wiki-open .recent-tray {
  width: min(510px, calc(100cqi - 24px));
}
/* 窄屏接管模式下保持固定视口宽度而非锚定 .search-anchor 的动态宽度，彻底消除收起瞬间缩成右侧竖条的残影 */
.qbar[data-search-layout='takeover'] .recent-tray {
  right: 0;
  left: auto;
  width: min(510px, calc(100vw - 24px));
  transform-origin: top right;
}
.wiki-open .qbar[data-search-layout='takeover'] .recent-tray {
  width: min(510px, calc(100cqi - 24px));
}
.search-tray-section {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.search-tray-hint {
  margin: 0;
  color: var(--ink2);
  font-size: 12px;
  line-height: 1.4;
}
.recent-list,
.search-tray-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.recent-list {
  max-height: 176px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line2) transparent;
}
.recent-chip {
  flex: 0 1 auto;
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 3px 9px 3px 5px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface2);
  color: var(--ink);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease,
    color 0.14s ease,
    transform 0.16s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.recent-chip:active {
  transform: scale(0.965);
  transition-duration: 0.06s;
}
.search-suggestion {
  padding-inline: 10px;
  border-radius: 999px;
}
.recent-chip:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.recent-chip img {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: var(--r-xs);
  object-fit: cover;
  background: var(--surface);
  border: 1px solid var(--line);
}
.recent-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.recent-kind {
  font-style: normal;
  font-size: 10.5px;
  line-height: 1.3;
  padding: 0 5px;
  border-radius: var(--r-2xs);
  background: color-mix(in srgb, var(--ink) 6%, transparent);
  color: var(--ink2);
}
.recent-chip:hover .recent-kind {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}
.recent-clear {
  flex: none;
  min-height: 34px;
  padding: 2px 9px;
  border: 1px solid transparent;
  border-radius: var(--r-inner);
  background: transparent;
  color: var(--ink2);
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.14s ease,
    background-color 0.14s ease,
    border-color 0.14s ease;
}
.recent-clear:hover {
  color: color-mix(in srgb, var(--red) 70%, var(--ink));
  background: color-mix(in srgb, var(--red) 8%, transparent);
  border-color: color-mix(in srgb, var(--red) 28%, transparent);
}
.recent-pop-enter-active {
  transition:
    opacity 0.14s ease,
    transform 0.2s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.recent-pop-leave-active {
  pointer-events: none;
  transition:
    opacity 0.1s ease-in,
    transform 0.1s ease-in;
}
.recent-pop-enter-from,
.recent-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}
@media (max-height: 600px) {
  .recent-tray {
    max-height: min(240px, 65vh);
    max-height: min(240px, 65dvh);
    padding: 7px 9px 8px;
    gap: 6px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--line2) transparent;
  }
  .recent-list {
    max-height: 34px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .qbar-box-chip,
  .qbar-chip-enter-active,
  .qbar-chip-leave-active,
  .recent-chip,
  .recent-clear,
  .recent-pop-enter-active,
  .recent-pop-leave-active {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .qbar-box-chip),
:global(:root[data-motion='reduce'] .qbar-chip-enter-active),
:global(:root[data-motion='reduce'] .qbar-chip-leave-active),
:global(:root[data-motion='reduce'] .recent-chip),
:global(:root[data-motion='reduce'] .recent-clear),
:global(:root[data-motion='reduce'] .recent-pop-enter-active),
:global(:root[data-motion='reduce'] .recent-pop-leave-active) {
  transition: none !important;
}
</style>
