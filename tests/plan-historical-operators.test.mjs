import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';

// 来自矩、乌有仍在固定池时的分享码，包含原位置、装备、图标和独立阶段。
const oldCode = 'WS6QSAACAMI31KQYCDAIFB6lDdwP4z5GpNh_Glops6IqKa7UtFNnQA';
const slot = {
  name: '乌有',
  elite: true,
  core: true,
  eq: ['炎国短刀'],
  alt: ['矩'],
};
const shared = {
  name: '历史流派',
  ops: [slot],
  icon: {kind: 'operator', name: '矩'},
  strategy: '',
  note: '原备注',
  layers: {},
  stages: [
    {
      from: 1,
      to: 3,
      ops: [{...slot, name: '矩', alt: ['乌有']}],
      note: '阶段备注',
      layers: {},
    },
  ],
};

test('local saves, backups and old share codes retain departed slots, alternates, gear and icons across re-entry', async () => {
  // 每个赛季状态独立加载真实的业务模块，捕获模块初始化时建立的分享编号与身份索引。
  const data = new URL('../data/', import.meta.url).href;
  const src = new URL('../src/', import.meta.url).href;
  const seasons = new URL('season.ts', data).href;
  const s1 = new URL('seasons/s1/index.ts', data).href;
  const hook = registerHooks({
    resolve(specifier, context, resolve) {
      const resolved = resolve(specifier, context);
      const phase =
        context.parentURL &&
        new URL(context.parentURL).searchParams.get('testPool');
      if (
        phase &&
        (resolved.url.startsWith(data) || resolved.url.startsWith(src))
      ) {
        const url = new URL(resolved.url);
        url.searchParams.set('testPool', phase);
        return {...resolved, url: url.href};
      }
      return resolved;
    },
    load(url, context, load) {
      if (!url.startsWith(seasons + '?testPool=')) return load(url, context);
      const returned = new URL(url).searchParams.get('testPool') === 'returned';
      return {
        format: 'module',
        shortCircuit: true,
        source: `
        import {S1_SEASON} from ${JSON.stringify(s1)};
        const names = new Set(['矩', '乌有']);
        const history = S1_SEASON.historicalOperators.filter((op) => names.has(op.name));
        export const CURRENT_SEASON = {...S1_SEASON,
          operators: [
            ...S1_SEASON.operators.filter((op) => !names.has(op.name)),
            ...(${returned} ? history.map((op) => ({...op, type: '回池的新资料'})) : []),
          ],
        };
      `,
      };
    },
  });
  try {
    for (const phase of ['retired', 'returned']) {
      const scoped = (path) =>
        import(new URL(path + '?testPool=' + phase, import.meta.url).href);
      const [domain, storage, sharing, backup] = await Promise.all([
        scoped('../data/index.ts'),
        scoped('../src/lib/plans/storage.ts'),
        scoped('../src/lib/plans/sharing.ts'),
        scoped('../src/lib/plans/backup.ts'),
      ]);
      const local = {...shared, id: 'same-slot', updated: 1};
      for (const name of ['矩', '乌有']) {
        assert.equal(domain.isRetiredPlanOperator(name), phase === 'retired');
        assert.equal(
          Object.hasOwn(domain.OPERATOR, name),
          phase === 'returned',
        );
        if (phase === 'returned')
          assert.equal(domain.PLAN_OPERATOR[name].type, '回池的新资料');
      }
      assert.deepEqual(storage.loadPlans(JSON.stringify([local])), [local]);
      assert.deepEqual(
        backup.parsePlanBackup(backup.serializePlanBackup([local])).plans,
        [local],
      );
      assert.deepEqual(sharing.decodePlan(oldCode)?.plan, shared);
      assert.equal(sharing.encodePlan(local), oldCode);
      assert.equal(
        sharing.formatPlanShareText(local, '').includes('已离开固定池'),
        phase === 'retired',
      );
    }
  } finally {
    hook.deregister();
  }
});
