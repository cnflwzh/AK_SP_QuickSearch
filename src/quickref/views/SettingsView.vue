<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, ref, shallowRef, watch} from 'vue';
import {
  NUMBER_TOOLS,
  SEASON_META,
  REGISTERED_SEASON_IDS,
} from '../../../data/index.ts';
import LiveStatus from '../../lib/ui/LiveStatus.vue';
import {downloadBlob} from '../../lib/ui/download.ts';
import {layoutReport} from '../../lib/ui/layoutDiagnostics.ts';
import {
  analyticsConsent,
  initializeAnalytics,
  isAnalyticsEnabled,
  setAnalyticsConsent,
  trackMigrationEvent,
} from '../../lib/runtime/analytics.ts';
import {
  CONTENT_TAB_IDS,
  CUSTOMIZABLE_TOOL_IDS,
  MAX_SETTINGS_BACKUP_BYTES,
  applySettings,
  parseMigrationBackup,
  parseSettingsBackup,
  resetAllSettings,
  resetContentTabs,
  serializeSettingsBackup,
  settings,
  toggleContentTabHidden,
  toggleToolHidden,
  updateSetting,
  visibleContentTabs,
  type CardDensity,
  type ContentTabId,
  type CornerRadiusStyle,
  type CustomizableToolId,
  type FontScale,
  type SettingsBackup,
  type ThemePreference,
} from '../../lib/settings/index.ts';
import {OWNABLE_OPERATORS} from '../../lib/box/model.ts';
import {
  prepareBoxImport,
  boxSeasonActivatedCount,
  boxSeasonBorrowedCount,
  boxSeasonCount,
  boxSeasonMaxedCount,
  boxStorageWriteFailed,
  exportOperatorBox,
} from '../../lib/box/store.ts';
import {PAGE_LABELS} from '../../router/location.ts';
import {navigate} from '../../router/navigation.ts';
import {plans, restorePlanBackup} from '../planStore.ts';
import {
  commitMirrorBackup,
  exportMirrorBackup,
  previewMirrorBackup,
} from '../mirrorBackupStore.ts';
import {useSortableTabs} from '../components/useSortableTabs.ts';
import {useMirrorBackup} from '../components/useMirrorBackup.ts';
import {
  mirrorReloadNotice,
  saveMirrorReloadNotice,
  takeMirrorReloadAttribution,
  type MirrorDirection,
  type MirrorPeer,
} from '../../lib/settings/mirrorSite.ts';
import {
  isLegacyOrigin,
  isNewOrigin,
  type MigrationAttribution,
} from '../../lib/settings/domainMigration.ts';
import type {MigrationToolId} from '../../lib/settings/migrationTools.ts';
import Segmented from '../components/Segmented.vue';
import SelectInput, {type SelectOption} from '../components/SelectInput.vue';
import ConfirmButton from '../components/ConfirmButton.vue';
import CopyButton from '../components/CopyButton.vue';
import {useClipboardCopy} from '../components/useClipboardCopy.ts';
import DeveloperDiagnostics from '../components/DeveloperDiagnostics.vue';
import ViewportBreakpointEditor from '../components/ViewportBreakpointEditor.vue';
import StatusNotice from '../components/StatusNotice.vue';
import '../workbench.css';

defineProps<{mirrorOnly?: boolean}>();
const {copyText, reset: resetCopy} = useClipboardCopy();

const THEME_OPTIONS: readonly {id: ThemePreference; label: string}[] = [
  {id: 'system', label: '跟随系统'},
  {id: 'light', label: '浅色'},
  {id: 'dark', label: '夜间'},
];
const debugOptions = [
  {
    key: 'debugLayoutDetails',
    title: '显示导航布局',
    hint: '在尺寸浮窗下显示当前导航布局和标题栏状态。',
  },
  {
    key: 'debugLayoutBounds',
    title: '标出布局边界',
    hint: '实线标记主要容器，虚线标记导航和抽屉内的区域。',
  },
] as const;
const DENSITY_OPTIONS: readonly {id: CardDensity; label: string}[] = [
  {id: 'auto', label: '自动'},
  {id: 'comfortable', label: '舒适'},
  {id: 'compact', label: '紧凑'},
];
const FONT_OPTIONS: readonly {id: FontScale; label: string}[] = [
  {id: 'normal', label: '标准'},
  {id: 'large', label: '大字号'},
];
const RADIUS_OPTIONS: readonly {id: CornerRadiusStyle; label: string}[] = [
  {id: 'apple', label: '圆润'},
  {id: 'balanced', label: '适中'},
  {id: 'sharp', label: '利落'},
];

const MODULE_TOGGLES = [
  {
    key: 'showRunBanner',
    title: '跨页本局横幅',
  },
  {
    key: 'showWikiLinks',
    title: 'PRTS 分屏入口',
  },
  {
    key: 'showRequestButtons',
    title: '联机求牌按钮',
  },
  {
    key: 'showHeader',
    title: '顶部标题与教程栏',
  },
  {
    key: 'showTabCounts',
    title: '栏目数量角标',
  },
  {
    key: 'showFooter',
    title: '页脚来源与说明',
  },
] as const;

const HABIT_TOGGLES = [
  {
    key: 'showSkillRecommendations',
    title: '展示干员技能推荐与流派携带标记',
  },
  {
    key: 'defaultOperatorElite',
    title: '干员列表默认展示「精锐」词条',
  },
  {
    key: 'enableHoverPeek',
    title: '悬停或长按弹出词条速览小卡',
  },
  {
    key: 'enableSwipeTabs',
    title: '触屏左右滑动切换顶部栏目',
  },
  {
    key: 'collapsePresetBuilds',
    title: '「切换流派」抽屉默认折叠预设',
  },
] as const;

const toolMap = new Map(NUMBER_TOOLS.map((tool) => [tool.id, tool.label]));
const customizableTools = CUSTOMIZABLE_TOOL_IDS.map((id) => ({
  id,
  label: toolMap.get(id) ?? id,
}));

const themeIndex = computed(() =>
  Math.max(
    0,
    THEME_OPTIONS.findIndex((item) => item.id === settings.theme),
  ),
);
const densityIndex = computed(() =>
  Math.max(
    0,
    DENSITY_OPTIONS.findIndex((item) => item.id === settings.cardDensity),
  ),
);
const fontIndex = computed(() =>
  Math.max(
    0,
    FONT_OPTIONS.findIndex((item) => item.id === settings.fontScale),
  ),
);
const radiusIndex = computed(() =>
  Math.max(
    0,
    RADIUS_OPTIONS.findIndex((item) => item.id === settings.cornerRadius),
  ),
);
const visibleTabList = computed(() => visibleContentTabs());
const defaultTabOptions = computed<
  readonly SelectOption<'last' | ContentTabId>[]
>(() => [
  {value: 'last', label: '上次浏览的页面（默认）'},
  ...visibleTabList.value.map((tabId) => ({
    value: tabId,
    label: PAGE_LABELS[tabId],
  })),
]);
const isDefaultTabOrder = computed(
  () =>
    settings.hiddenTabs.length === 0 &&
    settings.defaultTab === 'last' &&
    settings.tabOrder.every((id, index) => id === CONTENT_TAB_IDS[index]),
);
const visibleToolCount = computed(
  () => CUSTOMIZABLE_TOOL_IDS.length - settings.hiddenTools.length,
);
const showTabSorter = ref(false);
const visibleTabSummary = computed(() =>
  visibleTabList.value.map((id) => PAGE_LABELS[id]).join(' · '),
);

const {
  displayedTabOrder,
  draggedTab,
  droppingTab,
  nudgedTab,
  setSlotRef,
  onRowPointerDown,
  handleMoveTab,
} = useSortableTabs();

/* ---------- 导入导出与重置 ---------- */
const fileInput = ref<HTMLInputElement>();
const includePlansInExport = ref(true);

function openBoxTool(): void {
  void navigate({path: '/box'});
}
// 空流派与空 Box 会由序列化器自动省略，默认全选让玩家一键即可完整备份。
const includeBoxInExport = ref(true);
const showMoreBackupOptions = ref(false);
const importPlansFromBackup = ref(true);
const importBoxFromBackup = ref(true);
const importPageSettings = ref(true);
const importTools = ref<MigrationToolId[]>([]);
type SeasonArchive = NonNullable<SettingsBackup['archive']>;
const lastSeasonArchive = shallowRef<SeasonArchive | null>(null);
const mirrorPreview = shallowRef<ReturnType<typeof previewMirrorBackup> | null>(
  null,
);
const mirrorSection = ref<HTMLElement>();
const previewSection = ref<HTMLElement>();
const showPasteBox = ref(false);
const pasteText = ref('');
const exportTextFallback = ref('');
const readingFile = ref(false);
const pendingBackup = shallowRef<SettingsBackup | null>(null);
const pendingSourceName = ref('');
const errorMessage = ref('');
const statusMessage = ref(mirrorReloadNotice);
let readRequest = 0;
let pendingAttribution: MigrationAttribution | undefined;
const resumedAttribution = takeMirrorReloadAttribution();
if (resumedAttribution) trackMigrationEvent('restore', resumedAttribution);

const mirrorChanges = computed(() => mirrorPreview.value?.changes);

const {
  peer,
  migration,
  busy: mirrorBusy,
  activeHere: mirrorActiveHere,
  message: mirrorMessage,
  failed: mirrorFailed,
  recovery: mirrorRecovery,
  start: openMirror,
  cancel: cancelMirror,
} = useMirrorBackup(exportMirrorBackup, receiveMirrorBackup);
const sameGenMirror = computed(() =>
  peer && peer.origin !== migration?.origin ? peer : null,
);
const newSite = !!migration && isNewOrigin(location.origin);

watch(
  mirrorRecovery,
  (action) => {
    if (action) mirrorSection.value?.focus();
  },
  {flush: 'post'},
);

function startMirror(direction: MirrorDirection, target: MirrorPeer | null) {
  if (!target) return;
  clearNotices();
  openMirror(direction, target);
}

function prepareMirrorPreview(
  backup: SettingsBackup,
  sourceName: string,
  attribution?: MigrationAttribution,
) {
  const preview = previewMirrorBackup(backup);
  pendingBackup.value = backup;
  pendingSourceName.value = sourceName;
  pendingAttribution = attribution;
  mirrorPreview.value = preview;
  const {changes} = preview;
  importPageSettings.value = changes.settings > 0 && !changes.incomingDefault;
  importPlansFromBackup.value = changes.plans > 0;
  importBoxFromBackup.value = changes.newOperators + changes.upgrades > 0;
  importTools.value = changes.tools
    .filter((group) => group.changed && !group.existing)
    .map((group) => group.id);
  return changes;
}

function receiveMirrorBackup(
  text: string,
  source: MirrorPeer,
  sourceSeason: string | undefined,
  method: 'one_click' | 'retrieve',
): void {
  if (pendingBackup.value || readingFile.value)
    throw new Error('接收页还有待处理的配置，请先完成或取消，再重试。');
  clearNotices();
  const migrating = source.origin === migration?.origin;
  const backup = migrating
    ? parseMigrationBackup(text)
    : parseSettingsBackup(text);
  if (migrating && sourceSeason && backup.season !== sourceSeason)
    throw new Error(
      '备份来源赛季与发送页声明的赛季不一致，请在来源站重新导出。',
    );
  if (!migrating && (backup.tools || backup.archive))
    throw new Error('请使用同地区的新旧网址交接迁移备份。');
  const sourceOrigin = source.origin;
  const attribution =
    migrating && newSite && isLegacyOrigin(sourceOrigin)
      ? {sourceOrigin, method}
      : undefined;
  const changes = prepareMirrorPreview(backup, source.name, attribution);
  // 跨季原始备份含有不会写入本站的数据。即使目标全空或没有差异，也留给玩家确认和下载。
  if (
    !backup.archive &&
    !changes.settings &&
    !changes.plans &&
    !changes.newOperators &&
    !changes.upgrades &&
    !changes.tools.some((group) => group.changed)
  ) {
    cancelImportPreview();
    statusMessage.value = backup.skippedTools
      ? `本站已包含可恢复的内容。本次跳过${skippedToolSummary(backup.skippedTools)}。`
      : '本站已包含这份存档的全部内容。';
  } else if (!backup.archive && changes.empty) {
    confirmImportBackup();
    if (errorMessage.value) throw new Error(errorMessage.value);
  }
  void nextTick(() =>
    (previewSection.value ?? mirrorSection.value)?.focus({
      preventScroll: false,
    }),
  );
}

onBeforeUnmount(() => {
  readRequest++;
});

const previewExportedAt = computed(() =>
  pendingBackup.value
    ? new Date(pendingBackup.value.exportedAt).toLocaleString('zh-CN')
    : '',
);
const previewSummary = computed(() => {
  if (!pendingBackup.value) return '';
  const target = pendingBackup.value.settings;
  const themeLabel =
    THEME_OPTIONS.find((item) => item.id === target.theme)?.label ??
    target.theme;
  const densityLabel =
    DENSITY_OPTIONS.find((item) => item.id === target.cardDensity)?.label ??
    target.cardDensity;
  const parts = [themeLabel, densityLabel];
  if (target.hiddenTabs.length) {
    parts.push(`隐藏 ${target.hiddenTabs.length} 个栏目`);
  }
  if (target.hiddenTools.length) {
    parts.push(`隐藏 ${target.hiddenTools.length} 个子工具`);
  }
  if (target.collapsePresetBuilds) {
    parts.push('折叠预设流派');
  }
  if (pendingBackup.value.plans?.length) {
    parts.push(`附带 ${pendingBackup.value.plans.length} 套流派`);
  }
  const boxCount = pendingBackup.value.box
    ? Object.keys(pendingBackup.value.box).length
    : 0;
  if (boxCount > 0) {
    parts.push(`附带 ${boxCount} 名干员练度`);
  }
  return parts.join(' · ');
});

function clearNotices(): void {
  resetCopy();
  errorMessage.value = '';
  statusMessage.value = '';
  mirrorMessage.value = '';
  mirrorRecovery.value = null;
  exportTextFallback.value = '';
}

function buildExportJson(): {
  json: string;
  extras: string[];
} {
  const fullDefaultExport =
    includePlansInExport.value && includeBoxInExport.value;
  if (migration && !newSite && fullDefaultExport) {
    const json = exportMirrorBackup(true);
    const extras: string[] = [];
    if (plans.length) extras.push(`${plans.length} 套流派`);
    if (boxSeasonCount.value || boxSeasonBorrowedCount.value) {
      extras.push(`${boxSeasonCount.value} 名自持练度`);
    }
    return {json, extras};
  }
  const bundled =
    includePlansInExport.value && plans.length ? plans : undefined;
  const rawBox = includeBoxInExport.value ? exportOperatorBox() : undefined;
  const bundledBox = rawBox && Object.keys(rawBox).length ? rawBox : undefined;
  const json = serializeSettingsBackup(settings, bundled, bundledBox);
  const extras: string[] = [];
  if (bundled?.length) extras.push(`${bundled.length} 套流派`);
  if (bundledBox) extras.push(`${Object.keys(bundledBox).length} 名干员练度`);
  return {json, extras};
}

function exportSettingsFile(): void {
  clearNotices();
  try {
    const {json, extras} = buildExportJson();
    const now = new Date();
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      `卫戍速查-存档备份-${date}.json`,
    );
    statusMessage.value = extras.length
      ? `已导出备份文件（含界面设置、${extras.join('、')}）。`
      : '已导出备份文件。';
  } catch (cause) {
    errorMessage.value =
      cause instanceof Error ? cause.message : '备份导出失败，请重试。';
  }
}

function downloadSourceArchive(archive: SeasonArchive): void {
  try {
    downloadBlob(
      new Blob([archive.text], {type: 'application/json;charset=utf-8'}),
      `卫戍速查-${archive.season}-来源原始备份.json`,
    );
  } catch (cause) {
    errorMessage.value =
      cause instanceof Error ? cause.message : '原始备份下载失败。';
  }
}

function skippedSeasonItems(archive: SeasonArchive): string {
  const items = [];
  if (archive.plans) items.push(`${archive.plans} 套流派`);
  if (archive.borrowed) items.push(`${archive.borrowed} 名助战`);
  if (archive.otherBox)
    items.push(`${archive.otherBox} 名本站无法识别的自持练度`);
  if (archive.mistakes) items.push(`${archive.mistakes} 条错题`);
  if (archive.recent) items.push(`${archive.recent} 条最近查看记录`);
  return items.length
    ? `本次跳过${items.join('、')}。这些内容留在原赛季，可下载原始备份。`
    : '这份备份中没有需要跳过的赛季专属内容。';
}

function skippedToolSummary(
  skipped: NonNullable<SettingsBackup['skippedTools']>,
): string {
  const items = [];
  if (skipped.mistakes) items.push(`${skipped.mistakes} 条错题`);
  if (skipped.recent) items.push(`${skipped.recent} 条最近查看记录`);
  return items.join('、');
}

async function copySettingsText(): Promise<void> {
  clearNotices();
  try {
    const {json, extras} = buildExportJson();
    const outcome = await copyText(json);
    if (outcome === 'superseded') return;
    if (outcome === 'copied') {
      statusMessage.value = extras.length
        ? `已复制备份文本（含 ${extras.join('、')}），可在其他设备粘贴恢复。`
        : '已复制备份文本，可在其他设备粘贴恢复。';
    } else {
      exportTextFallback.value = json;
      statusMessage.value = '浏览器未授予剪贴板权限，请手动全选下方文本复制。';
    }
  } catch (cause) {
    errorMessage.value =
      cause instanceof Error ? cause.message : '配置序列化失败，请重试。';
  }
}

function loadBackupText(
  text: string,
  sourceLabel: string,
  method: 'file' | 'paste',
): void {
  let backup: SettingsBackup;
  try {
    backup = parseSettingsBackup(text);
  } catch (cause) {
    // 若导入的是其他赛季的旧版备份（v1–v4），自动切换为跨赛季兼容解析并展示安全预览，无需用户事先手动勾选。
    if (cause instanceof Error && cause.message.includes('其他赛季')) {
      backup = parseMigrationBackup(text);
    } else {
      throw cause;
    }
  }
  if (backup.tools || backup.archive) {
    const sourceOrigin = backup.legacySource;
    const attribution =
      newSite && sourceOrigin ? {sourceOrigin, method} : undefined;
    prepareMirrorPreview(backup, sourceLabel, attribution);
    return;
  }
  pendingBackup.value = backup;
  pendingAttribution = undefined;
  mirrorPreview.value = null;
  importPageSettings.value = true;
  pendingSourceName.value = sourceLabel;
  importPlansFromBackup.value = (backup.plans?.length ?? 0) > 0;
  importBoxFromBackup.value = Object.keys(backup.box ?? {}).length > 0;
}

async function onSelectFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const request = ++readRequest;
  clearNotices();
  pendingBackup.value = null;
  pendingAttribution = undefined;
  readingFile.value = true;
  try {
    if (file.size > MAX_SETTINGS_BACKUP_BYTES) {
      throw new Error('配置文件超过 5 MB，请选择正确的配置备份文件。');
    }
    // 保留原始 UTF-8 BOM，跨季下载可还原玩家选择的备份。
    const text = new TextDecoder('utf-8', {
      ignoreBOM: true,
      fatal: true,
    }).decode(await file.arrayBuffer());
    if (request !== readRequest) return;
    loadBackupText(text, file.name, 'file');
  } catch (cause) {
    if (request === readRequest) {
      errorMessage.value =
        cause instanceof Error ? cause.message : '文件读取失败，请重试。';
    }
  } finally {
    if (request === readRequest) readingFile.value = false;
  }
}

function parsePastedBackup(): void {
  // 粘贴的新配置取代尚未完成的文件读取，旧请求不得覆盖当前预览。
  readRequest++;
  readingFile.value = false;
  clearNotices();
  pendingBackup.value = null;
  pendingAttribution = undefined;
  if (!pasteText.value.trim()) {
    errorMessage.value = '请先粘贴导出的配置 JSON 文本。';
    return;
  }
  try {
    loadBackupText(pasteText.value, '剪贴板文本', 'paste');
  } catch (cause) {
    errorMessage.value =
      cause instanceof Error ? cause.message : '配置解析失败，请检查粘贴内容。';
  }
}

function confirmImportBackup(): void {
  if (!pendingBackup.value) return;
  clearNotices();
  try {
    const incomingPlans = pendingBackup.value.plans;
    const incomingBox = importBoxFromBackup.value
      ? pendingBackup.value.box
      : undefined;
    const messages: string[] = [];
    let merged;
    let restoredTools = false;
    let appliedAttribution: MigrationAttribution | undefined;
    if (mirrorPreview.value) {
      const preview = mirrorPreview.value;
      merged = commitMirrorBackup(preview, pendingBackup.value, {
        settings: importPageSettings.value,
        plans: importPlansFromBackup.value,
        box: importBoxFromBackup.value,
        tools: importTools.value,
      });
      const {changes} = preview;
      if (
        (importPageSettings.value && changes.settings) ||
        merged?.additions.length ||
        (importBoxFromBackup.value &&
          changes.newOperators + changes.upgrades) ||
        importTools.value.length
      )
        appliedAttribution = pendingAttribution;
      if (importTools.value.length) {
        restoredTools = true;
        const labels = mirrorPreview.value.changes.tools
          .filter((group) => importTools.value.includes(group.id))
          .map((group) => group.label);
        messages.push('已恢复' + labels.join('、'));
      }
    } else {
      const commitBox = incomingBox ? prepareBoxImport(incomingBox) : undefined;
      if (importPlansFromBackup.value && incomingPlans?.length)
        merged = restorePlanBackup(incomingPlans);
      commitBox?.();
      const savedSettings =
        !importPageSettings.value ||
        applySettings(pendingBackup.value.settings);
      if (!savedSettings || (commitBox && boxStorageWriteFailed.value)) {
        errorMessage.value =
          '当前页面已应用所选内容，但本机存储写入失败。请保持页面打开，导出配置或释放空间后重试。';
        return;
      }
    }
    if (merged) {
      messages.push(`新增流派 ${merged.additions.length} 套`);
      if (merged.skipped) messages.push(`跳过重复 ${merged.skipped} 套`);
      if (merged.conflicts)
        messages.push(`冲突保留副本 ${merged.conflicts} 套`);
    }
    if (incomingBox) {
      messages.push(`合并 ${Object.keys(incomingBox).length} 名干员练度`);
    }
    if (importPageSettings.value) messages.unshift('已应用页面设置');
    const skipped = pendingBackup.value.skippedTools;
    statusMessage.value =
      (messages.length ? messages.join('，') + '。' : '已保留本站存档。') +
      (skipped ? `本次跳过${skippedToolSummary(skipped)}。` : '');
    if (pendingBackup.value.archive) {
      lastSeasonArchive.value = pendingBackup.value.archive;
    }
    pendingBackup.value = null;
    pendingAttribution = undefined;
    pendingSourceName.value = '';
    mirrorPreview.value = null;
    pasteText.value = '';
    showPasteBox.value = false;
    showMoreBackupOptions.value = false;
    if (restoredTools) {
      initializeAnalytics();
      const attribution =
        analyticsConsent.value === 'granted' ? appliedAttribution : undefined;
      if (
        !saveMirrorReloadNotice(statusMessage.value, attribution) &&
        attribution
      )
        trackMigrationEvent('restore', attribution);
      // 浏览器先排入跨窗口回执，再让错题本和最近查看重新读取已恢复的记录。
      window.setTimeout(() => location.reload(), 0);
    } else if (appliedAttribution) {
      trackMigrationEvent('restore', appliedAttribution);
    }
  } catch (cause) {
    errorMessage.value =
      cause instanceof Error ? cause.message : '导入应用失败，请重试。';
  }
}

function cancelImportPreview(): void {
  readRequest++;
  readingFile.value = false;
  pendingBackup.value = null;
  pendingAttribution = undefined;
  pendingSourceName.value = '';
  mirrorPreview.value = null;
}

function handleToggleTool(id: CustomizableToolId): void {
  clearNotices();
  if (!toggleToolHidden(id)) {
    errorMessage.value = '至少需要保留 1 个小工具子栏目显示。';
  }
}

function handleToggleTab(id: ContentTabId): void {
  clearNotices();
  if (!toggleContentTabHidden(id)) {
    errorMessage.value = '顶部至少需要保留 1 个可见栏目。';
  }
}

function handleResetAll(): void {
  clearNotices();
  resetAllSettings();
  statusMessage.value =
    '已恢复全部默认设置（自建流派与本局记录保留不受影响）。';
}
</script>

<template>
  <div class="settings-view workbench-controls">
    <div class="settings-grid">
      <!-- 1. 外观与显示 -->
      <section
        v-if="!mirrorOnly"
        class="panel settings-card"
        aria-labelledby="set-appearance">
        <header class="settings-card-head">
          <h2 id="set-appearance">外观与显示</h2>
        </header>

        <div class="settings-rows">
          <div class="settings-row">
            <div class="settings-row-info">
              <b>主题模式</b>
            </div>
            <Segmented
              :labels="THEME_OPTIONS.map((item) => item.label)"
              :active="themeIndex"
              attr="set-theme"
              @change="updateSetting('theme', THEME_OPTIONS[$event].id)" />
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <b>圆角风格</b>
            </div>
            <Segmented
              :labels="RADIUS_OPTIONS.map((item) => item.label)"
              :active="radiusIndex"
              attr="set-radius"
              @change="
                updateSetting('cornerRadius', RADIUS_OPTIONS[$event].id)
              " />
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <b>卡片密度</b>
              <small>自动模式下小窗自动切换紧凑排版</small>
            </div>
            <Segmented
              :labels="DENSITY_OPTIONS.map((item) => item.label)"
              :active="densityIndex"
              attr="set-density"
              @change="
                updateSetting('cardDensity', DENSITY_OPTIONS[$event].id)
              " />
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <b>界面字号</b>
            </div>
            <Segmented
              :labels="FONT_OPTIONS.map((item) => item.label)"
              :active="fontIndex"
              attr="set-font"
              @change="updateSetting('fontScale', FONT_OPTIONS[$event].id)" />
          </div>

          <label class="settings-toggle-row">
            <span class="settings-row-info">
              <b>减弱动画与过渡效果</b>
            </span>
            <input
              type="checkbox"
              role="switch"
              class="settings-switch"
              :checked="settings.reducedMotion"
              @change="
                updateSetting(
                  'reducedMotion',
                  ($event.target as HTMLInputElement).checked,
                )
              " />
          </label>
        </div>
      </section>

      <!-- 2. 查牌与个人偏好 -->
      <section
        v-if="!mirrorOnly"
        class="panel settings-card"
        aria-labelledby="set-habits">
        <header class="settings-card-head">
          <h2 id="set-habits">查牌与交互偏好</h2>
        </header>

        <div class="settings-rows">
          <label
            v-for="item in HABIT_TOGGLES"
            :key="item.key"
            class="settings-toggle-row">
            <span class="settings-row-info">
              <b>{{ item.title }}</b>
            </span>
            <input
              type="checkbox"
              role="switch"
              class="settings-switch"
              :checked="settings[item.key]"
              @change="
                updateSetting(
                  item.key,
                  ($event.target as HTMLInputElement).checked,
                )
              " />
          </label>

          <div class="settings-row">
            <div class="settings-row-info">
              <b>干员练度与自持加成 Box</b>
              <small>
                自持 {{ boxSeasonCount }}/{{ OWNABLE_OPERATORS.length }} · 激活
                {{ boxSeasonActivatedCount }} · 满加成 {{ boxSeasonMaxedCount }}
                <template v-if="boxSeasonBorrowedCount">
                  · 助战 {{ boxSeasonBorrowedCount }}
                </template>
              </small>
            </div>
            <button type="button" class="btn" @click="openBoxTool">
              管理练度 →
            </button>
          </div>
        </div>
      </section>

      <!-- 3. 导航与模块定制（合并默认首页、顶部栏目排序、小工具与页面元素显隐） -->
      <section
        v-if="!mirrorOnly"
        class="panel settings-card"
        aria-labelledby="set-tabs">
        <header class="settings-card-head">
          <h2 id="set-tabs">导航与模块定制</h2>
          <ConfirmButton
            v-if="!isDefaultTabOrder"
            label="恢复默认栏目"
            confirm-label="确认恢复"
            title="恢复栏目顺序、显隐和默认首页"
            @confirm="resetContentTabs" />
        </header>

        <div class="settings-rows">
          <label class="settings-row settings-select-line">
            <span class="settings-row-info">
              <b>打开网站默认进入</b>
            </span>
            <SelectInput
              aria-label="打开网站默认进入"
              :model-value="settings.defaultTab"
              :options="defaultTabOptions"
              @update:model-value="updateSetting('defaultTab', $event)" />
          </label>

          <div class="settings-subblock settings-nav-block">
            <div class="settings-nav-summary-row">
              <div class="settings-row-info">
                <b>
                  顶部栏目顺序与显隐
                  <span class="settings-inline-badge">
                    {{ visibleTabList.length }}/{{ CONTENT_TAB_IDS.length }}
                  </span>
                </b>
                <small class="settings-tab-preview">
                  {{ visibleTabSummary }}
                </small>
              </div>
              <button
                type="button"
                :class="['btn', 'settings-more-btn', {on: showTabSorter}]"
                :aria-expanded="showTabSorter"
                aria-controls="settings-tab-sorter"
                @click="showTabSorter = !showTabSorter">
                {{ showTabSorter ? '收起排序 ▴' : '排序 / 隐藏 ▾' }}
              </button>
            </div>

            <div
              id="settings-tab-sorter"
              :class="[
                'q-drawer',
                'settings-tab-drawer',
                {open: showTabSorter, 'is-dragging-open': draggedTab !== null},
              ]"
              :inert="!showTabSorter">
              <div class="q-drawer-inner">
                <TransitionGroup
                  tag="ul"
                  name="tab-sort"
                  :class="[
                    'settings-tab-list',
                    {'is-sorting': draggedTab !== null},
                  ]"
                  aria-label="栏目顺序与显隐设置">
                  <li
                    v-for="(tabId, index) in displayedTabOrder"
                    :key="tabId"
                    :ref="(el) => setSlotRef(tabId, el)"
                    :class="[
                      'settings-tab-slot',
                      {
                        'is-dragging': draggedTab === tabId,
                        'is-dropping': droppingTab === tabId,
                        'is-nudged': nudgedTab === tabId,
                      },
                    ]">
                    <div
                      :class="[
                        'settings-tab-item',
                        {
                          hidden: settings.hiddenTabs.includes(tabId),
                          dragging: draggedTab === tabId,
                          dropping: droppingTab === tabId,
                        },
                      ]"
                      @pointerdown="onRowPointerDown(tabId, $event)">
                      <span
                        class="settings-drag-grip"
                        aria-hidden="true"
                        title="上下拖拽调整顺序">
                        ⋮⋮
                      </span>
                      <span class="settings-tab-idx" aria-hidden="true">
                        {{ index + 1 }}
                      </span>
                      <span class="settings-tab-name">
                        {{ PAGE_LABELS[tabId] }}
                      </span>
                      <div class="settings-tab-btns">
                        <button
                          type="button"
                          class="btn settings-step-btn"
                          :disabled="index === 0"
                          :aria-label="`将${PAGE_LABELS[tabId]}向前移动一位`"
                          @click="handleMoveTab(tabId, -1)">
                          ↑
                        </button>
                        <button
                          type="button"
                          class="btn settings-step-btn"
                          :disabled="index === displayedTabOrder.length - 1"
                          :aria-label="`将${PAGE_LABELS[tabId]}向后移动一位`"
                          @click="handleMoveTab(tabId, 1)">
                          ↓
                        </button>
                        <button
                          type="button"
                          :class="[
                            'btn',
                            'settings-vis-btn',
                            {off: settings.hiddenTabs.includes(tabId)},
                          ]"
                          :aria-pressed="!settings.hiddenTabs.includes(tabId)"
                          :disabled="
                            !settings.hiddenTabs.includes(tabId) &&
                            visibleTabList.length <= 1
                          "
                          @click="handleToggleTab(tabId)">
                          {{
                            settings.hiddenTabs.includes(tabId)
                              ? '已隐藏'
                              : '显示中'
                          }}
                        </button>
                      </div>
                    </div>
                  </li>
                </TransitionGroup>
              </div>
            </div>
          </div>

          <div class="settings-subblock">
            <div class="settings-row-info">
              <b>
                「小工具」子栏目
                <span class="settings-inline-badge">
                  {{ visibleToolCount }}/{{ CUSTOMIZABLE_TOOL_IDS.length }}
                </span>
              </b>
            </div>
            <div
              class="settings-tool-pills"
              role="group"
              aria-label="小工具子栏目">
              <button
                v-for="tool in customizableTools"
                :key="tool.id"
                type="button"
                :class="[
                  'settings-tool-pill',
                  {on: !settings.hiddenTools.includes(tool.id)},
                ]"
                :aria-pressed="!settings.hiddenTools.includes(tool.id)"
                :disabled="
                  !settings.hiddenTools.includes(tool.id) &&
                  visibleToolCount <= 1
                "
                @click="handleToggleTool(tool.id)">
                {{
                  settings.hiddenTools.includes(tool.id)
                    ? `+ ${tool.label}`
                    : `✓ ${tool.label}`
                }}
              </button>
            </div>
          </div>

          <div class="settings-subblock settings-subblock-last">
            <div class="settings-row-info">
              <b>界面模块显隐</b>
            </div>
            <div
              class="settings-tool-pills"
              role="group"
              aria-label="界面模块显隐">
              <button
                v-for="item in MODULE_TOGGLES"
                :key="item.key"
                type="button"
                :class="['settings-tool-pill', {on: settings[item.key]}]"
                :aria-pressed="settings[item.key]"
                @click="updateSetting(item.key, !settings[item.key])">
                {{ settings[item.key] ? `✓ ${item.title}` : `+ ${item.title}` }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 备份、同步与重置 -->
      <section
        class="panel settings-card"
        :class="{'mirror-only': mirrorOnly, 'new-site-backup': newSite}"
        :aria-label="mirrorOnly ? '存档交接' : undefined"
        :aria-labelledby="mirrorOnly ? undefined : 'set-backup'">
        <header v-if="!mirrorOnly" class="settings-card-head">
          <h2 id="set-backup">存档备份与重置</h2>
        </header>

        <div class="settings-backup-grid">
          <div class="settings-rows">
            <!-- 1. 本机文件备份与恢复：只保留两个核心动作，进阶选项收起按需展开 -->
            <div
              v-if="!mirrorOnly || mirrorFailed || migration"
              class="settings-backup-primary">
              <div class="settings-row-info">
                <b>本机备份与跨设备恢复</b>
                <small>
                  默认打包界面设置
                  <template v-if="plans.length">
                    、流派 {{ plans.length }} 套
                  </template>
                  <template v-if="boxSeasonCount">
                    、练度 {{ boxSeasonCount }} 名
                  </template>
                  ；导入时自动兼容旧版或跨赛季存档。
                </small>
              </div>
              <div class="settings-btn-group">
                <button type="button" class="btn p" @click="exportSettingsFile">
                  导出备份
                </button>
                <button type="button" class="btn" @click="fileInput?.click()">
                  选择文件恢复
                </button>
                <button
                  type="button"
                  :class="[
                    'btn',
                    'settings-more-btn',
                    {on: showMoreBackupOptions || showPasteBox},
                  ]"
                  :aria-expanded="showMoreBackupOptions || showPasteBox"
                  @click="
                    showMoreBackupOptions = !showMoreBackupOptions;
                    if (!showMoreBackupOptions) {
                      showPasteBox = false;
                      pasteText = '';
                    }
                  ">
                  更多方式
                  {{ showMoreBackupOptions || showPasteBox ? '▴' : '▾' }}
                </button>
                <input
                  ref="fileInput"
                  type="file"
                  accept=".json,application/json"
                  hidden
                  @change="onSelectFile" />
              </div>

              <div
                :class="[
                  'q-drawer',
                  {open: showMoreBackupOptions || showPasteBox},
                ]"
                :inert="!(showMoreBackupOptions || showPasteBox)">
                <div class="q-drawer-inner">
                  <div class="settings-backup-advanced">
                    <div class="settings-btn-group">
                      <button
                        type="button"
                        class="btn"
                        @click="copySettingsText">
                        复制备份文本
                      </button>
                      <button
                        type="button"
                        :class="['btn', {on: showPasteBox}]"
                        :aria-expanded="showPasteBox"
                        @click="showPasteBox = !showPasteBox">
                        粘贴文本恢复
                      </button>
                    </div>

                    <div v-if="showPasteBox" class="settings-box">
                      <textarea
                        v-model="pasteText"
                        class="settings-textarea"
                        aria-label="粘贴配置备份文本"
                        placeholder="在此粘贴从其他设备复制的 JSON 备份文本…"></textarea>
                      <div class="settings-btn-group">
                        <button
                          type="button"
                          class="btn p"
                          @click="parsePastedBackup">
                          解析备份
                        </button>
                        <button
                          type="button"
                          class="btn"
                          @click="
                            showPasteBox = false;
                            pasteText = '';
                          ">
                          取消
                        </button>
                      </div>
                    </div>

                    <div class="settings-backup-checks">
                      <span class="settings-box-note">导出内容范围：</span>
                      <label class="settings-inline-check">
                        <input v-model="includePlansInExport" type="checkbox" />
                        <span>我的流派与预设修改（{{ plans.length }} 套）</span>
                      </label>
                      <label class="settings-inline-check">
                        <input v-model="includeBoxInExport" type="checkbox" />
                        <span>
                          干员练度 Box（自持 {{ boxSeasonCount }} 名
                          <template v-if="boxSeasonBorrowedCount">
                            · 助战 {{ boxSeasonBorrowedCount }} 名
                          </template>
                          ）
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="exportTextFallback" class="settings-box">
              <p class="settings-box-note">全选并复制下方备份文本：</p>
              <textarea
                class="settings-textarea"
                readonly
                aria-label="配置导出文本"
                :value="exportTextFallback"
                @focus="
                  ($event.target as HTMLTextAreaElement).select()
                "></textarea>
            </div>

            <p v-if="readingFile" class="settings-note" role="status">
              正在读取备份文件…
            </p>

            <!-- 2. 跨站点一键同步：仅在存在可用对站或交接入口时展示 -->
            <section
              v-if="migration || sameGenMirror || mirrorOnly"
              ref="mirrorSection"
              class="settings-box mirror-backup"
              tabindex="-1"
              aria-label="跨站点一键同步">
              <div v-if="migration" class="settings-sync-row">
                <div class="settings-row-info">
                  <b>旧网址存档迁移</b>
                  <small>
                    自动连接{{
                      migration.name
                    }}同步设置、练度与同赛季记录（请保持两页打开）
                  </small>
                </div>
                <div class="settings-btn-group">
                  <button
                    v-if="
                      !newSite || mirrorRecovery?.origin !== migration.origin
                    "
                    type="button"
                    class="btn"
                    :class="{p: newSite}"
                    :disabled="mirrorBusy || !!pendingBackup || readingFile"
                    @click="startMirror(newSite ? 'fetch' : 'send', migration)">
                    {{
                      newSite
                        ? `从${migration.name}取回`
                        : `迁移到${migration.name}`
                    }}
                  </button>
                </div>
              </div>

              <div v-if="sameGenMirror" class="settings-sync-row">
                <div class="settings-row-info">
                  <b>主站与镜像同步</b>
                  <small>
                    在本浏览器内与{{ sameGenMirror.name }}互传当前存档
                  </small>
                </div>
                <div class="settings-btn-group">
                  <button
                    type="button"
                    class="btn"
                    :disabled="mirrorBusy || !!pendingBackup || readingFile"
                    @click="startMirror('send', sameGenMirror)">
                    传到{{ sameGenMirror.name }}
                  </button>
                  <button
                    v-if="mirrorRecovery?.origin !== sameGenMirror.origin"
                    type="button"
                    class="btn"
                    :disabled="mirrorBusy || !!pendingBackup || readingFile"
                    @click="startMirror('fetch', sameGenMirror)">
                    从{{ sameGenMirror.name }}取回
                  </button>
                </div>
              </div>

              <div v-if="mirrorActiveHere" class="settings-btn-group">
                <button type="button" class="btn" @click="cancelMirror">
                  取消同步
                </button>
              </div>

              <StatusNotice v-if="mirrorRecovery" tone="warning">
                <span class="mirror-recovery">
                  <span>{{ mirrorMessage }}</span>
                  <button
                    type="button"
                    class="btn p"
                    :disabled="mirrorBusy || !!pendingBackup || readingFile"
                    @click="startMirror('fetch', mirrorRecovery)">
                    从{{ mirrorRecovery.name }}取回存档
                  </button>
                  <span class="settings-box-note">
                    若仍无法连接，可在{{
                      mirrorRecovery.name
                    }}点「导出备份」，再回这里点「选择文件恢复」。
                  </span>
                </span>
              </StatusNotice>
              <StatusNotice
                v-else-if="mirrorMessage && mirrorMessage !== errorMessage"
                :tone="mirrorFailed ? 'warning' : 'info'"
                :message="mirrorMessage" />
            </section>

            <!-- 3. 导入确认预览（仅在选择文件 / 粘贴 / 收到同步存档后出现） -->
            <div
              v-if="pendingBackup"
              ref="previewSection"
              class="settings-box settings-preview"
              tabindex="-1">
              <div class="settings-preview-head">
                <b>确认恢复来自「{{ pendingSourceName }}」的存档</b>
                <small>{{ previewExportedAt }}</small>
              </div>
              <div v-if="pendingBackup.archive" class="season-archive">
                <b>
                  跨赛季恢复 ·
                  {{ pendingBackup.archive.season.toUpperCase() }} →
                  {{ SEASON_META.id.toUpperCase() }}
                </b>
                <p>{{ skippedSeasonItems(pendingBackup.archive) }}</p>
                <div class="settings-btn-group">
                  <button
                    type="button"
                    class="btn"
                    @click="downloadSourceArchive(pendingBackup.archive)">
                    下载原赛季完整备份
                  </button>
                </div>
              </div>
              <StatusNotice v-if="pendingBackup.skippedTools" tone="warning">
                本次会跳过{{
                  skippedToolSummary(pendingBackup.skippedTools)
                }}，其余内容正常恢复。
              </StatusNotice>
              <p class="settings-preview-summary">{{ previewSummary }}</p>
              <div class="settings-backup-checks">
                <template v-if="mirrorChanges">
                  <label
                    v-if="mirrorChanges.settings"
                    class="settings-inline-check">
                    <input v-model="importPageSettings" type="checkbox" />
                    <span>界面设置（{{ mirrorChanges.settings }} 项变更）</span>
                  </label>
                </template>
                <label
                  v-if="pendingBackup.plans?.length"
                  class="settings-inline-check">
                  <input v-model="importPlansFromBackup" type="checkbox" />
                  <span>
                    我的流派（{{ pendingBackup.plans.length }}
                    套，自动保留冲突副本）
                  </span>
                </label>
                <label
                  v-if="
                    pendingBackup.box && Object.keys(pendingBackup.box).length
                  "
                  class="settings-inline-check">
                  <input v-model="importBoxFromBackup" type="checkbox" />
                  <span>
                    干员练度 Box（{{ Object.keys(pendingBackup.box).length }}
                    名，保留较高练度）
                  </span>
                </label>
                <label
                  v-for="group in mirrorChanges?.tools.filter(
                    (item) => item.changed,
                  )"
                  :key="group.id"
                  class="settings-inline-check">
                  <input
                    v-model="importTools"
                    type="checkbox"
                    :value="group.id" />
                  <span>
                    {{ group.label }}（{{ group.incoming }} 条
                    <template v-if="group.existing">
                      ，替换现有 {{ group.existing }} 条
                    </template>
                    ）
                  </span>
                </label>
              </div>
              <div class="settings-btn-group">
                <button
                  type="button"
                  class="btn p"
                  @click="confirmImportBackup">
                  确认恢复
                </button>
                <button type="button" class="btn" @click="cancelImportPreview">
                  取消
                </button>
              </div>
            </div>

            <StatusNotice
              v-if="errorMessage"
              tone="danger"
              :message="errorMessage" />
            <StatusNotice
              v-if="statusMessage"
              tone="success"
              :message="statusMessage" />
            <div
              v-if="lastSeasonArchive && !pendingBackup"
              class="settings-box season-archive">
              <b>
                已完成跨赛季恢复 ·
                {{ lastSeasonArchive.season.toUpperCase() }} →
                {{ SEASON_META.id.toUpperCase() }}
              </b>
              <p>{{ skippedSeasonItems(lastSeasonArchive) }}</p>
              <div class="settings-btn-group">
                <button
                  type="button"
                  class="btn"
                  @click="downloadSourceArchive(lastSeasonArchive)">
                  下载原赛季完整备份
                </button>
              </div>
            </div>
          </div>

          <div v-if="!mirrorOnly" class="settings-reset-row">
            <div class="settings-row-info">
              <b>恢复默认界面设置</b>
              <small>
                仅重置外观与栏目排布，不会删除流派、练度和本局记录。
              </small>
            </div>
            <ConfirmButton
              label="恢复默认"
              confirm-label="确认恢复"
              @confirm="handleResetAll" />
          </div>
        </div>
      </section>

      <!-- 5. 底部轻量化信息栏（合并赛季版本、隐私统计与开发者诊断，未开诊断时仅占单栏） -->
      <section
        v-if="!mirrorOnly"
        class="panel settings-card settings-card-wide settings-footer-card"
        aria-labelledby="set-season">
        <div class="settings-footer-bar">
          <div class="settings-season-meta">
            <h2 id="set-season" class="settings-season-title">赛季与诊断</h2>
            <span class="tag">{{ SEASON_META.id.toUpperCase() }}</span>
            <span>
              <b>{{ SEASON_META.title }}</b>
              <small>（{{ SEASON_META.guideSubtitle }}）</small>
            </span>
            <span class="settings-season-ver">
              {{ SEASON_META.ruleVersion }} · 已收录
              {{ REGISTERED_SEASON_IDS.length }} 季
            </span>
            <a
              v-if="SEASON_META.ruleSource"
              class="settings-source-link"
              :href="SEASON_META.ruleSource"
              target="_blank"
              rel="noopener noreferrer">
              数据源 ↗
            </a>
          </div>

          <div class="settings-footer-toggles">
            <label
              v-if="isAnalyticsEnabled()"
              id="set-analytics"
              class="settings-mini-switch"
              title="开启后使用 Google Analytics 匿名统计页面与功能使用情况">
              <span id="set-analytics-title">访问统计</span>
              <span id="set-analytics-hint" class="sr-only">
                开启后，本站使用 Google Analytics
                统计页面、小工具的访问情况和按钮、卡片的点击次数。
              </span>
              <input
                type="checkbox"
                role="switch"
                class="settings-switch"
                aria-labelledby="set-analytics-title"
                aria-describedby="set-analytics-hint"
                :checked="analyticsConsent === 'granted'"
                @change="
                  setAnalyticsConsent(
                    ($event.target as HTMLInputElement).checked
                      ? 'granted'
                      : 'denied',
                  )
                " />
            </label>

            <label
              class="settings-mini-switch"
              title="显示实时窗口尺寸及浏览器、PWA、离线缓存与错误自检">
              <span>开发者模式</span>
              <input
                type="checkbox"
                role="switch"
                class="settings-switch"
                :checked="settings.developerMode"
                @change="
                  updateSetting(
                    'developerMode',
                    ($event.target as HTMLInputElement).checked,
                  )
                " />
            </label>

            <CopyButton
              v-if="settings.developerMode"
              :text="layoutReport"
              label="复制布局诊断"
              copied-label="已复制诊断" />
          </div>
        </div>

        <div v-if="settings.developerMode" class="settings-dev-panel">
          <div class="settings-dev-switches">
            <label
              v-for="item in debugOptions"
              :key="item.key"
              class="settings-toggle-row">
              <span class="settings-row-info">
                <b>{{ item.title }}</b>
                <small>{{ item.hint }}</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                class="settings-switch"
                :checked="settings[item.key]"
                @change="
                  updateSetting(
                    item.key,
                    ($event.target as HTMLInputElement).checked,
                  )
                " />
            </label>
          </div>
          <DeveloperDiagnostics />
          <ViewportBreakpointEditor />
        </div>
      </section>
    </div>
    <LiveStatus :message="statusMessage || errorMessage" />
  </div>
</template>

<style scoped>
.settings-view {
  min-width: 0;
}
.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  align-items: stretch;
}
.settings-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}
.settings-card-wide {
  grid-column: 1 / -1;
}
.mirror-only {
  grid-column: 1 / -1;
}
.new-site-backup {
  order: -1;
}
.mirror-only .settings-backup-grid {
  grid-template-columns: minmax(0, 1fr);
}
.settings-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}
.settings-card-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}
.settings-inline-badge {
  display: inline-block;
  margin-left: 5px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface2);
  border: 1px solid var(--line);
  font: 600 11.5px/1.5 var(--fn);
  color: var(--ink3);
  vertical-align: 1px;
}
.settings-rows {
  display: grid;
  align-content: start;
}
.settings-row,
.settings-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  min-height: 42px;
  padding-block: 8px;
}
.settings-row {
  flex-wrap: wrap;
}
.settings-rows
  > *
  + :is(.settings-row, .settings-toggle-row, .settings-subblock) {
  border-top: 1px solid var(--line);
}
.settings-rows
  > :is(.settings-row, .settings-toggle-row, .settings-subblock):first-child {
  padding-top: 0;
}
.settings-rows
  > :is(.settings-row, .settings-toggle-row, .settings-subblock):last-child {
  padding-bottom: 0;
}
.settings-select-line :deep(.q-select) {
  min-width: 176px;
}
.settings-row-info {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1 1 180px;
}
.settings-row-info b {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
}
.settings-row-info small {
  font-size: 12px;
  color: var(--ink3);
  line-height: 1.45;
}
.settings-row :deep(.seg) {
  margin: 0;
  max-width: 100%;
}
.settings-toggle-row {
  cursor: pointer;
}
/* 点击热区由整行标签提供，开关本体保持固定尺寸。 */
.settings-switch {
  appearance: none;
  position: relative;
  width: 38px;
  height: 22px;
  min-height: 0;
  margin: 0;
  flex: none;
  border-radius: 999px;
  border: 1px solid var(--line2);
  background: var(--surface);
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease;
}
.settings-switch::after {
  content: '';
  position: absolute;
  inset-block: 0;
  left: 2px;
  width: 16px;
  height: 16px;
  margin-block: auto;
  border-radius: 999px;
  background: var(--ink3);
  transition:
    transform 0.16s ease,
    background-color 0.16s ease;
}
.settings-switch:checked {
  border-color: var(--teal);
  background: var(--teal);
}
.settings-switch:checked::after {
  transform: translateX(16px);
  background: #fff;
}
.settings-switch:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.settings-row > .btn {
  min-height: 36px;
  white-space: nowrap;
}
.settings-backup-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.settings-backup-primary {
  display: grid;
  gap: 8px;
}
.settings-backup-advanced {
  display: grid;
  gap: 10px;
  margin-top: 6px;
  padding: 10px 12px;
  border-radius: var(--r-md);
  border: 1px dashed var(--line2);
  background: var(--surface2);
}
.settings-more-btn {
  color: var(--ink2);
}
.settings-sync-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.settings-sync-row + .settings-sync-row {
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
.settings-preview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
}
.settings-backup-checks {
  display: grid;
  gap: 3px;
}
.settings-backup-grid .settings-rows {
  gap: 10px;
}
.settings-reset-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.settings-footer-card {
  padding: 12px 16px;
  gap: 10px;
}
.settings-footer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.settings-season-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ink);
}
.settings-season-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  font-size: 13px;
  color: var(--ink2);
}
.settings-season-meta b {
  color: var(--ink);
}
.settings-season-meta small {
  color: var(--ink3);
}
.settings-season-ver {
  font-family: var(--fn);
  font-size: 12px;
  color: var(--ink3);
}
.settings-source-link {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  color: var(--teal);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
}
.settings-source-link:hover {
  text-decoration: underline;
}
.settings-footer-toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}
.settings-mini-switch {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 34px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink2);
  cursor: pointer;
  user-select: none;
}
.settings-dev-panel {
  display: grid;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.settings-dev-switches {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 4px 16px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.settings-inline-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ink2);
  cursor: pointer;
  min-height: 34px;
}
.settings-inline-check input[type='checkbox'] {
  width: 17px;
  height: 17px;
  min-height: 0;
  flex: none;
  accent-color: var(--accent);
  cursor: pointer;
}
.settings-tab-list {
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.settings-tab-slot + .settings-tab-slot {
  border-top: 1px solid var(--line);
}
.settings-tab-list.is-sorting {
  user-select: none;
}
.settings-tab-slot {
  position: relative;
}
.settings-tab-slot.is-dragging {
  z-index: 5;
  transition: none !important;
  transform: none !important;
}
.settings-tab-slot.is-dropping {
  z-index: 4;
}
.settings-tab-slot.is-nudged {
  z-index: 3;
}
.tab-sort-move {
  transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
}
.settings-tab-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-block: 6px;
  user-select: none;
  cursor: grab;
  transition:
    background-color 0.15s,
    opacity 0.15s,
    box-shadow 0.15s;
}
.settings-tab-item.hidden {
  opacity: 0.65;
}
.settings-tab-item.dragging {
  transform: translate3d(0, var(--drag-y, 0px), 0);
  background: var(--surface);
  box-shadow:
    0 10px 24px -10px rgba(0, 0, 0, 0.35),
    0 0 0 1px var(--accent);
  cursor: grabbing;
  will-change: transform;
}
.settings-tab-item.dropping {
  transform: translate3d(0, var(--drag-y, 0px), 0);
  transition:
    transform 180ms cubic-bezier(0.2, 0, 0, 1),
    box-shadow 180ms ease,
    background-color 180ms ease;
}
.settings-drag-grip {
  display: inline-grid;
  place-items: center;
  min-width: 28px;
  min-height: 34px;
  border-radius: 5px;
  color: var(--ink3);
  font-family: var(--fn);
  font-size: 14px;
  letter-spacing: -1px;
  user-select: none;
  touch-action: none;
}
@media (pointer: coarse) {
  .settings-drag-grip {
    min-width: 36px;
  }
}
.settings-tab-idx {
  min-width: 1.5em;
  text-align: center;
  font-family: var(--fn);
  font-size: 12px;
  color: var(--ink3);
  flex: none;
}
.settings-tab-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
  min-width: 0;
  flex: 1;
}
.settings-tab-btns {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.settings-step-btn {
  min-width: 34px;
  min-height: 34px;
  padding: 0;
  justify-content: center;
}
.settings-vis-btn {
  min-height: 34px;
  padding: 3px 10px;
  border-color: var(--teal);
  color: var(--teal);
  font-weight: 600;
  background: color-mix(in srgb, var(--teal) 9%, var(--surface));
}
.settings-vis-btn.off {
  border-color: var(--line2);
  color: var(--ink3);
  background: var(--surface);
  font-weight: 400;
}
.settings-subblock {
  display: grid;
  gap: 8px;
  padding-block: 10px;
}
.settings-nav-summary-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.settings-nav-summary-row > .btn {
  min-height: 36px;
  white-space: nowrap;
}
.settings-nav-summary-row > .btn.on {
  border-color: var(--accent);
  color: var(--accent);
}
.settings-tab-preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-tab-drawer.open .settings-tab-list {
  margin-top: 4px;
  padding: 4px 8px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  background: var(--surface2);
}
.settings-tab-drawer.is-dragging-open > .q-drawer-inner {
  overflow: visible;
}
.settings-tool-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.settings-tool-pill {
  min-height: 34px;
  padding: 3px 11px;
  border-radius: 999px;
  border: 1px dashed var(--line2);
  background: var(--surface2);
  color: var(--ink3);
  font-size: 12.5px;
  cursor: pointer;
  transition:
    border-color 0.14s,
    background-color 0.14s,
    color 0.14s,
    transform 0.15s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.settings-tool-pill:active:not(:disabled) {
  transform: scale(0.965);
  transition-duration: 0.06s;
}
.settings-tool-pill.on {
  border-style: solid;
  border-color: var(--teal);
  background: color-mix(in srgb, var(--teal) 10%, var(--surface));
  color: var(--teal);
  font-weight: 600;
}
.settings-tool-pill:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.settings-btn-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.settings-btn-group .btn {
  min-height: 38px;
  align-items: center;
}
.settings-btn-group .btn.on {
  border-color: var(--accent);
  color: var(--accent);
}
.settings-box {
  display: grid;
  gap: 8px;
}
.settings-rows > * + .mirror-backup {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.settings-preview {
  padding: 10px 12px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--teal) 55%, var(--line));
  background: var(--surface2);
}
.season-archive {
  display: grid;
  gap: 6px;
}
.season-archive p {
  margin: 0;
  color: var(--ink2);
  font-size: 13px;
}
.mirror-recovery {
  display: grid;
  justify-items: start;
  gap: 6px;
}
.mirror-recovery .btn {
  min-height: 36px;
}
.settings-preview b {
  font-size: 13.5px;
  color: var(--ink);
}
.settings-preview small,
.settings-box-note,
.settings-note {
  margin: 0;
  font-size: 12px;
  color: var(--ink3);
}
.settings-preview-summary {
  margin: 0;
  font-size: 13px;
  color: var(--teal);
  font-weight: 600;
}
.settings-textarea {
  width: 100%;
  min-height: 92px;
  padding: 8px;
  border-radius: var(--r-sm);
  border: 1px solid var(--line2);
  background: var(--surface);
  color: var(--ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  resize: vertical;
}

@container quickref-view (max-width: 820px) {
  .settings-grid,
  .settings-backup-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-height: 600px) {
  .settings-grid {
    gap: 10px;
  }
  .settings-card {
    padding: 12px;
    gap: 8px;
  }
  .settings-row,
  .settings-toggle-row {
    padding-block: 4px;
  }
  .settings-row {
    min-height: 36px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tab-sort-move,
  .settings-tab-item.dropping,
  .settings-switch,
  .settings-switch::after {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .tab-sort-move),
:global(:root[data-motion='reduce'] .settings-tab-item.dropping),
:global(:root[data-motion='reduce'] .settings-switch),
:global(:root[data-motion='reduce'] .settings-switch::after) {
  transition: none !important;
}
</style>
