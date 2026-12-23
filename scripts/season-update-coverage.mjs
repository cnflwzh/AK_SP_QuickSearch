import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {updateRecords} from '../data/updates/catalog.ts';
import {
  buildCoverageComparison,
  validateCoverageTargets,
  validateDiffCoverage,
} from './season-diff-coverage.mjs';
import {coverageSourceDigest, fingerprint} from './season-update-extract.mjs';
import {fetchCoverageNotices} from './season-update-notice.mjs';
import {validateLeaderHealth} from './season-leader-health.mjs';
import {validateSourceReport} from './season-update-release.mjs';

const directory = new URL('../data/coverage/', import.meta.url);
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function recordedCoverage(update) {
  if (!/^[a-z0-9_-]+$/.test(update.id)) throw new Error('更新 ID 无效。');
  const [notices, sources] = await Promise.all(
    ['notice', 'source'].map((name) =>
      readJson(new URL(update.id + '-' + name + '.json', directory)),
    ),
  );
  return {notices, sources, comparison: buildCoverageComparison(update)};
}

/** Compare the immutable source report with the review signed in the release candidate. */
export function validateReviewedSource(update, report) {
  validateSourceReport(report, update);
  for (const key of ['activityConfig', 'activityCommon', 'battleTemplates']) {
    if (
      !report.snapshot[key] ||
      typeof report.snapshot[key] !== 'object' ||
      Array.isArray(report.snapshot[key])
    )
      throw new Error(
        '旧报告缺少 ' + key + '，请用本版 season:source 重放实装数据。',
      );
  }
  if (
    !/^[0-9a-f]{64}$/.test(
      report.source.files?.['zh_CN/gamedata/battle/buff_template_data.json'] ??
        '',
    )
  )
    throw new Error('实装报告缺少战斗模板原表指纹，请按锁定提交重新取数。');
  const digest = coverageSourceDigest(report);
  if (update.publication.coverageSourceDigest !== digest)
    throw new Error(
      '实装报告与已登记的逐项核对不符。核对本次全部变化后，请在 publication.coverageSourceDigest 登记 ' +
        digest,
    );
}

// Keep offline CI sensitive to missing records, even though it has neither
// the original game tables nor the live announcement at build time.
function validateReviewIndex(update, {lines, sourceIds}) {
  const digest = fingerprint({
    lines: [...lines].sort(),
    sourceIds: [...sourceIds].sort(),
    ...(update.previousNoticeUpdate === undefined
      ? {}
      : {
          previousNoticeUpdate: update.previousNoticeUpdate,
          noticeReviews: update.noticeReviews,
        }),
  });
  if (update.publication.coverageIndexDigest !== digest)
    throw new Error(
      update.id +
        ' 的清单与已核对条目不符。通过在线逐项核对后登记 coverageIndexDigest：' +
        digest,
    );
}

// 每次勘误均以其直接正式基线为起点；历史原文在最初处理它的版本对中核对。
async function inheritedNoticeCoverage(update) {
  const lines = new Set();
  const seen = new Set([update.id]);
  let reviews = [];
  let current = update;
  while (current.previousNoticeUpdate !== undefined) {
    const previous = updateRecords.find(
      (item) => item.id === current.previousNoticeUpdate,
    );
    if (
      !previous?.publication ||
      seen.has(previous.id) ||
      previous.seasonId !== current.seasonId ||
      previous.activityId !== current.activityId ||
      previous.announcementUrl !== current.announcementUrl ||
      previous.publication.ruleVersion !== current.fromRuleVersion ||
      previous.publication.patchId !== current.fromPatchId ||
      previous.publication.sourceSha !== current.baselineSourceSha
    )
      throw new Error(current.id + ' 的公告继承记录与上一正式修订不符。');
    if (
      !previous.noticeReviews?.length ||
      !previous.noticeReviews.every((review) =>
        current.noticeReviews?.some((item) => item.url === review.url),
      )
    )
      throw new Error(current.id + ' 未保留上一修订逐篇核对的官网出处。');
    if (current === update) reviews = previous.noticeReviews;
    const coverage = validateCoverageTargets(await recordedCoverage(previous));
    validateReviewIndex(previous, coverage);
    for (const line of coverage.lines) lines.add(line);
    seen.add(previous.id);
    current = previous;
  }
  return {reviews, lines};
}

async function main(args) {
  const {values} = parseArgs({
    args,
    options: {
      'check-records': {type: 'boolean'},
      update: {type: 'string'},
      report: {type: 'string'},
    },
  });
  if (values['check-records'] && !values.update && !values.report) {
    for (const update of updateRecords.filter((record) => record.publication)) {
      if (!/^[0-9a-f]{64}$/.test(update.publication.coverageSourceDigest ?? ''))
        throw new Error(update.id + ' 缺少已核对的实装报告指纹。');
      await inheritedNoticeCoverage(update);
      validateReviewIndex(
        update,
        validateCoverageTargets(await recordedCoverage(update)),
      );
    }
    console.log('已核对各正式修订的差异页展示目标。');
    return;
  }
  if (values['check-records'] || !values.update || !values.report)
    throw new Error(
      '用法：season:coverage -- --update <更新记录.json> --report <实装报告.json>',
    );
  const [update, report] = await Promise.all([
    readJson(values.update),
    readJson(values.report),
  ]);
  validateReviewedSource(update, report);
  const [recorded, inherited] = await Promise.all([
    recordedCoverage(update),
    inheritedNoticeCoverage(update),
  ]);
  // 同一条旧公告若在本勘误补实了新数值，可再次关联当次差异页的具体字段。
  for (const {line} of recorded.notices) inherited.lines.delete(line);
  const officialLines = await fetchCoverageNotices(update, {inherited});
  const counts = validateDiffCoverage({...recorded, officialLines, report});
  validateLeaderHealth(update, report, recorded.comparison);
  validateReviewIndex(update, validateCoverageTargets(recorded));
  console.log(update.id + ' 公告、实装与差异页逐项核对通过。', counts);
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  main(process.argv.slice(2)).catch((error) => {
    const message =
      error.code === 'ENOENT' ? '缺少核对文件：' + error.path : error.message;
    console.error(message);
    process.exitCode = 1;
  });
}
