<script setup lang="ts">
import {computed} from 'vue';
import {isRetiredPlanOperator} from '../../../data/index.ts';
import {announcedDepartures} from '../../../data/rosterUpdates.ts';
import {stageLabel} from '../../lib/plans/lineup.ts';
import type {PlanOp, PlanStage} from '../../lib/plans/model.ts';
import StatusNotice from './StatusNotice.vue';

const props = defineProps<{
  ops: readonly PlanOp[];
  stages?: readonly PlanStage[];
  label?: string;
}>();

// 公告期只做提醒。正式换池后，按现行固定池区分保留槽位和可用阵容。
const changes = computed(() => {
  const formations = [
    {label: props.label ?? '终盘', ops: props.ops},
    ...(props.stages ?? []).map((stage) => ({
      label: stageLabel(stage),
      ops: stage.ops,
    })),
  ];
  const rows = [];
  for (const formation of formations) {
    const retired: string[] = [];
    const upcoming: string[] = [];
    function add(name: string, position: string): void {
      if (isRetiredPlanOperator(name)) retired.push(position);
      else if (announcedDepartures.has(name)) upcoming.push(position);
    }
    for (const slot of formation.ops) {
      add(slot.name, `主力「${slot.name}」`);
      for (const name of slot.alt) add(name, `${slot.name}的备选「${name}」`);
    }
    if (retired.length)
      rows.push(`${formation.label} · ${retired.join('、')}已离开固定池。`);
    if (upcoming.length)
      rows.push(
        `${formation.label} · ${upcoming.join('、')}将在维护后离开固定池，当前仍可使用。`,
      );
  }
  return rows;
});
</script>

<template>
  <details v-if="changes.length" class="roster-change" open>
    <summary>流派卡池变动</summary>
    <StatusNotice tone="warning">
      <span v-for="line in changes" :key="line" class="roster-line">
        {{ line }}
      </span>
    </StatusNotice>
  </details>
</template>

<style scoped>
.roster-change {
  min-width: 0;
}
.roster-change summary {
  min-height: 34px;
  align-content: center;
  color: var(--accent);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}
.roster-line {
  display: block;
  overflow-wrap: anywhere;
}
</style>
