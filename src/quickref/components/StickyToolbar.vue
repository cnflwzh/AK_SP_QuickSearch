<script setup lang="ts">
import {
  onMounted,
  onUnmounted,
  ref,
  useAttrs,
  watch,
  type StyleValue,
} from 'vue';
import {prefersReducedMotion} from '../../lib/ui/dom.ts';
import {
  topChromeHeight,
  useToolbarRegistration,
  visibleChromeHeight,
} from './useScrollDock.ts';

defineOptions({inheritAttrs: false});

const props = withDefaults(
  defineProps<{
    ariaLabel?: string;
  }>(),
  {},
);

const attrs = useAttrs();
const sentinelRef = ref<HTMLElement | null>(null);
const isStuck = ref(false);

const {setStuck} = useToolbarRegistration();
watch(isStuck, (stuck) => setStuck(stuck));

let observer: IntersectionObserver | undefined;

function setupObserver(): void {
  observer?.disconnect();
  const sentinel = sentinelRef.value;
  if (!sentinel || typeof IntersectionObserver === 'undefined') return;
  const topOffset = topChromeHeight.value;
  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      // 仅当哨兵越过顶栏底边向上离开时才视为吸顶，避免视口底部交叉误判。
      isStuck.value =
        !entry.isIntersecting && entry.boundingClientRect.top <= topOffset + 2;
    },
    {
      rootMargin: `-${topOffset + 1}px 0px 0px 0px`,
      threshold: 0,
    },
  );
  observer.observe(sentinel);
}

watch(topChromeHeight, setupObserver);

/** 在页面已深滚吸顶时切换分类或筛选后，将视口平滑对齐回列表起点。 */
function scrollToAnchor(): void {
  const sentinel = sentinelRef.value;
  if (!sentinel || !isStuck.value || typeof window === 'undefined') return;
  const targetTop = Math.max(
    0,
    sentinel.getBoundingClientRect().top +
      window.scrollY -
      visibleChromeHeight.value +
      2,
  );
  if (window.scrollY > targetTop + 20) {
    window.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    });
  }
}

onMounted(setupObserver);
onUnmounted(() => {
  observer?.disconnect();
});

defineExpose({
  isStuck,
  scrollToAnchor,
});
</script>

<template>
  <div ref="sentinelRef" class="sticky-toolbar-sentinel" aria-hidden="true" />
  <div
    :role="props.ariaLabel ? 'region' : undefined"
    :aria-label="props.ariaLabel"
    :class="['sticky-toolbar', {'is-stuck': isStuck}, attrs.class]"
    :style="attrs.style as StyleValue">
    <div class="sticky-toolbar-inner">
      <slot :stuck="isStuck" :scroll-to-anchor="scrollToAnchor" />
    </div>
  </div>
</template>

<style scoped>
.sticky-toolbar-sentinel {
  height: 0;
  margin: 0;
  padding: 0;
  pointer-events: none;
}

/* 与一级顶栏共享固定锚点与同一条 GPU transform 曲线（--dock-dur / --dock-ease），杜绝主线程重排与收起速率差留白 */
.sticky-toolbar {
  position: sticky;
  top: var(--top-chrome-height, 44px);
  z-index: 24;
  margin: 0 0 10px;
  padding: 5px 0 7px;
  background: transparent;
  transform: translate3d(0, 0, 0);
  will-change: transform;
  transition:
    transform var(--dock-dur, 0.22s)
      var(--dock-ease, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity 0.16s ease;
}
:global(:root[data-qbar-tucked] .sticky-toolbar) {
  transform: translate3d(0, var(--dock-shift, 0px), 0);
}

/* 吸顶背板与顶栏共用同一个 --chrome-stuck-bg 毛玻璃面，向上微搭 2px 消除高分屏亚像素接缝 */
.sticky-toolbar::before {
  content: '';
  position: absolute;
  inset-block: -2px 0;
  left: calc(50% - 50vw);
  right: calc(50% - 50vw);
  z-index: -1;
  pointer-events: none;
  background: var(--chrome-bg, var(--bg));
  border-bottom: 1px solid color-mix(in srgb, var(--line2) 42%, var(--line));
  box-shadow: 0 8px 20px -14px rgba(18, 26, 36, 0.18);
  opacity: 0;
  transition: opacity 0.16s ease;
}

:global(.wiki-open) .sticky-toolbar::before {
  left: -16px;
  right: -16px;
}

.sticky-toolbar.is-stuck::before {
  opacity: 1;
}

@supports (
  (backdrop-filter: blur(18px)) or (-webkit-backdrop-filter: blur(18px))
) {
  .sticky-toolbar.is-stuck::before {
    background: var(--chrome-stuck-bg, var(--chrome-bg, var(--bg)));
    -webkit-backdrop-filter: blur(18px) saturate(1.16);
    backdrop-filter: blur(18px) saturate(1.16);
  }
}

:global(:root[data-theme='dark'] .sticky-toolbar::before) {
  box-shadow: 0 12px 26px -14px rgba(0, 0, 0, 0.65);
}
@media (prefers-color-scheme: dark) {
  :global(:root:not([data-theme='light']) .sticky-toolbar::before) {
    box-shadow: 0 12px 26px -14px rgba(0, 0, 0, 0.65);
  }
}

/* 矮窗（安卓横屏小窗 <= 600px）：仅在已吸顶且下滑收起顶栏时一并让出视口，绝不影响未吸顶态 */
@media (max-height: 600px) {
  .sticky-toolbar {
    margin-bottom: 6px;
    padding: 3px 0 5px;
  }
  :global(
    :root[data-qbar-tucked]
      .sticky-toolbar.is-stuck:not(:has(.bx-editor-drawer.open))
  ) {
    transform: translate3d(0, calc(-100% + var(--dock-shift, 0px) - 8px), 0);
    opacity: 0;
    pointer-events: none;
  }
}

.sticky-toolbar-inner {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.sticky-toolbar-inner :deep(.bar) {
  margin-bottom: 0;
}

/* 竖屏手机与窄栏分屏（<= 680px）：收紧吸顶留白并省去与页签角标重复的末尾计数，避免多撑一行 */
@container quickref-view (max-width: 680px) {
  .sticky-toolbar {
    margin-bottom: 6px;
    padding: 3px 0 4px;
  }
  .sticky-toolbar-inner {
    gap: 4px;
  }
  .sticky-toolbar-inner :deep(.bar > .cnt) {
    display: none;
  }
}

@media (max-height: 600px) {
  .sticky-toolbar-inner {
    gap: 4px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sticky-toolbar {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .sticky-toolbar) {
  transition: none !important;
}
</style>
