import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const origin = 'https://ak.hypergryph.com';
const newsIndex = origin + '/news';

export function articleUrl(input) {
  const url = new URL(input, origin);
  if (url.origin !== origin || !/^\/news\/\d+$/.test(url.pathname))
    throw new Error('需要国服官网公告详情链接');
  return origin + url.pathname;
}

async function fetchPage(url, fetchImpl) {
  const response = await fetchImpl(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok)
    throw new Error('官网请求失败 ' + response.status + ' ' + url);
  return response.text();
}

function newsFrames(html) {
  const frames = [];
  for (const match of html.matchAll(
    /self\.__next_f\.push\((\[1,"(?:\\.|[^"\\])*"\])\)\s*;?\s*<\/script>/g,
  )) {
    frames.push(JSON.parse(match[1])[1]);
  }
  return frames.join('');
}

function newsSection(data) {
  if (!Array.isArray(data?.list)) throw new Error('公告分页缺少条目列表');
  return {
    entries: data.list.map((item) => {
      if (
        !/^\d+$/.test(item.cid) ||
        !item.title ||
        !Number.isFinite(item.displayTime)
      )
        throw new Error('官网公告索引条目无法核实');
      return {
        url: articleUrl('/news/' + item.cid),
        title: item.title,
        published: item.displayTime,
        brief: item.brief ?? '',
      };
    }),
    end: data.end !== false,
  };
}

/** 保留每个栏目自己的覆盖范围，掉线后可以沿官网分页补查至上次成功检查。 */
export function parseNewsSections(html) {
  const sections = {};
  for (const line of newsFrames(html).split('\n')) {
    const payload = line.match(/^[\da-f]+:(\[.*\])$/i);
    if (!payload || !payload[1].includes('"initialData"')) continue;
    const initial = JSON.parse(payload[1])?.[3]?.initialData;
    for (const [name, data] of Object.entries(initial ?? {}))
      sections[name] = newsSection(data);
  }
  if (!Object.values(sections).some((section) => section.entries.length))
    throw new Error('官网公告索引未能解析，需核对页面结构');
  return sections;
}

/** 解析官网 /api/news 的指定栏目页。接口错误不可当作已经翻到底。 */
export function parseNewsPage(body) {
  const page = JSON.parse(body);
  if (page.code !== 0 || typeof page.data?.end !== 'boolean')
    throw new Error('官网公告分页暂不可用');
  return newsSection(page.data);
}

/** 从官网情报中心的首屏数据读取公告索引；页面改版或没有条目时抛错，供监看任务重试。 */
export function parseNewsIndex(html) {
  const entries = new Map();
  for (const section of Object.values(parseNewsSections(html)))
    for (const item of section.entries) entries.set(item.url, item);
  return [...entries.values()].sort((a, b) => b.published - a.published);
}

function readArticleBody(html) {
  // React 在同一条流中用 UTF-8 字节数引用大型正文，正文尾部可能直接连接下一条记录。
  const frames = Buffer.from(newsFrames(html));
  const textRecords = new Map();
  let article;
  let cursor = 0;
  while (cursor < frames.length) {
    const colon = frames.indexOf(58, cursor);
    if (colon < 0) break;
    const id = frames.toString('utf8', cursor, colon);
    if (frames[colon + 1] === 84) {
      const comma = frames.indexOf(44, colon + 2);
      const size =
        comma < 0
          ? NaN
          : Number.parseInt(frames.toString('utf8', colon + 2, comma), 16);
      if (!Number.isSafeInteger(size) || comma + 1 + size > frames.length)
        throw new Error('官网公告正文记录不完整');
      cursor = comma + 1 + size;
      textRecords.set(id, frames.toString('utf8', comma + 1, cursor));
    } else {
      const newline = frames.indexOf(10, colon + 1);
      const end = newline < 0 ? frames.length : newline;
      const record = frames.toString('utf8', colon + 1, end);
      if (record.startsWith('[') && record.includes('"articleData"')) {
        const data = JSON.parse(record)?.[3]?.articleData;
        if (data) article = data;
      }
      cursor = end + 1;
    }
  }
  const body = article?.data?.startsWith('$')
    ? textRecords.get(article.data.slice(1))
    : article?.data;
  if (typeof body !== 'string' || !article?.title || !/^\d+$/.test(article.cid))
    throw new Error('无法核实官网公告正文');
  return {url: articleUrl('/news/' + article.cid), title: article.title, body};
}

/** 只读取官方文章标题及正文，避免站点导航、随机资源和构建脚本变化触发更新。 */
export function parseNewsArticle(html) {
  const {url, title, body} = readArticleBody(html);
  // 图片里的调整说明也应纳入内容指纹。保留资源路径，忽略图片样式。
  const images = [...body.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(
    (m) => m[1].split(/[?#]/)[0],
  );
  const text = articleText(body);
  if (!text && !images.length) throw new Error('官网公告正文为空');
  return {
    url,
    title,
    text,
    images,
  };
}

function coverageParagraphs(body) {
  return body
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\b[^>]*>|<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .split(/[\r\n]+/)
    .map((line) =>
      line
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&#(x[\da-f]+|\d+);/gi, (raw, n) => {
          const code =
            n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n);
          return code <= 0x10ffff ? String.fromCodePoint(code) : raw;
        })
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}

/**
 * 从官网详情 HTML 提取卫戍专节、专文和散见其他章节的调整。
 * 返回整篇可读段落、图片与摘要指纹，供审阅者补标上下文隐含的条目。
 */
export function extractCoverageNotice(html) {
  const {url, title, body} = readArticleBody(html);
  const paragraphs = coverageParagraphs(body);
  const images = [
    ...new Set(
      [...body.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(
        (m) => m[1],
      ),
    ),
  ];
  if (!paragraphs.length && !images.length) throw new Error('官网公告正文为空');
  const dedicated = title.includes('卫戍协议');
  let inSection = dedicated;
  let previousRelevant = false;
  const lines = [];
  for (const raw of paragraphs) {
    if (
      /^(?:强制更新补偿|闪断补偿|补偿内容|补偿范围|补偿对象|补偿发放|领取时间)\s*[：:]/.test(
        raw,
      )
    ) {
      inSection = false;
      previousRelevant = false;
      continue;
    }
    const heading = /^[【〖]([^】〗]+)[】〗]$/.exec(raw);
    if (heading) {
      inSection = dedicated || heading[1].includes('卫戍协议');
      previousRelevant = false;
      continue;
    }
    const line = raw.replace(/^[◆◇●•※\s-]+/, '').trim();
    if (/卫戍协议/.test(line) && /[：:]$/.test(line)) inSection = true;
    if (
      !line ||
      /[：:]$/.test(line) ||
      /^以上.+详情请参照/.test(line) ||
      /^(?:【明日方舟】运营组|\d{4}年\d{1,2}月\d{1,2}日)$/.test(line)
    )
      continue;
    const explicit = line.includes('卫戍协议');
    // 同一条公告可能分数个段落（例如“调整如下”之后的分项），新顶级标记开启另一条。
    const continuation = previousRelevant && !/^[◆◇●]/.test(raw);
    previousRelevant = explicit || continuation;
    if (inSection || previousRelevant) lines.push(line);
  }
  const digest = createHash('sha256')
    .update(JSON.stringify([title, paragraphs, images]))
    .digest('hex');
  return {url, title, digest, lines: [...new Set(lines)], images, paragraphs};
}

/**
 * 正式发布时重读已签入候选的公告清单，返回各篇待在 diff 中核对的调整正文。
 * 未复核的正文更正、缺少必需来源或图片处置均抛错；include 用于人工补标通用措辞。
 * inherited 由正式基线清单提供。只有逐篇审阅一致且已在旧版展示的条文才可沿用。
 */
export async function fetchCoverageNotices(
  update,
  {fetchImpl = fetch, inherited} = {},
) {
  const reviews = update.noticeReviews;
  if (!Array.isArray(reviews) || !reviews.length)
    throw new Error('缺少逐篇官网公告审阅记录 noticeReviews');
  const urls = reviews.map((review) => articleUrl(review.url));
  if (
    new Set(urls).size !== urls.length ||
    ![update.announcementUrl, update.maintenanceNoticeUrl]
      .filter(Boolean)
      .every((url) => urls.includes(articleUrl(url)))
  ) {
    throw new Error('逐篇公告审阅记录须涵盖本次公告和维护更正，且来源不能重复');
  }
  const entries = await Promise.all(
    reviews.map(async (review, index) => {
      const url = urls[index];
      const notice = extractCoverageNotice(await fetchPage(url, fetchImpl));
      if (notice.url !== url || notice.digest !== review.digest)
        throw new Error('官网公告内容与已审阅版本不符，请逐段重新核对：' + url);
      const include = review.include ?? [];
      if (
        !Array.isArray(include) ||
        include.some((line) => !notice.paragraphs.includes(line))
      )
        throw new Error('人工补标须引用该篇官网公告的原段落：' + url);
      const images = review.images ?? [];
      if (
        !Array.isArray(images) ||
        images.length !== notice.images.length ||
        !notice.images.every((src) => images.some((image) => image.src === src))
      )
        throw new Error(
          '请逐张核对公告图片，并登记调整原文或与调整无关的依据：' + url,
        );
      for (const image of images) {
        const transcribed =
          Array.isArray(image.lines) &&
          image.lines.length &&
          image.lines.every((line) => typeof line === 'string' && line.trim());
        const explained =
          typeof image.reason === 'string' && image.reason.trim();
        if (!(
          (transcribed && !image.reason) ||
          (explained && image.lines === undefined)
        ))
          throw new Error(
            '公告图片须填写调整原文 lines 或无关原因 reason：' + image.src,
          );
      }
      const lines = [
        ...notice.lines,
        ...include,
        ...images.flatMap((image) => image.lines ?? []),
      ];
      const previous = inherited?.reviews.find(
        (item) => item.url === review.url,
      );
      if (!previous || !isDeepStrictEqual(review, previous)) return lines;
      return lines.filter((line) => !inherited.lines.has(line));
    }),
  );
  return [...new Set(entries.flat())];
}

function articleText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 解析维护起点，限定在维护时间字段或明确的停机声明，使用国服 UTC+8。 */
export function parseMaintenanceStart(html) {
  const text = articleText(html);
  // 优先采用正式时间栏，以便正文开头仍保留原计划时能读到更正后的时间。
  const afterLabel =
    text.split(/(?:维护|闪断更新)时间\s*[：:]\s*/).at(1) ??
    text.split(/计划将于\s*/).at(1);
  const match =
    /^\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(\d{1,2})[:：](\d{2})/.exec(
      afterLabel ?? '',
    );
  if (!match) throw new Error('官网公告缺少可核对的维护起始时间');
  const [, year, month, day, hour, minute] = match;
  const pad = (v) => v.padStart(2, '0');
  const date =
    year +
    '-' +
    pad(month) +
    '-' +
    pad(day) +
    'T' +
    pad(hour) +
    ':' +
    minute +
    ':00+08:00';
  if (!Number.isFinite(Date.parse(date)))
    throw new Error('公告中的维护时间无效');
  return date;
}

/** 发布前复读官网公告和后续更正。有已核实的未来窗口时，异常的 retryAt 为其毫秒时间戳。 */
export async function verifyMaintenance(
  update,
  {now = Date.now(), fetchImpl = fetch} = {},
) {
  const url = articleUrl(update.maintenanceNoticeUrl ?? update.announcementUrl);
  const [index, html] = await Promise.all([
    fetchPage(newsIndex, fetchImpl),
    fetchPage(url, fetchImpl),
  ]);
  const entries = parseNewsIndex(index);
  const original = entries.find((item) => item.url === url);
  if (!original)
    throw new Error(
      '当前官网索引无法定位登记的维护公告，请核实最近的公告或更正',
    );
  const start = parseMaintenanceStart(html);
  const correction = entries.find(
    (item) =>
      item.url !== url &&
      item.published >= original.published &&
      /维护|停机|闪断/.test(item.title) &&
      /更正|调整|延[后迟期]|推迟|取消|提前/.test(item.title) &&
      !/开服|维护结束/.test(item.title),
  );
  if (correction)
    throw new Error(
      '请核对后续维护更正并登记对应的维护公告：' + correction.url,
    );
  const officialTime = Date.parse(start);
  const changed = officialTime !== Date.parse(update.maintenanceStart);
  if (changed || now < officialTime) {
    const error = new Error(
      (changed ? '官方维护时间已变动，请更新同一记录：' : '维护尚未开始：') +
        start,
    );
    if (now < officialTime) error.retryAt = officialTime;
    throw error;
  }
  return {url, maintenanceStart: start};
}

/** 提供公告摘要给维护任务登记，原文用于核实实际调整及来源。 */
async function main(args) {
  const [action = 'discover', input] = args;
  if (action === 'discover') {
    const notices = parseNewsIndex(await fetchPage(newsIndex, fetch));
    console.log(
      JSON.stringify(
        notices.filter((item) =>
          /卫戍协议|维护|版本更新|闪断更新/.test(item.title + item.brief),
        ),
        null,
        2,
      ),
    );
  } else if (action === 'read' && input) {
    const url = articleUrl(input);
    const html = await fetchPage(url, fetch);
    console.log(JSON.stringify({url, text: articleText(html)}, null, 2));
  } else if (action === 'coverage' && input) {
    const url = articleUrl(input);
    console.log(
      JSON.stringify(
        extractCoverageNotice(await fetchPage(url, fetch)),
        null,
        2,
      ),
    );
  } else if (action === 'verify' && input) {
    console.log(
      JSON.stringify(
        await verifyMaintenance(JSON.parse(await readFile(input, 'utf8'))),
        null,
        2,
      ),
    );
  } else {
    throw new Error(
      '用法：season:notice [discover | read <公告链接> | coverage <公告链接> | verify <更新记录.json>]',
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
