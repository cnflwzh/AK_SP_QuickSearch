<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowReactive, watch, type ObjectDirective} from 'vue';
import {useRouter} from 'vue-router';
import LiveStatus from '../../lib/ui/LiveStatus.vue';
import {
  ADDITIONAL_OPERATORS,
  OPERATORS,
  OPERATOR_TYPES,
  OPERATOR_TRIGGERS,
  COMBAT_ROLE_LABELS,
  matchesOperatorTrigger,
  operatorRolesAtElite,
  EQUIP,
  EQUIPMENT,
  EQUIPMENT_RECIPES,
  STRATEGIES,
  ALL_COVENANTS,
  TIERS,
  TIER_LABELS,
  STRATEGY_CATEGORIES,
  isCoreCovenant,
} from '../../../data/index.ts';
import {
  analyzeCraftMaterials,
  craftStatusByEquipment,
  SEASON_CRAFT_MATERIALS,
} from '../../lib/numbers/equipmentCraft.ts';
import {equipIconSrc} from '../../lib/ui/assets.ts';
import {queryText, rosterOperator} from '../../router/location.ts';
import {cardLocation, routeQuery, updateQuery} from '../../router/navigation.ts';
import {settings} from '../../lib/settings/index.ts';
import {state, useQuickrefActions} from '../state.ts';
import {
  inRunAny,
  isRunBannedOp,
  run,
  runBans,
  runEquipMaterials,
  runEquipRecommended,
  runStrategies,
  resolveRunOperatorSkill,
} from '../planStore.ts';
import {useCatalogEntrance} from '../catalogEntrance.ts';
import Segmented from '../components/Segmented.vue';
import SelectInput, {type SelectOption} from '../components/SelectInput.vue';
import StickyToolbar from '../components/StickyToolbar.vue';
import SubTabs, {
  subTabPanelAttrs,
  type SubTabDirection,
  type SubTabItem,
} from '../components/SubTabs.vue';
import EmptyState from '../components/EmptyState.vue';
import SectionHeading from '../components/SectionHeading.vue';
import OperatorCard from '../components/OperatorCard.vue';
import EquipmentCard from '../components/EquipmentCard.vue';
import StrategyCard from '../components/StrategyCard.vue';
import OperatorRosterSources, {
  type RosterSource,
} from '../components/OperatorRosterSources.vue';
const props = defineProps<{kind: 'op' | 'eq' | 'st'}>();
const rosterSource = ref<RosterSource>('fixed');
const rosterDir = ref<SubTabDirection>('');
const rosterTarget = computed(() => {
  if (props.kind !== 'op' || routeQuery.value.q) return;
  return rosterOperator(queryText(routeQuery.value, 'roster'));
});
watch(
  rosterTarget,
  (target) => {
    if (target)
      rosterSource.value =
        target.source === 'reserve' ? 'substitute' : 'selectable';
  },
  {immediate: true},
);
function switchRoster(direction: SubTabDirection): void {
  rosterDir.value = direction;
  if (rosterTarget.value) void updateQuery({roster: null}, true);
}
const opTierDir = ref<SubTabDirection>('');
const eqTierDir = ref<SubTabDirection>('');
const stDir = ref<SubTabDirection>('');
const vEnter = useCatalogEntrance();
const actions = useQuickrefActions();
const router = useRouter();

const opTierTabs: readonly SubTabItem<number>[] = [
  '全部',
  ...TIER_LABELS.slice(1),
].map((label, id) => ({id, label}));
const eqTierTabs: readonly SubTabItem<number>[] = [
  '全部',
  ...TIER_LABELS.slice(1),
  '组合',
].map((label, id) => ({id, label}));
const stCategoryTabs: readonly SubTabItem<number>[] = STRATEGY_CATEGORIES.map(
  (label, id) => ({id, label}),
);
const opCovenantOptions: readonly SelectOption<string>[] = [
  {value: '', label: '全部盟约'},
  ...ALL_COVENANTS.map((name) => ({value: name, label: name})),
];
const opTriggerOptions: readonly SelectOption<string>[] = [
  {value: '', label: '全部触发时机'},
  ...OPERATOR_TRIGGERS.map(([label]) => ({value: label, label})),
];
const opTypeOptions: readonly SelectOption<string>[] = [
  {value: '', label: '全部特质类型'},
  ...OPERATOR_TYPES.map((name) => ({value: name, label: name})),
];
const opRoleOptions: readonly SelectOption<string>[] = [
  {value: '', label: '全部实战职能'},
  ...COMBAT_ROLE_LABELS.map((role) => ({value: role, label: role})),
];

/* ---------- 干员 ---------- */
const onlyRunOps = ref(false);
// 先保留可搜索的轻量卡片，靠近视口后才创建包含多个响应式依赖的完整卡片。
// 已加载的卡片不卸载，避免返回详情或滚动时反复改变布局。
const mountedOperators = shallowReactive(new Set<string>());
const pendingOperators = new Set<HTMLElement>();
function activateOperator(element: HTMLElement): void {
  // 浏览器查找选区和键盘焦点不能随占位节点被替换而消失。
  const selection = window.getSelection();
  if (element.contains(document.activeElement) || (selection?.rangeCount && selection.containsNode(element, true))) {
    pendingOperators.add(element);
    return;
  }
  pendingOperators.delete(element);
  if (element.dataset.op) mountedOperators.add(element.dataset.op);
  operatorObserver?.unobserve(element);
}
function activatePendingOperators(): void {
  for (const element of pendingOperators) {
    if (element.isConnected) activateOperator(element);
    else pendingOperators.delete(element);
  }
}
function onOperatorFocusOut(): void {
  if (pendingOperators.size) queueMicrotask(activatePendingOperators);
}
const operatorObserver: IntersectionObserver | undefined = typeof IntersectionObserver === 'undefined'
  ? undefined
  : new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        activateOperator(element);
      }
    }, {rootMargin: '600px 0px'});
const vLazyOperator: ObjectDirective<HTMLElement> = {
  mounted(element) {
    if (operatorObserver) operatorObserver.observe(element);
    else if (element.dataset.op) mountedOperators.add(element.dataset.op);
  },
  beforeUnmount(element) {
    operatorObserver?.unobserve(element);
    pendingOperators.delete(element);
  },
};
onMounted(() => {
  document.addEventListener('selectionchange', activatePendingOperators);
});
onBeforeUnmount(() => {
  operatorObserver?.disconnect();
  document.removeEventListener('selectionchange', activatePendingOperators);
});
function followOperator(event: MouseEvent, name: string): void {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  actions.openDetail('op', name);
}
function placeholderSkill(name: string): string {
  if (!settings.showSkillRecommendations) return '';
  const skill = resolveRunOperatorSkill(name);
  return skill && skill.profile.skills.length > 1 ? skill.meta.name : '';
}
const hideBannedOps = ref(false);
const filterToRunOps = computed(
  () => onlyRunOps.value && !!run.value && inRunAny.value.size > 0,
);
const bannedCount = computed(() =>
  runBans.value.length
    ? OPERATORS.filter((o) => isRunBannedOp(o.name)).length
    : 0,
);
const hideBannedActive = computed(
  () => hideBannedOps.value && bannedCount.value > 0,
);
const operators = computed(() =>
  OPERATORS.filter(
    (o) =>
      (!filterToRunOps.value || inRunAny.value.has(o.name)) &&
      (!hideBannedActive.value || !isRunBannedOp(o.name)) &&
      (!state.opTier || o.tier === state.opTier) &&
      (!state.opCovenant || o.covenants.includes(state.opCovenant)) &&
      (!state.opType || o.type === state.opType) &&
      (!state.opRole ||
        operatorRolesAtElite(o, state.opElite).some(
          (role) => role === state.opRole,
        )) &&
      matchesOperatorTrigger(o, state.opTrigger, state.opElite),
  ),
);
const operatorDropdownCount = computed(
  () =>
    Number(!!state.opCovenant) +
    Number(!!state.opTrigger) +
    Number(!!state.opType) +
    Number(!!state.opRole) +
    Number(filterToRunOps.value) +
    Number(hideBannedActive.value),
);
const mobileFiltersOpen = ref(operatorDropdownCount.value > 0);
const operatorFiltersActive = computed(
  () =>
    !!(
      filterToRunOps.value ||
      hideBannedActive.value ||
      state.opTier ||
      operatorDropdownCount.value
    ),
);
function clearOperatorFilters(): void {
  onlyRunOps.value = false;
  hideBannedOps.value = false;
  void updateQuery({
    tier: null,
    covenant: null,
    trigger: null,
    type: null,
    role: null,
  });
}

/* ---------- 装备 ---------- */
// 组合是筛选入口，成品仍保留原来的 VI 阶，不增加重复装备。
const COMBO_FILTER = TIERS.length + 1;
const onlyRunEq = ref(false);
const eqCovenant = ref('');
const selectedMaterials = ref<string[]>([]);
const craftPickerOpen = ref(state.eqTier === COMBO_FILTER);
// 从等阶栏或直达链接进入「组合」时展开，之后仍可手动关闭。
watch(
  () => state.eqTier,
  (tier, previousTier) => {
    if (tier === COMBO_FILTER) craftPickerOpen.value = true;
    else if (previousTier === COMBO_FILTER && !selectedMaterials.value.length)
      craftPickerOpen.value = false;
  },
);
const equipCovenants = computed(() =>
  ALL_COVENANTS.filter((cov) => EQUIPMENT.some((eq) => eq.covenant === cov)),
);
const equipCovenantOptions = computed<readonly SelectOption<string>[]>(() => [
  {value: '', label: '全部盟约'},
  {value: '__any__', label: '可转盟约装'},
  ...equipCovenants.value.map((cov) => ({value: cov, label: cov})),
]);
const craft = computed(() => analyzeCraftMaterials(selectedMaterials.value));
const craftStatuses = computed(() => craftStatusByEquipment(craft.value));
const craftGroups = computed(() => [
  {kind: 'ready', title: '✓ 可直接合成', rows: craft.value.ready},
  {kind: 'oneMissing', title: '还差 1 件可合', rows: craft.value.oneMissing},
]);
const hasRunEquip = computed(
  () =>
    !!run.value &&
    (runEquipRecommended.value.size > 0 || runEquipMaterials.value.size > 0),
);
const filterToRunEq = computed(() => onlyRunEq.value && hasRunEquip.value);
const equipmentFiltersActive = computed(
  () =>
    !!(
      filterToRunEq.value ||
      state.eqTier ||
      eqCovenant.value ||
      selectedMaterials.value.length
    ),
);
function toggleMaterial(name: string): void {
  selectedMaterials.value = craft.value.selectedMaterials.has(name)
    ? selectedMaterials.value.filter((material) => material !== name)
    : [...selectedMaterials.value, name];
}
function toggleCraftPicker(): void {
  craftPickerOpen.value = !craftPickerOpen.value;
  if (!craftPickerOpen.value) selectedMaterials.value = [];
}
function clearEquipFilters(): void {
  onlyRunEq.value = false;
  eqCovenant.value = '';
  selectedMaterials.value = [];
  craftPickerOpen.value = false;
  if (state.eqTier) state.eqTier = 0;
}
const equipment = computed(() =>
  EQUIPMENT.filter((e) => {
    if (selectedMaterials.value.length && !craftStatuses.value.has(e.name))
      return false;
    if (
      filterToRunEq.value &&
      !runEquipRecommended.value.has(e.name) &&
      !runEquipMaterials.value.has(e.name)
    )
      return false;
    if (eqCovenant.value === '__any__') {
      if (!e.covenant) return false;
    } else if (eqCovenant.value && e.covenant !== eqCovenant.value) {
      return false;
    }
    return state.eqTier === COMBO_FILTER
      ? Object.hasOwn(EQUIPMENT_RECIPES, e.name)
      : !state.eqTier || e.tier === state.eqTier;
  }),
);

/* ---------- 策略 ---------- */
const onlyRunSt = ref(false);
const filterToRunSt = computed(
  () => onlyRunSt.value && !!run.value && runStrategies.value.all.size > 0,
);
const strategies = computed(() => {
  const category = STRATEGY_CATEGORIES[state.stCategory];
  return STRATEGIES.filter(
    (s) =>
      (!filterToRunSt.value || runStrategies.value.all.has(s.name)) &&
      (category === '全部' ||
        (category === '阵营'
          ? isCoreCovenant(s.category)
          : s.category === category)),
  );
});

const operatorGroups = computed(() =>
  TIERS.map((tier) => ({
    tier,
    items: operators.value.filter((o) => o.tier === tier),
  })).filter((group) => group.items.length),
);
// 首批直接渲染，避免首屏出现占位闪烁；筛选后也按新的结果顺序处理。
watch(operatorGroups, (groups) => {
  for (const operator of groups.flatMap((group) => group.items).slice(0, 12))
    mountedOperators.add(operator.name);
}, {immediate: true});
const equipmentGroups = computed(() => {
  if (selectedMaterials.value.length) {
    return [...craftGroups.value, {kind: 'material', title: '已选散件'}]
      .map(({kind, title}) => ({
        id: kind,
        title,
        tier: undefined,
        items: equipment.value.filter(
          (item) => craftStatuses.value.get(item.name)?.kind === kind,
        ),
      }))
      .filter((group) => group.items.length);
  }
  return TIERS.map((tier) => ({
    id: `tier:${tier}`,
    title: TIER_LABELS[tier],
    tier,
    items: equipment.value.filter((e) => e.tier === tier),
  })).filter((group) => group.items.length);
});
</script>
<template>
  <OperatorRosterSources
    v-if="kind === 'op'"
    v-model="rosterSource"
    panel-id="catalog-roster-panel"
    :focus-name="rosterTarget?.name"
    @switch="switchRoster">
    <template v-if="rosterSource === 'fixed'" #source-extra="{scrollToAnchor}">
      <button
        v-if="run && inRunAny.size"
        type="button"
        :class="['run-filter-btn', 'op-pc-run-btn', {on: filterToRunOps}]"
        :aria-pressed="filterToRunOps"
        @click="
          onlyRunOps = !onlyRunOps;
          scrollToAnchor?.();
        ">
        本局抓牌 {{ inRunAny.size }}
      </button>
      <button
        v-if="bannedCount"
        type="button"
        :class="['run-ban-btn', 'op-pc-run-btn', {on: hideBannedActive}]"
        :aria-pressed="hideBannedActive"
        title="隐藏本局禁池盟约的干员"
        @click="
          hideBannedOps = !hideBannedOps;
          scrollToAnchor?.();
        ">
        {{
          hideBannedActive
            ? `已藏禁池 -${bannedCount}`
            : `排除禁池 ${bannedCount}`
        }}
      </button>
      <Segmented
        :labels="['初始', '精锐']"
        :active="state.opElite ? 1 : 0"
        attr="opel"
        @change="state.opElite = $event === 1" />
      <span class="cnt op-fixed-cnt">{{ operators.length }} 名</span>
    </template>

    <template v-if="rosterSource === 'fixed'" #fixed-toolbar="{scrollToAnchor}">
      <div class="op-filter-bar" data-key="filters">
        <div class="op-tier-row">
          <SubTabs
            v-model="state.opTier"
            :items="opTierTabs"
            :level="3"
            inline
            overflow="scroll"
            aria-label="干员等阶"
            attr="opt"
            @change="
              (_, dir) => {
                opTierDir = dir;
                scrollToAnchor?.();
              }
            " />
          <button
            type="button"
            :class="[
              'op-more-filters-btn',
              {
                on: mobileFiltersOpen,
                active: operatorDropdownCount > 0,
              },
            ]"
            :aria-expanded="mobileFiltersOpen"
            aria-controls="op-dropdown-drawer"
            @click="mobileFiltersOpen = !mobileFiltersOpen">
            <span>筛选</span>
            <b v-if="operatorDropdownCount">{{ operatorDropdownCount }}</b>
            <i aria-hidden="true">{{ mobileFiltersOpen ? '▴' : '▾' }}</i>
          </button>
          <button
            v-if="operatorFiltersActive"
            type="button"
            class="filter-clear op-mobile-reset"
            @click="
              clearOperatorFilters();
              scrollToAnchor?.();
            ">
            重置
          </button>
        </div>
        <div
          id="op-dropdown-drawer"
          :class="['op-dropdown-drawer', {open: mobileFiltersOpen}]">
          <div class="op-dropdown-inner">
            <SelectInput
              id="opC"
              v-model="state.opCovenant"
              :options="opCovenantOptions"
              idle-label="盟约"
              highlight-active
              aria-label="盟约"
              @change="() => scrollToAnchor?.()" />
            <SelectInput
              id="opTrigger"
              v-model="state.opTrigger"
              :options="opTriggerOptions"
              idle-label="触发时机"
              highlight-active
              aria-label="触发时机"
              @change="() => scrollToAnchor?.()" />
            <SelectInput
              id="opType"
              v-model="state.opType"
              :options="opTypeOptions"
              idle-label="特质类型"
              highlight-active
              aria-label="特质类型"
              @change="() => scrollToAnchor?.()" />
            <SelectInput
              id="opRole"
              v-model="state.opRole"
              :options="opRoleOptions"
              idle-label="实战职能"
              highlight-active
              aria-label="实战职能"
              @change="() => scrollToAnchor?.()" />
            <button
              v-if="run && inRunAny.size"
              type="button"
              :class="[
                'run-filter-btn',
                'op-mobile-run-btn',
                {on: filterToRunOps},
              ]"
              :aria-pressed="filterToRunOps"
              @click="
                onlyRunOps = !onlyRunOps;
                scrollToAnchor?.();
              ">
              本局抓牌 {{ inRunAny.size }}
            </button>
            <button
              v-if="bannedCount"
              type="button"
              :class="[
                'run-ban-btn',
                'op-mobile-run-btn',
                {on: hideBannedActive},
              ]"
              :aria-pressed="hideBannedActive"
              @click="
                hideBannedOps = !hideBannedOps;
                scrollToAnchor?.();
              ">
              {{
                hideBannedActive
                  ? `已藏禁池 -${bannedCount}`
                  : `排除禁池 ${bannedCount}`
              }}
            </button>
            <button
              v-if="operatorFiltersActive"
              type="button"
              class="filter-clear op-desktop-reset"
              @click="
                clearOperatorFilters();
                scrollToAnchor?.();
              ">
              重置
            </button>
          </div>
        </div>
      </div>
    </template>

    <div
      v-if="rosterSource === 'fixed'"
      v-bind="
        ADDITIONAL_OPERATORS.length
          ? subTabPanelAttrs('catalog-roster-panel', rosterSource, false)
          : undefined
      "
      :class="{'subtab-panel': !!rosterDir}"
      :data-dir="rosterDir || undefined">
      <div
        :key="state.opTier"
        :class="{'subtab-panel': !!opTierDir}"
        :data-dir="opTierDir || undefined">
        <template v-for="group in operatorGroups" :key="group.tier">
          <div
            class="tierh"
            role="heading"
            aria-level="2"
            :data-key="`heading:${group.tier}`"
            :data-t="group.tier">
            <i>{{ TIER_LABELS[group.tier] }}</i>
            <span>{{ group.items.length }}</span>
          </div>
          <div class="qg" :data-key="`tier:${group.tier}`">
            <template v-for="operator in group.items" :key="operator.name">
              <OperatorCard
                v-if="mountedOperators.has(operator.name)"
                :operator="operator"
                :show-elite="state.opElite"
                show-wiki-link />
              <a
                v-else
                v-lazy-operator
                class="oc op-card op-placeholder"
                :data-key="`op:${operator.name}`"
                :data-t="operator.tier"
                :data-op="operator.name"
                :href="router.resolve(cardLocation('op', operator.name)).href"
                :aria-label="`查看${operator.name}详情`"
                @focusout="onOperatorFocusOut"
                @click="followOperator($event, operator.name)">
                <b>{{ operator.name }}</b>
                <span>{{ operator.covenants.join(' · ') }} · {{ operator.type }} {{ placeholderSkill(operator.name) }}</span>
                <span class="op-placeholder-trait">{{ (state.opElite ? operator.elite : operator.trait).replace(/[<>【】]/g, '') }}</span>
              </a>
            </template>
          </div>
        </template>
      </div>
      <EmptyState
        v-if="!operators.length"
        message="当前筛选下没有干员"
        action-label="清空筛选"
        :show-action="operatorFiltersActive"
        @action="clearOperatorFilters" />
    </div>
  </OperatorRosterSources>
  <div v-else-if="kind === 'eq'" class="cat-eq-wrap">
    <StickyToolbar v-slot="{scrollToAnchor}" aria-label="装备筛选与合成反查">
      <div class="bar eq-filter-bar" data-key="filters">
        <button
          v-if="hasRunEquip"
          type="button"
          :class="['run-filter-btn', {on: filterToRunEq}]"
          :aria-pressed="filterToRunEq"
          @click="
            onlyRunEq = !onlyRunEq;
            scrollToAnchor();
          ">
          本局配装
        </button>
        <SubTabs
          v-model="state.eqTier"
          :items="eqTierTabs"
          :level="2"
          inline
          overflow="scroll"
          aria-label="装备等阶"
          attr="eqt"
          @change="
            (_, dir) => {
              eqTierDir = dir;
              scrollToAnchor();
            }
          " />
        <SelectInput
          v-if="equipCovenants.length"
          v-model="eqCovenant"
          :options="equipCovenantOptions"
          idle-label="盟约"
          highlight-active
          aria-label="装备盟约"
          @change="() => scrollToAnchor()" />
        <button
          v-if="SEASON_CRAFT_MATERIALS.length"
          type="button"
          :class="['run-filter-btn eq-craft-toggle', {on: craftPickerOpen}]"
          :aria-expanded="craftPickerOpen"
          aria-controls="eq-craft-picker"
          @click="toggleCraftPicker">
          散件合成
        </button>
        <button
          v-if="equipmentFiltersActive"
          type="button"
          class="filter-clear"
          @click="
            clearEquipFilters();
            scrollToAnchor();
          ">
          重置
        </button>
        <span class="cnt">{{ equipment.length }} 件</span>
      </div>
      <Transition name="q-expand">
        <div v-if="craftPickerOpen" class="q-expand-shell eq-craft-shell">
          <div class="q-expand-inner">
            <section
              id="eq-craft-picker"
              class="eq-craft-bar"
              aria-label="散件合成反查">
              <SectionHeading title="选散件反查" :level="2" variant="plain">
                <template #extra>
                  <span class="eq-craft-count">
                    已选 {{ selectedMaterials.length }} 件
                  </span>
                  <button
                    type="button"
                    class="eq-craft-clear"
                    :disabled="!selectedMaterials.length"
                    @click="selectedMaterials = []">
                    清空已选
                  </button>
                </template>
              </SectionHeading>
              <div class="eq-craft-pills">
                <button
                  v-for="mat in SEASON_CRAFT_MATERIALS"
                  :key="mat"
                  type="button"
                  :class="[
                    'eq-craft-pill',
                    {on: craft.selectedMaterials.has(mat)},
                  ]"
                  :aria-pressed="craft.selectedMaterials.has(mat)"
                  @click="
                    toggleMaterial(mat);
                    if (selectedMaterials.length) scrollToAnchor();
                  ">
                  <img
                    v-if="equipIconSrc(mat)"
                    :src="equipIconSrc(mat)"
                    alt=""
                    width="18"
                    height="18" />
                  {{ mat }}
                </button>
              </div>
              <div v-if="selectedMaterials.length" class="eq-craft-results">
                <section
                  v-for="group in craftGroups"
                  :key="group.kind"
                  :class="['eq-craft-group', {ready: group.kind === 'ready'}]">
                  <SectionHeading
                    :title="group.title"
                    :count="group.rows.length"
                    :accent="group.kind === 'ready' ? 'var(--teal)' : undefined"
                    variant="dot" />
                  <div
                    v-for="row in group.rows"
                    :key="JSON.stringify(row.recipe)"
                    class="eq-craft-row">
                    <div class="eq-craft-formula">
                      <template
                        v-for="(material, index) in row.recipe.slice(0, 2)"
                        :key="index">
                        <span v-if="index" aria-hidden="true">＋</span>
                        <button
                          v-if="material === row.missing"
                          type="button"
                          class="eq-craft-item missing"
                          :aria-label="`缺 ${material}，点击加入已选散件`"
                          @click="
                            toggleMaterial(material);
                            scrollToAnchor();
                          ">
                          缺 {{ material }} · 补选
                        </button>
                        <button
                          v-else
                          type="button"
                          class="eq-craft-item self"
                          @click="actions.openDetail('eq', material)">
                          {{ material }}
                        </button>
                      </template>
                      <span aria-hidden="true">→</span>
                      <button
                        type="button"
                        class="eq-craft-item result"
                        @click="actions.openDetail('eq', row.result)">
                        {{ row.result }}
                      </button>
                      <small
                        v-if="runEquipRecommended.has(row.result)"
                        class="eq-craft-recommended">
                        本局推荐
                      </small>
                    </div>
                    <small class="eq-craft-effect">
                      {{ EQUIP[row.result]?.effect }}
                    </small>
                  </div>
                </section>
              </div>
            </section>
          </div>
        </div>
      </Transition>
    </StickyToolbar>
    <div
      :key="state.eqTier"
      :class="{'subtab-panel': !!eqTierDir}"
      :data-dir="eqTierDir || undefined">
      <template v-for="group in equipmentGroups" :key="group.id">
        <SectionHeading
          v-if="group.tier === undefined"
          class="eq-craft-list-heading"
          :title="group.title"
          :level="2"
          :count="group.items.length"
          :accent="group.id === 'ready' ? 'var(--teal)' : undefined" />
        <div
          v-else
          class="tierh"
          role="heading"
          aria-level="2"
          :data-key="`heading:${group.tier}`"
          :data-t="group.tier">
          <i>{{ group.title }}</i>
          <span>{{ group.items.length }}</span>
        </div>
        <div class="qg" :data-key="group.id">
          <EquipmentCard
            v-enter
            v-for="item in group.items"
            :key="item.name"
            :item="item"
            :craft-status="craftStatuses.get(item.name)" />
        </div>
      </template>
    </div>
    <EmptyState
      v-if="!equipment.length"
      message="当前筛选下没有装备"
      action-label="清空筛选"
      :show-action="equipmentFiltersActive"
      @action="clearEquipFilters" />
  </div>
  <div v-else-if="kind === 'st'" class="cat-st-wrap">
    <StickyToolbar v-slot="{scrollToAnchor}" aria-label="策略分类筛选">
      <div class="bar">
        <button
          v-if="run && runStrategies.all.size"
          type="button"
          :class="['run-filter-btn', {on: filterToRunSt}]"
          :aria-pressed="filterToRunSt"
          @click="
            onlyRunSt = !onlyRunSt;
            scrollToAnchor();
          ">
          本局策略 {{ runStrategies.all.size }}
        </button>
        <SubTabs
          v-model="state.stCategory"
          :items="stCategoryTabs"
          :level="2"
          inline
          overflow="scroll"
          aria-label="策略分类"
          attr="stc"
          @change="
            (_, dir) => {
              stDir = dir;
              scrollToAnchor();
            }
          " />
        <span class="cnt">{{ strategies.length }} 名</span>
      </div>
    </StickyToolbar>
    <div
      :key="state.stCategory"
      :class="['qg', {'subtab-panel': !!stDir}]"
      :data-dir="stDir || undefined">
      <StrategyCard
        v-enter
        v-for="strategy in strategies"
        :key="strategy.name"
        :strategy="strategy" />
    </div>
    <EmptyState
      v-if="!strategies.length"
      message="当前筛选下没有策略"
      action-label="显示全部策略"
      @action="
        onlyRunSt = false;
        state.stCategory = 0;
      " />
  </div>
  <LiveStatus
    v-if="kind !== 'op' || rosterSource === 'fixed'"
    :message="
      kind === 'op'
        ? `筛选结果：${operators.length} 名干员`
        : kind === 'eq'
          ? `筛选结果：${equipment.length} 件装备`
          : `筛选结果：${strategies.length} 个策略`
    " />
</template>

<style scoped>
.op-placeholder {
  min-height: 105px;
  padding: 10px 12px;
  gap: 4px;
  color: var(--ink2);
  text-decoration: none;
}
.op-placeholder b {
  font-size: 15px;
  color: var(--ink);
}
.op-placeholder-trait {
  padding-top: 7px;
  border-top: 1px solid var(--line);
  color: var(--ink);
}
.op-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 5px;
  border-top: 1px dashed color-mix(in srgb, var(--line2) 48%, var(--line));
}
.op-tier-row {
  display: contents;
}
.op-more-filters-btn,
.op-mobile-reset,
.op-mobile-run-btn {
  display: none;
}
.op-dropdown-drawer {
  display: contents;
}
.op-dropdown-inner {
  display: contents;
}

/* 窄屏与半栏分屏（<= 680px）：将维度下拉与本局筛选项收纳进平滑折叠抽屉，保证吸顶条仅占紧凑两行 */
@container quickref-view (max-width: 680px) {
  .op-pc-run-btn,
  .op-fixed-cnt {
    display: none !important;
  }
  .op-mobile-run-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 34px;
  }
  .op-filter-bar {
    display: grid;
    gap: 0;
    padding-top: 3px;
  }
  .op-tier-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .op-tier-row :deep(.subtabs) {
    flex: 1 1 auto;
    min-width: 0;
  }
  .op-more-filters-btn {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 34px;
    padding: 3px 10px;
    border: 1px solid var(--line2);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: var(--ink2);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease,
      color 0.15s ease,
      transform 0.16s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .op-more-filters-btn:active {
    transform: scale(0.965);
    transition-duration: 0.06s;
  }
  .op-more-filters-btn:hover {
    border-color: var(--accent);
    color: var(--ink);
  }
  .op-more-filters-btn.active {
    border-color: color-mix(in srgb, var(--accent) 58%, var(--line2));
    background: color-mix(in srgb, var(--accent) 9%, var(--surface));
    color: var(--ink);
  }
  .op-more-filters-btn.on {
    border-color: var(--accent);
  }
  .op-more-filters-btn b {
    font-family: var(--fn);
    font-size: 11.5px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--accent-ink);
  }
  .op-more-filters-btn i {
    font-style: normal;
    font-size: 11px;
    color: var(--ink3);
  }
  .op-mobile-reset {
    display: inline-flex;
    align-items: center;
    min-height: 34px;
  }
  .op-desktop-reset {
    display: none;
  }
  .op-dropdown-drawer {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      grid-template-rows 0.22s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1)),
      opacity 0.15s ease;
  }
  .op-dropdown-drawer.open {
    grid-template-rows: 1fr;
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .op-dropdown-inner {
    overflow: hidden;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    padding-top: 0;
    transform: translateY(-5px);
    transition:
      padding-top 0.22s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1)),
      transform 0.22s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .op-dropdown-drawer.open .op-dropdown-inner {
    padding-top: 6px;
    transform: translateY(0);
  }
}

@media (max-height: 600px) {
  .op-filter-bar {
    padding-top: 3px;
  }
  @container quickref-view (max-width: 680px) {
    .op-dropdown-inner {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 4px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .op-more-filters-btn,
  .op-dropdown-drawer,
  .op-dropdown-inner {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .op-more-filters-btn),
:global(:root[data-motion='reduce'] .op-dropdown-drawer),
:global(:root[data-motion='reduce'] .op-dropdown-inner) {
  transition: none !important;
}
</style>
