/** Shared lazy About dialog, mounted once and disposed during HMR. */
import {createApp} from 'vue';
import {aboutUnread} from './initialNotice.ts';
import AboutDialog from './AboutDialog.vue';
import {ABOUT_VERSION} from '../../../data/credits.ts';
import {mirrorEntryToken, mirrorReloadNotice} from '../settings/mirrorSite.ts';

const STORAGE_KEY = 'wsq.about';
const seenVersion = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
const markSeen = () => {
  aboutUnread.value = false;
  try {
    localStorage.setItem(STORAGE_KEY, String(ABOUT_VERSION));
  } catch {
    /* Private browsing. */
  }
};

/** 初始化未读提醒。show 从顶栏或页脚打开说明，dispose 卸载弹窗。 */
export function initAbout(onInitialNoticeComplete: () => void) {
  let host: HTMLDivElement | undefined;
  let app: ReturnType<typeof createApp> | undefined;
  let instance: InstanceType<typeof AboutDialog> | undefined;
  // 读过公告的玩家通常不会打开关于页；等实际展示时再创建来源列表和弹窗。
  function show(): void {
    if (!instance) {
      host = document.createElement('div');
      document.body.append(host);
      app = createApp(AboutDialog, {onSeen: markSeen});
      instance = app.mount(host) as InstanceType<typeof AboutDialog>;
    }
    instance.show();
  }
  aboutUnread.value =
    !mirrorEntryToken &&
    !mirrorReloadNotice &&
    seenVersion() !== String(ABOUT_VERSION);
  onInitialNoticeComplete();
  return {
    show,
    dispose() {
      app?.unmount();
      host?.remove();
    },
  };
}
