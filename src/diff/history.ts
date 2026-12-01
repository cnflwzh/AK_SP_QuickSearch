import {nextTick, onMounted, onUnmounted, ref} from 'vue';
import {createWebHistory} from 'vue-router';

/** 为独立的对比页记录页内导航。后退或前进时由 restoreRoute 从当前 URL 还原视图。 */
export function useDiffHistory(restoreRoute: () => void) {
  const routes = createWebHistory();
  const canGoBack = ref(routes.state.diffBack === true);
  const positions = new Map<number, number>();
  let position = Number(routes.state.position);
  let applyingHistory = false;
  let resize: ResizeObserver | undefined;
  let frame = 0;
  let revision = 0;

  function cancelRestoration() {
    revision++;
    resize?.disconnect();
    resize = undefined;
    cancelAnimationFrame(frame);
  }

  // 刷新时图解仍可能在加载，页面够高后再恢复；用户开始新操作就将滚动交还给用户。
  async function restoreScroll(top: number) {
    cancelRestoration();
    const current = revision;
    await nextTick();
    if (current !== revision) return;
    const restore = () => {
      if (current !== revision) return;
      window.scrollTo({top, behavior: 'instant'});
      if (Math.abs(window.scrollY - top) < 2) cancelRestoration();
    };
    frame = requestAnimationFrame(() => {
      if (typeof ResizeObserver !== 'undefined') {
        resize = new ResizeObserver(restore);
        resize.observe(document.body);
      }
      restore();
    });
  }

  function recordedScroll(): number | undefined {
    const saved = routes.state.scroll;
    return (
      positions.get(position) ??
      (typeof saved === 'object' &&
      saved !== null &&
      'top' in saved &&
      typeof saved.top === 'number'
        ? saved.top
        : undefined)
    );
  }

  routes.listen((_to, _from, {delta}) => {
    positions.set(position, window.scrollY);
    position = Number(routes.state.position);
    canGoBack.value = routes.state.diffBack === true;
    applyingHistory = true;
    restoreRoute();
    void nextTick(() => {
      applyingHistory = false;
    });
    // hash 链接也可能产生 popstate，交给浏览器定位页面锚点。
    if (delta) void restoreScroll(recordedScroll() ?? 0);
  });

  function write(url: string, replace: boolean) {
    if (applyingHistory || url === routes.location) return;
    cancelRestoration();
    if (replace) {
      routes.replace(url);
    } else {
      positions.set(position, window.scrollY);
      routes.push(url, {diffBack: true});
      position = Number(routes.state.position);
      positions.delete(position);
      canGoBack.value = true;
    }
  }

  onMounted(() => {
    window.history.scrollRestoration = 'manual';
    const top = recordedScroll();
    if (top !== undefined) void restoreScroll(top);
    window.addEventListener('pointerdown', cancelRestoration, {passive: true});
    window.addEventListener('wheel', cancelRestoration, {passive: true});
    window.addEventListener('keydown', cancelRestoration);
  });
  onUnmounted(() => {
    cancelRestoration();
    window.removeEventListener('pointerdown', cancelRestoration);
    window.removeEventListener('wheel', cancelRestoration);
    window.removeEventListener('keydown', cancelRestoration);
    routes.destroy();
  });
  return {canGoBack, write, back: () => routes.go(-1)};
}
