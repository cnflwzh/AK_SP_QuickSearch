import {shallowRef} from 'vue';

// 更新以未读标记提醒，首屏无需等待用户关闭说明。
export const aboutUnread = shallowRef(false);
export const initialNoticeComplete = shallowRef(false);

/** 启动时的公告已处理，或公告加载失败，页面可以展示自己的引导。 */
export function finishInitialNotice(): void {
  initialNoticeComplete.value = true;
}
