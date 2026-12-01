import {createHash} from 'node:crypto';

/** Hash a snapshot independently of the order of keys in the upstream JSON. Array order is meaningful. */
export function fingerprint(value) {
  return createHash('sha256')
    .update(
      JSON.stringify(value, (_key, entry) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry))
          return entry;
        return Object.fromEntries(
          Object.keys(entry)
            .sort()
            .map((key) => [key, entry[key]]),
        );
      }),
    )
    .digest('hex');
}

function dictionary(value, path) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Object.keys(value).length
  ) {
    throw new Error(`缺少有效数据表 ${path}`);
  }
  return value;
}

function required(value, path) {
  if (value === undefined || value === null || value === '')
    throw new Error(`缺少字段 ${path}`);
  return value;
}

function description(value, path) {
  const source = required(value, path);
  // Client colour tags are presentation. Angle-bracket timing clauses are game text.
  return source
    .replace(/<@[^>]+>|<\/>/g, '')
    .replaceAll('\\n', '\n')
    .trim();
}

function entries(table, project) {
  return Object.fromEntries(
    Object.entries(table).map(([id, row]) => [id, project(row, id)]),
  );
}

function lookup(table, id, path) {
  return required(table?.[id], `${path}.${id}`);
}

/** Select the version explicitly registered for this activity. Never take another activity's latest row. */
export function selectVersion(activityTable, activity, requested) {
  const blocks = dictionary(
    activityTable.activity?.AUTOCHESS?.[activity],
    `activity.AUTOCHESS.${activity}`,
  );
  const versions = Object.values(
    dictionary(
      activityTable.autoChessData?.versionInfoDict,
      'autoChessData.versionInfoDict',
    ),
  ).filter(
    (row) =>
      row.activityId === activity && Object.hasOwn(blocks, row.versionId),
  );
  if (requested && requested !== 'auto') {
    return required(
      versions.find((row) => row.versionId === requested),
      `${activity} 的已注册版本 ${requested}（现有 ${versions.map((row) => row.versionId).join('、')}）`,
    );
  }
  const ordered = versions
    .filter((row) => row.periodType === 'SEASON' && row.isOffseason === false)
    .sort((a, b) => b.startTime - a.startTime || b.sortId - a.sortId);
  const [latest, previous] = ordered;
  if (
    previous &&
    latest.startTime === previous.startTime &&
    latest.sortId === previous.sortId
  ) {
    throw new Error(`${activity} 有多个同期版本，请显式指定 --version`);
  }
  return required(
    latest,
    `${activity} 的可用赛季版本，允许使用 --version 指定已注册版本`,
  );
}

const byId = (a, b) => a.id.localeCompare(b.id, 'en');

function operatorRows(config, tables) {
  const rows = [];
  const hidden = [];
  const seen = new Set();
  const names = new Set();
  for (const [slot, shop] of Object.entries(config.charShopChessDatas)) {
    if (shop.chessType === 'DIY') continue;
    if (!['PRESET', 'NORMAL'].includes(shop.chessType))
      throw new Error(`未知的棋子来源 ${slot}: ${shop.chessType}`);
    if (typeof shop.isHidden !== 'boolean' || shop.chessId !== slot)
      throw new Error(`棋子槽位或显示状态无效 ${slot}`);
    const id = required(shop.charId, `${slot}.charId`);
    const char = lookup(tables.character_table, id, 'character_table');
    const name = required(char.name, `${id}.name`);
    if (seen.has(id) || names.has(name))
      throw new Error(`固定棋子身份重复 ${id} ${name}`);
    seen.add(id);
    names.add(name);
    const base = lookup(config.charChessDataDict, slot, 'charChessDataDict');
    const elite = lookup(
      config.charChessDataDict,
      shop.goldenChessId,
      'charChessDataDict',
    );
    const bondNames = base.bondIds.map((bond) =>
      required(config.bondInfoDict[bond]?.name, `${slot}.bondIds.${bond}`),
    );
    const garrisons = base.garrisonIds.map((g) =>
      lookup(config.garrisonDataDict, g, 'garrisonDataDict'),
    );
    const goldGarrisons = elite.garrisonIds.map((g) =>
      lookup(config.garrisonDataDict, g, 'garrisonDataDict'),
    );
    const stars = /^TIER_([1-6])$/.exec(char.rarity);
    if (
      !stars ||
      !Number.isInteger(shop.chessLevel) ||
      shop.chessLevel < 1 ||
      !bondNames.length ||
      !Number.isInteger(base.upgradeNum)
    ) {
      throw new Error(`星级、等阶、盟约或合成规则缺失 ${id}`);
    }
    const form = shop.tmplId
      ? lookup(
          tables.char_patch_table.patchChars,
          shop.tmplId,
          'char_patch_table.patchChars',
        )
      : char;
    const skillId = form.skills?.[shop.defaultSkillIndex]?.skillId;
    const skill = skillId
      ? lookup(tables.skill_table, skillId, 'skill_table')
      : null;
    if (!skill && form.skills?.length)
      throw new Error(`默认技能索引缺失 ${id} ${shop.defaultSkillIndex}`);
    const equip = shop.defaultUniEquipId
      ? lookup(
          tables.battle_equip_table,
          shop.defaultUniEquipId,
          'battle_equip_table',
        )
      : null;
    const record = {
      id,
      name,
      avatar: id,
      tier: shop.chessLevel,
      stars: Number(stars[1]),
      covenants: bondNames,
      type: required(garrisons[0]?.eventTypeDesc, `${slot}.eventTypeDesc`),
      trait: description(base.desc, `${slot}.desc`),
      elite: description(elite.desc, `${shop.goldenChessId}.desc`),
      eliteCopies: base.upgradeNum,
      borrowable: shop.chessType === 'NORMAL' && stars[1] === '6',
      backupOperator: shop.backupCharId
        ? lookup(tables.character_table, shop.backupCharId, 'character_table')
            .name
        : null,
      shop,
      base,
      golden: elite,
      garrisons,
      goldGarrisons,
      profession: form.profession,
      subProfessionId: form.subProfessionId,
      position: form.position,
      skillId,
      skill,
      equip,
    };
    (shop.isHidden ? hidden : rows).push(record);
  }
  if (!rows.length) throw new Error('固定可购买干员名单为空');
  return {operators: rows.sort(byId), hiddenOperators: hidden.sort(byId)};
}

function equipmentRows(config, characters) {
  function form(id) {
    const chess = lookup(config.trapChessDataDict, id, 'trapChessDataDict');
    const effect = lookup(
      config.effectInfoDataDict,
      chess.effectId,
      'effectInfoDataDict',
    );
    return {
      chess,
      effect,
      description: description(effect.effectDesc, `${id}.effectDesc`),
    };
  }
  return entries(config.trapShopChessDatas, (shop) => {
    const base = form(shop.itemId);
    return {
      name: required(characters[shop.trapId]?.name, shop.trapId),
      tier: shop.itemLevel,
      price: base.chess.purchasePrice,
      shop,
      base,
      advanced: shop.goldenItemId ? form(shop.goldenItemId) : null,
    };
  });
}

function additionalPool(config, characters, covenants) {
  const availableStars = new Set(Object.values(config.diyChessDict));
  const shop = Object.values(config.charShopChessDatas);
  const fixed = new Set(shop.map((chess) => chess.charId).filter(Boolean));
  const system = new Set(
    required(config.constData.systemCustomChar, 'constData.systemCustomChar'),
  );
  const reserves = new Set(
    shop
      .filter(
        (chess) => chess.backupCharId && chess.backupCharId !== chess.charId,
      )
      .map((chess) => chess.backupCharId),
  );
  const fallback = lookup(
    covenants,
    config.constData.fallbackBondId,
    'constData.fallbackBondId',
  ).name;
  if (Object.keys(config.diyChessInfoDict ?? {}).length)
    throw new Error(
      '自选槽出现尚未解析的 diyChessInfoDict 覆写，需要核对新规则',
    );
  return Object.fromEntries(
    Object.entries(characters)
      .filter(
        ([id, char]) =>
          id.startsWith('char_') &&
          !fixed.has(id) &&
          (system.has(id) ||
            reserves.has(id) ||
            (char.isNotObtainable === false &&
              availableStars.has(char.rarity))),
      )
      .map(([id, char]) => {
        const source = system.has(id)
          ? 'system'
          : reserves.has(id)
            ? 'reserve'
            : 'operator';
        const powers = new Set(
          [char.mainPower, ...(char.subPower ?? [])]
            .filter(Boolean)
            .flatMap(Object.values)
            .filter(Boolean),
        );
        const bonds = Object.values(covenants)
          .filter(
            (bond) =>
              bond.identity.isPower &&
              (bond.identity.powerIdList ?? []).some((power) =>
                powers.has(power),
              ),
          )
          .map((bond) => bond.name);
        return [
          id,
          {
            id,
            avatar: id,
            name: required(char.name, `${id}.name`),
            source,
            covenants:
              source === 'reserve' ? [] : bonds.length ? bonds : [fallback],
          },
        ];
      }),
  );
}

function enemyRows(config, common, handbook) {
  const ids = new Set(Object.values(config.enemyInfoDict).flat());
  const bosses = entries(config.bossInfoDict, (boss, id) => {
    const identity = lookup(
      common.bossInfoDict,
      id,
      'autoChessData.bossInfoDict',
    );
    ids.add(identity.handbookEnemyId);
    return {
      name: required(
        handbook[identity.handbookEnemyId]?.name,
        identity.handbookEnemyId,
      ),
      identity,
      config: boss,
    };
  });
  const enemies = Object.fromEntries(
    [...ids].map((id) => [
      id,
      lookup(handbook, id, 'enemy_handbook_table.enemyData'),
    ]),
  );
  return {bosses, enemies};
}

/** Extract the selected game mode into a reviewable snapshot. Broken joins stop extraction to protect the old pool. */
export function extractSnapshot(tables, activity, version) {
  const common = tables.activity_table.autoChessData;
  const config =
    tables.activity_table.activity.AUTOCHESS[activity][version.versionId];
  for (const name of [
    'charShopChessDatas',
    'charChessDataDict',
    'garrisonDataDict',
    'bondInfoDict',
    'trapShopChessDatas',
    'trapChessDataDict',
    'bandDataListDict',
    'bossInfoDict',
    'enemyInfoDict',
    'shopLevelDataDict',
    'effectInfoDataDict',
  ]) {
    dictionary(config[name], name);
  }
  dictionary(
    tables.enemy_handbook_table.enemyData,
    'enemy_handbook_table.enemyData',
  );
  const covenants = entries(config.bondInfoDict, (bond, id) => ({
    name: required(bond.name, `${id}.name`),
    description: description(bond.desc, `${id}.desc`),
    config: bond,
    identity: lookup(common.bondInfoDict, id, 'autoChessData.bondInfoDict'),
  }));
  const strategies = entries(config.bandDataListDict, (band, id) => {
    const identity = lookup(
      common.bandDataDict,
      id,
      'autoChessData.bandDataDict',
    );
    return {
      name: required(identity.bandName, `${id}.bandName`),
      description: description(band.bandDesc, `${id}.bandDesc`),
      identity,
      config: band,
      effect: lookup(
        config.effectInfoDataDict,
        band.effectId,
        'effectInfoDataDict',
      ),
    };
  });
  const rules = {};
  for (const name of [
    'modeDataDict',
    'battleDataDict',
    'shopLevelDataDict',
    'shopCharChessInfoData',
    'constData',
    'stageDatasDict',
    'periodicalRewards',
    'difficultyFactorInfo',
    'modeFactorInfo',
    'specialEnemyInfoDict',
    'enemyInfoDict',
    'effectInfoDataDict',
    'effectDescParamDataDict',
    'effectBuffInfoDataDict',
    'skillInfoDataDict',
    'effectChoiceInfoDict',
    'diyChessDict',
  ]) {
    rules[name] = required(config[name], name);
  }
  rules.roundScores = required(
    common.roundScoreDataList,
    'autoChessData.roundScoreDataList',
  );
  rules.enemyTypes = required(
    common.enemyTypeDatas,
    'autoChessData.enemyTypeDatas',
  );
  const {bosses, enemies} = enemyRows(
    config,
    common,
    tables.enemy_handbook_table.enemyData,
  );
  // 作战难度预算、变体和随行敌人取自公共随机敌人表；单看关卡攻防属性会漏掉这些变动。
  rules.randomEnemyAttributes = Object.fromEntries(
    Object.entries(common.randomEnemyAttributeDict ?? {}).filter(
      ([key, row]) =>
        Object.hasOwn(enemies, key) || Object.hasOwn(enemies, row.enemyKey),
    ),
  );
  return {
    version,
    ...operatorRows(config, tables),
    additionalOperators: additionalPool(
      config,
      tables.character_table,
      covenants,
    ),
    covenants,
    equipment: equipmentRows(config, tables.character_table),
    strategies,
    bosses,
    enemies,
    rules,
  };
}

/** Compare operator identities across two fixed pools and report changed snapshot sections. */
export function compareSnapshots(before, after) {
  const old = new Map(before.operators.map((op) => [op.id, op]));
  const next = new Map(after.operators.map((op) => [op.id, op]));
  const added = after.operators.filter((op) => !old.has(op.id));
  const removed = before.operators.filter((op) => !next.has(op.id));
  const changed = after.operators.filter(
    (op) => old.has(op.id) && fingerprint(old.get(op.id)) !== fingerprint(op),
  );
  const names = (rows) => rows.map((op) => op.name).sort();
  const identities = (rows) => rows.map(({id, name}) => ({id, name}));
  const sections = Object.keys(after).filter(
    (key) => fingerprint(before[key]) !== fingerprint(after[key]),
  );
  const sectionChanges = {};
  for (const section of sections) {
    const index = (value) =>
      Array.isArray(value)
        ? Object.fromEntries(value.map((item) => [item.id, item]))
        : value;
    const left = index(before[section]);
    const right = index(after[section]);
    sectionChanges[section] = {
      added: Object.keys(right)
        .filter((id) => !Object.hasOwn(left, id))
        .sort(),
      removed: Object.keys(left)
        .filter((id) => !Object.hasOwn(right, id))
        .sort(),
      changed: Object.keys(right)
        .filter(
          (id) =>
            Object.hasOwn(left, id) &&
            fingerprint(left[id]) !== fingerprint(right[id]),
        )
        .sort(),
    };
  }
  return {
    sections,
    sectionChanges,
    operators: {
      added: names(added),
      removed: names(removed),
      changed: names(changed),
    },
    identities: {
      added: identities(added),
      removed: identities(removed),
      changed: identities(changed),
    },
  };
}
