<script setup lang="ts">
import type {EnemyAdjustmentTable} from '../../../data/index.ts';

defineProps<{table: EnemyAdjustmentTable; label?: string}>();
</script>

<template>
  <div class="enemy-adjustment">
    <p v-if="table.explanation" class="explanation">{{ table.explanation }}</p>
    <table :aria-label="label">
      <thead>
        <tr>
          <th scope="col">{{ table.firstColumn }}</th>
          <th scope="col">生命</th>
          <th scope="col">攻击</th>
          <th scope="col">攻速</th>
          <th scope="col">移速</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[name, ...cells] in table.rows" :key="name">
          <th scope="row">{{ name }}</th>
          <td
            v-for="(cell, i) in cells"
            :key="i"
            :class="{'is-empty': cell === '—', 'is-down': cell === '↓'}">
            {{ cell }}
          </td>
        </tr>
      </tbody>
    </table>
    <p>{{ table.hint }}</p>
    <details v-if="table.excluded">
      <summary>
        不受加成的敌人 · 生命
        {{ table.excluded.all.length + table.excluded.extraHp.length }} 种，其他
        {{ table.excluded.all.length }} 种
      </summary>
      <p>
        <b>所有加成均排除</b>
        {{ table.excluded.all.join('、') }}。
      </p>
      <p>
        <b>生命加成另排除</b>
        {{ table.excluded.extraHp.join('、') }}。
      </p>
    </details>
  </div>
</template>

<style scoped>
.enemy-adjustment {
  min-width: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink2);
}
table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 4px 2px;
  text-align: center;
  border-bottom: 1px solid var(--line);
}
thead {
  background: var(--teal-soft);
}
th:first-child {
  text-align: left;
  padding-left: 5px;
}
tbody th {
  color: var(--ink);
}
td {
  color: var(--teal);
  font-weight: 700;
}
.is-down {
  color: var(--accent);
}
.is-empty {
  color: var(--ink3);
  font-weight: 400;
}
p {
  margin: 6px 0 0;
}
.explanation {
  margin: 0 0 6px;
}
summary {
  color: var(--teal);
  font-weight: 600;
  cursor: pointer;
  padding-block: 8px;
  min-height: 34px;
}
@media (max-height: 600px) {
  th,
  td {
    padding-block: 2px;
  }
}
</style>
