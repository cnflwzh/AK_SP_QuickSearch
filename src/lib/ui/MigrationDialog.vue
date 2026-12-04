<script setup lang="ts">
import {onMounted, ref} from 'vue';
import {useMigrationSender} from '../../quickref/components/useMirrorBackup.ts';
import StatusNotice from '../../quickref/components/StatusNotice.vue';
import type {SitePeer} from '../settings/domainMigration.ts';
import {downloadBlob} from './download.ts';

const {target} = defineProps<{target: SitePeer}>();
const emit = defineEmits<{dismiss: []}>();
const dialog = ref<HTMLDialogElement>();
const directHref = ref(target.origin);
const targetHost = new URL(target.origin).host;
const downloading = ref(false);
const downloadMessage = ref('');
const downloadFailed = ref(false);

async function exportBackup() {
  const {exportMirrorBackup} = await import('../../quickref/mirrorBackupStore.ts');
  return exportMirrorBackup(true);
}

const {start, busy, activeHere, message, failed, cancel} = useMigrationSender(
  target,
  exportBackup,
);

function show() {
  if (!dialog.value || dialog.value.open) return;
  const destination = new URL(target.origin);
  // 使用固定来源，仅复制同一页面的路径和筛选条件。
  destination.pathname = location.pathname;
  destination.search = location.search;
  destination.hash = location.hash;
  directHref.value = destination.href;
  dialog.value.showModal();
}

async function downloadBackup() {
  downloading.value = true;
  downloadMessage.value = '';
  downloadFailed.value = false;
  try {
    const text = await exportBackup();
    downloadBlob(
      new Blob([text], {type: 'application/json;charset=utf-8'}),
      '卫戍速查-迁移备份.json',
    );
    downloadMessage.value = '备份已导出。请在新站设置的「配置备份」中选择此文件。';
  } catch (cause) {
    downloadFailed.value = true;
    downloadMessage.value =
      cause instanceof Error ? cause.message : '存档导出失败，请重试。';
  } finally {
    downloading.value = false;
  }
}

function onClose() {
  cancel();
  emit('dismiss');
}

onMounted(show);
defineExpose({show});
</script>

<template>
  <dialog
    ref="dialog"
    class="migration-dialog"
    aria-labelledby="migration-title"
    aria-describedby="migration-description"
    @close="onClose">
    <h1 id="migration-title">卫戍速查已迁至新网址</h1>
    <p id="migration-description">
      旧站内容现已冻结，后续更新将在 <strong>{{ targetHost }}</strong> 发布。
    </p>
    <p>
      携带存档可把此浏览器中的界面设置、干员练度 Box、自建流派和支持的赛季记录带到新站。
      新站已有数据时，可以先预览再合并。
    </p>
    <div class="migration-main-actions">
      <button type="button" class="btn p" :disabled="busy || downloading" autofocus @click="start()">
        携带存档前往新站
      </button>
      <button v-if="activeHere" type="button" class="btn" @click="cancel()">
        取消交接
      </button>
      <a v-else class="btn" :href="directHref">直接打开新站</a>
    </div>
    <StatusNotice v-if="message" :tone="failed ? 'warning' : 'info'" :message="message" />
    <StatusNotice
      v-if="downloadMessage"
      :tone="downloadFailed ? 'danger' : 'success'"
      :message="downloadMessage" />
    <div class="migration-extra-actions">
      <button type="button" class="foot-about" :disabled="busy || downloading" @click="downloadBackup()">
        下载迁移备份
      </button>
      <form method="dialog">
        <button type="submit" class="foot-about">暂留旧站</button>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
.migration-dialog {
  width: min(100% - 24px, 536px);
  max-height: calc(100% - 24px);
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 24px 64px #0006;
}
.migration-dialog:modal {
  overscroll-behavior: contain;
}
.migration-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background: #0009;
}
.migration-dialog h1 {
  margin: 0 0 12px;
  font-size: clamp(20px, 5vw, 27px);
  line-height: 1.24;
}
.migration-dialog p {
  margin: 0 0 12px;
  color: var(--ink2);
  line-height: 1.55;
}
.migration-dialog strong {
  color: var(--ink);
  overflow-wrap: anywhere;
}
.migration-main-actions,
.migration-extra-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}
.migration-extra-actions {
  justify-content: space-between;
}
.migration-main-actions > .btn {
  min-height: 38px;
  text-decoration: none;
}
.migration-dialog :deep(.q-notice) {
  margin-block-start: 10px;
}
.migration-dialog :focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
@media (max-height: 600px), (max-width: 420px) {
  .migration-dialog {
    padding: 16px;
  }
}
</style>
