<script setup lang="ts">
import {computed, nextTick, ref, watch, watchEffect} from 'vue';
import {
  collectRangePatchNotes,
  collectRangeReplacements,
  COMPARISON_VERSIONS,
  latestComparisonPair,
  resolveComparisonLink,
} from '../../data/comparison/index.ts';
import {pendingUpdates} from '../../data/rosterUpdates.ts';
import {
  buildSeasonVisualComparison,
  type DiffCategory,
  type DiffFilterCategory,
  type DiffStatus,
  type VisualDiffEntry,
} from './comparison.ts';
import {settings} from '../lib/settings/store.ts';
import {useComponentErrorDiagnostics} from '../lib/runtime/diagnosticErrors.ts';
import {prefersReducedMotion} from '../lib/ui/dom.ts';
import {normalize} from '../lib/ui/match.ts';
import {matchesComparisonName} from './search.ts';
import {useDiffHistory} from './history.ts';
import {DIFF_LATEST_PATHS} from '../router/paths.ts';
import SiteIcon from '../lib/ui/SiteIcon.vue';
import SkipLink from '../lib/ui/SkipLink.vue';
import PwaInstallNotice from '../lib/ui/PwaInstallNotice.vue';
import ViewportSizeBadge from '../lib/ui/ViewportSizeBadge.vue';
import CopyButton from '../quickref/components/CopyButton.vue';
import EmptyState from '../quickref/components/EmptyState.vue';
import SearchInput from '../quickref/components/SearchInput.vue';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import Segmented from '../quickref/components/Segmented.vue';
import SelectInput, {
  type SelectOption,
} from '../quickref/components/SelectInput.vue';
import StatusNotice from '../quickref/components/StatusNotice.vue';
import SubTabs, {
  subTabPanelAttrs,
  type SubTabDirection,
  type SubTabItem,
} from '../quickref/components/SubTabs.vue';
import {lazyView} from '../lib/ui/lazyView.ts';

const DiffCardList = lazyView(() => import('./DiffCardList.vue'));
const SeasonDiffInfographic = lazyView(
  () => import('./SeasonDiffInfographic.vue'),
);

useComponentErrorDiagnostics();

type DiffTab = 'infographic' | DiffFilterCategory;
type StatusFilter = 'changed' | DiffStatus | 'all';
type ViewMode = 'split' | 'unified';
type StrategyKindFilter = '' | 'skill' | 'hp-only' | 'note';

const VALID_TABS = new Set<DiffTab>([
  'infographic',
  'all',
  'covenants',
  'strategies',
  'equipment',
  'operators',
  'rules',
]);
const VALID_STATUS = new Set<StatusFilter>([
  'changed',
  'added',
  'modified',
  'removed',
  'all',
]);
const VALID_STRATEGY_KINDS = new Set<StrategyKindFilter>([
  '',
  'skill',
  'hp-only',
  'note',
]);

const versions = new Map(
  COMPARISON_VERSIONS.map((version) => [version.id, version]),
);
const hasVersionPair = COMPARISON_VERSIONS.length > 1;
const defaultStatus: StatusFilter = hasVersionPair ? 'changed' : 'all';
const {from: defaultFrom, to: defaultTo} = latestComparisonPair();

function defaultViewModeForViewport(): ViewMode {
  if (typeof window !== 'undefined' && window.innerWidth <= 560) {
    return 'unified';
  }
  return 'split';
}

function parseInitialUrlState() {
  const params = new URLSearchParams(location.search);
  const latest = DIFF_LATEST_PATHS.includes(location.pathname);
  // 部分浏览工具会把 from 当作追踪参数移除；新链接使用 base，旧链接继续可读。
  const rawFrom = latest ? null : (params.get('base') ?? params.get('from'));
  const rawTo = latest ? null : params.get('to');
  const {fromId, toId} = resolveComparisonLink(rawFrom, rawTo);
  const query = (params.get('q') ?? '').trim().slice(0, 80);
  const focus = (params.get('focus') ?? '').trim().slice(0, 80);
  const rawCat = params.get('cat') as DiffTab | null;
  const defaultTab: DiffTab = query || focus ? 'all' : 'infographic';
  const tab = rawCat && VALID_TABS.has(rawCat) ? rawCat : defaultTab;
  const rawStatus = (params.get('status') ?? 'changed') as StatusFilter;
  const status =
    hasVersionPair && VALID_STATUS.has(rawStatus) ? rawStatus : defaultStatus;
  const rawView = params.get('view');
  const viewMode: ViewMode =
    rawView === 'unified' || rawView === 'split'
      ? rawView
      : defaultViewModeForViewport();
  const covenant = (params.get('cov') ?? '').trim();
  const rawTier = params.get('tier') ?? '0';
  const parsedTier = Number(rawTier);
  const tier =
    rawTier === '-1'
      ? -1
      : Number.isSafeInteger(parsedTier) && parsedTier >= 1
        ? parsedTier
        : 0;
  const strategyCat = (params.get('scat') ?? '').trim();
  const rawSkind = (params.get('skind') ?? '') as StrategyKindFilter;
  const strategyKind: StrategyKindFilter = VALID_STRATEGY_KINDS.has(rawSkind)
    ? rawSkind
    : '';
  return {
    fromId: fromId ?? defaultFrom.id,
    toId: toId ?? defaultTo.id,
    missingVersion: Boolean((rawFrom && !fromId) || (rawTo && !toId)),
    tab,
    status,
    viewMode,
    viewExplicit: rawView === 'unified' || rawView === 'split',
    query,
    focus,
    covenant,
    tier,
    strategyCat,
    strategyKind,
  };
}

const initial = parseInitialUrlState();

const fromId = ref(initial.fromId);
const toId = ref(initial.toId);
const missingVersion = ref(initial.missingVersion);
const activeTab = ref<DiffTab>(initial.tab);
const diffPanelAttrs = computed(() =>
  hasVersionPair || activeTab.value !== 'infographic'
    ? subTabPanelAttrs('diff-category-panel', activeTab.value)
    : undefined,
);
const statusFilter = ref<StatusFilter>(initial.status);
const viewMode = ref<ViewMode>(initial.viewMode);
const viewExplicit = ref(initial.viewExplicit);
const searchQuery = ref(initial.query);
const focusedKey = ref(initial.focus);
const covenantFilter = ref(initial.covenant);
const tierFilter = ref<number>(initial.tier);
const strategyCatFilter = ref(initial.strategyCat);
const strategyKindFilter = ref<StrategyKindFilter>(initial.strategyKind);
const panelDir = ref<SubTabDirection>('');
const controlsAnchor = ref<HTMLElement | null>(null);
const {canGoBack, write: writeHistory, back} = useDiffHistory(onPopState);
let queryInput = false;
let editingQuery = false;
let replaceOnNextChange = false;

function updateSearch(value: string): void {
  if (value === searchQuery.value) return;
  queryInput = true;
  focusedKey.value = '';
  searchQuery.value = value;
}

function backWithinDiff(): void {
  if (canGoBack.value) {
    back();
    return;
  }
  // 从分享链接直接进入时，站内返回先展示所属分类，再回到图解。
  replaceOnNextChange = true;
  if (focusedKey.value) clearFocus();
  else activeTab.value = 'infographic';
  void nextTick(scrollToControls);
}

const fromVersion = computed(() => versions.get(fromId.value) ?? defaultFrom);
const toVersion = computed(() => versions.get(toId.value) ?? defaultTo);
const selectedNotice = computed(() =>
  pendingUpdates.find((update) =>
    [toVersion.value, fromVersion.value].some(
      (version) =>
        version.preview &&
        version.season.meta.ruleSource === update.announcementUrl,
    ),
  ),
);
const maintenanceLabel = computed(() =>
  selectedNotice.value
    ? new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(Date.parse(selectedNotice.value.maintenanceStart))
    : '',
);
const fromShortLabel = computed(
  () => fromVersion.value.shortLabel ?? fromVersion.value.label,
);
const toShortLabel = computed(
  () => toVersion.value.shortLabel ?? toVersion.value.label,
);

const seasonOptions: readonly SelectOption<string>[] = COMPARISON_VERSIONS.map(
  ({id, label}) => ({value: id, label}),
);

const quickPresets = [
  {
    from: defaultFrom.id,
    to: defaultTo.id,
    label: defaultTo.season.meta.patchId
      ? defaultTo.shortLabel ?? defaultTo.label
      : '最近一次更新',
  },
];
const previousIndex = COMPARISON_VERSIONS.findIndex((v) => v.id === defaultFrom.id) - 1;
if (defaultTo.season.meta.patchId && previousIndex >= 0) {
  quickPresets.push({
    from: COMPARISON_VERSIONS[previousIndex].id,
    to: defaultFrom.id,
    label: defaultFrom.shortLabel ?? '上一次更新',
  });
}
if (COMPARISON_VERSIONS.length > 2) {
  quickPresets.push({
    from: COMPARISON_VERSIONS[0].id,
    to: defaultTo.id,
    label: '最早与最新版本',
  });
}

const swapReversed = ref(false);
function swapSeasons(): void {
  swapReversed.value = !swapReversed.value;
  const prevFrom = fromId.value;
  fromId.value = toId.value;
  toId.value = prevFrom;
}

function applyPreset(from: string, to: string): void {
  fromId.value = from;
  toId.value = to;
}

const comparison = computed(() => {
  const {notes, reversed} = collectRangePatchNotes(
    COMPARISON_VERSIONS,
    fromVersion.value.id,
    toVersion.value.id,
  );
  const {replacements} = collectRangeReplacements(
    COMPARISON_VERSIONS,
    fromVersion.value.id,
    toVersion.value.id,
  );
  return buildSeasonVisualComparison(
    fromVersion.value.season,
    toVersion.value.season,
    {patchNotes: notes, replacements, reversedNotes: reversed},
  );
});

const diffMeterBlocks = computed<readonly ('add' | 'mod' | 'del' | 'idle')[]>(
  () => {
    const {added, removed, totalChanges} = comparison.value.totals;
    if (totalChanges === 0) return ['idle', 'idle', 'idle', 'idle', 'idle'];
    const slots = 5;
    let addCells = Math.round((added / totalChanges) * slots);
    let delCells = Math.round((removed / totalChanges) * slots);
    if (added > 0 && addCells === 0) addCells = 1;
    if (removed > 0 && delCells === 0 && addCells < slots) delCells = 1;
    while (addCells + delCells > slots) {
      if (addCells >= delCells) addCells--;
      else delCells--;
    }
    const modCells = Math.max(0, slots - addCells - delCells);
    return [
      ...Array<'add'>(addCells).fill('add'),
      ...Array<'mod'>(modCells).fill('mod'),
      ...Array<'del'>(delCells).fill('del'),
    ];
  },
);

const categoryTabs = computed<readonly SubTabItem<DiffTab>[]>(() => {
  const {totals, byCategory} = comparison.value;
  const countOf = (c: {totalChanges: number; unchanged: number}) =>
    statusFilter.value === 'all'
      ? c.totalChanges + c.unchanged
      : c.totalChanges;
  return [
    {id: 'infographic', label: '更新图解'},
    {id: 'all', label: '全部对比', count: countOf(totals)},
    {id: 'covenants', label: '盟约', count: countOf(byCategory.covenants)},
    {id: 'strategies', label: '策略', count: countOf(byCategory.strategies)},
    {id: 'equipment', label: '装备', count: countOf(byCategory.equipment)},
    {id: 'operators', label: '干员', count: countOf(byCategory.operators)},
    {id: 'rules', label: '敌人规则', count: countOf(byCategory.rules)},
  ];
});

function scrollToControls(): void {
  const el = controlsAnchor.value;
  if (!el || typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  if (rect.top < 0 || rect.top > window.innerHeight * 0.65) {
    window.scrollTo({
      top: Math.max(0, rect.top + window.scrollY - 58),
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }
}

async function handleSelectCategory(
  target: DiffCategory | 'all',
): Promise<void> {
  panelDir.value = 'next';
  focusedKey.value = '';
  activeTab.value = target;
  await nextTick();
  scrollToControls();
}

async function handleInspectEntity(
  category: DiffCategory,
  name: string,
  key?: string,
): Promise<void> {
  panelDir.value = 'next';
  activeTab.value = category;
  covenantFilter.value = '';
  tierFilter.value = 0;
  strategyCatFilter.value = '';
  strategyKindFilter.value = '';
  searchQuery.value = '';

  const exact =
    (key && comparison.value.entries.find((e) => e.key === key)) ||
    comparison.value.entries.find(
      (e) =>
        e.category === category &&
        e.name === name &&
        e.subKind !== 'additional-operator',
    ) ||
    comparison.value.entries.find(
      (e) => e.category === category && e.name === name,
    );

  if (exact) {
    focusedKey.value = exact.key;
    statusFilter.value = exact.status === 'unchanged' ? 'all' : 'changed';
  } else {
    focusedKey.value = '';
    statusFilter.value = 'changed';
    searchQuery.value = name;
  }
  await nextTick();
  scrollToControls();
}

function clearFocus(): void {
  focusedKey.value = '';
}

const focusedEntry = computed(() =>
  focusedKey.value
    ? (comparison.value.entries.find((e) => e.key === focusedKey.value) ?? null)
    : null,
);

const categoryEntries = computed(() =>
  activeTab.value === 'all' || activeTab.value === 'infographic'
    ? comparison.value.entries
    : comparison.value.entries.filter((e) => e.category === activeTab.value),
);

const statusTabs = computed<readonly SubTabItem<StatusFilter>[]>(() => {
  const tab = activeTab.value;
  const {totals, byCategory} = comparison.value;
  const {added, modified, removed, unchanged, totalChanges} =
    tab === 'all' || tab === 'infographic' ? totals : byCategory[tab];
  return [
    {id: 'changed', label: '全部变动', count: totalChanges},
    {id: 'added', label: '+ 新增', count: added},
    {id: 'modified', label: '~ 调整', count: modified},
    {id: 'removed', label: '− 移除', count: removed},
    {id: 'all', label: '含未变', count: totalChanges + unchanged},
  ];
});

const availableCovenants = computed<readonly SelectOption<string>[]>(() => {
  const names = Object.keys(comparison.value.mergedCovenants);
  return [
    {value: '', label: '全部盟约'},
    ...names.map((name) => ({value: name, label: name})),
  ];
});

const hasAdditionalOpChanges = computed(() =>
  comparison.value.entries.some(
    (e) =>
      e.subKind === 'additional-operator' &&
      (statusFilter.value === 'all' || e.status !== 'unchanged'),
  ),
);

const tierSelectOptions = computed<readonly SelectOption<number>[]>(() => {
  const before = fromVersion.value.season.rules;
  const after = toVersion.value.season.rules;
  const tiers = [...new Set([...before.tiers, ...after.tiers])].sort(
    (a, b) => a - b,
  );
  const options: SelectOption<number>[] = [
    {value: 0, label: '全部等阶'},
    ...tiers.map((tier) => ({
      value: tier,
      label: `${after.tierLabels[tier] ?? before.tierLabels[tier] ?? tier} 阶`,
    })),
  ];
  if (activeTab.value === 'operators' && hasAdditionalOpChanges.value) {
    options.push({value: -1, label: '自选 / 替补池'});
  }
  return options;
});

const strategyCategoryOptions = computed<readonly SelectOption<string>[]>(
  () => {
    const raw = [
      ...toVersion.value.season.strategyCategories,
      ...fromVersion.value.season.strategyCategories,
    ];
    const seen = new Set<string>();
    const options: SelectOption<string>[] = [
      {value: '', label: '全部策略分类'},
    ];
    for (const item of raw) {
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      options.push({value: item.id, label: item.label});
    }
    return options;
  },
);

const strategyKindOptions: readonly SelectOption<StrategyKindFilter>[] = [
  {value: '', label: '全部改动类型'},
  {value: 'skill', label: '技能与机制调整'},
  {value: 'hp-only', label: '仅调生命值'},
  {value: 'note', label: '含机制修复'},
];

const showTierSelect = computed(
  () => activeTab.value === 'operators' || activeTab.value === 'equipment',
);
const showStrategySelects = computed(() => activeTab.value === 'strategies');
const showCovenantSelect = computed(
  () => activeTab.value !== 'rules' && activeTab.value !== 'strategies',
);

const normalizedEntryText = new WeakMap<VisualDiffEntry, string>();
function matchesQuery(
  entry: VisualDiffEntry,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  if (matchesComparisonName(entry.name, normalizedQuery)) return true;
  for (const cov of entry.covenants) {
    if (matchesComparisonName(cov, normalizedQuery)) return true;
  }
  let text = normalizedEntryText.get(entry);
  if (text === undefined) {
    text = normalize(entry.searchText);
    normalizedEntryText.set(entry, text);
  }
  return text.includes(normalizedQuery);
}

function matchesStrategyFilters(entry: VisualDiffEntry): boolean {
  if (!showStrategySelects.value) return true;
  if (strategyCatFilter.value) {
    if (
      entry.strategyCategoryId !== strategyCatFilter.value &&
      entry.strategyCategory !== strategyCatFilter.value
    ) {
      return false;
    }
  }
  if (strategyKindFilter.value) {
    const kind = entry.strategyChangeKind;
    if (strategyKindFilter.value === 'hp-only' && kind !== 'hp-only') {
      return false;
    }
    if (
      strategyKindFilter.value === 'skill' &&
      kind !== 'skill-only' &&
      kind !== 'hp-and-skill' &&
      kind !== 'added' &&
      kind !== 'removed'
    ) {
      return false;
    }
    if (strategyKindFilter.value === 'note' && entry.notes.length === 0) {
      return false;
    }
  }
  return true;
}

const candidates = computed(() => {
  const covenant = showCovenantSelect.value ? covenantFilter.value : '';
  const tier = showTierSelect.value ? tierFilter.value : 0;
  return categoryEntries.value.filter((entry) => {
    if (covenant && !entry.covenants.includes(covenant)) return false;
    if (tier === -1) {
      if (entry.subKind !== 'additional-operator') return false;
    } else if (
      tier > 0 &&
      entry.left?.tier !== tier &&
      entry.right?.tier !== tier
    ) {
      return false;
    }
    return matchesStrategyFilters(entry);
  });
});

const normalizedQuery = computed(() => normalize(searchQuery.value.trim()));
const filteredEntries = computed(() => {
  if (focusedEntry.value) return [focusedEntry.value];
  const query = normalizedQuery.value;
  const filter = statusFilter.value;
  const matches = candidates.value.filter((entry) => {
    if (filter === 'changed' && entry.status === 'unchanged') return false;
    if (filter !== 'all' && filter !== 'changed' && entry.status !== filter)
      return false;
    return matchesQuery(entry, query);
  });
  if (!query) return matches;
  // 全局规则卡可能挂有多条公告，搜索敌人名时先显示命中该名称的说明。
  return matches.map((entry) => {
    if (entry.notes.length < 2) return entry;
    const hits = entry.notes.filter((note) =>
      normalize(`${note.summary ?? ''} ${note.text}`).includes(query),
    );
    if (!hits.length || hits.length === entry.notes.length) return entry;
    return {
      ...entry,
      notes: [...hits, ...entry.notes.filter((note) => !hits.includes(note))],
    };
  });
});

// 仅在当前状态没有结果、需要显示空态提示时，才检索未变实体的正文。
const unchangedMatchCount = computed(() => {
  if (filteredEntries.value.length || statusFilter.value === 'all') return 0;
  return candidates.value.filter(
    (entry) =>
      entry.status === 'unchanged' &&
      matchesQuery(entry, normalizedQuery.value),
  ).length;
});

const SECTION_META: readonly {
  id: DiffCategory;
  title: string;
  accent: string;
}[] = [
  {id: 'covenants', title: '盟约变更', accent: 'var(--accent)'},
  {id: 'strategies', title: '开局策略变更', accent: 'var(--teal)'},
  {id: 'equipment', title: '装备与合成变更', accent: 'var(--t5)'},
  {id: 'operators', title: '干员卡池变更', accent: 'var(--t3)'},
  {id: 'rules', title: 'Boss 领袖与全局规则', accent: 'var(--red)'},
];

const groupedSections = computed(() => {
  if (activeTab.value !== 'all') return [];
  return SECTION_META.map((sec) => ({
    ...sec,
    items: filteredEntries.value.filter((e) => e.category === sec.id),
  })).filter((sec) => sec.items.length > 0);
});

const hasActiveFilter = computed(
  () =>
    Boolean(focusedKey.value) ||
    Boolean(searchQuery.value.trim()) ||
    (showCovenantSelect.value && Boolean(covenantFilter.value)) ||
    (showTierSelect.value && tierFilter.value !== 0) ||
    (showStrategySelects.value &&
      (Boolean(strategyCatFilter.value) ||
        Boolean(strategyKindFilter.value))) ||
    statusFilter.value !== defaultStatus,
);

function resetFilters(): void {
  focusedKey.value = '';
  searchQuery.value = '';
  covenantFilter.value = '';
  tierFilter.value = 0;
  strategyCatFilter.value = '';
  strategyKindFilter.value = '';
  statusFilter.value = defaultStatus;
}

function handleViewModeChange(index: number): void {
  viewExplicit.value = true;
  viewMode.value = index === 0 ? 'split' : 'unified';
}

function buildShareUrl(): string {
  if (typeof location === 'undefined') return '';
  const url = new URL(location.href);
  if (DIFF_LATEST_PATHS.includes(url.pathname)) url.pathname = '/diff.html';
  url.searchParams.delete('from');
  url.searchParams.set('base', fromId.value);
  url.searchParams.set('to', toId.value);
  return url.href;
}

watch(
  [
    fromId,
    toId,
    activeTab,
    statusFilter,
    viewMode,
    viewExplicit,
    searchQuery,
    focusedKey,
    covenantFilter,
    tierFilter,
    strategyCatFilter,
    strategyKindFilter,
  ],
  () => {
    if (typeof history === 'undefined' || typeof location === 'undefined') {
      return;
    }
    const latest = DIFF_LATEST_PATHS.includes(location.pathname);
    const keepLatest =
      latest && fromId.value === defaultFrom.id && toId.value === defaultTo.id;
    const params = new URLSearchParams();
    if (!keepLatest) {
      params.set('base', fromId.value);
      params.set('to', toId.value);
    }
    if (activeTab.value !== 'infographic') {
      params.set('cat', activeTab.value);
      if (statusFilter.value !== defaultStatus) {
        params.set('status', statusFilter.value);
      }
      if (viewExplicit.value) params.set('view', viewMode.value);
      if (focusedKey.value) params.set('focus', focusedKey.value);
      const q = searchQuery.value.trim();
      if (q) params.set('q', q);
      if (covenantFilter.value && showCovenantSelect.value) {
        params.set('cov', covenantFilter.value);
      }
      if (tierFilter.value !== 0 && showTierSelect.value) {
        params.set('tier', String(tierFilter.value));
      }
      if (strategyCatFilter.value && showStrategySelects.value) {
        params.set('scat', strategyCatFilter.value);
      }
      if (strategyKindFilter.value && showStrategySelects.value) {
        params.set('skind', strategyKindFilter.value);
      }
    }
    const nextSearch = params.toString();
    const pathname = latest && !keepLatest ? '/diff.html' : location.pathname;
    const targetUrl =
      pathname + (nextSearch ? `?${nextSearch}` : '') + location.hash;
    writeHistory(
      targetUrl,
      replaceOnNextChange || (queryInput && editingQuery),
    );
    editingQuery = queryInput;
    queryInput = false;
    replaceOnNextChange = false;
  },
);

watchEffect(() => {
  if (typeof document === 'undefined') return;
  const pair =
    fromId.value === toId.value
      ? fromShortLabel.value
      : `${fromShortLabel.value} → ${toShortLabel.value}`;
  document.title = `${pair} · 版本更新对比 · 卫戍速查`;
});

function onPopState(): void {
  queryInput = false;
  editingQuery = false;
  replaceOnNextChange = false;
  panelDir.value = '';
  const next = parseInitialUrlState();
  missingVersion.value = next.missingVersion;
  fromId.value = next.fromId;
  toId.value = next.toId;
  activeTab.value = next.tab;
  statusFilter.value = next.status;
  viewMode.value = next.viewMode;
  viewExplicit.value = next.viewExplicit;
  searchQuery.value = next.query;
  focusedKey.value = next.focus;
  covenantFilter.value = next.covenant;
  tierFilter.value = next.tier;
  strategyCatFilter.value = next.strategyCat;
  strategyKindFilter.value = next.strategyKind;
}

const emptyRevision = computed(
  () =>
    fromId.value === toId.value &&
    (activeTab.value === 'infographic' || statusFilter.value !== 'all'),
);
</script>

<template>
  <SkipLink target-id="diff-main" sticky-header=".df-top" />
  <ViewportSizeBadge v-if="settings.developerMode" />

  <!-- 顶部常驻导航：与速查、图解教程同级互跳 -->
  <header class="df-top site-band">
    <div class="wrap df-top-inner">
      <div class="df-brand">
        <button
          v-if="canGoBack || activeTab !== 'infographic'"
          type="button"
          class="df-peer-link df-back"
          aria-label="返回上一层对比"
          title="返回上一层对比"
          @click="backWithinDiff">
          ←
        </button>
        <img
          v-else
          class="site-shield"
          src="/assets/icons/favicon.svg"
          width="34"
          height="34"
          alt="" />
        <h1>版本更新对比</h1>
      </div>
      <nav class="df-peer-nav" aria-label="站点页面切换">
        <CopyButton
          :text="buildShareUrl"
          label="复制链接"
          copied-label="已复制"
          variant="compact"
          prompt-title="复制当前版本对比直链" />
        <a class="df-peer-link" href="/index.html">
          <SiteIcon name="fx" />
          卫戍速查
        </a>
        <a class="df-peer-link" href="/guide.html">
          <SiteIcon name="guide" />
          图解教程
        </a>
      </nav>
    </div>
  </header>

  <main
    id="diff-main"
    class="wrap df-main"
    tabindex="-1"
    aria-label="版本与赛季更新对比内容">
    <PwaInstallNotice />
    <StatusNotice v-if="selectedNotice">
      公告预览 · 计划于
      {{
        maintenanceLabel
      }}（UTC+8）开始维护。速查将在维护期间核实正式数据后更新。
      <a
        :href="selectedNotice.announcementUrl"
        target="_blank"
        rel="noopener noreferrer">
        查看维护公告
      </a>
    </StatusNotice>
    <StatusNotice
      v-if="missingVersion"
      tone="warning"
      dismissible
      @dismiss="missingVersion = false">
      链接中有未收录的版本，已选用下方显示的版本。
    </StatusNotice>

    <!-- 版本对比选择器面板（BASE vs HEAD） -->
    <section
      v-if="hasVersionPair"
      class="df-rev-card"
      aria-label="选择对比的两个版本">
      <div class="df-rev-grid">
        <div class="df-rev-box is-base">
          <div class="df-rev-label-row">
            <span class="df-git-ref">
              <i class="df-git-sign" aria-hidden="true">−</i>
              BASE · 更新前
            </span>
            <span :key="fromId" class="df-rev-ver">
              {{ fromVersion.season.meta.ruleVersion }}
            </span>
          </div>
          <SelectInput
            v-model="fromId"
            :options="seasonOptions"
            aria-label="选择基准版本（原来）" />
        </div>

        <div class="df-swap-col">
          <button
            type="button"
            class="df-swap-btn"
            title="互换左右对比版本"
            aria-label="互换基准版本与目标版本"
            @click="swapSeasons">
            <span
              class="df-swap-icon"
              :class="{reversed: swapReversed}"
              aria-hidden="true">
              ⇄
            </span>
            <span class="df-swap-label">互换方向</span>
          </button>
        </div>

        <div class="df-rev-box is-head">
          <div class="df-rev-label-row">
            <span class="df-git-ref">
              <i class="df-git-sign" aria-hidden="true">+</i>
              HEAD · 更新后
            </span>
            <span :key="toId" class="df-rev-ver">
              {{ toVersion.season.meta.ruleVersion }}
            </span>
          </div>
          <SelectInput
            v-model="toId"
            :options="seasonOptions"
            aria-label="选择目标版本（更新后）" />
        </div>
      </div>

      <!-- 快捷相邻/跨版预设 & Diffstat 汇总 -->
      <div class="df-rev-foot">
        <div
          v-if="quickPresets.length"
          class="df-presets"
          role="group"
          aria-label="快捷对比预设">
          <span class="df-presets-label">快捷对比：</span>
          <button
            v-for="preset in quickPresets"
            :key="`${preset.from}-${preset.to}`"
            type="button"
            :class="[
              'df-preset-chip',
              {on: fromId === preset.from && toId === preset.to},
            ]"
            @click="applyPreset(preset.from, preset.to)">
            {{ preset.label }}
          </button>
        </div>

        <div class="df-diffstat" aria-live="polite">
          <span class="df-meter" aria-hidden="true">
            <i
              v-for="(cell, idx) in diffMeterBlocks"
              :key="idx"
              :class="cell"></i>
          </span>
          <span class="df-stat-total">
            共 {{ comparison.totals.totalChanges }} 项变动
          </span>
          <span class="df-stat-add">+{{ comparison.totals.added }} 新增</span>
          <span class="df-stat-mod">
            ~{{ comparison.totals.modified }} 调整
          </span>
          <span class="df-stat-del">−{{ comparison.totals.removed }} 移除</span>
        </div>
      </div>
    </section>

    <!-- 二级主切换栏：更新图解 | 全部对比 | 盟约 | 策略 | 装备 | 干员 | 敌人与规则 -->
    <div
      v-if="hasVersionPair || activeTab !== 'infographic'"
      ref="controlsAnchor"
      class="df-controls">
      <SubTabs
        v-model="activeTab"
        :items="categoryTabs"
        :level="2"
        panel-id="diff-category-panel"
        aria-label="图解与分类切换"
        attr="diff-cat"
        @change="
          (_, dir) => {
            panelDir = dir;
            focusedKey = '';
          }
        " />

      <!-- 仅在明细分类下显示搜索框与筛选栏，保持图解视图清爽 -->
      <template v-if="activeTab !== 'infographic'">
        <div class="df-toolbar" @focusout="editingQuery = false">
          <SearchInput
            :model-value="searchQuery"
            class="df-toolbar-search"
            placeholder="搜名称 / 拼音 / 盟约 / 变动关键词…"
            aria-label="搜索版本变更条目"
            @update:model-value="updateSearch" />

          <SelectInput
            v-if="showCovenantSelect"
            v-model="covenantFilter"
            class="df-toolbar-select"
            :options="availableCovenants"
            highlight-active
            aria-label="按盟约筛选"
            @update:model-value="clearFocus" />

          <SelectInput
            v-if="showTierSelect"
            v-model="tierFilter"
            class="df-toolbar-select"
            :options="tierSelectOptions"
            highlight-active
            aria-label="按等阶或来源筛选"
            @update:model-value="clearFocus" />

          <SelectInput
            v-if="showStrategySelects"
            v-model="strategyCatFilter"
            class="df-toolbar-select"
            :options="strategyCategoryOptions"
            highlight-active
            aria-label="按策略分类筛选"
            @update:model-value="clearFocus" />

          <SelectInput
            v-if="showStrategySelects"
            v-model="strategyKindFilter"
            class="df-toolbar-select"
            :options="strategyKindOptions"
            highlight-active
            aria-label="按策略改动类型筛选"
            @update:model-value="clearFocus" />

          <Segmented
            class="df-toolbar-view"
            :labels="['左右双栏', '上下合并']"
            :active="viewMode === 'split' ? 0 : 1"
            attr="diff-view"
            @change="handleViewModeChange" />
        </div>

        <!-- 精确实体聚焦提示条 -->
        <div v-if="focusedEntry" class="df-focus-bar" role="status">
          <span>
            正在定位：
            <b>{{ focusedEntry.name }}</b>
          </span>
          <button type="button" class="df-focus-clear" @click="clearFocus">
            显示当前分类全部条目 ✕
          </button>
        </div>

        <SubTabs
          v-if="hasVersionPair && !focusedEntry"
          v-model="statusFilter"
          :items="statusTabs"
          :level="3"
          aria-label="变更状态筛选"
          attr="diff-status" />
      </template>
    </div>

    <!-- 同版本对比空态 -->
    <div v-if="emptyRevision" v-bind="diffPanelAttrs">
      <EmptyState
        card
        :message="
          hasVersionPair
            ? '两侧选择了同一版本，没有变动'
            : '目前只收录了一个正式版本'
        "
        :hint="
          hasVersionPair
            ? '选择另一个版本即可对比，也可以查看当前版本的条目。'
            : `${defaultTo.label} · ${defaultTo.season.meta.ruleVersion}。收录季中更新或新赛季后，即可查看前后差异。`
        "
        action-label="浏览当前版本条目"
        @action="
          activeTab = 'all';
          statusFilter = 'all';
        " />
    </div>

    <!-- 视图 A：可视化更新图解看板 -->
    <KeepAlive :max="1">
      <SeasonDiffInfographic
        v-if="!emptyRevision && activeTab === 'infographic'"
        :key="`infographic:${fromId}:${toId}`"
        v-bind="diffPanelAttrs"
        :class="{'subtab-panel': !!panelDir}"
        :data-dir="panelDir || undefined"
        :comparison="comparison"
        :from-label="fromShortLabel"
        :to-label="toShortLabel"
        :total-changes="comparison.totals.totalChanges"
        @select-category="handleSelectCategory"
        @inspect-entity="handleInspectEntity" />
    </KeepAlive>

    <!-- 视图 B：图形化左右双栏 / 上下合并明细 -->
    <div
      v-if="!emptyRevision && activeTab !== 'infographic'"
      v-bind="diffPanelAttrs">
      <div
        v-if="viewMode === 'split' && filteredEntries.length > 0"
        class="df-col-banner"
        aria-hidden="true">
        <div class="df-col-side is-left">
          <span>− 原来 · {{ fromShortLabel }}</span>
        </div>
        <div class="df-col-side is-right">
          <span>+ 更新后 · {{ toShortLabel }}</span>
        </div>
      </div>

      <div
        v-else-if="
          viewMode === 'unified' &&
          filteredEntries.length > 0 &&
          hasVersionPair &&
          fromId !== toId
        "
        class="df-uni-banner"
        aria-hidden="true">
        <span class="df-uni-legend is-del">
          <i class="df-uni-sign">−</i>
          <span>{{ fromShortLabel }}</span>
        </span>
        <span class="df-uni-legend-arr">→</span>
        <span class="df-uni-legend is-add">
          <i class="df-uni-sign">+</i>
          <span>{{ toShortLabel }}</span>
        </span>
      </div>

      <EmptyState
        v-if="filteredEntries.length === 0"
        card
        :message="
          unchangedMatchCount > 0
            ? `找到 ${unchangedMatchCount} 个匹配条目在此版本区间内「未发生变动」`
            : '当前筛选条件下没有匹配的变更条目'
        "
        :hint="
          unchangedMatchCount > 0
            ? '你可以切换至「含未变」直接核对它们的原始数值与机制'
            : undefined
        "
        :action-label="hasActiveFilter ? '重置筛选' : undefined"
        :show-action="hasActiveFilter"
        @action="resetFilters">
        <button
          v-if="unchangedMatchCount > 0"
          type="button"
          class="btn p"
          @click="statusFilter = 'all'">
          显示这 {{ unchangedMatchCount }} 个未变动条目
        </button>
      </EmptyState>

      <!-- 全部对比：按模块清晰分组展示 -->
      <div
        v-else-if="activeTab === 'all'"
        :key="`all:${fromId}:${toId}`"
        :class="{'subtab-panel': !!panelDir}"
        :data-dir="panelDir || undefined">
        <section
          v-for="section in groupedSections"
          :key="section.id"
          class="df-section">
          <SectionHeading
            :title="section.title"
            :count="`${section.items.length} 项`"
            :accent="section.accent"
            variant="bar"
            :level="2" />
          <DiffCardList
            :entries="section.items"
            :from-label="fromShortLabel"
            :to-label="toShortLabel"
            :view-mode="viewMode"
            :covenants="comparison.mergedCovenants"
            :reversed-notes="comparison.reversedNotes"
            show-subkind
            @inspect-entity="handleInspectEntity" />
        </section>
      </div>

      <!-- 单一分类视图 -->
      <DiffCardList
        v-else
        :key="`${activeTab}:${fromId}:${toId}`"
        :class="{'subtab-panel': !!panelDir}"
        :data-dir="panelDir || undefined"
        :entries="filteredEntries"
        :from-label="fromShortLabel"
        :to-label="toShortLabel"
        :view-mode="viewMode"
        :covenants="comparison.mergedCovenants"
        :reversed-notes="comparison.reversedNotes"
        :show-subkind="activeTab === 'rules'"
        @inspect-entity="handleInspectEntity" />
    </div>
  </main>
</template>
