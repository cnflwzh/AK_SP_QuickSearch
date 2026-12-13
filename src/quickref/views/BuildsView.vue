<script setup lang="ts">
import {computed, nextTick, onUnmounted, ref, watch} from 'vue';
import {
  BORROW_LIMIT,
  CORE_BUILDS,
  COVENANTS,
  DEFAULT_BUILD_ID,
  ACTIVE_PLAN_OPERATOR,
  PLAN_OPERATOR,
  STRATEGY,
  TIER_LABELS,
  isSelectablePlanOperator,
  buildByName,
  isBannableCovenant,
  resolveOperatorSkill,
  type Operator,
} from '../../../data/index.ts';
import {
  evaluateLineupBox,
  type LineupBoxAssessment,
} from '../../lib/box/insights.ts';
import {BOX_RANK_BORROWED} from '../../lib/box/model.ts';
import {
  boxSeasonBorrowedCount,
  hasAnyBox,
  operatorBox,
  setOperatorRanks,
} from '../../lib/box/store.ts';
import {isFloatingWindow} from '../../lib/ui/windowMode.ts';
import {prefersReducedMotion} from '../../lib/ui/dom.ts';
import {visibleChromeHeight} from '../components/useScrollDock.ts';
import {avatarSrc, leaderSrc} from '../../lib/ui/assets.ts';
import {
  covenantStats,
  diagnoseLineup,
  equipNotes,
  planCost,
  type PlanOp,
} from '../../lib/plans/core.ts';
import {checkLeaderCounters} from '../../lib/plans/leaderCheck.ts';
import {settings, updateSetting} from '../../lib/settings/store.ts';
import {useQuickrefActions} from '../state.ts';
import {useCompactPlanner} from '../planner/useCompactPlanner.ts';
import {
  presetOf,
  presetFormation,
  presetUnderReview,
  presets,
  current,
  editing,
  editingStageKey,
  runKey,
  runStageKey,
  stageKey,
  stageLabel,
  hasPlanOperators,
  endRun,
  runBans,
  runBanSet,
  runLeader,
  isRunBannedOp,
  saveErrorMessage,
  presetColor,
  selectPreset,
  newPreset,
  copyPreset,
  removePreset,
  restorePreset,
  startEdit,
  finishEdit,
  setRun,
  applyGuideUpdate,
} from '../planStore.ts';
import {
  fetchSklandGuide,
  guideLineupForStage,
  isCurrentGuideSeason,
} from '../../lib/plans/skland.ts';
import {isPlanShareHash} from '../../lib/plans/shareInput.ts';
import SklandGuideDetails from '../components/SklandGuideDetails.vue';
import GlossaryText from '../components/GlossaryText.vue';
import {color, fx} from '../format.ts';
import {lineupEquipment, stageOf} from '../../lib/plans/lineup.ts';
import {covenantEffectCard} from '../covenantEffect.ts';
import Chip from '../components/Chip.vue';
import CovenantIcon from '../components/CovenantIcon.vue';
import PlanEmblem from '../components/PlanEmblem.vue';
import {effectivePlanIcon, planSlotTier} from '../../lib/plans/model.ts';
import OperatorTile from '../components/OperatorTile.vue';
import BuildPicker from '../components/BuildPicker.vue';
import BuildSwitchButton from '../components/BuildSwitchButton.vue';
import BuildStageSwitcher from '../components/BuildStageSwitcher.vue';
import OperatorRequestButton from '../components/OperatorRequestButton.vue';
import SubTabs, {
  subTabPanelAttrs,
  type SubTabDirection,
  type SubTabItem,
} from '../components/SubTabs.vue';
import {useToolbarRegistration} from '../components/useScrollDock.ts';
import ConfirmButton from '../components/ConfirmButton.vue';
import EmptyState from '../components/EmptyState.vue';
import SectionHeading from '../components/SectionHeading.vue';
import StatusNotice from '../components/StatusNotice.vue';
import RosterChangeNotice from '../components/RosterChangeNotice.vue';
import {activePlanOps} from '../../lib/plans/activeRoster.ts';

useToolbarRegistration();
const lineupDir = ref<SubTabDirection>('');
/**
 * 流派：内置流派和我的流派都是预设。默认只读查看，局内扫一眼；点「编辑」进入规划器。
 * 「本局打这套」把它设为本局流派，盟约 / 效果 / 干员页随之高亮。
 */
import {lazyView} from '../../lib/ui/lazyView.ts';
import {
  currentRoute,
  routeQuery,
  updateQuery,
  navigate,
  buildLocation,
} from '../../router/navigation.ts';
import {buildKey} from '../../router/entities.ts';
import {
  PAGE_PATHS,
  ROLE_IDS,
  idForLabel,
  queryText,
} from '../../router/location.ts';
import {routeNotice} from '../../router/index.ts';
const BuildBanPanel = lazyView(() => import('../components/BuildBanPanel.vue'));
const BuildImportPanel = lazyView(
  () => import('../components/BuildImportPanel.vue'),
);
const PlanSharePanel = lazyView(
  () => import('../components/PlanSharePanel.vue'),
);
const PlannerView = lazyView(() => import('./PlannerView.vue'));
const PlanBackupPanel = lazyView(
  () => import('../components/PlanBackupPanel.vue'),
);

/** URL changes select an existing draft. Preparing an edit never writes back to the URL. */
watch(
  [
    () => currentRoute.value.params.id,
    () => currentRoute.value.name,
    () => currentRoute.value.query.q,
  ],
  () => {
    if (currentRoute.value.meta.tab !== 'bd') return;
    const key = buildKey(
      String(currentRoute.value.params.id ?? DEFAULT_BUILD_ID),
    );
    if (!presetOf(key)) {
      routeNotice.value = '本机没有这套流派，请使用分享链接导入。';
      void navigate(
        {
          path: buildLocation(presets.value[0].key),
          query: currentRoute.value.query,
          hash: currentRoute.value.hash,
        },
        true,
      );
      return;
    }
    selectPreset(key);
    if (currentRoute.value.name === 'build-edit') startEdit(key);
    else finishEdit();
  },
  {immediate: true},
);
onUnmounted(finishEdit);
function selectBuild(key: string): void {
  pickerOpen.value = false;
  closeBuildMenu();
  void navigate(buildLocation(key));
}
const requestedSlot = ref('');
function editBuild(key: string, slotName = ''): void {
  pickerOpen.value = false;
  closeBuildMenu();
  editingStageKey.value = key === current.value.key ? selectedStage.value : '';
  requestedSlot.value = slotName;
  void navigate(buildLocation(key, true));
}
function duplicateBuild(key: string): void {
  const created = copyPreset(key);
  if (created) selectBuild(created);
}
function completeEdit(): void {
  selectBuild(current.value.key);
}
const actions = useQuickrefActions();

// 交给新面板前先判断它是否在视野内，避免已在顶部时产生多余滚动。
function revealDestination(target: HTMLElement | null): void {
  if (!target) return;
  target.focus({preventScroll: true});
  const stickyBottom = visibleChromeHeight.value;
  const top = target.getBoundingClientRect().top;
  if (top >= stickyBottom && top < window.innerHeight - 40) return;
  target.scrollIntoView({
    block: 'start',
    behavior:
      prefersReducedMotion() || Math.abs(top) > window.innerHeight
        ? 'instant'
        : 'smooth',
  });
}

async function chooseFromPicker(key: string): Promise<void> {
  pickerOpen.value = false;
  await navigate(buildLocation(key));
  await nextTick();
  if (current.value.key === key && !editing.value)
    revealDestination(document.getElementById('build-heading'));
}

const editorRequested = ref('');
function createFromPicker(): void {
  editorRequested.value = newPreset();
  editBuild(editorRequested.value);
}
function onEditorReady(): void {
  if (editorRequested.value !== current.value.key) return;
  editorRequested.value = '';
  revealDestination(document.getElementById('build-editor-heading'));
}

/* ---------- 列表 ---------- */
// Wiki 分屏会改变正文宽度；横屏矮窗即使较宽也优先留空间给阵容。
const buildWidth = ref<HTMLElement>();
const narrowPane = useCompactPlanner(buildWidth);
const lowWindow = window.matchMedia('(max-height: 600px)');
const shortPane = ref(lowWindow.matches);
function syncHeight(): void {
  shortPane.value = lowWindow.matches;
}
lowWindow.addEventListener('change', syncHeight);
onUnmounted(() => lowWindow.removeEventListener('change', syncHeight));
const compact = computed(
  () => narrowPane.value || shortPane.value || isFloatingWindow.value,
);
const pickerOpen = ref(false);
const sortByBox = ref(false);
const presetBoxMap = computed(() => {
  const map = new Map<string, LineupBoxAssessment>();
  if (!hasAnyBox.value) return map;
  // 关闭目录后，翻回合或调整阵容只需计算当前流派。
  for (const item of pickerOpen.value ? presets.value : [current.value]) {
    if (presetUnderReview(item)) continue;
    const {ops} = presetFormation(item);
    if (!ops.length) continue;
    const assessment = evaluateLineupBox(ops, operatorBox);
    if (assessment.coverage.total) map.set(item.key, assessment);
  }
  return map;
});
function sortPresetList<T extends {key: string}>(list: T[]): T[] {
  if (!sortByBox.value || !hasAnyBox.value) return list;
  const map = presetBoxMap.value;
  return list
    .slice()
    .sort(
      (a, b) =>
        (map.get(b.key)?.fitScore ?? Number.MIN_SAFE_INTEGER) -
        (map.get(a.key)?.fitScore ?? Number.MIN_SAFE_INTEGER),
    );
}
function presetBoxSummary(key: string): {
  text: string;
  tone: 'warn' | 'ok';
  title: string;
} | null {
  if (!hasAnyBox.value) return null;
  const assess = presetBoxMap.value.get(key);
  if (!assess || !assess.coverage.total) return null;
  if (assess.substitutes.length > 0) {
    const names = assess.substitutes.map((s) => s.op.name).join('、');
    return {
      text: `借${assess.substitutes.length}`,
      tone: 'warn',
      title: `未借用 6★ ${assess.substitutes.length} 名（${names}），自持激活 ${assess.coverage.activated}/${assess.coverage.total}`,
    };
  }
  if (!sortByBox.value) return null;
  return {
    text: `${assess.coverage.activated}/${assess.coverage.total}`,
    tone: 'ok',
    title: `全员本体可用 · 自持激活 ${assess.coverage.activated}/${assess.coverage.total}`,
  };
}
const listedPresets = computed(() =>
  presets.value.map((item) => ({
    ...item,
    boxBadge: presetBoxSummary(item.key),
  })),
);
const pickerGroups = computed(() =>
  [
    {
      id: 'mine' as const,
      label: '我的流派',
      list: listedPresets.value.filter((item) => !item.builtin),
    },
    {
      id: 'presets' as const,
      label: '预设流派',
      list: listedPresets.value.filter((item) => item.builtin),
    },
  ].map(({id, label, list}) => ({
    id,
    label,
    items: sortPresetList(list).map((item) => ({
      key: item.key,
      name: item.plan.name,
      icon: effectivePlanIcon(item.plan),
      accent: presetColor(item),
      modified: item.modified,
      badge: presetUnderReview(item)
        ? '待校订'
        : item.boxBadge
          ? `Box ${item.boxBadge.text}`
          : undefined,
      badgeTitle: presetUnderReview(item)
        ? '上一版攻略，等待校订'
        : item.boxBadge?.title,
      ban: banImpact.value.get(item.key),
    })),
  })),
);
function togglePresetFold(): void {
  updateSetting('collapsePresetBuilds', !settings.collapsePresetBuilds);
}
const actionsOpen = ref(false);
watch(pickerOpen, (open) => {
  if (open) closeBuildMenu();
});
function closeBuildMenu(event?: KeyboardEvent): void {
  if (!actionsOpen.value) return;
  event?.stopPropagation();
  if (
    event ||
    document.getElementById('build-actions')?.contains(document.activeElement)
  ) {
    document
      .getElementById('build-actions-toggle')
      ?.focus({preventScroll: true});
  }
  actionsOpen.value = false;
}
watch(
  [
    () => currentRoute.value.params.id,
    () => currentRoute.value.name,
    () => queryText(routeQuery.value, 'panel'),
  ],
  ([id, name, panel], [previousId, previousName]) => {
    if (id !== previousId || name !== previousName) {
      closeBuildMenu();
      pickerOpen.value = false;
    }
    // 小窗紧凑模式下「分享」收进更多抽屉；桌面端顶栏已外置分享按钮，无需展开更多。
    if (panel === 'share' && compact.value) actionsOpen.value = true;
  },
  {immediate: true},
);

/* ---------- 查看 ---------- */
const p = computed(() => current.value);
const isRun = computed(() => runKey.value === p.value.key);
const viewedStage = ref<string | null>(null);
watch(
  () => p.value.key,
  () => {
    viewedStage.value = null;
  },
  {flush: 'sync'},
);
const selectedStage = computed<string>({
  get() {
    const source = p.value.plan;
    const key = viewedStage.value ?? (isRun.value ? runStageKey.value : null);
    if (key === null && !source.ops.length) {
      const first = source.stages?.find((s) => s.ops.length);
      if (first) return stageKey(first);
    }
    return source.stages?.some((s) => stageKey(s) === key) ? key! : '';
  },
  set(key) {
    const lineup = stageOf(p.value.plan, key) ?? p.value.plan;
    // 只剩历史槽位的阶段仍能查看，同时保留局内正在使用的有效阶段。
    if (isRun.value && activePlanOps(lineup.ops).length) {
      setRun(p.value.key, key);
      viewedStage.value = null;
    } else viewedStage.value = key;
  },
});
const stage = computed(() => stageOf(p.value.plan, selectedStage.value));
const formation = computed(() => stage.value ?? p.value.plan);
const activeSlots = computed(() => activePlanOps(formation.value.ops));
const retiredCount = computed(
  () => formation.value.ops.length - activeSlots.value.length,
);
function toggleCurrentRun(): void {
  if (isRun.value) endRun();
  else {
    setRun(
      p.value.key,
      activeSlots.value.length ? selectedStage.value : undefined,
    );
    viewedStage.value = null;
  }
  closeBuildMenu();
}
const lineupTabs = computed<readonly SubTabItem<0 | 1>[]>(() => [
  {
    id: 0,
    label: compact.value ? '阵容' : stage.value ? '阶段阵容' : '终盘阵容',
  },
  {id: 1, label: compact.value ? '抓牌' : '按等阶抓牌', title: '按等阶抓牌'},
]);
const stageOptions = computed(() => [
  {id: '', label: '成型阵容', count: p.value.plan.ops.length},
  ...(p.value.plan.stages ?? []).map((s) => ({
    id: stageKey(s),
    label: stageLabel(s),
    count: s.ops.length,
  })),
]);
watch(selectedStage, (key, previous) => {
  const index = (id: string) =>
    stageOptions.value.findIndex((item) => item.id === id);
  lineupDir.value = index(key) > index(previous) ? 'next' : 'prev';
});
const base = computed(() =>
  p.value.plan.base ? buildByName(p.value.plan.base) : undefined,
);
const coreBase = computed(() =>
  p.value.plan.base ? CORE_BUILDS[p.value.plan.base] : undefined,
);
const mineCount = computed(
  () => presets.value.filter((item) => !item.builtin).length,
);
const buildOriginLabel = computed(() => {
  if (p.value.plan.skland) return '森空岛导入';
  if (!p.value.builtin) return '我的流派';
  return coreBase.value ? '核心预设' : '补充预设';
});
const accent = computed(() => presetColor(p.value));
function operatorForSlot(slot: PlanOp): Operator {
  const op = PLAN_OPERATOR[slot.name];
  return slot.selectionTier ? {...op, tier: planSlotTier(slot)} : op;
}
const slotEntries = computed(() =>
  formation.value.ops
    .map((slot) => ({slot, operator: operatorForSlot(slot)}))
    .filter(
      (entry): entry is {slot: PlanOp; operator: Operator} => !!entry.operator,
    ),
);
const withAlts = computed(() =>
  slotEntries.value.filter((entry) => entry.slot.alt.length > 0),
);
const lineupMode = ref<0 | 1>(0);
interface GrabItem {
  operator: Operator;
  slot?: PlanOp;
  replaces: string[];
}
const GRAB_STAGES: readonly {
  label: string;
  range: string;
  tiers: readonly number[];
}[] = [
  {label: '前期抓牌', range: 'Ⅰ–Ⅱ 阶', tiers: [1, 2]},
  {label: '中期抓牌', range: 'Ⅲ–Ⅳ 阶', tiers: [3, 4]},
  {label: '后期抓牌', range: 'Ⅴ–Ⅵ 阶', tiers: [5, 6]},
];
const grabStages = computed(() => {
  const mainNames = new Set(activeSlots.value.map((slot) => slot.name));
  const items: GrabItem[] = activeSlots.value.map((slot) => ({
    operator: operatorForSlot(slot),
    slot,
    replaces: [],
  }));
  const altTargets = new Map<string, string[]>();
  for (const slot of activeSlots.value) {
    for (const altName of slot.alt) {
      if (mainNames.has(altName) || !ACTIVE_PLAN_OPERATOR[altName]) continue;
      const list = altTargets.get(altName);
      if (list) {
        if (!list.includes(slot.name)) list.push(slot.name);
      } else {
        altTargets.set(altName, [slot.name]);
      }
    }
  }
  for (const [altName, replaces] of altTargets) {
    items.push({operator: ACTIVE_PLAN_OPERATOR[altName], replaces});
  }
  items.sort(
    (a, b) => a.operator.tier - b.operator.tier || +!!b.slot - +!!a.slot,
  );
  return GRAB_STAGES.map((stage) => ({
    ...stage,
    items: items.filter((item) => stage.tiers.includes(item.operator.tier)),
  })).filter((stage) => stage.items.length > 0);
});
const stats = computed(() =>
  covenantStats(formation.value.ops, formation.value.layers),
);
const bossCheck = computed(() => {
  const leader = runLeader.value;
  if (!leader) return undefined;
  return checkLeaderCounters(
    leader,
    diagnoseLineup(activeSlots.value, stats.value),
  );
});
// 仅精锐计入的盟约由精锐人数产生，可以显示效果，但不是可被 ban 的原生盟约。
const bannable = computed(() =>
  stats.value.map((s) => s.name).filter(isBannableCovenant),
);
/** 这套要用的盟约：终盘阵容里激活的 */
const needs = computed(() => stats.value.filter((s) => s.active));
const heroTagline = computed(
  () =>
    base.value?.tagline ||
    (!needs.value.length
      ? retiredCount.value
        ? `${activeSlots.value.length} 人可用 · ${retiredCount.value} 人已离池`
        : formation.value.ops.length
          ? `${formation.value.ops.length} 名干员`
          : ''
      : ''),
);
/** 已成型盟约的效果；方案里填过层数的按层数代入 */
const effects = computed(() =>
  needs.value.map((s) => {
    const cov = COVENANTS[s.name],
      layers = formation.value.layers[s.name] ?? 0;
    return {
      ...s,
      layers,
      ...covenantEffectCard(cov, layers),
    };
  }),
);
const tips = computed(() =>
  formation.value.note
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean),
);
const longNotes = computed(
  () => formation.value.note.length > 100 || tips.value.length > 3,
);
const notesExpanded = ref(false);
watch([() => p.value.key, selectedStage], () => {
  notesExpanded.value = false;
});
const currentGuide = computed(() => {
  const guide = p.value.plan.skland;
  return guide && isCurrentGuideSeason(guide) ? guide : undefined;
});
const strategies = computed(() =>
  [
    ...new Set([
      p.value.plan.strategy,
      ...(p.value.plan.strategyAlternates ?? []),
    ]),
  ].filter((s) => Object.hasOwn(STRATEGY, s)),
);
const primaryStrategy = computed(() => STRATEGY[p.value.plan.strategy]);
const alternateStrategies = computed(() =>
  strategies.value.filter((name) => name !== p.value.plan.strategy),
);
const planEquipNotes = computed(() => equipNotes(formation.value.ops));
const cost = computed(() => planCost(formation.value.ops));
const coreNames = computed(() =>
  activeSlots.value.filter((s) => s.core).map((s) => s.name),
);
const assignedEquips = computed(() =>
  slotEntries.value.filter(({slot}) => slot.eq.length > 0),
);
const equipment = computed(() => {
  const guide = guideLineupForStage(currentGuide.value, stage.value);
  return [
    ...lineupEquipment(
      activeSlots.value,
      base.value?.equipment,
      guide?.equipment,
    ),
  ];
});
const extraEquipment = computed(() => {
  if (!assignedEquips.value.length) return equipment.value;
  const assigned = new Set(assignedEquips.value.flatMap(({slot}) => slot.eq));
  return equipment.value.filter((name) => !assigned.has(name));
});
function remove(): void {
  removePreset(p.value.key);
  void navigate(buildLocation(current.value.key), true);
}
function restore(): void {
  restorePreset(p.value.key);
}

/* ---------- 盟约被 ban：被 ban 盟约的干员不会出现，给出替代 ---------- */
// 初次查看受禁池影响的阵容时自动展开，之后尊重用户在这套流派中的收起选择。
const manualBanOpen = ref<boolean | null>(null);
// 面板按需挂载，收起再打开时保留玩家展开的盟约及手选替补。
const showAllBans = ref(false);
const banImpact = computed(() => {
  const map = new Map<string, number>();
  if (!runBans.value.length) return map;
  for (const item of presets.value) {
    const count = presetFormation(item).ops.filter((s) =>
      isRunBannedOp(s.name),
    ).length;
    if (count > 0) map.set(item.key, count);
  }
  return map;
});
const hasRelevantBan = computed(
  () =>
    runBanSet.value.size > 0 &&
    bannable.value.some((name) => runBanSet.value.has(name)),
);
const banOpen = computed(() => manualBanOpen.value ?? hasRelevantBan.value);
const forced = ref<Record<string, string>>({});
watch(
  [() => p.value.key, () => runBans.value.join(), selectedStage],
  ([key], [previousKey]) => {
    forced.value = {};
    if (key !== previousKey) manualBanOpen.value = null;
  },
);
const currentBoxAssessment = computed(() => {
  if (presetUnderReview(p.value)) return undefined;
  if (formation.value === presetFormation(p.value))
    return presetBoxMap.value.get(p.value.key);
  if (!hasAnyBox.value) return undefined;
  const assessment = evaluateLineupBox(formation.value.ops, operatorBox);
  return assessment.coverage.total ? assessment : undefined;
});
const boxCheckOpen = ref(false);
const hasBoxDetails = computed(() => {
  const assess = currentBoxAssessment.value;
  return Boolean(
    assess &&
    (assess.substitutes.length > 0 ||
      assess.untrained.length > 0 ||
      boxActionNotice.value ||
      boxActionError.value),
  );
});
const hasReadinessStrip = computed(
  () =>
    Boolean(runLeader.value && bossCheck.value) ||
    Boolean(currentBoxAssessment.value && slotEntries.value.length),
);
const hasEquipment = computed(
  () =>
    equipment.value.length > 0 ||
    planEquipNotes.value.length > 0 ||
    assignedEquips.value.length > 0,
);
const hasLoadout = computed(
  () => strategies.value.length > 0 || hasEquipment.value,
);
const hasPlaybook = computed(() => tips.value.length > 0 || hasLoadout.value);
const boxActionNotice = ref('');
const boxActionError = ref('');
watch(
  () => p.value.key,
  () => {
    boxCheckOpen.value = false;
    boxActionNotice.value = '';
    boxActionError.value = '';
  },
);
function borrowMissingFromBuild(): void {
  const missing = currentBoxAssessment.value?.substitutes ?? [];
  if (!missing.length) return;
  boxActionNotice.value = '';
  boxActionError.value = '';
  try {
    const changed = setOperatorRanks(
      missing.map((item) => item.op.name),
      BOX_RANK_BORROWED,
    );
    if (changed > 0) {
      boxActionNotice.value = `已将 ${missing.map((m) => m.op.name).join('、')} 加入助战（当前 ${boxSeasonBorrowedCount.value}/${BORROW_LIMIT}）。`;
    }
  } catch (error) {
    boxActionError.value =
      error instanceof Error ? error.message : '助战名额已满。';
  }
}

/* ---------- 工具面板；分享链接的片段在显式导入前保留 ---------- */
const activePanel = computed(
  () =>
    queryText(routeQuery.value, 'panel') ||
    (isPlanShareHash(currentRoute.value.hash) ? 'import' : ''),
);
const importOpen = computed(() => activePanel.value === 'import');
const libraryPanel = computed(
  () => importOpen.value || activePanel.value === 'backup',
);
async function openLibraryPanel(name: 'import' | 'backup'): Promise<void> {
  pickerOpen.value = false;
  if (activePanel.value !== name) await updateQuery({panel: name});
  await nextTick();
  if (activePanel.value === name)
    revealDestination(document.getElementById('build-library-heading'));
}
async function closeLibraryPanel(): Promise<void> {
  await updateQuery({
    panel: isPlanShareHash(currentRoute.value.hash) ? 'closed' : null,
  });
  await nextTick();
  document
    .querySelector<HTMLButtonElement>('[aria-controls="build-picker"]')
    ?.focus({preventScroll: true});
}
async function toggleImportPanel(): Promise<void> {
  if (importOpen.value) await closeLibraryPanel();
  else await openLibraryPanel('import');
}
function toggleShare(): void {
  pickerOpen.value = false;
  const closedPanel = isPlanShareHash(currentRoute.value.hash)
    ? 'closed'
    : null;
  void updateQuery({
    panel: activePanel.value === 'share' ? closedPanel : 'share',
  });
}

/* ---------- 导入：分享码 / 链接 ---------- */
const importText = ref('');
const pulling = ref(false);
const pullNotice = ref('');
const pullFailed = ref(false);
let pullRequest: AbortController | undefined;
function resetPull(): void {
  pullRequest?.abort();
  pullRequest = undefined;
  pulling.value = false;
  pullNotice.value = '';
}
watch([() => p.value.key, () => currentRoute.value.fullPath], resetPull);
onUnmounted(resetPull);
async function pullGuide(): Promise<void> {
  const {key, plan} = p.value;
  if (!plan.skland || pulling.value) return;
  const controller = new AbortController();
  pullRequest = controller;
  pulling.value = true;
  pullFailed.value = false;
  pullNotice.value = '';
  try {
    const guide = await fetchSklandGuide(plan.skland.id, controller.signal);
    if (controller.signal.aborted || p.value.key !== key) return;
    const result = applyGuideUpdate(key, guide);
    if (result.status === 'copy') {
      await navigate(buildLocation(result.key));
      routeNotice.value = '已保留本地修改，现在查看独立保存的森空岛新版。';
    } else {
      pullNotice.value =
        result.status === 'unchanged'
          ? '已是森空岛最新版本。'
          : '已更新本地攻略和阵容。';
    }
  } catch (err) {
    if (!controller.signal.aborted) {
      pullFailed.value = true;
      pullNotice.value =
        err instanceof Error ? err.message : '更新失败，请稍后重试。';
    }
  } finally {
    if (pullRequest === controller) pulling.value = false;
  }
}
watch(
  () => currentRoute.value.hash,
  (hash) => {
    if (isPlanShareHash(hash)) {
      importText.value = hash;
    }
  },
  {immediate: true},
);
</script>
<template>
  <div ref="buildWidth" class="builds-shell">
    <BuildPicker
      :collapse-presets="settings.collapsePresetBuilds"
      :open="pickerOpen"
      :groups="pickerOpen ? pickerGroups : []"
      :current-key="p.key"
      :run-key="runKey"
      :has-box="hasAnyBox"
      :sort-by-box="sortByBox"
      @close="pickerOpen = false"
      @select="chooseFromPicker"
      @create="createFromPicker"
      @import="openLibraryPanel('import')"
      @backup="openLibraryPanel('backup')"
      @toggle-presets="togglePresetFold"
      @sort="sortByBox = !sortByBox" />

    <!-- 一级流派库工作台栏：外置「切换流派 / 导入攻略或分享码 / 新建流派」，与下方单套流派详情解耦 -->
    <div v-if="!editing" class="build-hub-bar">
      <div class="build-hub-left">
        <BuildSwitchButton
          :open="pickerOpen"
          :name="p.plan.name"
          :count="presets.length"
          @click="pickerOpen = true" />
        <span
          v-if="!compact"
          :class="['build-origin-badge', {mine: !p.builtin}]">
          {{ buildOriginLabel }}
        </span>
        <span v-if="!compact && mineCount" class="build-mine-stat">
          自建 {{ mineCount }} 套
        </span>
      </div>

      <div class="build-hub-right">
        <button
          type="button"
          :class="['build-hub-btn', {on: importOpen}]"
          :aria-expanded="importOpen"
          aria-controls="build-library-panel"
          @click="toggleImportPanel">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true">
            <path d="M10 3.5v8.5m-3-3 3 3 3-3M4 12.5v3.5h12v-3.5" />
          </svg>
          <span>{{ compact ? '导入' : '导入攻略 / 分享码' }}</span>
        </button>
        <button
          type="button"
          class="build-hub-btn build-hub-create"
          @click="createFromPicker">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true">
            <path d="M10 4.2v11.6M4.2 10h11.6" />
          </svg>
          <span>{{ compact ? '新建' : '新建流派' }}</span>
        </button>
      </div>
    </div>

    <StatusNotice
      v-if="saveErrorMessage"
      tone="warning"
      :message="saveErrorMessage" />

    <Transition name="build-tool">
      <section
        v-if="libraryPanel"
        id="build-library-panel"
        class="build-tool"
        aria-labelledby="build-library-heading">
        <div class="build-tool-clip">
          <div :key="activePanel" class="build-tool-content build-library-card">
            <div class="build-panel-heading">
              <div class="build-panel-title-wrap">
                <h2 id="build-library-heading" tabindex="-1">
                  {{ importOpen ? '导入流派与森空岛攻略' : '流派备份与恢复' }}
                </h2>
                <small v-if="importOpen && !compact">
                  粘贴森空岛链接、分享短链 / 口令或选择单套流派 JSON 文件
                </small>
              </div>
              <button
                type="button"
                class="build-control"
                @click="closeLibraryPanel">
                收起
              </button>
            </div>
            <PlanBackupPanel
              v-if="activePanel === 'backup'"
              id="build-backup" />

            <BuildImportPanel v-if="importOpen" v-model="importText" />
          </div>
        </div>
      </section>
    </Transition>
  </div>

  <PlannerView
    v-if="editing"
    :key="p.key"
    :initial-slot="requestedSlot"
    class="build-page-in"
    @opened-slot="requestedSlot = ''"
    @vue:mounted="onEditorReady"
    @done="completeEdit">
    <template #library>
      <BuildSwitchButton
        :open="pickerOpen"
        :name="p.plan.name"
        @click="pickerOpen = true" />
    </template>
  </PlannerView>

  <div
    v-else
    :key="p.key"
    :class="['build-frame', 'build-page-in', {'build-compact': compact}]"
    :style="{'--c': accent}">
    <!-- 第一视觉焦点：流派身份、核心成型盟约、招募造价与本套主操作 -->
    <header class="build-toolbar" @keydown.esc="closeBuildMenu">
      <div class="build-masthead">
        <div class="build-identity">
          <div class="build-title">
            <PlanEmblem :icon="effectivePlanIcon(p.plan)" />
            <h2 id="build-heading" class="build-name" tabindex="-1">
              {{ p.plan.name }}
            </h2>
            <span v-if="isRun" class="build-badge run">本局使用中</span>
            <span v-if="p.modified" class="build-badge mod">已修改</span>
          </div>
          <p v-if="heroTagline" class="build-caption">
            {{ heroTagline }}
          </p>
        </div>

        <div class="build-primary-actions">
          <button
            v-if="isRun && needs.length"
            type="button"
            class="build-control build-run"
            @click="actions.openCovenant(needs[0].name)">
            {{ compact ? '去抓牌' : '去盟约抓牌' }}
          </button>
          <button
            v-if="
              (!compact && isRun) ||
              (!isRun && !presetUnderReview(p) && hasPlanOperators(p.plan))
            "
            type="button"
            :class="['build-control', {'build-run': !isRun}]"
            @click="toggleCurrentRun">
            <svg
              v-if="!isRun"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true">
              <path d="M5 3.5v9l7-4.5z" />
            </svg>
            {{ isRun ? '结束本局' : '设为本局' }}
          </button>
          <button
            v-if="
              !compact ||
              (!p.builtin &&
                !isRun &&
                (!hasPlanOperators(p.plan) || retiredCount > 0))
            "
            type="button"
            :class="[
              'build-control build-icon-label',
              {'build-run': !isRun && !hasPlanOperators(p.plan)},
            ]"
            @click="editBuild(p.key)">
            <svg
              class="build-action-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <path
                d="m4 13.4 8.9-8.9a1.5 1.5 0 0 1 2.1 0l.5.5a1.5 1.5 0 0 1 0 2.1l-8.9 8.9L4 16zM11.9 5.5l2.6 2.6" />
            </svg>
            编辑
          </button>
          <button
            v-if="!compact"
            type="button"
            class="build-control build-icon-label"
            :class="{on: activePanel === 'share'}"
            :aria-expanded="activePanel === 'share'"
            :aria-controls="activePanel === 'share' ? 'build-share' : undefined"
            @click="toggleShare">
            <svg
              class="build-action-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <circle cx="5" cy="10" r="1.7" />
              <circle cx="14.5" cy="5" r="1.7" />
              <circle cx="14.5" cy="15" r="1.7" />
              <path d="m6.6 9.2 6.3-3.4m-6.3 5 6.3 3.4" />
            </svg>
            {{ activePanel === 'share' ? '收起分享' : '分享' }}
          </button>
          <button
            id="build-actions-toggle"
            type="button"
            class="build-control build-icon-label build-more"
            aria-label="更多流派操作"
            :aria-expanded="actionsOpen"
            aria-controls="build-actions"
            @click="actionsOpen = !actionsOpen">
            <svg
              class="build-action-icon"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true">
              <circle cx="4.5" cy="10" r="1.5" />
              <circle cx="10" cy="10" r="1.5" />
              <circle cx="15.5" cy="10" r="1.5" />
            </svg>
            <span v-if="!compact">更多</span>
            <svg
              v-if="!compact"
              class="build-drawer-chevron"
              viewBox="0 0 12 12"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </button>
        </div>
      </div>

      <!-- 成型盟约目标与阵容造价直接前置到主卡头部，一眼看懂核心羁绊与费用 -->
      <div v-if="activeSlots.length" class="build-hero-meta">
        <div class="bneed">
          <span v-if="needs.length" class="k">成型盟约</span>
          <button
            v-for="s in needs"
            :key="s.name"
            type="button"
            :class="[
              'c',
              {on: s.active, max: s.bonusActive, ban: runBans.includes(s.name)},
            ]"
            :style="{'--c': color(s.name)}"
            :data-cv="s.name"
            data-peek="off"
            @click="actions.openCovenant(s.name)">
            <CovenantIcon :name="s.name" />
            {{ s.name }}
            <small>{{ s.count }}/{{ s.need }}</small>
          </button>
          <button
            v-if="hasRelevantBan || banOpen"
            type="button"
            :class="['bbtn', {on: banOpen}]"
            :aria-expanded="banOpen"
            :aria-controls="banOpen ? 'build-bans' : undefined"
            @click="manualBanOpen = !banOpen">
            禁池替补
          </button>
        </div>

        <div class="build-cost-pills">
          <span class="build-stat-pill">
            <b>{{ activeSlots.length }}</b>
            {{ retiredCount ? '人可用' : '人' }}
            <template v-if="retiredCount">· {{ retiredCount }} 离池</template>
          </span>
          <span class="build-stat-pill">
            招募
            <b>{{ cost.recruit }}</b>
          </span>
          <span v-if="cost.elites" class="build-stat-pill elite">
            精锐
            <b>{{ cost.elites }}</b>
          </span>
        </div>
      </div>

      <div
        id="build-actions"
        :class="['build-drawer', 'build-actions-drawer', {open: actionsOpen}]"
        :inert="!actionsOpen"
        :aria-hidden="!actionsOpen ? 'true' : undefined">
        <div class="build-drawer-inner">
          <div class="build-fold build-actions build-actions-fold">
            <button
              v-if="isRun && compact"
              type="button"
              class="build-control"
              @click="toggleCurrentRun">
              结束本局
            </button>
            <button
              v-if="p.plan.skland"
              type="button"
              class="build-control"
              :disabled="pulling"
              @click="pullGuide">
              {{ pulling ? '正在拉取…' : '拉取更新' }}
            </button>
            <button
              v-if="compact"
              type="button"
              class="build-control build-icon-label"
              :class="{on: activePanel === 'share'}"
              :aria-expanded="activePanel === 'share'"
              :aria-controls="
                activePanel === 'share' ? 'build-share' : undefined
              "
              @click="toggleShare">
              <svg
                class="build-action-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.65"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <circle cx="5" cy="10" r="1.7" />
                <circle cx="14.5" cy="5" r="1.7" />
                <circle cx="14.5" cy="15" r="1.7" />
                <path d="m6.6 9.2 6.3-3.4m-6.3 5 6.3 3.4" />
              </svg>
              {{ activePanel === 'share' ? '收起分享' : '分享' }}
            </button>
            <button
              v-if="
                compact &&
                (p.builtin ||
                  isRun ||
                  (hasPlanOperators(p.plan) && !retiredCount))
              "
              type="button"
              class="build-control build-icon-label"
              @click="editBuild(p.key)">
              <svg
                class="build-action-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.65"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <path
                  d="m4 13.4 8.9-8.9a1.5 1.5 0 0 1 2.1 0l.5.5a1.5 1.5 0 0 1 0 2.1l-8.9 8.9L4 16zM11.9 5.5l2.6 2.6" />
              </svg>
              编辑
            </button>
            <button
              type="button"
              class="build-control build-icon-label"
              @click="duplicateBuild(p.key)">
              <svg
                class="build-action-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.65"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <rect x="7" y="7" width="9" height="9" rx="1.5" />
                <path
                  d="M12.5 7V5A1.5 1.5 0 0 0 11 3.5H5A1.5 1.5 0 0 0 3.5 5v6A1.5 1.5 0 0 0 5 12.5h2" />
              </svg>
              复制副本
            </button>
            <button
              v-if="activeSlots.length"
              type="button"
              class="build-control build-icon-label"
              :class="{on: banOpen}"
              :aria-expanded="banOpen"
              :aria-controls="banOpen ? 'build-bans' : undefined"
              @click="
                manualBanOpen = !banOpen;
                closeBuildMenu();
              ">
              <svg
                class="build-action-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.65"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <circle cx="10" cy="10" r="6.2" />
                <path d="m5.6 14.4 8.8-8.8" />
              </svg>
              盟约禁选
            </button>
            <template
              v-if="coreNames.length && coreNames.length < activeSlots.length">
              <OperatorRequestButton
                :names="coreNames"
                :build-name="p.plan.name"
                label="求核心" />
              <OperatorRequestButton
                :names="activeSlots.map((slot) => slot.name)"
                :build-name="p.plan.name"
                label="求整队" />
            </template>
            <OperatorRequestButton
              v-else-if="activeSlots.length"
              :names="activeSlots.map((slot) => slot.name)"
              :build-name="p.plan.name" />
            <ConfirmButton
              v-if="p.modified"
              label="恢复默认"
              confirm-label="确认恢复"
              tone="neutral"
              :reset-key="`${p.key}:${actionsOpen}`"
              @confirm="restore" />
            <ConfirmButton
              v-if="!p.builtin"
              label="删除"
              confirm-label="确认删除"
              :reset-key="`${p.key}:${actionsOpen}`"
              @confirm="remove" />
          </div>
        </div>
      </div>
    </header>

    <div class="build-detail" @keydown.esc="closeBuildMenu">
      <StatusNotice
        v-if="pullNotice"
        :tone="pullFailed ? 'warning' : 'info'"
        :message="pullNotice" />
      <PlanSharePanel
        v-if="activePanel === 'share'"
        id="build-share"
        class="b-panel-in"
        :plan="p.plan" />

      <StatusNotice
        v-if="presetUnderReview(p)"
        tone="warning"
        message="上一版攻略 · 待校订。当前推荐已暂停，可复制后调整阵容。" />
      <RosterChangeNotice :ops="p.plan.ops" :stages="p.plan.stages" />

      <BuildBanPanel
        v-if="activeSlots.length && banOpen"
        v-model:show-all="showAllBans"
        v-model:forced="forced"
        :plan="p.plan"
        :formation="formation"
        :bannable="bannable"
        :has-relevant-ban="hasRelevantBan"
        @saved="selectBuild" />

      <!-- 战前准备核对带：集中展示账号 Box 缺口助战与本局 Boss 对策覆盖 -->
      <div
        v-if="hasReadinessStrip"
        :class="[
          'build-readiness-row',
          {'is-expanded': boxCheckOpen && hasBoxDetails},
        ]">
        <div
          v-if="currentBoxAssessment && slotEntries.length"
          :class="[
            'b-box-strip',
            {
              warn: currentBoxAssessment.substitutes.length > 0,
              open: boxCheckOpen && hasBoxDetails,
            },
          ]"
          role="group"
          aria-label="当前流派账号 Box 体检">
          <button
            v-if="hasBoxDetails"
            type="button"
            class="b-box-head"
            :aria-expanded="boxCheckOpen"
            aria-controls="build-box-details"
            @click="boxCheckOpen = !boxCheckOpen">
            <span class="b-box-main">
              <span class="b-box-k">Box 体检</span>
              <span class="b-box-stat">
                自持激活
                <b>
                  {{ currentBoxAssessment.coverage.activated }}/{{
                    currentBoxAssessment.coverage.total
                  }}
                </b>
                <template v-if="currentBoxAssessment.coverage.maxed">
                  （满练 {{ currentBoxAssessment.coverage.maxed }}）
                </template>
                <template v-if="currentBoxAssessment.coverage.borrowed">
                  · 已借 {{ currentBoxAssessment.coverage.borrowed }}
                </template>
              </span>
              <span
                v-if="currentBoxAssessment.substitutes.length"
                class="b-box-warn-tag">
                缺 {{ currentBoxAssessment.substitutes.length }} 名未借 6★
              </span>
              <span v-else class="b-box-ready">✓ 全员本体出战</span>
              <span
                v-if="currentBoxAssessment.untrained.length"
                class="b-box-e0-tag">
                精 0 待练 {{ currentBoxAssessment.untrained.length }}
              </span>
            </span>
            <span class="b-box-toggle">
              {{
                boxCheckOpen
                  ? '收起'
                  : currentBoxAssessment.substitutes.length
                    ? '查看 / 借用'
                    : '详情'
              }}
              <i
                :class="['b-box-arrow', {open: boxCheckOpen}]"
                aria-hidden="true">
                ▾
              </i>
            </span>
          </button>
          <div v-else class="b-box-head static">
            <span class="b-box-main">
              <span class="b-box-k">Box 体检</span>
              <span class="b-box-stat">
                自持激活
                <b>
                  {{ currentBoxAssessment.coverage.activated }}/{{
                    currentBoxAssessment.coverage.total
                  }}
                </b>
                <template v-if="currentBoxAssessment.coverage.maxed">
                  （满练 {{ currentBoxAssessment.coverage.maxed }}）
                </template>
                <template v-if="currentBoxAssessment.coverage.borrowed">
                  · 已借 {{ currentBoxAssessment.coverage.borrowed }}
                </template>
              </span>
              <span class="b-box-ready">✓ 全员本体出战</span>
            </span>
          </div>
          <div
            v-if="hasBoxDetails"
            id="build-box-details"
            :class="['build-drawer', 'b-box-drawer', {open: boxCheckOpen}]"
            :inert="!boxCheckOpen"
            :aria-hidden="!boxCheckOpen ? 'true' : undefined">
            <div class="build-drawer-inner">
              <div class="b-box-body">
                <div
                  v-if="currentBoxAssessment.substitutes.length"
                  class="b-box-gaps">
                  <span class="b-box-gap-label">未借 6★（不借将变替补）：</span>
                  <button
                    v-for="item in currentBoxAssessment.substitutes"
                    :key="item.op.name"
                    type="button"
                    :class="['b-box-gap-chip', {core: item.core}]"
                    :title="`${item.op.name} 未持有且未借用${item.backupOperator ? `，将替补为「${item.backupOperator}」` : ''}，点此查看详情`"
                    @click="actions.openDetail('op', item.op.name)">
                    <b>{{ item.core ? '★ ' : '' }}{{ item.op.name }}</b>
                    <small v-if="item.backupOperator">
                      → {{ item.backupOperator }}
                    </small>
                  </button>
                  <button
                    type="button"
                    class="b-box-borrow-btn"
                    @click="borrowMissingFromBuild">
                    {{
                      currentBoxAssessment.substitutes.length > 1
                        ? `全部加入助战 (+${currentBoxAssessment.substitutes.length} · ${boxSeasonBorrowedCount}/${BORROW_LIMIT})`
                        : `加入助战 (${boxSeasonBorrowedCount}/${BORROW_LIMIT})`
                    }}
                  </button>
                </div>
                <p
                  v-if="currentBoxAssessment.untrained.length"
                  class="b-box-untrained">
                  已持有但精 0 未激活：
                  <button
                    v-for="item in currentBoxAssessment.untrained"
                    :key="item.op.name"
                    type="button"
                    class="b-box-e0-link"
                    @click="actions.openDetail('op', item.op.name)">
                    {{ item.op.name }}
                  </button>
                  <small>（拉至精一即享攻防 +5%）</small>
                </p>
                <StatusNotice
                  v-if="boxActionNotice"
                  tone="success"
                  :message="boxActionNotice"
                  dismissible
                  @dismiss="boxActionNotice = ''" />
                <StatusNotice
                  v-if="boxActionError"
                  tone="danger"
                  :message="boxActionError"
                  dismissible
                  @dismiss="boxActionError = ''" />
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="runLeader && bossCheck"
          class="b-box-strip"
          :class="{warn: bossCheck.missing.length > 0}"
          role="group"
          aria-label="当前阵容的本局 Boss 对策">
          <div class="b-box-head static b-boss-head">
            <div class="b-boss-info">
              <span class="b-boss-name">
                <span class="b-box-k">Boss 对策</span>
                <img
                  :src="leaderSrc(runLeader.name)"
                  alt=""
                  width="20"
                  height="20" />
                <b>{{ runLeader.name }}</b>
              </span>
              <span class="b-box-stat" title="按当前阶段阵容的可核对职能计数">
                <template v-if="bossCheck.total">
                  覆盖
                  <b>{{ bossCheck.covered }}/{{ bossCheck.total }}</b>
                </template>
                <template v-else>暂无可核对职能</template>
              </span>
              <RouterLink
                v-for="role in bossCheck.missing"
                :key="role"
                :to="{
                  path: PAGE_PATHS.op,
                  query: {role: idForLabel(ROLE_IDS, role)},
                }"
                :title="`筛选具备${role}职能的干员`"
                class="b-box-warn-tag b-boss-gap">
                缺 {{ role }}
              </RouterLink>
            </div>
            <button
              type="button"
              class="b-box-toggle b-boss-open"
              @click="actions.openLeader(runLeader.name)">
              查看 Boss ▸
            </button>
          </div>
        </div>
      </div>

      <!-- 第二视觉焦点：核心阵容展示台（终盘站位 / 前中后期抓牌路线 + 下位过渡对照） -->
      <section class="build-stage-box" aria-label="当前阵容">
        <div
          v-if="p.plan.stages?.length || slotEntries.length"
          class="formation-tools">
          <BuildStageSwitcher
            v-if="p.plan.stages?.length"
            v-model="selectedStage"
            :items="stageOptions"
            label="查看阵容阶段" />
          <div v-else class="formation-heading">
            <strong class="formation-title">核心成型阵容</strong>
            <span
              v-if="lineupMode === 0 && coreNames.length"
              class="build-legend">
              <i>★</i>
              核心主 C
            </span>
          </div>
          <SubTabs
            v-if="slotEntries.length"
            v-model="lineupMode"
            :items="lineupTabs"
            :level="3"
            inline
            aria-label="阵容视图"
            panel-id="build-lineup-panel"
            attr="bdl"
            @change="(_, dir) => (lineupDir = dir)" />
        </div>

        <div
          v-if="slotEntries.length"
          :key="`${p.key}/${selectedStage}/${lineupMode}`"
          v-bind="subTabPanelAttrs('build-lineup-panel', lineupMode)"
          :class="{'subtab-panel': !!lineupDir}"
          :data-dir="lineupDir || undefined">
          <template v-if="lineupMode === 0">
            <div
              class="tiles build-lineup"
              :style="{'--build-count': slotEntries.length}">
              <OperatorTile
                v-for="entry in slotEntries"
                :key="entry.operator.name"
                :operator="entry.operator"
                :slot-meta="entry.slot"
                :build-base="p.plan.base"
                show-tier
                @edit-retired="editBuild(p.key, entry.slot.name)" />
            </div>

            <div v-if="withAlts.length" class="balt">
              <span class="k">过渡 / 备选</span>
              <div class="balt-list">
                <span
                  v-for="{slot} in withAlts"
                  :key="slot.name"
                  class="balt-row">
                  <button
                    v-for="altName in slot.alt"
                    :key="altName"
                    type="button"
                    class="balt-chip"
                    :data-t="PLAN_OPERATOR[altName]?.tier"
                    :data-op="
                      ACTIVE_PLAN_OPERATOR[altName] ? altName : undefined
                    "
                    :title="
                      ACTIVE_PLAN_OPERATOR[altName]
                        ? undefined
                        : '编辑这个备选所在的槽位'
                    "
                    @click="
                      ACTIVE_PLAN_OPERATOR[altName]
                        ? actions.openDetail('op', altName)
                        : editBuild(p.key, slot.name)
                    ">
                    <img
                      v-if="avatarSrc(altName)"
                      :src="avatarSrc(altName)"
                      alt=""
                      width="20"
                      height="20"
                      loading="lazy" />
                    <i class="tn">
                      {{
                        isSelectablePlanOperator(altName)
                          ? '自选'
                          : TIER_LABELS[PLAN_OPERATOR[altName]?.tier ?? 0]
                      }}
                    </i>
                    <b>{{ altName }}</b>
                    <small v-if="!ACTIVE_PLAN_OPERATOR[altName]">已离池</small>
                  </button>
                  <span class="balt-to">→ 替</span>
                  <button
                    type="button"
                    class="balt-target"
                    @click="
                      ACTIVE_PLAN_OPERATOR[slot.name]
                        ? actions.openDetail('op', slot.name)
                        : editBuild(p.key, slot.name)
                    ">
                    {{ slot.name }}
                  </button>
                </span>
              </div>
            </div>
          </template>

          <div v-else class="bgrab-stages">
            <EmptyState
              v-if="!grabStages.length"
              compact
              message="本阵容的干员均已离开固定池" />
            <section
              v-for="stage in grabStages"
              :key="stage.label"
              class="bgrab-stage">
              <header>
                <b>{{ stage.label }}</b>
                <span class="tag">{{ stage.range }}</span>
              </header>
              <div class="bgrab-items">
                <button
                  v-for="item in stage.items"
                  :key="item.operator.name"
                  type="button"
                  :class="[
                    'bgrab-card',
                    {core: item.slot?.core, alt: !item.slot},
                  ]"
                  :data-t="item.operator.tier"
                  :data-op="item.operator.name"
                  @click="actions.openDetail('op', item.operator.name)">
                  <img
                    v-if="avatarSrc(item.operator.name)"
                    :src="avatarSrc(item.operator.name)"
                    alt=""
                    width="32"
                    height="32"
                    loading="lazy" />
                  <span class="bgrab-info">
                    <span class="bgrab-nm">
                      <i class="tn">{{ TIER_LABELS[item.operator.tier] }}</i>
                      <b>
                        {{ item.slot?.core ? '★ ' : ''
                        }}{{ item.operator.name }}
                      </b>
                    </span>
                    <small v-if="item.slot" class="bgrab-sub">
                      {{
                        [
                          ...(item.slot.elite ? ['精锐'] : []),
                          ...((settings.showSkillRecommendations ||
                            Boolean(item.slot.skill)) &&
                          (resolveOperatorSkill(item.operator.name, {
                            slotSkill: item.slot.skill,
                            buildName: p.plan.base,
                          })?.profile.skills.length ?? 0) > 1
                            ? [
                                `${
                                  resolveOperatorSkill(item.operator.name, {
                                    slotSkill: item.slot.skill,
                                    buildName: p.plan.base,
                                  })!.meta.index
                                }技`,
                              ]
                            : []),
                          ...(item.slot.eq.length
                            ? [item.slot.eq.join('/')]
                            : []),
                        ].join(' · ') || '主力'
                      }}
                    </small>
                    <small v-else class="bgrab-sub alt">
                      ⇄ 过渡/替{{ item.replaces.join('·') }}
                    </small>
                  </span>
                </button>
              </div>
            </section>
          </div>
        </div>
        <EmptyState v-else message="还没有干员，点右上角「编辑」排阵容" />
      </section>

      <!-- 第三视觉焦点：双栏战术看板（左：运营与站位要点 · 右：开局策略与指定配装） -->
      <div
        v-if="hasPlaybook"
        :class="[
          'build-playbook',
          {'single-col': !tips.length || !hasLoadout},
        ]">
        <section
          v-if="tips.length"
          class="build-sec-card build-notes-card"
          aria-label="运营与打法要点">
          <SectionHeading title="运营与站位要点" :level="5" :accent="accent">
            <template v-if="compact && longNotes" #extra>
              <button
                type="button"
                class="build-note-expand"
                :aria-expanded="notesExpanded"
                aria-controls="formation-notes-body"
                @click="notesExpanded = !notesExpanded">
                {{ notesExpanded ? '收起' : '展开全文' }}
              </button>
            </template>
          </SectionHeading>
          <ol
            id="formation-notes-body"
            :key="selectedStage"
            :class="[
              'qsteps',
              'b-panel-in',
              {'notes-clamped': compact && longNotes && !notesExpanded},
            ]">
            <li v-for="(tip, index) in tips" :key="index">
              <GlossaryText
                :text="tip"
                :focusable="!(compact && longNotes && !notesExpanded)" />
            </li>
          </ol>
        </section>

        <div v-if="hasLoadout" class="build-loadout-col">
          <section
            v-if="strategies.length"
            class="build-sec-card"
            data-key="strategies">
            <SectionHeading title="推荐策略" :level="5" :accent="accent" />
            <div v-if="primaryStrategy" class="build-primary-st">
              <div class="build-st-head">
                <Chip kind="st" :name="p.plan.strategy" />
                <span class="tag t">{{ primaryStrategy.skill }}</span>
              </div>
              <p class="b-st-fx" v-html="fx(primaryStrategy.effect)"></p>
            </div>
            <div v-else class="row">
              <Chip
                v-for="name in strategies"
                :key="name"
                kind="st"
                :name="name" />
            </div>
            <div
              v-if="primaryStrategy && alternateStrategies.length"
              class="build-alt-st">
              <span class="k">备选</span>
              <div class="row">
                <Chip
                  v-for="name in alternateStrategies"
                  :key="name"
                  kind="st"
                  :name="name" />
              </div>
            </div>
          </section>

          <section
            v-if="hasEquipment"
            class="build-sec-card"
            data-key="equipment">
            <SectionHeading title="核心配装分配" :level="5" :accent="accent" />
            <!-- 优先展示「谁带什么装备」，对局中一眼定位主 C 配装 -->
            <div v-if="assignedEquips.length" class="b-eq-assign">
              <div
                v-for="{slot} in assignedEquips"
                :key="slot.name"
                class="b-eq-slot">
                <button
                  type="button"
                  class="b-eq-op"
                  @click="
                    ACTIVE_PLAN_OPERATOR[slot.name]
                      ? actions.openDetail('op', slot.name)
                      : editBuild(p.key, slot.name)
                  ">
                  <img
                    v-if="avatarSrc(slot.name)"
                    :src="avatarSrc(slot.name)"
                    alt=""
                    width="20"
                    height="20"
                    loading="lazy" />
                  <span>{{ slot.name }}</span>
                </button>
                <i class="b-eq-arrow" aria-hidden="true">→</i>
                <div class="b-eq-chips">
                  <Chip
                    v-for="(eqName, index) in slot.eq"
                    :key="index"
                    kind="eq"
                    :name="eqName" />
                </div>
              </div>
            </div>

            <div v-if="extraEquipment.length" class="build-extra-eq">
              <span v-if="assignedEquips.length" class="k">通用可选装备</span>
              <div class="row">
                <Chip
                  v-for="name in extraEquipment"
                  :key="name"
                  kind="eq"
                  :name="name" />
              </div>
            </div>

            <ul v-if="planEquipNotes.length" class="b-eq-notes">
              <li
                v-for="(note, index) in planEquipNotes"
                :key="index"
                :class="note.kind">
                <b>{{ note.op }}</b>
                <GlossaryText :text="note.text" />
              </li>
            </ul>
          </section>
        </div>
      </div>

      <!-- 第四层：按需深读（森空岛快照与已激活盟约具体词条） -->
      <SklandGuideDetails
        v-if="p.plan.skland"
        :key="p.key"
        :guide="p.plan.skland"
        :plan-name="p.plan.name" />
      <details
        v-if="effects.length"
        class="bfx bfx-fold"
        :open="!isFloatingWindow">
        <summary>
          盟约效果详情
          <span class="hint">已成型 {{ effects.length }} 个</span>
        </summary>
        <div class="fxg">
          <article
            v-for="(c, i) in effects"
            :key="c.name"
            :class="['fxc', 'on', {max: c.bonusActive}]"
            :style="{'--c': color(c.name), animationDelay: i * 0.05 + 's'}">
            <header>
              <button
                type="button"
                class="n"
                :data-cv="c.name"
                data-peek="off"
                :title="`查看${c.name}盟约页`"
                @click="actions.openCovenant(c.name)">
                <CovenantIcon :name="c.name" />
                {{ c.name }}
              </button>
              <span class="need">{{ c.need }} 人</span>
              <span class="mine" :title="c.members.join('、')">
                {{ c.count }} / {{ c.need }}
                <template v-if="c.layers">· {{ c.layers }} 层</template>
              </span>
            </header>
            <p v-html="c.effect"></p>
            <p v-if="c.bonus" class="bn">
              <span :class="['tag', c.bonusActive ? 'a' : '']">
                {{ c.bonusActive ? '已强化' : c.bonusLabel }}
              </span>
              <span v-html="c.bonus"></span>
            </p>
          </article>
        </div>
      </details>
    </div>
  </div>
</template>

<style scoped>
/* ---------- 一级流派库工作台栏（切换 / 导入 / 新建） ---------- */
.builds-shell {
  display: grid;
  gap: 8px;
  min-width: 0;
  margin-bottom: 10px;
}
.builds-shell:empty {
  display: none;
}
.build-hub-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  min-width: 0;
}
.build-hub-left,
.build-hub-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.build-hub-right {
  margin-inline-start: auto;
}
.build-origin-badge {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink2);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.build-origin-badge.mine {
  border-color: color-mix(in srgb, var(--teal) 40%, var(--line));
  background: var(--teal-soft);
  color: var(--teal);
}
.build-mine-stat {
  font-size: 12px;
  color: var(--ink3);
  white-space: nowrap;
}
.build-hub-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 36px;
  padding: 0 11px;
  border: 1px solid var(--line2);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--ink);
  font: 600 13px / 1.2 var(--fb);
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    color 150ms ease,
    transform 150ms var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.build-hub-btn svg {
  flex: none;
  width: 15px;
  height: 15px;
}
.build-hub-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.build-hub-btn.on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.build-hub-create {
  border-color: color-mix(in srgb, var(--teal) 45%, var(--line2));
  background: color-mix(in srgb, var(--teal) 8%, var(--surface));
  color: var(--teal);
}
.build-hub-create:hover {
  border-color: var(--teal);
  background: color-mix(in srgb, var(--teal) 14%, var(--surface));
  color: var(--teal);
}
.build-hub-btn:active {
  transform: scale(0.965);
  transition-duration: 60ms;
}
.build-hub-btn:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.build-library-card {
  padding: 10px 12px;
  border: 1px solid var(--line2);
  border-radius: var(--r-md);
  background: var(--surface);
  box-shadow: var(--qr-card-shadow);
}
.build-library-card :deep(.pl-panel.bimp) {
  padding: 0;
  border: 0;
  background: transparent;
}
.build-panel-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  min-width: 0;
}
.build-panel-title-wrap small {
  font-size: 12px;
  color: var(--ink3);
}

.build-drawer-chevron {
  flex: none;
  margin-left: 1px;
  opacity: 0.78;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
[aria-expanded='true'] > .build-drawer-chevron {
  transform: rotate(180deg);
}

/* 通用折叠抽屉动效：更多操作与 Box 体检共用 */
.build-drawer {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  pointer-events: none;
  transition:
    grid-template-rows 210ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 150ms ease,
    margin-top 210ms cubic-bezier(0.22, 1, 0.36, 1);
}
.build-drawer.open {
  grid-template-rows: 1fr;
  opacity: 1;
  pointer-events: auto;
}
.build-drawer-inner {
  min-height: 0;
  overflow: hidden;
}
.build-drawer .build-fold,
.build-drawer .b-box-body {
  transform: translateY(-4px);
  transition: transform 210ms cubic-bezier(0.22, 1, 0.36, 1);
}
.build-drawer.open .build-fold,
.build-drawer.open .b-box-body {
  transform: translateY(0);
}
.build-actions-drawer {
  padding-inline: 0;
}
.build-actions-fold {
  margin-top: 8px;
}
@keyframes build-panel-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
.b-panel-in {
  animation: build-panel-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* ---------- 流派主容器与第一视觉焦点（Hero Header） ---------- */
.build-frame {
  --build-inset: 16px;
  min-width: 0;
  border: 1px solid var(--line);
  border-top: 3px solid var(--c);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--qr-card-shadow);
}
.build-toolbar {
  display: grid;
  gap: 0;
  min-width: 0;
  padding: 12px var(--build-inset) 11px;
  border-radius: calc(var(--r-lg) - 2px) calc(var(--r-lg) - 2px) 0 0;
  border-bottom: 1px solid var(--line);
  background: linear-gradient(
    112deg,
    color-mix(in srgb, var(--c) 10%, var(--surface)),
    var(--surface) 78%
  );
}
.build-masthead {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 8px 12px;
  min-width: 0;
}
.build-identity {
  flex: 1 1 200px;
  min-width: 0;
  max-width: 100%;
}
.build-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  max-width: 100%;
}
.build-name {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  font: 400 28px / 1.16 var(--fd);
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.build-badge {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.45;
  white-space: nowrap;
}
.build-badge.run {
  background: var(--teal);
  color: #fff;
}
.build-badge.mod {
  background: color-mix(in srgb, var(--c) 14%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--c) 40%, var(--line));
  color: var(--c);
}
.build-caption {
  margin: 4px 0 0 42px;
  color: var(--ink2);
  font-size: 12.5px;
  line-height: 1.4;
}
.build-hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed color-mix(in srgb, var(--c) 22%, var(--line));
}
.build-hero-meta .bneed {
  margin: 0;
  gap: 5px 6px;
}
.build-hero-meta .bneed > .k {
  font-weight: 600;
}
.build-hero-meta .bneed .c {
  min-height: 32px;
}
.build-cost-pills {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-inline-start: auto;
}
.build-stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 82%, var(--surface2));
  color: var(--ink2);
  font-size: 12px;
  white-space: nowrap;
}
.build-stat-pill b {
  font: 700 13px var(--fn);
  color: var(--ink);
}
.build-stat-pill.elite {
  border-color: color-mix(in srgb, var(--accent) 36%, var(--line));
  background: var(--accent-soft);
  color: var(--accent);
}
.build-stat-pill.elite b {
  color: var(--accent);
}

.build-primary-actions,
.build-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 6px;
}
.build-primary-actions {
  flex: 0 0 auto;
  max-width: 100%;
  margin-inline-start: auto;
  justify-content: flex-end;
}
.build-icon-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
.build-action-icon {
  flex: none;
  width: 16px;
  height: 16px;
}
.build-control {
  min-height: 34px;
  padding: 4px 10px;
  border: 1px solid var(--line2);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color 150ms ease,
    color 150ms ease,
    background-color 150ms ease,
    transform 160ms var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.build-control:active:not(:disabled) {
  transform: scale(0.965);
  transition-duration: 60ms;
}
.build-control:hover,
.build-control.on,
.build-control[aria-expanded='true'] {
  border-color: var(--c, var(--accent));
  color: var(--c, var(--accent));
}
.build-control.on {
  background: color-mix(in srgb, var(--c, var(--accent)) 10%, var(--surface));
  font-weight: 600;
}
.build-control.build-run {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding-inline: 12px;
  border-color: transparent;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 700;
}
@supports (color: contrast-color(red)) {
  .build-control.build-run {
    --run-fill: color-mix(in srgb, var(--c) 86%, #111);
    background: var(--run-fill);
    color: contrast-color(var(--run-fill));
  }
}
.build-run svg {
  width: 15px;
  height: 15px;
}
.build-more {
  border-color: var(--line);
  background: color-mix(in srgb, var(--surface) 72%, transparent);
  color: var(--ink2);
}
.build-control:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.build-fold {
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface2);
}

/* ---------- 正文动线容器 ---------- */
.build-detail {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding: 12px var(--build-inset) 16px;
}

/* 战前准备核对带：宽屏并排展示 Box 与 Boss，展开详情时自动通栏 */
.build-readiness-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
@container quickref-view (min-width: 780px) {
  .build-readiness-row:not(.is-expanded):has(> :nth-child(2)) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* ---------- 第二视觉焦点：核心阵容舞台 ---------- */
.build-stage-box {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--surface2) 55%, var(--surface));
}
.formation-tools,
.build-panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.formation-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  margin-bottom: 10px;
}
.formation-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
}
.formation-title {
  font-size: 14px;
  color: var(--ink);
}
.build-stage-box .balt {
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed var(--line);
}
.build-panel-heading {
  margin: 0 0 8px;
}
.build-panel-heading h2 {
  margin: 0;
  font-size: 14.5px;
}
.build-tool {
  display: grid;
  grid-template-rows: 1fr;
}
.build-tool-clip {
  min-height: 0;
}
.build-tool-enter-active .build-tool-clip,
.build-tool-leave-active .build-tool-clip {
  overflow: clip;
}
.build-tool-content :deep(.bimp) {
  margin-bottom: 0;
  animation: none;
}
.build-name,
.build-panel-heading h2,
.build-page-in :deep(.pl-bar) {
  --anchor-gap: 6px;
  scroll-margin-block-start: var(--anchor-gap);
}

/* 按等阶抓牌：宽屏左→中→右三阶递进动线 */
@container quickref-view (min-width: 780px) {
  .bgrab-stages:has(> :nth-child(2)) {
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    align-items: stretch;
  }
  .bgrab-stage {
    align-content: start;
    background: var(--surface);
  }
}

@media (prefers-reduced-motion: no-preference) {
  :global(:root:not([data-motion='reduce']) .build-tool-enter-active),
  :global(:root:not([data-motion='reduce']) .build-tool-leave-active) {
    transition:
      grid-template-rows 200ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 150ms ease;
  }
  .build-tool-enter-from,
  .build-tool-leave-to {
    grid-template-rows: 0fr;
    opacity: 0;
  }
  .build-page-in,
  .build-tool-content {
    animation: build-content-arrive 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
}
@keyframes build-content-arrive {
  from {
    opacity: 0.35;
    transform: translateY(6px);
  }
}
:global(:root[data-motion='reduce'] .build-page-in),
:global(:root[data-motion='reduce'] .build-tool-content) {
  animation: none;
}
:global(:root[data-motion='reduce'] .build-tool) {
  grid-template-rows: 1fr;
  opacity: 1;
}

.build-compact .build-masthead {
  align-items: center;
  gap: 6px;
}
.build-compact .build-toolbar {
  padding: 7px var(--build-inset);
}
.build-compact .build-identity {
  flex: 1 1 165px;
}
.build-compact .build-primary-actions {
  flex-wrap: nowrap;
  gap: 5px;
}
.build-compact .build-title {
  --emblem-size: 27px;
}
.build-compact .build-caption {
  margin-inline-start: 35px;
  font-size: 11.5px;
}
.build-compact .build-name {
  font-size: clamp(18px, 4.5vw, 22px);
}
.build-compact .build-hero-meta {
  margin-top: 6px;
  padding-top: 6px;
  gap: 5px 8px;
}
.build-compact .build-more {
  width: 36px;
  height: 36px;
  padding: 0;
}
.build-compact .build-detail {
  gap: 10px;
  padding-top: 9px;
}
.build-compact .build-stage-box {
  padding: 8px 9px;
}

.build-legend {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11.5px;
  color: var(--ink3);
}
.build-legend i {
  font-style: normal;
  color: var(--accent);
}
.build-lineup {
  display: grid;
  --build-tile-min: 64px;
  grid-template-columns: repeat(
    auto-fit,
    minmax(min(100%, var(--build-tile-min)), 1fr)
  );
  gap: 6px;
  width: min(
    100%,
    calc(var(--build-count) * 108px + (var(--build-count) - 1) * 6px)
  );
}
.build-lineup :deep(> .tile) {
  width: 100%;
  min-width: 0;
  max-width: 108px;
  padding: 5px 4px 4px;
  gap: 4px;
  background: var(--surface);
}
.build-lineup :deep(.tile-avatar > img) {
  width: 49px;
  height: 49px;
}
.build-lineup :deep(.tile.core::after) {
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}
/* 完整展示长干员名：均衡折行、不截断省略，同时保持同排头像顶对齐、色条底对齐 */
.build-lineup :deep(.tile-name) {
  white-space: normal;
  overflow: visible;
  text-overflow: clip;
  overflow-wrap: anywhere;
  text-wrap: balance;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.24;
  min-height: 1.24em;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 0 auto;
}
.build-lineup :deep(.dots) {
  margin-top: auto;
}
/* 紧凑名单保留完整姓名。九人阶段在 390px 竖屏可以排成两行，在 640px 横窗能排一行。 */
.build-compact .build-lineup {
  --build-tile-min: 58px;
  gap: 4px;
}
.build-compact .build-lineup :deep(> .tile) {
  padding: 4px 2px 3px;
  gap: 3px;
}

/* ---------- 第三视觉焦点：双栏战术看板（独立卡片分区，重点分明） ---------- */
.build-playbook {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.build-playbook.single-col {
  grid-template-columns: minmax(0, 1fr);
}
.build-loadout-col {
  display: grid;
  gap: 12px;
  align-content: start;
  min-width: 0;
}
.build-sec-card {
  display: grid;
  gap: 9px;
  align-content: start;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
}
.build-notes-card {
  border-inline-start: 3px solid var(--c);
}
.build-note-expand {
  min-height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-xs);
  background: transparent;
  font: 600 12px var(--fb);
  color: var(--teal);
  cursor: pointer;
}
.build-note-expand:hover {
  background: var(--teal-soft);
}
.build-note-expand:focus-visible {
  outline: 2px solid var(--teal);
  outline-offset: 2px;
}
.build-detail .qsteps {
  gap: 8px;
}
.build-detail .qsteps li {
  color: var(--ink);
  line-height: 1.65;
}
/* 小窗长运营说明默认保留前 3 条，点展开全文查看完整细节 */
.qsteps.notes-clamped > li:nth-child(n + 4) {
  display: none;
}

.build-primary-st {
  display: grid;
  gap: 6px;
}
.build-st-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.build-detail .b-st-fx {
  margin: 0;
  padding: 7px 10px;
  border-radius: var(--r-sm);
  border-inline-start: 3px solid var(--teal);
  background: var(--surface2);
  color: var(--ink);
  font-size: 12.5px;
  line-height: 1.6;
}
.build-alt-st,
.build-extra-eq {
  display: grid;
  gap: 5px;
}
.build-alt-st > .k,
.build-extra-eq > .k {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ink3);
}
.build-sec-card .b-eq-assign {
  margin-top: 0;
  gap: 6px;
}
.build-sec-card .b-eq-slot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: var(--r-sm);
  background: var(--surface2);
}
.build-sec-card .b-eq-op {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 2px 8px 2px 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-inner);
  background: var(--surface);
  color: var(--ink);
  font: 600 12.5px var(--fb);
  cursor: pointer;
}
.build-sec-card .b-eq-op img {
  flex: none;
  border-radius: var(--r-2xs);
  background: var(--tc, var(--surface2));
}
.build-sec-card .b-eq-arrow {
  color: var(--ink3);
  font-style: normal;
}
.build-sec-card .b-eq-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.build-extra-eq:not(:first-child) {
  padding-top: 7px;
  border-top: 1px dashed var(--line);
}

.build-detail .bfx-fold > summary {
  padding: 5px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: var(--surface2);
  color: var(--ink2);
  transition:
    border-color 150ms ease,
    color 150ms ease;
}
.build-detail .bfx-fold > summary:hover {
  border-color: var(--c);
  color: var(--ink);
}

@container quickref-view (min-width: 590px) {
  .build-lineup {
    --build-tile-min: 62px;
  }
}
@container quickref-view (max-width: 740px) {
  .build-playbook {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .build-loadout-col {
    gap: 10px;
  }
}
@media (max-height: 600px), (max-width: 600px) {
  .builds-shell {
    margin-bottom: 7px;
    gap: 6px;
  }
  .build-hub-btn {
    min-height: 34px;
    padding-inline: 9px;
    font-size: 12.5px;
    gap: 4px;
  }
  .build-frame {
    --build-inset: 10px;
  }
  .build-toolbar {
    padding-block: 8px;
  }
  .build-detail {
    gap: 8px;
    padding-top: 8px;
  }
  .build-sec-card {
    padding: 9px 10px;
    gap: 7px;
  }
  .build-lineup :deep(.tile-avatar > img) {
    width: 46px;
    height: 46px;
  }
}
@container quickref-view (max-width: 520px) {
  .build-control {
    padding-inline: 8px;
    font-size: 12.5px;
  }
  .build-cost-pills {
    margin-inline-start: 0;
  }
}
@container quickref-view (max-width: 390px) {
  .build-masthead {
    gap: 5px 6px;
  }
  .build-control {
    padding-inline: 7px;
  }
}

.b-box-strip {
  display: grid;
  margin: 0;
  border: 1px solid color-mix(in srgb, var(--teal) 28%, var(--line));
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--teal) 5%, var(--surface2));
  font-size: 12px;
  overflow: hidden;
}
.b-box-strip.warn {
  border-color: color-mix(in srgb, var(--warning) 45%, var(--line));
  background: color-mix(in srgb, var(--warning) 6%, var(--surface2));
}
.b-box-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  width: 100%;
  min-height: 36px;
  padding: 5px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.b-box-head.static {
  cursor: default;
}
.b-box-head:not(.static):hover {
  background: color-mix(in srgb, var(--accent) 5%, transparent);
}
.b-boss-head {
  box-sizing: border-box;
  flex-wrap: nowrap;
  min-width: 0;
  padding-block: 0;
}
.b-boss-info {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  white-space: nowrap;
}
.b-boss-info > * {
  flex: none;
}
.b-boss-name,
.b-boss-gap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.b-boss-name img {
  flex: none;
  border-radius: var(--r-2xs);
  object-fit: cover;
}
.b-boss-gap,
.b-boss-open {
  min-height: 34px;
  text-decoration: none;
}
.b-box-toggle.b-boss-open {
  flex: none;
  padding: 0 3px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--accent) 65%, var(--ink));
  cursor: pointer;
}
.b-box-warn-tag.b-boss-gap {
  color: var(--ink);
}
.b-boss-gap:focus-visible,
.b-boss-open:focus-visible {
  outline-offset: -2px;
}
.b-boss-gap:hover,
.b-boss-open:hover {
  text-decoration: underline;
}
@media (height > 600px) {
  @container quickref-view (max-width: 520px) {
    .b-boss-head {
      flex-wrap: wrap;
      row-gap: 2px;
    }
    .b-boss-info {
      flex: 1 1 200px;
      flex-wrap: wrap;
      row-gap: 2px;
      overflow: visible;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .b-boss-info > * {
      max-width: 100%;
    }
  }
}
.b-box-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
}
.b-box-k {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: var(--r-2xs);
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink2);
}
.b-box-stat {
  color: var(--ink2);
}
.b-box-stat b {
  font-family: var(--fn);
  color: var(--ink);
}
.b-box-ready {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--success);
}
.b-box-warn-tag {
  font-size: 11.5px;
  font-weight: 700;
  padding: 0 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--warning) 16%, transparent);
  color: var(--warning);
}
.b-box-e0-tag {
  font-size: 11.5px;
  color: var(--ink3);
}
.b-box-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--accent);
  white-space: nowrap;
}
.b-box-arrow {
  display: inline-block;
  font-style: normal;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.b-box-arrow.open {
  transform: rotate(180deg);
}
.b-box-body {
  display: grid;
  gap: 7px;
  padding: 8px 10px 9px;
  border-top: 1px solid color-mix(in srgb, var(--line) 80%, transparent);
}
.b-box-gaps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.b-box-gap-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
}
.b-box-gap-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  padding: 2px 8px;
  border: 1px dashed color-mix(in srgb, var(--accent) 55%, var(--line2));
  border-radius: var(--r-inner);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.b-box-gap-chip.core {
  border-style: solid;
  border-color: var(--accent);
}
.b-box-gap-chip small {
  font-size: 11px;
  color: var(--ink3);
}
.b-box-borrow-btn {
  margin-left: auto;
  min-height: 34px;
  padding: 0 11px;
  border: 1px solid var(--accent);
  border-radius: var(--r-sm);
  background: var(--accent);
  color: var(--accent-ink);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.b-box-borrow-btn:hover {
  filter: brightness(1.06);
}
.b-box-untrained {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-size: 12px;
  color: var(--ink2);
}
.b-box-untrained small {
  color: var(--ink3);
}
.b-box-e0-link {
  min-height: 34px;
  padding: 1px 6px;
  border: 1px solid var(--line2);
  border-radius: var(--r-xs);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}
.b-box-e0-link:hover {
  border-color: var(--accent);
  color: var(--accent);
}
@media (max-height: 600px) {
  .b-box-head {
    min-height: 34px;
    padding: 4px 9px;
  }
  .b-boss-head {
    gap: 4px;
    padding-block: 0;
    padding-inline: 6px;
  }
  .b-box-body {
    padding: 6px 9px 7px;
    gap: 5px;
  }
}
@container quickref-view (max-width: 560px) {
  .b-box-borrow-btn {
    margin-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .b-box-arrow,
  .build-drawer-chevron,
  .build-drawer,
  .build-drawer .build-fold,
  .build-drawer .b-box-body,
  .build-control,
  .build-hub-btn {
    transition: none;
  }
  .b-panel-in {
    animation: none;
  }
}
:global(:root[data-motion='reduce'] .b-box-arrow),
:global(:root[data-motion='reduce'] .build-drawer-chevron),
:global(:root[data-motion='reduce'] .build-drawer),
:global(:root[data-motion='reduce'] .build-drawer .build-fold),
:global(:root[data-motion='reduce'] .build-drawer .b-box-body),
:global(:root[data-motion='reduce'] .build-control),
:global(:root[data-motion='reduce'] .build-hub-btn) {
  transition: none !important;
}
:global(:root[data-motion='reduce'] .b-panel-in) {
  animation: none !important;
}
</style>
