/** Resolve only upstream CN level paths. Record paths are data, never URLs or arbitrary local file paths. */
function levelPath(value) {
  const path = String(value ?? '')
    .toLowerCase()
    .replace(/\.json$/, '');
  if (
    !/^activities\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)*level_[a-z0-9_-]+$/.test(path)
  ) {
    throw new Error(`无效的国服关卡资源路径 ${value}`);
  }
  return path + '.json';
}

function normalizedLevel(data, path) {
  const map = data.mapData;
  if (
    !Array.isArray(map?.map) ||
    !Array.isArray(map.tiles) ||
    !Array.isArray(data.enemyDbRefs) ||
    !Array.isArray(data.routes) ||
    !Array.isArray(data.waves)
  ) {
    throw new Error(`${path} 的地图、路径、波次或敌人引用结构不完整`);
  }
  // The client repeats equivalent tile definitions for individual squares. Deduplicate the palette
  // without losing buildability, heights, terrain effects or tile-specific blackboards.
  const palette = [];
  const keys = new Map();
  const oldToNew = map.tiles.map((tile) => {
    const key = JSON.stringify(tile);
    if (!keys.has(key)) {
      keys.set(key, palette.length);
      palette.push(tile);
    }
    return keys.get(key);
  });
  const grid = map.map.map((row) =>
    row.map((index) => {
      if (!Number.isInteger(index) || oldToNew[index] === undefined)
        throw new Error(`${path} 包含未知地块索引 ${index}`);
      return oldToNew[index];
    }),
  );
  return {
    options: data.options,
    mapData: {...map, tiles: palette, map: grid},
    tilesDisallowToLocate: data.tilesDisallowToLocate,
    routes: data.routes,
    extraRoutes: data.extraRoutes,
    enemyDbRefs: data.enemyDbRefs,
    enemies: data.enemies,
    waves: data.waves,
    branches: data.branches,
    predefines: data.predefines,
    hardPredefines: data.hardPredefines,
    runes: data.runes,
    optionalRunes: data.optionalRunes,
    globalBuffs: data.globalBuffs,
  };
}

async function resolveLevelPaths(config, activity, extra, listDirectory) {
  const paths = new Set();
  for (const rounds of Object.values(config.battleDataDict)) {
    for (const variants of Object.values(rounds)) {
      for (const variant of variants) paths.add(levelPath(variant.levelId));
    }
  }
  if (!Array.isArray(extra))
    throw new Error('levelPaths 应为相对于国服 levels 目录的关卡路径数组');
  for (const path of extra) paths.add(levelPath(path));
  const folder = 'activities/' + activity.toLowerCase();
  if (!/^activities\/[a-z0-9_-]+$/.test(folder))
    throw new Error(`无法定位活动关卡目录 ${activity}`);
  const files = await listDirectory(folder);
  for (const stage of Object.values(config.stageDatasDict)) {
    const base = levelPath(`${folder}/level_${stage.stageId}`);
    paths.add(base);
    const group = base.slice(0, -5);
    if (
      !files.some(
        (entry) =>
          entry.type === 'dir' && entry.name === group.split('/').at(-1),
      )
    )
      continue;
    const children = await listDirectory(group);
    for (const entry of children) {
      if (entry.name === '.listing.json') continue;
      if (entry.type === 'dir')
        throw new Error(
          `发现新的嵌套子地图结构 ${group}/${entry.name}，请复核取数规则`,
        );
      if (entry.name.endsWith('.json'))
        paths.add(levelPath(`${group}/${entry.name}`));
    }
  }
  if (!paths.size) throw new Error('活动配置未解析出任何关卡文件');
  return [...paths].sort();
}

// m_defined:false inherits the previous enemy level. A defined zero is a real stat change.
function definedFields(fields) {
  if (!fields || typeof fields !== 'object')
    throw new Error('敌人实例缺少 attributes');
  return Object.fromEntries(
    Object.entries(fields).flatMap(([key, row]) => {
      if (!row || typeof row.m_defined !== 'boolean')
        throw new Error(`无法判断敌人属性继承状态 ${key}`);
      return row.m_defined ? [[key, row.m_value]] : [];
    }),
  );
}

function extractEnemies(database, ids) {
  if (!Array.isArray(database.enemies))
    throw new Error('enemy_database 缺少 enemies 列表');
  const result = {};
  for (const {Key: id, Value: levels} of database.enemies) {
    if (!ids.has(id)) continue;
    if (Object.hasOwn(result, id) || !Array.isArray(levels) || !levels.length)
      throw new Error(`敌人 ${id} 等级资料缺失或重复`);
    let attributes = {};
    const seen = new Set();
    result[id] = [...levels]
      .sort((a, b) => a.level - b.level)
      .map((entry) => {
        if (!Number.isInteger(entry.level) || seen.has(entry.level))
          throw new Error(`敌人 ${id} 有无效或重复的等级`);
        seen.add(entry.level);
        const {attributes: raw, ...details} = entry.enemyData;
        const overrides = definedFields(raw);
        attributes = {...attributes, ...overrides};
        return {level: entry.level, attributes, overrides, details};
      });
  }
  const missing = [...ids].filter((id) => !Object.hasOwn(result, id));
  if (missing.length)
    throw new Error(`enemy_database 缺少活动引用的敌人 ${missing.join('、')}`);
  return result;
}

/** Resolve all configured battle variants, shop map variants, declared extra levels and their actual enemy database rows. */
export async function extractBattlefield(
  config,
  activity,
  snapshot,
  extra,
  listDirectory,
  readLevel,
) {
  const paths = await resolveLevelPaths(config, activity, extra, listDirectory);
  const levels = {};
  const ids = new Set(Object.keys(snapshot.enemies));
  for (const {identity} of Object.values(snapshot.bosses))
    ids.add(identity.enemyId);
  for (let start = 0; start < paths.length; start += 4) {
    const batch = paths.slice(start, start + 4);
    const loaded = await Promise.all(batch.map((path) => readLevel(path)));
    batch.forEach((path, index) => {
      const data = normalizedLevel(loaded[index], path);
      for (const ref of data.enemyDbRefs) {
        if (ref.useDb) {
          if (!ref.id) throw new Error(`${path} 的敌人引用缺少 ID`);
          ids.add(ref.id);
        }
      }
      levels[path] = data;
    });
  }
  const database = await readLevel('enemydata/enemy_database.json');
  return {levels, enemyStats: extractEnemies(database, ids)};
}
