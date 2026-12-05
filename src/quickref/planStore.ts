/**
 * 流派预设：内置流派 + 我的流派，编辑即规划。
 *
 * - 内置流派第一次编辑时存一份修改版（Plan.base = 内置流派名），之后列表里由修改版代替；
 *   改回和内置一样时自动丢弃，也可以手动恢复默认。
 * - “本局”：玩家开局前选一套要打的流派；盟约 / 效果 / 干员各页据此高亮。
 * - 本局被 ban 的盟约由玩家自己勾，只用于给出替代方案。
 */
import {
  commitStorageChanges,
  readStoredItem,
  seasonStorageKey,
} from '../lib/season/storage.ts';
import {computed, reactive, ref, toRaw, watch} from 'vue';
import {
  BUILD_NAMES,
  CORE_BUILDS,
  EQUIP,
  EQUIPMENT_RECIPES,
  LEADER,
  OPERATOR,
  STRATEGY,
  buildsUsing,
  isBannableCovenant,
  resolveOperatorSkill,
} from '../../data/index.ts';
import {color} from './format.ts';
import {isBuildUnderReview} from '../../data/rosterUpdates.ts';
import {activePlanOps, isActiveSlot} from '../lib/plans/activeRoster.ts';
import {lineupEquipment, stageKey, stageOf} from '../lib/plans/lineup.ts';
export {stageKey, stageLabel} from '../lib/plans/lineup.ts';
import {
  MAX_EQ,
  MAX_OPS,
  MAX_STAGE_ROUND,
  builtinPlan,
  effectivePlanIcon,
  newSlot,
  samePlan,
  snapshotPlanSkills,
  type Plan,
  type PlanStage,
} from '../lib/plans/model.ts';
import {covenantStats, type CovenantStat} from '../lib/plans/covenants.ts';
import {
  PLANS_STORAGE_KEY,
  blankPlan,
  loadPlans,
  newId,
  readPlanSnapshot,
  savePlanSnapshot,
} from '../lib/plans/storage.ts';
import {
  guideLineupForStage,
  guidePlanFields,
  isCurrentGuideSeason,
  matchesGuidePlan,
  type SklandGuide,
} from '../lib/plans/skland.ts';
// 速查首屏只读取资格规则。规划器和局内助手打开时再加载阵容搜索与评分。
import {isBanned, recommendedBuild} from '../lib/recommendation/eligibility.ts';
import {mergePlanBackup, type PlanBackupMerge} from '../lib/plans/backup.ts';
const RUN_KEY = seasonStorageKey('wsq.run');
const RUN_STAGE_KEY = seasonStorageKey('wsq.runStage');
const LEADER_KEY = seasonStorageKey('wsq.leader');
const BANS_KEY = seasonStorageKey('wsq.bans');
// The route adapter selects a preset; this store does not depend on the browser router.
const selectedPresetKey = ref(BUILD_NAMES[0]);
let storedSnapshot = readPlanSnapshot();

/** 用户的方案：自建流派和内置流派的修改版 */
// 旧版规划页会自动建一个空的“我的阵容”，没动过的就不带进流派列表
function userPlans(records: Plan[]): Plan[] {
  return records.filter(
    (p) =>
      p.ops.length ||
      p.note ||
      p.strategy ||
      p.skland ||
      p.icon ||
      p.stages?.length ||
      Object.keys(p.layers).length ||
      p.base ||
      p.name !== '我的阵容',
  );
}
export const plans = reactive<Plan[]>(userPlans(loadPlans(storedSnapshot)));

/* ---------- 存档：连续修改合并写入，离页时立即落盘 ---------- */
const planWriteError = ref('');
interface PendingRunWrite {
  value: string;
  previous: string | null | undefined;
}
const pendingRunWrites = new Map<string, PendingRunWrite>();
const runWriteFailed = ref(false);
const selectionWriteError = ref('');
export const saveErrorMessage = computed(
  () =>
    planWriteError.value ||
    selectionWriteError.value ||
    (runWriteFailed.value
      ? '本局设置只在当前页面生效，请检查浏览器存储空间和权限。'
      : ''),
);
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let dirty = false;
let failedDraftWrite = false;
let lastSavedSnapshot = JSON.stringify(toRaw(plans));
function persistPlans(records: readonly Plan[]): boolean {
  const snapshot = JSON.stringify(toRaw(records));
  // 闲置标签页也会触发 pagehide，只有本页发生编辑才可写回整份存档。
  if (snapshot === lastSavedSnapshot) {
    // 撤销草稿可解除草稿错误。导入/恢复失败的数据尚未进入 plans，自动保存旧数据不代表重试成功。
    if (failedDraftWrite) planWriteError.value = '';
    return true;
  }
  failedDraftWrite = records === plans;
  const latest = readPlanSnapshot();
  if (latest !== snapshot) {
    if (latest !== storedSnapshot) {
      planWriteError.value =
        '其他标签页已更新流派。本页草稿尚未保存，请先导出流派备份，再刷新并导入。';
      return false;
    }
    if (!savePlanSnapshot(snapshot)) {
      planWriteError.value =
        '本地保存失败，请保留此页，检查浏览器存储空间和权限后重试。已编辑的阵容可以在「分享」中下载 JSON 文件。';
      return false;
    }
  }
  storedSnapshot = snapshot;
  lastSavedSnapshot = snapshot;
  failedDraftWrite = false;
  planWriteError.value = '';
  return true;
}
export function flushSave(force = false): void {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  if (dirty || force) dirty = !persistPlans(plans);
  if (pendingSelection) saveSelection(pendingSelection);
  for (const [key, pending] of pendingRunWrites)
    write(key, pending.value, pending);
}
/** 交接前校验原始存档并采用其他标签页的最新版本。发送时可携带仅在本页的草稿；接收前须先保存它。 */
export function refreshMirrorPlans(carryDraft = false): string | null {
  const latest = readStoredItem(PLANS_STORAGE_KEY);
  const records = userPlans(loadPlans(latest, true));
  if (JSON.stringify(toRaw(plans)) !== lastSavedSnapshot) {
    if (carryDraft && latest === storedSnapshot) return latest;
    if (!persistPlans(plans)) throw new Error(saveErrorMessage.value);
  } else if (latest !== storedSnapshot) {
    plans.length = 0;
    for (const record of records) plans.push(record);
    storedSnapshot = latest;
    lastSavedSnapshot = JSON.stringify(toRaw(plans));
  }
  return storedSnapshot;
}
function scheduleSave(): void {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
}
const stopSaving = watch(plans, scheduleSave, {deep: true});
// 离页事件可能先于 Vue 的批量 watch 执行，直接保存当前数据，避免漏掉最后一次修改。
const saveOnExit = (): void => flushSave(true);
const saveOnHidden = (): void => {
  if (document.visibilityState === 'hidden') saveOnExit();
};
let externalChangePending = false;
function refreshIdlePlans(): void {
  if (!externalChangePending || editing.value) return;
  // Vue 的深监听可能还没执行，序列化对照可以识别同一事件循环内刚写的草稿。
  if (JSON.stringify(toRaw(plans)) !== lastSavedSnapshot) return;
  try {
    refreshMirrorPlans();
    externalChangePending = false;
  } catch {
    // 外部损坏或读取受限时保留当前显示和下一次保存的冲突保护。
  }
}
function syncStoredPlans(event: StorageEvent): void {
  if (event.key !== null && event.key !== PLANS_STORAGE_KEY) return;
  externalChangePending = true;
  refreshIdlePlans();
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', syncStoredPlans);
  window.addEventListener('pagehide', saveOnExit);
  document.addEventListener('visibilitychange', saveOnHidden);
}

/* ---------- 预设列表 ---------- */
export interface Preset {
  /** 内置流派 = 流派名；自建流派 = 方案 id */
  key: string;
  plan: Plan;
  builtin: boolean;
  /** 内置流派已被改过 */
  modified: boolean;
}
const BUILTIN = new Map(BUILD_NAMES.map((name) => [name, builtinPlan(name)!]));
export const presets = computed<Preset[]>(() => [
  ...BUILD_NAMES.map((name) => {
    const own = plans.find((p) => p.base === name);
    return {
      key: name,
      plan: own ?? BUILTIN.get(name)!,
      builtin: true,
      modified: !!own,
    };
  }),
  ...plans
    .filter((p) => !p.base)
    .map((p) => ({key: p.id, plan: p, builtin: false, modified: false})),
]);
export const presetOf = (key: string): Preset | undefined =>
  presets.value.find((p) => p.key === key);
/** 待校订的内置原版可供查看；玩家保存的修改版继续按自己的有效阵容计算。 */
export function presetUnderReview(preset: Preset): boolean {
  if (!preset.builtin || !isBuildUnderReview(preset.key)) return false;
  // 编辑器先复制预设再显示。只打开编辑器仍然是待校订的原版。
  return !preset.modified || samePlan(preset.plan, BUILTIN.get(preset.key)!);
}
/** 核心流派用盟约色，其余用强调色 */
export const presetColor = (preset: Preset): string =>
  preset.builtin && CORE_BUILDS[preset.key]
    ? color(preset.key)
    : 'var(--accent)';
/** 流派页正在看的预设 */
export const current = computed(
  () => presetOf(selectedPresetKey.value) ?? presets.value[0],
);
export const myPresets = computed(() =>
  presets.value.filter((p) => !p.builtin),
);

const clone = (plan: Plan): Plan => JSON.parse(JSON.stringify(plan)) as Plan;
function select(key: string): void {
  if (key === selectedPresetKey.value) return;
  finishEdit();
  selectedPresetKey.value = presetOf(key) ? key : BUILD_NAMES[0];
}
export {select as selectPreset};

/** Adds a saved plan at the front and returns its local ID; navigation belongs to the caller. */
export function addPlan(next: Plan): string {
  plans.unshift(next);
  select(next.id);
  return next.id;
}
/** 先落盘再展示导入结果。存储空间不足或其他标签页发生修改时，保留当前内容并抛错。 */
export function saveGuidePlan(next: Plan): string {
  if (!persistPlans([next, ...plans])) throw new Error(saveErrorMessage.value);
  return addPlan(next);
}

/** 对已保存的来源拉取结果进行合并。保留修改过的阵容和正在进行的本局。 */
export function applyGuideUpdate(key: string, guide: SklandGuide) {
  const index = plans.findIndex((plan) => plan.id === key);
  const current = plans[index];
  if (!current?.skland || current.skland.id !== guide.id)
    throw new Error('原流派已变更，请重新选择。');
  const snapshot = JSON.stringify(guide);
  if (JSON.stringify(current.skland) === snapshot)
    return {key, status: 'unchanged'} as const;
  if (Number(guide.editedAt) < Number(current.skland.editedAt))
    throw new Error('森空岛返回了较早的版本，已保留本地攻略。');
  const fields = guidePlanFields(guide);
  if (!matchesGuidePlan(current, current.skland)) {
    const existing = plans.find(
      (plan) =>
        plan.skland?.id === guide.id &&
        JSON.stringify(plan.skland) === snapshot &&
        matchesGuidePlan(plan, guide),
    );
    const copyKey =
      existing?.id ?? saveGuidePlan({...blankPlan(), ...fields, skland: guide});
    return {key: copyKey, status: 'copy'} as const;
  }
  const updated = {...current, ...fields, skland: guide, updated: Date.now()};
  const records = plans.slice();
  records[index] = updated;
  if (!persistPlans(records)) throw new Error(saveErrorMessage.value);
  plans.splice(index, 1, updated);
  if (
    runKey.value === key &&
    runStageKey.value &&
    !stageOf(updated, runStageKey.value)
  )
    setRun(key);
  return {key, status: 'updated'} as const;
}
/** 合并已校验的备份；先写入本地存储，再追加到界面。保存失败抛出错误，现有方案保持原样。 */
export function restorePlanBackup(incoming: readonly Plan[]): PlanBackupMerge {
  const result = mergePlanBackup(plans, incoming);
  if (!result.additions.length) return result;
  if (!persistPlans([...plans, ...result.additions]))
    throw new Error(saveErrorMessage.value);
  plans.push(...result.additions);
  return result;
}
export function newPreset(): string {
  return addPlan(blankPlan(`我的流派 ${myPresets.value.length + 1}`));
}
export function copyPreset(key: string): string | undefined {
  const source = presetOf(key);
  if (!source) return;
  const copy = {
    ...snapshotPlanSkills(clone(source.plan)),
    id: newId(),
    name: source.plan.name.slice(0, 13) + ' 副本',
    updated: Date.now(),
  };
  if (!copy.icon) copy.icon = effectivePlanIcon(source.plan);
  delete copy.base;
  return addPlan(copy);
}
export function removePreset(key: string): void {
  const i = plans.findIndex((p) => p.id === key && !p.base);
  if (i < 0) return;
  if (editingId.value === key) editingId.value = '';
  plans.splice(i, 1);
  if (runKey.value === key) setRun('');
  if (selectedPresetKey.value === key) select(BUILD_NAMES[0]);
}
/** 丢掉内置流派的修改版 */
export function restorePreset(name: string): void {
  const i = plans.findIndex((p) => p.base === name);
  if (i < 0) return;
  if (editingId.value === plans[i].id) editingId.value = '';
  plans.splice(i, 1);
  if (runKey.value === name && isBuildUnderReview(name)) setRun('');
}

/* ---------- 编辑 ---------- */
export const editingId = ref('');
export const hasPlanOperators = (plan: Pick<Plan, 'ops' | 'stages'>): boolean =>
  plan.ops.some(isActiveSlot) ||
  !!plan.stages?.some((stage) => stage.ops.some(isActiveSlot));
export const editingStageKey = ref('');
const FALLBACK = blankPlan();
/** 正在编辑的方案；规划器只在编辑时挂载 */
export const plan = computed<Plan>(
  () => plans.find((p) => p.id === editingId.value) ?? FALLBACK,
);
export const editing = computed(
  () => !!editingId.value && plan.value !== FALLBACK,
);
export const touch = (): void => {
  plan.value.updated = Date.now();
};
/** 进入编辑；内置流派先复制一份修改版 */
export function startEdit(key: string): void {
  const preset = presetOf(key);
  if (!preset) return;
  select(key);
  if (editing.value && editingId.value === preset.plan.id) return;
  if (preset.builtin && !preset.modified) {
    plans.push({...clone(preset.plan), id: newId(), updated: Date.now()});
    editingId.value = plans[plans.length - 1].id;
  } else editingId.value = preset.plan.id;
}
/** 退出编辑；修改版改回和内置一样时丢弃 */
export function finishEdit(): void {
  const edited = plans.find((p) => p.id === editingId.value);
  editingStageKey.value = '';
  editingId.value = '';
  if (edited?.base && samePlan(edited, BUILTIN.get(edited.base)!)) {
    plans.splice(plans.indexOf(edited), 1);
    if (runKey.value === edited.base && isBuildUnderReview(edited.base))
      setRun('');
  }
  refreshIdlePlans();
}
/* ---------- 本局 ---------- */
const read = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
/** 本局选项与方案分开存储。重试前核对失败时的旧值，保留其他标签页后写入的选择。 */
function write(key: string, value: string, retry?: PendingRunWrite): void {
  let previous: string | null | undefined;
  try {
    previous = localStorage.getItem(key);
    if (previous !== value) {
      if (retry && previous !== retry.previous) return;
      localStorage.setItem(key, value);
    }
    pendingRunWrites.delete(key);
  } catch {
    pendingRunWrites.set(key, retry ?? {value, previous});
  }
  runWriteFailed.value = pendingRunWrites.size > 0;
}
const storedBans = ((): string[] => {
  try {
    const v: unknown = JSON.parse(read(BANS_KEY) || '[]');
    return Array.isArray(v)
      ? [
          ...new Set(
            v.filter(
              (x): x is string =>
                typeof x === 'string' && isBannableCovenant(x),
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
})();

/** 空白草案允许从装备、策略入口继续编队。只有离池槽的旧阵容需要先换人。 */
function canStartPreset(preset: Preset): boolean {
  if (presetUnderReview(preset)) return false;
  return (
    hasPlanOperators(preset.plan) ||
    (!preset.plan.ops.length &&
      !preset.plan.stages?.some((stage) => stage.ops.length))
  );
}
function defaultPlayableStage(plan: Plan): PlanStage | undefined {
  return plan.ops.some(isActiveSlot)
    ? undefined
    : plan.stages?.find((stage) => stage.ops.some(isActiveSlot));
}
const savedPreset = presetOf(read(RUN_KEY));
const restoredPreset =
  savedPreset && canStartPreset(savedPreset) ? savedPreset : undefined;
export const runKey = ref(restoredPreset?.key ?? '');
const savedStageKey = read(RUN_STAGE_KEY);
const [savedFrom, savedTo] = savedStageKey.split('-').map(Number);
const playableKey =
  savedTo > MAX_STAGE_ROUND ? `${savedFrom}-${MAX_STAGE_ROUND}` : savedStageKey;
const selectedStoredStage =
  restoredPreset && stageOf(restoredPreset.plan, playableKey);
const storedFormation = selectedStoredStage ?? restoredPreset?.plan;
// 仅在原阶段成员全部退池时回退。玩家主动选择的空白终盘或阶段仍保持原样。
const restoredStage =
  restoredPreset &&
  storedFormation?.ops.length &&
  !storedFormation.ops.some(isActiveSlot)
    ? defaultPlayableStage(restoredPreset.plan)
    : selectedStoredStage;
export const runStageKey = ref(restoredStage ? stageKey(restoredStage) : '');
/** 本局被 ban 的盟约（玩家自己勾的，用于替代推荐、图鉴禁池隐藏与真实抓牌概率） */
export const runBans = ref<string[]>(storedBans);
export const runBanSet = computed(() => new Set(runBans.value));
const storedLeader = read(LEADER_KEY);
export const runLeaderKey = ref(
  Object.hasOwn(LEADER, storedLeader) ? storedLeader : '',
);
interface RunSelectionWrite {
  run: string;
  stage: string;
  stageOnly: boolean;
  base?: {run: string | null; stage: string | null};
}
let pendingSelection: RunSelectionWrite | undefined;
let choosingRun = false;
/** 流派与阶段共同提交。重试须仍匹配上次的两个原始值，防止阶段写入另一场对局。 */
function saveSelection(intent: RunSelectionWrite): void {
  const retry = pendingSelection === intent;
  pendingSelection = intent;
  try {
    const current = {
      run: readStoredItem(RUN_KEY),
      stage: readStoredItem(RUN_STAGE_KEY),
    };
    if (
      (current.run ?? '') !== intent.run ||
      (current.stage ?? '') !== intent.stage
    ) {
      const previous = intent.base;
      if (
        (intent.stageOnly && (current.run ?? '') !== intent.run) ||
        (retry &&
          (previous
            ? current.run !== previous.run || current.stage !== previous.stage
            : current.run !== null || current.stage !== null))
      ) {
        selectionWriteError.value =
          '其他标签页已更新本局设置，已保留其选择。本页可重新选择流派和阶段。';
        return;
      }
      intent.base = current;
      commitStorageChanges(
        [
          {
            key: RUN_KEY,
            before: current.run,
            after: intent.run || (current.run === null ? null : ''),
          },
          {
            key: RUN_STAGE_KEY,
            before: current.stage,
            after: intent.stage || (current.stage === null ? null : ''),
          },
        ],
        () => undefined,
      );
    }
    pendingSelection = undefined;
    selectionWriteError.value = '';
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '';
    selectionWriteError.value = `本局设置只在当前页面生效。${detail}`;
  }
}
const stopRun = watch(
  runKey,
  () => {
    if (!choosingRun)
      saveSelection({
        run: runKey.value,
        stage: runStageKey.value,
        stageOnly: false,
      });
  },
  {flush: 'sync'},
);
const stopRunStage = watch(
  runStageKey,
  () => {
    if (!choosingRun)
      saveSelection({
        run: runKey.value,
        stage: runStageKey.value,
        stageOnly: true,
      });
  },
  {flush: 'sync'},
);
const stopBans = watch(
  runBans,
  (bans) => write(BANS_KEY, JSON.stringify(bans)),
  {deep: true, flush: 'sync'},
);
const stopLeader = watch(runLeaderKey, (key) => write(LEADER_KEY, key), {
  flush: 'sync',
});
export const run = computed(() =>
  runKey.value ? presetOf(runKey.value) : undefined,
);
export const runStage = computed(
  () => run.value && stageOf(run.value.plan, runStageKey.value),
);
export const runFormation = computed(() => runStage.value ?? run.value?.plan);
/** Box 推荐按一套阵容评估。优先使用本局阶段，其余流派取成型阵容或首个有人的阶段。 */
export function presetFormation(preset: Preset): Plan | PlanStage {
  if (preset.key === runKey.value && runFormation.value)
    return runFormation.value;
  return defaultPlayableStage(preset.plan) ?? preset.plan;
}
export const runLeader = computed(() =>
  runLeaderKey.value ? LEADER[runLeaderKey.value] : undefined,
);
/** 换一套流派或结束本局；结束时清掉勾选的 ban */
export function setRun(key: string, stage?: string): void {
  const target = presetOf(key);
  if (key && (!target || !canStartPreset(target))) return;
  const preferred = target && (stage ? stageOf(target.plan, stage) : undefined);
  const fallback =
    target && stage !== '' ? defaultPlayableStage(target.plan) : undefined;
  const nextStage = preferred ?? fallback;
  const nextStageKey = nextStage ? stageKey(nextStage) : '';
  // 绑定的观察者也服务编辑器直接修改阶段的入口；整组选择只提交一次。
  choosingRun = true;
  try {
    runKey.value = key;
    runStageKey.value = nextStageKey;
  } finally {
    choosingRun = false;
  }
  saveSelection({run: key, stage: nextStageKey, stageOnly: false});
  if (!key) runBans.value = [];
}
export function setRunLeader(name: string): void {
  if (name && !Object.hasOwn(LEADER, name)) return;
  runLeaderKey.value = name;
}
/** 一键结束本局（清空本局流派、禁池与领袖标记）。 */
export function endRun(): void {
  setRun('');
  runLeaderKey.value = '';
}
export function toggleBan(name: string): void {
  if (!isBannableCovenant(name)) return;
  const i = runBans.value.indexOf(name);
  if (i >= 0) runBans.value.splice(i, 1);
  else runBans.value.push(name);
}
export function clearBans(): void {
  runBans.value = [];
}
export function isRunBannedOp(name: string): boolean {
  return runBanSet.value.size > 0 && isBanned(name, runBanSet.value);
}
export const runOps = computed(() =>
  activePlanOps(runFormation.value?.ops ?? []),
);
export const inRun = computed(() => new Set(runOps.value.map((o) => o.name)));
export const runSlotMap = computed(
  () => new Map(runOps.value.map((slot) => [slot.name, slot])),
);
export const runAltTargets = computed(() => {
  const map = new Map<string, string[]>();
  for (const slot of runOps.value) {
    for (const alt of slot.alt) {
      if (inRun.value.has(alt)) continue;
      const list = map.get(alt);
      if (list) {
        if (!list.includes(slot.name)) list.push(slot.name);
      } else {
        map.set(alt, [slot.name]);
      }
    }
  }
  return map;
});
export const inRunAlt = computed(() => new Set(runAltTargets.value.keys()));
export const inRunAny = computed(
  () => new Set([...inRun.value, ...inRunAlt.value]),
);
export const runStats = computed<CovenantStat[]>(() =>
  runFormation.value
    ? covenantStats(runFormation.value.ops, runFormation.value.layers)
    : [],
);
export const runStat = computed(
  () => new Map(runStats.value.map((s) => [s.name, s])),
);
export const runBaseBuild = computed(() =>
  run.value?.plan.base ? recommendedBuild(run.value.plan.base) : undefined,
);
/** 解析干员在本局阵容或本局预设下的生效技能；无本局覆写时回退到干员通用推荐。 */
export function resolveRunOperatorSkill(name: string) {
  const slot = runSlotMap.value.get(name);
  return resolveOperatorSkill(name, {
    slotSkill: slot?.skill,
    buildName: run.value?.plan.base,
  });
}
const runGuide = computed(() => {
  const guide = run.value?.plan.skland;
  return guide && isCurrentGuideSeason(guide) ? guide : undefined;
});
const runGuideLineup = computed(() =>
  guideLineupForStage(runGuide.value, runStage.value),
);
export const runEquipOwners = computed(() => {
  const map = new Map<string, string[]>();
  for (const slot of runOps.value) {
    for (const eq of slot.eq) {
      const list = map.get(eq);
      if (list) {
        if (!list.includes(slot.name)) list.push(slot.name);
      } else {
        map.set(eq, [slot.name]);
      }
    }
  }
  return map;
});
export const runEquipRecommended = computed(() =>
  lineupEquipment(
    runOps.value,
    runBaseBuild.value?.equipment,
    runGuideLineup.value?.equipment,
  ),
);
export const runEquipMaterials = computed(() => {
  const map = new Map<string, string[]>();
  for (const target of runEquipRecommended.value) {
    const recipe = EQUIPMENT_RECIPES[target];
    if (!recipe) continue;
    for (const mat of [recipe[0], recipe[1]]) {
      const list = map.get(mat);
      if (list) {
        if (!list.includes(target)) list.push(target);
      } else {
        map.set(mat, [target]);
      }
    }
  }
  return map;
});
export const runStrategies = computed(() => {
  const primary = run.value?.plan.strategy ?? '';
  const all = new Set(
    [primary, ...(run.value?.plan.strategyAlternates ?? [])].filter((s) =>
      Object.hasOwn(STRATEGY, s),
    ),
  );
  return {
    primary: Object.hasOwn(STRATEGY, primary) ? primary : '',
    all,
  };
});

export const quickTargetPreset = computed<Preset | undefined>(() => {
  if (editing.value)
    return presets.value.find((p) => p.plan.id === editingId.value);
  if (run.value && !run.value.builtin) return run.value;
  return myPresets.value[0];
});
const quickFormation = computed(() => {
  const target = quickTargetPreset.value;
  if (!target) return undefined;
  if (editing.value)
    return stageOf(target.plan, editingStageKey.value) ?? target.plan;
  return runKey.value === target.key ? runFormation.value : target.plan;
});
export const quickTargetOps = computed(() => quickFormation.value?.ops ?? []);

export function toggleOpInQuickBuild(opName: string): {
  status: 'added' | 'removed' | 'full' | 'created';
  key: string;
  planName: string;
} {
  if (!Object.hasOwn(OPERATOR, opName)) {
    return {status: 'full', key: '', planName: ''};
  }
  const existing = quickTargetPreset.value;
  if (existing) {
    const target = existing.plan;
    const ops = quickTargetOps.value;
    const index = ops.findIndex((slot) => slot.name === opName);
    if (index >= 0) {
      ops.splice(index, 1);
      target.updated = Date.now();
      return {status: 'removed', key: existing.key, planName: target.name};
    }
    if (ops.length >= MAX_OPS) {
      return {status: 'full', key: existing.key, planName: target.name};
    }
    ops.push(newSlot(opName));
    target.updated = Date.now();
    return {status: 'added', key: existing.key, planName: target.name};
  }
  const created = blankPlan(`我的流派 ${myPresets.value.length + 1}`);
  created.ops.push(newSlot(opName));
  const key = addPlan(created);
  if (!runKey.value) setRun(key);
  return {status: 'created', key, planName: created.name};
}

/** 反查使用了某干员、装备或策略的流派（同时涵盖内置预设与玩家自建流派）。 */
export function presetsUsing(kind: 'op' | 'eq' | 'st', name: string): string[] {
  const staticSet = new Set(
    buildsUsing(
      kind === 'op' ? 'lineup' : kind === 'eq' ? 'equipment' : 'strategies',
      name,
    ),
  );
  return presets.value
    .filter((preset) => {
      if (presetUnderReview(preset)) return false;
      const source = preset.plan.skland;
      const guide = source && isCurrentGuideSeason(source) ? source : undefined;
      const lineups = [preset.plan, ...(preset.plan.stages ?? [])];
      if (kind === 'op') {
        return (
          lineups.some((lineup) =>
            lineup.ops.some(
              (slot) =>
                isActiveSlot(slot) &&
                (slot.name === name || slot.alt.includes(name)),
            ),
          ) ||
          (preset.builtin && !preset.modified && staticSet.has(preset.key))
        );
      }
      if (kind === 'eq') {
        return (
          lineups.some((lineup) =>
            lineup.ops.some(
              (slot) => isActiveSlot(slot) && slot.eq.includes(name),
            ),
          ) ||
          guide?.formation.equipment.includes(name) ||
          guide?.rounds.some((row) => row.equipment.includes(name)) ||
          (preset.plan.base
            ? (recommendedBuild(preset.plan.base)?.equipment.includes(name) ??
              false)
            : false) ||
          (preset.builtin && !preset.modified && staticSet.has(preset.key))
        );
      }
      return (
        preset.plan.strategy === name ||
        preset.plan.strategyAlternates?.includes(name)
      );
    })
    .map((preset) => preset.key);
}

export function toggleEquipInQuickBuild(
  opName: string,
  eqName: string,
): 'added' | 'removed' | 'full' | 'missing' {
  if (!Object.hasOwn(EQUIP, eqName) || !quickTargetPreset.value) {
    return 'missing';
  }
  const target = quickTargetPreset.value.plan;
  const slot = quickTargetOps.value.find((item) => item.name === opName);
  if (!slot) return 'missing';
  const index = slot.eq.indexOf(eqName);
  if (index >= 0) {
    slot.eq.splice(index, 1);
    target.updated = Date.now();
    return 'removed';
  }
  if (slot.eq.length >= MAX_EQ) return 'full';
  slot.eq.push(eqName);
  target.updated = Date.now();
  return 'added';
}

export function setStrategyInQuickBuild(stName: string): {
  status: 'set' | 'cleared' | 'created';
  key: string;
  planName: string;
} {
  if (!Object.hasOwn(STRATEGY, stName)) {
    return {status: 'cleared', key: '', planName: ''};
  }
  const existing = quickTargetPreset.value;
  if (existing) {
    const target = existing.plan;
    const alternates = (target.strategyAlternates ?? []).filter(
      (name) => name !== stName,
    );
    const previous = target.strategy;
    if (previous && target.strategyAlternates?.includes(stName))
      alternates.unshift(previous);
    target.strategy = previous === stName ? (alternates.shift() ?? '') : stName;
    if (target.strategyAlternates) target.strategyAlternates = alternates;
    target.updated = Date.now();
    return {
      status: target.strategy ? 'set' : 'cleared',
      key: existing.key,
      planName: target.name,
    };
  }
  const created = blankPlan(`我的流派 ${myPresets.value.length + 1}`);
  created.strategy = stName;
  const key = addPlan(created);
  if (!runKey.value) setRun(key);
  return {status: 'created', key, planName: created.name};
}

/** 开发热更新时也释放模块级监听器，避免每次更新叠加存档任务。 */
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    saveOnExit();
    stopSaving();
    stopRun();
    stopRunStage();
    stopBans();
    stopLeader();
    window.removeEventListener('storage', syncStoredPlans);
    window.removeEventListener('pagehide', saveOnExit);
    document.removeEventListener('visibilitychange', saveOnHidden);
  });
