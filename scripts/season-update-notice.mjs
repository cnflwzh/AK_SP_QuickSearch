import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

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

/** 只读取官方文章标题及正文，避免站点导航、随机资源和构建脚本变化触发更新。 */
export function parseNewsArticle(html) {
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
  // 图片里的调整说明也应纳入内容指纹。保留资源路径，忽略图片样式。
  const images = [...body.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(
    (m) => m[1].split(/[?#]/)[0],
  );
  const text = articleText(body);
  if (!text && !images.length) throw new Error('官网公告正文为空');
  return {
    url: articleUrl('/news/' + article.cid),
    title: article.title,
    text,
    images,
  };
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
    text.split(/维护时间\s*[：:]\s*/).at(1) ?? text.split(/计划将于\s*/).at(1);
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
      /维护|停机/.test(item.title) &&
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
          /卫戍协议|维护|版本更新/.test(item.title + item.brief),
        ),
        null,
        2,
      ),
    );
  } else if (action === 'read' && input) {
    const url = articleUrl(input);
    const html = await fetchPage(url, fetch);
    console.log(JSON.stringify({url, text: articleText(html)}, null, 2));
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
      '用法：season:notice [discover | read <公告链接> | verify <更新记录.json>]',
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
