import {
  COMPARISON_VERSIONS,
  collectRangePatchNotes,
  collectRangeReplacements,
} from '../data/comparison/index.ts';
import {buildSeasonVisualComparison} from '../src/diff/comparison.ts';
import {normalize} from '../src/lib/ui/match.ts';

const changeKinds = ['added', 'removed', 'changed'];

function requireList(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} 必须是数组`);
  return value;
}

function nonemptyText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function stringSet(value, label) {
  const values = requireList(value, label);
  if (!values.every(nonemptyText) || new Set(values).size !== values.length)
    throw new Error(`${label} 含有空值或重复值`);
  return new Set(values);
}

function exactKeys(record, keys, label) {
  if (!record || typeof record !== 'object' || Array.isArray(record))
    throw new Error(`${label} 必须是对象`);
  const extra = Object.keys(record).filter((key) => !keys.includes(key));
  if (extra.length) throw new Error(`${label} 含未知字段：${extra.join('、')}`);
}

/** 从差异页自身的版本目录与显示模型构建该次发布的两份正式快照；版本缺失或顺序错误时抛错。 */
export function buildCoverageComparison(update) {
  function indexOf(seasonId, ruleVersion, patchId) {
    return COMPARISON_VERSIONS.findIndex(
      (version) =>
        !version.preview &&
        version.season.meta.id === seasonId &&
        version.season.meta.ruleVersion === ruleVersion &&
        version.season.meta.patchId === patchId,
    );
  }
  const fromIndex = indexOf(
    update.fromSeasonId ?? update.seasonId,
    update.fromRuleVersion,
    update.fromPatchId,
  );
  const toIndex = indexOf(
    update.seasonId,
    update.publication?.ruleVersion,
    update.publication?.patchId,
  );
  if (fromIndex < 0 || toIndex <= fromIndex)
    throw new Error(`${update.id} 在差异页找不到正确顺序的两个正式修订`);
  const from = COMPARISON_VERSIONS[fromIndex];
  const to = COMPARISON_VERSIONS[toIndex];
  if (update.publication?.patchId) {
    const published = update.publication;
    if (
      published.patchId !== update.id ||
      toIndex !== fromIndex + 1 ||
      !from.season.meta.ruleSource.includes(
        '/blob/' + update.baselineSourceSha + '/',
      ) ||
      !to.season.meta.ruleSource.includes('/blob/' + published.sourceSha + '/')
    )
      throw new Error(
        update.id + ' 的 Patch 必须对应相邻正式快照和前后实装来源。',
      );
  }
  const {notes} = collectRangePatchNotes(COMPARISON_VERSIONS, from.id, to.id);
  const {replacements} = collectRangeReplacements(
    COMPARISON_VERSIONS,
    from.id,
    to.id,
  );
  return buildSeasonVisualComparison(from.season, to.season, {
    patchNotes: notes,
    replacements,
  });
}

function changedFields(entry, fields, label) {
  const text = [entry.name];
  for (const key of fields) {
    if (key === 'added' || key === 'removed') {
      if (entry.status !== key)
        throw new Error(`${label}：${entry.key} 在该修订不是 ${key}`);
      continue;
    }
    const row = entry.rows.find((item) => item.key === key && item.changed);
    if (!row)
      throw new Error(`${label}：${entry.key} 没有可见的 ${key} 字段变化`);
    text.push(row.label, row.before ?? '', row.after ?? '');
  }
  return text.join(' ');
}

function checkTarget(target, entries, label) {
  exactKeys(target, ['entry', 'field', 'fields', 'note', 'terms'], label);
  const terms = stringSet(target.terms ?? [], `${label} 的检索词`);
  // 只用目标说明本身或指定变化行作证据，避免命中同一卡片的其他说明或旧面板。
  const searchable = (entry, content) =>
    [...terms].every((term) => {
      const query = normalize(term);
      return (
        query &&
        normalize(content).includes(query) &&
        normalize(entry.searchText).includes(query)
      );
    });
  if (Object.hasOwn(target, 'note')) {
    if (
      !nonemptyText(target.note) ||
      !terms.size ||
      'field' in target ||
      'fields' in target
    )
      throw new Error(`${label}：补充说明须指定 note 和正文检索词`);
    const matched = entries.some(
      (entry) =>
        entry.status !== 'unchanged' &&
        (target.entry === undefined || target.entry === entry.key) &&
        entry.notes.some(
          (note) =>
            note.id === target.note &&
            nonemptyText(note.text) &&
            searchable(entry, [note.summary, note.text].join(' ')),
        ),
    );
    if (!matched)
      throw new Error(
        `${label}：差异页无法在 ${target.entry ?? '变动条目'} 找到说明 ${target.note} 的检索词 ${[...terms].join('、')}`,
      );
    return;
  }
  const entry = entries.find(
    (item) => item.key === target.entry && item.status !== 'unchanged',
  );
  if (!entry) throw new Error(`${label}：差异页找不到变动条目 ${target.entry}`);
  if (Object.hasOwn(target, 'field') === Object.hasOwn(target, 'fields'))
    throw new Error(`${label}：变动条目须指定 field 或 fields`);
  const fields = stringSet(
    'field' in target ? [target.field] : target.fields,
    `${label} 的变化字段`,
  );
  if (!fields.size) throw new Error(`${label}：缺少变化字段`);
  // 即使未给额外关键词，也要能按实体名从差异页搜索索引找到该记录。
  terms.add(entry.name);
  if (!searchable(entry, changedFields(entry, fields, label)))
    throw new Error(
      `${label}：${entry.key} 的指定变化字段未呈现检索词 ${[...terms].join('、')}`,
    );
}

function checkTargets(targets, entries, label) {
  if (!requireList(targets, label + ' 的展示目标').length)
    throw new Error(`${label} 缺少差异页展示目标`);
  for (const target of targets) checkTarget(target, entries, label);
}

// 公告经常用同一行列出数十名受调整干员。整句有对应卡片仍可能漏掉其中一位。
// 仅对冒号后明确列举、且每项都是版本实体名的名单校验，其他叙述由逐条审阅确定含义。
function checkEnumeratedNames({line, targets}, names, namesByKey) {
  const covered = new Set(
    targets.flatMap((target) => [
      namesByKey.get(target.entry),
      ...(target.terms ?? []),
    ]),
  );
  for (const [, subject, list] of line.matchAll(
    /([^，,。；;：:]*)[:：]([^，,。；;：:]+)/g,
  )) {
    const items = list
      .split('、')
      .map((item) => item.trim().replace(/^[【「]|[】」]$/g, ''));
    if (items.length < 2 || !items.every((item) => names.has(item))) continue;
    // 固定干员、六星自选和策略可能同名。明确为固定池的清单只接受该身份的变更或挂在其卡上的修正。
    const fixedRoster = /(?:预设|固定)干员/.test(subject);
    const missing = items.filter((item) =>
      fixedRoster
        ? !targets.some((target) => target.entry === `operator:${item}`)
        : !covered.has(item),
    );
    if (missing.length)
      throw new Error(
        `公告名单中缺少可查目标：${missing.join('、')}（${line}）`,
      );
  }
}

function register(reviewed, value, label) {
  if (reviewed.has(value)) throw new Error(`${label} 重复核对：${value}`);
  reviewed.add(value);
}

function reconcile(expected, reviewed, label) {
  const missing = [...expected].filter((key) => !reviewed.has(key));
  const stale = [...reviewed].filter((key) => !expected.has(key));
  if (missing.length || stale.length)
    throw new Error(
      `${label} 与核对清单不一致。遗漏：${missing.join('、') || '无'}。不在本次变动：${stale.join('、') || '无'}。`,
    );
}

function sourceInventory(report) {
  const sections = stringSet(report?.diff?.sections, '源报告的变动分区');
  if (!sections.size) throw new Error('待发布的实装变动报告未包含任何分区');
  const changes = report.diff.sectionChanges;
  exactKeys(changes, [...sections], '源报告的逐项差异');
  const expected = new Set();
  for (const section of sections) {
    const groups = changes[section];
    exactKeys(groups, changeKinds, section);
    let count = 0;
    for (const change of changeKinds) {
      for (const id of stringSet(groups[change], `${section}.${change}`)) {
        expected.add(sourceKey(section, change, id));
        count++;
      }
    }
    if (!count)
      throw new Error(`实装分区 ${section} 有变化但源报告未列明具体 ID`);
  }
  return expected;
}

function sourceKey(section, change, id) {
  return JSON.stringify([section, change, id]);
}

/** 在无网络的 CI 中核查清单格式和每个目标的实际展示。成功返回登记的原文和上游标识集合，失配抛错。 */
export function validateCoverageTargets({notices, sources, comparison}) {
  const lines = new Set();
  const sourceIds = new Set();
  const namesByKey = new Map(
    comparison.entries.map((entry) => [entry.key, entry.name]),
  );
  const names = new Set(namesByKey.values());
  for (const note of requireList(notices, '公告核对清单')) {
    exactKeys(note, ['line', 'targets'], '公告核对项');
    if (!nonemptyText(note.line)) throw new Error('公告核对项未登记原文');
    register(lines, note.line, '公告原文');
    checkTargets(note.targets, comparison.entries, note.line);
    checkEnumeratedNames(note, names, namesByKey);
  }
  for (const item of requireList(sources, '实装核对清单')) {
    exactKeys(
      item,
      ['section', 'change', 'ids', 'targets', 'reason'],
      '实装核对项',
    );
    const label = `${item.section}.${item.change}`;
    const ids = stringSet(item.ids, `${label} 的实装 ID`);
    if (!ids.size) throw new Error(`${label} 未列明任何实装 ID`);
    if (!nonemptyText(item.section) || !changeKinds.includes(item.change))
      throw new Error(`${label} 的实装分区或变动类型无效`);
    for (const id of ids)
      register(sourceIds, sourceKey(item.section, item.change, id), '实装 ID');
    const idsLabel = `${label} [${[...ids].join('、')}]`;
    if ('reason' in item) {
      if (!nonemptyText(item.reason) || 'targets' in item)
        throw new Error(`${idsLabel} 须选择可见目标或具体的内部变化理由`);
    } else {
      checkTargets(item.targets, comparison.entries, idsLabel);
    }
  }
  return {lines, sourceIds};
}

/**
 * 发布前对账官网逐条原文、源报告里的分区/增删改/ID 和真正供玩家搜索的对比数据。
 * 公告一律需要展示。只有实装内部变化可以登记具体原因。成功返回两种已核对数量，遗漏或失配抛错。
 */
export function validateDiffCoverage({
  notices,
  sources,
  officialLines,
  report,
  comparison,
}) {
  const {lines, sourceIds} = validateCoverageTargets({
    notices,
    sources,
    comparison,
  });
  reconcile(stringSet(officialLines, '官网公告条目'), lines, '公告');
  reconcile(sourceInventory(report), sourceIds, '实装差异');
  // 固定卡池进出直接具有玩家含义，源报告提供两侧身份，不能把它归入内部变化或关联到其他干员。
  for (const item of sources.filter(
    (row) => row.section === 'operators' && row.change !== 'changed',
  )) {
    const names = new Map(
      requireList(report.diff.identities?.[item.change], '固定池进出身份').map(
        ({id, name}) => [id, name],
      ),
    );
    for (const id of item.ids) {
      const name = names.get(id);
      if (
        !name ||
        !item.targets?.some(
          (target) =>
            !target.note &&
            target.entry === `operator:${name}` &&
            (target.fields ?? [target.field]).includes(item.change),
        )
      )
        throw new Error(
          `固定池 ${item.change} ${id} 缺少「${name ?? id}」对应的进出条目`,
        );
    }
  }
  return {notices: lines.size, sources: sourceIds.size};
}
