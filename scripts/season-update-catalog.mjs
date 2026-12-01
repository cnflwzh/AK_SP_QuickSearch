import {readFile, readdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const directory = new URL('../data/updates/', import.meta.url);
const files = (await readdir(directory))
  .filter((name) => name.endsWith('.json'))
  .sort();
const records = [];
for (const filename of files) {
  const record = JSON.parse(
    await readFile(new URL(filename, directory), 'utf8'),
  );
  if (!/^[a-z0-9_-]+$/.test(record.id) || filename !== record.id + '.json') {
    throw new Error('更新记录的 ID 必须与文件名一致：' + filename);
  }
  for (const key of [
    'seasonId',
    'activityId',
    'fromRuleVersion',
    'announcementUrl',
    'maintenanceStart',
    'baselineSourceSha',
  ]) {
    if (typeof record[key] !== 'string' || !record[key].trim())
      throw new Error(filename + ' 缺少 ' + key);
  }
  if (
    !Number.isFinite(Date.parse(record.maintenanceStart)) ||
    !/(?:Z|[+-]\d\d:\d\d)$/.test(record.maintenanceStart) ||
    !/^[\da-f]{40}$/.test(record.baselineSourceSha) ||
    !/^https:\/\/ak\.hypergryph\.com\/news\/\d+$/.test(record.announcementUrl)
  ) {
    throw new Error(filename + ' 的时间、基线提交或公告地址无效');
  }
  for (const key of ['additions', 'departures', 'buildsUnderReview']) {
    if (
      !Array.isArray(record[key]) ||
      !record[key].every((s) => typeof s === 'string' && s.trim()) ||
      new Set(record[key]).size !== record[key].length
    )
      throw new Error(filename + ' 的 ' + key + ' 名单无效');
  }
  if (
    record.publication !== null &&
    (!record.publication?.ruleVersion ||
      !/^[\da-f]{40}$/.test(record.publication?.sourceSha))
  ) {
    throw new Error(filename + ' 的正式版本或来源 SHA 无效');
  }
  records.push({filename, start: Date.parse(record.maintenanceStart)});
}
records.sort(
  (a, b) => a.start - b.start || a.filename.localeCompare(b.filename),
);
const content = [
  '// 由 npm run season:catalog 根据同目录更新记录生成。',
  ...records.map(
    ({filename}, i) =>
      `import record${i} from './${filename}' with {type: 'json'};`,
  ),
  '',
  'export const updateRecords = [' +
    records.map((_, i) => 'record' + i).join(', ') +
    '];',
  '',
].join('\n');
const output = new URL('catalog.ts', directory);
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')).replaceAll('\r\n', '\n') !== content)
    throw new Error('请运行 npm run season:catalog 更新公告目录');
} else {
  await writeFile(output, content);
  console.log(fileURLToPath(output));
}
