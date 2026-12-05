const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);

export interface BoxRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export function isPointInsideRect(
  x: number,
  y: number,
  rect: BoxRect,
): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/**
 * 自触发节点向上回溯至当前弹窗边界，检查是否存在可在当前手势方向滚动的内部容器。
 * - `wheel` 逐帧独立派发，精确检查目标方向是否还有剩余滚动余量；
 * - `touchmove` 在手势进行中由内部容器的 `overscroll-behavior: contain` 负责边界锁止，
 *   此处仅拦截落在 `::backdrop`、固定页眉或无滚动区域上的拖拽，避免中断可逆滑动手势。
 */
export function canConsumeScrollWithin(
  start: Element | null,
  boundary: Element,
  dx: number,
  dy: number,
  checkRemainingCapacity: boolean,
): boolean {
  if (typeof window === 'undefined' || !start || !boundary.contains(start)) {
    return false;
  }
  const vertical = Math.abs(dy) >= Math.abs(dx);
  let node: Element | null = start;
  while (node) {
    const style = window.getComputedStyle(node);
    if (vertical && Math.abs(dy) > 0) {
      if (
        SCROLLABLE_OVERFLOW.has(style.overflowY) &&
        node.scrollHeight > node.clientHeight + 1
      ) {
        if (!checkRemainingCapacity) return true;
        if (
          dy > 0 &&
          node.scrollTop + node.clientHeight < node.scrollHeight - 0.5
        )
          return true;
        if (dy < 0 && node.scrollTop > 0.5) return true;
      }
    } else if (!vertical && Math.abs(dx) > 0) {
      if (
        SCROLLABLE_OVERFLOW.has(style.overflowX) &&
        node.scrollWidth > node.clientWidth + 1
      ) {
        if (!checkRemainingCapacity) return true;
        if (
          dx > 0 &&
          node.scrollLeft + node.clientWidth < node.scrollWidth - 0.5
        )
          return true;
        if (dx < 0 && node.scrollLeft > 0.5) return true;
      }
    }
    if (node === boundary) break;
    node = node.parentElement;
  }
  return false;
}

/** 全局挂载一次：配合 `html:has(dialog[open])` 彻底阻断遮罩层、弹窗固定头部与触控穿透对底层页面的滚动。 */
export function initModalScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};

  // 浏览器维护这个实时集合。只看页面上的 dialog，不随长列表增删遍历卡片子树。
  const dialogs = document.getElementsByTagName('dialog');
  function hasOpenDialog(): boolean {
    for (const dialog of dialogs) {
      if (dialog.open) return true;
    }
    return false;
  }

  function dialogForTarget(target: Element | null): HTMLDialogElement | null {
    return target?.closest<HTMLDialogElement>('dialog[open]') ?? null;
  }

  function allowsSideBySideScroll(target: Element | null): boolean {
    // PRTS 的非模态详情允许 Wiki 独立滚动；原生模态打开时仍须锁住背景。
    if (!target?.closest('.prts-panel')) return false;
    for (const dialog of dialogs) {
      if (dialog.open && dialog.matches(':modal')) return false;
    }
    return true;
  }

  let touchStartX = 0;
  let touchStartY = 0;

  function onWheel(event: WheelEvent): void {
    if (event.defaultPrevented || event.ctrlKey) return;
    if (!hasOpenDialog()) return;

    const target = event.target instanceof Element ? event.target : null;
    if (allowsSideBySideScroll(target)) return;
    const topDialog = dialogForTarget(target);

    if (
      !target ||
      !topDialog ||
      (target === topDialog &&
        !isPointInsideRect(
          event.clientX,
          event.clientY,
          topDialog.getBoundingClientRect(),
        ))
    ) {
      if (event.cancelable) event.preventDefault();
      return;
    }

    if (
      !canConsumeScrollWithin(
        target,
        topDialog,
        event.deltaX,
        event.deltaY,
        true,
      ) &&
      event.cancelable
    ) {
      event.preventDefault();
    }
  }

  function onTouchStart(event: TouchEvent): void {
    if (event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  }

  function onTouchMove(event: TouchEvent): void {
    if (event.defaultPrevented || event.touches.length !== 1) return;
    if (!hasOpenDialog()) return;

    const target = event.target instanceof Element ? event.target : null;
    if (allowsSideBySideScroll(target)) return;
    const topDialog = dialogForTarget(target);

    const touch = event.touches[0];
    const dx = touchStartX - touch.clientX;
    const dy = touchStartY - touch.clientY;

    if (
      !target ||
      !topDialog ||
      (target === topDialog &&
        !isPointInsideRect(
          touch.clientX,
          touch.clientY,
          topDialog.getBoundingClientRect(),
        ))
    ) {
      if (event.cancelable) event.preventDefault();
      return;
    }

    if (
      target.closest('input, textarea, [contenteditable="true"]') &&
      Math.abs(dx) > Math.abs(dy)
    ) {
      return;
    }

    if (target.closest('input[type="range"]')) return;

    if (
      !canConsumeScrollWithin(target, topDialog, dx, dy, false) &&
      event.cancelable
    ) {
      event.preventDefault();
    }
  }

  document.addEventListener('wheel', onWheel, {passive: false});
  document.addEventListener('touchstart', onTouchStart, {passive: true});
  document.addEventListener('touchmove', onTouchMove, {passive: false});

  return () => {
    document.removeEventListener('wheel', onWheel);
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
  };
}
