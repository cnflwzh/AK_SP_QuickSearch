import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADDITIONAL_OPERATORS,
  ADDON_COVENANTS,
  ALL_COVENANTS,
  BOUNTIES,
  COMBAT_ROLE_LABELS,
  CORE_BUILDS,
  CORE_COVENANTS,
  COVENANTS,
  COVENANT_IDS,
  DEFAULT_BUILD_ID,
  DEFAULT_COVENANT_ID,
  DEPLOYMENT_BONUS_EQUIP,
  ENEMY_GLOSSARY,
  EQUIP,
  EQUIPMENT,
  EQUIPMENT_COMBOS,
  LEADERS,
  MIXED_BUILDS,
  MIXED_BUILD_IDS,
  OPERATOR,
  OPERATOR_SKILLS,
  PLAN_OPERATOR,
  isSelectablePlanOperator,
  OPERATORS,
  RESERVE_COVENANTS,
  REGISTERED_SEASON_IDS,
  SEASON_META,
  SHARE_OPERATOR_IDS,
  STRATEGIES,
  STRATEGY,
  STRATEGY_CATEGORIES,
  TRAINING,
  hasGeneralOperatorSkillSwap,
  isBannableCovenant,
  isValidSkillNumber,
  matchOperatorSkillIndex,
  operatorBuildSkillVariants,
  operatorEliteCopies,
  operatorPrice,
  operatorSellMechanics,
  operatorSellPrice,
  operatorSkillMeta,
  operatorSkillProfile,
  operatorWikiPage,
  resolveOperatorSkill,
  strategyUsesAdvisorCommand,
} from '../data/index.ts';
import {SEASONS, getSeason} from '../data/seasons/registry.ts';
import {CURRENT_SEASON} from '../data/season.ts';
import {isBuildUnderReview} from '../data/rosterUpdates.ts';
import {diffSeasons} from '../src/lib/season/diff.ts';
import {
  leaderGlossaryTerms,
  resolveEnemyTerm,
} from '../src/lib/leaders/leader.ts';
import {covenantStats, newSlot} from '../src/lib/plans/index.ts';
import {
  advisorDeploymentLimit,
  newAdvisorRun,
  recruitPriceRange,
} from '../src/lib/recommendation/live/advisorState.ts';
import {explainStrategyTransition} from '../src/lib/recommendation/live/advisorStrategy.ts';
import {buildKey, covenantName} from '../src/router/entities.ts';

test('season bundle integrity: references, covenants, IDs, share IDs, and defaults stay consistent', () => {
  const coreSet = new Set(CORE_COVENANTS);
  const addonSet = new Set(ADDON_COVENANTS);
  const allCovenantSet = new Set(ALL_COVENANTS);
  const strategyCatSet = new Set([...STRATEGY_CATEGORIES, ...CORE_COVENANTS]);

  const roleSet = new Set(COMBAT_ROLE_LABELS);
  for (const op of OPERATORS) {
    assert.ok(op.covenants.length > 0, `${op.name} has no covenants`);
    for (const cov of op.covenants) {
      assert.ok(
        allCovenantSet.has(cov),
        `Unknown covenant ${cov} on ${op.name}`,
      );
    }
    for (const role of op.roles ?? []) {
      assert.ok(roleSet.has(role), `Unknown role ${role} on ${op.name}`);
    }
  }
  for (const eq of EQUIPMENT) {
    if (eq.covenant !== null) {
      assert.ok(
        allCovenantSet.has(eq.covenant),
        `Unknown covenant ${eq.covenant} on equip ${eq.name}`,
      );
    }
    for (const role of eq.roles ?? []) {
      assert.ok(roleSet.has(role), `Unknown role ${role} on equip ${eq.name}`);
    }
  }
  for (const combo of EQUIPMENT_COMBOS) {
    for (const eqName of combo) {
      assert.ok(EQUIP[eqName], `Missing equip ${eqName} in combo`);
    }
  }
  for (const st of STRATEGIES) {
    assert.ok(
      strategyCatSet.has(st.category),
      `Unknown strategy category ${st.category} on ${st.name}`,
    );
  }

  function checkBuildRoster(key, build) {
    const allowed = isBuildUnderReview(key) ? PLAN_OPERATOR : OPERATOR;
    for (const opName of [...build.lineup, ...(build.carries ?? [])]) {
      assert.ok(
        Object.hasOwn(allowed, opName),
        `Missing operator ${opName} in ${key}`,
      );
    }
    for (const [slot, alternatives] of Object.entries(
      build.alternatives ?? {},
    )) {
      assert.ok(
        Object.hasOwn(allowed, slot),
        `Missing alt slot ${slot} in ${key}`,
      );
      for (const alt of alternatives) {
        assert.ok(Object.hasOwn(allowed, alt), `Missing alt ${alt} in ${key}`);
      }
    }
  }

  for (const [key, build] of Object.entries(CORE_BUILDS)) {
    assert.ok(coreSet.has(key), `Core build key ${key} is not a core covenant`);
    for (const addon of build.addons) {
      assert.ok(
        addonSet.has(addon),
        `Core build ${key} addon ${addon} invalid`,
      );
    }
    checkBuildRoster(key, build);
    for (const eqName of build.equipment) {
      assert.ok(EQUIP[eqName], `Missing equip ${eqName} in ${key}`);
    }
    for (const stName of build.strategies) {
      assert.ok(STRATEGY[stName], `Missing strategy ${stName} in ${key}`);
    }
  }

  for (const build of MIXED_BUILDS) {
    for (const addon of build.addons ?? []) {
      assert.ok(
        allCovenantSet.has(addon),
        `Mixed build ${build.name} addon ${addon} invalid`,
      );
    }
    checkBuildRoster(build.name, build);
    for (const eqName of build.equipment) {
      assert.ok(EQUIP[eqName], `Missing equip ${eqName} in ${build.name}`);
    }
    for (const stName of build.strategies) {
      assert.ok(
        STRATEGY[stName],
        `Missing strategy ${stName} in ${build.name}`,
      );
    }
  }

  // Unique non-empty IDs with zero collision between COVENANT_IDS and MIXED_BUILD_IDS
  const seenIds = new Set();
  for (const [name, cov] of Object.entries(COVENANTS)) {
    assert.ok(cov.id.length > 0, `Empty covenant id on ${name}`);
    assert.ok(!seenIds.has(cov.id), `Duplicate id ${cov.id}`);
    seenIds.add(cov.id);
    assert.equal(COVENANT_IDS[cov.id], name);
  }
  assert.equal(Object.keys(COVENANT_IDS).length, ALL_COVENANTS.length);

  for (const build of MIXED_BUILDS) {
    assert.ok(build.id.length > 0, `Empty mixed build id on ${build.name}`);
    assert.ok(!seenIds.has(build.id), `Colliding/duplicate id ${build.id}`);
    seenIds.add(build.id);
    assert.equal(MIXED_BUILD_IDS[build.id], build.name);
  }
  assert.equal(Object.keys(MIXED_BUILD_IDS).length, MIXED_BUILDS.length);

  // 固定池和历史棋子沿用短编号；含自选的流派使用唯一的 16 位官方 char ID。
  const shareSet = new Set(SHARE_OPERATOR_IDS);
  assert.equal(shareSet.size, SHARE_OPERATOR_IDS.length);
  const charIds = new Set();
  for (const op of Object.values(PLAN_OPERATOR)) {
    const charId = Number(op.avatar.match(/^char_(\d+)_/)?.[1] ?? 0);
    assert.ok(
      charId > 0 && charId <= 65535 && !charIds.has(charId),
      `Invalid or duplicate avatar id on ${op.name}`,
    );
    charIds.add(charId);
    if (isSelectablePlanOperator(op.name)) continue;
    assert.ok(
      shareSet.has(charId),
      `${op.name} (${charId}) missing from SHARE_OPERATOR_IDS`,
    );
  }

  assert.ok(DEFAULT_COVENANT_ID.length > 0);
  assert.ok(DEFAULT_BUILD_ID.length > 0);
  assert.equal(covenantName(DEFAULT_COVENANT_ID), SEASON_META.defaultCovenant);
  assert.equal(buildKey(DEFAULT_BUILD_ID), SEASON_META.defaultBuild);

  assert.ok(CURRENT_SEASON.credits.purpose.some((text) => text.trim()));
  assert.ok(CURRENT_SEASON.credits.usage.length > 0);
  for (const item of CURRENT_SEASON.credits.usage) {
    assert.ok(item.title.trim().length > 0, 'Empty about usage title');
    assert.ok(
      item.desc.trim().length > 0,
      `Empty about usage description on ${item.title}`,
    );
  }
});

test('generic mechanics helpers obey data contracts rather than hardcoded names', () => {
  // operatorPrice
  assert.equal(operatorPrice(OPERATOR['真理']), 1);
  assert.equal(operatorPrice({name: '真理', tier: 2}), 1);
  assert.equal(operatorPrice(OPERATOR['至简']), 1);
  assert.equal(operatorPrice({name: 'custom', tier: 5, price: 2}), 2);
  assert.equal(
    operatorPrice({name: 'unknown', tier: 4}),
    SEASON_META.tierBasePrices[4],
  );

  // operatorEliteCopies
  assert.equal(operatorEliteCopies('星极'), 2);
  assert.equal(operatorEliteCopies(OPERATOR['星极']), 2);
  assert.equal(operatorEliteCopies({name: 'custom', eliteCopies: 4}), 4);
  assert.equal(operatorEliteCopies('拜松'), SEASON_META.defaultEliteCopies);
  assert.equal(
    operatorEliteCopies('__proto__'),
    SEASON_META.defaultEliteCopies,
  );

  // strategyUsesAdvisorCommand & isBannableCovenant
  assert.equal(strategyUsesAdvisorCommand('苏苏洛'), true);
  assert.equal(strategyUsesAdvisorCommand('铃兰'), true);
  assert.equal(strategyUsesAdvisorCommand('阿米娅'), false);
  assert.equal(strategyUsesAdvisorCommand('__proto__'), false);
  assert.equal(isBannableCovenant('绝技'), false);
  assert.equal(isBannableCovenant('炎'), true);
  assert.equal(isBannableCovenant('__proto__'), false);

  // advisorDeploymentLimit reads baseDeploymentLimit + deploymentSlotBonus
  const expectedBonus =
    DEPLOYMENT_BONUS_EQUIP?.mechanics?.deploymentSlotBonus ?? 0;
  assert.equal(
    advisorDeploymentLimit({personnelDocumentUsed: false}),
    SEASON_META.baseDeploymentLimit,
  );
  assert.equal(
    advisorDeploymentLimit({personnelDocumentUsed: true}),
    SEASON_META.baseDeploymentLimit + expectedBonus,
  );

  // covenantStats: grantsCompanionCovenant, countsReserve, addsCoreCount, maxCount, fieldElites
  const companionStats = covenantStats([
    {...newSlot('诗怀雅'), eq: ['变形同构体', '坚守盾牌']},
  ]);
  const steadfast = companionStats.find((s) => s.name === '坚守');
  assert.ok(steadfast);
  assert.deepEqual(steadfast.granted, ['诗怀雅']);
  assert.equal(
    covenantStats([{...newSlot('诗怀雅'), eq: ['坚守盾牌']}]).some(
      (s) => s.name === '坚守',
    ),
    false,
  );

  // countsReserve: reserve counts only for RESERVE_COVENANTS, without double counting
  const reserveOnly = covenantStats([], {}, [
    newSlot('渡桥'),
    newSlot('寒檀'),
    newSlot('拜松'),
  ]);
  assert.equal(reserveOnly.find((s) => s.name === '远见')?.count, 2);
  assert.equal(
    reserveOnly.some((s) => s.name === '炎'),
    false,
  );
  assert.ok(RESERVE_COVENANTS.has('远见'));

  // addsCoreCount (调和): boosts core covenants by 1, not addons
  const harmonyStats = covenantStats([
    newSlot('拜松'),
    newSlot('盟约·辅助干员'),
  ]);
  assert.equal(harmonyStats.find((s) => s.name === '炎')?.extra, 1);
  assert.equal(harmonyStats.find((s) => s.name === '调和')?.extra, 0);

  // maxCount (独行): breaks when > 1
  assert.equal(
    covenantStats([newSlot('艾丝黛尔')]).find((s) => s.name === '独行')?.active,
    true,
  );
  const brokenSolo = covenantStats([newSlot('艾丝黛尔'), newSlot('地灵')]).find(
    (s) => s.name === '独行',
  );
  assert.equal(brokenSolo?.broken, true);
  assert.equal(brokenSolo?.active, false);

  // fieldElites (绝技)
  const fiveElites = OPERATORS.slice(0, 5).map(({name}) => ({
    ...newSlot(name),
    elite: true,
  }));
  const mastery = covenantStats(fiveElites).find((s) => s.name === '绝技');
  assert.equal(mastery?.bonusElite, true);
  assert.equal(mastery?.bonusActive, true);
  assert.equal(
    covenantStats(fiveElites, {}, [], new Set(['绝技'])).some(
      (s) => s.name === '绝技',
    ),
    false,
  );

  // explainStrategyTransition driven by STRATEGY[name].advisor.deployedCovenantThresholds
  const yanField = OPERATORS.filter((op) => op.covenants.includes('炎'))
    .slice(0, 6)
    .map(({name}) => newSlot(name));
  assert.equal(yanField.length, 6);
  assert.equal(
    explainStrategyTransition(yanField.slice(0, 5), yanField, {
      strategy: '望',
      format: 'standard',
      inactiveCovenants: new Set(),
    }).reasons.length,
    1,
  );
  assert.equal(
    explainStrategyTransition(yanField.slice(0, 5), yanField, {
      strategy: '望',
      format: 'fast',
      inactiveCovenants: new Set(),
    }).reasons.length,
    0,
  );

  // recruitPriceRange driven by priceDiscounts & covenantMinPrice
  const baseRun = newAdvisorRun();
  assert.deepEqual(
    recruitPriceRange({...baseRun, layers: {}}, OPERATOR['逻各斯']),
    {min: 2, max: 4},
  );
  assert.deepEqual(
    recruitPriceRange({...baseRun, layers: {远见: 150}}, OPERATOR['逻各斯']),
    {min: 2, max: 2},
  );
  assert.deepEqual(
    recruitPriceRange({...baseRun, strategy: '休露丝'}, OPERATOR['圣聆初雪']),
    {min: 1, max: 4},
  );
  assert.deepEqual(
    recruitPriceRange(
      {...baseRun, candidateSource: 'promotion'},
      OPERATOR['逻各斯'],
    ),
    {min: 0, max: 0},
  );

  // operatorSellPrice & operatorSellMechanics
  assert.equal(operatorSellPrice('温蒂', false), 3);
  assert.equal(operatorSellPrice('温蒂', true), 6);
  assert.equal(operatorSellPrice('拜松', false), 1);
  assert.equal(operatorSellPrice('__proto__', true), 1);
  assert.deepEqual(operatorSellMechanics('海沫')?.roundGrowth, {
    baseStep: 1,
    eliteStep: 2,
    baseMax: 4,
    eliteMax: 8,
  });

  // season registry & diffSeasons
  assert.ok(SEASONS.length >= 1);
  assert.equal(getSeason(SEASON_META.id)?.meta.id, SEASON_META.id);
  const identical = diffSeasons(CURRENT_SEASON, CURRENT_SEASON);
  assert.equal(identical.operators.added.length, 0);
  assert.equal(identical.operators.removed.length, 0);
  assert.equal(identical.operators.changed.length, 0);

  const syntheticNext = {
    ...CURRENT_SEASON,
    meta: {...CURRENT_SEASON.meta, id: 's2'},
    operators: [
      {
        ...CURRENT_SEASON.operators[0],
        tier: CURRENT_SEASON.operators[0].tier + 1,
      },
      ...CURRENT_SEASON.operators.slice(2),
      {...CURRENT_SEASON.operators[0], name: '测试新干员'},
    ],
  };
  const changed = diffSeasons(CURRENT_SEASON, syntheticNext);
  assert.deepEqual(changed.operators.added, ['测试新干员']);
  assert.deepEqual(changed.operators.removed, [
    CURRENT_SEASON.operators[1].name,
  ]);
  assert.equal(changed.operators.changed.length, 1);
  assert.equal(changed.operators.changed[0].changes[0].field, 'tier');
  assert.deepEqual(
    changed.operators.changed[0].changes.find((c) => c.field === 'price'),
    {
      field: 'price',
      before:
        CURRENT_SEASON.meta.tierBasePrices[CURRENT_SEASON.operators[0].tier],
      after: syntheticNext.meta.tierBasePrices[syntheticNext.operators[0].tier],
    },
  );
});

test('enemy intel integrity: leaders, bounties, training types, and glossary stay complete and valid', () => {
  const roleSet = new Set(COMBAT_ROLE_LABELS);
  const validMobility = new Set(['地面', '飞行']);
  const validRange = new Set(['近战', '远程', '近远', '不攻击']);
  const validDamage = new Set(['物理', '法术', '混伤', '元素', '无']);

  assert.ok(Object.keys(ENEMY_GLOSSARY).length >= 12);

  for (const leader of LEADERS) {
    assert.ok(
      leader.profile.attackMode.length > 0,
      `${leader.name} missing attackMode`,
    );
    assert.ok(
      leader.profile.defense.length > 0,
      `${leader.name} missing defense`,
    );
    assert.ok(
      leader.profile.targeting.length > 0,
      `${leader.name} missing targeting`,
    );
    assert.ok(
      leader.profile.blocking.length > 0,
      `${leader.name} missing blocking`,
    );
    assert.ok(
      leader.profile.summary.length > 0,
      `${leader.name} missing summary`,
    );
    if (leader.hiddenCore) {
      assert.ok(
        (leader.profile.hiddenSummary ?? '').length > 0,
        `${leader.name} missing hiddenSummary`,
      );
    }
    const terms = leaderGlossaryTerms(leader, ENEMY_GLOSSARY);
    assert.ok(
      terms.length >= 2,
      `${leader.name} should collect glossary terms`,
    );
    for (const term of terms) {
      const resolved = resolveEnemyTerm(
        term.term,
        ENEMY_GLOSSARY,
        LEADERS,
        leader.name,
      );
      assert.ok(resolved, `${leader.name} missing resolve for ${term.term}`);
      assert.equal(resolved.term, term.term);
      assert.equal(resolved.desc, term.desc);
    }
  }

  for (const bounty of BOUNTIES) {
    assert.ok(
      validMobility.has(bounty.mobility),
      `Invalid mobility on ${bounty.name}`,
    );
    assert.ok(validRange.has(bounty.range), `Invalid range on ${bounty.name}`);
    assert.ok(
      validDamage.has(bounty.damage),
      `Invalid damage on ${bounty.name}`,
    );
    assert.ok(
      bounty.mechanics.length >= 8,
      `Too short mechanics on ${bounty.name}`,
    );
    assert.ok(
      bounty.counter.length >= 8,
      `Too short counter on ${bounty.name}`,
    );
    for (const role of bounty.roles ?? []) {
      assert.ok(
        roleSet.has(role),
        `Unknown role ${role} on bounty ${bounty.name}`,
      );
    }
  }

  for (const training of TRAINING) {
    assert.ok(
      training.attackStyle.length >= 10,
      `Missing attackStyle on ${training.name}`,
    );
    assert.ok(
      training.strategy.length >= 10,
      `Missing strategy on ${training.name}`,
    );
    assert.ok(
      training.examples.length >= 2,
      `Missing examples on ${training.name}`,
    );
    assert.ok(training.tags.length >= 2, `Missing tags on ${training.name}`);
  }
});

test('可发布赛季有稳定的分享槽、筛选 slug 和与轻量清单一致的注册信息', () => {
  assert.deepEqual(
    REGISTERED_SEASON_IDS,
    SEASONS.map((season) => season.meta.id),
  );
  const unique = (items) => assert.equal(new Set(items).size, items.length);
  unique(REGISTERED_SEASON_IDS);
  for (const season of SEASONS) {
    const {meta} = season;
    assert.match(meta.id, /^[A-Za-z0-9_-]+$/);
    for (const catalog of [season.strategies, season.equipment]) {
      unique(catalog.map((item) => item.shareId));
      for (const item of catalog) {
        assert.ok(
          Number.isInteger(item.shareId) &&
            item.shareId > 0 &&
            item.shareId <= 65535,
          item.name,
        );
      }
    }
    for (const filters of [
      season.rules.operatorTypes,
      season.strategyCategories,
    ]) {
      unique(filters.map((entry) => entry.id));
      unique(filters.map((entry) => entry.label));
    }
    assert.equal(season.strategyCategories[0].id, '');
    assert.ok(meta.shareOperatorIds.length <= 65536);
    unique(meta.shareOperatorIds);
    for (const op of season.operators)
      assert.ok(
        meta.shareOperatorIds.includes(
          Number(op.avatar.match(/^char_(\d+)_/)[1]),
        ),
        op.name,
      );
    assert.ok(meta.shareLayerIds.length <= 65535);
    unique(meta.shareLayerIds);
    for (const cov of Object.values(season.covenants)) {
      if (cov.scaling.length || cov.layerBreakpoints?.length || cov.cycleReward)
        assert.ok(meta.shareLayerIds.includes(cov.id), cov.id);
    }
    assert.ok(
      Number.isInteger(meta.boxShare.version) &&
        meta.boxShare.version > 0 &&
        meta.boxShare.version < 16,
    );
    assert.ok(meta.boxShare.operatorIds.length < 512);
    unique(meta.boxShare.operatorIds);
    assert.ok(
      meta.boxShare.operatorIds.every(
        (id) => Number.isSafeInteger(id) && id > 0,
      ),
    );
    assert.ok(meta.id.length <= 255);
  }
});

test('all 225 usable operators have valid skill profiles, build overrides, and PRTS mappings', () => {
  const allOperatorNames = new Set([
    ...OPERATORS.map((o) => o.name),
    ...Object.keys(PLAN_OPERATOR),
    ...ADDITIONAL_OPERATORS.map((o) => o.name),
  ]);
  assert.ok(allOperatorNames.size >= 225);

  for (const name of allOperatorNames) {
    const profile = operatorSkillProfile(name);
    assert.ok(profile, `Missing OPERATOR_SKILLS profile for ${name}`);
    const count = profile.skills.length;
    assert.ok(
      count >= 1 && count <= 3,
      `Invalid skill count ${count} on ${name}`,
    );
    profile.skills.forEach((sk, idx) => {
      assert.equal(sk.index, idx + 1, `Non-sequential skill index on ${name}`);
      assert.ok(sk.name.trim().length > 0, `Empty skill name on ${name}`);
      assert.ok(sk.icon.trim().length > 0, `Empty skill icon on ${name}`);
      assert.equal(operatorSkillMeta(name, sk.index)?.name, sk.name);
      assert.equal(matchOperatorSkillIndex(name, sk.name), sk.index);
    });
    assert.ok(
      isValidSkillNumber(profile.recommended, count),
      `Out-of-range recommended skill on ${name}`,
    );
    if (profile.alt !== undefined) {
      assert.ok(
        isValidSkillNumber(profile.alt, count) &&
          profile.alt !== profile.recommended,
        `Invalid alt skill on ${name}`,
      );
    }
    if (profile.defaultSkill !== undefined) {
      assert.ok(
        isValidSkillNumber(profile.defaultSkill, count),
        `Invalid defaultSkill on ${name}`,
      );
    }
    if (profile.substituteSkill !== undefined) {
      assert.ok(
        isValidSkillNumber(profile.substituteSkill, count),
        `Invalid substituteSkill on ${name}`,
      );
    }
    for (const variant of profile.variants ?? []) {
      assert.ok(
        variant.context.trim().length > 0,
        `Empty variant context on ${name}`,
      );
      assert.ok(
        isValidSkillNumber(variant.skill, count),
        `Invalid variant skill on ${name}`,
      );
    }
  }

  for (const [buildName, build] of [
    ...Object.entries(CORE_BUILDS),
    ...MIXED_BUILDS.map((b) => [b.name, b]),
  ]) {
    for (const [opName, sk] of Object.entries(build.skills ?? {})) {
      const profile = OPERATOR_SKILLS[opName];
      assert.ok(
        profile,
        `Build ${buildName} references unknown skill op ${opName}`,
      );
      assert.ok(
        isValidSkillNumber(sk, profile.skills.length),
        `Build ${buildName} sets invalid skill ${sk} for ${opName}`,
      );
    }
  }

  // Priority: slotSkill > buildName > recommended; plus asSubstitute & differsFromDefault
  const sarg = resolveOperatorSkill('森蚺', {buildName: '萨尔贡'});
  assert.ok(sarg);
  assert.equal(sarg.meta.index, 2);
  assert.equal(sarg.isOverride, true);
  assert.equal(
    resolveOperatorSkill('森蚺', {slotSkill: 1, buildName: '萨尔贡'})?.meta
      .index,
    1,
  );
  assert.equal(resolveOperatorSkill('魔王')?.differsFromDefault, true);
  assert.equal(hasGeneralOperatorSkillSwap('白铁'), true);
  assert.equal(hasGeneralOperatorSkillSwap('圣聆初雪'), false);
  assert.equal(hasGeneralOperatorSkillSwap('地灵'), false);
  for (const [name, skill] of [
    ['荒芜拉普兰德', 2],
    ['贝洛内', 1],
    ['斥罪', 1],
  ]) {
    assert.equal(
      resolveOperatorSkill(name, {buildName: '叙拉古'})?.meta.index,
      skill,
    );
  }
  assert.equal(
    resolveOperatorSkill('Raidian', {asSubstitute: true})?.meta.index,
    OPERATOR_SKILLS['Raidian'].substituteSkill,
  );
  assert.ok(
    operatorBuildSkillVariants('森蚺').some((v) => v.build === '萨尔贡'),
  );
  assert.equal(operatorWikiPage('Raidian'), 'Raidian(卫戍协议)');
  assert.equal(operatorWikiPage('预备干员-近卫'), '预备干员-近卫(卫戍协议)');
  assert.equal(operatorWikiPage('凛御银灰'), '凛御银灰');
  assert.equal(operatorSkillProfile('__proto__'), undefined);
});
