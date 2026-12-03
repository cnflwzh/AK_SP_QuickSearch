import {boot} from '../boot.ts';
import { createApp } from 'vue';
import QuickrefApp from './QuickrefApp.vue';
import { router } from '../router/index.ts';
import { registerExperimentalCommands } from './experimentalFeatures.ts';
/** Mounts the quick reference page. Boot owns shared hover previews and page readiness. */
async function mountQuickref(): Promise<() => void> {
  registerExperimentalCommands();
  const app = createApp(QuickrefApp);
  app.use(router);
  // Resolve the entry URL before painting; failed lazy routes retain the shell's recovery controls.
  await router.isReady().catch(() => {});
  app.mount('#app');
  return () => app.unmount();
}

void boot(mountQuickref);
