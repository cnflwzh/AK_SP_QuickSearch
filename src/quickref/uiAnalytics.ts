import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  watch,
} from 'vue';
import {analyticsConsent, trackUiEvent} from '../lib/runtime/analytics.ts';
import {BOX_PATH, PAGE_PATHS} from '../router/paths.ts';
import {PAGE_LABELS, queryText} from '../router/location.ts';
import {currentRoute} from '../router/navigation.ts';

// SubTabs 的 attr 是界面已有的稳定标识。只收录公开选项的 Tab 组。
const tabGroups: Readonly<Record<string, string>> = {
  'number-tool': '小工具入口',
  'match-section': '对局速查分区',
  'dealer-mode': '痛扁发牌模式',
  'excuse-cat': '抽象文案分类',
  'apology-tpl': '漏怪文书类型',
  'gloss-kind': '术语词典分类',
  'advisor-storage': '局内抓取整备区',
  fxf: '盟约分类',
  'fx-tag': '盟约效果分类',
  bdl: '流派阵容视图',
  'build-stage': '流派阵容阶段',
  'roster-source': '干员来源',
  opt: '干员等阶',
  'rs-choice-scope': '自选干员分类',
  'rs-sub-scope': '替补干员分类',
  eqt: '装备等阶',
  stc: '策略分类',
  'enemy-kind': '敌人分类',
  nud: 'Boss 难度',
  ldf: 'Boss 特性筛选',
  'bounty-payout': '悬赏敌人出现场次',
  lwm: 'Boss 站位图视图',
  lwv: 'Boss 阶段',
  'box-import-source': 'Box 名单来源',
  'bxp-tab': 'Box 备战规划视角',
  plsc: '流派编辑器策略分类',
  plt: '流派编辑器干员等阶',
};

const uiPage = computed(() => {
  const route = currentRoute.value;
  const tab = route.meta.tab;
  if (tab) return {section: PAGE_LABELS[tab], path: PAGE_PATHS[tab]};
  return route.name === 'box' ? {section: '我的 Box', path: BOX_PATH} : undefined;
});

const searching = computed(() => !!queryText(currentRoute.value.query, 'q'));

type TabItem = {id: string | number; label: string};

/** 记录首次展示、切换和恢复显示，由实际选中项驱动。返回独立的 Tab 点击记录函数。 */
export function useSubTabAnalytics(
  groupId: () => string | undefined,
  activeSelection: () => {item: TabItem; index: number} | undefined,
): (item: TabItem, index: number) => void {
  if (!import.meta.env.PROD) return () => {};
  const group = computed(() => {
    const id = groupId();
    return id && Object.hasOwn(tabGroups, id) ? tabGroups[id] : undefined;
  });

  function label(item: TabItem, index: number): string {
    // 自建流派的阶段名称和 ID 来自玩家，只发送列表中的位置。
    if (groupId() === 'build-stage')
      return item.id === '' ? '成型阵容' : `阶段 ${index + 1}`;
    return item.label;
  }

  let active = false;
  let lastView: string | undefined;
  function recordView(): void {
    const page = uiPage.value;
    const tabGroup = group.value;
    const selected = activeSelection();
    if (!active || !page || !tabGroup || !selected || searching.value || analyticsConsent.value !== 'granted') {
      lastView = undefined;
      return;
    }
    const target = label(selected.item, selected.index);
    const key = `${page.section}/${tabGroup}/${target}`;
    if (lastView === key) return;
    lastView = key;
    trackUiEvent('ui_tab_view', {...page, group: tabGroup, target});
  }

  function activate(): void {
    active = true;
    recordView();
  }

  onMounted(activate);
  onActivated(activate);
  onDeactivated(() => {
    active = false;
    lastView = undefined;
  });
  watch([uiPage, group, activeSelection, searching, analyticsConsent], recordView, {flush: 'post'});

  return (item, index) => {
    const page = uiPage.value;
    if (!page || !group.value || analyticsConsent.value !== 'granted') return;
    trackUiEvent('ui_tab_click', {...page, group: group.value, target: label(item, index)});
  };
}

/** 从显式标记的控件记录点击，包括键盘激活和用中键打开卡片的操作。 */
export function trackQuickrefClick(event: MouseEvent): void {
  if (analyticsConsent.value !== 'granted' || !(event.target instanceof Element)) return;
  const target = event.target.closest<HTMLElement>('[data-analytics-action], [data-analytics-card]');
  const card = target?.dataset.analyticsCard;
  const name = card ?? target?.dataset.analyticsAction;
  const page = uiPage.value;
  if (!target || !page || !name) return;
  if (event.type === 'auxclick' && (event.button !== 1 || !card)) return;
  const group = target.dataset.analyticsGroup ??
    target.closest<HTMLElement>('[data-analytics-tool]')?.dataset.analyticsTool ??
    page.section;
  trackUiEvent(card ? 'ui_card_click' : 'ui_button_click', {
    ...page,
    section: searching.value ? '搜索' : page.section,
    group,
    target: name,
  });
}
