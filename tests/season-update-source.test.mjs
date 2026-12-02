import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {fingerprint, selectVersion} from '../scripts/season-update-extract.mjs';
import {extractBattleTemplates} from '../scripts/season-update-battle.mjs';

const cli = fileURLToPath(
  new URL('../scripts/season-update-source.mjs', import.meta.url),
);
const oldSha = '1'.repeat(40);
const newSha = '2'.repeat(40);
const activity = 'futurechess';

test('战斗模板限定活动、跨季引用和固定池所带技能，追踪传递与循环引用', () => {
  const rows = Object.fromEntries(
    [
      ['futurechess_hidden', {}],
      ['act9autochess_parent', {templateKey: 'nested'}],
      ['act9autochess_parent[phase]', {}],
      ['act9autochess_unrelated', {}],
      ['nested', {templateKey: 'act9autochess_parent'}],
      ['lead_s_1', {}],
      ['lead_s_1[attack]', {}],
      ['lead_s_1_extra', {}],
      ['lead_s1[projectile_hit]', {}],
      ['lead_s10', {}],
      ['lead_s_10', {}],
      ['optional_s_1', {}],
    ].map(([key, nodes]) => [key, {templateKey: key, eventToActions: nodes}]),
  );
  const snapshot = {
    rules: {buff: 'act9autochess_parent'},
    operators: [{skillId: 'skchr_lead_1'}],
  };
  assert.deepEqual(
    Object.keys(extractBattleTemplates(activity, snapshot, rows)),
    [
      'act9autochess_parent',
      'act9autochess_parent[phase]',
      'futurechess_hidden',
      'lead_s1[projectile_hit]',
      'lead_s_1',
      'lead_s_1[attack]',
      'lead_s_1_extra',
      'nested',
    ],
  );
});

async function put(path, json) {
  await mkdir(dirname(path), {recursive: true});
  await writeFile(path, JSON.stringify(json));
}

function version(activityId, versionId, startTime) {
  return {
    activityId,
    versionId,
    startTime,
    sortId: startTime,
    periodType: 'SEASON',
    isOffseason: false,
  };
}

test('选取目标活动已注册的赛季版本，保留显式旧修订', () => {
  const ids = [
    version('futurechess', 'R2', 2),
    version('futurechess', 'R1', 1),
    version('other', 'S7', 7),
  ];
  const table = {
    activity: {AUTOCHESS: {futurechess: {R1: {}, R2: {}}}},
    autoChessData: {
      versionInfoDict: Object.fromEntries(
        ids.map((row) => [row.versionId, row]),
      ),
    },
  };
  assert.equal(selectVersion(table, 'futurechess', 'auto').versionId, 'R2');
  assert.equal(selectVersion(table, 'futurechess', 'R1').versionId, 'R1');
  assert.throws(() => selectVersion(table, 'futurechess', 'S7'), /已注册版本/);
  ids[0].sortId = ids[0].startTime = 1;
  assert.throws(
    () => selectVersion(table, 'futurechess', 'auto'),
    /多个同期版本/,
  );
});

async function fixture(
  root,
  {
    members,
    skillPower = 1,
    attack = 10,
    otherMode = 1,
    mapWeight = 1,
    enemyFactor = 1,
    effectPower = 1,
    missingSkill = false,
    futureEntry,
    formerEntry = true,
    battleTemplates = {},
  },
) {
  const operators = {};
  const chess = {};
  const characters = {};
  const skills = {};
  for (const name of members) {
    const id = 'char_' + name;
    const skillId = 'skill_' + name;
    const slot = 'slot_' + name;
    const gold = slot + '_gold';
    operators[slot] = {
      chessId: slot,
      goldenChessId: gold,
      chessLevel: 1,
      chessType: 'PRESET',
      charId: id,
      isHidden: false,
      defaultSkillIndex: 0,
      defaultUniEquipId: 'mod',
      backupCharId: id,
    };
    chess[slot] = {
      desc: '<开局时><@ba.vup>1</>层',
      upgradeNum: 3,
      garrisonIds: ['g'],
      bondIds: ['b'],
    };
    chess[gold] = {...chess[slot], desc: '<开局时>2层'};
    characters[id] = {
      name,
      rarity: 'TIER_5',
      skills: [{skillId}],
      profession: 'WARRIOR',
    };
    if (!missingSkill)
      skills[skillId] = {
        levels: [
          {name: '技能', blackboard: [{key: 'power', value: skillPower}]},
        ],
      };
  }
  const config = {
    charShopChessDatas: operators,
    charChessDataDict: chess,
    garrisonDataDict: {g: {eventTypeDesc: '叠层'}},
    bondInfoDict: {b: {name: '盟约', desc: '盟约效果'}},
    trapShopChessDatas: {
      item: {itemId: 'item', itemLevel: 1, trapId: 'trap_x'},
    },
    trapChessDataDict: {item: {purchasePrice: 2, effectId: 'effect'}},
    bandDataListDict: {band: {bandDesc: '说明', effectId: 'effect'}},
    effectInfoDataDict: {
      effect: {effectDesc: '效果'},
      battleEffect: {power: effectPower},
    },
    bossInfoDict: {boss: {bloodDataDict: {mode: 100}}},
    enemyInfoDict: {G: ['enemy']},
    shopLevelDataDict: {m: {1: {initialUpgradePrice: 1}}},
    stageDatasDict: {future_m1: {stageId: 'future_m1', weight: mapWeight}},
    battleDataDict: {mode: {1: [{levelId: 'Activities/REUSED/level_wave'}]}},
    constData: {fallbackBondId: 'b', systemCustomChar: []},
  };
  for (const key of [
    'modeDataDict',
    'diyChessDict',
    'shopCharChessInfoData',
    'periodicalRewards',
    'difficultyFactorInfo',
    'modeFactorInfo',
    'specialEnemyInfoDict',
    'effectDescParamDataDict',
    'effectBuffInfoDataDict',
    'skillInfoDataDict',
    'effectChoiceInfoDict',
  ])
    config[key] = {};
  const tables = {
    activity_table: {
      activity: {
        AUTOCHESS: {
          [activity]: {R1: config},
          unrelated: {R7: {changed: otherMode}},
        },
      },
      autoChessData: {
        versionInfoDict: {
          R1: version(activity, 'R1', 1),
          R7: version('unrelated', 'R7', 7),
        },
        bandDataDict: {band: {bandName: '策略'}},
        bondInfoDict: {b: {isPower: false}},
        bossInfoDict: {boss: {enemyId: 'enemy', handbookEnemyId: 'enemy'}},
        roundScoreDataList: [],
        enemyTypeDatas: {},
        randomEnemyAttributeDict: {
          wave: {
            enemyKey: 'enemy',
            enemyBattleEffectivenessFactor: enemyFactor,
          },
          other: {
            enemyKey: 'unrelated',
            enemyBattleEffectivenessFactor: otherMode,
          },
        },
      },
    },
    character_table: {...characters, trap_x: {name: '装备'}},
    skill_table: skills,
    char_patch_table: {patchChars: {}},
    battle_equip_table: {mod: {phases: [{equipLevel: 1}]}},
    enemy_handbook_table: {enemyData: {enemy: {name: '敌人'}}},
  };
  if (formerEntry) config.futureRoundRule = {first: {reward: 2}};
  if (futureEntry)
    tables.activity_table.autoChessData.eventRewards = {new: futureEntry};
  for (const [key, data] of Object.entries(tables))
    await put(join(root, 'excel', key + '.json'), data);
  await put(join(root, 'battle', 'buff_template_data.json'), {
    futurechess_buff: {templateKey: 'futurechess_buff', eventToActions: {}},
    ...battleTemplates,
  });
  const level = {
    mapData: {map: [[0]], tiles: [{tileKey: 'tile_road'}]},
    routes: [],
    waves: [],
    enemyDbRefs: [
      {
        id: 'enemy',
        useDb: true,
        level: 1,
        overwrittenData: {attributes: {maxHp: {m_defined: true, m_value: 23}}},
      },
    ],
  };
  for (const path of [
    'activities/reused/level_wave.json',
    'activities/futurechess/level_future_m1.json',
    'activities/futurechess/level_future_m1/level_future_m1_sub_01.json',
  ])
    await put(join(root, 'levels', path), level);
  const field = (m_defined, m_value) => ({m_defined, m_value});
  await put(join(root, 'levels', 'enemydata', 'enemy_database.json'), {
    enemies: [
      {
        Key: 'enemy',
        Value: [
          {
            level: 0,
            enemyData: {
              attributes: {atk: field(true, attack), def: field(true, 9)},
            },
          },
          {
            level: 1,
            enemyData: {
              attributes: {atk: field(false, 0), def: field(true, 0)},
            },
          },
        ],
      },
    ],
  });
}

test('同版、无关提交、分批与完整更新分别核对，缺表与错误来源关闭发布', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ak-sp-season-source-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const baseline = join(dir, 'base');
  const current = join(dir, 'candidate');
  const updatePath = join(dir, 'update.json');
  const out = join(dir, 'out.json');
  const update = {
    id: 'future-r2',
    seasonId: 'future',
    activityId: activity,
    fromRuleVersion: 'old',
    baselineSourceSha: oldSha,
    additions: ['乙', '丙'],
    departures: ['甲'],
    expectedSections: ['operators', 'enemyStats'],
  };
  await put(updatePath, update);
  await fixture(baseline, {members: ['甲']});
  async function run(data, ok = true, commit = newSha) {
    await fixture(current, data);
    const p = spawnSync(
      process.execPath,
      [
        cli,
        '--update',
        updatePath,
        '--source-dir',
        join(current, 'excel'),
        '--baseline-source-dir',
        join(baseline, 'excel'),
        '--sha',
        commit,
        '--out',
        out,
      ],
      {encoding: 'utf8'},
    );
    assert.equal(p.status, ok ? 0 : 1, p.stderr);
    return JSON.parse(await readFile(out, 'utf8'));
  }
  const unchanged = await run({members: ['甲'], otherMode: 9});
  assert.equal(unchanged.status, 'unchanged');
  assert.equal(unchanged.checks.updateMatched, false);
  assert.deepEqual(unchanged.snapshot.enemyStats.enemy[1].attributes, {
    atk: 10,
    def: 0,
  });
  assert.equal(Object.keys(unchanged.snapshot.levels).length, 3);
  for (const [overrides, key] of [
    [{enemyFactor: 2}, 'randomEnemyAttributes'],
    [{effectPower: 2}, 'effectInfoDataDict'],
  ]) {
    const rulesOnly = await run({members: ['甲'], ...overrides});
    assert.equal(rulesOnly.status, 'changed');
    assert.deepEqual(rulesOnly.diff.sections, ['rules']);
    assert.deepEqual(rulesOnly.diff.sectionChanges.rules.changed, [key]);
  }
  const partial = await run({members: ['乙'], attack: 20});
  assert.equal(partial.status, 'changed');
  assert.equal(partial.checks.updateMatched, false);
  assert.deepEqual(partial.checks.missingAdditions, ['丙']);
  const complete = await run({members: ['乙', '丙'], attack: 20});
  assert.equal(complete.checks.updateMatched, true);
  assert.equal(complete.snapshot.operators[0].trait, '<开局时>1层');
  assert.deepEqual(complete.diff.sectionChanges.enemyStats.changed, ['enemy']);
  await put(updatePath, {
    ...update,
    additions: [],
    departures: [],
    expectedSections: ['operators'],
  });
  const skillOnly = await run({members: ['甲'], skillPower: 2});
  assert.equal(skillOnly.checks.updateMatched, true);
  assert.deepEqual(skillOnly.diff.operators, {
    added: [],
    removed: [],
    changed: ['甲'],
  });
  const wrongSha = await run({members: ['甲'], skillPower: 2}, false, oldSha);
  assert.equal(wrongSha.checks.updateMatched, false);
  assert.match(wrongSha.issues[0], /同一不可变提交/);
  const incomplete = await run({members: ['甲'], missingSkill: true}, false);
  assert.equal(incomplete.status, 'incomplete');
  assert.match(incomplete.issues[0], /skill_table/);
});

test('未建模活动字段与指定的池外技能模板参与对账，可按旧报告的表指纹重放', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ak-sp-season-extra-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const old = join(dir, 'old');
  const next = join(dir, 'next');
  const optionalSkill = (power) => ({
    templateKey: 'optional_s_1',
    eventToActions: {attack: {power}},
  });
  await fixture(old, {
    members: ['甲'],
    battleTemplates: {optional_s_1: optionalSkill(1)},
  });
  await fixture(next, {
    members: ['甲'],
    futureEntry: {reward: 3},
    formerEntry: false,
    battleTemplates: {optional_s_1: optionalSkill(2)},
  });
  const run = (args, expectedStatus = 0) => {
    const p = spawnSync(
      process.execPath,
      [cli, '--activity', activity, ...args],
      {encoding: 'utf8'},
    );
    assert.equal(p.status, expectedStatus, p.stderr);
    return JSON.parse(p.stdout);
  };
  const baseline = run(['--source-dir', join(old, 'excel'), '--sha', oldSha]);
  assert.equal(
    Object.hasOwn(baseline.snapshot.battleTemplates, 'optional_s_1'),
    false,
  );
  const path = join(dir, 'old.json');
  await put(path, baseline);
  const updatePath = join(dir, 'update.json');
  await put(updatePath, {
    id: 'future-skills',
    seasonId: 'future',
    activityId: activity,
    fromRuleVersion: 'old',
    baselineSourceSha: oldSha,
    battleTemplateKeys: ['optional_s_1'],
    additions: [],
    departures: [],
    expectedSections: ['battleTemplates'],
  });
  const compareSkills = [
    '--update',
    updatePath,
    '--baseline',
    path,
    '--source-dir',
    join(next, 'excel'),
    '--sha',
    newSha,
    '--baseline-battle-dir',
  ];
  const skills = run([...compareSkills, join(old, 'battle')]);
  assert.equal(skills.checks.updateMatched, true);
  assert.deepEqual(skills.diff.sectionChanges.battleTemplates, {
    added: [],
    removed: [],
    changed: ['optional_s_1'],
  });
  const wrong = run([...compareSkills, join(next, 'battle')], 1);
  assert.match(wrong.issues[0], /旧报告的战斗模板与指定上游提交不符/);

  delete baseline.snapshot.activityConfig;
  delete baseline.snapshot.activityCommon;
  delete baseline.snapshot.battleTemplates;
  baseline.fingerprint = fingerprint(baseline.snapshot);
  await put(path, baseline);
  const result = run([
    '--baseline',
    path,
    '--baseline-source-dir',
    join(old, 'excel'),
    '--source-dir',
    join(next, 'excel'),
    '--sha',
    newSha,
  ]);
  assert.deepEqual(result.diff.sectionChanges.activityConfig.removed, [
    'futureRoundRule/first',
  ]);
  assert.deepEqual(result.diff.sectionChanges.activityCommon.added, [
    'eventRewards/new',
  ]);
  assert.deepEqual(result.diff.sections.sort(), [
    'activityCommon',
    'activityConfig',
  ]);
});
