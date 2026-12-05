import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  readonly,
  ref,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue';
import {ADDITIONAL_OPERATORS, OPERATOR} from '../../data/index.ts';

/** 本次页面会话的 Wiki 阅读状态，不写入流派或持久化存储。 */
export interface WikiPanelController {
  readonly available: ComputedRef<boolean>;
  readonly operatorName: Readonly<Ref<string>>;
  readonly section: Readonly<Ref<string>>;
  readonly sectionSeq: Readonly<Ref<number>>;
  readonly isOpen: ComputedRef<boolean>;
  /** 选择完整干员名称与可选章节锚点；宽度足够且当前页面允许分屏时打开侧栏并返回 true，否则保留原生外链行为。 */
  open(name: string, targetSection?: string): boolean;
  /** 卸载 Wiki 页面并将键盘焦点还给打开侧栏的入口。 */
  close(): void;
}

const wikiPanelKey: InjectionKey<WikiPanelController> = Symbol('wiki-panel');
// 两侧各保留至少约 320 CSS 像素；展开的折叠屏无需鼠标或悬停能力。
const selectableWikiNames = new Set(ADDITIONAL_OPERATORS.map((op) => op.name));
const SPLIT_VIEW_QUERY = '(min-width: 640px)';

/** 在速查根组件 setup 中调用；媒体查询监听随组件卸载一并清理。allowSplit 可在双栏流派编辑页禁用右侧分屏。 */
export function provideWikiPanel(
  allowSplit: () => boolean = () => true,
): WikiPanelController {
  const mediaMatches = ref(false);
  const available = computed(() => mediaMatches.value && allowSplit());
  const operatorName = ref('');
  const section = ref('特性');
  const sectionSeq = ref(0);
  const isOpen = computed(() => available.value && !!operatorName.value);
  let mediaQuery: MediaQueryList | undefined;
  let returnFocus: HTMLElement | null = null;

  function syncAvailability(): void {
    mediaMatches.value = mediaQuery?.matches ?? false;
    // 合屏或进入流派编辑页时由 isOpen 卸载 iframe，保留选择，返回普通浏览页后恢复阅读。
  }

  onMounted(() => {
    mediaQuery = window.matchMedia(SPLIT_VIEW_QUERY);
    syncAvailability();
    mediaQuery.addEventListener('change', syncAvailability);
  });
  onBeforeUnmount(() =>
    mediaQuery?.removeEventListener('change', syncAvailability),
  );

  const controller: WikiPanelController = {
    available,
    operatorName: readonly(operatorName),
    section: readonly(section),
    sectionSeq: readonly(sectionSeq),
    isOpen,
    open(name, targetSection = '特性') {
      if (
        !available.value ||
        !(Object.hasOwn(OPERATOR, name) || selectableWikiNames.has(name))
      )
        return false;
      if (!isOpen.value)
        returnFocus =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      operatorName.value = name;
      section.value = targetSection || '特性';
      sectionSeq.value += 1;
      return true;
    },
    close() {
      operatorName.value = '';
      section.value = '特性';
      if (returnFocus?.isConnected) returnFocus.focus({preventScroll: true});
      returnFocus = null;
    },
  };
  provide(wikiPanelKey, controller);
  return controller;
}

/** 获取可选的侧栏控制器；组件在其他页面使用时仍可作为普通 Wiki 外链。 */
export function useWikiPanel(): WikiPanelController | null {
  return inject(wikiPanelKey, null);
}
