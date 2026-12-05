import {computed, onMounted, onUnmounted, readonly, ref} from 'vue';

const scrolledPastTop = ref(false);
const qbarTucked = ref(false);
const activeToolbars = ref(0);
const stuckToolbars = ref(0);
const dockLocks = ref(0);
const runDockHeight = ref(0);
const safeTopHeight = ref(0);
const qbarHeight = ref(44);
const effectiveDockTop = computed(() =>
  Math.max(runDockHeight.value, safeTopHeight.value),
);

export const topChromeHeight = computed(
  () => effectiveDockTop.value + qbarHeight.value,
);
export const visibleChromeHeight = computed(
  () => effectiveDockTop.value + (qbarTucked.value ? 0 : qbarHeight.value),
);

export function setSafeTopHeight(px: number): void {
  const next = Math.max(0, Math.round(px));
  if (safeTopHeight.value === next) return;
  safeTopHeight.value = next;
}

export function setRunDockHeight(px: number): void {
  const next = Math.max(0, Math.round(px));
  if (runDockHeight.value === next) return;
  runDockHeight.value = next;
  if (typeof document !== 'undefined') {
    if (next > 0) {
      document.documentElement.style.setProperty(
        '--run-dock-height',
        `${next}px`,
      );
    } else {
      document.documentElement.style.removeProperty('--run-dock-height');
    }
  }
}

export function setQbarHeight(px: number): void {
  const next = Math.max(0, Math.round(px)) || 44;
  qbarHeight.value = next;
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--qbar-height', `${next}px`);
  }
}

let listenerCount = 0;
let rafId = 0;
let lastScrollY = 0;
let directionalDelta = 0;
let shortWindowMedia: MediaQueryList | null = null;
let isShortWindow = false;

const SCROLL_TOP_RESET = 52;
const HIDE_DELTA_THRESHOLD = 14;
const SHOW_DELTA_THRESHOLD = -10;

function hasInteractiveOverlayOpen(): boolean {
  if (typeof document === 'undefined') return false;
  if (dockLocks.value > 0) return true;
  if (document.querySelector('dialog[open], .q-select.is-open, #recent-tray')) {
    return true;
  }
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    if (
      active.matches('input, textarea, select') &&
      active.closest('#qbar, .sticky-toolbar')
    ) {
      return true;
    }
    if (
      active.matches(':focus-visible') &&
      active.closest('#qbar, .sticky-toolbar')
    ) {
      return true;
    }
  }
  return false;
}

function syncRootDom(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.toggleAttribute(
    'data-qbar-tucked',
    qbarTucked.value,
  );
}

function setQbarTucked(next: boolean): void {
  if (qbarTucked.value === next) return;
  qbarTucked.value = next;
  directionalDelta = 0;
  syncRootDom();
}

export function revealScrollDock(): void {
  setQbarTucked(false);
}

function evaluateScroll(): void {
  rafId = 0;
  if (typeof window === 'undefined') return;
  const y = Math.max(0, window.scrollY);
  scrolledPastTop.value = y > 16;

  const dy = y - lastScrollY;
  lastScrollY = y;

  if (y <= SCROLL_TOP_RESET || hasInteractiveOverlayOpen()) {
    setQbarTucked(false);
    return;
  }

  // 仅当页内已有子工具栏真正进入吸顶态（或处于矮窗 / 系统浮窗）时，下滑才收起主导航让位。
  const inCompactWindow =
    isShortWindow ||
    document.documentElement.hasAttribute('data-floating-window');
  if (stuckToolbars.value <= 0 && !inCompactWindow) {
    setQbarTucked(false);
    return;
  }

  if (Math.abs(dy) < 0.5) return;

  if ((dy > 0 && directionalDelta < 0) || (dy < 0 && directionalDelta > 0)) {
    directionalDelta = 0;
  }
  directionalDelta += dy;

  if (!qbarTucked.value && directionalDelta >= HIDE_DELTA_THRESHOLD) {
    setQbarTucked(true);
  } else if (qbarTucked.value && directionalDelta <= SHOW_DELTA_THRESHOLD) {
    setQbarTucked(false);
  }
}

function onWindowScroll(): void {
  if (!rafId) {
    rafId = requestAnimationFrame(evaluateScroll);
  }
}

function onPointerMove(event: PointerEvent): void {
  if (
    qbarTucked.value &&
    event.pointerType === 'mouse' &&
    event.clientY <= 14
  ) {
    setQbarTucked(false);
  }
}

function onShortMediaChange(event: MediaQueryListEvent): void {
  isShortWindow = event.matches;
  if (!isShortWindow && stuckToolbars.value <= 0) {
    setQbarTucked(false);
  }
}

function attachGlobalListeners(): void {
  if (typeof window === 'undefined') return;
  listenerCount += 1;
  if (listenerCount > 1) return;
  lastScrollY = Math.max(0, window.scrollY);
  scrolledPastTop.value = lastScrollY > 16;
  shortWindowMedia = window.matchMedia('(max-height: 600px)');
  isShortWindow = shortWindowMedia.matches;
  shortWindowMedia.addEventListener('change', onShortMediaChange);
  window.addEventListener('scroll', onWindowScroll, {passive: true});
  window.addEventListener('pointermove', onPointerMove, {passive: true});
}

function detachGlobalListeners(): void {
  if (typeof window === 'undefined' || listenerCount <= 0) return;
  listenerCount -= 1;
  if (listenerCount > 0) return;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  shortWindowMedia?.removeEventListener('change', onShortMediaChange);
  shortWindowMedia = null;
  window.removeEventListener('scroll', onWindowScroll);
  window.removeEventListener('pointermove', onPointerMove);
  setQbarTucked(false);
}

/** 供根导航挂载使用，集中协调顶栏自动收起与恢复。 */
export function useRootScrollDock() {
  onMounted(attachGlobalListeners);
  onUnmounted(detachGlobalListeners);

  function lockDock(): () => void {
    dockLocks.value += 1;
    setQbarTucked(false);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      dockLocks.value = Math.max(0, dockLocks.value - 1);
    };
  }

  return {
    scrolledPastTop: readonly(scrolledPastTop),
    qbarTucked: readonly(qbarTucked),
    hasActiveToolbar: computed(() => activeToolbars.value > 0),
    revealScrollDock,
    lockDock,
  };
}

/** 供页内 StickyToolbar 注册自身在线与吸顶状态，让顶栏仅在子栏真正吸顶后才联动让位。 */
export function useToolbarRegistration() {
  let markedStuck = false;

  function setStuck(next: boolean): void {
    if (markedStuck === next) return;
    markedStuck = next;
    stuckToolbars.value = Math.max(0, stuckToolbars.value + (next ? 1 : -1));
    if (stuckToolbars.value <= 0 && !isShortWindow) {
      setQbarTucked(false);
    }
  }

  onMounted(() => {
    attachGlobalListeners();
    activeToolbars.value += 1;
  });
  onUnmounted(() => {
    setStuck(false);
    activeToolbars.value = Math.max(0, activeToolbars.value - 1);
    if (activeToolbars.value <= 0 && !isShortWindow) {
      setQbarTucked(false);
    }
    detachGlobalListeners();
  });

  return {
    qbarTucked: readonly(qbarTucked),
    revealScrollDock,
    setStuck,
  };
}
